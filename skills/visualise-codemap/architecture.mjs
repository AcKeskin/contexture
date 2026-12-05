#!/usr/bin/env node
// Architecture page: a reading document in the style of a hand-written architecture write-up
// (system overview, module graph, layer cards, one section per part with curated class
// diagrams and captions). The script drafts a skeleton from codemap.json, the model reads the
// code and rewrites it, the script checks the result against the codemap and renders it.
//
//   node architecture.mjs draft  [--root <dir>] [--force]  write .claude/codemap.architecture.json, print the brief
//   node architecture.mjs brief  [--root <dir>]            print the brief again, with what changed since the doc's commit
//   node architecture.mjs check  [--root <dir>]            problems (exit 1) and grounding warnings (names not in the codemap)
//   node architecture.mjs render [--root <dir>]            write .claude/codemap.architecture.html and .md
//
// .claude/codemap.architecture.json:
//   { "version": 1, "project", "commit", "branch", "repo",
//     "title", "lede", "chips": ["C++20"],
//     "overview": { "text", "mermaid", "caption" },        // processes, binaries, links between them
//     "modules":  { "text", "mermaid", "caption" },        // what depends on what
//     "layers":   [{ "name": "base", "sections": ["<id>"] }],
//     "sections": [{ "id", "title", "summary", "path", "intro", "uses": ["<id>"], "usedBy": ["<id>"],
//                   "diagrams": [{ "title", "mermaid", "caption" }] }],
//     "changes":  ["<what changed since the last version>"] }
// Text fields take `code`, **bold** and blank-line paragraphs. "TODO" marks what the model still has to write.

import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classFromJson, renderClassDiagram, sanitizeClassName } from './class-diagram.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ZOOM = join(HERE, '..', 'design-proposal', 'assets', 'zoom.js');
const MERMAID_URL = 'https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js';
const SECTION_CAP = 24;        // sections in a draft, most types first
const SECTION_MIN_TYPES = 3;   // a folder with fewer types joins its parent's section
const DRAFT_TYPES = 12;        // types in a draft section diagram, most related first
const BRIEF_TYPES = 25;        // types listed per section in the brief
const DIAGRAM_BUDGET = 18;     // types in one class diagram before check asks to split it
const TODO = 'TODO';
// Stereotypes that mark a box as something other than a code type (a list, a module of
// functions, a process), so check does not look for it in the codemap.
const TYPE_STEREOTYPES = new Set(['interface', 'abstract', 'enumeration', 'enum', 'struct', 'record', 'class']);
const MANIFEST_RE = /(^|\/)(CMakeLists\.txt|package\.json|Cargo\.toml|go\.mod|pyproject\.toml|setup\.py|[^/]+\.csproj|[^/]+\.sln|meson\.build|Makefile|build\.gradle(\.kts)?|project\.godot)$/;
const README_RE = /(^|\/)README(\.[a-z]+)?$/i;

const paths = (root) => ({
  json: join(root, '.claude', 'codemap.json'),
  doc: join(root, '.claude', 'codemap.architecture.json'),
  html: join(root, '.claude', 'codemap.architecture.html'),
  md: join(root, '.claude', 'codemap.architecture.md'),
});

