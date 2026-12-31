/* Hospitalist Toolkit - one launch, one patient, each tool in its own tab.
   The shell finishes the SMART sign-in once; each tab then loads its tool from tools/<name>/index.html.
   The tools pick up the same sign-in automatically (same browser tab, same site), so they run unchanged.
   A tab is only loaded the first time you open it, and stays loaded when you switch away. */

// To add a tool: put its files in tools/<folder>/ and add a line here.
const TOOL_V = "20261231u"; // bump this whenever a tool changes, so browsers do not show a stale cached tab
const TOOLS = [
  { key: "today", label: "Today (what changed)", tags: "what changed daily trends vitals overnight summary", path: "tools/today/index.html" },
  { key: "plist", label: "Patient list (screenshot)", tags: "patient list screenshot excel spreadsheet rounding list census floor ward ocr", path: "tools/plist/index.html" },
  { key: "bedflow", label: "Discharge blockers & bed flow", tags: "discharge blocker bed flow barriers census rounding list escalation delay bed days alc hospital at home hah candidate afternoon 14:00 follow-up charge nurse flow coordinator", path: "tools/bedflow/index.html" },
  { key: "round", label: "Rounding notebook", tags: "rounding notebook daily notes handover handoff sign out to do pending tests antibiotic countdown watch for discharge summary follow-up admission summary paste", path: "tools/round/index.html", keepHeader: true }, // its header holds My week, Handover all, OneDrive and Settings
  { key: "dxplan", label: "Dx Plan", tags: "dx plan diagnosis guidelines suggested plan order set cap hap pneumonia aecopd copd uti pyelonephritis cellulitis adhf heart failure afib atrial fibrillation vte dvt pe aki delirium ugib gi bleed hyponatremia openevidence", path: "tools/dxplan/index.html" },
  { key: "labs",  label: "Labs", tags: "lab results cbc lytes electrolytes chemistry blood work",                 path: "tools/labs/index.html" },
  { key: "crit",  label: "Critical labs → MRP", tags: "critical lab alert mrp teams page message",  path: "tools/critical/index.html" },
  { key: "notes", label: "Notes", tags: "notes documents progress note discharge summary compile",                path: "tools/notes/index.html" },
  { key: "exam",  label: "Physical exam", tags: "physical exam template normal",        path: "tools/exam/index.html", keepHeader: true }, // its header holds the template picker and All normal
  { key: "deprx", label: "Deprescribing", tags: "deprescribing deprescribe polypharmacy medication review stopp start stoppfall stoppfrail beers anticholinergic burden acb falls frid renal dose kidney crcl no indication cascade taper stop medstopper ppi benzodiazepine zopiclone antipsychotic", path: "tools/deprx/index.html" },
  { key: "meds",  label: "Meds review (Beers)", tags: "medications beers criteria elderly geriatric polypharmacy deprescribing",  path: "tools/meds/index.html" },
  { key: "ddi",   label: "Drug interactions (QT, serotonin, seizure)", tags: "drug interactions ddi interaction qt qtc prolongation torsades tdp tisdale serotonin syndrome serotonergic hunter linezolid maoi ssri snri tramadol seizure threshold lowers seizure risk bupropion carbapenem valproate cefepime methadone citalopram ondansetron haloperidol", path: "tools/ddi/index.html" },
  { key: "supp",  label: "Supplement interactions", tags: "supplements supplement herbal herbals natural health products vitamins minerals otc naturopath st johns wort ginkgo garlic ginseng turmeric curcumin fish oil omega-3 vitamin k vitamin e vitamin d calcium iron magnesium zinc potassium salt substitute biotin melatonin valerian kava ashwagandha echinacea goldenseal berberine cbd cannabis grapefruit red yeast rice licorice glucosamine cranberry dong quai coq10 probiotic kratom 5-htp chelation spacing levothyroxine quinolone bisphosphonate tacrolimus warfarin pre-op surgery", path: "tools/supp/index.html" },
  { key: "g6pd",  label: "G6PD check", tags: "g6pd hemolysis drug safety rasburicase primaquine dapsone",           path: "tools/g6pd/index.html" },
  { key: "risk",  label: "Risk screen", tags: "risk screen pressure injury ulcer nutrition sleep dysphagia falls",          path: "tools/risk/index.html" },
  { key: "wound", label: "Wound care", tags: "wound care dressing dressings pressure injury ulcer bedsore decubitus sacral heel stage braden npwt vac negative pressure foam hydrocolloid alginate hydrofibre aquacel hydrogel silver iodine honey skin tear diabetic foot venous arterial dehiscence fungating iad incontinence dermatitis nswoc photo picture image review ai", path: "tools/wound/index.html" },
  { key: "opioid", label: "Opioid safety", tags: "opioid safety narcotics naloxone morphine oxycodone hydromorphone",       path: "tools/opioid/index.html" },
  { key: "withdrawal", label: "Withdrawal (alcohol, opioids, GHB…)", tags: "withdrawal alcohol etoh ethanol drinking dts delirium tremens ciwa ciwa-ar pawss thiamine wernicke ghb gbl phenibut benzodiazepine benzo bromazolam etizolam opioid heroin fentanyl oud cows suboxone buprenorphine micro-dosing methadone kadian oat naloxone cocaine methamphetamine meth crystal stimulant crash cannabis marijuana weed thc hyperemesis gabapentin pregabalin baclofen intrathecal pump kratom xylazine tranq medetomidine nicotine nrt varenicline smoking addiction substance use", path: "tools/withdrawal/index.html" },
  { key: "pain",  label: "Pain management", tags: "pain management analgesia",      path: "tools/pain/index.html" },
  { key: "abx",   label: "Antibiotics", tags: "antibiotics antimicrobial stewardship iv po switch duration",          path: "tools/abx/index.html" },
  { key: "abxmap", label: "Antibiotic chooser (body map)", tags: "antibiotic chooser body map which antibiotic empiric choice site lung skin bladder kidney prostate colon gallbladder joint brain sinus dental groin sepsis c diff allergy mrsa esbl pseudomonas", path: "tools/abxmap/index.html" },
  { key: "hahabx", label: "HaH antibiotics (home IV)", tags: "hospital at home hah opat home iv antibiotics elastomeric ball continuous infusion cadd pump nurse visits bid tid meropenem ertapenem piperacillin tazobactam cloxacillin cefazolin probenecid penicillin ceftazidime vancomycin", path: "tools/hahabx/index.html" },
  { key: "fever", label: "New fever in hospitalized patient", tags: "new fever hospitalized inpatient hospital-acquired fever nosocomial fever fever workup blood cultures drug fever vte clabsi cauti vap c diff c. difficile nms neuroleptic malignant serotonin syndrome malignant hyperthermia hyperpyrexia sepsis neutropenic fever stewardship withhold antibiotics procalcitonin postoperative fever", path: "tools/fever/index.html" },
  { key: "fuo",   label: "Fever of unknown origin (FUO)", tags: "fuo fever of unknown origin pyrexia prolonged fever unexplained fever nosocomial fever neutropenic fever drug fever hlh hscore still disease yamaguchi gca giant cell arteritis temporal arteritis pet-ct pet ct endocarditis culture negative tb tuberculosis lymphoma ferritin night sweats relative bradycardia", path: "tools/fuo/index.html" },
  { key: "asplenia", label: "Asplenia (no spleen)", tags: "asplenia asplenic hyposplenia hyposplenism splenectomy no spleen post-splenectomy opsi overwhelming post splenectomy infection sickle cell howell-jolly encapsulated pneumococcal vaccine pcv20 pcv21 prevnar pneumovax ppv23 meningococcal menacwy menveo menquadfi nimenrix menb bexsero trumenba hib vaccine booster prophylaxis penicillin v standby antibiotic pill in pocket capnocytophaga dog bite babesia malaria pneumonia ceftriaxone", path: "tools/asplenia/index.html" },
  { key: "smear", label: "Peripheral smear", tags: "peripheral smear blood film schistocyte schistocytes spherocyte bite cell blister cell howell-jolly teardrop dacrocyte rouleaux blast blasts smudge cell platelet clumping leukoerythroblastic toxic granulation tma ttp hus plasmic adamts13 hemolysis morphology cbc", path: "tools/smear/index.html" },
  { key: "rbc", label: "Red cell transfusion", tags: "transfusion transfuse red cells rbc prbc packed red blood cells blood hemoglobin haemoglobin hb hgb anemia anaemia threshold restrictive liberal 70 80 100 g/l acs mi mint hip fracture focus gi bleed varices tbi sickle palliative single unit taco trali irradiated iron deficiency iv iron monoferric ferritin choosing wisely using blood wisely jehovah", path: "tools/rbc/index.html" },
  { key: "covid", label: "COVID-19 (hospitalized)", tags: "covid covid-19 sars-cov-2 coronavirus positive swab pcr incidental paxlovid nirmatrelvir ritonavir remdesivir dexamethasone baricitinib tocilizumab actemra olumiant therapeutic anticoagulation lmwh ctc algorithm bc covid therapeutics committee severe critical high flow optiflow crp ferritin", path: "tools/covid/index.html" },
  { key: "inf",   label: "Infections by site", tags: "infections sepsis pneumonia uti cellulitis source",   path: "tools/infections/index.html" },
  { key: "cw",    label: "Choosing Wisely", tags: "choosing wisely low value tests overuse",      path: "tools/cw/index.html", keepHeader: true }, // its header holds the Look back control
  { key: "dx",    label: "Diagnosis check", tags: "diagnosis check cognitive bias second look missed differential harm",      path: "tools/dx/index.html", keepHeader: true }, // its header holds the Look back control
  { key: "ed",    label: "ED screen", tags: "ed er emergency screen admission",            path: "tools/ed/index.html" },
  { key: "hah",   label: "Hospital at Home", tags: "hospital at home hah virtual ward escalation risk repatriation predictor asthma transfer matrix death in the home edith expected death",     path: "tools/hah/index.html" },
  { key: "quiz",  label: "Clinical Quiz", tags: "quiz clinical quiz precepting bedside precepting questions question vignette vignettes spaced repetition self-study cognitive bias pearls flashcards", path: "tools/quiz/index.html" },
  { key: "mypearls", label: "My Pearls", tags: "my pearls personal pearls notes reminders clinical pearls own notes tool condition site vgh rjh hah export import markdown onedrive", path: "tools/mypearls/index.html" },
  { key: "incidental", label: "Incidental Findings", tags: "incidental finding incidentaloma radiology impression follow-up ipmn pancreatic cyst bosniak renal cyst lung pulmonary nodule fleischner liver lesion adrenal thyroid ti-rads aaa aneurysm ovarian cyst gallbladder polyp", path: "tools/incidental/index.html" },
  { key: "calc",  label: "Calculators", tags: "calculators scores egfr curb chads wells",          path: "tools/calc/index.html" },
  { key: "ai",    label: "AI summary", tags: "ai summary draft llm",           path: "tools/ai/index.html" },
  { key: "pc",    label: "Peritoneal carcinomatosis", tags: "peritoneal carcinomatosis peritoneum metastases omental cake pci sugarbaker hipec crs cytoreduction malignant bowel obstruction mbo sbo octreotide buscopan venting peg malignant ascites paracentesis pleurx indwelling catheter colorectal gastric ovarian pseudomyxoma cea ca-125 chemo oncology prognosis", path: "tools/pc/index.html" },
  { key: "ild",   label: "ILD (interstitial lung disease)", tags: "ild interstitial lung disease pulmonary fibrosis ipf uip nsip organizing pneumonia hypersensitivity pneumonitis sarcoid acute exacerbation ground glass honeycombing drug pneumonitis amiodarone nitrofurantoin methotrexate ctd myositis anti-synthetase mda5 nintedanib pirfenidone home oxygen gap respirology", path: "tools/ild/index.html" },
  { key: "onc",   label: "Oncology (common cancers)", tags: "oncology cancer myeloma plasmacytoma paraprotein light chains bladder urothelial bcg enfortumab melanoma braf ipilimumab head and neck oropharynx larynx tracheostomy laryngectomy kidney renal cell rcc cabozantinib belzutifan pancreas pancreatic folfirinox cholangitis leukemia leukaemia aml apl all cml cll lymphoma hodgkin dlbcl follicular mantle burkitt cns lymphoma car-t venetoclax rituximab r-chop leukostasis differentiation syndrome dic hlh lung nsclc sclc small cell breast colorectal colon rectal prostate metastatic palliative curative chemotherapy immunotherapy targeted egfr alk her2 adt abiraterone enzalutamide febrile neutropenia cord compression mscc hypercalcemia tumour lysis tls svc brain mets mascc emergencies", path: "tools/onc/index.html" },
  { key: "tox",   label: "Oncology toxicity", tags: "oncology toxicity chemotherapy immunotherapy cancer",    path: "tools/tox/index.html", keepHeader: true }, // its header holds the draft/version note
  { key: "watch", label: "Watch-ahead", tags: "watch ahead deterioration early warning",          path: "tools/watch/index.html", keepHeader: true }, // its header holds the draft/version note
  { key: "det",   label: "Early deterioration (nurse escalation)", tags: "early deterioration clinical deterioration drift trend baseline news2 mews early warning rapid response failure to rescue nurse concern worried escalate escalation sbar watch review urgent beta blocker metoprolol heart rate blunted sepsis alternative icu transfer", path: "tools/deterioration/index.html" },
  { key: "bsab",  label: "CRS/ICANS (bispecific)", tags: "crs icans bispecific teclistamab myeloma cytokine release", path: "tools/bispecific/index.html" },
  { key: "ibd",   label: "IBD flowsheet (Crohn/UC)", tags: "ibd crohn colitis ulcerative asuc", path: "tools/ibd/index.html" },
  { key: "adrenal", label: "Adrenal insufficiency / stress-dose steroids", tags: "adrenal insufficiency adrenal crisis addison hydrocortisone stress dose steroids cortisol acth cosyntropin stim test dexamethasone fludrocortisone hpa axis steroid withdrawal checkpoint inhibitor hypophysitis myxedema coma refractory shock hyponatremia hyperkalemia hypoglycemia", path: "tools/adrenal/index.html" },
  { key: "liver", label: "Liver (cirrhosis)", tags: "liver cirrhosis hepatic encephalopathy ascites meld varices", path: "tools/liver/index.html" },
  { key: "cryo",  label: "Cryoneurolysis", tags: "cryoneurolysis cryoneurotomy cryoablation cryo iovera freeze nerve spasticity spastic contracture clonus botulinum botox baclofen stroke hemiplegic shoulder pain knee osteoarthritis genicular tka peng hip fracture non-operative palliative winston vincent vgh spasticity clinic diagnostic nerve block", path: "tools/cryo/index.html" },
  { key: "sbo",   label: "Small bowel obstruction (SBO)", tags: "sbo small bowel obstruction bowel obstruction ileus lbo large bowel obstruction volvulus ogilvie pseudo-obstruction adhesions hernia incarcerated strangulated closed loop whirl ischemia perforation free air pneumoperitoneum lactate gastrografin water-soluble contrast ng tube nasogastric npo malignant bowel obstruction octreotide vomiting distension", path: "tools/sbo/index.html" },
  { key: "hypona", label: "Sodium (hypo / hyper)", tags: "hyponatremia hypernatremia sodium low high na siadh diabetes insipidus free water deficit", path: "tools/hypona/index.html" },
  { key: "hip",   label: "Hip fracture", tags: "hip fracture fragility orthopedics ortho",         path: "tools/hip/index.html" },
  { key: "transition", label: "Transition & Safety", tags: "transition safety discharge agent med rec medication reconciliation duplicate therapy qt potassium magnesium pending results preliminary cultures pathology imaging closing the loop discharge packet", path: "tools/transition/index.html" },
  { key: "consult", label: "Consult summary", tags: "consult summary",    path: "tools/consult/index.html" },
  { key: "mobility", label: "Mobility & discharge", tags: "mobility discharge pt ot function planning", path: "tools/mobility/index.html" },
  { key: "discharge", label: "Discharge note", tags: "discharge summary note instructions what changed medication reconciliation pending results incidental findings follow-up family physician fp return precautions 911 when to call handout", path: "tools/discharge/index.html" },
  { key: "dcclinic", label: "Discharge Clinic (South Island)", tags: "discharge clinic south island rjh sidc rapid follow-up urgent outpatient referral close follow up umac upcc holter gdmt", path: "tools/dcclinic/index.html" },
  { key: "pd",    label: "Parkinson disease", tags: "parkinson pd levodopa",    path: "tools/pd/index.html" },
  { key: "dementia", label: "Dementia workup", tags: "dementia cognitive impairment memory delirium workup",  path: "tools/dementia/index.html" },
  { key: "aki",   label: "AKI", tags: "aki acute kidney injury creatinine renal",                  path: "tools/aki/index.html" },
  { key: "as",    label: "Aortic stenosis", tags: "aortic stenosis as tavi tavr savr avr valve echo gradient low flow low gradient dobutamine calcium score heart team murmur", path: "tools/as/index.html" },
  { key: "echo",  label: "Echo compare", tags: "echo echocardiogram tte tee compare prior current change lvef ef wall motion rvsp tapse valve stenosis regurgitation effusion vegetation aorta hfimpef", path: "../echo/index.html", keepHeader: true }, // its header holds the tool's own tabs
  { key: "chf",   label: "Heart failure (CHF)",  tags: "chf heart failure hf adhf congestion nt-probnp bnp diuretic furosemide lasix bumetanide torsemide metolazone acetazolamide gdmt entresto sglt2 amyloid amyloidosis edema handout dry weight", path: "tools/chf/index.html" },
  { key: "acs",   label: "NSTEMI (ACS)", tags: "nstemi acs acute coronary syndrome mi myocardial infarction heart attack troponin type 2 mi dapt dual antiplatelet aspirin ticagrelor prasugrel clopidogrel heparin enoxaparin fondaparinux cath angiography pci stent cabg bypass syntax grace timi bleeding risk arc-hbr statin beta blocker cardiac rehab", path: "tools/acs/index.html" },
  { key: "pleural", label: "Pleural effusion", tags: "pleural effusion thoracentesis tap chest tube chest drain pigtail ipc indwelling pleural catheter pleurx talc pleurodesis empyema parapneumonic hemothorax chylothorax hepatic hydrothorax light criteria exudate transudate pleural fluid ph ldh glucose ada tpa dnase mist2 rapid lent air leak subcutaneous emphysema re-expansion pulmonary edema", path: "tools/pleural/index.html" },
  { key: "copd",  label: "COPD (GOLD 2026, home O2)", tags: "copd aecopd chronic obstructive pulmonary disease emphysema chronic bronchitis gold abe spirometry fev1 pft laba lama ics triple therapy inhaler eosinophils bode home oxygen home o2 medpro vbg hypercapnia bipap niv prednisone anthonisen pulmonary rehab action plan", path: "tools/copd/index.html" },
  { key: "af",    label: "AF (acute illness)",   tags: "atrial fibrillation afib a fib rapid ventricular rvr rate control digoxin metoprolol beta blocker diltiazem amiodarone anticoagulation chads65 pneumonia sepsis", path: "tools/af/index.html" },
  { key: "ecg",   label: "ECG interpreter & killer patterns", tags: "ecg ekg electrocardiogram interpret rhythm axis qtc qt bazett fridericia framingham torsades brugada wellens de winter sgarbossa lbbb posterior mi left main wpw hyperkalemia hypokalemia pe s1q3t3 pericarditis st elevation stemi", path: "tools/ecg/index.html" },
  { key: "acls",  label: "ACLS (code & peri-arrest)", tags: "acls code blue cardiac arrest cpr resuscitation rosc code timer epinephrine amiodarone lidocaine defibrillation shock vf vt pea asystole hs and ts reversible causes bradycardia atropine pacing tachycardia cardioversion synchronized adenosine procainamide torsades post arrest targeted temperature dnr most code status goals of care family update", path: "tools/acls/index.html" },
  { key: "lytes", label: "Electrolytes (K, PO4, Ca, Mg)", tags: "electrolytes hypomagnesemia hypermagnesemia potassium hypokalemia hyperkalemia phosphate phosphorus hypophosphatemia hyperphosphatemia calcium hypocalcemia hypercalcemia magnesium lytes refeeding tumour lysis", path: "tools/lytes/index.html" },
  { key: "acidbase", label: "Acid-base", tags: "acid base abg vbg blood gas anion gap ph co2 bicarbonate",         path: "tools/acidbase/index.html" },
  { key: "ktx",   label: "Kidney transplant", tags: "kidney transplant renal tacrolimus immunosuppression",    path: "tools/transplant/index.html" },
  { key: "dm",    label: "Diabetes (inpatient)", tags: "diabetes insulin glucose sugar hyperglycemia hypoglycemia", path: "tools/diabetes/index.html", keepHeader: true }, // its header holds the Look back control
  { key: "stroke", label: "Stroke follow-up", tags: "stroke tia cva nihss neuro",    path: "tools/stroke/index.html", keepHeader: true }, // its header holds the Look back control
  { key: "seizure", label: "Seizure", tags: "seizure epilepsy status antiseizure",          path: "tools/seizure/index.html" },
  { key: "neuro",  label: "Neuro (non-stroke)", tags: "neuro neurology weakness headache non-stroke", path: "tools/neuro/index.html" },
  { key: "edr",   label: "Eating disorder (ED)", tags: "eating disorder anorexia bulimia refeeding", path: "tools/edr/index.html", keepHeader: true }, // its header holds the Look back control
  { key: "sero",  label: "Autoimmune serology", tags: "autoimmune serology which test to order rheumatology pbc ama celiac myasthenia ana ena dsdna anca pr3 mpo rf ccp rheumatoid factor complement c3 c4 lupus sle vasculitis gpa mpa egpa sjogren scleroderma myositis antiphospholipid aps cryoglobulin anti-gbm", path: "tools/serology/index.html" },
  { key: "ae",    label: "Autoimmune encephalitis", tags: "autoimmune encephalitis nmda", path: "tools/ae/index.html", keepHeader: true }, // its header holds the tool's own tabs
  { key: "handouts", label: "Patient handouts", tags: "patient handouts handout education discharge instructions blurb pdf print medication sheet sick day sadmans sglt2 jardiance forxiga", path: "tools/handouts/index.html" },
  { key: "forms", label: "Forms", tags: "forms referral requisition pdf form 4.1 bc cancer pulse gi heart function umac acute neurology neuro clinic first seizure clinic rjh headache migraine complex headache clinic edith expected death in the home funeral home hlth 3987 palliative end of life",                path: "tools/forms/index.html" }
];

