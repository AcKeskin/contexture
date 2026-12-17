#!/usr/bin/env node
// Write the index in more-skills/SKILL.md from the descriptions of the skills in
// hub.json, and check each one is hidden from the listing and named in the hub's
// description. Prints the listing size against the 200k budget. From
// Unity-Technologies/unity-agent-plugin `using-unity` (read 2026-12-13).
//
//   node skills/more-skills/build-index.mjs           write the index
//   node skills/more-skills/build-index.mjs --check   exit 1 if stale or a check fails

import { readFileSync, writeFileSync, readdirSync, existsSync, realpathSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
// Claude Code's default skillListingBudgetFraction is 0.01 of the context window
// in characters: 200k tokens at about 4 characters each.
export const BUDGET_200K = 8000;
const START = /<!-- index:start[^>]*-->/;
const END = '<!-- index:end -->';

export function frontmatter(text) {
  text = text.replace(/\r\n/g, '\n');
  if (!text.startsWith('---\n')) return {};
  const out = {};
  for (const line of text.slice(4, text.indexOf('\n---', 4)).split('\n')) {
    const m = line.match(/^([a-z][\w-]*):\s*(.*)$/);
    if (m) out[m[1]] = m[2].replace(/^"(.*)"$/, '$1').replace(/\\"/g, '"');
  }
  return out;
}

const isUserOnly = (fm) => /^["']?true["']?\s*(#.*)?$/i.test(fm['disable-model-invocation'] || '');

// Characters of `- name: description` lines Claude Code lists for this repo:
// skills the model may invoke, plus commands with no skill of the same name.
export function listingChars(root) {
  const lines = [];
  const skills = new Set();
  for (const s of readdirSync(join(root, 'skills'))) {
    const file = join(root, 'skills', s, 'SKILL.md');
    if (!existsSync(file)) continue;
    skills.add(s);
    const fm = frontmatter(readFileSync(file, 'utf8'));
    if (!isUserOnly(fm)) lines.push(`- ${s}: ${fm.description || ''}`);
  }
  for (const c of readdirSync(join(root, 'commands')).filter((f) => f.endsWith('.md'))) {
    const name = c.slice(0, -3);
    if (skills.has(name)) continue;
    const fm = frontmatter(readFileSync(join(root, 'commands', c), 'utf8'));
    if (!isUserOnly(fm)) lines.push(`- ${name}: ${fm.description || ''}`);
  }
  return { count: lines.length, chars: lines.reduce((n, l) => n + l.length + 1, 0) };
}

export function buildIndex(root) {
  const hubDir = join(root, 'skills', 'more-skills');
  const names = JSON.parse(readFileSync(join(hubDir, 'hub.json'), 'utf8')).skills;
  const hubText = readFileSync(join(hubDir, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
  const hubDesc = frontmatter(hubText).description || '';
  const problems = [];
  const entries = [];
  for (const name of [...names].sort()) {
    const file = join(root, 'skills', name, 'SKILL.md');
    if (!existsSync(file)) {
      problems.push(`${name}: no skills/${name}/SKILL.md`);
      continue;
    }
    const fm = frontmatter(readFileSync(file, 'utf8'));
    if (!isUserOnly(fm)) problems.push(`${name}: needs disable-model-invocation: true, or it is listed twice`);
    if (!new RegExp(`\\b${name}\\b`).test(hubDesc)) problems.push(`${name}: not named in more-skills' description, so Claude won't look for it`);
    entries.push(`- **${name}**: ${fm.description || '(no description)'}`);
  }
  const start = hubText.match(START);
  const end = hubText.indexOf(END);
  if (!start || end < 0) return { problems: [...problems, 'SKILL.md lacks the index markers'], text: hubText, current: hubText };
  const head = hubText.slice(0, start.index + start[0].length);
  const text = `${head}\n${entries.join('\n')}\n${hubText.slice(end)}`;
  return { problems, text, current: hubText };
}

function main(args) {
  const { problems, text, current } = buildIndex(ROOT);
  const file = join(HERE, 'SKILL.md');
  const isStale = text !== current;
  if (args.includes('--check')) {
    if (isStale) problems.push('index is stale: run node skills/more-skills/build-index.mjs');
  } else if (isStale) {
    writeFileSync(file, text);
    console.log('wrote the index in skills/more-skills/SKILL.md');
  }
  const { count, chars } = listingChars(ROOT);
  console.log(`listing: ${count} entries, ${chars} chars (budget at 200k: about ${BUDGET_200K})`);
  for (const p of problems) console.error(`more-skills: ${p}`);
  if (problems.length) process.exitCode = 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
