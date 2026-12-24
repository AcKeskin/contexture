#!/usr/bin/env node
// Image helpers for looking closely: what size the model will see, crop and
// enlarge a region, split a tall image into parts that are not shrunk, and draw a
// labeled grid or numbered element marks so a finding can name a place.
//
//   node look.mjs size <png> [--tier standard|high]
//   node look.mjs crop <png> x,y,w,h --out <png> [--scale 2]
//   node look.mjs tile <png> --out <dir> [--tier standard|high] [--overlap 48]
//   node look.mjs grid <png> --out <png> [--cols 8] [--rows N]
//   node look.mjs marks <png> <boxes.json> --out <png> [--scale 1] [--list <marks.json>] [--max 60] [--min 12]
//
// Tiers follow the Claude vision docs (read 2026-12-23): standard = long edge 1568px
// and 1568 visual tokens; high (Claude 4.7 and later) = 2576px and 4784 tokens; a
// token is a 28x28px patch. `standard` is the default because it is safe on every model.
// boxes.json is what align.mjs --out writes: [{ sel, x, y, w, h }] in CSS pixels;
// --scale is the capture's device scale factor. Exit 2 on a bad argument.

import { readFileSync, writeFileSync, mkdirSync, realpathSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { installImageLibs } from './visual.mjs';

const require = createRequire(import.meta.url);
const PATCH = 28;
export const TIERS = { standard: { edge: 1568, tokens: 1568 }, high: { edge: 2576, tokens: 4784 } };

const tierOf = (name = 'standard') => {
  const t = TIERS[name];
  if (!t) throw new Error(`unknown tier "${name}" (standard or high)`);
  return t;
};
const tokensFor = (w, h) => Math.ceil(w / PATCH) * Math.ceil(h / PATCH);

/** The size the model sees: the largest aspect-preserving size within the tier's edge and token limits. */
export function seenSize(width, height, tier = 'standard') {
  const t = tierOf(tier);
  if (width <= t.edge && height <= t.edge && tokensFor(width, height) <= t.tokens) return { width, height, scale: 1, tokens: tokensFor(width, height) };
  const fits = (k) => tokensFor(Math.max(1, Math.floor(width * k)), Math.max(1, Math.floor(height * k))) <= t.tokens;
  let lo = 0;
  let hi = Math.min(t.edge / Math.max(width, height), 1);
  if (fits(hi)) lo = hi;
  for (let i = 0; i < 40 && lo < hi; i += 1) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid; else hi = mid;
  }
  const w = Math.max(1, Math.floor(width * lo));
  const h = Math.max(1, Math.floor(height * lo));
  return { width: w, height: h, scale: w / width, tokens: tokensFor(w, h) };
}

// --- pixels ---------------------------------------------------------------------------

// pngjs comes from npm ci in this folder; the first image command runs it.
const PNG = () => {
  installImageLibs();
  return require('pngjs').PNG;
};
export const readPng = (file) => PNG().sync.read(readFileSync(file));
export function writePng(file, img) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, PNG().sync.write(img));
}
const blank = (width, height) => new (PNG())({ width, height });

function setPx(img, x, y, [r, g, b]) {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = (y * img.width + x) * 4;
  img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
}

/** A region copied out and enlarged by nearest neighbour, so edges stay sharp. */
export function crop(img, { x, y, w, h }, scale = 2) {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const cw = Math.min(img.width - x0, Math.round(w));
  const ch = Math.min(img.height - y0, Math.round(h));
  if (cw <= 0 || ch <= 0) throw new Error(`region ${x},${y},${w},${h} is outside the ${img.width}x${img.height} image`);
  const s = Math.max(1, Math.round(scale));
  const out = blank(cw * s, ch * s);
  for (let oy = 0; oy < out.height; oy += 1) {
    for (let ox = 0; ox < out.width; ox += 1) {
      const si = ((y0 + Math.floor(oy / s)) * img.width + x0 + Math.floor(ox / s)) * 4;
      const di = (oy * out.width + ox) * 4;
      img.data.copy(out.data, di, si, si + 4);
    }
  }
  return { img: out, region: { x: x0, y: y0, w: cw, h: ch }, scale: s };
}

/** The largest whole scale up to `want` at which a w x h crop is not shrunk (at least 1). */
export function fitScale(w, h, want, tier = 'standard') {
  let s = Math.max(1, Math.round(want));
  while (s > 1 && seenSize(w * s, h * s, tier).scale < 1) s -= 1;
  return s;
}

