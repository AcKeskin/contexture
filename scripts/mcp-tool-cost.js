#!/usr/bin/env node
'use strict';
// What an MCP server's tool list costs: every request carries it, unless tool
// search defers MCP tools.
//
//   node scripts/mcp-tool-cost.js [--top 15|0 for all] [--json] -- <server command> [args...]
//
// Starts the server on stdio, asks for tools/list, and counts tokens per tool
// (name + description + input schema, as the client sends them), biggest first.
// Servers that build their list from a live app (mcps/unity, mcps/godot) need
// that app open, or they list nothing. From Adjureee/mcp-bench (MIT, read 2026-11-30).

const { spawn } = require('child_process');
const { resolveTokenizer } = require('./lib/tokens');

const TIMEOUT_MS = 30000;
const LONG_DESC = 150; // tokens: past this, a description is worth trimming first

// Minimal MCP client: initialize, then page through tools/list.
function listTools(cmd, args, timeoutMs = TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    const pending = new Map();
    let nextId = 1;
    let buf = '';
    let stderr = '';
    const timer = setTimeout(() => finish(new Error(`no answer in ${timeoutMs / 1000}s. stderr: ${stderr.slice(-500)}`)), timeoutMs);
    function finish(err, value) {
      clearTimeout(timer);
      child.kill();
      if (err) reject(err); else resolve(value);
    }
    function request(method, params) {
      const id = nextId++;
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
      return new Promise((res, rej) => pending.set(id, { res, rej }));
    }
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', (e) => finish(e));
    child.on('exit', (code) => finish(new Error(`server exited (${code}) before answering. stderr: ${stderr.slice(-500)}`)));
    child.stdout.on('data', (d) => {
      buf += d;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        if (msg.method) continue; // a server request or notification, not a reply
        const p = pending.get(msg.id);
        if (!p) continue;
        pending.delete(msg.id);
        if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result);
      }
    });
    (async () => {
      await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'tool-cost', version: '1' } });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
      const tools = [];
      let cursor;
      do {
        const page = await request('tools/list', cursor ? { cursor } : {});
        tools.push(...(page.tools || []));
        cursor = page.nextCursor;
      } while (cursor);
      finish(null, tools);
    })().catch((e) => finish(e));
  });
}

function measure(tools, count) {
  const rows = tools.map((t) => {
    const description = count(t.description || '');
    const schema = count(JSON.stringify(t.inputSchema || {}));
    return { name: t.name, total: count(JSON.stringify({ name: t.name, description: t.description, inputSchema: t.inputSchema })), description, schema };
  });
  rows.sort((a, b) => b.total - a.total);
  return { total: rows.reduce((n, r) => n + r.total, 0), rows };
}

function report({ total, rows }, method, top) {
  if (!rows.length) return '0 tools. A server that lists tools from a live app (the Unity or Godot editor) needs that app open.';
  if (!(top > 0)) top = rows.length; // --top 0: all
  const out = [`${rows.length} tools, ~${total.toLocaleString('en-US')} tokens on every request (${method})`, ''];
  out.push('tool'.padEnd(34) + 'total'.padStart(7) + 'desc'.padStart(7) + 'schema'.padStart(8));
  for (const r of rows.slice(0, top)) {
    const flag = r.description > LONG_DESC ? '  long description' : '';
    out.push(r.name.slice(0, 33).padEnd(34) + String(r.total).padStart(7) + String(r.description).padStart(7) + String(r.schema).padStart(8) + flag);
  }
  if (rows.length > top) out.push(`… ${rows.length - top} more, ${rows.slice(top).reduce((n, r) => n + r.total, 0)} tokens`);
  return out.join('\n');
}

async function main(argv) {
  const sep = argv.indexOf('--');
  if (sep < 0 || !argv[sep + 1]) {
    console.error('usage: mcp-tool-cost.js [--top 15|0 for all] [--json] -- <server command> [args...]');
    process.exit(2);
  }
  const opts = argv.slice(0, sep);
  const i = opts.indexOf('--top');
  const top = i < 0 || Number.isNaN(Number(opts[i + 1])) ? 15 : Number(opts[i + 1]);
  const tok = resolveTokenizer();
  const method = tok.bpe ? tok.name : 'chars/4 estimate';
  const tools = await listTools(argv[sep + 1], argv.slice(sep + 2));
  const result = measure(tools, tok.count);
  if (opts.includes('--json')) console.log(JSON.stringify({ method, ...result }, null, 2));
  else console.log(report(result, method, top));
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(`mcp-tool-cost: ${e.message}`);
    process.exit(1);
  });
}

module.exports = { listTools, measure, report };
