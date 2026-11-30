/* node tests/test_rbc.js  - hand-worked checks of the red cell transfusion rules and the made-up patients */
const R = require("../tools/rbc/rules.js");
const C = require("../tools/rbc/chart.js");
global.window = {}; require("../tools/rbc/samples.js");
let fail = 0;
const ok = (n, c, extra) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (c || extra == null ? "" : "  -> " + JSON.stringify(extra))); };
const eq = (n, g, w) => { const o = g === w; if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + JSON.stringify(g) + ", want " + JSON.stringify(w)); };

// thresholds
eq("general 70", R.pickThreshold({}).thr, 70);
eq("user general 80", R.pickThreshold({}, 80).thr, 80);
eq("CVD 80", R.pickThreshold({ cvd: true }).thr, 80);
eq("ACS 100", R.pickThreshold({ acs: true, cvd: true }).thr, 100);
eq("cardiac surgery 75", R.pickThreshold({ cardsurg: true }).thr, 75);
eq("brain injury 90", R.pickThreshold({ brain: true }).thr, 90);
eq("highest wins: ortho + ugib -> 80", R.pickThreshold({ ortho: true, ugib: true }).thr, 80);
eq("varices cap", R.pickThreshold({ varices: true }).cap, 90);
// decisions
eq("76, general -> not", R.decide({ hb: 76, sel: {} }).level, "not");
eq("72, general -> watch (within 5)", R.decide({ hb: 72, sel: {} }).level, "watch");
eq("68, general -> give", R.decide({ hb: 68, sel: {} }).level, "give");
eq("76, CVD -> give", R.decide({ hb: 76, sel: { cvd: true } }).level, "give");
eq("90, general + chest pain -> consider", R.decide({ hb: 90, sel: {}, sym: { chestpain: true } }).level, "consider");
eq("bleeding -> urgent regardless of Hb", R.decide({ hb: 110, sel: {}, bleedingNow: true }).level, "urgent");
eq("palliative no symptoms -> not", R.decide({ hb: 60, sel: { palliative: true } }).level, "not");
eq("palliative with dyspnea, 60 -> give", R.decide({ hb: 60, sel: { palliative: true }, sym: { dyspnea: true } }).level, "give");
ok("sickle cell -> hematology warning", R.decide({ hb: 65, sel: { sickle: true } }).cave.some((c) => /hematology/.test(c)));
ok("drop 25 in 24 h -> bleeding warning", R.decide({ hb: 75, sel: {}, drop24: 25 }).cave.some((c) => /bleeding or hemolysis/.test(c)));
ok("give + TACO -> slow rate line", R.decide({ hb: 65, sel: {}, tacoRisk: "age > 65" }).doList.some((c) => /TACO/.test(c)));
eq("no Hb -> info", R.decide({ hb: null, sel: {} }).level, "info");
// trend
eq("drop24", R.trend([{ t: 0, v: 100 }, { t: 10 * 36e5, v: 90 }, { t: 20 * 36e5, v: 78 }]).drop24, 22);
// irradiation
ok("bendamustine -> irradiate", /bendamustine/i.test(R.irradiate(["Bendamustine 70 mg/m2 IV"], [])));
ok("Hodgkin -> irradiate", !!R.irradiate([], ["Hodgkin lymphoma"]));
eq("no trigger -> no irradiate", R.irradiate(["Ceftriaxone 1 g IV"], ["Pneumonia"]), "");
// Hb units
const g = C.parse({ patient: {}, obs: [{ resourceType: "Observation", status: "final", code: { text: "Hemoglobin" }, effectiveDateTime: new Date().toISOString(), valueQuantity: { value: 7.4, unit: "g/dL" } },
  { resourceType: "Observation", status: "final", code: { text: "Hemoglobin A1c" }, effectiveDateTime: new Date().toISOString(), valueQuantity: { value: 7.1, unit: "%" } }] });
eq("g/dL converted to g/L, A1c ignored", JSON.stringify(g.l.hb.map((x) => x.v)), "[74]");

// made-up patients, as the page would read them (situations from the problem list, symptoms/bleeding from sit)
const now = Date.now();
window.RBC_SAMPLES.forEach((s, i) => {
  const f = C.parse(s.build(now), { now }), P = (k) => !!f.prob[k];
  const sel = { acs: P("acs"), cvd: P("cad") || P("hf") || P("stroke") || P("pad"), ortho: P("hip"), cardsurg: P("cardsurg"), varices: P("varices"), ugib: P("ugib") && !P("varices"),
    brain: P("brain"), icu: P("sepsis"), heme: P("heme") || f.cls.chemo.length > 0, palliative: P("palliative"), sickle: P("sickle") };
  const tr = R.trend(f.l.hb, now);
  const egfr = C.ckdepi(f.age, f.sex, (C.latest(f.l.cr) || {}).v);
  const taco = R.taco({ age: f.age, hf: P("hf"), egfr, ckd: P("ckd"), o2: !!C.latest(f.v.flow, C.DAY, now) });
  const irr = R.irradiate(f.allMeds, f.probText);
  const d = R.decide({ hb: tr.last.v, sel, sym: (s.sit && s.sit.sym) || {}, bleedingNow: !!(s.sit && s.sit.bleeding), drop24: tr.drop24, tacoRisk: taco.length >= 2 ? taco.join(", ") : "", irradiate: irr });
  const L = String.fromCharCode(65 + i);
  if (s.expect.level) eq(L + " level", d.level, s.expect.level);
  if (s.expect.thr) eq(L + " threshold", d.th.thr, s.expect.thr);
  if (s.expect.irr) ok(L + " irradiated", !!irr);
  if (s.expect.taco) ok(L + " TACO", taco.length >= 2, taco);
});
console.log(fail ? fail + " FAILED" : "all passed");
process.exit(fail ? 1 : 0);
