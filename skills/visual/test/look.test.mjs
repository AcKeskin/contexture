// node --test skills/visual/test/look.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { seenSize, tiles, crop, fitScale, drawGrid, drawMarks, colName, readPng, writePng } from '../look.mjs';
import { installImageLibs } from '../visual.mjs';

installImageLibs();
const { PNG } = createRequire(import.meta.url)('pngjs');
const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'look.mjs');
const tmp = () => mkdtempSync(join(tmpdir(), 'look-'));
const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8' });

function image(w, h, at = () => [255, 255, 255]) {
  const img = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const [r, g, b] = at(x, y);
    const i = (y * w + x) * 4;
    img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  return img;
}
const px = (img, x, y) => [...img.data.subarray((y * img.width + x) * 4, (y * img.width + x) * 4 + 3)];

test('seen size matches the vision docs examples', () => {
  assert.deepEqual([seenSize(1920, 1080).width, seenSize(1920, 1080).height], [1456, 819]);
  assert.deepEqual([seenSize(1920, 1080, 'high').width, seenSize(1920, 1080, 'high').height], [1920, 1080]);
  assert.deepEqual([seenSize(3840, 2160, 'high').width, seenSize(3840, 2160, 'high').height], [2576, 1449]);
  assert.deepEqual([seenSize(1075, 1520).width, seenSize(1075, 1520).height], [924, 1307]);
  assert.equal(seenSize(1000, 1000).scale, 1);
  assert.throws(() => seenSize(10, 10, 'huge'), /unknown tier/);
});

test('every tile fits its tier unshrunk and the tiles cover the image', () => {
  for (const [w, h, tier] of [[1440, 6000, 'standard'], [2880, 1800, 'standard'], [1440, 9000, 'high']]) {
    const parts = tiles(w, h, tier);
    for (const p of parts) assert.equal(seenSize(p.w, p.h, tier).scale, 1, `${w}x${h} ${tier} tile ${p.row},${p.col}`);
    assert.equal(Math.max(...parts.map((p) => p.y + p.h)), h);
    assert.equal(Math.max(...parts.map((p) => p.x + p.w)), w);
  }
  assert.deepEqual(tiles(800, 600), [{ row: 1, col: 1, x: 0, y: 0, w: 800, h: 600 }]);
});

test('crop enlarges with sharp edges and clamps to the image', () => {
  const img = image(10, 10, (x) => (x < 5 ? [0, 0, 0] : [255, 255, 255]));
  const r = crop(img, { x: 3, y: 0, w: 4, h: 2 }, 3);
  assert.deepEqual([r.img.width, r.img.height], [12, 6]);
  assert.deepEqual(px(r.img, 5, 0), [0, 0, 0]);
  assert.deepEqual(px(r.img, 6, 0), [255, 255, 255], 'edge stays where it was, no blur');
  assert.deepEqual(crop(img, { x: 8, y: 8, w: 10, h: 10 }, 1).region, { x: 8, y: 8, w: 2, h: 2 });
  assert.throws(() => crop(img, { x: 20, y: 0, w: 2, h: 2 }), /outside/);
});

test('crop scale drops until the crop is not shrunk', () => {
  assert.equal(fitScale(200, 28, 3), 3);
  assert.equal(seenSize(920 * fitScale(920, 80, 2), 80 * fitScale(920, 80, 2)).scale, 1);
  assert.equal(fitScale(920, 80, 2), 1);
  assert.equal(fitScale(3000, 3000, 2), 1);
});

test('grid names cells column letter then row number', () => {
  const cells = drawGrid(image(400, 200), 4);
  assert.equal(cells.length, 8);
  assert.deepEqual(cells[0], { cell: 'A1', x: 0, y: 0, w: 100, h: 100 });
  assert.equal(cells.at(-1).cell, 'D2');
  assert.deepEqual([colName(0), colName(25), colName(26)], ['A', 'Z', 'AA']);
});

test('marks skip tiny, off-frame, frame-sized and duplicate boxes, and scale CSS pixels', () => {
  const boxes = [
    { sel: 'body', x: 0, y: 0, w: 400, h: 300 },
    { sel: 'h1', x: 20, y: 40, w: 100, h: 20 },
    { sel: 'h1 dup', x: 20, y: 40, w: 100, h: 20 },
    { sel: 'dot', x: 5, y: 5, w: 4, h: 4 },
    { sel: 'gone', x: 900, y: 0, w: 50, h: 50 },
    { sel: 'button', x: 20, y: 80, w: 60, h: 24 },
  ];
  const r = drawMarks(image(800, 600), boxes, { scale: 2 });
  assert.deepEqual(r.marks.map((m) => [m.n, m.sel]), [[1, 'h1'], [2, 'button']]);
  assert.deepEqual([r.marks[0].x, r.marks[0].w], [40, 200]);
  assert.equal(drawMarks(image(800, 600), boxes, { scale: 2, max: 1 }).omitted, 1);
});

test('CLI writes files, prints JSON and exits 2 on bad input', () => {
  const dir = tmp();
  const src = join(dir, 'page.png');
  writePng(src, image(300, 2000));
  const size = run('size', src);
  assert.equal(size.status, 0);
  assert.equal(JSON.parse(size.stdout).standard.scale < 1, true);
  assert.match(size.stderr, /shrunk/);
  assert.equal(run('crop', src, '0,0,100,50', '--out', join(dir, 'c.png')).status, 0);
  assert.equal(readPng(join(dir, 'c.png')).width, 200);
  const t = JSON.parse(run('tile', src, '--out', join(dir, 't')).stdout);
  assert.ok(t.tiles.length > 1 && t.tiles.every((x) => existsSync(x.file)));
  assert.equal(run('grid', src, '--out', join(dir, 'g.png')).status, 0);
  writeFileSync(join(dir, 'boxes.json'), JSON.stringify([{ sel: 'a', x: 10, y: 10, w: 50, h: 20 }]));
  assert.equal(run('marks', src, join(dir, 'boxes.json'), '--out', join(dir, 'm.png'), '--list', join(dir, 'm.json')).status, 0);
  assert.equal(JSON.parse(readFileSync(join(dir, 'm.json'), 'utf8')).marks[0].sel, 'a');
  assert.equal(run('crop', src, 'nope', '--out', join(dir, 'x.png')).status, 2);
  assert.equal(run('crop', src, '0,0,5,5').status, 2, 'no --out');
  assert.equal(run('wat').status, 2);
});