function readJson(p) {
  // Windows PowerShell 5 writes a BOM, which JSON.parse rejects.
  return JSON.parse(readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
}

function git(root, args) {
  const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : '';
}

const dirOf = (rel) => (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/') + 1) : './');
const parentDir = (dir) => (dir === './' ? null : dir.slice(0, -1).includes('/') ? dir.slice(0, dir.slice(0, -1).lastIndexOf('/') + 1) : './');
const slug = (dir) => (dir === './' ? 'root' : dir.slice(0, -1).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase());

// Sections: folders that hold types, a small folder merged into its parent until it has
// SECTION_MIN_TYPES or reaches its module. Tests and vendored files are left out.
export function sectionsOf(json) {
  const files = json.files || {};
  const keep = (c) => files[c.file] && !files[c.file].isTest && !files[c.file].vendored;
  const classes = (json.classes || []).filter(keep);
  const moduleOf = (rel) => files[rel].module || dirOf(rel).split('/')[0] + '/';
  const groups = new Map();
  for (const c of classes) {
    const dir = dirOf(c.file);
    if (!groups.has(dir)) groups.set(dir, { dir, module: moduleOf(c.file), classes: [] });
    groups.get(dir).classes.push(c);
  }
  // Deepest first, so a merged child can make its parent big enough.
  for (const dir of [...groups.keys()].sort((a, b) => b.split('/').length - a.split('/').length || a.localeCompare(b))) {
    const g = groups.get(dir);
    if (!g || g.classes.length >= SECTION_MIN_TYPES || dir === g.module || dir === './') continue;
    const up = parentDir(dir);
    if (!up || !up.startsWith(g.module === './' ? '' : g.module)) continue;
    if (!groups.has(up)) groups.set(up, { dir: up, module: g.module, classes: [] });
    groups.get(up).classes.push(...g.classes);
    groups.delete(dir);
  }
  const out = [...groups.values()].sort((a, b) => b.classes.length - a.classes.length || a.dir.localeCompare(b.dir)).slice(0, SECTION_CAP);
  out.sort((a, b) => a.dir.localeCompare(b.dir));
  // A file belongs to the deepest section folder above it.
  const dirs = out.map((g) => g.dir).sort((a, b) => b.length - a.length);
  const sectionOfFile = (rel) => dirs.find((d) => d === './' ? !rel.includes('/') : rel.startsWith(d)) || null;
  const deps = new Map(out.map((g) => [g.dir, new Map()]));
  for (const [rel, f] of Object.entries(files)) {
    const a = sectionOfFile(rel);
    if (!a || f.isTest) continue;
    for (const t of f.imports || []) {
      const b = sectionOfFile(t);
      if (b && b !== a) deps.get(a).set(b, (deps.get(a).get(b) || 0) + 1);
    }
  }
  return out.map((g) => ({ ...g, id: slug(g.dir), dependsOn: deps.get(g.dir) }));
}

// Levels from the bottom: a section is one above the highest one it depends on. Cycles are
// broken by leaving the unresolved ones on the top level.
function levelsOf(sections) {
  const level = new Map();
  for (let pass = 0; pass < sections.length + 1; pass++) {
    let isChanged = false;
    for (const s of sections) {
      const below = [...s.dependsOn.keys()].map((d) => level.get(d));
      if (below.some((l) => l === undefined && pass < sections.length)) continue;
      const l = below.length ? Math.max(...below.map((x) => x ?? 0)) + 1 : 0;
      if (level.get(s.dir) !== l) { level.set(s.dir, l); isChanged = true; }
    }
    if (!isChanged && level.size === sections.length) break;
  }
  return level;
}

function rankTypes(classes) {
  const inbound = new Map();
  for (const c of classes) for (const b of [...c.extends, ...c.implements]) inbound.set(b, (inbound.get(b) || 0) + 2);
  const score = (c) => c.extends.length + c.implements.length + c.fields.filter((f) => (f.types || []).length).length + (inbound.get(c.name) || 0) + Math.min((c.signatures || c.methods || []).length, 5) / 5;
  return [...classes].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
}

const stripFence = (block) => (block || '').replace(/^```mermaid\n/, '').replace(/\n```$/, '');

function gitInfo(root) {
  const remote = git(root, ['remote', 'get-url', 'origin']);
  const m = remote.match(/[/:]([^/:]+\/[^/]+?)(\.git)?$/);
  return { commit: git(root, ['rev-parse', '--short', 'HEAD']), branch: git(root, ['branch', '--show-current']), repo: m ? m[1] : '' };
}

export function draft(json, info = {}) {
  const sections = sectionsOf(json);
  const all = (json.classes || []).map(classFromJson);
  const allNames = new Set(all.map((c) => c.name));
  const ids = new Map(sections.map((s) => [s.dir, s.id]));
  const level = levelsOf(sections);
  const top = Math.max(0, ...level.values());
  const layers = [];
  for (let l = 0; l <= top; l++) {
    const inLevel = sections.filter((s) => (level.get(s.dir) ?? top) === l).map((s) => s.id);
    if (inLevel.length) layers.push({ name: l === 0 ? 'base' : l === top ? 'top' : `level ${l + 1}`, sections: inLevel });
  }
  const usedBy = new Map(sections.map((s) => [s.dir, []]));
  for (const s of sections) for (const d of s.dependsOn.keys()) usedBy.get(d).push(s.id);
  const langs = new Map();
  for (const f of Object.values(json.files || {})) if (!['markdown', 'other', 'json', 'yaml'].includes(f.lang)) langs.set(f.lang, (langs.get(f.lang) || 0) + 1);
  const moduleLines = ['flowchart BT'];
  for (const s of sections) moduleLines.push(`  ${s.id.replace(/-/g, '_')}["${s.dir}"]`);
  for (const s of sections) for (const [d, n] of s.dependsOn) moduleLines.push(`  ${s.id.replace(/-/g, '_')} -->|${n}| ${ids.get(d).replace(/-/g, '_')}`);
  return {
    version: 1,
    project: json.project || '',
    ...info,
    title: `${json.project || 'Project'} architecture`,
    lede: `${TODO}: two or three sentences: what the system does and how the parts work together, drawn from the code.`,
    chips: [...langs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([l]) => l),
    overview: {
      text: `${TODO}: how the running system fits together: processes, binaries, libraries, files and the links between them.`,
      mermaid: `flowchart LR\n  ${TODO}["${TODO}: the system at a glance"]`,
      caption: '',
    },
    modules: {
      text: 'From the imports between the folders below; each arrow counts the import lines.',
      mermaid: moduleLines.join('\n'),
      caption: '',
    },
    layers,
    sections: sections.map((s) => {
      const classes = s.classes.map(classFromJson);
      const ranked = rankTypes(classes);
      let block = '';
      for (let n = Math.min(DRAFT_TYPES, ranked.length); n > 0; n--) {
        block = renderClassDiagram(ranked.slice(0, n), allNames, { classMethodCap: 6 });
        if (!block || diagramBoxes(stripFence(block)).length <= DIAGRAM_BUDGET) break;
      }
      return {
        id: s.id,
        title: s.dir === './' ? 'project root' : s.dir.slice(0, -1),
        summary: `${TODO}: a few words`,
        path: s.dir,
        intro: `${TODO}: what this part does and how it connects.`,
        uses: [...s.dependsOn.keys()].map((d) => ids.get(d)),
        usedBy: usedBy.get(s.dir),
        diagrams: block ? [{ title: '', mermaid: stripFence(block), caption: `${TODO}: what the diagram shows that the boxes don't.` }] : [],
      };
    }),
    changes: [],
  };
}

// The deepest section whose folder holds the file.
function sectionOf(doc, rel) {
  return (doc.sections || []).filter((x) => x.path && (x.path === './' ? !rel.includes('/') : rel.startsWith(x.path))).sort((a, b) => b.path.length - a.path.length)[0] || null;
}

// What the model should read before it writes, as plain text.
export function brief(json, doc, changed = null) {
  const files = json.files || {};
  const out = [];
  const nClasses = (json.classes || []).length;
  out.push(`# Architecture brief: ${json.project || ''} (${Object.keys(files).length} files, ${nClasses} types)`);
  const readmes = Object.keys(files).filter((r) => README_RE.test(r)).sort((a, b) => a.split('/').length - b.split('/').length).slice(0, 5);
  const manifests = Object.keys(files).filter((r) => MANIFEST_RE.test(r)).sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b)).slice(0, 20);
  out.push('', 'Read first (the real binaries, targets and how they link):');
  for (const r of [...readmes, ...manifests]) out.push(`- ${r}`);
  if ((json.entryPoints || []).length) {
    out.push('', 'Entry points:');
    for (const e of json.entryPoints.slice(0, 15)) out.push(`- ${e.rel}${e.role ? ` (${e.role})` : ''}`);
  }
  if (changed) {
    out.push('', `Changed since the doc's commit ${doc.commit}: ${changed.length} files.`);
    const touched = new Map();
    for (const rel of changed) {
      const s = sectionOf(doc, rel);
      const k = s ? s.id : '(no section)';
      touched.set(k, (touched.get(k) || 0) + 1);
    }
    for (const [k, n] of [...touched].sort((a, b) => b[1] - a[1])) out.push(`- ${k}: ${n} files`);
  }
  const byFile = new Map();
  for (const c of json.classes || []) byFile.set(c.file, [...(byFile.get(c.file) || []), c]);
  out.push('', 'Sections (folder, files, depends on):');
  for (const s of doc.sections || []) {
    const inSection = Object.entries(files).filter(([rel, f]) => !f.isTest && sectionOf(doc, rel) === s);
    out.push('', `## ${s.id}: ${s.path} (${inSection.length} files)${s.uses && s.uses.length ? ` -> ${s.uses.join(', ')}` : ''}`);
    const topFiles = inSection.sort((a, b) => (b[1].importedBy || []).length - (a[1].importedBy || []).length).slice(0, 6);
    for (const [rel, f] of topFiles) out.push(`- ${rel}${f.purpose ? `: ${f.purpose}` : ''} (used by ${(f.importedBy || []).length})`);
    const types = rankTypes(inSection.flatMap(([rel]) => (byFile.get(rel) || []).map(classFromJson))).slice(0, BRIEF_TYPES);
    for (const c of types) {
      const bases = [...c.extends, ...c.implements];
      const links = [...new Set(c.fields.flatMap((f) => (f.types || []).map((t) => `${f.owns === false ? 'uses' : f.owns ? 'owns' : 'has'} ${t}`)))].slice(0, 6);
      const n = (c.signatures.length || c.methods.length);
      out.push(`  ${c.kind} ${c.name}${bases.length ? ` : ${bases.join(', ')}` : ''}${links.length ? ` | ${links.join(', ')}` : ''}${n ? ` | ${n} methods` : ''}${c.values.length ? ` | ${c.values.length} values` : ''}`);
    }
  }
  return out.join('\n');
}

