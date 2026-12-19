// Previous handover: storage, extraction preview without duplicates, notes untouched. Run: node tests/test_prior_handover.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const PH = require("../js/prior-handover.js");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const a = html.indexOf("const DC_MON="), b = html.indexOf("function dcAuto(");
const T = "2026-12-19";
const { dcParse } = new Function("todayStr", html.slice(a, b) + "\nreturn {dcParse};")(() => T);
const note = "Illness severity: Watcher\nPatient summary: 78F CHF exacerbation, CAP.\n\nPending:\n\u00A0\u00A0- CT chest\n- Blood cultures x2\n- repeat K in AM\n\nTo do:\n- Call daughter re: goals of care\n- f/u echo report\n\nContingency:\nIf SBP < 90, then 500 mL bolus and call MRP\n\nAbx: ceftriaxone IV day 3/7\nCode status: M2\nDischarge: planning for DC Wed Dec 23\n";
const mk = () => ({ id: "p1", admission: { raw: "ADMISSION NOTE TEXT\nHPI: x", summary: "s", problems: [] }, notes: [{ id: 1, date: "2026-12-18", text: "# CHF\n  P: diurese" }], noteDraft: { date: T, text: "draft in progress", course: "" },
  tasks: [{ cat: "Other", text: "Call daughter re: goals of care", due: T, done: false }], pending: [{ test: "CT chest", ordered: T, status: "Pending", result: "" }], watch: [], abx: [], basics: { code: "" }, discharge: { edd: "" }, priorHandover: PH.blank() });
const p = mk(), before = JSON.stringify({ a: p.admission, n: p.notes, d: p.noteDraft });
// 1. data model + normalisation
assert.deepStrictEqual(Object.keys(PH.blank()), ["rawText", "fromPhysician", "handoverDate", "importedAt"]);
PH.set(p, "handoverDate", "2026-12-18"); PH.set(p, "fromPhysician", "Dr. Previous"); PH.set(p, "rawText", note, "2026-12-19T10:00:00Z", true);
assert(!/\u00A0/.test(p.priorHandover.rawText)); assert.strictEqual(p.priorHandover.importedAt, "2026-12-19T10:00:00Z");
PH.set(p, "rawText", note + "x", "2026-12-19T11:00:00Z"); assert.strictEqual(p.priorHandover.importedAt, "2026-12-19T10:00:00Z");   // typing more does not move importedAt
PH.set(p, "rawText", note, "2026-12-19T10:00:00Z");
// 2. persistence: localStorage / JSON export / Drive file are all JSON of the same state
const re = JSON.parse(JSON.stringify({ patients: [p] })).patients[0];
assert.strictEqual(re.priorHandover.rawText, p.priorHandover.rawText); assert.strictEqual(re.priorHandover.fromPhysician, "Dr. Previous"); assert.strictEqual(re.priorHandover.handoverDate, "2026-12-18");
// 3. extraction: pending tests, to-dos, contingency, antibiotic, discharge date, code
const items = PH.extract(re.priorHandover.rawText, re, { today: T, dcParse });
const by = (k) => items.filter((i) => i.kind === k);
assert.deepStrictEqual(by("pending").map((i) => i.text), ["CT chest", "Blood cultures x2", "repeat K in AM"]);
assert.deepStrictEqual(by("task").map((i) => i.text), ["Call daughter re: goals of care", "f/u echo report"]);
assert.strictEqual(by("watch").length, 1); assert.strictEqual(by("watch")[0].item, "SBP < 90"); assert(/500 mL bolus/.test(by("watch")[0].plan));
assert.strictEqual(by("abx")[0].drug, "Ceftriaxone"); assert.strictEqual(by("abx")[0].day, 3); assert.strictEqual(by("abx")[0].start, "2026-12-17"); assert.strictEqual(by("abx")[0].days, 7);
assert.strictEqual(by("dc")[0].date, "2026-12-23"); assert.strictEqual(by("code")[0].level, "M2");
// already on the lists -> marked dup and unchecked (CT chest, "Call daughter…")
assert(by("pending")[0].dup && !by("pending")[0].checked); assert(by("task")[0].dup); assert(!by("pending")[1].dup && by("pending")[1].checked);
// 4. apply only what was ticked; no duplicates, even when applied twice
const ticked = items.filter((i) => i.checked);
const n1 = PH.apply(re, ticked, { today: T });
assert.deepStrictEqual(n1, { pending: 2, task: 1, watch: 1, abx: 1, dc: 1, code: 1 });
assert.strictEqual(re.pending.length, 3); assert.strictEqual(re.tasks.length, 2); assert.strictEqual(re.watch.length, 1); assert.strictEqual(re.abx.length, 1);
assert.strictEqual(re.discharge.edd, "2026-12-23"); assert.strictEqual(re.basics.code, "M2");
const again = PH.extract(re.priorHandover.rawText, re, { today: T, dcParse }); assert(again.every((i) => i.dup), JSON.stringify(again.filter((i) => !i.dup)));
const n2 = PH.apply(re, again, { today: T }); assert.strictEqual(Object.values(n2).reduce((x, y) => x + y, 0), 0); assert.strictEqual(re.pending.length, 3); assert.strictEqual(re.tasks.length, 2);
// an existing different discharge date / code status is not overwritten silently
const q = mk(); q.discharge.edd = "2026-12-21"; q.basics.code = "C1"; const qi = PH.extract(note, q, { today: T, dcParse });
assert(!qi.find((i) => i.kind === "dc").checked && /differs/.test(qi.find((i) => i.kind === "dc").note)); assert(!qi.find((i) => i.kind === "code").checked);
// 5. admission note, saved notes and Today's note are untouched
assert.strictEqual(JSON.stringify({ a: re.admission, n: re.notes, d: re.noteDraft }), before);
// 6. wiring
assert(/priorHandover:\{rawText:'',fromPhysician:'',handoverDate:'',importedAt:''\}/.test(html) && /prior-handover\.js\?v=/.test(html));
assert(/\['admission','summary','notes'\]\.forEach/.test(html) && /function phAccordion\(/.test(html) && /class="card ph-card"/.test(html));
console.log("ok  previous handover");
