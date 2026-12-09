/* COPD logic shared by tools/copd (the tab) and tools/round (the Rounding notebook): rules + notebook writer.
   COPD tool rules: PFT paste-parser, GOLD 2026 grade + ABE group, inhaler regimen, BODE, VBG / acid-base, BC home-oxygen eligibility, exacerbation bundle,
   and the text the Rounding notebook receives. Pure functions (window.CopdRules + module.exports), no DOM.
   Thresholds are the ones the user confirmed; everything else is Claude-written decision support and UNVERIFIED: check local protocols. */
(function (root) {
  const num = (v) => { if (v === "" || v == null) return null; const n = typeof v === "number" ? v : parseFloat(v); return isFinite(n) ? n : null; };

  /* ---------- spirometry ---------- */
  /* Post-BD FEV1 % predicted and FEV1/FVC from pasted PFT text. Ratio given as 62 or 62% is read as 0.62. */
  function parsePFT(text) {
    const t = String(text || ""), o = { ratio: null, fev1pct: null, fev1L: null };
    let m = t.match(/FEV1\s*\/\s*FVC[^\d\n]{0,40}?(0?\.\d+|\d{2}(?:\.\d+)?)\s*(%)?/i);
    if (m) { let r = parseFloat(m[1]); if (r > 1.5) r /= 100; o.ratio = Math.round(r * 100) / 100; }
    const pct = (re) => { const x = t.match(re); return x ? parseFloat(x[1]) : null; };
    o.fev1pct = pct(/post[- ]?(?:bd|bronchodilator|salbutamol|ventolin)[^\n]{0,60}?FEV\s?1(?!\s*\/)[^\n]{0,40}?(\d{1,3})\s*%/i)
      ?? pct(/FEV\s?1(?!\s*\/)[^\n]{0,40}?post[^\n]{0,40}?(\d{1,3})\s*%/i)
      ?? pct(/FEV\s?1(?!\s*\/)[^\n%]{0,50}?(\d{1,3})\s*%\s*(?:pred|predicted)?/i);
    const l = t.match(/FEV\s?1(?!\s*\/)[^\n]{0,30}?(\d\.\d{1,2})\s*L\b/i); if (l) o.fev1L = parseFloat(l[1]);
    return o;
  }
  const obstruction = (ratio) => (ratio == null ? null : ratio < 0.70);
  const goldGrade = (p) => (p == null ? null : p >= 80 ? 1 : p >= 50 ? 2 : p >= 30 ? 3 : 4);

  /* ---------- GOLD 2026 ABE ---------- */
  /* exac = moderate or severe exacerbations in the past 12 months. Symptomatic (B) if mMRC >= 2 or CAT/CAAT >= 10. */
  function group(i) {
    const exac = num(i.exac), mm = num(i.mmrc), cat = num(i.cat);
    if (exac == null && mm == null && cat == null) return null;
    if (exac != null && exac >= 1) return "E";
    if ((mm != null && mm >= 2) || (cat != null && cat >= 10)) return "B";
    if (exac == null) return null;                                   // cannot call A without the exacerbation history
    return mm == null && cat == null ? null : "A";
  }
  /* i: {group, eos, exacOnTriple, chronicBronchitis, formerSmoker, fev1pct} */
  function regimen(i) {
    const g = i.group, eos = num(i.eos), fev = num(i.fev1pct), out = { regimen: "", sa: false, warns: [], escalation: [] };
    if (!g) { out.regimen = "Enter exacerbation history and mMRC / CAT to stage."; return out; }
    if (g === "A") out.regimen = "LAMA or LABA (one long-acting bronchodilator)";
    else if (g === "B") out.regimen = "LABA + LAMA (single inhaler preferred)";
    else if (eos != null && eos >= 300) { out.regimen = "Triple therapy: LABA + LAMA + ICS (single inhaler preferred), eosinophils ≥ 300"; out.sa = true; }
    else out.regimen = "LABA + LAMA (single inhaler preferred); escalate to triple (add ICS) if eosinophils ≥ 300 cells/µL";
    if (g === "B" || g === "E") out.sa = out.sa || false;
    if (g === "B" || (g === "E" && !(eos != null && eos >= 300))) out.sa = true;   // LABA + LAMA combination inhaler: BC PharmaCare Special Authority badge
    if (g === "E") out.warns.push("Do not use LABA + ICS without a LAMA in COPD.");
    if (eos != null && eos < 100 && g === "E") out.warns.push("Eosinophils < 100: ICS is unlikely to help.");
    if (i.exacOnTriple) {
      if (eos != null && eos >= 300) out.escalation.push("Biologic: dupilumab or mepolizumab (blood eosinophils ≥ 300), respirology referral");
      if (fev != null && fev < 50 && i.chronicBronchitis) out.escalation.push("Roflumilast (FEV1 < 50% with chronic bronchitis)");
      if (i.formerSmoker) out.escalation.push("Maintenance azithromycin (former smoker): check QTc and hearing first");
      if (!out.escalation.length) out.escalation.push("Refractory: refer to respirology. Roflumilast needs FEV1 < 50% + chronic bronchitis, azithromycin needs a former smoker, biologic needs eosinophils ≥ 300.");
    }
    return out;
  }

  /* ---------- BODE ---------- */
  function bode(i) {
    const bmi = num(i.bmi), fev = num(i.fev1pct), mm = num(i.mmrc), w = num(i.sixmwd), miss = [];
    if (bmi == null) miss.push("BMI"); if (fev == null) miss.push("FEV1 %"); if (mm == null) miss.push("mMRC"); if (w == null) miss.push("6MWD");
    if (miss.length) return { points: null, missing: miss, survival: "" };
    const B = bmi <= 21 ? 1 : 0, O = fev >= 65 ? 0 : fev >= 50 ? 1 : fev >= 36 ? 2 : 3, D = mm <= 1 ? 0 : mm === 2 ? 1 : mm === 3 ? 2 : 3, E = w >= 350 ? 0 : w >= 250 ? 1 : w >= 150 ? 2 : 3;
    const pts = B + O + D + E, surv = pts <= 2 ? 80 : pts <= 4 ? 67 : pts <= 6 ? 57 : 18;
    return { points: pts, parts: { B, O, D, E }, survival: surv, missing: [], goc: pts >= 7 };
  }

  /* ---------- VBG ---------- */
  const VREF = { ph: [7.31, 7.41], pco2: [41, 51], hco3: [22, 29] };
  const VBASE = { pco2: 46, hco3: 25.5 };                            // midpoints of the venous reference ranges
  function parseVBG(text) {
    const t = String(text || ""), g = (re) => { const m = t.match(re); return m ? parseFloat(m[1]) : null; };
    return { ph: g(/\bpH\b[^\d\n]{0,12}(7\.\d{1,3})/i), pco2: g(/\b(?:pv?co2|pco2|co2)\b[^\d\n]{0,12}(\d{2,3}(?:\.\d)?)/i), hco3: g(/\b(?:hco3|bicarb(?:onate)?)\b[^\d\n]{0,12}(\d{1,2}(?:\.\d)?)/i),
      lactate: g(/\blactate\b[^\d\n]{0,12}(\d{1,2}(?:\.\d)?)/i), spo2: g(/\b(?:spo2|sat|o2 sat)\b[^\d\n]{0,12}(\d{2,3})/i) };
  }
  function vbg(i, tg) {
    tg = tg || "88–92%"; const tgHi = parseFloat(String(tg).split("–")[1]) || 92;
    const ph = num(i.ph), pco2 = num(i.pco2), hco3 = num(i.hco3), lac = num(i.lactate), sp = num(i.spo2);
    const o = { flags: [], type: "", comp: "", acidosis: false, niv: false, lines: [] };
    if (ph == null && pco2 == null && hco3 == null) return o;
    const st = (v, r, n) => (v == null ? "" : v < r[0] ? n + " low" : v > r[1] ? n + " high" : "");
    [st(ph, VREF.ph, "pH"), st(pco2, VREF.pco2, "PvCO2"), st(hco3, VREF.hco3, "HCO3")].filter(Boolean).forEach((f) => o.flags.push(f));
    const hyper = pco2 != null && pco2 > VREF.pco2[1];
    if (hyper && hco3 != null) {
      const d = (pco2 - VBASE.pco2) / 10, rise = hco3 - VBASE.hco3, per10 = d > 0 ? rise / d : 0;
      o.comp = per10 >= 3.5 ? "Chronic compensated (about 4 mmol/L HCO3 per 10 mmHg PCO2)" : per10 <= 1.5 ? "Acute respiratory acidosis (about 1 mmol/L HCO3 per 10 mmHg PCO2)" : "Acute on chronic (HCO3 rise between 1 and 4 per 10 mmHg)";
      o.short = per10 >= 3.5 ? "Chronic Compensated" : per10 <= 1.5 ? "Acute" : "Acute on Chronic";
    } else if (hyper) { o.comp = "Hypercapnia: add HCO3 to judge acute vs chronic"; o.short = "Hypercapnia"; }
    o.acidosis = ph != null && ph < 7.35 && hyper; o.niv = o.acidosis;
    if (ph != null && ph < 7.35 && !hyper) o.flags.push("acidemia without hypercapnia: look for a metabolic cause" + (lac != null && lac > 2 ? " (lactate " + lac + ")" : ""));
    if (lac != null && lac > 2) o.flags.push("lactate " + lac);
    if (o.acidosis) o.lines.push("pH < 7.35 with hypercapnia (acute hypercapnic acidosis): consider BiPAP / NIV, repeat gas in 1–2 h, target SpO2 " + tg + ".");
    if (sp != null && sp > tgHi) o.lines.push("SpO2 " + sp + "% is above target: titrate oxygen down to " + tg + " (avoid hyperoxia).");
    o.lines.push("A venous gas cannot qualify a patient for BC home oxygen: an arterial gas (ABG) on room air is required.");
    return o;
  }

  /* ---------- BC home oxygen (Island Health) ---------- */
  /* i: {pao2, chfPH, spo2Rest6, ambDrop, ambMinutes, noctPct, noctHours, osaCleared, smokerUnsafe, raWithin72h} */
  function homeO2(i) {
    const pao2 = num(i.pao2), amb = num(i.ambMinutes), np = num(i.noctPct), nh = num(i.noctHours), types = [], notes = [];
    if (pao2 != null && (pao2 <= 55 || (i.chfPH && pao2 <= 60))) types.push("Resting");
    else if (i.spo2Rest6) notes.push("SpO2 < 88% for 6 min at rest is accepted only as an exception in Island Health: discuss with respirology / MedPRO.");
    if (i.ambDrop && amb != null && amb >= 1) types.push("Ambulatory (short-term)");
    if (np != null && nh != null && np > 30 && nh >= 4) { if (i.osaCleared) types.push("Nocturnal"); else notes.push("Nocturnal oximetry meets the numbers but OSA must be ruled out or treated first."); }
    const tested = pao2 != null || i.ambDrop != null || np != null;
    const blockers = []; if (i.smokerUnsafe) blockers.push("current smoker / home not safe for oxygen: address before ordering"); if (i.raWithin72h === false) blockers.push("testing must be on room air within 72 h of acute discharge");
    const q = types.length > 0 && !blockers.length;
    return { qualifies: q, types, notes, blockers, tested, status: q ? "QUALIFIES" : tested ? "DOES NOT QUALIFY" : "NOT TESTED YET", fax: "1-888-310-1441",
      label: q ? "QUALIFIES — " + types.join(" / ") + " | Fax MedPRO Respiratory Care 1-888-310-1441" : "Does not meet BC Home O2 criteria on room air" };
  }

  /* ---------- exacerbation: Anthonisen + action plan ---------- */
  function anthonisen(i) {
    const n = [i.dyspnea, i.sputumVol, i.purulence].filter(Boolean).length;
    if (i.ventilated) return { abx: true, text: "Antibiotics: needs ventilatory support (NIV / invasive)." };
    if (i.purulence && n >= 2) return { abx: true, text: "Antibiotics: increased purulence plus " + (i.dyspnea && i.sputumVol ? "dyspnea and sputum volume" : i.dyspnea ? "dyspnea" : "sputum volume") + " (Anthonisen type " + (n === 3 ? "1" : "2") + ")." };
    return { abx: false, text: n ? "Antibiotics not clearly indicated (Anthonisen: needs purulence plus one more cardinal symptom, or ventilation)." : "Tick the cardinal symptoms to apply the Anthonisen criteria." };
  }
  const MIMICS = ["Chest X-ray (pneumonia, pneumothorax, effusion)", "BNP / NT-proBNP (heart failure)", "Troponin / ECG (ACS, arrhythmia)", "PE: Wells / D-dimer, consider CTPA if unexplained"];
  const VACCINES = ["Influenza", "COVID-19", "PCV20 / PCV21", "RSV", "Tdap", "Shingrix"];
  const BUNDLE = [["quit", "Smoking cessation (NRT / varenicline / QuitNow BC)"], ["rehab", "Outpatient pulmonary rehab referral"], ["vax", "Immunizations reviewed (flu, COVID, PCV20/21, RSV, Tdap, Shingrix)"],
    ["device", "Inhaler technique and inspiratory flow checked"], ["plan", "Written COPD action plan given"], ["mimic", "Exacerbation mimics screened (CXR, BNP, troponin, PE)"]];
  const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const nice = (iso) => { const d = new Date(iso + "T12:00:00"); return MON[d.getMonth()] + " " + d.getDate(); };

  /* ---------- everything the notebook gets ---------- */
  /* s: {today(iso), gradeN, grp, fev1pct, ratio, eos, bode, vbg, reg, o2, exacerbating, mimicTodo, devicePending, saNeeded, bundle:{key:bool}, missingVax:[]} */
  function notebook(s) {
    const g = s.gradeN ? "GOLD " + s.gradeN : "GOLD [__]", grp = s.grp ? "Group " + s.grp : "Group [__]", bd = s.bode, v = s.vbg || {}, o2 = s.o2 || {};
    const f = (x, d) => (x == null || x === "" ? "[__]" : d != null ? (+x).toFixed(d) : x);
    const stop = addDays(s.today, 4);
    const title = `COPD — ${g} / ${grp}`;
    const summary = `Post-BD FEV1: ${f(s.fev1pct)}% pred (FEV1/FVC ${f(s.ratio, 2)}) | Eos: ${f(s.eos)} cells/µL | BODE: ${bd && bd.points != null ? bd.points + "/10 (~" + bd.survival + "% 4-yr survival)" : "[__]/10"} | Target SpO2 88–92%`;
    const todos = [];
    if (s.exacerbating) { todos.push(`Prednisone 40 mg PO daily x 5 days (last dose ${nice(stop)}, day 1 = ${nice(s.today)})`); todos.push("Check exacerbation mimics (CXR, BNP, Troponin, consider PE)"); }
    todos.push("Inhaler device & inspiratory flow check prior to discharge");
    if (s.saNeeded) todos.push(`BC PharmaCare Special Authority submitted for ${(s.reg && s.reg.short) || "[Recommended Inhaler]"}`);
    if (s.o2Borderline) todos.push("Home O2 assessment on room air within 72h of discharge");
    const red = !!(v.acidosis);
    const status = red ? "red" : "yellow";
    const pend = []; const b = s.bundle || {};
    if (!b.rehab) pend.push("Outpatient Pulmonary Rehab referral");
    if (!b.vax || (s.missingVax && s.missingVax.length)) pend.push("Vaccines due: " + ((s.missingVax && s.missingVax.length ? s.missingVax : VACCINES).join(", ")));
    if (!b.quit && s.smoker !== false) pend.push("QuitNow BC / NRT cessation support");
    const vbgTxt = v.ph != null || v.pco2 != null ? `VBG: pH ${f(v.ph)}, PvCO2 ${f(v.pco2)}, HCO3 ${f(v.hco3)} (${v.short || "[__]"})` : "VBG: [__]";
    return { target: s.target || "88–92%", problemEntry: { title, status, summary, todos },
      dischargeChecklist: { medChanges: `${(s.reg && s.reg.regimen) || "[Recommended GOLD 2026 inhaler regimen]"} + Written COPD Action Plan (Prednisone 40 mg x 5d +/- sputum-guided antibiotic)`,
        homeOxygen: o2.label || "Home O2 not assessed", pendingLoops: pend,
        warningSigns: "Return to ED if worsening shortness of breath unrelieved by rescue inhaler, inability to speak full sentences, confusion/drowsiness (CO2 retention), fever, or chest pain." },
      handoffNote: `COPD ${g.replace("GOLD ", "GOLD ")}${s.grp || "[_]"} | ${vbgTxt} | Keep SpO2 ${s.target || "88–92%"} (avoid hyperoxia).` };
  }

  /* ---------- write the notebook payload straight into a notebook patient (p.*), no message bridge ----------
     Same fields the notebook's own tabs use: p.admission.problems, p.tasks, p.discharge.{medChanges,ptWatch,custom}, p.watch (Watch for, which also feeds the Overnight handover / sign-out).
     Existing manual text is never overwritten: a COPD problem you already have keeps its title and plan, and only a line starting "COPD tool:" is added / refreshed.
     Items made here carry src:'copd' so a re-sync updates them instead of duplicating. Returns the list of what was added or refreshed. */
  function applyToPatient(p, payload, today, inputs) {
    const added = [], d = (p.discharge = p.discharge || {}); ["medChanges", "ptWatch", "custom", "followup"].forEach((k) => { d[k] = d[k] || []; });
    p.admission = p.admission || {}; p.admission.problems = p.admission.problems || []; p.tasks = p.tasks || []; p.watch = p.watch || [];
    const pe = payload.problemEntry, line = "COPD tool: " + pe.summary;
    let pr = p.admission.problems.find((x) => x && /\bcopd\b|\baecopd\b|chronic obstructive/i.test(x.text || "") && x.status !== "Resolved");
    if (!pr) { pr = { text: pe.title, status: "Active", plan: line, course: "", src: "copd", flag: pe.status }; p.admission.problems.push(pr); added.push("Problem: " + pe.title); }
    else {
      const re = /^COPD tool:.*$/m;
      if (re.test(pr.plan || "")) pr.plan = pr.plan.replace(re, line); else pr.plan = ((pr.plan || "").trim() ? pr.plan.trim() + "\n" : "") + line;
      pr.flag = pe.status; added.push("Problem plan line: " + pe.title);
    }
    const key = (t) => String(t || "").split(/\(| for /)[0].trim().toLowerCase();
    pe.todos.forEach((t) => {
      const ex = p.tasks.find((x) => x && !x.done && key(x.text) === key(t));
      if (ex) { if (ex.src === "copd" && ex.text !== t) { ex.text = t; added.push("To-do refreshed: " + t); } return; }
      p.tasks.push({ cat: "Other", text: t, due: today, done: false, src: "copd" }); added.push("To-do: " + t);
    });
    const dc = payload.dischargeChecklist;
    const mc = d.medChanges.find((x) => x && x.src === "copd"), mcNew = { type: "Started", med: dc.medChanges, reason: "COPD (GOLD 2026)", src: "copd" };
    if (mc) Object.assign(mc, mcNew); else d.medChanges.push(mcNew); added.push("Discharge: inhaler regimen + action plan");
    const o2 = d.custom.find((x) => x && x.src === "copd" && /^Home O2/.test(x.text || "")), o2t = "Home O2: " + dc.homeOxygen;
    if (o2) o2.text = o2t; else d.custom.push({ text: o2t, done: false, src: "copd" }); added.push("Discharge: " + o2t);
    dc.pendingLoops.forEach((t) => { if (!d.custom.some((x) => x && key(x.text) === key(t))) { d.custom.push({ text: t, done: false, src: "copd" }); added.push("Discharge to-do: " + t); } });
    if (!d.ptWatch.some((x) => x && x.src === "copd")) { d.ptWatch.push({ text: dc.warningSigns, src: "copd" }); added.push("Discharge: warning signs"); }
    const w = p.watch.find((x) => x && x.src === "copd"), wNew = { level: pe.status === "red" ? "High" : "Medium", item: payload.handoffNote, plan: "Keep SpO2 " + (payload.target || "88–92%") + "; if drowsy / confused or SpO2 target missed → VBG, consider BiPAP", src: "copd" };
    if (w) Object.assign(w, wNew); else p.watch.push(wNew); added.push("Handoff (Watch for / sign-out)");
    { const o = (p.basics = p.basics || {}).o2 = Object.assign({ mode: "", lpm: "", venturi: "", flow: "", fio2: "", ipap: "", epap: "", bfio2: "", bmode: "Continuous", trach: "", target: "", targetSet: false }, p.basics.o2 || {});
      if (!o.targetSet && !o.target) { o.target = "88-92"; added.push("Ward oxygen: target SpO2 88–92%"); } }
    p.copd = { syncedAt: Date.now(), added, inputs: inputs || (p.copd && p.copd.inputs) || null };
    return added;
  }

  /* ---------- admission note reader ----------
     Pulls every COPD input it can find out of unstructured admission-note prose. Returns {f:{inputId:value}, notes:[...]} where f uses the COPD tab's input ids.
     VBG and ABG blocks are told apart: VBG (or an unlabelled gas without PaO2) -> ph / pco2 / hco3 / lactate; ABG PaO2 only goes to pao2 when that block says room air. */
  const WORDN = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, a: 1, an: 1 };
  const isNeg = (t, i) => /\b(?:no|not|denies|without|negative for|nil|never)\s+(?:\w+\s+){0,2}$/i.test(t.slice(Math.max(0, i - 28), i));
  function gasBlock(b) {
    const g = (re) => { const m = b.match(re); return m ? parseFloat(m[1]) : null; };
    return { ph: g(/\bpH\b[^\d\n]{0,10}(7\.\d{1,3})/i), pco2: g(/\b(?:pv?|pa)?CO2\b[^\d\n]{0,12}(\d{2,3}(?:\.\d)?)/i), hco3: g(/\b(?:HCO3|bicarb(?:onate)?)\b[^\d\n]{0,10}(\d{1,2}(?:\.\d)?)/i),
      lactate: g(/\blactate\b[^\d\n]{0,10}(\d{1,2}(?:\.\d)?)/i), pao2: g(/\b(?:PaO2|pO2)\b[^\d\n]{0,10}(\d{2,3}(?:\.\d)?)/i), ra: /room air|\bRA\b/i.test(b), arterial: /\bABG\b|arterial|\bPaCO2\b|\bPaO2\b/i.test(b) };
  }
  function parseAdmission(text) {
    const t = String(text || ""), f = {}, notes = [], put = (k, v) => { if (v != null && isFinite(v)) f[k] = v; }, flag = (k) => { f[k] = true; };
    if (!t.trim()) return { f, notes };
    const pft = parsePFT(t); put("ratio", pft.ratio); put("fev1pct", pft.fev1pct);
    const gs = t.match(/GOLD\s*(?:stage|grade)?\s*([1-4])\b/i); if (gs) put("goldN", +gs[1]);
    // blood gases: each VBG / ABG label starts a block that runs to a blank line or ~260 characters
    const marks = []; const re = /\b(VBG|venous blood gas|venous gas|ABG|arterial blood gas|arterial gas|blood gas|gas)\b/ig; let m;
    while ((m = re.exec(t))) marks.push({ i: m.index, label: m[1].toLowerCase() });
    let vbgDone = false, abgDone = false;
    marks.forEach((mk) => {
      const seg = t.slice(mk.i, mk.i + 260).split(/\n\s*\n/)[0], g = gasBlock(seg); if (g.ph == null && g.pco2 == null && g.pao2 == null) return;
      const art = /abg|arterial/.test(mk.label) || (g.arterial && !/vbg|venous/.test(mk.label));
      if (art) { if (!abgDone) { abgDone = true; if (g.pao2 != null) { if (g.ra) put("pao2", g.pao2); else notes.push("PaO2 " + g.pao2 + " mmHg was not marked room air: not used for home O2"); } if (!vbgDone && g.pco2 != null && g.ph != null) { /* ABG-only gas: kept for the acid-base card */ put("ph", g.ph); put("pco2", g.pco2); put("hco3", g.hco3); put("lactate", g.lactate); notes.push("Gas read from an ABG block"); vbgDone = true; } } }
      else if (!vbgDone) { vbgDone = true; put("ph", g.ph); put("pco2", g.pco2); put("hco3", g.hco3); put("lactate", g.lactate); }
    });
    if (!vbgDone && !abgDone) { const g = gasBlock(t); if (g.ph != null && g.pco2 != null) { put("ph", g.ph); put("pco2", g.pco2); put("hco3", g.hco3); put("lactate", g.lactate); if (g.pao2 != null && g.ra) put("pao2", g.pao2); } }
    // eosinophils: cells/uL or x10^9/L (x1000); a bare small number is taken as x10^9/L; percentages are skipped
    const eo = t.match(/\b(?:absolute\s+)?eos(?:inophils?)?(?:\s*(?:count|abs(?:olute)?))?\b[^\d\n]{0,15}(\d+(?:\.\d+)?)\s*(%|cells\s*\/?\s*[µu]?L|\/\s*[µu]L|x?\s*10\s*[\^*]?\s*9\s*\/?\s*L|e9\s*\/?\s*L|g\s*\/\s*L)?/i);
    if (eo && eo[2] !== "%") { let v = parseFloat(eo[1]); const u = eo[2] || ""; if (/9|e9|g\s*\/\s*l/i.test(u) || (!u && v < 20)) v *= 1000; put("eos", Math.round(v)); }
    const bmi = t.match(/\bBMI\b[^\d\n]{0,10}(\d{2}(?:\.\d)?)/i); if (bmi) put("bmi", parseFloat(bmi[1]));
    const sp = t.match(/\b(?:SpO2|O2 sats?|O2 saturations?|oxygen saturations?|sats?)\b[^\d\n]{0,10}(\d{2,3})\s*%?([^\n.;]{0,45})/i);
    if (sp) { put("spo2", +sp[1]); const rest = sp[2] || ""; if (/room air|\bRA\b/i.test(rest)) notes.push("SpO2 " + sp[1] + "% on room air"); else if (/\d\s*L\b|nasal|\bNP\b|mask|venturi|FiO2|supplement|\bon O2\b/i.test(rest)) notes.push("SpO2 " + sp[1] + "% on supplemental O2"); }
    const bnp = t.match(/\b(?:NT-?pro-?)?BNP\b[^\d\n]{0,10}(\d+)/i); if (bnp) put("bnp", +bnp[1]);
    const tr = t.match(/\b(?:hs-?)?trop(?:onin)?(?:\s*[IT])?\b[^\d\n]{0,12}(\d+(?:\.\d+)?)/i); if (tr) put("trop", parseFloat(tr[1]));
    const mm = t.match(/\bm?MRC\b(?:\s*(?:dyspn[o]?ea)?\s*(?:scale|grade|score))?[^\d\n]{0,12}([0-4])\b/i); if (mm) put("mmrc", +mm[1]);
    const cat = t.match(/\b(?:CAAT|CAT)\b[^\d\n]{0,15}(\d{1,2})\b/); if (cat && +cat[1] <= 40) put("cat", +cat[1]);
    // exacerbations in the past 12 months: the largest count named; "no exacerbations" = 0
    let ex = null; const exRe = /\b(\d+|one|two|three|four|five|six)\s+(?:moderate\s+|severe\s+)?(?:COPD\s+)?(?:exacerbations?|outpatient\s+(?:courses?|steroid\s+courses?|prednisone)|(?:ED|emergency(?: department)?)\s+visits?|admissions?|hospitali[sz]ations?|courses?\s+of\s+(?:prednisone|steroids?|antibiotics))/ig;
    while ((m = exRe.exec(t))) { const n = /^\d/.test(m[1]) ? +m[1] : WORDN[m[1].toLowerCase()]; if (n != null && !isNeg(t, m.index)) ex = Math.max(ex == null ? 0 : ex, n); }
    if (ex == null && /\bno\s+(?:\w+\s+){0,2}exacerbations?|\bnil exacerbations?|\bwithout (?:any )?exacerbations?/i.test(t)) ex = 0;
    if (ex != null) put("exac", ex);
    const w6 = t.match(/(?:6\s*MWD|6[- ]?min(?:ute)?\s*walk(?:\s*(?:test|distance))?|6MWT)[^\d\n]{0,25}(\d{2,3})\s*(?:m\b|meters|metres)?/i) || t.match(/walked\s+(\d{2,3})\s*(?:m\b|meters|metres)\s+in\s+(?:6|six)\s*min/i); if (w6) put("sixmwd", +w6[1]);
    // smoking, home safety, comorbidities
    if (/\b(?:ex|former)[- ]?smoker|quit smoking|stopped smoking|smoked .{0,30}\bquit\b/i.test(t)) flag("formerSmoker");
    if (/\bcurrent(?:ly)?\s+smok|\bsmokes\s+\d|\b\d+\s+cigarettes?\s+(?:a|per)\s+day|\bactive smoker/i.test(t) && !/\bex[- ]?smoker|former smoker/i.test(t)) { flag("smokerNow"); flag("unsafe"); }
    if (/non[- ]?smok(?:er|ing)\s+(?:household|home)|household\s+(?:is\s+)?non[- ]?smok|no\s+smok(?:ers?|ing)\s+(?:in\s+the\s+)?(?:home|household)/i.test(t)) notes.push("Non-smoking household documented");
    const hf = /\b(?:heart failure|HFpEF|HFrEF|CHF|pulmonary hypertension|cor pulmonale)\b/ig; while ((m = hf.exec(t))) { if (!isNeg(t, m.index)) { flag("chfph"); break; } }
    if (/chronic bronchitis|chronic productive cough/i.test(t) && !/no chronic bronchitis/i.test(t)) flag("chronicBronchitis");
    if (/\b(?:AECOPD|COPD exacerbation|acute exacerbation of COPD|exacerbation of COPD)\b/i.test(t) && !/\bno (?:acute )?exacerbation\b/i.test(t)) flag("exacerbating");
    return { f, notes };
  }
  const api = { parseAdmission, applyToPatient, parsePFT, obstruction, goldGrade, group, regimen, bode, parseVBG, vbg, homeO2, anthonisen, notebook, MIMICS, VACCINES, BUNDLE, addDays, nice, VREF };
  root.CopdRules = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
