/* COVID-19 in hospitalized adults: rules from the BC COVID Therapeutics Committee (CTC) "Algorithm for Treatment of COVID-19 in
   Hospitalized Patients", April 2025, and its accompanying notes. Pure functions, no chart access.
   UNVERIFIED draft written by Claude from the user's PDF: check against the current CTC algorithm, the BC Clinical Practice Guide,
   pharmacy and ID before real use. For ADULT, NON-PREGNANT patients only (as the algorithm says).
   The Paxlovid interaction list is NOT from the CTC algorithm: it is a short screening list written by Claude (unverified);
   use the Liverpool COVID-19 Drug Interactions checker and pharmacy for the real decision. */
(function () {
  const DAY = 864e5;
  const r1 = (x) => Math.round(x * 10) / 10;

  /* ---------- severity (the four columns) ----------
     o2: "none" | "intermittent" (minimal or intermittent O2 = moderate) | "lowflow" | "hfnc" | "niv" | "imv"
     hfnc counts as critical only with flow > 30 L/min AND FiO2 > 0.4. pressors = vasopressor / inotrope.
     cause: "covid" | "other" | "unsure" = is the O2 / organ support for COVID-19? */
  function severity(i) {
    const why = [], cave = [];
    const hfncCrit = i.o2 === "hfnc" && (i.flow == null || i.flow > 30) && (i.fio2 == null || i.fio2 > 0.4);
    let raw;
    if (i.o2 === "imv" || i.o2 === "niv" || hfncCrit || i.pressors) {
      raw = "critical";
      if (i.o2 === "imv") why.push("invasive ventilation"); if (i.o2 === "niv") why.push("CPAP / BiPAP");
      if (hfncCrit) why.push(`high-flow O2${i.flow != null ? " " + i.flow + " L/min" : ""}${i.fio2 != null ? ", FiO2 " + i.fio2 : ""}`);
      if (i.pressors) why.push("vasopressor / inotrope");
      if (i.o2 === "hfnc" && (i.flow == null || i.fio2 == null)) cave.push("Enter the high-flow rate and FiO2: it is critical only if flow > 30 L/min AND FiO2 > 0.4.");
    } else if (i.o2 === "hfnc" || i.o2 === "lowflow") {
      raw = "severe";
      why.push(i.o2 === "hfnc" ? `high-flow below the critical cut-off (flow ${i.flow ?? "?"} L/min, FiO2 ${i.fio2 ?? "?"})` : "continuous low-flow O2");
    } else if (i.symptomatic === false) { raw = "asymptomatic"; why.push("no or minimal symptoms"); }
    else { raw = "mild"; why.push(i.o2 === "intermittent" ? "minimal / intermittent O2 counts as mild-moderate" : "no continuous O2"); }
    let level = raw;
    if ((raw === "severe" || raw === "critical") && i.cause === "other") {
      level = "mild";
      cave.push(`The O2 / organ support is for another reason, so COVID-19 is treated as ${i.symptomatic === false ? "asymptomatic" : "mild-moderate"}: do not start dexamethasone, baricitinib or tocilizumab for COVID.`);
      if (i.symptomatic === false) level = "asymptomatic";
    } else if ((raw === "severe" || raw === "critical") && i.cause !== "covid") {
      cave.push(raw === "critical" ? "Check that ventilation / organ support is needed because of COVID-19 and not another cause (bacterial sepsis, PE, heart failure, COPD)." : "Check that the O2 is for COVID pneumonia and not an underlying condition (COPD, heart failure, PE, home O2).");
    }
    const LABEL = { asymptomatic: "Asymptomatic / minimally symptomatic", mild: "Mild-moderate (no continuous O2)", severe: "Severe (low-flow O2)", critical: "Critical (high-flow, NIV, ventilator or organ support)" };
    return { level, raw, label: LABEL[level], why, cave };
  }

  /* ---------- is antiviral treatment recommended (mild-moderate) ---------- */
  function antiviralRisk(i) {
    const r = [];
    if (i.immuno === "moderate" || i.immuno === "severe") r.push((i.immuno === "severe" ? "Severely" : "Moderately") + " immunosuppressed");
    if (i.age != null && i.age >= 60) {
      if (i.egfr != null && i.egfr < 30) r.push("Age 60+ with eGFR < 30 (end-stage renal disease)");
      else if (i.esrd) r.push("Age 60+ with end-stage renal disease");
      if (i.lung) r.push("Age 60+ with severe / end-stage lung disease");
      if (i.insulin) r.push("Age 60+ with insulin-treated diabetes");
      if (i.disability) r.push("Age 60+ with severe developmental / intellectual disability");
      if (i.rareBlood) r.push("Age 60+ with a rare blood or metabolic disorder");
    }
    const lowThreshold = [];
    if (i.nosocomial) lowThreshold.push("hospital-acquired COVID");
    if (i.moderate) lowThreshold.push("moderate disease (pneumonia, systemic illness)");
    return { yes: r.length > 0, reasons: r, lowThreshold, consider: !r.length && lowThreshold.length > 0 };
  }

  /* ---------- renal doses (GFR as on the algorithm) ---------- */
  function paxlovidDose(egfr) {
    if (egfr == null) return { dose: "300/100 mg PO BID x 5 days (eGFR ≥ 60); 150/100 mg BID (30-59); 300/100 mg day 1 then 150/100 mg ONCE daily days 2-5 (< 30)", band: "?", note: "eGFR unknown: pick the dose for the eGFR" };
    if (egfr >= 60) return { dose: "Nirmatrelvir/ritonavir 300/100 mg PO BID x 5 days", band: "eGFR ≥ 60" };
    if (egfr >= 30) return { dose: "Nirmatrelvir/ritonavir 150/100 mg PO BID x 5 days", band: "eGFR 30-59" };
    return { dose: "Nirmatrelvir/ritonavir 300/100 mg PO on day 1, then 150/100 mg PO ONCE daily days 2-5", band: "eGFR < 30" };
  }
  function remdesivirDose(egfr) {
    if (egfr == null) return { dose: "200 mg IV x 1, then 100 mg IV daily x 2 days (eGFR ≥ 30); 200 mg IV x 1, then 100 mg IV 48 h later x 1 (< 30)", band: "?" };
    if (egfr >= 30) return { dose: "Remdesivir 200 mg IV x 1, then 100 mg IV daily x 2 days (3 days total)", band: "eGFR ≥ 30" };
    return { dose: "Remdesivir 200 mg IV x 1, then 100 mg IV 48 hours later x 1 dose (notes: 48-72 h)", band: "eGFR < 30" };
  }
  function baricitinibDose(egfr) {
    if (egfr == null) return { dose: "4 mg PO daily (eGFR ≥ 60); 2 mg daily (30-59); 2 mg every 2nd day (15-29); not if < 15. Up to 14 days or discharge", band: "?" };
    if (egfr >= 60) return { dose: "Baricitinib 4 mg PO daily up to 14 days or until discharge", band: "eGFR ≥ 60" };
    if (egfr >= 30) return { dose: "Baricitinib 2 mg PO daily up to 14 days or until discharge", band: "eGFR 30-59" };
    if (egfr >= 15) return { dose: "Baricitinib 2 mg PO every 2nd day up to 14 days or until discharge", band: "eGFR 15-29" };
    return { dose: "Baricitinib not recommended (eGFR < 15 or CRRT)", band: "eGFR < 15", no: true };
  }
  const DEX = "Dexamethasone 6 mg PO/IV daily x 10 days or until discharge";
  const DEX_ALT = ["Hydrocortisone 50 mg IV q6h (REMAP-CAP) if dexamethasone is not available", "If neither: methylprednisolone 32 mg IV q24h or prednisone 40 mg PO daily", "Higher doses only if indicated for something else (asthma exacerbation, refractory septic shock, chronic steroid use)"];
  const TOCI = "Tocilizumab 400 mg IV x 1 dose (capped; not 8 mg/kg)";

  /* ---------- baricitinib contraindications ---------- */
  function bariCI(i) {
    const c = [];
    if (i.neut != null && i.neut < 1.0) c.push(`neutrophils ${i.neut} (< 1.0)`);
    if (i.lymph != null && i.lymph < 0.2) c.push(`lymphocytes ${i.lymph} (< 0.2)`);
    if (i.egfr != null && i.egfr < 15) c.push(`eGFR ${i.egfr} (< 15)`);
    if (i.crrt) c.push("on CRRT");
    const uln = i.uln || 40;
    if (i.alt != null && i.alt > 5 * uln) c.push(`ALT ${i.alt} (> 5x ULN)`);
    if (i.ast != null && i.ast > 5 * uln) c.push(`AST ${i.ast} (> 5x ULN)`);
    if (i.noGastric) c.push("no gastric access (oral only; can be crushed / given by NG per pharmacy)");
    const missing = [["neut", "neutrophils"], ["lymph", "lymphocytes"], ["egfr", "eGFR"], ["alt", "ALT"]].filter(([k]) => i[k] == null).map(([, n]) => n);
    const caution = i.immunoDrugs && i.immunoDrugs.length ? "Already on immunosuppressants (" + i.immunoDrugs.join(", ") + "): patients on high-dose steroids, biologics or JAK inhibitors were excluded from the trials; weigh over-immunosuppression case by case." : "";
    return { list: c.filter((x) => !/gastric/.test(x)), gastric: c.some((x) => /gastric/.test(x)), missing, caution };
  }

  /* ---------- high bleeding risk (for therapeutic anticoagulation in severe COVID) ---------- */
  function bleeding(i) {
    const r = [];
    if (i.age != null && i.age >= 75) r.push("age " + i.age + " (≥ 75)");
    if (i.egfr != null && i.egfr < 30) r.push("eGFR " + i.egfr + " (< 30)");
    if (i.coag) r.push("coagulopathy");
    if (i.inr != null && i.inr > 1.5 && !i.coag) r.push("INR " + i.inr + " (coagulopathy?)");
    if (i.plt != null && i.plt < 50) r.push("platelets " + i.plt + " (< 50)");
    if (i.dapt) r.push("dual antiplatelet therapy");
    if (i.giBleed) r.push("recent serious GI bleed");
    if (i.intracranial) r.push("recent stroke / neurosurgery / aneurysm / intracranial cancer");
    if (i.epidural) r.push("epidural or spinal catheter");
    return { high: r.length > 0, reasons: r };
  }
  function inflamed(i) {
    const r = [];
    if (i.crp != null && i.crp >= 50) r.push("CRP " + i.crp + " mg/L (≥ 50)");
    if (i.ferritin != null && i.ferritin >= 1000) r.push("ferritin " + i.ferritin + " µg/L (≥ 1000)");
    return { yes: r.length > 0, reasons: r, unknown: i.crp == null && i.ferritin == null };
  }

  /* ---------- Paxlovid interaction screen (NOT from the CTC algorithm; unverified; pharmacy / Liverpool checker decides) ----------
     level: "avoid" = do not co-administer (usually choose remdesivir instead); "manage" = hold, reduce or monitor; can often be managed */
  const DDI = [
    { re: /rifampin|rifampicin|rifabutin/i, level: "avoid", what: "Rifampin / rifabutin: strong inducer, Paxlovid levels fall (loss of effect)" },
    { re: /carbamazepine|phenytoin|fosphenytoin|phenobarbital|primidone/i, level: "avoid", what: "Carbamazepine / phenytoin / phenobarbital / primidone: strong inducers, Paxlovid fails (effect lasts weeks after stopping)" },
    { re: /st\.? john|hypericum/i, level: "avoid", what: "St John's wort: inducer" },
    { re: /enzalutamide|apalutamide|mitotane|lumacaftor/i, level: "avoid", what: "Strong inducer (enzalutamide / apalutamide / mitotane / lumacaftor)" },
    { re: /amiodarone|dronedarone|flecainide|propafenone|quinidine/i, level: "avoid", what: "Antiarrhythmic (amiodarone, dronedarone, flecainide, propafenone): arrhythmia risk; amiodarone lasts months" },
    { re: /\bclozapine|lurasidone|pimozide/i, level: "avoid", what: "Clozapine / lurasidone / pimozide: large rise in levels" },
    { re: /ergotamine|dihydroergotamine|methylergonovine/i, level: "avoid", what: "Ergot: ergotism" },
    { re: /\b(lovastatin|simvastatin)\b/i, level: "manage", what: "Simvastatin / lovastatin: hold during Paxlovid and for 5 days after (myopathy)" },
    { re: /\b(atorvastatin|rosuvastatin)\b/i, level: "manage", what: "Atorvastatin / rosuvastatin: hold (or lower the dose) during Paxlovid" },
    { re: /\b(apixaban|rivaroxaban|edoxaban|dabigatran|ticagrelor)\b/i, level: "manage", what: "DOAC / ticagrelor: levels rise, bleeding; often switch to LMWH in hospital or adjust (pharmacy)" },
    { re: /\bclopidogrel\b/i, level: "manage", what: "Clopidogrel: less active metabolite (less antiplatelet effect); check with cardiology if recent stent" },
    { re: /\bwarfarin\b/i, level: "manage", what: "Warfarin: INR changes, check INR often" },
    { re: /tacrolimus|cyclosporine|ciclosporin|sirolimus|everolimus/i, level: "manage", what: "Calcineurin / mTOR inhibitor: very large rise; transplant team and drug levels needed (often remdesivir instead)" },
    { re: /\bcolchicine\b/i, level: "manage", what: "Colchicine: toxicity; hold (avoid with kidney or liver impairment)" },
    { re: /\b(quetiapine)\b/i, level: "manage", what: "Quetiapine: reduce to 1/6 of the dose or hold" },
    { re: /\b(midazolam|triazolam)\b/i, level: "manage", what: "Midazolam / triazolam: prolonged sedation (oral midazolam: avoid)" },
    { re: /\b(fentanyl|oxycodone|methadone|hydrocodone|tramadol)\b/i, level: "manage", what: "Opioid (fentanyl, oxycodone, methadone): more sedation, monitor or reduce" },
    { re: /\b(sildenafil|tadalafil|vardenafil)\b/i, level: "manage", what: "PDE5 inhibitor: hypotension (avoid if used for pulmonary hypertension)" },
    { re: /\b(salmeterol|vilanterol|formoterol)\b/i, level: "manage", what: "Salmeterol (Advair): QT / tachycardia; short course is usually OK, watch (vilanterol / formoterol less affected)" },
    { re: /\b(alfuzosin|tamsulosin|silodosin)\b/i, level: "manage", what: "Alpha-blocker for the prostate: hypotension (alfuzosin: avoid)" },
    { re: /\b(diltiazem|verapamil|amlodipine|nifedipine|felodipine)\b/i, level: "manage", what: "Calcium channel blocker: hypotension, edema; reduce or hold" },
    { re: /\b(trazodone)\b/i, level: "manage", what: "Trazodone: more sedation, lower dose" },
    { re: /\b(ivabradine|ranolazine|eplerenone)\b/i, level: "manage", what: "Ivabradine / ranolazine / eplerenone: levels rise (avoid or hold)" },
    { re: /\b(digoxin)\b/i, level: "manage", what: "Digoxin: level rises, monitor" },
    { re: /ibrutinib|venetoclax|dasatinib|nilotinib|vincristine|vinblastine/i, level: "manage", what: "Cancer drug (ibrutinib, venetoclax, TKI, vinca): large rise, oncology / pharmacy" }];
  function paxDDI(meds) {
    const out = [];
    (meds || []).forEach((m) => DDI.forEach((d) => { if (d.re.test(m) && !out.some((o) => o.what === d.what)) out.push({ level: d.level, what: d.what, med: m }); }));
    return out.sort((a, b) => (a.level === b.level ? 0 : a.level === "avoid" ? -1 : 1));
  }

  /* ---------- the plan: one decision per row of the algorithm ----------
     x: { sev (from severity), risk (antiviralRisk), egfr, onsetDays, admitDays, improving, worsening48, bari (bariCI), bleed, infl, paxCI: {unmanageableDDI, esld},
          on: { dex, bari, toci, pax, rdv, therAC, proph } , pregnant } */
  function plan(x) {
    const L = x.sev.level, rows = {}, extra = [];
    const st = (status, text, why) => ({ status, text, why: why || "" }); // status: give | consider | not | done | stop | check
    // steroids
    if (L === "severe" || L === "critical") rows.steroid = x.on.dex ? st("done", DEX.replace("PO/IV", "PO/IV") + " (ordered)", "Finish 10 days or stop at discharge, whichever is sooner.") : st("give", DEX + " is recommended", "RECOVERY trial. Alternatives: " + DEX_ALT[0] + ".");
    else rows.steroid = x.on.dex ? st("stop", "Dexamethasone is ordered but steroids are NOT recommended in " + (L === "asymptomatic" ? "asymptomatic" : "mild-moderate") + " COVID", "Stop it unless it is for another reason (COPD / asthma exacerbation, other).") : st("not", "Steroids are NOT recommended in " + (L === "asymptomatic" ? "asymptomatic" : "mild-moderate") + " COVID");
    // immunomodulators
    if (L === "severe") {
      if (x.on.bari) rows.immuno = st("done", "Baricitinib ordered", "Up to 14 days or discharge; may stop early once off O2 (or continue if improvement is slow).");
      else if (x.infl.unknown) rows.immuno = st("check", "Check CRP and ferritin: baricitinib may be considered if CRP ≥ 50 mg/L or ferritin ≥ 1000 µg/L", "Baricitinib only when O2 is needed for COVID pneumonia (not heart failure, PE etc.).");
      else if (!x.infl.yes) rows.immuno = st("not", "Inflammatory markers not elevated (CRP < 50, ferritin < 1000): no immunomodulator", "Recheck if the patient worsens. Tocilizumab is not recommended on low-flow O2 (CTC prioritizes it for critical illness).");
      else if (x.bari.list.length) rows.immuno = st("give", TOCI + " (baricitinib contraindicated: " + x.bari.list.join(", ") + ")", "Elevated markers (" + x.infl.reasons.join(", ") + "). Algorithm: if baricitinib is contraindicated, use tocilizumab 400 mg IV x 1.");
      else { const b = baricitinibDose(x.egfr); rows.immuno = st(b.no ? "not" : "consider", b.dose + " may be considered", "Elevated markers: " + x.infl.reasons.join(", ") + (x.bari.missing.length ? ". Missing for the contraindication check: " + x.bari.missing.join(", ") : "") + (x.bari.caution ? ". " + x.bari.caution : "")); }
    } else if (L === "critical") {
      if (x.on.toci && x.on.bari) rows.immuno = st("done", "Tocilizumab given and baricitinib ordered", "Baricitinib up to 14 days or discharge.");
      else if (x.on.toci) rows.immuno = st(x.worsening && !x.bari.list.length ? "consider" : "done", "Tocilizumab given" + (x.worsening && !x.bari.list.length ? ": still worsening from inflammation, add " + baricitinibDose(x.egfr).dose + " (may be considered)" : ""), x.worsening ? (x.bari.list.length ? "Baricitinib contraindicated: " + x.bari.list.join(", ") : "Combination adds ~2.4% survival (RECOVERY).") : "If it deteriorates from ongoing inflammation and no contraindications, baricitinib may be added.");
      else if (x.on.bari) rows.immuno = st("consider", "On baricitinib and now critical: continue baricitinib, OR continue it AND give " + TOCI + ", OR stop baricitinib and give tocilizumab x 1", "Depends on the reason for deterioration, degree of inflammation, response to baricitinib, contraindications and gastric access.");
      else rows.immuno = st("give", TOCI + " is recommended (with dexamethasone)", "Only when life support is needed because of COVID (not bacterial infection, PE). Baricitinib is an alternative or add-on: " + baricitinibDose(x.egfr).dose + (x.bari.list.length ? " (contraindicated now: " + x.bari.list.join(", ") + ")" : "") + ".");
    } else rows.immuno = (x.on.bari || x.on.toci) ? st("stop", "Baricitinib / tocilizumab ordered but NOT recommended in asymptomatic, mild or moderate COVID") : st("not", "Baricitinib and tocilizumab are NOT recommended in asymptomatic, mild or moderate COVID");
    // antivirals
    if (L === "asymptomatic") rows.antiviral = st("not", "Antivirals are NOT recommended in asymptomatic COVID", "Do not repeat testing. Assess daily for 2-3 days for new symptoms.");
    else if (L === "mild") {
      if (x.on.pax || x.on.rdv) rows.antiviral = st("done", (x.on.pax ? "Nirmatrelvir/ritonavir" : "Remdesivir") + " ordered", "Patients started on antivirals should finish them.");
      else if (x.improving) rows.antiviral = st("not", "Improving on their own: do not treat", "Reflection point: assess the symptom trajectory.");
      else if (!x.risk.yes && !x.risk.consider) rows.antiviral = st("not", "Antivirals are NOT recommended: no significant risk factor for severe disease", "Most test-positive inpatients are not in hospital because of COVID.");
      else {
        const why = (x.risk.reasons.length ? "Risk: " + x.risk.reasons.join("; ") : "No listed risk factor, but " + x.risk.lowThreshold.join(" and ") + ": low threshold to treat") + ".";
        const late = (d) => x.onsetDays != null && x.onsetDays > d;
        const usePax = !x.paxCI.unmanageableDDI && !x.paxCI.esld;
        if (usePax) {
          const p = paxlovidDose(x.egfr);
          rows.antiviral = late(5) ? (late(7) ? st("not", "Symptom onset " + x.onsetDays + " days ago: past the 5-day window for nirmatrelvir/ritonavir and the 7-day window for remdesivir", why)
            : st("consider", "Day " + x.onsetDays + " of symptoms: past the 5-day Paxlovid window; remdesivir (within 7 days) is the option: " + remdesivirDose(x.egfr).dose, why))
            : st(x.risk.yes ? "give" : "consider", p.dose + (x.risk.yes ? " is recommended" : " (consider)") + " within 5 days of symptom onset", why + (x.onsetDays == null ? " Enter the symptom onset date." : "") + " Check interactions first (see the Paxlovid check).");
        } else {
          const rd = remdesivirDose(x.egfr);
          rows.antiviral = late(7) ? st("not", "Symptom onset " + x.onsetDays + " days ago: past the 7-day remdesivir window", why)
            : st(x.risk.yes ? "give" : "consider", rd.dose + (x.risk.yes ? " is recommended" : " (consider)") + " within 7 days of symptom onset", why + " Paxlovid not used: " + [x.paxCI.unmanageableDDI ? "unmanageable drug interaction" : "", x.paxCI.esld ? "end-stage liver disease" : ""].filter(Boolean).join(", ") + ".");
        }
      }
    } else if (L === "severe") {
      if (x.on.pax) rows.antiviral = st("stop", "Stop nirmatrelvir/ritonavir: the patient has progressed to severe disease");
      else if (x.on.rdv) rows.antiviral = st("done", "Remdesivir ordered: may complete a 5-day course", "Do not prolong or extend treatment.");
      else rows.antiviral = st("not", "Remdesivir is NOT recommended in severe COVID (non-formulary in BC)", "Expert consultation only if deteriorating within 48 h on first-line therapy, very high risk (e.g. elderly on rituximab) or recurrent / recalcitrant infection. BC differs here: NIH (final 2024), IDSA and Ontario Health recommend remdesivir for hospitalized patients on low-flow O2 (see Other guidelines).");
    } else rows.antiviral = (x.on.pax || x.on.rdv) ? st("stop", "Stop antivirals: critical COVID") : st("not", "Remdesivir is NOT recommended in critical COVID");
    // anticoagulation
    if (x.on.otherAC) rows.ac = st("done", "Already on a full-dose anticoagulant for another reason (" + x.on.otherAC + "): continue it, no added prophylaxis", L === "mild" || L === "asymptomatic" ? "Check interactions if an antiviral is started." : "Therapeutic anticoagulation for COVID is not needed on top of it.");
    else if (L === "severe") {
      if (x.on.therAC) rows.ac = st("done", "Therapeutic anticoagulation ordered", "Continue 14 days or until discharge, whichever is sooner; continue if the patient progresses to organ support and bleeding risk stays low.");
      else if (x.bleed.high) rows.ac = st("give", "Prophylactic-intensity LMWH for VTE prophylaxis (high bleeding risk: " + x.bleed.reasons.join(", ") + ")", x.on.proph ? "VTE prophylaxis is ordered." : "No VTE prophylaxis found in the orders.");
      else if (x.admitDays != null && x.admitDays > 3) rows.ac = st("give", "Prophylactic-intensity LMWH (therapeutic anticoagulation should start within 72 h of admission; day " + Math.floor(x.admitDays + 1) + " now)", x.on.proph ? "VTE prophylaxis is ordered." : "No VTE prophylaxis found in the orders.");
      else rows.ac = st("consider", "Therapeutic anticoagulation (LMWH preferred) may be considered: start within 72 h of admission, continue 14 days or until discharge", "No high-risk bleeding feature found (check the list). Benefit more likely with high D-dimer or other thrombosis risk; fewer thrombotic events, more bleeding, more organ-support-free days; no mortality difference." + (x.ddimer != null ? " D-dimer " + x.ddimer + "." : ""));
    } else if (L === "critical") {
      if (x.on.therAC) rows.ac = st("done", "Therapeutic anticoagulation already ordered: continue (14 days or until discharge) if bleeding risk is low", "Do NOT start therapeutic anticoagulation for COVID after > 48 h of organ support (harm).");
      else rows.ac = st("give", "Prophylactic-intensity LMWH for VTE prophylaxis is recommended", (x.on.proph ? "VTE prophylaxis is ordered. " : "No VTE prophylaxis found in the orders. ") + "Do not start therapeutic dosing for COVID in organ support (unless VTE or another indication).");
    } else rows.ac = st(x.on.proph ? "done" : "give", "No COVID-specific regimen: standard VTE prophylaxis for hospitalized patients", x.on.proph ? "VTE prophylaxis is ordered." : "No VTE prophylaxis found in the orders: check the usual VTE risk / bleeding risk.");
    // reflection points and warnings
    if (x.pregnant) extra.push(["urgent", "Pregnant: this algorithm is for ADULT, NON-PREGNANT patients. Use obstetrics / ID advice (baricitinib has limited pregnancy data)."]);
    if (x.age != null && x.age < 18) extra.push(["urgent", "Under 18: this algorithm is for adults."]);
    if ((L === "severe" || L === "critical") && x.worsening48) extra.push(["action", "Deteriorating within 48 h despite first-line therapy: seek expert consultation (ID) for additional options."]);
    if (x.risk.reasons.some((r) => /Severely/.test(r)) && (L === "severe" || L === "critical")) extra.push(["action", "Very high-risk host (e.g. elderly on rituximab, recurrent or recalcitrant infection): consider expert consultation (non-formulary remdesivir is an expert decision; benefit is unproven)."]);
    if (L === "asymptomatic") extra.push(["info", "Positive PCR can mean recovered infection or prolonged shedding. Do not repeat testing or use cycle thresholds to guide treatment."]);
    return { rows, extra };
  }

  /* ---------- already on treatment: follow-up by current severity ---------- */
  function followUp(L, on) {
    const a = [];
    if (L === "asymptomatic") a.push("Do not repeat testing. Assess daily for 2-3 days for symptoms or progression.");
    if (L === "mild" || L === "asymptomatic") {
      if (on.pax || on.rdv) a.push("Finish the antiviral course.");
      if (on.dex) a.push("Dexamethasone started for severe COVID: finish 10 days or stop at discharge, whichever is sooner (if it was started for mild disease, stop it).");
      if (on.bari) a.push("Baricitinib started for severe COVID who improved (off O2): may stop, or continue if improvement is slow.");
      if (on.therAC) a.push("Therapeutic anticoagulation started for severe COVID: continue 14 days or until discharge, whichever is sooner.");
    }
    if (L === "severe") {
      if (on.rdv) a.push("Remdesivir started earlier: may complete a 5-day course. Do not prolong or extend.");
      if (on.pax) a.push("Stop nirmatrelvir/ritonavir: progressed from mild-moderate to severe.");
      a.push("Do not repeat testing or use cycle thresholds to guide treatment.");
    }
    if (L === "critical") {
      if (on.pax || on.rdv) a.push("Stop antivirals.");
      if (on.bari) a.push("On baricitinib: continue it, continue it AND give tocilizumab x 1, or stop it and give tocilizumab x 1 (reason for deterioration, inflammation, response, contraindications, gastric access).");
      if (on.therAC) a.push("Therapeutic anticoagulation: continue if they progress (if bleeding risk stays low).");
    }
    return a;
  }

  const fmtD = (t) => (t ? new Date(t).toISOString().slice(0, 10) : "");
  const api = { severity, antiviralRisk, paxlovidDose, remdesivirDose, baricitinibDose, bariCI, bleeding, inflamed, paxDDI, plan, followUp, DEX, DEX_ALT, TOCI, DDI, DAY, fmtD, r1 };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else window.CovidRules = api;
})();
