// Tests for slop.mjs. Run: node --test skills/visual/test/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { scan, scanText, colorFamilies, RULES, exceptedIds } from '../slop.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIX = join(HERE, 'fixtures', 'slop');
const SCRIPT = join(HERE, '..', 'slop.mjs');
const TELLS = JSON.parse(readFileSync(join(HERE, '..', 'contract-defaults.json'), 'utf8')).tells.map((t) => t.id);
Object.assign(process.env, {
  GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.com', // share-readiness: WONT_FIX — fake identity for fixture commits
  GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.com', // share-readiness: WONT_FIX — fake identity for fixture commits
});
const git = (cwd, ...a) => spawnSync('git', ['-C', cwd, ...a], { encoding: 'utf8' });

/** A repo with the fixtures under src/, as a UI project would have them. */
function repo(files = ['bad.tsx', 'bad.css', 'good.tsx', 'good.css']) {
  const dir = mkdtempSync(join(tmpdir(), 'slop-'));
  mkdirSync(join(dir, 'src'));
  for (const f of files) copyFileSync(join(FIX, f), join(dir, 'src', f));
  return dir;
}

test('every detector fires on the bad fixtures and nothing on the good ones', () => {
  const found = scan(repo());
  const ids = new Set(found.map((f) => f.id));
  const expected = ['gradient-text', 'purple-hero-gradient', 'glow-halo', 'glassmorphism', 'gradient-buttons', 'bounce-easing', 'floating-motion',
    'fake-liveness', 'serif-accent-word', 'reflex-font', 'emoji-icons', 'eyebrow-labels', 'numbered-sections', 'side-stripe', 'decorative-grid', 'heavy-shadows',
    'buzzword-copy', 'invented-stats', ...Object.keys(RULES)];
  for (const id of expected) assert.ok(ids.has(id), `${id} fired`);
  assert.deepEqual(found.filter((f) => f.file.includes('good')), [], 'good fixtures are clean');
});

test('every tell id the scanner uses exists in contract-defaults, so tells_off and the critic share one list', () => {
  const tellIds = new Set(scan(repo()).filter((f) => f.kind === 'tell').map((f) => f.id));
  for (const id of tellIds) assert.ok(TELLS.includes(id), `${id} is a default tell`);
  assert.ok(scan(repo()).filter((f) => f.kind === 'tell').every((f) => f.why), 'each tell finding carries its text');
});

test('a contract tells_off switches a tell off', () => {
  const dir = repo(['bad.css']);
  mkdirSync(join(dir, '.claude', 'visual'), { recursive: true });
  writeFileSync(join(dir, '.claude', 'visual', 'contract.json'), JSON.stringify({ tells_off: ['side-stripe', 'reflex-font'] }));
  const ids = scan(dir).map((f) => f.id);
  assert.ok(!ids.includes('side-stripe') && !ids.includes('reflex-font'));
  assert.ok(ids.includes('purple-hero-gradient'));
});

test('a contract exception allows its rule only in the files it names', () => {
  const dir = repo(['bad.css', 'bad.tsx']);
  mkdirSync(join(dir, '.claude', 'visual'), { recursive: true });
  const exceptions = [{ rule: 'glassmorphism', where: 'dock', why: 'always-visible bar blends with the wallpaper', files: ['src/bad.css'] }];
  writeFileSync(join(dir, '.claude', 'visual', 'contract.json'), JSON.stringify({ exceptions }));
  const found = scan(dir);
  assert.ok(!found.some((f) => f.id === 'glassmorphism' && f.file === 'src/bad.css'), 'excepted in the named file');
  assert.ok(found.some((f) => f.id === 'glassmorphism' && f.file === 'src/bad.tsx'), 'still flagged elsewhere');
  assert.deepEqual(exceptedIds([{ rule: 'x', files: ['ui/'] }], 'ui/a/b.css'), ['x'], 'a folder covers what is under it');
  assert.deepEqual(exceptedIds([{ rule: 'x', files: ['src/*.tsx'] }], 'src/a/b.tsx'), [], '* stays in one folder');
  assert.deepEqual(exceptedIds([{ rule: 'x' }], 'a.css'), [], 'no files: only the critic reads it');
});

