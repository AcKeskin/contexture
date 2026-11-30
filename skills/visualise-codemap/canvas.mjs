// The L1 module map as an Obsidian canvas (JSON Canvas 1.0): one card per module in its layer's
// group, edges with import counts. Cards link to the module notes. On a re-render, cards the user
// moved or resized keep their place, and cards, edges and groups the user added stay; only our own
// ids (layer-*, mod-*, e-*) are rewritten. Format per jsoncanvas.org and obsidianmd/obsidian-skills
// (MIT). No dependencies.

const CARD_W = 280;
const CARD_H = 120;
const GAP_X = 60;
const GAP_Y = 160;
const PAD = 40;
const PER_ROW = 6; // a wide layer wraps, so the canvas stays near screen-shaped
// Canvas preset colors: 1 red, 3 yellow, 5 cyan.
const COLOR = { cycle: '1', entry: '3', hub: '5' };

export function slugify(s) {
  const out = s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return out || '_root';
}
const OURS = /^(layer|mod|e)-/;

/**
 * graph: moduleGraph() output ({ layered, renderedEdges, entryModules, hubModules, cycleNodes }).
 * info: Map module -> { role, files }. link: (module) => wikilink target or null. prev: earlier canvas or null.
 */
export function buildCanvas(graph, { info = new Map(), link = () => null, prev = null } = {}) {
  const old = new Map((prev?.nodes || []).map((n) => [n.id, n]));
  const oldGroups = (prev?.nodes || []).filter((n) => n.type === 'group' && /^layer-/.test(n.id));
  // An old card keeps its place unless it sat in another layer's group: it moved layer.
  const centreIn = (c, g) => c.x + c.width / 2 >= g.x && c.x + c.width / 2 <= g.x + g.width && c.y + c.height / 2 >= g.y && c.y + c.height / 2 <= g.y + g.height;
  const sameLayer = (c, groupId) => {
    const hits = oldGroups.filter((g) => centreIn(c, g));
    return !hits.length || hits.some((g) => g.id === groupId);
  };
  // Different names can slug the same (a_b, a-b): later ones get -2, -3.
  const modId = new Map();
  const taken = new Set();
  for (const layer of graph.layered) {
    for (const m of layer.modules) {
      let id = `mod-${slugify(m)}`;
      for (let n = 2; taken.has(id); n++) id = `mod-${slugify(m)}-${n}`;
      taken.add(id);
      modId.set(m, id);
    }
  }
  const nodes = [];
  const groups = [];
  let y = 0;
  for (const layer of graph.layered) {
    if (!layer.modules.length) continue;
    const groupId = `layer-${slugify(layer.name)}`;
    const cards = layer.modules.map((m, i) => {
      const id = modId.get(m);
      const was = old.has(id) && sameLayer(old.get(id), groupId) ? old.get(id) : null;
      const meta = info.get(m) || {};
      const target = link(m);
      const title = target ? `[[${target}|${m}]]` : `\`${m}\``;
      const lines = [`### ${title}`];
      if (meta.role) lines.push(meta.role);
      if (meta.files) lines.push(`_${meta.files} file${meta.files === 1 ? '' : 's'}_`);
      const tags = [graph.entryModules?.has(m) && 'entry', graph.hubModules?.has(m) && 'hub', graph.cycleNodes?.has(m) && 'on a cycle'].filter(Boolean);
      if (tags.length) lines.push(tags.join(' · '));
      const color = graph.cycleNodes?.has(m) ? COLOR.cycle : graph.entryModules?.has(m) ? COLOR.entry : graph.hubModules?.has(m) ? COLOR.hub : undefined;
      return {
        id, type: 'text', text: lines.join('\n\n'),
        x: was ? was.x : (i % PER_ROW) * (CARD_W + GAP_X), y: was ? was.y : y + PAD + Math.floor(i / PER_ROW) * (CARD_H + GAP_X),
        width: was ? was.width : CARD_W, height: was ? was.height : CARD_H,
        ...(color ? { color } : {}),
      };
    });
    // The group box always wraps its cards where they are now, moved or not.
    const minX = Math.min(...cards.map((c) => c.x)) - PAD;
    const minY = Math.min(...cards.map((c) => c.y)) - PAD;
    const maxX = Math.max(...cards.map((c) => c.x + c.width)) + PAD;
    const maxY = Math.max(...cards.map((c) => c.y + c.height)) + PAD;
    groups.push({ id: groupId, type: 'group', label: layer.name, x: minX, y: minY, width: maxX - minX, height: maxY - minY });
    nodes.push(...cards);
    const rows = Math.ceil(layer.modules.length / PER_ROW);
    y += rows * CARD_H + (rows - 1) * GAP_X + 2 * PAD + GAP_Y;
  }
  const ids = new Set(nodes.map((n) => n.id));
  const edges = [];
  for (const e of graph.renderedEdges) {
    const fromNode = modId.get(e.from);
    const toNode = modId.get(e.to);
    if (!ids.has(fromNode) || !ids.has(toNode)) continue;
    edges.push({
      id: `e-${fromNode.slice(4)}--${toNode.slice(4)}`, fromNode, fromSide: 'bottom', toNode, toSide: 'top', label: String(e.weight),
      ...(e.bidir ? { fromEnd: 'arrow', toEnd: 'arrow', color: COLOR.cycle } : {}),
    });
  }
  // What the user added stays: their nodes, and their edges while both ends exist.
  const userNodes = (prev?.nodes || []).filter((n) => !OURS.test(n.id));
  const all = new Set([...ids, ...groups.map((g) => g.id), ...userNodes.map((n) => n.id)]);
  const userEdges = (prev?.edges || []).filter((e) => !OURS.test(e.id) && all.has(e.fromNode) && all.has(e.toNode));
  // Groups first so Obsidian draws them under the cards.
  return { nodes: [...groups, ...nodes, ...userNodes], edges: [...edges, ...userEdges] };
}
