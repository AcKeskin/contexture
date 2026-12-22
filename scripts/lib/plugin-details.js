'use strict';

// Parse the text of `claude plugin details <name>` (Claude Code 2.1.353):
//   "Always-on:   ~7,941 tok" and the per-component rows "  name   ~130   ~5k".

function num(s) {
  const m = /^~?([\d,.]+)(k?)$/.exec(s);
  if (!m) return null;
  return Math.round(parseFloat(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1));
}

function parseDetails(text) {
  const total = /Always-on:\s*(~?[\d,.]+k?)\s*tok/.exec(text);
  const components = {};
  const start = text.indexOf('Per-component');
  if (start >= 0) {
    for (const line of text.slice(start).split(/\r?\n/).slice(1)) {
      const m = /^\s+([\w.:-]+)\s+(~?[\d,.]+k?)\s+(~?[\d,.]+k?)\s*$/.exec(line);
      if (m) components[m[1]] = num(m[2]);
    }
  }
  return { alwaysOn: total ? num(total[1]) : null, components };
}

// Skills with disable-model-invocation are not in the model's skill list,
// but `plugin details` still counts their descriptions as always-on.
function modelVisible({ alwaysOn, components }, userOnly) {
  const hidden = userOnly.reduce((sum, s) => sum + (components[s] || 0), 0);
  return alwaysOn == null ? null : alwaysOn - hidden;
}

module.exports = { parseDetails, modelVisible };
