'use strict';

// Fixtures for search-root-guard: pipe a tool payload through the hook and
// check the exit code (0 = allow, 2 = block).
// Run with `node hooks/search-root-guard.test.js`.

const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const HOOK = path.join(__dirname, 'search-root-guard.js');
let pass = 0;
let fail = 0;

// A temp HOME, so the real ~/.claude/hook-config.json never changes a result.
function tempHome(config) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'search-guard-'));
  if (config) {
    fs.mkdirSync(path.join(home, '.claude'));
    fs.writeFileSync(path.join(home, '.claude', 'hook-config.json'), JSON.stringify(config));
  }
  return home;
}
const HOME = tempHome();
const PROJECT = fs.mkdtempSync(path.join(os.tmpdir(), 'search-guard-project-'));

function run(payload, home = HOME) {
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  delete env.CLAUDE_CONFIG_DIR;
  const r = spawnSync('node', [HOOK], { input: typeof payload === 'string' ? payload : JSON.stringify(payload), encoding: 'utf8', env });
  return { status: r.status, stderr: r.stderr };
}
function runCmd(command, { tool = 'Bash', cwd = PROJECT, home = HOME } = {}) {
  return run({ tool_name: tool, tool_input: { command }, cwd }, home).status;
}
function check(name, cond, detail) {
  console.log(`${cond ? 'PASS' : 'FAIL'}: ${name}${!cond && detail ? ' — ' + detail : ''}`);
  if (cond) pass++;
  else fail++;
}

const BLOCK = 2;
const ALLOW = 0;

const bash = [
  ['grep -r foo /', BLOCK],
  ['grep -rn foo ~', BLOCK],
  ['grep -R foo $HOME', BLOCK],
  ['grep --recursive foo ${HOME}/', BLOCK],
  ['grep -d recurse foo ~', BLOCK],
  ['grep -r foo ~/.claude', BLOCK],
  ['grep -r foo ~/.claude/projects/', BLOCK],
  ['grep -r foo ~/*', BLOCK],
  ['command grep -r foo ~', BLOCK],
  ['/usr/bin/grep -r foo ~', BLOCK],
  ['npm test && grep -r foo ~', BLOCK],
  ['grep -r foo ~ 2>/dev/null | head', BLOCK],
  ['if grep -rq foo ~; then echo y; fi', BLOCK],
  ['timeout 10 grep -r foo ~', BLOCK],
  ['rg foo ~', BLOCK],
  ['rg -i "a b" /', BLOCK],
  ['rg --files ~', BLOCK],
  ['rg -g "*.md" foo ~', BLOCK],
  ['rg --max-depth 4 foo ~', BLOCK],
  ['ag foo ~', BLOCK],
  ['ack foo ~', BLOCK],
  ['fd foo ~', BLOCK],
  ['fd . /', BLOCK],
  ['fdfind -e md . ~', BLOCK],
  ['fd foo --search-path ~', BLOCK],
  ['find / -name x', BLOCK],
  ['find ~ -name "*.jsonl"', BLOCK],
  ['find -L ~ -type f', BLOCK],
  ['sudo find / -name x', BLOCK],
  ['find ~ -maxdepth 5 -name x', BLOCK],
  ['ls -R ~', BLOCK],
  ['ls -laR /', BLOCK],
  ['tree ~', BLOCK],
  ['cd ~ && grep -r foo .', BLOCK],
  ['cd ~; rg foo', BLOCK],
  ['cd && rg foo', BLOCK],
  ['cd / ; find . -name x', BLOCK],
  ['bash -c "grep -r foo ~"', BLOCK],
  ["sh -lc 'cd ~ && rg foo'", BLOCK],
  ['rg foo C:\\', BLOCK],
  ['find /c/ -name x', BLOCK],
  ['find /mnt/d -name x', BLOCK],
  ['rg foo C:/Users', BLOCK],
  ['cmd /c dir /s C:\\', BLOCK],
  ['cmd //c "findstr /s /i foo C:\\*.txt"', BLOCK],
  ['grep -r foo .', ALLOW],
  ['grep -r foo src', ALLOW],
  ['grep foo ~/notes.txt', ALLOW],
  ['grep foo ~/*', ALLOW],
  ['grep -r -e / src', ALLOW],
  ['grep -rn "~" src', ALLOW],
  ['rg foo', ALLOW],
  ['rg foo ~/code/repo', ALLOW],
  ['rg "~" src', ALLOW],
  ['rg --max-depth 2 foo ~', ALLOW],
  ['ag -n foo ~', ALLOW],
  ['fd -d 1 . ~', ALLOW],
  ['find . -name x', ALLOW],
  ['find ~ -maxdepth 1 -name .bashrc', ALLOW],
  ['find / -maxdepth 2 -name x', ALLOW],
  ['find . -name x | xargs grep -r foo', ALLOW],
  ['ls -la ~', ALLOW],
  ['ls -r ~', ALLOW],
  ['tree -L 2 ~', ALLOW],
  ['git grep foo', ALLOW],
  ['echo "grep -r foo ~"', ALLOW],
  ['cd ~/code/repo && grep -r foo .', ALLOW],
  ['grep -r foo ~/.claude/projects/-home-x', ALLOW],
  ['rg foo ~/.claude/hooks', ALLOW],
  ['cmd /c dir C:\\', ALLOW],
];
for (const [cmd, want] of bash) check(`${want === BLOCK ? 'block' : 'allow'}: ${cmd}`, runCmd(cmd) === want);

