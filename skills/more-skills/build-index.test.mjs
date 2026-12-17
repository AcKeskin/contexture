// node --test skills/more-skills/build-index.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { buildIndex, listingChars } from './build-index.mjs';

const HUB = (desc) => `---\nname: more-skills\ndescription: "${desc}"\n---\n\n# More skills\n\n<!-- index:start -->\n<!-- index:end -->\n`;
const skill = (name, desc, isUserOnly) => `---\nname: ${name}\ndescription: ${desc}\n${isUserOnly ? 'disable-model-invocation: true\n' : ''}---\n\nbody\n`;

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'more-skills-'));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  }
  mkdirSync(join(root, 'commands'), { recursive: true });
  return root;
}

test('writes one entry per hub skill, sorted, between the markers', () => {
  const root = tree({
    'skills/more-skills/hub.json': JSON.stringify({ skills: ['zeta', 'alpha'] }),
    'skills/more-skills/SKILL.md': HUB('Index: alpha (first), zeta (last).'),
    'skills/alpha/SKILL.md': skill('alpha', 'Does A.', true),
    'skills/zeta/SKILL.md': skill('zeta', 'Does Z.', true),
  });
  const { problems, text, current } = buildIndex(root);
  assert.deepStrictEqual(problems, []);
  assert.notStrictEqual(text, current);
  assert.match(text, /<!-- index:start -->\n- \*\*alpha\*\*: Does A\.\n- \*\*zeta\*\*: Does Z\.\n<!-- index:end -->/);
});

test('flags a hub skill still in the listing and one the description leaves out', () => {
  const root = tree({
    'skills/more-skills/hub.json': JSON.stringify({ skills: ['alpha', 'beta'] }),
    'skills/more-skills/SKILL.md': HUB('Index: alpha.'),
    'skills/alpha/SKILL.md': skill('alpha', 'Does A.', false),
    'skills/beta/SKILL.md': skill('beta', 'Does B.', true),
  });
  const { problems } = buildIndex(root);
  assert.ok(problems.some((p) => p.startsWith('alpha: needs disable-model-invocation')));
  assert.ok(problems.some((p) => p.startsWith('beta: not named')));
});

test('listing counts model-visible skills and commands without a skill', () => {
  const root = tree({
    'skills/a/SKILL.md': skill('a', 'xx', false),
    'skills/b/SKILL.md': skill('b', 'yy', true),
    'commands/a.md': '---\ndescription: dup\n---\n',
    'commands/alias.md': '---\ndescription: zz\n---\n',
    'commands/hidden.md': '---\ndescription: qq\ndisable-model-invocation: true\n---\n',
  });
  // "- a: xx\n" and "- alias: zz\n"
  assert.deepStrictEqual(listingChars(root), { count: 2, chars: 8 + 12 });
});
