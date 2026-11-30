#!/usr/bin/env node
// Starter styles for the ui-craft direction step: six contrasting starting points (mode, density,
// shape, type, motion), with no colors: the palette comes from the project or from one seed with a
// tool. `list` shows them; `<id>` prints DESIGN.md lines to append, carrying the user's own feeling
// line and reason. Idea from mocasus/unprompted's archetypes (MIT); the styles here are our own,
// spread over the four modes.
//
// Usage: node starter-styles.mjs list
//        node starter-styles.mjs <id> --feeling <user's line> --why <user's reason> [--rejected <options>] [--date YYYY-MM-DD]

import { readFileSync, realpathSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const STYLES = JSON.parse(readFileSync(join(HERE, 'starter-styles.json'), 'utf8')).styles;

export function list() {
  return STYLES.map((s) => `${s.id.padEnd(12)} ${s.mode.padEnd(10)} ${s.polarity.padEnd(11)} ${s.feeling} (${s.type.display} / ${s.type.body})\n${' '.repeat(13)}for ${s.for}`).join('\n');
}

/**
 * DESIGN.md lines to append for one style. `feeling` and `why` are the user's own words;
 * `rejected` is the options they turned down, written as the don'ts.
 */
export function render(id, { feeling, why, rejected, date = new Date().toISOString().slice(0, 10) } = {}) {
  const s = STYLES.find((x) => x.id === id);
  if (!s) throw new Error(`unknown style "${id}". Styles: ${STYLES.map((x) => x.id).join(', ')}`);
  if (!feeling || !why) throw new Error('--feeling and --why are required: the user\'s own feeling line and their reason for this pick');
  return `## Direction
- Feeling: ${feeling}
- Mode: ${s.mode} (${s.for})
- Polarity: ${s.polarity}
- Density: ${s.density}
- Shape: ${s.shape}
- Type: display ${s.type.display}, body ${s.type.body}, mono ${s.type.mono}; scale ${s.type.scale}
- Color: neutrals plus one accent, taken from the project or derived from one seed with a tool (Material color utilities, Leonardo, Radix Colors scales)
- Motion: ${s.motion}
${rejected ? `- Don'ts: ${rejected}\n` : ''}- Tells to watch: ${s.avoid.join(', ')}

## Decisions log
- ${date}: started from the "${s.id}" starter style for "${feeling}"; ${why}. Change any line above as a new decision.
`;
}

function main(argv) {
  const [cmd, ...rest] = argv;
  const flag = (name) => (rest.indexOf(name) >= 0 ? rest[rest.indexOf(name) + 1] : undefined);
  try {
    if (!cmd || cmd === 'list') return console.log(list());
    return console.log(render(cmd, { feeling: flag('--feeling'), why: flag('--why'), rejected: flag('--rejected'), date: flag('--date') }));
  } catch (err) {
    console.error(err.message);
    process.exit(2);
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