test('slop-ok needs a reason; slop-ok-file skips the file; comments are not copy', () => {
  assert.equal(scanText('a.css', '.x { transition: all 1s; } /* slop-ok: legacy widget, removed in v3 */').length, 0);
  assert.equal(scanText('a.css', '/* slop-ok: brand asked for it */\n.x { transition: all 1s; }').length, 0);
  assert.equal(scanText('a.css', '.x { transition: all 1s; } /* slop-ok: */').length, 1, 'empty reason does not count');
  assert.equal(scanText('a.css', '/* slop-ok-file: generated */\n.x { transition: all 1s; }').length, 0);
  assert.equal(scanText('a.tsx', '// Supercharge onboarding later').length, 0);
});

test('copy rules and walks leave tests, stories and fixtures alone', () => {
  assert.equal(scanText('src/Hero.stories.tsx', '<p>Trusted by 10,000 teams. Lorem ipsum</p>').length, 0);
  assert.equal(scanText('src/Hero.tsx', '<p>Trusted by 10,000 teams</p>').length, 1);
  const dir = repo(['bad.css']);
  mkdirSync(join(dir, 'src', '__tests__'));
  copyFileSync(join(FIX, 'bad.tsx'), join(dir, 'src', '__tests__', 'bad.tsx'));
  assert.ok(scan(dir).every((f) => !f.file.includes('__tests__')));
  assert.ok(scan(dir, { paths: ['src/__tests__/bad.tsx'] }).length > 0, 'named path is checked');
});

test('purple gradient is found by hue, not a fixed hex list; neutral gradients pass', () => {
  assert.deepEqual(colorFamilies('linear-gradient(90deg, #6d28d9, #0ea5e9)'), ['purple', 'blue']);
  for (const hsl of ['hsl(270 80% 55%), hsl(210 90% 50%)', 'hsl(270, 80%, 55%), hsl(210, 90%, 50%)']) {
    assert.equal(scanText('a.css', `.h { background: linear-gradient(90deg, ${hsl}); }`)[0].id, 'purple-hero-gradient', hsl);
  }
  assert.equal(scanText('a.css', '.h { background: linear-gradient(#f5f5f4, #e7e5e4); }').length, 0);
});

test('--since checks only added lines and untracked files', () => {
  const dir = repo(['good.css']);
  git(dir, 'init', '-q');
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'base');
  writeFileSync(join(dir, 'src', 'good.css'), `${readFileSync(join(dir, 'src', 'good.css'), 'utf8')}.new { transition: all 200ms; }\n`);
  copyFileSync(join(FIX, 'bad.css'), join(dir, 'src', 'new.css'));
  const found = scan(dir, { since: 'HEAD' });
  assert.ok(found.some((f) => f.file === 'src/good.css' && f.id === 'ui-int-no-transition-all'));
  assert.ok(found.some((f) => f.file === 'src/new.css'), 'untracked file checked whole');
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'more');
  assert.equal(scan(dir, { since: 'HEAD' }).length, 0, 'nothing added since HEAD');
});

test('--since works from a subfolder and with non-ASCII file names', () => {
  const dir = repo(['good.css']);
  copyFileSync(join(FIX, 'good.css'), join(dir, 'src', 'café.css'));
  git(dir, 'init', '-q');
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'base');
  for (const f of ['good.css', 'café.css']) writeFileSync(join(dir, 'src', f), `${readFileSync(join(dir, 'src', f), 'utf8')}.new { transition: all 200ms; }\n`);
  const files = scan(join(dir, 'src'), { since: 'HEAD' }).map((f) => f.file).sort();
  assert.deepEqual(files, ['café.css', 'good.css']);
});

test('outline removed with a :focus box-shadow in its place passes', () => {
  assert.equal(scanText('a.css', '.b { outline: none; }\n.b:focus { box-shadow: 0 0 0 2px #333; }').length, 0);
  assert.equal(scanText('a.css', '.b { outline: none; }\n.b:hover { box-shadow: 0 0 0 2px #333; }').length, 1, 'hover is not a focus style');
});