// POCKET MODE (index.html?pocket=1, the iPhone home-screen app; see pocket.js): no Cerner connection, so hide the tabs that only read the chart.
const POCKET_HIDE = ["today", "plist", "labs", "crit", "notes", "ai", "forms", "consult", "ed", "hah", "risk", "watch", "dx", "cw", "mobility", "discharge", "handouts"];
const POCKET = window.TK_POCKET === true;
if (POCKET) for (let i = TOOLS.length - 1; i >= 0; i--) if (POCKET_HIDE.includes(TOOLS[i].key)) TOOLS.splice(i, 1);
// SOLO MODE (index.html?solo=<tool key>): the companion window that the clinical menus open. Same shell, one tool, no menus.
const SOLO = POCKET ? "" : new URLSearchParams(location.search).get("solo") || "";
if (SOLO) document.documentElement.classList.add("solo");
const TAB_KEY = POCKET ? "pocket-tab" : SOLO ? "toolkit-tab-solo" : "toolkit-tab"; // the companion window must not change the main window's last tab

const $ = (id) => document.getElementById(id);

// index.html?test=1 (optionally &patient=…&tab=…) opens TEST MODE directly: Cerner's open sandbox, no login.
const _q = new URLSearchParams(location.search);
if (_q.get("test") === "1") {
  const p = new URLSearchParams();
  if (_q.get("patient")) p.set("patient", _q.get("patient"));
  const tab = _q.get("tab") || location.hash.slice(1);
  if (tab) p.set("tab", tab);
  location.replace("launch-test.html" + (p.toString() ? "?" + p : ""));
} else {
  borrowSignIn().then(() => FHIR.oauth2.ready()).then(start).catch((e) => {
    $("patient").textContent = "Not connected";
    const tab = location.hash.slice(1) || _q.get("tool") || "";
    $("msg").innerHTML = `<b class="err">Not signed in:</b> ${esc(e.message || e)}<br><br>
      Launch the toolkit from the Cerner sandbox (it opens launch.html), or open it without logging in, using Cerner's public test patients:<br><br>
      <a href="launch-test.html${tab ? "?tab=" + encodeURIComponent(tab) : ""}" style="display:inline-block;background:#0b6bcb;color:#fff;text-decoration:none;border-radius:6px;padding:8px 14px;font-weight:600">Open in test mode (no login)</a>`;
  });
}

