#!/usr/bin/env node
'use strict';

// Block recursive searches that start too high: `/`, a drive root, your home
// folder (or a folder above it), ~/.claude, or ~/.claude/projects (every saved
// session transcript). Such a walk takes minutes and floods the context.
//   - grep/ugrep -r, rg, ag, ack, fd, find, ls -R, tree in Bash
//   - Get-ChildItem/gci/ls/dir -Recurse (or -Depth) in PowerShell
//   - dir /s, findstr /s under `cmd /c`
//   - `bash -c "..."`, `pwsh -c "..."`, and a `cd <dir> &&` before the search
//   - the Grep tool, and the Glob tool with `**`
// No path means the current folder, so `grep -r foo` run in ~ counts as ~.
// A depth cap at or under maxDepth passes (find -maxdepth 2, rg --max-depth 2).
// Idea from charliie-dev/kura (code-search-root-gate).
//
// Bundle searchGuard (on by default). Options in ~/.claude/hook-config.json:
//   "searchGuard": {
//     "allow": ["~/.claude"],          paths that may be searched anyway
//     "roots": ["D:/", "~/Library"],   more paths to treat as too broad
//     "maxDepth": 2                    deepest depth cap that passes
//   }
//
// Not covered: paths in other variables, eval, scripts (os.walk), xargs.
// Fails open (allow) on malformed payload.

const os = require('os');
const io = require('./lib/hook-io');

const HOME_RAW = os.homedir().replace(/\\/g, '/');
const HOME = norm(HOME_RAW, '/');
const config = io.hookConfig('searchGuard');
const MAX_DEPTH = Number.isInteger(config.maxDepth) && config.maxDepth >= 0 ? config.maxDepth : 2;
const ALLOW = new Set(strings(config.allow).map((p) => norm(p, HOME)));
const ROOTS = new Set([...ancestors(HOME), HOME, `${HOME}/.claude`, `${HOME}/.claude/projects`, ...configDirRoots(), ...strings(config.roots).map((p) => norm(p, HOME))]);

function strings(value) {
  return [].concat(value || []).filter((v) => typeof v === 'string' && v);
}

// /home/ali -> /, /home ; c:/users/ali -> c:/, c:/users
function ancestors(p) {
  const out = [];
  const m = p.match(/^([a-z]:)?(\/.*)$/);
  const parts = m[2].split('/').filter(Boolean);
  for (let k = 0; k < parts.length; k++) out.push((m[1] || '') + '/' + parts.slice(0, k).join('/'));
  return out;
}

function configDirRoots() {
  const dir = process.env.CLAUDE_CONFIG_DIR;
  return dir ? [norm(dir, HOME), norm(dir, HOME) + '/projects'] : [];
}

// Expand ~ and home variables, resolve against cwd, cut a glob to the folder
// before it, map MSYS /c/ and WSL /mnt/c/ to c:/, lowercase.
function norm(raw, cwd) {
  let s = String(raw).replace(/\\/g, '/');
  s = s.replace(/^(~|\$HOME|\$\{HOME\}|\$env:HOME|\$env:USERPROFILE|%USERPROFILE%|\$USERPROFILE)(?=\/|$)/i, HOME_RAW);
  const glob = s.search(/[*?]/);
  if (glob !== -1) s = s.slice(0, s.lastIndexOf('/', glob) + 1) || '.';
  s = s.replace(/^\/mnt\/([a-z])(?=\/|$)/i, '$1:').replace(/^\/([a-z])(?=\/|$)/i, '$1:');
  if (!s.startsWith('/') && !/^[a-z]:/i.test(s)) s = `${cwd}/${s}`;
  const m = s.match(/^([a-z]:)?(.*)$/i);
  const out = [];
  for (const seg of m[2].split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') out.pop();
    else out.push(seg);
  }
  return ((m[1] || '') + '/' + out.join('/')).toLowerCase();
}

function isTooBroad(p) {
  if (ALLOW.has(p)) return false;
  return ROOTS.has(p) || /^[a-z]:\/(users)?$/.test(p);
}

function describe(p) {
  const [configDir, configProjects] = configDirRoots();
  if (p === HOME) return 'your whole home folder';
  if (p === `${HOME}/.claude/projects` || p === configProjects) return 'every saved session transcript';
  if (p === `${HOME}/.claude` || p === configDir) return 'all of ~/.claude, session transcripts included';
  if (p === '/' || /^[a-z]:\/$/.test(p)) return 'the whole disk';
  if (ancestors(HOME).includes(p) || /^[a-z]:\/users$/.test(p)) return 'every home folder';
  return 'a folder listed in searchGuard.roots';
}

