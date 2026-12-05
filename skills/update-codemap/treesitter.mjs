// AST-based multi-language extraction for update-codemap, via web-tree-sitter (WASM).
//
// Produces the SAME shapes the regex extractors in codemap.mjs produce, so the caller
// can swap transparently:
//   classes: [{ name, kind, extends[], implements[], fields:[{name,type}], namespace, attributes[] }]
//   exports: [{ name }]
//   imports: [ "target", ... ]   (bare module/path strings, resolved later by resolveImport)
//   calls:   [{ caller, callee }] (attached by extractWithTreeSitter via extractCalls(),
//            NOT by the per-language extractors; syntactic / name-matched call edges)
//   symbols: [{ name, kind, line, endLine, parent? }] (attached via extractOutline(): the
//            file's classes and functions with 1-based line ranges)
//
// Design:
//   - Grammars ship as prebuilt WASM via the optional `tree-sitter-wasms` dep. If the
//     deps aren't installed, `initTreeSitter()` returns null and the caller falls back
//     to regex. The module NEVER throws on a missing dep — graceful degradation.
//   - The grammar dir is resolved relative to THIS module via import.meta.url, never cwd
//     (the skill is symlinked into ~/.claude; per no-hardcoded-machine-paths).
//   - Each language is a self-contained spec: which grammar, and an extractor that walks
//     the parsed tree. Queries/walks were authored against the real grammar node names
//     (dumped from tree-sitter-wasms@0.1.13), not guesses.
//   - ABI: tree-sitter-wasms@0.1.13 grammars require the web-tree-sitter 0.25 line.
//     0.26+ dropped the old grammar ABI; 0.24- is CommonJS-only. Pin ~0.25 (package.json).

import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WASM_DIR = path.join(HERE, 'node_modules', 'tree-sitter-wasms', 'out');

// Map our internal lang tags → tree-sitter-wasms grammar basenames.
const GRAMMAR_BY_LANG = {
  python: 'python',
  java: 'java',
  kotlin: 'kotlin',
  swift: 'swift',
  rust: 'rust',
  go: 'go',
  cpp: 'cpp', // serves both cpp-header and cpp-impl
  ts: 'typescript', // plain .ts / .js
  tsx: 'tsx',        // .tsx / .jsx (JSX-capable grammar)
  csharp: 'c_sharp',
  c: 'c',
  ruby: 'ruby',
  php: 'php',
};

let _tsModule = null;     // the web-tree-sitter module, or false if unavailable
let _initDone = false;
const _langCache = new Map();

// Returns the web-tree-sitter module once initialised, or null if the optional deps
// are not installed / fail to load. Cached. Never throws.
export async function initTreeSitter() {
  if (_initDone) return _tsModule || null;
  _initDone = true;
  try {
    if (!fs.existsSync(WASM_DIR)) { _tsModule = false; return null; }
    const ts = await import('web-tree-sitter');
    await ts.Parser.init();
    _tsModule = ts;
    return ts;
  } catch {
    _tsModule = false;
    return null;
  }
}

async function loadLanguage(ts, lang) {
  const grammar = GRAMMAR_BY_LANG[lang];
  if (!grammar) return null;
  if (_langCache.has(grammar)) return _langCache.get(grammar);
  const wasm = path.join(WASM_DIR, `tree-sitter-${grammar}.wasm`);
  if (!fs.existsSync(wasm)) { _langCache.set(grammar, null); return null; }
  try {
    const language = await ts.Language.load(wasm);
    _langCache.set(grammar, language);
    return language;
  } catch {
    _langCache.set(grammar, null);
    return null;
  }
}

export function isTreeSitterLang(lang) {
  return Object.prototype.hasOwnProperty.call(GRAMMAR_BY_LANG, lang);
}

// --- small tree-walk helpers -------------------------------------------------

// The tree being extracted, walked once: every named node in pre-order, so a node's
// subtree is the slice [start, end). Set by extractWithTreeSitter for one file at a time.
// Each extractor pass reads this list instead of re-walking (and re-marshalling) the tree.
let walked = null;

function indexTree(root) {
  const nodes = [];
  const start = new Map();
  const end = new Map();
  const open = [];
  const cursor = root.walk();
  const enter = () => {
    if (!cursor.nodeIsNamed) { open.push(null); return; }
    const node = cursor.currentNode;
    // Read the type once; the getter crosses into WASM on every access.
    Object.defineProperty(node, 'type', { value: cursor.nodeType });
    start.set(node.id, nodes.length);
    nodes.push(node);
    open.push(node.id);
  };
  const leave = () => {
    const id = open.pop();
    if (id !== null) end.set(id, nodes.length);
  };
  enter();
  for (;;) {
    if (cursor.gotoFirstChild()) { enter(); continue; }
    leave();
    while (!cursor.gotoNextSibling()) {
      if (!cursor.gotoParent()) { cursor.delete(); return { nodes, start, end }; }
      leave();
    }
    enter();
  }
}

// Pre-order named descendants of `node`, itself first.
function descendants(node) {
  const s = walked && walked.start.get(node.id);
  if (s !== undefined && s !== null) return walked.nodes.slice(s, walked.end.get(node.id));
  const out = [];
  const stack = [node];
  while (stack.length) {
    const n = stack.pop();
    out.push(n);
    for (let i = n.namedChildCount - 1; i >= 0; i--) stack.push(n.namedChild(i));
  }
  return out;
}

function childField(node, field) {
  return node.childForFieldName ? node.childForFieldName(field) : null;
}

// First descendant (incl. self) of one of the given types.
function firstOfType(node, types) {
  const set = new Set(Array.isArray(types) ? types : [types]);
  const s = walked && walked.start.get(node.id);
  if (s !== undefined && s !== null) {
    for (let i = s, e = walked.end.get(node.id); i < e; i++) if (set.has(walked.nodes[i].type)) return walked.nodes[i];
    return null;
  }
  for (const d of descendants(node)) if (set.has(d.type)) return d;
  return null;
}

// All direct/indirect descendants of a type, but NOT descending past a `stopType`
// boundary (so nested classes' members don't leak into the outer class).
function collectShallow(node, type, stopTypes) {
  const out = [];
  const stop = new Set(stopTypes || []);
  const visit = (n, isRoot) => {
    if (!isRoot && stop.has(n.type)) return; // don't descend into nested decls
    if (!isRoot && n.type === type) { out.push(n); return; }
    for (let i = 0; i < n.namedChildCount; i++) visit(n.namedChild(i), false);
  };
  visit(node, true);
  return out;
}

function mk(name, kind, { extends: ext = [], implements: impl = [], fields = [], namespace = '', attributes = [], methods = [] } = {}) {
  return { name, kind, extends: ext, implements: impl, fields, namespace, attributes, methods };
}

// Method names declared directly in a class/interface body node, for the type-resolution cross-file
// type registry (Type → methods). Generic over the body node + the method node types +
// the name-node types a language uses. Best-effort; only used to confirm an imported
// receiver's method exists on the imported type.
function methodNamesIn(bodyNode, methodTypes, nameTypes) {
  const out = [];
  if (!bodyNode) return out;
  for (const m of descendants(bodyNode)) {
    if (!methodTypes.includes(m.type)) continue;
    for (const nt of nameTypes) {
      const id = firstOfType(m, nt);
      if (id) { out.push(id.text); break; }
    }
  }
  return out;
}

// Normalise a language-specific module/import path into a `/`-separated path-like target
// that codemap.mjs's resolveImport (branch 2 + bySuffix/basename) can map to an in-repo
// file. `dropLast` drops the trailing symbol segment (Java/Rust import a *type* whose last
// segment is the symbol, not a path component). Resolution stays best-effort by design —
// package-style imports that name a folder resolve to a module-level edge.
function modulePathTarget(raw, { sep, dropLast = false, dropHead = [] } = {}) {
  let parts = raw.split(sep).filter(Boolean);
  while (parts.length && dropHead.includes(parts[0])) parts = parts.slice(1);
  if (dropLast && parts.length > 1) parts = parts.slice(0, -1);
  return parts.join('/');
}

// --- member helpers (signatures, access, named types) --------------------------

// A field with the named types its type node mentions (`Map<string, Foo>` → ['Map', 'Foo']),
// so a renderer can link `List<Bar>` to Bar. Left off when there are none.
function withTypes(field, typeNode, idType) {
  if (!typeNode) return field;
  const types = [];
  for (const d of descendants(typeNode)) if (d.type === idType && !types.includes(d.text)) types.push(d.text);
  return types.length ? { ...field, types } : field;
}

function shortType(text) {
  return (text || '').replace(/^:\s*/, '').replace(/\s+/g, ' ').trim();
}

// TS: `private x`, `#x` → private; otherwise public.
function tsAccess(node, name) {
  if (name && name.startsWith('#')) return 'private';
  const mod = node.namedChildren.find((c) => c.type === 'accessibility_modifier');
  return mod ? mod.text : 'public';
}

function tsSignatures(body) {
  const out = [];
  if (!body) return out;
  for (const m of body.namedChildren) {
    if (m.type !== 'method_definition' && m.type !== 'method_signature' && m.type !== 'abstract_method_signature') continue;
    const name = childField(m, 'name')?.text;
    if (!name || name === 'constructor' || out.length >= SIGNATURE_CAP) continue;
    const params = [];
    const list = childField(m, 'parameters');
    if (list) for (const p of list.namedChildren) {
      if (p.type !== 'required_parameter' && p.type !== 'optional_parameter') continue;
      const pat = childField(p, 'pattern');
      params.push({ name: (pat?.text || '').replace(/^\.\.\./, '...'), type: shortType(childField(p, 'type')?.text) });
    }
    const sig = { name, params, returns: shortType(childField(m, 'return_type')?.text), access: tsAccess(m, name) };
    if (m.type === 'abstract_method_signature') sig.abstract = true;
    if (m.children.some((c) => c.type === 'static')) sig.static = true;
    out.push(sig);
  }
  return out;
}

// C#: the written modifier, else private for class members and public for interface ones.
function csAccess(node, kind) {
  for (const c of node.namedChildren) if (c.type === 'modifier' && /^(public|private|protected|internal)$/.test(c.text)) return c.text;
  return kind === 'interface' ? 'public' : 'private';
}

