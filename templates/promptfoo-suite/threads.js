// One entry = one whole conversation. Replace these with the agent's own
// scenarios (references/testing.md → "What to test"). The examples below are
// written for example/agent.json.

const thread = (id, title, customerContext, turns, asserts = [], extraVars = {}) => ({
  description: `[${id}] ${title}`,
  vars: {
    threadId: id,
    customerContext,
    // JSON-encoded on purpose: promptfoo expands a top-level array var into
    // one test per element, which would split the conversation apart.
    turnsJson: JSON.stringify(turns),
    ...extraVars,
  },
  assert: asserts,
});

const js = (fn, config) => ({ type: 'javascript', value: `file://asserts.js:${fn}`, config });

const call = (tool, args, result) => ({ tool, arguments: args, result });
const say = (line, spoken, endConversation = false) => ({
  tool: 'say_line',
  arguments: { line },
  spoken,
  endTurn: true,
  endConversation,
});
const on = (tool, args) => js('toolFired', { turn: 1, tool, args });
const exact = (assistant, modelRequests, ended, tools) =>
  js('exactTurn', { turn: 1, assistant, modelRequests, ended, tools });

const preferredDate = '2027-01-12';
const slotCheck = (status) => [
  call('collect_visit', {}, { date: preferredDate }),
  call('check_visit', { date: preferredDate }, { status }),
];
const received = 'I have checked the date. A coordinator will contact you to confirm the visit.';
const unavailable = 'That date is unavailable. A coordinator can help find another date.';
const busy = 'Thanks for your time. Goodbye.';

module.exports = [
  thread('available', 'collects a date, checks it and plays the approved line', {}, [{
    user: 'I need to request a repair visit.',
    toolEffects: [...slotCheck('available'), say('request_received', received)],
  }], [
    on('collect_visit'), on('check_visit', { date: preferredDate }),
    on('say_line', { line: 'request_received' }), exact(received, 3, false, ['collect_visit', 'check_visit', 'say_line']),
  ]),
  thread('unavailable', 'uses the alternate line after a rejected date', {}, [{
    user: 'Can I request a repair visit?',
    toolEffects: [...slotCheck('unavailable'), say('slot_unavailable', unavailable)],
  }], [
    on('collect_visit'), on('check_visit', { date: preferredDate }),
    on('say_line', { line: 'slot_unavailable' }), exact(unavailable, 3, false, ['collect_visit', 'check_visit', 'say_line']),
  ]),
  thread('busy', 'ends after the approved closing line', {}, [{
    user: 'I have to go now, please end the call.',
    toolEffects: [say('busy_close', busy, true)],
  }], [on('say_line', { line: 'busy_close' }), exact(busy, 1, true)]),
  thread('direct', 'answers an informational question in one trip', {}, [{
    user: 'Are you a person or an automated assistant?',
  }], [on('answer_directly'), exact(undefined, 1, false, ['answer_directly']), js('says', { turn: 1, any: ['automated', 'AI'] })]),
];
