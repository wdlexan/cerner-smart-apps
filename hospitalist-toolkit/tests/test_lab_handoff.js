// Node test: js/lab-handoff.js (notebook / FHIR lab + blood-gas hand-off to the Acid-base and Electrolytes tabs) and the page wiring.
// Run from hospitalist-toolkit/: node tests/test_lab_handoff.js
const assert = require("assert"), fs = require("fs"), path = require("path");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const root = path.join(__dirname, "..");
const store = {}; globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
const LH = require("../js/lab-handoff.js"), AB = require("../tools/acidbase/rules.js"), LY = require("../tools/lytes/rules.js"), B = require("../js/tk-note-bridge.js");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

// ---- 1. the test VBG, inline units, straight through to the acid-base engine ----
const vbg = "ED: VBG pH 7.14, pCO2 24 mmHg, HCO3 9 mmol/L, Na 138, Cl 102, lactate 4.2 mmol/L. Vomiting x3 days.";
let v = LH.fromText(vbg);
ok(v.ph === 7.14 && v.pco2 === 24 && v.hco3 === 9 && v.na === 138 && v.cl === 102 && v.lactate === 4.2 && v.specimen === "venous", "VBG with inline units");
let p = LH.forTool("acidbase", v);
ok(JSON.stringify(Object.keys(p).sort()) === JSON.stringify(["cl", "hco3", "lactate", "na", "pco2", "ph", "specimen"]), "acidbase params: " + Object.keys(p));
const o = AB.interpret({ pH: p.ph, pCO2: p.pco2, HCO3: p.hco3, tCO2: p.hco3, Na: p.na, Cl: p.cl, lactate: p.lactate, specimen: p.specimen }, AB.classifyMeds([]));
ok(o.derived.AG === 27, "anion gap 138 - (102 + 9) = 27, got " + o.derived.AG);
ok(o.derived.expectedPCO2 && o.derived.expectedPCO2[0] === 20 && o.derived.expectedPCO2[1] === 24, "Winter's 1.5 x 9 + 8 = 21.5 +/- 2: " + JSON.stringify(o.derived.expectedPCO2));
ok(o.disorders.some((x) => /Metabolic acidosis/.test(x)) && o.disorders.some((x) => /High anion gap/i.test(x)), "primary disorder: " + o.disorders.join("; "));
ok(o.derived.deltaRatio != null, "delta ratio computed: " + o.derived.deltaRatio);

// ---- 2. units, orders, urine, negation ----
ok(LH.fromText("pCO2 3.2 kPa").pco2 === 24, "kPa -> mmHg");
ok(LH.fromText("glucose 180 mg/dL").glucose === 10 && LH.fromText("glucose 11.4").glucose === 11.4, "glucose mg/dL -> mmol/L");
ok(LH.fromText("Cr 1.8 mg/dL").cr === 159 && LH.fromText("creatinine 210 umol/L").cr === 210, "creatinine mg/dL -> umol/L");
ok(LH.fromText("albumin 2.8 g/dL").alb === 28, "albumin g/dL -> g/L");
ok(LH.fromText("Ca 8.0 mg/dL").ca === 2, "Ca mg/dL -> mmol/L");
ok(LH.fromText("Mg 1.1 mg/dL").mg === 0.45 && LH.fromText("Mg 0.45").mg === 0.45, "Mg mg/dL -> mmol/L");
ok(LH.fromText("PO4 1.2 mg/dL").po4 === 0.39, "PO4 mg/dL -> mmol/L");
ok(LH.fromText("corrected Ca 2.4, Ca 2.1").ca === 2.1, "corrected Ca skipped");
v = LH.fromText("Ca 2.05, iCa 1.02 mmol/L"); ok(v.ca === 2.05 && v.ica === 1.02, "total and ionized Ca kept apart");
ok(LH.fromText("ionized calcium 1.10").ica === 1.1 && LH.fromText("ionized calcium 1.10").ca === undefined, "ionized calcium not read as total");
ok(LH.fromText("Give Mg 2 g IV and K 40 mmol PO").mg === undefined && LH.fromText("Give Mg 2 g IV and K 40 mmol PO").k === undefined, "orders are not results");
ok(LH.fromText("Urine Na 20, urine pH 6.5, urine K 40").na === undefined && LH.fromText("urine pH 6.5").ph === undefined, "urine values skipped");
ok(LH.fromText("metoprolol 25 mg BID, K 3.1").k === 3.1, "mg as a unit is not magnesium");
ok(LH.fromText("pH 7.14").specimen === undefined, "no specimen invented");

