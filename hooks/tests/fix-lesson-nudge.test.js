'use strict';

// Runner for fix-lesson-nudge.
//   node hooks/tests/fix-lesson-nudge.test.js

const fs = require('fs');
const path = require('path');
const h = require('./harness');

const t = h.makeAsserter('fix-lesson-nudge');

function session(id) {
  const home = h.makeTempHome('fix-lesson-');
  const transcript = path.join(home, 't.jsonl');
  fs.writeFileSync(transcript, '');
  const run = (event, command) => h.runHook('fix-lesson-nudge', JSON.stringify({ session_id: id, hook_event_name: event, tool_name: 'Bash', tool_input: { command }, transcript_path: transcript }), { home });
  const fail = (c) => run('PostToolUseFailure', c);
  const pass = (c) => h.additionalContext(run('PostToolUse', c).stdout, 'PostToolUse');
  const edit = () => fs.appendFileSync(transcript, JSON.stringify({ timestamp: new Date(Date.now() + 1000).toISOString(), message: { role: 'assistant', content: [{ type: 'tool_use', name: 'Edit', input: { file_path: '/p/a.js' } }] } }) + '\n');
  return { fail, pass, edit };
}

{
  const s = session('a');
  t.assert('a pass with no earlier failure is quiet', s.pass('npm test') === null);
  s.fail('npm test');
  t.assert('a rerun with no edit is quiet (flaky, not fixed)', s.pass('npm test') === null);
  s.fail('npm test');
  s.edit();
  const out = s.pass('npm  test');
  t.assert('fail, edit, pass: suggests /capture with a commands glob', out && /\/capture/.test(out) && /commands: \["npm test\*"\]/.test(out), out);
  s.fail('cargo build');
  s.edit();
  t.assert('only once per session', s.pass('cargo build') === null);
}

{
  const s = session('b');
  s.fail('npm test');
  s.edit();
  t.assert('a different command passing is quiet', s.pass('npm run lint') === null);
  s.fail('git status');
  s.edit();
  t.assert('read-only commands are ignored', s.pass('git status') === null);
}

{
  const home = h.makeTempHome('fix-lesson-');
  const r = h.runHook('fix-lesson-nudge', JSON.stringify({ session_id: 'c', hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'npm test' }, transcript_path: '/nope.jsonl' }), { home });
  t.assert('missing transcript fails open', r.exit === 0 && r.stdout.trim() === '');
  t.assert('malformed payload passes', h.runHook('fix-lesson-nudge', 'x', { home }).exit === 0);
}

t.report();
