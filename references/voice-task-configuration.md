# Configure tasks and fixed lines for lean voice agents

Use a short parent prompt that maps caller intent to an actual bound tool name
and handles its result. Give each tool a description that explains when to call
it and when to wait. Keep the agent revision's `ai_instruction_flow` empty.

## Choose and provision the implementation

| Implementation | Use it for |
|---|---|
| `agent_task` | A conversational goal with a clear completion condition and named outputs |
| `form_task` | Structured fields that need validation, ordered questions, or readback |
| `verify_task` | Checking the right party or another configured factor before proceeding |
| `script_task` | An ordered script, with optional segmentation, interruption and listening |
| `fixed_line` | One approved line selected by key, including prompts and terminal speech |

Inspect `GET /client/phone-tools/catalog` for supported write actions and fields,
and `GET /client/phone-tools` for existing tools. The public API documents
self-service creation for Goal and Form. For Verify, Script and Fixed Line,
check the catalog and existing bindings before promising provisioning. If the
catalog does not expose an implementation for creation, return the configuration
and identify the tool that must be provisioned on the account. Once available,
bind each actual tool ID on the draft revision and preserve existing IDs.

For catalog-supported creation, the body uses `name`, `description`,
`implementation_name`, and `params`. Each example below is the parameter object,
not a complete API request. Use the catalog's keys for the destination account.
When updating a tool already in use, check its existing bindings first.

## Goal task

Use a bounded goal such as collecting the caller's preferred day. Describe
what qualifies as success in `goal` and map output names to descriptions in
`output_fields`. Use `extra_instruction` for refusal, topic changes and other
stop conditions. Enable inherited instructions or tool access only as needed.
On success, consume the named output and run any required validation before
making a commitment. A caller's preferred day still needs date resolution
and availability checks where applicable.

```json
{
  "goal": "Collect the caller's preferred service day.",
  "output_fields": {"preferred_day": "The day as stated by the caller"},
  "extra_instruction": "If the caller declines or changes topic, return control without inventing a day."
}
```

## Form task

Define 1–30 ordered `fields` with unique names, supported types, and clear
questions. Set `required` only for fields needed to finish. Common types
include `text`, `int`, `enum`, `phone_th`, `digits`, and `email`.
Give enums their allowed `values`. A conditional `when` can reference an
earlier field. Use `collect: "dtmf"` with supported numeric fields for keypad
collection. Select only fields safe to speak in `confirm.fields`, and use
`say_as` for pronunciation where supported. Route `declined`, `paused`,
`failed` and `error` appropriately. Form success yields collected information.
Any external save requires its own action.

```json
{
  "fields": [
    {"name": "contact_name", "type": "text", "required": true, "ask": "Who should we ask for?"},
    {"name": "contact_phone", "type": "phone_th", "required": true, "ask": "What number should we call?", "say_as": "thai_number_as_digit"}
  ],
  "confirm": {"fields": ["contact_phone"]},
  "on_result": {"success": "Use the confirmed contact details for the requested callback."}
}
```

## Verify task

Define the verification `factors` and route their outcomes using `on_result`.
A `confirm` factor maps intents to outcomes. Use `reply_first` when the
greeting already asked the question and the caller has replied. Bound retries
with the factor's attempt settings and give unclear, wrong-party and paused
outcomes safe handling. For factors that compare against expected data,
confirm the supported factor type and source configuration, and check that
the expected value is present. Proceed with restricted details only after
`pass`. A name confirmation alone provides only right-party screening.

```json
{
  "rules": "Do not disclose private details. Treat another person answering as third_party.",
  "factors": [
    {
      "name": "right_party",
      "type": "confirm",
      "ask": "Am I speaking with {{customerContext.first_name}}?",
      "intents": {"yes": "pass", "wrong": "wrong", "third_party": "third_party"},
      "reply_first": true,
      "max_unclear": 2
    }
  ],
  "on_result": {
    "pass": "Proceed with the service request.",
    "wrong": "Use the approved wrong-number closing line.",
    "third_party": "Use the approved third-party closing line.",
    "unclear": "Continue without revealing private information.",
    "paused": "Handle the latest request without revealing private information."
  }
}
```

## Script task

Give each ordered `segments` entry an `id` and approved `text`. Set
`interruptible` for the script or override it on a segment. Set `listen_after`
when the script ends in a question. Bind dynamic inputs in `vars` where
needed and use segment `when` to omit content without its input. Check
rendered text. On `paused`, handle the new caller intent before resuming.
On `complete`, avoid replaying the text. Route `error` to an appropriate
fallback.

```json
{
  "interruptible": true,
  "listen_after": true,
  "segments": [
    {"id": "notice", "text": "A technician will contact you before arriving."},
    {"id": "check", "text": "Does that work for you?"}
  ],
  "on_result": {
    "complete": "Wait for the customer's answer.",
    "paused": "Handle the latest customer request before resuming.",
    "error": "Offer staff follow-up."
  }
}
```

## Fixed line

Define `lines` as a map keyed by stable line names. The parent calls the
bound tool, for example `say_line`, with `line` set to one of those keys.
Set `listen: true` on a question and `hangup: true` on a final line. These
settings are mutually exclusive. Where supported, `hangup_stops_reply`
ends the model reply after a terminal line. Use `takes_detail` only when an
approved line uses a `{detail}` slot. Require a short validated value and
define what to do without it. The tool owns the words. Wait after playback
when a response is needed. Use a Script task if the exact speech needs to
support interruption during playback.

```json
{
  "hangup_stops_reply": true,
  "lines": {
    "confirm_request": {"text": "Would you like me to request a visit?", "listen": true},
    "goodbye": {"text": "Thanks for calling. Goodbye.", "hangup": true}
  }
}
```

On the draft, check a successful route, a refusal or interruption where
applicable, and missing inputs. Check the actual tool calls, returned
values and next action. Use a test call for playback, listening and hangup.

[Ingfah Phone Tools guide](https://docs.ingfah.ai/guides/ai-agent/phone-tools/)