// Boxes and member calls a class diagram draws: { name, stereotypes, methods }.
function diagramBoxes(src) {
  const boxes = new Map();
  const box = (name) => {
    if (!boxes.has(name)) boxes.set(name, { name, stereotypes: [], methods: [] });
    return boxes.get(name);
  };
  let open = null;
  for (const raw of src.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('%%') || /^(classDiagram|direction)\b/.test(line)) continue;
    if (open) {
      if (line === '}') { open = null; continue; }
      const st = line.match(/^<<(.+)>>$/);
      if (st) { open.stereotypes.push(...st[1].split(',').map((x) => x.trim().toLowerCase())); continue; }
      const m = line.match(/^[+\-#~]?([A-Za-z_]\w*)\(/);
      if (m) open.methods.push(m[1]);
      continue;
    }
    const decl = line.match(/^class\s+([A-Za-z_]\w*)(~[^~]*~)?\s*(\{)?/);
    if (decl) { const b = box(decl[1]); if (decl[3]) open = b; continue; }
    const ann = line.match(/^<<(.+)>>\s+([A-Za-z_]\w*)$/);
    if (ann) { box(ann[2]).stereotypes.push(...ann[1].split(',').map((x) => x.trim().toLowerCase())); continue; }
    const rel = line.match(/^([A-Za-z_]\w*)(?:~[^~]*~)?\s*(?:"[^"]*"\s*)?(?:<\|--|<\|\.\.|\*--|o--|-->|\.\.>|--\*|--o|--\|>|\.\.\|>|--|\.\.)\s*(?:"[^"]*"\s*)?([A-Za-z_]\w*)/);
    if (rel) { box(rel[1]); box(rel[2]); }
  }
  return [...boxes.values()];
}

const KNOWN_DIAGRAMS = /^(flowchart|graph|classDiagram|sequenceDiagram|stateDiagram(-v2)?|erDiagram|journey|gantt|pie|mindmap|timeline|block-beta|architecture-beta)\b/;

// { problems, warnings }. Problems stop render; warnings are for the model to look at.
export function check(doc, json) {
  const problems = [];
  const warnings = [];
  const text = JSON.stringify(doc);
  if (text.includes(TODO)) {
    const where = [];
    const walk = (v, at) => {
      if (typeof v === 'string') { if (v.includes(TODO)) where.push(at); }
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${at}[${i}]`));
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, at ? `${at}.${k}` : k);
    };
    walk(doc, '');
    problems.push(`still to write (TODO): ${where.slice(0, 12).join(', ')}${where.length > 12 ? ` and ${where.length - 12} more` : ''}`);
  }
  for (const k of ['title', 'lede']) if (!doc[k] || typeof doc[k] !== 'string') problems.push(`missing ${k}`);
  if (!doc.overview || !doc.overview.mermaid) problems.push('missing overview.mermaid');
  const ids = new Set();
  for (const s of doc.sections || []) {
    if (!s.id || !/^[a-z0-9][a-z0-9-]*$/.test(s.id)) problems.push(`section id "${s.id}" must be lowercase letters, digits and dashes`);
    if (ids.has(s.id)) problems.push(`section id "${s.id}" twice`);
    ids.add(s.id);
    if (!s.title) problems.push(`section ${s.id}: missing title`);
  }
  for (const s of doc.sections || []) for (const k of ['uses', 'usedBy']) for (const r of s[k] || []) if (!ids.has(r)) problems.push(`section ${s.id}: ${k} names unknown section "${r}"`);
  const inLayers = new Set();
  for (const l of doc.layers || []) for (const r of l.sections || []) { if (!ids.has(r)) problems.push(`layer "${l.name}" names unknown section "${r}"`); inLayers.add(r); }
  if ((doc.layers || []).length) for (const id of ids) if (!inLayers.has(id)) warnings.push(`section ${id} is in no layer, so the map cards leave it out`);

  const diagrams = [['overview', doc.overview], ['modules', doc.modules]];
  for (const s of doc.sections || []) (s.diagrams || []).forEach((d, i) => diagrams.push([`${s.id}#${i + 1}`, d]));
  const classes = new Map();
  for (const c of json.classes || []) {
    const k = sanitizeClassName(typeof c.name === 'string' ? c.name : '');
    classes.set(k, [...(classes.get(k) || []), c]);
  }
  const fileStems = new Set(Object.keys(json.files || {}).map((r) => basename(r).replace(/[^A-Za-z0-9_]/g, '_')));
  for (const [where, d] of diagrams) {
    if (!d || !d.mermaid) continue;
    const src = d.mermaid.trim();
    if (src.includes('```')) problems.push(`${where}: no code fences inside mermaid`);
    const first = src.split('\n').find((l) => l.trim() && !l.trim().startsWith('%%')) || '';
    if (!KNOWN_DIAGRAMS.test(first.trim())) problems.push(`${where}: starts with "${first.trim().slice(0, 30)}", not a Mermaid diagram type`);
    if (!/^classDiagram\b/.test(first.trim())) continue;
    if ((src.match(/\{/g) || []).length !== (src.match(/\}/g) || []).length) problems.push(`${where}: unbalanced { }`);
    const boxes = diagramBoxes(src);
    if (boxes.length > DIAGRAM_BUDGET) warnings.push(`${where}: ${boxes.length} boxes (budget ${DIAGRAM_BUDGET}); split it`);
    for (const b of boxes) {
      if (b.stereotypes.some((st) => !TYPE_STEREOTYPES.has(st))) continue;
      const found = classes.get(b.name);
      if (!found) {
        if (!fileStems.has(b.name)) warnings.push(`${where}: ${b.name} is not a type in codemap.json (mark a list or module box with a stereotype such as <<group>> or <<functions>>)`);
        continue;
      }
      const known = new Set(found.flatMap((c) => [...(c.methods || []), ...(c.signatures || []).map((m) => m.name)]));
      if (!known.size) continue;
      const missing = b.methods.filter((m) => !known.has(m));
      if (missing.length) warnings.push(`${where}: ${b.name} has no method ${missing.slice(0, 4).join(', ')} in codemap.json`);
    }
  }
  return { problems, warnings };
}

// ── render ──────────────────────────────────────────────────────────────────

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// `code`, **bold**, blank-line paragraphs.
function prose(text, cls = '') {
  return String(text || '').split(/\n\s*\n/).filter((p) => p.trim()).map((p) => {
    const inline = esc(p.trim()).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    return `<p${cls ? ` class="${cls}"` : ''}>${inline}</p>`;
  }).join('\n');
}

function figure(d) {
  if (!d || !d.mermaid) return '';
  return `${d.title ? `<h4>${esc(d.title)}</h4>` : ''}
<div class="diagram fw"><pre class="mermaid">${esc(d.mermaid.trim())}</pre></div>
${d.caption ? prose(d.caption, 'caption') : ''}`;
}

export function renderHtml(doc, { zoom = '' } = {}) {
  const sections = doc.sections || [];
  const byId = new Map(sections.map((s) => [s.id, s]));
  const link = (id) => (byId.has(id) ? `<a href="#s-${esc(id)}">${esc(byId.get(id).title)}</a>` : '');
  const eyebrow = [doc.repo, doc.branch && doc.commit ? `${doc.branch} at ${doc.commit}` : doc.commit].filter(Boolean).join(' · ');
  const nav = [
    doc.overview ? '<li><a href="#overview">System at a glance</a></li>' : '',
    doc.modules && doc.modules.mermaid ? '<li><a href="#modules">Module dependencies</a></li>' : '',
    sections.length ? '<li><a href="#parts">Parts</a></li>' : '',
    ...sections.map((s) => `<li class="sub"><a href="#s-${esc(s.id)}">${esc(s.title)}</a></li>`),
    (doc.changes || []).length ? '<li><a href="#changes">What changed</a></li>' : '',
  ].filter(Boolean).join('\n');
  const layerCards = (doc.layers || []).length
    ? doc.layers.map((l) => `<div class="maplayer">${esc(l.name)}</div>
<div class="map">${(l.sections || []).filter((id) => byId.has(id)).map((id) => `<a href="#s-${esc(id)}"><b>${esc(byId.get(id).title)}</b><span>${esc(byId.get(id).summary || '')}</span></a>`).join('')}</div>`).join('\n')
    : `<div class="map">${sections.map((s) => `<a href="#s-${esc(s.id)}"><b>${esc(s.title)}</b><span>${esc(s.summary || '')}</span></a>`).join('')}</div>`;
  const body = sections.map((s) => {
    const rel = [
      (s.uses || []).length ? `Uses ${s.uses.map(link).filter(Boolean).join(', ')}.` : '',
      (s.usedBy || []).length ? `Used by ${s.usedBy.map(link).filter(Boolean).join(', ')}.` : '',
    ].filter(Boolean).join(' ');
    return `<h3 id="s-${esc(s.id)}">${esc(s.title)}</h3>
<p class="related"><a href="#parts">&uarr; map</a> ${s.path ? `<code>${esc(s.path)}</code> ` : ''}${rel}</p>
${prose(s.intro)}
${(s.diagrams || []).map(figure).join('\n')}`;
  }).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(doc.title)}</title>
<style>
/* Layout: sticky contents rail on the left, one reading column on the right; diagrams pan and zoom in their own frames. */
:root{--bg:#f6f7f8;--surface:#fff;--fg:#1b2125;--muted:#5b6770;--line:#d9dee2;--accent:#0e6b70;--accent-soft:#e3f1f1;--code-bg:#eef1f3;
  --body:system-ui,-apple-system,"Segoe UI",sans-serif;--mono:ui-monospace,"Cascadia Mono",Consolas,monospace}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){color-scheme:dark;--bg:#121618;--surface:#191e21;--fg:#e3e8eb;--muted:#97a3ab;--line:#2c3439;--accent:#5cc4c0;--accent-soft:#173033;--code-bg:#20272b}}
:root[data-theme="dark"]{color-scheme:dark;--bg:#121618;--surface:#191e21;--fg:#e3e8eb;--muted:#97a3ab;--line:#2c3439;--accent:#5cc4c0;--accent-soft:#173033;--code-bg:#20272b}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 var(--body)}
.wrap{display:grid;grid-template-columns:230px minmax(0,1fr);gap:40px;max-width:1320px;margin:0 auto;padding:32px 24px 80px}
nav{position:sticky;top:24px;align-self:start;max-height:calc(100vh - 48px);overflow-y:auto;font-size:13px}
nav .brand{font-weight:600;font-size:17px;margin-bottom:12px}
nav ol{list-style:none;padding:0;margin:0;display:grid;gap:2px}
nav a{display:block;color:var(--muted);text-decoration:none;padding:3px 8px;border-radius:4px}
nav a:hover,nav a:focus-visible{color:var(--fg);background:var(--accent-soft);outline:none}
nav .sub{padding-left:14px}
main{min-width:0}
header{padding-bottom:20px;border-bottom:1px solid var(--line);margin-bottom:8px}
.eyebrow{font:500 12px var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--accent)}
h1{font-size:36px;line-height:1.15;margin:6px 0 10px;text-wrap:balance}
h2{font-size:26px;margin:52px 0 8px;scroll-margin-top:20px}
h3{font-size:19px;margin:36px 0 4px;scroll-margin-top:20px}
h4{font-size:15px;margin:20px 0 4px}
p,li{max-width:72ch}
.lede{font-size:17px;color:var(--muted)}
code{font:13px var(--mono);background:var(--code-bg);padding:1px 5px;border-radius:3px;overflow-wrap:anywhere}
a{color:var(--accent)}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.chip{font:12px var(--mono);border:1px solid var(--line);border-radius:999px;padding:3px 10px;color:var(--muted);background:var(--surface)}
.diagram{background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:16px;overflow:auto;max-height:80vh;margin:12px 0 6px}
.diagram pre.mermaid{margin:0;background:transparent;display:flex}
.diagram pre.mermaid svg{flex:none;margin:0 auto}
.caption{font-size:13px;color:var(--muted);margin:4px 0 18px}
.related{font-size:13px;color:var(--muted);margin:2px 0 10px}
.maplayer{font:500 12px var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:16px 0 0}
.map{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;margin:10px 0 8px}
.map a{display:block;text-decoration:none;color:var(--fg);background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:10px 12px}
.map a:hover,.map a:focus-visible{border-color:var(--accent);outline:none}
.map b{display:block;color:var(--accent)}
.map span{font-size:13px;color:var(--muted)}
@media (max-width:860px){.wrap{grid-template-columns:minmax(0,1fr);padding:20px 16px 60px;gap:0}
  nav{position:static;max-height:none;border-bottom:1px solid var(--line);padding-bottom:14px;margin-bottom:8px}
  nav ol{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}nav .sub{display:none}h1{font-size:30px}}
</style>
</head>
<body>
<div class="wrap">
<nav aria-label="Contents"><div class="brand">${esc(doc.project || doc.title)}</div><ol>
${nav}
</ol></nav>
<main>
<header>
${eyebrow ? `<div class="eyebrow">${esc(eyebrow)}</div>` : ''}
<h1>${esc(doc.title)}</h1>
${prose(doc.lede, 'lede')}
${(doc.chips || []).length ? `<div class="chips">${doc.chips.map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>` : ''}
</header>
${doc.overview ? `<section><h2 id="overview">System at a glance</h2>
${prose(doc.overview.text)}
${figure({ mermaid: doc.overview.mermaid, caption: doc.overview.caption })}</section>` : ''}
${doc.modules && doc.modules.mermaid ? `<section><h2 id="modules">Module dependencies</h2>
${prose(doc.modules.text)}
${figure({ mermaid: doc.modules.mermaid, caption: doc.modules.caption })}</section>` : ''}
${sections.length ? `<section><h2 id="parts">Parts</h2>
${layerCards}
${body}</section>` : ''}
${(doc.changes || []).length ? `<section><h2 id="changes">What changed since the last version</h2>
<ul>${doc.changes.map((c) => `<li>${prose(c).replace(/^<p>|<\/p>$/g, '')}</li>`).join('')}</ul></section>` : ''}
</main>
</div>
<script src="${MERMAID_URL}"></script>
<script>
(function () {
  if (typeof mermaid === 'undefined') return;
  var dark = document.documentElement.getAttribute('data-theme') === 'dark' ||
    (document.documentElement.getAttribute('data-theme') !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dark ? 'dark' : 'neutral',
    flowchart: { useMaxWidth: false }, class: { useMaxWidth: false } });
  // Natural size: a wide diagram scrolls in its box at a readable size (Fit shrinks it).
  mermaid.run({ querySelector: 'pre.mermaid' }).then(function () {
    document.querySelectorAll('pre.mermaid svg').forEach(function (svg) {
      var w = svg.viewBox && svg.viewBox.baseVal && svg.viewBox.baseVal.width;
      if (w) { svg.setAttribute('width', w); svg.style.maxWidth = 'none'; }
    });
  });
})();
</script>
${zoom ? `<script>\n${zoom}\n</script>` : ''}
</body>
</html>
`;
}

export function renderMarkdown(doc) {
  const out = [`# ${doc.title}`, ''];
  const eyebrow = [doc.repo, doc.branch && doc.commit ? `${doc.branch} at ${doc.commit}` : doc.commit].filter(Boolean).join(' · ');
  if (eyebrow) out.push(`_${eyebrow}_`, '');
  if (doc.lede) out.push(doc.lede, '');
  if ((doc.chips || []).length) out.push(doc.chips.map((c) => `\`${c}\``).join(' · '), '');
  const fig = (d) => {
    if (!d || !d.mermaid) return;
    if (d.title) out.push(`#### ${d.title}`, '');
    out.push('```mermaid', d.mermaid.trim(), '```', '');
    if (d.caption) out.push(`_${d.caption}_`, '');
  };
  if (doc.overview) { out.push('## System at a glance', ''); if (doc.overview.text) out.push(doc.overview.text, ''); fig(doc.overview); }
  if (doc.modules && doc.modules.mermaid) { out.push('## Module dependencies', ''); if (doc.modules.text) out.push(doc.modules.text, ''); fig(doc.modules); }
  const sections = doc.sections || [];
  const byId = new Map(sections.map((s) => [s.id, s]));
  if (sections.length) {
    out.push('## Parts', '');
    for (const l of doc.layers || []) out.push(`- **${l.name}:** ${(l.sections || []).filter((id) => byId.has(id)).map((id) => byId.get(id).title).join(', ')}`);
    if ((doc.layers || []).length) out.push('');
    for (const s of sections) {
      out.push(`### ${s.title}`, '');
      const rel = [
        (s.uses || []).length ? `Uses ${s.uses.filter((id) => byId.has(id)).map((id) => byId.get(id).title).join(', ')}.` : '',
        (s.usedBy || []).length ? `Used by ${s.usedBy.filter((id) => byId.has(id)).map((id) => byId.get(id).title).join(', ')}.` : '',
      ].filter(Boolean).join(' ');
      if (s.path || rel) out.push(`${s.path ? `\`${s.path}\` ` : ''}${rel}`.trim(), '');
      if (s.intro) out.push(s.intro, '');
      for (const d of s.diagrams || []) fig(d);
    }
  }
  if ((doc.changes || []).length) { out.push('## What changed since the last version', ''); for (const c of doc.changes) out.push(`- ${c}`); out.push(''); }
  return out.join('\n');
}

// ── CLI ─────────────────────────────────────────────────────────────────────

function main(argv) {
  const cmd = argv[0];
  const rootAt = argv.indexOf('--root');
  const root = resolve(rootAt >= 0 && argv[rootAt + 1] ? argv[rootAt + 1] : process.cwd());
  const p = paths(root);
  if (!['draft', 'brief', 'check', 'render'].includes(cmd)) {
    console.error('usage: node architecture.mjs draft|brief|check|render [--root <dir>] [--force]');
    return 2;
  }
  if (!existsSync(p.json)) { console.error(`no ${p.json}; run /update-codemap first`); return 2; }
  const json = readJson(p.json);
  if (cmd === 'draft') {
    if (existsSync(p.doc) && !argv.includes('--force')) {
      console.error(`${p.doc} exists; update it by hand (run brief for what changed) or pass --force to start over`);
      return 1;
    }
    const doc = draft(json, gitInfo(root));
    writeFileSync(p.doc, JSON.stringify(doc, null, 2) + '\n');
    console.log(`wrote ${p.doc} (${doc.sections.length} sections)\n`);
    console.log(brief(json, doc));
    return 0;
  }
  if (!existsSync(p.doc)) { console.error(`no ${p.doc}; run draft first`); return 2; }
  const doc = readJson(p.doc);
  if (cmd === 'brief') {
    const head = gitInfo(root).commit;
    let changed = null;
    // A hash only, so a hand-edited `commit` can't pass git an option.
    if (/^[0-9a-f]{4,40}$/i.test(doc.commit || '') && head && doc.commit !== head) {
      const names = git(root, ['diff', '--name-only', `${doc.commit}..HEAD`]);
      changed = names ? names.split('\n') : [];
    }
    console.log(brief(json, doc, changed));
    return 0;
  }
  const { problems, warnings } = check(doc, json);
  for (const x of problems) console.log(`problem: ${x}`);
  for (const x of warnings) console.log(`warning: ${x}`);
  if (cmd === 'check') {
    if (!problems.length && !warnings.length) console.log('ok');
    return problems.length ? 1 : 0;
  }
  if (problems.length) { console.error('fix the problems first'); return 1; }
  const zoom = existsSync(ZOOM) ? readFileSync(ZOOM, 'utf8') : '';
  writeFileSync(p.html, renderHtml(doc, { zoom }));
  writeFileSync(p.md, renderMarkdown(doc));
  console.log(`wrote ${p.html}\nwrote ${p.md}`);
  return 0;
}

// Bootstrap installs skills as symlinks, so compare real paths.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
