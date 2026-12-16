/* Clinical Pearls (classic script, no DOM): window.TKClinicalPearls + module.exports.
   Compound-trigger pearls: a pearl fires only when EVERY trigger group (triggerGroups, alias allGroups) has at least one term present in the text
   (AND across groups, OR within a group; case-insensitive, whole word / whole phrase, so "aki" never fires inside "taking") and none of its excludeTerms is present.
   29 BUILTIN_PEARLS (15 original + 10 newer + the compound-schema linezolid stacking, stroke SRAU follow-up, lumbar puncture and palliative / EOL workflow rules; see `compound` below). Browser-only storage, never patient data:
   tk_clinical_pearls_custom_v1 = custom pearls [{id,category,title,triggerGroups,excludeTerms,pearl,action,createdAt}] (reads the older tk_clinical_pearls_v1 if the new key is empty),
   tk_clinical_pearls_overrides_v1 = {builtinId: edited fields}, tk_clinical_pearls_hidden_v1 = [hidden built-in ids].
   Form text for triggers: "a, b + c, d" (commas = OR, + = AND). exportJSON() is the old plain array when there are no overrides / hidden pearls, else a v2 object
   (its `pearls` array still holds the custom ones); importJSON() reads either. getSyncState() rides in the notebook's OneDrive file and Export backup.
   Daily Discovery Queue: loadDaily() fetches data/daily_pearls.json (draft candidates); tk_dismissed_daily_pearls_v1 = [dismissed entry ids]; approved ones are custom pearls with id daily-<pmid>.
   Unverified decision support; check local protocols. */
