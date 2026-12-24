#!/usr/bin/env node
// slop-ok-file: this file holds the patterns it looks for.
// Code check for UI tells: the ones in contract-defaults.json that show in source (gradient text,
// purple-blue gradients, glow, glass, bounce, reflex fonts, emoji icons, buzzword copy, made-up
// stats) plus the ui-craft rules a grep can see (focus outline removed, transition: all, animation with no
// reduced-motion rule in the project, clickable div, placeholder as label, native alert/confirm, OK / click here / oops copy). Layout tells (card rows, centering, hierarchy) need eyes: the critic.
// No contract needed; a contract's `tells_off` is respected. No dependencies.
//
// Usage: node slop.mjs <repo> [paths...] [--since <ref>] [--json]
//   --since <ref>   only lines added since <ref> (working tree, untracked files whole)
// A line (or the line above it) holding `slop-ok: <why>` is skipped; the reason is required.
// `slop-ok-file: <why>` in a file's first 5 lines skips the file (generated or vendored code).
// A walk skips test, story and fixture files; name one as a path to check it anyway.
// Exit 0 clean, 1 findings, 2 error.
// Idea and several patterns from mocasus/unprompted slop-audit.mjs (MIT); ids follow our tells.

import { existsSync, readFileSync, readdirSync, statSync, realpathSync } from 'node:fs';
import { join, relative, extname, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const TELLS = JSON.parse(readFileSync(join(HERE, 'contract-defaults.json'), 'utf8')).tells;

const EXTS = new Set(['.css', '.scss', '.sass', '.less', '.html', '.htm', '.jsx', '.tsx', '.js', '.ts', '.mjs', '.vue', '.svelte', '.astro', '.mdx']);
const MARKUP = new Set(['.html', '.htm', '.jsx', '.tsx', '.vue', '.svelte', '.astro', '.mdx']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'coverage', '.next', '.nuxt', '.svelte-kit', '.output', 'vendor', 'target', '.claude', '.turbo', '.cache']);
// Test, story and fixture files: skipped by a walk, and copy rules never apply to them.
const NOT_SHIPPED = /(^|\/)(__tests__|tests?|fixtures?|stories|e2e)\/|\.(test|spec|stories)\.[a-z]+$/;

export const RULES = {
  'ui-int-focus': 'Every interactive element has a visible :focus-visible style; never remove an outline without a replacement; no positive tabindex.',
  'ui-int-no-transition-all': 'No `transition: all`; animate named properties.',
  'ui-motion-reduced': 'Animations need a `prefers-reduced-motion` rule somewhere in the project: drop movement, keep short fades.',
  'ui-int-real-controls': 'Buttons for actions, links for navigation; never a clickable div.',
  'ui-int-forms': 'Inputs have labels; a placeholder is not a label.',
  'ui-int-alerts': 'No native alert() or confirm(): they cannot name the action. Show information inline; a confirm names its action.',
  'ui-floor-copy': 'Buttons and links name their action (not "OK" or "Click here"); errors never say "Oops".',
  'ui-floor-de-emphasis': 'Fade text with a muted color token, not opacity (fine for disabled controls and motion).',
};

// --- colors --------------------------------------------------------------------------------

const TW_FAMILY = { purple: 'purple', violet: 'purple', indigo: 'purple', fuchsia: 'pink', pink: 'pink', blue: 'blue', sky: 'blue', cyan: 'blue' };

function hexToHsl(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hue = (hue * 60 + 360) % 360;
  return { h: hue, s, l };
}

/** Hue family of a saturated color: blue, purple, pink or other. Grays and near-whites are null. */
function family({ h, s, l }) {
  if (s < 0.35 || l < 0.12 || l > 0.92) return null;
  if (h >= 185 && h < 235) return 'blue';
  if (h >= 235 && h < 300) return 'purple';
  if (h >= 300 && h < 345) return 'pink';
  return 'other';
}

