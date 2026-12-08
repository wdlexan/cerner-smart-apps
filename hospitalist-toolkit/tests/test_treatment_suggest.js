/* node tests/test_treatment_suggest.js  (from hospitalist-toolkit/) */
const TX = require("../js/treatment-suggest.js");
let fail = 0;
const ok = (n, c, extra) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (c || !extra ? "" : "  -> " + extra)); };
const lab = (name, value, date, unit) => ({ name, value: String(value), unit: unit || "", date: date || "2026-12-07", time: "08:00" });
const keys = (l) => l.map((x) => x.key);
const find = (l, k) => l.find((x) => x.key === k);
const pills = (it) => (it ? it.why.map((w) => w.t) : []);

// ---- medication holds ----
let r = TX.suggest({ meds: ["Ramipril", "Empagliflozin", "Metformin", "Apixaban"], labs: [lab("eGFR", 24), lab("Potassium", 5.8), lab("Lactate", 2.6)], vitals: { sbp: 92, dbp: 58 }, text: "" });
ok("ACEi hold fires (eGFR 24, K 5.8, BP 92)", !!find(r, "hold-acearb-ramipril"), keys(r));
ok("ACEi pills show AKI: eGFR 24 / K+ 5.8 / BP 92/58", ["AKI: eGFR 24", "K+ 5.8", "BP 92/58"].every((p) => pills(find(r, "hold-acearb-ramipril")).includes(p)), pills(find(r, "hold-acearb-ramipril")));
ok("SGLT2i hold fires on AKI + hypotension", !!find(r, "hold-sglt2-empagliflozin"));
ok("metformin hold fires (eGFR < 30 and lactate > 2.0)", pills(find(r, "hold-metformin")).includes("Lactate 2.6"), pills(find(r, "hold-metformin")));
ok("apixaban review fires on eGFR < 30", !!find(r, "hold-doac-apixaban"));
ok("amber for measured values", find(r, "hold-acearb-ramipril").why.every((w) => w.amb));
r = TX.suggest({ meds: ["Lisinopril", "Metformin"], labs: [lab("eGFR", 60), lab("Potassium", 4.1), lab("Lactate", 1.2)], vitals: { sbp: 128 }, text: "" });
ok("nothing fires when values are normal", r.length === 0, keys(r));
r = TX.suggest({ meds: ["Losartan"], labs: [lab("Potassium", 5.2)], vitals: { sbp: 130 }, text: "" });
ok("K 5.2 exactly -> ARB hold (>= 5.2)", !!find(r, "hold-acearb-losartan"));
r = TX.suggest({ meds: ["Metformin"], labs: [lab("Lactate", 2.0)], vitals: {}, text: "" });
ok("metformin: lactate 2.0 does NOT hold (needs > 2.0)", !find(r, "hold-metformin"));
r = TX.suggest({ meds: ["Dapagliflozin"], labs: [], vitals: { sbp: 120 }, text: "Admitted with sepsis, poor oral intake" });
ok("SGLT2i hold on sepsis + poor intake (grey pills)", !!find(r, "hold-sglt2-dapagliflozin") && find(r, "hold-sglt2-dapagliflozin").why.every((w) => !w.amb));
r = TX.suggest({ meds: ["Rivaroxaban"], labs: [lab("Creatinine", 80, "2026-12-05", "umol/L"), lab("Creatinine", 140, "2026-12-07", "umol/L")], vitals: {}, text: "" });
ok("acute Cr rise (80 -> 140) flags rivaroxaban review", !!find(r, "hold-doac-rivaroxaban"), keys(r));
r = TX.suggest({ meds: ["Ramipril"], labs: [lab("Creatinine", 300, "2026-12-07", "umol/L")], age: 78, sex: "F", vitals: {}, text: "" });
ok("eGFR calculated from Cr/age/sex when none reported", pills(find(r, "hold-acearb-ramipril")).some((p) => /^AKI: eGFR \d+ \(calc\)$/.test(p)), pills(find(r, "hold-acearb-ramipril")));

