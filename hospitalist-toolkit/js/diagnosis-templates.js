/* Diagnosis-based note templates for the Rounding notebook (tools/round/index.html, Daily notes tab).
   Plain script so the notebook page can load it with <script src>: it sets window.DIAGNOSIS_TEMPLATES and, under Node (tests), module.exports.
   Each template: id, title, keywords (matched as whole words, case-insensitive), category, body (bulleted; [__] = fill in).
   These are prompts for the physician to complete and edit, not orders or guidelines: check local protocols and the patient. */
(function (root) {
  const DIAGNOSIS_TEMPLATES = [
    { id: "chf", title: "CHF / Acute Decompensated Heart Failure", category: "Cardiovascular",
      keywords: ["chf", "heart failure", "hfref", "hfpef", "adhf", "volume overload"],
      body: [
        "- Type / trigger: [HFrEF / HFpEF], EF [__]%; trigger [__]",
        "- Volume: wt [__] kg (dry [__]), I/O [__], JVP / edema / crackles [__], O2 [__]",
        "- Diuresis: furosemide [__] mg IV [__]; target net [__] L/day; switch to PO when [__]",
        "- Monitor: daily weights, strict I/O, lytes + Cr daily (K, Mg)",
        "- GDMT: ACEi/ARB/ARNI [__], beta-blocker [__], MRA [__], SGLT2i [__]; hold if [__]",
        "- Tests: troponin / BNP [__], ECG [__], echo [__]",
        "- Plan: 2 g Na diet, fluid limit [__]; dry weight [__]; HF clinic follow-up [__]"].join("\n") },
    { id: "copd", title: "COPD Exacerbation", category: "Respiratory",
      keywords: ["copd", "aecopd", "chronic obstructive pulmonary disease"],
      body: [
        "- Trigger: [infection / other]; baseline O2 [__]; home inhalers [__]",
        "- Resp status: RR [__], SpO2 [__]% on [__] (target 88-92%), VBG pH / pCO2 [__]",
        "- Bronchodilators: salbutamol [__] +/- ipratropium [__] q[__]h",
        "- Steroids: prednisone 40 mg PO daily x5 days (day [__]/5)",
        "- Antibiotics if more purulent sputum / dyspnea: [__] day [__]/[__]",
        "- CXR [__]; NIV if pH < 7.35 with pCO2 > 45 [__]",
        "- Plan: wean O2, mobilize / PT, smoking cessation [__], discharge inhaler plan [__], follow-up [__]"].join("\n") },
    { id: "cap", title: "Community-Acquired Pneumonia", category: "Respiratory",
      keywords: ["cap", "pneumonia", "community-acquired pneumonia"],
      body: [
        "- Presentation: cough / fever / dyspnea x[__] d; CXR [__]; CURB-65 [__]",
        "- Resp: SpO2 [__]% on [__]; temp curve [__]",
        "- Antibiotics: [__] day [__]/[__] (IV to PO when afebrile, stable, eating)",
        "- Micro: blood cx [__], sputum [__], urine Ag (Legionella / pneumococcus) [__], resp viral [__]",
        "- Monitor: WBC [__], O2 requirement; repeat CXR if not improving",
        "- Complications: effusion / empyema [__], sepsis [__]",
        "- Plan: total [__] days; vaccines (flu / pneumococcal) [__]; follow-up CXR [__]; dispo [__]"].join("\n") },
    { id: "uti", title: "UTI / Urosepsis", category: "Infectious disease",
      keywords: ["uti", "urinary tract infection", "urosepsis", "pyelonephritis"],
      body: [
        "- Source: [cystitis / pyelonephritis / CAUTI / urosepsis]; symptoms [__]; sepsis features [__]",
        "- Labs: UA [__], urine cx [__], blood cx [__], lactate [__], Cr [__]",
        "- Antibiotics: [__] day [__]/[__]; adjust to susceptibilities [__]; prior resistant organism (ESBL) [__]",
        "- Obstruction / no response by 48-72 h: renal US or CT [__]; catheter [__]",
        "- Fluids [__]; renal dosing [__]",
        "- Plan: IV to PO when [__]; total [__] days; catheter removal [__]; dispo [__]"].join("\n") },
    { id: "aki", title: "Acute Kidney Injury", category: "Renal",
      keywords: ["aki", "acute kidney injury", "acute renal failure"],
      body: [
        "- Cr: baseline [__], peak [__], today [__]; UOP [__] mL/h; KDIGO stage [__]",
        "- Etiology: prerenal [__] / ATN [__] / obstructive [__] / intrinsic [__]; contributors (nephrotoxins, contrast, hypotension) [__]",
        "- Workup: UA + sediment [__], urine lytes / FeNa / FeUrea [__], bladder scan / renal US [__]",
        "- Mgmt: fluids [__]; hold ACEi / ARB / NSAIDs / metformin / diuretics [__]; renally dose meds [__]",
        "- Monitor: daily Cr, K, HCO3; strict I/O; daily weights",
        "- RRT indications (refractory K, acidosis, volume, uremia): [__]",
        "- Plan: nephrology if [__]; repeat Cr before discharge [__]"].join("\n") },
    { id: "delirium", title: "Acute Delirium", category: "Neurology / Psych",
      keywords: ["delirium", "encephalopathy", "acute confusion"],
      body: [
        "- Baseline cognition [__]; onset [__]; CAM [__]; [hypoactive / hyperactive]",
        "- Precipitants: infection [__], meds (anticholinergics, opioids, benzos) [__], pain [__], retention / constipation [__], lytes / Ca / glucose [__], hypoxia [__], withdrawal [__], sleep [__]",
        "- Workup: vitals + glucose, lytes / Ca, CBC, UA, ECG / CXR [__]; CT head if focal / fall [__]",
        "- Non-drug: reorient, glasses / hearing aids, sleep hygiene, mobilize, family at bedside, avoid restraints",
        "- Meds: stop deliriogenic drugs [__]; antipsychotic only if danger to self / others [__]",
        "- Plan: capacity [__]; cognitive follow-up / dispo [__]"].join("\n") },
    { id: "gib", title: "Upper/Lower GI Bleed", category: "Gastroenterology",
      keywords: ["gib", "gi bleed", "ugib", "lgib", "melena", "hematochezia"],
      body: [
        "- Presentation: [melena / hematochezia / hematemesis] x[__]; Hb [__] (baseline [__]); HR / BP [__]",
        "- Risk: Glasgow-Blatchford [__]; anticoagulant / antiplatelet / NSAID [__]; cirrhosis / varices [__]",
        "- Resus: 2 large-bore IVs, type & screen [__]; transfuse if Hb < [__]; hold anticoagulant [__]",
        "- Upper: IV PPI [__]; if varices suspected octreotide + antibiotic [__]; EGD [__]",
        "- Lower: colonoscopy [__]; CT angiography if unstable [__]",
        "- Monitor: Hb q[__]h, vitals, NPO until scope [__]",
        "- Plan: restart anticoagulant / ASA [__]; H. pylori [__]; dispo [__]"].join("\n") },
    { id: "dka", title: "Diabetic Ketoacidosis", category: "Endocrine",
      keywords: ["dka", "diabetic ketoacidosis"],
      body: [
        "- Precipitant: [infection / missed insulin / new diagnosis / other]; glucose [__], pH [__], HCO3 [__], AG [__], BHB [__], K [__]",
        "- Fluids: [__] mL/h; add dextrose when glucose < [__]",
        "- Insulin: IV [__] units/kg/h once K >= 3.3; glucose target [__]",
        "- Lytes: K replaced to 4-5 [__]; Phos / Mg [__]",
        "- Monitor: glucose q1h; lytes + VBG q[__]h until gap closed; strict I/O",
        "- Resolution: gap closed, HCO3 [__], eating; SC basal insulin overlapping infusion [__]",
        "- Plan: trigger workup (cultures, ECG, troponin, lipase) [__]; diabetes education, endocrine follow-up [__]"].join("\n") },
    { id: "cellulitis", title: "Cellulitis", category: "Infectious disease",
      keywords: ["cellulitis", "skin and soft tissue infection"],
      body: [
        "- Site / size [__]; borders marked [__]; onset [__]; purulence / abscess [__]; systemic signs [__]",
        "- Risk: DM [__], edema / venous disease [__]; necrotizing features (pain out of proportion, crepitus, bullae) [__]; bone involvement [__]",
        "- Antibiotics: [__] day [__]/[__]; MRSA coverage if [__]",
        "- Care: elevate, mark borders, I&D if abscess [__]; blood cx if febrile / systemic [__]",
        "- Imaging: US for abscess [__]; XR / MRI if bone concern [__]",
        "- Plan: IV to PO when improving [__]; total [__] days; edema / skin care [__]; follow-up [__]"].join("\n") },
    { id: "afib", title: "Atrial Fibrillation with RVR", category: "Cardiovascular",
      keywords: ["afib", "atrial fibrillation", "rvr", "flutter"],
      body: [
        "- Rhythm: onset [__]; HR [__]; BP [__]; precipitants (sepsis, thyrotoxicosis, PE, alcohol, lytes, post-op) [__]",
        "- Unstable (hypotension, ischemia, HF, altered LOC): synchronized cardioversion [__]",
        "- Rate control: metoprolol [__] / diltiazem [__] / digoxin [__]; target HR [__]",
        "- Tests: ECG, troponin [__], TSH [__], K / Mg [__], echo [__]",
        "- Stroke risk: CHA2DS2-VASc [__]; bleeding risk [__]; anticoagulation [__]",
        "- Rhythm control / cardioversion: [__] (onset < 48 h vs anticoagulated >= 3 wk or TEE)",
        "- Plan: telemetry; IV to PO rate control [__]; cardiology follow-up [__]"].join("\n") }
  ];
  root.DIAGNOSIS_TEMPLATES = DIAGNOSIS_TEMPLATES;
  if (typeof module !== "undefined" && module.exports) module.exports = { DIAGNOSIS_TEMPLATES };
})(typeof window !== "undefined" ? window : globalThis);