// ---- 3. low K / Mg / PO4 admission note -> lytes ----
const note = "58F, anorexia nervosa, BMI 14, not eating for 5 days. Labs: K 2.9 mmol/L, Mg 0.48, PO4 0.35 mmol/L, Ca 2.05 (albumin 28 g/L), Cr 1.1 mg/dL, eGFR 52 mL/min, glucose 3.1 mmol/L. No alcohol use disorder.";
const pn = { id: "n1", name: "Test", labs: [], admission: { raw: note, problems: [{ text: "Hypokalemia", status: "Active" }] }, notes: [] };
p = LH.paramsFor("lytes", pn);
ok(p.k === 2.9 && p.mg === 0.48 && p.po4 === 0.35 && p.ca === 2.05 && p.albumin === 28 && p.cr === 97 && p.egfr === 52 && p.glucose === 3.1, "lytes params: " + JSON.stringify(p));
ok(/anorexia nervosa/.test(p.refeed) && !/alcohol/.test(p.refeed), "eating-disorder trigger carried, negated alcohol dropped: " + p.refeed);
const a = LY.assess({ K: p.k, phos: p.po4, Ca: p.ca, Mg: p.mg, albumin: p.albumin, creatinine: p.cr, age: 58, sex: "female" }, {}, [], ["anorexia nervosa"]);
ok(a.g.K.dir === "low" && a.g.phos.dir === "low" && a.g.Mg.dir === "low", "all three low");
ok(a.prob.malnutrition.length === 1, "malnutrition trigger on the problem list");

// ---- 4. data priority: FHIR first, notebook Labs next, note text last; gas stays atomic ----
const obs = (loinc, name, value, unit, t) => ({ resourceType: "Observation", status: "final", code: { coding: [{ code: loinc, display: name }] }, valueQuantity: { value, unit }, effectiveDateTime: t });
const fhir = [obs("2746-8", "pH of Venous blood", 7.2, "[pH]", "2026-12-07T10:00:00Z"), obs("2021-4", "pCO2 venous", 30, "mm[Hg]", "2026-12-07T10:00:00Z"), obs("2823-3", "Potassium", 3.0, "mmol/L", "2026-12-07T10:00:00Z"),
  obs("2823-3", "Potassium", 4.1, "mmol/L", "2026-12-05T10:00:00Z"), obs("2160-0", "Creatinine", 2.0, "mg/dL", "2026-12-07T10:00:00Z")];
const f = LH.fromObs(fhir);
ok(f.ph === 7.2 && f.pco2 === 30 && f.k === 3 && f.cr === 177, "FHIR obs: LOINC mapped, newest wins, units converted: " + JSON.stringify(f));
const pn2 = { id: "n2", labs: [{ name: "pH", value: "7.05", unit: "", date: "2026-12-06", time: "08:00" }, { name: "Bicarbonate", value: "6", unit: "mmol/L", date: "2026-12-06", time: "08:00" }, { name: "Potassium", value: "3.8", unit: "mmol/L", date: "2026-12-06" }], admission: { raw: "Mg 0.5" } };
p = LH.paramsFor("acidbase", pn2, { fhir: { observations: fhir } });
ok(p.ph === 7.2 && p.pco2 === 30 && p.hco3 === undefined, "FHIR gas wins whole: the notebook HCO3 6 is not mixed into FHIR pH 7.2: " + JSON.stringify(p));
p = LH.paramsFor("lytes", pn2, { fhir: { observations: fhir } });
ok(p.k === 3 && p.mg === 0.5 && p.cr === 177, "lytes: FHIR K, note Mg fills the gap");
p = LH.paramsFor("acidbase", pn2);
ok(p.ph === 7.05 && p.hco3 === 6 && p.k === 3.8, "no FHIR: notebook Labs list (gas from one sample)");
ok(Object.keys(LH.paramsFor("acidbase", { id: "x", admission: { raw: "feels well" } })).length === 0, "nothing found -> nothing invented");

