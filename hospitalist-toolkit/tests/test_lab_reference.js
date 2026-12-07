/* node tests/test_lab_reference.js - pasted labs with no H/L get flags from Canadian SI reference ranges (js/lab-reference.js); wired through mergeLabs in tools/round/index.html */
const fs = require("fs"), assert = require("assert");
const LR = require("../js/lab-reference.js"), R = require("../suggest-rules.js");
const src = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
// the real paste parsers + merge + abnormal test, taken from the page
let page;
try {
  const a = src.indexOf("let LAB_CTX=null;"), b = src.indexOf("function mergeLabs(");
  const mergeEnd = src.indexOf("/* ---- Clinical Safety Alerts", b);
  const body = "let LAB_SEX='';" + src.slice(a, mergeEnd) + "\nfunction labSame(x,l){return x.name.toLowerCase()===l.name.toLowerCase()&&x.date===l.date&&x.time===l.time&&x.value===l.value;}\nconst isAbn=l=>!!l.flag&&!/^normal$/i.test(l.flag);";
  page = new Function("addDays", "todayStr", "rbcAlertCheck", "labReflag", "window", "LabRef", body + "; return {parseLabs,spacedLabs,mergeLabs,isAbn};")(() => "2026-11-29", () => "2026-12-06", () => {}, () => ({}), { LabRef: LR }, LR);
} catch (e) { console.error("harness failed:", e.message); process.exit(1); }
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const L = (name, value, unit, extra) => Object.assign({ name, value: String(value), unit: unit || "", flag: "" }, extra);
const f = (name, value, unit, sex) => LR.flag(L(name, value, unit), { sex });

const DKA = `Labs (2026-12-06 08:15)
pH: 7.14
PaCO2: 52 mmHg
Carbon Dioxide Total: 17 mmol/L
Lactate: 4.2 mmol/L
Anion Gap: 22 mmol/L
Albumin: 28 g/L
Glucose: 28.4 mmol/L
Beta-hydroxybutyrate: 6.2 mmol/L
Creatinine: 148 umol/L`;
t("DKA / resp-acidosis paste: every abnormal value gets the right H or L through the real parser + mergeLabs; 'Abnormal only' sees them", () => {
  const p = { labs: [], sex: "" }, parsed = page.spacedLabs(DKA, "2026-12-06", "08:15"); assert.strictEqual(parsed.length, 9);
  assert.strictEqual(page.mergeLabs(p, parsed), 9);
  const got = Object.fromEntries(p.labs.map(l => [l.name, l.flag]));
  assert.deepStrictEqual(got, { pH: "Low", PaCO2: "High", "Carbon Dioxide Total": "Low", Lactate: "High", "Anion Gap": "High", Albumin: "Low", Glucose: "High", "Beta-hydroxybutyrate": "High", Creatinine: "High" });
  assert.strictEqual(p.labs.filter(page.isAbn).length, 9); assert(p.labs.every(l => l.autoFlag)); });
t("downstream: the same labs trigger the Acid-Base suggestion", () => {
  const p = { labs: [], sex: "" }; page.mergeLabs(p, page.spacedLabs(DKA, "2026-12-06", "08:15"));
  const obs = p.labs.map(l => ({ resourceType: "Observation", status: "final", code: { text: l.name }, valueQuantity: { value: parseFloat(l.value), unit: l.unit }, effectiveDateTime: "2026-12-06T08:15:00Z", interpretation: [{ coding: [{ code: l.flag[0] }] }] }));
  const keys = (R.suggest({ labs: R.labsFromObs(obs), conditions: [], meds: [], text: "" }) || []).map(x => x.key || x.tool);
  assert(keys.includes("acidbase"), "suggested: " + keys.join(",")); });
t("explicit flags are never overwritten; normal values stay unflagged; edited / own-range labs are left alone", () => {
  const a = L("Sodium", "128", "mmol/L", { flag: "Normal" }); assert.strictEqual(LR.apply(a), false); assert.strictEqual(a.flag, "Normal");
  const b = L("Sodium", "140", "mmol/L"); assert.strictEqual(LR.apply(b), false); assert.strictEqual(b.flag, "");
  assert.strictEqual(LR.apply(L("Sodium", "128", "mmol/L", { edited: true })), false); assert.strictEqual(LR.apply(L("Sodium", "128", "mmol/L", { rng: [130, 145] })), false);
  const c = page.spacedLabs("WBC   2026-12-03 06:15   18.4   x10^9/L   4.0-11.0", "2026-12-06", "")[0]; assert.strictEqual(c.flag, "High"); assert.deepStrictEqual(c.rng, [4, 11]);
  const d = page.spacedLabs("Hemoglobin: 118 g/L (115-165)", "2026-12-06", "")[0]; const p = { labs: [], sex: "" }; page.mergeLabs(p, [d]); assert.strictEqual(p.labs[0].flag, ""); });