async function main() {
  const payload = await io.readPayload();
  const tool = payload.tool_name;
  const input = payload.tool_input || {};
  const cwd = norm(payload.cwd || process.cwd(), '/');
  let hit = null;
  if (tool === 'Grep') hit = checkPath(input.path || '.', cwd, null, 'the Grep tool', null, input.path || payload.cwd);
  else if (tool === 'Glob') hit = checkGlob(input, cwd);
  else if (tool === 'Bash' || tool === 'PowerShell') hit = checkScript(String(input.command || ''), { cwd, shell: tool === 'PowerShell' ? 'pwsh' : 'bash' });
  if (!hit) return io.allow();
  const hint = { unix: `find -maxdepth ${MAX_DEPTH}, rg --max-depth ${MAX_DEPTH}`, gci: MAX_DEPTH > 0 ? `-Depth ${MAX_DEPTH - 1}` : null }[hit.cap];
  const cap = hint ? `, or cap the depth (${hint})` : '';
  io.block(`Blocked: ${hit.label} searches '${hit.raw}' recursively, which walks ${describe(hit.path)}. It can take minutes and flood the context. Search the project or a named subfolder${cap}. If this search is really needed, ask the user.`);
}

// shown: what the block message names; defaults to the path as written.
function checkPath(raw, cwd, depth, label, cap = null, shown = raw) {
  const p = norm(raw, cwd);
  if (!isTooBroad(p)) return null;
  if (depth !== null && depth <= MAX_DEPTH) return null;
  return { raw: shown, path: p, label, cap };
}

// Only a pattern with ** recurses; the part before the first wildcard is the root.
function checkGlob(input, cwd) {
  const pattern = String(input.pattern || '');
  if (!pattern.includes('**')) return null;
  const base = input.path ? norm(input.path, cwd) : cwd;
  return checkPath(pattern, base, null, 'the Glob tool', null, input.path ? `${input.path}/${pattern}` : pattern);
}

// Split into statements on ; && || | & ( ) ` and newlines, outside quotes.
function lex(command) {
  const statements = [[]];
  let word = null;
  const push = () => {
    if (word !== null) statements[statements.length - 1].push(word);
    word = null;
  };
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (c === '"' || c === "'") {
      const end = command.indexOf(c, i + 1);
      const stop = end === -1 ? command.length : end;
      word = (word || '') + command.slice(i + 1, stop);
      i = stop;
    } else if (';&|()`\n\r'.includes(c)) {
      push();
      if (statements[statements.length - 1].length) statements.push([]);
    } else if (/\s/.test(c)) {
      push();
    } else {
      word = (word || '') + c;
    }
  }
  push();
  return statements.filter((s) => s.length);
}

// Words before the real command: sudo, env, timeout 10, if/then/do, {, !.
const PREFIX = /^(sudo|doas|command|builtin|time|timeout|nice|nohup|exec|env|if|then|else|elif|do|while|until|\{|!)$/;

function checkScript(command, state) {
  for (const tokens of lex(command)) {
    const hit = checkStatement(tokens, state);
    if (hit) return hit;
  }
  return null;
}

function programName(word) {
  return word.replace(/^.*[\\/]/, '').replace(/\.exe$/i, '').toLowerCase();
}

// Drop redirections: 2>/dev/null, > out.txt, 2>$null.
function dropRedirects(args) {
  const out = [];
  for (let k = 0; k < args.length; k++) {
    if (/^\d*[<>]+&?\d*$/.test(args[k])) k++;
    else if (!/^(\d|\*)?[<>]/.test(args[k])) out.push(args[k]);
  }
  return out;
}

function checkStatement(tokens, state) {
  let i = 0;
  while (i < tokens.length && (PREFIX.test(tokens[i]) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[i]) || (i > 0 && /^(-|\d+[smhd]?$)/.test(tokens[i])))) i++;
  if (i >= tokens.length) return null;
  const cmd = programName(tokens[i]);
  const args = dropRedirects(tokens.slice(i + 1));
  const label = tokens[i];

  if (/^(cd|chdir|pushd|set-location|sl)$/.test(cmd)) {
    const target = args.find((a) => !a.startsWith('-'));
    if (target) state.cwd = norm(target, state.cwd);
    else if (cmd === 'cd' && state.shell === 'bash' && !args.length) state.cwd = HOME;
    return null;
  }
  if (/^(bash|sh|zsh|dash|ksh)$/.test(cmd)) {
    const k = args.findIndex((a) => /^-[a-z]*c[a-z]*$/.test(a));
    return k !== -1 && args[k + 1] ? checkScript(args[k + 1], { ...state, shell: 'bash' }) : null;
  }
  if (cmd === 'pwsh' || cmd === 'powershell') {
    const k = args.findIndex((a) => /^-(c|command)$/i.test(a));
    return k !== -1 ? checkScript(args.slice(k + 1).join(' '), { ...state, shell: 'pwsh' }) : null;
  }
  if (cmd === 'cmd') {
    const k = args.findIndex((a) => /^\/\/?[ck]$/i.test(a));
    return k !== -1 ? checkScript(args.slice(k + 1).join(' '), { ...state, shell: 'cmd' }) : null;
  }

  const search = parse(cmd, args, state.shell);
  if (!search) return null;
  if (!search.paths.length) return checkPath('.', state.cwd, search.depth, label, search.cap, `. (${state.cwd})`);
  for (const raw of search.paths) {
    const hit = checkPath(raw, state.cwd, search.depth, label, search.cap);
    if (hit) return hit;
  }
  return null;
}

