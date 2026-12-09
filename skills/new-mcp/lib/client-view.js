#!/usr/bin/env node
'use strict';
// What a client shows the model of an MCP server: its instructions (cut at the
// length a client may keep) and its tool list. Feeds the fresh-agent check in
// audit.md, so the brief holds only what a real session would see.
//
//   node client-view.js -- <server command> [args...]

const path = require('path');
const { listServer, INSTRUCTIONS_CUT } = require(path.join(__dirname, '..', '..', '..', 'scripts', 'mcp-tool-cost.js'));

function clientView({ instructions, tools }) {
  const out = ['## Server instructions', ''];
  if (!instructions) out.push('(none)');
  else {
    out.push(instructions.slice(0, INSTRUCTIONS_CUT));
    if (instructions.length > INSTRUCTIONS_CUT) out.push('', `[cut here: ${instructions.length - INSTRUCTIONS_CUT} more characters a client may not show]`);
  }
  out.push('', `## Tools (${tools.length})`);
  for (const t of tools) {
    out.push('', `### ${t.name}`, '', t.description || '(no description)', '', '```json', JSON.stringify(t.inputSchema || {}, null, 2), '```');
  }
  return out.join('\n');
}

async function main(argv) {
  const sep = argv.indexOf('--');
  if (sep < 0 || !argv[sep + 1]) {
    console.error('usage: client-view.js -- <server command> [args...]');
    process.exit(2);
  }
  console.log(clientView(await listServer(argv[sep + 1], argv.slice(sep + 2))));
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(`client-view: ${e.message}`);
    process.exit(1);
  });
}

module.exports = { clientView };
