/* Withdrawal tab: rules and reference content. Pure functions, no DOM (tested in tests/test_withdrawal.js).
   UNVERIFIED draft written by Claude from BCCSU, ASAM and published reviews: check doses against local order sets and pharmacy. */
(function () {
  // ---------------- substances ----------------
  // onset / peak / end are hours after the last use; seizure = window when withdrawal seizures happen.
  const SUBST = [
    { id: "etoh", name: "Alcohol", group: "Sedatives", danger: 3, onset: 6, peak: 48, end: 168, seizure: [12, 48], delirium: [48, 96],
      timeline: "Tremor, sweating, anxiety, nausea from 6–24 h. Hallucinosis (clear sensorium) 12–48 h. Seizures 12–48 h (peak about 24 h). Delirium tremens 48–96 h, can last up to a week.",
      symptoms: ["Tremor, sweating, tachycardia, hypertension, fever", "Anxiety, agitation, insomnia, nausea/vomiting", "Hallucinations (tactile, visual, auditory)", "Generalized seizures, usually 1–2 and brief", "Delirium tremens: confusion, autonomic storm, mortality up to 5% treated"],
      score: "CIWA-Ar (only if the patient can talk; use RASS / clinical signs if delirious or intubated)",
      treat: ["Symptom-triggered benzodiazepine by CIWA-Ar: diazepam 10–20 mg PO q1h while CIWA ≥10 (reassess hourly).",
        "Lorazepam 1–4 mg PO/IV instead if cirrhosis with synthetic dysfunction, age over 65 or heavily sedated by diazepam.",
        "Fixed-schedule loading (e.g. diazepam 20 mg q1–2h × 3) if prior withdrawal seizures or DTs, even before symptoms.",
        "Phenobarbital: alternative or add-on for benzodiazepine-resistant withdrawal (e.g. > 60–80 mg diazepam in 3–4 h without control) – single 10 mg/kg IBW IV load over 30 min by local protocol, monitored bed. Call ICU / ICU outreach.",
        "Thiamine BEFORE glucose: 100 mg IV/PO daily for everyone at risk; 200–500 mg IV TID × 3–5 days if Wernicke suspected (confusion, ataxia, eye signs – any one is enough).",
        "Replace Mg, K, PO4; watch for refeeding. Folate and multivitamin.",
        "Haloperidol only as an add-on for hallucinations/agitation once benzodiazepines are adequate (lowers seizure threshold, QT)."],
      relapse: ["Naltrexone 50 mg daily (not with opioids or OAT; avoid in acute hepatitis or liver failure).", "Acamprosate 666 mg TID (333 mg TID if CrCl 30–50; avoid under 30). Safe in liver disease.",
        "Gabapentin 300–600 mg TID or topiramate as second line. Baclofen in cirrhosis if others unsuitable.", "Offer RACE / addiction medicine, counselling, and community withdrawal management or treatment beds."],
      pitfalls: ["A normal or high ethanol level does not exclude withdrawal in heavy chronic drinkers.", "Withdrawal can be masked by sepsis, GI bleed, head injury, hepatic encephalopathy, hypoglycemia – look for these.",
        "Benzo-adulterated street drugs (bromazolam, etizolam) can add hidden benzodiazepine withdrawal."] },
    { id: "ghb", name: "GHB / GBL / 1,4-BD (and phenibut)", group: "Sedatives", danger: 3, onset: 1, peak: 48, end: 336, seizure: [6, 72], delirium: [12, 120],
      timeline: "Starts 1–6 h after the last dose (very short half-life). Rapid progression to delirium within 24–48 h. Delirium and autonomic instability can last up to 2 weeks.",
      symptoms: ["Tremor, tachycardia, hypertension, diaphoresis, insomnia, anxiety", "Rapid-onset delirium, hallucinations, paranoia, agitation", "Seizures, rhabdomyolysis, hyperthermia", "Dosing every 1–3 h around the clock = high risk of severe withdrawal"],
      score: "CIWA-Ar under-scores GHB withdrawal: treat on signs, not the number.",
      treat: ["High dependence (dosing every 1–3 h): early ICU / ICU outreach review, monitored bed.",
        "Benzodiazepines in high doses (diazepam 10–20 mg q1h, often far more than alcohol withdrawal needs).",
        "Baclofen 10–20 mg PO TID as an adjunct (GABA-B agonist) – some units use it from admission.",
        "Phenobarbital for benzodiazepine-resistant withdrawal (ICU). Dexmedetomidine/propofol in ICU.",
        "Check CK, K, creatinine, temperature; treat rhabdomyolysis and hyperthermia.",
        "Phenibut withdrawal behaves like GHB/baclofen withdrawal: same approach; baclofen often works."],
      relapse: ["Addiction medicine follow-up; planned medically supervised taper (baclofen/benzodiazepine) is safer than stopping.", "Ask about chemsex and co-use with methamphetamine; offer HIV PrEP/STI testing."],
      pitfalls: ["Urine drug screens do not detect GHB.", "Patients may arrive already withdrawing because they ran out – the clock starts early."] },
    { id: "benzo", name: "Benzodiazepines / Z-drugs", group: "Sedatives", danger: 3, onset: 24, peak: 120, end: 504, seizure: [24, 240], delirium: [48, 240],
      timeline: "Short-acting (alprazolam, lorazepam, triazolam, street bromazolam/etizolam): 1–2 days. Long-acting (diazepam, clonazepam): 3–8 days. Lasts weeks; protracted symptoms for months.",
      symptoms: ["Anxiety, insomnia, irritability, tremor, sweating", "Perceptual changes (hyperacusis, photophobia, paresthesia)", "Seizures and delirium after abrupt stop of high doses"],
      score: "CIWA-B or CIWA-Ar (as a guide).",
      treat: ["Do not stop abruptly. Continue the usual dose (PharmaNet confirms it), or convert to an equivalent long-acting drug (diazepam or clonazepam).",
        "Equivalents to diazepam 10 mg: lorazepam 1 mg, alprazolam 0.5 mg, clonazepam 0.5 mg, oxazepam 30 mg, temazepam 20 mg, zopiclone 7.5 mg.",
        "Taper as an outpatient, about 5–10% every 2–4 weeks (slower near the end).",
        "Unknown street benzodiazepine (bromazolam, etizolam in BC opioid supply): treat on signs – symptom-triggered diazepam or a fixed clonazepam/diazepam schedule, then taper.",
        "Never give flumazenil to someone who is benzodiazepine dependent (seizures)."],
      relapse: ["Deprescribing tab for the taper plan; CBT-I for insomnia."],
      pitfalls: ["Elderly: delirium and falls from both the drug and the withdrawal.", "Street benzos are often missed on the urine screen (assay does not detect many)."] },
    { id: "opioid", name: "Opioids (heroin, fentanyl, oxycodone, hydromorphone, methadone)", group: "Opioids", danger: 1, onset: 8, peak: 48, end: 168,
      timeline: "Short-acting (heroin, hydromorphone, oxycodone IR): 8–24 h, peak 36–72 h, about 5–7 days. Fentanyl: unpredictable, can be delayed (stored in fat). Methadone: 24–48 h, lasts 2 weeks or more.",
      symptoms: ["Yawning, rhinorrhea, lacrimation, mydriasis, piloerection", "Myalgia, abdominal cramps, diarrhea, vomiting", "Restlessness, anxiety, craving, insomnia, tachycardia",
        "Not usually life-threatening, but dehydration, AKI and leaving against advice are common – and overdose risk is very high after loss of tolerance"],
      score: "COWS (Clinical Opiate Withdrawal Scale)",
      treat: ["Offer opioid agonist treatment (OAT) – it treats withdrawal and is the main overdose prevention. Confirm current OAT dose and last dose given with the community pharmacy / PharmaNet before dosing.",
        "Buprenorphine-naloxone, standard start: when COWS ≥ 8–12 (≥ 12–24 h after short-acting, longer after fentanyl/methadone), 2–4 mg SL, repeat q1–2h to 12–16 mg day 1 (max 24 mg).",
        "Fentanyl use or still on a full agonist: micro-dosing (e.g. 0.5 mg SL day 1, increasing daily over 7 days) while continuing the full agonist – avoids precipitated withdrawal.",
        "Precipitated withdrawal after buprenorphine: give MORE buprenorphine (4–8 mg) plus symptom meds, not less.",
        "Methadone: start 5–30 mg day 1 (max 30 mg), increase by no more than 10–15 mg every 3–5 days; ECG for QTc (see Drug interactions tab).",
        "Slow-release oral morphine (Kadian) is an option in BC when buprenorphine/methadone are unsuitable.",
        "Bridging in hospital: short-acting hydromorphone or morphine to treat withdrawal and pain while OAT is titrated (involve addiction medicine).",
        "Symptom meds: clonidine 0.1 mg q4–6h PRN (hold if SBP < 100 or HR < 55), loperamide, ondansetron, acetaminophen/ibuprofen, methocarbamol."],
      relapse: ["Continue OAT at discharge with a bridging prescription to the community pharmacy; avoid gaps (Friday discharges).", "Take-home naloxone kit and teaching for everyone, plus safer-use and Lifeguard app / never use alone.",
        "Missed 3 or more methadone doses (or 5+ buprenorphine): lost tolerance – reassess dose with the prescriber before restarting."],
      pitfalls: ["Pain needs full-agonist analgesia ON TOP of OAT – continue the OAT dose.", "Unexplained agitation in a fentanyl user may be xylazine or benzodiazepine withdrawal (adulterants).", "Naloxone in a dependent patient: small doses (0.04–0.1 mg) titrated to breathing, not to waking."] },
    { id: "stim", name: "Stimulants (cocaine, methamphetamine)", group: "Stimulants", danger: 1, onset: 2, peak: 72, end: 336,
      timeline: "'Crash' within hours to days of a binge, then withdrawal days 2–14. Cravings and low mood can last weeks. Methamphetamine psychosis can persist days to weeks.",
      symptoms: ["Exhaustion, hypersomnia then insomnia, hyperphagia", "Dysphoria, anhedonia, anxiety, irritability", "Suicidal thinking – ask directly", "Craving"],
      score: "No validated withdrawal scale in routine use; screen mood and suicide risk.",
      treat: ["Supportive: sleep, food, fluids, quiet room.", "No medication reliably treats stimulant withdrawal. Short-term trazodone or quetiapine for sleep may help; avoid starting long-term benzodiazepines.",
        "Screen for depression/suicidality; psychiatry if active suicidal thinking or psychosis.", "Agitation from intoxication (not withdrawal): benzodiazepines first; ECG and troponin for chest pain."],
      relapse: ["Contingency management and counselling have the best evidence.", "Addiction medicine follow-up; ask about co-used opioids (naloxone kit) and injection-related infection."],
      pitfalls: ["Chest pain within 24 h of cocaine: ACS possible – usual work-up.", "Look for rhabdomyolysis, AKI, endocarditis, skin abscesses."] },
    { id: "cannabis", name: "Cannabis", group: "Other", danger: 0, onset: 24, peak: 96, end: 336,
      timeline: "Starts 24–72 h after the last use, peaks days 2–6, settles over 1–2 weeks (sleep changes can last longer).",
      symptoms: ["Irritability, anger, anxiety, restlessness", "Insomnia, vivid dreams", "Decreased appetite, weight loss, nausea, abdominal pain", "Sweating, chills, headache, tremor"],
      score: "Cannabis Withdrawal Scale (optional).",
      treat: ["Supportive care and reassurance; sleep hygiene.", "Short-term symptom relief: e.g. low-dose quetiapine or trazodone for sleep, ondansetron for nausea.",
        "Cannabinoid hyperemesis syndrome (cyclic vomiting, relief with hot showers): topical capsaicin 0.075% to the abdomen, haloperidol 0.05–0.1 mg/kg IV or droperidol, IV fluids; opioids work poorly. Only cure is stopping cannabis."],
      relapse: ["Motivational interviewing / CBT; no approved medication."],
      pitfalls: ["Synthetic cannabinoids can cause seizures, AKI and severe withdrawal – treat like sedative withdrawal if severe."] },
    { id: "gaba", name: "Gabapentin / pregabalin", group: "Other", danger: 2, onset: 12, peak: 48, end: 240, seizure: [12, 72],
      timeline: "12–48 h after stopping high doses; lasts days to a week or more.",
      symptoms: ["Agitation, anxiety, confusion, insomnia, sweating, tachycardia", "Seizures (especially with epilepsy)", "Can look like alcohol or benzodiazepine withdrawal"],
      score: "Signs; CIWA-Ar as a guide.",
      treat: ["Restart the usual dose (adjust for kidney function) and taper slowly as an outpatient.", "Check PharmaNet for doses and early fills; misuse is common with opioid use."],
      relapse: ["Taper over weeks (e.g. reduce by about 10–25% per week)."], pitfalls: ["AKI raises levels: toxicity (sedation, myoclonus) is more likely than withdrawal."] },
    { id: "baclofen", name: "Baclofen (oral or intrathecal pump)", group: "Other", danger: 3, onset: 12, peak: 48, end: 240, seizure: [24, 120], delirium: [24, 120],
      timeline: "Oral: 1–3 days after stopping. Intrathecal pump failure/empty reservoir: within hours to 1–2 days – emergency.",
      symptoms: ["Return of spasticity, itching, paresthesia", "Hyperthermia, rigidity, rhabdomyolysis, autonomic instability (mimics NMS/sepsis)", "Hallucinations, delirium, seizures"],
      score: "Signs.",
      treat: ["Intrathecal pump: call the pump team / neurosurgery / PM&R urgently; interrogate pump, X-ray the catheter.",
        "Oral baclofen at high dose (e.g. 10–20 mg q6–8h) as a bridge – oral does not fully replace intrathecal.", "Benzodiazepines; ICU for hyperthermia, rhabdomyolysis or instability.", "Oral: restart usual dose and taper slowly."],
      relapse: ["Never stop high-dose oral baclofen abruptly – taper."], pitfalls: ["Often missed when admitted for something else and oral meds are held (NPO)."] },
    { id: "kratom", name: "Kratom", group: "Opioids", danger: 1, onset: 12, peak: 48, end: 168,
      timeline: "Opioid-like withdrawal 12–48 h after the last use, lasting about a week.",
      symptoms: ["Myalgia, rhinorrhea, irritability, insomnia, diarrhea, hot/cold flashes"], score: "COWS as a guide.",
      treat: ["Treat like opioid withdrawal: symptom meds; buprenorphine-naloxone works for heavy daily use."], relapse: ["Addiction medicine follow-up; consider OAT for heavy use."], pitfalls: ["Not detected on standard urine drug screens. Hepatotoxicity and seizures in high use."] },
    { id: "xylazine", name: "Xylazine ('tranq') and medetomidine (adulterants)", group: "Opioids", danger: 2, onset: 6, peak: 48, end: 168,
      timeline: "Often within a day of admission in people using adulterated fentanyl; overlaps with opioid withdrawal.",
      symptoms: ["Severe anxiety, agitation, restlessness, dysphoria", "Hypertension and tachycardia out of proportion", "Not relieved by opioids alone"],
      score: "Signs (COWS misses it).",
      treat: ["Treat the opioid withdrawal fully first (OAT, short-acting opioids).", "Alpha-2 agonist: clonidine 0.1–0.3 mg PO q6–8h or tizanidine; dexmedetomidine infusion in ICU for severe medetomidine withdrawal.", "Benzodiazepine as an adjunct for anxiety."],
      relapse: ["Wound care for xylazine ulcers (not abscesses – usually not antibiotics unless infected)."], pitfalls: ["Medetomidine withdrawal (2024–2025 drug supply) can be severe: hypertension, tachycardia, agitation – ICU input."] },
    { id: "nicotine", name: "Nicotine (tobacco, vaping)", group: "Other", danger: 0, onset: 4, peak: 72, end: 672,
      timeline: "Within hours; peaks days 1–3; settles over 2–4 weeks.", symptoms: ["Irritability, anxiety, restlessness, poor concentration, craving, increased appetite"], score: "None needed.",
      treat: ["Offer NRT to every tobacco user on admission: patch 21 mg/day if ≥ 10 cigarettes/day (higher for heavy smokers), plus short-acting gum, lozenge, inhaler or spray for cravings.", "Varenicline (start 1 week before quit date or in hospital) – most effective single drug.", "BC Smoking Cessation Program: free NRT/varenicline through the pharmacy."],
      relapse: ["QuitNow BC referral; 12 weeks of treatment."], pitfalls: ["Smoking induces CYP1A2: stopping raises clozapine, olanzapine and theophylline levels."] }
  ];

  // ---------------- scores ----------------
  const CIWA = [
    { id: "nv", label: "Nausea / vomiting", max: 7, hint: "0 none · 1 mild nausea · 4 intermittent nausea with dry heaves · 7 constant nausea, frequent dry heaves and vomiting" },
    { id: "tremor", label: "Tremor (arms extended)", max: 7, hint: "0 none · 1 felt at fingertips · 4 moderate · 7 severe even arms not extended" },
    { id: "sweat", label: "Paroxysmal sweats", max: 7, hint: "0 none · 1 moist palms · 4 beads on forehead · 7 drenching" },
    { id: "anx", label: "Anxiety", max: 7, hint: "0 at ease · 1 mild · 4 moderate, guarded · 7 acute panic" },
    { id: "agit", label: "Agitation", max: 7, hint: "0 normal · 1 somewhat more than normal · 4 fidgety, restless · 7 paces or thrashes" },
    { id: "tact", label: "Tactile disturbances", max: 7, hint: "0 none · 1–3 mild itching/pins and needles · 4–5 moderate–severe hallucinations · 7 continuous" },
    { id: "aud", label: "Auditory disturbances", max: 7, hint: "0 none · 1–3 harsh/frightening sounds · 4–5 hallucinations · 7 continuous" },
    { id: "vis", label: "Visual disturbances", max: 7, hint: "0 none · 1–3 light too bright · 4–5 hallucinations · 7 continuous" },
    { id: "head", label: "Headache / fullness in head", max: 7, hint: "0 none · 1 very mild · 4 moderately severe · 7 extremely severe" },
    { id: "orient", label: "Orientation / clouding of sensorium", max: 4, hint: "0 oriented, can add serially · 1 cannot add · 2 date off by ≤ 2 days · 3 date off by > 2 days · 4 disoriented to place/person" }];
  function ciwa(v) {
    const s = CIWA.reduce((a, i) => a + Math.min(i.max, Math.max(0, +(v && v[i.id]) || 0)), 0);
    return { score: s, band: s < 10 ? "Minimal–mild" : s <= 15 ? "Moderate" : "Severe", tone: s < 10 ? 0 : s <= 15 ? 2 : 3, treat: s >= 10 };
  }
  const COWS = [
    { id: "hr", label: "Resting pulse", opts: [[0, "≤ 80"], [1, "81–100"], [2, "101–120"], [4, "> 120"]] },
    { id: "sweat", label: "Sweating (past 30 min)", opts: [[0, "None"], [1, "Barely, palms moist"], [2, "Beads on brow/face"], [3, "Beads of sweat"], [4, "Streaming"]] },
    { id: "restless", label: "Restlessness", opts: [[0, "Sits still"], [1, "Difficulty sitting still"], [3, "Frequent shifting"], [5, "Cannot sit still"]] },
    { id: "pupil", label: "Pupil size", opts: [[0, "Normal / pinned"], [1, "Possibly larger"], [2, "Moderately dilated"], [5, "Only rim of iris visible"]] },
    { id: "ache", label: "Bone / joint aches", opts: [[0, "None"], [1, "Mild diffuse"], [2, "Severe"], [4, "Rubbing joints, can't sit still"]] },
    { id: "nose", label: "Runny nose / tearing", opts: [[0, "None"], [1, "Nasal stuffiness"], [2, "Runny nose or tearing"], [4, "Constant running/tears"]] },
    { id: "gi", label: "GI upset (past 30 min)", opts: [[0, "None"], [1, "Stomach cramps"], [2, "Nausea or loose stool"], [3, "Vomiting or diarrhea"], [5, "Multiple episodes"]] },
    { id: "tremor", label: "Tremor (hands out)", opts: [[0, "None"], [1, "Felt, not seen"], [2, "Slight, visible"], [4, "Gross tremor"]] },
    { id: "yawn", label: "Yawning", opts: [[0, "None"], [1, "1–2 times"], [2, "3+ times"], [4, "Several per minute"]] },
    { id: "anx", label: "Anxiety / irritability", opts: [[0, "None"], [1, "Reports it"], [2, "Obviously irritable"], [4, "Can't take part"]] },
    { id: "goose", label: "Gooseflesh", opts: [[0, "Smooth skin"], [3, "Felt / hair standing up"], [5, "Prominent piloerection"]] }];
  function cows(v) {
    const s = COWS.reduce((a, i) => a + (+(v && v[i.id]) || 0), 0);
    const band = s < 5 ? "No active withdrawal" : s <= 12 ? "Mild" : s <= 24 ? "Moderate" : s <= 36 ? "Moderately severe" : "Severe";
    return { score: s, band, tone: s < 5 ? 0 : s <= 12 ? 1 : s <= 24 ? 2 : 3, buprenorphineOK: s >= 8 };
  }
  // PAWSS (Prediction of Alcohol Withdrawal Severity Scale), score ≥ 4 = high risk of complicated withdrawal
  const PAWSS = [
    { id: "prevWd", label: "Previous episode of alcohol withdrawal" }, { id: "prevSz", label: "Previous withdrawal seizure" }, { id: "prevDt", label: "Previous delirium tremens" },
    { id: "rehab", label: "Previous alcohol treatment / rehab" }, { id: "blackout", label: "Previous blackouts" }, { id: "downers", label: "Alcohol combined with downers (benzodiazepines, barbiturates) in last 90 days" },
    { id: "other", label: "Alcohol combined with other substances of abuse in last 90 days" }, { id: "bal", label: "Blood alcohol level > 43 mmol/L (200 mg/dL) on presentation" },
    { id: "autonomic", label: "Autonomic hyperactivity now (HR > 120, tremor, sweating, agitation, nausea)" }];
  function pawss(v) { const s = PAWSS.filter((i) => v && v[i.id]).length; return { score: s, high: s >= 4, tone: s >= 4 ? 3 : s >= 2 ? 2 : 0 }; }

  // ---------------- timeline ----------------
  function phase(sub, hours) {
    if (hours == null || !isFinite(hours)) return { label: "Last use not known", tone: 1, inSeizure: false, inDelirium: false };
    const inSeizure = !!(sub.seizure && hours >= sub.seizure[0] && hours <= sub.seizure[1]);
    const inDelirium = !!(sub.delirium && hours >= sub.delirium[0] && hours <= sub.delirium[1]);
    let label, tone;
    if (hours < sub.onset) { label = `Before usual onset (starts ~${sub.onset} h)`; tone = sub.danger >= 2 ? 2 : 1; }
    else if (hours <= sub.peak) { label = "Rising – toward the peak"; tone = sub.danger >= 2 ? 3 : 2; }
    else if (hours <= sub.end) { label = "Past the peak – settling"; tone = sub.danger >= 3 && inDelirium ? 3 : 1; }
    else { label = "Past the usual window"; tone = 0; }
    return { label, tone, inSeizure, inDelirium };
  }

  // ---------------- alerts ----------------
  // o: { used: {id: true}, hours: {id: h}, pawss, ciwa, cows, age, prevSz, prevDt, cirrhosis, osa, copd, ethanol (mmol/L), labs {k, mg, po4, na, glu, ck, plt, inr, alt}, onOAT, oatName, onBenzo, fentanyl, qtc, pregnant, wernicke }
  function alerts(o) {
    const a = [], u = o.used || {}, L = o.labs || {}, add = (lvl, t) => a.push({ lvl, t });
    const anySed = u.etoh || u.ghb || u.benzo || u.baclofen || u.gaba;
    if (u.ghb) add("urgent", "GHB/GBL dependence: withdrawal can progress to delirium within hours. Monitored bed and early ICU / ICU outreach review.");
    if (u.baclofen) add("urgent", "Baclofen withdrawal (especially intrathecal pump): hyperthermia, rigidity, seizures. Restart baclofen and call the pump team.");
    if (u.etoh && o.pawss && o.pawss.high) add("urgent", `PAWSS ${o.pawss.score} (≥ 4): high risk of complicated alcohol withdrawal – consider front-loading diazepam and a monitored bed.`);
    if (u.etoh && (o.prevSz || o.prevDt)) add("urgent", "Previous withdrawal seizure or DTs: treat early (fixed-dose or front-loading), do not wait for a high CIWA.");
    if (o.ciwa && o.ciwa.score > 15) add("urgent", `CIWA-Ar ${o.ciwa.score} (severe): treat now and reassess hourly; escalate if > 60–80 mg diazepam in 3–4 h without control.`);
    if (o.wernicke) add("urgent", "Possible Wernicke encephalopathy: thiamine 200–500 mg IV TID now, before glucose.");
    if (u.etoh && Object.values(o.hours || {}).length && o.hours.etoh != null && phase(SUBST[0], o.hours.etoh).inSeizure) add("action", `Alcohol: ${Math.round(o.hours.etoh)} h since last drink – inside the seizure window (12–48 h).`);
    if (u.etoh && o.hours && o.hours.etoh != null && o.hours.etoh >= 48 && o.hours.etoh <= 96) add("action", "Alcohol: 48–96 h since last drink – delirium tremens window.");
    if (u.benzo) add("action", "Benzodiazepine dependence: do not stop abruptly. Continue or convert to diazepam/clonazepam equivalent.");
    if (u.opioid && o.fentanyl) add("action", "Fentanyl use: standard buprenorphine start may precipitate withdrawal – consider micro-dosing, or wait for COWS ≥ 12–13.");
    if (u.opioid && o.onOAT) add("action", `On opioid agonist treatment (${o.oatName || "OAT"}): confirm the dose and the last dose given with the community pharmacy before giving it. Continue it; add analgesia on top for pain.`);
    if (u.opioid && !o.onOAT) add("info", "Opioid use without OAT on the med list: offer buprenorphine-naloxone or methadone, and a naloxone kit.");
    if (o.cows && o.cows.score >= 8 && u.opioid && !o.onOAT) add("info", `COWS ${o.cows.score}: ${o.fentanyl ? "if not micro-dosing, " : ""}buprenorphine can usually be started now (≥ 8–12).`);
    if (u.opioid && anySed) add("action", "Opioids plus sedatives: higher risk of respiratory depression when treating withdrawal – titrate, monitor sedation (POSS/RASS) and SpO2.");
    if (anySed && (o.osa || o.copd)) add("action", "OSA / COPD: monitor SpO2 and sedation closely with benzodiazepines.");
    if (anySed && o.cirrhosis) add("action", "Cirrhosis: prefer lorazepam or oxazepam (no active metabolites); watch for hepatic encephalopathy as a mimic.");
    if (anySed && o.age >= 65) add("action", "Age 65+: lower benzodiazepine doses, delirium prevention measures, falls precautions.");
    if (L.mg != null && L.mg < 0.7) add("action", `Mg ${L.mg} mmol/L: replace (low Mg lowers seizure threshold and makes K hard to correct).`);
    if (L.k != null && L.k < 3.5) add("action", `K ${L.k} mmol/L: replace.`);
    if (L.po4 != null && L.po4 < 0.8) add("action", `PO4 ${L.po4} mmol/L: replace; refeeding risk.`);
    if (L.glu != null && L.glu < 4) add("urgent", `Glucose ${L.glu} mmol/L: give thiamine then dextrose.`);
    if (L.na != null && L.na < 130) add("action", `Na ${L.na} mmol/L: beer potomania/low solute risk – correct slowly (Sodium tab).`);
    if (L.ck != null && L.ck > 5000) add("action", `CK ${L.ck}: rhabdomyolysis – IV fluids, watch K and creatinine.`);
    if (L.plt != null && L.plt < 100 && u.etoh) add("info", `Platelets ${L.plt}: alcohol / liver disease; bleeding risk.`);
    if (o.qtc != null && o.qtc >= 500 && (u.opioid || u.etoh)) add("action", `QTc ${o.qtc} ms: avoid methadone increases and haloperidol; see Drug interactions tab.`);
    if (o.ethanol != null && o.ethanol > 0 && u.etoh) add("info", `Ethanol level ${o.ethanol} mmol/L: falls about 4–5 mmol/L per hour; withdrawal can start before it reaches zero in heavy drinkers.`);
    if (u.stim) add("info", "Stimulant withdrawal: screen for depression and suicidal thinking.");
    if (u.nicotine) add("info", "Nicotine: offer NRT patch + short-acting form now.");
    if (u.xylazine) add("action", "Xylazine/medetomidine: agitation, hypertension and tachycardia not settled by opioids – add an alpha-2 agonist (clonidine).");
    return a;
  }

  // ---------------- plan lines for the note ----------------
  function planLines(o) {
    const u = o.used || {}, lines = [];
    if (u.etoh) lines.push(`Alcohol withdrawal: CIWA-Ar q1–4h; diazepam 10–20 mg PO q1h PRN CIWA ≥ 10${o.cirrhosis || o.age >= 65 ? " (lorazepam 1–2 mg instead given " + (o.cirrhosis ? "cirrhosis" : "age") + ")" : ""}${o.pawss && o.pawss.high ? "; PAWSS ≥ 4 – front-load and monitored bed" : ""}. Thiamine ${o.wernicke ? "500 mg IV TID" : "100 mg daily"} before glucose; replace Mg, K, PO4.`);
    if (u.ghb) lines.push("GHB withdrawal: high-dose benzodiazepines, baclofen 10–20 mg TID, ICU outreach, CK/temperature monitoring.");
    if (u.benzo) lines.push("Benzodiazepine dependence: continue usual dose / diazepam equivalent; outpatient taper.");
    if (u.opioid) lines.push(o.onOAT ? `Opioid use disorder on ${o.oatName || "OAT"}: dose confirmed with pharmacy, continue; analgesia on top for pain; naloxone kit.` : `Opioid withdrawal: COWS q4h; offer OAT (${o.fentanyl ? "buprenorphine micro-dosing given fentanyl use" : "buprenorphine-naloxone when COWS ≥ 8–12"}); symptom meds; naloxone kit; addiction medicine.`);
    if (u.stim) lines.push("Stimulant withdrawal: supportive care, mood and suicide screen.");
    if (u.cannabis) lines.push("Cannabis withdrawal: supportive; CHS measures if vomiting.");
    if (u.gaba) lines.push("Gabapentinoid: restart renally adjusted dose, taper as outpatient.");
    if (u.baclofen) lines.push("Baclofen withdrawal: restart baclofen, pump team, monitor temperature/CK.");
    if (u.kratom) lines.push("Kratom: treat as opioid withdrawal.");
    if (u.xylazine) lines.push("Xylazine/medetomidine: clonidine, wound care.");
    if (u.nicotine) lines.push("Nicotine: NRT patch + short-acting; QuitNow referral.");
    return lines;
  }

  const api = { SUBST, CIWA, ciwa, COWS, cows, PAWSS, pawss, phase, alerts, planLines };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else window.WdRules = api;
})();
