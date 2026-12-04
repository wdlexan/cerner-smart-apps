// ECG interpreter logic (tools/ecg/rules.js), patterns content/SVG (patterns.js), Daily Note ECG merge. Run from hospitalist-toolkit/: node tests/test_ecg.js
const assert = require("assert"), R = require("../tools/ecg/rules.js"), P = require("../tools/ecg/patterns.js"), EB = require("../js/exam-bridge.js");
const near = (a, b, e = 1) => assert.ok(Math.abs(a - b) <= e, a + " vs " + b);
// QTc: QT 400, HR 60 => RR 1 s: all formulas = 400
let q = R.qtc(400, 60, 90, true); assert.deepStrictEqual([q.bazett, q.fridericia, q.framingham], [400, 400, 400]); assert.strictEqual(q.adj, null); assert.strictEqual(q.flag, false);
// HR 100, QT 360: RR .6 => Bazett 465, Fridericia 427, Framingham 452
q = R.qtc(360, 100, 90); near(q.bazett, 465); near(q.fridericia, 427); near(q.framingham, 422); assert.ok(q.bazettCaution === false);
q = R.qtc(360, 110, 90); assert.ok(q.bazettCaution);
// flag at >= 500
q = R.qtc(480, 60, 90); assert.strictEqual(q.flag, false); q = R.qtc(500, 60, 90); assert.ok(q.flag && q.flagWhich.length === 3);
// wide QRS only at >= 120 and when enabled
assert.strictEqual(R.qtc(440, 70, 119, true).adj, null); q = R.qtc(500, 60, 160, true); assert.strictEqual(q.qtAdj, 465); assert.strictEqual(q.adj.bazett, 465);
assert.strictEqual(R.qtc(500, 60, 160, false).adj, null);
assert.strictEqual(R.qtc("", 70, 90), null); assert.strictEqual(R.qtc(400, 0, 90), null);
// axis
const A = (i, f) => R.axis(i, f).short;
assert.deepStrictEqual([A("+", "+"), A("+", "-"), A("-", "+"), A("-", "-"), A("iso", "+"), A("+", "iso"), A("iso", "-"), A("-", "iso"), A("iso", "iso")], ["Normal", "LAD", "RAD", "Extreme", "Normal", "Normal", "LAD", "RAD", "Indeterminate"]);
assert.strictEqual(R.axis("+", ""), null);
// note
const labels = { rbbb: "RBBB", lvh: "LVH", nost: "No acute ST-T changes" };
let n = R.note({ hr: 112, rhythm: "Sinus tachycardia", I: "+", aVF: "+", pr: 160, qrs: 90, qt: 340, flags: { rbbb: true, nost: true }, flagLabels: labels, ste: { ant: true }, twi: { inf: true }, std: {} }, "2026-12-04 10:00");
assert.ok(n.startsWith("ECG INTERPRETATION (2026-12-04 10:00)\nRate/rhythm: Sinus tachycardia, 112 bpm.\nAxis: Normal axis.")); assert.ok(n.includes("QTc") && n.includes("Conduction/morphology: RBBB."));
assert.ok(n.includes("ST elevation anterior V1–V4; T-wave inversion inferior II, III, aVF.")); assert.ok(!n.includes("No acute ST-T changes"), "territory findings override 'no acute'");
assert.strictEqual(R.note({}), ""); assert.ok(R.note({ flags: { nost: true }, flagLabels: labels }).includes("No acute ST-T changes."));
assert.ok(R.note({ hr: 60, qt: 520, qrs: 90, flagLabels: {} }).includes("PROLONGED QTc"));
// patterns: the 8 requested entries, each with SVG + criteria + mimics + avoid
const want = ["brugada", "wellens", "dewinter", "sgarbossa", "lm", "wpw", "kcl", "pe"];
assert.deepStrictEqual(P.PATTERNS.map(p => p.id), want);
P.PATTERNS.forEach(p => { const h = P.render(p); assert.ok(/<svg[\s\S]*<path/.test(h), p.id + " svg"); assert.ok(!/<img|http/.test(h), p.id + " no external refs"); assert.ok(p.criteria.length && p.mimics.length && p.avoid.length, p.id);
  (h.match(/ d='([^']+)'/g) || []).forEach(d => assert.ok(!/NaN|undefined/.test(d), p.id + " path " + d)); });
const bru = P.render(P.PATTERNS[0]); ["Type 1", "Type 2", "Fever", "intercostal", "hyperkalemia", "flecainide"].forEach(w => assert.ok(new RegExp(w, "i").test(bru), w));
assert.ok(/AV-nodal|AVOID AV/i.test(P.render(P.PATTERNS[5])) && /stress testing/i.test(P.render(P.PATTERNS[1])) && /S1Q3T3/.test(P.render(P.PATTERNS[7])) && /PR depression/.test(P.render(P.PATTERNS[7])));
// Daily Note merge: replace, not duplicate; coexists with the exam block
let note = EB.mergeEcg("S: x\nO:\nA: y", "ECG INTERPRETATION (a)\nRate/rhythm: Sinus rhythm.");
note = EB.merge(note, "PHYSICAL EXAMINATION (p)\nGeneral: ok");
note = EB.mergeEcg(note, "ECG INTERPRETATION (b)\nRate/rhythm: AF.");
assert.strictEqual((note.match(/ECG INTERPRETATION/g) || []).length, 1); assert.ok(note.includes("AF.") && !note.includes("Sinus rhythm.") && note.includes("General: ok") && note.includes("A: y"));
note = EB.merge(note, "PHYSICAL EXAMINATION (q)\nGeneral: better"); assert.ok(note.includes("ECG INTERPRETATION (b)") && note.includes("General: better") && !note.includes("General: ok"));
console.log("test_ecg: all passed");
