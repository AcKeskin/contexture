/**
 * api_lookup over a small extension_api.json fixture, no Godot needed. Run after `npm run build`:
 *   node scripts/api-lookup-parse.mjs
 */
import { readFileSync } from "node:fs";
import { lookup, plain } from "../build/api-lookup.js";

const api = JSON.parse(readFileSync(new URL("./fixtures/extension_api.min.json", import.meta.url), "utf8"));
let ok = true;
function check(cond, label, got) {
  console.log(`${cond ? "PASS" : "FAIL"}: ${label}${cond ? "" : ` — ${JSON.stringify(got)}`}`);
  if (!cond) ok = false;
}

const node2d = lookup(api, "node2d");
check(node2d.class === "Node2D" && node2d.inherits.join(">") === "Node>Object", "class: case-insensitive, parent chain", node2d);
check(node2d.properties.includes("position") && node2d.version.includes("4.4.1"), "class: own members and version", node2d);

const slide = lookup(api, "CharacterBody2D.move_and_slide");
check(slide.signature === "move_and_slide() -> bool" && /velocity/.test(slide.description), "method signature, doc markup removed", slide);

const add = lookup(api, "CharacterBody2D.add_child");
check(add.definedIn === "Node" && add.signature === "add_child(node: Node, force_readable_name: bool = false) -> void", "member found up the parent chain", add);

check(lookup(api, "Node.child_entered_tree").signature === "child_entered_tree(node: Node)", "signal signature", lookup(api, "Node.child_entered_tree"));
check(lookup(api, "Node.PROCESS_MODE_ALWAYS").value === 3, "enum value", lookup(api, "Node.PROCESS_MODE_ALWAYS"));
check(lookup(api, "Vector2.length").signature === "length() -> float const", "builtin class method", lookup(api, "Vector2.length"));
check(lookup(api, "lerp").kind === "global function", "global function", lookup(api, "lerp"));
check(lookup(api, "@GlobalScope.lerp").kind === "global function", "global function by its search name", lookup(api, "@GlobalScope.lerp"));

const miss = lookup(api, "Node2D.velocity");
check(miss.found === false && miss.matches.includes("CharacterBody2D.velocity"), "missing member points at where it lives", miss);
const s = lookup(api, "slide");
check(s.matches[0] === "CharacterBody2D.move_and_slide", "search by part of a name", s);

const doc = plain(api.classes[1].description);
check(doc === "Nodes are Godot's building blocks. See add_child and the docs.", "plain(): links, refs and code blocks", doc);

process.exit(ok ? 0 : 1);
