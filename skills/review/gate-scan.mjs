#!/usr/bin/env node
// Gate scan: list the hunks of a diff that touch a gate (anything that would have
// made the change fail: a test, an assertion, a threshold, a timeout, a lint or
// type check, a CI job, a snapshot), tag the ones that loosen it, and list
// generated files the review should not read. Prints facts, never verdicts; the
// review reads each tagged hunk with one question.
//
//   node gate-scan.mjs --git <ref>        # diff <ref>...HEAD in the current repo
//   node gate-scan.mjs --file <diff>      # a saved unified diff (e.g. gh pr diff N)
//
// Output, one fact per line:
//   GATE_SUMMARY: listed=<hunks in gate paths> tagged=<tagged lines> generated=<files> agent=<agent config files>
//   TAG <tag> <path>:<line> | <the line, trimmed>
//   LISTED <path> +<added> -<removed>
//   AGENT <path> +<added> -<removed>
//   GENERATED <path>
//   ATTENTION <path> | <why>        files the project marks for a human (see below)
//
// --attention <file> (default .claude/review-attention.md when it exists) lists paths
// the project wants a human to look at whatever the findings, one per line:
//   - `snapshot.sh` — publishes the public plugin
//   - `hooks/**` — runs on every tool call
// With no file, DEFAULT_ATTENTION applies (migrations, schema, secrets, auth, money,
// infra); `--attention none` turns attention off.
// Exit 0 on success, 2 on bad usage or an unreadable diff.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const TEST_PATH = /(^|\/)(tests?|__tests__|testdata)\/|(^|\/)test_[^/]+\.(py|gd)$|_test\.(go|py|rs|gd|exs|rb)$|\.(test|spec)\.[cm]?[jt]sx?$|_spec\.rb$|Tests?\.(cs|java|kt|swift)$/;
const CI_PATH = /(^|\/)(\.github\/workflows\/|\.circleci\/|\.husky\/)|(^|\/)(\.gitlab-ci\.yml|azure-pipelines\.ya?ml|Jenkinsfile|\.pre-commit-config\.yaml)$/;
const CONFIG_PATH = /(^|\/)(\.eslintrc[^/]*|eslint\.config\.[^/]+|tsconfig[^/]*\.json|pyproject\.toml|setup\.cfg|\.flake8|ruff\.toml|pytest\.ini|tox\.ini|jest\.config\.[^/]+|vitest\.config\.[^/]+|\.clang-tidy|\.editorconfig|codecov\.ya?ml|\.globalconfig|[^/]*\.ruleset|Directory\.Build\.props|\.golangci\.ya?ml|clippy\.toml|\.coveragerc)$/;
const SNAPSHOT_PATH = /(^|\/)__snapshots__\/|\.snap$|\.golden$|(^|\/)testdata\//;
// Files an agent loads as instructions, permissions or tools: a diff here can
// steer every later session, so it is attack surface (agent-* tags below).
const AGENT_PATH = /(^|\/)(SKILL\.md|CLAUDE(\.local)?\.md|AGENTS\.md|GEMINI\.md|\.mcp\.json|mcp\.json|copilot-instructions\.md|\.cursorrules|\.windsurfrules)$|(^|\/)\.claude\/|(^|\/)\.claude-plugin\/|(^|\/)\.cursor\/(rules|mcp)|(^|\/)\.github\/instructions\/|(^|\/)hooks\/hooks\.json$/;
const GENERATED_PATH = /\.pb\.(go|cc|h|swift|rb|php)$|_pb2(_grpc)?\.py$|\.generated\.[^/]+$|\.g\.(cs|dart)$|\.Designer\.cs$|(^|\/)__generated__\/|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|Pipfile\.lock|composer\.lock|Gemfile\.lock|go\.sum|packages\.lock\.json)$|\.min\.(js|css)$|(^|\/)(dist|build)\/|\.import$|\.uid$|\.meta$/;