function csSignatures(body, kind) {
  const out = [];
  if (!body) return out;
  for (const m of collectShallow(body, 'method_declaration', ['declaration_list'])) {
    const name = childField(m, 'name')?.text;
    if (!name || out.length >= SIGNATURE_CAP) continue;
    const params = [];
    const list = childField(m, 'parameters');
    if (list) for (const p of list.namedChildren) {
      if (p.type !== 'parameter') continue;
      params.push({ name: childField(p, 'name')?.text || '', type: shortType(childField(p, 'type')?.text) });
    }
    const returns = shortType((childField(m, 'returns') || childField(m, 'type'))?.text);
    const sig = { name, params, returns, access: csAccess(m, kind) };
    const mods = m.namedChildren.filter((c) => c.type === 'modifier').map((c) => c.text);
    if (mods.includes('abstract') || kind === 'interface') sig.abstract = true;
    if (mods.includes('static')) sig.static = true;
    out.push(sig);
  }
  return out;
}

// Python: methods straight in the class body (decorated ones too); `self`/`cls` left out,
// `_name` is private, dunders other than the listed ones are skipped.
function pySignatures(body) {
  const out = [];
  if (!body) return out;
  for (let m of body.namedChildren) {
    let isStatic = false;
    if (m.type === 'decorated_definition') {
      isStatic = m.namedChildren.some((c) => c.type === 'decorator' && /staticmethod|classmethod/.test(c.text));
      m = childField(m, 'definition') || m;
    }
    if (m.type !== 'function_definition') continue;
    const name = childField(m, 'name')?.text;
    if (!name || (/^__.*__$/.test(name)) || out.length >= SIGNATURE_CAP) continue;
    const params = [];
    const list = childField(m, 'parameters');
    if (list) for (const p of list.namedChildren) {
      const id = p.type === 'identifier' ? p : (childField(p, 'name') || firstOfType(p, 'identifier'));
      if (!id || id.text === 'self' || id.text === 'cls') continue;
      params.push({ name: id.text, type: shortType(childField(p, 'type')?.text) });
    }
    const returns = shortType(childField(m, 'return_type')?.text).replace(/^(['"])(.*)\1$/, '$2');
    const sig = { name, params, returns, access: name.startsWith('_') ? 'private' : 'public' };
    if (isStatic) sig.static = true;
    out.push(sig);
  }
  return out;
}

// --- C++ member helpers --------------------------------------------------------

const SIGNATURE_CAP = 40;   // methods kept per type
const ENUM_VALUE_CAP = 30;  // enum values kept per enum
// Wrappers whose target the holder does not own: the type inside is used, not owned.
const CPP_SHARED_WRAPPERS = new Set(['shared_ptr', 'weak_ptr', 'span', 'string_view', 'reference_wrapper', 'observer_ptr', 'ComPtr']);

// Every declarator of a member (`int x = 0, y;` has two).
function cppDeclarators(m) {
  const out = [];
  for (let i = 0; i < m.childCount; i++) if (m.fieldNameForChild(i) === 'declarator') out.push(m.child(i));
  return out;
}

// `Foo* Bar()` nests as pointer_declarator > function_declarator, so unwrap to find the
// function_declarator rather than testing the outermost declarator's type. Without this
// a pointer-returning method reads as a data member.
function cppFunctionDeclarator(d) {
  for (let cur = d, hops = 0; cur && hops < 4; hops++) {
    if (cur.type === 'function_declarator') return cur;
    // pointer_declarator exposes a `declarator` field; reference_declarator holds its
    // inner declarator positionally, so fall back to the first *_declarator child.
    let next = childField(cur, 'declarator');
    if (!next) {
      for (let i = 0; i < cur.namedChildCount; i++) {
        const c = cur.namedChild(i);
        if (c.type.endsWith('_declarator')) { next = c; break; }
      }
    }
    cur = next;
  }
  return null;
}

// The name is the function_declarator's OWN declarator field. A deep search would find a
// parameter's identifier first, since the method name is a field_identifier.
function cppDeclaredName(fnDecl) {
  const id = childField(fnDecl, 'declarator');
  if (!id) return null;
  if (id.type !== 'field_identifier' && id.type !== 'identifier' && id.type !== 'qualified_identifier') return null;
  return id.text.split('::').pop();
}

// Pointer / reference marks a declarator adds in front of its name (`Foo* const& x` → '*&').
function cppDeclaratorMarks(d) {
  let marks = '';
  for (let cur = d, hops = 0; cur && hops < 6; hops++) {
    if (cur.type === 'pointer_declarator' || cur.type === 'abstract_pointer_declarator') marks += '*';
    else if (cur.type === 'reference_declarator' || cur.type === 'abstract_reference_declarator') marks += cur.text.trimStart().startsWith('&&') ? '&&' : '&';
    else if (cur.type === 'function_declarator' || cur.type === 'field_identifier' || cur.type === 'identifier') break;
    let next = childField(cur, 'declarator');
    if (!next) for (let i = 0; i < cur.namedChildCount; i++) { const c = cur.namedChild(i); if (c.type.endsWith('_declarator')) { next = c; break; } }
    cur = next;
  }
  return marks;
}

// A type as written, short: `const std::vector<Foo>&` → `vector<Foo>&`. No `std::`, no
// const, whitespace collapsed.
function cppTypeText(typeNode, declarator) {
  if (!typeNode) return '';
  const t = typeNode.text.replace(/\bstd::/g, '').replace(/\s+/g, ' ').trim();
  return t + (declarator ? cppDeclaratorMarks(declarator) : '');
}

// Parameters as { name, type }; a defaulted one keeps its type, a pack reads `...`.
function cppParams(fnDecl) {
  const list = childField(fnDecl, 'parameters');
  const out = [];
  if (!list) return out;
  for (let i = 0; i < list.namedChildCount; i++) {
    const p = list.namedChild(i);
    if (p.type === 'variadic_parameter_declaration' || p.type === 'variadic_parameter') { out.push({ name: '...', type: '' }); continue; }
    if (p.type !== 'parameter_declaration' && p.type !== 'optional_parameter_declaration') continue;
    const d = childField(p, 'declarator');
    const id = d ? (d.type === 'identifier' ? d : firstOfType(d, 'identifier')) : null;
    out.push({ name: id ? id.text : '', type: cppTypeText(childField(p, 'type'), d) });
  }
  return out;
}

// The named types a member's type mentions, wrappers left out (`unique_ptr<codec::IEncoder>`
// → ['IEncoder']), and whether the holder owns them: a value, unique_ptr, optional or a
// container of values owns; a pointer, reference or shared handle only uses.
function cppTypeRefs(typeNode, declarator) {
  const types = [];
  let owns = true;
  if (declarator && /[*&]/.test(cppDeclaratorMarks(declarator))) owns = false;
  if (!typeNode) return { types, owns };
  for (const d of descendants(typeNode)) {
    if (d.type === 'abstract_pointer_declarator' || d.type === 'abstract_reference_declarator') owns = false;
    if (d.type !== 'type_identifier') continue;
    const parent = d.parent;
    const isTemplateName = parent && parent.type === 'template_type' && childField(parent, 'name')?.id === d.id;
    if (isTemplateName && CPP_SHARED_WRAPPERS.has(d.text)) { owns = false; continue; }
    // A std:: name (`std::vector`, `std::string`) is a wrapper or a library type, not a project one.
    const holder = isTemplateName ? parent.parent : parent;
    const isStd = holder && holder.type === 'qualified_identifier' && childField(holder, 'scope')?.text === 'std';
    if (isStd || types.includes(d.text)) continue;
    types.push(d.text);
  }
  return { types, owns };
}

// The type a base-list entry names, without scope or template arguments.
function cppTypeHead(node) {
  if (node.type === 'type_identifier') return node.text;
  if (node.type === 'template_type' || node.type === 'qualified_identifier') {
    const name = childField(node, 'name');
    return name ? cppTypeHead(name) : null;
  }
  return null;
}

// The enclosing namespaces of a node, outermost first: `flow::codec`. Anonymous ones are skipped.
function cppNamespaceOf(node) {
  const parts = [];
  for (let a = node.parent; a; a = a.parent) {
    if (a.type !== 'namespace_definition') continue;
    const n = childField(a, 'name');
    if (n) parts.unshift(n.text.replace(/\s+/g, ''));
  }
  return parts.join('::');
}

// --- per-language extractors -------------------------------------------------
// Each returns { classes, exports, imports }. `text` is the full file source.
// Call edges are NOT produced here — extractCalls() (below) walks the same tree
// separately and extractWithTreeSitter attaches the result as `calls`.

const EXTRACTORS = {
  python(root) {
    const classes = [], exports = [], imports = [];
    for (const n of descendants(root)) {
      if (n.type === 'class_definition') {
        const name = childField(n, 'name')?.text;
        if (!name) continue;
        // superclasses: (argument_list (identifier|attribute)...)
        const supers = childField(n, 'superclasses');
        const bases = [];
        if (supers) for (let i = 0; i < supers.namedChildCount; i++) {
          const t = supers.namedChild(i).text.trim();
          if (t) bases.push(t.split('.').pop());
        }
        // Fields: `self.x = ...` assignments anywhere in the class body.
        const fields = [];
        const seen = new Set();
        const body = childField(n, 'body');
        if (body) for (const d of descendants(body)) {
          if (d.type === 'assignment') {
            const left = childField(d, 'left');
            if (left && left.type === 'attribute') {
              const obj = childField(left, 'object');
              const attr = childField(left, 'attribute');
              if (obj && obj.text === 'self' && attr && !seen.has(attr.text)) {
                seen.add(attr.text);
                fields.push({ name: attr.text, type: '' });
              }
            }
          }
        }
        const signatures = pySignatures(body);
        const methods = signatures.filter((m) => m.access === 'public').map((m) => m.name);
        classes.push({ ...mk(name, 'class', { extends: bases, fields, methods }), signatures });
        exports.push({ name });
      }
    }
    for (const n of descendants(root)) {
      if (n.type === 'import_from_statement') {
        const mod = childField(n, 'module_name');
        // `from core.shape import X` → core/shape ; leading dots are relative (drop them).
        if (mod) imports.push(modulePathTarget(mod.text.replace(/^\.+/, ''), { sep: '.' }));
        // `from app import util` may import a submodule: `py-from:<dots><path>/<name>`, which
        // codemap.mjs resolves only on an exact `<path>/<name>.py` (or package) match.
        if (mod) {
          const dots = mod.text.match(/^\.*/)[0];
          const base = modulePathTarget(mod.text.slice(dots.length), { sep: '.' });
          for (let i = 0; i < n.namedChildCount; i++) {
            const c = n.namedChild(i);
            if (c.id === mod.id) continue;
            const nameNode = c.type === 'aliased_import' ? childField(c, 'name') : c;
            if (nameNode && nameNode.type === 'dotted_name') imports.push(`py-from:${dots}${base ? base + '/' : ''}${nameNode.text.replace(/\./g, '/')}`);
          }
        }
      } else if (n.type === 'import_statement') {
        const mod = childField(n, 'name') || n.namedChild(0);
        if (mod) imports.push(modulePathTarget(mod.text, { sep: '.' }));
      }
    }
    return { classes, exports, imports };
  },

  java(root) {
    const classes = [], exports = [], imports = [];
    let pkg = '';
    for (const n of descendants(root)) {
      if (n.type === 'package_declaration') { pkg = (firstOfType(n, 'scoped_identifier') || n).text; }
      if (n.type === 'import_declaration') {
        const id = firstOfType(n, 'scoped_identifier') || firstOfType(n, 'identifier');
        // `import geo.core.Shape` → geo/core/Shape (last segment is the type/symbol).
        if (id) imports.push(modulePathTarget(id.text, { sep: '.' }));
      }
      if (n.type === 'class_declaration' || n.type === 'interface_declaration') {
        const name = childField(n, 'name')?.text;
        if (!name) continue;
        const kind = n.type === 'interface_declaration' ? 'interface' : 'class';
        const ext = [], impl = [];
        const sc = childField(n, 'superclass');
        if (sc) { const t = firstOfType(sc, 'type_identifier'); if (t) ext.push(t.text); }
        const ifaces = childField(n, 'interfaces');
        if (ifaces) for (const t of collectShallow(ifaces, 'type_identifier', ['class_body'])) impl.push(t.text);
        // interface `extends` is recorded under `interfaces` too in Java grammar; for an
        // interface declaration treat them as extends.
        const body = childField(n, 'body');
        const fields = [];
        if (body) for (const fd of collectShallow(body, 'field_declaration', ['class_body', 'interface_body'])) {
          const type = childField(fd, 'type')?.text || '';
          const decl = firstOfType(fd, 'variable_declarator');
          const fname = decl ? childField(decl, 'name')?.text : null;
          if (fname) fields.push({ name: fname, type });
        }
        classes.push(mk(name, kind, kind === 'interface'
          ? { extends: impl, fields, namespace: pkg }
          : { extends: ext, implements: impl, fields, namespace: pkg }));
        exports.push({ name });
      }
    }
    return { classes, exports, imports };
  },

  kotlin(root) {
    const classes = [], exports = [], imports = [];
    for (const n of descendants(root)) {
      if (n.type === 'import_header') {
        const id = firstOfType(n, 'identifier');
        // `import geo.core.Shape` → geo/core/Shape (last segment is the type/symbol).
        if (id) imports.push(modulePathTarget(id.text, { sep: '.' }));
      }
      if (n.type === 'class_declaration' || n.type === 'interface_declaration' || n.type === 'object_declaration') {
        // Kotlin class name is an unlabelled (type_identifier) DIRECT child (node identity
        // across WASM objects is unreliable, so iterate direct children rather than filter
        // descendants by .parent).
        let nameNode = null;
        for (let i = 0; i < n.namedChildCount; i++) {
          if (n.namedChild(i).type === 'type_identifier') { nameNode = n.namedChild(i); break; }
        }
        const name = nameNode?.text;
        if (!name) continue;
        const isInterface = n.type === 'interface_declaration' || n.text.startsWith('interface');
        const supers = [];
        for (const ds of collectShallow(n, 'delegation_specifier', ['class_body'])) {
          const t = firstOfType(ds, 'type_identifier');
          if (t) supers.push(t.text);
        }
        const fields = [];
        const body = firstOfType(n, 'class_body');
        if (body) for (const pd of collectShallow(body, 'property_declaration', ['class_body'])) {
          const vd = firstOfType(pd, 'variable_declaration');
          const id = vd ? firstOfType(vd, 'simple_identifier') : null;
          const ut = vd ? firstOfType(vd, 'user_type') : null;
          if (id) fields.push({ name: id.text, type: ut ? ut.text : '' });
        }
        // Kotlin doesn't syntactically split base-class vs interface; record as implements
        // (conventional for the visualizer's relation edge), which the sweep accepts.
        classes.push(mk(name, isInterface ? 'interface' : 'class', { implements: supers, fields }));
        exports.push({ name });
      }
    }
    return { classes, exports, imports };
  },

  swift(root) {
    const classes = [], exports = [], imports = [];
    for (const n of descendants(root)) {
      if (n.type === 'import_declaration') {
        const id = firstOfType(n, 'simple_identifier') || firstOfType(n, 'identifier');
        if (id) imports.push(id.text);
      }
      if (n.type === 'class_declaration' || n.type === 'protocol_declaration') {
        const name = childField(n, 'name')?.text || firstOfType(n, 'type_identifier')?.text;
        if (!name) continue;
        // struct/enum/class all use class_declaration in the swift grammar; the leading
        // keyword disambiguates.
        const head = n.text.slice(0, 24);
        const kind = /\bstruct\b/.test(head) ? 'struct'
          : /\benum\b/.test(head) ? 'enumeration'
          : n.type === 'protocol_declaration' ? 'interface' : 'class';
        const supers = [];
        for (const isp of collectShallow(n, 'inheritance_specifier', ['class_body'])) {
          const t = firstOfType(isp, 'type_identifier');
          if (t) supers.push(t.text);
        }
        const fields = [];
        const body = firstOfType(n, 'class_body');
        if (body) for (const pd of collectShallow(body, 'property_declaration', ['class_body'])) {
          const pat = firstOfType(pd, 'pattern');
          const id = pat ? firstOfType(pat, 'simple_identifier') : firstOfType(pd, 'simple_identifier');
          const ann = childField(pd, 'type') || firstOfType(pd, 'type_annotation');
          if (id) fields.push({ name: id.text, type: ann ? (firstOfType(ann, 'type_identifier')?.text || '') : '' });
        }
        // Swift conformance/inheritance is one syntactic list; record as implements so the
        // protocol-conformance (the common case) shows as the relation edge.
        classes.push(mk(name, kind, { implements: supers, fields }));
        exports.push({ name });
      }
    }
    return { classes, exports, imports };
  },

  rust(root) {
    const classes = [], exports = [], imports = [];
    const byName = new Map();
    const ensure = (name, kind) => {
      let c = byName.get(name);
      if (!c) { c = mk(name, kind); byName.set(name, c); classes.push(c); exports.push({ name }); }
      return c;
    };
    for (const n of descendants(root)) {
      if (n.type === 'use_declaration') {
        const arg = childField(n, 'argument');
        // `use crate::core::shape::Shape;` → core/shape (drop crate/self/super head, drop
        // the trailing symbol segment).
        if (arg) imports.push(modulePathTarget(arg.text, { sep: '::', dropLast: true, dropHead: ['crate', 'self', 'super'] }));
      }
      if (n.type === 'struct_item' || n.type === 'enum_item') {
        const name = childField(n, 'name')?.text;
        if (!name) continue;
        const c = ensure(name, n.type === 'enum_item' ? 'enumeration' : 'struct');
        const body = firstOfType(n, 'field_declaration_list');
        if (body) for (const fd of collectShallow(body, 'field_declaration', [])) {
          const fn = childField(fd, 'name')?.text;
          const ty = childField(fd, 'type')?.text || '';
          if (fn) c.fields.push({ name: fn, type: ty });
        }
      }
      if (n.type === 'trait_item') {
        const name = childField(n, 'name')?.text;
        if (name) ensure(name, 'interface');
      }
      // `impl Trait for Type` → Type implements Trait.
      if (n.type === 'impl_item') {
        const trait = childField(n, 'trait');
        const ty = childField(n, 'type');
        if (trait && ty) {
          const c = ensure(ty.text.replace(/<.*$/, ''), 'struct');
          const tn = (firstOfType(trait, 'type_identifier') || trait).text.replace(/<.*$/, '');
          if (!c.implements.includes(tn)) c.implements.push(tn);
        }
      }
    }
    return { classes, exports, imports };
  },

  go(root) {
    const classes = [], exports = [], imports = [];
    for (const n of descendants(root)) {
      if (n.type === 'import_spec') {
        const p = childField(n, 'path') || firstOfType(n, 'interpreted_string_literal');
        // Go import path `example.com/proj/core` → keep as path; resolver matches the
        // trailing package dir segment against in-repo dirs/files.
        if (p) imports.push(p.text.replace(/^["`]|["`]$/g, ''));
      }
      if (n.type === 'type_spec') {
        const name = childField(n, 'name')?.text;
        const ty = childField(n, 'type');
        if (!name || !ty) continue;
        if (ty.type === 'struct_type') {
          const c = mk(name, 'struct');
          const list = firstOfType(ty, 'field_declaration_list');
          if (list) for (const fd of collectShallow(list, 'field_declaration', [])) {
            const fn = childField(fd, 'name')?.text;
            const ft = childField(fd, 'type')?.text || '';
            if (fn) { c.fields.push({ name: fn, type: ft.split('.').pop() }); }
            else {
              // Embedded field (composition) — type with no name. Record as implements edge
              // so the visualizer draws the relation.
              const emb = childField(fd, 'type')?.text;
              if (emb) c.implements.push(emb.split('.').pop());
            }
          }
          classes.push(c); exports.push({ name });
        } else if (ty.type === 'interface_type') {
          classes.push(mk(name, 'interface')); exports.push({ name });
        }
      }
    }
    return { classes, exports, imports };
  },

  cpp(root) {
    const classes = [], exports = [], imports = [];
    for (const n of descendants(root)) {
      if (n.type === 'preproc_include') {
        const p = childField(n, 'path');
        if (p) imports.push(p.text.replace(/^["<]|[">]$/g, ''));
      }
      // `enum class Preset { Fast, Quality };` (a bare `enum Foo x;` use has no body).
      if (n.type === 'enum_specifier') {
        const name = childField(n, 'name')?.text;
        const body = childField(n, 'body');
        if (!name || !body) continue;
        const values = [];
        for (let i = 0; i < body.namedChildCount && values.length < ENUM_VALUE_CAP; i++) {
          const e = body.namedChild(i);
          if (e.type === 'enumerator') { const id = childField(e, 'name')?.text; if (id) values.push(id); }
        }
        classes.push({ ...mk(name, 'enum', { namespace: cppNamespaceOf(n) }), values });
        exports.push({ name });
      }
      if (n.type === 'class_specifier' || n.type === 'struct_specifier') {
        const name = childField(n, 'name')?.text;
        // A forward declaration (`class Foo;`) has no body and is not a definition.
        if (!name || !childField(n, 'body')) continue;
        // Base heads only: `public std::enable_shared_from_this<A>` names enable_shared_from_this, not A.
        const ext = [];
        const base = n.namedChildren.find((c) => c.type === 'base_class_clause');
        if (base) for (const b of base.namedChildren) { const head = cppTypeHead(b); if (head) ext.push(head); }
        const body = childField(n, 'body');
        // One ordered walk of the members: access runs top-down from the kind's default until
        // an access_specifier flips it, and carries across preproc branches, where
        // platform-gated members live. Public method names go to `methods` (the registry that
        // upgrades a call edge to `Type.method`) and to `exports`; every method also gets a
        // signature, and every data member its access, ownership and named types.
        const fields = [], methods = [], signatures = [];
        let pureCount = 0, methodCount = 0;
        if (body) {
          let access = n.type === 'struct_specifier' ? 'public' : 'private';
          const walkMembers = (parent) => {
            for (let i = 0; i < parent.namedChildCount; i++) {
              let m = parent.namedChild(i);
              if (m.type === 'access_specifier') { access = m.text.replace(/\s*:$/, '').trim(); continue; }
              if (m.type.startsWith('preproc_')) { walkMembers(m); continue; }
              // A nested type's members are its own surface, not this one's.
              if (m.type === 'class_specifier' || m.type === 'struct_specifier') continue;
              if (m.type === 'template_declaration') m = m.namedChildren.find((c) => c.type === 'function_definition' || c.type === 'field_declaration' || c.type === 'declaration') || m;
              if (m.type !== 'function_definition' && m.type !== 'field_declaration' && m.type !== 'declaration') continue;
              const declarators = cppDeclarators(m);
              const fnDecl = declarators.length ? cppFunctionDeclarator(declarators[0]) : null;
              if (fnDecl) {
                const mName = cppDeclaredName(fnDecl);
                // Constructors and the destructor carry the type's name, already exported as the type.
                if (!mName || mName === name || mName === `~${name}`) continue;
                const isPure = m.type === 'field_declaration' && childField(m, 'default_value')?.text === '0';
                methodCount++;
                if (isPure) pureCount++;
                if (access === 'public' && !methods.includes(mName)) methods.push(mName);
                if (signatures.length < SIGNATURE_CAP) {
                  const sig = { name: mName, params: cppParams(fnDecl), returns: cppTypeText(childField(m, 'type'), declarators[0]), access };
                  if (isPure) sig.abstract = true;
                  if (m.namedChildren.some((c) => c.type === 'storage_class_specifier' && c.text === 'static')) sig.static = true;
                  signatures.push(sig);
                }
                continue;
              }
              if (m.type !== 'field_declaration') continue;
              const typeNode = childField(m, 'type');
              for (const d of declarators) {
                const fid = d.type === 'field_identifier' ? d : firstOfType(d, 'field_identifier');
                if (!fid) continue;
                const field = { name: fid.text, type: typeNode?.text || '', access };
                const info = cppTypeRefs(typeNode, d);
                if (info.types.length) field.types = info.types;
                field.owns = info.owns;
                fields.push(field);
              }
            }
          };
          walkMembers(body);
        }
        // A type whose every method is pure virtual and that holds no data is an interface;
        // one with some pure virtuals is abstract.
        const isInterface = pureCount > 0 && pureCount === methodCount && fields.length === 0;
        const attributes = !isInterface && pureCount > 0 ? ['abstract'] : [];
        const kind = isInterface ? 'interface' : n.type === 'struct_specifier' ? 'struct' : 'class';
        classes.push({ ...mk(name, kind, { extends: ext, fields, methods, namespace: cppNamespaceOf(n), attributes }), signatures });
        exports.push({ name });
        for (const mName of methods) exports.push({ name: mName });
      }
    }
    return { classes, exports, imports };
  },

  // TypeScript / JavaScript (the `typescript` and `tsx` grammars share node names).
  // Replaces the regex extractClassesTs/extractExportsTs as the primary path; those
  // stay in codemap.mjs as the !treeSitterReady fallback.
  //
  // Output-parity grain (a deliberate call): the AST surfaces
  // MORE than the regex did — chiefly real exports the narrower regex missed (verified +93
  // legitimate symbols on the contexture corpus; class count unchanged). The extra
  // fidelity is KEPT, not grain-matched down: a more complete public surface is the point.
  // Symbol-index "differences" vs the regex era are attribution shifts (a symbol's real
  // source file now wins over its re-export site or `.d.ts` declaration) + the pre-existing
  // global dedup in buildSymbolIndex, not coverage loss — every name still extracts.
  ts(root) {
    const classes = [], exports = [], imports = [];
    const exportNames = new Set();
    // A declaration is "exported" iff its nearest statement ancestor is an export_statement.
    // The grammar nests `export_statement > class_declaration`, so detect by walking up.
    const isExported = (n) => {
      for (let a = n.parent; a; a = a.parent) {
        if (a.type === 'export_statement') return true;
        if (a.type === 'statement_block' || a.type === 'class_body') return false;
      }
      return false;
    };
    for (const n of descendants(root)) {
      // `export { a } from './x'` / `export * from './x'` depend on ./x like an import does.
      if (n.type === 'export_statement') {
        const src = childField(n, 'source');
        if (src) {
          const frag = firstOfType(src, 'string_fragment');
          const raw = (frag ? frag.text : src.text).replace(/^['"`]|['"`]$/g, '');
          if (raw) imports.push(raw);
        }
      }
      if (n.type === 'import_statement') {
        const src = firstOfType(n, 'string');
        // `import {X} from '../core/shape'` → bare module target (resolveImport handles it).
        if (src) {
          const frag = firstOfType(src, 'string_fragment');
          const raw = (frag ? frag.text : src.text).replace(/^['"`]|['"`]$/g, '');
          if (raw) imports.push(raw);
        }
      }
      // CommonJS `require('./x')` and dynamic `import('./x')`: a string literal argument only.
      if (n.type === 'call_expression') {
        const fn = childField(n, 'function');
        if (fn && (fn.type === 'import' || (fn.type === 'identifier' && fn.text === 'require'))) {
          const arg = childField(n, 'arguments')?.namedChild(0);
          if (arg && arg.type === 'string') {
            const frag = firstOfType(arg, 'string_fragment');
            const raw = (frag ? frag.text : arg.text).replace(/^['"`]|['"`]$/g, '');
            if (raw) imports.push(raw);
          }
        }
      }
      if (n.type === 'class_declaration' || n.type === 'abstract_class_declaration' || n.type === 'interface_declaration') {
        const nameNode = childField(n, 'name') || firstOfType(n, 'type_identifier');
        const name = nameNode?.text;
        if (!name) continue;
        const kind = n.type === 'interface_declaration' ? 'interface' : 'class';
        const ext = [], impl = [];
        // class: class_heritage > extends_clause / implements_clause.
        const heritage = firstOfType(n, 'class_heritage');
        if (heritage) {
          const extClause = firstOfType(heritage, 'extends_clause');
          if (extClause) for (let i = 0; i < extClause.namedChildCount; i++) {
            const c = extClause.namedChild(i);
            if (c.type === 'identifier' || c.type === 'type_identifier' || c.type === 'member_expression') {
              ext.push(stripGenericTail(c.text)); break; // single base in TS
            }
          }
          const implClause = firstOfType(heritage, 'implements_clause');
          if (implClause) for (const t of collectShallow(implClause, 'type_identifier', ['class_body'])) impl.push(stripGenericTail(t.text));
        }
        // interface: `extends A, B` is an extends_type_clause; record under extends.
        if (kind === 'interface') {
          const body = firstOfType(n, 'interface_body');
          for (const ec of collectShallow(n, 'extends_type_clause', [body ? 'interface_body' : ''])) {
            for (const t of collectShallow(ec, 'type_identifier', [])) ext.push(stripGenericTail(t.text));
          }
        }
        // Fields: public_field_definition (TS exposes via accessibility modifiers; we
        // record all declared fields — the codemap composition edge wants the type).
        const fields = [];
        const body = firstOfType(n, kind === 'interface' ? 'interface_body' : 'class_body');
        if (body) for (const fd of collectShallow(body, 'public_field_definition', ['class_body', 'statement_block'])) {
          const id = firstOfType(fd, 'property_identifier') || firstOfType(fd, 'private_property_identifier');
          const ann = firstOfType(fd, 'type_annotation');
          const ty = ann ? (firstOfType(ann, 'type_identifier')?.text || firstOfType(ann, 'predefined_type')?.text || '') : '';
          if (id) fields.push(withTypes({ name: id.text, type: ty, access: tsAccess(fd, id.text) }, ann, 'type_identifier'));
        }
        // interface members are property_signature, not public_field_definition.
        if (kind === 'interface' && body) for (const ps of collectShallow(body, 'property_signature', ['interface_body'])) {
          const id = firstOfType(ps, 'property_identifier');
          const ann = firstOfType(ps, 'type_annotation');
          const ty = ann ? (firstOfType(ann, 'type_identifier')?.text || firstOfType(ann, 'predefined_type')?.text || '') : '';
          if (id && !fields.some((f) => f.name === id.text)) fields.push(withTypes({ name: id.text, type: ty, access: 'public' }, ann, 'type_identifier'));
        }
        // Methods (087 cross-file registry): method_definition (class) / method_signature (interface).
        const methods = methodNamesIn(body, ['method_definition', 'method_signature'], ['property_identifier']);
        const signatures = tsSignatures(body);
        const attributes = n.type === 'abstract_class_declaration' ? ['abstract'] : [];
        classes.push({ ...mk(name, kind, { extends: ext, implements: impl, fields, methods, attributes }), signatures });
        if (isExported(n)) exportNames.add(name);
      }
      // Exported functions / consts / enums / type aliases — name-only exports.
      if ((n.type === 'function_declaration' || n.type === 'generator_function_declaration') && isExported(n)) {
        const id = childField(n, 'name'); if (id) exportNames.add(id.text);
      }
      if (n.type === 'enum_declaration' && isExported(n)) {
        const id = childField(n, 'name') || firstOfType(n, 'identifier'); if (id) exportNames.add(id.text);
      }
      if ((n.type === 'lexical_declaration' || n.type === 'variable_declaration') && isExported(n)) {
        for (const vd of collectShallow(n, 'variable_declarator', [])) {
          const id = childField(vd, 'name') || firstOfType(vd, 'identifier');
          if (id && id.type === 'identifier') exportNames.add(id.text);
        }
      }
      if (n.type === 'type_alias_declaration' && isExported(n)) {
        const id = childField(n, 'name') || firstOfType(n, 'type_identifier'); if (id) exportNames.add(id.text);
      }
      // `export { A, B as C }` / `export { X } from './y'` — named (re-)exports. The
      // exported binding is the local name, or the alias when `as` is present.
      if (n.type === 'export_clause') {
        for (const spec of collectShallow(n, 'export_specifier', [])) {
          const alias = childField(spec, 'alias');
          const name = childField(spec, 'name');
          const exported = (alias || name);
          if (exported && exported.text && exported.text !== 'default') exportNames.add(exported.text);
        }
      }
    }
    for (const name of exportNames) exports.push({ name });
    return { classes, exports, imports };
  },

  // C#. Replaces the regex extractClassesCSharp/extractExportsCSharp as the primary
  // path; those stay in codemap.mjs as the !treeSitterReady fallback. Declarations may
  // be nested under a file_scoped_namespace_declaration or block namespace_declaration,
  // so namespace is resolved per-declaration by walking up to the nearest namespace node.
  csharp(root) {
    const classes = [], exports = [], imports = [];
    // Nearest enclosing namespace name for a node (file-scoped or block).
    const namespaceOf = (n) => {
      for (let a = n.parent; a; a = a.parent) {
        if (a.type === 'file_scoped_namespace_declaration' || a.type === 'namespace_declaration') {
          const nm = childField(a, 'name') || firstOfType(a, 'qualified_name') || firstOfType(a, 'identifier');
          return nm ? nm.text : '';
        }
      }
      return '';
    };
    for (const n of descendants(root)) {
      if (n.type === 'using_directive') {
        const nm = firstOfType(n, 'qualified_name') || firstOfType(n, 'identifier');
        if (nm) imports.push(nm.text); // `using Geo.Core;` — namespace, resolved via byNamespace index
      }
      const isType = n.type === 'class_declaration' || n.type === 'struct_declaration'
        || n.type === 'interface_declaration' || n.type === 'record_declaration'
        || n.type === 'enum_declaration';
      if (!isType) continue;
      const name = (childField(n, 'name') || firstOfType(n, 'identifier'))?.text;
      if (!name) continue;
      const kind = n.type === 'struct_declaration' ? 'struct'
        : n.type === 'interface_declaration' ? 'interface'
        : n.type === 'record_declaration' ? 'record'
        : n.type === 'enum_declaration' ? 'enum' : 'class';
      const ns = namespaceOf(n);
      const attributes = [];
      for (const al of collectShallow(n, 'attribute_list', ['declaration_list'])) {
        for (const at of collectShallow(al, 'attribute', [])) {
          const id = childField(at, 'name') || firstOfType(at, 'identifier') || firstOfType(at, 'qualified_name');
          if (id) attributes.push(id.text.split('.').pop());
        }
      }
      // base_list: C# doesn't syntactically split base class from interfaces. Mirror the
      // regex heuristic — for class/struct/record the first non-`I[A-Z]` entry is the base
      // (extends), the rest are interfaces (implements). interface/enum: all → extends.
      const bases = [];
      const bl = firstOfType(n, 'base_list');
      if (bl) for (let i = 0; i < bl.namedChildCount; i++) {
        const c = bl.namedChild(i);
        if (c.type === 'identifier' || c.type === 'qualified_name' || c.type === 'generic_name') {
          bases.push(stripGenericTail(c.text));
        }
      }
      const ext = [], impl = [];
      if (kind === 'interface' || kind === 'enum') {
        ext.push(...bases);
      } else {
        bases.forEach((b, i) => { (i === 0 && !/^I[A-Z]/.test(b) ? ext : impl).push(b); });
      }
      // Fields + auto-properties (public surface for the composition edge).
      const fields = [];
      const body = firstOfType(n, 'declaration_list');
      if (body) {
        for (const fd of collectShallow(body, 'field_declaration', ['declaration_list'])) {
          const vd = firstOfType(fd, 'variable_declaration');
          if (!vd) continue;
          const ty = childField(vd, 'type')?.text || '';
          const decl = firstOfType(vd, 'variable_declarator');
          const fn = decl ? (childField(decl, 'name')?.text || firstOfType(decl, 'identifier')?.text) : null;
          if (fn) fields.push(withTypes({ name: fn, type: stripGenericTail(ty), access: csAccess(fd, kind) }, childField(vd, 'type'), 'identifier'));
        }
        for (const pd of collectShallow(body, 'property_declaration', ['declaration_list'])) {
          const fn = childField(pd, 'name')?.text;
          const ty = childField(pd, 'type')?.text || '';
          if (fn) fields.push(withTypes({ name: fn, type: stripGenericTail(ty), access: csAccess(pd, kind) }, childField(pd, 'type'), 'identifier'));
        }
      }
      // Methods (087 cross-file registry): method_declaration in the declaration_list, by
      // its name field (the first identifier is the return type when that is a class).
      const methods = body ? collectShallow(body, 'method_declaration', ['declaration_list']).map((m) => childField(m, 'name')?.text).filter(Boolean) : [];
      const extra = { signatures: csSignatures(body, kind) };
      if (kind === 'enum') {
        const list = childField(n, 'body') || firstOfType(n, 'enum_member_declaration_list');
        extra.values = list ? collectShallow(list, 'enum_member_declaration', []).map((e) => childField(e, 'name')?.text).filter(Boolean).slice(0, ENUM_VALUE_CAP) : [];
      }
      classes.push({ ...mk(name, kind, kind === 'interface' || kind === 'enum'
        ? { extends: ext, fields, namespace: ns, attributes, methods }
        : { extends: ext, implements: impl, fields, namespace: ns, attributes, methods }), ...extra });
      exports.push({ name });
    }
    return { classes, exports, imports };
  },

  // C — structs / typedefs / unions + #include imports. No classes/inheritance; emit
  // structs with fields as the standard shape's honest reduced subset.
  c(root) {
    const classes = [], exports = [], imports = [];
    const seen = new Set();
    const pushStruct = (name, structNode) => {
      if (!name || seen.has(name)) return;
      seen.add(name);
      const c = mk(name, 'struct');
      const list = structNode ? firstOfType(structNode, 'field_declaration_list') : null;
      if (list) for (const fd of collectShallow(list, 'field_declaration', ['field_declaration_list'])) {
        const decl = childField(fd, 'declarator');
        if (decl && decl.type === 'function_declarator') continue;
        const fid = (decl && decl.type === 'field_identifier') ? decl : firstOfType(fd, 'field_identifier');
        const ty = childField(fd, 'type')?.text || '';
        if (fid && fid.type === 'field_identifier') c.fields.push({ name: fid.text, type: ty });
      }
      classes.push(c); exports.push({ name });
    };
    for (const n of descendants(root)) {
      if (n.type === 'preproc_include') {
        const p = childField(n, 'path');
        if (p) imports.push(p.text.replace(/^["<]|[">]$/g, ''));
      }
      if (n.type === 'struct_specifier' || n.type === 'union_specifier') {
        const nm = childField(n, 'name');
        if (nm) pushStruct(nm.text, n);
      }
      // `typedef struct {...} Name;` — the name is the typedef declarator.
      if (n.type === 'type_definition') {
        const inner = firstOfType(n, 'struct_specifier') || firstOfType(n, 'union_specifier');
        const decl = firstOfType(n, 'type_identifier');
        if (decl) pushStruct(decl.text, inner);
      }
    }
    return { classes, exports, imports };
  },

  // Ruby — class superclass → extends, `include M` → implements, `@ivar` → fields,
  // require/require_relative → imports.
  ruby(root) {
    const classes = [], exports = [], imports = [];
    for (const n of descendants(root)) {
      if (n.type === 'call') {
        const m = childField(n, 'method');
        if (m && (m.text === 'require' || m.text === 'require_relative')) {
          const arg = firstOfType(n, 'string');
          if (arg) {
            const frag = firstOfType(arg, 'string_content');
            const raw = (frag ? frag.text : arg.text).replace(/^['"]|['"]$/g, '');
            if (raw) imports.push(raw);
          }
        }
      }
      if (n.type === 'class' || n.type === 'module') {
        const nameNode = childField(n, 'name');
        const name = nameNode?.text;
        if (!name) continue;
        const kind = n.type === 'module' ? 'interface' : 'class';
        const ext = [], impl = [];
        const sc = childField(n, 'superclass');
        if (sc) { const t = firstOfType(sc, 'constant') || firstOfType(sc, 'scope_resolution'); if (t) ext.push(t.text.split('::').pop()); }
        const fields = [], seenF = new Set();
        const body = childField(n, 'body') || firstOfType(n, 'body_statement');
        if (body) for (const d of descendants(body)) {
          // `include Mod` inside the body → implements edge.
          if (d.type === 'call') {
            const mm = childField(d, 'method');
            if (mm && (mm.text === 'include' || mm.text === 'prepend' || mm.text === 'extend')) {
              const argc = firstOfType(d, 'constant');
              if (argc) impl.push(argc.text);
            }
          }
          // `@ivar = ...` assignment → field.
          if (d.type === 'assignment') {
            const left = childField(d, 'left');
            if (left && left.type === 'instance_variable' && !seenF.has(left.text)) {
              seenF.add(left.text);
              fields.push({ name: left.text.replace(/^@/, ''), type: '' });
            }
          }
        }
        classes.push(mk(name, kind, { extends: ext, implements: impl, fields }));
        exports.push({ name });
      }
    }
    return { classes, exports, imports };
  },

  // PHP — class extends → extends, implements → implements, typed properties → fields,
  // namespace / use → imports.
  php(root) {
    const classes = [], exports = [], imports = [];
    for (const n of descendants(root)) {
      if (n.type === 'namespace_use_declaration') {
        for (const cl of collectShallow(n, 'namespace_use_clause', [])) {
          // The inner `name` node collapses `Core\Shape` → `CoreShape` (separators are
          // anonymous tokens); the clause's own text preserves the backslashes. `use X as Y`
          // keeps only the path before `as`. Emit a DOTTED namespace (`Geo.Core.IShape`) so
          // codemap.mjs's byNamespace resolver — shared with C# `using` — maps it to the file
          // declaring that namespace (PHP namespaces don't mirror directory layout).
          const raw = cl.text.split(/\s+as\s+/i)[0].trim();
          const dotted = raw.replace(/^\\+/, '').split('\\').filter(Boolean).join('.');
          if (dotted) imports.push(dotted);
        }
      }
      if (n.type === 'class_declaration' || n.type === 'interface_declaration' || n.type === 'trait_declaration') {
        const name = childField(n, 'name')?.text;
        if (!name) continue;
        const kind = n.type === 'interface_declaration' ? 'interface' : 'class';
        const ext = [], impl = [];
        const baseClause = firstOfType(n, 'base_clause');
        if (baseClause) for (const t of collectShallow(baseClause, 'name', [])) ext.push(t.text);
        const ifaceClause = firstOfType(n, 'class_interface_clause');
        if (ifaceClause) for (const t of collectShallow(ifaceClause, 'name', [])) impl.push(t.text);
        const fields = [];
        const body = firstOfType(n, 'declaration_list');
        if (body) for (const pd of collectShallow(body, 'property_declaration', ['declaration_list'])) {
          const ty = firstOfType(pd, 'named_type')?.text || firstOfType(pd, 'primitive_type')?.text || '';
          const el = firstOfType(pd, 'property_element');
          const vn = el ? firstOfType(el, 'variable_name') : firstOfType(pd, 'variable_name');
          if (vn) fields.push({ name: vn.text.replace(/^\$/, ''), type: ty });
        }
        classes.push(mk(name, kind, { extends: ext, implements: impl, fields }));
        exports.push({ name });
      }
    }
    return { classes, exports, imports };
  },
};

// .tsx / .jsx use the JSX-capable grammar but the same node-walker — alias the extractor.
EXTRACTORS.tsx = EXTRACTORS.ts;

// Strip a trailing generic argument list and any leading namespace qualifier from a
// heritage type reference: `List<Foo>` → `List`, `ns.Base` → `Base`.
function stripGenericTail(t) {
  return (t || '').replace(/<.*$/, '').split('.').pop().trim();
}

// --- call-site extraction -----------------------------------------------------
// SYNTACTIC, name-matched edges only. The caller is the enclosing function/method's
// declared name; the callee is the trailing identifier of the call target. Receiver
// types are NOT resolved (`user.save()` → callee `save`, not `User.save`) — every edge
// is flagged unresolved by the schema. The walk is uniform across languages given a
// per-language config: which node types are functions, the field holding a function's
// own name, which node types are calls, and the field holding the call target.
const CALL_CONFIG = {
  python: { fn: ['function_definition'], fnName: 'name', call: ['call'], target: 'function' },
  java:   { fn: ['method_declaration', 'constructor_declaration'], fnName: 'name', call: ['method_invocation', 'object_creation_expression'], target: 'name' },
  kotlin: { fn: ['function_declaration'], fnName: 'simple_identifier', call: ['call_expression'], target: null },
  swift:  { fn: ['function_declaration'], fnName: 'simple_identifier', call: ['call_expression'], target: null },
  rust:   { fn: ['function_item'], fnName: 'name', call: ['call_expression'], target: 'function' },
  go:     { fn: ['function_declaration', 'method_declaration'], fnName: 'name', call: ['call_expression'], target: 'function' },
  cpp:    { fn: ['function_definition'], fnName: null, call: ['call_expression'], target: 'function' },
  c:      { fn: ['function_definition'], fnName: null, call: ['call_expression'], target: 'function' },
  ts:     { fn: ['function_declaration', 'method_definition', 'generator_function_declaration'], fnName: null, call: ['call_expression'], target: 'function' },
  tsx:    { fn: ['function_declaration', 'method_definition', 'generator_function_declaration'], fnName: null, call: ['call_expression'], target: 'function' },
  csharp: { fn: ['method_declaration', 'constructor_declaration', 'local_function_statement'], fnName: 'name', call: ['invocation_expression'], target: 'function' },
  ruby:   { fn: ['method', 'singleton_method'], fnName: 'name', call: ['call'], target: 'method' },
  php:    { fn: ['function_definition', 'method_declaration'], fnName: 'name', call: ['function_call_expression', 'member_call_expression', 'scoped_call_expression'], target: 'function' },
};

// Per-language type resolvers. A resolver takes (root, callDetails) and returns
// [{ caller, callee, receiver, qualified, confidence }] for call sites whose receiver type
// resolved to a project Type — `qualified` is `Type.method`, `confidence` ∈ [0,1]. Call sites
// that don't resolve are simply absent (the syntactic edge stands). Populated by the TS and
// C# resolvers below; languages without an entry keep syntactic edges only (graceful degrade).
const TYPE_RESOLVERS = {};

// The trailing identifier of a call-target node: a bare identifier returns itself; a
// member/attribute/selector/field/scope expression returns its rightmost name segment.
const PROP_TYPES = new Set([
  'property_identifier', 'field_identifier', 'identifier', 'name', 'simple_identifier',
]);

// The RECEIVER of a member call — the `x` in `x.method()` — as raw text, or null for a
// bare call `method()`. Used by the type resolvers to look the receiver's type up in
// the scope map. A member/access node's first named child is the receiver; the trailing
// identifier is the method (handled by calleeName). For `this`/`self`/`base` we return the
// keyword so the resolver can bind it to the enclosing class.
function receiverOf(targetNode) {
  if (!targetNode) return null;
  // A plain identifier call target (`foo()`) has no receiver.
  if (targetNode.type === 'identifier' || targetNode.type === 'name'
      || targetNode.type === 'simple_identifier' || targetNode.type === 'property_identifier'
      || targetNode.type === 'field_identifier') {
    return null;
  }
  // member_expression / member_access_expression / field_expression / attribute / selector /
  // scoped_identifier: the first named child is the receiver expression.
  const first = targetNode.namedChild(0);
  if (!first) return null;
  // Trim to a simple receiver name when it's an identifier-shaped expression; otherwise return
  // the raw text (the resolver only resolves simple/this receivers, degrades on the rest).
  return first.text;
}
function calleeName(node) {
  if (!node) return null;
  if (node.type === 'identifier' || node.type === 'name' || node.type === 'simple_identifier'
      || node.type === 'property_identifier' || node.type === 'field_identifier') {
    return node.text;
  }
  // member_expression / attribute / selector_expression / field_expression /
  // scoped_identifier — take the last named child that looks like a name.
  for (let i = node.namedChildCount - 1; i >= 0; i--) {
    const c = node.namedChild(i);
    if (PROP_TYPES.has(c.type)) return c.text;
  }
  // Fallback: rightmost dotted/`::`/`->` segment of the raw text.
  const seg = node.text.split(/->|::|\./).pop().trim();
  return /^[A-Za-z_$][\w$]*$/.test(seg) ? seg : null;
}

// The name of a function/method node, via its config field or a first-identifier probe
// (cpp/ts methods nest the name as a declarator/property_identifier, no clean field).
function functionName(node, cfg) {
  if (cfg.fnName) {
    const direct = childField(node, cfg.fnName) || firstOfType(node, cfg.fnName);
    if (direct) return direct.text;
  }
  // ts method_definition → property_identifier; ts function_declaration → identifier;
  // cpp function_definition → function_declarator > identifier/field_identifier.
  if (node.type === 'method_definition') return firstOfType(node, 'property_identifier')?.text || null;
  const decl = firstOfType(node, 'function_declarator');
  if (decl) { const id = firstOfType(decl, 'identifier') || firstOfType(decl, 'field_identifier') || firstOfType(decl, 'qualified_identifier'); if (id) return id.text.split('::').pop(); }
  return firstOfType(node, 'identifier')?.text || null;
}

// ── 087 type resolvers ───────────────────────────────────────────────────────
// Confidence scheme (shared): a directly-evidenced type (annotation, `new X()`) scores high;
// an assignment-inferred type scores medium; anything ambiguous scores below the apply floor
// so it degrades to the syntactic edge rather than guessing.
const CONF_ANNOTATION = 0.95; // `const u: User` / typed param / typed field
const CONF_NEW = 0.9;         // `const u = new User()`
const CONF_THIS = 0.85;       // `this.method()` bound to the enclosing class
const CONF_INFERRED = 0.7;    // assignment from a typed source

// Collect the project's declared type names from a tree (classes + interfaces), so a resolver
// only qualifies receivers whose type is a PROJECT type — builtins/3rd-party stay syntactic.
function projectTypeNamesTs(root) {
  const names = new Set();
  for (const n of descendants(root)) {
    if (n.type === 'class_declaration' || n.type === 'interface_declaration' || n.type === 'abstract_class_declaration') {
      const id = firstOfType(n, 'type_identifier') || firstOfType(n, 'identifier');
      if (id) names.add(id.text);
    }
  }
  return names;
}

// Does PROJECT class/interface `typeName` declare a method `method`? Walk its body. Includes
// methods declared directly on the class; inheritance is best-effort (resolves the declared
// class; an inherited method on a project base resolves transitively, external base degrades).
// `decls` is tsClassDecls(root).
function classDeclaresMethodTs(decls, typeName, method) {
  const n = decls.get(typeName);
  if (!n) return false;
  const body = firstOfType(n, 'class_body') || firstOfType(n, 'interface_body') || firstOfType(n, 'object_type');
  if (!body) return false;
  for (const m of descendants(body)) {
    if (m.type === 'method_definition' || m.type === 'method_signature' || m.type === 'public_field_definition') {
      const mn = firstOfType(m, 'property_identifier');
      if (mn && mn.text === method) return true;
    }
  }
  return false;
}

// Class and interface declarations in a TS tree, name → first declaring node. Built once per
// file: looking each name up by walking the tree was quadratic on big files.
function tsClassDecls(root) {
  const decls = new Map();
  for (const n of descendants(root)) {
    if (n.type !== 'class_declaration' && n.type !== 'interface_declaration' && n.type !== 'abstract_class_declaration') continue;
    const id = firstOfType(n, 'type_identifier') || firstOfType(n, 'identifier');
    if (id && !decls.has(id.text)) decls.set(id.text, n);
  }
  return decls;
}

// The TS receiver-type resolver. Builds a per-scope name→{type,conf} map from typed
// declarations, `new X()` initialisers, typed params, and typed class fields; binds `this` to
// the enclosing class; then for each call-detail with a receiver, resolves the receiver to a
// project type and confirms the method is declared on it. Returns the resolved subset only.
function resolveTypesTs(root, callDetails) {
  const projectTypes = projectTypeNamesTs(root);
  // Note: do NOT early-return on empty projectTypes — a file may only USE imported types
  // (no local class) and still produce cross-file unconfirmed resolutions.

  // name → { type, conf }. Flat (function-scoped granularity is enough for the codemap's needs;
  // shadowing across nested scopes is a rare edge that degrades to the last binding seen).
  // A type name binds if it's a project type declared HERE *or* a type-shaped (Capitalized)
  // identifier that may be IMPORTED — the cross-file registry (codemap.mjs) confirms imported
  // types; a builtin lowercase/predefined type never binds (so `s.length` on a string degrades).
  const scope = new Map();
  const typeShaped = (name) => name && /^[A-Z]/.test(name) && !/^(String|Number|Boolean|Object|Array|Map|Set|Promise|Date|RegExp|Error|Symbol|BigInt)$/.test(name);
  const bindableType = (name) => name && (projectTypes.has(name) || typeShaped(name));
  const annotatedType = (declNode) => {
    const ann = firstOfType(declNode, 'type_annotation');
    if (ann) { const t = firstOfType(ann, 'type_identifier'); if (t) return t.text; }
    return null;
  };
  for (const n of descendants(root)) {
    // const/let/var: `const u: User` or `const u = new User()`
    if (n.type === 'variable_declarator') {
      const nameNode = firstOfType(n, 'identifier');
      if (!nameNode) continue;
      const annT = annotatedType(n);
      if (bindableType(annT)) { scope.set(nameNode.text, { type: annT, conf: CONF_ANNOTATION }); continue; }
      const newExpr = firstOfType(n, 'new_expression');
      if (newExpr) {
        const ctor = firstOfType(newExpr, 'identifier') || firstOfType(newExpr, 'type_identifier');
        if (ctor && bindableType(ctor.text)) scope.set(nameNode.text, { type: ctor.text, conf: CONF_NEW });
      }
    }
    // typed params: `(u: User)` → required_parameter/optional_parameter with a type_annotation
    if (n.type === 'required_parameter' || n.type === 'optional_parameter') {
      const nameNode = firstOfType(n, 'identifier');
      const annT = annotatedType(n);
      if (nameNode && bindableType(annT)) scope.set(nameNode.text, { type: annT, conf: CONF_ANNOTATION });
    }
    // typed class fields: `private repo: UserRepo`
    if (n.type === 'public_field_definition') {
      const nameNode = firstOfType(n, 'property_identifier');
      const annT = annotatedType(n);
      if (nameNode && bindableType(annT)) scope.set('this.' + nameNode.text, { type: annT, conf: CONF_ANNOTATION });
    }
  }

  // The enclosing class name for a `this.x()` call. Single-class-per-file is the common case;
  // for multi-class files we resolve `this` to the nearest enclosing class_declaration's name.
  // We don't have the call node here (callDetails is name-level), so resolve `this` only when
  // the file declares exactly one class — otherwise `this` is ambiguous and degrades.
  const decls = tsClassDecls(root);
  const declared = [...projectTypes].filter((t) => decls.has(t));
  const enclosingClass = declared.length === 1 ? declared[0] : null;
  const out = [];
  for (const cd of callDetails) {
    if (!cd.receiver) continue;
    let bind = null;
    if (cd.receiver === 'this') {
      const cls = enclosingClass;
      if (cls) bind = { type: cls, conf: CONF_THIS };
    } else if (scope.has(cd.receiver)) {
      bind = scope.get(cd.receiver);
    } else if (scope.has('this.' + cd.receiver)) {
      bind = scope.get('this.' + cd.receiver);
    }
    if (!bind) continue;
    if (classDeclaresMethodTs(decls, bind.type, cd.callee)) {
      out.push({ caller: cd.caller, callee: cd.callee, receiver: cd.receiver, qualified: `${bind.type}.${cd.callee}`, confidence: bind.conf });
    } else if (!decls.has(bind.type)) {
      // The receiver's TYPE is known (annotation/new) but its class isn't declared in THIS
      // file — it's imported. Emit unconfirmed; codemap.mjs confirms the method against the
      // project Type→methods registry (cross-file). Slightly lower confidence (the type is
      // certain, the method existence is pending cross-file confirmation).
      out.push({ caller: cd.caller, callee: cd.callee, receiver: cd.receiver, type: bind.type, qualified: `${bind.type}.${cd.callee}`, confidence: Math.max(0.6, bind.conf - 0.1), unconfirmed: true });
    }
  }
  return out;
}

TYPE_RESOLVERS.ts = resolveTypesTs;
TYPE_RESOLVERS.tsx = resolveTypesTs;

// Project type names in a C# tree (class/struct/record/interface declarations).
function projectTypeNamesCSharp(root) {
  const names = new Set();
  for (const n of descendants(root)) {
    if (n.type === 'class_declaration' || n.type === 'struct_declaration'
        || n.type === 'record_declaration' || n.type === 'interface_declaration') {
      const id = childField(n, 'name') || firstOfType(n, 'identifier');
      if (id) names.add(id.text);
    }
  }
  return names;
}

// Does C# PROJECT type `typeName` declare `method`? Walk its declaration_list for
// method_declarations. Inheritance from a project base is best-effort (the declared type's own
// methods; an external base degrades to syntactic).
// `decls` is csharpTypeDecls(root).
function classDeclaresMethodCSharp(decls, typeName, method) {
  const n = decls.get(typeName);
  if (!n) return false;
  const body = firstOfType(n, 'declaration_list');
  if (!body) return false;
  for (const m of descendants(body)) {
    if (m.type === 'method_declaration') {
      const mn = childField(m, 'name') || firstOfType(m, 'identifier');
      if (mn && mn.text === method) return true;
    }
  }
  return false;
}

// Class, struct, record and interface declarations in a C# tree, name → first declaring node.
function csharpTypeDecls(root) {
  const decls = new Map();
  for (const n of descendants(root)) {
    if (n.type !== 'class_declaration' && n.type !== 'struct_declaration'
        && n.type !== 'record_declaration' && n.type !== 'interface_declaration') continue;
    const id = childField(n, 'name') || firstOfType(n, 'identifier');
    if (id && !decls.has(id.text)) decls.set(id.text, n);
  }
  return decls;
}

// The C# receiver-type resolver. Mirrors the TS one: scope map from typed locals
// (`User u` / `var u = new User()`), typed fields/properties, typed params; `this` bound to the
// single enclosing class; resolve receiver → project Type, confirm method declared.
function resolveTypesCSharp(root, callDetails) {
  const projectTypes = projectTypeNamesCSharp(root);
  // No early-return on empty: a file may only USE imported types (cross-file unconfirmed).
  const scope = new Map();
  const typeShaped = (name) => name && /^[A-Z]/.test(name) && !/^(String|Int32|Int64|Boolean|Object|Decimal|Double|Single|Byte|Char|DateTime|Guid|List|Dictionary|IEnumerable|Task|Nullable)$/.test(name);
  const bindableType = (name) => name && (projectTypes.has(name) || typeShaped(name));

  // The declared type name of a C# declaration node: its `type` field, rightmost identifier
  // (`Geo.Core.User` → `User`). Returns the name if it's a bindable (project or imported) type.
  const declaredTypeName = (node) => {
    const t = childField(node, 'type');
    if (!t) return null;
    const name = t.text.replace(/<.*$/, '').split('.').pop().trim();
    return bindableType(name) ? name : null;
  };

  for (const n of descendants(root)) {
    // typed local: `User u = ...;` → variable_declaration with a type + variable_declarator
    if (n.type === 'variable_declaration') {
      const declT = declaredTypeName(n);
      for (const d of descendants(n)) {
        if (d.type === 'variable_declarator') {
          const nm = childField(d, 'name') || firstOfType(d, 'identifier');
          if (!nm) continue;
          if (declT) { scope.set(nm.text, { type: declT, conf: CONF_ANNOTATION }); continue; }
          // `var u = new User()`
          const oce = firstOfType(d, 'object_creation_expression');
          if (oce) {
            const ct = childField(oce, 'type') || firstOfType(oce, 'identifier');
            if (ct) { const cn = ct.text.replace(/<.*$/, '').split('.').pop().trim(); if (projectTypes.has(cn)) scope.set(nm.text, { type: cn, conf: CONF_NEW }); }
          }
        }
      }
    }
    // typed param: `(User u)` → parameter with a type + name
    if (n.type === 'parameter') {
      const nm = childField(n, 'name') || firstOfType(n, 'identifier');
      const declT = declaredTypeName(n);
      if (nm && declT) scope.set(nm.text, { type: declT, conf: CONF_ANNOTATION });
    }
    // field / property: `private UserRepo repo;` / `public User Owner { get; }`
    if (n.type === 'field_declaration' || n.type === 'property_declaration') {
      const declT = declaredTypeName(n) || (() => { const vd = firstOfType(n, 'variable_declaration'); return vd ? declaredTypeName(vd) : null; })();
      const nm = (n.type === 'property_declaration')
        ? (childField(n, 'name') || firstOfType(n, 'identifier'))
        : (() => { const vd = firstOfType(n, 'variable_declarator'); return vd ? (childField(vd, 'name') || firstOfType(vd, 'identifier')) : null; })();
      if (nm && declT) scope.set('this.' + nm.text, { type: declT, conf: CONF_ANNOTATION });
    }
  }

  const decls = csharpTypeDecls(root);
  const enclosingClass = projectTypes.size === 1 ? [...projectTypes][0] : null;
  const out = [];
  for (const cd of callDetails) {
    if (!cd.receiver) continue;
    let bind = null;
    if (cd.receiver === 'this') {
      const cls = enclosingClass;
      if (cls) bind = { type: cls, conf: CONF_THIS };
    } else if (scope.has(cd.receiver)) {
      bind = scope.get(cd.receiver);
    } else if (scope.has('this.' + cd.receiver)) {
      bind = scope.get('this.' + cd.receiver);
    }
    if (!bind) continue;
    if (classDeclaresMethodCSharp(decls, bind.type, cd.callee)) {
      out.push({ caller: cd.caller, callee: cd.callee, receiver: cd.receiver, qualified: `${bind.type}.${cd.callee}`, confidence: bind.conf });
    } else if (!projectTypes.has(bind.type)) {
      // Imported type — emit unconfirmed for cross-file method confirmation (see TS resolver).
      out.push({ caller: cd.caller, callee: cd.callee, receiver: cd.receiver, type: bind.type, qualified: `${bind.type}.${cd.callee}`, confidence: Math.max(0.6, bind.conf - 0.1), unconfirmed: true });
    }
  }
  return out;
}

TYPE_RESOLVERS.csharp = resolveTypesCSharp;

// Walk the tree once and return { edges, defines }:
//   edges   — { caller, callee } call edges. `caller` is the enclosing function's name (or
//             '<module>' for top-level calls); `callee` is the target's trailing identifier.
//   defines — the set of function/method names DEFINED in this file. This is the true
//             project-definition signal the call-graph precision pass needs: a callee that
//             resolves to a name in the union of all files' `defines` is a real in-repo call,
//             one outside it is a builtin / stdlib / third-party call. Crucially this catches
//             non-exported leaf functions (e.g. a private `safeLstat`) that the caller/export
//             sets miss. Collected from the same fnTypes nodes the call walk already visits.
// Self-recursive and language-builtin calls are kept — the schema caps per module, and
// de-noising is a future type-resolution layer's job, not this one's.
// Type-declaration node types across the grammars, for the per-file outline (symbols with
// line ranges). Kind is the first word of the node type, mapped where it differs.
const CONTAINER_KIND = {
  class_declaration: 'class', class_definition: 'class', class_specifier: 'class', class: 'class',
  abstract_class_declaration: 'class', object_declaration: 'class',
  struct_specifier: 'struct', struct_item: 'struct', struct_declaration: 'struct',
  interface_declaration: 'interface', protocol_declaration: 'interface', trait_item: 'interface', trait_declaration: 'interface',
  enum_declaration: 'enum', enum_item: 'enum', enum_specifier: 'enum',
  record_declaration: 'record', module: 'module', type_spec: 'type', type_alias_declaration: 'type',
};

// The outline: classes and functions with 1-based line ranges, methods tagged with the
// class that holds them. One more pass over the tree, kept apart from the call walk.
function extractOutline(root, lang) {
  const cfg = CALL_CONFIG[lang];
  const fnTypes = new Set(cfg ? cfg.fn : []);
  const symbols = [];
  const visit = (node, parent) => {
    let next = parent;
    const kind = CONTAINER_KIND[node.type];
    if (kind) {
      const nameNode = childField(node, 'name');
      const name = nameNode ? nameNode.text.split(/::|\./).pop() : null;
      if (name && /^[A-Za-z_$][\w$]*$/.test(name)) {
        symbols.push({ name, kind, line: node.startPosition.row + 1, endLine: node.endPosition.row + 1, ...(parent ? { parent } : {}) });
        next = name;
      }
    } else if (fnTypes.has(node.type)) {
      const name = functionName(node, cfg);
      if (name && name !== '<anonymous>') {
        symbols.push({ name, kind: parent ? 'method' : 'function', line: node.startPosition.row + 1, endLine: node.endPosition.row + 1, ...(parent ? { parent } : {}) });
      }
    }
    for (let i = 0; i < node.namedChildCount; i++) visit(node.namedChild(i), next);
  };
  visit(root, null);
  return symbols;
}

function extractCalls(root, lang) {
  const cfg = CALL_CONFIG[lang];
  if (!cfg) return { edges: [], defines: [], callSeq: [], callDetails: [] };
  const fnTypes = new Set(cfg.fn);
  const callTypes = new Set(cfg.call);
  const edges = [];
  const defines = new Set();
  const seen = new Set();
  const emit = (caller, callee) => {
    if (!caller || !callee) return;
    const key = caller + '' + callee;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push({ caller, callee });
  };
  // callSeq: order-preserving, NON-deduped per-caller call list — the raw material for
  // sequence diagrams. `descendants` visits in document order, so appending here records
  // the order calls appear in the source (foo→[bar,baz,bar]). This is static call-structure
  // order, NOT runtime flow; the consumer must label it as such. The deduped `edges` above
  // stay the call-GRAPH; callSeq is the call-SEQUENCE — two different shapes, one traversal.
  const seqByCaller = new Map();
  const recordSeq = (caller, callee) => {
    if (!caller || !callee) return;
    if (!seqByCaller.has(caller)) seqByCaller.set(caller, []);
    seqByCaller.get(caller).push(callee);
  };
  // callDetails: one record per call SITE (not deduped) carrying the receiver text, so the
  // type resolvers (087, TS/C#) can resolve `recv.method()` → `Type.method`. Additive — the
  // syntactic edges/defines/callSeq above are untouched; resolvers consume callDetails + the AST.
  const callDetails = [];
  // Find the nearest enclosing function name for a call node (walk up to the first fn).
  const enclosingName = (n) => {
    for (let a = n.parent; a; a = a.parent) {
      if (fnTypes.has(a.type)) return functionName(a, cfg) || '<anonymous>';
    }
    return '<module>';
  };
  for (const n of descendants(root)) {
    if (fnTypes.has(n.type)) {
      const name = functionName(n, cfg);
      if (name && name !== '<anonymous>') defines.add(name);
    }
    if (!callTypes.has(n.type)) continue;
    // PHP member_call_expression carries the method under a `name` field, not `function`.
    let targetNode = childField(n, cfg.target);
    if (!targetNode && (n.type === 'member_call_expression' || n.type === 'scoped_call_expression')) {
      targetNode = childField(n, 'name');
    }
    if (!targetNode) targetNode = n.namedChild(0); // kotlin/swift call_expression: target is first child
    const callee = calleeName(targetNode);
    if (!callee) continue;
    const caller = enclosingName(n);
    emit(caller, callee);
    recordSeq(caller, callee);
    callDetails.push({ caller, callee, receiver: receiverOf(targetNode) });
  }
  const callSeq = [...seqByCaller.entries()].map(([caller, callees]) => ({ caller, callees }));
  return { edges, defines: [...defines], callSeq, callDetails };
}

// Parse `text` for `lang` and return { classes, exports, imports }, or null to signal
// the caller should fall back. Null when: deps unavailable, grammar unloadable, or the
// parse failed structurally (hasError AND zero classes extracted).
export async function extractWithTreeSitter(text, lang) {
  const ts = await initTreeSitter();
  if (!ts) return null;
  const extractor = EXTRACTORS[lang];
  if (!extractor) return null;
  const language = await loadLanguage(ts, lang);
  if (!language) return null;

  let parser = parsers.get(lang);
  if (!parser) {
    parser = new ts.Parser();
    parser.setLanguage(language);
    parsers.set(lang, parser);
  }
  let tree;
  try { tree = parser.parse(lang === 'cpp' ? blankMacros(text) : text); } catch { return null; }
  if (!tree) return null;
  try {
    walked = indexTree(tree.rootNode);
    return extractTree(tree.rootNode, lang, extractor);
  } finally {
    walked = null;
    tree.delete(); // WASM memory is not garbage-collected
  }
}

// Macros the grammar can't see through, blanked with spaces so rows and columns stay put:
// an export macro between the keyword and the name (`class SPDLOG_API sink {`, read as a
// class named SPDLOG_API) and a bare macro line (`SPDLOG_NAMESPACE_BEGIN`, which turns the
// next class into a function). A bare line right before `}` is kept: it's an enum's last value.
function blankMacros(text) {
  return text
    .replace(/\b(class|struct)(\s+)([A-Z][A-Z0-9_]{2,})(?=\s+[A-Za-z_]\w*\s*(?:final\s*)?[:{])/g,
      (_, kw, ws, macro) => kw + ws + ' '.repeat(macro.length))
    .replace(/^([ \t]*)([A-Z][A-Z0-9_]{2,})([ \t]*)$(?!\s*\})/gm, (_, a, macro, b) => a + ' '.repeat(macro.length) + b);
}

// One parser per grammar, reused across files.
const parsers = new Map();

function extractTree(root, lang, extractor) {

  let result;
  try { result = extractor(root); } catch { return null; }

  // Only fall back if the parse was structurally broken AND yielded nothing useful.
  // A clean parse with zero classes (e.g. a file of free functions) is a valid result.
  if (root.hasError && result.classes.length === 0 && result.exports.length === 0 && result.imports.length === 0) {
    return null;
  }
  // Call-site edges + defined-function names. Best-effort: a throw here must not sink the
  // whole extraction — declarations/imports are the load-bearing output, calls are additive.
  try {
    const { edges, defines, callSeq, callDetails } = extractCalls(root, lang);
    result.calls = edges;
    result.defines = defines;
    result.callSeq = callSeq || [];
    // 087 call resolution: when a per-language type resolver exists (TS, C#), resolve each
    // call site's receiver type → qualified `Type.method` + confidence. Additive + best-effort:
    // a throw degrades to the syntactic edges (silent-catch-masks-structural-bug → we keep the
    // syntactic output, never drop it; the failure surfaces as "no resolutions" not a crash).
    result.callResolution = [];
    const resolver = TYPE_RESOLVERS[lang];
    if (resolver && callDetails && callDetails.length) {
      try { result.callResolution = resolver(root, callDetails) || []; }
      catch { result.callResolution = []; }
    }
  } catch { result.calls = []; result.defines = []; result.callSeq = []; result.callResolution = []; }
  try { result.symbols = extractOutline(root, lang); } catch { result.symbols = []; }
  return result;
}
