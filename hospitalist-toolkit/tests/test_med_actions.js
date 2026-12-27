/* node tests/test_med_actions.js — Hold / Stop / Increase / Remove, undo, and how they clear Plan-vs-chart gaps */
const assert = require("assert"), PG = require("../js/plan-gap.js"), MA = require("../js/med-actions.js"), POP = require("../js/meds-popout.js");
const DAY = "2026-12-27";
const mk = () => ({ id: "p1", admission: { meds: [{ name: "Altace (ramipril)", dose: "2.5 mg", freq: "daily", group: "Home", dc: "Continue" }, { name: "ramipril", dose: "2.5 mg", freq: "daily", group: "Inpatient", dc: "Continue" }, { name: "metformin", group: "Home", dc: "Continue" }] }, noteDraft: { text: "Plan: hold ramipril for AKI, continue others" } });
const fd = { source: "cerner", meds: [{ medicationCodeableConcept: { text: "ramipril 2.5 mg capsule" } }], orders: [] };
const ramipril = (r) => r.gaps.filter((g) => g.type === "hold-active" && g.item === "ramipril");
const t = { name: "ramipril" };
const test = (n, f) => { f(); console.log("ok  ", n); };

test("hold marks every brand / generic entry, dates it, clears the gap and keeps a chart reminder", () => {
  const p = mk(); assert.strictEqual(ramipril(PG.scan(p, fd, DAY)).length, 1);
  MA.apply(p, t, "hold", {}, DAY);
  assert.deepStrictEqual(p.admission.meds.map((m) => MA.status(m)), ["held", "held", "active"]);
  assert.strictEqual(p.admission.meds[0].why, "Held Dec 27");
  const r = PG.scan(p, fd, DAY); assert.strictEqual(ramipril(r).length, 0); assert.strictEqual(r.reminders.length, 1);
});
test("a held med no longer counts as active without chart data", () => {
  const p = mk(); MA.apply(p, t, "hold", {}, DAY); const r = PG.scan(p, { source: "notebook" }, DAY);
  assert.strictEqual(ramipril(r).length, 0); assert.strictEqual(r.reminders.length, 0);
});
test("stop keeps the entry; re-activating it brings the gap back", () => {
  const p = mk(); MA.apply(p, t, "stop", {}, DAY); assert.strictEqual(p.admission.meds.length, 3); assert.strictEqual(p.admission.meds[1].dc, "Stopped");
  p.admission.meds[1].dc = "Continue"; assert.strictEqual(ramipril(PG.scan(p, fd, DAY)).length, 1);
});
test("increase edits the active inpatient entry only and the hold gap stays", () => {
  const p = mk(); MA.apply(p, t, "increase", { dose: "5 mg" }, DAY);
  assert.strictEqual(p.admission.meds[1].dose, "5 mg"); assert.strictEqual(p.admission.meds[0].dose, "2.5 mg");
  assert.strictEqual(p.admission.meds[1].why, "Increased Dec 27 (was 2.5 mg daily)"); assert.strictEqual(ramipril(PG.scan(p, fd, DAY)).length, 1);
});
test("remove deletes matches; undo restores order and leaves later edits alone", () => {
  const p = mk(); const rec = MA.apply(p, t, "remove", {}, DAY); assert.deepStrictEqual(p.admission.meds.map((m) => m.name), ["metformin"]);
  p.admission.meds[0].dose = "500 mg"; MA.undo(p, rec);
  assert.deepStrictEqual(p.admission.meds.map((m) => m.name), ["Altace (ramipril)", "ramipril", "metformin"]); assert.strictEqual(p.admission.meds[2].dose, "500 mg");
  assert.strictEqual(ramipril(PG.scan(p, fd, DAY)).length, 1);
});
test("hold on a chart-only med adds a held notebook entry; undo takes it away", () => {
  const p = mk(); p.admission.meds = []; const rec = MA.apply(p, t, "hold", {}, DAY);
  assert.strictEqual(p.admission.meds.length, 1); assert.strictEqual(MA.status(p.admission.meds[0]), "held"); MA.undo(p, rec); assert.strictEqual(p.admission.meds.length, 0);
});
test("window: sections and read-modify-write of the stored notebook", () => {
  const p = mk(); MA.apply(p, t, "hold", {}, DAY);
  assert.deepStrictEqual(POP.sections(p.admission.meds).map((s) => s.meds.length), [0, 1, 2, 0]);
  let v = JSON.stringify({ patients: [mk()], other: 1 }); const store = { getItem: () => v, setItem: (k, x) => { v = x; } };
  POP.update(store, "p1", (q) => MA.apply(q, t, "stop", {}, DAY));
  const S = JSON.parse(v); assert.strictEqual(S.other, 1); assert.strictEqual(S.patients[0].admission.meds[1].dc, "Stopped"); assert.ok(S.savedAt);
});
console.log("all passed");
