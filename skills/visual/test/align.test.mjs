// node --test skills/visual/test/align.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { format, nearMisses, probe } from '../align.mjs';

const box = (sel, x, y, w, h, extra = {}) => ({ sel, kind: 'box', text: '', x, y, w, h, ...extra });

test('a box 2px off a shared left edge is a near miss', () => {
  const misses = nearMisses([box('h2', 20, 0, 200, 30), box('p.a', 20, 40, 300, 20), box('p.b', 22, 70, 300, 20)]);
  assert.equal(misses.length, 1);
  assert.deepEqual([misses[0].edge, misses[0].outlier, misses[0].offset, misses[0].members], ['left', 'p.b', 2, 2]);
});

test('exact lines, clear gaps, lone pairs and nested boxes are not', () => {
  assert.deepEqual(nearMisses([box('a', 20, 0, 100, 20), box('b', 20, 30, 100, 20), box('c', 40, 60, 100, 20)]), []);
  assert.deepEqual(nearMisses([box('a', 20, 0, 100, 20), box('b', 22, 30, 100, 20)]), [], 'two boxes alone are not a line');
  assert.deepEqual(nearMisses([box('card', 10, 0, 300, 200), box('a', 10, 210, 100, 20), box('inner', 11, 10, 100, 20)]), [], 'inner box is inside card');
});

test('ragged text edges and text tops in a row are ignored', () => {
  const t = (sel, x, y, w, h, align = 'left') => box(sel, x, y, w, h, { kind: 'text', align });
  assert.deepEqual(nearMisses([t('p1', 20, 0, 180, 20), t('p2', 20, 30, 182, 20), t('p3', 20, 60, 181, 20)]), [], 'right edge of left-aligned text');
  const row = [box('btn1', 0, 0, 80, 32), box('btn2', 100, 0, 80, 32), t('label', 200, 2, 60, 28)];
  assert.deepEqual(nearMisses(row), [], 'label top differs but its middle sits on the row');
});

test('a box centred on the line is not off at its other edges', () => {
  const row = [box('a', 0, 0, 24, 24), box('b', 30, 0, 24, 24), box('small', 60, 2, 20, 20)];
  assert.deepEqual(nearMisses(row), [], 'smaller icon centred in a row');
  const col = [box('a', 0, 0, 100, 20), box('b', 0, 30, 100, 20), box('narrow', 2, 60, 96, 20)];
  assert.deepEqual(nearMisses(col), [], 'narrower box in a centred column');
  assert.equal(nearMisses([box('a', 0, 0, 24, 24), box('b', 30, 0, 24, 24), box('low', 60, 2, 24, 24)]).length, 1, 'same size, 2px low is still off');
});

test('one finding per box per direction, repeats counted', () => {
  const row = [box('a', 0, 0, 50, 30), box('b', 60, 0, 50, 30), box('c', 120, 1, 50, 30)];
  const misses = nearMisses(row);
  assert.equal(misses.length, 1);
  assert.match(format([...misses, ...misses])[0], /c is \+1px off .* \(x2\)$/);
});

test('probe measures a rendered page', async (t) => {
  let chromium;
  try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { return t.skip('playwright not installed'); }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<body style="margin:0;padding:20px;font:16px sans-serif"><h2 style="margin:0 0 8px">Title</h2><p style="margin:0 0 8px">Body</p><p style="margin:0 0 0 2px">Off</p></body>');
    const lines = format(nearMisses(await page.evaluate(probe, 500)));
    assert.equal(lines.length, 1);
    assert.match(lines[0], /^left: p:nth-of-type\(2\) "Off" is \+2px off 20px/);
  } finally {
    await browser.close();
  }
});

test('probe skips sr-only and 1px boxes and names repeated selectors by path', async (t) => {
  let chromium;
  try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { return t.skip('playwright not installed'); }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const icon = (s, extra = '') => `<span class="ico" style="width:${s}px;height:${s}px;${extra}"></span>`;
    await page.setContent(`<body style="margin:0;padding:20px;font:16px sans-serif">
      <style>.row{display:flex;align-items:center;gap:12px;height:40px}.ico{background:#333}
      .sr-only{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}</style>
      <div class="row">${icon(24)}${icon(24)}${icon(20)}<span class="sr-only">close menu</span></div>
      <div class="row">${icon(24)}${icon(24)}${icon(24, 'position:relative;top:2px')}</div>
      <hr style="border:0;border-top:1px solid #ccc;margin:0;width:300px"></body>`);
    const boxes = await page.evaluate(probe, 500);
    assert.ok(!boxes.some((b) => b.text === 'close menu' || b.sel === 'hr'), 'sr-only text and the 1px rule are skipped');
    assert.equal(new Set(boxes.map((b) => b.sel)).size, boxes.length, 'every box has its own name');
    const lines = format(nearMisses(boxes));
    assert.equal(lines.length, 1, lines.join('\n'));
    assert.match(lines[0], /^(top|bottom|center y): div\.row:nth-of-type\(2\) > span\.ico:nth-of-type\(3\) is \+2px off/);
  } finally {
    await browser.close();
  }
});