// A tool opened with Ctrl+click or middle-click starts with an empty sessionStorage (no sign-in). It asks an open toolkit window for a copy.
// BroadcastChannel stays inside this browser and this site, and nothing extra is stored.
function borrowSignIn() {
  if (!window.BroadcastChannel) return Promise.resolve();
  const ch = new BroadcastChannel("tk-signin");
  if (!SOLO) {
    ch.onmessage = (e) => { if (e.data === "need" && sessionStorage.getItem("SMART_KEY")) ch.postMessage({ entries: Object.keys(sessionStorage).map((k) => [k, sessionStorage.getItem(k)]) }); };
    return Promise.resolve();
  }
  if (sessionStorage.getItem("SMART_KEY")) { ch.close(); return Promise.resolve(); }
  return new Promise((done) => {
    const end = () => { ch.close(); done(); }, t = setTimeout(end, 1500);
    ch.onmessage = (e) => { if (!e.data || !e.data.entries) return; clearTimeout(t); e.data.entries.forEach(([k, v]) => sessionStorage.setItem(k, v)); end(); };
    ch.postMessage("need");
  });
}

async function start(client) {
  // Opened from a link (launch-standalone.html) instead of PowerChart: there is no patient yet,
  // so find the one named in the link and hand it to every tab.
  let target = null;
  try { target = JSON.parse(sessionStorage.getItem("toolkit-target") || "null"); } catch (e) {}
  if (!client.patient.id) {
    try {
      if (!target) throw new Error("No patient was chosen. Open the toolkit from PowerChart, or from a link ending in ?patient=…, ?mrn=… or ?fin=….");
      $("msg").textContent = "Finding the patient…";
      const found = await resolveTarget(client, target);
      setPatient(client, found.patient, found.encounter);
    } catch (e) {
      $("patient").textContent = "No patient";
      $("msg").innerHTML = `<b class="err">Could not open the patient:</b> ${esc(e.message || e)}`;
      return;
    }
  }
  try { sessionStorage.removeItem("toolkit-target"); } catch (e) {}

  // Consult button (consult-widget.js): patient from this client, topic and usual service from the open tab
  window.CONSULT_CTX = { client, override: () => { const f = document.querySelector(`#frames iframe.on[data-k="${window.__tkTab}"]`); try { if (f && f.contentWindow.consultPatient) return f.contentWindow.consultPatient(); } catch (e) {}
      // test mode: use the patient open in the Rounding notebook rather than the sandbox test patient
      try { if (sessionStorage.getItem("toolkit-test") === "1") { const r = document.querySelector('#frames iframe[data-k="round"]'); if (r && r.contentWindow.consultPatient) return r.contentWindow.consultPatient(); return notebookConsultPt(); } } catch (e) {}
      return null; }, tabKey: () => window.__tkTab || "", topic: () => { const t = TOOLS.find((x) => x.key === window.__tkTab); return t ? t.label.replace(/\s*\(.*?\)/, "") : ""; } };
  window.TK = { patientId: client.patient.id, isPdfPatient: /^pdfpt-/.test(client.patient.id), switchPatient, backToCerner }; // used by the PDF import button
  // A slow or failing server (e.g. 504 from the open sandbox) must not hold up the tabs: wait 4 s at most, then fill the name in if it arrives.
  const noName = "Patient " + client.patient.id;
  const nameRead = client.patient.read().then(describe).catch(() => noName);
  const quickName = await Promise.race([nameRead, new Promise((done) => setTimeout(done, 4000, ""))]);
  $("patient").textContent = quickName || noName;
  if (!quickName) nameRead.then((t) => { if ($("patient").textContent === noName) $("patient").textContent = t; });
  const ptName = $("patient").textContent, nbPt = /^pdfpt-nb-/.test(client.patient.id); // nbPt: the tabs are on a Rounding notebook patient
  if (POCKET) pocketChip(nbPt ? ptName : "");
  else if (window.TK.isPdfPatient) pdfPatientChip();
  let testMode = false; try { testMode = sessionStorage.getItem("toolkit-test") === "1"; } catch (e) {}
  // Test mode: the sandbox test patient is only there so the tabs can load; do not show its name (Forms and Consult use the Rounding notebook patient instead).
  // When the tabs follow a Rounding notebook patient, show that patient's name so it is clear whose labs fill the tabs.
  if (testMode) $("patient").innerHTML = `<span style="background:#fff3cd;color:#7a4b00;border-radius:10px;padding:1px 8px;font-weight:700;margin-right:6px">TEST MODE · open sandbox, no login</span>` +
    (nbPt ? `<span style="background:#e3effb;color:#0b3d6b;border-radius:10px;padding:1px 8px;font-weight:700;margin-right:6px">📓 Rounding notebook patient</span>${esc(ptName)}` : "");
  $("msg").remove();

  buildNav();
  if (!SOLO) setupSearch();
  if (window.HTUsage) window.HTUsage.init({ module: "shell" });

  // Open the tab named in the address (#labs), else the last one used, else Today
  // a window opened from a Dx Plan "Toolkit Tab" (?source=dxplan&tab=<menu>&tool=<key>); the address is tidied so a reload keeps the last tab
  const q0 = new URLSearchParams(location.search), dx = q0.get("source") === "dxplan" ? { tool: q0.get("tool") || "", menu: q0.get("tab") || "" } : null;
  if (dx) history.replaceState(null, "", location.pathname + "?complete=1");
  let first = SOLO || (dx && dx.tool) || (target && target.tab) || location.hash.slice(1);
  if (!TOOLS.some((t) => t.key === first)) { try { first = localStorage.getItem(TAB_KEY); } catch (e) {} }
  if (!TOOLS.some((t) => t.key === first)) first = TOOLS[0].key;
  show(first);
  if (!SOLO) serveDxPlan(dx);
  if (window.TKSuggest && !SOLO) window.TKSuggest.init(client); // "Which tool?" pop-up (suggest.js): reads the chart and lists the tabs that fit
}

