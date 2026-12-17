'use strict';

// Runner for outgoing-text-check.
//   node hooks/tests/outgoing-text-check.test.js

const fs = require('fs');
const path = require('path');
const h = require('./harness');

const t = h.makeAsserter('outgoing-text-check');

function session(id, config) {
  const home = h.makeTempHome('outgoing-text-');
  if (config) h.writeHookConfig(home, config);
  const run = (command, cwd) => h.runHook('outgoing-text-check', JSON.stringify({ session_id: id, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd: cwd || home }), { home }).exit;
  return { run, home };
}

{
  const s = session('a');
  t.assert('plain commit passes', s.run('git commit -m "fix(cart): round tax per line"') === 0);
  t.assert('commit with a bracket placeholder is held', s.run('git commit -m "feat: add [Your feature here] support"') === 2);
  t.assert('same command again goes through', s.run('git commit -m "feat: add [Your feature here] support"') === 0);
  t.assert('git -c with a quoted value is still a commit', s.run('git -c user.name="Ali Can" commit -m "wip: [Insert ticket here]"') === 2);
  t.assert('a third time is held again (hold is per attempt)', s.run('git commit -m "feat: add [Your feature here] support"') === 2);
}

{
  const s = session('b');
  const heredoc = "git commit -m \"$(cat <<'EOF'\nfix: guard empty cart\n\nI hope this helps!\nEOF\n)\"";
  t.assert('heredoc commit with chatbot residue is held', s.run(heredoc) === 2);
  t.assert('gh pr create body with residue is held', s.run('gh pr create --title "Fix cart" --body "Let me know if you want changes"') === 2);
  t.assert('gh issue comment with a template token is held', s.run('gh issue comment 4 --body "See INSERT_URL_HERE"') === 2);
  t.assert('a Markdown link is not a placeholder', s.run('gh pr create --title "Docs" --body "See [Your account](https://x.io)"') === 0);
  t.assert('git log is not outgoing', s.run('git log --grep "I hope this helps"') === 0);
  t.assert('git commit with no message flag is not scanned', s.run('git commit --amend --no-edit') === 0);
  t.assert('gh pr view is not outgoing', s.run('gh pr view 3') === 0);
}

{
  const s = session('c');
  const dir = path.join(s.home, 'repo');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'body.md'), '## Summary\n- Release date: 2026-XX-XX\n');
  t.assert('gh api -F body=@file reads the file', s.run('gh api repos/o/r/pulls -f title="x" -F body=@body.md', dir) === 2);
  fs.writeFileSync(path.join(dir, 'msg.txt'), 'fix: tidy\n');
  t.assert('commit -F with a clean file passes', s.run('git commit -F msg.txt', dir) === 0);
  fs.writeFileSync(path.join(dir, 'notes.md'), 'Certainly! Here is what changed.\n');
  t.assert('gh release create --notes-file is read', s.run('gh release create v1 --notes-file notes.md', dir) === 2);
}

{
  const s = session('d', { outgoingText: { skip: ['residue'], extra: ['\\bDRAFT\\b'] } });
  t.assert('skipped kind passes', s.run('git commit -m "fix: x. I hope this helps"') === 0);
  t.assert('extra pattern holds', s.run('git commit -m "DRAFT fix: x"') === 2);
  t.assert('bad extra regex is ignored, not a crash', session('e', { outgoingText: { extra: ['('] } }).run('git commit -m "fix: x"') === 0);
}

{
  const s = session('f');
  t.assert('malformed payload passes', h.runHook('outgoing-text-check', 'not json', { home: s.home }).exit === 0);
}

t.report();
