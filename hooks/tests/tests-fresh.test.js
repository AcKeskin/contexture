'use strict';

// Runner for tests-fresh.
//   node hooks/tests/tests-fresh.test.js

const h = require('./harness');

const t = h.makeAsserter('tests-fresh');

function session(id) {
  const home = h.makeTempHome('tests-fresh-');
  const run = (p) => h.runHook('tests-fresh', JSON.stringify({ session_id: id, ...p }), { home });
  const edit = (file) => run({ hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: file } });
  const bash = (command, failed) => run({ hook_event_name: failed ? 'PostToolUseFailure' : 'PostToolUse', tool_name: 'Bash', tool_input: { command } });
  const stop = (active) => {
    const r = run({ hook_event_name: 'Stop', stop_hook_active: !!active });
    return r.stdout ? JSON.parse(r.stdout) : null;
  };
  return { edit, bash, stop };
}

{
  const s = session('a');
  s.edit('/p/src/cart.js');
  t.assert('no test run yet: stays quiet', s.stop() === null);
  s.bash('npm test');
  t.assert('tests ran after the edit: quiet', s.stop() === null);
  s.edit('/p/src/cart.js');
  const out = s.stop();
  t.assert('edit after the test run: blocks once with the command', out && out.decision === 'block' && /npm test/.test(out.reason) && /cart\.js/.test(out.reason), JSON.stringify(out));
  t.assert('second stop in a row is let through', s.stop(true) === null);
  s.bash('npx vitest run', true);
  t.assert('a failing test run still counts as run', s.stop() === null);
}

{
  const s = session('e');
  s.bash('npm test');
  s.edit('/p/src/cart.js');
  t.assert('turn 1: edit after the test run blocks', s.stop()?.decision === 'block');
  t.assert('turn 1: the continuation passes', s.stop(true) === null);
  t.assert('turn 2: no new edit, Claude said why not: passes', s.stop() === null);
  s.edit('/p/src/tax.js');
  const out = s.stop();
  t.assert('a new edit blocks again', out?.decision === 'block' && /tax\.js/.test(out.reason), JSON.stringify(out));
}

{
  const s = session('b');
  s.bash('python -m pytest -q');
  s.edit('/p/README.md');
  s.edit('/p/.claude/plans/x.md');
  s.bash('git status');
  t.assert('docs, .claude edits and other commands do not count', s.stop() === null);
}

{
  const cmds = ['cargo test', 'go test ./...', 'dotnet test', 'node --test skills/', 'pnpm run test', './gradlew test', 'make check', 'cd api && pytest', 'uv run pytest -x'];
  const missed = cmds.filter((c) => {
    const s = session('c-' + c.length);
    s.bash(c);
    s.edit('/p/src/a.rs');
    return !s.stop();
  });
  t.assert('test commands across languages are seen', missed.length === 0, missed.join(', '));
  const s = session('d');
  s.bash('echo pytest is great');
  s.edit('/p/src/a.py');
  t.assert('a word "pytest" in an echo argument is not a test run', s.stop() === null);
}

t.report();
