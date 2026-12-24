#!/usr/bin/env node
// Measured alignment: find edges that are almost, but not exactly, on the same line.
//
//   node align.mjs <boxes.json> [--tol 3] [--sizes sizes.json]   from your own capture (see probe, sizeProbe)
//   node align.mjs --url <url> [--width 1280] [--tol 3] [--out boxes.json] [--min-text 11] [--min-target 24]
//
// A 1-3px miss is what a reader sees as "off" without knowing why; exact lines and
// clear gaps are fine. Only boxes in the same column (left, right, center x) or the
// same row (top, bottom, center y) are compared, and never a box with one it contains.
// Text is measured by its ink (the text's own box), not its element's padding box.
// A box inside `data-optical` is nudged by eye on purpose (a play icon, a round shape):
// it is never reported as off a line.
// It also lists text and click targets under the size floor (ui-floor-sizes): text under 11px,
// targets under 24x24px with less than 24px clear around them (WCAG 2.2 target size).
// Exit 1 when a near miss or an undersized item is found. From pritamux/gridlines probe.js (MIT, read 2026-11-23).

import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const DEFAULT_TOL = 3;
const MIN_TEXT = 11;
const MIN_TARGET = 24;
// Under this, a gap is subpixel rounding, not a miss.
const EXACT = 0.75;
const MAX_BOXES = 1500;

// Runs in the page: page.evaluate(probe). Self-contained on purpose.
export function probe(max = 1500) {
  const out = [];
  const els = [];
  const name = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) return `${s}#${el.id}`;
    const cls = [...el.classList].slice(0, 2);
    if (cls.length) s += '.' + cls.join('.');
    const p = el.parentElement;
    if (p) {
      const same = [...p.children].filter((c) => c.tagName === el.tagName);
      if (same.length > 1) s += `:nth-of-type(${same.indexOf(el) + 1})`;
    }
    return s;
  };
  const path = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.body; e = e.parentElement) parts.unshift(name(e));
    return parts.join(' > ');
  };
  // sr-only and clipped-away content: the element or an ancestor clips it to 1px or less.
  const clipped = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      const c = cs.clip.match(/^rect\((-?[\d.]+)px,? (-?[\d.]+)px,? (-?[\d.]+)px,? (-?[\d.]+)px\)$/);
      if (c && (c[2] - c[4] <= 1 || c[3] - c[1] <= 1)) return true;
      if (/^inset\((50|100)%\)$/.test(cs.clipPath)) return true;
      const r = e.getBoundingClientRect();
      if (cs.overflow !== 'visible' && (r.width <= 1 || r.height <= 1)) return true;
    }
    return false;
  };
  const visible = (el, r) => {
    if (r.width <= 1 || r.height <= 1) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && Number(cs.opacity) > 0 && !clipped(el);
  };
  for (const el of document.body.querySelectorAll('*')) {
    if (out.length >= max) break;
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'BR'].includes(el.tagName)) continue;
    const r = el.getBoundingClientRect();
    if (!visible(el, r)) continue;
    const text = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
    let box = r;
    let kind = 'box';
    let align;
    // A word set apart inside a sentence (a link, bold, code) follows the sentence, not a grid.
    const inSentence = text.length && getComputedStyle(el).display === 'inline' &&
      [...(el.parentElement?.childNodes ?? [])].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (inSentence) continue;
    if (text.length) {
      const range = document.createRange();
      range.setStartBefore(text[0]);
      range.setEndAfter(text[text.length - 1]);
      box = range.getBoundingClientRect();
      kind = 'text';
      align = getComputedStyle(el).textAlign;
    } else {
      const cs = getComputedStyle(el);
      const painted = /^(IMG|SVG|INPUT|BUTTON|SELECT|TEXTAREA|VIDEO|CANVAS)$/i.test(el.tagName) ||
        cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.backgroundImage !== 'none' ||
        parseFloat(cs.borderTopWidth) + parseFloat(cs.borderLeftWidth) > 0 || cs.boxShadow !== 'none';
      if (!painted) continue;
    }
    if (box.width <= 1 || box.height <= 1) continue;
    els.push(el);
    out.push({
      sel: name(el), kind, ...(align ? { align } : {}), ...(el.closest('[data-optical]') ? { optical: true } : {}),
      text: text.map((n) => n.textContent.trim()).join(' ').slice(0, 30),
      x: box.left + scrollX, y: box.top + scrollY, w: box.width, h: box.height,
    });
  }
  // Two boxes with one selector (the same icon in each row) get their full path.
  const uses = new Map();
  for (const b of out) uses.set(b.sel, (uses.get(b.sel) ?? 0) + 1);
  out.forEach((b, i) => { if (uses.get(b.sel) > 1) b.sel = path(els[i]); });
  return out;
}

