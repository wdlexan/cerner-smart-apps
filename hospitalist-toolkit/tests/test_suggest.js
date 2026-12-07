/* node tests/test_suggest.js */
const R = require("../suggest-rules.js");
let fail = 0;
const ok = (n, c, extra) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (c || !extra ? "" : "  -> " + extra)); };
const keys = (list) => list.map((x) => x.key);
const top = (list, n) => keys(list).slice(0, n || 3);

// ---- typed questions ----
let r = R.ask("Na 121 and confused, on HCTZ");
ok("Na 121 -> sodium tab first", (r[0] || {}).key === "hypona", top(r));
ok("Na 121 reason shows the value", /Sodium 121/.test(r[0].reasons.map((x) => x.text).join()), JSON.stringify(r[0].reasons));
ok("confused -> dementia/delirium also listed", keys(r).includes("dementia"), keys(r));
r = R.ask("which antibiotic for cellulitis with penicillin allergy");
ok("cellulitis + pen allergy -> antibiotic chooser first", (r[0] || {}).key === "abxmap", top(r));
r = R.ask("how much potassium do I give, K 2.9");
ok("K 2.9 -> electrolytes first", (r[0] || {}).key === "lytes", top(r));
r = R.ask("creatinine went from 80 to 190, low urine output");
ok("creatinine rise words -> AKI", (r[0] || {}).key === "aki", top(r));
r = R.ask("trop 85 chest pain, do they need DAPT?");
ok("trop + chest pain -> NSTEMI first", (r[0] || {}).key === "acs", top(r));
r = R.ask("SOB, leg swelling, NT-proBNP 4200, how much lasix");
ok("CHF words + BNP -> CHF first", (r[0] || {}).key === "chf", top(r));
r = R.ask("pH 7.18 HCO3 9 anion gap");
ok("acidosis -> acid-base first", (r[0] || {}).key === "acidbase", top(r));
r = R.ask("cirrhotic with tense ascites, should I tap for SBP");
ok("ascites -> liver first", (r[0] || {}).key === "liver", top(r));
r = R.ask("patient not improving, what am I missing");
ok("not improving -> diagnosis check", (r[0] || {}).key === "dx", top(r));
r = R.ask("which meds should I stop in this 88 year old");
ok("stop meds -> deprescribing", (r[0] || {}).key === "deprx", top(r));
r = R.ask("pleural effusion, when do I pull the chest tube");
ok("chest tube -> pleural", (r[0] || {}).key === "pleural", top(r));
r = R.ask("new onset seizure, can he drive");
ok("seizure + drive -> seizure", (r[0] || {}).key === "seizure", top(r));
r = R.ask("hip fracture going to OR tomorrow on apixaban");
ok("hip fracture -> hip pathway", (r[0] || {}).key === "hip", top(r));
r = R.ask("drowsy after hydromorphone, RR 8");
ok("drowsy on hydromorphone -> opioid safety", (r[0] || {}).key === "opioid", top(r));
ok("nothing typed -> nothing", R.ask("").length === 0);
ok("gibberish -> nothing", R.ask("zzqx blorp").length === 0);

r = R.ask("VBG pH 7.19 pCO2 24 HCO3 10, beta-hydroxybutyrate 5.4, anion gap 22, glucose 28.4");
ok("DKA numbers -> acid-base and diabetes on top", ["acidbase", "dm"].every((k) => top(r, 2).includes(k)), top(r));

// ---- negation in ER notes ----
r = R.ask("Denies chest pain. No fever. Presents with vomiting and distension, small bowel obstruction on CT.");
ok("denied chest pain not counted", !keys(r).includes("acs"), keys(r));
ok("SBO counted", (r[0] || {}).key === "sbo", top(r));

// ---- typed lab parsing and units ----
let L = R.labsFromText("Cr 2.1 mg/dL, glucose 450, trop 0.12, Hb 7.9");
ok("creat mg/dL -> µmol/L", Math.round(L.creat[0].v) === 186, L.creat[0].v);
ok("glucose 450 -> 25 mmol/L", Math.round(L.glucose[0].v) === 25, L.glucose[0].v);
ok("trop 0.12 ng/mL -> 120 ng/L", Math.round(L.trop[0].v) === 120, L.trop[0].v);
ok("Hb 7.9 g/dL -> 79 g/L", Math.round(L.hgb[0].v) === 79, L.hgb[0].v);
ok("40 mg furosemide is not a magnesium", !R.labsFromText("furosemide 40 mg IV BID").mg);