// ---- Tool menus: a few pinned tools, then pull-down menus by topic (desktop). The phone keeps one scrolling row.
// Every tool also has a (hidden) plain button in #tabs, so search results and links like #tabs button[data-k="…"] keep working.
window.TK_TOOLS = TOOLS; // read by js/my-pearls-ui.js (tool picker + jump) from the tab frames
const PINNED = ["today", "plist", "round"];
const NO_MENU = ["dxplan"]; // no menu-bar entry: opened from the "Dx Plan" button on Today's note (search and #dxplan still reach the tab)
const GROUPS = [
  { name: "Chart", keys: ["labs", "crit", "notes", "exam", "watch", "ai", "incidental", "calc", "quiz", "mypearls"] },
  { name: "Heart & lung", keys: ["ecg", "acls", "acs", "chf", "as", "echo", "af", "ild", "pleural", "copd"] },
  { name: "Kidney", keys: ["aki", "lytes", "hypona", "acidbase", "ktx"] },
  { name: "Neuro", keys: ["neuro", "stroke", "seizure", "dementia", "pd", "ae", "cryo"] },
  { name: "GI & endo", keys: ["liver", "sbo", "ibd", "dm", "adrenal", "edr"] },
  { name: "Infection", keys: ["abx", "abxmap", "hahabx", "inf", "covid", "fever", "fuo", "asplenia"] },
  { name: "Onc & heme", keys: ["onc", "tox", "bsab", "pc", "rbc", "smear", "g6pd", "sero"] },
  { name: "Safety", keys: ["det", "ddi", "supp", "deprx", "meds", "opioid", "withdrawal", "pain", "risk", "wound", "cw", "dx"] },
  { name: "Admit & discharge", keys: ["bedflow", "ed", "hah", "hip", "consult", "mobility", "discharge", "transition", "dcclinic", "handouts", "forms"] }];
const short = (label) => label.replace(/\s*\(.*?\)\s*/g, " ").trim();
// Picking Dx Plan (search) opens its own half-width window and leaves the current tab showing (not on the iPhone pocket app, which has no windows).
function pick(key) {
  if (key === "dxplan" && !POCKET && window.DxPop) window.DxPop.open({ base: "" });
  else show(key);
}
// ---- Dx Plan "Toolkit Tab" (js/dx-plan-module-tab.js): switch this window to a tool, or open one clinical menu, without reloading anything.
function showDomain(slug) {
  const b = Array.from(document.querySelectorAll("#tabs .gbtn")).find((x) => x.firstChild.textContent.trim().toLowerCase().replace(/[^a-z]+/g, "-") === slug);
  if (!b) return false;
  if (b.getAttribute("aria-expanded") !== "true") b.click();
  return true;
}
function serveDxPlan(dx) {
  window.tkShowTool = (tool, menu) => {
    if (!tool) return showDomain(menu);
    if (!TOOLS.some((t) => t.key === tool)) return false;
    show(tool); return true;
  };
  if (dx && !dx.tool) setTimeout(() => showDomain(dx.menu), 400);
  // windows the Dx Plan opened itself (one per tool) do not answer: they are not the main toolkit window
  if (!window.BroadcastChannel || POCKET || /^toolkitTabWin/.test(window.name)) return;
  const ch = new BroadcastChannel("tk-toolkit-tab"), id = Math.random().toString(36).slice(2);
  const here = () => ch.postMessage({ t: "here", id });
  ch.onmessage = (e) => {
    const m = e.data || {};
    if (m.t === "ping") here();
    else if (m.t === "show" && m.to === id) ch.postMessage({ t: "done", req: m.req, ok: window.tkShowTool(String(m.tool || ""), String(m.domain || "")) });
  };
  window.addEventListener("pagehide", () => ch.postMessage({ t: "bye", id }));
  window.addEventListener("pageshow", here);
  here();
}
// ---- Companion window: a tool picked from a clinical menu opens beside the notebook, in one named window that is reused.
const POPOUT_GROUPS = ["Heart & lung", "Kidney", "Neuro", "GI & endo", "Infection", "Onc & heme", "Safety"];
const POPOUT_NAME = "hospitalist_tool_window", POPOUT_FEATURES = "width=900,height=950,resizable=yes,scrollbars=yes";
const toolUrl = (key) => "index.html?solo=" + encodeURIComponent(key) + "&complete=1"; // complete=1: or fhirclient takes a pop-up for its login window and closes it
// The sign-in and imported patients live in sessionStorage, which a reused window does not get again, so copy them across on every click.
function copyContext(w) {
  const read = (st) => { try { return (JSON.parse(st.getItem(JSON.parse(st.getItem("SMART_KEY")))) || {}).tokenResponse.patient || ""; } catch (e) { return ""; } };
  const mine = read(sessionStorage), theirs = read(w.sessionStorage);
  let cur = ""; try { cur = (JSON.parse(localStorage.getItem("rounding-notebook-v1")) || {}).cur || ""; } catch (e) {}
  // the window already follows the open notebook patient (chosen there with "Use notebook labs"): leave it on that patient
  if (cur && theirs === "pdfpt-nb-" + cur && !/^pdfpt-/.test(mine)) return theirs;
  w.sessionStorage.clear();
  for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i); w.sessionStorage.setItem(k, sessionStorage.getItem(k)); }
  return mine;
}
function openToolWindow(key) {
  const w = window.open("", POPOUT_NAME, POPOUT_FEATURES);
  if (!w) { shellToast("Pop-up blocked \u2014 allow pop-ups for this site, or Ctrl+click the tool to open it in a tab"); return; }
  if (window.__tkTab !== "round" && TOOLS.some((t) => t.key === "round")) show("round"); // the main window stays on the notebook
  let patient = "", same = false;
  try { const before = w.__tkPatient; patient = copyContext(w); same = w.__tkTab === key && !!before && before === patient && typeof w.show === "function"; } catch (e) {}
  try {
    if (same) w.show(key); // same tool, same patient: keep what was typed there (show() still picks up new notebook labs)
    else w.location.replace(new URL(toolUrl(key), location.href).href);
  } catch (e) { window.open(toolUrl(key), POPOUT_NAME, POPOUT_FEATURES); }
  w.focus();
}
// In the companion window, follow the notebook when another patient is opened there (never on a plain note edit, which would reload a form being filled in).
if (SOLO) {
  let last = null; const cur = () => { try { return (JSON.parse(localStorage.getItem("rounding-notebook-v1")) || {}).cur || ""; } catch (e) { return ""; } };
  last = cur();
  window.addEventListener("storage", (e) => {
    if (e.key !== "rounding-notebook-v1" || cur() === last) return;
    last = cur(); if (window.TKSyncNotebook && window.__tkTab) window.TKSyncNotebook(window.__tkTab);
  });
}
function buildNav() {
  const nav = $("tabs"), have = new Set(TOOLS.map((t) => t.key)), lab = (k) => (TOOLS.find((t) => t.key === k) || {}).label || k;
  const flat = TOOLS.map((t) => `<button data-k="${t.key}">${esc(t.label)}</button>`).join("");
  if (POCKET) { nav.innerHTML = flat; nav.querySelectorAll("button[data-k]").forEach((b) => (b.onclick = () => pick(b.dataset.k))); return; }
  const used = new Set(PINNED.concat(NO_MENU, GROUPS.flatMap((g) => g.keys)));
  const groups = GROUPS.map((g) => ({ name: g.name, keys: g.keys.filter((k) => have.has(k)) })).concat([{ name: "More", keys: TOOLS.map((t) => t.key).filter((k) => !used.has(k)) }]).filter((g) => g.keys.length);
  nav.classList.add("menus-on");
  const PIN_LABEL = { today: "Today", plist: "Patient list" };
  nav.innerHTML = `<span class="menus">${PINNED.filter((k) => have.has(k)).map((k) => `<button data-k="${k}" title="${esc(lab(k))}">${esc(PIN_LABEL[k] || lab(k))}</button>`).join("")}` +
    groups.map((g, i) => `<button class="gbtn" data-g="${i}" aria-haspopup="menu" aria-expanded="false">${esc(g.name)} <span class="caret">▾</span><span class="gcur"></span></button>`).join("") +
    `</span><span class="flat">${flat}</span>`;
  nav.querySelectorAll("button[data-k]").forEach((b) => (b.onclick = () => pick(b.dataset.k)));
  let menu = document.getElementById("gmenu");
  if (!menu) { menu = document.createElement("div"); menu.id = "gmenu"; menu.setAttribute("role", "menu"); menu.hidden = true; document.body.appendChild(menu); }
  let openBtn = null;
  const close = () => { menu.hidden = true; if (openBtn) { openBtn.setAttribute("aria-expanded", "false"); openBtn.classList.remove("open"); } openBtn = null; };
  const open = (btn) => {
    if (openBtn === btn) { close(); return; }
    close(); const g = groups[+btn.dataset.g]; openBtn = btn; btn.setAttribute("aria-expanded", "true"); btn.classList.add("open");
    const pop = POPOUT_GROUPS.includes(g.name); // clinical tools are real links, so middle-click / Ctrl+click still open a tab
    menu.innerHTML = g.keys.map((k) => { const at = `role="menuitem" data-k="${k}" class="${k === window.__tkTab ? "on" : ""}"`;
      return pop ? `<a ${at} href="${esc(toolUrl(k))}" target="_blank" rel="opener">${esc(lab(k))}</a>` : `<button ${at}>${esc(lab(k))}</button>`; }).join("");
    menu.querySelectorAll("button").forEach((b) => (b.onclick = () => { close(); pick(b.dataset.k); }));
    menu.querySelectorAll("a").forEach((a) => {
      a.onclick = (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) { setTimeout(close, 0); return; } e.preventDefault(); close(); openToolWindow(a.dataset.k); };
      a.onauxclick = () => setTimeout(close, 0);
    });
    const r = btn.getBoundingClientRect(); menu.hidden = false;
    menu.style.top = Math.round(r.bottom + 2) + "px"; menu.style.left = Math.round(Math.min(r.left, window.innerWidth - menu.offsetWidth - 8)) + "px";
    (menu.querySelector(".on") || menu.querySelector("[role=menuitem]")).focus();
  };
  nav.querySelectorAll(".gbtn").forEach((b) => { b.onclick = (e) => { e.stopPropagation(); open(b); }; b.onkeydown = (e) => { if (e.key === "ArrowDown") { e.preventDefault(); if (openBtn !== b) open(b); } }; });
  menu.onkeydown = (e) => {
    const items = Array.from(menu.querySelectorAll("[role=menuitem]")), i = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === "Escape") { const b = openBtn; close(); if (b) b.focus(); }
    else if (e.key === "Tab") close();
  };
  document.addEventListener("click", (e) => { if (!menu.hidden && !menu.contains(e.target)) close(); });
  window.addEventListener("resize", close); nav.addEventListener("scroll", close);
  window.addEventListener("blur", () => setTimeout(() => { if (document.activeElement && document.activeElement.tagName === "IFRAME") close(); }, 0)); // clicked into a tool
  window.__markMenus = (key) => nav.querySelectorAll(".gbtn").forEach((b) => {
    const g = groups[+b.dataset.g], on = g.keys.includes(key);
    b.classList.toggle("on", on); b.querySelector(".gcur").textContent = on ? " · " + short(lab(key)) : "";
  });
}