test('lines too long to check are counted', () => {
  const stats = { long: 0 };
  assert.equal(scanText('a.css', `.x { transition: all 1s; ${'a'.repeat(600)} }`, { stats }).length, 0);
  assert.equal(stats.long, 1);
  const dir = repo([]);
  writeFileSync(join(dir, 'src', 'min.css'), `.x { color: red; ${'a'.repeat(600)} }\n`);
  assert.match(spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' }).stdout, /nothing found \(1 line\(s\) over 600 characters not checked\)/);
});

test('CLI exits 1 with findings, 0 when clean, 2 on a bad path', () => {
  const dir = repo();
  assert.equal(spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' }).status, 1);
  assert.equal(spawnSync(process.execPath, [SCRIPT, dir, 'src/good.tsx', 'src/good.css'], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnSync(process.execPath, [SCRIPT, dir, 'nope'], { encoding: 'utf8' }).status, 2);
  for (const tail of [[], ['--json']]) {
    const r = spawnSync(process.execPath, [SCRIPT, dir, '--since', ...tail], { encoding: 'utf8' });
    assert.equal(r.status, 2, `--since ${tail.join(' ')}`);
    assert.match(r.stderr, /usage/);
  }
});

test('vague copy and native dialogs are flagged, real labels are not', () => {
  const ids = (file, text) => scanText(file, text).map((f) => f.id);
  assert.deepEqual(ids('a.tsx', '<Button onClick={save}>OK</Button>'), ['ui-floor-copy']);
  assert.deepEqual(ids('a.html', '<p>Oops! Try again.</p>'), ['ui-floor-copy']);
  assert.deepEqual(ids('a.tsx', 'if (window.confirm(`Delete ${name}?`)) remove();'), ['ui-int-alerts']);
  assert.deepEqual(ids('a.ts', 'alert("Saved");'), ['ui-int-alerts']);
  assert.deepEqual(ids('a.tsx', '<Button onClick={remove}>Delete</Button>'), []);
  assert.deepEqual(ids('a.ts', 'dialog.confirm(opts); showAlert(msg); const isOk = true;'), []);
  assert.deepEqual(ids('a.css', '.oops { color: red; }'), [], 'css is not copy');
  assert.deepEqual(ids('tests/a.test.ts', 'alert("x")'), [], 'tests are not shipped');
  assert.deepEqual(ids('a.ts', 'const a = 1; // oops, click here later'), [], 'a trailing comment is not copy');
  assert.deepEqual(ids('a.tsx', '<a href="https://x.dev">click here</a>'), ['ui-floor-copy'], 'a URL is not a comment');
});

test('text faded with opacity is flagged; disabled, hover and motion are not', () => {
  const ids = (file, text) => scanText(file, text).map((f) => f.id);
  assert.deepEqual(ids('a.tsx', '<p className="text-xs opacity-70">Hint</p>'), ['ui-floor-de-emphasis']);
  assert.deepEqual(ids('a.html', '<p class="text-gray-500 opacity-50">Hint</p>'), ['ui-floor-de-emphasis']);
  assert.deepEqual(ids('a.tsx', '<button className="text-sm disabled:opacity-40">Go</button>'), []);
  assert.deepEqual(ids('a.tsx', '<a className="text-sm hover:opacity-80">Go</a>'), []);
  assert.deepEqual(ids('a.tsx', '<div className="text-sm opacity-0 transition-opacity">Toast</div>'), []);
  assert.deepEqual(ids('a.tsx', '<p className="text-sm opacity-100">Shown</p>'), []);
  assert.deepEqual(ids('a.css', '.hint { opacity: 0.6; }'), [], 'css lines are not checked');
});

test('animation with no reduced-motion rule is flagged once per file; a rule in any file covers the project', () => {
  const css = '.a { animation: fade 200ms; }\n@keyframes fade { from { opacity: 0; } }\n.b { transition: transform 150ms ease-out; }\n';
  assert.deepEqual(scanText('a.css', css).map((f) => [f.id, f.line]), [['ui-motion-reduced', 1]]);
  assert.deepEqual(scanText('a.css', css, { hasReduce: true }), []);
  assert.deepEqual(scanText('a.css', `${css}@media (prefers-reduced-motion: reduce) { .a { animation: none; } }\n`), []);
  assert.deepEqual(scanText('a.css', '.c { transition: background-color 150ms; animation: none; }\n'), [], 'color transitions and none pass');
  assert.deepEqual(scanText('a.tsx', '<i className="animate-spin" /><b className="motion-safe:animate-pulse" />\n'), [], 'spinners and motion-safe pass');
  assert.equal(scanText('a.tsx', '<b className="animate-pulse" />\n')[0]?.id, 'ui-motion-reduced');

  const dir = repo(['bad.css']);
  writeFileSync(join(dir, 'src', 'reset.css'), '@media (prefers-reduced-motion: reduce) { * { animation-duration: 0.01ms !important; } }\n');
  assert.ok(!scan(dir).some((f) => f.id === 'ui-motion-reduced'), 'global reset covers bad.css');
});
