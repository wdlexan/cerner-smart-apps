// Run: node tests/test_note_search.js
const assert = require("assert");
const NS = require("../js/note-search.js");
const hit = (t, q) => NS.find(t, q).length;

// synonyms both ways, partial words, abbreviations as whole words only
assert(hit("Known hypertension", "HTN") && hit("hx HTN", "hypertension") && hit("Known hypertension", "hypert"));
assert(hit("acute kidney\ninjury", "aki") && hit("AKI on CKD", "acute kidney injury"));
assert(hit("decompensated heart failure", "CHF") && hit("CHF exac", "heart failure"));
assert(hit("new a-fib with RVR", "atrial fibrillation") && hit("atrial fibrillation", "AFib"));
assert(hit("T2DM on insulin", "diabetes") && hit("Diabetic", "diabet"));
assert(hit("RLL pneumonia", "cap") && hit("CAP, day 3", "pneumonia"));
assert.strictEqual(hit("repeat type and screen", "PE"), 0);
assert(hit("?PE on CT", "pe") && hit("two PEs", "PE") && hit("pulmonary embolism", "PE"));
assert.strictEqual(hit("capacity assessed", "CAP"), 0);
assert(hit("capacity assessed", "capac"));
assert(hit("history of COPD exacerbation", "copd exacerbation"));
assert(hit("chronic obstructive pulmonary disease exacerbation", "copd exacerbation"));
assert.strictEqual(hit("a (b) c", "(b)"), 1);
[null, undefined, "", 5].forEach((v) => assert.strictEqual(hit(v, "aki"), 0));
assert.strictEqual(hit("aki", "  "), 0);

const snip = NS.snippet("x ".repeat(100) + "new AKI today " + "y ".repeat(100), NS.find("x ".repeat(100) + "new AKI today " + "y ".repeat(100), "aki"));
assert.strictEqual(snip.filter((s) => s.hit).map((s) => s.t).join(), "AKI");
assert(snip.map((s) => s.t).join("").length < 150 && snip[0].t === "…");

const pts = [
  { id: "a", name: "A", room: "1", status: "active", admitDate: "2026-12-10", reason: "AKI",
    admission: { oneLiner: "80F with AKI", problems: [{ text: "Acute kidney injury" }, null] },
    notes: [{ date: "2026-12-22", text: "AKI improving", course: "" }, { date: "2026-12-19", text: "AKI worse" }],
    noteDraft: { date: "2026-12-22", text: "AKI worse", autoText: "AKI worse" },
    priorHandover: { rawText: "watch AKI", handoverDate: "2026-12-21" } },
  { id: "b", name: "B", status: "active", discharged: true, notes: [{ date: "2026-12-22", text: "AKI" }] },
  { id: "c" }, null
];
const go = (o) => NS.search(pts, "aki", Object.assign({ scope: "all", today: "2026-12-22" }, o));
let r = go({});
assert.deepStrictEqual(r.results.map((x) => x.date), ["2026-12-22", "2026-12-21", "2026-12-19", "2026-12-10", "2026-12-10", "2026-12-10"]);
assert(r.results.every((x) => x.pid === "a") && r.total === 6);
assert.strictEqual(go({ type: "daily" }).results.length, 2);
assert.strictEqual(go({ type: "handover" }).results.length, 1);
assert.strictEqual(go({ days: 1 }).results.length, 2);
assert.strictEqual(go({ days: 3 }).results.length, 3);
assert.strictEqual(go({ days: 7 }).results.length, 3);
assert.strictEqual(go({ scope: "patient", curId: "b" }).results.length, 1);
assert.strictEqual(go({ scope: "patient", curId: "zz" }).results.length, 0);
console.log("note search: all tests passed");