// ---- OpenEvidence fallback for the search box: only the typed text is copied (identifiers of the open patient are masked first); the page opened has no query in its address.
function askOpenEvidence(typed) {
  let q = String(typed || "").trim(), meta = { name: ($("patient") || {}).textContent || "" };
  if (window.HTOE) q = window.HTOE.scrubText(q, meta);
  const done = () => shellToast("Search text copied \u2014 press Ctrl+V in OpenEvidence");
  const fallback = () => { const a = document.createElement("textarea"); a.value = q; document.body.appendChild(a); a.select(); let k = false; try { k = document.execCommand("copy"); } catch (e) {} a.remove(); k ? done() : shellToast("Could not copy \u2014 type your question in OpenEvidence"); };
  try { navigator.clipboard.writeText(q).then(done, fallback); } catch (e) { fallback(); }
  window.open("https://www.openevidence.com/", "_blank", "noopener,noreferrer");
}
function shellToast(msg) {
  let t = document.getElementById("shelltoast");
  if (!t) { t = document.createElement("div"); t.id = "shelltoast"; t.setAttribute("role", "status"); t.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#1f2933;color:#fff;padding:9px 16px;border-radius:8px;font-size:14px;z-index:90;box-shadow:0 6px 20px rgba(0,0,0,.3)"; document.body.appendChild(t); }
  t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => (t.hidden = true), 3500);
}

// ---- "+ Daily Note" (js/daily-note-btn.js inside each tool, shared/guideline-drawer.js in the notebook): a tool posts { type: "HT_APPEND_DAILY_NOTE", text, source }.
// The text is appended to the open Rounding-notebook patient's Today's note in localStorage (so it is there even if the notebook tab was never opened), the
// notebook frame (if loaded) is told to add it to its live note box without touching unsaved edits, and the text is copied to the clipboard when there is no patient to add it to.
const NB_KEY = "rounding-notebook-v1";
const joinNote = (cur, add) => { cur = String(cur || "").replace(/\s+$/, ""); return (cur ? cur + "\n\n" : "") + add + "\n"; };
function copyText(t) { try { return navigator.clipboard.writeText(t); } catch (e) { const a = document.createElement("textarea"); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand("copy"); } catch (x) {} a.remove(); return Promise.resolve(); } }
// from the companion window, the main window does the append (its open note box must be updated, not just the saved copy)
function appendForSender(d) {
  if (SOLO) try { const o = window.opener; if (o && !o.closed && typeof o.appendDailyNote === "function") { const st = o.appendDailyNote(JSON.parse(JSON.stringify(d))); if (st === "added" || st === "dup") shellToast(st === "added" ? "Added to Daily Note" : "Already in Daily Note"); return st; } } catch (e) {}
  return appendDailyNote(d);
}
function appendDailyNote(d) {
  const text = String(d.text || "").trim().slice(0, 6000); if (!text) return "empty";   // returns "added" | "dup" | "nopatient" | "error" | "empty" (a sender that passes reqId gets it back and handles the fallback itself)
  let S = null; try { S = JSON.parse(localStorage.getItem(NB_KEY) || "null"); } catch (e) {}
  const p = S && (S.patients || []).find((x) => x.id === S.cur);
  if (!p && d.reqId) return "nopatient";
  if (!p) { copyText(text).then(() => shellToast("No patient open in the Rounding notebook \u2014 copied to clipboard"), () => shellToast("No patient open in the Rounding notebook")); return "nopatient"; }
  p.noteDraft = p.noteDraft || { date: new Date().toISOString().slice(0, 10), text: "", course: "" };
  if (String(p.noteDraft.text || "").includes(text)) { shellToast("Already in Daily Note"); return "dup"; }
  const rp = d.replacePrefix ? String(d.replacePrefix).slice(0, 80) : "", lines = String(p.noteDraft.text || "").split("\n"), at = rp ? lines.findIndex((l) => l.trim().startsWith(rp)) : -1;   // a newer line from the same tool replaces its earlier one
  if (at >= 0) { lines[at] = text; p.noteDraft.text = lines.join("\n"); } else p.noteDraft.text = joinNote(p.noteDraft.text, text);
  try { localStorage.setItem(NB_KEY, JSON.stringify(S)); }
  catch (e) { copyText(text); shellToast("Could not save \u2014 copied to clipboard"); return "error"; }
  const f = document.querySelector('#frames iframe[data-k="round"]');   // live notebook: add to its note box (and its in-memory copy)
  if (f && f.contentWindow) { try { f.contentWindow.postMessage({ type: "HT_DAILY_NOTE_APPENDED", pid: p.id, text, replacePrefix: d.replacePrefix ? String(d.replacePrefix).slice(0, 80) : "" }, location.origin); } catch (e) {} }
  shellToast("Added to Daily Note"); return "added";
}
window.addEventListener("message", (e) => { if (e.origin === location.origin && e.data && e.data.type === "HT_APPEND_DAILY_NOTE") { const st = appendForSender(e.data); if (e.data.reqId && e.source) { try { e.source.postMessage({ type: "HT_DAILY_NOTE_RESULT", reqId: e.data.reqId, status: st }, e.origin); } catch (x) {} } } });