// ---- fluids & electrolytes ----
r = TX.suggest({ meds: [], labs: [lab("Potassium", 6.2)], vitals: { sbp: 92, dbp: 58 }, text: "" });
ok("bolus fires on SBP < 95", !!find(r, "fluid-bolus"));
ok("hyperkalemia (K 6.2) now comes from the lytes rules", r.some((x) => /^elec-hyperK-now/.test(x.key)) && !find(r, "hyperk"));
r = TX.suggest({ meds: [], labs: [lab("Potassium", 5.4)], vitals: { sbp: 120 }, text: "" });
ok("K 5.4 -> no protocol", !find(r, "hyperk"));
r = TX.suggest({ meds: [], labs: [lab("Lactate", 2.0)], vitals: { sbp: 120 }, text: "CHF exacerbation" });
ok("lactate 2.0 -> bolus, with an HF volume caution pill", !!find(r, "fluid-bolus") && pills(find(r, "fluid-bolus")).includes("HF: watch volume"), pills(find(r, "fluid-bolus")));

// ---- respiratory ----
r = TX.suggest({ meds: [], labs: [], vitals: { spo2: 86 }, pmhx: "COPD", text: "Wheezes bilaterally. COPD exacerbation." });
ok("COPD exacerbation -> prednisone + bronchodilators + SpO2 target", ["copd-steroid", "copd-bronch", "copd-spo2"].every((k) => find(r, k)), keys(r));
ok("prednisone wording", find(r, "copd-steroid").action === "Prednisone 40–50 mg PO daily × 5 days");
r = TX.suggest({ meds: ["Prednisone"], labs: [], vitals: {}, text: "COPD exacerbation" });
ok("already on a systemic steroid -> no duplicate steroid suggestion", !find(r, "copd-steroid") && !!find(r, "copd-bronch"));
r = TX.suggest({ meds: [], labs: [], vitals: { spo2: 85 }, text: "Acute pulmonary edema, hypoxic" });
ok("hypoxia without COPD -> no COPD steroid", !find(r, "copd-steroid"), keys(r));
r = TX.suggest({ meds: [], labs: [], vitals: {}, text: "CXR: right lower lobe consolidation. Community acquired pneumonia.", allergies: "Penicillin (rash)" });
ok("pneumonia + PCN allergy -> non-penicillin CAP reminder", !!find(r, "cap-nonpcn") && pills(find(r, "cap-nonpcn")).includes("PCN allergy"), keys(r));
r = TX.suggest({ meds: [], labs: [], vitals: {}, text: "No pneumonia on CXR.", allergies: "Penicillin" });
ok("negated pneumonia -> no reminder", !find(r, "cap-nonpcn"));
r = TX.suggest({ meds: [], abx: ["Doxycycline"], labs: [], vitals: {}, text: "pneumonia", allergies: "penicillin" });
ok("already on doxycycline -> no reminder", !find(r, "cap-nonpcn"));

// ---- cardiac & VTE ----
r = TX.suggest({ meds: [], labs: [], vitals: { hr: 128, sbp: 96, dbp: 60 }, text: "AFib with RVR" });
ok("AF RVR + SBP < 100 -> caution about IV BB/CCB", !!find(r, "af-caution"), keys(r));
r = TX.suggest({ meds: [], labs: [], vitals: { hr: 128, sbp: 118 }, text: "AFib with RVR" });
ok("AF RVR with SBP 118 -> no caution", !find(r, "af-caution"));
r = TX.suggest({ meds: [], labs: [lab("eGFR", 22)], vitals: { sbp: 120 }, text: "" });
ok("eGFR < 30, no anticoagulant -> UFH SC instead of LMWH", !!find(r, "vte-ufh") && /5,000 U SC q8–12h/.test(find(r, "vte-ufh").action), keys(r));
r = TX.suggest({ meds: ["Apixaban"], labs: [lab("eGFR", 22)], vitals: { sbp: 120 }, text: "" });
ok("on active apixaban -> no UFH yet", !find(r, "vte-ufh"));
r = TX.suggest({ meds: ["Apixaban"], labs: [lab("eGFR", 22)], vitals: { sbp: 120 }, text: "", held: ["hold-doac-apixaban"] });
ok("apixaban hold ticked -> UFH suggested", !!find(r, "vte-ufh"));
r = TX.suggest({ meds: [], labs: [lab("eGFR", 22)], vitals: { sbp: 120 }, text: "melena overnight" });
ok("active bleeding -> no UFH prophylaxis suggestion", !find(r, "vte-ufh"));

