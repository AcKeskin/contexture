// Datastore tables for `## Data`: tables defined in SQL (`CREATE TABLE`, also inside code
// strings), Prisma models, Drizzle `*Table(...)` calls and EF Core (DbSet properties and
// migration `CreateTable`), plus the names each file uses to reach a table. Regex only;
// the result is a map aid, not a schema dump.

import path from 'node:path';
import { isTest } from './affected-tests.mjs';

const DATA_EXT = new Set(['.sql', '.prisma', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.cs', '.py', '.rb', '.go', '.java', '.kt', '.php', '.rs', '.ex', '.exs']);
const SQL_CONSTRAINT = /^(constraint|primary|foreign|unique|check|key|index|exclude)$/i;
const PRISMA_OPS = 'findMany|findUnique|findUniqueOrThrow|findFirst|findFirstOrThrow|create|createMany|update|updateMany|upsert|delete|deleteMany|count|aggregate|groupBy';
const NAME = '[`"\\[]?([A-Za-z_][\\w]*)[`"\\]]?';
const QUALIFIED = `(?:${NAME}\\.)?${NAME}`;

export function isDataCandidate(rel) {
  return DATA_EXT.has(path.posix.extname(rel).toLowerCase());
}

// Text between the `(` at `open` and its matching `)`, or null.
function balanced(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '(' || text[i] === '{') depth++;
    else if (text[i] === ')' || text[i] === '}') { depth--; if (depth === 0) return text.slice(open + 1, i); }
  }
  return null;
}

function splitTopLevel(body) {
  const parts = [];
  let depth = 0, start = 0;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '(' || c === '{' || c === '[') depth++;
    else if (c === ')' || c === '}' || c === ']') depth--;
    else if (c === ',' && depth === 0) { parts.push(body.slice(start, i)); start = i + 1; }
  }
  parts.push(body.slice(start));
  return parts.map((p) => p.trim()).filter(Boolean);
}

