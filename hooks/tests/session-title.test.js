'use strict';

// Runner for session-title. Each case gets a temp home and a temp project.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const h = require('./harness');

const t = h.makeAsserter('session-title');

function project({ branch, plans } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'title-proj-'));
  if (branch) {
    const git = (...a) => spawnSync('git', ['-C', dir, ...a], { stdio: 'ignore' });
    git('init', '-q', '-b', branch);
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'x');
  }
  if (plans) {
    fs.mkdirSync(path.join(dir, '.claude', 'plans'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.claude', 'plans', 'INDEX.md'), plans);
  }
  return dir;
}

function run(home, dir, event, transcript = '') {
  const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_PROJECT_DIR: dir };
  const payload = { session_id: 's1', hook_event_name: event, source: 'startup', cwd: dir, transcript_path: transcript };
  const r = spawnSync('node', [path.join(h.HOOKS_DIR, 'session-title.js')], { input: JSON.stringify(payload), encoding: 'utf8', env });
  let title = null;
  try {
    title = JSON.parse(r.stdout).hookSpecificOutput.sessionTitle;
  } catch {
    // no output
  }
  return { exit: r.status, title };
}

{
  const home = h.makeTempHome('title-home-');
  const dir = project({ plans: '| slug | v | status |\n|---|---|---|\n| a | v1 | active |\n| b | v2 | active |\n' });
  t.assert('two active slugs, no git: project name alone', run(home, dir, 'SessionStart').title === path.basename(dir));
}

{
  const home = h.makeTempHome('title-home-');
  const dir = project({ branch: 'main', plans: '| a | v1 | active |\n| default | v3 | active |\n| old | v1 | archived |\n' });
  t.assert('default slug wins over another active one', run(home, dir, 'SessionStart').title === 'default · main');
}

{
  const home = h.makeTempHome('title-home-');
  const dir = project({ branch: 'feat/checkout', plans: '| checkout-flow | v1 | active |\n' });
  const r = run(home, dir, 'SessionStart');
  t.assert('startup: slug and branch', r.exit === 0 && r.title === 'checkout-flow · feat/checkout', r.title);
  t.assert('same name on a prompt: no retitle', run(home, dir, 'UserPromptSubmit').title === null);
  spawnSync('git', ['-C', dir, 'checkout', '-q', '-b', 'fix/tax'], { stdio: 'ignore' });
  const transcript = path.join(dir, 't.jsonl');
  fs.writeFileSync(transcript, JSON.stringify({ type: 'custom-title', customTitle: 'checkout-flow · feat/checkout' }) + '\n');
  t.assert('branch switch: retitled', run(home, dir, 'UserPromptSubmit', transcript).title === 'checkout-flow · fix/tax');
  spawnSync('git', ['-C', dir, 'checkout', '-q', '-b', 'fix/other'], { stdio: 'ignore' });
  fs.appendFileSync(transcript, JSON.stringify({ type: 'custom-title', customTitle: 'my own name' }) + '\n');
  t.assert('renamed by the user: left alone', run(home, dir, 'UserPromptSubmit', transcript).title === null);
}

{
  const home = h.makeTempHome('title-home-');
  h.writeHookConfig(home, { sessionTitle: { format: '[{branch}] {project}' } });
  const dir = project({ branch: 'main' });
  const r = run(home, dir, 'SessionStart');
  t.assert('format from hook-config, no slug -> project', r.title === `[main] ${path.basename(dir)}`, r.title);
}

{
  const home = h.makeTempHome('title-home-');
  t.assert('first prompt without a startup title: silent', run(home, project(), 'UserPromptSubmit').title === null);
}

t.report();
