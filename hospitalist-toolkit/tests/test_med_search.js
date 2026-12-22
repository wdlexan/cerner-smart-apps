const assert = require("assert");
const M = require("../js/med-search.js");
const med = (name, group, o) => Object.assign({ name, group, dose: "", route: "", freq: "", prn: false, dc: "Continue" }, o);
const pt = (id, room, meds, o) => Object.assign({ id, name: "P" + id, room, status: "active", admission: { meds } }, o);
const list = [
  pt("1", "10", [med("Hydromorphone", "Inpatient", { dose: "0.5 mg", route: "SC", freq: "q4h", prn: true })]),
  pt("2", "2", [med("Dilaudid", "Home"), med("metformin", "Home")]),
  pt("3", "3", [med("oxycodone", "Home"), med("metformin", "Inpatient")]),
  pt("4", "4", [med("morphine", "Inpatient", { dc: "Stopped" })]),
  pt("5", "5", [med("fentanyl patch", "Inpatient")], { potential: true }),
  pt("6", "6", [med("apomorphine", "Inpatient"), med("insulin pen needles", "Inpatient"), med("heparin lock flush", "Inpatient"), med("senna regular", "Inpatient")]),
  pt("7", "7", [med("morphine", "Inpatient")], { status: "discharged" })
];
const before = JSON.stringify(list);
let r = M.search(list, { preset: "opioid" });
assert.deepStrictEqual(r.hits.map(p => p.id), ["2", "5", "1"]);
assert.deepStrictEqual(r.other.map(p => p.id), ["3", "4"]);
assert.strictEqual(r.hits[2].meds[0].text, "Hydromorphone 0.5 mg SC q4h PRN");
assert.strictEqual(r.hits[0].meds[0].tag, "home list");
assert.strictEqual(M.summary(r, { preset: "opioid" }), "3 patients on Narcotics / Opioids");
r = M.search(list, { preset: "opioid" }, { hidePotential: true });
assert.strictEqual(r.hiddenPotential, 1);
assert.strictEqual(r.hits.length, 2);
assert.strictEqual(M.search(list, { preset: "insulin" }).hits.length, 0);
assert.strictEqual(M.search(list, { preset: "anticoag" }).hits.length, 0);
assert.deepStrictEqual(M.search(list, { text: "DILAUD" }).hits.map(p => p.id), ["2"]);
assert.deepStrictEqual(M.search(list, { text: "dilaudid" }).hits.map(p => p.id), ["2", "1"]);
assert.deepStrictEqual(M.search(list, { text: "metfor" }).hits.map(p => p.id), ["2", "3"]);
assert.strictEqual(M.search(list, { text: "m" }).hits.length, 0);
const raw = [{ id: "r", name: "Raw", room: "1", status: "active", admission: { meds: [], medsRaw: "Lantus 10 units qhs\nwarfarin 3 mg HELD" } }];
assert.strictEqual(M.search(raw, { preset: "insulin" }).hits[0].meds[0].tag, "pasted list");
assert.strictEqual(M.search(raw, { preset: "anticoag" }).other.length, 1);
assert.ok(/^3 patients on Narcotics[\s\S]*Not counted/.test(M.text(M.search(list, { preset: "opioid" }), { preset: "opioid" })));
assert.strictEqual(JSON.stringify(list), before);
console.log("test_med_search: all passed");
