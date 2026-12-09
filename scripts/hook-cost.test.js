'use strict';
// node --test scripts/hook-cost.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { matches, hooksFor, payload, measure, report } = require('./hook-cost');

test('matchers: empty and * cover every tool, others match whole names', () => {
  assert.ok(matches('', 'Read'));
  assert.ok(matches('*', 'Read'));
  assert.ok(matches('Write|Edit', 'Edit'));
  assert.ok(!matches('Edit', 'MultiEdit'));
});

test('hooksFor keeps command hooks of the matching groups', () => {
  const config = { hooks: { PreToolUse: [
    { matcher: 'Bash', hooks: [{ type: 'command', command: 'a' }] },
    { matcher: 'Edit', hooks: [{ type: 'command', command: 'b' }, { type: 'prompt', prompt: 'x' }] },
  ] } };
  assert.deepEqual(hooksFor(config, 'PreToolUse', 'Edit'), ['b']);
  assert.deepEqual(hooksFor(config, 'PostToolUse', 'Edit'), []);
  assert.equal(payload('PostToolUse', 'Bash', '/p').tool_input.command, 'ls');
  assert.equal(payload('UserPromptSubmit', null, '/p').prompt, 'hello');
});

test('wait is the slowest hook per event, cpu the sum', () => {
  const sleep = (ms) => `"${process.execPath}" -e "setTimeout(()=>{}, ${ms})"`;
  const config = { hooks: {
    PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: sleep(150) }, { type: 'command', command: sleep(10) }] }],
    PostToolUse: [{ matcher: '', hooks: [{ type: 'command', command: sleep(10) }] }],
  } };
  const { rows } = measure(config, 1);
  const bash = rows.find((r) => r.name === 'Bash');
  assert.equal(bash.count, 3);
  assert.ok(bash.wait < bash.cpu);
  assert.ok(bash.wait >= 150);
  assert.equal(rows.find((r) => r.name === 'prompt').count, 0);
  assert.match(report({ floor: 20, rows }, 1), /^Bash\s+3\s+\d+\s+\d+$/m);
});
