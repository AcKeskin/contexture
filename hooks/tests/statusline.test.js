'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('child_process');
const path = require('path');

const SCRIPT = path.resolve(__dirname, '..', 'statusline.js');

function render(data) {
  const r = spawnSync(process.execPath, [SCRIPT], {
    input: JSON.stringify(data),
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  });
  return r.stdout;
}

const now = () => Math.floor(Date.now() / 1000);

test('no rate_limits: no plan segment', () => {
  const out = render({ model: { display_name: 'Opus' } });
  assert.strictEqual(out, 'Opus');
});

test('on pace to last: used % only', () => {
  // 5h window, 4h left (1h in), 10% used -> 50% at reset.
  const out = render({ rate_limits: { five_hour: { used_percentage: 10, resets_at: now() + 4 * 3600 } } });
  assert.strictEqual(out, '5h 10%');
});

test('running out before reset: says when', () => {
  // 1h in, 4h left, 50% used -> 100% after 1 more hour.
  const out = render({ rate_limits: { five_hour: { used_percentage: 50, resets_at: now() + 4 * 3600 } } });
  assert.match(out, /^5h 50% out in (59m|1h0m)$/);
});

test('too early in the window: no forecast', () => {
  // 7d window, 1 day in is over a tenth; 12h in is not.
  const out = render({ rate_limits: { seven_day: { used_percentage: 30, resets_at: now() + 6.5 * 86400 } } });
  assert.strictEqual(out, '7d 30%');
});

test('both windows, used up and missing fields', () => {
  const out = render({
    rate_limits: {
      five_hour: { used_percentage: 100, resets_at: now() + 600 },
      seven_day: { used_percentage: 'x', resets_at: now() + 86400 },
    },
  });
  assert.strictEqual(out, '5h 100%');
});

test('context: uses context_window_size, else guesses from the model id', () => {
  const fs = require('fs');
  const os = require('os');
  const tp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sl-')), 't.jsonl');
  fs.writeFileSync(tp, JSON.stringify({ message: { usage: { input_tokens: 100000 } } }) + '\n');
  const sized = render({ transcript_path: tp, model: { id: 'claude-opus-5-6' }, context_window: { context_window_size: 1000000 } });
  assert.match(sized, /ctx 10% \(900k left\)/);
  const old = render({ transcript_path: tp, model: { id: 'claude-opus-5-6' } });
  assert.match(old, /ctx 50% \(100k left\)/);
  const oneM = render({ transcript_path: tp, model: { id: 'claude-opus-5-6[1m]' } });
  assert.match(oneM, /ctx 10%/);
});