// ---- group order ----
r = TX.suggest({ meds: ["Ramipril"], labs: [lab("eGFR", 22), lab("Potassium", 5.8)], vitals: { sbp: 90, hr: 120 }, text: "AFib RVR. pneumonia. COPD exacerbation", allergies: "PCN" });
const gi = r.map((x) => TX.GROUPS.indexOf(x.group));
ok("items come out in group order", gi.every((v, i) => i === 0 || gi[i - 1] <= v), gi.join());

// ---- note line + Plan insertion ----
const it = find(TX.suggest({ meds: ["Ramipril"], labs: [lab("eGFR", 24)], vitals: {}, text: "" }), "hold-acearb-ramipril");
const line = TX.noteLine(it);
ok("note line = bare label, no Treat: prefix, no trigger text", line === "- Hold ramipril", line);
let s = TX.planSync("S: tired\nO: BP 92/58\n\nPlan:\n- Monitor Cr", line, true, false);
ok("goes under the existing Plan: heading", s.text === "S: tired\nO: BP 92/58\n\nPlan:\n- Monitor Cr\n" + line, JSON.stringify(s.text));
let s2 = TX.planSync(s.text, line, true, s.planMade);
ok("ticking twice does not duplicate", s2.text === s.text && s2.res === "");
let s3 = TX.planSync(s.text, line, false, s.planMade);
ok("unticking removes exactly that line", s3.text === "S: tired\nO: BP 92/58\n\nPlan:\n- Monitor Cr", JSON.stringify(s3.text));
let n1 = TX.planSync("S: tired\nO: BP 92/58", line, true, false);
ok("no Plan heading -> one is created at the end", n1.text === "S: tired\nO: BP 92/58\n\nPlan:\n" + line + "\n" && n1.planMade === true, JSON.stringify(n1.text));
let n2 = TX.planSync(n1.text, TX.noteLine({ action: "Target SpO2 88–92%", why: [] }), true, n1.planMade);
ok("second tick joins the same Plan block", (n2.text.match(/Plan:/g) || []).length === 1 && /- Hold ramipril\n- Target SpO2 88–92%/.test(n2.text), JSON.stringify(n2.text));
let n3 = TX.planSync(TX.planSync(n2.text, line, false, true).text, "- Target SpO2 88–92%", false, true);
ok("unticking everything removes the Plan heading we created", n3.text === "S: tired\nO: BP 92/58" && n3.planMade === false, JSON.stringify(n3.text));
let n4 = TX.planSync("# AKI: fluids\n  S:\n\nPlan:\n- Hold nephrotoxins\n\nDisposition:\n- Home Friday", line, true, false);
ok("insert stops before the next heading (Disposition:)", n4.text.indexOf(line) < n4.text.indexOf("Disposition:") && n4.text.indexOf(line) > n4.text.indexOf("Hold nephrotoxins"), JSON.stringify(n4.text));
let n5 = TX.planSync("Assessment and Plan\n# AKI: fluids\n# CHF: diurese", line, true, false);
ok("A&P-style heading takes the whole rest of the note", n5.text.endsWith(line), JSON.stringify(n5.text));
let n6 = TX.planSync("Plan:\n- Hold nephrotoxins", line, true, false);
let n7 = TX.planSync(n6.text, line, false, false);
ok("a hand-written Plan heading is never deleted", /^Plan:\n- Hold nephrotoxins$/.test(n7.text), JSON.stringify(n7.text));

