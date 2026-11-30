// node --test skills/visualise-codemap/canvas.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { buildCanvas } from './canvas.mjs';

const graph = {
  layered: [{ name: 'Layer 0', modules: ['src/', 'lib/'] }, { name: 'Layer 1', modules: ['util/'] }],
  renderedEdges: [{ from: 'src/', to: 'util/', weight: 4, bidir: false }, { from: 'lib/', to: 'util/', weight: 2, bidir: true }, { from: 'src/', to: 'gone/', weight: 1 }],
  entryModules: new Set(['src/']), hubModules: new Set(['util/']), cycleNodes: new Set(['lib/']),
};
const info = new Map([['src/', { role: 'app entry', files: 3 }], ['util/', { role: '', files: 1 }]]);
const link = (m) => (m === 'lib/' ? null : `Projects/P/Codemap/p/${m.replace('/', '')}`);

test('one card per module inside its layer group, linked notes, colors and import counts', () => {
  const c = buildCanvas(graph, { info, link });
  const groups = c.nodes.filter((n) => n.type === 'group');
  assert.deepEqual(groups.map((g) => g.label), ['Layer 0', 'Layer 1']);
  const src = c.nodes.find((n) => n.id === 'mod-src');
  assert.match(src.text, /^### \[\[Projects\/P\/Codemap\/p\/src\|src\/\]\]/);
  assert.match(src.text, /app entry/);
  assert.match(src.text, /_3 files_/);
  assert.equal(src.color, '3', 'entry is yellow');
  assert.equal(c.nodes.find((n) => n.id === 'mod-util').color, '5', 'hub is cyan');
  assert.equal(c.nodes.find((n) => n.id === 'mod-lib').color, '1', 'cycle is red');
  assert.match(c.nodes.find((n) => n.id === 'mod-lib').text, /^### `lib\/`/, 'no note, no link');
  for (const card of c.nodes.filter((n) => n.type === 'text')) {
    const g = groups.find((x) => card.x >= x.x && card.y >= x.y && card.x + card.width <= x.x + x.width && card.y + card.height <= x.y + x.height);
    assert.ok(g, `${card.id} sits inside a group`);
  }
  assert.deepEqual(c.edges.map((e) => `${e.fromNode}>${e.toNode}:${e.label}`), ['mod-src>mod-util:4', 'mod-lib>mod-util:2'], 'edge to a missing module dropped');
  assert.equal(c.edges[1].fromEnd, 'arrow');
  assert.ok(c.nodes.indexOf(groups[0]) < c.nodes.indexOf(src), 'groups first, drawn under cards');
});

test('a re-render keeps what the user moved and added, and refits groups around moved cards', () => {
  const first = buildCanvas(graph, { info, link });
  const moved = first.nodes.find((n) => n.id === 'mod-util');
  moved.x = 2000; moved.y = 900; moved.width = 400;
  first.nodes.push({ id: 'my-note', type: 'text', text: 'ask Sam about util', x: 2100, y: 1100, width: 200, height: 80 });
  first.edges.push({ id: 'my-edge', fromNode: 'my-note', toNode: 'mod-util' }, { id: 'stale', fromNode: 'my-note', toNode: 'mod-old' });
  const again = buildCanvas(graph, { info, link, prev: first });
  const util = again.nodes.find((n) => n.id === 'mod-util');
  assert.deepEqual([util.x, util.y, util.width], [2000, 900, 400]);
  const g1 = again.nodes.find((n) => n.id === 'layer-layer-1');
  assert.ok(g1.x <= 2000 && g1.x + g1.width >= 2400, 'group wraps the moved card');
  assert.ok(again.nodes.some((n) => n.id === 'my-note'));
  assert.deepEqual(again.edges.filter((e) => !e.id.startsWith('e-')).map((e) => e.id), ['my-edge'], 'user edge kept, dangling one dropped');
  assert.equal(again.nodes.filter((n) => n.id === 'mod-util').length, 1, 'no duplicate cards');
});

test('a wide layer wraps into rows', () => {
  const wide = { ...graph, layered: [{ name: 'L', modules: Array.from({ length: 13 }, (_, i) => `m${i}/`) }], renderedEdges: [] };
  const cards = buildCanvas(wide).nodes.filter((n) => n.type === 'text');
  assert.equal(new Set(cards.map((c) => c.y)).size, 3);
  assert.ok(Math.max(...cards.map((c) => c.x)) < 6 * 340);
});

test('a card that changed layer moves with it, so layer groups do not overlap', () => {
  const g = (l0, l1) => ({ layered: [{ name: 'Layer 0', modules: l0 }, { name: 'Layer 1', modules: l1 }], renderedEdges: [] });
  const first = buildCanvas(g(['a/', 'b/'], ['c/']));
  const again = buildCanvas(g(['a/', 'c/'], ['b/']), { prev: first });
  const [g0, g1] = ['layer-layer-0', 'layer-layer-1'].map((id) => again.nodes.find((n) => n.id === id));
  assert.ok(g0.y + g0.height <= g1.y, 'Layer 0 group ends above Layer 1');
  const b = again.nodes.find((n) => n.id === 'mod-b');
  assert.ok(b.y >= g1.y && b.y + b.height <= g1.y + g1.height, 'b sits in Layer 1 now');
});

test('names that slug the same get distinct ids, and edges follow them', () => {
  const g = { layered: [{ name: 'L', modules: ['src/a_b', 'src/a-b', 'é/', 'ü/'] }], renderedEdges: [{ from: 'src/a-b', to: 'ü/', weight: 1 }] };
  const c = buildCanvas(g);
  const ids = c.nodes.filter((n) => n.type === 'text').map((n) => n.id);
  assert.deepEqual(ids, ['mod-src-a-b', 'mod-src-a-b-2', 'mod-_root', 'mod-_root-2']);
  assert.deepEqual(c.edges.map((e) => [e.id, e.fromNode, e.toNode]), [['e-src-a-b-2--_root-2', 'mod-src-a-b-2', 'mod-_root-2']]);
});

test('an unreadable canvas is left alone and the index still links to it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'canvas-'));
  const here = fileURLToPath(new URL('.', import.meta.url));
  try {
    const repo = join(dir, 'repo');
    mkdirSync(join(repo, 'src'), { recursive: true });
    writeFileSync(join(repo, 'src', 'a.js'), 'export const a = 1;\n');
    execFileSync(process.execPath, [join(here, '..', 'update-codemap', 'codemap.mjs'), '--root', repo], { stdio: 'ignore' });
    const codemap = join(dir, 'vault', 'Projects', 'P', 'Codemap');
    mkdirSync(codemap, { recursive: true });
    writeFileSync(join(codemap, 'repo-codemap.canvas'), '{ not json');
    execFileSync(process.execPath, [join(here, 'visualise-codemap.mjs'), '--root', repo, '--vault', join(dir, 'vault'), '--project-folder', 'P', '--quiet'], { stdio: 'ignore' });
    assert.equal(readFileSync(join(codemap, 'repo-codemap.canvas'), 'utf8'), '{ not json');
    assert.match(readFileSync(join(codemap, 'repo-codemap.md'), 'utf8'), /\[\[Projects\/P\/Codemap\/repo-codemap\.canvas\|module map canvas\]\]/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
