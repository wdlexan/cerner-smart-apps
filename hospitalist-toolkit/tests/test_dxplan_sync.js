// Dx Plan test / imaging ticks -> one Tests to review item per test, linked to every diagnosis
const assert = require("assert"), DP = require("../js/dx-plan.js");
const A = { id: "chf", name: "Heart failure", aliases: ["CHF"] }, B = { id: "aki", name: "Acute kidney injury", aliases: ["AKI"] };
const today = "2026-12-31";
const pt = (meds) => ({ admitDate: today, admission: { problems: [{ text: "Heart failure", plan: "" }, { text: "Acute kidney injury", plan: "" }], meds: meds || [] }, notes: [], pending: [], tasks: [] });
const tick = (p, g, item, kind, on) => DP.setItem(p, { g, kind: kind || "therapy", item, on: on !== false }, today);
// one review item for a test ticked under two problems
let p = pt();
tick(p, A, "CXR", "test");
assert.strictEqual(DP.itemState(p, B, "test", "Chest X-ray"), "");
tick(p, B, "Chest X-ray", "test");
assert.strictEqual(p.pending.length, 1);
assert.deepStrictEqual(p.pending[0].dxRefs.map((r) => r.dx), ["Heart failure", "Acute kidney injury"]);
tick(p, A, "CXR", "test", false);
assert.strictEqual(p.pending.length, 1);
assert.deepStrictEqual(p.pending[0].dxRefs.map((r) => r.dx), ["Acute kidney injury"]);
tick(p, B, "Chest X-ray", "test", false);
assert.strictEqual(p.pending.length, 0);
// reviewed items are kept
tick(p, A, "CBC", "test"); p.pending[0].status = "Reviewed";
assert.strictEqual(tick(p, A, "CBC", "test", false), "");
assert.strictEqual(p.pending.length, 1);
// a test typed in by hand stays locked and untouched
p = pt(); p.pending.push({ test: "CBC", status: "Pending", result: "" });
assert.strictEqual(DP.itemState(p, A, "test", "CBC"), "listed");

console.log("ok: dx plan test sync");