// ---- chart facts (FHIR) ----
const obs = (code, v, unit, daysAgo, display) => ({ resourceType: "Observation", status: "final", code: { coding: [{ system: "http://loinc.org", code, display }], text: display },
  valueQuantity: { value: v, unit }, effectiveDateTime: new Date(Date.now() - (daysAgo || 0) * 864e5).toISOString() });
const labs = R.labsFromObs([obs("2951-2", 124, "mmol/L", 0, "Sodium"), obs("2160-0", 160, "umol/L", 0, "Creatinine"), obs("2160-0", 85, "umol/L", 3, "Creatinine"),
  obs("33762-6", 5200, "ng/L", 0, "NT-proBNP"), obs("2823-3", 4.1, "mmol/L", 0, "Potassium"), obs("xx", 7.25, "", 0, "pH Venous")]);
r = R.suggest({ labs, conditions: ["Heart failure with reduced ejection fraction", "Type 2 diabetes mellitus"], meds: ["Hydromorphone 1 mg PO q4h PRN", "Insulin glargine 20 units", "Furosemide 40 mg IV"], age: 84 });
const k = keys(r);
ok("chart: sodium", k.includes("hypona"), k);
ok("chart: AKI from 85 -> 160", k.includes("aki") && /up from 85/.test(r.find((x) => x.key === "aki").reasons[0].text), JSON.stringify(r.find((x) => x.key === "aki")));
ok("chart: CHF from problem + BNP ranks first", (r[0] || {}).key === "chf", top(r));
ok("chart: normal K -> no electrolytes", !k.includes("lytes"), k);
ok("chart: pH by name", k.includes("acidbase"), k);
ok("chart: opioid", k.includes("opioid"), k);
ok("chart: diabetes", k.includes("dm"), k);
ok("every suggestion has a hint", r.every((x) => x.hint), r.filter((x) => !x.hint).map((x) => x.key));
const many = Array.from({ length: 12 }, (_, i) => "Drug" + i + " 10 mg");
ok("12 meds -> deprescribing", keys(R.suggest({ meds: many })).includes("deprx"));
ok("urine creatinine ignored", !R.labsFromObs([obs("zz", 9000, "umol/L", 0, "Creatinine urine")]).creat);

