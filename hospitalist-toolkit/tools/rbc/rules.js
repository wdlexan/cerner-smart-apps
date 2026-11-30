/* Red cell transfusion: when to give. Pure rules, no chart access. Hb in g/L. UNVERIFIED draft written by Claude from:
   AABB 2023 international RBC guideline (Carson, JAMA 2023), AABB 2025 AMI guideline (Ann Intern Med 2025), ACC/AHA 2025 ACS guideline,
   MINT (NEJM 2023), TRAIN (JAMA 2024), HEMOTION (NEJM 2024), ACG 2021 / International Consensus 2019 upper GI bleeding, Baveno VII,
   Choosing Wisely Canada (CSTM, CSIM, Canadian Hematology Society, palliative care) and Island Health "Using Blood Wisely". */
(function () {
  /* Each situation: threshold (g/L, transfuse below), how strong, source. "hbNotTrigger" = Hb is not what decides. */
  const SIT = {
    general:   { label: "Stable inpatient, no special situation", thr: 70, strength: "strong", src: "AABB 2023 (strong, moderate certainty); Choosing Wisely Canada; Island Health Using Blood Wisely" },
    cvd:       { label: "Pre-existing cardiovascular disease (CAD, prior MI, heart failure, stroke/PAD), stable now", thr: 80, strength: "conditional", src: "AABB 2023 (may choose 80 g/L in pre-existing cardiovascular disease)" },
    acs:       { label: "Acute MI / ACS this admission", thr: 100, strength: "conditional, low certainty", src: "AABB 2025 AMI guideline (liberal < 100 g/L); ACC/AHA 2025 ACS class 2b; MINT 2023 (primary outcome not significant, point estimates favoured liberal)" },
    ortho:     { label: "Orthopedic surgery / hip fracture", thr: 80, strength: "conditional", src: "AABB 2023 (80 g/L for orthopedic surgery, FOCUS trial); or symptoms" },
    cardsurg:  { label: "Cardiac surgery (recent)", thr: 75, strength: "conditional", src: "AABB 2023 (75 g/L, TRICS-III)" },
    icu:       { label: "ICU / septic shock, not bleeding", thr: 70, strength: "strong", src: "AABB 2023; TRICC, TRISS" },
    ugib:      { label: "Upper GI bleed (non-variceal), not in shock", thr: 70, strength: "conditional", src: "ACG 2021 (70 g/L; higher, about 80, with cardiovascular disease); International Consensus 2019 suggests 80 g/L" },
    varices:   { label: "Variceal bleed / cirrhosis with GI bleeding", thr: 70, cap: 90, strength: "consensus", src: "Baveno VII: transfuse at 70 g/L, aim 70-80 g/L; over-transfusion raises portal pressure and rebleeding (Villanueva NEJM 2013)" },
    brain:     { label: "Acute brain injury in ICU (TBI, SAH, ICH)", thr: 90, strength: "uncertain", src: "TRAIN 2024 (liberal < 90 g/L: fewer unfavourable neuro outcomes); HEMOTION 2024 (< 100 vs < 70: not significant). Neurocritical care decision" },
    heme:      { label: "Hematology / oncology inpatient (chemo, marrow failure, MDS, leukemia)", thr: 70, strength: "conditional", src: "AABB 2023 (70 g/L); Choosing Wisely Canada, Canadian Hematology Society" },
    bleeding:  { label: "Active major bleeding / hemorrhagic shock", thr: null, hbNotTrigger: true, strength: "-", src: "Hb lags in acute bleeding: transfuse by hemodynamics and blood loss; Massive Hemorrhage Protocol" },
    palliative:{ label: "Palliative / end of life", thr: null, hbNotTrigger: true, strength: "-", src: "Choosing Wisely Canada (palliative care): no arbitrary Hb threshold; only for symptoms, and only if a previous transfusion helped" },
    sickle:    { label: "Sickle cell disease", thr: null, hbNotTrigger: true, strength: "-", src: "Do not transfuse an uncomplicated pain crisis for the Hb alone; specific indications (acute chest, stroke, aplastic crisis, pre-op) and Hb cap about 100 g/L: hematology decides" }
  };
  const ORDER = ["acs", "brain", "cvd", "ortho", "cardsurg", "ugib", "varices", "icu", "heme", "bleeding", "palliative", "sickle"];

  /* Symptoms or signs of poor oxygen delivery: transfuse one unit even above the threshold (CWC: symptoms + Hb decide). */
  const SYMPTOMS = {
    chestpain: "Ischemic chest pain or new ischemic ECG changes",
    syncope: "Syncope or presyncope",
    ortho: "Orthostatic hypotension or tachycardia not settling with fluids",
    dyspnea: "Dyspnea at rest not explained by something else",
    hf: "New or worsening heart failure thought due to anemia",
    lactate: "Rising lactate / other signs of poor tissue oxygen delivery"
  };

  function pickThreshold(sel, userGeneral) {
    const keys = ORDER.filter((k) => sel[k]);
    const gen = Object.assign({}, SIT.general, { thr: userGeneral || 70 });
    if (userGeneral && userGeneral !== 70) gen.src = "Your general ward setting (" + userGeneral + " g/L). " + SIT.general.src + " use 70 g/L";
    let best = { key: "general", s: gen };
    keys.forEach((k) => { const s = SIT[k]; if (s.thr != null && s.thr > best.s.thr) best = { key: k, s }; });
    const special = keys.filter((k) => SIT[k].hbNotTrigger);
    const cap = keys.map((k) => SIT[k].cap).filter(Boolean)[0] || null;
    return { key: best.key, thr: best.s.thr, s: best.s, special, keys, cap };
  }

  /* Hb trend: last value and drop over the last 24 h */
  function trend(hbs, now) {
    if (!hbs || !hbs.length) return { last: null };
    const last = hbs[hbs.length - 1];
    const day = hbs.filter((x) => last.t - x.t <= 864e5 && x !== last);
    const max24 = day.length ? Math.max(...day.map((x) => x.v)) : null;
    const prev = hbs.length > 1 ? hbs[hbs.length - 2] : null;
    return { last, prev, drop24: max24 != null ? max24 - last.v : null, ageH: now ? (now - last.t) / 36e5 : null };
  }

  /* The decision. in: { hb, sel:{...situations}, sym:{...}, userGeneral, bleedingNow, drop24, unitsToday, hr, sbp, goals } */
  function decide(x) {
    const th = pickThreshold(x.sel || {}, x.userGeneral);
    const symList = Object.keys(SYMPTOMS).filter((k) => x.sym && x.sym[k]).map((k) => SYMPTOMS[k]);
    const out = { th, symList, level: "info", head: "", why: [], doList: [], cave: [] };
    const hb = x.hb;
    const sel = x.sel || {};
    if (sel.bleeding || x.bleedingNow) {
      out.level = "urgent";
      out.head = "Active bleeding: do not wait for the Hb";
      out.why.push("Hb falls late in acute bleeding (it needs hours to equilibrate). Decide on blood loss, heart rate, BP and ongoing losses.");
      out.doList.push("Unstable or ongoing major bleeding: activate the Massive Hemorrhage Protocol; give O-negative (females of child-bearing potential) / O-positive while crossmatch pending.",
        "Stop the bleeding: endoscopy / IR / surgery; reverse anticoagulants; tranexamic acid where indicated (trauma, PPH; not routine in GI bleed).",
        "Once bleeding is controlled, go back to the threshold below (" + th.thr + " g/L) and give one unit at a time.");
      if (th.cap) out.cave.push("Variceal bleeding: do not overshoot. Aim Hb 70-80 g/L; above that portal pressure and rebleeding rise.");
      return out;
    }
    if (sel.sickle) out.cave.push("Sickle cell disease: call hematology before transfusing. Do not transfuse a pain crisis for the Hb alone; keep Hb no higher than about 100 g/L (hyperviscosity); exchange transfusion for acute chest syndrome or stroke. Use phenotype-matched (extended-matched) red cells.");
    if (sel.palliative && !Object.keys(SYSKEYS(x.sym)).length) {
      out.level = "not";
      out.head = "Palliative: transfuse only for symptoms";
      out.why.push("Choosing Wisely Canada (palliative care): don't transfuse for a number when there are no symptoms, or if no benefit was felt from previous transfusions.");
      out.doList.push("Ask the patient: is breathlessness or fatigue bothering them, and did the last transfusion help, and for how long?", "Fit with goals of care; a transfusion visit may be a trade-off (time, IV, monitoring).");
      if (hb != null) out.why.push("Hb " + hb + " g/L.");
      return out;
    }
    if (hb == null) { out.head = "Enter or load a hemoglobin"; return out; }
    out.why.push("Threshold used: transfuse below " + th.thr + " g/L (" + th.s.label + "; " + th.s.strength + "). " + th.s.src + ".");
    if (th.keys.length > 1) out.why.push("Several situations ticked: the highest threshold is used.");
    if (x.drop24 != null && x.drop24 >= 20) out.cave.push("Hb fell " + x.drop24 + " g/L in 24 h: look for bleeding or hemolysis (stool, drains, hematoma, retroperitoneum; LDH, bilirubin, haptoglobin, retic, DAT) and recheck sooner.");
    if (hb < th.thr) {
      out.level = "give";
      out.head = "Transfuse 1 unit of red cells, then reassess";
      out.why.push("Hb " + hb + " g/L is below " + th.thr + " g/L.");
    } else if (symList.length) {
      out.level = "consider";
      out.head = "Above threshold, but symptomatic: 1 unit is reasonable";
      out.why.push("Hb " + hb + " g/L is at or above " + th.thr + " g/L, but: " + symList.join("; ") + ". Choosing Wisely: decide on symptoms and Hb together.");
      out.cave.push("Make sure the symptom is from anemia (ischemia, not sepsis, PE, fluid overload or arrhythmia) before transfusing.");
    } else if (hb < th.thr + 5) {
      out.level = "watch";
      out.head = "Close to the threshold: don't transfuse yet, recheck";
      out.why.push("Hb " + hb + " g/L, threshold " + th.thr + " g/L, no symptoms of poor oxygen delivery.");
      out.doList.push("Recheck Hb (sooner if falling), look for a cause, and treat iron / B12 / folate deficiency.");
    } else {
      out.level = "not";
      out.head = "Do not transfuse";
      out.why.push("Hb " + hb + " g/L is above " + th.thr + " g/L and no symptoms are ticked.");
      out.doList.push("Find and treat the cause of anemia (see Before you transfuse).");
    }
    if (th.cap && hb >= 70) out.cave.push("Variceal bleed / cirrhosis: target Hb 70-80 g/L; avoid transfusing above about 80-90 g/L.");
    if (th.key === "acs") out.cave.push("ACS threshold of 100 g/L is a conditional recommendation from low-certainty evidence (MINT's primary outcome was not significant). Watch volume status: TACO risk is higher in MI with heart failure.");
    if (th.key === "brain") out.cave.push("Brain injury threshold is uncertain (TRAIN positive, HEMOTION not significant): agree it with ICU / neurosurgery.");
    if (out.level === "give" || out.level === "consider") {
      out.doList.push("Give ONE unit (Choosing Wisely: single-unit in stable, non-bleeding patients), over 2-4 h (finish within 4 h of leaving the fridge).",
        "Recheck Hb and the patient before a second unit: each unit raises Hb by about 10 g/L in an average-sized adult who is not bleeding.");
      if (x.tacoRisk) out.doList.push("TACO risk (" + x.tacoRisk + "): run slowly (e.g. over 3-4 h), consider furosemide IV before or between units, watch O2, RR and BP during and after.");
      if (x.irradiate) out.doList.push("Order IRRADIATED red cells: " + x.irradiate + ".");
      out.doList.push("Informed consent for transfusion documented; group and screen current (sample validity is usually 72 h if transfused or pregnant in the last 3 months: check with the blood bank).");
      if (hb != null && th.thr) { const after = hb + 10; out.why.push("Expected Hb after 1 unit: about " + after + " g/L."); }
    }
    return out;
  }
  function SYSKEYS(sym) { const o = {}; Object.keys(SYMPTOMS).forEach((k) => { if (sym && sym[k]) o[k] = 1; }); return o; }

  /* TACO risk factors (Island Health: > 65, impaired cardiac or renal function -> slower rate and IV furosemide) */
  function taco(f) {
    const r = [];
    if (f.age != null && f.age > 65) r.push("age > 65");
    if (f.hf) r.push("heart failure");
    if (f.egfr != null && f.egfr < 30) r.push("eGFR " + f.egfr); else if (f.ckd) r.push("kidney disease");
    if (f.positiveBalance) r.push("positive fluid balance");
    if (f.o2) r.push("on oxygen");
    return r;
  }

  /* Irradiated components: purine analogues and related drugs, Hodgkin, stem cell transplant, ATG/alemtuzumab, congenital immunodeficiency */
  const IRR_DRUG = /fludarabine|cladribine|clofarabine|pentostatin|nelarabine|bendamustine|alemtuzumab|antithymocyte|\batg\b|thymoglobulin/i;
  const IRR_PROB = /hodgkin|stem cell transplant|bone marrow transplant|\bhsct\b|\bbmt\b|car.?t|severe combined immun|digeorge/i;
  function irradiate(meds, probs) {
    const d = [...new Set((meds || []).filter((m) => IRR_DRUG.test(m)).map((m) => m.split(" ")[0]))];
    const p = [...new Set((probs || []).filter((m) => IRR_PROB.test(m)))];
    const a = d.map((x) => x + " (purine analogue / lymphocyte-depleting drug)").concat(p);
    return a.length ? a.join("; ") : "";
  }

  /* Anemia work-up: send BEFORE the first unit (transfused cells confuse iron studies, B12/folate, retic, hemolysis tests) */
  function workup(lab) {
    const L = (k) => lab[k] != null;
    const rows = [];
    const add = (name, have, val, need, read) => rows.push({ name, have, val, need, read });
    add("Ferritin", L("ferritin"), lab.ferritin, "yes", lab.ferritin != null ? (lab.ferritin < 30 ? "Iron deficiency" : lab.ferritin < 100 ? "Iron deficiency likely if inflamed or TSAT < 20%" : "Not iron deficient unless TSAT < 20% with inflammation (CKD, heart failure)") : "");
    add("Transferrin saturation", L("tsat"), lab.tsat, "yes", lab.tsat != null ? (lab.tsat < 20 ? "Low: iron-restricted" : "Normal") : "");
    add("MCV", L("mcv"), lab.mcv, "yes", lab.mcv != null ? (lab.mcv < 80 ? "Microcytic: iron, thalassemia, chronic disease" : lab.mcv > 100 ? "Macrocytic: B12/folate, alcohol, liver, drugs, MDS, retic" : "Normocytic: chronic disease, CKD, bleeding, hemolysis, marrow") : "");
    add("Reticulocytes", L("retic"), lab.retic, "yes", lab.retic != null ? (lab.retic > 100 ? "High: bleeding or hemolysis" : "Low or normal: production problem") : "");
    add("B12", L("b12"), lab.b12, "if macrocytic or unclear", lab.b12 != null ? (lab.b12 < 150 ? "Low" : lab.b12 < 220 ? "Borderline: check methylmalonic acid" : "Normal") : "");
    add("Folate", L("folate"), lab.folate, "if macrocytic or poor intake", "");
    add("Creatinine / eGFR", L("egfr") || L("cr"), lab.egfr != null ? "eGFR " + lab.egfr : lab.cr, "yes", lab.egfr != null && lab.egfr < 30 ? "CKD: ESA may help (nephrology) once iron replete" : "");
    add("Hemolysis (LDH, bilirubin, haptoglobin, DAT)", L("ldh") || L("hapto"), [lab.ldh != null ? "LDH " + lab.ldh : "", lab.hapto != null ? "hapto " + lab.hapto : ""].filter(Boolean).join(", "), "if Hb falling without bleeding, or high retic", lab.hapto != null && lab.hapto < 0.3 ? "Low haptoglobin: hemolysis likely" : "");
    return rows;
  }

  /* Reference table: indications by situation */
  const REF = [
    ["Most stable inpatients (medical, surgical, ICU, oncology)", "< 70 g/L", "AABB 2023 strong rec; Choosing Wisely Canada; Island Health. Younger, well patients may tolerate 60 g/L."],
    ["Pre-existing cardiovascular disease (stable CAD, heart failure, prior stroke)", "< 80 g/L", "AABB 2023 conditional. Island Health: Hb 80-90 'likely inappropriate unless clear signs and symptoms'."],
    ["Acute MI / ACS now", "< 100 g/L (consider)", "AABB 2025 AMI guideline: liberal strategy, conditional, low certainty. ACC/AHA 2025: class 2b 'may be reasonable'. MINT: death or MI 16.9% vs 14.5%, not significant."],
    ["Hip fracture / orthopedic surgery", "< 80 g/L or symptoms", "FOCUS: liberal (100) no better for function or death. AABB 2023."],
    ["Cardiac surgery", "< 75 g/L", "TRICS-III: restrictive non-inferior."],
    ["Septic shock / ICU", "< 70 g/L", "TRISS, TRICC."],
    ["Upper GI bleed, non-variceal", "< 70 g/L (80 with CVD)", "ACG 2021; Villanueva 2013 (restrictive: lower mortality and rebleeding). International Consensus 2019: 80 g/L."],
    ["Variceal bleed", "< 70 g/L, target 70-80", "Baveno VII. Over-transfusion increases portal pressure."],
    ["Acute brain injury in ICU (TBI, SAH, ICH)", "Uncertain: often < 90 g/L", "TRAIN 2024 favoured < 90; HEMOTION 2024 not significant (< 100 vs < 70). ICU / neurosurgery decision."],
    ["Active major bleeding / shock", "Hb not the trigger", "Massive Hemorrhage Protocol; balanced products; stop the source."],
    ["Chronic transfusion-dependent (MDS, marrow failure) outpatients", "Individual: symptoms and quality of life, often 70-80", "Hematology plan; watch iron overload (ferritin) after about 20 units."],
    ["Palliative / end of life", "Symptoms only", "CWC palliative care: only if symptoms and previous transfusions helped."],
    ["Sickle cell disease", "Specific indications", "Not for pain crisis alone; acute chest, stroke, aplastic crisis, pre-op: hematology. Keep Hb about 100 or less."],
    ["Pregnancy / postpartum", "Obstetric guidance", "Postpartum, stable: iron (IV) first; transfuse for symptoms or Hb < 70. Involve obstetrics."],
    ["Iron, B12 or folate deficiency, stable", "Treat the cause", "Choosing Wisely Canada: don't transfuse if another therapy (e.g. IV iron) would work."]];

  const api = { SIT, ORDER, SYMPTOMS, pickThreshold, trend, decide, taco, irradiate, workup, REF };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else window.RbcRules = api;
})();