ok("noteLine never carries the pills", !/\(|Treat:/.test(TX.noteLine(find(TX.suggest({ meds: [], labs: [], vitals: { spo2: 86 }, pmhx: "COPD", text: "COPD exacerbation wheezes" }), "copd-spo2"))));
// ---- adrenal insufficiency / occult adrenal crisis ----
const IV = "Stress-dose IV hydrocortisone 100 mg IV stat, then 50 mg IV q8h (or IV methylprednisolone if preferred)", ORAL = "Stress-dose oral prednisone 20–40 mg PO daily";
const ai = (o) => TX.suggest(Object.assign({ meds: [], labs: [], vitals: { sbp: 124 }, text: "" }, o));
r = ai({ text: "Known Addison disease", vitals: { sbp: 124 } });
ok("explicit Addison, stable -> oral stress-dose prednisone", !!find(r, "ai-oral-prednisone") && find(r, "ai-oral-prednisone").action === ORAL, keys(r));
for (const t of ["adrenal insufficiency", "adrenal crisis", "HPA axis suppression"]) ok("explicit: " + t, ai({ text: "History of " + t }).some((x) => /^ai-/.test(x.key)));
ok("adrenal crisis -> IV hydrocortisone", find(ai({ text: "Presumed adrenal crisis" }), "ai-iv-hydrocortisone").action === IV);
r = ai({ gcHist: "Prednisone 10 mg daily", vitals: { sbp: 88, dbp: 50 } });
ok("chronic steroid + SBP 88 -> IV hydrocortisone with exact label", !!find(r, "ai-iv-hydrocortisone") && find(r, "ai-iv-hydrocortisone").action === IV && !find(r, "ai-oral-prednisone"), keys(r));
ok("IV badge text", pills(find(r, "ai-iv-hydrocortisone")).includes("Chronic steroid + NPO/hypotension"), pills(find(r, "ai-iv-hydrocortisone")));
r = ai({ gcHist: "Prednisone 10 mg daily", text: "NPO for procedure, vomiting overnight" });
ok("chronic steroid + NPO/vomiting -> IV", !!find(r, "ai-iv-hydrocortisone"), keys(r));
r = ai({ gcHist: "Prednisone 10 mg daily", text: "COPD flare", labs: [lab("Sodium", 129)] });
ok("chronic steroid + Na 129, stable, taking PO -> oral prednisone", !!find(r, "ai-oral-prednisone") && !find(r, "ai-iv-hydrocortisone"), keys(r));
ok("oral badge text", pills(find(r, "ai-oral-prednisone")).includes("Chronic steroid + acute illness"), pills(find(r, "ai-oral-prednisone")));
r = ai({ gcHist: "Prednisone 10 mg daily", labs: [lab("Glucose", 3.2)] });
ok("unexplained glucose 3.2 + steroid -> oral", !!find(r, "ai-oral-prednisone"), keys(r));
r = ai({ gcHist: "Prednisone 10 mg daily", meds: ["Insulin glargine"], labs: [lab("Glucose", 3.2)] });
ok("glucose 3.2 explained by insulin -> no trigger", !find(r, "ai-oral-prednisone") && !find(r, "ai-iv-hydrocortisone"), keys(r));
r = ai({ gcHist: "Prednisone 10 mg daily", text: "Prednisone held since admission, pt eating well" });
ok("steroid held / missed alone, stable -> oral", !!find(r, "ai-oral-prednisone"), keys(r));
r = ai({ gcHist: "Prednisone 10 mg daily", labs: [lab("Sodium", 133)] });
ok("steroid + Na 133 (>= 132) -> nothing", !find(r, "ai-oral-prednisone") && !find(r, "ai-iv-hydrocortisone"), keys(r));
r = ai({ gcHist: "Prednisone 10 mg daily", vitals: { sbp: 120 }, text: "Stable" });
ok("chronic steroid alone, stable -> nothing", !find(r, "ai-oral-prednisone") && !find(r, "ai-iv-hydrocortisone"));
r = ai({ gcHist: "Symbicort inhaler (budesonide-formoterol)", vitals: { sbp: 85 } });
ok("inhaled budesonide + hypotension -> not treated as chronic steroid", !find(r, "ai-iv-hydrocortisone"));
r = ai({ text: "No adrenal insufficiency." });
ok("negated mention -> nothing", !r.some((x) => /^ai-/.test(x.key)));
ok("note line is the bare label (no prefix, no pills)", TX.noteLine(find(ai({ gcHist: "Prednisone", vitals: { sbp: 88 } }), "ai-iv-hydrocortisone")) === "- " + IV);
console.log(fail ? "\n" + fail + " FAILED" : "\nall passed");

// ---- hypokalemia (shared with the Electrolytes tab generator) ----
{
  const hk = (l) => l.filter((x) => /^elec-hypoK-/.test(x.key));
  let r = TX.suggest({ meds: [], labs: [lab("Potassium", 2.8)], vitals: {}, text: "Admission: hypokalemia, vomiting" });
  let h = hk(r);
  ok("hypoK: lab K 2.8 + word -> NOW items present", h.some((x) => x.group === "ELECTROLYTES (NOW)"), keys(r));
  ok("hypoK: ALSO group present", h.some((x) => x.group === "ELECTROLYTES (ALSO)"));
  ok("hypoK: no duplicate action lines when lab AND word both fire", new Set(h.map((x) => x.action)).size === h.length);
  ok("hypoK: both pills on one item", h[0].why.length === 2 && pills(h[0]).includes("K+ 2.8"));
  ok("hypoK: no 'Treat:' and no parentheses in actions", h.every((x) => !/Treat:|[()]/.test(x.action)), h.map((x) => x.action));
  ok("hypoK: note line is plain bullet", TX.noteLine(h[0]) === "- " + h[0].action);
  ok("hypoK: K-Dur / KCl dosing present", h.some((x) => /K-Dur|KCl/.test(x.action)));
  r = TX.suggest({ meds: [], labs: [lab("Potassium", 3.2)], vitals: {}, text: "" });
  ok("hypoK: lab alone (K 3.2) fires", hk(r).length > 0);
  r = TX.suggest({ meds: [], labs: [], vitals: {}, text: "Hypokalemia on admission" });
  ok("hypoK: word alone fires", hk(r).length > 0 && hk(r)[0].why.length === 1);
  r = TX.suggest({ meds: [], labs: [lab("Potassium", 4.1)], vitals: {}, text: "no hypokalemia" });
  ok("hypoK: normal K + negated word does not fire", hk(r).length === 0);
}
// ---- all electrolytes from the shared lytes rules ----
{
  const el = (l) => l.filter((x) => /^elec-/.test(x.key));
  let r = TX.suggest({ meds: ["Ondansetron 4 mg IV"], labs: [lab("Potassium", 6.2), lab("Magnesium", 0.5), lab("Phosphate", 0.4), lab("Calcium", 1.8), lab("Albumin", 40, "", "g/L"), lab("Sodium", 152)], vitals: {}, text: "ondansetron 4 mg IV q8h, calcium 1000 mg daily" });
  const e = el(r), has = (k) => e.some((x) => x.key.startsWith("elec-" + k + "-"));
  ok("K high / Mg low / PO4 low / Ca low / Na high each produce items", ["hyperK", "hypoMg", "hypoPhos", "hypoCa", "hyperNa"].every(has), e.map((x) => x.key));
  ok("no 'Treat:' and no parentheses on any electrolyte line", e.every((x) => !/Treat:|[()]/.test(x.action)));
  ok("Mg line is not repeated under phosphate", e.filter((x) => /^Magnesium sulfate/i.test(x.action)).length === 1 && !e.some((x) => /^Magnesium 0\.5:/.test(x.action)), e.map((x) => x.action));
  ok("amber pills carry the value", pills(e.find((x) => /^elec-hypoMg-now/.test(x.key))).includes("Mg 0.5"));
  r = TX.suggest({ meds: [], labs: [lab("Sodium", 125)], vitals: {}, text: "" });
  ok("hyponatremia (Na 125) produces sodium items", el(r).length > 0 && el(r).every((x) => x.why[0].t === "Na+ 125"));
  r = TX.suggest({ meds: [], labs: [], vitals: {}, text: "K 4.0, Mg 4 mg PO, Na 4, ondansetron 4 mg" });
  ok("doses / impossible numbers produce no electrolyte items", el(r).length === 0, el(r).map((x) => x.key));
  r = TX.suggest({ meds: [], labs: [lab("Calcium", 2.3), lab("Potassium", 4.2), lab("Sodium", 140), lab("Magnesium", 0.85), lab("Phosphate", 1.0)], vitals: {}, text: "" });
  ok("normal electrolytes: nothing", el(r).length === 0);
}
process.exit(fail ? 1 : 0);