const EDGES = {
  left: (b) => b.x,
  right: (b) => b.x + b.w,
  'center x': (b) => b.x + b.w / 2,
  top: (b) => b.y,
  bottom: (b) => b.y + b.h,
  'center y': (b) => b.y + b.h / 2,
};
const COLUMN = new Set(['left', 'right', 'center x']);
// A line of text has one true vertical edge: the one it is aligned to. The other is ragged.
const RAGGED = { left: ['right', 'center x'], start: ['right', 'center x'], justify: ['center x'], right: ['left', 'center x'], end: ['left', 'center x'], center: ['left', 'right'] };
const measured = (b, edge) => b.kind !== 'text' || !(RAGGED[b.align ?? 'left'] ?? []).includes(edge);

const overlap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > 0;
const contains = (a, b) => a.x <= b.x + EXACT && a.y <= b.y + EXACT && a.x + a.w >= b.x + b.w - EXACT && a.y + a.h >= b.y + b.h - EXACT;

// Near misses: [{ edge, line, at, members, outlier, offset }], biggest groups first.
export function nearMisses(boxes, tol = DEFAULT_TOL) {
  const list = boxes.slice(0, MAX_BOXES);
  const found = new Map();
  for (const [edge, at] of Object.entries(EDGES)) {
    const column = COLUMN.has(edge);
    // Column edges: stacked boxes (overlap across, not down). Row edges: side by side.
    const comparable = (a, b) => {
      if (!measured(a, edge) || !measured(b, edge) || contains(a, b) || contains(b, a)) return false;
      // In a row, text lines up on its middle: font sizes move its top and bottom.
      if (!column && edge !== 'center y' && (a.kind === 'text' || b.kind === 'text')) return false;
      const across = overlap(a.x, a.x + a.w, b.x, b.x + b.w);
      const down = overlap(a.y, a.y + a.h, b.y, b.y + b.h);
      return column ? across && !down : down && !across;
    };
    const exact = list.map(() => 0);
    const near = [];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (!comparable(list[i], list[j])) continue;
        const d = Math.abs(at(list[i]) - at(list[j]));
        if (d <= EXACT) { exact[i]++; exact[j]++; } else if (d <= tol) near.push([i, j]);
      }
    }
    for (const [i, j] of near) {
      // The box with more exact partners holds the line; the other is off it.
      const [line, off] = exact[i] >= exact[j] ? [i, j] : [j, i];
      // Marked as an optical nudge: off the measured line on purpose.
      if (list[off].optical) continue;
      // Two boxes a hair apart happens by chance on any busy page; a line needs 2 boxes on it.
      if (exact[line] === 0) continue;
      // Centred on the line's box (an icon in a centred row or column): its other edges may differ.
      const centre = column ? EDGES['center x'] : EDGES['center y'];
      if (!edge.startsWith('center') && Math.abs(centre(list[off]) - centre(list[line])) <= EXACT) continue;
      // Inside a box that sits on the line: an inset (border, padding), not a miss.
      if (list.some((k) => k !== list[off] && contains(k, list[off]) && Math.abs(at(k) - at(list[line])) <= EXACT)) continue;
      // One finding per box per direction: a box 1px low is off at top, bottom and center.
      const key = `${column ? 'column' : 'row'}|${off}`;
      const offset = Math.round((at(list[off]) - at(list[line])) * 10) / 10;
      const prev = found.get(key);
      if (prev && prev.members >= exact[line] + 1) continue;
      found.set(key, { edge, at: Math.round(at(list[line]) * 10) / 10, line: list[line].sel, members: exact[line] + 1, outlier: list[off].sel, text: list[off].text, offset });
    }
  }
  return [...found.values()].sort((a, b) => b.members - a.members || Math.abs(a.offset) - Math.abs(b.offset));
}

