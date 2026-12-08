/* Watch-ahead > "Pre-Code Rapid Response": four-tab bedside guide for the unexplained deterioration that precedes a code.
   Data (PRECODE_TABS) + UI in one classic script (window.PreCode + module.exports for Node tests).
   - Reads the open patient through TKNoteBridge (admissionText + dailyNoteText + problems + meds) on load and on every tk-context-ready event,
     and marks a card "Active risk" when (a) a pre-code decline rule (js/decline-rules.js, category "precode", guide "<tab>:<card>") fires, or
     (b) one of the card's own phrases is in the notes (negation / rule-out aware, js/module-deep-links.js).
   - "Insert Rapid Response Plan into B.V.S.H.B." writes the ticked cards as plain bullets (no "Treat:" prefix, no parentheses) with TKNoteBridge.applyToDailyNote.
   - The Decline Watch card button "Bedside checklist" opens this tab with localStorage 'tk_watch_guide' = "<tab>:<card>|<time>".
   Unverified decision support: own wording, check local protocols. Step text must stay free of parentheses (they are stripped on insert). */
(function (root) {
  "use strict";
  var T = function (id, title, kw, tell, steps) { return { id: id, title: title, kw: kw, tell: tell, steps: steps }; };
  var PRECODE_TABS = [
    { n: 1, label: "1 Hypoxia / dyspnea", head: "Unexplained hypoxia or dyspnea", cards: [
      T("scape", "SCAPE: sympathetic crashing acute pulmonary edema", ["flash pulmonary edema", "flash pulmonary oedema", "SCAPE", "acute pulmonary edema", "acute pulmonary oedema", "hypertensive emergency"],
        "Abrupt breathlessness, SBP often above 180, bilateral crackles, pink frothy sputum, looks wet",
        ["Sit upright and start BiPAP or high flow now", "Give high dose nitroglycerin early: sublingual or IV bolus then infusion", "Diuretic is second line and is not the main treatment", "Look for the trigger: ACS, new valve lesion, renal artery stenosis, missed dialysis", "ECG, troponin, bedside echo, call ICU early"]),
      T("pe", "Pulmonary embolism", ["pulmonary embolism", "pulmonary embolus", "DVT", "deep vein thrombosis", "massive PE", "submassive PE"],
        "Sudden hypoxia with clear lungs, tachycardia, pleuritic pain, leg swelling, recent surgery or immobility, RV strain on echo",
        ["Check bedside echo for RV dilatation and ECG for strain", "Start therapeutic heparin now if no contraindication and probability is high", "CT pulmonary angiogram once stable enough to travel", "If hypotensive or arrest: call PERT or ICU for systemic lysis or thrombectomy", "Avoid large fluid boluses if the RV is dilated"]),
      T("plug", "Mucus plug or lobar collapse", ["mucus plug", "mucous plug", "lobar collapse", "atelectasis", "tracheostomy", "thick secretions"],
        "Sudden desaturation after sputum retention, unilateral absent breath sounds, tracheal shift toward the lesion, high airway pressures if ventilated",
        ["Suction deeply and check the tube or inner cannula is patent", "Chest physiotherapy, nebulized saline or acetylcysteine, cough assist", "Portable chest x-ray for lobar collapse", "Bronchoscopy if no response within one hour or if collapse persists", "Humidify and review sedation that suppresses cough"]),
      T("ptx", "Pneumothorax: tension until proven otherwise", ["pneumothorax", "tension pneumothorax", "subcutaneous emphysema", "chest tube", "thoracentesis"],
        "Sudden hypoxia and hypotension after a line, tap, biopsy or positive pressure, absent breath sounds, tracheal deviation, distended neck veins",
        ["Do not wait for an x-ray if unstable: needle or finger decompression", "Second intercostal space midclavicular or fifth space anterior axillary line", "Then chest tube and confirm with x-ray", "Stop positive pressure ventilation until decompressed if possible"]),
      T("tralitaco", "TRALI vs TACO after transfusion", ["TRALI", "TACO", "transfusion reaction", "transfusion related", "transfusion-related"],
        "Dyspnea and hypoxia within six hours of a blood product. TACO: high BP, JVP up, BNP up, responds to diuretic. TRALI: fever, low or normal BP, BNP normal, no response to diuretic",
        ["Stop the transfusion and keep the bag and line", "Call the blood bank and report a suspected transfusion reaction", "Check BNP, chest x-ray and bedside echo", "TACO: sit up, oxygen, IV diuretic", "TRALI: supportive oxygen or ventilation, avoid diuretic if hypotensive", "Check for ABO mismatch and sepsis from a contaminated unit"]),
      T("neuromuscular", "Silent neuromuscular respiratory failure", ["myasthenia", "myasthenia gravis", "myasthenic crisis", "Guillain-Barre", "Guillain-Barré", "GBS", "weak cough", "staccato speech"],
        "Shallow breathing, weak cough, orthopnea, trouble swallowing, cannot count to 20 in one breath. SpO2 stays normal until late and CO2 rises",
        ["Order bedside NIF and FVC now and repeat every 2 to 4 hours", "Do not rely on SpO2; get a blood gas", "Intubate early if NIF is weaker than minus 20 to minus 30, FVC below 15 to 20 mL per kg, or bulbar failure", "Move to ICU or step down monitoring", "Stop drugs that worsen myasthenia: fluoroquinolones, aminoglycosides, magnesium, macrolides", "Neurology for plasma exchange or IVIG"]),
      T("co2", "CO2 narcosis", ["COPD", "OSA", "obstructive sleep apnea", "emphysema", "somnolence", "hypercapnia", "hypercapnic", "CO2 retention"],
        "Drowsy or hard to wake in a CO2 retainer on sedatives or high flow oxygen, flapping tremor, morning headache, SpO2 above 94 on oxygen",
        ["Titrate oxygen to SpO2 88 to 92 percent", "VBG or ABG now and repeat in one to two hours", "Hold opioids, benzodiazepines and other sedatives; consider naloxone titrated slowly", "BiPAP if pH below 7.35 with high CO2", "Call ICU if pH below 7.25 or falling consciousness"]),
      T("leukostasis", "Leukostasis", ["leukostasis", "hyperleukocytosis", "blasts", "circulating blasts", "hyperviscosity"],
        "WBC above 100 or circulating blasts with new hypoxia, confusion, headache or visual change",
        ["Urgent hematology consult now", "Avoid PRBC transfusion until cytoreduction because it raises viscosity", "Hydrate and start cytoreduction as directed by hematology, often hydroxyurea", "Manage tumor lysis risk: allopurinol or rasburicase, check K, PO4, Ca, uric acid", "Consider leukapheresis; ICU level monitoring"]),
      T("procedure", "Post-procedure red flags", ["central line", "thoracentesis", "ERCP", "tracheostomy", "PEG", "sentinel bleed", "subcutaneous emphysema"],
        "New hypoxia, shock, bleeding, crepitus or abdominal pain hours after a line, tube or endoscopic procedure",
        ["Rule out tension pneumothorax, air embolism, perforation and fistula immediately", "Air embolism: left lateral decubitus, 100 percent oxygen, clamp or remove the line", "Perforation or peritoneal pain: CT, NPO, broad antibiotics, call surgery", "Tracheostomy bleeding or sentinel bleed: call ENT or surgery urgently, overinflate the cuff, hold pressure", "Chest x-ray and check hemoglobin"])
    ] },
    { n: 2, label: "2 Hypotension / shock", head: "Unexplained hypotension or shock", cards: [
      T("sepsis", "Occult sepsis", ["sepsis", "septic shock", "bacteremia", "urosepsis", "cholangitis", "necrotizing fasciitis", "necrotising fasciitis", "toxic megacolon", "compartment syndrome"],
        "Low BP with a hidden source: biliary, urinary, line, abdominal, skin. Elderly and immunosuppressed may be afebrile",
        ["Lactate, two sets of blood cultures, CBC, creatinine, bilirubin", "Antibiotics within one hour of recognition", "30 mL per kg crystalloid if hypotensive or lactate 4 or more, reassess often", "Start norepinephrine if MAP stays below 65 after fluids", "Examine skin, lines, abdomen, perineum and urine for the source", "Imaging and source control early: cholangitis needs drainage, necrotizing infection needs surgery"]),
      T("bleed", "Retroperitoneal or occult GI bleed", ["retroperitoneal", "retroperitoneal hematoma", "GI bleed", "melena", "hematochezia", "enoxaparin", "apixaban", "rivaroxaban", "warfarin"],
        "Falling BP and Hb on anticoagulation or after a procedure, flank, back or groin pain, no visible blood",
        ["Two large bore IVs, type and screen, crossmatch, repeat Hb", "Hold anticoagulants and antiplatelets and consider reversal", "CT angiography once resuscitated", "Transfuse for hemorrhagic shock and activate massive transfusion if needed", "Call IR, surgery or GI early"]),
      T("adrenal", "Adrenal crisis", ["adrenal crisis", "adrenal insufficiency", "Addison", "chronic steroid", "chronic steroids", "etomidate"],
        "Refractory hypotension, vomiting, abdominal pain, hyponatremia, hyperkalemia, hypoglycemia in someone on long term steroids or with missed doses",
        ["Hydrocortisone 100 mg IV immediately without waiting for cortisol", "Normal saline bolus and dextrose if hypoglycemic", "Draw random cortisol and ACTH before the steroid if it does not delay it", "Look for the precipitant: infection, surgery, missed steroid dose", "Continue hydrocortisone 50 mg every 6 hours"]),
      T("rv", "RV failure", ["pulmonary hypertension", "pulmonary HTN", "cor pulmonale", "massive PE", "RV failure", "right heart failure"],
        "Low BP with raised JVP, clear lungs, dilated RV on echo, worse after fluid boluses",
        ["Avoid aggressive IV fluid boluses", "Start early vasopressor support: norepinephrine or vasopressin to keep the RV perfused", "Fix oxygenation and acidosis, avoid high PEEP", "Correct the cause: PE lysis, arrhythmia, hypoxia", "Call ICU and cardiology early"]),
      T("tamponade", "Cardiac tamponade", ["tamponade", "cardiac tamponade", "pericardial effusion", "post cardiac surgery"],
        "Hypotension, tachycardia, muffled heart sounds, raised JVP, pulsus paradoxus, small voltage on ECG",
        ["Bedside echo now", "Urgent pericardiocentesis or surgical drainage", "Give fluid while arranging drainage", "Avoid diuretics, vasodilators and intubation with positive pressure until drained if possible", "Call cardiology or cardiac surgery"]),
      T("anaphylaxis", "Anaphylaxis", ["anaphylaxis", "anaphylactic", "allergic reaction"],
        "Hypotension with hives, wheeze, swelling or vomiting minutes after a drug, contrast, blood or food",
        ["Stop the trigger", "Epinephrine 0.5 mg IM into the lateral thigh now, repeat every 5 minutes if needed", "Lie flat with legs up, oxygen, large bore IV and rapid saline", "Epinephrine infusion if refractory", "Observe for biphasic reaction and check tryptase"])
    ] },
    { n: 3, label: "3 Fever / agitation / autonomic", head: "Fever, agitation and autonomic surge", cards: [
      T("dts", "Delirium tremens", ["delirium tremens", "alcohol withdrawal", "CIWA", "withdrawal seizure"],
        "Day 2 to 4 after the last drink with agitation, tremor, sweating, hallucinations, tachycardia and fever",
        ["Symptom triggered or front loaded benzodiazepines, escalate quickly", "Give IV thiamine before any dextrose", "Replete magnesium, potassium and phosphate", "ICU if needing repeated high doses or phenobarbital", "Rule out other causes: sepsis, head injury, hypoglycemia"]),
      T("serotonin", "Serotonin syndrome", ["serotonin syndrome", "serotonin toxicity", "clonus", "linezolid", "tramadol"],
        "Rapid onset after a serotonergic drug combination with clonus, hyperreflexia, tremor, diaphoresis, diarrhea and fever",
        ["Check ankle and ocular clonus and reflexes", "Stop all serotonergic agents including linezolid, fentanyl, tramadol and ondansetron", "Benzodiazepines for agitation and IV fluids", "Cool and consider cyproheptadine", "Check CK, VBG and creatinine"]),
      T("nms", "Neuroleptic malignant syndrome", ["neuroleptic malignant", "neuroleptic malignant syndrome", "lead pipe rigidity", "lead-pipe rigidity", "rigidity"],
        "Days after a dopamine blocker or missed levodopa with lead pipe rigidity, fever, altered mental state and high CK",
        ["Stop the dopamine blocker or restart the held levodopa", "Aggressive IV hydration and cooling", "CK, creatinine, potassium and urine myoglobin", "Benzodiazepines; discuss dantrolene or bromocriptine with ICU", "Transfer to a monitored bed"]),
      T("thyroid", "Thyroid storm or myxedema coma", ["thyroid storm", "thyrotoxic storm", "thyrotoxicosis", "myxedema", "myxoedema", "myxedema coma"],
        "Storm: high fever, severe tachycardia or AF, agitation, vomiting, jaundice after a trigger. Myxedema coma is the opposite: hypothermia, bradycardia, hypoventilation",
        ["Thyroid storm: propranolol for rate control, thionamide such as PTU, hydrocortisone, then iodine one hour after the thionamide", "Cool, hydrate and correct the precipitant", "Myxedema coma: IV levothyroxine plus hydrocortisone first, warm slowly, support ventilation", "Check TSH, free T4, glucose and cultures", "ICU"]),
      T("baclofen", "Baclofen withdrawal", ["baclofen withdrawal", "intrathecal baclofen", "baclofen pump"],
        "Missed oral doses or pump failure with rebound spasticity, itching, fever, agitation and hypotension, can mimic sepsis or NMS",
        ["Restart baclofen at the previous dose now, orally or by enteral tube", "Benzodiazepines while rebuilding the dose", "Pump problem: call the implanting team the same day", "ICU for severe or autonomic features", "Check CK and cultures"]),
      T("dysreflexia", "Autonomic dysreflexia", ["autonomic dysreflexia", "spinal cord injury", "quadriplegia", "tetraplegia"],
        "Spinal injury at T6 or above with sudden severe hypertension, pounding headache, sweating above the lesion, bradycardia",
        ["Sit the patient upright and loosen tight clothing", "Check the bladder first: flush or replace a blocked catheter", "Then check the bowel and skin", "If SBP stays above 150: nitroglycerin paste or nifedipine", "Monitor BP every 2 to 5 minutes until resolved"])
    ] },
    { n: 4, label: "4 Airway / neuro / drug", head: "Airway, neurologic and drug crises", cards: [
      T("angioedema", "ACE inhibitor angioedema", ["angioedema", "angio-oedema"],
        "Lip, tongue or floor of mouth swelling without hives on an ACE inhibitor, voice change, drooling, stridor",
        ["Stop the ACE inhibitor", "Assess the airway now and call anesthesia or ENT early", "Awake fiberoptic intubation or surgical airway kit at the bedside if tongue or larynx involved", "Sit upright and give high flow oxygen", "Epinephrine, steroids and antihistamines may not work; icatibant or C1 inhibitor if available", "Admit to a monitored bed"]),
      T("posterior", "Posterior circulation stroke", ["posterior stroke", "posterior circulation", "basilar", "vertebrobasilar", "cerebellar stroke", "diplopia"],
        "Vertigo, vomiting, gait ataxia, diplopia or drowsiness. Early CT is often normal",
        ["Stroke code if new focal signs or inability to walk", "HINTS exam only if continuous vertigo with nystagmus and an experienced examiner", "CT angiography of head and neck and MRI with DWI", "Watch for drowsiness from brainstem or cerebellar swelling and call neurosurgery", "Hold antihypertensives unless directed; keep NPO until swallow screen"]),
      T("last", "Local anesthetic systemic toxicity", ["local anesthetic toxicity", "local anaesthetic toxicity", "nerve block", "bupivacaine", "lidocaine infusion"],
        "Perioral numbness, metallic taste, seizure or arrhythmia minutes after a block or infiltration",
        ["Stop the injection and call for help", "Airway and oxygen, benzodiazepine for seizure", "20 percent lipid emulsion 1.5 mL per kg bolus then infusion", "Avoid vasopressin, calcium channel blockers, beta blockers and lidocaine", "Reduce epinephrine doses to under 1 microgram per kg; ICU"]),
      T("mala", "MALA and renal drug accumulation", ["metformin", "digoxin", "lithium", "morphine", "lactic acidosis"],
        "Falling GFR on metformin, digoxin, lithium or morphine with acidosis, high lactate, confusion, bradycardia or narcosis",
        ["Hold the drug immediately", "VBG and lactate if on metformin", "Check drug levels for digoxin and lithium and a 12 lead ECG", "Call nephrology early for dialysis in severe metformin acidosis or lithium toxicity", "Morphine narcosis: switch to hydromorphone or fentanyl and give naloxone if needed", "Digoxin toxicity: digoxin Fab and correct potassium"]),
      T("pituitary", "Pituitary apoplexy", ["pituitary apoplexy", "pituitary adenoma", "pituitary hemorrhage"],
        "Sudden severe headache, visual loss or ophthalmoplegia, hypotension and hyponatremia in a patient with a pituitary lesion or on anticoagulants",
        ["Hydrocortisone 100 mg IV immediately", "Urgent MRI or CT of the pituitary", "Call neurosurgery and endocrinology", "Check sodium, glucose, and visual fields", "Replace fluids and watch for diabetes insipidus"]),
      T("refeeding", "Refeeding and Wernicke", ["malnutrition", "anorexia", "anorexia nervosa", "alcohol withdrawal", "refeeding", "refeeding syndrome", "Wernicke"],
        "Depleted patient starting feeds or dextrose with falling PO4, K and Mg, confusion, ataxia or ophthalmoplegia",
        ["Give IV thiamine 200 to 500 mg before dextrose", "Replete PO4, K and Mg", "Start feeds slowly at 10 to 15 kcal per kg per day and increase", "Check electrolytes twice daily for the first three days", "Monitor ECG for arrhythmia"])
    ] }
  ];
  var byId = {}; PRECODE_TABS.forEach(function (t) { t.cards.forEach(function (c) { c.tab = t.n; byId[t.n + ":" + c.id] = c; }); });
  var norm = function (s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); };
  /* plain bullet: no "Treat:" prefix, no parentheses */
  function clean(s) {
    s = norm(s).replace(/^[-•*–·]+\s*/, "").replace(/^treat(?:ment)?s?\s*[:\-–]\s*/i, "");
    for (var i = 0; i < 6 && /\([^()]*\)/.test(s); i++) s = s.replace(/\s*\(([^()]*)\)/g, function (m, inner) { inner = norm(inner); return inner && /\d/.test(inner) ? ", " + inner : ""; });
    return s.replace(/[()]/g, "").replace(/\s+([,.;:])/g, "$1").replace(/,(\s*,)+/g, ",").replace(/^[\s,;:]+/, "").replace(/\s{2,}/g, " ").trim();
  }
  /* which cards are active for this text: { "<tab>:<id>": { by: "rule"|"phrase", why: [labels], severity } } */
  function detect(text, medsText) {
    var out = {}, t = String(text || ""); if (!norm(t)) return out;
    var DW = root.DW, DR = root.DeclineRules, ML = root.HTModuleLinks;
    if (DW && DW.evaluate && DR) {
      try {
        DW.evaluate(DR.getDeclineRules().filter(function (r) { return r.category === "precode"; }), { text: t, meds: medsText || "" }).forEach(function (x) {
          var g = x.rule.guide; if (g && byId[g]) out[g] = { by: "rule", why: x.matches.map(function (m) { return m.label; }), rule: x.rule.title, severity: x.rule.severity };
        });
      } catch (e) {}
    }
    if (ML && ML.scan) {
      PRECODE_TABS.forEach(function (tb) { tb.cards.forEach(function (c) {
        var k = tb.n + ":" + c.id; if (out[k]) return;
        var h = ML.scan(t, [{ id: k, kw: c.kw, rx: [] }]); if (h.length) out[k] = { by: "phrase", why: ["“" + String(h[0].kw).toLowerCase() + "”"], severity: "watch" };
      }); });
    }
    return out;
  }
  /* plan bullets for a set of card keys; with several cards each bullet is prefixed by the card title */
  function planFor(keys) {
    keys = (keys || []).filter(function (k) { return byId[k]; });
    var multi = keys.length > 1, bullets = [];
    keys.forEach(function (k) { var c = byId[k]; c.steps.forEach(function (s) { var b = clean(s); if (b) bullets.push(multi ? clean(c.title) + ": " + b : b); }); });
    var seen = {}; bullets = bullets.filter(function (b) { var n = b.toLowerCase(); if (seen[n]) return false; seen[n] = 1; return true; });
    return { problem: keys.length === 1 ? clean(byId[keys[0]].title) : "Pre-code rapid response", bullets: bullets };
  }
  var api = { PRECODE_TABS: PRECODE_TABS, byId: byId, detect: detect, planFor: planFor, clean: clean };
  root.PreCode = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined" || !document.getElementById("precodeBox")) return;

  /* ---------------- UI ---------------- */
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var st = { tab: 1, ticked: {}, touched: {}, active: {}, focus: "", ctx: null };
  var box = document.getElementById("precodeBox");
  var css = document.createElement("style");
  css.textContent = ".pcTabs{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.pcTabs button{border-radius:16px;padding:5px 12px}.pcTabs button[aria-selected=true]{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}" +
    ".pcTabs .pcn{display:inline-block;min-width:16px;padding:0 5px;margin-left:5px;border-radius:9px;background:#dc2626;color:#fff;font-size:11px;font-weight:700}" +
    ".pcCard{border:1px solid var(--line);border-left-width:5px;border-radius:8px;margin:6px 0;background:var(--card)}.pcCard.on{border-left-color:#dc2626;background:var(--hi-bg)}.pcCard.on.amber{border-left-color:#d97706;background:var(--med-bg)}" +
    ".pcCard>summary{cursor:pointer;list-style:none;padding:8px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.pcCard>summary::-webkit-details-marker{display:none}.pcCard .pcb{padding:0 12px 10px}" +
    ".pcAct{font-size:11px;font-weight:700;padding:2px 8px;border-radius:10px;background:#dc2626;color:#fff}.pcAct.amber{background:#d97706}.pcTell{font-size:13px;color:var(--muted);margin:2px 0 4px}.pcCard.focus{outline:2px solid var(--accent)}" +
    ".pcBar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}.pcMsg{font-size:12.5px}.pcMsg.ok{color:var(--ok-ink)}";
  document.head.appendChild(css);

  function keysOf(tab) { return PRECODE_TABS[tab - 1].cards.map(function (c) { return tab + ":" + c.id; }); }
  function isTicked(k) { return st.touched[k] ? !!st.ticked[k] : !!st.active[k]; }   // active cards start ticked until the user decides
  function tickedKeys() { var o = []; PRECODE_TABS.forEach(function (t) { keysOf(t.n).forEach(function (k) { if (isTicked(k)) o.push(k); }); }); return o; }
  function draw() {
    var cnt = {}; PRECODE_TABS.forEach(function (t) { cnt[t.n] = keysOf(t.n).filter(function (k) { return st.active[k]; }).length; });
    var tab = PRECODE_TABS[st.tab - 1], c = st.ctx, na = Object.keys(st.active).length,
      ps = c && c.hasPatient ? "Notes read for " + esc((c.patient && c.patient.name) || "the open patient") + ": " + (na ? na + " matching risk" + (na > 1 ? "s" : "") + " highlighted" : "no pre-code phrases found") : "No Rounding Notebook patient open: cards are a general reference";
    box.innerHTML = '<div class="muted">' + ps + ". Cards marked Active risk are ticked for the plan; tick or untick any card.</div>" +
      '<div class="pcTabs" role="tablist">' + PRECODE_TABS.map(function (t) { return '<button type="button" role="tab" data-tab="' + t.n + '" aria-selected="' + (t.n === st.tab) + '">' + esc(t.label) + (cnt[t.n] ? '<span class="pcn">' + cnt[t.n] + "</span>" : "") + "</button>"; }).join("") + "</div>" +
      '<h3 style="margin:4px 0 2px;font-size:14px">' + esc(tab.head) + "</h3>" +
      tab.cards.map(function (cd) {
        var k = tab.n + ":" + cd.id, a = st.active[k], amber = a && a.severity === "watch";
        return '<details class="pcCard' + (a ? " on" + (amber ? " amber" : "") : "") + (st.focus === k ? " focus" : "") + '" id="pc-' + tab.n + "-" + cd.id + '"' + (a || st.focus === k ? " open" : "") + '><summary><input type="checkbox" data-k="' + k + '"' + (isTicked(k) ? " checked" : "") + ' onclick="event.stopPropagation()" aria-label="Include in plan"><b>' + esc(cd.title) + "</b>" +
          (a ? '<span class="pcAct' + (amber ? " amber" : "") + '">' + (amber ? "AMBER" : "RED") + ' Active risk</span><span class="muted">' + esc(a.why.slice(0, 3).join(", ")) + "</span>" : "") + '</summary><div class="pcb"><div class="pcTell"><b>Clues:</b> ' + esc(cd.tell) + "</div><ul>" + cd.steps.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ul></div></details>";
      }).join("") +
      '<div class="pcBar"><button type="button" class="primary" id="pcIns">Insert Rapid Response Plan into B.V.S.H.B.</button><span class="muted" id="pcN"></span><span class="pcMsg" id="pcMsg"></span></div>';
    count();
  }
  function count() { var n = tickedKeys().length, el = document.getElementById("pcN"); if (el) el.textContent = n + " card" + (n === 1 ? "" : "s") + " ticked"; }
  function refresh(ctx) {
    st.ctx = ctx || (root.TKNoteBridge && root.TKNoteBridge.getContext && root.TKNoteBridge.getContext()) || null; var c = st.ctx, text = "", meds = "";
    if (c && c.hasPatient) {
      text = [c.admissionText, c.dailyNoteText, (c.problems || []).map(function (p) { return p && (p.text || p); }).join("\n"), c.pmhx].filter(Boolean).join("\n");
      meds = (Array.isArray(c.meds) ? c.meds : []).map(function (m) { return typeof m === "string" ? m : (m && (m.name || m.text)) || ""; }).join("\n");
    }
    st.active = detect(text, meds); draw(); provide();
  }
  function provide() { if (root.TKNoteBridge && root.TKNoteBridge.setPlan) root.TKNoteBridge.setPlan({ problem: "Pre-code rapid response", plan: function () { return planFor(tickedKeys()); } }); }
  function insert() {
    var pl = planFor(tickedKeys()), m = document.getElementById("pcMsg");
    if (!pl.bullets.length) { m.className = "pcMsg"; m.textContent = "Tick at least one card first."; return; }
    var B = root.TKNoteBridge, r = B && B.applyToDailyNote ? B.applyToDailyNote({ problem: pl.problem, bullets: pl.bullets }) : null;
    if (!r) { try { navigator.clipboard.writeText(pl.bullets.map(function (b) { return "- " + b; }).join("\n")); } catch (e) {} m.className = "pcMsg"; m.textContent = "Note bridge not loaded: " + pl.bullets.length + " bullets copied instead."; return; }
    m.className = "pcMsg" + (r.ok ? " ok" : ""); m.textContent = r.ok ? (r.added.length ? "Added " + r.added.length + " line" + (r.added.length > 1 ? "s" : "") + " to today's note under " + pl.problem + "." : "Already in today's note.") : r.reason === "no-patient" ? "No notebook patient open: bullets copied instead." : "Could not insert: " + r.reason;
  }
  box.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button[data-tab]"); if (b) { st.tab = +b.getAttribute("data-tab"); st.focus = ""; draw(); return; }
    if (e.target.id === "pcIns") insert();
  });
  box.addEventListener("change", function (e) { var k = e.target.getAttribute && e.target.getAttribute("data-k"); if (!k) return; st.touched[k] = true; st.ticked[k] = e.target.checked; count(); });
  /* deep link from the Decline Watch card: localStorage tk_watch_guide = "<tab>:<card>|<time>" (fresh for 10 minutes) */
  function takeGuide() {
    try {
      var raw = localStorage.getItem("tk_watch_guide"); if (!raw) return; var p = raw.split("|"), k = p[0];
      localStorage.removeItem("tk_watch_guide"); if (!byId[k] || Date.now() - (+p[1] || 0) > 600000) return;
      st.tab = +k.split(":")[0]; st.focus = k; draw(); var el = document.getElementById("pc-" + k.replace(":", "-")); if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" });
    } catch (e) {}
  }
  window.addEventListener("storage", function (e) { if (e.key === "tk_watch_guide" && e.newValue) takeGuide(); });
  refresh(); takeGuide();
  window.addEventListener("tk-context-ready", function (e) { refresh(e && e.detail && e.detail.context); });
})(typeof window !== "undefined" ? window : globalThis);
