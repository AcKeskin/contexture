#!/usr/bin/env node
'use strict';

// Low-disk guard (opt-in bundle diskGuard). When the project's disk has less
// than minFreeGb free, only commands that look, delete or clean run; anything
// else is blocked with the cache folders found on this machine, so a build or
// install doesn't fail half-written on a full disk.
//
// Threshold: "diskGuard": { "minFreeGb": 10 } in ~/.claude/hook-config.json.
// Idea from gabrieldonadel/fullstop (Apache-2.0) and
// KsiazeKochel/mac-agent-guards (MIT). Fails open.

const fs = require('fs');
const os = require('os');
const path = require('path');
const io = require('./lib/hook-io');

const DEFAULT_MIN_FREE_GB = 10;
const GB = 1024 ** 3;

// Programs that only look or delete. git, package managers and docker are
// judged by CLEANUP below instead.
const SAFE = new Set([
  'cd', 'pwd', 'echo', 'ls', 'dir', 'du', 'df', 'cat', 'head', 'tail', 'wc', 'sort', 'stat', 'find',
  'rm', 'rmdir', 'del', 'rd', 'erase', 'unlink', 'trash',
  'remove-item', 'get-childitem', 'get-psdrive', 'get-volume', 'get-item', 'measure-object', 'set-location',
  'sort-object', 'select-object', 'format-table', 'where-object',
]);
const CLEANUP = [
  /^git (worktree (remove|prune)|gc|clean|prune|status)\b/,
  /^(npm|pnpm|yarn|bun) cache (clean|prune|rm)\b/,
  /^pnpm store prune\b/,
  /^(pip|pip3) cache (purge|remove)\b/,
  /^docker (system|image|container|volume|builder) prune\b/,
  /^dotnet nuget locals \S+ --clear\b/,
  /^cargo cache\b/,
];

const CACHES = [
  '.npm/_cacache', '.cache', '.gradle/caches', '.nuget/packages', '.cargo/registry',
  'Library/Caches', 'AppData/Local/npm-cache', 'AppData/Local/Temp', '.claude/plugins/cache',
];

function minFreeBytes() {
  const gb = io.hookConfig('diskGuard').minFreeGb;
  return (typeof gb === 'number' && gb >= 0 ? gb : DEFAULT_MIN_FREE_GB) * GB;
}

function freeBytes(dir) {
  const s = fs.statfsSync(dir);
  return s.bavail * s.bsize;
}

function segments(command) {
  return command.split(/[;&|\r\n`()]+/).map((s) => s.trim()).filter(Boolean);
}

// Drops sudo/doas and VAR=value prefixes.
function stripPrefix(seg) {
  const words = seg.split(/\s+/);
  while (words.length && (/^(sudo|doas)$/.test(words[0]) || /^\w+=/.test(words[0]))) words.shift();
  return words.join(' ');
}

function isAllowed(seg) {
  const s = stripPrefix(seg);
  if (!s) return true;
  // PowerShell names are case-insensitive (remove-item = Remove-Item).
  const program = s.split(' ')[0].replace(/\.exe$/i, '').toLowerCase();
  return SAFE.has(program) || CLEANUP.some((re) => re.test(s));
}

function cacheList(home) {
  return CACHES.map((c) => path.join(home, c)).filter((p) => fs.existsSync(p));
}

async function main() {
  const payload = await io.readPayload();
  if (payload.tool_name !== 'Bash' && payload.tool_name !== 'PowerShell') return io.allow();
  const command = (payload.tool_input && payload.tool_input.command) || '';
  if (segments(command).every(isAllowed)) return io.allow();

  let free;
  try {
    free = freeBytes(io.projectRoot());
  } catch {
    return io.allow();
  }
  const min = minFreeBytes();
  if (free >= min) return io.allow();

  const caches = cacheList(os.homedir());
  io.block(
    `Blocked: ${(free / GB).toFixed(1)} GB free, under ${(min / GB).toFixed(0)} GB. ` +
      'Only look, delete and clean commands run until space is freed.' +
      (caches.length ? `\nCaches here: ${caches.join(', ')}` : '') +
      '\nThe user can change the limit under diskGuard.minFreeGb in ~/.claude/hook-config.json.'
  );
}

main().catch(() => io.allow());