// Runs in the page: page.evaluate(sizeProbe). Self-contained on purpose. Items:
// { sel, kind: 'target' | 'text', text, x, y, w, h, px? }. A link inside a sentence is not a
// target (WCAG exempts it); a control inside a <label> is measured as the label.
export function sizeProbe(max = 1500) {
  const CLICK = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=tab],[role=checkbox],[role=radio],[role=switch],[role=menuitem],[role=option],[tabindex]:not([tabindex="-1"])';
  const name = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) return `${s}#${el.id}`;
    const cls = [...el.classList].slice(0, 2);
    return cls.length ? `${s}.${cls.join('.')}` : s;
  };
  const shown = (el, r) => {
    if (r.width < 1 || r.height < 1) return false;
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      if (/^inset\((50|100)%\)$/.test(cs.clipPath) || /^rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)$/.test(cs.clip)) return false;
    }
    return true;
  };
  const inSentence = (el) => el.tagName === 'A' && getComputedStyle(el).display === 'inline'
    && [...el.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const out = [];
  const seen = new Set();
  for (const el of document.body.querySelectorAll(CLICK)) {
    if (out.length >= max) break;
    if (inSentence(el)) continue;
    const target = el.closest('label') ?? el;
    if (seen.has(target)) continue;
    seen.add(target);
    const r = target.getBoundingClientRect();
    if (!shown(target, r)) continue;
    out.push({ sel: name(target), kind: 'target', text: (target.innerText || target.getAttribute('aria-label') || '').trim().slice(0, 30), x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height });
  }
  for (const el of document.body.querySelectorAll('*')) {
    if (out.length >= max) break;
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(el.tagName)) continue;
    const text = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
    if (!text.length) continue;
    const r = el.getBoundingClientRect();
    if (!shown(el, r)) continue;
    out.push({ sel: name(el), kind: 'text', text: text.map((n) => n.textContent.trim()).join(' ').slice(0, 30), px: parseFloat(getComputedStyle(el).fontSize), x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height });
  }
  return out;
}

// Distance from a point to a box; 0 inside it.
const distance = (px, py, b) => Math.hypot(Math.max(b.x - px, 0, px - (b.x + b.w)), Math.max(b.y - py, 0, py - (b.y + b.h)));

/**
 * Items under the size floor: [{ sel, text, kind, size, min }].
 * A target under `minTarget` passes when a circle of that diameter on its center reaches no
 * other target and no other small target's circle (the WCAG 2.2 spacing exception).
 */
export function smallSizes(items, { minText = MIN_TEXT, minTarget = MIN_TARGET } = {}) {
  const out = [];
  const targets = items.filter((i) => i.kind === 'target');
  const small = targets.filter((t) => Math.min(t.w, t.h) < minTarget - 0.5);
  const centre = (t) => [t.x + t.w / 2, t.y + t.h / 2];
  const r = minTarget / 2;
  for (const t of small) {
    const [cx, cy] = centre(t);
    // A target that holds another (a focusable list around its options) is a container, not a neighbor.
    const near = (o) => o !== t && !contains(o, t) && !contains(t, o);
    const crowded = targets.some((o) => near(o) && distance(cx, cy, o) < r)
      || small.some((o) => near(o) && Math.hypot(cx - centre(o)[0], cy - centre(o)[1]) < minTarget);
    if (crowded) out.push({ sel: t.sel, text: t.text, kind: 'target', size: `${Math.round(t.w)}x${Math.round(t.h)}px`, min: `${minTarget}px` });
  }
  for (const t of items) {
    if (t.kind === 'text' && t.px < minText - 0.05) out.push({ sel: t.sel, text: t.text, kind: 'text', size: `${t.px}px`, min: `${minText}px` });
  }
  return out;
}

