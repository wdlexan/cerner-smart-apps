// Prior-lab lookback: planned-order detection, FHIR / parsed-lab lookup, recency status. Run: node tests/test_lab_lookback.js
const L = require("../js/lab-lookback.js");
let bad = 0; const ok = (n, c, x) => { console.log((c ? "ok   " : "FAIL ") + n); if (!c) { bad++; if (x !== undefined) console.log("     ", JSON.stringify(x)); } };
const d = (t) => L.detect(t).slice().sort().join(",");
ok("order / check phrasing", d("Plan to order B12") === "b12" && d("check ferritin") === "ferritin" && d("order TSH") === "tsh" && d("will check a1c") === "a1c" && d("order mag") === "mag" && d("check troponin") === "troponin" && d("order BNP") === "bnp" && d("order lactate") === "lactate" && d("check lipase") === "lipase" && d("order folate") === "folate");
ok("aliases normalise", d("order vit b12") === "b12" && d("order vitamin B-12 level") === "b12" && d("check HbA1c") === "a1c" && d("check hemoglobin A1c") === "a1c" && d("order NT-proBNP") === "bnp" && d("check magnesium") === "mag" && d("order vitamin D 25-OH") === "vitd");
ok("list in one clause", d("- check B12, folate and TSH in AM") === "b12,folate,tsh", d("- check B12, folate and TSH in AM"));
ok("not a plan: mention only / dose / negation", d("B12 was 210 last month") === "" && d("Mg 2 g IV x1") === "" && d("no need to check B12") === "" && d("AKI, no hematuria, will check ferritin") === "ferritin");
ok("clause ends at period / newline", d("Check lipase. Ferritin 40.") === "lipase" && d("order tsh\nferritin 40") === "tsh");
ok("whole words only", d("order magical") === "" && d("check a1cx") === "");
const labs = [{ name: "Vitamin B12", value: "150", unit: "pmol/L", flag: "Low", date: "2026-10-01", time: "08:00" }, { name: "Vitamin B12", value: "310", unit: "pmol/L", date: "2026-12-01", time: "07:10" }, { name: "Ferritin", value: "Pending", date: "2026-12-10" }, { name: "Magnesium", value: "0.8", unit: "mmol/L", date: "2026-12-16", time: "06:00" }];
const b = L.fromLabs(labs, "b12");
ok("parsed labs: newest wins, source labelled", b && b.value === "310" && b.date === "2026-12-01" && b.source === "Parsed Labs", b);
ok("pending result ignored", L.fromLabs(labs, "ferritin") === null);
const obs = [{ resourceType: "Observation", status: "final", code: { coding: [{ system: "http://loinc.org", code: "2132-9", display: "Vitamin B12" }] }, valueQuantity: { value: 280, unit: "pg/mL" }, effectiveDateTime: "2026-11-20T09:30:00Z" },
  { resourceType: "Observation", status: "final", code: { coding: [{ code: "2132-9" }] }, valueQuantity: { value: 190, unit: "pg/mL" }, effectiveDateTime: "2026-09-01T09:30:00Z" },
  { resourceType: "Observation", status: "cancelled", code: { coding: [{ code: "2132-9" }] }, valueQuantity: { value: 1, unit: "pg/mL" }, effectiveDateTime: "2026-12-05T09:30:00Z" }];
const f = L.fromObservations(obs, "b12");
ok("FHIR: newest by LOINC, cancelled skipped", f && f.value === "280" && f.source === "Cerner FHIR" && /^2026-11-20/.test(f.date), f);
ok("FHIR first, parsed fallback", L.pick(f, b).source === "Cerner FHIR" && L.pick(null, b).source === "Parsed Labs" && L.pick(null, null) === null);
const now = Date.parse("2026-12-17T12:00:00");
ok("slow lab: 16 d ago is recent in 90 d window", L.status(b, "b12", now, 90).state === "recent" && L.status(b, "b12", now, 90).days === 16);
ok("slow window is configurable: 27 d old is old at 7 d... recent at 30 d", L.status(f, "b12", now, 30).state === "recent" && L.status(b, "tsh", now, 7).state === "old");
ok("fast lab uses its own window (troponin 1 d)", (() => { const h = { at: now - 36 * 3600e3 }; return L.status(h, "troponin", now, 90).state === "old" && L.status({ at: now - 3 * 3600e3 }, "troponin", now, 90).state === "recent"; })());
ok("no result text", L.status(null, "b12", now, 90).text === "No prior result found in chart/labs");
ok("value text", L.valueText(b) === "310 pmol/L");
console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
