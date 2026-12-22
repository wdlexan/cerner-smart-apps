// Discharge Date (p.discharge.edd): note parsing, auto-fill vs manual override, badge, persistence. Run: node tests/test_round_dcdate.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const a = html.indexOf("const DC_MON="), b = html.indexOf("function dcCard(");
assert(a > 0 && b > a);
const fmt = (d) => { const x = new Date(d + "T00:00Z"); return x.toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" }); };
const T = "2026-12-19";
const D = new Function("todayStr", "fmt", "esc", html.slice(a, b) + "\nreturn {dcParse,dcAuto,dcBadge,dcInput};")(() => T, fmt, (x) => String(x));
// parsing
const P = (t) => D.dcParse(t, T);
assert.strictEqual(P("Plan: planning for DC Wed Dec 23"), "2026-12-23");
assert.strictEqual(P("Anticipate discharge Dec 23 if stable"), "2026-12-23");
assert.strictEqual(P("Expected discharge date: 2026-12-24"), "2026-12-24");
assert.strictEqual(P("EDD Dec 28"), "2026-12-28");
assert.strictEqual(P("DC planned for Wed Dec 23"), "2026-12-23");
assert.strictEqual(P("planning for DC Dec 3rd"), "2026-12-03");                    // 16 days back still this year
assert.strictEqual(P("planning for DC Jan 4"), "2027-01-04");                       // rolls to next year
assert.strictEqual(P("planning for DC Thu Dec 23"), "");                            // Dec 23 2026 is a Wednesday: a wrong weekday is ignored, not moved to another year
assert.strictEqual(P("not planning for DC Dec 23"), "");
assert.strictEqual(P("patient d/c'd Dec 3, discharge summary Dec 4"), "");           // no plan wording
assert.strictEqual(P("planning for DC Dec 23. Later: planning for DC Dec 26"), "2026-12-26");   // latest mention wins
assert.strictEqual(P("planning\u00A0for\u00A0DC Dec\u00A023"), "2026-12-23");
// auto-fill, manual override, clear
const mk = (o) => Object.assign({ discharge: { edd: "" }, admission: { raw: "" }, notes: [], noteDraft: { text: "" } }, o);
let p = mk({ admission: { raw: "HPI x\nPlan: planning for DC Wed Dec 23" } });
assert.strictEqual(D.dcAuto(p), true); assert.strictEqual(p.discharge.edd, "2026-12-23"); assert.strictEqual(p.discharge.eddAuto, "2026-12-23");
assert.strictEqual(D.dcAuto(p), false);                                           // unchanged text: nothing to do
p.noteDraft.text = "Update: planning for DC Dec 26";                              // newer note moves an auto date
assert.strictEqual(D.dcAuto(p), true); assert.strictEqual(p.discharge.edd, "2026-12-26");
p.discharge.edd = "2026-12-30"; p.discharge.eddManual = true;                     // typed by hand (dcDateSet)
p.noteDraft.text = "planning for DC Jan 2"; assert.strictEqual(D.dcAuto(p), false); assert.strictEqual(p.discharge.edd, "2026-12-30");
assert.strictEqual(D.dcAuto(mk({ discharge: { edd: "", eddManual: true }, admission: { raw: "planning for DC Dec 23" } })), false);   // cleared by hand stays cleared
const q = mk({ discharge: { edd: "2026-12-22" }, admission: { raw: "planning for DC Dec 23" } });                  // a date set before this feature is never overwritten
assert.strictEqual(D.dcAuto(q), false); assert.strictEqual(q.discharge.edd, "2026-12-22");
// badge + input
assert.strictEqual(D.dcBadge(mk()), "");
assert(/>DC Dec 23</.test(D.dcBadge(mk({ discharge: { edd: "2026-12-23" } }))));
// colour: today red, tomorrow orange, later gray, overdue red only while still admitted (T is today)
{ const day = (n) => { const d = new Date(T + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const tone = (n, status) => (D.dcBadge(mk({ status, discharge: { edd: day(n) } })).match(/dc-(today|tmrw)/) || ["", "gray"])[1];
  assert.deepStrictEqual([tone(0, "active"), tone(1, "active"), tone(2, "active"), tone(9, "active"), tone(-1, "active"), tone(-1, "discharged")], ["today", "tmrw", "gray", "gray", "today", "gray"]); }
assert(/type="date"[^>]*value="2026-12-23"/.test(D.dcInput(mk({ discharge: { edd: "2026-12-23" } }))));
// persistence: JSON round trip (localStorage, export / import, Drive file) keeps every field; a patient with no date still loads
const rt = JSON.parse(JSON.stringify({ patients: [p, q, mk()] })); assert.strictEqual(rt.patients[0].discharge.edd, "2026-12-30"); assert.strictEqual(rt.patients[0].discharge.eddManual, true);
assert.strictEqual(rt.patients[1].discharge.edd, "2026-12-22"); assert.strictEqual(D.dcBadge(rt.patients[2]), "");
// wiring: one store (discharge.edd) still read by ELOS / matrix; barrier tab label untouched; badge on banner + My patients
assert(/\$\{dcBadge\(p\)\}<\/div><\/div>`;\};/.test(html) && /Hospital day \$\{hd\}<\/span>`:''\}\$\{dcBadge\(p\)\}/.test(html));
assert(/VIEWS\.discharge=function\(p\)\{return dcCard\(p\)\+o\(p\);\}/.test(html) && /discharge','Discharge'\+barrierTag\(p\)/.test(html));
assert(/function save\(\)\{[^\n]*dcAuto\(cp\)/.test(html));
console.log("ok  Discharge Date");
