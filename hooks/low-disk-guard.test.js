'use strict';

// low-disk-guard: pipe a payload through the hook with a fake HOME whose
// hook-config sets the limit (huge = disk counts as low, 0 = never low).
// Run with `node hooks/low-disk-guard.test.js`.

const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const HOOK = path.join(__dirname, 'low-disk-guard.js');

let pass = 0;
let fail = 0;

function fakeHome(minFreeGb) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'disk-guard-'));
  fs.mkdirSync(path.join(home, '.claude'));
  fs.mkdirSync(path.join(home, '.npm', '_cacache'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', 'hook-config.json'), JSON.stringify({ diskGuard: { minFreeGb } }));
  return home;
}

function run(home, tool, command) {
  return spawnSync('node', [HOOK], {
    input: JSON.stringify({ tool_name: tool, tool_input: { command } }),
    encoding: 'utf8',
    env: { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_PROJECT_DIR: os.tmpdir() },
  });
}

function check(name, r, want) {
  if (r.status === want) {
    pass++;
    console.log(`PASS: ${name}`);
  } else {
    fail++;
    console.log(`FAIL: ${name} (exit ${r.status}, want ${want}) ${r.stderr}`);
  }
}

const low = fakeHome(1e9);
const ok = fakeHome(0);

const cases = [
  ['npm install', 2],
  ['node build.js', 2],
  ['ls -la && npm test', 2],
  ['git commit -m x', 2],
  ['rm -rf node_modules', 0],
  ['du -sh ~/.cache | sort -h', 0],
  ['sudo rm -rf /tmp/x', 0],
  ['npm cache clean --force', 0],
  ['git worktree remove ../wt', 0],
  ['docker system prune -f', 0],
  ['df -h; ls', 0],
];
for (const [cmd, want] of cases) check(`low disk: ${cmd}`, run(low, 'Bash', cmd), want);

check('low disk, PowerShell build', run(low, 'PowerShell', 'dotnet build'), 2);
check('low disk, PowerShell Remove-Item', run(low, 'PowerShell', 'Remove-Item -Recurse bin'), 0);
check('low disk, PowerShell remove-item in lower case', run(low, 'PowerShell', 'remove-item -Recurse bin'), 0);
check('enough space: npm install', run(ok, 'Bash', 'npm install'), 0);
check('other tool', run(low, 'Write', ''), 0);

const msg = run(low, 'Bash', 'npm install').stderr;
check('message names a cache', { status: msg.includes(path.join('.npm', '_cacache')) ? 0 : 1 }, 0);

for (const h of [low, ok]) fs.rmSync(h, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
