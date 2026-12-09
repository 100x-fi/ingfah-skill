# Authoring a lean Ingfah AI Agent

Use this workflow for every new agent and every agent design or redesign. The revision has a short identity, a short routing prompt, and bound tools and tasks. Send `ai_instruction_flow: []` in the revision. Keep the greeting separate.

## Design from the requirements

1. Collect the channel and audience, priority goals, available customer fields, exact required wording, decisions the agent can make, and outcomes to record. Confirm gaps that change privacy, commitments, routing, or customer-facing wording.
2. Map each customer intent to a tool or task, with its inputs, outputs, failure and cancellation behavior, and whether the conversation continues. Define the authorized escalation or close for each outcome. Route from the latest caller message and relevant tool results.
3. Write the tools first, then the short routing prompt. Build a scenario for each consequential branch and dry-run the package before requesting a platform write.

## Put each behavior in the component that owns it

See [Configure tasks and fixed lines](voice-task-configuration.md) for the
implementation names and parameter examples.

| Need | Component |
|---|---|
| Exact consent notice, approved readback, safety wording, or closing | Fixed-line tool. Give each line one intent and stable key. Use the tool for speech and configure whether it listens or ends the call. |
| Ordered exact speech that should pause if the customer speaks | Script task. Bind context fields, enable interruption where supported, and listen after speech if the customer must respond. Handle a pause from the latest caller utterance. |
| Identity confirmation or collecting several fields | Verification or form task where supported. Define minimum inputs, bounded attempts, and return values. Stop on a wrong party, refusal, or a new urgent request. |
| One conversational goal or guided diagnosis | Goal or troubleshooting task with a clear finish condition and an exit on refusal or topic change. |
| Date parsing, policy validation, calculation, lookup, or a write | Data/action tool. Validate critical decisions before any confirmation or side effect. Handle failures without inventing results or blindly retrying a write. |
| Unscripted, authorized information | Short direct reply. When tool choice is required, use one-trip `answer_directly` if supported. |

Check the client tool catalog and actual bindings before promising a capability. A tool definition can be drafted locally even when its implementation cannot be provisioned through the client's available routes. Confirm the supported parameters before enabling a tool. See [tools](tools.md).

A fixed line owns its words and its listen or end behavior. In the prompt, write the tool and line key only. Pass just the required readback or validated value as a dynamic argument. End the turn once the tool has spoken. Keep exact notices and closing copy out of the routing prompt. For an outcome that must hang up, use a tool with a supported terminal action and verify the call ends. A farewell alone is insufficient.

Bind each tool by its actual name and id, including tools a task depends on. A draft that names a missing tool is incomplete. See [agent revisions](agents-and-teams.md).

## Write the prompt

- **Greeting:** One short opening in `ai_greeting_message`. For outbound calls, confirm the right person before sharing private details. Continue from the caller's answer on the first turn.
- **Identity:** Role, organization, language and voice or tone. Identify the agent accurately if asked.
- **Task:** Goal and hard limits, then compact rules of the form **customer intent or tool result → exact tool / line / arguments → wait or close**. Give urgent consent, privacy and stop requests priority. Use one question per turn. Fail closed on missing data, unresolved dates and tool failures. Keep policy answers short and grounded.
- **Tools and tasks:** Keep approved wording, validation, collection and stop conditions beside the component that executes them. Make ongoing tasks able to yield to a new caller intent where supported. A continuing fixed line must wait for the caller. Verify actual speech interruption separately, since listening after playback is a different capability.

For voice agents using required tool choice, enable required tool choice and one-trip `answer_directly` when the deployment supports them. Reserve `answer_directly` for authorized unscripted replies and keep it out of fixed-line, transfer, collection and action paths. Confirm the actual settings before claiming parity.

### Example routing prompt

> Confirm the customer's service appointment. On confirmation of identity, call
> `say_line` with `review_appointment` and wait. If the customer asks to change
> the appointment, call `collect_new_slot` once. If the task returns a slot, call
> `check_slot`. If it is available and the customer agrees, call
> `save_reschedule`. Close using `say_line` with `rescheduled_close` only
> after save succeeds. Use `slot_unavailable` on rejection and
> `staff_follow_up` on failure or refusal.

## Customer context and prompt caching

Per-call data (the customer's name, their order, anything from the batch
record) reaches the agent as **customer context**. Discover what a team
supplies with `GET /client/ai-agent-teams/{id}/customer-context-variables`,
and for an outbound campaign remember the chain: the outbound option defines
the columns, the batch record supplies the values, and the prompt refers to
them by those names.

Reference a field as `{{customerContext.field_name}}`. There is also a set of
built-in time variables — `{{now}}`, `{{today}}`, `{{tomorrow}}`,
`{{dayOfWeek}}`, `{{hour}}` and similar.

### The prompt body must be identical for every customer

The platform caches the agent's prompt across calls, and the cache only holds
when the body is byte-for-byte the same every time. Everything authored here —
identity, task, and knowledge — is the cached part. The customer's real
values are supplied separately, at the very end of the assembled prompt.

**Always write `{{customerContext.field_name}}` in the prompt.** That is the
authoring syntax, everywhere a per-call value is needed:

- ✅ `สวัสดีค่ะ คุณ{{customerContext.customer_name}}`
- ✅ `แจ้งยอดค้างชำระ {{customerContext.outstanding_amount}} ห้ามคำนวณเอง`
- ❌ `สวัสดีค่ะ คุณสมชาย` — a real value written into the prompt
- ❌ `สวัสดีค่ะ คุณ[customer_name]` — a bracket marker written by hand

The platform keeps the body cacheable on its own; that is its job, not the
author's. Never hand-write a bracket marker, and never paste a customer's
actual value in place of the reference.

Rules that follow from this:

- **Never bake a per-call value into the body.** No customer names, amounts,
  dates, or ids written as literals, and nothing assembled per campaign run.
  One agent body serves every customer — the only way a per-call value belongs
  in the prompt is as a `{{customerContext.*}}` reference.
- **Conditions still see real values.** `{% if %}` and `{% for %}` expressions
  evaluate against the actual data, so branching on customer context works
  normally, and the `{{customerContext.*}}` references stay as written.
- **Do not force a value inline.** Assigning a context field to a variable and
  printing it will substitute the real value into the body, which makes the
  prompt different for every customer and loses the cache for that call. Use it
  only if a value genuinely must be spoken verbatim and a plain
  `{{customerContext.*}}` reference cannot work, and say so when you do.
- **Compute into the context, not into the body.** When a value has to be
  derived by the template — a due date turned into spoken Thai, a card type
  turned into its product name — assign it onto the context object:
  `{% set customerContext.due_date_spoken = ... %}`, then refer to
  `{{customerContext.due_date_spoken}}` like any other field. The derived
  value travels with the customer's data at the end of the prompt, and the
  body stays identical. The same logic written as `{% set due_date_spoken = ... %}`
  and printed with `{{due_date_spoken}}` writes a different value into the body
  for every customer; on one agent, fixing only this took cache reuse from
  about 8% to 99%. Check the result on a test call.
- **Keep the body free of anything volatile** — timestamps, per-call ids,
  generated text. Volatility in the body costs the cache on every call.
- **Verify every referenced variable exists.** A name the option does not
  supply leaves a reference the model cannot resolve. Check the team's context
  variables and the option's fields before publishing.

Any prompt this skill produces must follow these rules. When editing an
existing agent, keep its configured prompt engine version as it is; when
creating a new one, leave the default.

## Templating with Jinja

Prefer simple field references and a small number of conditional branches. Guard optional values and test missing, blank, and zero inputs separately. A template error can leave literal template markup in the prompt. Check the rendered greeting, each tool's text and the assembled prompt with fixture data. Keep per-customer data in the context and use the dedicated time variables or a date tool for time-sensitive decisions.

## Voice and TTS

### `<say-as>` pronunciation tags

Wrap numbers, times, and codes so they are spoken correctly instead of being
guessed at. Syntax: `<say-as type="...">value</say-as>`. Full reference:
https://docs.ingfah.ai/guides/ai-agent/say-as-pronunciation/

| Type | Use for | Example → spoken |
|---|---|---|
| `thai_money` | baht amounts, including satang | `500` → ห้าร้อยบาท |
| `thai_number_as_quantity` | counts and quantities | `1250` → หนึ่งพัน-สองร้อย-ห้าสิบ |
| `thai_number_as_digit` | codes, reference and phone numbers | `5566` → ห้า-ห้า-หก-หก |
| `thai_license_plate` | vehicle registrations | `1รส8495` → หนึ่ง-รอเรือสอเสือ-แปดสี่เก้าห้า |
| `thai_time_official` | formal time (นาฬิกา / นาที) | `10:30` → สิบนาฬิกาสามสิบนาที |
| `thai_time_friendly` | conversational time | `10:30` → สิบโมงครึ่ง |

Rules:

- **`thai_money` already says บาท** (and สตางค์ for decimals). Adding บาท after
  the tag makes the agent say it twice.
- **Pick digit vs quantity deliberately.** An order count is
  `thai_number_as_quantity`; an account number, OTP-style code, or phone number
  is `thai_number_as_digit`. Reading a reference number as a quantity is one of
  the most common and most confusing TTS errors.
- **Pick the time style to match the register.** A formal confirmation uses
  `thai_time_official`; a friendly sales or survey call uses
  `thai_time_friendly`.
- Tag the value only — no unit, no currency symbol, and no surrounding
  quotation marks.
- Put these tags in the fixed lines that own the spoken wording. A value
  arriving from customer context still needs the tag around the reference, e.g.
  `<say-as type="thai_money">{{customerContext.outstanding_amount}}</say-as>`.

## Testing a change

- Test the happy path, refusal, wrong party, interruption or a new intent mid-task, invalid tool output, and every required close or escalation. Include past or out-of-window dates where relevant.
- Assert tool names, arguments and order, exact required speech, listening after continuing lines, and no second model reply after speech or a terminal action. Check that an unsupported or invalid action is never confirmed. For required tool choice, assert that unscripted speech selects the direct-answer tool and uses one model request.
- Re-run the main paths after changing routing. A text simulation with mocked tool results verifies routing only within its tested setup. Use the dashboard test call or chat to verify bindings, actual tool execution, speech, interruption, and hangup on the draft before publishing.

See [Testing](testing.md) for automated scenarios and [Outcome design](outcome-design.md) for post-conversation results.