// ---- Admission + Daily Note bridge (js/tk-note-bridge.js): every clinical tab frame gets window.TKNoteBridge (getContext / applyToDailyNote / "tk-context-ready")
// and the "Insert Plan into Daily Note" bar, even a NEW module whose page has no <script> tag yet. Utility tabs (today, plist, notes, ai, forms ...) are skipped.
// ---- My Pearls (js/my-pearls.js + my-pearls-ui.js): every tab frame gets the collapsible personal-note banner for its own tool key (never the My Pearls tab itself)
function attachMyPearls(f, tool) {
  try {
    if (tool.key === "mypearls") return;
    const d = f.contentDocument, w = f.contentWindow; if (!d || !d.head || !w || w.TKMyPearlsUI) return;
    w.__tkToolKey = tool.key; w.__tkToolLabel = short(tool.label);
    const add = (src, next) => { const s = d.createElement("script"); s.src = new URL(src + "?v=" + TOOL_V, location.href).href; if (next) s.onload = next; d.head.appendChild(s); };
    add("js/assist-prefs.js", () => add("js/my-pearls.js", () => add("js/my-pearls-ui.js")));
  } catch (e) { /* cross-origin frame: leave it */ }
}
function attachNoteBridge(f, key) {
  try {
    if (window.TKNoteBridge && window.TKNoteBridge.isUtilityKey(key)) return;
    const d = f.contentDocument, w = f.contentWindow; if (!d || !d.head || !w || w.TKNoteBridge) return;
    const s = d.createElement("script"); s.src = new URL("js/tk-note-bridge.js?v=" + TOOL_V, location.href).href; d.head.appendChild(s);
  } catch (e) { /* cross-origin frame: leave it */ }
}

// ---- "🧭 Open: …" pills in the Rounding notebook (js/module-deep-links.js): { type: "HT_OPEN_MODULE_LINK", tool, tab, q, dk, action, arg, params }.
// `tool` is a tab key, or any word of a tab label ("oncology"); the tab opens, and the page activates `tab`, opens the section for `q`, scrolls it to the middle and highlights it for 2 s.
function openModuleLink(d) {
  const w = String(d.tool || "").toLowerCase();
  const t = TOOLS.find((x) => x.key === w) || TOOLS.find((x) => x.label.toLowerCase().indexOf(w) === 0) || TOOLS.find((x) => w && x.label.toLowerCase().indexOf(w) >= 0);
  if (!t) { shellToast("No toolkit tab matches \u201c" + String(d.tool || "") + "\u201d"); return; }
  const entry = { tool: t.key, tab: d.tab || "", anchor: d.q || "", dk: d.dk || "", action: d.action || "", arg: d.arg || "", params: d.params || null };
  if (window.HTUsage) window.HTUsage.logSearchPick("mdl:" + t.key + (d.tab ? "/" + d.tab : ""));
  const go = () => { if (window.HTDeepLink) window.HTDeepLink.jump(entry, d.q || ""); else show(t.key); };
  // Acid-base / Electrolytes: parse the notebook patient's labs, blood gas and note text (js/lab-handoff.js; FHIR first) and send them with the jump (URL query + postMessage + localStorage)
  if ((t.key === "acidbase" || t.key === "lytes") && window.TKLabParams) {
    Promise.resolve().then(() => window.TKLabParams(t.key, d.labText)).catch(() => null).then((pr) => {
      if (pr) { entry.params = Object.assign({}, entry.params || {}, pr); try { window.TKLabHandoff.stage(t.key, pr); } catch (e) {} }
      go();
    });
    return;
  }
  go();
}
window.addEventListener("message", (e) => { if (e.origin === location.origin && e.data && e.data.type === "HT_OPEN_MODULE_LINK") openModuleLink(e.data); });
// "← Rounding Notebook" pill / Alt+B / Esc inside a tool (js/return-pill.js): switch to the Rounding tab and tell it to restore its patient + scroll
window.addEventListener("message", (e) => {
  if (e.origin !== location.origin || !e.data || e.data.type !== "HT_GO_NOTEBOOK") return;
  show("round");
  const f = document.querySelector('#frames iframe[data-k="round"]');
  const tell = () => { try { f.contentWindow.postMessage({ type: "HT_NB_RESTORE" }, location.origin); } catch (x) {} };
  if (f) { tell(); setTimeout(tell, 120); }
});

// ---- Find a tool: type to filter the tabs. Matches the tab name and clinical words (e.g. "sodium" finds Hyponatremia).
// Enter opens the first match, Esc clears. Press "/" anywhere in the header to jump to the box.
/* Context-aware search: while the Rounding notebook is the visible tab and a patient is open there (not the list view), picking a tool in the search / palette opens it WITH that
   patient's labs, meds and notes (TKOpenForNotebook, the same hand-off as the notebook's old "Find a tool for this patient" box); anywhere else the search works as before. */
function nbContextOpen(entry) {
  if (window.__tkTab !== "round" || !entry || !entry.tool || OWN_PATIENTS.includes(entry.tool) || typeof window.TKOpenForNotebook !== "function") return false;
  let S = null; try { S = JSON.parse(localStorage.getItem("rounding-notebook-v1") || "null"); } catch (e) {}
  const p = S && !S.view && (S.patients || []).find((x) => x.id === S.cur); if (!p) return false;
  let msg = ""; try { msg = window.TKOpenForNotebook(JSON.parse(JSON.stringify(p)), entry.tool); } catch (e) { msg = e.message; }
  if (msg) shellToast(msg);
  return !msg;
}
function setupSearch() {
  const box = $("toolsearch"), none = $("nomatch");
  box.hidden = false;
  const norm = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9]+/g, " ");
  const hay = Object.fromEntries(TOOLS.map((t) => [t.key, " " + norm(t.label + " " + (t.tags || "")) + " "]));
  const matches = () => {
    const words = norm(box.value).split(" ").filter(Boolean);
    return TOOLS.filter((t) => words.every((w) => hay[t.key].includes(" " + w))).map((t) => t.key);
  };
  const filter = () => {
    const keys = box.value.trim() ? matches() : TOOLS.map((t) => t.key);
    $("tabs").classList.toggle("searching", !!box.value.trim()); // menus give way to a flat list of matches while typing
    document.querySelectorAll("#tabs .flat button[data-k], #tabs.searching button[data-k], #tabs:not(.menus-on) button[data-k]").forEach((b) => (b.hidden = !keys.includes(b.dataset.k)));
    none.hidden = keys.length > 0;
    return keys;
  };
  // ---- Typeahead dropdown (js/search-index.js + js/deeplink.js): every tab, template, guideline, calculator, form and Oncology / COPD
  // section. ArrowUp / ArrowDown / Enter / Esc; choosing a result opens the tab and scrolls to the exact card (HTDeepLink.jump).
  const dd = document.createElement("div");
  dd.id = "htdrop"; dd.hidden = true; dd.setAttribute("role", "listbox"); dd.setAttribute("aria-label", "Search results");
  document.body.appendChild(dd);
  const st = document.createElement("style");
  st.textContent = `#htdrop { position:fixed; z-index:60; background:#fff; color:#1f2933; border:1px solid #dde3ea; border-radius:8px; box-shadow:0 10px 28px rgba(0,0,0,.2); max-height:min(70vh,520px); overflow-y:auto; padding:4px; }
    #htdrop[hidden] { display:none; }
    #htdrop .htrow { display:flex; align-items:center; gap:10px; padding:7px 10px; border-radius:6px; cursor:pointer; }
    #htdrop .htrow.on { background:#e3effb; }
    #htdrop .htmain { flex:1; min-width:0; display:flex; flex-direction:column; }
    #htdrop .httitle { font-size:14px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    #htdrop .htsnip { font-size:12px; color:#6b7785; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    #htdrop .htpill { flex:none; font-size:11px; font-weight:600; color:#0b3d6b; background:#dbe9f8; border-radius:10px; padding:2px 8px; white-space:nowrap; max-width:46%; overflow:hidden; text-overflow:ellipsis; }
    #htdrop mark { background:#ffe58a; color:inherit; border-radius:2px; padding:0 1px; }
    #htdrop .htoe { border-top:1px solid #dde3ea; margin-top:3px; }
    #htdrop .htnone { padding:10px; font-size:13px; color:#6b7785; }`;
  document.head.appendChild(st);
  box.setAttribute("role", "combobox"); box.setAttribute("aria-controls", "htdrop"); box.setAttribute("aria-expanded", "false"); box.setAttribute("aria-autocomplete", "list");
  const index = () => (window.HTSearchIndex ? window.HTSearchIndex.get({ tools: TOOLS, groups: GROUPS, pinned: PINNED, templates: window.DIAGNOSIS_TEMPLATES, onc: window.OncContent, guidelines: window.GUIDELINES, forms: window.FORMS }) : []);
  const rx = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const mark = (t, ws) => (!ws.length ? esc(t) : String(t).split(new RegExp("(" + ws.map(rx).join("|") + ")", "ig")).map((x, i) => (i % 2 ? "<mark>" + esc(x) + "</mark>" : esc(x))).join(""));
  let res = [], sel = 0, zeroTimer = null;
  const isOpen = () => !dd.hidden;
  const close = () => { dd.hidden = true; box.setAttribute("aria-expanded", "false"); box.removeAttribute("aria-activedescendant"); };
  const mark1 = (i, scroll) => {
    sel = i;
    dd.querySelectorAll(".htrow").forEach((r) => { const on = +r.dataset.i === i; r.classList.toggle("on", on); r.setAttribute("aria-selected", on); if (on) { box.setAttribute("aria-activedescendant", r.id); if (scroll) r.scrollIntoView({ block: "nearest" }); } });
  };
  const place = () => {
    const r = box.getBoundingClientRect(), w = Math.min(540, window.innerWidth - 16);
    dd.style.width = Math.max(w, Math.min(r.width, window.innerWidth - 16)) + "px";
    dd.style.left = Math.max(8, Math.min(r.left, window.innerWidth - dd.offsetWidth - 8)) + "px"; dd.style.top = r.bottom + 4 + "px";
  };
  const draw = () => {
    const q = box.value.trim(); if (!q) { close(); return; }
    const ws = norm(q).split(" ").filter(Boolean);
    res = window.HTSearchIndex ? window.HTSearchIndex.search(index(), q, 12, window.HTUsage ? window.HTUsage.boostEntry : null) : [];
    const real = res.length;
    res = res.concat([{ oe: true, query: q }]);   // always last: ask OpenEvidence instead
    clearTimeout(zeroTimer); if (!real && window.HTUsage) zeroTimer = setTimeout(() => window.HTUsage.logZero(q, $("patient").textContent), 1200); // a term that found nothing locally (kept only if it looks like a clinical term)
    dd.innerHTML = (real ? "" : `<div class="htnone">No match in the toolkit for “${esc(q)}”</div>`) + res.map((r, i) => r.oe
      ? `<div class="htrow htoe" role="option" id="htopt${i}" data-i="${i}"><span class="htmain"><span class="httitle">Search OpenEvidence for “${esc(q.length > 60 ? q.slice(0, 60) + "…" : q)}” ↗</span><span class="htsnip">Copies your search text and opens OpenEvidence (nothing else is sent)</span></span><span class="htpill">OpenEvidence</span></div>`
      : `<div class="htrow" role="option" id="htopt${i}" data-i="${i}"><span class="htmain"><span class="httitle">${mark(r.entry.title, ws)}</span>${r.snippet ? `<span class="htsnip">${mark(r.snippet, ws)}</span>` : ""}</span><span class="htpill">${esc(r.entry.pill)}</span></div>`).join("");
    dd.hidden = false; box.setAttribute("aria-expanded", "true"); place(); mark1(0, false);
  };
  const choose = (i) => {
    const r = res[i]; if (!r) return;
    const typed = box.value.trim(); box.value = ""; filter(); close(); box.blur();
    if (r.oe) { if (window.HTUsage && !res.some((x) => !x.oe)) window.HTUsage.logZero(typed, $("patient").textContent); askOpenEvidence(typed); return; }
    if (window.HTUsage) window.HTUsage.logSearchPick(r.entry.id);
    nbContextOpen(r.entry);
    if (window.HTDeepLink) window.HTDeepLink.jump(r.entry, typed); else show(r.entry.tool);
  };
  dd.onmousedown = (e) => { const row = e.target.closest(".htrow"); if (row) { e.preventDefault(); choose(+row.dataset.i); } };
  dd.onmousemove = (e) => { const row = e.target.closest(".htrow"); if (row && +row.dataset.i !== sel) mark1(+row.dataset.i, false); };
  box.oninput = () => { filter(); draw(); };
  box.onfocus = () => { if (box.value.trim()) draw(); };
  box.onblur = () => setTimeout(close, 120);
  window.addEventListener("resize", () => { if (isOpen()) place(); });
  box.onkeydown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!isOpen()) { draw(); if (!isOpen()) return; e.preventDefault(); return; }
      e.preventDefault(); if (res.length) mark1((sel + (e.key === "ArrowDown" ? 1 : res.length - 1)) % res.length, true);
    } else if (e.key === "Enter") {
      if (isOpen() && res.length) { e.preventDefault(); choose(sel); return; }   // (the last row is always "Search OpenEvidence")
      const k = filter()[0]; if (k) { show(k); box.blur(); }
    } else if (e.key === "Escape") {
      if (isOpen()) { close(); return; }   // first Esc closes the list, a second clears the box
      box.value = ""; filter(); box.blur();
    } else if (e.key === "Tab") close();
  };
  if (window.HTPalette) window.HTPalette.init({   // Ctrl+K / Cmd+K palette and Alt+1..9 views (js/palette.js); keys inside tool frames arrive by postMessage (js/keys-relay.js)
    getIndex: index,
    search: (ix, q, n) => (window.HTSearchIndex ? window.HTSearchIndex.search(ix, q, n, window.HTUsage ? window.HTUsage.boostEntry : null) : []),
    jump: (entry, typed) => { if (window.HTUsage && entry.id && !/^key:/.test(entry.id)) window.HTUsage.logSearchPick(entry.id); nbContextOpen(entry); if (window.HTDeepLink) window.HTDeepLink.jump(entry, typed); else show(entry.tool); },
    openEvidence: (q) => askOpenEvidence(q)
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== box && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName)) { e.preventDefault(); box.focus(); box.select(); }
  });
}