(function (root) {
  'use strict';
  var KEY = 'tk_clinical_pearls_custom_v1', LEGACY_KEY = 'tk_clinical_pearls_v1', OVR_KEY = 'tk_clinical_pearls_overrides_v1', HID_KEY = 'tk_clinical_pearls_hidden_v1', MAX = 200;

  var BUILT_IN_PEARLS = [
    { id: 'transplant_immunosupp_avn', title: 'Avascular Necrosis (AVN) Risk',
      allGroups: [
        ['transplant', 'immunosuppressed', 'immunosuppression', 'tacrolimus', 'cyclosporine', 'sirolimus', 'mycophenolate', 'azathioprine', 'prednisone', 'chronic steroid', 'chronic corticosteroid'],
        ['bone pain', 'hip pain', 'groin pain', 'knee pain', 'shoulder pain', 'joint pain', 'arthralgia']],
      excludeTerms: ['denies bone pain', 'denies hip pain', 'denies groin pain', 'denies knee pain', 'denies shoulder pain', 'denies joint pain', 'no bone pain', 'no hip pain', 'no groin pain', 'no knee pain', 'no shoulder pain', 'no joint pain', 'ruled out avn', 'avn ruled out', 'no avn', 'avn excluded'],
      pearl: 'Post-transplant or chronic steroid exposure + bone/joint pain -> rule out avascular necrosis (AVN), especially femoral head or humeral head.',
      action: 'Order weight-bearing hip/shoulder X-rays (early AVN is often radiographically normal) -> MRI is gold standard; advise protected weight-bearing until cleared.' },
    { id: 'sglt2_euglycemic_dka', title: 'Euglycemic DKA Screen',
      allGroups: [
        ['empagliflozin', 'dapagliflozin', 'canagliflozin', 'jardiance', 'forxiga', 'sglt2'],
        ['nausea', 'vomiting', 'abdominal pain', 'anion gap', 'acidosis', 'ketones', 'bicarbonate', 'hco3', 'npo', 'fasting']],
      excludeTerms: ['sglt2 held', 'sglt2 stopped', 'ruled out dka', 'dka ruled out', 'no dka', 'no ketones', 'ketones negative', 'no acidosis'],
      pearl: 'SGLT2 inhibitor + GI symptoms, fasting, or metabolic acidosis -> screen for euglycemic DKA even if glucose < 14 mmol/L.',
      action: 'Check serum beta-hydroxybutyrate, venous blood gas, and anion gap; hold SGLT2i.' },
    { id: 'metformin_contrast_aki', title: 'Metformin + AKI / Contrast Hold',
      allGroups: [
        ['metformin', 'glucophage'],
        ['aki', 'acute kidney injury', 'creatinine', 'egfr', 'ct with contrast', 'iv contrast', 'angiogram', 'sepsis', 'hypoxia']],
      excludeTerms: ['metformin held', 'metformin stopped', 'metformin discontinued', 'hold metformin', 'no aki', 'aki ruled out'],
      pearl: 'Metformin + AKI, severe tissue hypoxia, or IV iodinated contrast -> risk of metformin-associated lactic acidosis (MALA).',
      action: 'Hold metformin; recheck renal function (eGFR/Cr) 48h post-contrast or once hemodynamics/renal function stabilize.' },
    { id: "tacrolimus_neuro_pres", title: "Calcineurin Neurotoxicity / PRES",
      allGroups: [
        ["tacrolimus", "cyclosporine", "sirolimus", "transplant"],
        ["tremor", "headache", "confusion", "seizure", "vision", "visual", "hypertension", "posterior reversible"]],
      excludeTerms: ["no headache", "denies headache", "denies tremor"],
      pearl: "Calcineurin inhibitor or transplant history with new tremor, headache, visual change, or encephalopathy can reflect neurotoxicity or PRES even when trough levels are therapeutic.",
      action: "Check drug level, blood pressure, electrolytes including magnesium, and obtain urgent brain MRI if focal or visual symptoms are present." },
    { id: "linezolid_cytopenia_serotonin", title: "Linezolid Myelosuppression or Serotonin Risk",
      allGroups: [
        ["linezolid"],
        ["platelets", "thrombocytopenia", "anemia", "hemoglobin", "ssri", "snri", "sertraline", "citalopram", "escitalopram", "fluoxetine", "venlafaxine", "duloxetine", "agitation", "clonus", "fever"]],
      excludeTerms: ["discontinued linezolid", "linezolid stopped"],
      pearl: "Linezolid used past 10 to 14 days or combined with serotonergic agents can trigger thrombocytopenia or serotonin toxicity.",
      action: "Trend CBC with platelets and review active serotonergic medications for interaction or washout needs." },
    { id: "amiodarone_pulmonary_thyroid", title: "Amiodarone Pulmonary or Thyroid Toxicity",
      allGroups: [
        ["amiodarone"],
        ["dyspnea", "shortness of breath", "cough", "hypoxia", "interstitial", "tsh", "t4", "hyperthyroid", "hypothyroid", "tachycardia", "weight loss"]],
      excludeTerms: ["no dyspnea", "denies shortness of breath"],
      pearl: "Amiodarone exposure with subacute dyspnea, cough, or new thyroid or rhythm shifts warrants evaluation for pneumonitis or amiodarone-induced thyroid dysfunction.",
      action: "Check TSH, free T3, free T4, chest imaging, and oxygen saturation; hold amiodarone pending pulmonary or endocrine review if suspected." },
    { id: "lithium_toxicity_renal_nsaid", title: "Lithium Toxicity Risk with AKI or Diuretics/NSAIDs",
      allGroups: [
        ["lithium"],
        ["aki", "acute kidney injury", "creatinine", "egfr", "tremor", "ataxia", "confusion", "diarrhea", "vomiting", "furosemide", "thiazide", "hydrochlorothiazide", "nsaid", "ibuprofen", "naproxen"]],
      excludeTerms: ["lithium held", "off lithium"],
      pearl: "Reduced GFR, volume depletion, or interacting diuretics or NSAIDs can push lithium into toxic range quickly.",
      action: "Order stat serum lithium level, electrolytes, and renal function; hold lithium and offending interacting agents." },
    { id: "checkpoint_inhibitor_irae", title: "Immune Checkpoint Inhibitor Toxicity",
      allGroups: [
        ["pembrolizumab", "nivolumab", "atezolizumab", "durvalumab", "ipilimumab", "checkpoint inhibitor", "immunotherapy"],
        ["diarrhea", "colitis", "dyspnea", "pneumonitis", "alt", "ast", "bilirubin", "hepatitis", "troponin", "myocarditis", "fatigue", "rash"]],
      excludeTerms: ["no diarrhea", "denies dyspnea"],
      pearl: "Patients on immune checkpoint inhibitors presenting with colitis, pneumonitis, hepatitis, or myocarditis require early immune-related adverse event evaluation.",
      action: "Hold immunotherapy and obtain targeted workup such as troponin, ECG, LFTs, stool studies, or chest CT with early oncology input." },
    { id: "anticoagulant_bleed_renal", title: "DOAC / Anticoagulant Accumulation or Bleed",
      allGroups: [
        ["apixaban", "rivaroxaban", "dabigatran", "edoxaban", "warfarin", "enoxaparin", "dalteparin", "heparin"],
        ["bleeding", "bleed", "melena", "hematochezia", "hematuria", "hemoglobin", "aki", "acute kidney injury", "creatinine", "egfr", "inr"]],
      excludeTerms: ["no bleeding", "denies bleeding"],
      pearl: "Anticoagulated patients with new bleeding or acute renal decline need immediate dosing, renal clearance, and reversal readiness review.",
      action: "Check CBC, renal function, and INR or anti-Xa as indicated; hold anticoagulation and assess need for targeted reversal or transfusion." },
    { id: "chronic_steroid_adrenal_stress", title: "Adrenal Crisis / HPA Suppression Risk",
      allGroups: [
        ["prednisone", "dexamethasone", "hydrocortisone", "methylprednisolone", "chronic steroid", "steroid taper"],
        ["hypotension", "hyponatremia", "hyperkalemia", "vomiting", "abdominal pain", "fatigue", "confusion", "sepsis", "shock"]],
      excludeTerms: ["no hypotension"],
      pearl: "Patients on chronic or recently tapered steroids presenting with refractory hypotension, hyponatremia, or acute illness may have secondary adrenal insufficiency.",
      action: "Draw baseline cortisol and ACTH if clinically appropriate without delaying care, and administer stress-dose IV hydrocortisone if suspected." },
    { id: "acei_arb_angioedema_hyperkalemia", title: "ACEi / ARB Angioedema or Hyperkalemia",
      allGroups: [
        ["ramipril", "lisinopril", "perindopril", "enalapril", "losartan", "valsartan", "irbesartan", "candesartan", "telmisartan"],
        ["lip swelling", "tongue swelling", "angioedema", "hoarseness", "stridor", "potassium", "hyperkalemia", "aki", "acute kidney injury"]],
      excludeTerms: ["no swelling"],
      pearl: "ACE inhibitors or ARBs with lip, tongue, or airway swelling indicate bradykinin angioedema, and with rising creatinine or potassium signal renal or electrolyte risk.",
      action: "Stop the ACEi or ARB immediately, monitor airway closely for angioedema, and repeat potassium and creatinine." },
    { id: "opioid_gabapentin_sedation", title: "Opioid + Gabapentinoid / Benzodiazepine Sedation",
      allGroups: [
        ["hydromorphone", "morphine", "oxycodone", "fentanyl", "codeine", "methadone", "opioid"],
        ["gabapentin", "pregabalin", "lorazepam", "diazepam", "clonazepam", "alprazolam", "somnolence", "drowsy", "delirium", "respiratory rate", "hypoxia"]],
      excludeTerms: ["alert and oriented"],
      pearl: "Combining opioids with gabapentinoids or benzodiazepines markedly increases respiratory depression and inpatient delirium, especially with renal impairment.",
      action: "Assess respiratory status, level of sedation, and eGFR; reduce or hold sedating agents and have naloxone available if indicated." },
    { id: "cirrhosis_ascites_sbp", title: "Cirrhosis / Ascites with Fever, Pain, or Delirium",
      allGroups: [
        ["cirrhosis", "ascites", "portal hypertension", "decompensated liver"],
        ["fever", "abdominal pain", "tenderness", "confusion", "encephalopathy", "aki", "acute kidney injury", "creatinine", "hypotension"]],
      excludeTerms: ["no abdominal pain", "no fever"],
      pearl: "Decompensated cirrhosis or ascites with new abdominal pain, fever, encephalopathy, or AKI warrants evaluation for spontaneous bacterial peritonitis.",
      action: "Perform diagnostic paracentesis with cell count and differential, cultures, and albumin calculation; start empiric antibiotics early if SBP is suspected." },
    { id: "neutropenia_fever_infection", title: "Neutropenic Fever / Sepsis Screen",
      allGroups: [
        ["chemotherapy", "neutropenia", "neutropenic", "anc", "stem cell transplant", "leukopenia"],
        ["fever", "febrile", "chills", "rigors", "hypotension", "tachycardia", "mucositis"]],
      excludeTerms: ["afebrile"],
      pearl: "Neutropenia with fever or hemodynamic instability is an inpatient infectious emergency even before localizing signs appear.",
      action: "Obtain blood cultures and site-appropriate cultures promptly and administer empiric antipseudomonal beta-lactam therapy without delay." },
    { id: "insulin_sulfonylurea_hypoglycemia", title: "Insulin / Sulfonylurea Hypoglycemia Risk",
      allGroups: [
        ["insulin", "glargine", "lantus", "tresiba", "aspart", "lispro", "glyburide", "gliclazide", "glimepiride", "sulfonylurea"],
        ["hypoglycemia", "glucose", "npo", "poor intake", "anorexia", "aki", "acute kidney injury", "creatinine", "confusion", "sweating"]],
      excludeTerms: ["no hypoglycemia"],
      pearl: "Insulin or long-acting sulfonylureas combined with reduced oral intake, NPO status, or worsening renal clearance can precipitate severe hypoglycemia.",
      action: "Check point-of-care glucose frequently, hold or adjust basal/bolus insulin or sulfonylureas, and review renal dosing." },
    { id: 'transplant_avascular_necrosis', category: 'Transplant / Rheum', title: 'Transplant + Steroid/CNI -> Avascular Necrosis (AVN)',
      triggerGroups: [
        ['transplant', 'renal transplant', 'kidney transplant', 'liver transplant', 'tacrolimus', 'cyclosporine', 'mycophenolate'],
        ['hip pain', 'groin pain', 'joint pain', 'avascular necrosis', 'avn', 'prednisone', 'steroid']],
      alert: 'Chronic calcineurin inhibitor + corticosteroid therapy carries high risk of femoral head avascular necrosis. Normal plain X-rays do not rule out early AVN—order MRI hips if groin/hip pain persists.' },
    { id: 'sodium_rapid_overcorrection_ods', category: 'Electrolytes', title: 'Severe Hyponatremia: Overcorrection / ODS Risk',
      triggerGroups: [
        ['hyponatremia', 'na < 120', 'na 11', 'na 10', 'low sodium'],
        ['desmopressin', 'ddavp', '3% nacl', 'hypertonic', 'normal saline', '0.9% nacl']],
      alert: 'Cap Na correction at <= 6-8 mmol/L per 24h (<= 4-6 if cirrhosis, alcohol use, malnutrition, or hypokalemia). Check q2-4h Na; give D5W + DDAVP 1-2 mcg IV/SC immediately if trajectory exceeds target.' },
    { id: 'hypomagnesemia_refractory_hypokalemia', category: 'Electrolytes', title: 'Refractory Hypokalemia / Hypocalcemia -> Check Mg',
      triggerGroups: [
        ['hypokalemia', 'k < 3.5', 'hypocalcemia', 'low potassium', 'low calcium'],
        ['ppi', 'pantoprazole', 'omeprazole', 'furosemide', 'lasix', 'loop diuretic', 'diarrhea']],
      alert: 'Mg depletion impairs renal K conservation (ROMK channels) and blunts PTH secretion/action. Replete Mg to > 0.85 mmol/L concurrently or K/Ca will not hold.' },
    { id: 'valproate_carbapenem_seizure', category: 'Drug Interaction', title: 'Valproate + Carbapenem = Rapid Subtherapeutic VPA',
      triggerGroups: [
        ['valproic acid', 'valproate', 'divalproex', 'epival'],
        ['meropenem', 'ertapenem', 'imipenem', 'carbapenem']],
      alert: 'Carbapenems drop serum valproate levels by 60-90% within 24-48h via acylpeptide hydrolase inhibition—even with extra VPA boluses. Switch antibiotic or add an alternative anti-seizure agent.' },
    { id: 'thiamine_before_dextrose_wernicke', category: 'Neuro / Nutrition', title: 'Give Thiamine Before Dextrose in At-Risk Patients',
      triggerGroups: [
        ['alcohol', 'aud', 'malnutrition', 'malnourished', 'hyperemesis', 'confusion', 'ataxia'],
        ['d5w', 'dextrose', 'd50w', 'glucose', 'iv fluids']],
      alert: 'Administering glucose before thiamine depletes remaining B1 cofactors and can precipitate acute Wernicke encephalopathy. Give Thiamine 500 mg IV TID x 3 days before or alongside glucose.' },
    { id: 'g6pd_oxidative_hemolysis', category: 'Hematology', title: 'G6PD Deficiency: Avoid Oxidative Triggers',
      triggerGroups: [
        ['g6pd'],
        ['rasburicase', 'dapsone', 'nitrofurantoin', 'macrobid', 'tmp-smx', 'septra', 'bactrim', 'primaquine', 'methylene blue']],
      alert: 'Rasburicase, dapsone, nitrofurantoin, TMP-SMX, and methylene blue trigger severe acute hemolytic anemia and methemoglobinemia in G6PD deficiency. Verify G6PD status before ordering.' },
    { id: 'buprenorphine_precipitated_withdrawal', category: 'Pain / Addiction', title: 'Buprenorphine + Full Mu-Agonist Precipitated Withdrawal',
      triggerGroups: [
        ['buprenorphine', 'suboxone', 'sublocade'],
        ['hydromorphone', 'dilaudid', 'morphine', 'fentanyl', 'methadone', 'oxycodone', 'heroin', 'opioid']],
      alert: 'High-affinity partial agonism displaces full mu-agonists and triggers severe precipitated withdrawal if started too early. Use COWS >= 8-12 before standard induction or use low-dose (microdosing) overlap.' },
    { id: 'parkinson_antidopaminergic_crisis', category: 'Neurology', title: "Parkinson's Disease: Avoid Dopamine Blockers & Levodopa Holds",
      triggerGroups: [
        ['parkinson', 'levodopa', 'sinemet', 'carbidopa'],
        ['haloperidol', 'haldol', 'metoclopramide', 'maxeran', 'risperidone', 'olanzapine', 'prochlorperazine', 'npo']],
      alert: 'Haloperidol, metoclopramide, and most antipsychotics cause severe akinetic crisis. Use quetiapine for psychosis, domperidone/ondansetron for nausea, and keep levodopa strictly on schedule.' },
    { id: 'myasthenia_gravis_med_exacerbation', category: 'Neurology', title: 'Myasthenia Gravis: Avoid Neuromuscular-Blocking Meds',
      triggerGroups: [
        ['myasthenia gravis', 'pyridostigmine', 'mestinon'],
        ['fluoroquinolone', 'ciprofloxacin', 'levofloxacin', 'moxifloxacin', 'azithromycin', 'gentamicin', 'tobramycin', 'magnesium', 'beta-blocker']],
      alert: 'Fluoroquinolones, macrolides, aminoglycosides, IV magnesium, and beta-blockers can precipitate myasthenic respiratory crisis. Monitor NIF / FVC closely and verify antimicrobial safety.' },
    { id: 'refeeding_syndrome_electrolyte_crash', category: 'Nutrition / Electrolytes', title: 'Refeeding Syndrome Risk: Check PO4, K, Mg Daily',
      triggerGroups: [
        ['starvation', 'poor po', 'malnourished', 'malnutrition', 'bmi < 18.5', 'weight loss', 'anorexia'],
        ['tpn', 'enteral', 'tube feed', 'ng tube', 'diet', 'nutrition', 'dextrose']],
      alert: 'Insulin surge drives PO4, K, and Mg intracellularly within 24-72h of starting nutrition, risking respiratory muscle failure and arrhythmias. Start feeds at 10-15 kcal/kg/day, give thiamine, and check PO4/K/Mg q12-24h.' },
    /* Compound-trigger schema with negation-aware matching and dynamic severity (same fields a custom pearl may carry):
       compound = { allOf:[terms that must ALL be present], anyOf:[{key,label,terms}] (or a plain term array), minAny:1,
                    severity:{ base, high, highAt:{key:count}, highOnAny:[key] } }.  triggerGroups is derived from it (allOf terms + all anyOf terms) for the editor / legacy readers. */
    /* Stroke discharge -> SRAU follow-up. Compound schema on purpose: only compound pearls carry a severity, and a pearl with a severity shows in Assistant "Safety" mode as well as "Full". */
    { id: 'stroke_srau_followup', category: 'Neurology / Discharge', title: 'Stroke Discharge: Follow-Up Goes to SRAU',
      compound: {
        allOf: ['stroke'],
        anyOf: [{ key: 'dc', label: 'discharge / pending outpatient results', terms: ['discharge', 'discharged', 'holter', 'pending holter', 'pending echo', 'echo pending', 'outpatient echo'] }],
        minAny: 1,
        severity: { base: 'WARNING \u2014 SRAU FOLLOW-UP' } },
      excludeTerms: ['srau'],
      pearl: "Stroke admission ready for discharge with outpatient results pending (e.g. echo, Holter): route outpatient follow-up to SRAU, not Laura Fraser's discharge clinic.",
      action: 'SRAU does not use CPOE (no electronic order), and CC\'ing the discharge summary alone is not enough. Tell the NUA: "f/u SRAU with Dr Hegadus \u2013 please f/u echo and Holter" so the NUA sends the form in; if the patient is not on 6ab, also say "there is a form for SRAU".' },
    /* Lumbar puncture workflow rule. Compound schema (severity => shows in Assistant "Safety" and "Full", hidden at "Off"). Triggers are LP-specific phrases only: a bare "LP" is not a trigger
       (it would fire on Lp(a) etc.). Silent once the note says the LP was done / not needed. */
    { id: 'lumbar_puncture_workflow', category: 'Procedures / Workflow', title: 'Lumbar Puncture: Who Orders It, and Fluoro via Radiology',
      compound: {
        allOf: [],
        anyOf: [{ key: 'lp', label: 'lumbar puncture discussed / needed', terms: ['lumbar puncture', 'spinal tap', 'lp needed', 'lp indicated', 'lp recommended', 'lp planned', 'lp today', 'lp tomorrow', 'needs lp', 'need lp', 'needs an lp', 'need an lp', 'for lp', 'recommended lp', 'recommends lp', 'perform lp', 'do an lp', 'order lp', 'bedside lp', 'fluoro lp', 'fluoroscopy-guided lp'] }],
        minAny: 1,
        severity: { base: 'WORKFLOW CHANGE \u2014 LP ORDER' } },
      excludeTerms: ['lp done', 'lp completed', 'lp performed', 'lp not needed', 'lp not indicated', 'lp declined', 'lp deferred', 'lumbar puncture done', 'lumbar puncture completed', 'lumbar puncture performed', 'lumbar puncture not needed', 'no lumbar puncture'],
      pearl: 'If a specialist wants an LP, as always, it is best that they order it.',
      action: 'If you need an LP and cannot do the procedure yourself, or it is not felt to be safe or appropriate, say so in your CPOE order, or call down to radiology: they will do it under fluoro without a failed attempt at bedside.' },
    /* South Island palliative / EOL workflow. Compound schema with a severity on purpose, so it shows in Assistant "Safety only" as well as "Full" (hidden in Off). Life-limiting illness only. */
    { id: 'palliative_eol_workflow', category: 'Palliative / Discharge', title: 'Palliative / EOL: Consult, PORT, Plan P',
      compound: {
        allOf: [],
        anyOf: [{ key: 'pal', label: 'palliative / EOL context', terms: ['palliative', 'palliative care', 'end of life', 'end-of-life', 'eol', 'hospice', 'comfort care', 'comfort measures', 'plan p', 'most m1', 'most m2', 'most: m1', 'most: m2'] }],
        minAny: 1,
        severity: { base: 'PALLIATIVE / EOL WORKFLOW' } },
      excludeTerms: ['palliative not indicated', 'palliative care not indicated', 'hospice not indicated', 'palliative care declined', 'hospice declined', 'not palliative'],
      pearl: 'Life-limiting illness only: specialty palliative care does not see chronic pain or symptoms without a life-limiting diagnosis. Consult RJH / VGH / SPH via switchboard, 24/7 on call; CPOE referral at RJH and VGH. PORT (Palliative Outreach Resource Team, RJH / VGH) if systemic or equity barriers: isolation, poverty, housing insecurity, substance use, mental health.',
      action: 'Plan P: submit Pharmacare Plan P with the unit fax number (fax approval in 24h on business days); send Plan P + injectable Rx at least 24h before discharge (1 business day supply delay). Discharge: open the Discharge tab checklist (Follow-Up Needed) or the South Island Palliative & EOL Guide template for hospice beds, home EOL orders and CHS / Victoria Hospice / Sooke routing.' },
    { id: 'linezolid_serotonin_stacking', category: 'Antimicrobial / Drug safety', title: 'Linezolid Serotonin Toxicity & Stacking Risk',
      compound: {
        allOf: ['linezolid'],
        anyOf: [
          { key: 'agents', label: 'serotonergic agents', terms: ['citalopram', 'escitalopram', 'sertraline', 'fluoxetine', 'paroxetine', 'venlafaxine', 'duloxetine', 'desvenlafaxine', 'mirtazapine', 'trazodone', 'amitriptyline', 'nortriptyline', 'bupropion', 'tramadol', 'methadone', 'fentanyl', 'meperidine', 'ondansetron', 'methylene blue'] },
          { key: 'cues', label: 'symptom / exam cues', terms: ['clonus', 'hyperreflexia', 'ocular clonus', 'diaphoresis', 'agitation', 'tremor', 'hyperthermia', 'agitated', 'diaphoretic', 'tremulous', 'hyperreflexic'] }],
        minAny: 1,
        severity: { base: 'MODERATE / MONITOR', high: 'HIGH PRIORITY \u2014 SEROTONERGIC STACKING', highAt: { agents: 2 }, highOnAny: ['cues'] } },
      excludeTerms: ['discontinued linezolid', 'linezolid discontinued', 'linezolid stopped', 'stopped linezolid', 'linezolid held', 'hold linezolid', 'linezolid completed'],
      pearl: 'Linezolid is a reversible MAO inhibitor: stacking it with other serotonergic drugs (SSRIs/SNRIs, tramadol, methadone, fentanyl, meperidine, ondansetron, methylene blue) can cause serotonin toxicity within hours to days.',
      action: 'Audit the MAR for stacked serotonergic drugs and hold or substitute where possible; check Hunter Criteria (spontaneous / inducible / ocular clonus, hyperreflexia, diaphoresis, tremor, agitation, hyperthermia); consider a non-serotonergic alternative such as daptomycin, vancomycin or doxycycline with ID / pharmacy.' }
  ];

  /* normalise built-ins: triggerGroups (AND across groups, OR within) is the field; allGroups is kept as an alias; alert = pearl text; no `action` is fine */
  BUILT_IN_PEARLS.forEach(function (r) {
    if (r.compound) { r.compound = cleanCompound(r.compound); r.triggerGroups = r.triggerGroups || groupsFromCompound(r.compound); }
    r.triggerGroups = r.triggerGroups || r.allGroups; r.allGroups = r.triggerGroups;
    r.pearl = r.pearl || r.alert; r.alert = r.pearl; r.action = r.action || ''; r.category = r.category || ''; r.excludeTerms = r.excludeTerms || [];
  });
  var BUILTIN_PEARLS = BUILT_IN_PEARLS;
  function builtinById(id) { for (var i = 0; i < BUILT_IN_PEARLS.length; i++) if (BUILT_IN_PEARLS[i].id === id) return BUILT_IN_PEARLS[i]; return null; }

  /* ---- storage: custom pearls, per-pearl overrides of built-ins, hidden built-in ids (all browser-only, never patient data) ---- */
  var mem = {};
  function ls() { try { return typeof localStorage !== 'undefined' ? localStorage : (root.localStorage || null); } catch (e) { return null; } }
  function rd(k) { var raw = null, l = ls(); if (l) { try { raw = l.getItem(k); } catch (e) {} } if (raw == null && mem[k] != null) raw = mem[k]; var v = null; try { v = JSON.parse(raw || 'null'); } catch (e) {} return v; }
  function wr(k, v, silent) {
    var raw = JSON.stringify(v), l = ls(); mem[k] = raw; if (l) { try { l.setItem(k, raw); } catch (e) {} }
    if (!silent) { try { if (root.dispatchEvent && typeof root.CustomEvent === 'function') root.dispatchEvent(new root.CustomEvent('tk-pearls-changed')); } catch (e) {} }
  }
  function txt(s, n) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n); }
  function arr(v, max) {
    var a = Array.isArray(v) ? v : String(v == null ? '' : v).split(/[,;\n]/), seen = {}, out = [];
    a.forEach(function (x) { var c = String(x).replace(/\s+/g, ' ').trim(); if (c.length >= 2 && c.length <= 60 && !seen[c.toLowerCase()]) { seen[c.toLowerCase()] = 1; out.push(c); } });
    return out.slice(0, max || 60);
  }
  /* "a, b + c, d" or [[a,b],[c,d]] -> [[a,b],[c,d]]  (groups are AND-ed, terms inside a group are OR-ed) */
  function groupsOf(v) {
    var g = Array.isArray(v) ? v : String(v == null ? '' : v).split('+');
    return g.map(function (x) { return arr(x); }).filter(function (x) { return x.length; }).slice(0, 6);
  }
  /* ---- compound schema helpers ---- */
  function cleanCompound(c) {
    if (!c || typeof c !== 'object') return null;
    var all = arr(c.allOf, 12), any = c.anyOf, groups = [];
    if (Array.isArray(any) && any.length && typeof any[0] === 'string') any = [{ key: 'anyOf', label: 'any of', terms: any }];
    (Array.isArray(any) ? any : []).slice(0, 6).forEach(function (g, i) {
      var terms = arr(g && g.terms, 60); if (!terms.length) return;
      groups.push({ key: txt(g.key, 20).replace(/[^A-Za-z0-9_]/g, '') || ('g' + i), label: txt(g.label, 40) || txt(g.key, 20) || 'any of', terms: terms });
    });
    if (!all.length && !groups.length) return null;
    var out = { allOf: all, anyOf: groups, minAny: groups.length ? Math.max(0, Math.min(5, parseInt(c.minAny == null ? 1 : c.minAny, 10) || 0)) : 0 };
    var sv = c.severity;
    if (sv && typeof sv === 'object' && (sv.base || sv.high)) {
      var at = {}; Object.keys(sv.highAt || {}).forEach(function (k) { var n = parseInt(sv.highAt[k], 10); if (n > 0 && n < 50) at[k] = n; });
      out.severity = { base: txt(sv.base, 60), high: txt(sv.high, 80), highAt: at, highOnAny: arr(sv.highOnAny, 6) };
    }
    return out;
  }
  function groupsFromCompound(c) {
    var g = (c.allOf || []).map(function (t) { return [t]; }), any = [];
    (c.anyOf || []).forEach(function (x) { any = any.concat(x.terms); });
    if (any.length && c.minAny > 0) g.push(any);
    return g;
  }
  function groupsText(g) { return (g || []).map(function (x) { return x.join(', '); }).join(' + '); }
  /* optional quiz object {stem, options[4], correctIndex, rationale, sourceType} used by js/quiz-generator.js; anything malformed is dropped */
  function cleanQuizObj(q) {
    if (!q || typeof q !== 'object') return null;
    var o = (Array.isArray(q.options) ? q.options : []).map(function (x) { return txt(x, 300); }).filter(Boolean), ci = parseInt(q.correctIndex, 10), stem = txt(q.stem, 700);
    if (!stem || o.length !== 4 || !(ci >= 0 && ci < 4)) return null;
    return { stem: stem, options: o, correctIndex: ci, rationale: txt(q.rationale, 700), sourceType: txt(q.sourceType, 30) || 'clinical_pearl' };
  }
  function sane(r) {
    if (!r || typeof r !== 'object' || !r.id) return null;
    var comp = cleanCompound(r.compound || ((r.allOf || r.anyOf) ? { allOf: r.allOf, anyOf: r.anyOf, severity: r.severity } : null));
    var g = r.triggerGroups || r.allGroups || (comp ? groupsFromCompound(comp) : null), groups = g ? groupsOf(g) : groupsOf([r.groupA, r.groupB]);
    if (!groups.length) return null;
    var pearl = txt(r.pearl || r.alert, 400);
    return { id: String(r.id), category: txt(r.category, 40), title: txt(r.title, 100), triggerGroups: groups, groupA: groups[0], groupB: groups[1] || [], excludeTerms: arr(r.excludeTerms),
      pearl: pearl, alert: pearl, action: txt(r.action, 400), createdAt: String(r.createdAt || new Date().toISOString()),
      source: txt(r.source, 20) || 'user', origin: txt(r.origin, 30), compound: comp || undefined, quiz: cleanQuizObj(r.quiz) || undefined };
  }
  function loadCustom() { var a = rd(KEY); if (!Array.isArray(a)) a = rd(LEGACY_KEY); return (Array.isArray(a) ? a : []).map(sane).filter(Boolean); }
  function saveCustom(list, silent) { wr(KEY, list, silent); return list; }
  function getOverrides() { var o = rd(OVR_KEY); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }
  function saveOverrides(m, silent) { wr(OVR_KEY, m, silent); return m; }
  function getHiddenIds() { var a = rd(HID_KEY); return Array.isArray(a) ? a.map(String) : []; }
  function saveHiddenIds(ids, silent) { wr(HID_KEY, ids, silent); return ids; }

  /* one engine rule from a built-in (+ its override) or a custom record */
  function ruleOf(base, ov, custom) {
    var m = { id: base.id, category: base.category || '', title: base.title, triggerGroups: base.triggerGroups, excludeTerms: base.excludeTerms || [], pearl: base.pearl, action: base.action || '', createdAt: base.createdAt,
      compound: base.compound || null, source: custom ? (base.source || 'user') : 'builtin', origin: base.origin || '', quiz: cleanQuizObj(base.quiz) || null };
    if (ov) {
      if (ov.title != null && txt(ov.title, 100)) m.title = txt(ov.title, 100);
      if (ov.category != null) m.category = txt(ov.category, 40);
      if (ov.pearl != null && txt(ov.pearl, 400)) m.pearl = txt(ov.pearl, 400);
      if (ov.action != null) m.action = txt(ov.action, 400);
      if (ov.excludeTerms != null) m.excludeTerms = arr(ov.excludeTerms);
      if (ov.triggerGroups) { var g = groupsOf(ov.triggerGroups); if (g.length) { if (JSON.stringify(g) !== JSON.stringify(base.triggerGroups)) m.compound = null; m.triggerGroups = g; } }
    }
    m.allGroups = m.triggerGroups; m.alert = m.pearl; m.custom = !!custom; m.builtin = !custom; m.edited = !!ov;
    return m;
  }
  function getCustom() { return loadCustom(); }
  function getAllPearls(opts) {
    var inc = !!(opts && opts.includeHidden), ovr = getOverrides(), hid = {}; getHiddenIds().forEach(function (i) { hid[i] = 1; });
    var out = [], ids = {};
    BUILT_IN_PEARLS.forEach(function (b) { ids[b.id] = 1; if (hid[b.id] && !inc) return; var r = ruleOf(b, ovr[b.id], false); r.hidden = !!hid[b.id]; out.push(r); });
    loadCustom().forEach(function (p) { if (!ids[p.id]) { ids[p.id] = 1; var r = ruleOf(p, null, true); r.hidden = false; out.push(r); } });
    return out;
  }
  /* create or update a pearl: a built-in id stores an override, anything else is a custom pearl.
     Triggers: o.triggers / o.triggerGroups ("a, b + c, d" or arrays) or the older o.groupA + o.groupB. */
  function savePearl(o) {
    o = o || {};
    var title = txt(o.title, 100); if (!title) return { ok: false, error: 'Title is required.' };
    var comp = cleanCompound(o.compound || ((o.allOf || o.anyOf) ? { allOf: o.allOf, anyOf: o.anyOf, severity: o.severity } : null));
    var groups = o.triggers != null ? groupsOf(o.triggers) : o.triggerGroups != null ? groupsOf(o.triggerGroups) : groupsOf([o.groupA, o.groupB]);
    if (!groups.length && comp) groups = groupsFromCompound(comp);
    if (!groups.length) return { ok: false, error: 'Add at least one trigger keyword (comma-separated; use + between groups that must all match).' };
    var pearl = txt(o.pearl != null ? o.pearl : o.alert, 400); if (!pearl) return { ok: false, error: 'Add the clinical pearl sentence.' };
    var base = o.id ? builtinById(o.id) : null;
    if (base) {
      var ov = getOverrides(); ov[base.id] = { title: title, category: txt(o.category, 40), triggerGroups: groups, excludeTerms: arr(o.excludeTerms), pearl: pearl, action: txt(o.action, 400) };
      saveOverrides(ov); return { ok: true, pearl: ruleOf(base, ov[base.id], false), edited: true, builtin: true };
    }
    var list = loadCustom(), i = o.id ? list.findIndex(function (r) { return r.id === o.id; }) : -1;
    var rec = sane({ id: o.id || ('custom-' + (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'pearl') + '-' + Math.random().toString(36).slice(2, 6)),
      title: title, category: o.category, triggerGroups: groups, excludeTerms: o.excludeTerms, pearl: pearl, action: o.action, createdAt: o.createdAt || new Date().toISOString(),
      quiz: o.quiz !== undefined ? o.quiz : (i >= 0 ? list[i].quiz : undefined),
      source: o.source || (i >= 0 && list[i].source) || 'user', origin: o.origin != null ? o.origin : (i >= 0 ? list[i].origin : ''),
      compound: comp || (i >= 0 && list[i].compound && JSON.stringify(groupsFromCompound(list[i].compound)) === JSON.stringify(groups) ? list[i].compound : null) });
    if (i >= 0) { list[i] = rec; } else { if (list.length >= MAX) return { ok: false, error: 'Too many custom pearls (max ' + MAX + ').' }; list.push(rec); }
    saveCustom(list); return { ok: true, pearl: rec, edited: i >= 0 };
  }
  var addCustomPearl = savePearl;
  function deleteCustomPearl(id) { var l = loadCustom(), n = l.length; l = l.filter(function (r) { return r.id !== id; }); if (l.length < n) { saveCustom(l); return true; } return false; }
  function resetPearl(id) { var o = getOverrides(); if (!builtinById(id) || !o[id]) return false; delete o[id]; saveOverrides(o); return true; }
  /* Hide a built-in (hidden:true / default) or show it again (hidden:false). A custom pearl cannot be hidden: delete it instead. */
  function hidePearl(id, hidden) {
    if (!builtinById(id)) return false; var ids = getHiddenIds(), at = ids.indexOf(id), want = hidden !== false;
    if (want && at < 0) ids.push(id); else if (!want && at >= 0) ids.splice(at, 1); else return false;
    saveHiddenIds(ids); return true;
  }
  function getSyncState() {
    var c = loadCustom(), s = { format: 'tk-clinical-pearls', version: 2, custom: c, overrides: getOverrides(), hidden: getHiddenIds(), pearls: c };
    if (root.TKMyPearls && root.TKMyPearls.getSyncState) s.userNotes = root.TKMyPearls.getSyncState(); // "My Pearls" (js/my-pearls.js) ride in the same OneDrive file / backup
    return s;
  }
  /* Backward compatible: with no overrides / hidden pearls this is the old plain array of custom pearls, otherwise the v2 object (old importers read its `pearls` array). */
  function exportJSON() { var s = getSyncState(); return JSON.stringify(Object.keys(s.overrides).length || s.hidden.length ? s : s.custom, null, 2); }
  /* merge from a file / OneDrive / JSON text: a plain array, {pearls:[...]}, or the v2 object. Custom pearls merge by id (newer createdAt wins);
     overrides are only taken for built-ins you have not edited here; hidden ids are added. Returns {added, updated, skipped, overrides, hidden}. */
  function importJSON(incoming, opts) {
    var a = incoming; if (typeof a === 'string') { try { a = JSON.parse(a); } catch (e) { return { added: 0, updated: 0, skipped: 0, error: 'Not valid JSON.' }; } }
    var ovIn = null, hidIn = null, notes = null;
    if (a && !Array.isArray(a) && typeof a === 'object') {
      ovIn = a.overrides; hidIn = a.hidden;
      if (Array.isArray(a.userNotes) && root.TKMyPearls) notes = root.TKMyPearls.merge(a.userNotes, { silent: !!(opts && opts.silent) }); // newer updatedAt wins, by id
      a = Array.isArray(a.custom) ? a.custom : a.pearls;
      if (!Array.isArray(a) && notes) a = [];
    }
    if (!Array.isArray(a)) return { added: 0, updated: 0, skipped: 0, error: 'Not a pearls list.' };
    var silent = !!(opts && opts.silent), list = loadCustom(), by = {}, r = { added: 0, updated: 0, skipped: 0, overrides: 0, hidden: 0 };
    if (notes) { r.notes = notes; r.added += notes.added || 0; r.updated += (notes.updated || 0) + (notes.deleted || 0); }
    list.forEach(function (p, i) { by[p.id] = i; });
    a.map(sane).filter(Boolean).forEach(function (p) {
      if (by[p.id] == null) { if (list.length < MAX) { by[p.id] = list.push(p) - 1; r.added++; } else r.skipped++; }
      else if (String(p.createdAt) > String(list[by[p.id]].createdAt) && JSON.stringify(p) !== JSON.stringify(list[by[p.id]])) { list[by[p.id]] = p; r.updated++; }
      else r.skipped++;
    });
    if (r.added || r.updated) saveCustom(list, silent);
    if (ovIn && typeof ovIn === 'object' && !Array.isArray(ovIn)) { var ov = getOverrides(); Object.keys(ovIn).forEach(function (id) { if (builtinById(id) && !ov[id] && ovIn[id] && typeof ovIn[id] === 'object') { ov[id] = ovIn[id]; r.overrides++; } }); if (r.overrides) saveOverrides(ov, silent); }
    if (Array.isArray(hidIn)) { var h = getHiddenIds(); hidIn.forEach(function (id) { id = String(id); if (builtinById(id) && h.indexOf(id) < 0) { h.push(id); r.hidden++; } }); if (r.hidden) saveHiddenIds(h, silent); }
    return r;
  }
  var mergeCustom = importJSON, exportPearlsJSON = exportJSON;

  /* ---- matching ---- */
  function esc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function termRe(t) { return new RegExp('(?:^|[^a-z0-9])' + esc(String(t).toLowerCase().trim()).replace(/\s+/g, '\\s+') + '(?![a-z0-9])', 'i'); }
  function has(text, t) { return !!String(t || '').trim() && termRe(t).test(text); }
  function anyHit(text, terms) { for (var i = 0; i < terms.length; i++) if (has(text, terms[i])) return terms[i]; return ''; }
  function matchOne(text, r) {
    var ex = anyHit(text, r.excludeTerms || []); if (ex) return null;
    var hits = [];
    for (var g = 0; g < r.allGroups.length; g++) { var h = anyHit(text, r.allGroups[g]); if (!h) return null; hits.push(h); }
    return hits;
  }
  /* ---- negation-aware matching for compound pearls ----
     An occurrence is ignored when a negation / allergy / stopped word sits earlier in the same clause ("no linezolid", "allergy to linezolid", "denies clonus, tremor")
     or a stopped word follows a drug ("linezolid discontinued"). A positive word right after ("clonus present") wins. Clause breaks: . ; newline, "but", "however", "although", "except". */
  var NEG_BEFORE = /(?:^|[^a-z])(?:no|denies|denied|denying|without|negative for|neg for|nil|absent|ruled out|no evidence of|not|never|free of|resolved|allerg(?:y|ic|ies)(?: to)?|intoleran\w*(?: to)?|avoid|avoiding|hold|held|stop|stopped|discontinue|discontinued|d\/c|dc'?d|cancel+ed|contraindicat\w*|reaction to)(?![a-z])/i;
  var NEG_AFTER = /(?:^|[^a-z])(?:stopped|discontinued|held|on hold|d\/c(?:'?d)?|dc'?d|cancel+ed|not given|not started|allerg(?:y|ic)|intoleran\w+|ruled out|contraindicated|no longer|completed)(?![a-z])/i;
  var POS_AFTER = /^\s*(?:is |are |was )?(?:present|noted|positive|seen|observed|\+|bilateral|inducible|on exam)/i;
  function negatedAt(text, start, end) {
    var before = text.slice(Math.max(0, start - 90), start), cut = Math.max(before.lastIndexOf('.'), before.lastIndexOf(';'), before.lastIndexOf('\n'));
    before = before.slice(cut + 1).replace(/^.*\b(?:but|however|although|except|though)\b/i, '');
    var words = before.trim().split(/\s+/).slice(-6).join(' ');
    var after = text.slice(end, end + 70), acut = after.search(/[.;\n]/); if (acut >= 0) after = after.slice(0, acut);
    if (POS_AFTER.test(after)) return false;
    if (NEG_BEFORE.test(words)) return true;
    return NEG_AFTER.test(after.slice(0, 32));
  }
  function liveHit(text, t) {
    var term = String(t || '').toLowerCase().trim(); if (!term) return false;
    var re = new RegExp('(^|[^a-z0-9])(' + esc(term).replace(/\s+/g, '\\s+') + ')(?![a-z0-9])', 'gi'), m;
    while ((m = re.exec(text))) { var s = m.index + m[1].length; if (!negatedAt(text, s, s + m[2].length)) return true; if (m.index === re.lastIndex) re.lastIndex++; }
    return false;
  }
  function liveHits(text, terms) { return (terms || []).filter(function (t) { return liveHit(text, t); }); }
  function matchCompound(text, r) {
    var c = r.compound; if (!c) return null;
    if (anyHit(text, r.excludeTerms || [])) return null;
    var all = [], det = { allOf: [], groups: {} }, i;
    for (i = 0; i < c.allOf.length; i++) { if (!liveHit(text, c.allOf[i])) return null; all.push(c.allOf[i]); }
    det.allOf = all.slice();
    var total = 0;
    c.anyOf.forEach(function (g) { var h = liveHits(text, g.terms); det.groups[g.key] = h; total += h.length; });
    if (c.anyOf.length && total < c.minAny) return null;
    var sev = null, sv = c.severity;
    if (sv) {
      var high = (sv.highOnAny || []).some(function (k) { return (det.groups[k] || []).length > 0; }) || Object.keys(sv.highAt || {}).some(function (k) { return (det.groups[k] || []).length >= sv.highAt[k]; });
      sev = { level: high && sv.high ? 'high' : 'base', label: high && sv.high ? sv.high : (sv.base || sv.high) };
    }
    var parts = [];
    c.anyOf.forEach(function (g) { if ((det.groups[g.key] || []).length) parts.push(g.label + ': ' + det.groups[g.key].join(', ')); });
    return { hits: all.concat([].concat.apply([], c.anyOf.map(function (g) { return det.groups[g.key] || []; }))), detail: 'Detected: ' + all.join(', ') + (parts.length ? ' | ' + parts.join(' | ') : ''), groups: det.groups, severity: sev };
  }
  /* opts.compoundText: extra text (e.g. the admission note) searched ONLY by compound-schema pearls, so older pearls keep matching exactly what they did before */
  function evaluateText(text, opts) {
    var t = String(text == null ? '' : text), ct = opts && opts.compoundText ? t + '\n' + opts.compoundText : t, seen = {}, out = [];
    getAllPearls().forEach(function (r) {
      if (seen[r.id]) return;
      if (r.compound) { var c = matchCompound(ct, r); if (c) { seen[r.id] = 1; out.push({ id: r.id, title: r.title, pearl: r.pearl, action: r.action, custom: !!r.custom, matched: c.hits, severity: c.severity, detail: c.detail, groups: c.groups, source: r.source }); } return; }
      var h = matchOne(t, r);
      if (h) { seen[r.id] = 1; out.push({ id: r.id, title: r.title, pearl: r.pearl, action: r.action, custom: !!r.custom, matched: h, source: r.source }); }
    });
    return out;
  }

  /* clean note bullet: "- <Title>: <action>" with no parentheses and arrows turned into plain punctuation */
  function cleanText(s) {
    var t = String(s == null ? '' : s);
    for (var i = 0; i < 4 && /\([^()]*\)/.test(t); i++) t = t.replace(/\s*\([^()]*\)/g, '');
    return t.replace(/[()]/g, '').replace(/\s*->\s*/g, '; ').replace(/\s+([,.;:])/g, '$1').replace(/\s+/g, ' ').trim();
  }
  function noteBullet(p) {
    var title = cleanText(p.title).replace(/[.;:]+$/, ''), act = cleanText(p.action || p.pearl).replace(/\.*$/, '');
    if (p.severity && p.severity.label) title += ' - ' + cleanText(p.severity.label);
    return '- ' + title + (act ? ': ' + act.charAt(0).toLowerCase() + act.slice(1) : '') + '.';
  }

  /* ---- Daily Discovery Queue: draft candidates from the repo file data/daily_pearls.json (written by scripts/fetch_daily_pearl.py) ----
     Nothing is saved until you approve one. Hidden once approved (a custom pearl with id daily-<pmid> or origin daily:<pmid>, in tk_clinical_pearls_custom_v1 or the older tk_clinical_pearls_v1)
     or dismissed (tk_dismissed_daily_pearls_v1 = [entry id]). Candidates carry no trigger keywords, so approval derives conservative ones (all of up to 3 headline terms must be present) and shows them first. */
  var DISMISS_KEY = 'tk_dismissed_daily_pearls_v1', LIVE_KEY = 'tk_live_daily_pearls_v1', daily = { items: [], loaded: false, error: '' };
  var DAILY_STOP = ('the and for with from that this these those into onto over under after before during than then versus among between within without about against across using use used effect effects ' +
    'outcome outcomes trial trials study studies randomized randomised controlled clinical patients patient adults adult hospitalized hospitalised hospital inpatient inpatients treatment therapy management ' +
    'compared comparison early late versus five ten days weeks week hours hour daily twice once four three seven twelve high low risk new first second phase noninferiority superiority results meta analysis ' +
    'short long course duration dose doses strategy strategies approach versus-usual routine standard care guideline guidelines practice recommendation recommendations update systematic review mortality survival').split(/\s+/);
  function plainDaily(s) {   // no Markdown symbols or link syntax in anything shown or saved
    return String(s == null ? '' : s).replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`#>~|\\]+/g, '').replace(/\s+/g, ' ').trim();
  }
  function cleanDaily(r) {
    if (!r || typeof r !== 'object' || String(r.status || '') !== 'draft') return null;
    var pmid = String(r.pmid || '').replace(/\D/g, ''), id = plainDaily(r.id);
    if (!pmid || !id || !plainDaily(r.headline) || !plainDaily(r.takeaway)) return null;
    var url = String(r.url || ''); if (url.indexOf('https://pubmed.ncbi.nlm.nih.gov/') !== 0) url = 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/';
    return { id: id, date: plainDaily(r.date), pmid: pmid, doi: plainDaily(r.doi), status: 'draft', category: plainDaily(r.category) || 'General Internal Medicine', headline: plainDaily(r.headline), takeaway: plainDaily(r.takeaway),
      population: plainDaily(r.population), guardrails: (Array.isArray(r.guardrails) ? r.guardrails : []).map(plainDaily).filter(Boolean), source: plainDaily(r.source), url: url };
  }
  function getDismissedDaily() { var a = rd(DISMISS_KEY); return Array.isArray(a) ? a.map(String) : []; }
  function dismissDaily(id) { var a = getDismissedDaily(); id = String(id); if (a.indexOf(id) < 0) { a.push(id); wr(DISMISS_KEY, a, true); } return a; }
  function approvedDaily() {   // ids and pmids already approved (any storage key)
    var ids = {}, pm = {};
    [rd(KEY), rd(LEGACY_KEY)].forEach(function (a) { (Array.isArray(a) ? a : []).forEach(function (r) {
      if (!r) return; var id = String(r.id || ''), o = String(r.origin || ''); ids[id] = 1;
      var m = /^daily-(\d+)$/.exec(id) || /^daily:(\d+)$/.exec(o); if (m) pm[m[1]] = 1; }); });
    return { ids: ids, pmids: pm };
  }
  function dailyQueue() {
    var dis = {}, ap = approvedDaily(), seen = {}; getDismissedDaily().forEach(function (i) { dis[i] = 1; });
    var live = rd(LIVE_KEY); live = (Array.isArray(live) ? live : []).map(cleanDaily).filter(Boolean);
    return daily.items.concat(live).filter(function (r) {
      if (dis[r.id] || dis[r.pmid] || ap.ids[r.id] || ap.ids['daily-' + r.pmid] || ap.pmids[r.pmid] || seen[r.pmid]) return false;
      seen[r.pmid] = 1; return true; });
  }
  function dailyTriggers(r) {   // up to 3 distinctive headline terms, each its own group (AND): fires only when all are in the note
    var out = [], seen = {};
    (String(r.headline || '').toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) || []).forEach(function (w) {
      if (out.length < 3 && DAILY_STOP.indexOf(w) < 0 && !seen[w]) { seen[w] = 1; out.push([w]); } });
    return out;
  }
  function dailyAction(r) {
    var g = (r.guardrails || []).map(function (x) { return String(x).replace(/[.;\s]+$/, ''); }).filter(Boolean);
    return txt(g.length ? 'Confirm before applying: ' + g.join('; ') + '.' : '', 400);
  }
  function dailyDraft(r) {   // the fields the + Pearl form is pre-filled with (Edit & Promote) and Quick Approve saves
    return { title: r.headline, category: r.category, triggerGroups: dailyTriggers(r), excludeTerms: [], pearl: r.takeaway, action: dailyAction(r), origin: 'daily:' + r.pmid, dailyId: r.id };
  }
  function approveDaily(r) {
    var d = dailyDraft(r); if (!d.triggerGroups.length) return { ok: false, error: 'No usable trigger keywords in the headline. Use Edit & Promote to add them.' };
    return savePearl({ id: 'daily-' + r.pmid, title: d.title, category: d.category, triggerGroups: d.triggerGroups, excludeTerms: [], pearl: d.pearl, action: d.action, origin: d.origin, source: 'daily' });
  }
  /* fetch ./data/daily_pearls.json with a cache-busting query; any failure (offline, 404 before the first run) just leaves the queue empty */
  function loadDaily(url, fetchImpl) {
    var f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!f) return Promise.resolve(daily);
    var u = String(url) + (String(url).indexOf('?') >= 0 ? '&' : '?') + 't=' + Date.now();
    return Promise.resolve(f(u, { cache: 'no-store' })).then(function (res) { if (!res || !res.ok) throw new Error('HTTP ' + (res && res.status)); return res.json(); }).then(function (data) {
      daily.items = (Array.isArray(data) ? data : []).map(cleanDaily).filter(Boolean); daily.loaded = true; daily.error = '';
      try { if (root.dispatchEvent && typeof root.CustomEvent === 'function') root.dispatchEvent(new root.CustomEvent('tk-daily-pearls')); } catch (e) {}
      return daily;
    }).catch(function (e) { daily.items = []; daily.loaded = true; daily.error = String((e && e.message) || e); return daily; });
  }


  /* ---- "Fetch PubMed" button: the same search as scripts/fetch_daily_pearl.py, run in the browser (NCBI E-utilities allow CORS, no key needed). Results are kept in tk_live_daily_pearls_v1 as drafts. ---- */
  var EU = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/', LIVE_JOURNALS = { 'N Engl J Med': 6, 'JAMA': 5, 'Lancet': 5, 'Ann Intern Med': 5, 'BMJ': 4, 'JAMA Intern Med': 5, 'J Hosp Med': 5, 'Chest': 3, 'Crit Care Med': 3 };
  var LIVE_TERMS = ['hospitalized', 'hospitalised', 'inpatient', 'in-hospital', 'hospitalist', 'admitted', 'intensive care', 'icu', 'sepsis', 'septic', 'pneumonia', 'heart failure', 'acute kidney', 'anticoagul', 'pulmonary embol', 'venous thromboembol', 'delirium', 'ketoacidosis', 'cellulitis', 'urinary tract infection', 'bacteremia', 'transfusion', 'discharge', 'readmission', 'antibiotic', 'myocardial infarction', 'atrial fibrillation', 'stroke', 'cirrhosis', 'covid'];
  var LIVE_CATS = [['Infectious Disease', ['infect', 'sepsis', 'septic', 'antibiotic', 'antimicrobial', 'pneumonia', 'bacter', 'cellulitis', 'covid', 'virus', 'urinary tract', 'vaccin']], ['Cardiology', ['cardi', 'heart failure', 'myocardial', 'atrial fibrillation', 'coronary', 'hypertens', 'anticoagul', 'arrhythm', 'blood pressure']],
    ['Nephrology', ['kidney', 'renal', 'dialysis', 'creatinine', 'hyponatremia', 'hyperkalemia', 'electrolyte', 'diuretic']], ['Pulmonology', ['pulmonary', 'copd', 'asthma', 'respiratory', 'ventilat', 'oxygen', 'pleural', 'lung']], ['Hematology', ['anemia', 'transfusion', 'thrombo', 'bleeding', 'hemorrhage', 'platelet', 'coagul', 'sickle', 'embol']]];
  function xmlDecode(t) { return String(t).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(+d); }).replace(/&amp;/g, '&'); }
  function xmlText(x) { return xmlDecode(String(x || '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim(); }
  function xmlTag(x, tag) { var m = new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>').exec(x); return m ? xmlText(m[1]) : ''; }
  function parsePubmedXml(xml) {
    return String(xml).split('<PubmedArticle>').slice(1).map(function (b) {
      var pm = /<PMID[^>]*>(\d+)<\/PMID>/.exec(b), ab = [], re = /<AbstractText(?:\s+[^>]*?Label="([^"]*)")?[^>]*>([\s\S]*?)<\/AbstractText>/g, m;
      while ((m = re.exec(b))) ab.push([m[1] || '', xmlText(m[2])]);
      var pd = /<PubDate>([\s\S]*?)<\/PubDate>/.exec(b), yr = pd ? (/<Year>(\d{4})/.exec(pd[1]) || /(\d{4})/.exec(pd[1]) || [])[1] : '';
      var doi = /<ArticleId IdType="doi">([^<]+)</.exec(b.slice(b.indexOf('<PubmedData>') >= 0 ? b.indexOf('<PubmedData>') : 0)), types = [], tr = /<PublicationType[^>]*>([^<]+)</g;
      while ((m = tr.exec(b))) types.push(xmlDecode(m[1]));
      return pm ? { pmid: pm[1], doi: doi ? xmlDecode(doi[1]) : '', title: xmlTag(b, 'ArticleTitle'), journal: xmlTag(b, 'ISOAbbreviation') || xmlTag(b, 'MedlineTA'), year: yr || String(new Date().getFullYear()), abstract: ab, types: types } : null;
    }).filter(Boolean);
  }
  function liveScore(a) {
    var blob = (a.title + ' ' + a.abstract.map(function (x) { return x[1]; }).join(' ')).toLowerCase(), sc = LIVE_JOURNALS[a.journal] || 0;
    if (a.types.some(function (t) { return /Guideline/.test(t); })) sc += 5; else if (a.types.indexOf('Meta-Analysis') >= 0) sc += 4; else if (a.types.indexOf('Randomized Controlled Trial') >= 0) sc += 4; else if (/randomi[sz]ed/.test(blob)) sc += 2;
    sc += Math.min(LIVE_TERMS.filter(function (t) { return blob.indexOf(t) >= 0; }).length, 8) * 1.5;
    if (/\b(hospitali[sz]ed|inpatients?|in-hospital)\b/.test(blob)) sc += 3; return sc;
  }
  function liveEntry(a, today) {
    var sec = function () { var ls = [].slice.call(arguments), i, j; for (i = 0; i < a.abstract.length; i++) for (j = 0; j < ls.length; j++) if (a.abstract[i][0].toLowerCase().indexOf(ls[j]) >= 0) return a.abstract[i][1]; return ''; };
    var concl = (sec('conclusion', 'interpretation', 'implication') || (a.abstract.length ? a.abstract[a.abstract.length - 1][1] : a.title)).replace(/\((?:Funded|Supported) by[^)]*\)\.?/gi, '');
    var take = (plainDaily(concl).match(/[^.!?]+[.!?]+(?=\s|$)/g) || [plainDaily(concl)]).slice(0, 2).join(' ').trim(); if (!/[.!?]$/.test(take)) take += '.';
    var pop = plainDaily(sec('participants', 'patients', 'population', 'setting')), blob = (a.title + ' ' + a.abstract.map(function (x) { return x[1]; }).join(' ')).toLowerCase(), best = 'General Internal Medicine', hits = 0;
    LIVE_CATS.forEach(function (c) { var n = c[1].reduce(function (t, k) { return t + (blob.split(k).length - 1); }, 0); if (n > hits) { hits = n; best = c[0]; } });
    var w = plainDaily(a.title).replace(/\.$/, '').split(' '), cut = w.length > 12; w = w.slice(0, 12);
    while (cut && w.length && /^(and|or|of|with|in|for|the|a|an|to|versus|vs|on|among|at|by)$/i.test(w[w.length - 1].replace(/[,;:]$/, ''))) w.pop();
    var kind = a.types.indexOf('Meta-Analysis') >= 0 ? 'meta-analysis' : a.types.some(function (t) { return /Guideline/.test(t); }) ? 'guideline' : 'trial';
    return { id: 'live-' + a.pmid, date: today, pmid: a.pmid, doi: a.doi, status: 'draft', category: best, headline: w.join(' ').replace(/[,;:]$/, ''), takeaway: take, population: pop || plainDaily(a.title),
      guardrails: ['Applies only to patients who match the study population above; do not extend to children, pregnancy or other excluded groups without reading the full text.', 'Check the full text for the exclusion criteria and contraindications before acting, and do not apply it when the patient is excluded or the intervention is contraindicated.', 'A single ' + kind + ' is not a protocol change by itself; confirm against local guidelines and consult the relevant service.'],
      source: a.journal + ' (' + a.year + ') • PMID: ' + a.pmid, url: 'https://pubmed.ncbi.nlm.nih.gov/' + a.pmid + '/' };
  }
  function liveTerm() {
    var j = Object.keys(LIVE_JOURNALS).map(function (x) { return '"' + x + '"[ta]'; }).join(' OR ');
    return '(' + j + ') AND ("Randomized Controlled Trial"[pt] OR "Clinical Trial"[pt] OR "Practice Guideline"[pt] OR "Guideline"[pt] OR "Meta-Analysis"[pt] OR randomized[tiab] OR randomised[tiab] OR "meta-analysis"[tiab] OR "systematic review"[tiab] OR guideline[ti] OR guidelines[ti]) AND hasabstract NOT (animals[mh] NOT humans[mh])';
  }
  /* returns {added, error}; days = look-back window, max = most candidates to keep per press */
  function fetchLive(opts, fetchImpl) {
    opts = opts || {}; var f = fetchImpl || (typeof fetch === 'function' ? fetch : null), days = opts.days || 7, max = opts.max || 5, tool = '&tool=cerner-smart-apps-pearls';
    if (!f) return Promise.resolve({ added: 0, error: 'This browser cannot fetch.' });
    var known = {}; dailyQueue().forEach(function (r) { known[r.pmid] = 1; }); daily.items.forEach(function (r) { known[r.pmid] = 1; });
    var dis = {}; getDismissedDaily().forEach(function (i) { dis[i] = 1; });
    return Promise.resolve(f(EU + 'esearch.fcgi?db=pubmed&retmode=json&retmax=60&sort=date&datetype=edat&reldate=' + days + tool + '&term=' + encodeURIComponent(liveTerm())))
      .then(function (r) { if (!r.ok) throw new Error('PubMed HTTP ' + r.status); return r.json(); })
      .then(function (j) { var ids = (j.esearchresult && j.esearchresult.idlist) || []; if (!ids.length) return []; return Promise.resolve(f(EU + 'efetch.fcgi?db=pubmed&retmode=xml' + tool + '&id=' + ids.join(','))).then(function (r) { if (!r.ok) throw new Error('PubMed HTTP ' + r.status); return r.text(); }).then(parsePubmedXml); })
      .then(function (arts) {
        var today = new Date().toISOString().slice(0, 10), ap = approvedDaily();
        var pick = arts.filter(function (a) { return a.abstract.length && LIVE_JOURNALS[a.journal] && !known[a.pmid] && !dis['live-' + a.pmid] && !ap.pmids[a.pmid] && !ap.ids['daily-' + a.pmid]; })
          .sort(function (x, y) { return liveScore(y) - liveScore(x); }).slice(0, max).map(function (a) { return cleanDaily(liveEntry(a, today)); }).filter(Boolean);
        var cur = rd(LIVE_KEY); cur = Array.isArray(cur) ? cur : []; var have = {}; cur.forEach(function (c) { have[c.pmid] = 1; });
        var next = pick.filter(function (c) { return !have[c.pmid]; }).concat(cur).slice(0, 30); wr(LIVE_KEY, next, true);
        try { if (root.dispatchEvent && typeof root.CustomEvent === 'function') root.dispatchEvent(new root.CustomEvent('tk-daily-pearls')); } catch (e) {}
        return { added: pick.length, error: '', days: days };
      }).catch(function (e) { return { added: 0, error: String((e && e.message) || e) }; });
  }
  /* the Fetch PubMed button: reload the repo file, then look live */
  function refreshDaily(url, opts, fetchImpl) {
    return loadDaily(url, fetchImpl).then(function (d) { return fetchLive(opts, fetchImpl).then(function (r) { r.fileError = d.error; r.fileCount = d.items.length; return r; }); });
  }
  function dailyStatus() { return { loaded: daily.loaded, error: daily.error, fileCount: daily.items.length }; }
  var api = { KEY: KEY, OVERRIDES_KEY: OVR_KEY, HIDDEN_KEY: HID_KEY, LEGACY_KEY: LEGACY_KEY, BUILT_IN_PEARLS: BUILT_IN_PEARLS, BUILTIN_PEARLS: BUILTIN_PEARLS, getAllPearls: getAllPearls, getCustom: getCustom,
    getOverrides: getOverrides, getHiddenIds: getHiddenIds, savePearl: savePearl, addCustomPearl: addCustomPearl, deleteCustomPearl: deleteCustomPearl, resetPearl: resetPearl, hidePearl: hidePearl,
    parseGroups: groupsOf, groupsText: groupsText, getSyncState: getSyncState, exportJSON: exportJSON, importJSON: importJSON, exportPearlsJSON: exportPearlsJSON, mergeCustom: mergeCustom,
    evaluateText: evaluateText, cleanCompound: cleanCompound, DISMISSED_DAILY_KEY: DISMISS_KEY, loadDaily: loadDaily, fetchLive: fetchLive, refreshDaily: refreshDaily, dailyStatus: dailyStatus, parsePubmedXml: parsePubmedXml, LIVE_KEY: LIVE_KEY, dailyQueue: dailyQueue, dailyDraft: dailyDraft, dailyTriggers: dailyTriggers, approveDaily: approveDaily, dismissDaily: dismissDaily, getDismissedDaily: getDismissedDaily, plainDaily: plainDaily, _cleanDaily: cleanDaily, liveHit: liveHit, noteBullet: noteBullet, cleanText: cleanText, _has: has,
    _reset: function () { mem = {}; daily.items = []; var l = ls(); if (l) { [KEY, LEGACY_KEY, OVR_KEY, HID_KEY, DISMISS_KEY, LIVE_KEY].forEach(function (k) { try { l.removeItem(k); } catch (e) {} }); } } };
  root.TKClinicalPearls = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