export function formatSizes(found) {
  const lines = found.map((f) => `${f.kind === 'text' ? 'small text' : 'small target'}: ${f.sel}${f.text ? ` "${f.text}"` : ''} is ${f.size}, floor ${f.min}`);
  const counts = new Map();
  for (const l of lines) counts.set(l, (counts.get(l) ?? 0) + 1);
  return [...counts].map(([l, n]) => (n > 1 ? `${l} (x${n})` : l));
}

// One line per distinct miss; repeats (the same icon in each row) get a count.
export function format(misses) {
  const lines = misses.map((m) => `${m.edge}: ${m.outlier}${m.text ? ` "${m.text}"` : ''} is ${m.offset > 0 ? '+' : ''}${m.offset}px off ${m.at}px, where ${m.line} and ${m.members - 1} more sit`);
  const counts = new Map();
  for (const l of lines) counts.set(l, (counts.get(l) ?? 0) + 1);
  return [...counts].map(([l, n]) => (n > 1 ? `${l} (x${n})` : l));
}

async function capture(url, width) {
  let chromium;
  try {
    // require honours NODE_PATH, where a global playwright usually is; import does not.
    ({ chromium } = createRequire(import.meta.url)('playwright'));
  } catch {
    throw new Error('playwright is not installed here: capture boxes in your own test with page.evaluate(probe) and pass the file');
  }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(url, { waitUntil: 'networkidle' });
    return { boxes: await page.evaluate(probe, MAX_BOXES), sizes: await page.evaluate(sizeProbe, MAX_BOXES) };
  } finally {
    await browser.close();
  }
}

function flag(args, name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
}

async function main(args) {
  const json = args.includes('--json');
  const tol = Number(flag(args, '--tol', DEFAULT_TOL));
  const url = flag(args, '--url');
  const file = args.find((a, i) => !a.startsWith('--') && (i === 0 || !args[i - 1].startsWith('--') || args[i - 1] === '--json'));
  if (!url && !file) throw Object.assign(new Error('no boxes file or --url given'), { code: 'usage' });
  const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
  const got = url ? await capture(url, Number(flag(args, '--width', 1280))) : { boxes: read(file), sizes: flag(args, '--sizes') ? read(flag(args, '--sizes')) : null };
  if (url && flag(args, '--out')) writeFileSync(flag(args, '--out'), JSON.stringify(got.boxes, null, 2));
  const misses = nearMisses(got.boxes, tol);
  const small = got.sizes ? smallSizes(got.sizes, { minText: Number(flag(args, '--min-text', MIN_TEXT)), minTarget: Number(flag(args, '--min-target', MIN_TARGET)) }) : [];
  if (misses.length || small.length) process.exitCode = 1;
  if (json) {
    console.log(JSON.stringify({ ok: true, data: { boxes: got.boxes.length, tol, nearMisses: misses, small: got.sizes ? small : null } }, null, 2));
    return;
  }
  const lines = format(misses);
  for (const line of lines) console.log(line);
  console.log(`${got.boxes.length} boxes, ${lines.length} near misses (1-${tol}px)`);
  if (got.sizes) {
    const sizeLines = formatSizes(small);
    for (const line of sizeLines) console.log(line);
    console.log(`${sizeLines.length} under the size floor`);
  }
}

const USAGE = 'usage: align.mjs <boxes.json> [--tol 3] [--sizes sizes.json] | --url <url> [--width 1280] [--out boxes.json] [--min-text 11] [--min-target 24] [--json]';

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  main(args).catch((e) => {
    // --json reply (docs/reference.md): {ok: true, data} or {ok: false, error: {code, message, hint}}.
    const code = e.code === 'usage' ? 'usage' : 'run';
    const hint = code === 'usage' ? USAGE : /playwright/.test(e.message) ? 'npm i -g playwright, or pass a boxes file' : 'check the boxes file is the JSON align.mjs --out writes';
    if (args.includes('--json')) console.log(JSON.stringify({ ok: false, error: { code, message: e.message, hint } }, null, 2));
    else console.error(code === 'usage' ? USAGE : `align: ${e.message}`);
    process.exit(2);
  });
}