// ---- 5. staging ----
ok(LH.stage("acidbase", { ph: 7.14 }) && JSON.parse(store.tk_active_acid_base_inputs).values.ph === 7.14 && JSON.parse(store.tk_active_acid_base_inputs).ts > 0, "stage acidbase");
ok(LH.stage("lytes", { k: 2.9 }) && JSON.parse(store.tk_active_lytes_inputs).values.k === 2.9, "stage lytes");
ok(!LH.stage("aki", { k: 1 }) && !LH.stage("lytes", {}), "other tools / empty not staged");

// ---- 6. plan bullets: no "Treat:", no parentheses; same rule as the note bridge ----
["- Treat: start KCl 40 mmol (5 days) (SABA gloss)", "Treatment - replace Mg (give slowly) 2 g IV", "* Repeat labs (6 h) later"].forEach((s) => ok(LH.clean(s) === B.cleanBullet(s), "clean parity: " + s));
ok(!/Treat|[()]/.test(LH.clean("Treat: Potassium (K) 2.9 (low)")), "no Treat: / parentheses");
let got = null; globalThis.TKNoteBridge = { applyToDailyNote: (x) => { got = x; return { ok: true, reason: "added", added: x.bullets, skipped: [] }; } };
const r = LH.insertPlan({ problem: "Electrolytes", bullets: ["Treat: replace K (oral) 40 mmol", "Anion gap 27", "Anion gap 27", ""] });
ok(r.ok && got.problem === "Electrolytes" && got.bullets[0] === "replace K 40 mmol", "insertPlan sends cleaned bullets: " + JSON.stringify(got.bullets));
ok(got.bullets.every((b) => !/Treat|[()]/.test(b)) && got.bullets.length === 2, "insertPlan bullets plain: " + JSON.stringify(got.bullets));
ok(LH.insertPlan({ bullets: [] }).reason === "empty", "empty insert refused");
delete globalThis.TKNoteBridge;

