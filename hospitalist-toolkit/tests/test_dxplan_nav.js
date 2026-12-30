// node tests/test_dxplan_nav.js - duplicate plans are merged; system groups, filter, Recent / Pinned
const assert = require("assert"), fs = require("fs"), path = require("path");
const store = {}, warns = [];
global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
console.warn = (m) => warns.push(m);
const CU = require("../js/dx-plan-custom.js"), NAV = require("../js/dx-plan-nav.js"), DP = require("../js/dx-plan.js");
const G = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/guidelines.json"), "utf8"));
const built = CU.merge(G);
assert.strictEqual(built.length, G.length, "no built-in duplicates");
assert(!warns.length);

/* a pasted copy of a built-in, and two copies of a pasted-only plan */
const first = built.find((g) => g.id === "cholecystitis").doc.sections[0].items[0];
const copy = CU.saveCustom("", CU.parse("1. Immediate Workup Tests:\n- " + first.toUpperCase() + " || Why: my own reason\n- My extra test || Why: extra reason", "  acute cholecystitis "), "gallbladder");
const s1 = CU.saveCustom("", CU.parse("Monitoring:\n- Lactate q4h", "Sepsis and Septic Shock"), "sepsis");
const d2 = CU.parse("Monitoring:\n- lactate Q4H\n- Urine output hourly || Why: perfusion", "sepsis and septic shock"); d2.updated = "2026-12-30";
const s2 = CU.saveCustom("", d2, "septic shock");
const before = store[CU.CKEY];
let list = CU.merge(G);
assert.strictEqual(list.length, G.length + 1, "one card per title");
assert.strictEqual(store[CU.CKEY], before, "loading does not rewrite stored plans");
const c = list.find((g) => g.id === "cholecystitis");
assert.deepStrictEqual(c.merged, [copy]);
const extra = c.doc.sections.filter((s) => /from merged copy/.test(s.title));
assert.deepStrictEqual(extra.map((s) => s.items), [["My extra test"]], "only what the built-in lacks, kept apart");
assert.strictEqual(CU.rationale(c.id, first), "my own reason", "typed why follows the order");
assert.strictEqual(CU.rationale(c.id, "My extra test"), "extra reason");
assert(c.keywords.includes("gallbladder") && !c.aliases.includes("gallbladder"));
const s = list.find((g) => g.name === "sepsis and septic shock");
assert(s && s.id === s2 && s.merged[0] === s1 && s.aliases.includes("sepsis"), "newest pasted plan leads");
assert.strictEqual(s.doc.sections.length, 1, "identical order not repeated");
assert.strictEqual(warns.length, 2, "one warning per merged title");
CU.merge(G); assert.strictEqual(warns.length, 2);
assert(!/from merged copy/.test(CU.planText(c, null)) && DP.sectionOf(c, "My extra test", "test") === "1. Immediate Workup Tests", "merge label stays on the card");
assert(!/my own reason|extra reason/.test(CU.planText(c, null)) && CU.planText(c, null).includes("My extra test"), "why left out of copied text");

/* saving the merged card keeps the whys and drops the absorbed copy */
assert(CU.saveOverride(G.find((g) => g.id === "cholecystitis"), c.doc));
assert(CU.settle(c.id, c.merged));
list = CU.merge(G);
const after = list.find((g) => g.id === "cholecystitis");
assert(!after.merged && !CU.custom().some((x) => x.id === copy));
assert.strictEqual(CU.rationale(after.id, first), "my own reason");
assert.strictEqual(CU.rationale(after.id, "My extra test"), "extra reason");

/* selector */
const flat = (q, pill) => [].concat(...NAV.groups(list, q, pill).map((x) => x.items.map((g) => g.id)));
assert.strictEqual(flat("", "all").length, list.length, "All lists each plan once");
assert(flat("", "neuro").includes("meningitis") && flat("", "id").includes("meningitis") && flat("", "id").includes(s2));
assert.deepStrictEqual(flat("cholecyst", "all"), ["cholecystitis"]);
assert.deepStrictEqual(flat("zzzz", "all"), []);
G.forEach((g) => assert(NAV.systems(g).every((k) => NAV.SYSTEMS.some((x) => x[0] === k)), g.id));

["cap", "hap", "aki", "vte", "sah", "gout", "sbp", "nope"].forEach(NAV.touch);
assert.strictEqual(NAV.row(list).length, 5, "six remembered, an unknown one is skipped");
assert(NAV.togglePin("adhf"));
assert.deepStrictEqual(NAV.row(list).map((r) => r.g.id)[0], "adhf");
assert.strictEqual(NAV.row(list).length, NAV.MAX);
["a", "b", "c", "d", "e"].forEach(NAV.togglePin);
assert.strictEqual(NAV.togglePin("f"), false, "six pins at most");
console.log("ok: dx plan selector and duplicates");
