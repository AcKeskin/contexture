// node --test skills/review/merge-cover.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import { cover } from './merge-cover.mjs';

const raw = (angle, file, line, title = 't') => ({ angle, file, line, title });

test('a merged finding covers each angle it lists, near its lines', () => {
  const input = {
    raw: [raw('correctness', 'a.js', '10'), raw('security', 'a.js', '12-14')],
    findings: [{ file: 'a.js', line: '11-13', angles: ['correctness', 'security'] }],
  };
  assert.deepStrictEqual(cover(input).lost, []);
});

test('a finding of another angle on the same lines does not cover it', () => {
  const input = { raw: [raw('security', 'a.js', '10')], findings: [{ file: 'a.js', line: '10', angles: ['correctness'] }] };
  assert.strictEqual(cover(input).lost.length, 1);
});

test('needs validation, fine and tensions cover; other files and far lines do not', () => {
  const input = {
    raw: [raw('design', 'b.js', '5'), raw('hygiene', 'c.js', '40'), raw('performance', 'd.js', '7'), raw('design', 'b.js', '90'), raw('design', 'z.js', '5')],
    needs_validation: [{ file: 'b.js', line: '6' }],
    fine: [{ file: 'c.js', line: '38-41' }],
    tensions: [{ file: 'd.js', line: '1-20', sides: [{ angle: 'performance' }, { angle: 'readability' }] }],
  };
  assert.deepStrictEqual(cover(input).lost.map((c) => `${c.file}:${c.line}`), ['b.js:90', 'z.js:5']);
});

test('a set-aside entry covers only with a reason and a quote', () => {
  const good = { file: 'a.js', line: '3', why: 'guarded above', quote: 'if (!user) return null;' };
  const bad = { file: 'e.js', line: '3', why: 'unlikely' };
  const { lost, badSetAside } = cover({ raw: [raw('correctness', 'a.js', '3'), raw('correctness', 'e.js', '3')], set_aside: [good, bad] });
  assert.deepStrictEqual(lost.map((c) => c.file), ['e.js']);
  assert.deepStrictEqual(badSetAside, [bad]);
});

test('whole-file findings match whole-file entries', () => {
  const input = { raw: [raw('architecture', 'f.js', null)], findings: [{ file: 'f.js', angles: ['architecture'] }] };
  assert.deepStrictEqual(cover(input).lost, []);
});
