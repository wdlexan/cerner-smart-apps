/* New fever in a hospitalized patient: rules and note text. Classic script (no DOM): window.FeverRules + module.exports.
   Pure functions of the state object s (see app.js): s.n = numbers, s.c = checkbox values, s.o = order overrides, s.site = temperature site,
   s.meds = [{text, days, cls[]}] (chart medicines started in the last 21 days). Wording and thresholds come from the framework the user supplied
   (Haidar & Singh 2022; Subramanian 2020; Niven & Laupland 2016; Meier & Lee 2017; O'Grady SCCM/IDSA 2023; Nohra AAST 2024; Seymour 2026).
   Unverified decision support: it orders nothing. */
(function () {
  const FEVER_C = 38.3; // SCCM/IDSA 2023 threshold for a new fever evaluation

  const SITES = [
    { id: "", label: "Site not recorded" },
    { id: "central", label: "Central (pulmonary artery, bladder, esophageal)", ok: true },
    { id: "oral", label: "Oral", ok: true }, { id: "rectal", label: "Rectal", ok: true },
    { id: "axillary", label: "Axillary", ok: false }, { id: "tympanic", label: "Tympanic", ok: false }, { id: "temporal", label: "Temporal artery", ok: false }];
  function tempBadge(site, temp) {
    const x = SITES.find((t) => t.id === site);
    const val = temp != null && !isNaN(temp) ? temp.toFixed(1) + " deg C" : "";
    if (!x || !x.id) return { level: "warn", text: "Verify the temperature is reliable: prefer central, or oral/rectal over axillary or tympanic." + (val ? " (" + val + " recorded, site unknown)" : "") };
    if (x.ok) return { level: "ok", text: "Reliable site (" + x.label.split(" (")[0].toLowerCase() + ")" + (val ? ", " + val : "") + "." + (temp != null && temp >= FEVER_C ? " Meets the 38.3 deg C fever threshold." : temp != null ? " Below the 38.3 deg C threshold." : "") };
    return { level: "bad", text: "Axillary, tympanic and temporal readings are unreliable. Repeat with a central, oral or rectal temperature before starting a fever workup." + (val ? " (" + val + " " + x.id + ")" : "") };
  }

  /* ---------- history, device, exam and suspicion items ---------- */
  const DEVICES = [
    { id: "dev_cvc", label: "Central line / PICC / port / dialysis catheter" },
    { id: "dev_piv", label: "Peripheral IV(s)" },
    { id: "dev_foley", label: "Indwelling urinary (Foley) catheter" },
    { id: "dev_ng", label: "NG or nasotracheal tube" },
    { id: "dev_vent", label: "Mechanical ventilation (ETT / trach)" }];
  const HISTORY = [
    { id: "h_transf", label: "Blood product transfusion during or just before the fever" },
    { id: "h_diarrhea", label: "Diarrhea (3 or more unformed stools in 24 h)" },
    { id: "h_etoh", label: "Alcohol or benzodiazepine use, or recently stopped" },
    { id: "h_immuno", label: "Immunocompromised (transplant, chemo, biologics, long-term steroids)" },
    { id: "h_abx", label: "Recent or ongoing antibiotics" },
    { id: "h_admitInf", label: "Admitted with an infection (pneumonia, abscess, empyema, ...)" },
    { id: "h_tpn", label: "TPN, or prolonged broad-spectrum antibiotics" },
    { id: "h_neurosx", label: "Recent neurosurgery or external ventricular drain" },
    { id: "h_steroidstop", label: "Recent steroid withdrawal or refractory hypotension" },
    { id: "h_volume", label: "Volume depletion or recent surgery" },
    { id: "h_critical", label: "Critically ill, post nonbiliary surgery, or after hypotension" },
    { id: "h_newdrug", label: "New suspect drug in the past 1-3 weeks (beta-lactam, anticonvulsant, sulfonamide, heparin; auto from the chart list)" },
    { id: "h_serot", label: "New serotonergic, antipsychotic or dopamine-blocking drug (auto from the chart list)" },
    { id: "h_leuko", label: "Unexplained leukocytosis (WBC above 11; does not separate infection from noninfectious fever)" },
    { id: "h_brady", label: "Relative bradycardia for the temperature" },
    { id: "h_eos", label: "Eosinophilia" }];
  const EXAM = [
    { id: "e_lungs", label: "Lungs: crackles, new O2 requirement or increased work of breathing" },
    { id: "e_sputum", label: "Purulent sputum or new infiltrate on imaging" },
    { id: "e_urinary", label: "Dysuria, suprapubic pain or flank tenderness" },
    { id: "e_line", label: "Central line site: erythema, tenderness or purulence (many cases show nothing)" },
    { id: "e_pivphleb", label: "Peripheral IV site: erythema, cord or purulence" },
    { id: "e_wound", label: "Surgical wound: erythema, drainage or dehiscence" },
    { id: "e_pressure", label: "Sacrum or heel pressure injury" },
    { id: "e_calf", label: "Calf asymmetry or tenderness" },
    { id: "e_vteSys", label: "Tachycardia or hypoxia not otherwise explained" },
    { id: "e_joint", label: "Joint effusion or warmth" },
    { id: "e_ruq", label: "RUQ tenderness" },
    { id: "e_abd", label: "Abdominal pain, distension or peritonitis" },
    { id: "e_gi", label: "GI bleeding" },
    { id: "e_chest", label: "Chest pain, ECG change, recent MI or cardiac surgery" },
    { id: "e_rash", label: "Skin: new rash" },
    { id: "e_ams", label: "Mental status change, focal neurologic signs or seizure" },
    { id: "e_rigid", label: "Muscle rigidity" },
    { id: "e_clonus", label: "Clonus or hyperreflexia" },
    { id: "e_auto", label: "Autonomic instability (labile BP or HR, diaphoresis)" }];
  const SUSPECT = [
    { id: "w_unwell", label: "Looks unwell (rigors, tachypnea, altered): add lactate" },
    { id: "w_nosource", label: "No clear source, low-to-intermediate bacterial probability" },
    { id: "w_bacteremia", label: "Persistent bacteremia (positive cultures 72 h or more, or S. aureus)" }];
  const FLAGS = [
    { id: "f_hypo", label: "Hypotension (SBP below 90 or MAP below 65)" },
    { id: "f_lact", label: "Lactate above 2 mmol/L" },
    { id: "f_organ", label: "New organ dysfunction (AKI, hypoxemia, thrombocytopenia, encephalopathy, high bilirubin)" },
    { id: "f_neut", label: "Neutropenia (ANC below 0.5): separate neutropenic fever pathway" }];

  const DRUGFEVER = /cillin|\bcef|ceph|penem|aztreonam|phenytoin|carbamazepine|oxcarbazepine|phenobarbital|lamotrigine|valpro|sulfamethoxazole|bactrim|septra|sulfasalazine|heparin|enoxaparin|dalteparin|vancomycin|allopurinol|procainamide|quinidine|hydralazine|methyldopa|nitrofurantoin|minocycline/i;
  const SEROT = /sertraline|fluoxetine|paroxetine|citalopram|escitalopram|venlafaxine|duloxetine|trazodone|mirtazapine|linezolid|tramadol|meperidine|methylene blue|selegiline|haloperidol|olanzapine|quetiapine|risperidone|aripiprazole|chlorpromazine|metoclopramide|prochlorperazine|droperidol/i;
  function classify(text) { const c = []; if (DRUGFEVER.test(text)) c.push("fever"); if (SEROT.test(text)) c.push("serot"); return c; }

  /* chart medicines started in the last N days (needs a start date; orders with none are counted in .noDate) */
  function newMeds(f, now, days) {
    now = now || Date.now(); days = days || 21;
    const out = [], seen = {}; let noDate = 0;
    ((f && f.activeMeds) || []).forEach((m) => {
      if (m.t == null) { noDate++; return; }
      const d = Math.floor((now - m.t) / 864e5); if (d < 0 || d > days) return;
      const k = m.text.toLowerCase(); if (seen[k]) return; seen[k] = 1;
      out.push({ text: m.text, days: d, cls: classify(m.text) });
    });
    out.sort((a, b) => a.days - b.days);
    return { list: out, noDate };
  }

  /* ---------- effective values and clue set ---------- */
  const num = (v) => (v === "" || v == null || isNaN(+v) ? null : +v);
  function activeClues(s) {
    const c = Object.assign({}, s.c || {}), n = s.n || {};
    const pod = num(n.pod); c.postop3 = pod != null && pod >= 3; c.postopEarly = pod != null && pod <= 2;
    return c;
  }

  /* ---------- triage ---------- */
  function triage(s) {
    const c = s.c || {}, n = s.n || {}, temp = num(n.temp);
    const why = FLAGS.filter((f) => c[f.id]).map((f) => f.label.split(" (")[0].split(":")[0]);
    const sepsis = why.length > 0;
    const hyper = temp != null && temp >= 40 && !!(c.e_rigid || c.e_clonus || c.e_auto);
    const stewardship = !!c.f_stable && !sepsis && !hyper;
    const banners = [];
    if (hyper) banners.push({ cls: "critical", title: "EMERGENCY EVALUATION", text: "Immediately evaluate for NMS, serotonin syndrome, malignant hyperthermia, or severe alcohol/benzodiazepine withdrawal." });
    if (sepsis) banners.push({ cls: "urgent", title: "SEPSIS / ESCALATION", text: "Obtain 2 sets of blood cultures (1 peripheral + 1 from each line if line infection suspected) and start empiric antimicrobials + resuscitation immediately." + (c.f_neut ? " Neutropenic: follow the separate neutropenic fever pathway." : "") });
    if (stewardship) banners.push({ cls: "stewardship", title: "REASONABLE TO WITHHOLD ANTIBIOTICS", text: "Continue targeted diagnostic evaluation while withholding empiric antimicrobials." });
    else if (c.f_stable && (sepsis || hyper)) banners.push({ cls: "info", title: "Stewardship option on hold", text: "Withholding antibiotics is not offered while a red flag is active. Clear the red flags first." });
    return { sepsis, why, hyper, stewardship, neutropenic: !!c.f_neut, banners, pathway: sepsis ? "sepsis" : "stable" };
  }

  /* ---------- differential ---------- */
  const INF = [
    { id: "hap", name: "HAP / VAP / aspiration", clue: "New O2 requirement, sputum, infiltrate, or mechanical ventilation.", clues: ["e_lungs", "e_sputum", "dev_vent"] },
    { id: "cauti", name: "CAUTI / pyelonephritis", clue: "Main risk is an indwelling catheter.", warn: "Asymptomatic bacteriuria is common: interpret urine results with caution.", clues: ["dev_foley", "e_urinary"] },
    { id: "clabsi", name: "CLABSI / device bacteremia / endocarditis", clue: "Central lines, ports, dialysis catheters.", warn: "Inspect line site, though many cases have no local signs.", clues: ["dev_cvc", "e_line", "w_bacteremia"] },
    { id: "ssi", name: "Surgical site infection / deep abscess / anastomotic leak", clue: "Postoperative, typically more than 48-72 hours after surgery.", clues: ["postop3", "e_wound", "e_abd"] },
    { id: "cdiff", name: "C. difficile infection", clue: "Diarrhea (3 or more unformed stools / 24 h), recent antibiotics, or unexplained leukocytosis.", clues: ["h_diarrhea", "h_abx", "h_leuko"] },
    { id: "prog", name: "Progression / undertreatment of admitting infection", clue: "Consider undrained abscess, empyema, or an antibiotic spectrum that misses the organism.", clues: ["h_admitInf"] }];
  const INF_RARE = [
    { id: "r_thrombo", name: "Septic thrombophlebitis", clue: "Peripheral IV site.", clues: ["dev_piv", "e_pivphleb"] },
    { id: "r_sinus", name: "Sinusitis", clue: "NG or nasotracheal tubes.", clues: ["dev_ng"] },
    { id: "r_pressure", name: "Pressure injury or necrotizing soft tissue infection", clue: "Sacrum, heels.", clues: ["e_pressure"] },
    { id: "r_candida", name: "Candidemia", clue: "TPN, central lines, prolonged broad-spectrum antibiotics.", clues: ["h_tpn", "dev_cvc"] },
    { id: "r_sa", name: "Septic arthritis", clue: "Hot, swollen joint.", clues: ["e_joint"] },
    { id: "r_viral", name: "Nosocomial viral infection", clue: "Influenza, COVID-19; CMV or HSV reactivation if immunocompromised.", clues: ["h_immuno"] },
    { id: "r_mening", name: "Nosocomial meningitis", clue: "After neurosurgery.", clues: ["h_neurosx", "e_ams"] }];
  const NONINF = [
    { id: "vte", name: "VTE (DVT / PE)", clue: "Occurs despite prophylaxis; check tachycardia, hypoxia, asymmetric leg swelling.", clues: ["e_calf", "e_vteSys"] },
    { id: "drug", name: "Drug fever / DRESS", clue: "Beta-lactams, anticonvulsants (phenytoin), sulfonamides, heparin; relative bradycardia, rash, eosinophilia.", clues: ["h_newdrug", "h_brady", "e_rash", "h_eos"] },
    { id: "transf", name: "Transfusion reaction", clue: "During or shortly after blood products.", clues: ["h_transf"] },
    { id: "nms", name: "Withdrawal / NMS / serotonin syndrome / malignant hyperthermia", clue: "Temp above 40-41 deg C, rigidity, clonus, autonomic instability.", emergency: true, clues: ["h_etoh", "h_serot", "e_rigid", "e_clonus", "e_auto"] },
    { id: "endo", name: "Adrenal insufficiency / thyroid storm", clue: "Refractory hypotension or recent steroid withdrawal.", clues: ["h_steroidstop", "f_hypo"] },
    { id: "acalc", name: "Acalculous cholecystitis", clue: "Critically ill, post nonbiliary surgery, or post-hypotension.", clues: ["h_critical", "e_ruq"] },
    { id: "abd", name: "Pancreatitis, ischemic bowel, GI bleed, MI, or Dressler syndrome", clue: "Abdominal pain, GI bleeding, chest pain or ECG change.", clues: ["e_abd", "e_gi", "e_chest"] },
    { id: "neuro", name: "Intracranial hemorrhage, stroke, central fever, nonconvulsive status epilepticus", clue: "Especially in neurologic patients.", clues: ["e_ams", "h_neurosx"] },
    { id: "gout", name: "Gout / pseudogout flare", clue: "Often triggered by volume depletion or surgery.", clues: ["e_joint", "h_volume"] },
    { id: "excl", name: "Diagnoses of exclusion: early postoperative inflammatory fever (first 48 h), hematoma, malignancy", clue: "Only after the above are considered.", pearl: "Little evidence implicates atelectasis as a cause of fever.", clues: ["postopEarly"] }];
  const fit = (d, c) => d.clues.filter((k) => c[k]).length;
  function ddx(s) {
    const c = activeClues(s);
    const mk = (a) => a.map((d, i) => Object.assign({}, d, { fit: fit(d, c), order: i }));
    const inf = mk(INF), rare = mk(INF_RARE), non = mk(NONINF);
    const rank = (a) => a.filter((d) => d.fit > 0).sort((x, y) => y.fit - x.fit || x.order - y.order);
    return { inf, rare, non, rankInf: rank(inf.concat(rare)), rankNon: rank(non) };
  }

  /* ---------- workup builder ---------- */
  const ORDERS = [
    { id: "cbc", g: "Baseline (now)", text: "CBC with differential, BMP, LFTs", when: () => true },
    { id: "lactate", g: "Baseline (now)", text: "Lactate (if unwell)", when: (c) => !!(c.w_unwell || c.f_hypo || c.f_lact || c.f_organ || c.f_neut) },
    { id: "bc", g: "Baseline (now)", text: "2 sets of blood cultures: 1 peripheral + 1 from each line lumen if line infection suspected", when: () => true },
    { id: "cxr", g: "Symptom / device-directed (only when indicated)", text: "Respiratory signs: chest radiograph", when: (c) => !!(c.e_lungs || c.e_sputum || c.dev_vent) },
    { id: "sputum", g: "Symptom / device-directed (only when indicated)", text: "Respiratory signs: sputum culture", when: (c) => !!(c.e_lungs || c.e_sputum || c.dev_vent) },
    { id: "viral", g: "Symptom / device-directed (only when indicated)", text: "Respiratory signs: viral NAAT panel (+ SARS-CoV-2 PCR per community transmission)", when: (c) => !!(c.e_lungs || c.e_sputum) },
    { id: "urine", g: "Symptom / device-directed (only when indicated)", text: "Urinary symptoms or indwelling catheter: urinalysis + urine culture (collected from a freshly replaced catheter if possible)", when: (c) => !!(c.e_urinary || c.dev_foley) },
    { id: "cdiff", g: "Symptom / device-directed (only when indicated)", text: "Diarrhea (3 or more unformed stools in 24 h): C. difficile testing", when: (c) => !!c.h_diarrhea },
    { id: "pct", g: "Symptom / device-directed (only when indicated)", text: "Optional procalcitonin or CRP to supplement clinical assessment (low-to-intermediate bacterial probability, no clear source)", warn: "Do NOT use to rule out infection when pretest probability is high.", when: (c) => !!c.w_nosource },
    { id: "vte", g: "Focused imaging (by clinical findings)", text: "Suspected VTE: lower-extremity duplex ultrasound or CTPA", when: (c) => !!(c.e_calf || c.e_vteSys) },
    { id: "ruq", g: "Focused imaging (by clinical findings)", text: "Suspected acalculous cholecystitis: RUQ ultrasound", when: (c) => !!c.e_ruq },
    { id: "ct", g: "Focused imaging (by clinical findings)", text: "Suspected post-op collection or anastomotic leak: CT abdomen/pelvis (or targeted site)", when: (c) => !!(c.postop3 && (c.e_abd || c.e_wound)) },
    { id: "echo", g: "Focused imaging (by clinical findings)", text: "Persistent bacteremia: echocardiography", when: (c) => !!c.w_bacteremia }];
  function workup(s) {
    const c = activeClues(s), o = s.o || {};
    return ORDERS.map((x) => { const auto = !!x.when(c); const on = o[x.id] != null ? !!o[x.id] : auto; return Object.assign({}, x, { auto, on, manual: o[x.id] != null && o[x.id] !== auto }); });
  }

  /* ---------- treatment reference (Section D) ---------- */
  const PATHWAYS = [
    { id: "sepsis", title: "Sepsis / unstable / neutropenic", items: [
      "Immediate empiric broad-spectrum IV therapy after blood cultures (do not delay antibiotics for imaging).",
      "Antipseudomonal beta-lactam, e.g. piperacillin-tazobactam or cefepime.",
      "Add vancomycin if septic shock, MRSA risk, or suspected line / skin and soft tissue infection.",
      "Neutropenic fever (ANC below 0.5): follow the dedicated neutropenic fever protocol.",
      "Resuscitate in parallel; look for and control the source (remove an infected line, drain a collection)."] },
    { id: "stable", title: "Stable with unclear source / likely noninfectious", items: [
      "Withhold empiric antibiotics.",
      "Remove unnecessary catheters and lines.",
      "Hold suspected offending drugs.",
      "Complete the targeted imaging and cultures above."] },
    { id: "review", title: "48-72 h stewardship review", items: [
      "Reassess culture results.",
      "Narrow the spectrum.",
      "Switch IV to PO where appropriate.",
      "Document a stop date."] }];

  const REFS = [
    "Haidar G, Singh N. NEJM 2022.",
    "Subramanian et al. Surg Infect 2020.",
    "Niven DJ, Laupland KB. Crit Care 2016.",
    "Meier & Lee. J Intensive Care Med 2017.",
    "O'Grady et al. SCCM/IDSA. Crit Care Med 2023.",
    "Nohra et al. AAST TSACO 2024.",
    "Seymour et al. JAMA 2026."];

  /* ---------- PowerChart note (plain ASCII) ---------- */
  const B = "[__]";
  const val = (v, u) => (v == null || v === "" || (typeof v === "number" && isNaN(v)) ? B : v + (u ? " " + u : ""));
  function noteText(s, eff) {
    eff = eff || {}; const c = s.c || {}, n = s.n || {}, t = triage(s), d = ddx(s), w = workup(s).filter((x) => x.on);
    const L = [], sel = (arr) => arr.filter((x) => c[x.id]).map((x) => x.label.split(" (")[0].split(":")[0]);
    const site = SITES.find((x) => x.id === s.site);
    L.push("NEW FEVER IN HOSPITALIZED PATIENT - assessment");
    L.push("Fever verification: Tmax " + val(num(n.temp) != null ? num(n.temp) : eff.temp, "deg C") + " by " + (site && site.id ? site.id : B) + (site && site.id && site.ok === false ? " (UNRELIABLE site, repeat central/oral/rectal)" : "") + ".");
    L.push("Timing: hospital day " + val(num(n.admitDays) != null ? num(n.admitDays) + 1 : null) + ", post-op day " + val(num(n.pod)) + ", admitting diagnosis " + (s.admitDx ? s.admitDx : B) + ".");
    L.push("Vitals/labs: HR " + val(eff.hr) + ", SBP " + val(eff.sbp) + ", RR " + val(eff.rr) + ", SpO2 " + val(eff.spo2, "%") + ", WBC " + val(eff.wbc) + ", ANC " + val(eff.anc) + ", Cr " + val(eff.cr) + ", lactate " + val(eff.lactate) + ".");
    const dev = DEVICES.filter((x) => c[x.id]).map((x) => x.label.split(" (")[0].split(" /")[0] + (num(n["days_" + x.id]) != null ? " (day " + num(n["days_" + x.id]) + ")" : ""));
    L.push("Devices: " + (dev.length ? dev.join("; ") : "none recorded") + ".");
    const meds = (s.meds || []).map((m) => m.text + " (day " + m.days + ")" + (m.cls.length ? " *" : ""));
    L.push("New medications (past 1-3 weeks): " + (meds.length ? meds.join("; ") + (meds.some((x) => /\*$/.test(x)) ? " (* possible drug fever / serotonergic or dopamine-blocking)" : "") : (s.medsLoaded ? "none from chart" : B)) + ".");
    const hx = sel(HISTORY).filter((x) => !/^New (suspect|serotonergic)/.test(x));
    L.push("History: " + (hx.length ? hx.join("; ") : "none ticked") + ".");
    const ex = sel(EXAM); L.push("Targeted exam: " + (ex.length ? ex.join("; ") : "no abnormal findings ticked") + ".");
    L.push("Red-flag status: " + (t.sepsis ? "SEPSIS / ESCALATION - " + t.why.join(", ") : "no sepsis red flags") + (t.neutropenic ? " (neutropenic pathway)" : "") + (t.hyper ? "; HYPERPYREXIA with neuromuscular signs - emergency evaluation" : "") + ".");
    L.push("");
    L.push("Differential (in order of fit):");
    const li = d.rankInf.slice(0, 5).map((x) => x.name), ln = d.rankNon.slice(0, 5).map((x) => x.name);
    L.push("  Infectious: " + (li.length ? li.join("; ") : "no localizing clue ticked") + ".");
    L.push("  Noninfectious: " + (ln.length ? ln.join("; ") : "no localizing clue ticked") + ".");
    L.push("");
    L.push("Workup ordered / planned:");
    w.forEach((x) => L.push("- " + x.text));
    L.push("");
    L.push("Antimicrobial / stewardship plan:");
    if (t.sepsis) PATHWAYS[0].items.forEach((x) => L.push("- " + x));
    else if (t.stewardship || c.f_stable) { PATHWAYS[1].items.forEach((x) => L.push("- " + x)); }
    else L.push("- Hemodynamically stable, no red flags: no reflexive empiric antibiotics; treat if a specific infectious source is found.");
    PATHWAYS[2].items.forEach((x) => L.push("- " + x));
    L.push("- My decision: ");
    return L.join("\n").replace(/[^\x09\x0A\x20-\x7E]/g, "");
  }

  const api = { FEVER_C, SITES, DEVICES, HISTORY, EXAM, SUSPECT, FLAGS, INF, INF_RARE, NONINF, ORDERS, PATHWAYS, REFS, tempBadge, classify, newMeds, activeClues, triage, ddx, workup, noteText, num };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else window.FeverRules = api;
})();
