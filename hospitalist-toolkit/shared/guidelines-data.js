/* Point-form inpatient guides + Mermaid flowcharts for the Guideline Drawer (shared/guideline-drawer.js).
   Classic script (no DOM): sets window.GUIDELINES and module.exports for Node.
   Unverified decision support: doses and thresholds are summaries; check the linked source and local protocol.
   To add a guide, append an object: {id,title,source,updated,keywords[],bullets{Section:[..]},mermaid,links[{label,url}]}.
   Mermaid labels are in double quotes so brackets, slashes and < > are safe. */
(function (root) {
  "use strict";
  var UPD = "2026-12";
  var BCG = "https://www2.gov.bc.ca/gov/content/health/practitioner-professional-resources/bc-guidelines";
  function links(q, extra) {
    var l = [
      { label: "BC Guidelines", url: BCG },
      { label: "OpenEvidence", url: "https://www.openevidence.com/?q=" + encodeURIComponent(q) },
      { label: "WikiEM", url: "https://wikem.org/w/index.php?search=" + encodeURIComponent(q) }
    ];
    return extra ? l.concat(extra) : l;
  }
  var TC = { label: "Thrombosis Canada", url: "https://thrombosiscanada.ca/clinical-guides/" };

  var GUIDELINES = [
    {
      id: "copd",
      title: "Acute Exacerbation of COPD",
      source: "GOLD 2026 / BC Guidelines (COPD)",
      updated: UPD,
      keywords: ["copd", "aecopd", "chronic obstructive pulmonary disease", "emphysema", "copd exacerbation"],
      bullets: {
        "Workup": [
          "Definition: acute worsening of dyspnea, cough and/or sputum volume or purulence over < 14 days",
          "VBG (pH, pCO2), SpO2, CXR, ECG, CBC, lytes, Cr; troponin / BNP if cardiac cause possible",
          "Sputum culture only if purulent and severe, or recurrent / failing treatment",
          "Think PE, pneumothorax, HF, pneumonia, arrhythmia if not responding at 48 h"
        ],
        "Initial Management": [
          "Controlled O2: target SpO2 88-92%; avoid hyperoxia",
          "SABA +/- SAMA nebs q4h (MDI + spacer is equivalent when able)",
          "Systemic steroid, 5 days only",
          "NIV (BiPAP) if pH < 7.35 with pCO2 > 45 after initial treatment; reassess in 1-2 h; intubate if failing",
          "Antibiotic if increased sputum purulence + (more dyspnea or more sputum volume), or if ventilated",
          "VTE prophylaxis; smoking cessation / NRT; ask about goals of care and prior intubation"
        ],
        "Meds/Dosing": [
          "Prednisone 40 mg PO daily x 5 days (no taper)",
          "Salbutamol 2.5-5 mg neb q4h PRN +/- ipratropium 500 mcg neb q4-6h",
          "Antibiotic x 5 days: amoxicillin 500 mg PO TID, or doxycycline 100 mg PO BID, or cefuroxime / amox-clav if recent antibiotics or more severe",
          "Resume maintenance LAMA/LABA(/ICS) once nebs spaced; add ICS if eos >= 300 or frequent exacerbations"
        ],
        "Discharge/HaH Criteria": [
          "Bronchodilator need <= q4h for 12-24 h; SpO2 stable on room air or home O2 baseline",
          "Able to eat, mobilize and use inhalers (check technique)",
          "HaH candidate if no acidosis / hypercapnia, no NIV need, reliable home setup",
          "Discharge: maintenance inhalers, steroid / antibiotic end dates, home O2 assessment if SpO2 <= 88% at rest, pulmonary rehab referral, follow-up in 1-2 weeks, action plan"
        ]
      },
      mermaid:
        "flowchart TD\n" +
        "  A[\"Increased dyspnea / cough / sputum\"] --> B[\"VBG, CXR, ECG, O2 target 88-92%\"]\n" +
        "  B --> C{\"Other cause? PE, HF, pneumonia, PTX\"}\n" +
        "  C -- Yes --> D[\"Treat that cause as well\"]\n" +
        "  C -- No --> E[\"SABA + SAMA nebs and prednisone 40 mg x5d\"]\n" +
        "  D --> E\n" +
        "  E --> F{\"Purulent sputum + more dyspnea or volume, or ventilated?\"}\n" +
        "  F -- Yes --> G[\"Antibiotic x5d\"]\n" +
        "  F -- No --> H[\"No antibiotic\"]\n" +
        "  G --> I{\"pH < 7.35 and pCO2 > 45?\"}\n" +
        "  H --> I\n" +
        "  I -- Yes --> J[\"BiPAP, reassess 1-2h, ICU if failing\"]\n" +
        "  I -- No --> K[\"Space nebs, mobilize\"]\n" +
        "  J --> K\n" +
        "  K --> L{\"Nebs <= q4h for 12-24h and eating?\"}\n" +
        "  L -- Yes --> M[\"Discharge or HaH: inhalers, rehab, F/U 1-2wk\"]\n" +
        "  L -- No --> E",
      links: links("acute exacerbation of COPD inpatient management")
    },
    {
      id: "cap",
      title: "Community-Acquired Pneumonia (CAP)",
      source: "BC Guidelines / IDSA-ATS CAP / CTS",
      updated: UPD,
      keywords: ["cap", "pneumonia", "community acquired pneumonia", "community-acquired pneumonia", "lobar pneumonia", "lrti"],
      bullets: {
        "Workup": [
          "CXR; SpO2; CBC, lytes, Cr, urea, LFTs; lactate if septic",
          "Severity: CURB-65 (confusion, urea > 7, RR >= 30, SBP < 90 / DBP <= 60, age >= 65); >= 2 = admit, >= 3 = consider ICU",
          "Blood cultures x2 if severe; sputum Gram stain / culture if able",
          "Legionella + pneumococcal urine antigen if severe; COVID / flu / RSV PCR in season",
          "Consider effusion (US / CT) if not improving; aspiration risk and swallow screen"
        ],
        "Initial Management": [
          "Antibiotics within hours of diagnosis; O2 to SpO2 92-96% (88-92% if COPD)",
          "Fluids if volume down; VTE prophylaxis; early mobilization",
          "Severe CAP (ICU): hydrocortisone 200 mg/day IV may reduce mortality, per local ICU protocol",
          "MRSA / Pseudomonas coverage only if prior isolation or recent IV antibiotics + hospitalization",
          "Influenza positive: add oseltamivir"
        ],
        "Meds/Dosing": [
          "Ward: amoxicillin 1 g PO TID + doxycycline 100 mg PO BID, or ceftriaxone 1-2 g IV q24h + azithromycin 500 mg daily (or doxycycline)",
          "Beta-lactam allergy: levofloxacin 750 mg daily (check QTc and interactions)",
          "ICU: ceftriaxone 2 g IV daily + azithromycin 500 mg IV daily",
          "Duration: minimum 5 days; stop if afebrile 48-72 h and stable (7 days if severe, bacteremic or slow response)",
          "Switch to PO once afebrile, hemodynamically stable, eating, improving"
        ],
        "Discharge/HaH Criteria": [
          "Stable vitals 24 h (HR < 100, RR < 24, SBP >= 90, SpO2 >= 92% or baseline), tolerating PO",
          "HaH candidate: CURB-65 0-2, no hypoxia beyond home-O2 capacity, no empyema",
          "Discharge: antibiotic stop date, vaccines (pneumococcal, flu, COVID), smoking cessation",
          "Repeat CXR in 6-8 weeks if age > 50 or smoker, to exclude underlying malignancy"
        ]
      },
      mermaid:
        "flowchart TD\n" +
        "  A[\"Cough, fever, infiltrate on CXR\"] --> B[\"CURB-65, SpO2, labs, cultures if severe\"]\n" +
        "  B --> C{\"CURB-65\"}\n" +
        "  C -- \"0-1\" --> D[\"Consider outpatient or HaH\"]\n" +
        "  C -- \"2\" --> E[\"Ward: amox + doxy or ceftriaxone + azithro\"]\n" +
        "  C -- \">= 3 or shock\" --> F[\"ICU: ceftriaxone + azithro, consider steroid\"]\n" +
        "  E --> G{\"MRSA / Pseudomonas risk?\"}\n" +
        "  F --> G\n" +
        "  G -- Yes --> H[\"Add targeted coverage, send cultures\"]\n" +
        "  G -- No --> I[\"Continue standard regimen\"]\n" +
        "  H --> J{\"Afebrile 48-72h, eating, stable?\"}\n" +
        "  I --> J\n" +
        "  J -- Yes --> K[\"Switch to PO, complete 5-7 days, discharge\"]\n" +
        "  J -- No --> L[\"Look for effusion, empyema, resistant organism, other dx\"]",
      links: links("community acquired pneumonia inpatient antibiotics duration")
    },
    {
      id: "hf",
      title: "Acute Decompensated Heart Failure (HFrEF / HFpEF)",
      source: "CCS Heart Failure Guidelines / BC Guidelines (HF)",
      updated: UPD,
      keywords: ["hf", "chf", "heart failure", "adhf", "hfref", "hfpef", "congestive heart failure", "decompensated heart failure", "volume overload", "pulmonary edema"],
      bullets: {
        "Workup": [
          "Weight, JVP, edema, crackles, perfusion (warm vs cold, wet vs dry)",
          "ECG, CXR, troponin, BNP / NT-proBNP, CBC, lytes, Mg, Cr, LFTs, TSH, A1c, iron studies",
          "Echo if no recent study or clinical change (LVEF, valves, RV, filling pressures)",
          "Precipitant: ischemia, arrhythmia (AF), infection, non-adherence, salt / fluid, NSAIDs, uncontrolled HTN, renal failure, new valve disease"
        ],
        "Initial Management": [
          "Fluid restriction 1.5-2 L, 2 g sodium; daily standing weight, strict I&O",
          "IV loop diuretic; reassess at 2 h and 6 h: urine output > 100-150 mL/h, spot urine Na > 50-70 mmol/L = adequate response",
          "Inadequate response: double the dose, then add metolazone 2.5-5 mg or acetazolamide 250-500 mg",
          "IV nitroglycerin / NIV for flash pulmonary edema if SBP > 110",
          "Hypoperfusion (cold + wet, SBP < 90, rising lactate): ICU / CCU, inotrope, rule out ischemia",
          "Continue GDMT unless hypotension, shock, K > 5.5 or severe AKI; do not stop beta-blocker for congestion alone",
          "VTE prophylaxis; monitor K / Mg / Cr daily"
        ],
        "Meds/Dosing": [
          "Furosemide IV: diuretic-naive 40 mg IV; on home PO = 2-2.5 x the total daily PO dose as IV, divided BID (DOSE trial)",
          "Target net negative 1-2 L/day (up to 3 L) until euvolemic",
          "HFrEF GDMT (4 pillars): ARNI / ACEi / ARB + beta-blocker + MRA + SGLT2i (dapagliflozin 10 mg or empagliflozin 10 mg)",
          "HFpEF: SGLT2i, diuretic for congestion, treat HTN / AF / obesity; consider MRA / ARNI if EF mildly reduced",
          "IV iron for iron deficiency (ferritin < 100, or 100-299 with TSAT < 20%)"
        ],
        "Discharge/HaH Criteria": [
          "Euvolemic or near-dry weight established; on oral diuretic >= 24 h with stable weight and Cr",
          "SBP >= 90, no IV vasoactive drugs, tolerating GDMT; HaH candidate if responding to IV diuretic with home monitoring",
          "Discharge: dry weight, diuretic plan, GDMT list with changes, daily weights + action plan",
          "Follow-up within 7 days (HF clinic / PCP), labs (K, Cr) in 1 week, cardiac rehab"
        ]
      },
      mermaid:
        "flowchart TD\n" +
        "  A[\"Dyspnea, edema, weight gain\"] --> B[\"Exam, ECG, CXR, BNP, troponin, lytes, Cr\"]\n" +
        "  B --> C{\"Perfusion\"}\n" +
        "  C -- \"Cold: SBP < 90 or lactate up\" --> D[\"ICU / CCU, inotrope, find cause\"]\n" +
        "  C -- \"Warm and wet\" --> E[\"IV furosemide, 2-2.5x home PO dose\"]\n" +
        "  E --> F{\"At 2h: UO > 100 mL/h or urine Na > 50?\"}\n" +
        "  F -- No --> G[\"Double dose, add metolazone or acetazolamide\"]\n" +
        "  F -- Yes --> H[\"Continue, net negative 1-2 L/day\"]\n" +
        "  G --> H\n" +
        "  H --> I[\"Continue GDMT unless shock, K > 5.5, severe AKI\"]\n" +
        "  I --> J{\"Euvolemic, stable on PO diuretic 24h?\"}\n" +
        "  J -- No --> H\n" +
        "  J -- Yes --> K[\"Discharge: dry weight, GDMT, F/U within 7 days\"]",
      links: links("acute decompensated heart failure diuretic strategy")
    },
    {
      id: "aki",
      title: "Acute Kidney Injury (AKI) & Contrast / Med Hold Rules",
      source: "KDIGO AKI / BC Renal / BC Guidelines",
      updated: UPD,
      keywords: ["aki", "acute kidney injury", "acute renal failure", "arf", "atn", "prerenal", "creatinine rise", "contrast nephropathy"],
      bullets: {
        "Workup": [
          "KDIGO: Cr rise >= 26 umol/L in 48 h, or >= 1.5x baseline in 7 days, or urine output < 0.5 mL/kg/h x 6 h; stage 1 / 2 / 3 = 1.5-1.9x / 2-2.9x / >= 3x or Cr >= 354 or dialysis",
          "Baseline Cr, volume status, med list, recent contrast, sepsis, hypotension",
          "Urinalysis + microscopy, urine lytes (FeNa; FeUrea if on diuretics), urine ACR / protein, CK if rhabdo suspected",
          "Bladder scan / catheter for retention; renal US if no clear cause, obstruction or CKD",
          "Glomerular picture (RBC casts, hematuria + proteinuria): ANCA, ANA, anti-GBM, C3 / C4, SPEP, hepatitis, HIV, then nephrology"
        ],
        "Initial Management": [
          "Treat the cause: hypovolemia = balanced crystalloid bolus 250-500 mL and reassess; obstruction = relieve; sepsis = source control",
          "Hold nephrotoxins and renally cleared drugs; renally dose everything (check eGFR / CrCl)",
          "Strict I&O, daily weight, daily Cr / K / HCO3; avoid contrast, NSAIDs, aminoglycosides if possible",
          "Dialysis triggers (AEIOU): refractory hyperkalemia, acidosis pH < 7.1, volume overload, uremic pericarditis / encephalopathy, toxin",
          "Hyperkalemia: ECG, calcium gluconate if ECG changes, insulin + dextrose, salbutamol, binder / diuretic as needed"
        ],
        "Meds/Dosing": [
          "HOLD in AKI: NSAIDs, ACEi / ARB / ARNI, MRA, SGLT2i, metformin (eGFR < 30 or unstable), diuretics if hypovolemic, lithium, digoxin (check level), aminoglycosides, methotrexate",
          "Adjust: DOACs, LMWH (UFH if CrCl < 30), gabapentin / pregabalin, opioids (avoid morphine), antibiotics (vancomycin, pip-tazo, beta-lactams), baclofen, sulfonylureas, insulin (lower needs)",
          "Contrast (CT / angiography): eGFR < 30 or AKI = highest risk; give IV isotonic fluid if not overloaded; use lowest dose; do not withhold if essential",
          "After contrast with eGFR < 30 or AKI: hold metformin 48 h and restart after Cr is stable; recheck Cr at 48-72 h",
          "Do not use loop diuretics to treat AKI itself; only for volume overload"
        ],
        "Discharge/HaH Criteria": [
          "Cr improving or stable, K normal, off IV fluids, eating and drinking",
          "Document peak and discharge Cr, and which meds were held with a restart plan",
          "Repeat Cr / K within 1 week; nephrology referral if no recovery, CKD, or stage 3 AKI",
          "Sick-day rules: hold ACEi / ARB / SGLT2i / metformin / diuretics / NSAIDs during vomiting, diarrhea or poor intake"
        ]
      },
      mermaid:
        "flowchart TD\n" +
        "  A[\"Cr rise >= 26 in 48h or >= 1.5x baseline or oliguria\"] --> B[\"Stage KDIGO 1-3, repeat Cr, K, HCO3\"]\n" +
        "  B --> C[\"Volume status, med review, UA, urine lytes, bladder scan\"]\n" +
        "  C --> D{\"Likely cause\"}\n" +
        "  D -- Prerenal --> E[\"Fluid bolus if dry, hold diuretics / ACEi / ARB / NSAIDs\"]\n" +
        "  D -- Obstruction --> F[\"Foley or nephrostomy, urology\"]\n" +
        "  D -- \"Intrinsic: ATN or GN\" --> G[\"Stop nephrotoxins, serologies, nephrology\"]\n" +
        "  E --> H[\"Renally dose drugs, avoid contrast, daily labs\"]\n" +
        "  F --> H\n" +
        "  G --> H\n" +
        "  H --> I{\"Dialysis trigger? K, acidosis, overload, uremia\"}\n" +
        "  I -- Yes --> J[\"Urgent nephrology / ICU\"]\n" +
        "  I -- No --> K[\"Cr trending down: restart held meds stepwise, F/U Cr in 1 week\"]",
      links: links("acute kidney injury inpatient management nephrotoxin hold")
    },
    {
      id: "dka",
      title: "Diabetic Ketoacidosis (DKA)",
      source: "Diabetes Canada / ADA consensus / BC Guidelines",
      updated: UPD,
      keywords: ["dka", "diabetic ketoacidosis", "ketoacidosis", "euglycemic dka", "hhs", "hyperglycemic crisis"],
      bullets: {
        "Workup": [
          "Criteria: glucose > 14 mmol/L (or known diabetes / SGLT2i with lower glucose = euglycemic DKA) + BHB >= 3 mmol/L + pH < 7.3 or HCO3 < 18",
          "VBG, BHB, lytes with anion gap, Cr, Mg, PO4, CBC, lactate, osmolality, ECG, UA",
          "Precipitant: infection, missed insulin, new diabetes, MI, stroke, pancreatitis, SGLT2i, steroids, pregnancy",
          "Check K before insulin; monitor glucose hourly, lytes / VBG q2-4h"
        ],
        "Initial Management": [
          "Fluids: 0.9% NaCl or balanced crystalloid 15-20 mL/kg (about 1 L) in the first hour, then 250-500 mL/h guided by volume status and corrected Na",
          "Potassium first: K < 3.3 = hold insulin, give 20-40 mmol/h K until >= 3.3; K 3.3-5.2 = add 20-30 mmol K per litre; K > 5.2 = no K, recheck q2h",
          "Insulin infusion 0.1 unit/kg/h (bolus optional per local protocol); aim glucose fall of 3-4 mmol/L/h; if less, increase rate",
          "When glucose < 14 mmol/L: add D5 / D10 and continue insulin (do not stop it until the ketosis is gone)",
          "Resolution: anion gap < 12, BHB < 0.6, pH > 7.3 (or HCO3 >= 18); overlap basal SC insulin 1-2 h before stopping infusion",
          "Bicarbonate only if pH < 6.9; phosphate only if < 0.3 mmol/L or symptomatic; ICU if pH < 7.0, shock, or altered LOC",
          "Treat precipitant; VTE prophylaxis; if SGLT2i, hold it long term"
        ],
        "Meds/Dosing": [
          "Insulin regular IV 0.1 unit/kg/h; SC basal glargine 0.3 unit/kg (or home dose) started before infusion stops",
          "Transition to SC basal-bolus: total daily dose about 0.5-0.6 unit/kg/day (50% basal, 50% prandial)",
          "K replacement as above; Mg / PO4 as needed",
          "New T1D: diabetes education and endocrinology before discharge"
        ],
        "Discharge/HaH Criteria": [
          "Gap closed, eating, on SC insulin >= 12-24 h with glucose in range",
          "Cause identified, sick-day / ketone plan taught, insulin and supplies at discharge, glucometer",
          "Follow-up diabetes clinic within 1 week; HaH not suitable until gap closed and on SC insulin"
        ]
      },
      mermaid:
        "flowchart TD\n" +
        "  A[\"Glucose > 14 or SGLT2i, BHB >= 3, pH < 7.3 or HCO3 < 18\"] --> B[\"Check K, VBG, gap, Cr, ECG, find trigger\"]\n" +
        "  B --> C[\"Fluids 15-20 mL/kg in 1st hour\"]\n" +
        "  C --> D{\"Serum K\"}\n" +
        "  D -- \"< 3.3\" --> E[\"Hold insulin, replace K 20-40 mmol/h\"]\n" +
        "  D -- \"3.3-5.2\" --> F[\"Insulin 0.1 unit/kg/h + K 20-30 mmol/L\"]\n" +
        "  D -- \"> 5.2\" --> G[\"Insulin 0.1 unit/kg/h, recheck K q2h\"]\n" +
        "  E --> F\n" +
        "  F --> H{\"Glucose < 14?\"}\n" +
        "  G --> H\n" +
        "  H -- Yes --> I[\"Add D5 / D10, keep insulin running\"]\n" +
        "  H -- No --> J[\"Continue, check glucose hourly\"]\n" +
        "  I --> K{\"Gap < 12, BHB < 0.6, pH > 7.3?\"}\n" +
        "  J --> K\n" +
        "  K -- No --> H\n" +
        "  K -- Yes --> L[\"SC basal insulin, overlap 1-2h, stop infusion, eat\"]",
      links: links("diabetic ketoacidosis insulin infusion potassium protocol")
    },
    {
      id: "ugib",
      title: "Acute Upper GI Bleed",
      source: "ACG / International Consensus UGIB / BC Guidelines",
      updated: UPD,
      keywords: ["ugib", "gib", "gi bleed", "upper gi bleed", "upper gastrointestinal bleed", "melena", "hematemesis", "variceal bleed", "peptic ulcer bleed"],
      bullets: {
        "Workup": [
          "ABCs, 2 large-bore IVs; history for NSAID / ASA, anticoagulant, antiplatelet, alcohol, liver disease, prior ulcer / varices",
          "CBC, INR, group and screen / cross-match, lytes, urea, Cr, LFTs, lactate, ECG + troponin if CAD or Hb < 80",
          "Glasgow-Blatchford score: 0-1 = low risk, consider outpatient endoscopy; otherwise admit",
          "Rectal exam; rule out aortoenteric fistula if prior aortic graft"
        ],
        "Initial Management": [
          "Resuscitate with crystalloid; restrictive transfusion: Hb < 70 g/L (< 80 with CVD); avoid over-transfusion in varices (target 70-80)",
          "Pantoprazole IV while awaiting endoscopy (reasonable, though it does not replace endoscopic therapy)",
          "Endoscopy within 24 h of presentation after resuscitation; within 12 h if suspected varices or unstable",
          "Suspected varices / cirrhosis: octreotide + ceftriaxone, endoscopy for banding, see Liver tab",
          "Hold anticoagulants, antiplatelets (except consider continuing ASA for secondary prevention) and NSAIDs; reverse life-threatening bleeding (see below)",
          "Erythromycin 250 mg IV 30-120 min before endoscopy if blood in stomach is expected",
          "Hemodynamically unstable despite resuscitation: ICU, IR / surgery early"
        ],
        "Meds/Dosing": [
          "Pantoprazole 80 mg IV bolus then 40 mg IV BID (or 8 mg/h) for 72 h after endoscopic therapy of high-risk ulcer, then 40 mg PO BID to 2 weeks, then daily",
          "Octreotide 50 mcg IV bolus then 50 mcg/h x 2-5 days; ceftriaxone 1 g IV daily up to 7 days",
          "Warfarin: vitamin K 5-10 mg IV + PCC if life-threatening; DOAC: PCC (or andexanet if available) for life-threatening bleed",
          "Test and treat H. pylori; stop NSAIDs; restart ASA / anticoagulant after hemostasis, usually within 1-7 days (balance clot risk)"
        ],
        "Discharge/HaH Criteria": [
          "Hemoglobin stable 24-48 h without transfusion, hemodynamically stable, eating",
          "Variceal bleed: stay 3-5 days, start non-selective beta-blocker (carvedilol) + banding plan",
          "Discharge: PPI course, H. pylori result / treatment, anticoagulant restart date, follow-up endoscopy if gastric ulcer, CBC in 1 week",
          "HaH not suitable until hemostasis achieved and Hb stable"
        ]
      },
      mermaid:
        "flowchart TD\n" +
        "  A[\"Hematemesis, melena, Hb drop\"] --> B[\"ABCs, 2 IVs, CBC, INR, G+S, Glasgow-Blatchford\"]\n" +
        "  B --> C{\"Unstable?\"}\n" +
        "  C -- Yes --> D[\"Resuscitate, ICU, early endoscopy / IR / surgery\"]\n" +
        "  C -- No --> E{\"Cirrhosis / suspected varices?\"}\n" +
        "  D --> E\n" +
        "  E -- Yes --> F[\"Octreotide + ceftriaxone, endoscopy within 12h\"]\n" +
        "  E -- No --> G[\"PPI IV, hold antithrombotics, endoscopy within 24h\"]\n" +
        "  F --> H[\"Transfuse if Hb < 70\"]\n" +
        "  G --> H\n" +
        "  H --> I{\"High-risk stigmata treated?\"}\n" +
        "  I -- Yes --> J[\"PPI BID x72h, observe 72h\"]\n" +
        "  I -- No --> K[\"PPI PO, early feeding\"]\n" +
        "  J --> L[\"H. pylori test, plan antithrombotic restart, discharge\"]\n" +
        "  K --> L",
      links: links("acute upper gastrointestinal bleeding management")
    },
    {
      id: "pe",
      title: "Acute Pulmonary Embolism / DVT",
      source: "Thrombosis Canada clinical guides",
      updated: UPD,
      keywords: ["pe", "pulmonary embolism", "dvt", "deep vein thrombosis", "vte", "venous thromboembolism", "thromboembolism", "blood clot"],
      bullets: {
        "Workup": [
          "Pretest probability: Wells (PE and DVT); PERC if low risk",
          "Low / unlikely: age-adjusted D-dimer (age x 10 mcg/L if > 50); high / likely: image directly",
          "PE: CT pulmonary angiogram (V/Q if CT contraindicated); DVT: compression ultrasound of proximal veins",
          "Risk stratification: BP, HR, SpO2, RV strain on CT / echo, troponin, BNP, sPESI",
          "CBC, Cr, LFTs, INR / aPTT baseline; pregnancy test if relevant; cancer screening only as age-appropriate"
        ],
        "Initial Management": [
          "Start anticoagulation immediately if high suspicion, before imaging",
          "Massive / high-risk PE (SBP < 90 or shock): ICU, PERT, systemic thrombolysis (or catheter / surgical embolectomy); UFH infusion",
          "Intermediate-high risk (RV strain + troponin up): monitor closely in hospital, anticoagulate, watch for decompensation 48-72 h",
          "Low-risk (sPESI 0 / Hestia negative): outpatient or short stay",
          "Supportive O2 and fluids with caution; IVC filter only if anticoagulation contraindicated",
          "Look for provoking factors: surgery, immobility, cancer, hormones, travel, family history"
        ],
        "Meds/Dosing": [
          "Apixaban 10 mg PO BID x 7 days, then 5 mg BID",
          "Rivaroxaban 15 mg PO BID with food x 21 days, then 20 mg daily with food",
          "Dabigatran 150 mg BID or edoxaban 60 mg daily after >= 5 days of parenteral anticoagulant",
          "LMWH: enoxaparin 1 mg/kg SC q12h (or 1.5 mg/kg daily), dalteparin 200 units/kg daily; UFH if CrCl < 30 or possible procedure / lysis",
          "Cancer: DOAC (apixaban or rivaroxaban, caution with GI / GU tumours) or LMWH; antiphospholipid syndrome: warfarin",
          "Alteplase 100 mg IV over 2 h for massive PE (or 0.6 mg/kg over 15 min in arrest, per ACLS)",
          "Duration: 3 months minimum; unprovoked or persistent risk = reassess for extended therapy (apixaban 2.5 mg BID or rivaroxaban 10 mg daily after 6 months)"
        ],
        "Discharge/HaH Criteria": [
          "Hemodynamically stable, SpO2 adequate on room air or home O2, pain controlled, no high bleeding risk",
          "Early discharge or HaH if sPESI 0 / Hestia negative, oral anticoagulant in hand, reliable follow-up",
          "Education: bleeding precautions, missed-dose rule, no NSAIDs",
          "Follow-up 1 week and 3 months; consider pulmonary hypertension work-up if dyspnea persists at 3 months"
        ]
      },
      mermaid:
        "flowchart TD\n" +
        "  A[\"Suspected PE or DVT\"] --> B[\"Wells score, PERC if low risk\"]\n" +
        "  B --> C{\"Pretest probability\"}\n" +
        "  C -- \"Low / unlikely\" --> D[\"Age-adjusted D-dimer\"]\n" +
        "  C -- \"High / likely\" --> E[\"Start anticoagulant, then CTPA or leg US\"]\n" +
        "  D -- Negative --> F[\"VTE excluded\"]\n" +
        "  D -- Positive --> E\n" +
        "  E --> G{\"Confirmed PE?\"}\n" +
        "  G -- No --> H[\"If DVT: treat with anticoagulant\"]\n" +
        "  G -- Yes --> I{\"SBP < 90 or shock?\"}\n" +
        "  I -- Yes --> J[\"ICU, PERT, thrombolysis, UFH\"]\n" +
        "  I -- No --> K{\"sPESI 0 and no RV strain?\"}\n" +
        "  K -- Yes --> L[\"DOAC, early discharge or HaH\"]\n" +
        "  K -- No --> M[\"Admit, DOAC or LMWH, monitor 48-72h\"]\n" +
        "  H --> N[\"Duration: 3 months, reassess if unprovoked\"]\n" +
        "  L --> N\n" +
        "  M --> N",
      links: links("acute pulmonary embolism treatment DOAC", [TC])
    },
    {
      id: "delirium",
      title: "Inpatient Delirium & Fall Prevention",
      source: "Island Health delirium / falls prevention, CCSMH, Choosing Wisely (verify local policy)",
      updated: UPD,
      keywords: ["delirium", "confusion", "agitation", "falls", "fall risk", "fall prevention", "altered mental status", "ams", "sundowning", "encephalopathy"],
      bullets: {
        "Workup": [
          "Screen every shift: 4AT or CAM; acute onset + fluctuating + inattention = delirium",
          "Find causes (PINCH ME: Pain, Infection, Nutrition, Constipation, Hydration, Medications, Environment)",
          "Vitals, glucose, SpO2, lytes (Na, Ca), Cr, CBC, UA only if urinary symptoms, ECG; CXR if respiratory symptoms",
          "Med review (anticholinergics, benzodiazepines, opioids, steroids, antihistamines, Beers list); alcohol / benzodiazepine withdrawal",
          "Urinary retention, constipation, hypoxia, hypercapnia, stroke / head injury if focal signs or fall"
        ],
        "Initial Management": [
          "Non-drug first: reorient, glasses, hearing aids, clock and calendar, family presence, quiet room, lights on by day and off at night",
          "Sleep protocol: no overnight vitals / labs unless needed, avoid sedatives; mobilize 3x/day, out of bed for meals",
          "Hydration, nutrition, bowel and bladder care; remove unnecessary lines, catheters, telemetry, restraints",
          "Avoid physical restraints; one-to-one sitter if unsafe",
          "Drugs only for severe distress or danger to self or others, lowest dose, shortest time; avoid benzodiazepines unless alcohol / sedative withdrawal",
          "Falls: risk screen on admission and after any change (Morse or local tool), orthostatic BP, bed / chair alarm, bed low, call bell, toileting schedule, non-slip footwear, PT / OT, hip protectors if high risk, review vision, hypotensive and sedating meds"
        ],
        "Meds/Dosing": [
          "Haloperidol 0.25-0.5 mg PO / IM / IV once, repeat after 1 h if needed; max about 2-3 mg/day in older adults; check QTc (< 500) and Parkinson disease / Lewy body (use quetiapine 12.5-25 mg instead)",
          "Alcohol withdrawal: use CIWA-guided benzodiazepine protocol and thiamine (see Withdrawal tab)",
          "Stop or reduce: diphenhydramine, benzodiazepines, Z-drugs, anticholinergic bladder drugs, opioids if possible",
          "Melatonin 3 mg at night is reasonable for sleep"
        ],
        "Discharge/HaH Criteria": [
          "Delirium clearing, safe on the ward without sitter, eating and mobilizing at or near baseline",
          "Document delirium in the diagnosis list and discharge summary (raises future risk, recurrence)",
          "Family teaching: may take weeks to clear; cognitive screen at 4-6 weeks",
          "Falls: home safety review, PT / OT, vitamin D, osteoporosis plan if fragility fall, review meds; HaH not suitable if severe delirium or wandering"
        ]
      },
      mermaid:
        "flowchart TD\n" +
        "  A[\"Acute confusion or inattention\"] --> B[\"4AT / CAM, vitals, glucose, SpO2\"]\n" +
        "  B --> C{\"Delirium?\"}\n" +
        "  C -- No --> D[\"Assess dementia, depression, other\"]\n" +
        "  C -- Yes --> E[\"Look for cause: PINCH ME, meds, withdrawal\"]\n" +
        "  E --> F[\"Non-drug bundle: reorient, sleep, mobilize, glasses, family\"]\n" +
        "  F --> G{\"Severe distress or danger to self / others?\"}\n" +
        "  G -- Yes --> H[\"Low-dose haloperidol, check QTc, avoid benzos\"]\n" +
        "  G -- No --> I[\"Continue bundle, reassess every shift\"]\n" +
        "  H --> I\n" +
        "  I --> J[\"Falls bundle: alarm, toileting, footwear, PT / OT, orthostatics\"]\n" +
        "  J --> K{\"Resolving and safe?\"}\n" +
        "  K -- No --> E\n" +
        "  K -- Yes --> L[\"Discharge: document delirium, cognitive F/U 4-6 weeks\"]",
      links: links("inpatient delirium prevention and treatment older adults")
    }
  ];

  var out = { version: UPD, items: GUIDELINES };
  root.GUIDELINES = out;
  if (typeof module !== "undefined" && module.exports) module.exports = out;
})(typeof window !== "undefined" ? window : globalThis);
