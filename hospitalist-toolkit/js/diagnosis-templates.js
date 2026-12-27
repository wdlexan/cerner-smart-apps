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
        "- Monitor: daily weights, strict I/O, lytes + Cr daily: K [__], Mg [__], Cr [__]",
        "- GDMT: ACEi/ARB/ARNI [__], beta-blocker [__], MRA [__], SGLT2i [__]; hold if [__]",
        "- [ ] [Sick-Day Hold: SGLT2i / ACEi-ARB / NSAID]",
        "- [ ] [Target K+ >= 4.0, Mg2+ >= 0.85]",
        "- Tests: troponin [__], BNP / NT-proBNP [__], ECG [__], echo [__]",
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
        "- Antibiotics: [__] day [__]/[__] [Stop Date: ___ | Day _/_] (IV to PO when afebrile, stable, eating)",
        "- [ ] PPI check: if a PPI is listed without a GI bleed / ulcer indication, stop or de-prescribe",
        "- Micro: blood cx [__], sputum [__], urine Ag (Legionella / pneumococcus) [__], resp viral [__]",
        "- Monitor: WBC [__], O2 requirement; repeat CXR if not improving",
        "- Complications: effusion / empyema [__], sepsis [__]",
        "- Plan: total [__] days; vaccines (flu / pneumococcal) [__]; follow-up CXR [__]; dispo [__]"].join("\n") },
    { id: "uti", title: "UTI / Urosepsis", category: "Infectious disease",
      keywords: ["uti", "urinary tract infection", "urosepsis", "pyelonephritis"],
      body: [
        "- Source: [cystitis / pyelonephritis / CAUTI / urosepsis]; symptoms [__]; sepsis features [__]",
        "- Labs: UA [__], urine cx [__], blood cx [__], lactate [__], Cr [__]",
        "- Antibiotics: [__] day [__]/[__] [Stop Date: ___ | Day _/_]; adjust to susceptibilities [__]; prior resistant organism (ESBL) [__]",
        "- [ ] PPI check: if a PPI is listed without a GI bleed / ulcer indication, stop or de-prescribe",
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
        "- [ ] [Sick-Day Hold: SGLT2i / ACEi-ARB / NSAID]",
        "- [ ] [Target K+ >= 4.0, Mg2+ >= 0.85]",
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
        "- [ ] Review/Hold FRIDs (opioids, benzos, anticholinergics, sedatives, antipsychotics)",
        "- [ ] Orthostatic vitals",
        "- [ ] Bladder scan / Bowel protocol",
        "- [ ] Hip protectors / PT mobility",
        "- Plan: capacity [__]; cognitive follow-up / dispo [__]"].join("\n") },
    { id: "falls", title: "Falls / High Fall Risk", category: "Neurology / Psych",
      keywords: ["falls", "fall risk", "recurrent falls", "post-fall", "fell"],
      body: [
        "- Event: mechanism [__]; syncope / prodrome [__]; head strike [__]; on anticoagulant [__]; injuries [__]",
        "- Workup: orthostatics, glucose, ECG [__]; CT head / c-spine if indicated [__]; hip / limb imaging [__]",
        "- [ ] Review/Hold FRIDs (opioids, benzos, anticholinergics, sedatives, antipsychotics)",
        "- [ ] Orthostatic vitals",
        "- [ ] Bladder scan / Bowel protocol",
        "- [ ] Hip protectors / PT mobility",
        "- Plan: bed alarm / fall bundle [__]; vitamin D / bone health [__]; PT / OT [__]; home safety / dispo [__]"].join("\n") },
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
    { id: "cirrhosis", title: "Cirrhosis and Complications", category: "Gastroenterology",
      keywords: ["cirrhosis", "cirrhotic", "hepatic encephalopathy", "spontaneous bacterial peritonitis", "variceal bleed", "esophageal varices", "portal hypertension", "hepatorenal syndrome", "hepatic hydrothorax"],
      body: [
        "- Severity: Child-Pugh [A/B/C], MELD 3.0 [__], etiology [alcohol / MASH / HBV / HCV / autoimmune / cholestatic]",
        "- Baseline workup & monitoring:",
        "- Labs: CBC, INR, Cr, Na, K, Cl, HCO3, bilirubin, ALT, AST, ALP, GGT, albumin, lactate",
        "- Calculate MELD 3.0 and Child-Pugh score; trend daily weights, strict I/Os, MAP",
        "- Stop hepatotoxins, alcohol, NSAIDs, ACEi/ARB in ascites/hypotension; review meds for hepatic dosing",
        "- Screen for HCC with RUQ US q6m (triple-phase CT/MRI if abnormal); nutrition consult (protein 1.2-1.5 g/kg/day, avoid fasting)",
        "- 1. Ascites & Spontaneous Bacterial Peritonitis (SBP):",
        "- Diagnostic paracentesis for all new-onset ascites, GI bleed, fever, HE, shock, or worsening Cr/LFTs",
        "- Send ascitic fluid: cell count + diff, total protein, albumin (calc SAAG = serum albumin - ascitic albumin), Gram stain, bedside aerobic/anaerobic blood culture bottles BEFORE antibiotics",
        "- SBP (PMN >= 250/mm3): start IV cefotaxime 2 g q8h or ceftriaxone; repeat paracentesis at 48h if non-improving; consider secondary prophylaxis (norfloxacin or TMP-SMX)",
        "- SBP: IV albumin 1.5 g/kg on day 1 and 1 g/kg on day 3, particularly with renal or significant liver dysfunction",
        "- Diuretics: sodium < 2000 mg/day; spironolactone + furosemide (100 mg : 40 mg ratio), adjust for K, Na, Cr",
        "- Large-volume paracentesis (> 5 L): give albumin 6-8 g per L removed",
        "- Refractory ascites: evaluate NSBB hypotension risk, consider TIPS / transplant referral",
        "- 2. Hepatic Encephalopathy (HE):",
        "- Clinical diagnosis; grade West Haven 0-4, check asterixis",
        "- Hunt & treat precipitants: infection/SBP, GI bleed, constipation, dehydration/AKI, electrolyte derangement (hypokalemia), sedatives/benzodiazepines/opioids, alcohol",
        "- Lactulose 15-30 mL PO/PR titrated to 2-3 soft BMs/day (avoid diarrhea/hypovolemia)",
        "- Add rifaximin 550 mg PO BID for recurrent HE or lactulose failure (BC PharmaCare SA: HLTH 5483)",
        "- Hold driving privileges until cleared; avoid sedatives",
        "- 3. Varices & Portal Hypertension:",
        "- Screening/surveillance EGD (yearly if Child-Pugh B/C; q2-3y if compensated)",
        "- Primary/secondary prophylaxis: NSBB (carvedilol 6.25-25 mg/day preferred, monitor BP/HR/AKI in refractory ascites)",
        "- Acute variceal bleed: 2 large-bore IVs, airway protection, restrictive transfusion (target Hg 70-80 g/L), IV octreotide, IV ceftriaxone, urgent EGD banding within 12h; salvage TIPS if refractory",
        "- 4. Hepatorenal Syndrome (HRS-AKI) & Hyponatremia:",
        "- Hold diuretics, nephrotoxins, NSBBs, ACEi/ARBs; volume challenge with IV albumin 1 g/kg (max 100 g/day) x 48h if no overt overload",
        "- Rule out intrinsic renal disease (U/A, renal US) and pre-renal hypovolemia",
        "- Consider midodrine + octreotide (or terlipressin/norepinephrine per ICU) if persistent HRS-AKI; early hepatology/transplant referral",
        "- 5. Hepatic Hydrothorax & Other Complications:",
        "- Avoid chest tube placement in hepatic hydrothorax; manage with Na restriction, diuretics, therapeutic thoracentesis, TIPS if refractory",
        "- Consider early GI/Hepatology and Liver Transplant referral for decompensation (ascites, HE, variceal bleed, HRS, MELD 3.0)",
        "- Consider palliative care consult for refractory decompensation if not a transplant candidate"].join("\n") },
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
        "- Antibiotics: [__] day [__]/[__] [Stop Date: ___ | Day _/_]; MRSA coverage if [__]",
        "- [ ] PPI check: if a PPI is listed without a GI bleed / ulcer indication, stop or de-prescribe",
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
        "- Plan: telemetry; IV to PO rate control [__]; cardiology follow-up [__]"].join("\n") },
    { id: "fn", title: "Febrile Neutropenia", category: "Oncology",
      referenceLabel: "BC Cancer: Febrile Neutropenia", referenceUrl: "http://www.bccancer.bc.ca/health-professionals/clinical-resources/cancer-management-manual/symptom-management/febrile-neutropenia",
      keywords: ["febrile neutropenia", "neutropenic fever", "neutropenic sepsis", "neutropenia"],
      body: [
        "- Febrile Neutropenia (ANC: [__], Tmax: [__]): MASCC Score [__]/26 ([__]).",
        "- Workup: Blood cultures x2 sets (peripheral + line lumens), urine culture, lactate, CXR pending/reviewed.",
        "- Plan: Empiric antipseudomonal IV therapy ([__]), daily CBC/diff, strict neutropenic precautions (no rectal exams/temps/suppositories), monitor for count recovery. [Stop Date: ___ | Day _/_]",
        "- [ ] PPI check: if a PPI is listed without a GI bleed / ulcer indication, stop or de-prescribe"].join("\n") },
    { id: "sepsis", title: "Sepsis and Septic Shock", label: "Sepsis / Septic Shock", category: "Infectious disease",
      keywords: ["sepsis", "septic shock", "septic", "bacteremia", "bacteraemia"],
      body: [
        "- Sepsis / septic shock (source: [__]): qSOFA [__]/3, SIRS [__]/4; BP [__] (MAP [__]), HR [__], RR [__], T [__], SpO2 [__]% on [__]; lactate [__]",
        "- Resuscitation: 30 mL/kg crystalloid [__] mL within 3 h if SBP < 90 / MAP < 65 / lactate >= 4; repeat lactate in 2-4 h [__]; reassess volume status and urine output [__]",
        "- Pressors: norepinephrine if MAP < 65 despite fluids [__]; central / arterial line [__]; consider hydrocortisone 50 mg IV q6h if refractory [__]; adrenal insufficiency considered [__]",
        "- Cultures before antibiotics: blood x2 [__], urine [__], sputum [__], wound / other [__]; source control [__]",
        "- Antibiotics: [__] started [__] (within 1 h if shock) day [__]/[__] [Stop Date: ___ | Day _/_]; de-escalate at 48-72 h on cultures",
        "- Escalation: ICU / outreach team contacted [__]; goals of care / code status [__]; hold antihypertensives, SGLT2i, ACEi / ARB, NSAIDs while hypotensive",
        "- [ ] PPI check: if a PPI is listed without a GI bleed / ulcer indication, stop or de-prescribe"].join("\n") },
    { id: "pe", title: "Pulmonary Embolism (2026 AHA/ACC category A-E + R)", category: "Respiratory",
      referenceLabel: "2026 AHA/ACC PE Categories (A\u2013E)", referenceUrl: "./pe-categories.html",
      keywords: ["pulmonary embolism", "pulmonary embolus", "pulmonary emboli", "saddle embolus"],
      negationAware: true,   // PE has its own matcher (HTModuleLinks.peMentioned): study titles and negated results do not count
      body: [
        "- 2026 AHA/ACC category: [A / B1 / B2 / C1-C3 / D1-D2 / E1-E2] | R modifier: [R if hypoxemic / on O2] | Auto-sPESI [__]",
        "- sPESI inputs: age [__] (>80), cancer [__], CHF / COPD / chronic lung disease [__], HR [__] (>=110), SBP [__] (<100), SpO2 [__] (<90%)",
        "- Diagnostic imaging (CTPA / V/Q): [Verify CTPA or V/Q result]",
        "- Biomarkers & echo: troponin [__], BNP / NT-proBNP [__], lactate [__], echo RV function [__]",
        "- Disposition: [Outpatient / early discharge vs ward vs step-down / ICU / PERT]",
        "- Hestia screen: bleeding risk [__], eGFR [__] (need >= 30), O2 need [__], DOAC coverage / home support [__]",
        "- Provoked vs unprovoked: provoking factors [__]",
        "- Anticoagulation: [apixaban 10 mg BID x7d then 5 mg BID / rivaroxaban 15 mg BID x21d then 20 mg daily / LMWH / UFH]",
        "- Follow-up: [thrombosis clinic / PCP]; duration / cancer-associated plan [__]"].join("\n") },
    { id: "diabetes", title: "Diabetes Mellitus", category: "Endocrine",
      keywords: ["dm", "dm2", "dm1", "t2dm", "t1dm", "diabetes", "diabetic", "hyperglycemia"],
      body: [
        "- Type / A1c: [T2DM / T1DM], A1c [__]%",
        "- Home meds: [__]",
        "- Inpatient regimen: [basal-bolus / correction scale], target BG 6\u201310 mmol/L; hold metformin / SGLT2i while acutely ill or NPO",
        "- Monitor: POC glucose QID (AC + HS), watch for hypoglycemia if PO intake reduced",
        "- Plan: resume home regimen once stable and eating; outpatient follow-up [__]"].join("\n") },
    { id: "peritoneal_carcinomatosis", title: "Peritoneal Carcinomatosis", label: "Peritoneal Carcinomatosis", category: "Oncology / Palliative",
      keywords: ["peritoneal carcinomatosis", "peritoneal metastases", "omental caking", "malignant ascites"],
      negationAware: true,   // "rule out ...", "no ..." do not match (templateMentioned below); used by tplMatches in tools/round/index.html and by js/test-suggest.js
      planOnly: true,        // a finished plan, no [__] blanks to fill
      suggestedTests: [      // shown under "Suggested tests & workup" (js/test-suggest.js) when the template matches; ticking one appends it to the daily note
        { key: "pcParacentesis", name: "Diagnostic and therapeutic paracentesis: cell count/diff, albumin, total protein, cytology, Gram stain/culture" },
        { key: "pcSaag", name: "Serum-ascites albumin gradient calculation" },
        { key: "pcCtAbdPelvis", name: "CT Abdomen/Pelvis with contrast to evaluate disease burden and rule out malignant bowel obstruction" },
        { key: "pcBloodwork", name: "CBC, electrolytes, extended lytes, renal function, liver panel, albumin, INR/PTT" },
        { key: "pcTumourMarkers", name: "Tumor markers if clinically indicated by primary malignancy" }],
      body: [
        "- Perform diagnostic and therapeutic paracentesis; infuse IV albumin 6-8 g per liter removed if greater than 5 L drained",
        "- Monitor renal function, electrolytes, and hemodynamic stability post-paracentesis",
        "- Assess for malignant bowel obstruction prior to initiating prokinetic antiemetics",
        "- Symptom control: scheduled antiemetics, dexamethasone for malignant nausea/anorexia, and bowel regimen to prevent impaction",
        "- Hold oral targeted/cytotoxic systemic therapies on admission and review with Medical Oncology",
        "- Consider indwelling tunneled peritoneal catheter placement if ascites reaccumulates rapidly",
        "- Prescribe VTE prophylaxis unless contraindicated",
        "- Review MOST status and involve Palliative Care early for symptom and goals-of-care support"].join("\n") },
    { id: "palliative_eol_guide", title: "South Island Palliative & EOL Guide", label: "South Island Palliative & EOL Guide", category: "Palliative / Discharge",
      keywords: ["palliative", "palliative care", "end of life", "end-of-life", "eol", "hospice", "comfort care", "plan p", "most m1", "most m2"],
      negationAware: true,   // "no palliative ...", "rule out ..." do not match
      planOnly: true,        // a reference card, no [__] blanks to fill
      body: [
        "- Scope: life-limiting illness only; specialty palliative care does not see chronic pain or symptoms without a life-limiting diagnosis",
        "- Consult: RJH / VGH / SPH via switchboard, 24/7 on call; CPOE referral at RJH and VGH; PORT at RJH / VGH for isolation, poverty, housing insecurity, substance use or mental health barriers",
        "- Plan P: Pharmacare Plan P with the unit fax number, 24h business-day fax approval; send Plan P + injectable Rx at least 24h before discharge",
        "- PRT (Palliative Response Team): 24/7 nurse + counsellor + drug kit + MD on call; MOST M3 or less with home care nursing involved; Saanich Peninsula to the bottom of the Malahat to Westshore, excluding Sooke; about 3-5 day crisis stabilization",
        "- Community can do: continuous SC infusions, home O2, outpatient paracentesis / thoracentesis / transfusion within about 1 week",
        "- Community cannot do: IV fluids, IV meds or central lines (Hospital at Home is the exception, as inpatients); urgent imaging or labs for MOST C2 acute care; 24/7 in-home nursing",
        "- Prognosis 6-12 mo: Plan P with unit fax number, CPOE Nursing Communication to CHS with diagnosis + follow-up timeframe, update MOST",
        "- Hospice / PCU / LTC (3 mo or less, MOST M1 / M2): Hospice Bed Request package, MRP completes the Referral form only and CNL completes the rest; Victoria Hospice at RJH 18 beds (discharge summary + transfer med rec, no MD-to-MD handover); Ayre Manor Sooke 2 beds, Dr. Tracy Forsberg 250-642-6761; Saanich Peninsula PCU via PCU CNL (after hours / weekend CSO); prognosis over 3 months: early LTC liaison",
        "- Home EOL: Community EOL Order Set (NUA faxes home care nurse + community pharmacy), still send a duplicate Rx; Plan P + injectables at least 24h pre-discharge (urgent: hospital pharmacy pass syringes + inpatient nurse SC line start); Expected Death in the Home form; printed MOST from PowerChart",
        "- Greater Victoria and Peninsula excluding Sooke: CPOE Nursing Communication for CHS in-home visit within 24h + Victoria Hospice referral / Consent to Contact 250-370-8715",
        "- Sooke: CPOE Nursing Communication for CHS in-home visit within 24h + direct MD-to-MD referral to Sooke Family Physician Group via Dr. Tracy Forsberg 250-642-6761",
        "- Remainder of Island: contact South Island Inpatient On-Call Palliative Care"].join("\n") }
  ];

  /* ---------- custom templates layered on the defaults (localStorage "tk_custom_diagnosis_templates") ----------
     Stored as an array of records, one per id:
       { id, title?, keywords?, category?, body? }   brand-new template (all four fields) or an override of a default id (only the fields that differ)
       { id, deleted: true }                          hides a default template (`hidden: true` is accepted as the same flag)
     getAllTemplates() = defaults with overrides applied, hidden ones removed, custom ones appended; it is re-read on every call, so edits show up at once
     (window.DIAGNOSIS_TEMPLATES is a live getter for it, which is what the notebook's matcher and pill bar read). */
  const TEMPLATES_KEY = "tk_custom_diagnosis_templates";
  const ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;                       // ids end up in onclick="tplInsert('<id>')": keep them to a safe slug
  const KW_RE = /^[A-Za-z0-9](?:[A-Za-z0-9 ./+&'-]{0,58}[A-Za-z0-9])?$/;   // whole-word matching needs a letter or digit at both ends
  const MAX_BODY = 20000;
  const REF_URL_OK = /^(?:https?:\/\/[^\s"'<>]+|(?![a-z][a-z0-9+.-]*:)[^\s"'<>]+)$/i;   // http(s) or a relative path; blocks javascript:, data:, etc.
  let memRaw = null, memDirty = false, lastPersisted = true;         // memory copy: used when localStorage is missing or blocked (private window, Node) or a write failed
  const lsOf = () => { try { return typeof localStorage !== "undefined" ? localStorage : (root.localStorage || null); } catch (e) { return null; } };
  const readRaw = () => { if (memDirty) return memRaw; const ls = lsOf(); if (ls) { try { const r = ls.getItem(TEMPLATES_KEY); if (r != null) return r; } catch (e) {} } return memRaw; };
  /* always updates the in-memory copy so the change shows at once; lastPersisted says whether it also reached localStorage (reported as persisted:false + warning) */
  function writeRaw(raw) {
    const ls = lsOf(); memRaw = raw; lastPersisted = false;
    if (ls) { try { if (raw == null) ls.removeItem(TEMPLATES_KEY); else ls.setItem(TEMPLATES_KEY, raw); lastPersisted = true; } catch (e) {} }
    memDirty = !lastPersisted; return true;
  }
  const saveInfo = () => (lastPersisted ? { persisted: true } : { persisted: false, warning: "Saved for this session only: the browser blocked or filled its storage." });
  const defById = (id) => DIAGNOSIS_TEMPLATES.find((t) => t.id === id) || null;
  const slugOf = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "template";
  /* validate one record. partial: only the fields present are checked (overrides of a default id). Returns { rec } or { error } */
  function cleanRecord(r, partial) {
    if (!r || typeof r !== "object" || Array.isArray(r)) return { error: "not an object" };
    const id = typeof r.id === "string" ? r.id.trim() : ""; if (!ID_RE.test(id)) return { error: "id must be 1-48 lowercase letters, digits, - or _" };
    if (r.deleted === true || r.hidden === true) return { rec: { id, deleted: true } };
    const o = { id }, has = (k) => r[k] !== undefined && r[k] !== null;
    if (has("title") || !partial) { const t = String(r.title == null ? "" : r.title).replace(/[\u0000-\u001f]/g, " ").trim(); if (!t || t.length > 120) return { error: "title is required (max 120 characters)" }; o.title = t; }
    if (has("category") || !partial) { const c = String(r.category == null || r.category === "" ? "Custom" : r.category).replace(/[\u0000-\u001f]/g, " ").trim(); if (c.length > 60) return { error: "category too long (max 60)" }; o.category = c || "Custom"; }
    if (has("keywords") || !partial) {
      const ks = (Array.isArray(r.keywords) ? r.keywords : typeof r.keywords === "string" ? r.keywords.split(",") : []).map((k) => String(k).trim()).filter(Boolean);
      if (!ks.length || ks.length > 50) return { error: "1-50 keywords are required" };
      const bad = ks.find((k) => !KW_RE.test(k)); if (bad) return { error: "keyword \"" + bad.slice(0, 30) + "\" must start and end with a letter or digit" };
      o.keywords = ks.filter((k, i) => ks.indexOf(k) === i);
    }
    if (has("body") || !partial) { const b = String(r.body == null ? "" : r.body).replace(/\r\n?/g, "\n").replace(/\s+$/, ""); if (!b.trim()) return { error: "body is required" }; if (b.length > MAX_BODY) return { error: "body too long (max " + MAX_BODY + " characters)" }; o.body = b; }
    ["referenceLabel", "referenceUrl"].forEach((k) => {                // optional UI-only reference link (never copied into a note); "" clears it
      if (!has(k)) return;
      const v = String(r[k]).replace(/[\u0000-\u001f]/g, " ").trim();
      if (v.length > (k === "referenceUrl" ? 500 : 100)) { o.__err = k + " too long"; return; }
      if (k === "referenceUrl" && v && !REF_URL_OK.test(v)) { o.__err = "reference URL must be http(s):// or a relative path"; return; }
      if (v || partial) o[k] = v;
    });
    if (o.__err) return { error: o.__err };
    return { rec: o };
  }
  function readRecords() {
    const raw = readRaw(); if (!raw) return [];
    let a; try { a = JSON.parse(raw); } catch (e) { return []; }
    if (a && !Array.isArray(a) && Array.isArray(a.records)) a = a.records;
    if (!Array.isArray(a)) return [];
    const seen = {}, out = [];
    a.forEach((r) => { const c = cleanRecord(r, !!(r && typeof r.id === "string" && defById(r.id.trim()))); if (c.rec && !seen[c.rec.id]) { seen[c.rec.id] = 1; out.push(c.rec); } });   // damaged or unsafe records are ignored, never thrown
    return out;
  }
  function writeRecords(recs) { return writeRaw(recs.length ? JSON.stringify(recs) : null); }
  let cacheRaw, cacheVal = null;
  /* templateMentioned(t, text): whole-word / whole-phrase keyword match that skips negated mentions ("no peritoneal carcinomatosis", "rule out ...", "r/o ...", "without ...", "?...").
     Only the words before the keyword in the same clause count (a . ; , or new line ends the clause), so "denies pain, has omental caking" still matches. */
  const TPL_NEG = /(?:\b(?:no|not|nil|without|denies|denied|negative|r\/o|rule[sd]?[- ]?out|ruled[- ]out|exclude[sd]?|excluding|absence|unlikely|resolved)\b|\?)[:\s-]*(?:[\w\/-]+\s+){0,3}$/i;
  function templateMentioned(t, text) {
    text = String(text || ""); if (!t || !t.keywords) return false;
    if (t.id === "pe") {
      const ML = root.HTModuleLinks || (typeof require === "function" ? require("./module-deep-links.js") : null);
      if (ML && ML.peMentioned) return !!ML.peMentioned(text);
    }
    return t.keywords.some((k) => {
      const re = new RegExp("\\b" + String(k).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "gi"); let m;
      while ((m = re.exec(text))) { const pre = text.slice(Math.max(0, m.index - 80), m.index).split(/[.;,\n]/).pop(); if (!TPL_NEG.test(pre)) return true; }
      return false;
    });
  }
  function getAllTemplates() {
    const raw = readRaw(); if (cacheVal && raw === cacheRaw) return cacheVal;
    const recs = readRecords(), by = {}; recs.forEach((r) => (by[r.id] = r));
    const out = [], freeze = (t, source) => { t.keywords = t.keywords.slice(); t.source = source; Object.freeze(t.keywords); return Object.freeze(t); };
    DIAGNOSIS_TEMPLATES.forEach((d) => { const r = by[d.id]; if (r && r.deleted) return; out.push(freeze(Object.assign({}, d, r || {}), r ? "override" : "default")); });
    recs.forEach((r) => { if (!r.deleted && !defById(r.id)) out.push(freeze({ id: r.id, title: r.title, keywords: r.keywords, category: r.category, body: r.body, referenceLabel: r.referenceLabel || "", referenceUrl: r.referenceUrl || "" }, "custom")); });
    cacheRaw = raw; cacheVal = Object.freeze(out); return cacheVal;
  }
  /* saveCustomTemplate({ id?, title, keywords, category?, body }) -> { ok, id, template } or { ok:false, error }. A default id is overridden (only the changed fields are stored);
     a new id (or none: one is made from the title) adds a custom template; saving over a hidden default shows it again.
     persisted:false + warning means it only reached this page's memory (storage blocked or full). */
  function saveCustomTemplate(tpl) {
    const input = Object.assign({}, tpl || {});
    if (!input.id) { const base = slugOf(input.title); let id = base, n = 2; const taken = (x) => !!defById(x) || readRecords().some((r) => r.id === x); while (taken(id)) id = base.slice(0, 44) + "-" + n++; input.id = id; }
    const c = cleanRecord(input, false); if (c.error) return { ok: false, error: c.error };
    let rec = c.rec; const d = defById(rec.id);
    if (d) { const diff = { id: rec.id }; ["title", "category", "body"].forEach((k) => { if (rec[k] !== d[k]) diff[k] = rec[k]; }); ["referenceLabel", "referenceUrl"].forEach((k) => { if ((rec[k] || "") !== (d[k] || "")) diff[k] = rec[k] || ""; }); if (JSON.stringify(rec.keywords) !== JSON.stringify(d.keywords)) diff.keywords = rec.keywords; rec = diff; }
    const recs = readRecords().filter((r) => r.id !== rec.id);
    if (Object.keys(rec).length > 1) recs.push(rec);                  // saved text identical to the default: nothing to store (same as resetting it)
    writeRecords(recs);
    return Object.assign({ ok: true, id: rec.id, template: getAllTemplates().find((t) => t.id === rec.id) || null }, saveInfo());
  }
  /* deleteCustomTemplate(id): removes a custom template; hides a default (or overridden default). true if anything changed. */
  function deleteCustomTemplate(id) {
    id = String(id || "").trim(); const recs = readRecords(), cur = recs.find((r) => r.id === id), d = defById(id);
    if (!d && !cur) return false; if (cur && cur.deleted) return false;
    const next = recs.filter((r) => r.id !== id); if (d) next.push({ id, deleted: true });
    return writeRecords(next);
  }
  /* resetTemplateToDefault(id): drops the override / hidden flag so the built-in version comes back. false for a custom-only id or one with nothing stored. */
  function resetTemplateToDefault(id) {
    id = String(id || "").trim(); if (!defById(id)) return false;
    const recs = readRecords(); if (!recs.some((r) => r.id === id)) return false;
    return writeRecords(recs.filter((r) => r.id !== id));
  }
  /* exportTemplatesJson(): the custom layer only (new templates, overrides, hidden flags) as a JSON string that importTemplatesJson() accepts. */
  function exportTemplatesJson() {
    const o = { app: "diagnosis-templates", version: 1, exportedAt: new Date().toISOString(), records: readRecords() };
    try { if (root.LR && root.LR.exportState) { const l = root.LR.exportState(); if ((l.rules && l.rules.length) || Object.keys(l.habits || {}).length) o.learned = l; } } catch (e) {}   // learned rules (js/learned-rules.js, localStorage tk_learned_rules_v1): labels + counters only, no patient data
    return JSON.stringify(o, null, 2);
  }
  /* importTemplatesJson(jsonStr): merges records by id (an imported record replaces the stored one). Bad records are skipped and reported, never thrown.
     Accepts the export format or a bare array. -> { ok, imported, skipped:[{id,error}] } */
  function importTemplatesJson(jsonStr) {
    let a; try { a = JSON.parse(String(jsonStr)); } catch (e) { return { ok: false, imported: 0, skipped: [], error: "Not valid JSON." }; }
    let learnedIn = null; if (a && !Array.isArray(a) && typeof a === "object" && a.learned && typeof a.learned === "object") learnedIn = a.learned;   // learned rules ride along in the same file
    if (a && !Array.isArray(a) && Array.isArray(a.records)) a = a.records; else if (a && !Array.isArray(a) && learnedIn && a.records === undefined) a = [];
    if (!Array.isArray(a)) return { ok: false, imported: 0, skipped: [], error: "Expected a list of templates." };
    if (a.length > 200) return { ok: false, imported: 0, skipped: [], error: "Too many templates (max 200)." };
    const recs = readRecords(), skipped = []; let n = 0;
    a.forEach((r) => {
      const isDef = !!(r && typeof r.id === "string" && defById(r.id.trim())), c = cleanRecord(r, isDef);
      if (c.error) { skipped.push({ id: r && typeof r.id === "string" ? r.id.slice(0, 48) : "", error: c.error }); return; }
      let rec = c.rec; const d = defById(rec.id);
      if (d && !rec.deleted) { const diff = { id: rec.id }; ["title", "category", "body"].forEach((k) => { if (rec[k] !== undefined && rec[k] !== d[k]) diff[k] = rec[k]; }); ["referenceLabel", "referenceUrl"].forEach((k) => { if (rec[k] !== undefined && rec[k] !== (d[k] || "")) diff[k] = rec[k]; }); if (rec.keywords && JSON.stringify(rec.keywords) !== JSON.stringify(d.keywords)) diff.keywords = rec.keywords; rec = diff; }
      const i = recs.findIndex((x) => x.id === rec.id); if (i >= 0) recs.splice(i, 1); if (Object.keys(rec).length > 1 || rec.deleted) recs.push(rec); n++;
    });
    writeRecords(recs);
    let learned; try { if (learnedIn && root.LR && root.LR.importState) learned = root.LR.importState(learnedIn); } catch (e) { learned = undefined; }
    return Object.assign({ ok: true, imported: n, skipped }, learned ? { learned } : {}, saveInfo());
  }

  /* ---------- GDMT for the CHF template: which heart-failure drugs is the patient on? ---------- */
  const GDMT_CLASSES = {
    aceiArbArni: ["ramipril", "perindopril", "lisinopril", "enalapril", "trandolapril", "candesartan", "valsartan", "losartan", "irbesartan", "telmisartan", "sacubitril/valsartan", "entresto"],
    betaBlocker: ["bisoprolol", "carvedilol", "metoprolol", "metoprolol succinate", "metoprolol tartrate", "nebivolol"],
    mra: ["spironolactone", "eplerenone", "finerenone"],
    sglt2i: ["empagliflozin", "jardiance", "dapagliflozin", "forxiga", "canagliflozin"]
  };
  const GDMT_HOLD = "SBP < 95, K > 5.2, or Cr > 30% rise";
  const GDMT_LABELS = { aceiArbArni: "ACEi/ARB/ARNI", betaBlocker: "beta-blocker", mra: "MRA", sglt2i: "SGLT2i" };
  const gdmtNameRe = (n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\//g, "[\\s/-]*").replace(/ /g, "\\s+");
  const GDMT_ALL = Object.keys(GDMT_CLASSES).flatMap((cls) => GDMT_CLASSES[cls].map((n) => ({ cls, n })))
    .sort((a, b) => b.n.length - a.n.length);                                   // longest first so "sacubitril/valsartan" wins over "valsartan"
  const GDMT_RE = new RegExp("\\b(?:" + GDMT_ALL.map((x) => gdmtNameRe(x.n)).join("|") + ")\\b", "gi");
  const clsOf = (word) => { const w = word.toLowerCase().replace(/[\s/-]+/g, "/"); const hit = GDMT_ALL.find((x) => x.n.replace(/ /g, "/") === w) || GDMT_ALL.find((x) => w.startsWith(x.n.split(" ")[0]));
    return hit ? hit.cls : null; };
  /* free-text lines that mean "not on it now" (held, stopped, allergy) or "not yet" (plan to start). Not applied to FHIR order text, which can say "stop: <date>". */
  const GDMT_SKIP = /\b(?:discontinued|d\/c'?d?|stopped|held|holding|withheld|hold\s+(?!if\b)|not taking|no longer|allerg\w*|intoleran\w*|adverse|angioedema|contraindicat\w*|plan to|will start|consider|switch(?:ed)? to)\b|\bstop\s+(?!date\b|:)[a-z]|\b(?:start|initiate|begin)\s+(?!date\b|:)[a-z]/i;
  const GDMT_SKIP_HEAD = /discontinued|stopped|held|not taking|allerg/i;
  function gdmtDoseText(seg) {
    const o = [];
    const salt = seg.match(/^\s*(succinate|tartrate|xl|er|cr|sr)\b/i); if (salt) o.push(salt[1].toLowerCase());
    const dose = seg.match(/(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)\s*(mg|mcg|µg|g)\b/i); if (dose) o.push(dose[1].replace(/\s+/g, "") + " " + dose[2].toLowerCase());
    const route = seg.match(/\b(po|oral(?:ly)?|sl|iv)\b/i); if (route) o.push(/^(po|oral)/i.test(route[1]) ? "PO" : route[1].toUpperCase());
    const fr = seg.match(/\b(once daily|twice daily|three times daily|daily|qd|od|bid|tid|qhs|qam|nightly|every (?:day|morning|evening)|every \d+ hours?|q\d+h|weekly)\b/i);
    if (fr) { const f = fr[1].toLowerCase(); o.push(/^(once daily|daily|qd|od|every (?:day|morning|evening))$/.test(f) ? "daily" : /^(twice daily|bid)$/.test(f) ? "BID" : /^(three times daily|tid)$/.test(f) ? "TID" : f === "qhs" || f === "nightly" ? "QHS" : f === "qam" ? "every morning" : f); }
    return o;
  }
  const GDMT_SCAN = { re: GDMT_RE, clsOf, dose: gdmtDoseText };
  /* one pasted/typed med line -> [{cls, text}]; free = true applies the "held / stopped / allergy / plan to start" skips */
  function gdmtFromLine(line, free, sc) {
    sc = sc || GDMT_SCAN;
    const out = []; const ms = []; let m; sc.re.lastIndex = 0;
    while ((m = sc.re.exec(line))) ms.push({ i: m.index, e: m.index + m[0].length, w: m[0] });
    ms.forEach((x, k) => {
      const next = ms[k + 1], segEnd = Math.min(next ? next.i : line.length, x.e + 70), seg = line.slice(x.e, segEnd);
      if (free) { const cs = Math.max(line.lastIndexOf(",", x.i), line.lastIndexOf(";", x.i)) + 1, ce = (() => { const c = line.slice(x.e).search(/[,;]/); return c < 0 ? line.length : x.e + c; })();
        if (GDMT_SKIP.test(line.slice(cs, Math.min(ce, next ? next.i : line.length)))) return; }
      const cls = sc.clsOf(x.w); if (!cls) return;
      const name = x.w.toLowerCase().replace(/\s*[\s/-]\s*/g, (s) => (/\//.test(s) || /valsartan$/i.test(x.w) && /sacubitril/i.test(x.w) ? "/" : " ")).replace(/\s+/g, " ");
      out.push({ cls, name, text: [name].concat(sc.dose(seg)).join(" ") });
    });
    return out;
  }
  function fhirMedLine(r) {
    if (!r || typeof r !== "object") return null;
    const st = String(r.status || "").toLowerCase(); if (st && st !== "active" && st !== "intended") return null;   // active / intended only
    let name = ""; const cc = r.medicationCodeableConcept;
    if (cc) name = cc.text || ((cc.coding || []).map((c) => c.display).filter(Boolean)[0]) || "";
    if (!name && r.medicationReference) { const ref = r.medicationReference; name = ref.display || "";
      if (!name && /^#/.test(ref.reference || "")) { const c = (r.contained || []).find((x) => x.id === ref.reference.slice(1)); if (c && c.code) name = c.code.text || ((c.code.coding || []).map((k) => k.display).filter(Boolean)[0]) || ""; } }
    const d = (r.dosageInstruction || r.dosage || [])[0] || {}; let dose = d.text || "";
    if (!dose) { const q = ((d.doseAndRate || [])[0] || {}).doseQuantity; if (q && q.value != null) dose += q.value + " " + (q.unit || q.code || "");
      const route = d.route && (d.route.text || ((d.route.coding || [])[0] || {}).display); if (route) dose += " " + route;
      const t = d.timing; if (t) { const rp = t.repeat || {}, per = String(rp.periodUnit || "d");
        dose += " " + ((t.code && t.code.text) || (rp.frequency === 1 && (rp.period || 1) === 1 && per === "d" ? "daily" : rp.frequency === 2 && (rp.period || 1) === 1 && per === "d" ? "BID" : rp.frequency === 3 && (rp.period || 1) === 1 && per === "d" ? "TID" : "")); } }
    return (name + " " + dose).trim();
  }
  /* Is there any medication list at all in this text? (a "Medications:" heading or dose-like lines) */
  const gdmtTextHasList = (t) => /\b(?:medications?|meds)\b\s*[:(]?/i.test(t) && /\d\s*(?:mg|mcg|g|units?|ml)\b/i.test(t) || (String(t).match(/\d\s*(?:mg|mcg)\b/gi) || []).length >= 2;
  /* extractGdmtFromMeds(fhirMeds, admissionText, opts): FHIR MedicationRequest / MedicationStatement first (active / intended), then the pasted
     admission / pre-admission medication text for any class FHIR did not show. Returns for each class "ramipril 5 mg PO daily", "none" (a med list exists,
     no drug of that class) or "[__]" (no med list at all), plus hold = GDMT_HOLD and source per class ("fhir" / "note"). opts.medListPresent: the caller has a structured med list. */
  function extractGdmtFromMeds(fhirMeds, admissionText, opts) {
    const fh = (Array.isArray(fhirMeds) ? fhirMeds : []).map(fhirMedLine).filter(Boolean);
    const text = String(admissionText || ""), res = { hold: GDMT_HOLD, source: {}, listAvailable: false };
    const found = {}; Object.keys(GDMT_CLASSES).forEach((c) => (found[c] = []));
    const add = (hits, src) => hits.forEach((h) => { const arr = found[h.cls]; if (arr.some((x) => x.name === h.name || x.name.split(" ")[0] === h.name.split(" ")[0])) return; arr.push({ name: h.name, text: h.text, src }); });
    fh.forEach((l) => add(gdmtFromLine(l, false), "fhir"));
    let skipSec = false;
    text.split(/\n|;\s+(?=[A-Za-z])/).forEach((raw) => {
      const l = raw.trim(); if (!l) return;
      if (/^[A-Za-z][A-Za-z /&()'-]{2,45}:?$/.test(l) && !GDMT_RE.test(l)) { skipSec = GDMT_SKIP_HEAD.test(l); GDMT_RE.lastIndex = 0; return; }
      GDMT_RE.lastIndex = 0; if (skipSec) return;
      add(gdmtFromLine(l, true), "note");
    });
    res.listAvailable = fh.length > 0 || !!(opts && opts.medListPresent) || gdmtTextHasList(text);
    Object.keys(GDMT_CLASSES).forEach((c) => { const f = found[c];
      res[c] = f.length ? f.map((x) => x.text).join(" + ") : (res.listAvailable ? "none" : "[__]"); res.source[c] = f.length ? (f.every((x) => x.src === "fhir") ? "fhir" : f.some((x) => x.src === "fhir") ? "fhir+note" : "note") : null; });
    return res;
  }
  /* put the extracted drugs into the template's "- GDMT: …" line (CHF); other templates are returned unchanged */
  function applyGdmtToBody(body, g) {
    if (!g) return body;
    const line = "- GDMT: ACEi/ARB/ARNI " + g.aceiArbArni + ", beta-blocker " + g.betaBlocker + ", MRA " + g.mra + ", SGLT2i " + g.sglt2i + "; hold if " + g.hold;
    return String(body).split("\n").map((l) => (/^- GDMT:/.test(l) ? line : l)).join("\n");
  }
  /* ---------- populateTemplate: fill [__] blanks from the admission note + FHIR chart data ---------- */
  const BLANK = /\[(?!Stop Date:|Sick-Day Hold:|Target K\+)(?:__|[^\[\]]*\/[^\[\]]*)\]/g;                       // "[__]" or a choice such as "[HFrEF / HFpEF]"
  const countBlanks = (t) => (String(t).replace(/^- \[ \].*$/gm, "").match(BLANK) || []).length;   // "- [ ] ..." stewardship prompts are checkable lines, not blanks
  const fillBlanks = (line, vals) => { let i = 0; return line.replace(BLANK, (m) => { const v = vals[i++]; return v == null || v === "" ? m : String(v); }); };
  const numOf = (x) => parseFloat(String(x).replace(/,/g, ""));
  const cleanNum = (n) => String(+n.toFixed(1));
  const kgOf = (v, unit) => { const n = numOf(v); if (!isFinite(n)) return null; const u = String(unit || "kg");
    return cleanNum(/^g$/i.test(u) ? n / 1000 : /lb|pound/i.test(u) ? n * 0.45359237 : n); };
  const tOf = (o) => Date.parse(o.effectiveDateTime || o.issued || (o.meta && o.meta.lastUpdated) || "") || 0;
  const oName = (o) => [(o.code && o.code.text) || ""].concat(((o.code && o.code.coding) || []).map((c) => c.display || "")).join(" ");
  function obsLatest(obs, loincs, nameRe, notRe) {
    const c = (obs || []).filter((o) => o && o.valueQuantity && o.valueQuantity.value != null && !/entered-in-error|cancelled/i.test(o.status || "")
      && (((o.code && o.code.coding) || []).some((k) => loincs.indexOf(String(k.code)) >= 0) || (nameRe && nameRe.test(oName(o)) && !(notRe && notRe.test(oName(o))))));
    c.sort((a, b) => tOf(b) - tOf(a)); return c[0] || null;
  }
  const qty = (o) => { const q = o.valueQuantity, u = q.unit || q.code || ""; return { v: +q.value, u: u === "[lb_av]" ? "lb" : u }; };
  const asOf = (o, now) => { const t = tOf(o); return t && now - t > 2 * 864e5 ? " (" + new Date(t).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" }) + ")" : ""; };  // flag values older than 2 days
  const LOOP_RE = /\b(furosemide|lasix|bumetanide|torsemide)\b/gi;
  function loopFromLine(line, free) {
    LOOP_RE.lastIndex = 0; const m = LOOP_RE.exec(line); if (!m) return null;
    const seg = line.slice(m.index + m[0].length, m.index + m[0].length + 80);
    if (free) { const cs = Math.max(line.lastIndexOf(",", m.index), line.lastIndexOf(";", m.index)) + 1; const ce = line.slice(m.index).search(/[,;]/);
      if (GDMT_SKIP.test(line.slice(cs, ce < 0 ? line.length : m.index + ce))) return null; }
    const dose = seg.match(/(\d+(?:\.\d+)?)\s*mg\b/i), route = seg.match(/\b(po|oral(?:ly)?|iv|im|sc)\b/i), fr = gdmtDoseText(seg).filter((x) => /^(daily|BID|TID|QHS|every morning|q\d+h|every \d+ hours?)$/i.test(x))[0];
    return { name: /lasix/i.test(m[0]) ? "furosemide" : m[0].toLowerCase(), dose: dose ? dose[1] : null, route: route ? (/^(po|oral)/i.test(route[1]) ? "PO" : route[1].toUpperCase()) : null, freq: fr || null };
  }
  const trimPhrase = (x) => String(x || "").replace(/\s+/g, " ").replace(/[\s,;:.\-–]+$/, "").replace(/\s+(?:and|with|but|no|denies)$/i, "").trim();
  function chfContext(ctx) {
    const adm = String(ctx.admissionText || ""), prob = String(ctx.problemListText || ""), txt = adm + "\n" + prob, now = ctx.now || Date.now();
    const fd = ctx.fhirData || {}, obs = fd.observations || [], meds = fd.meds || [], c = {};
    const m = (re, t) => (t || txt).match(re);
    // type + EF (the note first, then a coded LVEF result)
    let e = m(/\b(?:lvef|l\.?v\.?\s*ef|ejection\s+fraction|EF)\b[^0-9%\n]{0,30}?(\d{1,2})(?:\s*(?:-|–|to)\s*(\d{1,2}))?\s*%/i);
    if (e && (+e[1] < 5 || +e[1] > 80)) e = null;
    c.ef = e ? e[1] + (e[2] ? "-" + e[2] : "") : null; let efNum = e ? +e[1] : null;
    if (c.ef == null) { const o = obsLatest(obs, ["10230-1", "18010-0"], /ejection fraction|lvef/i); if (o) { const q = qty(o); if (q.v >= 5 && q.v <= 80) { c.ef = cleanNum(q.v); efNum = q.v; } } }
    const types = [["HFmrEF", /\bHFmrEF\b|mildly reduced ejection fraction/i], ["HFrEF", /\bHFrEF\b|reduced ejection fraction/i], ["HFpEF", /\bHFpEF\b|preserved ejection fraction/i]]
      .map(([n, re]) => { const x = txt.search(re); return x < 0 ? null : [x, n]; }).filter(Boolean).sort((a, b) => a[0] - b[0]);
    c.hfType = types.length ? types[0][1] : efNum == null ? null : efNum <= 40 ? "HFrEF" : efNum < 50 ? "HFmrEF" : "HFpEF";
    const t1 = m(/\b(?:precipitant|precipitating (?:factor|cause)|trigger)s?\b[^:\n]{0,25}[:\-]\s*([^\n.;]{3,90})/i), t2 = m(/\b(?:precipitated by|triggered by|exacerbated by|decompensated (?:due to|in the setting of|after))\s+([^\n.;]{3,90})/i);
    c.trigger = t1 ? trimPhrase(t1[1]) : t2 ? trimPhrase(t2[1]) : null;
    // volume: weight, dry weight, I/O, exam, O2
    const w = obsLatest(obs, ["29463-7", "3141-9"], /body weight|^\s*weight\b/i);
    if (w) { const q = qty(w); c.wt = kgOf(q.v, q.u); }      // a bare number: the template already says "kg"
    else { const wm = m(/(?<!dry\s)\b(?:weight|wt)\b\s*(?:on admission\s*)?[:\-]?\s*(?:is\s+)?(\d{2,3}(?:\.\d{1,2})?)\s*(kg|lbs?|pounds?)\b/i); c.wt = wm ? kgOf(wm[1], wm[2]) : null; }
    const dm = m(/\bdry\s*(?:weight|wt)\b\s*(?:is|of|:|-|~|approx\.?|around)?\s*(\d{2,3}(?:\.\d{1,2})?)\s*(kg|lbs?|pounds?)\b/i); c.dry = dm ? kgOf(dm[1], dm[2]) + " kg" : null;
    const io = m(/\b(?:net\s+)?(?:I\s*\/\s*O|intake\s*\/\s*output)\b\s*[:\-]?\s*([+-]?\d[\d,]*\s*(?:mL|ml|L)?(?:\s*(?:net|positive|negative))?)/i); c.io = io ? trimPhrase(io[1]) : null;
    const jvp = m(/\bJVP\b[^.\n;,]{0,45}/i), ed = m(/\b(?:[0-4]\+\s*)?(?:(?:pitting|peripheral|bilateral|lower[- ]extremity|leg)\s+)*edema\b[^.\n;,]{0,30}/i), cr = m(/\b(?:(?:bibasilar|bilateral|basilar)\s+)?(?:crackles|rales)\b[^.\n;,]{0,25}/i);
    c.exam = jvp || ed || cr ? [jvp ? trimPhrase(jvp[0]) : "JVP [__]", ed ? trimPhrase(ed[0]) : "edema [__]", cr ? trimPhrase(cr[0]) : "crackles [__]"].join("; ") : null;
    const sp = obsLatest(obs, ["59408-5", "2708-6"], /spo2|oxygen saturation|o2 sat/i), fl = obsLatest(obs, ["3151-8"], /oxygen flow|inhaled oxygen flow/i);
    if (sp) { const q = qty(sp), f = fl ? qty(fl) : null; c.o2 = "SpO2 " + cleanNum(q.v) + "%" + (f && f.v ? " on " + cleanNum(f.v) + " L/min" : "") + asOf(sp, now); }
    else { const om = m(/\bSpO2\b\s*[:\-]?\s*(\d{2,3})\s*%?(?:\s*(?:on|@|with)\s*(\d+(?:\.\d+)?\s*L(?:\/min)?(?:\s*(?:NP|NC|nasal prongs?|nasal cannula))?|room air|RA\b|(?:high[- ]flow|HFNC|BiPAP|CPAP|NRB|non-rebreather|venturi)[^.\n;,]*))?/i);
      c.o2 = om ? "SpO2 " + om[1] + "%" + (om[2] ? " on " + (/^ra$/i.test(om[2].trim()) ? "room air" : trimPhrase(om[2])) : "") : null; }
    // diuretic (only an IV order fills the "IV" line), fluid limit, net target
    const loops = meds.map(fhirMedLine).filter(Boolean).map((l) => loopFromLine(l, false)).concat(txt.split(/\n|;\s+(?=[A-Za-z])/).map((l) => loopFromLine(l, true))).filter(Boolean);
    c.loop = loops.filter((x) => x.route === "IV" && x.dose)[0] || null;
    const nt = m(/\bnet\s+(?:negative|-)\s*(\d(?:\.\d)?)(?:\s*(?:-|–|to)\s*(\d(?:\.\d)?))?\s*L/i); c.net = nt ? "-" + nt[1] + (nt[2] ? " to -" + nt[2] : "") : null;
    const fm = m(/\bfluid\s+(?:restriction|limit)\b[^0-9\n]{0,15}(\d(?:\.\d)?)\s*L/i); c.fluid = fm ? fm[1] + " L" : null;
    // labs
    const lab = (loincs, re, notRe) => { const o = obsLatest(obs, loincs, re, notRe); if (!o) return null; const q = qty(o); return { name: oName(o), v: q.v, u: q.u, s: String(q.v) + (q.u ? " " + q.u : "") + asOf(o, now) }; };
    const k = lab(["2823-3", "6298-4"], /\bpotassium\b/i), mg = lab(["19123-9"], /\bmagnesium\b/i), cr2 = lab(["2160-0", "38483-4"], /\bcreatinine\b/i, /urine|random|ratio|clearance|egfr/i);
    c.k = k && k.s; c.mg = mg && mg.s; c.cr = cr2 && cr2.s;
    const tr = lab(["6598-7", "10839-9", "89579-7", "67151-1", "49563-0", "42757-5"], /troponin/i);
    c.trop = tr ? tr.s : (() => { const x = m(/\b(?:hs-?)?(?:troponin|trop)\s*(?:I|T)?\s*[:\-]?\s*(\d[\d,.]*)\s*(ng\/L|ng\/mL|ug\/L)?/i); return x ? x[1] + (x[2] ? " " + x[2] : "") : null; })();
    const bn = lab(["30934-4", "33762-6", "71425-3", "83107-3"], /\bnt[- ]?pro[- ]?bnp\b|\bbnp\b|natriuretic/i);
    c.bnp = bn ? (/nt[- ]?pro/i.test(bn.name) ? "NT-proBNP " : "BNP ") + bn.s : (() => { const x = m(/\b(NT-?pro-?BNP|BNP)\b\s*[:\-]?\s*(\d[\d,]*(?:\.\d+)?)\s*(pg\/mL|ng\/L)?/i); return x ? (/nt/i.test(x[1]) ? "NT-proBNP " : "BNP ") + x[2] + (x[3] ? " " + x[3] : "") : null; })();
    // the first ECG / echo mention that reads like a result (not "ECG ordered", not "on echo. Next sentence")
    const result = (re, ok) => { const g = new RegExp(re.source, "gi"); let x; while ((x = g.exec(txt))) { const t = x[1].trim(); if (t && ok(t) && !/^(?:ordered|pending|to be|requested|planned|not done|done|today|tomorrow)\b/i.test(t)) return trimPhrase(t.split(/\.\s/)[0]); } return null; };
    c.ecg = result(/\b(?:ECG|EKG)\b[ \t]*(?:[:\-]|showed|shows|with|revealed)?[ \t]*([^\n]{3,100})/, (t) => /\w/.test(t[0]));
    c.echo = result(/\b(?:echo(?:cardiogram)?|TTE)\b[ \t]*(?:[:\-]|showed|shows|with|revealed)?[ \t]*([^\n]{3,120})/, (t) => /\w/.test(t[0]) && /\d|\bEF\b|ventric|valve|\bMR\b|\bAS\b|hypokines|regurg|stenosis|LVH|dilated|reduced|preserved/i.test(t));
    c.gdmt = extractGdmtFromMeds(meds, adm + "\n" + (ctx.medText || ""), { medListPresent: !!ctx.medListPresent });
    return c;
  }
  const CHF_SLOTS = [
    { re: /^- Type \/ trigger:/, vals: (c) => [c.hfType, c.ef, c.trigger] },
    { re: /^- Volume:/, vals: (c) => [c.wt, c.dry, c.io, c.exam, c.o2] },
    { re: /^- Diuresis:/, pre: (l, c) => (c.loop ? l.replace(/furosemide/, c.loop.name) : l), vals: (c) => [c.loop && c.loop.dose, c.loop && c.loop.freq, c.net, null] },
    { re: /^- Monitor:/, vals: (c) => [c.k, c.mg, c.cr] },
    { re: /^- GDMT:/, whole: (l, c) => applyGdmtToBody(l, c.gdmt) },
    { re: /^- Tests:/, vals: (c) => [c.trop, c.bnp, c.ecg, c.echo] },
    { re: /^- Plan:/, vals: (c) => [c.fluid, c.dry, null] }
  ];
  /* ---------- extractPatientContext: patient facts the templates can use (diabetes today: type, A1c, antihyperglycemics) ---------- */
  const DIABETES_MEDS = {
    oral: ["metformin", "glucophage", "gliclazide", "diamicron", "glyburide", "glibenclamide", "diabeta", "glimepiride", "amaryl", "glipizide", "glucotrol",
      "sitagliptin", "januvia", "linagliptin", "trajenta", "saxagliptin", "onglyza", "alogliptin", "nesina", "empagliflozin", "jardiance", "dapagliflozin", "forxiga",
      "canagliflozin", "invokana", "ertugliflozin", "steglatro", "pioglitazone", "actos", "repaglinide", "nateglinide", "acarbose", "glucobay",
      "janumet", "jentadueto", "synjardy", "xigduo", "komboglyze", "kazano"],
    glp1: ["semaglutide", "ozempic", "rybelsus", "wegovy", "liraglutide", "victoza", "saxenda", "dulaglutide", "trulicity", "exenatide", "byetta", "bydureon",
      "lixisenatide", "adlyxine", "tirzepatide", "mounjaro", "zepbound"],
    insulin: ["insulin glargine", "insulin detemir", "insulin degludec", "insulin aspart", "insulin lispro", "insulin glulisine", "insulin regular", "insulin nph", "insulin",
      "glargine", "detemir", "degludec", "aspart", "lispro", "glulisine", "lantus", "basaglar", "toujeo", "semglee", "levemir", "tresiba", "novorapid", "novolog", "fiasp",
      "humalog", "admelog", "apidra", "humulin r", "humulin n", "humulin 30/70", "humulin", "novolin ge toronto", "novolin ge nph", "novolin ge 30/70", "novolin 30/70", "novolin", "mixtard", "ryzodeg"]
  };
  function makeDrugScan(defs, dose) {
    const all = Object.keys(defs).flatMap((cls) => defs[cls].map((n) => ({ cls, n }))).sort((a, b) => b.n.length - a.n.length);   // longest name first ("insulin glargine" before "glargine")
    const re = new RegExp("\\b(?:" + all.map((x) => gdmtNameRe(x.n)).join("|") + ")\\b", "gi");
    const clsOf = (word) => { const w = word.toLowerCase().replace(/[\s/-]+/g, "/"); const hit = all.find((x) => x.n.replace(/ /g, "/") === w) || all.find((x) => w.startsWith(x.n.split(" ")[0])); return hit ? hit.cls : null; };
    return { re, clsOf, dose };
  }
  /* dose / route / frequency after a diabetes drug name: "500 mg PO BID", "20 units SC QHS", "1 mg SC weekly", "sliding scale" */
  function dmDoseText(seg) {
    const o = [], dose = seg.match(/(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)\s*(mg|mcg|µg|g|units?|u)\b/i);
    if (dose) { const u = dose[2].toLowerCase(); o.push(dose[1].replace(/\s+/g, "") + " " + (u === "u" || /^unit/.test(u) ? "units" : u)); }
    const rt = seg.match(/\b(po|oral(?:ly)?|sc|sq|subq|subcut(?:aneous(?:ly)?)?|im|iv)\b/i); if (rt) o.push(/^(po|oral)/i.test(rt[1]) ? "PO" : /^(sc|sq|subq|subcut)/i.test(rt[1]) ? "SC" : rt[1].toUpperCase());
    const fr = seg.match(/\b(once daily|twice daily|three times daily|four times daily|daily|qd|od|bid|tid|qid|qhs|hs|at bedtime|bedtime|nightly|qam|every morning|in the morning|with (?:each )?meals?|before meals|ac|once weekly|weekly|every week|q\d+h|every \d+ hours?|prn)\b/i);
    if (fr) { const f = fr[1].toLowerCase(); o.push(/^(once daily|daily|qd|od)$/.test(f) ? "daily" : /^(twice daily|bid)$/.test(f) ? "BID" : /^(three times daily|tid)$/.test(f) ? "TID" : /^(four times daily|qid)$/.test(f) ? "QID"
      : /^(qhs|hs|at bedtime|bedtime|nightly)$/.test(f) ? "QHS" : /^(qam|every morning|in the morning)$/.test(f) ? "every morning" : /^(with (?:each )?meals?|before meals|ac)$/.test(f) ? "with meals"
      : /^(once weekly|weekly|every week)$/.test(f) ? "weekly" : f === "prn" ? "PRN" : f); }
    if (/\b(?:sliding scale|correction(?: scale| dose)?|per scale)\b/i.test(seg)) o.push("correction scale");
    return o;
  }
  const DM_SCAN = makeDrugScan(DIABETES_MEDS, dmDoseText);
  const isInpatientOrder = (r) => ((r && r.category) || []).some((c) => /inpatient/i.test((c.text || "") + " " + ((c.coding || []).map((k) => k.code || "").join(" "))));   // hospital orders are not home meds
  function diabetesContext(ctx) {
    const adm = String(ctx.admissionText || ""), medText = String(ctx.medText || ""), txt = adm + "\n" + String(ctx.problemListText || ""), fd = ctx.fhirData || {}, obs = fd.observations || [];
    const meds = (Array.isArray(fd.meds) ? fd.meds : []).filter((r) => !isInpatientOrder(r)), fh = meds.map(fhirMedLine).filter(Boolean);
    const found = [], add = (h, src) => { if (!found.some((x) => x.text === h.text)) found.push({ cls: h.cls, name: h.name, text: h.text, src }); };
    fh.forEach((l) => gdmtFromLine(l, false, DM_SCAN).forEach((h) => add(h, "fhir")));                 // FHIR first; the note only adds drugs FHIR does not show
    const fhNames = new Set(found.map((x) => x.name)); let skipSec = false;
    (adm + "\n" + medText).split(/\n|;\s+(?=[A-Za-z])/).forEach((raw) => {
      const l = raw.trim(); if (!l) return;
      DM_SCAN.re.lastIndex = 0; const hasDrug = DM_SCAN.re.test(l); DM_SCAN.re.lastIndex = 0;
      if (/^[A-Za-z][A-Za-z /&()'-]{2,45}:?$/.test(l) && !hasDrug) { skipSec = GDMT_SKIP_HEAD.test(l); return; }
      if (skipSec) return;
      gdmtFromLine(l, true, DM_SCAN).forEach((h) => { if (!fhNames.has(h.name)) add(h, "note"); });
    });
    const listAvailable = fh.length > 0 || !!ctx.medListPresent || gdmtTextHasList(adm + "\n" + medText);
    const by = (c) => found.filter((x) => x.cls === c).map((x) => x.text);
    // diabetes type: explicit wording only (insulin use does not make it T1DM)
    const t1 = txt.search(/\b(?:T1DM|DM\s*1|DM1|type\s*(?:1|I|one)\s+(?:diabetes|DM)|diabetes(?:\s+mellitus)?,?\s*type\s*(?:1|I|one)\b|insulin[- ]dependent diabetes)/i);
    const t2 = txt.search(/\b(?:T2DM|DM\s*2|DM2|type\s*(?:2|II|two)\s+(?:diabetes|DM)|diabetes(?:\s+mellitus)?,?\s*type\s*(?:2|II|two)\b|NIDDM)/i);
    const dmType = t1 < 0 && t2 < 0 ? null : t2 < 0 || (t1 >= 0 && t1 < t2) ? "T1DM" : "T2DM";
    // A1c: coded result first (mmol/mol converted to %), then the note
    let a1c = null; const ao = obsLatest(obs, ["4548-4", "17856-6", "59261-8", "41995-2", "4549-2"], /\bhba1c\b|\ba1c\b|glycated h(?:a)?emoglobin|hemoglobin a1c/i);
    if (ao) { const q = qty(ao); const pct = /mmol\s*\/\s*mol/i.test(q.u) || (!q.u && q.v > 20) ? 0.0915 * q.v + 2.15 : q.v; if (pct >= 3 && pct <= 20) a1c = cleanNum(pct); }
    if (a1c == null) { const am = txt.match(/\b(?:HbA1c|HgbA1c|Hb\s*A1c|A1c|glycated h(?:a)?emoglobin)\b[^0-9\n]{0,15}(\d{1,2}(?:\.\d)?)\s*%/i); if (am && +am[1] >= 3 && +am[1] <= 20) a1c = am[1]; }
    return { meds: found, oral: by("oral"), glp1: by("glp1"), insulin: by("insulin"), listAvailable, dmType, a1c,
      medsText: found.length ? found.map((x) => x.text).join("; ") : listAvailable ? "none" : null };
  }
  /* extractPatientContext(ctx): ctx as for populateTemplate. Returns { diabetes: { meds, oral, glp1, insulin, medsText, dmType, a1c, listAvailable } } */
  function extractPatientContext(ctx) { ctx = ctx || {}; return { diabetes: diabetesContext(ctx), general: generalContext(ctx) }; }
  /* ---------- general smart tokens ({{na}}, {{k}} ... {{meds}}) and "Label [__]" auto-fill for any template ----------
     generalContext(ctx) -> { na: { v: "138", s: "138" }, bp: { v: "128/76", s: "128/76" }, allergies: { v, s }, ... } ; a key is absent when the value is in neither source.
     Order (Data Priority Rule): FHIR Observation / AllergyIntolerance / MedicationRequest + MedicationStatement first, then the pasted admission note / med list.
     Home meds merge FHIR (non-inpatient) with the pasted list. v = bare number (used after "Label" when the template already prints the unit), s = with unit where one is
     needed (spo2 "94%", temp "37.2 °C", wt "72.5 kg", troponin / BNP with unit). Units: g/L, mmol/L, umol/L, x10^9/L (mg/dL values are converted).
     Labs older than 2 days get the " (Mon d)" suffix on s, as for CHF. fhirData may also carry allergies: [AllergyIntolerance]. */
  const GEN_OBS = {   // key: [LOINC codes, name regex, name exclusion]
    na: [["2951-2", "2947-0"], /\bsodium\b/i, /urine|random|stool|fluid/i], k: [["2823-3", "6298-4"], /\bpotassium\b/i, /urine|random|stool|fluid/i],
    cl: [["2075-0", "2069-3"], /\bchloride\b/i, /urine|random|stool|fluid/i], hco3: [["1963-8", "1959-6", "2028-9"], /bicarbonate|\bhco3\b|carbon dioxide|\bco2\b/i, /urine|fluid|pco2|partial/i],
    cr: [["2160-0", "38483-4"], /\bcreatinine\b/i, /urine|random|ratio|clearance|egfr/i], egfr: [["62238-1", "33914-3", "48642-3", "48643-1", "98979-8", "88293-6", "69405-9"], /\begfr\b|glomerular filtration/i],
    urea: [["3094-0", "6299-2"], /\burea\b|\bbun\b/i, /urine|ratio|creatinine/i], mg: [["19123-9"], /\bmagnesium\b/i, /urine/i], po4: [["2777-1", "14879-1"], /phosph/i, /urine/i],
    ca: [["17861-6", "49765-1"], /\bcalcium\b/i, /ionized|ionised|urine/i], glucose: [["2345-7", "2339-0", "15074-8", "2340-3"], /\bglucose\b/i, /urine|csf|fluid|tolerance|pleural/i],
    wbc: [["6690-2", "26464-8"], /\bwbc\b|white blood cell|leuko?cytes?/i, /urine|csf|fluid|differential/i], hgb: [["718-7", "20509-6"], /h(?:a)?emoglobin|\bhgb\b/i, /a1c|corpuscular|mchc|\bmch\b|fetal|urine/i],
    plt: [["777-3", "26515-7", "778-1"], /platelets?/i, /mean|volume|mpv|distribution/i], inr: [["6301-6", "34714-6"], /\binr\b|international normali[sz]ed/i],
    lactate: [["2524-7", "32693-4", "2519-7"], /lactate|lactic/i, /csf|fluid/i], troponin: [["6598-7", "10839-9", "89579-7", "67151-1", "49563-0", "42757-5"], /troponin/i],
    bnp: [["30934-4", "33762-6", "71425-3", "83107-3"], /\bnt[- ]?pro[- ]?bnp\b|\bbnp\b|natriuretic/i], hr: [["8867-4"], /heart rate|\bpulse\b/i, /fetal/i],
    spo2: [["59408-5", "2708-6"], /spo2|oxygen saturation|o2 sat/i, /\bfio2\b|inhaled/i], temp: [["8310-5", "8331-1"], /body temperature|^\s*temperature\b/i, /skin|room|ambient/i], wt: [["29463-7", "3141-9"], /body weight|^\s*weight\b/i, /dry|birth|height/i]
  };
  const GEN_CONV = {   // to g/L, mmol/L, umol/L
    cr: (v, u) => (/mg\s*\/\s*dl/i.test(u) || v < 20 ? v * 88.4 : v), urea: (v, u) => (/mg\s*\/\s*dl/i.test(u) ? v * 0.357 : v), mg: (v, u) => (/mg\s*\/\s*dl/i.test(u) ? v * 0.4114 : v),
    po4: (v, u) => (/mg\s*\/\s*dl/i.test(u) ? v * 0.3229 : v), ca: (v, u) => (/mg\s*\/\s*dl/i.test(u) || v >= 5 ? v / 4.008 : v), glucose: (v, u) => (/mg\s*\/\s*dl/i.test(u) || v > 40 ? v / 18.016 : v),
    hgb: (v, u) => (/g\s*\/\s*dl/i.test(u) || v < 30 ? v * 10 : v), lactate: (v, u) => (/mg\s*\/\s*dl/i.test(u) ? v * 0.111 : v), temp: (v, u) => (/\bf\b|degf|fahrenheit/i.test(u) || v > 45 ? (v - 32) * 5 / 9 : v),
    wt: (v, u) => numOf(kgOf(v, u))
  };
  const GEN_RANGE = { na: [100, 180], k: [1.5, 9], cl: [60, 140], hco3: [3, 50], cr: [10, 2500], egfr: [1, 160], urea: [0.5, 100], mg: [0.2, 5], po4: [0.1, 6], ca: [1, 4], glucose: [1, 60], wbc: [0.1, 600], hgb: [30, 250],
    plt: [1, 2000], inr: [0.5, 15], lactate: [0.2, 30], hr: [20, 250], spo2: [50, 100], temp: [30, 43], wt: [1, 500] };
  const GEN_NOTE = {   // note fallback: [regex, group index for the number]; first plausible match wins
    na: [/\b(?:Na\+?|sodium)\b\s*[:=\-]?\s*(\d{2,3})(?!\d)/gi], k: [/\b(?:K\+?|potassium)\b\s*[:=\-]?\s*(\d(?:\.\d{1,2})?)(?!\d)/gi], cl: [/\b(?:Cl|chloride)\b\s*[:=\-]?\s*(\d{2,3})(?!\d)/gi],
    hco3: [/\b(?:HCO3-?|bicarb(?:onate)?|CO2)\b\s*[:=\-]?\s*(\d{1,2}(?:\.\d)?)(?!\d)/gi], cr: [/\b(?:Cr|creat(?:inine)?)\b\s*[:=\-]?\s*(\d{1,4}(?:\.\d{1,2})?)(?!\d)/gi],
    egfr: [/\be?GFR\b\s*[:=\-]?\s*[<>]?\s*(\d{1,3})(?!\d)/gi], urea: [/\b(?:urea|BUN)\b\s*[:=\-]?\s*(\d{1,3}(?:\.\d)?)(?!\d)/gi], mg: [/\b(?:Mg|magnesium)\b\s*[:=\-]?\s*(\d(?:\.\d{1,2})?)(?!\d)/gi],
    po4: [/\b(?:PO4|phos(?:phate|phorus)?)\b\s*[:=\-]?\s*(\d(?:\.\d{1,2})?)(?!\d)/gi], ca: [/\b(?:Ca|calcium)\b\s*[:=\-]?\s*(\d{1,2}(?:\.\d{1,2})?)(?!\d)/gi],
    glucose: [/\b(?:glucose|glu|BG|blood sugar)\b\s*[:=\-]?\s*(\d{1,3}(?:\.\d)?)(?!\d)/gi], wbc: [/\bWBC\b\s*[:=\-]?\s*(\d{1,3}(?:\.\d{1,2})?)(?!\d)/gi],
    hgb: [/\b(?:Hgb|Hb|h(?:a)?emoglobin)\b\s*[:=\-]?\s*(\d{1,3}(?:\.\d)?)(?!\d)/gi], plt: [/\b(?:Plt|platelets?)\b\s*[:=\-]?\s*(\d{1,4})(?!\d)/gi], inr: [/\bINR\b\s*[:=\-]?\s*(\d(?:\.\d{1,2})?)(?!\d)/gi],
    lactate: [/\b(?:lactate|lactic acid)\b\s*[:=\-]?\s*(\d{1,2}(?:\.\d)?)(?!\d)/gi], hr: [/\b(?:HR|heart rate|pulse)\b\s*[:=\-]?\s*(\d{2,3})(?!\d)/gi],
    spo2: [/\b(?:SpO2|O2 sats?|oxygen saturation)\b\s*[:=\-]?\s*(\d{2,3})(?!\d)/gi], temp: [/\b(?:temp(?:erature)?)\b\s*[:=\-]?\s*(\d{2,3}(?:\.\d)?)(?!\d)/gi],
    wt: [/(?<!dry\s)\b(?:weight|wt)\b\s*(?:on admission\s*)?[:\-]?\s*(?:is\s+)?(\d{2,3}(?:\.\d{1,2})?)\s*(?:kg|lbs?|pounds?)\b/gi]
  };
  function generalContext(ctx) {
    const adm = String(ctx.admissionText || ""), txt = adm + "\n" + String(ctx.problemListText || ""), fd = ctx.fhirData || {}, obs = fd.observations || [], now = ctx.now || Date.now(), g = {};
    const put = (k, v, s) => { if (v != null && v !== "" && !g[k]) g[k] = { v: String(v), s: String(s == null ? v : s) }; };
    const unitSuffix = { spo2: "%", temp: " °C", wt: " kg" };
    Object.keys(GEN_OBS).forEach((k) => {
      const d = GEN_OBS[k], o = obsLatest(obs, d[0], d[1], d[2]); let v = null, q = null;
      if (o) { q = qty(o); v = GEN_CONV[k] ? GEN_CONV[k](q.v, q.u) : q.v; if (!isFinite(v)) v = null; }
      if (v != null && (k === "troponin" || k === "bnp")) { const u = q.u ? " " + q.u : ""; put(k, String(+v.toFixed(3)), (k === "bnp" ? (/nt[- ]?pro/i.test(oName(o)) ? "NT-proBNP " : "BNP ") : "") + String(+v.toFixed(3)) + u + asOf(o, now)); return; }
      if (v != null) { const n = cleanNum(v), r = GEN_RANGE[k]; if (!r || (+n >= r[0] && +n <= r[1])) { put(k, n, n + (unitSuffix[k] || "") + asOf(o, now)); return; } }
      const defs = GEN_NOTE[k]; if (!defs) return;
      for (const re of defs) { re.lastIndex = 0; let m; while ((m = re.exec(txt))) { let x = k === "wt" ? numOf(kgOf(m[1], (m[0].match(/(kg|lbs?|pounds?)\b/i) || [])[1])) : numOf(m[1]); if (GEN_CONV[k] && k !== "wt") x = GEN_CONV[k](x, ""); if (!isFinite(x)) continue;
        const n = cleanNum(x), r = GEN_RANGE[k]; if (r && (+n < r[0] || +n > r[1])) continue; put(k, n, n + (unitSuffix[k] || "")); break; } re.lastIndex = 0; }
    });
    // troponin / BNP from the note (same patterns as CHF): value with unit
    if (!g.troponin) { const x = txt.match(/\b(?:hs-?)?(?:troponin|trop)\s*(?:I|T)?\s*[:\-]?\s*(\d[\d,.]*)\s*(ng\/L|ng\/mL|ug\/L)?/i); if (x) put("troponin", x[1], x[1] + (x[2] ? " " + x[2] : "")); }
    if (!g.bnp) { const x = txt.match(/\b(NT-?pro-?BNP|BNP)\b\s*[:\-]?\s*(\d[\d,]*(?:\.\d+)?)\s*(pg\/mL|ng\/L)?/i); if (x) put("bnp", x[2], (/nt/i.test(x[1]) ? "NT-proBNP " : "BNP ") + x[2] + (x[3] ? " " + x[3] : "")); }
    // blood pressure: a BP panel's components, or separate systolic / diastolic results, then the note
    const comp = (o, code) => ((o.component || []).find((c) => ((c.code && c.code.coding) || []).some((k) => k.code === code)) || {}).valueQuantity;
    const panel = obs.filter((o) => o && o.component && !/entered-in-error|cancelled/i.test(o.status || "") && comp(o, "8480-6") && comp(o, "8462-4")).sort((a, b) => tOf(b) - tOf(a))[0];
    const sysO = obsLatest(obs, ["8480-6"], /systolic/i), diaO = obsLatest(obs, ["8462-4"], /diastolic/i);
    if (panel && comp(panel, "8480-6") && comp(panel, "8462-4")) put("bp", Math.round(comp(panel, "8480-6").value) + "/" + Math.round(comp(panel, "8462-4").value), null);
    else if (sysO && diaO) put("bp", Math.round(qty(sysO).v) + "/" + Math.round(qty(diaO).v), null);
    if (!g.bp) { const m = txt.match(/\b(?:BP|blood pressure)\b\s*[:=\-]?\s*(\d{2,3})\s*\/\s*(\d{2,3})(?!\d)/i); if (m && +m[1] >= 50 && +m[1] <= 300 && +m[2] >= 20 && +m[2] <= 200) put("bp", m[1] + "/" + m[2], null); }
    // oxygen: flow (L/min, 0 = room air) from FHIR, else "on 2 L/min" / "room air" in the note
    const fl = obsLatest(obs, ["3151-8"], /oxygen flow|inhaled oxygen flow/i);
    if (fl) { const f = qty(fl).v; put("o2", f > 0 ? cleanNum(f) + " L/min" : "room air"); }
    else { const om = txt.match(/\bSpO2\b[^.\n;]{0,25}?\d{2,3}\s*%?\s*(?:on|@|with)\s*(\d+(?:\.\d+)?\s*L(?:\/min)?|room air|RA\b)/i) || txt.match(/\b(room air)\b/i); if (om) put("o2", /^ra$/i.test(om[1].trim()) ? "room air" : om[1].replace(/\s+/g, " ").replace(/L$/i, "L/min").trim()); }
    // allergies: FHIR AllergyIntolerance (active), else the note ("Allergies: ...", NKDA)
    const al = (Array.isArray(fd.allergies) ? fd.allergies : []).filter((a) => a && !/entered-in-error/i.test(JSON.stringify((a.verificationStatus || {}).coding || "")) && !/inactive|resolved/i.test(JSON.stringify((a.clinicalStatus || {}).coding || "")))
      .map((a) => { const c = a.code || {}, n = c.text || ((c.coding || []).map((k) => k.display).filter(Boolean)[0]) || ""; const rx = ((a.reaction || [])[0] || {}).manifestation, r = rx && rx[0] && (rx[0].text || ((rx[0].coding || [])[0] || {}).display); return n ? n + (r ? " (" + r + ")" : "") : ""; }).filter(Boolean);
    if (al.length) put("allergies", al.join("; "));
    else if (/\b(?:NKDA|NKA|no known (?:drug )?allergies)\b/i.test(txt) && !/\ballerg(?:y|ies)\b\s*[:\-]\s*(?!no known|nkda)[a-z]/i.test(txt)) put("allergies", "NKDA");
    else { const am = adm.match(/\ballerg(?:y|ies)\b[^:\n]{0,20}[:\-][ \t]*([^\n]*(?:\n(?![ \t]*\n)[ \t]*(?:[-•*]|\w+ \w+\b(?!:))[^\n]*){0,3})/i); if (am) { const t = am[1].split("\n").map((x) => x.replace(/^[\s\-•*]+/, "").trim()).filter(Boolean).join("; "); if (t && !/^[\[_\]\s]+$/.test(t)) put("allergies", t.slice(0, 200)); } }
    // meds: active FHIR home meds (MedicationRequest + MedicationStatement, inpatient orders left out) merged with the pasted med list / the note's medication section
    const lines = [], seen = new Set(), key = (l) => (l.toLowerCase().match(/[a-z][a-z-]{2,}/) || [l.toLowerCase()])[0];
    const addMed = (l) => { l = l.replace(/^[\s\-•*\d.)]+/, "").replace(/\s+/g, " ").trim(); if (!l || GDMT_SKIP.test(l) || seen.has(key(l))) return; seen.add(key(l)); lines.push(l); };
    (Array.isArray(fd.meds) ? fd.meds : []).filter((r) => !isInpatientOrder(r)).map(fhirMedLine).filter(Boolean).forEach(addMed);
    String(ctx.medText || "").split("\n").forEach((l) => { if (/\d\s*(?:mg|mcg|g|units?|ml)\b|\b(?:po|iv|sc|daily|bid|tid|qhs|prn)\b/i.test(l) || !/:\s*$/.test(l)) addMed(l); });
    const sec = adm.match(/^[ \t]*(?:home |pre-?admission |admission |current |outpatient )?(?:medications?|meds)\b[^\n:]{0,25}:?[ \t]*\n((?:[ \t]*[^\n:]*\n?)+?)(?:\n[ \t]*\n|^[ \t]*[A-Z][A-Za-z /&()'-]{2,40}:[ \t]*$|$(?![\s\S]))/im);
    if (sec) sec[1].split("\n").forEach((l) => { if (/\d\s*(?:mg|mcg|g|units?|ml)\b|\b(?:po|iv|sc|daily|bid|tid|qhs|prn)\b/i.test(l)) addMed(l); });
    if (lines.length) put("meds", lines.join("; "));
    return g;
  }
  const GEN_TOKEN_ALIAS = { sodium: "na", potassium: "k", chloride: "cl", bicarb: "hco3", bicarbonate: "hco3", creatinine: "cr", bun: "urea", magnesium: "mg", phos: "po4", phosphate: "po4", calcium: "ca", glu: "glucose",
    hb: "hgb", hemoglobin: "hgb", platelets: "plt", trop: "troponin", sat: "spo2", sats: "spo2", weight: "wt", temperature: "temp", allergy: "allergies", pulse: "hr" };
  const GEN_TOKENS = ["na", "k", "cl", "hco3", "cr", "egfr", "urea", "mg", "po4", "ca", "glucose", "wbc", "hgb", "plt", "inr", "lactate", "troponin", "bnp", "bp", "hr", "spo2", "o2", "temp", "wt", "allergies", "meds"];
  const GEN_LABELS = { na: ["Na", "Sodium"], k: ["K", "Potassium"], cl: ["Cl", "Chloride"], hco3: ["HCO3", "Bicarb", "Bicarbonate"], cr: ["Cr", "Creatinine"], egfr: ["eGFR"], urea: ["Urea", "BUN"], mg: ["Mg", "Magnesium"],
    po4: ["PO4", "Phos", "Phosphate"], ca: ["Ca", "Calcium"], glucose: ["Glucose", "Glu"], wbc: ["WBC"], hgb: ["Hgb", "Hb", "Hemoglobin"], plt: ["Plt", "Platelets"], inr: ["INR"], lactate: ["Lactate"], troponin: ["Troponin", "Trop"],
    bnp: ["BNP", "NT-proBNP"], bp: ["BP"], hr: ["HR"], spo2: ["SpO2", "O2 sat", "Sats"], temp: ["Temp", "Temperature"], wt: ["Weight", "Wt"] };
  const GEN_UNIT_NEXT = /^\s*(?:%|°|bpm|kg|mmol|umol|µmol|g\/L|L\/min|ng|pg|x\s*10|\/\s*(?:min|L))/i;     // the template already prints the unit after the blank
  /* applyGeneralFill(body, general, { labels }): {{token}} -> value (or [__] when missing; unknown tokens are left alone); then, if labels, "Label [__]" / "Label: [__]" -> "Label value" */
  function applyGeneralFill(body, g, opts) {
    let out = String(body).replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (m, t) => { const k = GEN_TOKEN_ALIAS[t.toLowerCase()] || t.toLowerCase(); if (GEN_TOKENS.indexOf(k) < 0) return m; return g[k] ? g[k].s : "[__]"; });
    if (opts && opts.labels) Object.keys(GEN_LABELS).forEach((k) => { if (!g[k]) return;
      const re = new RegExp("(?<![\\w/-])(" + GEN_LABELS[k].map((x) => x.replace(/[.*+?^${}()|[\]\\\/-]/g, "\\$&")).join("|") + ")(\\s*[:=]?\\s*)\\[__\\]([^\\n]{0,12})", "gi");
      out = out.replace(re, (m, lab, sep, after) => lab + (sep || " ") + (GEN_UNIT_NEXT.test(after) ? g[k].v : g[k].s) + after); });
    return out;
  }
  const DM_SLOTS = [
    { re: /^- Type \/ A1c:/, vals: (d) => [d.dmType, d.a1c] },
    { re: /^- Home meds:/, vals: (d) => [d.medsText] }
  ];
  /* ---------- Pulmonary embolism: imaging search (CTPA / CT chest / V/Q), sPESI, 2026 AHA/ACC clinical category A-E + R ----------
     peContext(ctx) reads the same ctx as populateTemplate. Extra FHIR input: fhirData.reports = [{ kind: "DiagnosticReport" | "DocumentReference", title, date, text }] and
     fhirData.birthDate / fhirData.conditions (see TKFhirData in notebook-open.js). Order (Data Priority Rule): FHIR first, then the pasted admission note.
     The category is a SUGGESTION from keyword + threshold rules (unverified decision support): C1 = no RV strain and no raised biomarker (sPESI >= 1 only), C2 = one of RV strain /
     raised biomarker, C3 = both; D1 = transient hypotension (or latest SBP < 90 without pressors: confirm transient vs persistent), D2 = normotensive shock / hypoperfusion
     (lactate >= 2 mmol/L, oliguria, cold extremities), E1 = persistent hypotension / pressors / cardiogenic shock, E2 = refractory shock / arrest. Check the current guideline and local protocol. */
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmtMD = (t) => { const d = new Date(t); return MONTHS[d.getUTCMonth()] + " " + d.getUTCDate(); };
  const negBefore = (s, i) => /\b(?:no|not|without|denies|denied|negative for|absence of|ruled out|nil|never|free of)\b[^.\n;]{0,40}$/i.test(s.slice(Math.max(0, i - 45), i));
  /* first match of re in txt that is not negated ("no cancer", "denies chest pain"); returns the matched text or null */
  const firstTerm = (txt, re) => { const g = new RegExp(re.source, "gi"); let m; while ((m = g.exec(txt))) { if (!negBefore(txt, m.index)) return m[0]; if (!m[0]) g.lastIndex++; } return null; };
  const PE_CANCER = /\b(?:cancer|carcinoma|malignan\w*|metasta\w*|lymphoma|leuk[a]?emia|myeloma|adenocarcinoma|sarcoma|melanoma|glioblastoma|chemotherapy)\b/;
  const PE_CARDIOPULM = /\b(?:chf|heart failure|hfref|hfpef|copd|emphysema|chronic bronchitis|chronic lung disease|chronic respiratory failure|interstitial lung disease|pulmonary fibrosis|home o2|home oxygen)\b|\bILD\b/;
  const PE_SYMPTOMS = /\b(?:dyspnea|dyspnoea|shortness of breath|SOB|chest pain|pleuritic|syncope|presyncope|hemoptysis|palpitations)\b/;
  const PE_IMG_RE = /\b(CTPA|CT\s+pulmonary\s+angio\w*|pulmonary\s+embol\w+\s+protocol|PE\s+protocol|CT\s+PE|CT\s+(?:scan\s+)?(?:of\s+the\s+)?(?:chest|thorax)|V\s*\/\s*Q|VQ\s+scan|ventilation\s*[\/-]?\s*perfusion|lung\s+scan)\b/gi;
  const PE_CLOT = [["saddle", /\bsaddle\b/], ["main PA", /\bmain\s+(?:pulmonary\s+)?arter\w*|\bmain\s+PA\b|\bcentral\s+(?:pulmonary\s+)?(?:emboli|embol\w*|clot)/], ["lobar", /\blobar\b/], ["segmental", /\bsegmental\b/], ["subsegmental", /\bsub-?segmental\b/]];
  const PE_RV_POS = /\bRV\s+strain\b|\bright\s+(?:heart|ventric\w+)\s+strain\b|\bRV\s*\/\s*LV[^.\n;]{0,25}?(?:>|≥|>=|greater than)\s*1(?:\.\d+)?\b|\b(?:inter)?ventricular\s+septum[^.\n;]{0,30}(?:flatten\w*|bow\w*)|\bseptal\s+(?:flattening|bowing)|\b(?:RV|right ventric\w+)\s+(?:dilat\w+|enlarge\w+|dysfunction)|\bdilat\w+\s+(?:right ventric\w+|RV)\b|\bcontrast\s+reflux\b/;
  const PE_RV_NEG = /\bno\s+(?:evidence\s+of\s+|CT\s+evidence\s+of\s+|signs?\s+of\s+)?(?:RV|right\s+(?:heart|ventricular))\s+(?:strain|dilat\w+|dysfunction)|\bwithout\s+(?:evidence\s+of\s+)?(?:RV|right\s+(?:heart|ventricular))\s+strain|\bnormal\s+(?:RV|right\s+ventric\w+)|\bRV\s*\/\s*LV[^.\n;]{0,25}?(?:<|≤|<=|less than)\s*1(?:\.0)?\b|\bno\s+(?:interventricular\s+)?septal\s+(?:flattening|bowing)/i;
  const PE_NOPE = /\bno\s+(?:\w+\s+){0,3}(?:pulmonary\s+embol\w+|PE\b|filling\s+defects?|emboli\b)|\bnegative\s+for\s+(?:acute\s+)?(?:pulmonary\s+)?embol\w+|\bno\s+evidence\s+of\s+(?:acute\s+)?(?:pulmonary\s+)?(?:embol\w+|thromb\w+)/i;
  const PE_VQ_RESULT = /\b(?:very\s+low|low|intermediate|high)\s+probability\b|\bnormal\s+(?:perfusion|scan|study|V\s*\/\s*Q)\b|\b(?:unmatched|mismatched)\s+(?:perfusion\s+)?defects?\b|\bno\s+(?:perfusion\s+)?(?:mismatch|defects?)\b/i;
  const PE_NOT_DONE_AFTER = /^\W{0,3}(?:ordered|pending|to be\b|requested|planned|scheduled|not\s+(?:done|performed|possible)|contraindicated|unavailable|recommended|will\b|if\b|vs\b|versus)/i;
  const PE_NOT_DONE_BEFORE = /(?:ordered|will\s+(?:get|have)|to\s+get|rule\s+out|r\/o|consider\w*|recommend\w*|suggest\w*|awaiting|pending|needs?|requested|\bif)\W{0,3}$/i;
  const PE_DATE_RE = /\b(\d{4})-(\d{2})-(\d{2})\b|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/i;
  /* all CTPA / CT chest / V/Q results in one text, as { modality, date, clot, rv, found } */
  function peScanImaging(text, o) {
    const hits = [], g = new RegExp(PE_IMG_RE.source, "gi"); let m;
    while ((m = g.exec(text))) {
      const before = text.slice(Math.max(0, m.index - 35), m.index), after = text.slice(m.index + m[0].length, m.index + m[0].length + 70);
      if (PE_NOT_DONE_AFTER.test(after) || PE_NOT_DONE_BEFORE.test(before)) continue;
      let win = text.slice(m.index, m.index + (o.fhir ? 1800 : 700)); if (!o.fhir) win = win.split(/\n\s*\n/)[0];
      const isVQ = /V\s*\/\s*Q|VQ|ventilation|lung\s+scan/i.test(m[0]), isChest = /CT\s+(?:scan\s+)?(?:of\s+the\s+)?(?:chest|thorax)/i.test(m[0]);
      if (isChest && !/\bembol\w*|\bPE\b|filling\s+defect|thromb\w+|\bclot\b/i.test(win)) continue;           // a chest CT that never mentions PE is not a PE study
      const modality = isVQ ? "V/Q scan" : isChest ? "CT chest" : "CTPA";
      let clot = null;
      if (isVQ) { const v = win.match(PE_VQ_RESULT); clot = v ? v[0].toLowerCase().replace(/\s+/g, " ") : null; }
      else { const names = PE_CLOT.filter((x) => firstTerm(win, x[1])).map((x) => x[0]); clot = names.length ? names.join(" + ") : (PE_NOPE.test(win) ? "no PE" : null); }
      let rv = null; const pos = firstTerm(win, PE_RV_POS);
      if (pos) rv = /^RV\s+strain$/i.test(pos) ? "RV strain" : "RV strain (" + pos.replace(/\s+/g, " ").trim() + ")";
      else { const rm = win.match(/\bRV\s*\/\s*LV[^0-9.\n;]{0,30}(\d(?:\.\d+)?)/i);
        if (rm && +rm[1] > 1) rv = "RV strain (RV/LV " + rm[1] + ")"; else if (PE_RV_NEG.test(win) || (rm && +rm[1] <= 1)) rv = "no RV strain"; }
      let date = o.date || null;
      if (!date) { const d = (text.slice(Math.max(0, m.index - 40), m.index + 120)).match(PE_DATE_RE);
        if (d) date = d[1] ? MONTHS[+d[2] - 1] + " " + +d[3] : d[4][0].toUpperCase() + d[4].slice(1, 3).toLowerCase() + " " + +d[5]; }
      if (!(clot || rv || date || o.fhir)) continue;                                    // a bare mention with no result and no date is not a study
      hits.push({ modality, date, clot, rv, found: !!(clot || rv), t: o.t || 0, src: o.fhir ? "fhir" : "note" });
    }
    return hits;
  }
  function peImaging(ctx, txt) {
    const reports = ((ctx.fhirData || {}).reports || []).filter((r) => r && (r.text || r.title)).map((r) => ({ text: (r.title ? r.title + ": " : "") + (r.text || ""), t: Date.parse(r.date || "") || 0 }))
      .sort((a, b) => b.t - a.t);
    let hits = [];
    reports.forEach((r) => { hits = hits.concat(peScanImaging(r.text, { fhir: true, t: r.t, date: r.t ? fmtMD(r.t) : null })); });
    hits = hits.concat(peScanImaging(txt, {}));
    const h = hits.find((x) => x.found) || hits[0]; if (!h) return null;
    return { hit: h, text: [h.modality, h.date || "date [__]", h.clot || (h.modality === "V/Q scan" ? "result [__]" : "clot location [__]"), h.rv || "RV status [__]"].join(", ") };
  }
  /* RV function from an echo / POCUS line: { text, abnormal } */
  function peEchoRV(txt) {
    const segs = txt.split(/\n|(?<=[.;])\s+/);
    for (const s of segs) {
      if (!/\b(?:echo(?:cardiogram)?|TTE|POCUS|TAPSE|RV function)\b/i.test(s)) continue;
      const m = s.match(/\b(?:RV|right\s+ventric\w*|TAPSE)\b[^.\n;]*/i); if (!m) continue;
      const t = trimPhrase(m[0]).slice(0, 90);
      const abn = /\b(?:dilat\w+|enlarg\w+|dysfunction|hypokine\w+|(?:mildly|moderately|severely)?\s*reduced|impaired|McConnell|D-?shap\w+|flatten\w+)\b/i.test(t) && !/\bno\b|\bwithout\b/i.test(t);
      const norm = /\b(?:normal|preserved)\b/i.test(t);
      return { text: t, abnormal: abn && !norm ? true : norm ? false : null };
    }
    return null;
  }
  const PE_PROVOKERS = [
    ["recent surgery", /\b(?:post-?op(?:erative)?|surgery|arthroplasty|THA|TKA|hip\s+(?:replacement|fracture)|ORIF)\b/, true], ["immobilization / bed rest", /\b(?:immobili[sz]\w+|bed\s?rest|cast\b|long\s+(?:flight|haul)|prolonged\s+travel)\b/, true],
    ["trauma / fracture", /\b(?:trauma|fracture|fall with)\b/, true], ["hormone therapy", /\b(?:estrogen|OCP|oral\s+contraceptive|HRT|hormone\s+therapy|testosterone|tamoxifen)\b/, false],
    ["pregnancy / postpartum", /\b(?:pregnan\w+|postpartum|post-partum)\b/, false], ["active cancer", PE_CANCER, false], ["central line / PICC", /\b(?:PICC|central\s+line|indwelling\s+catheter)\b/, false]];
  function peContext(ctx) {
    const adm = String(ctx.admissionText || ""), prob = String(ctx.problemListText || ""), txt = adm + "\n" + prob, fd = ctx.fhirData || {}, now = ctx.now || Date.now(), g = generalContext(ctx), c = {};
    const condText = (fd.conditions || []).map((x) => x && x.text).filter(Boolean).join("\n"), hx = txt + "\n" + condText, pmhKnown = !!(adm.trim() || condText);
    // age: note first ("82 y/o", "age 82", "82F"), then the chart's birth date
    let age = null; const am = txt.match(/\b(\d{2,3})\s*[- ]?\s*(?:y\/?o|yo|y\.o\.|years?[- ]old|yr[- ]?old)\b/i) || txt.match(/\bage\s*[:\-]?\s*(\d{2,3})\b/i) || txt.match(/\b(\d{2,3})\s*(?:M|F|male|female)\b/);
    if (am && +am[1] >= 16 && +am[1] <= 120) age = +am[1];
    else if (fd.birthDate && Date.parse(fd.birthDate)) age = Math.floor((now - Date.parse(fd.birthDate)) / 31557600000);
    const hr = g.hr ? numOf(g.hr.v) : null, sbp = g.bp ? +g.bp.v.split("/")[0] : null, spo2 = g.spo2 ? numOf(g.spo2.v) : null;
    const cancer = pmhKnown ? !!firstTerm(hx, PE_CANCER) : null, cp = pmhKnown ? !!firstTerm(hx, PE_CARDIOPULM) : null;
    const comps = [["age", age == null ? null : age > 80], ["cancer", cancer], ["chronic cardiopulmonary disease", cp], ["HR", hr == null ? null : hr >= 110], ["SBP", sbp == null ? null : sbp < 100], ["SpO2", spo2 == null ? null : spo2 < 90]];
    const score = comps.filter((x) => x[1] === true).length, missing = comps.filter((x) => x[1] == null).map((x) => x[0]);
    const pt = (v, flag, fmt) => (v == null ? null : (fmt ? fmt(v) : String(v)) + (flag ? " (+1)" : ""));
    c.l2 = [pt(age, age > 80), cancer == null ? null : cancer ? "yes (+1)" : "no", cp == null ? null : cp ? "yes (+1)" : "no", pt(hr, hr >= 110), pt(sbp, sbp < 100), pt(spo2, spo2 < 90, (v) => v + "%")];
    // imaging, biomarkers, echo
    const img = peImaging(ctx, txt); c.l3 = [img && img.text];
    const echo = peEchoRV(txt), rvImg = img && img.hit.rv ? /^RV strain/.test(img.hit.rv) : null, rvPos = rvImg === true || (echo && echo.abnormal === true), rvNeg = !rvPos && (rvImg === false || (echo && echo.abnormal === false));
    const unit = (x) => (x && (/(ng\/L|pg\/mL|ng\/mL|ug\/L|µg\/L|mcg\/L)/i.exec(x.s) || [])[1]) || "";
    let trop = null; if (g.troponin) { const v = numOf(g.troponin.v), u = unit(g.troponin); trop = /ng\/L/i.test(u) ? v > 14 : /ng\/mL|ug\/L|µg\/L|mcg\/L/i.test(u) ? v > 0.04 : null; }
    if (firstTerm(txt, /\b(?:hs-?)?troponin\w*\s*(?:was\s+|is\s+)?(?:elevated|positive|raised)\b/)) trop = true;
    let bnp = null; if (g.bnp) { const v = numOf(g.bnp.v); bnp = /^NT/i.test(g.bnp.s) ? v > 600 : v > 100; }
    if (firstTerm(txt, /\b(?:NT-?pro-?)?BNP\s*(?:was\s+|is\s+)?(?:elevated|raised)\b/)) bnp = true;
    const bio = trop === true || bnp === true ? true : trop === false || bnp === false ? false : null;
    const lact = g.lactate ? numOf(g.lactate.v) : null;
    c.l4 = [g.troponin ? g.troponin.s : null, g.bnp ? g.bnp.s : null, g.lactate ? g.lactate.v + " mmol/L" + g.lactate.s.slice(g.lactate.v.length) : null, echo ? echo.text : null];
    // hemodynamics / hypoxemia
    const arrest = firstTerm(txt, /\bcardiac arrest|\bPEA arrest|\bROSC\b|\brefractory shock|\bcode blue\b/), pressor = firstTerm(txt, /\bcardiogenic shock|\bobstructive shock|\bpersistent hypotension|\b(?:on|started|requiring|needs?|initiated)\s+(?:vasopressors?|pressors?|norepinephrine|noradrenaline|levophed|epinephrine|vasopressin)\b/);
    const hypoperf = firstTerm(txt, /\bnormotensive shock|\bhypoperfusion|\boliguri\w*|\bcold extremities|\bcool extremities|\bmottl\w+|\bend-organ (?:dysfunction|hypoperfusion)/) || (lact != null && lact >= 2 ? "lactate" : null);
    const hypot = firstTerm(txt, /\btransient hypotension|\bhypotensi\w+/) || (sbp != null && sbp < 90 ? "SBP" : null);
    const o2doc = (g.o2 && g.o2.s !== "room air") || !!firstTerm(txt, /\b(?:supplemental|home)\s+(?:oxygen|O2)\b|\bon\s+\d+(?:\.\d+)?\s*L(?:\/min)?\s*(?:NP|NC|O2|oxygen)\b|\bnasal\s+(?:cannula|prongs)\b|\bhigh[- ]flow\b|\bHFNC\b|\bNRB\b/);
    const hypox = (spo2 != null && spo2 < 90) || o2doc, rKnown = hypox || spo2 != null || (g.o2 && g.o2.s === "room air");
    // category
    const incidental = !!firstTerm(txt, /\bincidental(?:ly)?\b[^.\n]{0,50}(?:PE\b|pulmonary embol\w+|filling defect)|(?:PE\b|pulmonary embol\w+)[^.\n]{0,40}\bincidental/) && !firstTerm(adm, PE_SYMPTOMS);
    const subsegOnly = img && img.hit.clot === "subsegmental";
    let cat = null, note = "";
    if (arrest) cat = "E2"; else if (pressor) cat = "E1"; else if (hypoperf) cat = "D2"; else if (hypot) { cat = "D1"; note = " (verify transient vs persistent: persistent = E1)"; }
    else if (incidental) cat = "A";
    else if (score === 0 && !rvPos && bio !== true) { if (comps.some((x) => x[1] != null)) cat = subsegOnly ? "B1" : img && img.hit.clot && !/^no PE$|probability|normal|mismatch|defect/.test(img.hit.clot) ? "B2" : "B (B1 if subsegmental only, else B2)"; }
    else if (score >= 1 || rvPos || bio === true) { cat = "C" + (rvPos && bio === true ? 3 : rvPos || bio === true ? 2 : 1); if (rvImg == null && !echo) note = " (RV strain not found)"; if (bio == null) note += " (biomarkers not found)"; }
    if (cat && score === 0 && missing.length && /^(?:A|B)/.test(cat)) note += " (provisional: " + missing.join(", ") + " not found)";
    c.cat = cat; c.R = hypox; c.score = score;
    const rText = !rKnown ? null : hypox ? "R" + (spo2 != null ? " (SpO2 " + spo2 + "%" + (g.o2 && g.o2.s !== "room air" ? " on " + g.o2.s : "") + ")" : o2doc ? " (on O2)" : "") : "none (SpO2 " + spo2 + "%" + (g.o2 && g.o2.s === "room air" ? " on room air" : "") + ")";
    c.l1 = [cat ? cat + note : null, rText, cat || score ? score + (score === 0 && missing.length ? " (provisional: " + missing.join(", ") + " not found)" : "") : null];
    // disposition + Hestia
    const dispo = { A: "Outpatient discharge eligible (incidental, asymptomatic)", B: "Early / outpatient discharge favored; confirm Hestia below", C1: "Inpatient ward; HaH only if no RV strain / biomarker elevation and per local protocol",
      C: "Inpatient (ward / monitored bed); reassess for step-down", D: "Step-down / close inpatient monitoring; consider PERT consult", E: "Urgent multidisciplinary PERT activation; ICU / advanced reperfusion" };
    const dk = !cat ? null : cat === "C1" ? "C1" : cat[0];
    c.l5 = [dk ? dispo[dk] + (hypox && /^[AB]/.test(cat) ? "; R: hypoxemic, higher decompensation risk" : "") : null];
    const bleed = firstTerm(txt, /\bactive\s+(?:bleeding|hemorrhage)|\bGI\s+bleed\w*|\bmelena\b|\bhematochezia\b|\bhematemesis\b|\bgross\s+hematuria|\bintracranial\s+(?:hemorrhage|bleed)|\bmajor\s+bleed\w*/);
    const egfr = g.egfr ? g.egfr.v + " mL/min" + g.egfr.s.slice(g.egfr.v.length) + (numOf(g.egfr.v) < 30 ? " (< 30: not Hestia-eligible)" : "") : null;
    const o2need = spo2 == null && !g.o2 ? null : [spo2 != null ? "SpO2 " + spo2 + "%" : null, g.o2 ? (g.o2.s === "room air" ? "on room air" : "on " + g.o2.s) : null].filter(Boolean).join(" ");
    c.l6 = [bleed ? "documented: " + bleed.toLowerCase() : null, egfr, o2need || null, null];
    // provoking factors (recent-ness required for surgery / trauma / immobilization)
    const prov = PE_PROVOKERS.filter((p) => { const g2 = new RegExp(p[1].source, "gi"); let m; while ((m = g2.exec(hx))) { if (negBefore(hx, m.index)) continue;
      if (!p[2] || /\brecent\w*|post-?op|\bPOD\s*\d|\bs\/p\b|\bdays?\s+ago|\bweeks?\s+ago|last\s+(?:week|month)|\bsince\b|\bwithin\b/i.test(hx.slice(Math.max(0, m.index - 50), m.index + 60))) return true; } return false; }).map((p) => p[0]);
    c.l7 = [prov.length ? prov.join(", ") : null];
    return c;
  }
  const PE_SLOTS = [
    { re: /^- 2026 AHA\/ACC category:/, vals: (c) => c.l1 || [null, null, null] },
    { re: /^- sPESI inputs:/, vals: (c) => c.l2 || [null, null, null, null, null, null] },
    { re: /^- Diagnostic imaging/, vals: (c) => c.l3 || [null] },
    { re: /^- Biomarkers & echo:/, vals: (c) => c.l4 || [null, null, null, null] },
    { re: /^- Disposition:/, vals: (c) => c.l5 || [null] },
    { re: /^- Hestia screen:/, vals: (c) => c.l6 || [null, null, null, null] },
    { re: /^- Provoked vs unprovoked:/, vals: (c) => c.l7 || [null] }
  ];
  /* ---------- Febrile neutropenia: MASCC auto-fill, guidance card text, Daily Note slots ---------- */
  const FN_GUIDE = {
    banner: "**Antibiotics within 60 minutes** of presentation/fever onset. Treat any fever post-chemotherapy (within ~6 weeks) as febrile neutropenia until CBC confirms ANC ≥ 0.5 × 10⁹/L.",
    url: "http://www.bccancer.bc.ca/health-professionals/clinical-resources/cancer-management-manual/symptom-management/febrile-neutropenia",
    bullets: [
      { t: "**Definition:** Single oral temp ≥ 38.3 °C (or ≥ 38.0 °C for ≥ 1 h) **AND** ANC < 0.5 × 10⁹/L (or < 1.0 × 10⁹/L predicted to fall < 0.5 within 48 h)." },
      { t: "**Immediate Workup (before/with 1st dose):** Blood cultures × 2 sets (peripheral + **every lumen** of any CVC/PICC/port for differential time-to-positivity), CBC + diff, lytes, extended lytes, Cr/eGFR, LFTs, lactate, urinalysis + urine culture, CXR. Swab mucositis/skin lesions or respiratory viral panel if symptomatic." },
      { t: "**Empiric IV Antibiotics (adjust for CrCl & prior spectrum):**", sub: [
        "Standard: Piperacillin-tazobactam 4.5 g IV q6h (or Cefepime 2 g IV q8h).",
        "Non-severe PCN allergy (rash/hives): Cefepime 2 g IV q8h (or Meropenem 1 g IV q8h).",
        "Severe IgE-mediated PCN allergy (anaphylaxis): Meropenem 1 g IV q8h (or Aztreonam 2 g IV q8h + Vancomycin).",
        "Add Vancomycin (15–20 mg/kg IV; load 25–30 mg/kg if septic): Suspected catheter/port infection, skin/soft tissue infection, mucositis, pneumonia, MRSA colonization, or hemodynamic instability.",
        "Septic shock / ICU: Meropenem 1 g IV q8h + Vancomycin (± Tobramycin/Gentamicin); early ICU consult."] },
      { t: "**Risk Stratification (MASCC ≥ 21 = Low Risk):** Selected low-risk patients (solid tumour, no profound/prolonged neutropenia ≤ 7 days, reliable follow-up, no N/V) may step down to PO Ciprofloxacin 500–750 mg BID + Amoxicillin-clavulanate 875 mg BID after initial IV observation; admit hematologic malignancies or profound ANC (< 0.1 × 10⁹/L)." },
      { t: "**Supportive & Precautions:** **No rectal exams, rectal temps, or suppositories.** Hold myelosuppressive chemo; continue antiviral/PJP prophylaxis if prescribed. **G-CSF (Filgrastim):** Not routine for uncomplicated FN; consider if high-risk (profound ANC < 0.1, expected duration > 10 days, pneumonia, invasive fungal infection, sepsis, or age > 65)." },
      { t: "**Neutropenic Enterocolitis (Typhlitis):** Fever + RLQ/abdominal pain + diarrhea → NPO, bowel rest, NGT if obstructed, CT abdomen/pelvis, Piperacillin-tazobactam or Meropenem (+ Metronidazole if using Cefepime); early general surgery consult if peritonitis/perforation." },
      { t: "**Persistent Fever (> 4–7 days):** Broaden workup—CT chest/sinuses, serum galactomannan / β-D-glucan, re-culture lines (evaluate for line removal), *C. difficile* toxin, drug fever, and empiric antifungal (Caspofungin or Voriconazole/Liposomal Amphotericin B) + ID/Hematology consult." }
    ]
  };
  /* MASCC items: [key, label, points]. burden is a 3-way choice (5 / 3 / 0), the others are all-or-nothing. */
  const MASCC_ITEMS = [["nohypo", "No hypotension (SBP > 90)", 5], ["nocopd", "No COPD", 4], ["solid", "Solid tumor or no prior fungal infection", 4], ["nodehyd", "No dehydration requiring IV fluids", 3], ["outpt", "Outpatient status at onset", 3], ["age60", "Age < 60", 2]];
  const MASCC_BURDEN = [["mild", "No or mild symptoms (5)", 5], ["moderate", "Moderate symptoms (3)", 3], ["severe", "Severe symptoms (0)", 0]];
  function masccAuto(text, opts) {
    opts = opts || {}; const t = String(text || ""), r = { burden: null, nohypo: null, nocopd: null, solid: null, nodehyd: null, outpt: null, age60: null, explicit: null };
    if (!t.trim() && !(opts.sbp && opts.sbp.length) && opts.age == null) return r;
    if (/(?<!\bno\s)(?<!\bnot\s)(?<!\bnon-?)\b(?:severe|septic|obtunded)\b/i.test(t)) r.burden = "severe";
    else if (/(?<!\bno\s)(?<!\bnot\s)\bmoderate\b/i.test(t)) r.burden = "moderate";
    else if (/\bmild\b|\bwell[- ]appearing\b|\bno acute distress\b|\bNAD\b/i.test(t)) r.burden = "mild";
    const sb = (opts.sbp || []).slice(); let m; const re = /\b(?:SBP|BP|blood pressure)\s*[:=]?\s*(\d{2,3})\b/gi; while ((m = re.exec(t))) sb.push(+m[1]);
    const ok = sb.filter((v) => v >= 50 && v <= 300);
    if (ok.length) r.nohypo = ok.some((v) => v > 90); else if (/\bno hypotension\b|\bnormotensive\b/i.test(t)) r.nohypo = true;
    if (/\bno copd\b/i.test(t)) r.nocopd = true; else if (t.trim()) r.nocopd = !/\bcopd\b|\bemphysema\b/i.test(t);
    const heme = /\b(?:leuk[a]?emia|lymphoma|myeloma|\bAML\b|\bALL\b|\bCLL\b|\bMDS\b|myelodysplas\w*)/i.test(t);
    if (/\bsolid tumou?rs?\b|\bno (?:prior|previous|known) fungal\b|\bno (?:history|hx) of (?:invasive )?fungal\b|\bno invasive fungal\b/i.test(t)) r.solid = true;
    else if (heme && !/\bfungal\b|aspergill|candid(?:a|emia)|mucor/i.test(t)) r.solid = true;
    if (/\bno dehydration\b|\bwell[- ]hydrated\b|\bmoist mucous membranes\b/i.test(t)) r.nodehyd = true;
    if (/\badmitted from (?:the )?(?:ED|ER|emergency)\b|\bpresented from home\b|\boutpatient\b(?!\s+(?:medications?|meds|clinic|follow|pharmacy))/i.test(t)) r.outpt = true;
    let age = opts.age != null && opts.age !== "" ? parseInt(opts.age, 10) : NaN;
    if (!isFinite(age)) { const a = t.match(/\b(\d{1,3})\s*(?:-|\s)?\s*(?:years?[- ]old|yo\b|y\/o|y\.o\.|yr[- ]old)/i); if (a) age = +a[1]; }
    if (isFinite(age) && age > 0 && age < 120) r.age60 = age < 60;
    const x = t.match(/\bMASCC(?:\s+(?:risk\s+)?(?:index\s+)?score)?\s*[:=]?\s*(\d{1,2})(?:\s*\/\s*26)?\b/i); if (x && +x[1] <= 26) r.explicit = +x[1];
    if (r.explicit != null && r.burden == null && r.nohypo == null && r.solid == null && r.nodehyd == null && r.outpt == null && r.age60 == null) r.nocopd = null;   // only the default "COPD absent" was inferred: show the stated score instead
    return r;
  }
  function masccScore(auto, manual) {
    manual = manual || {}; const v = (k) => (manual[k] !== undefined && manual[k] !== null ? manual[k] : auto[k]);
    let score = 0, any = false; const b = MASCC_BURDEN.find((x) => x[0] === v("burden"));
    if (b) { score += b[2]; any = true; }
    MASCC_ITEMS.forEach(([k, , pts]) => { if (v(k) === true) { score += pts; any = true; } else if (v(k) === false) any = true; });
    const fromNote = !any && auto.explicit != null;
    return { score: fromNote ? auto.explicit : (any ? score : null), any: any || fromNote, fromNote, low: (fromNote ? auto.explicit : score) >= 21 };
  }
  function fnContext(ctx) {
    const txt = String(ctx.admissionText || "") + "\n" + String(ctx.problemListText || ""), fd = ctx.fhirData || {}, obs = fd.observations || [], now = ctx.now || Date.now(), c = {};
    const an = obsLatest(obs, ["751-8", "26499-4", "30451-9", "753-6"], /\bneutrophils?\b|\banc\b/i, /%|percent|ratio|band/i);
    if (an) { const q = qty(an); c.anc = cleanNum(q.v) + asOf(an, now); }
    else { const m = txt.match(/\b(?:ANC|absolute neutrophil count|neutrophils?)\b[^0-9<>\n]{0,12}([<>]?\s*\d+(?:\.\d+)?)/i); c.anc = m ? m[1].replace(/\s+/g, "") : null; }
    const tm = txt.match(/\bTmax\b\s*[:=\-]?\s*(\d{2}(?:\.\d)?)/i);
    if (tm && +tm[1] >= 35 && +tm[1] <= 43) c.tmax = tm[1];
    else { const ts = []; obs.filter((o) => o && o.valueQuantity && (((o.code && o.code.coding) || []).some((k) => ["8310-5", "8331-1", "8329-5"].indexOf(String(k.code)) >= 0) || /body temperature|^\s*temp(?:erature)?\b/i.test(oName(o))) && now - tOf(o) < 2 * 864e5).forEach((o) => { const q = qty(o); let v = +q.v; if (/f/i.test(q.u) && v > 50) v = (v - 32) * 5 / 9; if (v >= 35 && v <= 43) ts.push(v); });
      if (!ts.length) { let m; const re = /\b(?:T|temp(?:erature)?|febrile\s+(?:to|at))\s*[:=]?\s*(\d{2}(?:\.\d)?)\s*(?:°?\s*C\b)?/gi; while ((m = re.exec(txt))) if (+m[1] >= 37.5 && +m[1] <= 43) ts.push(+m[1]); }
      c.tmax = ts.length ? cleanNum(Math.max.apply(null, ts)) : null; }
    const sbp = obs.filter((o) => o && o.valueQuantity && ((o.code && o.code.coding) || []).some((k) => String(k.code) === "8480-6")).map((o) => +o.valueQuantity.value);
    const auto = masccAuto(txt, { age: ctx.age, sbp: sbp }), sc = masccScore(auto, ctx.mascc && ctx.mascc.manual);
    c.score = sc.score, c.risk = sc.any ? (sc.low ? "Low Risk ≥21" : "High Risk <21") : null;
    const allergic = /\b(?:penicillin|pcn|beta[- ]?lactam|amoxicillin|ampicillin|piperacillin)\b[^.\n]{0,40}\ballerg|\ballerg\w*[^.\n]{0,40}\b(?:penicillin|pcn|beta[- ]?lactam|amoxicillin|ampicillin|piperacillin)\b/i.test(txt), severe = /anaphyla|angioedema|SJS|stevens|hives.*airway/i.test(txt) && allergic;
    c.abx = !txt.trim() ? null : allergic ? (severe ? "Meropenem 1 g IV q8h" : "Cefepime 2 g IV q8h or Meropenem 1 g IV q8h") : "Piperacillin-tazobactam 4.5 g IV q6h";
    return c;
  }
  const FN_SLOTS = [
    { re: /^- Febrile Neutropenia \(ANC:/, vals: (c) => (c.l1 ? [c.anc, c.tmax, c.score, c.risk] : [null, null, null, null]) },
    { re: /^- Plan: Empiric antipseudomonal/, vals: (c) => [c.abx] }
  ];
  /* Infection / antibiotic templates carry a "PPI check" prompt: with a med list, it is dropped unless a PPI is listed without a GI bleed / ulcer indication (then it names the drug) */
  const PPI_TEMPLATES = ["cap", "uti", "cellulitis", "fn"], PPI_RE = /\b(pantoprazole|omeprazole|esomeprazole|lansoprazole|rabeprazole|dexlansoprazole|pantoloc|losec|nexium|PPI)\b/i;
  const PPI_INDICATION_RE = /\b(?:gi bleed\w*|g\.?i\.? hemorrhage|ugib|lgib|melena|hematemesis|hematochezia|(?:peptic|gastric|duodenal|stomach)?\s*ulcers?|pud|h\.? ?pylori|varic\w+|barrett\w*|zollinger)\b/i;
  function ppiStewardship(body, id, ctx) {
    if (PPI_TEMPLATES.indexOf(id) < 0) return body;
    const fd = (ctx && ctx.fhirData) || {}, fhirNames = (fd.meds || []).map((x) => (x && ((x.medicationCodeableConcept && (x.medicationCodeableConcept.text || ((x.medicationCodeableConcept.coding || [])[0] || {}).display)) || (x.medicationReference && x.medicationReference.display))) || "").join("\n"),
      meds = fhirNames + "\n" + String(ctx.medText || "") + "\n" + String(ctx.admissionText || ""), ind = PPI_INDICATION_RE.test(String(ctx.admissionText || "") + "\n" + String(ctx.problemListText || "") + "\n" + String(ctx.medText || "")),
      m = PPI_RE.exec(meds), listKnown = !!(ctx.medListPresent || fhirNames.trim() || String(ctx.medText || "").trim() || String(ctx.admissionText || "").trim());
    return String(body).split("\n").map((l) => {
      if (!/^- \[ \] PPI check:/.test(l)) return l;
      if (m && !ind) return "- [ ] ⚠ PPI listed (" + m[1].toLowerCase() + ") without GI bleed / ulcer indication: stop or de-prescribe?";
      return listKnown ? null : l;
    }).filter((l) => l !== null).join("\n");
  }
  /* populateTemplate(templateBody, { templateId, admissionText, problemListText, fhirData: { observations, meds }, medText, medListPresent, now })
     Fills the blanks it can find (CHF today) and leaves every other [__] untouched so the clinician can see what is still missing. */
  function populateTemplate(body, ctx) {
    ctx = ctx || {}; const id = ctx.templateId || (getAllTemplates().find((t) => t.body === body) || {}).id;
    let out = body;
    if (id === "diabetes") { const d = extractPatientContext(ctx).diabetes;
      out = String(body).split("\n").map((l) => { const sl = DM_SLOTS.find((x) => x.re.test(l)); return sl && countBlanks(l) === sl.vals({}).length ? fillBlanks(l, sl.vals(d)) : l; }).join("\n"); }
    else if (id === "chf") { const c = chfContext(ctx);
      out = String(body).split("\n").map((l) => { const sl = CHF_SLOTS.find((x) => x.re.test(l)); if (!sl) return l; if (countBlanks(l) !== (sl.whole ? 5 : sl.vals({}).length)) return l; if (sl.whole) return sl.whole(l, c); return fillBlanks(sl.pre ? sl.pre(l, c) : l, sl.vals(c)); }).join("\n"); }
    else if (id === "pe") { const c = peContext(ctx);
      out = String(body).split("\n").map((l) => { const sl = PE_SLOTS.find((x) => x.re.test(l)); if (!sl || countBlanks(l) !== sl.vals({}).length) return l; return fillBlanks(l, sl.vals(c)); }).join("\n"); }
    else if (id === "fn") { const c = fnContext(ctx); c.l1 = true;
      out = String(body).split("\n").map((l) => { const sl = FN_SLOTS.find((x) => x.re.test(l)); if (!sl || countBlanks(l) !== sl.vals({}).length) return l; return fillBlanks(l, sl.vals(c)); }).join("\n"); }
    out = ppiStewardship(out, id, ctx);
    // any template: {{tokens}}; "Label [__]" only for custom / edited templates (the stock bodies keep their own fill rules and stay as written)
    const def = DIAGNOSIS_TEMPLATES.find((t) => t.id === id), stock = !!def && def.body === body;
    if (!/\{\{/.test(out) && stock) return out;
    if (!/\{\{/.test(out) && !/\[__\]/.test(out)) return out;
    return applyGeneralFill(out, generalContext(ctx), { labels: !stock });
  }

  root.peContext = peContext; root.FN_GUIDE = FN_GUIDE; root.masccAuto = masccAuto; root.masccScore = masccScore; root.MASCC_ITEMS = MASCC_ITEMS; root.MASCC_BURDEN = MASCC_BURDEN; root.populateTemplate = populateTemplate; root.applyGeneralFill = applyGeneralFill; root.countTemplateBlanks = countBlanks;
  // window.DIAGNOSIS_TEMPLATES stays the name the notebook reads, now a live getter: defaults + the user's custom layer
  try { Object.defineProperty(root, "DIAGNOSIS_TEMPLATES", { get: getAllTemplates, set() {}, configurable: true, enumerable: true }); } catch (e) { root.DIAGNOSIS_TEMPLATES = DIAGNOSIS_TEMPLATES; }
  root.getAllTemplates = getAllTemplates; root.saveCustomTemplate = saveCustomTemplate; root.deleteCustomTemplate = deleteCustomTemplate;
  root.resetTemplateToDefault = resetTemplateToDefault; root.exportTemplatesJson = exportTemplatesJson; root.importTemplatesJson = importTemplatesJson;
  root.templateMentioned = templateMentioned;
  root.TEMPLATE_TOOLS = { copd: { tool: "copd", label: "Open COPD Tool" }, peritoneal_carcinomatosis: { tool: "pc", label: "Open Peritoneal Carcinomatosis App", icon: "\uD83E\uDDED" } };   // template id -> toolkit tab the notebook's pill bar can open for the active patient
  root.DIABETES_MEDS = DIABETES_MEDS; root.extractPatientContext = extractPatientContext; root.GDMT_CLASSES = GDMT_CLASSES; root.extractGdmtFromMeds = extractGdmtFromMeds; root.applyGdmtToBody = applyGdmtToBody;
  if (typeof module !== "undefined" && module.exports) module.exports = { templateMentioned, TEMPLATE_TOOLS: root.TEMPLATE_TOOLS, DIAGNOSIS_TEMPLATES, getAllTemplates, saveCustomTemplate, deleteCustomTemplate, resetTemplateToDefault, exportTemplatesJson, importTemplatesJson, TEMPLATES_KEY, DIABETES_MEDS, extractPatientContext, GDMT_CLASSES, extractGdmtFromMeds, applyGdmtToBody, populateTemplate, applyGeneralFill, countTemplateBlanks: countBlanks, CHF_SLOTS, PE_SLOTS, peContext, FN_GUIDE, masccAuto, masccScore, fnContext, MASCC_ITEMS, MASCC_BURDEN };
})(typeof window !== "undefined" ? window : globalThis);
