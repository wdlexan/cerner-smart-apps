/* node tests/test_round_med_start.js - inpatient med Start Date: parsed from a med line, kept across note re-reads, shown on inpatient rows only */
const fs = require("fs"), assert = require("assert");
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const cut = (a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i > 0 && j > i, a); return s.slice(i, j); };
const medStart = new Function(cut("const MEDMON=", "function parseMeds(") + "return medLineStart;")();
const T = "2026-12-22", d = (l) => medStart(l, T).date;
["Ceftriaxone 1 g IV daily Start: 16-Dec-2026", "Ceftriaxone 1 g IV daily, started Dec 16", "Ceftriaxone 1 g IV daily 16/12/26", "Ceftriaxone 1 g IV daily (Dec 16)",
  "Ceftriaxone 1 g IV daily since 16 Dec 2026", "Ceftriaxone 1 g IV daily 2026-12-16", "Ceftriaxone 1 g IV daily, Start date: 16-Dec-2026 09:00 PST"].forEach((l) => {
  const r = medStart(l, T); assert.strictEqual(r.date, "2026-12-16", l); assert.strictEqual(r.text, "Ceftriaxone 1 g IV daily", l);
});
assert.strictEqual(d("Apixaban 5 mg BID since Dec 28"), "2025-12-28", "no year, would be future");
["Cefazolin 2 g IV q8h, stop Dec 20", "Cefazolin 2 g IV q8h, last dose 16/12/26", "Heparin held since Dec 16", "Cefazolin until 2026-12-20", "Insulin 70/30 10 units BID",
  "Oxycodone 5/325 1 tab", "Ramipril 5 mg PO daily", "Acetaminophen 650 mg may 2 tabs", "Ceftriaxone 31/02/26"].forEach((l) => { assert.strictEqual(d(l), "", l); assert.strictEqual(medStart(l, T).text, l); });
assert.strictEqual(d("Cefazolin 2 g IV q8h Start: Dec 16 Stop: Dec 23"), "2026-12-16");
// re-reading the note keeps dates; a hand edit (even cleared) wins
const keep = new Function("medKeys", "isHomeG", cut("function medKeepStart(", "function medOnList(") + cut("function medFillStart(", "function pmFindMed(") + "return {medKeepStart,medFillStart};")((n) => new Set([String(n).toLowerCase()]), (g) => /home/i.test(g));
const ms = [{ name: "A", group: "Inpatient" }, { name: "B", group: "Inpatient", startDate: "2026-12-10" }, { name: "C", group: "Inpatient", startDate: "2026-12-10" }, { name: "D", group: "Home" }];
keep.medKeepStart(ms, [{ name: "A", group: "Inpatient", startDate: "2026-12-01" }, { name: "B", group: "Inpatient", startDate: "", startSet: true }, { name: "C", group: "Inpatient", startDate: "2026-12-02" }, { name: "D", group: "Inpatient", startDate: "2026-12-03" }]);
assert.deepStrictEqual(ms.map((m) => m.startDate), ["2026-12-01", "", "2026-12-10", undefined]);
const y = {}; assert.ok(keep.medFillStart(y, { startDate: T }) && y.startDate === T); assert.ok(!keep.medFillStart({ startDate: "", startSet: true }, { startDate: T }));
// the antibiotic tracker's order start date uses the field, then old "Start:" text; a cleared date stays cleared
const ord = new Function(cut("const MON3=", "function abxFromOrders") + "return medStart;")();
assert.strictEqual(ord({ name: "Ceftriaxone", startDate: T }), T);
assert.strictEqual(ord({ name: "Ceftriaxone", freq: "q24h, Start: 16-Dec-2026" }), "2026-12-16");
assert.strictEqual(ord({ name: "Ceftriaxone", freq: "Start: 16-Dec-2026", startSet: true, startDate: "" }), "");
assert.strictEqual((s.match(/^function medStart\(/gm) || []).length, 1, "no second function of the same name");
// wiring
assert.ok(s.includes("${isInptG(m.group)?medStartCtl(m,i):''}"), "inpatient rows only");
assert.ok(s.includes("if(isInptG(g))m.startDate=todayStr();"), "+ Add inpatient med defaults to today");
console.log("test_round_med_start: all passed");