/** Parts of the image that each fit the tier unshrunk, with their offsets so positions map back. */
export function tiles(width, height, tier = 'standard', overlap = 48) {
  const t = tierOf(tier);
  const tw = Math.min(width, t.edge);
  // Tallest part at this width whose tokens fit.
  let th = Math.min(height, t.edge);
  while (th > PATCH && tokensFor(tw, th) > t.tokens) th -= PATCH;
  const step = (len, size) => {
    if (len <= size) return [0];
    const starts = [];
    const stride = Math.max(1, size - overlap);
    for (let s = 0; s + size < len; s += stride) starts.push(s);
    starts.push(len - size);
    return starts;
  };
  const out = [];
  step(height, th).forEach((y, r) => step(width, tw).forEach((x, c) => out.push({ row: r + 1, col: c + 1, x, y, w: tw, h: th })));
  return out;
}

// 5x7 bitmap glyphs for labels: digits and capital letters, one row per string.
const GLYPHS = {
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], 1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'], 3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], 5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], 7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], 9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'], B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'], D: ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'], F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'], H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'], J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'], L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'], N: ['10001', '10001', '11001', '10101', '10011', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'], P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'], R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'], T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'], V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'], X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'], Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
};
const INK = [255, 0, 170];
const PAPER = [255, 255, 255];

/** A label on a white plate with an ink border, readable on any background. */
function label(img, text, x, y, px) {
  const { w, h } = labelSize(text, px);
  for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) {
    const edge = xx === 0 || yy === 0 || xx === w - 1 || yy === h - 1;
    setPx(img, x + xx, y + yy, edge ? INK : PAPER);
  }
  [...text].forEach((ch, k) => {
    const g = GLYPHS[ch];
    if (!g) return;
    g.forEach((row, ry) => [...row].forEach((bit, rx) => {
      if (bit !== '1') return;
      for (let a = 0; a < px; a += 1) for (let b = 0; b < px; b += 1) setPx(img, x + 2 * px + (k * 6 + rx) * px + a, y + 2 * px + ry * px + b, INK);
    }));
  });
}

const line = (img, x0, y0, x1, y1, thick) => {
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) {
    for (let t = 0; t < thick; t += 1) setPx(img, x0 === x1 ? x + t : x, y0 === y1 ? y + t : y, INK);
  }
};
const rect = (img, x, y, w, h, thick) => {
  line(img, x, y, x + w - 1, y, thick);
  line(img, x, y + h - thick, x + w - 1, y + h - thick, thick);
  line(img, x, y, x, y + h - 1, thick);
  line(img, x + w - thick, y, x + w - thick, y + h - 1, thick);
};
const glyphPx = (img) => Math.max(2, Math.round(Math.max(img.width, img.height) / 700));
const labelSize = (text, px) => ({ w: text.length * 6 * px + px * 3, h: 7 * px + px * 4 });
export const colName = (i) => (i < 26 ? String.fromCharCode(65 + i) : colName(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)));

/** Grid lines with a label per cell (A1 is top-left; letters are columns). Returns the cells. */
export function drawGrid(img, cols = 8, rows) {
  const cw = img.width / cols;
  const r = rows || Math.max(1, Math.round(img.height / cw));
  const ch = img.height / r;
  const px = glyphPx(img);
  const cells = [];
  for (let c = 1; c < cols; c += 1) line(img, Math.round(c * cw), 0, Math.round(c * cw), img.height - 1, px);
  for (let k = 1; k < r; k += 1) line(img, 0, Math.round(k * ch), img.width - 1, Math.round(k * ch), px);
  for (let k = 0; k < r; k += 1) for (let c = 0; c < cols; c += 1) {
    const name = `${colName(c)}${k + 1}`;
    const x = Math.round(c * cw);
    const y = Math.round(k * ch);
    label(img, name, x + px * 2, y + px * 2, px);
    cells.push({ cell: name, x, y, w: Math.round((c + 1) * cw) - x, h: Math.round((k + 1) * ch) - y });
  }
  return cells;
}

/** Numbered boxes on the elements, in the boxes' order; returns the number-to-selector list. */
export function drawMarks(img, boxes, { scale = 1, max = 60, min = 12 } = {}) {
  const px = glyphPx(img);
  const seen = new Set();
  const kept = [];
  for (const b of boxes) {
    const r = { x: Math.round(b.x * scale), y: Math.round(b.y * scale), w: Math.round(b.w * scale), h: Math.round(b.h * scale) };
    if (r.w < min || r.h < min) continue;
    if (r.x >= img.width || r.y >= img.height || r.x + r.w <= 0 || r.y + r.h <= 0) continue;
    // A box covering most of the frame (page, main wrapper) only hides the rest.
    if (r.w * r.h > 0.6 * img.width * img.height) continue;
    const key = `${r.x},${r.y},${r.w},${r.h}`;
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push({ sel: b.sel, ...r });
  }
  const shown = kept.slice(0, max);
  shown.forEach((m) => rect(img, m.x, m.y, m.w, m.h, Math.max(1, px - 1)));
  const list = shown.map((m, i) => {
    const n = String(i + 1);
    // Outside the box (above, else left of it), so the label never hides what it marks.
    const { w, h } = labelSize(n, px);
    const above = m.y - h >= 0;
    label(img, n, above ? Math.max(0, m.x) : Math.max(0, m.x - w), above ? m.y - h : Math.max(0, m.y), px);
    return { n: i + 1, sel: m.sel, x: m.x, y: m.y, w: m.w, h: m.h };
  });
  return { marks: list, omitted: kept.length - shown.length };
}

