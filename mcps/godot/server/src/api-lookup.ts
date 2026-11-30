/**
 * api_lookup: answer Godot API questions from the installed engine's own docs.
 *
 * The data is `godot --headless --dump-extension-api-with-docs` (extension_api.json),
 * so it always matches the binary the project runs on, not a model's memory of
 * another version. From EL4CTEO/godot-skills api_lookup.py (MIT, read 2026-11-23).
 *
 *   "Node2D"            the class: parent chain, summary, member names
 *   "Node2D.position"   one member, searched up the parent chain
 *   "move_and_slide"    search: classes and members whose name matches
 */

interface Arg { name: string; type: string; default_value?: string }
interface Method {
  name: string;
  return_type?: string;
  return_value?: { type: string };
  arguments?: Arg[];
  is_static?: boolean;
  is_const?: boolean;
  is_vararg?: boolean;
  description?: string;
}
interface Named { name: string; type?: string; value?: unknown; description?: string; arguments?: Arg[]; values?: Named[] }
interface ApiClass {
  name: string;
  inherits?: string;
  brief_description?: string;
  description?: string;
  methods?: Method[];
  properties?: Named[];
  members?: Named[];
  signals?: Named[];
  constants?: Named[];
  enums?: Named[];
}
export interface ExtensionApi {
  header?: { version_full_name?: string };
  classes?: ApiClass[];
  builtin_classes?: ApiClass[];
  utility_functions?: Method[];
}

const DESC_MAX = 600;
const NAMES_MAX = 60;
const SEARCH_MAX = 25;

/** Godot doc markup to plain text, cut to a length that keeps the answer small. */
export function plain(text: string | undefined, max = DESC_MAX): string {
  const t = String(text ?? "")
    .replace(/\[codeblocks?\][\s\S]*?\[\/codeblocks?\]/g, "")
    .replace(/\[(code|b|i|kbd)\]|\[\/(code|b|i|kbd)\]/g, "`")
    .replace(/\[(method|member|signal|constant|enum|param|annotation|theme_item) ([^\]]+)\]/g, "$2")
    .replace(/\[url=[^\]]*\]([^[]*)\[\/url\]/g, "$1")
    .replace(/\[([A-Z]\w*)\]/g, "$1")
    .replace(/\n{2,}/g, "\n")
    .trim();
  return t.length > max ? t.slice(0, max).replace(/\s\S*$/, "") + " …" : t;
}

function signature(m: Method): string {
  const args = (m.arguments ?? []).map((a) => `${a.name}: ${a.type}${a.default_value !== undefined ? ` = ${a.default_value}` : ""}`);
  if (m.is_vararg) args.push("...");
  const ret = m.return_value?.type ?? m.return_type ?? "void";
  return `${m.is_static ? "static " : ""}${m.name}(${args.join(", ")}) -> ${ret}${m.is_const ? " const" : ""}`;
}

function index(api: ExtensionApi): Map<string, ApiClass> {
  const map = new Map<string, ApiClass>();
  for (const c of [...(api.builtin_classes ?? []), ...(api.classes ?? [])]) map.set(c.name.toLowerCase(), c);
  return map;
}

function chain(classes: Map<string, ApiClass>, cls: ApiClass): ApiClass[] {
  const out: ApiClass[] = [];
  for (let c: ApiClass | undefined = cls; c && out.length < 30; c = c.inherits ? classes.get(c.inherits.toLowerCase()) : undefined) out.push(c);
  return out;
}

function memberIn(cls: ApiClass, name: string): Record<string, unknown> | null {
  const eq = (n: Named | Method) => n.name.toLowerCase() === name;
  const m = cls.methods?.find(eq);
  if (m) return { kind: "method", signature: signature(m), description: plain(m.description) };
  const p = [...(cls.properties ?? []), ...(cls.members ?? [])].find(eq);
  if (p) return { kind: "property", name: p.name, type: p.type, description: plain(p.description) };
  const s = cls.signals?.find(eq);
  if (s) return { kind: "signal", signature: signature({ name: s.name, arguments: s.arguments, return_type: "void" }).replace(/ -> void$/, ""), description: plain(s.description) };
  const k = cls.constants?.find(eq);
  if (k) return { kind: "constant", name: k.name, value: k.value, description: plain(k.description) };
  const e = cls.enums?.find(eq);
  if (e) return { kind: "enum", name: e.name, values: (e.values ?? []).map((v) => `${v.name} = ${v.value}`) };
  for (const en of cls.enums ?? []) {
    const v = en.values?.find(eq);
    if (v) return { kind: "enum value", name: `${en.name}.${v.name}`, value: v.value, description: plain(v.description) };
  }
  return null;
}

const names = (list: { name: string }[] | undefined) => {
  const all = (list ?? []).map((x) => x.name);
  return all.length > NAMES_MAX ? [...all.slice(0, NAMES_MAX), `… ${all.length - NAMES_MAX} more`] : all;
};

export function lookup(api: ExtensionApi, query: string): Record<string, unknown> {
  const version = api.header?.version_full_name;
  // search lists global functions as @GlobalScope.name
  const q = query.trim().replace(/^@GlobalScope\./i, "");
  const classes = index(api);
  const [head, member] = q.includes(".") ? [q.slice(0, q.indexOf(".")), q.slice(q.indexOf(".") + 1)] : [q, ""];
  const cls = classes.get(head.toLowerCase());

  if (cls && member) {
    for (const c of chain(classes, cls)) {
      const hit = memberIn(c, member.toLowerCase());
      if (hit) return { version, class: cls.name, ...(c !== cls ? { definedIn: c.name } : {}), ...hit };
    }
    return { version, found: false, message: `${cls.name} and its parents have no member '${member}'.`, ...search(api, member) };
  }
  if (cls) {
    return {
      version,
      class: cls.name,
      inherits: chain(classes, cls).slice(1).map((c) => c.name),
      brief: plain(cls.brief_description),
      description: plain(cls.description),
      methods: names(cls.methods),
      properties: names([...(cls.properties ?? []), ...(cls.members ?? [])]),
      signals: names(cls.signals),
      enums: names(cls.enums),
      constants: names(cls.constants),
      note: "Own members only. Ask Class.member for details; members of parents are found that way too.",
    };
  }
  const util = api.utility_functions?.find((f) => f.name.toLowerCase() === q.toLowerCase());
  if (util) return { version, kind: "global function", signature: signature(util), description: plain(util.description) };
  return { version, ...search(api, q) };
}

/** Name search: exact member names first, then classes and members that contain the text. */
export function search(api: ExtensionApi, text: string): { matches: string[]; truncated?: number } {
  const q = text.toLowerCase();
  const exact: string[] = [];
  const partial: string[] = [];
  const add = (label: string, name: string) => {
    const n = name.toLowerCase();
    if (n === q) exact.push(label);
    else if (n.includes(q)) partial.push(label);
  };
  for (const c of [...(api.builtin_classes ?? []), ...(api.classes ?? [])]) {
    add(c.name, c.name);
    for (const list of [c.methods, c.properties, c.members, c.signals, c.constants, c.enums]) {
      for (const m of (list ?? []) as { name: string }[]) add(`${c.name}.${m.name}`, m.name);
    }
  }
  for (const f of api.utility_functions ?? []) add(`@GlobalScope.${f.name}`, f.name);
  const all = [...exact, ...partial];
  return all.length > SEARCH_MAX ? { matches: all.slice(0, SEARCH_MAX), truncated: all.length - SEARCH_MAX } : { matches: all };
}
