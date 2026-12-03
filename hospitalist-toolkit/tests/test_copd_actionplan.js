/* node tests/test_copd_actionplan.js - COPD Flare-Up Action Plan text / print html / discharge line */
const P = require("../tools/copd/actionplan.js"); let fail = 0;
const ok = (n, c) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n); };
const f = P.defaults({ name: "Jane Doe", today: "2026-12-03", regimen: "LABA + LAMA (single inhaler preferred)", homeO2: { qualifies: false }, gp: "Dr. Lee" });
ok("defaults", f.pred === "Prednisone 40 mg PO once daily x 5 days" && f.abx === "Doxycycline 100 mg PO BID x 5 days" && f.spo2 === "SpO2 88–92%" && f.date === "03-Dec-2026" && f.o2flow === "Not prescribed");
ok("provider", /Wayne A\. Dong.*250-819-0168/.test(f.provider));
ok("o2 flow placeholder when qualified", P.defaults({ homeO2: { qualifies: true } }).o2flow === "[__] L/min");
const t = P.text(f);
ok("text zones", /GREEN/.test(t) && /YELLOW/.test(t) && /RED/.test(t) && /811/.test(t) && /1-800-665-5864/.test(t) && /48 hours/.test(t) && /Dr\. Lee/.test(t));
ok("blank name shows [__]", /Patient: \[__\]/.test(P.text(P.defaults({ today: "2026-12-03" }))));
const h = P.html(Object.assign({}, f, { name: "<b>x</b>" }));
ok("html escapes + log table", !/<b>x<\/b>/.test(h) && /Flare-up log/.test(h) && /ED \/ hospital visit/.test(h) && /@media print|@page/.test(h));
const p = {}; P.applyLine(p, "one"); P.applyLine(p, "two");
ok("applyLine refreshes, no duplicate", p.discharge.custom.length === 1 && p.discharge.custom[0].text === "two");
ok("3 official links", P.LINKS.length === 3 && P.LINKS.every((l) => /^https:\/\//.test(l.url)));
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
