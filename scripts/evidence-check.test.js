'use strict';
// node --test scripts/evidence-check.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { validate, rows } = require('./evidence-check');

const parts = { skills: ['review', 'recap'], agents: ['cold-reader'], hookBundles: ['security', 'proseLint'] };

test('validate flags unknown parts, missing fields and passed plan dates', () => {
  const ledger = {
    skills: { review: { kind: 'eval', cases: 'review-cal-*' }, ghost: { kind: 'guard', reason: 'x' } },
    agents: { 'cold-reader': { kind: 'plan', by: '2026-01-01', how: 'A/B' } },
    hookBundles: { security: { kind: 'shield' } },
  };
  assert.deepEqual(validate(ledger, parts, '2026-12-20'), [
    'skills.review: eval needs "result"',
    'skills.ghost: no such part',
    'agents.cold-reader: plan date 2026-01-01 has passed: test it, extend with a reason, or cut the part',
    'hookBundles.security: kind must be eval, plan or guard',
  ]);
});

test('a valid ledger has no errors', () => {
  const ledger = { hookBundles: { security: { kind: 'guard', reason: 'blocks rm -rf' } }, skills: { recap: { kind: 'plan', by: '2027-01-31', how: 'A/B' } } };
  assert.deepEqual(validate(ledger, parts, '2026-12-20'), []);
});

test('rows sort by cost and point at eval cases with no result', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'evidence-'));
  fs.mkdirSync(path.join(root, 'evals', 'trigger-recap'), { recursive: true });
  for (const s of ['review', 'recap']) {
    fs.mkdirSync(path.join(root, 'skills', s), { recursive: true });
    fs.writeFileSync(path.join(root, 'skills', s, 'SKILL.md'), '---\nname: x\n---\n');
  }
  const ledger = { hookBundles: { security: { kind: 'guard', reason: 'blocks rm -rf' } } };
  const out = rows(ledger, parts, { review: 270, recap: 120, 'cold-reader': 130 }, root);
  assert.deepEqual(out.map((r) => [r.part, r.status]), [['review', 'none'], ['cold-reader', 'none'], ['recap', 'none'], ['proseLint', 'none'], ['security', 'guard']]);
  assert.equal(out[2].note, '1 eval case(s), no result recorded: trigger-recap');
  fs.rmSync(root, { recursive: true });
});