/** Hue families of every color written on a line: hex, rgb(), hsl(), Tailwind color classes. */
export function colorFamilies(line) {
  const out = [];
  for (const m of line.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) out.push(family(hexToHsl(m[0])));
  for (const m of line.matchAll(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/gi)) {
    out.push(family(hexToHsl(`#${[m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`)));
  }
  for (const m of line.matchAll(/hsla?\(\s*([\d.]+)(?:deg)?[,\s]+([\d.]+)%[,\s]+([\d.]+)%/gi)) out.push(family({ h: Number(m[1]), s: Number(m[2]) / 100, l: Number(m[3]) / 100 }));
  for (const m of line.matchAll(/\b(?:from|via|to|shadow|bg|text|border|ring)-(purple|violet|indigo|fuchsia|pink|blue|sky|cyan)-(\d{3})\b/g)) out.push(TW_FAMILY[m[1]]);
  return out.filter(Boolean);
}

const isSaturated = (line) => colorFamilies(line).length > 0;

// --- detectors -------------------------------------------------------------------------------
// Each: { id, kind: 'tell' | 'rule', test(line, ctx) } -> truthy to flag. ctx: { ext, file, content, markup, shipped }.

const GRADIENT = /linear-gradient|radial-gradient|conic-gradient|\bbg-gradient-to-|\bbg-linear-|\bbg-radial|\bfrom-[a-z]+-\d{3}\b/;
const BUZZ = /\b(streamlin(e|es|ed|ing)|empower(s|ing)?|supercharge[sd]?|seamless(ly)?|world-class|revolutioni[sz]e[sd]?|unleash(es|ed)?|cutting-edge|next-gen(eration)?|game-?chang(er|ing)|effortless(ly)?|unlock the power|elevate your|all-in-one platform|paradigm shift)\b/i;
const PUNCHLINE = /\b[A-Z][\w'-]*(?:\s+[\w'-]+){0,3}\.\s+No\s+[\w'-]+(?:\s+[\w'-]+){0,2}\./;
const STATS = [
  /\b(trusted|loved|used)\s+by\s+(over\s+)?\d[\d,.]*\s*[kKmM+]*\s*(\w+\s+)?(teams|developers|companies|users|customers|businesses|people)\b/i,
  /\b\d+(\.\d+)?x\s+(faster|more\s+\w+|better|cheaper|productivity)\b/i,
  /\b99\.9+\s*%/,
  /\b\d{1,3}(,\d{3})+\s*%/,
  /\bjoin\s+\d[\d,.]*\s*[kKmM+]*\s+(happy\s+)?(users|developers|teams|customers)\b/i,
];
const PLACEHOLDER = /\blorem ipsum\b|\bacme (corp|inc)\b|\bjohn doe\b|\bjane doe\b/i;
// A button that says OK, a "click here" link, an "Oops" error: in markup or a string.
const VAGUE_COPY = />\s*(OK|Okay)\s*<\/(button|Button)\b|\bclick here\b|\b(oops|whoops|uh-oh)\b/i;
const EMOJI = /(?![©®™↔-↙↩↪])\p{Extended_Pictographic}/u;
const REFLEX = /\b(Inter|Roboto|Geist|Space Grotesk)\b/;

