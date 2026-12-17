'use strict';

// Runner for output-trim.
//   node hooks/tests/output-trim.test.js

const fs = require('fs');
const path = require('path');
const h = require('./harness');

const t = h.makeAsserter('output-trim');

const home = h.makeTempHome('output-trim-');
const transcript = path.join(home, '.claude', 'projects', 'p', 'sess-1.jsonl');
fs.mkdirSync(path.dirname(transcript), { recursive: true });

function run(command, stdout, extra = {}, hookHome = home) {
  const payload = {
    session_id: 'sess-1',
    transcript_path: transcript,
    hook_event_name: 'PostToolUse',
    tool_name: 'Bash',
    tool_use_id: 'toolu_' + Math.random().toString(36).slice(2),
    tool_input: { command },
    tool_response: { stdout, stderr: '', interrupted: false, isImage: false, noOutputExpected: false, ...extra },
  };
  const r = h.runHook('output-trim', JSON.stringify(payload), { home: hookHome });
  if (!r.stdout) return null;
  return JSON.parse(r.stdout).hookSpecificOutput.updatedToolOutput;
}

function lines(n, fn) {
  return Array.from({ length: n }, (_, i) => fn(i + 1)).join('\n') + '\n';
}

const log = lines(600, (i) => (i === 300 ? 'src/cart.test.js: Error: expected 3, got 4' : i === 301 ? '    at cart.test.js:12:5' : `ok ${i} - step ${i} passed with a fairly long line of output text`));

{
  const out = run('npm test', log);
  t.assert('long output is replaced', out && typeof out.stdout === 'string', JSON.stringify(out));
  t.assert('header names the full file', /^\[output-trim\] Kept \d+ of 600 lines/.test(out.stdout) && /-full\.txt/.test(out.stdout));
  t.assert('keeps the error line and the line after it', /Error: expected 3, got 4/.test(out.stdout) && /cart\.test\.js:12:5/.test(out.stdout));
  t.assert('keeps the start and the end', /^ok 1 - /m.test(out.stdout) && /^ok 600 - /m.test(out.stdout));
  t.assert('folds the middle', /\[… \d+ lines folded …\]/.test(out.stdout));
  t.assert('stays near maxChars', out.stdout.length < 3600, String(out.stdout.length));
  t.assert('other fields kept', out.interrupted === false && out.isImage === false && out.stderr === '');
  const file = /Full output: (\S+-full\.txt)/.exec(out.stdout)[1];
  t.assert('full output saved beside the transcript', fs.readFileSync(file, 'utf8') === log && file.includes(path.join('p', 'sess-1', 'tool-results')));
}

t.assert('short output passes', run('npm test', lines(50, (i) => `line ${i}`)) === null);
t.assert('few long lines pass (under minLines)', run('npm test', lines(60, () => 'x'.repeat(200))) === null);
t.assert('cat passes (file content)', run('cat big.log', log) === null);
t.assert('git diff passes', run('git diff HEAD~1', log) === null);
t.assert('cat after cd passes', run('cd logs && cat big.log', log) === null);
t.assert('git -C diff passes', run('git -C repo --no-pager diff HEAD~1', log) === null);
t.assert('build piped to grep is still trimmed', run('npm run build | grep -v debug', log) !== null);
t.assert('head -n passes', run('head -n 800 big.log', log) === null);
t.assert('image result passes', run('npm test', log, { isImage: true }) === null);
t.assert('other tools pass', h.runHook('output-trim', JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'Read', tool_response: { stdout: log } }), { home }).stdout === '');
t.assert('failure event passes', h.runHook('output-trim', JSON.stringify({ hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', error: log }), { home }).stdout === '');
t.assert('bad payload passes', h.runHook('output-trim', 'not json', { home }).exit === 0);

{
  const saved = path.join(home, 'persisted.txt');
  const big = lines(20000, (i) => (i === 15000 ? 'FATAL: disk quota exceeded' : String(i)));
  fs.writeFileSync(saved, big);
  const out = run('npm run build', big.slice(0, 30000), { persistedOutputPath: saved, persistedOutputSize: big.length });
  t.assert('saved output: preview under 2 KB', out && out.stdout.length <= 2000, out && String(out.stdout.length));
  t.assert('saved output: points at Claude Code file', out && out.stdout.includes(saved));
  t.assert('saved output: error from past the 30,000 chars kept', out && /FATAL: disk quota exceeded/.test(out.stdout));
  t.assert('saved output: end kept', out && /^20000$/m.test(out.stdout));
  t.assert('saved output: persisted fields kept', out && out.persistedOutputPath === saved);
}

{
  const saved = path.join(home, 'persisted-long.txt');
  const big = lines(600, (i) => (i === 300 ? 'src/cart.test.js: Error: expected 3, got 4' : `ok ${i} - step ${i} passed with a fairly long line of output text`));
  fs.writeFileSync(saved, big);
  const out = run('bash gen.sh', big.slice(0, 30000), { persistedOutputPath: saved });
  t.assert('saved output, long lines: error kept', out && /Error: expected 3, got 4/.test(out.stdout), out && out.stdout);
  t.assert('saved output, long lines: start and end kept', out && /^ok 1 - /m.test(out.stdout) && /^ok 600 - /m.test(out.stdout));
  t.assert('saved output, long lines: under 2 KB', out && out.stdout.length <= 2000);
}

{
  const cfgHome = h.makeTempHome('output-trim-cfg-');
  h.writeHookConfig(cfgHome, { outputTrim: { minChars: 100000, skip: ['^npm run lint'] } });
  t.assert('minChars from hook-config', run('npm test', log, {}, cfgHome) === null);
  const cfgHome2 = h.makeTempHome('output-trim-cfg2-');
  h.writeHookConfig(cfgHome2, { outputTrim: { skip: ['^npm run lint'], keep: ['step 450 '] } });
  t.assert('skip regex from hook-config', run('npm run lint', log, {}, cfgHome2) === null);
  const out = run('npm test', log, {}, cfgHome2);
  t.assert('keep regex from hook-config', out && /step 450 passed/.test(out.stdout));
  const cfgHome3 = h.makeTempHome('output-trim-cfg3-');
  fs.writeFileSync(path.join(cfgHome3, '.claude', 'hook-config.json'), '{ bad json');
  t.assert('bad hook-config: defaults', run('npm test', log, {}, cfgHome3) !== null);
}

t.report();
