'use strict';
// node --test skills/new-mcp/lib/client-view.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { clientView } = require('./client-view');

test('shows instructions up to the cut and every tool with its schema', () => {
  const view = clientView({ instructions: 'x'.repeat(4100), tools: [{ name: 'refund', description: 'Refund an order.', inputSchema: { type: 'object' } }] });
  assert.match(view, /\[cut here: 4 more characters a client may not show\]/);
  assert.equal(view.split('\n')[2].length, 4096);
  assert.match(view, /## Tools \(1\)\n\n### refund\n\nRefund an order\.\n\n```json\n\{\n  "type": "object"\n\}\n```/);
  assert.match(clientView({ instructions: '', tools: [] }), /## Server instructions\n\n\(none\)/);
});