// Open a tab at one section: showAt("chf", "handout-card", "dc") opens CHF, its "dc" sub-tab, and scrolls to #handout-card.
window.showAt = function (key, id, sub) {
  show(key);
  const f = document.querySelector(`#frames iframe[data-k="${key}"]`);
  const go = () => { try {
      const w = f.contentWindow, d = f.contentDocument, el = d && d.getElementById(id); if (!el) return false;
      if (sub && w.SubTabs && w.SubTabs.show) w.SubTabs.show(sub);
      if (el.tagName === "DETAILS") el.open = true;
      el.scrollIntoView({ behavior: "smooth", block: "start" }); return true; } catch (e) { return false; } };
  if (go()) return;
  let n = 0; const t = setInterval(() => { if (go() || ++n > 60) { clearInterval(t); setTimeout(go, 1200); } }, 250); // first visit: wait for the tab to load, then once more after the chart fills in
};
// Tabs that keep their own list of patients (Rounding notebook, Patient list): the Cerner/test patient in the header does not apply, so hide it there
const OWN_PATIENTS = ["round", "plist"];
// Rounding notebook's open patient, read straight from its saved list (for Consult in test mode before the notebook tab is opened)
function notebookConsultPt() {
  let S = null; try { S = JSON.parse(localStorage.getItem("rounding-notebook-v1") || "null"); } catch (e) {}
  const p = S && (S.patients || []).find((x) => x.id === S.cur); if (!p) return null;
  let n = String(p.name || "").trim(); if (/,/.test(n)) n = n.split(",").map((x) => x.trim()).filter(Boolean).reverse().join(" ");
  const act = ((p.admission && p.admission.problems) || []).filter((x) => x.text && x.status !== "Resolved").map((x) => x.text);
  let hx = (p.admission && p.admission.oneLiner) || p.reason || ""; hx = hx.replace(/^This is an? /i, "").replace(/^\d+[- ]?(year|yr|y)[- ]?old\s+(male|female|man|woman|M|F)\b[,]?\s*(with\s+)?(an?\s+)?/i, "").replace(/\s+/g, " ").trim();
  hx = hx.charAt(0).toUpperCase() + hx.slice(1); const w = hx.split(" "); if (w.length > 28) hx = w.slice(0, 28).join(" ") + "…";
  return { key: p.id, name: n, age: p.age || "", sex: /^f/i.test(p.sex || "") ? "female" : /^m/i.test(p.sex || "") ? "male" : "", mrn: p.mrn || "", problem: act[0] || String(p.reason || "").slice(0, 60), hx, problems: act };
}
function show(key, jump) {
  // companion window asked for the notebook (a tool's "back to notebook" pill): go to the main window, do not load a second notebook
  if (SOLO && key === "round" && window.opener && !window.opener.closed) { try { window.opener.focus(); } catch (e) {} shellToast("The Rounding notebook is in your main window"); return; }
  document.body.classList.toggle("own-pts", OWN_PATIENTS.includes(key));
  const tool = TOOLS.find((t) => t.key === key);
  window.__tkTab = key;
  if (window.HTUsage) window.HTUsage.logTool(key); // zero-PHI usage count (tool key only)
  let f = document.querySelector(`#frames iframe[data-k="${key}"]`);
  if (!f) { // first visit: load the tool
    f = document.createElement("iframe");
    f.dataset.k = key;
    f.title = tool.label;
    f.onload = () => { if (!tool.keepHeader) tidy(f); if (POCKET) pocketFit(f); if (window.HTDeepLink) window.HTDeepLink.attach(f); attachNoteBridge(f, tool.key); attachMyPearls(f, tool); }; // attach: put the deep-link receiver into the tool page
    // "complete=1" tells the fhirclient library inside the tool that sign-in is already finished.
    // Without it, a tool running inside a frame waits for a pop-up/frame sign-in that never comes.
    f.src = tool.path + "?complete=1" + (POCKET ? "&pocket=1" : "") + "&v=" + TOOL_V + (jump && window.HTDeepLink ? window.HTDeepLink.query(jump) : ""); // v forces a fresh copy of each tool page after an update; the jump (tab, q, action, ...) rides on the address
    if (jump && window.HTDeepLink) f.__htPending = jump; // also sent with postMessage once the page has loaded
    $("frames").appendChild(f);
  }
  document.querySelectorAll("#frames iframe").forEach((x) => x.classList.toggle("on", x === f));
  if (SOLO) { window.__tkPatient = (window.TK && window.TK.patientId) || ""; document.title = tool.label + " \u2014 Hospitalist Toolkit"; }
  if (jump && window.HTDeepLink && f.__htReady !== undefined) window.HTDeepLink.deliver(f, jump); // tab already loaded: message it now
  document.querySelectorAll("#tabs button[data-k]").forEach((b) => b.classList.toggle("on", b.dataset.k === key));
  if (window.__markMenus) window.__markMenus(key);
  if (POCKET) { const b = document.querySelector(`#tabs button[data-k="${key}"]`); if (b) b.scrollIntoView({ inline: "center", block: "nearest" }); }
  history.replaceState(null, "", "#" + key);
  try { localStorage.setItem(TAB_KEY, key); } catch (e) {}
  // chart tabs follow the patient open in the Rounding notebook (notebook-open.js): test/pocket mode switches, a Cerner launch offers
  if (window.TKSyncNotebook) try { window.TKSyncNotebook(key); } catch (e) { console.warn("notebook sync", e); }
}

