// Tests for vault-base.mjs. Run: node --test skills/review/vault-base.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, win32 } from 'node:path';
import { tmpdir } from 'node:os';
import { baseYaml, writeBase, outsideVault, BASE_NAME } from './vault-base.mjs';

test('the base filters to the review folder and defines every formula it uses', () => {
  const y = baseYaml('Projects/Deck/Code Reviews');
  assert.match(y, /'file\.inFolder\("Projects\/Deck\/Code Reviews"\)'/);
  assert.match(y, /'file\.hasProperty\("pr"\)'/);
  const used = new Set([...y.matchAll(/formula\.(\w+)/g)].map((m) => m[1]));
  const defined = new Set([...y.split('formulas:')[1].split('properties:')[0].matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]));
  for (const f of used) assert.ok(defined.has(f), `formula.${f} is defined`);
  assert.match(y, /left: 'if\(file\.hasProperty\("open_or_claimed"\), open_or_claimed, open \+ if\(kept, kept, 0\)\)'/, 'iterated reviews count open_or_claimed, single-pass ones open plus kept');
  assert.ok(!/\t/.test(y), 'no tabs in YAML');
});

test("a folder name with ' stays valid YAML", () => {
  assert.match(baseYaml("Projects/Ali's App/Code Reviews"), /'file\.inFolder\("Projects\/Ali''s App\/Code Reviews"\)'/);
});

test('writes once, never over a file the user may have edited, and refuses paths outside the vault', () => {
  const vault = mkdtempSync(join(tmpdir(), 'vault-'));
  const dir = join(vault, 'Projects', 'Deck', 'Code Reviews');
  const first = writeBase(vault, dir);
  assert.equal(first.written, true);
  assert.ok(existsSync(join(dir, BASE_NAME)));
  writeFileSync(first.path, '# mine\n');
  assert.equal(writeBase(vault, 'Projects/Deck/Code Reviews').written, false);
  assert.equal(readFileSync(first.path, 'utf8'), '# mine\n');
  mkdirSync(join(vault, '..', 'elsewhere'), { recursive: true });
  assert.throws(() => writeBase(vault, join(vault, '..', 'elsewhere')), /not inside the vault/);
});

test('a folder on another Windows drive is outside the vault', () => {
  assert.equal(outsideVault(win32.relative('C:\\Vault', 'D:\\Reviews'), win32.isAbsolute), true);
  assert.equal(outsideVault(win32.relative('C:\\Vault', 'C:\\Vault\\Projects'), win32.isAbsolute), false);
});