function parse(cmd, args, shell) {
  if (shell === 'pwsh' && /^(get-childitem|gci|ls|dir)$/.test(cmd)) return parseChildItem(args);
  if (shell === 'cmd' && (cmd === 'dir' || cmd === 'findstr')) return parseCmdSearch(cmd, args);
  if (/^(grep|egrep|fgrep|ggrep|ugrep)$/.test(cmd)) return parseGrep(args);
  if (cmd === 'rg') return parseRg(args);
  if (cmd === 'ag' || cmd === 'ack' || cmd === 'pt') return parseAg(args);
  if (cmd === 'fd' || cmd === 'fdfind') return parseFd(args);
  if (cmd === 'find') return parseFind(args);
  if (cmd === 'ls' || cmd === 'dir') return parseLs(args);
  if (cmd === 'tree') return parseTree(args, shell);
  return null;
}

// Generic option walk. shortValues: letters that take a value; longValues:
// long names that take a value. onFlag(name, value) sees every option.
function walk(args, shortValues, longValues, onFlag) {
  const pos = [];
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (a === '--') {
      pos.push(...args.slice(k + 1));
      break;
    }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      const name = a.slice(2, eq === -1 ? undefined : eq);
      let value = eq === -1 ? null : a.slice(eq + 1);
      if (value === null && longValues.has(name)) value = args[++k];
      if (onFlag(name, value) === 'stop') break;
      continue;
    }
    if (/^-\d+$/.test(a)) continue;
    if (a.startsWith('-') && a.length > 1) {
      for (let j = 1; j < a.length; j++) {
        if (!shortValues.includes(a[j])) {
          onFlag(a[j], null);
          continue;
        }
        const value = j < a.length - 1 ? a.slice(j + 1) : args[++k];
        if (onFlag(a[j], value) === 'stop') return pos;
        break;
      }
      continue;
    }
    pos.push(a);
  }
  return pos;
}

