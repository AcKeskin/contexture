'use strict';

// Fixtures for broad-kill-blocker: pipe a Bash/PowerShell payload through the
// hook and check the exit code (0 = allow, 2 = block).
// Run with `node hooks/broad-kill-blocker.test.js`.

const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const HOOK = path.join(__dirname, 'broad-kill-blocker.js');
let pass = 0;
let fail = 0;

// A temp HOME, so the real ~/.claude/hook-config.json never changes a result.
function tempHome(config) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kill-guard-'));
  if (config) {
    fs.mkdirSync(path.join(home, '.claude'));
    fs.writeFileSync(path.join(home, '.claude', 'hook-config.json'), JSON.stringify(config));
  }
  return home;
}
const HOME = tempHome();
function run(stdin, home = HOME) {
  return spawnSync('node', [HOOK], { input: stdin, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } }).status;
}
function runCmd(command, tool = 'Bash', home = HOME) {
  return run(JSON.stringify({ tool_name: tool, tool_input: { command } }), home);
}
function check(name, cond, detail) {
  console.log(`${cond ? 'PASS' : 'FAIL'}: ${name}${!cond && detail ? ' — ' + detail : ''}`);
  if (cond) pass++;
  else fail++;
}

const BLOCK = 2;
const ALLOW = 0;
const cases = [
  ['pkill node', BLOCK],
  ['pkill -9 node', BLOCK],
  ['pkill -f node', BLOCK],
  ['sudo killall python3', BLOCK],
  ['killall -9 Chrome', BLOCK],
  ['npm test; pkill bun', BLOCK],
  ['pkill -f /usr/bin/node', BLOCK],
  ['pkill -f ab', BLOCK],
  ['kill -9 -1', BLOCK],
  ['kill -- -1', BLOCK],
  ['kill -s KILL -1', BLOCK],
  ['taskkill /F /IM node.exe', BLOCK],
  ['taskkill /im python.exe /t', BLOCK],
  ['taskkill /F /IM *', BLOCK],
  ['pgrep node | xargs kill -9', BLOCK],
  ['pgrep -f "node server.js" | xargs kill', ALLOW],
  ['ps aux | grep node', ALLOW],
  ['npm test || pkill node', BLOCK],
  ['pkill -f "node server.js"', ALLOW],
  ['pkill -u ali myserver', ALLOW],
  ['pkill -u node myserver', ALLOW],
  ['killall my-dev-server', ALLOW],
  ['kill 12345', ALLOW],
  ['kill -9 12345', ALLOW],
  ['kill -1 12345', ALLOW],
  ['kill %1', ALLOW],
  ['taskkill /PID 4242 /F', ALLOW],
  ['taskkill /IM myapp.exe', ALLOW],
  ['echo pkill', ALLOW],
  ['npm run build', ALLOW],
];
for (const [cmd, expected] of cases) {
  const got = runCmd(cmd);
  check(`${expected === BLOCK ? 'block' : 'allow'}: ${cmd}`, got === expected, `exit ${got}`);
}

// PowerShell tool.
check('block: Stop-Process -Name node', runCmd('Stop-Process -Name node -Force', 'PowerShell') === BLOCK);
check('block: Stop-Process -Name chrome,code', runCmd('Stop-Process -Name chrome,code', 'PowerShell') === BLOCK);
check('block: Stop-Process -Name *', runCmd('Stop-Process -Name *', 'PowerShell') === BLOCK);
check('block: Get-Process node | Stop-Process', runCmd('Get-Process node | Stop-Process', 'PowerShell') === BLOCK);
check('block: Get-Process -Name py* | Stop-Process', runCmd('Get-Process -Name py* | Stop-Process -Force', 'PowerShell') === BLOCK);
check('allow: Get-Process -Id 4242 | Stop-Process', runCmd('Get-Process -Id 4242 | Stop-Process', 'PowerShell') === ALLOW);
check('allow: Stop-Process -Id 4242', runCmd('Stop-Process -Id 4242', 'PowerShell') === ALLOW);

// killGuard.allow in hook-config.json takes names off the generic list.
const allowHome = tempHome({ killGuard: { allow: ['Chrome', 'unity.exe'] } });
check('allow list: pkill chrome', runCmd('pkill chrome', 'Bash', allowHome) === ALLOW);
check('allow list: taskkill /IM Unity.exe', runCmd('taskkill /F /IM Unity.exe', 'Bash', allowHome) === ALLOW);
check('allow list: pkill node still blocked', runCmd('pkill node', 'Bash', allowHome) === BLOCK);
check('allow list: a wildcard still blocked', runCmd('taskkill /IM *', 'Bash', allowHome) === BLOCK);
check('a single name works too', runCmd('pkill chrome', 'Bash', tempHome({ killGuard: { allow: 'chrome' } })) === ALLOW);
check('bad allow entry is ignored', runCmd('pkill node', 'Bash', tempHome({ killGuard: { allow: [3, null] } })) === BLOCK);

// Fail-open contract.
check('non-shell tool allows', run(JSON.stringify({ tool_name: 'Write', tool_input: {} })) === ALLOW);
check('malformed payload allows', run('not json{') === ALLOW);
check('empty stdin allows', run('') === ALLOW);

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail === 0 ? 0 : 1);
