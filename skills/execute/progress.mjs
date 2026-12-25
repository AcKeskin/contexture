#!/usr/bin/env node
// Writes how far a --no-ask run of a plan is, in <plan>.progress.json beside the plan
// (v1.md -> v1.progress.json). A program that started the run reads it for "step 3 of 7",
// and a restart reads `next` for --from. A script, so the times come from the clock.
//
//   node progress.mjs <plan.md> start [--from N]      # begin; keeps earlier results before N
//   node progress.mjs <plan.md> done N                # step N's check passed
//   node progress.mjs <plan.md> unsure N              # step N needs a person to judge it
//   node progress.mjs <plan.md> stopped N "<why>"     # the run stops at step N
//
// Exit: 0 written, 1 bad plan or step, 2 bad usage.

import { existsSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const USAGE = 'usage: node progress.mjs <plan.md> start [--from N] | done N | unsure N | stopped N "<why>"';

/** Step numbers from the plan's `## Step N:` headings, in file order. */
export function stepNumbers(planText) {
  return [...planText.matchAll(/^##\s+step\s+(\d+)\b/gim)].map((m) => Number(m[1]));
}

/**
 * The next progress record. `prior` is the last record or null. Recording step N drops
 * what was known about N and later steps: a re-run replaces it.
 */
export function advance({ prior, plan, numbers, command, step, why, now }) {
  const earlier = (prior?.steps ?? []).filter((s) => s.step < step);
  const record = { plan, total: numbers.length, next: step, updatedAt: now, steps: earlier };
  if (command === 'start') return record;
  record.steps = [...earlier, { step, state: command, at: now, ...(why ? { why } : {}) }];
  if (command !== 'stopped') record.next = numbers[numbers.indexOf(step) + 1] ?? null;
  return record;
}

function parseArgs([planFile, command, ...rest]) {
  if (!planFile?.endsWith('.md')) return null;
  if (command === 'start') {
    if (!rest.length) return { planFile, command };
    return rest.length === 2 && rest[0] === '--from' && /^\d+$/.test(rest[1]) ? { planFile, command, step: Number(rest[1]) } : null;
  }
  const isKnown = ['done', 'unsure', 'stopped'].includes(command);
  if (!isKnown || !/^\d+$/.test(rest[0] ?? '')) return null;
  const why = command === 'stopped' ? rest.slice(1).join(' ').trim() : '';
  if (command === 'stopped' ? !why : rest.length > 1) return null;
  return { planFile, command, step: Number(rest[0]), why };
}

function readPrior(file) {
  if (!existsSync(file)) return null;
  try {
    const prior = JSON.parse(readFileSync(file, 'utf8'));
    if (Array.isArray(prior?.steps)) return prior;
  } catch { /* reported below, with the wrong-shape case */ }
  console.error(`progress: ${file} was not readable, starting it again`);
  return null;
}

function fail(message, code) {
  console.error(message);
  process.exit(code);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args) fail(USAGE, 2);
  if (!existsSync(args.planFile)) fail(`progress: no plan at ${args.planFile}`, 1);
  const numbers = stepNumbers(readFileSync(args.planFile, 'utf8'));
  if (!numbers.length) fail(`progress: no "## Step N:" headings in ${args.planFile}`, 1);
  const step = args.step ?? numbers[0];
  if (!numbers.includes(step)) fail(`progress: the plan has no step ${step} (it has ${numbers.join(', ')})`, 1);

  const out = args.planFile.replace(/\.md$/, '.progress.json');
  const record = advance({ ...args, step, numbers, prior: readPrior(out), plan: basename(args.planFile), now: new Date().toISOString() });
  // A reader may look at any moment: write beside it, then rename over it.
  writeFileSync(out + '.tmp', JSON.stringify(record, null, 2) + '\n');
  renameSync(out + '.tmp', out);
  const where = record.next === null ? 'no steps left' : `next: step ${record.next} of ${record.total}`;
  console.log(`progress: ${args.command === 'start' ? 'started' : `step ${step} ${args.command}`}, ${where} (${out.replace(/\\/g, '/')})`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main();
