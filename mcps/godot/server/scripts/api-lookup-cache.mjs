/**
 * api_lookup dump cache: a failed or half-written dump is never cached, and a
 * cached file that does not parse is dumped again. Uses a fake godot shell
 * script, no Godot needed. Run after `npm run build`:
 *   node scripts/api-lookup-cache.mjs
 */
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = mkdtempSync(join(tmpdir(), "api-lookup-cache-"));
process.env.TMPDIR = root;
process.env.GODOT_MCP_HOME = join(root, "home");
const { runCli } = await import("../build/cli.js");
const fixture = fileURLToPath(new URL("./fixtures/extension_api.min.json", import.meta.url));
const cached = (v) => join(root, "godot-mcp-api", `${v}.json`);

let ok = true;
function check(cond, label, got) {
  console.log(`${cond ? "PASS" : "FAIL"}: ${label}${cond ? "" : ` — ${JSON.stringify(got)}`}`);
  if (!cond) ok = false;
}

/** A fake godot that prints `version` and runs `dump` (sh) for the dump call. */
function fakeGodot(version, dump) {
  const bin = join(root, `godot-${version}`);
  writeFileSync(bin, `#!/bin/sh\nif [ "$1" = "--version" ]; then echo ${version}; exit 0; fi\n${dump}\n`);
  chmodSync(bin, 0o755);
  process.env.GODOT_BIN = bin;
}

try {
  fakeGodot("9.0.1.exit", `printf '{"header":' > extension_api.json; exit 1`);
  let r = await runCli("api_lookup", { query: "Node" });
  check(!r.ok && /exit 1/.test(r.error.message), "non-zero exit is an error", r);
  check(!existsSync(cached("9.0.1.exit")), "non-zero exit leaves no cache file");

  fakeGodot("9.0.2.half", `printf '{"header":' > extension_api.json; exit 0`);
  r = await runCli("api_lookup", { query: "Node" });
  check(!r.ok && /not valid JSON/.test(r.error.message), "half-written dump is an error", r);
  check(!existsSync(cached("9.0.2.half")), "half-written dump leaves no cache file");

  mkdirSync(join(root, "godot-mcp-api"), { recursive: true });
  writeFileSync(cached("9.0.3.redo"), '{"header":');
  fakeGodot("9.0.3.redo", `cp '${fixture}' extension_api.json`);
  r = await runCli("api_lookup", { query: "Node2D" });
  check(r.ok && r.result.data.class === "Node2D", "broken cache file is dumped again", r);
  check(JSON.parse(readFileSync(cached("9.0.3.redo"), "utf8")).classes.length > 0, "cache file replaced with the good dump");
} finally {
  rmSync(root, { recursive: true, force: true });
}

process.exit(ok ? 0 : 1);
