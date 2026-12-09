// Run: node --test skills/cycle/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { pageText, hasQuote, sentencesWith } from '../quote-check.mjs';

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
});