const pwsh = [
  ['Get-ChildItem -Recurse ~', BLOCK],
  ['gci -r C:\\ -Filter *.log', BLOCK],
  ['ls -Recurse $env:USERPROFILE', BLOCK],
  ['Get-ChildItem -Path $HOME -Recurse -Include *.md', BLOCK],
  ['dir -rec ~', BLOCK],
  ['Get-ChildItem ~ -Depth 5', BLOCK],
  ['Set-Location ~; Get-ChildItem -Recurse', BLOCK],
  ['Get-ChildItem ~', ALLOW],
  ['Get-ChildItem ~ -Depth 1', ALLOW],
  ['Get-ChildItem -Recurse src', ALLOW],
];
for (const [cmd, want] of pwsh) check(`PowerShell ${want === BLOCK ? 'block' : 'allow'}: ${cmd}`, runCmd(cmd, { tool: 'PowerShell' }) === want);

// The current folder counts when no path is given.
check('grep -r in home with no path blocks', runCmd('grep -r foo', { cwd: HOME }) === BLOCK);
check('rg in / with no path blocks', runCmd('rg foo', { cwd: '/' }) === BLOCK);
check('find in home with no path blocks', runCmd('find -name x', { cwd: HOME }) === BLOCK);

// Grep and Glob tools.
const tool = (name, input, cwd = PROJECT, home = HOME) => run({ tool_name: name, tool_input: input, cwd }, home).status;
check('Grep tool on / blocks', tool('Grep', { pattern: 'x', path: '/' }) === BLOCK);
check('Grep tool on home blocks', tool('Grep', { pattern: 'x', path: HOME }) === BLOCK);
check('Grep tool with no path in home blocks', tool('Grep', { pattern: 'x' }, HOME) === BLOCK);
check('Grep tool on a subfolder allows', tool('Grep', { pattern: 'x', path: 'src' }) === ALLOW);
check('Glob ** on home blocks', tool('Glob', { pattern: '**/*.md', path: HOME }) === BLOCK);
check('Glob absolute ** pattern in transcripts blocks', tool('Glob', { pattern: `${HOME}/.claude/projects/**/*.jsonl` }) === BLOCK);
check('Glob ** in / with no path blocks', tool('Glob', { pattern: '**/*' }, '/') === BLOCK);
check('Glob without ** on home allows', tool('Glob', { pattern: '*.md', path: HOME }) === ALLOW);
check('Glob ** under a subfolder of home allows', tool('Glob', { pattern: 'src/**/*.ts', path: HOME }) === ALLOW);

// Other tools and bad input.
check('Read tool allows', tool('Read', { file_path: '/' }) === ALLOW);
check('malformed stdin allows', run('{not json').status === ALLOW);
check('empty payload allows', run('{}').status === ALLOW);

// The message names the command and the path, and says to ask the user.
const msg = run({ tool_name: 'Bash', tool_input: { command: 'rg foo ~' }, cwd: PROJECT }).stderr;
check('message names the search and the path', /rg searches '~'/.test(msg) && /whole home folder/.test(msg), msg);
check('message says to ask the user', /ask the user/.test(msg), msg);

// searchGuard options in hook-config.json.
const allowHome = tempHome({ searchGuard: { allow: ['~'] } });
check('allow ~ lets rg run in home', runCmd('rg foo ~', { home: allowHome }) === ALLOW);
check('allow ~ still blocks /', runCmd('rg foo /', { home: allowHome }) === BLOCK);
const allowClaude = tempHome({ searchGuard: { allow: '~/.claude' } });
check('allow as a single string works', runCmd('rg foo ~/.claude', { home: allowClaude }) === ALLOW);
check('allow ~/.claude still blocks ~', runCmd('rg foo ~', { home: allowClaude }) === BLOCK);
const roots = tempHome({ searchGuard: { roots: ['/data', 'D:\\'] } });
check('extra root blocks', runCmd('grep -r foo /data', { home: roots }) === BLOCK);
check('extra root allows its subfolders', runCmd('grep -r foo /data/app', { home: roots }) === ALLOW);
const depth = tempHome({ searchGuard: { maxDepth: 4 } });
check('maxDepth 4 lets find -maxdepth 4 run', runCmd('find ~ -maxdepth 4 -name x', { home: depth }) === ALLOW);
check('maxDepth 4 still blocks -maxdepth 5', runCmd('find ~ -maxdepth 5 -name x', { home: depth }) === BLOCK);
const zero = tempHome({ searchGuard: { maxDepth: 0 } });
check('maxDepth 0 blocks find -maxdepth 1', runCmd('find ~ -maxdepth 1 -name x', { home: zero }) === BLOCK);
const bad = tempHome({ searchGuard: { allow: [3, null], roots: [{}], maxDepth: 'x' } });
check('bad option values are ignored', runCmd('rg foo ~', { home: bad }) === BLOCK && runCmd('rg --max-depth 2 foo ~', { home: bad }) === ALLOW);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