t("every range in the list, both edges", () => {
  const E = [["pH", 7.34, "", "Low"], ["pH", 7.35, "", ""], ["pH", 7.45, "", ""], ["pH", 7.46, "", "High"],
    ["PaCO2", 34, "mmHg", "Low"], ["PaCO2", 35, "mmHg", ""], ["PaCO2", 45, "mmHg", ""], ["PaCO2", 46, "mmHg", "High"], ["PaCO2", 6.9, "kPa", "High"],
    ["PaO2", 79, "mmHg", "Low"], ["PaO2", 80, "mmHg", ""], ["PaO2", 100, "mmHg", ""],
    ["HCO3", 21, "mmol/L", "Low"], ["Bicarbonate", 22, "mmol/L", ""], ["Carbon Dioxide Total", 28, "mmol/L", ""], ["HCO3", 29, "mmol/L", "High"],
    ["Lactate", 2.0, "mmol/L", ""], ["Lactate", 2.1, "mmol/L", "High"], ["Sodium", 134, "mmol/L", "Low"], ["Sodium", 135, "mmol/L", ""], ["Sodium", 145, "mmol/L", ""], ["Sodium", 146, "mmol/L", "High"],
    ["Potassium", 3.4, "mmol/L", "Low"], ["Potassium", 3.5, "mmol/L", ""], ["Potassium", 5.0, "mmol/L", ""], ["Potassium", 5.1, "mmol/L", "High"],
    ["Chloride", 97, "mmol/L", "Low"], ["Chloride", 98, "mmol/L", ""], ["Chloride", 107, "mmol/L", ""], ["Chloride", 108, "mmol/L", "High"],
    ["Anion Gap", 7, "mmol/L", "Low"], ["Anion Gap", 8, "mmol/L", ""], ["Anion Gap", 14, "mmol/L", ""], ["Anion Gap", 15, "mmol/L", "High"],
    ["Albumin", 34, "g/L", "Low"], ["Albumin", 35, "g/L", ""], ["Albumin", 50, "g/L", ""], ["Albumin", 51, "g/L", "High"],
    ["Glucose", 3.8, "mmol/L", "Low"], ["Glucose", 3.9, "mmol/L", ""], ["Glucose", 11.0, "mmol/L", ""], ["Glucose", 11.1, "mmol/L", "High"],
    ["BHB", 0.5, "mmol/L", ""], ["BHB", 0.6, "mmol/L", "High"], ["Beta-hydroxybutyrate", 6.2, "mmol/L", "High"],
    ["Hemoglobin", 119, "g/L", "Low"], ["Hemoglobin", 120, "g/L", ""], ["Hb", 175, "g/L", ""], ["Hemoglobin", 176, "g/L", "High"],
    ["WBC", 3.9, "x10^9/L", "Low"], ["WBC", 4.0, "x10^9/L", ""], ["WBC", 11.0, "x10*9/L", ""], ["WBC", 11.1, "x10^9/L", "High"],
    ["Platelet Count", 149, "x10^9/L", "Low"], ["Platelet Count", 150, "x10^9/L", ""], ["Platelet Count", 400, "x10^9/L", ""], ["Platelet Count", 401, "x10^9/L", "High"]];
  E.forEach(([nm, v, u, want]) => assert.strictEqual(f(nm, v, u), want, `${nm} ${v} ${u}: want '${want}' got '${f(nm, v, u)}'`)); });
t("creatinine by sex (male 60-110, female 45-90, unknown 45-110)", () => {
  assert.strictEqual(f("Creatinine", 148, "umol/L", "M"), "High"); assert.strictEqual(f("Cr", 55, "umol/L", "Male"), "Low"); assert.strictEqual(f("Creatinine", 100, "umol/L", "F"), "High");
  assert.strictEqual(f("Creatinine", 100, "umol/L", "Male"), ""); assert.strictEqual(f("Creatinine", 40, "umol/L", "Female"), "Low"); assert.strictEqual(f("Creatinine", 100, "umol/L", ""), ""); assert.strictEqual(f("Creatinine", 111, "umol/L", ""), "High"); });
t("units: hemoglobin is g/L (g/dL converted, never read as g/L); mg/dL creatinine and glucose convert; unknown units give no flag", () => {
  assert.strictEqual(f("Hemoglobin", 11.5, "g/dL"), "Low"); assert.strictEqual(f("Hemoglobin", 11.5, ""), "Low"); assert.strictEqual(f("Hemoglobin", 13.5, "g/dL"), ""); assert.strictEqual(f("Hemoglobin", 95, "mmol/L"), "");
  assert.strictEqual(f("Creatinine", 1.7, "mg/dL"), "High"); assert.strictEqual(f("Glucose", 300, "mg/dL"), "High"); assert.strictEqual(f("Albumin", 2.8, "g/dL"), "Low"); assert.strictEqual(f("Sodium", 128, "furlongs"), ""); });
t("aliases work and look-alikes are excluded", () => {
  ["Carbon Dioxide Total", "HCO3", "Bicarbonate", "Total CO2", "tCO2"].forEach(nm => assert.strictEqual(f(nm, 17, "mmol/L"), "Low", nm));
  ["Beta-hydroxybutyrate", "Beta hydroxybutyrate", "BHB", "3-Hydroxybutyrate"].forEach(nm => assert.strictEqual(f(nm, 2, "mmol/L"), "High", nm));
  ["Hemoglobin A1c", "Mean Corpuscular Hemoglobin", "Creatinine Urine", "Sodium Urine", "Glucose Fluid", "Albumin/Creatinine Ratio", "pH Urine", "WBC Esterase", "Potassium Urine"].forEach(nm => assert.strictEqual(f(nm, 999, "x"), "", nm));
  assert.strictEqual(f("pCO2", 80, "mmHg"), ""); assert.strictEqual(f("pH Venous", 7.2, ""), "Low"); assert.strictEqual(f("Sodium", "<120", "mmol/L"), "Low"); assert.strictEqual(f("Sodium", ">150", "mmol/L"), "High"); assert.strictEqual(f("Sodium", "Pending", ""), ""); });
console.log(n + " groups passed");