// --- entry ----------------------------------------------------------------------------

function flag(args, name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
}
const positional = (args) => args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
function parseRegion(s) {
  const n = String(s || '').split(',').map(Number);
  if (n.length !== 4 || n.some((v) => !Number.isFinite(v)) || n[2] <= 0 || n[3] <= 0) throw new Error(`region must be x,y,w,h, got "${s}"`);
  return { x: n[0], y: n[1], w: n[2], h: n[3] };
}
const need = (v, what) => {
  if (!v) throw new Error(`missing ${what}`);
  return v;
};

const USAGE = 'usage: look.mjs size <png> [--tier standard|high] | crop <png> x,y,w,h --out <png> [--scale 2] | tile <png> --out <dir> [--tier] [--overlap 48] | grid <png> --out <png> [--cols 8] [--rows N] | marks <png> <boxes.json> --out <png> [--scale 1] [--list <json>] [--max 60] [--min 12]';

export function main(argv) {
  const [cmd, ...rest] = argv;
  const pos = positional(rest);
  const tier = flag(rest, '--tier', 'standard');
  switch (cmd) {
    case 'size': {
      const img = readPng(need(pos[0], 'image'));
      const report = {};
      for (const name of Object.keys(TIERS)) report[name] = seenSize(img.width, img.height, name);
      const s = report[tier] || seenSize(img.width, img.height, tier);
      const lines = [`${img.width}x${img.height}: ${tier} tier sees ${s.width}x${s.height} (${s.tokens} tokens)`];
      if (s.scale < 1) lines.push(`shrunk to ${Math.round(s.scale * 100)}%: a 1px line becomes ${s.scale.toFixed(2)}px; crop or tile before judging small details`);
      console.log(JSON.stringify({ width: img.width, height: img.height, ...report }));
      for (const l of lines) console.error(l);
      return;
    }
    case 'crop': {
      const out = need(flag(rest, '--out'), '--out');
      const region = parseRegion(pos[1]);
      const r = crop(readPng(need(pos[0], 'image')), region, fitScale(region.w, region.h, Number(flag(rest, '--scale', 2)), tier));
      writePng(out, r.img);
      const s = seenSize(r.img.width, r.img.height, tier);
      console.log(JSON.stringify({ out, region: r.region, scale: r.scale, width: r.img.width, height: r.img.height, shrunk: s.scale < 1 }));
      return;
    }
    case 'tile': {
      const dir = need(flag(rest, '--out'), '--out');
      const img = readPng(need(pos[0], 'image'));
      const parts = tiles(img.width, img.height, tier, Number(flag(rest, '--overlap', 48)));
      const written = parts.map((p) => {
        const file = join(dir, `tile-r${p.row}c${p.col}.png`);
        writePng(file, crop(img, p, 1).img);
        return { file, ...p };
      });
      console.log(JSON.stringify({ tier, tiles: written }));
      return;
    }
    case 'grid': {
      const out = need(flag(rest, '--out'), '--out');
      const img = readPng(need(pos[0], 'image'));
      const rows = flag(rest, '--rows');
      const cells = drawGrid(img, Number(flag(rest, '--cols', 8)), rows ? Number(rows) : undefined);
      writePng(out, img);
      console.log(JSON.stringify({ out, cells }));
      return;
    }
    case 'marks': {
      const out = need(flag(rest, '--out'), '--out');
      const img = readPng(need(pos[0], 'image'));
      const boxes = JSON.parse(readFileSync(need(pos[1], 'boxes file'), 'utf8'));
      if (!Array.isArray(boxes)) throw new Error('boxes file must be a list of { sel, x, y, w, h }');
      const r = drawMarks(img, boxes, { scale: Number(flag(rest, '--scale', 1)), max: Number(flag(rest, '--max', 60)), min: Number(flag(rest, '--min', 12)) });
      writePng(out, img);
      const result = { out, ...r };
      if (flag(rest, '--list')) writeFileSync(flag(rest, '--list'), JSON.stringify(result, null, 2));
      console.log(JSON.stringify(result));
      return;
    }
    default:
      throw Object.assign(new Error(USAGE), { usage: true });
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(e.usage ? e.message : `look: ${e.message}`);
    process.exit(2);
  }
}