// Each tool has its own blue title bar with the patient's name; the toolkit header already shows it.
function tidy(frame) {
  try {
    const d = frame.contentDocument;
    const s = d.createElement("style");
    s.textContent = "body > header { display:none !important; } main { margin-top:12px !important; }";
    d.head.appendChild(s);
  } catch (e) { /* not same-site - leave it */ }
}

// ---- PDF-only patients (Import PDF > "Open as a separate patient") ----
// Switch every tab to another patient: rewrite the patient in the saved sign-in record and reload. Leaving a Cerner patient for a
// PDF-only one remembers the Cerner patient so the header can offer a way back. pdf-overlay.js answers all requests for pdfpt- IDs locally.
function switchPatient(id, encounter) {
  const key = JSON.parse(sessionStorage.getItem("SMART_KEY")), saved = JSON.parse(sessionStorage.getItem(key));
  saved.tokenResponse = saved.tokenResponse || {};
  const cur = saved.tokenResponse.patient;
  if (cur && !/^pdfpt-/.test(cur) && /^pdfpt-/.test(id)) sessionStorage.setItem("pdfpt-return", JSON.stringify({ patient: cur, encounter: saved.tokenResponse.encounter || null, label: $("patient").textContent }));
  saved.tokenResponse.patient = id;
  if (encounter) saved.tokenResponse.encounter = encounter; else delete saved.tokenResponse.encounter;
  sessionStorage.setItem(key, JSON.stringify(saved));
  location.hash = ""; location.reload();
}
function backToCerner() {
  let r = null; try { r = JSON.parse(sessionStorage.getItem("pdfpt-return") || "null"); } catch (e) {}
  if (r && r.patient) switchPatient(r.patient, r.encounter);
}
function pdfPatientChip() {
  let r = null; try { r = JSON.parse(sessionStorage.getItem("pdfpt-return") || "null"); } catch (e) {}
  const el = $("patient");
  const nb = /^pdfpt-nb-/.test((window.TK && window.TK.patientId) || "");
  el.innerHTML = (nb ? `<span style="background:#e3effb;color:#0b3d6b;border-radius:10px;padding:1px 8px;font-weight:700;margin-right:6px">📓 Rounding notebook patient</span>`
    : `<span style="background:#fde8e8;color:#7a1b1b;border-radius:10px;padding:1px 8px;font-weight:700;margin-right:6px">PDF-only patient</span>`) + esc(el.textContent) +
    (r && r.patient ? ` <button id="tocerner" style="margin-left:8px;background:#fff;color:#0b6bcb;border:0;border-radius:6px;padding:3px 9px;font-size:12px;cursor:pointer" title="${esc(r.label || "")}">Back to Cerner patient</button>` : "");
  const b = document.getElementById("tocerner"); if (b) b.onclick = backToCerner;
}

// Pocket mode: the tabs were laid out for a PowerChart window, so squeeze each one to the phone's width.
function pocketFit(frame) {
  let d; try { d = frame.contentDocument; } catch (e) { return; }
  if (!d || !d.head) return;
  const s = d.createElement("style");
  s.textContent = `html, body { max-width:100vw; overflow-x:hidden; -webkit-text-size-adjust:100%; }
    body { padding-bottom:calc(env(safe-area-inset-bottom) + 70px) !important; }
    main, .wrap, .container { margin-left:0 !important; margin-right:0 !important; padding-left:8px !important; padding-right:8px !important; max-width:100% !important; }
    * { min-width:0 !important; }
    div, section, article, aside, details, fieldset, form, label, p, ul, ol, pre, img, svg, canvas, iframe { max-width:100%; }
    pre, code { white-space:pre-wrap; word-break:break-word; }
    table { display:block; overflow-x:auto; max-width:100%; }
    input, select, textarea { max-width:100%; font-size:16px; }`;
  d.head.appendChild(s);
  const fix = () => {
    d.querySelectorAll("body *").forEach((el) => {
      const cs = d.defaultView.getComputedStyle(el);
      if (cs.display.includes("flex") && cs.flexWrap === "nowrap" && cs.flexDirection.startsWith("row") && el.scrollWidth > el.clientWidth + 2) el.style.flexWrap = "wrap";
      if (cs.display.includes("grid") && el.scrollWidth > el.clientWidth + 2) el.style.gridTemplateColumns = "minmax(0,1fr)";
    });
  };
  fix(); setTimeout(fix, 800); setTimeout(fix, 2500);
  let t; new d.defaultView.MutationObserver(() => { clearTimeout(t); t = setTimeout(fix, 300); }).observe(d.body, { childList: true, subtree: true });
}

function pocketChip(nbName) {
  $("patient").innerHTML = `<span style="background:#e6f4ea;color:#14532d;border-radius:10px;padding:1px 8px;font-weight:700">Pocket · not connected to Cerner</span>` +
    (nbName ? ` <span style="background:#e3effb;color:#0b3d6b;border-radius:10px;padding:1px 8px;font-weight:700;margin:0 6px">📓 Rounding notebook patient</span>${esc(nbName)}` : "");
  const b = document.getElementById("pdfbar"); if (b) b.remove(); // no Import PDF on the phone (keeps patient documents off the device)
}

// ---- standalone launch: find the patient named in the link ----
async function resolveTarget(client, t) {
  if (t.patient) return { patient: t.patient };

  if (t.mrn) {
    const hits = (await client.request("Patient?identifier=" + encodeURIComponent(t.mrn), { flat: true }))
      .filter((r) => r.resourceType === "Patient");
    if (hits.length === 1) return { patient: hits[0].id };
    if (!hits.length) throw new Error(`No patient found with MRN ${t.mrn}.`);
    throw new Error(`${hits.length} patients matched MRN ${t.mrn} - open the patient from PowerChart instead.`);
  }

  if (t.fin) {
    const encs = (await client.request("Encounter?identifier=" + encodeURIComponent(t.fin), { flat: true }))
      .filter((r) => r.resourceType === "Encounter");
    if (encs.length !== 1) throw new Error(encs.length ? `${encs.length} visits matched FIN ${t.fin}.` : `No visit found with FIN ${t.fin}.`);
    const ref = (encs[0].subject && encs[0].subject.reference) || "";
    const id = ref.split("/").pop();
    if (!id) throw new Error(`The visit with FIN ${t.fin} has no patient attached.`);
    return { patient: id, encounter: encs[0].id };
  }
  throw new Error("The link doesn't say which patient to open.");
}

// Store the patient in the sign-in record the fhirclient library keeps for this browser tab.
// Every tab reads client.patient.id from that record, so they all open on this patient unchanged.
function setPatient(client, patientId, encounterId) {
  client.state.tokenResponse = client.state.tokenResponse || {};
  client.state.tokenResponse.patient = patientId;
  if (encounterId) client.state.tokenResponse.encounter = encounterId;
  const key = JSON.parse(sessionStorage.getItem("SMART_KEY"));
  const saved = JSON.parse(sessionStorage.getItem(key));
  saved.tokenResponse = saved.tokenResponse || {};
  saved.tokenResponse.patient = patientId;
  if (encounterId) saved.tokenResponse.encounter = encounterId;
  sessionStorage.setItem(key, JSON.stringify(saved));
}

function describe(p) {
  const n = (p.name && (p.name.find((x) => x.use === "official") || p.name[0])) || {};
  const name = [(n.given || []).join(" "), n.family].filter(Boolean).join(" ") || "Unknown";
  const dob = p.birthDate ? new Date(p.birthDate) : null, now = new Date();
  let age = dob ? now.getFullYear() - dob.getFullYear() : null;
  if (dob && now < new Date(now.getFullYear(), dob.getMonth(), dob.getDate())) age--;
  if (!(n.given || n.family) && n.text) return `${n.text} · ${p.gender || ""}${p.birthDate ? " · DOB " + p.birthDate : ""}`;
  return `${name} · ${p.gender || ""}${age != null && !isNaN(age) ? " · " + age + " y" : ""} · DOB ${p.birthDate || "?"}`;
}
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* Screenshot paste into the open tab.
   Ctrl+V goes to whichever frame has keyboard focus. After clicking a toolkit tab, the header or the side menu, focus sits in the
   toolkit frame, not in the tab, so the tab's own paste reader (Rounding notebook labs, infection app, CHF labs, patient list …)
   never heard the paste and nothing happened. Here an image paste that lands in the toolkit frame is handed on to the open tab
   as the same paste, and focus moves into the tab so the next Ctrl+V goes straight there.
   Runs on window (after document listeners), so the Import PDF screen's own paste handling keeps priority. */
window.addEventListener("paste", (e) => {
  if (e.defaultPrevented) return;
  const pdf = document.getElementById("pdfdrop"); if (pdf && pdf.offsetParent) return; // Import screen is open: it reads the paste itself
  const cd = e.clipboardData; if (!cd) return;
  let files = Array.from(cd.items || []).filter((it) => it.kind === "file" && /^image\//.test(it.type)).map((it) => it.getAsFile()).filter(Boolean);
  if (!files.length) files = Array.from(cd.files || []).filter((f) => /^image\//.test(f.type));
  if (!files.length) return; // plain text paste: leave it alone
  const f = document.querySelector("#frames iframe.on"); if (!f) return;
  let w, d; try { w = f.contentWindow; d = f.contentDocument; } catch (err) { return; } if (!w || !d) return;
  e.preventDefault();
  try {
    const dt = new w.DataTransfer(); files.forEach((x) => dt.items.add(x));
    const ev = new w.ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
    (d.activeElement && d.activeElement !== d.documentElement ? d.activeElement : d.body || d).dispatchEvent(ev);
    try { f.focus(); w.focus(); } catch (err) {}
  } catch (err) { console.warn("Could not pass the screenshot to the tab:", err); }
});
