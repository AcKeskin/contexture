'use strict';
// node --test scripts/mcp-tool-cost.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { listServer, listTools, measure, report, instructionsLine } = require('./mcp-tool-cost');

// A stdio MCP server that pages its tools/list in two.
const SERVER = `
const rl = require('readline').createInterface({ input: process.stdin });
const tools = [
  { name: 'small', description: 'x', inputSchema: { type: 'object' } },
  { name: 'big', description: '${'word '.repeat(200)}', inputSchema: { type: 'object', properties: { q: { type: 'string' } } } },
];
rl.on('line', (l) => {
  const m = JSON.parse(l);
  if (m.id === undefined) return;
  const send = (result) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }) + '\\n');
  if (m.method === 'initialize') send({ protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'fake', version: '1' } });
  if (m.method === 'tools/list') send(m.params.cursor ? { tools: [tools[1]] } : { tools: [tools[0]], nextCursor: 'p2' });
});
`;

test('lists every page and ranks tools by cost', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tool-cost-')), 'server.js');
  fs.writeFileSync(file, SERVER);
  const tools = await listTools(process.execPath, [file], 10000);
  assert.deepEqual(tools.map((t) => t.name), ['small', 'big']);
  const m = measure(tools, (t) => Math.ceil(t.length / 4));
  assert.equal(m.rows[0].name, 'big');
  assert.equal(m.total, m.rows[0].total + m.rows[1].total);
  assert.match(report(m, 'chars/4', 15), /^2 tools, ~\d+ tokens/);
  assert.match(report(m, 'chars/4', 15), /big .* long description/);
});

test('a server that dies is an error, an empty list says why', async () => {
  await assert.rejects(listTools(process.execPath, ['-e', 'process.exit(3)'], 5000), /exited \(3\)/);
  assert.match(report(measure([], (t) => t.length), 'x', 15), /needs that app open/);
});

test('a server request that reuses a pending id is not taken as the reply', async () => {
  // Sends roots/list with id 2 (the id of our tools/list) before answering it.
  const server = SERVER.replace(
    "if (m.method === 'tools/list') send(",
    "if (m.method === 'tools/list') process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, method: 'roots/list' }) + '\\n');\n  if (m.method === 'tools/list') send(",
  );
  assert.notEqual(server, SERVER);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tool-cost-')), 'server.js');
  fs.writeFileSync(file, server);
  const tools = await listTools(process.execPath, [file], 10000);
  assert.deepEqual(tools.map((t) => t.name), ['small', 'big']);
});

test('--top 0 lists every tool; the method label claims no cross-check', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tool-cost-')), 'server.js');
  fs.writeFileSync(file, SERVER);
  const run = (...args) => execFileSync(process.execPath, [path.join(__dirname, 'mcp-tool-cost.js'), ...args, '--', process.execPath, file], { encoding: 'utf8' });
  const all = run('--top', '0');
  assert.match(all, /^small /m);
  assert.doesNotMatch(all, /more,/);
  assert.match(run('--top', '1'), /1 more,/);
  assert.doesNotMatch(JSON.parse(run('--json')).data.method, /cross-check/);
});

test('reads instructions from initialize and flags text past the cut', async () => {
  const long = 'Rule. '.repeat(700) + 'NEVER refund more than the order.';
  const server = SERVER.replace("serverInfo: { name: 'fake', version: '1' } }", `serverInfo: { name: 'fake', version: '1' }, instructions: ${JSON.stringify(long)} }`);
  assert.notEqual(server, SERVER);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tool-cost-')), 'server.js');
  fs.writeFileSync(file, server);
  const { instructions, tools } = await listServer(process.execPath, [file], 10000);
  assert.equal(instructions, long);
  assert.equal(tools.length, 2);
  const count = (t) => Math.ceil(t.length / 4);
  assert.match(instructionsLine(long, count), /^instructions: 4,233 chars, ~\d+ tokens once per session  over 4096 chars: a client may cut it at "Rule\./);
  assert.equal(instructionsLine('short', count), 'instructions: 5 chars, ~2 tokens once per session');
  assert.equal(instructionsLine('', count), 'instructions: none');
  const out = execFileSync(process.execPath, [path.join(__dirname, 'mcp-tool-cost.js'), '--json', '--', process.execPath, file], { encoding: 'utf8' });
  assert.deepEqual({ ...JSON.parse(out).data.instructions, tokens: 0 }, { chars: long.length, tokens: 0, overCut: true });
});
