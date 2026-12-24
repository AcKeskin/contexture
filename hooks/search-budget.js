#!/usr/bin/env node
'use strict';

// Search budget: notice when one agent keeps searching in a turn and say so.
//
//   UserPromptSubmit                               new turn: reset the main agent's counts
//   PostToolUse (WebSearch, WebFetch, Grep, Glob)  count the call for this agent
//
// Past a point more searching rarely changes the answer (it can make it worse),
// and a subagent sent to research can run far past it unseen. At `web` web
// calls or `code` code searches, one note to the agent: answer with what it
// has, or name what the next search would find. Once more at twice the limit.
// Never blocks.
//
// Counted per agent (agent_id; the main thread is "main"), each in its own
// state file so parallel subagents don't overwrite each other. Limits under
// "searchBudget" in ~/.claude/hook-config.json; 0 turns a kind off. Fails open.

const io = require('./lib/hook-io');

const WEB_TOOLS = new Set(['WebSearch', 'WebFetch']);
const CODE_TOOLS = new Set(['Grep', 'Glob']);
const DEFAULTS = { web: 15, code: 40 };

function limits() {
  const cfg = io.hookConfig('searchBudget');
  const out = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS)) if (typeof cfg[k] === 'number' && cfg[k] >= 0) out[k] = cfg[k];
  return out;
}

function stateFile(payload) {
  return io.hookStateFile('search-budget', io.sessionId(payload) + '-' + (payload.agent_id || 'main'));
}

function fresh() {
  return { web: 0, code: 0, said: { web: 0, code: 0 } };
}

function save(p, s) {
  try {
    io.writeFileAtomic(p, JSON.stringify(s) + '\n');
  } catch {
    // Not fatal: the next call starts from an older count.
  }
}

function note(kind, count, again) {
  const what = kind === 'web' ? `${count} web searches and page reads` : `${count} code searches (Grep, Glob)`;
  const lead = again ? `Search check (automated): still searching, ${what} this turn.` : `Search check (automated): ${what} this turn.`;
  const next =
    kind === 'web'
      ? 'Past this point more searching rarely changes the answer. Answer with what you have, mark what is unverified and say what is missing; search again only for a gap you can name.'
      : 'Many searches without the answer usually means the question is off, not that one more search will help. Restate what you are looking for (a name, a caller, a file) and search for that, or report what you found.';
  return `${lead} ${next}`;
}

async function main() {
  const payload = await io.readPayload();
  const event = payload.hook_event_name;

  if (event === 'UserPromptSubmit') {
    save(stateFile(payload), fresh());
    return io.allow();
  }
  if (event !== 'PostToolUse') return io.allow();
  const tool = payload.tool_name;
  const kind = WEB_TOOLS.has(tool) ? 'web' : CODE_TOOLS.has(tool) ? 'code' : null;
  if (!kind) return io.allow();

  const p = stateFile(payload);
  const s = io.readJsonIfExists(p) || fresh();
  s.said = s.said || { web: 0, code: 0 };
  s[kind] = (s[kind] || 0) + 1;
  const limit = limits()[kind];
  const due = limit > 0 && s.said[kind] < 2 && s[kind] >= limit * (s.said[kind] + 1);
  if (!due) {
    save(p, s);
    return io.allow();
  }
  s.said[kind] += 1;
  save(p, s);
  io.addContext(event, note(kind, s[kind], s.said[kind] > 1));
}

main().catch(() => io.allow());
