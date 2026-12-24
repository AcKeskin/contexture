'use strict';

// Runner for search-budget. Each case gets a temp home; state lives in
// ~/.claude/hook-state/search-budget-<session>-<agent>.json.

const h = require('./harness');

const t = h.makeAsserter('search-budget');

function run(home, payload) {
  return h.runHook('search-budget', JSON.stringify({ session_id: 's1', ...payload }), { home });
}

const prompt = { hook_event_name: 'UserPromptSubmit', prompt: 'look this up' };
const call = (tool, agent) => ({ hook_event_name: 'PostToolUse', tool_name: tool, tool_input: {}, ...(agent ? { agent_id: agent } : {}) });

function calls(home, tool, n, agent) {
  const said = [];
  for (let i = 0; i < n; i++) {
    const msg = h.additionalContext(run(home, call(tool, agent)).stdout, null);
    if (msg) said.push([i + 1, msg]);
  }
  return said;
}

// Web calls: one note at the limit, one at twice it, then quiet.
{
  const home = h.makeTempHome('search-budget-');
  run(home, prompt);
  const said = calls(home, 'WebSearch', 40);
  t.assert('web: notes at 15 and 30 only', JSON.stringify(said.map((s) => s[0])) === '[15,30]', JSON.stringify(said));
  t.assert('web: note says to answer', said[0] && said[0][1].includes('Answer with what you have'), said[0] && said[0][1]);
  t.assert('web: second note says still searching', said[1] && said[1][1].includes('still searching'), said[1] && said[1][1]);
}

// Fetches count with searches; Grep and Glob count apart.
{
  const home = h.makeTempHome('search-budget-');
  run(home, prompt);
  calls(home, 'WebFetch', 14);
  const code = calls(home, 'Grep', 39);
  t.assert('code: under 40 searches, quiet', code.length === 0, JSON.stringify(code));
  const glob = calls(home, 'Glob', 1);
  t.assert('code: Glob reaches 40', glob.length === 1 && glob[0][1].includes('code searches'), JSON.stringify(glob));
  const web = calls(home, 'WebSearch', 1);
  t.assert('web: fetch + search reach 15', web.length === 1, JSON.stringify(web));
}

// Each subagent has its own count; a new prompt resets the main agent.
{
  const home = h.makeTempHome('search-budget-');
  run(home, prompt);
  calls(home, 'WebSearch', 10, 'a1');
  const b = calls(home, 'WebSearch', 10, 'a2');
  t.assert('agents: counted apart', b.length === 0, JSON.stringify(b));
  calls(home, 'WebSearch', 14);
  run(home, prompt);
  const main = calls(home, 'WebSearch', 14);
  t.assert('main: new prompt resets the count', main.length === 0, JSON.stringify(main));
}

// Config: lower limit, and 0 turns a kind off. Other tools are ignored.
{
  const home = h.makeTempHome('search-budget-');
  h.writeHookConfig(home, { searchBudget: { web: 3, code: 0 } });
  run(home, prompt);
  t.assert('config: web limit 3', JSON.stringify(calls(home, 'WebSearch', 4).map((s) => s[0])) === '[3]');
  t.assert('config: code 0 is off', calls(home, 'Grep', 100).length === 0);
  t.assert('other tools: ignored', calls(home, 'Read', 50).length === 0);
}

// Garbage in: fails open.
{
  const home = h.makeTempHome('search-budget-');
  const r = h.runHook('search-budget', 'not json', { home });
  t.assert('bad payload: exit 0, silent', r.exit === 0 && r.stdout.trim() === '', r.stdout + r.stderr);
}

t.report();
