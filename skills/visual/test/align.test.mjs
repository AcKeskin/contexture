// node --test skills/visual/test/align.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { format, formatSizes, nearMisses, probe, sizeProbe, smallSizes } from '../align.mjs';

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

test('a box marked optical is not a near miss', () => {
  const col = [box('h2', 20, 0, 200, 30), box('p.a', 20, 40, 300, 20)];
  assert.equal(nearMisses([...col, box('play', 22, 70, 24, 24)]).length, 1, 'unmarked 2px nudge is flagged');
  assert.deepEqual(nearMisses([...col, box('play', 22, 70, 24, 24, { optical: true })]), [], 'marked nudge is not');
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

test('probe marks boxes inside data-optical', async (t) => {
  let chromium;
  try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { return t.skip('playwright not installed'); }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<body style="margin:0;padding:20px;font:16px sans-serif"><h2 style="margin:0 0 8px">Title</h2><p style="margin:0 0 8px">Body</p><p data-optical style="margin:0 0 0 2px">Off</p></body>');
    assert.deepEqual(nearMisses(await page.evaluate(probe, 500)), []);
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

const target = (sel, x, y, w, h) => ({ sel, kind: 'target', text: '', x, y, w, h });

test('size floor: small text and crowded small targets are listed', () => {
  const found = smallSizes([
    { sel: 'span.badge', kind: 'text', text: '3', px: 10, x: 0, y: 0, w: 8, h: 12 },
    { sel: 'p', kind: 'text', text: 'Body', px: 13, x: 0, y: 20, w: 40, h: 16 },
    target('button.a', 0, 100, 16, 16), target('button.b', 18, 100, 16, 16),
    target('button.ok', 0, 200, 80, 28),
  ]);
  assert.deepEqual(found.map((f) => [f.kind, f.sel]), [['target', 'button.a'], ['target', 'button.b'], ['text', 'span.badge']]);
  assert.match(formatSizes(found)[2], /^small text: span\.badge "3" is 10px, floor 11px$/);
});

test('size floor: a small target with room around it passes; a container is not a neighbor', () => {
  assert.deepEqual(smallSizes([target('a', 0, 0, 16, 16), target('b', 60, 0, 16, 16)]), []);
  assert.deepEqual(smallSizes([target('ul.list', 0, 0, 200, 200), target('li.opt', 10, 10, 18, 18)]), []);
  assert.deepEqual(smallSizes([{ sel: 'p', kind: 'text', text: 'x', px: 10, x: 0, y: 0, w: 1, h: 1 }], { minText: 10 }), []);
});

test('sizeProbe skips links in a sentence and measures a control by its label', async (t) => {
  let chromium;
  try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { return t.skip('playwright not installed'); }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<body style="margin:0;font:14px sans-serif">
      <p>Read the <a href="/x">guide</a> first.</p>
      <label style="display:block;padding:8px"><input type="checkbox"> Remember me</label>
      <button style="width:16px;height:16px;padding:0">x</button><button style="width:16px;height:16px;padding:0">y</button>
      <small style="font-size:9px">fine print</small></body>`);
    const lines = formatSizes(smallSizes(await page.evaluate(sizeProbe, 500)));
    assert.ok(!lines.some((l) => l.includes('guide')), 'inline link is exempt');
    assert.ok(!lines.some((l) => l.includes('label') || l.includes('input')), 'checkbox measured by its label');
    assert.equal(lines.filter((l) => l.startsWith('small target: button')).length, 2);
    assert.ok(lines.some((l) => /small text: small "fine print" is 9px/.test(l)));
  } finally {
    await browser.close();
  }
});

test('probe skips words set apart inside a sentence', async (t) => {
  let chromium;
  try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { return t.skip('playwright not installed'); }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<body style="margin:0;padding:20px;font:16px sans-serif;width:400px">
      <p>Open <a href="#">Settings</a> and turn on <strong>Autopilot</strong> to run tasks.</p>
      <p><a href="#" style="display:block">A link on its own</a></p></body>`);
    const texts = (await page.evaluate(probe, 500)).map((b) => b.text);
    assert.ok(!texts.includes('Settings') && !texts.includes('Autopilot'), texts.join('|'));
    assert.ok(texts.includes('A link on its own'));
  } finally {
    await browser.close();
  }
});