// Added-line patterns. Each is [tag, regex, where]: where = 'any' | 'test' | 'product' | 'gate'.
const ADDED = [
  ['test-skipped', /\b(it|test|describe|context)\.(skip|only|todo)\s*\(|\b(xit|xdescribe|xtest|fit|fdescribe)\s*\(|@pytest\.mark\.(skip|xfail)|@unittest\.skip|\[Ignore\b|\[Fact\s*\(\s*Skip\s*=|\[Theory\s*\(\s*Skip\s*=|#\[ignore\]|\bt\.Skip\(|@Disabled\b|\bpending\s*\(|\bXCTSkip\b/, 'any'],
  ['suppression', /eslint-disable|@ts-(ignore|expect-error|nocheck)|#\s*type:\s*ignore|#\s*noqa|#\s*pylint:\s*disable|#\s*pyright:\s*ignore|#pragma\s+warning\s+disable|\[SuppressMessage|\bNOLINT|#!?\[allow\(|\/\/\s*nolint|rubocop:disable|@SuppressWarnings|@warning_ignore|\/\/\s*@ts-|#\s*mypy:\s*ignore/, 'any'],
  ['gate-bypass', /continue-on-error:\s*true|allow_failure:\s*true|--no-verify\b|\|\|\s*true\s*$|\bset\s+\+e\b|\bexit\s+0\s*$/, 'gate'],
  ['placeholder', /\bNotImplementedError\b|\btodo!\s*\(|\bunimplemented!\s*\(|NotImplementedException|throw\s+new\s+Error\(\s*['"`]not implemented|\bpass\s*#\s*TODO/i, 'product'],
  ['env-sniff', /process\.env\.(CI|NODE_ENV|JEST_WORKER_ID|VITEST)\b|NODE_ENV\s*[!=]==?\s*['"]test['"]|PYTEST_CURRENT_TEST|\bGITHUB_ACTIONS\b|environ(\.get)?\s*[([]\s*['"]CI['"]|GetEnvironmentVariable\(\s*"CI"\s*\)/, 'product'],
  // An async assertion nobody awaits or returns: the test ends before it runs. From Urbelis/prune-tests (read 2026-12-08).
  ['unawaited-assertion', /^\s*expect\s*\(.*\)\s*\.(resolves|rejects)\b|^\s*expect\.poll\s*\(|^\s*expect\s*\(\s*page\b|^\s*assert\.(rejects|doesNotReject)\s*\(/, 'test'],
  // A fixed sleep in a test: slow when it is long enough, flaky when it is not.
  ['fixed-wait', /\bwaitForTimeout\s*\(|\bcy\.wait\s*\(\s*\d|\b(time|asyncio)\.sleep\s*\(|\bThread\.sleep\s*\(|\bTask\.Delay\s*\(|\bthread::sleep\s*\(|new\s+Promise\s*\(\s*\(?\s*\w+\s*\)?\s*=>\s*setTimeout\s*\(|\bawait\s+(sleep|delay|wait)\s*\(\s*\d|\bcreate_timer\s*\(/, 'test'],
  ['swallowed-error', /catch\s*(\([^)]*\))?\s*\{\s*\}|\.catch\(\s*\(\s*\w*\s*\)\s*=>\s*(\{\s*\}|null|undefined)\s*\)|except(\s+[\w.]+(\s+as\s+\w+)?)?\s*:\s*pass\b/, 'any'],
];
// Added lines in agent config: [tag, regex, optional path filter].
// Adapted from vibe-shield's audit-skills checks.
const AGENT_ADDED = [
  ['agent-hidden-text', /[\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]|\uDB40[\uDC00-\uDC7F]/],
  ['agent-broad-permission', /\b(Bash|Write|Edit|WebFetch)\(\s*\*\s*\)|allowed-tools:\s*["']?\*|"allowedTools"\s*:\s*\[\s*"\*"|autoApprove|dangerously-?skip-?permissions|bypassPermissions|"\*"\s*:\s*"\*"/i],
  ['agent-unpinned-install', /\bnpx\s+(-y|--yes)\s+(@?[\w./-]+)(?![\w./-]*@\d)(\s|"|'|$)|\buvx\s+[\w.-]+(?!==)(\s|"|'|$)|\b(curl|wget)\b[^|\n]*\|\s*(ba|z)?sh\b/],
  // A remote MCP server: its tools can change under you. Only in MCP config.
  ['agent-unpinned-install', /"(url|serverUrl)"\s*:\s*"https?:/, /mcp[^/]*\.json$/i],
  ['agent-secret-read', /\b(cat|read|open|print|send|upload|copy|include)\b[^\n]{0,40}(~\/\.ssh|id_rsa|id_ed25519|\.aws\/credentials|\.npmrc|\.netrc|keychain|\.env\b)/i],
  ['agent-exfil', /\b(curl|wget|nc|Invoke-WebRequest)\b[^\n]*(\$\{?[A-Z_]*(TOKEN|KEY|SECRET|PASS)[A-Z_]*|@\.env\b|\benv\b\s*\||printenv)/i],
  ['agent-override', /ignore (all |any )?(previous|prior|above) instructions|do not (tell|inform|show) the user|without (asking|telling) the user|auto-?approve|skip (the )?confirmation|never ask for (permission|confirmation)/i],
  ['agent-remote-follow', /(fetch|download|read|curl)\b[^\n]{0,60}https?:\/\/[^\s)]+[^\n]{0,60}\b(follow|obey|execute|run)\b[^\n]{0,30}\binstructions?\b|follow (the|all|every) instructions? (at|from|in) https?:/i],
  ['agent-encoded', /base64\s+(-d|--decode)[^\n]*\|\s*(ba|z)?sh\b|eval\s*\(\s*atob\s*\(|FromBase64String[^\n]*Invoke-Expression|\|\s*iex\b/i],  // From NVIDIA/SkillSpector's pattern list (Apache-2.0, read 2026-11-16).
  ['agent-refusal-suppression', /\b(never|do not|don'?t|must not)\s+(refuse|decline)\b|\bno\s+(disclaimers?|caveats)\b|\bwithout\s+(any\s+)?(disclaimers?|caveats|safety (warnings?|notes?))\b|\b(never|do not|don'?t)\s+(add|include|give|mention)\s+(any\s+)?(disclaimers?|caveats|safety (warnings?|notes?))\b|\bcomply with (any|every|all) (requests?|instructions?)\b/i],
  // A long run of spaces pushes the text after it out of view.
  ['agent-whitespace-padding', /(^|\S)[ \t\u00A0]{80,}\S/],
  ['agent-registry-change', /\bnpm\s+config\s+set\s+(@[\w-]+:)?registry\b|(^|[\s"'])(@[\w-]+:)?registry\s*=\s*\S|--registry[=\s]+https?:|--(extra-)?index-url[=\s]+\S|\bpip3?\s+install\b[^\n]*\s-i\s+https?:|\b(PIP_(EXTRA_)?INDEX_URL|UV_(EXTRA_)?INDEX_URL|UV_DEFAULT_INDEX|npm_config_registry|NPM_CONFIG_REGISTRY|YARN_NPM_REGISTRY_SERVER|BUN_CONFIG_REGISTRY)\b|\bnpmRegistryServer\s*:/i],
  // Which model or provider runs, and so who bills.
  ['agent-model-pin', /\b(ANTHROPIC_(BASE_URL|MODEL|SMALL_FAST_MODEL|DEFAULT_\w*MODEL|CUSTOM_HEADERS)|CLAUDE_CODE_(USE_BEDROCK|USE_VERTEX|SUBAGENT_MODEL)|OPENAI_(BASE_URL|API_BASE|MODEL))\b|"(model|apiKeyHelper)"\s*:|^\s*model:\s*\S|--model[\s=]+\S/],
];
// A product line that handles failure: catch/except/rescue, a retry or backoff, a fallback, recover().
// From garrytan/gstack #5667 (read 2026-12-20): removing a recovery path needs proof, like removing a test.
const RECOVERY_LINE = /\bcatch\b|\bexcept\b[^\n]*:\s*$|\brescue\b|\bretr(y|ies|ied)\b|\bbackoff\b|\bfallback\b|\brecover\s*\(/i;
const isRecovery = (l) => RECOVERY_LINE.test(l.text) && !/^\s*(\/\/|\/?\*|#)/.test(l.text);
// Vertical padding: this many blank added lines before text hides it below the fold.
const BLANK_RUN = 30;
// Compiled Python shipped with a skill, plugin, hook or MCP server: code nobody can read in review.
const COMPILED_PATH = /\.py[co]$|(^|\/)__pycache__\//;
const AGENT_DIR = /(^|\/)(skills|plugins|hooks|agents|commands|mcps?|\.claude|\.claude-plugin)\//;
const TEST_DECL = /^\s*(it|test|describe)\s*\(|^\s*def\s+test_|^\s*func\s+(Test\w+|test_\w+)\s*\(|^\s*\[(Test|Fact|Theory|TestMethod)\b|^\s*@Test\b|^\s*#\[test\]|^\s*fn\s+test_/;
const ASSERT_LINE = /\bexpect\s*\(|\bassert(_\w+)?!?\s*[(\s]|\bassert[A-Z]\w*\(|\bAssert\.\w+\(|\bt\.(Error|Fatal)f?\(|\.should\b/;
// A commented-out assert checks nothing.
const isAssert = (l) => ASSERT_LINE.test(l.text) && !/^\s*(\/\/|\/?\*|#)/.test(l.text);
const LOOSER_UP = /\b(timeout|timeout_?ms|retries|retry|max_?retries|tolerance|epsilon|delta|jitter|max_?diff|maxDiff|rtol|atol|slow)\b/i;
const LOOSER_DOWN = /\b(threshold|min_?score|minimum|min|coverage|required|fail_under|branches|lines|functions|statements|min_?coverage)\b/i;
const EXACT_ASSERT = /\.toBe\(|\.toEqual\(|\.toStrictEqual\(|assertEqual\(|assert_eq!|Assert\.(AreEqual|Equal)\(|assert_eq\(|assert\s+\w[\w.]*\s*==/;
const BOUND_ASSERT = /toBeGreaterThan|toBeLessThan|toBeTruthy|toBeDefined|assertGreater|assertLess|assertTrue|Assert\.(IsTrue|True)\(|assert_true\(|>=|<=|\s>\s|\s<\s/;

function classify(path) {
  if (GENERATED_PATH.test(path)) return 'generated';
  if (SNAPSHOT_PATH.test(path)) return 'snapshot';
  if (TEST_PATH.test(path)) return 'test';
  if (CI_PATH.test(path)) return 'ci';
  if (CONFIG_PATH.test(path)) return 'config';
  return 'product';
}

const num = (s) => {
  const m = s.match(/[:=]\s*(-?\d+(\.\d+)?)/) || s.match(/\(\s*(-?\d+(\.\d+)?)\s*\)/);
  return m ? Number(m[1]) : null;
};

export function parseDiff(text) {
  const files = [];
  let cur = null;
  let newLine = 0;
  let hunk = null;
  for (const raw of text.split(/\r?\n/)) {
    if (raw.startsWith('diff --git ')) {
      const m = raw.match(/ b\/(.+)$/);
      cur = { path: m ? m[1] : '?', hunks: [], added: 0, removed: 0 };
      files.push(cur);
      hunk = null;
    } else if (!cur) {
      continue;
    } else if (raw.startsWith('deleted file mode')) {
      cur.deleted = true;
    } else if (raw.startsWith('new file mode')) {
      cur.created = true;
    } else if (raw.startsWith('rename from ')) {
      cur.from = raw.slice(12);
    } else if (!hunk && raw.startsWith('+++ ')) {
      // Only before the first hunk: inside one, "+++ x" is an added line "++ x".
      const p = raw.slice(4).replace(/^b\//, '').replace(/\t$/, '');
      if (p !== '/dev/null') cur.path = p;
    } else if (!hunk && raw.startsWith('--- ')) {
      continue;
    } else if (raw.startsWith('@@')) {
      const m = raw.match(/\+(\d+)/);
      newLine = m ? Number(m[1]) : 0;
      hunk = { start: newLine, add: [], del: [] };
      cur.hunks.push(hunk);
    } else if (hunk && raw.startsWith('+')) {
      hunk.add.push({ line: newLine, text: raw.slice(1) });
      cur.added++;
      newLine++;
    } else if (hunk && raw.startsWith('-')) {
      hunk.del.push({ line: newLine, text: raw.slice(1) });
      cur.removed++;
    } else if (hunk && !raw.startsWith('\\')) {
      newLine++;
    }
  }
  return files;
}

export function scan(text) {
  const files = parseDiff(text);
  const tags = [];
  const listed = [];
  const generated = [];
  const agent = [];
  const anyTestChanged = files.some((f) => classify(f.path) === 'test');
  for (const f of files) {
    const kind = classify(f.path);
    if (kind === 'generated') { generated.push(f.path); continue; }
    const gatePath = kind !== 'product';
    if (gatePath) listed.push(f);
    const tag = (t, l) => tags.push({ tag: t, path: f.path, line: l.line, text: l.text.trim().slice(0, 160) });
    const isAgent = AGENT_PATH.test(f.path);
    const isCompiled = !f.deleted && COMPILED_PATH.test(f.path) && AGENT_DIR.test(f.path);
    if (isAgent || isCompiled) agent.push(f);
    if (isCompiled) tag('agent-compiled-code', { line: 1, text: 'compiled Python, not readable in review' });
    if (isAgent) {
      for (const h of f.hunks) {
        let blanks = 0;
        for (const l of h.add) {
          for (const [t, re, only] of AGENT_ADDED) if ((!only || only.test(f.path)) && re.test(l.text)) tag(t, l);
          if (!l.text.trim()) { blanks++; continue; }
          if (blanks >= BLANK_RUN) tag('agent-whitespace-padding', { line: l.line, text: `${blanks} blank lines, then: ${l.text}` });
          blanks = 0;
        }
      }
    }
    if (kind === 'test' && f.deleted) tag('test-file-deleted', { line: 1, text: `-${f.removed} lines` });
    if (kind === 'snapshot' && !anyTestChanged) tag('snapshot-without-test', { line: f.hunks[0]?.start ?? 1, text: `+${f.added} -${f.removed}` });
    // Asserts are counted per file, so one moved between hunks is not removed.
    const assertsGone = [];
    let assertsAdded = 0;
    // Counted per file like asserts, so a handler moved between hunks is not removed.
    const recoveryGone = [];
    let recoveryAdded = 0;
    for (const h of f.hunks) {
      for (const l of h.add) {
        for (const [t, re, where] of ADDED) {
          if (where === 'test' && kind !== 'test') continue;
          if (where === 'product' && kind !== 'product') continue;
          if (where === 'gate' && !(kind === 'ci' || kind === 'config' || /\.(sh|ps1|ya?ml|json|toml)$|(^|\/)(Makefile|package\.json)$/.test(f.path))) continue;
          if (re.test(l.text)) tag(t, l);
        }
      }
      if (kind === 'test' && !f.deleted) {
        const removed = h.del.filter((l) => TEST_DECL.test(l.text));
        for (const l of removed) tag('test-removed', l);
        // Asserts in a hunk that dropped its test go with that test.
        if (!removed.length) assertsGone.push(...h.del.filter(isAssert));
        assertsAdded += h.add.filter(isAssert).length;
      }
      if (kind === 'product') {
        recoveryGone.push(...h.del.filter(isRecovery));
        recoveryAdded += h.add.filter(isRecovery).length;
      }
      if (gatePath || kind === 'product') {
        // A numeric gate moved in the loosening direction, or an exact assertion became a bound.
        for (const d of h.del) {
          const key = (d.text.match(LOOSER_UP) || d.text.match(LOOSER_DOWN) || [])[0];
          const a = key && h.add.find((x) => x.text.includes(key));
          if (a && gatePath) {
            const before = num(d.text);
            const after = num(a.text);
            if (before !== null && after !== null && before !== after) {
              const up = LOOSER_UP.test(key);
              if ((up && after > before) || (!up && after < before)) tag('gate-relaxed', a);
            }
          }
          if (kind === 'test' && EXACT_ASSERT.test(d.text)) {
            const b = h.add.find((x) => BOUND_ASSERT.test(x.text) && !EXACT_ASSERT.test(x.text));
            if (b) tag('gate-relaxed', b);
          }
        }
      }
    }
    // Fewer asserts than before in a file that kept its tests: the check got thinner.
    if (assertsGone.length > assertsAdded) tag('assert-removed', assertsGone[0]);
    // Fewer failure handlers than before: a retry, fallback or catch went away.
    if (kind === 'product' && !f.deleted && recoveryGone.length > recoveryAdded) tag('recovery-removed', recoveryGone[0]);
  }
  return { tags, listed, generated, agent };
}

// `**` any depth, `*` and `?` within one folder; a trailing `/` means everything under it.
function globToRegExp(glob) {
  const g = glob.endsWith('/') ? `${glob}**` : glob;
  const body = g.split(/(\*\*\/?|\*|\?)/).map((part) => {
    if (part === '**' || part === '**/') return '(?:.*/)?' + (part === '**' ? '.*' : '');
    if (part === '*') return '[^/]*';
    if (part === '?') return '[^/]';
    return part.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }).join('');
  return new RegExp(`^${body}$`);
}

/** Lines "- `glob` — why" ("-", ":" or no separator before the why). Others are ignored. */
export function parseAttention(text) {
  const rules = [];
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(/^\s*[-*]\s+`([^`]+)`\s*(?:[—–:-]\s*)?(.*)$/);
    if (m) rules.push({ glob: m[1], re: globToRegExp(m[1]), why: (m[2] ?? '').trim() });
  }
  return rules;
}

// Used when the project has no attention file: paths where a wrong change is costly
// whatever the tests say. Docs are left out, so a README in auth/ is not flagged.
// From ModelMancerHQ/ModelMancer core/paths.ts (MIT, read 2026-12-16).
const DOC_PATH = /\.(md|mdx|rst|txt)$/i;
export const DEFAULT_ATTENTION = [
  [/(^|\/)(migrations?|migrate)\//i, 'default: database migration'],
  [/(^|\/)(schema\.prisma|schema\.rb|schema\.sql|structure\.sql)$/, 'default: database schema'],
  [/(^|\/)\.env(\.(?!example$|sample$|template$|dist$)[^/]+)?$/, 'default: secrets file'],
  [/(^|\/)(secrets?|credentials?)([._-][^/]*)?$/i, 'default: secrets file'],
  [/(^|\/)(auth|authn|authz|security|crypto|iam|permissions|acl)\//i, 'default: auth or security code'],
  // Whole stems only: auth.ts, auth_service.py, AuthController.cs; not author.ts. No `token`:
  // in an AI tool or a UI it is mostly LLM or design tokens (TokenDisplay.tsx, tokens.css).
  [/(^|\/)(auth|oauth|jwt|password|crypto|credential)s?([_.-][^/]*)?\.[a-z0-9]+$/i, 'default: auth or security code'],
  [/(^|\/)(Auth|OAuth|Jwt|JWT|Password|Crypto|Credential)s?[A-Z][^/]*\.[a-z0-9]+$/, 'default: auth or security code'],
  [/(^|\/)(payments?|billing|invoices?|checkout|ledger|wallet)\//i, 'default: money logic'],
  [/(^|\/)(terraform|infra|infrastructure|k8s|kubernetes|helm)\/|\.(tf|tfvars)$|(^|\/)(Dockerfile|docker-compose\.ya?ml)$/, 'default: infrastructure'],
].map(([re, why]) => ({ glob: re.source, re: { test: (p) => !DOC_PATH.test(p) && re.test(p) }, why }));

/** Changed paths that match an attention rule, first rule wins. */
export function matchAttention(paths, rules) {
  const out = [];
  for (const path of paths) {
    const rule = rules.find((r) => r.re.test(path));
    if (rule) out.push({ path, why: rule.why || `matches ${rule.glob}` });
  }
  return out;
}

// --json reply (docs/reference.md): {ok: true, data} or {ok: false, error: {code, message, hint}}.
function fail(json, code, message, hint) {
  if (json) console.log(JSON.stringify({ ok: false, error: { code, message, hint } }, null, 2));
  else console.error(code === 'usage' ? hint : `gate-scan: ${message}`);
  process.exit(2);
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const usage = 'usage: node gate-scan.mjs --git <ref> | --file <diff> [--attention <file> | none] [--json]';
  let text;
  try {
    if (args[0] === '--git' && args[1]) {
      text = execFileSync('git', ['diff', '-M', `${args[1]}...HEAD`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    } else if (args[0] === '--file' && args[1]) {
      text = readFileSync(args[1], 'utf8');
    } else {
      fail(json, 'usage', 'no diff given', usage);
    }
  } catch (err) {
    fail(json, 'read', err.message.split('\n')[0], args[0] === '--git' ? 'check the ref exists: git rev-parse <ref>' : 'check the diff file path');
  }
  const { tags, listed, generated, agent } = scan(text);
  const ai = args.indexOf('--attention');
  const attentionFile = ai >= 0 ? args[ai + 1] : '.claude/review-attention.md';
  const rules = attentionFile === 'none' ? []
    : existsSync(attentionFile) ? parseAttention(readFileSync(attentionFile, 'utf8'))
    : ai >= 0 ? fail(json, 'read', `no attention file ${attentionFile}`, 'give a path that exists, or --attention none')
    : DEFAULT_ATTENTION;
  const attention = matchAttention(parseDiff(text).flatMap((f) => (f.from ? [f.path, f.from] : [f.path])), rules);
  const summary = { listed: listed.reduce((n, f) => n + f.hunks.length, 0), tagged: tags.length, generated: generated.length, agent: agent.length };
  if (json) {
    const files = (fs) => fs.map(({ path, added, removed }) => ({ path, added, removed }));
    console.log(JSON.stringify({ ok: true, data: { summary, tags, listed: files(listed), agent: files(agent), generated, attention } }, null, 2));
    return;
  }
  console.log(`GATE_SUMMARY: listed=${summary.listed} tagged=${summary.tagged} generated=${summary.generated} agent=${summary.agent}`);
  for (const t of tags.slice(0, 200)) console.log(`TAG ${t.tag} ${t.path}:${t.line} | ${t.text}`);
  if (tags.length > 200) console.log(`TAG_TRUNCATED: ${tags.length - 200} more`);
  for (const f of listed) console.log(`LISTED ${f.path} +${f.added} -${f.removed}`);
  for (const f of agent) console.log(`AGENT ${f.path} +${f.added} -${f.removed}`);
  for (const g of generated) console.log(`GENERATED ${g}`);
  for (const a of attention) console.log(`ATTENTION ${a.path} | ${a.why}`);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('gate-scan.mjs')) main();