function depthOf(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

function parseGrep(args) {
  let recursive = false;
  let patternGiven = false;
  const pos = walk(args, 'efmABCdDX', new Set(['regexp', 'file', 'max-count', 'after-context', 'before-context', 'context', 'directories', 'devices', 'include', 'exclude', 'exclude-dir', 'exclude-from', 'label', 'binary-files']), (f, v) => {
    if (f === 'r' || f === 'R' || f === 'recursive' || f === 'dereference-recursive') recursive = true;
    if ((f === 'd' || f === 'directories') && v === 'recurse') recursive = true;
    if (f === 'e' || f === 'f' || f === 'regexp' || f === 'file') patternGiven = true;
  });
  if (!recursive) return null;
  return { paths: patternGiven ? pos : pos.slice(1), depth: null };
}

function parseRg(args) {
  let patternGiven = false;
  let depth = null;
  const pos = walk(args, 'efgtTmABCjMdEr', new Set(['regexp', 'file', 'glob', 'iglob', 'type', 'type-not', 'type-add', 'type-clear', 'max-count', 'after-context', 'before-context', 'context', 'threads', 'max-columns', 'max-depth', 'maxdepth', 'encoding', 'replace', 'sort', 'sortr', 'pre', 'pre-glob', 'ignore-file', 'max-filesize', 'path-separator', 'colors', 'color', 'context-separator', 'field-match-separator', 'field-context-separator', 'engine']), (f, v) => {
    if (f === 'e' || f === 'f' || f === 'regexp' || f === 'file' || f === 'files' || f === 'type-list') patternGiven = true;
    if (f === 'd' || f === 'max-depth' || f === 'maxdepth') depth = depthOf(v);
  });
  return { paths: patternGiven ? pos : pos.slice(1), depth, cap: 'unix' };
}

function parseAg(args) {
  let recursive = true;
  let patternGiven = false;
  let depth = null;
  const pos = walk(args, 'ABCGgmp', new Set(['depth', 'file-search-regex', 'ignore', 'ignore-dir', 'max-count', 'context', 'after', 'before', 'path-to-ignore', 'pager', 'workers', 'type', 'match']), (f, v) => {
    if (f === 'n' || f === 'norecurse' || f === 'no-recurse') recursive = false;
    if (f === 'g' || f === 'f' || f === 'match') patternGiven = true;
    if (f === 'depth') depth = depthOf(v);
  });
  if (!recursive) return null;
  return { paths: patternGiven ? pos : pos.slice(1), depth, cap: 'unix' };
}

function parseFd(args) {
  let depth = null;
  const extra = [];
  const pos = walk(args, 'dteEcjSoxX', new Set(['max-depth', 'min-depth', 'exact-depth', 'type', 'extension', 'exclude', 'color', 'threads', 'size', 'owner', 'changed-within', 'changed-before', 'ignore-file', 'max-results', 'batch-size', 'base-directory', 'search-path', 'path-separator', 'format', 'and', 'exec', 'exec-batch']), (f, v) => {
    if (f === 'd' || f === 'max-depth' || f === 'exact-depth') depth = depthOf(v);
    if (f === 'search-path' || f === 'base-directory') extra.push(v);
    if (f === 'x' || f === 'X' || f === 'exec' || f === 'exec-batch') return 'stop';
  });
  return { paths: [...pos.slice(1), ...extra.filter(Boolean)], depth, cap: 'unix' };
}

function parseFind(args) {
  let k = 0;
  while (k < args.length && /^-([HLP]|O\d|D)$/.test(args[k])) k += args[k] === '-D' ? 2 : 1;
  const paths = [];
  while (k < args.length && !/^[-(!]/.test(args[k])) paths.push(args[k++]);
  const d = args.indexOf('-maxdepth');
  return { paths, depth: d === -1 ? null : depthOf(args[d + 1]), cap: 'unix' };
}

function parseLs(args) {
  let recursive = false;
  const pos = walk(args, 'IwT', new Set(['ignore', 'width', 'tabsize', 'hide', 'format', 'sort', 'time', 'color', 'block-size', 'quoting-style', 'indicator-style', 'time-style']), (f) => {
    if (f === 'R' || f === 'recursive') recursive = true;
  });
  return recursive ? { paths: pos, depth: null } : null;
}

function parseTree(args, shell) {
  let depth = null;
  const rest = shell === 'bash' ? args : args.filter((a) => !/^\/[a-z]$/i.test(a));
  const pos = walk(rest, 'LPIoH', new Set(['filelimit', 'timefmt', 'charset', 'sort']), (f, v) => {
    if (f === 'L') depth = depthOf(v);
  });
  return { paths: pos, depth, cap: 'unix' };
}

// PowerShell Get-ChildItem: -Recurse (any prefix down to -r) or -Depth N.
function parseChildItem(args) {
  let recursive = false;
  let depth = null;
  const paths = [];
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (/^-r(e(c(u(r(s(e)?)?)?)?)?)?(:\$true)?$/i.test(a)) recursive = true;
    else if (/^-depth$/i.test(a)) {
      recursive = true;
      depth = depthOf(args[++k]);
    } else if (/^-(path|literalpath|lp|pspath)$/i.test(a)) paths.push(...String(args[++k] || '').split(','));
    else if (/^-(filter|include|exclude|attributes)$/i.test(a)) k++;
    else if (!a.startsWith('-') && !paths.length) paths.push(...a.split(','));
  }
  // Depth N in PowerShell counts levels below the start, like find -maxdepth N+1.
  return recursive ? { paths: paths.filter(Boolean), depth: depth === null ? null : depth + 1, cap: 'gci' } : null;
}

// cmd: dir /s <path>, findstr /s <pattern> <files>.
function parseCmdSearch(cmd, args) {
  if (!args.some((a) => /^\/s$/i.test(a))) return null;
  const pos = args.filter((a) => !/^\/[a-z]+(:.*)?$/i.test(a));
  const literal = args.some((a) => /^\/c:/i.test(a));
  return { paths: cmd === 'findstr' && !literal ? pos.slice(1) : pos, depth: null };
}

main().catch(() => io.allow());
