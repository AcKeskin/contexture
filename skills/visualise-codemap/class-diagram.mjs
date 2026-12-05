// Mermaid classDiagram for a set of codemap classes. Used by visualise-codemap.mjs (per-module
// diagrams) and architecture.mjs (the draft of the architecture page).

// A codemap.json class in the shape parseClassGraph returns.
export function classFromJson(c) {
  return {
    kind: c.kind, name: c.name, file: c.file, namespace: c.namespace || '',
    extends: c.extends || [], implements: c.implements || [], attributes: c.attributes || [], fields: c.fields || [],
    methods: c.methods || [], signatures: c.signatures || [], values: c.values || [],
  };
}

// ── Class diagram ────────────────────────────────────────────────────────────
//
// Render a Mermaid classDiagram for a set of in-scope classes: members (fields with access
// marks, method signatures, enum values) and relations: extends `<|--`, implements `<|..`,
// owns `*--` (C++ value or unique_ptr member), uses `-->` (pointer, reference, shared
// handle) and has `o--` (a field whose language doesn't say). A relation to a project class
// outside the scope draws that class as an empty stub box, so the link stays visible.
const STUB_CAP = 12;
const FIELD_CAP = 8;
const VALUE_CAP = 8;
const PARAM_CAP = 4;

// The project class a written type names: `codec::IEncoder` / `Foo.Bar<T>` → IEncoder / Bar.
export function typeName(t) {
  return stripGenerics(String(t || '').replace(/<.*$/, '').split(/::|\./).pop());
}

// Every relation a class has, by target class name.
function classRelations(c) {
  const out = [];
  for (const b of c.extends) out.push({ target: typeName(b), kind: 'extends' });
  for (const b of c.implements) out.push({ target: typeName(b), kind: 'implements' });
  for (const f of c.fields) {
    const kind = f.owns === true ? 'owns' : f.owns === false ? 'uses' : 'has';
    for (const t of f.types && f.types.length ? f.types : [stripGenerics(f.type)]) out.push({ target: t, kind });
  }
  return out.filter((r) => r.target && r.target !== c.name);
}

export function renderClassDiagram(classesInScope, allClassNames, cfg, opts = {}) {
  if (!classesInScope.length) return null;

  // Deduplicate classes by name — when the same simple name appears in multiple
  // files (e.g. helper `StdioMcpClient` in several scripts), Mermaid merges them
  // into one node anyway and duplicate field/method lines compound. Keep first.
  const deduped = [];
  const seenNames = new Set();
  for (const c of classesInScope) {
    if (seenNames.has(c.name)) continue;
    seenNames.add(c.name);
    deduped.push(c);
  }
  const inScopeNames = new Set(deduped.map((c) => c.name));
  const knownNames = opts.knownNames || allClassNames;

  // A type with no relation and nothing inside renders as an empty box that pads the
  // diagram without adding information — drop it.
  const relatesInScope = new Set();
  for (const c of deduped) {
    for (const r of classRelations(c)) {
      if (inScopeNames.has(r.target)) { relatesInScope.add(c.name); relatesInScope.add(r.target); }
      else if (knownNames.has(r.target)) relatesInScope.add(c.name);
    }
  }
  const hasMembers = (c) => c.fields.length > 0 || (c.signatures || []).length > 0 || (c.methods || []).length > 0 || (c.values || []).length > 0;
  const renderable = deduped.filter((c) => relatesInScope.has(c.name) || hasMembers(c));
  if (!renderable.length) return null;
  const renderableNames = new Set(renderable.map((c) => c.name));

  // Edges, plus stub boxes for project classes outside the scope.
  const edges = [];
  const stubs = new Set();
  const edgeKeys = new Set();
  for (const c of renderable) {
    const kinds = new Map(); // one edge per target, the strongest kind
    for (const r of classRelations(c)) {
      const isInScope = renderableNames.has(r.target);
      if (!isInScope && !knownNames.has(r.target)) continue;
      if (!isInScope && !stubs.has(r.target)) {
        if (stubs.size >= STUB_CAP) continue;
        stubs.add(r.target);
      }
      const rank = { extends: 4, implements: 3, owns: 2, has: 1, uses: 0 };
      if (!kinds.has(r.target) || rank[r.kind] > rank[kinds.get(r.target)]) kinds.set(r.target, r.kind);
    }
    for (const [target, kind] of kinds) {
      const key = `${c.name} ${target}`;
      if (edgeKeys.has(key)) continue;
      edgeKeys.add(key);
      edges.push({ from: c.name, to: target, kind });
    }
  }

  const lines = [];
  lines.push('```mermaid');
  lines.push('classDiagram');
  // Top-to-bottom layout so inheritance hierarchies render parent-above-child
  // instead of stretching horizontally into an unreadable strip.
  lines.push('  direction TB');

  for (const c of renderable) {
    lines.push(`  class ${sanitizeClassName(c.name)} {`);
    if (c.kind === 'interface') lines.push('    <<interface>>');
    else if (c.kind === 'enum' || c.kind === 'enumeration') lines.push('    <<enumeration>>');
    else if (c.kind === 'struct') lines.push('    <<struct>>');
    else if (c.kind === 'record') lines.push('    <<record>>');
    const isAbstract = c.attributes.some((a) => /abstract/i.test(a)) ||
      c.extends.some((e) => /^Abstract/.test(e));
    if (isAbstract && c.kind === 'class') lines.push('    <<abstract>>');
    for (const v of (c.values || []).slice(0, VALUE_CAP)) lines.push(`    ${sanitizeMember(v)}`);
    if ((c.values || []).length > VALUE_CAP) lines.push(`    ${c.values.length - VALUE_CAP} more`);
    for (const line of fieldLines(c)) lines.push(`    ${line}`);
    for (const line of methodLines(c, cfg.classMethodCap)) lines.push(`    ${line}`);
    lines.push('  }');
  }
  for (const name of stubs) lines.push(`  class ${sanitizeClassName(name)}`);

  const arrow = { extends: '<|--', implements: '<|..', owns: '*--', uses: '-->', has: 'o--' };
  for (const e of edges) {
    const from = sanitizeClassName(e.from);
    const to = sanitizeClassName(e.to);
    // Inheritance reads parent-first so the parent sits above the child.
    if (e.kind === 'extends' || e.kind === 'implements') lines.push(`  ${to} ${arrow[e.kind]} ${from}`);
    else lines.push(`  ${from} ${arrow[e.kind]} ${to}`);
  }

  lines.push('```');
  return lines.join('\n');
}

