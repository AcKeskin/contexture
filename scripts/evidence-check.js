#!/usr/bin/env node
'use strict';

// List every skill, agent and hook bundle with what shows it earns its place:
// an eval with a result, a dated plan to test it, or a safety-guard reason
// (evals/evidence.json). Biggest always-on cost first, from `claude plugin details`.
// Parts with nothing are listed, not failed. Exit 1 only on a bad ledger:
// an unknown part, a missing field, or a plan whose date has passed.
//
// Usage: node scripts/evidence-check.js [--today YYYY-MM-DD]

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { parseDetails } = require('./lib/plugin-details');

const ROOT = path.join(__dirname, '..');
const LEDGER = path.join(ROOT, 'evals', 'evidence.json');

function listParts(root) {
  const skills = fs.readdirSync(path.join(root, 'skills')).filter((s) => fs.existsSync(path.join(root, 'skills', s, 'SKILL.md')));
  const agents = fs.readdirSync(path.join(root, 'agents')).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
  const template = JSON.parse(fs.readFileSync(path.join(root, 'settings', 'settings.template.json'), 'utf8'));
  return { skills, agents, hookBundles: Object.keys(template.hookBundles) };
}

// Skills with disable-model-invocation are not in the model's skill list, so cost nothing always-on.
function isUserOnly(root, skill) {
  const text = fs.readFileSync(path.join(root, 'skills', skill, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
  const front = text.startsWith('---\n') ? text.slice(4, text.indexOf('\n---', 4)) : '';
  return /^disable-model-invocation:\s*["']?true["']?\s*(#.*)?$/im.test(front);
}

// Eval case folders named after a skill: trigger-<skill>, or <skill>-<case>.
function evalCases(root, skill) {
  const dir = path.join(root, 'evals');
  return fs.readdirSync(dir).filter((d) => fs.statSync(path.join(dir, d)).isDirectory() && (d === `trigger-${skill}` || d.startsWith(`${skill}-`)));
}

const REQUIRED = { eval: ['cases', 'result'], plan: ['by', 'how'], guard: ['reason'] };

function validate(ledger, parts, today) {
  const errors = [];
  for (const group of ['skills', 'agents', 'hookBundles']) {
    for (const [name, entry] of Object.entries(ledger[group] || {})) {
      if (!parts[group].includes(name)) errors.push(`${group}.${name}: no such part`);
      const fields = REQUIRED[entry.kind];
      if (!fields) { errors.push(`${group}.${name}: kind must be eval, plan or guard`); continue; }
      for (const f of fields) if (!entry[f]) errors.push(`${group}.${name}: ${entry.kind} needs "${f}"`);
      if (entry.kind === 'plan' && entry.by && entry.by < today) errors.push(`${group}.${name}: plan date ${entry.by} has passed: test it, extend with a reason, or cut the part`);
    }
  }
  return errors;
}

function rows(ledger, parts, costs, root) {
  const out = [];
  for (const group of ['skills', 'agents', 'hookBundles']) {
    for (const name of parts[group]) {
      const entry = (ledger[group] || {})[name];
      const cases = group === 'skills' && !entry ? evalCases(root, name) : [];
      const userOnly = group === 'skills' && isUserOnly(root, name);
      out.push({
        part: name,
        type: group === 'hookBundles' ? 'hooks' : userOnly ? 'skill(user-only)' : group.slice(0, -1),
        cost: group === 'hookBundles' || userOnly ? null : costs[name] ?? null,
        status: entry ? entry.kind : 'none',
        note: entry ? entry.result || entry.how || entry.reason : cases.length ? `${cases.length} eval case(s), no result recorded: ${cases[0]}${cases.length > 1 ? ', ...' : ''}` : '',
      });
    }
  }
  return out.sort((a, b) => (b.cost ?? -1) - (a.cost ?? -1) || a.part.localeCompare(b.part));
}

function costsFromClaude(root, name) {
  try {
    const text = execFileSync('claude', ['--plugin-dir', root, 'plugin', 'details', name], { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] });
    return parseDetails(text).components;
  } catch {
    return null;
  }
}

function main() {
  const i = process.argv.indexOf('--today');
  const today = i > 0 ? process.argv[i + 1] : new Date().toISOString().slice(0, 10);
  const ledger = JSON.parse(fs.readFileSync(LEDGER, 'utf8'));
  const parts = listParts(ROOT);
  const errors = validate(ledger, parts, today);
  const name = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8')).name;
  const costs = costsFromClaude(ROOT, name);
  if (!costs) console.log('always-on cost: skipped (claude plugin details unavailable)');
  const list = rows(ledger, parts, costs || {}, ROOT);
  for (const r of list) console.log([r.cost == null ? '     -' : `~${r.cost}`.padStart(6), r.status.padEnd(5), `${r.type}:${r.part}`, r.note].join('  ').trimEnd());
  const none = list.filter((r) => r.status === 'none').length;
  console.log(`\n${list.length - none} of ${list.length} parts have evidence, a dated plan or a guard reason; ${none} have none.`);
  for (const e of errors) console.error(`error: ${e}`);
  if (errors.length) process.exit(1);
}

if (require.main === module) main();

module.exports = { validate, rows, evalCases, listParts };
