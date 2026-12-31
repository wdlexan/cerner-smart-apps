const assert = require("assert");
const MS = require("../js/med-sync.js");

const DRUGS = ["furosemide", "lasix", "metformin", "ramipril", "metoprolol", "ceftriaxone", "azithromycin", "apixaban", "potassium", "digoxin", "heparin", "cefuroxime"];
const ALIAS = { lasix: "furosemide" };
const deps = {
  isDrug: (n) => DRUGS.includes(n.toLowerCase().split(" ")[0]),
  medKeys: (n) => { const w = String(n).toLowerCase().split(/[^a-z]+/)[0]; return new Set([ALIAS[w] || w]); },
  probMatch: (a, b) => a.toLowerCase().includes(b.toLowerCase()) || b.toLowerCase().includes(a.toLowerCase()),
};
const patient = () => ({
  admission: {
    meds: [{ id: "h1", name: "Furosemide", dose: "20 mg", route: "PO", freq: "daily", group: "Home", dc: "Continue" },
      { id: "h2", name: "Metformin", dose: "500 mg", route: "PO", freq: "BID", group: "Home", dc: "Continue" }],
    problems: [{ text: "CHF", status: "Active", plan: "Start furosemide 40 mg IV BID, daily weights" }, { text: "AKI", status: "Active", plan: "Hold metformin and ramipril" }],
  },
  notes: [], noteDraft: { date: "2026-12-31", text: "" },
});
const inpt = (p, n) => p.admission.meds.filter((m) => m.group === "Inpatient" && m.name.toLowerCase() === n);
const one = (t) => MS.clauses(t).flatMap((c) => MS.parseClause(c, deps));

// parsing
assert.deepStrictEqual(one("Start furosemide 40 mg IV BID").map((o) => [o.action, o.name, o.dose, o.route, o.freq]), [["start", "Furosemide", "40 mg", "IV", "BID"]]);
assert.strictEqual(one("Increase furosemide from 40 mg to 80 mg IV BID")[0].dose, "80 mg");
assert.deepStrictEqual(one("metoprolol 25 mg PO BID, hold if HR < 55").map((o) => o.action), ["start"]);
assert.deepStrictEqual(one("Metformin held").map((o) => o.action), ["hold"]);
assert.deepStrictEqual(one("Switch ceftriaxone to PO cefuroxime 500 mg BID").map((o) => [o.action, o.name]), [["stop", "Ceftriaxone"], ["start", "Cefuroxime"]]);
assert.deepStrictEqual(one("ADHF: furosemide 40 mg IV BID").map((o) => o.name), ["Furosemide"]);
for (const t of ["Consider starting apixaban", "Do not start apixaban", "Hold metformin if eGFR < 30", "Resume ramipril at discharge", "Apixaban was stopped in ED", "Order digoxin level", "Give potassium", "Hold diet", "Monitor K, repeat in AM", "Start apixaban?"])
  assert.deepStrictEqual(one(t), [], t);

// sync: problem plans
const p = patient();
let r = MS.run(p, deps, "2026-12-31");
assert.ok(r.changes.length === 3, r.changes.join());
assert.strictEqual(inpt(p, "furosemide")[0].dose, "40 mg");
assert.strictEqual(inpt(p, "furosemide")[0].dc, "Dose changed");
assert.deepStrictEqual(inpt(p, "furosemide")[0].dxLinks, ["CHF"]);
assert.strictEqual(inpt(p, "metformin")[0].dc, "Held — restart later");
assert.strictEqual(inpt(p, "ramipril")[0].dc, "Held — restart later");
assert.ok(p.admission.problems[0].linkedMedIds.includes(inpt(p, "furosemide")[0].id));
// home entries untouched
assert.deepStrictEqual(p.admission.meds.filter((m) => m.group === "Home").map((m) => [m.dose, m.dc]), [["20 mg", "Continue"], ["500 mg", "Continue"]]);
assert.deepStrictEqual(MS.run(p, deps, "2026-12-31").changes, []);

// a hand edit survives a re-sync
inpt(p, "furosemide")[0].dose = "60 mg";
MS.run(p, deps, "2026-12-31");
assert.strictEqual(inpt(p, "furosemide")[0].dose, "60 mg");

// daily note: dose change updates the same entry; a second problem adds a link; stop keeps the row
p.noteDraft.text = "# CHF:\nS: took furosemide 20 mg daily PO at home\nP: Increase lasix to 80 mg IV BID\n\n# AKI:\n- Stop ramipril\n- Resume metformin\n- Continue furosemide";
MS.run(p, deps, "2026-12-31");
assert.strictEqual(inpt(p, "furosemide").length, 1);
assert.strictEqual(inpt(p, "furosemide")[0].dose, "80 mg");
assert.deepStrictEqual(inpt(p, "furosemide")[0].dxLinks, ["CHF", "AKI"]);
assert.strictEqual(inpt(p, "ramipril")[0].dc, "Stopped");
assert.strictEqual(inpt(p, "metformin")[0].dc, "Continue");

// saving the draft as a note does not apply it twice
p.notes.push({ id: "n1", date: "2026-12-31", text: p.noteDraft.text }); p.noteDraft.text = "";
assert.deepStrictEqual(MS.run(p, deps, "2026-12-31").changes, []);

// removing the written line flags the entry, never deletes it
p.admission.problems[1].plan = ""; p.notes = [];
MS.run(p, deps, "2026-12-31");
assert.strictEqual(inpt(p, "ramipril").length, 1);
assert.strictEqual(inpt(p, "ramipril")[0].planGone, true);

// old saved notes are not replayed on the first sync
const q = patient(); q.admission.problems = [];
q.notes = [{ id: "a", date: "2026-12-20", text: "# CHF:\n- Start apixaban 5 mg PO BID" }];
assert.deepStrictEqual(MS.run(q, deps, "2026-12-31").changes, []);
assert.strictEqual(inpt(q, "apixaban").length, 0);

console.log("test_med_sync: all passed");