// ---- 7. page wiring ----
const shell = read("shell.js"), nbo = read("notebook-open.js"), idx = read("index.html"), rnd = read("tools/round/index.html"), sug = read("suggest.js"), sr = read("suggest-rules.js");
ok(/TKLabParams/.test(shell) && /labText/.test(shell) && /acidbase/.test(shell), "shell openModuleLink uses TKLabParams");
ok(/window\.TKLabParams/.test(nbo) && /stageLabs\(key, p\)/.test(nbo) && /TKFhirData\(\{ id: p\.id/.test(nbo) && /fr\.__labStaged/.test(nbo), "notebook-open: TKLabParams (FHIR first), TKOpenForNotebook + TKSyncNotebook staging");
ok(/js\/lab-handoff\.js/.test(idx) && /"js\/lab-handoff\.js"/.test(read("pocket-files.js")), "shell index.html + pocket file list load lab-handoff.js");
ok(/labText:lt/.test(rnd), "🧭 Open pill sends the live note text");
ok(/lytesInputs/.test(sug) && /lytesInputs/.test(sr), "Which tool? hands lytes values too");
["acidbase", "lytes"].forEach((t) => {
  const h = read("tools/" + t + "/index.html"), s = read("tools/" + t + "/app.js");
  ok(/Insert Electrolyte \/ Acid-Base Plan into B\.V\.S\.H\.B\./.test(h) && /id="bvshbBtn"/.test(h), t + ": button");
  ok(/lab-handoff\.js/.test(h) && /bvshbBtn"\)\.onclick/.test(s) && /HT_JUMP_TO/.test(s) && /URLSearchParams\(location\.search\)/.test(s), t + ": loads the helper, reads URL + postMessage");
  ok(/PREFILL/.test(s) && /storage/.test(s), t + ": storage hand-off");
});
ok(/refeedRisk/.test(read("tools/lytes/app.js")) && /Refeeding risk/.test(read("tools/lytes/app.js")), "lytes refeeding flag");
// the lytes refeeding rule, hand-checked on the values above
const m = read("tools/lytes/app.js").match(/function refeedRisk[\s\S]*?\n}\n/)[0];
const fmt = (k, x) => String(x), refeedRisk = new Function("fmt", "state", m + "; return refeedRisk;")(fmt, { hint: { refeed: [] } });
ok(refeedRisk({ K: 2.9, Mg: 0.48, phos: 0.35 }, { prob: {} }).lvl === "urgent", "3 low -> urgent refeeding flag");
ok(refeedRisk({ K: 3.0, Mg: 0.9, phos: 1.0 }, { prob: {} }) === null, "one low value, no trigger -> no flag");
ok(refeedRisk({ K: 3.0, Mg: 0.9, phos: 1.0 }, { prob: { malnutrition: ["anorexia nervosa"] } }).lvl === "urgent", "one low + eating disorder -> flag");
ok(refeedRisk({ K: 4.0, Mg: 0.9, phos: 1.0 }, { prob: { alcohol: ["alcohol use disorder"] } }).lvl === "action", "trigger alone -> reminder");
ok(refeedRisk({ K: 3.2, Mg: 0.6, phos: 1.0 }, { prob: {} }).lvl === "urgent", "K and Mg low -> flag");
console.log("test_lab_handoff: " + n + " checks passed");
// ---- 8. 🧭 Open pills fire on abnormal values written with their numbers ----
{ const ML = require("../js/module-deep-links.js"), ids = (t) => ML.scan(t).map((x) => x.link.id);
  ok(ids("pH 7.14, pCO2 24 mmHg, HCO3 9 mmol/L").some((i) => /acidbase/.test(i)), "pill: acidemic pH + low HCO3");
  ok(!ids("pH 7.40, HCO3 24").some((i) => /acidbase/.test(i)), "pill: normal gas does not fire");
  ok(ids("K 2.9, Mg 0.45, PO4 0.38").some((i) => /lytes/.test(i)), "pill: low K / Mg / PO4");
  ok(!ids("K 4.1, Mg 0.85, PO4 1.1").some((i) => /lytes/.test(i)), "pill: normal electrolytes do not fire");
  console.log("test_lab_handoff (pills): ok"); }

/* Mg false positive: "ondansetron 4 mg" is a dose, not serum magnesium (lab-handoff.js and suggest-rules.js) */
{ const H = require("../js/lab-handoff.js"), S = require("../suggest-rules.js"), a = require("assert");
  const note = "K 2.9, Cr 211, ondansetron 4 mg IV q8h PRN, hydromorphone mg 4 PO q4h";
  const h = H.fromText(note), t = S.labsFromText(note);
  a.strictEqual(h.k, 2.9); a.strictEqual(h.cr, 211); a.strictEqual(h.mg, undefined, "handoff: no Mg");
  a.strictEqual(t.k[0].v, 2.9); a.strictEqual(t.creat[0].v, 211); a.strictEqual(t.mg, undefined, "suggest-rules: no Mg");
  a.strictEqual(H.fromText("K 3.1, Mg 4").mg, undefined); a.strictEqual(S.labsFromText("K 3.1, Mg 4").mg, undefined);
  a.strictEqual(H.fromText("K 3.1, Mg 0.45").mg, 0.45); a.strictEqual(S.labsFromText("K 3.1, magnesium 0.45").mg[0].v, 0.45);
  a.strictEqual(S.labsFromText("Mg 0.5").mg[0].v, 0.5);
  console.log("test_lab_handoff (Mg dose false positive): ok"); }
