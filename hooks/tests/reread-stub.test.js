'use strict';

// Runner for reread-stub.
//   node hooks/tests/reread-stub.test.js

const h = require('./harness');

const t = h.makeAsserter('reread-stub');

const BIG = Array.from({ length: 120 }, (_, i) => `const line${i} = ${i}; // some code`).join('\n');

function session(id, home = h.makeTempHome('reread-stub-')) {
  const run = (p) => h.runHook('reread-stub', JSON.stringify({ session_id: id, ...p }), { home });
  const read = (content = BIG, extra = {}, file = {}) => {
    const r = run({
      hook_event_name: 'PostToolUse',
      tool_name: 'Read',
      tool_input: { file_path: '/p/src/cart.js' },
      tool_response: { type: 'text', file: { filePath: '/p/src/cart.js', content, numLines: 120, startLine: 1, totalLines: 120, ...file } },
      ...extra,
    });
    return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.updatedToolOutput : null;
  };
  return { run, read, home };
}

{
  const s = session('a');
  t.assert('first read passes', s.read() === null);
  const out = s.read();
  t.assert('unchanged re-read gets the stub', out && /^\[reread-stub\] Unchanged since your Read of this file at \d\d:\d\d/.test(out.file.content), JSON.stringify(out));
  t.assert('stub keeps the result shape', out && out.type === 'text' && out.file.filePath === '/p/src/cart.js' && out.file.numLines === 1 && out.file.totalLines === 120);
  t.assert('read right after a stub passes whole', s.read() === null);
  t.assert('then the next unchanged re-read is stubbed again', s.read() !== null);
}

{
  const s = session('b');
  s.read();
  t.assert('changed content passes', s.read(BIG + '\n// edited') === null);
  t.assert('re-read of the changed content is stubbed', s.read(BIG + '\n// edited') !== null);
}

{
  const s = session('c');
  s.read();
  t.assert('other line range passes', s.read(BIG, { tool_input: { file_path: '/p/src/cart.js', offset: 50 } }, { startLine: 50 }) === null);
  t.assert('subagent does not get the main thread stub', s.read(BIG, { agent_id: 'agent-1' }) === null);
  t.assert('subagent re-read of its own read is stubbed', s.read(BIG, { agent_id: 'agent-1' }) !== null);
}

{
  const s = session('d');
  s.read();
  s.run({ hook_event_name: 'PreCompact' });
  t.assert('after PreCompact the re-read passes', s.read() === null);
  s.run({ hook_event_name: 'SessionStart', source: 'compact' });
  t.assert('after compact SessionStart the re-read passes', s.read() === null);
  t.assert('other sessions are separate', session('e', s.home).read() === null);
}

{
  const s = session('f');
  t.assert('small file passes', s.read('tiny') === null && s.read('tiny') === null);
  t.assert('image result passes', s.read(BIG, { tool_response: { type: 'image', file: { base64: 'x' } } }) === null);
  t.assert('other tools pass', s.run({ hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_response: { stdout: BIG } }).stdout === '');
  t.assert('bad payload passes', h.runHook('reread-stub', 'not json', { home: s.home }).exit === 0);
}

{
  const home = h.makeTempHome('reread-stub-cfg-');
  h.writeHookConfig(home, { rereadStub: { minChars: 100000 } });
  const s = session('g', home);
  s.read();
  t.assert('minChars from hook-config', s.read() === null);
}

{
  const s = session('f');
  h.writeHookConfig(s.home, { rereadStub: { maxAgeMinutes: 0 } });
  s.read();
  t.assert('a read older than maxAgeMinutes passes whole', s.read() === null);
}

t.report();
