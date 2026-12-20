/* Per-problem "Watch out for & Do not miss" content (classic script, no DOM): window.PW + module.exports.
   Local rules first (UNVERIFIED decision support; check local protocols), enriched with the patient's abnormal labs, linked meds and vitals.
   generate(problemText, ctx) -> {rule, watch:[], miss:[]}; ctx = {labs:[{name,value,unit,flag,line}], meds:[{name,label,status}], vitals:{sbp,hr,temp,spo2,rr}}.
   Plain text only (no Markdown symbols). Wiring (Assistant "Full" gate, pill, popover, insert / acknowledge) is in tools/round/index.html. */
(function (root) {
  "use strict";
  const R = (s) => new RegExp(s, "i");
  const RULES = [
    { id: "ileus", cond: R("ogilvie|pseudo-?obstruction|ileus|\\bSBO\\b|bowel obstruction|dysmotility"),
      watch: ["Abdominal distension with pain, fever, peritonism or rising lactate: bowel ischemia or perforation", "Caecal diameter on X-ray above 9-10 cm or rapid growth: perforation risk", "Vomiting and aspiration risk; NG decompression output"],
      miss: ["Daily abdominal exam, X-ray or CT as needed, K / Mg / Phos (keep K above 4, Mg above 1)", "Stop or reconcile opioids, anticholinergics and GLP-1 agonists; start bowel regimen", "Ensure bowel movements and diet advance before discharge"],
      labs: [["potassium|^k$", "low K worsens ileus; replace to K 4 or more"], ["magnesium|^mg$", "low Mg worsens dysmotility"], ["lactate", "rising lactate: think ischemia"]],
      meds: [["morphine|hydromorphone|oxycodone|fentanyl|codeine|tramadol|methadone", "opioid slows the gut: reduce or reconcile"], ["oxybutynin|benztropine|amitriptyline|diphenhydramine|glycopyrr|loperamide", "anticholinergic: consider stopping"], ["glutide|tirzepatide|ozempic|mounjaro|trulicity|exenatide", "GLP-1 agonist slows motility: hold"]] },
    { id: "dm", cond: R("diabet|\\bDM\\b|\\bT[12]DM\\b|hyperglyc|\\bDKA\\b|\\bHHS\\b|hypoglyc"),
      watch: ["Hypoglycemia (glucose under 4 mmol/L): especially with poor intake, renal impairment, insulin or sulfonylurea", "Glucose over 20 with ketones, vomiting or drowsiness: DKA or HHS", "Steroids or tube feeds driving glucose up"],
      miss: ["Capillary glucose AC and HS; basal-bolus insulin if on a sliding scale only", "Hold metformin with AKI, contrast or lactate rise; hold SGLT2i if NPO or acutely unwell (euglycemic DKA)", "Review sulfonylurea dose before discharge (hypoglycemia on discharge); HbA1c if none in 3 months"],
      labs: [["glucose", "glucose out of range: adjust insulin"], ["creatinine|egfr", "renal function drives metformin and sulfonylurea safety"], ["a1c", "HbA1c guides the discharge regimen"]],
      meds: [["metformin", "review for AKI, contrast and lactate"], ["glyburide|glibenclamide|gliclazide|glimepiride|glipizide", "sulfonylurea: hypoglycemia risk, reduce or hold"], ["gliflozin|jardiance|forxiga|invokana", "SGLT2i: hold if NPO, volume down or acutely unwell"], ["insulin|glargine|lantus|toujeo|aspart|lispro|novorapid|humalog|\\bNPH\\b", "insulin: match dose to intake and renal function"], ["prednisone|dexamethasone|methylprednisolone|hydrocortisone", "steroid raises glucose: expect higher afternoon values"]] },
    { id: "lytes", cond: R("hyponat|hypernat|hyperkal|hypokal|hypomag|hypocalc|hypercalc|hypophos|electrolyte|\\bSIADH\\b"),
      watch: ["Hyperkalemia: ECG changes, weakness; treat early if K 6 or more or ECG changes", "Hyponatremia: confusion, seizure; correction faster than 8 mmol/L in 24 h risks osmotic demyelination", "Hypomagnesemia / hypokalemia: QT prolongation and arrhythmia on QT drugs"],
      miss: ["Repeat lytes at the interval the trend needs (q6-12h if correcting)", "Review offending drugs (ACEi / ARB, spironolactone, trimethoprim, diuretics, PPI, SSRI)", "Recheck after discharge-dose changes"],
      labs: [["sodium|^na$", "sodium out of range: watch correction rate"], ["potassium|^k$", "potassium out of range: ECG and repeat"], ["magnesium|^mg$", "magnesium low: replace with K"], ["calcium", "calcium out of range: check albumin / ionized"], ["phos", "phosphate out of range"]],
      meds: [["pril\\b|sartan|spironolactone|eplerenone|trimethoprim|bactrim", "raises K: hold or reconcile if K high"], ["furosemide|lasix|hydrochlorothiazide|\\bHCTZ\\b|chlorthalidone|indapamide|metolazone|bumetanide", "diuretic: can lower Na / K / Mg"], ["sertraline|citalopram|escitalopram|fluoxetine|paroxetine|carbamazepine|oxcarbazepine", "can cause hyponatremia"]] },
    { id: "sepsis", cond: R("sepsis|septic|bacteremia|pneumonia|\\bCAP\\b|\\bHAP\\b|\\bUTI\\b|pyelo|cellulitis|abscess|infection|cholangitis|diverticulitis"),
      watch: ["SBP under 90 or MAP under 65, new confusion, RR 22 or more, lactate above 2: sepsis, escalate early", "Rigors, rising WBC, new fever on antibiotics: source not controlled", "Antibiotic adverse effects: C. difficile, rash, AKI"],
      miss: ["Culture results at 48 h; narrow or stop antibiotics, set a stop date", "Source control (drain, line removal, imaging) and IV to PO switch", "Renal dose adjustment of antibiotics; discharge antibiotic course and follow-up"],
      labs: [["lactate", "lactate up: reassess perfusion"], ["wbc|white", "WBC out of range: trend daily"], ["creatinine|egfr", "adjust antibiotic dosing to renal function"], ["procalcitonin|crp", "inflammatory marker: trend"]],
      meds: [["vancomycin|gentamicin|tobramycin|piperacillin", "nephrotoxic: monitor creatinine and levels"], ["ceftriaxone|ciprofloxacin|levofloxacin|piperacillin|meropenem|cefazolin|ampicillin|amoxicillin|azithro", "antibiotic: set a review / stop date"]] },
    { id: "hf", cond: R("heart failure|\\bCHF\\b|\\bHFrEF\\b|\\bHFpEF\\b|cardiomyopathy|volume overload"),
      watch: ["Worsening dyspnea, orthopnea, hypoxia: decompensation", "SBP under 95, rising creatinine or K with diuresis and GDMT: over-diuresis or cardiorenal", "New arrhythmia (AF with RVR) or ischemia"],
      miss: ["Daily weights, strict I/O, BMP and Mg each morning", "Hold or reconcile NSAIDs, non-DHP CCB, thiazolidinediones; do not stop GDMT without a reason", "Dry weight, diuretic dose and 7-day follow-up on discharge"],
      labs: [["bnp", "natriuretic peptide: trend, not a single value"], ["potassium|^k$", "K affects diuretic and MRA / ACEi safety"], ["creatinine|egfr", "creatinine rise with diuresis: reassess volume"], ["troponin", "troponin: ischemia as precipitant"], ["magnesium|^mg$", "keep Mg up to prevent arrhythmia"]],
      meds: [["ibuprofen|naproxen|diclofenac|celecoxib|ketorolac|meloxicam", "NSAID worsens HF and kidney: stop"], ["diltiazem|verapamil", "non-DHP CCB in HFrEF: avoid"], ["pioglitazone", "fluid retention: avoid"], ["pril\\b|sartan|entresto|spironolactone|eplerenone|gliflozin|bisoprolol|metoprolol|carvedilol", "GDMT: continue unless SBP, K or Cr limits"]] },
    { id: "copd", cond: R("copd|emphysema|chronic bronchitis|asthma exacerbation"),
      watch: ["Rising work of breathing, drowsiness, CO2 retention: NIV or ICU review", "Over-oxygenation: target SpO2 88-92% if CO2 retainer", "Steroid effects: hyperglycemia, delirium"],
      miss: ["VBG if drowsy or SpO2 on high flow; steroid stop date (5 days)", "Inhaler technique and regimen at discharge; home O2 assessment", "Antibiotic only if purulent sputum / ventilated"],
      labs: [["bicarb|hco3|co2", "bicarbonate or CO2 high: chronic retention"], ["glucose", "steroid hyperglycemia"], ["eosin", "eosinophils guide ICS decisions"]],
      meds: [["morphine|hydromorphone|lorazepam|diazepam|clonazepam|zopiclone", "sedative / opioid can precipitate hypercapnia"], ["prednisone|dexamethasone|methylprednisolone", "steroid: set stop date, watch glucose"], ["metoprolol|propranolol|atenolol", "non-selective beta-blockers: caution"]] },
    { id: "aki", cond: R("\\bAKI\\b|acute kidney|acute renal|renal failure|\\bCKD\\b|creatinine"),
      watch: ["Oliguria, K 6 or more, acidosis, volume overload: urgent nephrology review", "Obstruction (bladder scan) and hypotension as reversible causes", "Contrast, nephrotoxins and hypovolemia on admission"],
      miss: ["Daily creatinine, K, bicarbonate; strict I/O, urine lytes and urinalysis", "Hold NSAIDs, ACEi / ARB, diuretics, metformin, SGLT2i; renally dose every drug", "Repeat creatinine within 1 week after discharge and tell the family doctor"],
      labs: [["creatinine", "creatinine: compare with baseline"], ["egfr", "eGFR: dose drugs to it"], ["potassium|^k$", "K: treat if 6 or more or ECG changes"], ["bicarb|hco3", "low bicarbonate: acidosis"], ["urea|bun", "urea trend"]],
      meds: [["ibuprofen|naproxen|diclofenac|celecoxib|ketorolac|meloxicam", "NSAID: stop"], ["pril\\b|sartan|spironolactone|eplerenone", "ACEi / ARB / MRA: hold during AKI"], ["metformin|gliflozin|jardiance|forxiga", "hold in AKI"], ["furosemide|lasix|hydrochlorothiazide|\\bHCTZ\\b|chlorthalidone|metolazone", "diuretic: hold if volume down"], ["vancomycin|gentamicin|tobramycin|piperacillin|trimethoprim|bactrim", "nephrotoxic or raises creatinine: review"]] },
    { id: "delirium", cond: R("delirium|confusion|encephalopathy|agitation|dementia"),
      watch: ["Acute change in attention or consciousness, fluctuating course: treat the cause, not just the behaviour", "Withdrawal (alcohol, benzodiazepines), hypoxia, hypoglycemia, retention, constipation, infection", "Falls, line pulling, aspiration with sedatives"],
      miss: ["Medication review: opioids, benzodiazepines, anticholinergics, steroids, sedative-hypnotics", "Glucose, Na, Ca, urea, TSH / B12 as needed; check bladder and bowels", "Sleep, glasses / hearing aids, mobilise; document baseline cognition for discharge"],
      labs: [["sodium|^na$", "sodium: a common cause"], ["calcium", "calcium: a common cause"], ["glucose", "glucose: a common cause"], ["urea|bun|creatinine", "uremia can contribute"], ["wbc|white", "infection as trigger"]],
      meds: [["lorazepam|diazepam|clonazepam|zopiclone|zolpidem|quetiapine|haloperidol|olanzapine", "sedative / antipsychotic: lowest dose, review daily"], ["diphenhydramine|dimenhydrinate|oxybutynin|amitriptyline|benztropine|hydroxyzine", "anticholinergic: stop"], ["morphine|hydromorphone|oxycodone|fentanyl|tramadol|codeine", "opioid: lowest dose"], ["prednisone|dexamethasone", "steroid: can cause delirium"]] }
  ];
  const clean = (s) => String(s == null ? "" : s).replace(/[`*#_]/g, "").replace(/\s+/g, " ").trim();
  const test = (re, s) => new RegExp(re, "i").test(String(s || ""));
  function match(text) { return RULES.filter((r) => r.cond.test(String(text || ""))); }
  function generate(text, ctx) {
    ctx = ctx || {};
    const rules = match(text), watch = [], miss = [];
    const push = (arr, s) => { s = clean(s); if (s && arr.indexOf(s) < 0) arr.push(s); };
    const labs = (ctx.labs || []).filter((l) => l && l.name), meds = (ctx.meds || []).filter((m) => m && m.name);
    rules.forEach((r) => {
      r.watch.forEach((s) => push(watch, s));
      r.labs.forEach(([re, why]) => labs.filter((l) => l.flag && !/^normal$/i.test(l.flag) && test(re, l.name)).forEach((l) => push(watch, "Abnormal " + (l.line || l.name + " " + l.value) + ": " + why)));
      meds.forEach((m) => r.meds.forEach(([re, why]) => { if (test(re, m.name)) push(watch, (m.label || m.name) + ": " + why + (m.status && m.status !== "active" ? " (" + m.status + ")" : "")); }));
      r.miss.forEach((s) => push(miss, s));
      meds.forEach((m) => r.meds.forEach(([re]) => { if (test(re, m.name) && (!m.status || m.status === "active")) push(miss, "Hold or reconcile " + (m.label || m.name) + " if it is not needed"); }));
    });
    const v = ctx.vitals || {};
    if (rules.length || watch.length) {
      if (+v.sbp && +v.sbp < 100) push(watch, "SBP " + v.sbp + ": hypotension, check volume status and hold antihypertensives");
      if (+v.spo2 && +v.spo2 < 90) push(watch, "SpO2 " + v.spo2 + "%: hypoxia, reassess and escalate");
      if (+v.temp && +v.temp >= 38.3) push(watch, "Temp " + v.temp + ": new fever, look for a source");
      if (+v.hr && +v.hr > 110) push(watch, "HR " + v.hr + ": tachycardia, look for sepsis, volume loss, arrhythmia or pain");
    }
    return { rule: rules.map((r) => r.id).join(","), watch: watch.slice(0, 10), miss: miss.slice(0, 10) };
  }
  /* plain bullets for the plan box: no Markdown symbols, skips lines already there */
  function insertText(plan, bullets) {
    const have = String(plan || "");
    const add = bullets.map((b) => "- " + clean(b)).filter((l) => l.length > 2 && have.indexOf(l) < 0);
    return add.length ? (have.replace(/\s+$/, "") + (have.trim() ? "\n" : "") + add.join("\n")) : have;
  }
  const api = { RULES, match, generate, insertText, clean };
  root.PW = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
