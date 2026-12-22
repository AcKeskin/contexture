'use strict';
// node --test scripts/plugin-details.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseDetails, modelVisible } = require('./lib/plugin-details');

const SAMPLE = [
  'Projected token cost',
  '  Always-on:   ~7,941 tok   added to every session',
  '',
  'Per-component (rounded)',
  '  component                always-on  on-invoke',
  '  draft-plan                    ~130        ~5k',
  '  shortcuts                      ~60       ~230',
  '  retrospect-core               ~150      ~4.5k',
  '',
  '  On-invoke cost is paid each time a skill or agent fires.',
].join('\r\n');

test('parses the total and each component row', () => {
  const d = parseDetails(SAMPLE);
  assert.equal(d.alwaysOn, 7941);
  assert.deepEqual(d.components, { 'draft-plan': 130, shortcuts: 60, 'retrospect-core': 150 });
});

test('model-visible cost leaves out user-only skills', () => {
  assert.equal(modelVisible(parseDetails(SAMPLE), ['retrospect-core', 'not-listed']), 7791);
});

test('no Always-on line gives null', () => {
  const d = parseDetails('Component inventory\n  Skills (0)');
  assert.equal(d.alwaysOn, null);
  assert.equal(modelVisible(d, []), null);
});
