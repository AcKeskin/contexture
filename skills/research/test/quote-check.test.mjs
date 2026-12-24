// Run: node --test skills/research/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { pageText, hasQuote, sentencesWith, classify, classifyError } from '../quote-check.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'quote-check.mjs');
const HTML = `<html><head><style>p{}</style><script>var x = "AOF is on";</script></head><body>
<h1>Persistence</h1><p>With <code>appendfsync everysec</code>, Redis may lose about
one second of writes &mdash; when AOF is <b>enabled</b>.</p><p>AOF is off by default.</p></body></html>`;

test('page text drops markup and scripts and keeps sentences apart', () => {
  const text = pageText(HTML);
  assert.doesNotMatch(text, /var x/);
  assert.match(text, /^With appendfsync everysec, Redis may lose about one second of writes - when AOF is enabled\.$/m);
  assert.ok(hasQuote(text, "Redis may lose about one second of writes - when AOF is enabled."));
});

test('a quote matches across markup, case, spaces and curly punctuation only', () => {
  const text = pageText(HTML);
  assert.ok(hasQuote(text, 'redis may lose about one second of writes – when AOF is enabled'));
  assert.ok(hasQuote(text, 'AOF is off by default'));
  assert.ok(!hasQuote(text, 'Redis loses about one second of writes by default'));
  assert.ok(!hasQuote(text, '  '));
});

test('markdown keeps list items apart and joins soft-wrapped lines', () => {
  const text = pageText('# Title\n\nRedis may lose about\none second of writes.\n\n- AOF is off by default.\n- RDB is on.\n');
  assert.deepEqual(sentencesWith(text, ['lose']), ['Redis may lose about one second of writes.']);
  assert.deepEqual(sentencesWith(text, ['AOF']), ['- AOF is off by default.']);
});

test('find lists sentences holding every word', () => {
  assert.deepEqual(sentencesWith(pageText(HTML), ['AOF', 'default']), ['AOF is off by default.']);
});

test('cli exit codes: found 0, missing 1, unreadable 2', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'quote-')), 'page.html');
  writeFileSync(file, HTML);
  const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8' });
  assert.equal(run('check', file, 'AOF is off by default').status, 0);
  assert.equal(run('check', file, 'AOF is on by default').status, 1);
  assert.equal(run('check', join(file, 'nope'), 'x').status, 2);
  assert.match(run('find', file, 'everysec').stdout, /appendfsync everysec/);
  assert.equal(run('find', file, 'cluster').status, 1);
  const shell = join(dirname(file), 'shell.html');
  writeFileSync(shell, '<html><head><title>Typography | Docs</title><script src="app.js"></script></head><body><div id="app"></div></body></html>');
  const r = run('check', shell, 'macOS 13 pt');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /JavaScript/);
});

test('classify: 2xx and 3xx ok, 404 and 410 broken, the rest unchecked', () => {
  assert.equal(classify(200), 'ok');
  assert.equal(classify(301), 'ok');
  assert.equal(classify(404), 'broken');
  assert.equal(classify(410), 'broken');
  assert.equal(classify(403), 'unchecked');
  assert.equal(classify(429), 'unchecked');
  assert.equal(classify(503), 'unchecked');
});

test('urls: each URL gets a verdict, exit 1 only when one is broken', async () => {
  const server = createServer((req, res) => {
    res.statusCode = { '/ok': 200, '/gone': 404, '/bot': 403 }[req.url] || 500;
    res.end('x');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const run = (...urls) => new Promise((r) => execFile(process.execPath, [SCRIPT, 'urls', ...urls], (err, stdout) => r({ code: err ? err.code : 0, stdout })));
  try {
    const mixed = await run(`${base}/ok`, `${base}/gone`, `${base}/bot`);
    assert.equal(mixed.code, 1);
    assert.match(mixed.stdout, /^ok .*\/ok \(HTTP 200\)$/m);
    assert.match(mixed.stdout, /^broken .*\/gone \(HTTP 404\)$/m);
    assert.match(mixed.stdout, /^unchecked .*\/bot \(HTTP 403\)$/m);
    assert.equal((await run(`${base}/ok`, `${base}/bot`)).code, 0);
  } finally {
    server.close();
  }
});

test('classifyError: no such host is broken only without a proxy', () => {
  assert.equal(classifyError('ENOTFOUND', false), 'broken');
  assert.equal(classifyError('ENOTFOUND', true), 'unchecked');
  assert.equal(classifyError('ECONNRESET', false), 'unchecked');
  assert.equal(classifyError('UNABLE_TO_VERIFY_LEAF_SIGNATURE', false), 'unchecked');
});
