import { test } from 'node:test';
import assert from 'node:assert/strict';

import { extractData, buildDataTables, renderDataSection, isDataCandidate } from '../datastore.mjs';

test('SQL CREATE TABLE: columns, foreign keys, constraints skipped, CRLF', () => {
  const sql = 'CREATE TABLE IF NOT EXISTS public."orgs" (\r\n  id SERIAL PRIMARY KEY,\r\n  name TEXT NOT NULL\r\n);\r\n'
    + 'create table users (\n  id int,\n  org_id int references orgs(id),\n  amount numeric(10, 2),\n  CONSTRAINT u_name UNIQUE (id),\n  PRIMARY KEY (id)\n);';
  const { tables, uses } = extractData(sql, 'db/schema.sql');
  assert.deepEqual(tables.map((t) => [t.name, t.columns, t.refs]), [
    ['orgs', ['id', 'name'], []],
    ['users', ['id', 'org_id', 'amount'], ['orgs']],
  ]);
  assert.deepEqual(uses, []);
});

test('Prisma models: @@map table name, relation fields left out of columns', () => {
  const prisma = 'model User {\n  id Int @id\n  email String\n  posts Post[]\n  @@map("users")\n}\nmodel Post {\n  id Int @id\n  author User @relation(fields: [authorId], references: [id])\n  authorId Int\n}\n';
  const { tables } = extractData(prisma, 'prisma/schema.prisma');
  assert.deepEqual(tables.map((t) => [t.name, t.columns, t.refs, t.accessors]), [
    ['users', ['id', 'email'], [], ['user']],
    ['Post', ['id', 'authorId'], ['users'], ['post']],
  ]);
});

test('Drizzle tables and EF Core DbSet + migration', () => {
  const ts = "export const users = pgTable('users', {\n  id: serial('id').primaryKey(),\n  orgId: integer('org_id').references(() => orgs.id),\n});\n";
  assert.deepEqual(extractData(ts, 'src/db/schema.ts').tables.map((t) => [t.name, t.columns, t.refs, t.accessors]),
    [['users', ['id', 'orgId'], ['orgs'], ['users']]]);
  const cs = 'public DbSet<Blog> Blogs { get; set; }\nmigrationBuilder.CreateTable(name: "Blogs", columns: table => new { Id = table.Column<int>(nullable: false), Url = table.Column<string>() }, constraints: table => { table.ForeignKey(name: "FK", column: x => x.OwnerId, principalTable: "Owners"); });';
  assert.deepEqual(extractData(cs, 'Data/AppDb.cs').tables.map((t) => [t.name, t.columns, t.refs]),
    [['Blogs', [], []], ['Blogs', ['Id', 'Url'], ['Owners']]]);
});

test('uses: SQL in strings, Prisma client, Drizzle query builder, EF context; import lines ignored', () => {
  const js = 'import { users } from "users";\nconst r = await db.query(`SELECT * FROM "users" u JOIN orgs o ON o.id = u.org_id`);\nawait prisma.post.findMany();\nawait db.select().from(users);\n';
  assert.deepEqual(extractData(js, 'src/api.ts').uses, ['id:post', 'id:users', 'sql:orgs', 'sql:users']);
  const py = 'from users import helpers\ncur.execute("insert into audit_log (x) values (1)")\n';
  assert.deepEqual(extractData(py, 'jobs/audit.py').uses, ['sql:audit_log']);
  const cs = 'var b = _context.Blogs.Where(x => x.Id == 1);\nvar o = db.Set<Owner>();\n';
  assert.deepEqual(extractData(cs, 'Api/BlogService.cs').uses, ['entity:Owner', 'id:Blogs']);
});

test('buildDataTables merges by name, links users, most-used first, caps the list', () => {
  const perFile = new Map([
    ['db/schema.sql', extractData('create table users (id int, org_id int references orgs(id));\ncreate table orgs (id int);', 'db/schema.sql')],
    ['src/a.ts', { tables: [], uses: ['sql:users'] }],
    ['src/b.py', { tables: [], uses: ['sql:users', 'sql:orgs'] }],
    ['src/c.ts', { tables: [], uses: ['sql:other'] }],
  ]);
  const tables = buildDataTables(perFile, 1);
  assert.deepEqual(tables, [
    { name: 'users', files: ['db/schema.sql'], columns: ['id', 'org_id'], refs: ['orgs'], usedBy: ['src/a.ts'], usedByMore: 1 },
    { name: 'orgs', files: ['db/schema.sql'], columns: ['id'], refs: [], usedBy: ['src/b.py'], usedByMore: 0 },
  ]);
  assert.equal(renderDataSection(tables),
    '## Data\nTables from schema, migration and model files, and the files that use them:\n'
    + '- `users` (`db/schema.sql`): id, org_id; refs orgs; used by `src/a.ts`, +1 more\n'
    + '- `orgs` (`db/schema.sql`): id; used by `src/b.py`\n\n');
  assert.equal(renderDataSection([]), '');
});

test('isDataCandidate covers schema and code files only', () => {
  assert.equal(isDataCandidate('db/x.sql'), true);
  assert.equal(isDataCandidate('schema.prisma'), true);
  assert.equal(isDataCandidate('README.md'), false);
  assert.equal(isDataCandidate('a.json'), false);
});

test('buildDataTables: a table a test creates is not a definition; code users come before tests', () => {
  const perFile = new Map([
    ['src/db/schema.ts', extractData('db.exec(`CREATE TABLE users (id INTEGER, name TEXT)`);', 'src/db/schema.ts')],
    ['src/db/users.test.ts', extractData('db.exec(`CREATE TABLE users (id INTEGER)`); db.query("SELECT id FROM users");', 'src/db/users.test.ts')],
    ['src/db/users.ts', extractData('db.query("SELECT name FROM users");', 'src/db/users.ts')],
  ]);
  const [users] = buildDataTables(perFile);
  assert.deepEqual(users.files, ['src/db/schema.ts']);
  assert.deepEqual(users.usedBy, ['src/db/users.ts', 'src/db/users.test.ts']);
});