const ACCESS_MARK = { public: '+', private: '-', protected: '#', internal: '~' };

// Fields, deduped by name, in Mermaid's canonical `name : Type` form (NOT `Type name` —
// older Mermaid versions in Obsidian's bundle reject the latter, silently dropping all
// subsequent relations).
function fieldLines(c) {
  const out = [];
  const seen = new Set();
  for (const f of c.fields) {
    if (seen.has(f.name) || out.length >= FIELD_CAP) continue;
    seen.add(f.name);
    const mark = ACCESS_MARK[f.access] || '+';
    const type = f.type ? shortMemberType(f.type) : '';
    const name = sanitizeMember(f.name);
    if (!name) continue;
    out.push(type ? `${mark}${name} : ${type}` : `${mark}${name}`);
  }
  if (c.fields.length > out.length && out.length === FIELD_CAP) out.push(`${c.fields.length - FIELD_CAP} more fields`);
  return out;
}

// Methods as `+name(Type, Type) Return`, public first, abstract marked `*` and static `$`.
// Types are shortened and stripped of the characters Mermaid's parser trips on.
function methodLines(c, cap) {
  const sigs = (c.signatures && c.signatures.length)
    ? c.signatures
    : (c.methods || []).map((name) => ({ name, params: null, returns: '', access: 'public' }));
  const order = { public: 0, internal: 1, protected: 2, private: 3 };
  const picked = [...sigs].sort((a, b) => (order[a.access] ?? 0) - (order[b.access] ?? 0)).slice(0, cap);
  const out = [];
  for (const m of picked) {
    const name = sanitizeMember(m.name);
    if (!name) continue;
    let params = '';
    if (m.params) {
      const shown = m.params.slice(0, PARAM_CAP).map((p) => shortMemberType(p.type) || sanitizeMember(p.name)).filter(Boolean);
      if (m.params.length > PARAM_CAP) shown.push('...');
      params = shown.join(', ');
    }
    const ret = shortMemberType(m.returns);
    const suffix = m.abstract ? '*' : m.static ? '$' : '';
    out.push(`${ACCESS_MARK[m.access] || '+'}${name}(${params})${suffix}${ret ? ' ' + ret : ''}`);
  }
  if (sigs.length > picked.length) out.push(`${sigs.length - picked.length} more methods()`);
  return out;
}

// `const std::vector<flow::Foo*>&` → `vector~Foo~`: no qualifiers, scopes, pointers or
// references, generics in Mermaid's `~T~` form, at most 32 characters.
function shortMemberType(t) {
  if (!t) return '';
  let s = String(t)
    .replace(/\b(const|volatile|mutable|readonly|unsigned|signed|struct|class|typename|ref|out|in)\b/g, (w) => (w === 'unsigned' || w === 'signed' ? w : ''))
    .replace(/[A-Za-z_]\w*(::|\.)/g, '')
    .replace(/[*&]/g, '')
    .replace(/[()]/g, ' ')
    .replace(/</g, '~').replace(/>/g, '~')
    .replace(/[^A-Za-z0-9_~\[\], ]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ' ')
    .replace(/ ?~ ?/g, '~')
    .trim();
  // Too long: keep the outer type name.
  if (s.length > 32) s = s.split('~')[0].slice(0, 32);
  // Unbalanced tildes break the parser.
  if ((s.match(/~/g) || []).length % 2) s = s.replace(/~/g, '');
  return s;
}

function sanitizeMember(s) {
  return String(s || '').replace(/[^A-Za-z0-9_]/g, '');
}

export function stripGenerics(t) {
  if (!t) return '';
  // "List<Foo>" → "List"; "Mrtk3KnowledgeEntry" → "Mrtk3KnowledgeEntry".
  // For composition we want the inner type; but C# generic params aren't carried
  // through the codemap fields format (often it's just "List"), so we strip the
  // outer wrapper and try both. Caller already passes wrapped form.
  const m = t.match(/^([A-Za-z_][A-Za-z0-9_]*)/);
  return m ? m[1] : t;
}

export function sanitizeClassName(s) {
  // Mermaid classDiagram doesn't accept non-identifier chars in class names.
  return s.replace(/[^A-Za-z0-9_]/g, '_');
}

export function sanitizeMermaidLabel(s) {
  // Mermaid classDiagram is whitespace-sensitive around method signatures and
  // breaks on `<`, `>`, backticks, newlines, and `@` (which it treats as the
  // annotation/stereotype escape). Strip / substitute conservatively.
  return s
    .replace(/[`\n\r]/g, '')
    .replace(/@/g, '')
    .replace(/</g, '~')
    .replace(/>/g, '~')
    .trim();
}