// ---- acid-base: inline and Key: Value formats, derived anion gap, broadened triggers ----
const abInline = "Admission labs:\npH 7.14, pCO2 52 mmHg, pO2 68 mmHg, HCO3 17 mmol/L, Lactate 2.8 mmol/L\nNa 136 mmol/L, K 4.9 mmol/L, Cl 105 mmol/L, HCO3 17 mmol/L\nAlbumin 28 g/L";
const abKV = "pH: 7.14\npCO2: 52\nHCO3: 17\nNa: 136\nCl: 105\nAlbumin: 28";
const noteSug = (t) => R.suggest({ labs: {}, text: t, textLabel: "Recent note mentions" });
[["inline", abInline], ["Key: Value", abKV]].forEach(([n, t]) => {
  const L2 = R.labsFromText(t);
  ok(n + ": AG derived 136-(105+17)=14", L2.ag && Math.round(L2.ag[0].v) === 14, JSON.stringify(L2.ag));
  ok(n + ": corrected AG 14+0.25*(40-28)=17", L2.agc && Math.round(L2.agc[0].v) === 17, JSON.stringify(L2.agc));
  const sg = noteSug(t), ab = sg.find((x) => x.key === "acidbase");
  ok(n + ": pasted note suggests Acid-base first", sg[0] && sg[0].key === "acidbase", sg.map((x) => x.key));
  ok(n + ": reason shows corrected AG", ab && /corrected for albumin/.test(ab.reasons.map((x) => x.text).join()), ab && JSON.stringify(ab.reasons));
});
ok("explicit AG wins over derived", R.labsFromText("Na 140 Cl 100 HCO3 20 anion gap 25").ag[0].v === 25);
ok("no albumin -> no corrected AG", !R.labsFromText("Na 136 Cl 105 HCO3 17").agc);
ok("albumin g/dL converted", R.labsFromText("albumin 2.8 g/dL").alb[0].v === 28);
ok("PaCO2 / PvCO2 parsed", R.labsFromText("PaCO2 52").pco2[0].v === 52 && R.labsFromText("PvCO2: 60").pco2[0].v === 60);
ok("Bicarbonate parsed", R.labsFromText("Bicarbonate 17").hco3[0].v === 17);
const one = (labs) => R.suggest({ labs }).some((x) => x.key === "acidbase");
const mk = (o) => { const L3 = {}; Object.keys(o).forEach((k) => (L3[k] = [{ v: o[k], t: 0 }])); return L3; };
ok("pH 7.34 triggers", one(mk({ ph: 7.34 })) && one(mk({ ph: 7.46 })));
ok("pH 7.40 does not", !one(mk({ ph: 7.40 })));
ok("PaCO2 46 / 34 trigger, 40 does not", one(mk({ pco2: 46 })) && one(mk({ pco2: 34 })) && !one(mk({ pco2: 40 })));
ok("HCO3 19 / 29 trigger, 20, 21 and 24 do not (HCO3 < 20 or > 28)", one(mk({ hco3: 19 })) && one(mk({ hco3: 29 })) && !one(mk({ hco3: 20 })) && !one(mk({ hco3: 28 })) && !one(mk({ hco3: 21 })) && !one(mk({ hco3: 24 })));
ok("AG 16 triggers, 15 does not (AG >= 16)", one(mk({ ag: 16 })) && !one(mk({ ag: 15 })));
ok("AG calculated from Na - (Cl + HCO3) = 16 triggers; hypercarbia in text triggers", one({ na: [{ v: 140, t: 0 }], cl: [{ v: 105, t: 0 }], hco3: [{ v: 19, t: 0 }] }) && R.suggest({ labs: {}, text: "Plan: hypercarbia, repeat gas" }).some((x) => x.key === "acidbase"));
ok("acidBaseInputs: chart first, note fills gaps, nothing missing is invented", (() => { const o = R.acidBaseInputs({ labs: mk({ ph: 7.21, hco3: 12 }), text: "pCO2 28, Na 138, Cl 100, K 4.1, albumin 30, lactate 5.1, glucose 24" }); return o.ph === 7.21 && o.hco3 === 12 && o.pco2 === 28 && o.na === 138 && o.cl === 100 && o.k === 4.1 && o.albumin === 30 && o.lactate === 5.1 && o.glucose === 24; })() && Object.keys(R.acidBaseInputs({ labs: mk({ ph: 7.3 }) })).join() === "ph");
ok("normal gas + lytes does not trigger", !noteSug("pH 7.40, pCO2 40, HCO3 24, Na 140, Cl 104, Albumin 40").some((x) => x.key === "acidbase"));
["acidosis", "alkalosis", "acid-base", "anion gap", "DKA", "ketoacidosis", "hypercapnia", "ABG", "VBG"].forEach((w) =>
  ok("text '" + w + "' triggers", noteSug("Plan: review " + w + " today").some((x) => x.key === "acidbase")));
ok("FHIR value wins over note text", (() => { const sg = R.suggest({ labs: mk({ ph: 7.40 }), text: "pH 7.14" }); const a = sg.find((x) => x.key === "acidbase"); return !a || !/7\.14/.test(a.reasons.map((x) => x.text).join()); })());

// ---- every topic points at a real toolkit tab ----
const shell = require("fs").readFileSync(__dirname + "/../shell.js", "utf8");
const tabKeys = Array.from(shell.matchAll(/\{ key: "([a-z0-9]+)"/g)).map((m) => m[1]);
const bad = R.TOPICS.map((t) => t.key).filter((x) => !tabKeys.includes(x));
ok("all topic keys exist in shell.js TOOLS", bad.length === 0, bad);

// ---- New fever tab: fever / febrile / T or Tmax at or above 38.0 ----
const hasFever = (q) => keys(R.ask(q)).includes("fever");
ok("fever word -> fever tab", hasFever("new fever on day 6 after hip surgery"));
ok("febrile -> fever tab", hasFever("febrile overnight, cultures sent"));
ok("Tmax >= 38.0°C -> fever tab", hasFever("Tmax >= 38.0°C overnight"));
ok("T >= 38.0 -> fever tab", hasFever("vitals: T >= 38.0, HR 104"));
ok("T 38.6 -> fever tab", hasFever("BP 120/70, T 38.6, HR 98"));
ok("Temp 38.0 exactly -> fever tab", hasFever("Temp 38.0 this morning"));
ok("Tmax 39.1 -> fever tab", hasFever("Tmax 39.1 in the last 24 h"));
ok("temp 37.9 -> no fever tab", !hasFever("Temp 37.9, HR 80"));
ok("Tmax 37.4 afebrile -> no fever tab", !hasFever("afebrile, Tmax 37.4"));
ok("no fever -> no fever tab", !hasFever("no fever or chills, eating well"));
ok("Tmax <= 37.8 -> no fever tab", !hasFever("Tmax <= 37.8"));
ok("Wt 39 kg / BP not read as a temperature", !hasFever("Wt 39 kg, BP 120/70"));
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
