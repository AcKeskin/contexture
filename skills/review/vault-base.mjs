#!/usr/bin/env node
// Writes `Code Reviews.base` (an Obsidian Bases view) next to the PR review notes, once.
// Views: reviews with items still open (newest first), stale ones, and all reviews by state.
// "Open" reads open_or_claimed when a review has iterations (pr-vault-iterations.md), else open + kept.
// An existing file is never touched: the user may have edited it.
// Bases syntax from obsidianmd/obsidian-skills (MIT). No dependencies.
//
// Usage: node vault-base.mjs <vault-root> <code-reviews-dir>

import { existsSync, mkdirSync, writeFileSync, realpathSync } from 'node:fs';
import { join, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BASE_NAME = 'Code Reviews.base';
const STALE_DAYS = 14;

/** The .base YAML for review notes under `folder` (vault-relative, forward slashes). */
export function baseYaml(folder) {
  // Inside a single-quoted YAML string, a ' is written ''.
  const f = JSON.stringify(folder).replace(/'/g, "''");
  return `# Written once by contexture /review (vault-base.mjs). Edit freely; it is never rewritten.
filters:
  and:
    - 'file.inFolder(${f})'
    - 'file.ext == "md"'
    - 'file.hasProperty("pr")'
formulas:
  left: 'if(file.hasProperty("open_or_claimed"), open_or_claimed, open + if(kept, kept, 0))'
  days_since: 'if(last_reviewed, (today() - date(last_reviewed)).days, "")'
properties:
  note.pr:
    displayName: "PR"
  note.critical:
    displayName: "Crit"
  note.last_reviewed:
    displayName: "Reviewed"
  formula.left:
    displayName: "Open items"
  formula.days_since:
    displayName: "Days since"
views:
  - type: table
    name: "Needs work"
    filters:
      and:
        - 'formula.left > 0'
        - 'state != "merged"'
        - 'state != "closed"'
    sort:
      - property: formula.left
        direction: DESC
      - property: last_reviewed
        direction: DESC
    order:
      - file.name
      - pr
      - state
      - verdict
      - formula.left
      - critical
      - high
      - last_reviewed
      - iterations
  - type: table
    name: "Stale (open, ${STALE_DAYS}+ days)"
    filters:
      and:
        - 'formula.left > 0'
        - 'state == "open"'
        - 'formula.days_since >= ${STALE_DAYS}'
    sort:
      - property: formula.days_since
        direction: DESC
    order:
      - file.name
      - pr
      - formula.left
      - formula.days_since
      - verdict
  - type: table
    name: "All reviews"
    groupBy:
      property: state
      direction: ASC
    sort:
      - property: pr
        direction: DESC
    order:
      - file.name
      - pr
      - verdict
      - findings
      - formula.left
      - reviewed_on
      - last_reviewed
`;
}

/** True when `rel` (from path.relative) leaves the vault. On Windows another drive gives an absolute path. */
export function outsideVault(rel, isAbs = isAbsolute) {
  return !rel || rel.startsWith('..') || isAbs(rel);
}

/** Writes the base under `dir` when missing. Returns { path, written }. */
export function writeBase(vaultRoot, dir) {
  const root = resolve(vaultRoot);
  const abs = isAbsolute(dir) ? dir : resolve(root, dir);
  const raw = relative(root, abs);
  const rel = raw.replace(/\\/g, '/');
  if (outsideVault(raw)) throw new Error(`${abs} is not inside the vault ${root}`);
  const path = join(abs, BASE_NAME);
  if (existsSync(path)) return { path, written: false };
  mkdirSync(abs, { recursive: true });
  writeFileSync(path, baseYaml(rel));
  return { path, written: true };
}

function main(argv) {
  const [vault, dir] = argv;
  if (!vault || !dir) {
    console.error('usage: vault-base.mjs <vault-root> <code-reviews-dir>');
    process.exit(2);
  }
  try {
    const r = writeBase(vault, dir);
    console.log(r.written ? `wrote ${r.path}` : `kept ${r.path} (exists)`);
  } catch (err) {
    console.error(err.message);
    process.exit(2);
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