function sqlTables(text) {
  const out = [];
  const re = new RegExp(`\\bcreate\\s+(?:temp(?:orary)?\\s+)?table\\s+(?:if\\s+not\\s+exists\\s+)?${QUALIFIED}\\s*\\(`, 'gi');
  for (const m of text.matchAll(re)) {
    const body = balanced(text, m.index + m[0].length - 1);
    if (body === null) continue;
    const columns = [];
    const refs = new Set();
    for (const part of splitTopLevel(body)) {
      const first = part.match(/^[`"[]?([A-Za-z_]\w*)/);
      if (first && !SQL_CONSTRAINT.test(first[1])) columns.push(first[1]);
      for (const r of part.matchAll(new RegExp(`\\breferences\\s+${QUALIFIED}`, 'gi'))) refs.add(r[2]);
    }
    out.push({ name: m[2], kind: 'sql', columns, refs: [...refs], accessors: [] });
  }
  return out;
}

function prismaTables(text) {
  const models = [...text.matchAll(/^\s*model\s+(\w+)\s*\{/gm)];
  const names = new Set(models.map((m) => m[1]));
  const out = [];
  for (const m of models) {
    const body = balanced(text, m.index + m[0].length - 1);
    if (body === null) continue;
    const columns = [];
    const refs = new Set();
    let table = m[1];
    for (const line of body.split('\n')) {
      const map = line.match(/^\s*@@map\(\s*["']([^"']+)["']/);
      if (map) { table = map[1]; continue; }
      const f = line.match(/^\s*(\w+)\s+(\w+)(\[\])?\??/);
      if (!f) continue;
      if (names.has(f[2])) { if (!f[3]) refs.add(f[2]); continue; }
      columns.push(f[1]);
    }
    const accessor = m[1][0].toLowerCase() + m[1].slice(1);
    out.push({ name: table, model: m[1], kind: 'prisma', columns, refs: [...refs], accessors: [accessor] });
  }
  // Relations name the model; report them by table name.
  const tableOf = new Map(out.map((t) => [t.model, t.name]));
  for (const t of out) { t.refs = t.refs.map((r) => tableOf.get(r) || r); delete t.model; }
  return out;
}

function drizzleTables(text) {
  const out = [];
  for (const m of text.matchAll(/\b(\w+)\s*=\s*(?:pg|sqlite|mysql|singlestore)Table\(\s*['"`](\w+)['"`]\s*,\s*\{/g)) {
    const body = balanced(text, m.index + m[0].length - 1);
    if (body === null) continue;
    const columns = splitTopLevel(body).map((p) => (p.match(/^['"]?(\w+)['"]?\s*:/) || [])[1]).filter(Boolean);
    const refs = [...new Set([...body.matchAll(/\.references\(\s*\(\)\s*=>\s*(\w+)\./g)].map((r) => r[1]))];
    out.push({ name: m[2], kind: 'drizzle', columns, refs, accessors: [m[1]] });
  }
  return out;
}

function efTables(text) {
  const out = [];
  for (const m of text.matchAll(/\bDbSet<\s*(\w+)\s*>\s+(\w+)\s*\{/g)) {
    out.push({ name: m[2], kind: 'ef', columns: [], refs: [], accessors: [m[2]], entity: m[1] });
  }
  for (const m of text.matchAll(/\bCreateTable\(\s*name:\s*"(\w+)"/g)) {
    const body = balanced(text, m.index + m[0].indexOf('('));
    const columns = body ? [...body.matchAll(/\b(\w+)\s*=\s*table\.Column</g)].map((c) => c[1]) : [];
    const refs = body ? [...new Set([...body.matchAll(/principalTable:\s*"(\w+)"/g)].map((r) => r[1]))] : [];
    out.push({ name: m[1], kind: 'ef', columns, refs, accessors: [m[1]] });
  }
  return out;
}

// Tables a file defines and the names it uses to reach tables, from its full text.
export function extractData(text, rel) {
  const ext = path.posix.extname(rel).toLowerCase();
  const tables = [...sqlTables(text)];
  if (ext === '.prisma') tables.push(...prismaTables(text));
  if (['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'].includes(ext)) tables.push(...drizzleTables(text));
  if (ext === '.cs') tables.push(...efTables(text));
  if (ext === '.prisma' || ext === '.sql') return { tables, uses: [] };

  const uses = new Set();
  // Import lines (`import x from "users"`, `from users import x`) are not table reads.
  const code = text.replace(/^\s*(?:import|export)\b.*\bfrom\b.*$/gm, '').replace(/^\s*from\s+\S+\s+import\b.*$/gm, '');
  const sqlRef = new RegExp(`\\b(?:from|join|into|update)\\s+${QUALIFIED}`, 'gi');
  for (const m of code.matchAll(sqlRef)) uses.add(`sql:${m[2].toLowerCase()}`);
  for (const m of text.matchAll(new RegExp(`\\.\\s*([a-z]\\w*)\\s*\\.\\s*(?:${PRISMA_OPS})\\s*\\(`, 'g'))) uses.add(`id:${m[1]}`);
  for (const m of text.matchAll(/\b(?:from|insert|update|delete|(?:inner|left|right|full)Join)\(\s*(\w+)\s*[,)]/g)) uses.add(`id:${m[1]}`);
  if (ext === '.cs') {
    for (const m of text.matchAll(/\b_?(?:db|context|dbContext|ctx|Db|Context|DbContext)\s*\.\s*([A-Z]\w*)\b(?!\s*[<(])/g)) uses.add(`id:${m[1]}`);
    for (const m of text.matchAll(/\bSet<\s*(\w+)\s*>\s*\(\s*\)/g)) uses.add(`entity:${m[1]}`);
  }
  return { tables, uses: [...uses].sort() };
}

// Merge per-file results into one table list with `usedBy`, most-used first. `perFile` is Map rel → {tables, uses}.
export function buildDataTables(perFile, maxUsers = 8) {
  const byName = new Map();
  for (const [rel, d] of [...perFile.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    // A table a test creates is a fixture, not the schema; the test still counts as a user.
    if (isTest(rel)) continue;
    for (const t of d.tables) {
      const key = t.name.toLowerCase();
      const cur = byName.get(key) || { name: t.name, files: [], columns: [], refs: new Set(), accessors: new Set(), entities: new Set() };
      if (!cur.files.includes(rel)) cur.files.push(rel);
      for (const c of t.columns) if (!cur.columns.includes(c)) cur.columns.push(c);
      for (const r of t.refs) cur.refs.add(r);
      for (const a of t.accessors) cur.accessors.add(a);
      if (t.entity) cur.entities.add(t.entity);
      byName.set(key, cur);
    }
  }
  // Drizzle refs name the referenced table's variable; map them to table names.
  const nameByAccessor = new Map();
  for (const t of byName.values()) for (const a of t.accessors) nameByAccessor.set(a, t.name);

  const tables = [];
  for (const [key, t] of [...byName.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const users = [];
    for (const [rel, d] of perFile.entries()) {
      if (t.files.includes(rel)) continue;
      const hit = d.uses.some((u) => u === `sql:${key}`
        || (u.startsWith('id:') && t.accessors.has(u.slice(3)))
        || (u.startsWith('entity:') && t.entities.has(u.slice(7))));
      if (hit) users.push(rel);
    }
    // Code before tests, so the capped list shows where the table is really used.
    users.sort((a, b) => isTest(a) - isTest(b) || a.localeCompare(b));
    tables.push({
      uses: users.length,
      name: t.name,
      files: t.files,
      columns: t.columns,
      refs: [...t.refs].map((r) => nameByAccessor.get(r) || r).filter((r) => r.toLowerCase() !== key).sort(),
      usedBy: users.slice(0, maxUsers),
      usedByMore: Math.max(0, users.length - maxUsers),
    });
  }
  // Most-used first, so the size cap trims the least-used tables.
  return tables.sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name)).map(({ uses, ...t }) => t);
}

// `## Data` section, one line per table, or '' when there are none.
export function renderDataSection(tables, maxColumns = 12) {
  if (!tables.length) return '';
  let out = '## Data\nTables from schema, migration and model files, and the files that use them:\n';
  for (const t of tables) {
    const cols = t.columns.length > maxColumns ? `${t.columns.slice(0, maxColumns).join(', ')}, +${t.columns.length - maxColumns}` : t.columns.join(', ');
    let line = `- \`${t.name}\` (${t.files.map((f) => `\`${f}\``).join(', ')})`;
    if (cols) line += `: ${cols}`;
    if (t.refs.length) line += `; refs ${t.refs.join(', ')}`;
    if (t.usedBy.length) line += `; used by ${t.usedBy.map((f) => `\`${f}\``).join(', ')}${t.usedByMore ? `, +${t.usedByMore} more` : ''}`;
    out += line + '\n';
  }
  return out + '\n';
}