// Movement: keyframes, a named animation, a transform transition, a Tailwind animate- class (spin is progress, kept under reduced motion).
const MOTION = /@keyframes\s+[\w-]|\banimation(-name)?\s*:\s*(?!none\b)[\w-]|\btransition(-property)?\s*:[^;]*\b(transform|translate|scale|rotate)\b|(^|[\s"'`])animate-(?!spin\b|none\b)[a-z]/;
export const REDUCE = /prefers-reduced-motion|useReducedMotion|reducedMotion|motion-reduce:|motion-safe:/;

const DETECTORS = [
  { id: 'gradient-text', kind: 'tell', test: (l) => /\bbg-clip-text\b|background-clip:\s*text/i.test(l) },
  {
    id: 'purple-hero-gradient', kind: 'tell',
    test: (l) => {
      if (!GRADIENT.test(l)) return false;
      const f = new Set(colorFamilies(l));
      return f.has('purple') && (f.has('blue') || f.has('pink'));
    },
  },
  {
    id: 'glow-halo', kind: 'tell',
    test: (l) => {
      // A colored shadow with no offset and a wide blur, a colored radial gradient, or a blurred round blob.
      const glow = l.match(/(?:box|text)-shadow:\s*0(?:px)?\s+0(?:px)?\s+(\d+)px/i) || l.match(/drop-shadow-\[0_0_(\d+)px/);
      if (glow && Number(glow[1]) >= 16 && isSaturated(l)) return true;
      if (/\bshadow-(?:purple|violet|indigo|fuchsia|pink|blue|sky|cyan|emerald|teal|green|amber|orange|rose|red)-\d{3}(\/\d+)?\b/.test(l)) return true;
      if (/radial-gradient/.test(l) && isSaturated(l) && /transparent|rgba|\/\s*0?\.\d|0\)/.test(l)) return true;
      return /\bblur-(2xl|3xl|\[\d{2,}px\])\b/.test(l) && /\brounded-full\b/.test(l) && /\b(absolute|pointer-events-none|-z-10)\b/.test(l);
    },
  },
  {
    id: 'glassmorphism', kind: 'tell',
    // One blurred overlay behind a dialog is fine; blur on two or more surfaces in a file is decoration.
    test: (l, ctx) => /\bbackdrop-blur\b|backdrop-filter:\s*blur/i.test(l) && (ctx.content.match(/\bbackdrop-blur|backdrop-filter:\s*blur/gi) || []).length >= 2,
  },
  { id: 'gradient-buttons', kind: 'tell', test: (l) => /<button\b|<Button\b|\bbtn\b|button\s*\{/.test(l) && GRADIENT.test(l) },
  {
    id: 'bounce-easing', kind: 'tell',
    test: (l) => {
      if (/\banimate-bounce\b|\b(easeOutBack|easeInOutBack|easeInBack|backOut|backInOut|easeOutElastic|easeInOutElastic|elastic(Out|In)?|easeOutBounce|bounceOut)\b/.test(l)) return true;
      const cb = l.match(/cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/);
      return Boolean(cb) && [cb[2], cb[4]].some((y) => Number(y) > 1 || Number(y) < 0);
    },
  },
  {
    id: 'floating-motion', kind: 'tell',
    test: (l) => /@keyframes\s+(float|floating|bob|bobbing|drift|hover-float)\b|\banimate-(float|bob|drift)\b/.test(l)
      || (/\by:\s*\[\s*0\s*,\s*-?\d+\s*,\s*0\s*\]/.test(l) && /Infinity/.test(l)),
  },
  {
    id: 'fake-liveness', kind: 'tell',
    test: (l) => /\banimate-ping\b|@keyframes\s+(blink|caret|typing)\b/.test(l) || (/\banimate-pulse\b/.test(l) && /\brounded-full\b/.test(l) && /\b[wh]-(1|1\.5|2|2\.5|3)\b/.test(l)),
  },
  {
    id: 'reflex-font', kind: 'tell',
    test: (l) => (/font-family\s*:\s*["']?(Inter|Roboto|Geist|Space Grotesk)\b/i.test(l))
      || (/from\s+["'](next\/font\/google|@fontsource\/|geist\/font)/.test(l) && REFLEX.test(l))
      || /fonts\.googleapis\.com\/css2?\?family=(Inter|Roboto|Geist|Space\+Grotesk)\b/.test(l)
      || /\bfont-\['?(Inter|Roboto|Geist|Space_Grotesk)/.test(l),
  },
  {
    id: 'serif-accent-word', kind: 'tell',
    // One word in a sans heading switched to italic serif: <h1>Build <em class="font-serif italic">faster</em></h1>.
    // Only on a heading line: an italic serif pull quote is not the tell.
    test: (l, ctx) => ctx.markup && /<h[1-6]\b/.test(l) && /<(em|i|span)\b[^>]*\b(font-serif\b[^>]*\bitalic|italic\b[^>]*\bfont-serif)\b/.test(l),
  },
  { id: 'emoji-icons', kind: 'tell', test: (l, ctx) => ctx.markup && ctx.shipped && EMOJI.test(l) },
  {
    id: 'eyebrow-labels', kind: 'tell',
    // Tailwind: tiny uppercase wide-tracked text, two or more times in one file.
    test: (l, ctx) => /\buppercase\b/.test(l) && /\btracking-(wide|wider|widest|\[0?\.\d+em\])\b/.test(l) && /\btext-(xs|\[1[0-2]px\]|\[0?\.[67]\d*rem\])\b/.test(l)
      && (ctx.content.match(/\buppercase\b[^"'`\n]*\btracking-(wide|wider|widest|\[)/g) || []).length >= 2,
  },
  {
    id: 'numbered-sections', kind: 'tell',
    test: (l, ctx) => ctx.markup && />\s*0[1-9]\.?\s*</.test(l) && new Set(ctx.content.match(/>\s*0[1-9]\.?\s*</g) || []).size >= 3,
  },
  {
    id: 'side-stripe', kind: 'tell',
    test: (l) => /\bborder-l-(4|8|\[[3-9]px\])\b/.test(l) || /border-(left|inline-start)\s*:\s*([3-9]|\d{2})px\s+solid\s+(?!transparent)/i.test(l),
  },
  {
    id: 'decorative-grid', kind: 'tell',
    test: (l) => /repeating-(linear|radial)-gradient/.test(l) || /\bbg-(grid|dots?|dot-pattern|grid-pattern)\b/.test(l)
      || (/linear-gradient\(\s*(to right|90deg)/.test(l) && /\b1px\b/.test(l) && /transparent/.test(l)),
  },
  {
    id: 'heavy-shadows', kind: 'tell',
    test: (l) => /\bshadow-2xl\b/.test(l) || (() => {
      const m = l.match(/box-shadow:\s*-?\d+(?:px)?\s+(\d+)px\s+(\d+)px[^;]*rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*(0?\.\d+|1)/i);
      return Boolean(m) && Number(m[2]) >= 40 && Number(m[3]) >= 0.3;
    })(),
  },
  { id: 'buzzword-copy', kind: 'tell', test: (l, ctx) => ctx.shipped && !ctx.cssOnly && (BUZZ.test(l) || PUNCHLINE.test(l)) },
  { id: 'invented-stats', kind: 'tell', test: (l, ctx) => ctx.shipped && !ctx.cssOnly && (STATS.some((re) => re.test(l)) || PLACEHOLDER.test(l)) },
  {
    id: 'ui-int-focus', kind: 'rule',
    test: (l, ctx) => ((/\boutline-none\b|outline\s*:\s*(none|0)\b/.test(l) && !/focus-visible|focus:ring|focus:outline-|:focus-visible|focus-visible:|focus:shadow-/.test(ctx.content)
      && !/:focus\b[^{}]*\{[^}]*\bbox-shadow\s*:/.test(ctx.content))
      || /\btab[iI]ndex\s*=\s*(["'][1-9]\d*["']|\{\s*[1-9]\d*\s*\})/.test(l)),
  },
  { id: 'ui-int-no-transition-all', kind: 'rule', test: (l) => /\btransition-all\b|transition(-property)?\s*:\s*all\b/.test(l) },
  // Once per file, and only when no file in the project handles reduced motion.
  {
    id: 'ui-motion-reduced', kind: 'rule',
    test: (l, ctx) => {
      if (!ctx.shipped || ctx.hasReduce || ctx.motionFound || !MOTION.test(l)) return false;
      ctx.motionFound = true;
      return true;
    },
  },
  {
    id: 'ui-int-real-controls', kind: 'rule',
    test: (l, ctx) => ctx.markup && /<(div|span|li|img)\b[^>]*\s(onClick|@click|on:click|v-on:click)\s*=/.test(l) && !/\brole\s*=\s*["']button["']/.test(l),
  },
  {
    id: 'ui-int-forms', kind: 'rule',
    test: (l, ctx) => ctx.markup && /<input\b[^>]*\bplaceholder=/i.test(l) && !/type=["'](hidden|submit|button)["']/.test(l)
      && !/aria-label(ledby)?=|\bid=/.test(l) && !/<label\b|aria-label/.test(ctx.content),
  },
  { id: 'ui-int-alerts', kind: 'rule', test: (l, ctx) => ctx.shipped && !ctx.cssOnly && /(^|[^\w.$])(window\.)?(alert|confirm)\(\s*['"`]/.test(l) },
  // A text class and a plain opacity utility on one element; variants (disabled:, hover:) are state, not de-emphasis.
  { id: 'ui-floor-de-emphasis', kind: 'rule', test: (l, ctx) => ctx.markup && /\btext-[a-z]/.test(l) && /(^|[\s"'`])opacity-([1-9]\d?)\b/.test(l) && !/transition|animate-/.test(l) },
  { id: 'ui-floor-copy', kind: 'rule', test: (l, ctx) => ctx.shipped && !ctx.cssOnly && VAGUE_COPY.test(l.replace(/(^|[^:])\/\/.*$/, '$1')) },
];

const tellText = new Map(TELLS.map((t) => [t.id, t.tell]));

// --- scanning --------------------------------------------------------------------------------

const isComment = (l) => /^\s*(\/\/|\/\*|\*|<!--|\{\/\*)/.test(l);
const okMark = (line) => /slop-ok:\s*\w/.test(line);

/**
 * Findings for one file's text. `onlyLines`: a Set of 1-based line numbers to check, or null for all.
 * `stats.long` counts lines skipped for length.
 */
export function scanText(file, content, { off = [], onlyLines = null, stats = { long: 0 }, hasReduce = false } = {}) {
  const ext = extname(file).toLowerCase();
  const ctx = { ext, file, content, markup: MARKUP.has(ext), shipped: !NOT_SHIPPED.test(file.replace(/\\/g, '/')), cssOnly: ['.css', '.scss', '.sass', '.less'].includes(ext), hasReduce: hasReduce || REDUCE.test(content), motionFound: false };
  const lines = content.split(/\r?\n/);
  if (lines.slice(0, 5).some((l) => /slop-ok-file:\s*\w/.test(l))) return [];
  const out = [];
  lines.forEach((line, i) => {
    const n = i + 1;
    if (onlyLines && !onlyLines.has(n)) return;
    if (line.length > 600) { stats.long += 1; return; }
    if (isComment(line) || okMark(line) || (i > 0 && okMark(lines[i - 1]))) return;
    for (const d of DETECTORS) {
      if (off.includes(d.id)) continue;
      if (!d.test(line, ctx)) continue;
      out.push({ id: d.id, kind: d.kind, file, line: n, text: line.trim().slice(0, 140), why: d.kind === 'tell' ? tellText.get(d.id) : RULES[d.id] });
    }
  });
  return out;
}

function walk(dir, files = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name) && !e.name.startsWith('.')) walk(join(dir, e.name), files);
    } else if (EXTS.has(extname(e.name).toLowerCase()) && !/\.min\./.test(e.name)) files.push(join(dir, e.name));
  }
  return files;
}

/** Added line numbers per file since `ref` (working tree), untracked files as whole files (null). */
export function addedLines(repo, ref) {
  // --relative: paths from `repo` even when it is a subfolder; quotePath off keeps non-ASCII names raw.
  const diff = spawnSync('git', ['-C', repo, '-c', 'core.quotePath=false', 'diff', '--relative', '-U0', '--no-color', '--no-ext-diff', ref, '--'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (diff.status !== 0) throw new Error(`git diff ${ref} failed: ${diff.stderr.trim()}`);
  const map = new Map();
  let file = null;
  for (const l of diff.stdout.split('\n')) {
    if (l.startsWith('diff --git ')) { file = null; continue; }
    // git ends the name with a tab when it holds a space.
    const f = l.match(/^\+\+\+ b\/(.+?)\t?$/);
    if (f) { file = f[1]; if (!map.has(file)) map.set(file, new Set()); continue; }
    if (l.startsWith('+++ /dev/null')) { file = null; continue; }
    const h = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
    if (h && file) {
      const start = Number(h[1]);
      const count = h[2] === undefined ? 1 : Number(h[2]);
      for (let k = 0; k < count; k += 1) map.get(file).add(start + k);
    }
  }
  const untracked = spawnSync('git', ['-C', repo, '-c', 'core.quotePath=false', 'ls-files', '--others', '--exclude-standard'], { encoding: 'utf8' });
  for (const f of untracked.stdout.split('\n').filter(Boolean)) map.set(f, null);
  return map;
}

// The contract's tells_off and exceptions; both empty without a contract.
function contractRules(repo) {
  const file = join(repo, '.claude', 'visual', 'contract.json');
  if (!existsSync(file)) return { off: [], exceptions: [] };
  let c;
  try {
    c = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new Error(`cannot read ${file}`);
  }
  return { off: c.tells_off || [], exceptions: c.exceptions || [] };
}

// gitignore-style file glob: `**` crosses folders, `*` stays in one, a trailing `/` covers the folder.
function globRegex(glob) {
  const g = glob.replace(/\\/g, '/').replace(/^\.\//, '');
  const body = g.replace(/\/$/, '/**').split(/(\*\*\/?|\*)/).map((part) => {
    if (part === '**/' || part === '**') return '(?:.*)';
    if (part === '*') return '[^/]*';
    return part.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }).join('');
  return new RegExp(`^${body}$`);
}

/** Rule and tell ids a contract exception allows in this file (repo-relative, forward slashes). */
export function exceptedIds(exceptions, rel) {
  return exceptions.filter((e) => (e.files || []).some((g) => globRegex(g).test(rel))).map((e) => e.rule);
}

/** Scan a repo, or some paths in it, optionally only lines added since `since`. */
export function scan(repo, { paths = [], since = null, stats = { long: 0 } } = {}) {
  const { off, exceptions } = contractRules(repo);
  const roots = paths.length ? paths.map((p) => resolve(repo, p)) : [repo];
  let files = [];
  for (const r of roots) {
    if (!existsSync(r)) throw new Error(`not found: ${r}`);
    if (statSync(r).isDirectory()) files.push(...walk(r).filter((f) => !NOT_SHIPPED.test(relative(repo, f).replace(/\\/g, '/'))));
    else files.push(r);
  }
  let added = null;
  if (since) {
    added = addedLines(repo, since);
    files = files.filter((f) => added.has(relative(repo, f).replace(/\\/g, '/')));
  }
  // A reduced-motion rule in any file (a global reset) covers the whole project.
  // Tests and stories don't count: they ship no styles.
  const hasReduce = walk(repo).some((f) => !NOT_SHIPPED.test(relative(repo, f).replace(/\\/g, '/')) && REDUCE.test(readFileSync(f, 'utf8')));
  const out = [];
  for (const f of files) {
    const rel = relative(repo, f).replace(/\\/g, '/');
    if (!EXTS.has(extname(f).toLowerCase())) continue;
    out.push(...scanText(rel, readFileSync(f, 'utf8'), { off: [...off, ...exceptedIds(exceptions, rel)], onlyLines: added ? added.get(rel) : null, stats, hasReduce }));
  }
  return out;
}

function report(findings, long) {
  const skipped = long ? ` (${long} line(s) over 600 characters not checked)` : '';
  if (!findings.length) return `slop check: nothing found${skipped}`;
  const by = new Map();
  for (const f of findings) {
    if (!by.has(f.id)) by.set(f.id, []);
    by.get(f.id).push(f);
  }
  const lines = [];
  for (const [id, list] of [...by.entries()].sort((a, b) => b[1].length - a[1].length)) {
    lines.push(`${list[0].kind} ${id} (${list.length}): ${list[0].why}`);
    for (const f of list.slice(0, 8)) lines.push(`  ${f.file}:${f.line}  ${f.text}`);
    if (list.length > 8) lines.push(`  ... ${list.length - 8} more`);
  }
  lines.push(`${findings.length} finding(s)${skipped}. Fix, or mark the line \`slop-ok: <why>\` when the brief asked for it; a break the design allows in several places belongs in the contract's \`exceptions\`.`);
  return lines.join('\n');
}

function main(argv) {
  const args = [...argv];
  const json = args.includes('--json');
  const si = args.indexOf('--since');
  const since = si >= 0 ? args[si + 1] : null;
  if (si >= 0 && (!since || since.startsWith('--'))) {
    console.error('usage: slop.mjs <repo> [paths...] [--since <ref>] [--json]');
    process.exit(2);
  }
  const pos = args.filter((a, i) => !a.startsWith('--') && (si < 0 || i !== si + 1));
  const repo = resolve(pos[0] || '.');
  try {
    const stats = { long: 0 };
    const findings = scan(repo, { paths: pos.slice(1), since, stats });
    console.log(json ? JSON.stringify(findings, null, 2) : report(findings, stats.long));
    if (json && stats.long) console.error(`${stats.long} line(s) over 600 characters not checked`);
    process.exit(findings.length ? 1 : 0);
  } catch (err) {
    console.error(err.message);
    process.exit(2);
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
