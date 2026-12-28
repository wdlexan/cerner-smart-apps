// Assistant presets + per-feature switches (js/assist-prefs.js). Run from hospitalist-toolkit/: node tests/test_assist_prefs.js
const assert = require("assert");
const store = {};
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const A = require("../js/assist-prefs.js");
assert.strictEqual(A.level(), 2, "default Safety");
assert.deepStrictEqual(Object.keys(A.get()).filter(k => A.get()[k]), ["urgentOnly", "dxCheck", "dxPlanAgent"]);
assert.ok(A.chip(true) && !A.chip(false) && !A.isCustom(), "Safety: urgent chips only");
A.setLevel(3);
assert.ok(A.chip(true) && A.chip(false) && A.has("addPearl") && !A.isCustom(), "Full: everything but the urgent filter");
A.setFeature("visualChips", false);
assert.ok(!A.has("visualChips") && A.isCustom(), "manual change = Custom");
A.setLevel(1);
assert.ok(A.FEATURES.every(f => !A.has(f[0])) && !A.chip(true) && !A.isCustom(), "Off overrides checkboxes");
A.setFeature("dxCheck", true);
assert.ok(!A.has("dxCheck"), "no changes while Off");
A.setLevel(2); A.setFeature("addPearl", true);
assert.ok(A.has("addPearl") && A.isCustom(), "Safety edit shows Custom");
A.setLevel(3);
assert.ok(!A.has("visualChips") && A.has("addPearl") && A.has("planVsChart"), "Safety edit leaves the saved Full set alone");
A.setLevel(2); assert.ok(!A.has("addPearl") && !A.isCustom(), "pressing Safety restores its defaults");
A.setLevel(3); A.reset(); assert.ok(A.has("visualChips") && !A.isCustom(), "reset");
A.setFeature("urgentOnly", true); assert.ok(A.chip(true) && !A.chip(false), "urgent filter in Full");
// section switches: each flips alone, presets move all five together
const SEC = ["timeOut", "dxPlanAgent", "templates", "suggestedTests", "quiz"], state = () => SEC.map(k => A.has(k));
assert.deepStrictEqual(A.PRESET_KEYS, SEC);
A.setLevel(2); assert.deepStrictEqual(state(), [false, true, false, false, false], "Safety: only the Dx Plan Agent on");
A.setLevel(3); A.reset();   // drop the earlier urgentOnly edit so "Full" means untouched
SEC.forEach((k, i) => {
  A.setLevel(2); A.setFeature(k, true);
  assert.deepStrictEqual(state(), SEC.map((x, j) => i === j || x === "dxPlanAgent"), k + " on"); assert.strictEqual(A.isCustom(), k !== "dxPlanAgent");
  A.setLevel(3); assert.deepStrictEqual(state(), [true, true, true, true, true]); assert.ok(!A.isCustom(), "Full: all on");
  A.setFeature(k, false); assert.deepStrictEqual(state(), SEC.map((x, j) => i !== j), k + " alone off"); assert.ok(A.isCustom());
  A.setLevel(1); assert.deepStrictEqual(state(), [false, false, false, false, false], "Off: all off");
  A.setFeature(k, true); assert.ok(A.level() === 2 && A.has(k) && A.isCustom() === (k !== "dxPlanAgent"), "on while Off = Safety");
});
// suggestedTests works with Dx Plan Agent off
A.setLevel(2); A.setFeature("dxPlanAgent", false); A.setFeature("suggestedTests", true);
assert.ok(A.has("suggestedTests") && !A.has("dxPlanAgent") && !A.has("quiz"), "tests without the Dx Plan Agent");
console.log("test_assist_prefs: all passed");
