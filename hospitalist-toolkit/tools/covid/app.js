/* COVID-19 (hospitalized) page. Read-only from the chart; your entries stay in this page. UNVERIFIED draft. */
const R = window.CovidRules, C = window.CovidChart, DAY = C.DAY;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ul = (a) => "<ul>" + a.filter(Boolean).map((t) => "<li>" + t + "</li>").join("") + "</ul>";
const num = (id) => { const v = parseFloat($(id).value); return isFinite(v) ? v : null; };
const ck = (id) => $(id).checked;
const state = { f: null, x: null };
const alertBox = (lvl, t) => `<div class="alert ${lvl}"><b>${lvl === "urgent" ? "Now" : lvl === "action" ? "Do" : "Note"}</b>${t}</div>`;
const STLAB = { give: "Recommended", consider: "Consider", not: "Not recommended", done: "Ordered", stop: "Stop", check: "Check" };
const stb = (s) => `<span class="st st-${s}">${STLAB[s] || s}</span>`;
const SEVCLS = { asymptomatic: "t0", mild: "t1", severe: "t2", critical: "t3" };

/* oxygen from the chart: device text, flow, FiO2 in the last 12 h */
function o2FromChart(f, now) {
  if (!f) return { o2: "", flow: null, fio2: null, why: "" };
  const last = (a) => (a && a.length && now - a[a.length - 1].t < 12 * 36e5 ? a[a.length - 1] : null);
  const dev = f.device.length && now - f.device[f.device.length - 1].t < 12 * 36e5 ? f.device[f.device.length - 1].text : "";
  const flow = last(f.v.flow), fio2 = last(f.v.fio2);
  let o2 = "";
  if (/intubat|ventilator|\bett\b|endotracheal|tracheostomy.*vent|\bimv\b|mechanical/i.test(dev)) o2 = "imv";
  else if (/bipap|cpap|non.?invasive|\bniv\b|nippv/i.test(dev)) o2 = "niv";
  else if (/high.?flow|optiflow|airvo|hfnc|hfno/i.test(dev) || (flow && flow.v > 15)) o2 = "hfnc";
  else if (/room air|\bra\b|none/i.test(dev) && !flow) o2 = "none";
  else if (dev || (flow && flow.v > 0)) o2 = "lowflow";
  else if (f.cls.o2.length) o2 = /high.?flow|optiflow|airvo/i.test(f.cls.o2.join(" ")) ? "hfnc" : /bipap|cpap/i.test(f.cls.o2.join(" ")) ? "niv" : "lowflow";
  return { o2, flow: flow ? flow.v : null, fio2: fio2 ? fio2.v : null, why: [dev, flow ? flow.v + " L/min" : "", fio2 ? "FiO2 " + fio2.v : ""].filter(Boolean).join(", ") };
}

function facts() {
  const f = state.f, now = Date.now();
  const L = (id, days) => (f ? C.latest(f.l[id], days * DAY, now) : null);
  const lab = {}; ["crp", "ferritin", "neut", "lymph", "plt", "cr", "egfr", "alt", "ast", "inr", "ddimer", "wbc"].forEach((k) => { const v = L(k, k === "crp" || k === "ferritin" ? 5 : 3); lab[k] = v ? v.v : null; });
  const val = (id, k) => (num(id) != null ? num(id) : lab[k]);
  const egfrCalc = f && lab.cr ? C.ckdepi(f.age, f.sex, lab.cr) : null;
  const egfr = num("egfr") != null ? num("egfr") : lab.egfr != null ? lab.egfr : egfrCalc;
  const oc = o2FromChart(f, now);
  const o2 = $("o2").value || oc.o2 || "none";
  const flow = num("flow") != null ? num("flow") : oc.flow, fio2 = num("fio2") != null ? num("fio2") : oc.fio2;
  const pressors = ck("pressors");
  const sev = R.severity({ o2, flow, fio2, pressors, symptomatic: $("symptomatic").value !== "no", cause: $("cause").value });
  const age = f ? f.age : null;
  const risk = R.antiviralRisk({ immuno: $("immuno").value, age, egfr, esrd: ck("esrd"), lung: ck("lung"), insulin: ck("insulin"), disability: ck("disability"), rareBlood: ck("rareBlood"), nosocomial: ck("nosocomial"), moderate: ck("moderate") });
  const immunoDrugs = f ? f.cls.immuno.map((m) => m.split(" ")[0]) : [];
  const bari = R.bariCI({ neut: val("neut", "neut"), lymph: val("lymph", "lymph"), egfr, alt: val("alt", "alt"), ast: val("ast", "ast"), uln: num("uln") || 40, crrt: ck("crrt"), noGastric: ck("noGastric"), immunoDrugs });
  const plt = val("plt", "plt");
  const bleed = R.bleeding({ age, egfr, coag: ck("coag"), inr: lab.inr, plt, dapt: ck("dapt"), giBleed: ck("giBleed"), intracranial: ck("intracranial"), epidural: ck("epidural") });
  const infl = R.inflamed({ crp: val("crp", "crp"), ferritin: val("ferritin", "ferritin") });
  const ddi = R.paxDDI(f ? f.active : []);
  const on = { otherAC: f && f.cls.doac.length && !ck("on-therAC") ? f.cls.doac.map((m) => m.split(" ")[0]).join(", ") : "", dex: ck("on-dex"), bari: ck("on-bari"), toci: ck("on-toci"), pax: ck("on-pax"), rdv: ck("on-rdv"), therAC: ck("on-therAC"), proph: ck("on-proph") };
  const admitDays = f && f.admitT ? (now - f.admitT) / DAY : null;
  const onsetDays = num("onsetDays");
  const traj = $("trajectory").value;
  const p = R.plan({ sev, risk, egfr, onsetDays, admitDays, improving: traj === "better", worsening: traj === "worse", worsening48: ck("worse48"), bari, bleed, infl,
    paxCI: { unmanageableDDI: ck("ddiBad"), esld: ck("esld") }, on, pregnant: ck("pregnant"), age, ddimer: lab.ddimer });
  return { f, now, lab, egfr, egfrCalc, oc, o2, flow, fio2, pressors, sev, age, risk, bari, bleed, infl, ddi, on, admitDays, onsetDays, traj, p, plt };
}

/* ---------- static reference ---------- */
const ALG = {
  cols: ["Asymptomatic / minimally symptomatic", "Mild-moderate: no consistent O2", "Severe: low-flow O2", "Critical: HFNC > 30 L/min and FiO2 > 0.4, CPAP/BiPAP, ventilator or organ support"],
  key: ["asymptomatic", "mild", "severe", "critical"],
  rows: [
    ["Who", ["Shedding after recovery or incidental positive; no testing or treatment needed", "Cough, congestion, sore throat, may have pneumonia or tachypnea, but no ongoing O2; usually admitted for another reason", "O2 for COVID pneumonia (not an underlying condition); minimal or intermittent O2 = moderate", "Check that ventilation / organ support is due to COVID and not another cause"]],
    ["Steroids", ["Not recommended", "Not recommended", "Dexamethasone 6 mg PO/IV daily x 10 days or until discharge", "Dexamethasone 6 mg PO/IV daily x 10 days or until discharge"]],
    ["Immunomodulators", ["Baricitinib and tocilizumab not recommended", "Not recommended", "If CRP ≥ 50 or ferritin ≥ 1000: baricitinib may be considered (4 mg daily eGFR ≥ 60; 2 mg daily 30-59; 2 mg every 2nd day 15-29; up to 14 days). If baricitinib contraindicated (neutrophils < 1.0, lymphocytes < 0.2, eGFR < 15, ALT/AST > 5x ULN): tocilizumab 400 mg IV x 1", "Tocilizumab 400 mg IV x 1 AND dexamethasone. Still worsening from inflammation and no contraindication: add baricitinib (may be considered)"]],
    ["Antivirals", ["Not recommended (asymptomatic or no significant risk factor)", "If high risk and no contraindication: nirmatrelvir/ritonavir within 5 days (300/100 BID; 150/100 BID eGFR 30-59; 300/100 day 1 then 150/100 daily eGFR < 30) x 5 days. Unmanageable interaction or end-stage liver disease: remdesivir within 7 days (200 mg then 100 mg daily x 2; eGFR < 30: 200 mg then 100 mg 48 h later). Improving on their own: do not treat", "Remdesivir NOT recommended", "Remdesivir NOT recommended"]],
    ["Anticoagulation", ["Standard VTE prophylaxis", "Standard VTE prophylaxis", "No high bleeding risk: therapeutic LMWH may be considered (start within 72 h of admission, 14 days or discharge). High bleeding risk: prophylactic LMWH", "Prophylactic-intensity LMWH"]],
    ["Follow-up", ["Do not repeat testing; assess daily for 2-3 days", "Finish antivirals; dex for severe: 10 days or discharge; baricitinib may stop once off O2; therapeutic AC 14 days or discharge", "Remdesivir started earlier: may complete 5 days, do not extend; stop Paxlovid on progression; do not repeat tests or use Ct values", "Stop antivirals; baricitinib: continue, continue + tocilizumab, or switch to tocilizumab; continue therapeutic AC if already on it"]]],
  bleed: "High bleeding risk: age ≥ 75, eGFR < 30, any coagulopathy, platelets < 50, dual antiplatelet therapy, recent serious GI bleed, recent intracranial condition (stroke, neurosurgery, aneurysm, cancer), epidural / spinal catheter.",
  risk: "Antiviral recommended (mild-moderate): moderately or severely immunosuppressed; or age 60+ with end-stage renal disease (eGFR < 30), severe or end-stage lung disease (COPD, asthma, ILD), insulin-treated diabetes, severe developmental or intellectual disability, rare blood or metabolic disorders. Nosocomial COVID and moderate disease are most likely to progress: low threshold."};
const WHY = [
  ["Testing", ["PCR is indicated in acute care even after a home rapid antigen test.", "PCR is very sensitive: a positive can be recovered infection or chronic shedding. Symptoms and trajectory guide treatment."]],
  ["Steroids", ["Severe and critical: dexamethasone 6 mg IV/SC/PO q24h up to 10 days (RECOVERY), unless higher doses are needed for another reason.", "Alternatives: hydrocortisone 50 mg IV q6h (REMAP-CAP); if neither available, methylprednisolone 32 mg IV q24h or prednisone 40 mg PO daily."]],
  ["Baricitinib", ["Severe COVID on O2 for COVID pneumonia (not heart failure, PE) with systemic inflammation (CRP ≥ 50, ferritin ≥ 1000): up to 14 days or discharge (COV-BARRIER, RECOVERY).", "Not with neutrophils < 1.0, lymphocytes < 0.2, ALT/AST > 5x ULN, eGFR < 15 (or CRRT).", "Patients already on immunosuppressants (high-dose steroids, biologics, JAK inhibitors) were excluded from trials: weigh over-immunosuppression.", "Consider stopping early once off O2. Limited pregnancy data."]],
  ["Tocilizumab", ["Not recommended on low-flow O2 in BC (scarce supply; RECOVERY showed 4% benefit with CRP > 75, but CTC prioritizes critical illness).", "Critical: tocilizumab AND/OR baricitinib; benefit similar, more data for tocilizumab; baricitinib needs gastric access and cytotoxic precautions.", "400 mg IV single dose (capped, not 8 mg/kg). Only when life support is needed because of COVID.", "Adding baricitinib to tocilizumab: about 2.4% more survival (RECOVERY)."]],
  ["Antivirals", ["Mild-moderate, high risk: nirmatrelvir/ritonavir within 5 days of onset; remdesivir within 7 days if Paxlovid cannot be used.", "Severe: remdesivir not recommended (SOLIDARITY benefit not seen at today's lower mortality; non-formulary in BC). Expert consultation for deterioration on optimal therapy, very high risk (elderly on rituximab) or recurrent / recalcitrant infection.", "Critical: remdesivir not recommended."]],
  ["Anticoagulation", ["Severe: therapeutic LMWH can be considered without high bleeding risk; start within 72 h of admission; 14 days or discharge; continue if they later need organ support and bleeding risk stays low.", "Pooled RCTs: fewer major thrombotic events (OR 0.47), possibly more major bleeding (OR 1.45), more organ-support-free days (OR 1.29), no mortality difference. Benefit more likely with high D-dimer.", "Critical: prophylactic LMWH. Starting therapeutic anticoagulation after > 48 h of organ support is likely harmful (NIH mpRCT). Already on it before organ support: stay on it."]]];

/* ---------- BC vs other guidelines (UNVERIFIED summary written by Claude, Nov 2026) ---------- */
const GUIDES = { cols: ["BC CTC (April 2025)", "NIH (final update Feb 29, 2024; panel closed, archived)", "Ontario Health (July 2025)"],
  rows: [
    ["Remdesivir: hospitalized, no O2, high risk", "Paxlovid first; remdesivir (3 days) within 7 days only if Paxlovid cannot be used", "Remdesivir for immunocompromised or other high-risk patients", "Paxlovid first; remdesivir (3 days) within 7 days if Paxlovid cannot be used"],
    ["Remdesivir: severe (low-flow O2)", "NOT recommended (non-formulary); expert consult only for deterioration on optimal therapy, very high-risk host, recurrent / recalcitrant infection", "Recommended: alone for minimal O2; dexamethasone + remdesivir for most patients on conventional O2", "Recommended with dexamethasone: 200 mg day 1, then 100 mg daily days 2-5 (or until discharge)"],
    ["Remdesivir: HFNC / NIV", "NOT recommended", "Add in selected patients: immunocompromised, ongoing viral replication, or within 10 days of onset", "No new start; finish a course started for severe disease"],
    ["Remdesivir: ventilator / ECMO", "NOT recommended (stop antivirals)", "Insufficient evidence for or against", "No new start; finish the course"],
    ["Dexamethasone", "Severe and critical: 6 mg x 10 days or discharge; not without O2", "Not without O2; with dexamethasone on conventional O2 (minimal O2: remdesivir alone) and all HFNC / NIV / ventilated", "Severe and critical: 6 mg x 10 days or discharge"],
    ["Second immunomodulator: severe (low-flow)", "Baricitinib may be considered if CRP ≥ 50 or ferritin ≥ 1000; tocilizumab only if baricitinib contraindicated (supply prioritized for critical)", "Add baricitinib or tocilizumab for rapidly increasing O2 needs with systemic inflammation (no CRP cut-off)", "Only when severe disease progresses to new respiratory support"],
    ["Second immunomodulator: critical", "Tocilizumab + dexamethasone; add baricitinib if still worsening from inflammation", "Dexamethasone + baricitinib (preferred) or tocilizumab, added promptly", "Tocilizumab or baricitinib + dexamethasone (choice by route, contraindications)"],
    ["Tocilizumab dose", "400 mg IV x 1 (capped; supply)", "8 mg/kg actual body weight, max 800 mg, single dose", "Weight-banded: 400 mg (> 40-65 kg), 600 mg (> 65-90 kg), 800 mg (> 90 kg)"],
    ["Baricitinib, eGFR 15-29", "2 mg every 2nd day", "1 mg daily", "Renal adjustment (not detailed in the summary)"],
    ["Anticoagulation: severe (low-flow)", "Therapeutic LMWH may be considered if no high bleeding risk; start within 72 h of admission; 14 days or discharge", "Therapeutic heparin if D-dimer above ULN and no increased bleeding risk (not in pregnancy)", "Not in the drug-therapy summary"],
    ["Anticoagulation: critical", "Prophylactic LMWH; stay on therapeutic if started before organ support", "Prophylactic; against therapeutic dosing for VTE prevention; switch to prophylactic on ICU transfer", "Not in the drug-therapy summary"]],
  notes: ["IDSA (living guideline, still updated) also suggests remdesivir for hospitalized patients with severe COVID-19 on supplemental oxygen who are not on mechanical ventilation, and its 2025 update covers antivirals for mild-moderate disease.",
    "Why BC differs on remdesivir: the CTC notes that the SOLIDARITY survival benefit (14.6% vs 16.3%) was not seen when mortality was lower, current mortality is about half of SOLIDARITY's, and observational benefit has disappeared in late Omicron with hybrid immunity.",
    "Why BC differs on tocilizumab: scarce IL-6 blocker supply in Canada, so it is reserved for critical illness, where the benefit is largest.",
    "The NIH COVID-19 Treatment Guidelines stopped updating on February 29, 2024 and the website was taken down in August 2024; IDSA and specialty societies now keep US guidance."],
  sources: [["BC CTC algorithm (April 2025)", "BC-CTC-COVID-algorithm-hospitalized-2025-04.pdf"], ["BCCDC COVID-19 treatments", "https://www.bccdc.ca/health-professionals/clinical-resources/covid-19-care/treatments"],
    ["NIH Table 2c, hospitalized adults (Feb 29, 2024, archived copy)", "https://adsp.nm.org/uploads/1/4/3/0/143064172/nih_hosp_adult_guideline.pdf"], ["Ontario Health summary (July 2025)", "https://www.ontariohealth.ca/content/dam/ontariohealth/documents/summary-of-recommendations-for-drug-therapy-for-adults-with-covid-19.pdf"],
    ["IDSA COVID-19 guideline", "https://www.idsociety.org/practice-guideline/covid-19-guideline-treatment-and-management/"]] };
function drawGuides(level) {
  const hot = { mild: [0], severe: [1, 5, 9], critical: [2, 3, 6, 10] }[level] || [];
  const base = document.querySelector('script[src*="covid/app.js"]'); const pdf = base ? base.src.replace(/app\.js.*$/, "") + GUIDES.sources[0][1] : GUIDES.sources[0][1];
  $("guides").innerHTML = `<p>BC's algorithm is deliberately narrower than US and Ontario guidance in a few places. Rows that apply to this patient's severity are outlined.</p>` +
    `<table class="alg"><thead><tr><th></th>${GUIDES.cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${GUIDES.rows.map(([n, ...c], i) => `<tr><td class="${hot.includes(i) ? "cur" : ""}"><b>${esc(n)}</b></td>${c.map((x, j) => `<td class="${hot.includes(i) ? "cur" : ""}">${j === 0 ? "<b>" + esc(x) + "</b>" : esc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table>` +
    ul(GUIDES.notes.map(esc)) + `<p class="src">Sources: ${GUIDES.sources.map(([t, u], i) => `<a href="${i === 0 ? pdf : u}" target="_blank" rel="noopener">${esc(t)}</a>`).join(" · ")}. Summary written by Claude from these documents, UNVERIFIED; follow the BC algorithm and local pharmacy / ID in BC.</p>`;
}

/* ---------- draw ---------- */
function draw() {
  const x = facts(); state.x = x;
  const { f, sev, p, risk, bari, bleed, infl, ddi } = x;
  // show what the chart has as grey placeholders (typing overrides)
  [["crp", "crp"], ["ferritin", "ferritin"], ["neut", "neut"], ["lymph", "lymph"], ["alt", "alt"], ["ast", "ast"], ["plt", "plt"]].forEach(([id, k]) => ($(id).placeholder = x.lab[k] != null ? String(x.lab[k]) : ""));
  $("egfr").placeholder = x.lab.egfr != null ? String(x.lab.egfr) : x.egfrCalc != null ? x.egfrCalc + " calc" : "";
  $("flow").placeholder = x.oc.flow != null ? String(x.oc.flow) : ""; $("fio2").placeholder = x.oc.fio2 != null ? String(x.oc.fio2) : "";
  $("ptsum").textContent = f ? [f.age != null ? f.age + " y" : "", f.sex, x.egfr != null ? "eGFR " + x.egfr : "", x.admitDays != null ? "hospital day " + Math.floor(x.admitDays + 1) : ""].filter(Boolean).join(" · ") : "";

  // tiles
  const T = [[SEVCLS[sev.level], "Severity", sev.label.split(" (")[0].split(":")[0], sev.why.join(", ")]];
  [["steroid", "Steroid"], ["immuno", "Immunomodulator"], ["antiviral", "Antiviral"], ["ac", "Anticoagulation"]].forEach(([k, n]) => {
    const r = p.rows[k]; T.push([r.status === "give" || r.status === "stop" ? "t3" : r.status === "consider" || r.status === "check" ? "t2" : r.status === "done" ? "t0" : "t1", n, STLAB[r.status], r.text]); });
  $("tiles").innerHTML = T.map(([c, k, big, s]) => `<div class="tile ${c}"><div class="k">${esc(k)}</div><div class="big">${esc(big)}</div><div class="s">${esc(s)}</div></div>`).join("");

  // alerts
  const A = p.extra.slice();
  if (f && !f.firstPos && !f.covidProblem) A.push(["info", "No positive SARS-CoV-2 test or COVID-19 problem found in the last 30 days: confirm the positive PCR."]);
  sev.cave.forEach((c) => A.push(["action", esc(c)]));
  if (sev.level === "mild" && ddi.some((d) => d.level === "avoid") && !ck("ddiBad") && !p.rows.antiviral.status.match(/not|done/)) A.push(["action", "Paxlovid interaction that is usually unmanageable: " + esc(ddi.filter((d) => d.level === "avoid").map((d) => d.med.split(" ")[0]).join(", ")) + ". Tick 'Unmanageable Paxlovid drug interaction' to switch to remdesivir if pharmacy agrees."]);
  if (p.rows.steroid.status === "stop") A.push(["action", "Dexamethasone ordered without severe or critical COVID: check why."]);
  if (p.rows.immuno.status === "stop") A.push(["action", "Baricitinib / tocilizumab ordered without severe or critical COVID: check why."]);
  if ((sev.level === "severe" || sev.level === "critical") && !x.on.proph && !x.on.therAC && !x.on.otherAC) A.push(["action", "No VTE prophylaxis or anticoagulant found in the orders."]);
  if (f && f.recentCd20.length) A.push(["info", "Anti-CD20 in the past year (" + esc(f.recentCd20.join(", ")) + "): severely immunosuppressed; prolonged or relapsing COVID is common."]);
  $("alerts").innerHTML = A.length ? A.map(([l, t]) => alertBox(l, t)).join("") : '<span class="muted">Nothing urgent found.</span>';
  $("alertsum").textContent = A.filter((a) => a[0] !== "info").length ? A.filter((a) => a[0] !== "info").length + " to act on" : "";

  // severity
  $("sev").innerHTML = `<div class="verdict ${SEVCLS[sev.level]}"><div class="big">${esc(sev.label)}</div><div>${esc(sev.why.join("; "))}${x.oc.why && !$("o2").value ? " <span class=\"muted\">(chart: " + esc(x.oc.why) + ")</span>" : ""}</div></div>` +
    (sev.raw !== sev.level ? `<p class="muted">By oxygen alone this would be <b>${esc(sev.raw)}</b>.</p>` : "") +
    ul(["Most patients in hospital with a positive test are NOT in hospital because of COVID and do NOT need COVID treatment.", "Patients who need O2 or organ support often need it for another reason: tick what it is for above."]);
  $("sevsum").textContent = sev.level;

  // plan
  const ROW = [["steroid", "Steroids"], ["immuno", "Immunomodulators"], ["antiviral", "Antivirals"], ["ac", "Anticoagulation"]];
  $("plan").innerHTML = ROW.map(([k, n]) => { const r = p.rows[k]; return `<div class="prow"><div class="h">${n}</div><div>${stb(r.status)}${esc(r.text)}${r.why ? `<div class="w">${esc(r.why)}</div>` : ""}</div></div>`; }).join("") +
    `<div class="prow"><div class="h">Follow-up</div><div>${ul(R.followUp(sev.level, x.on).map(esc)) || ""}</div></div>`;

  // antiviral
  const pd = R.paxlovidDose(x.egfr), rd = R.remdesivirDose(x.egfr);
  const late = x.onsetDays == null ? "Symptom onset not entered: Paxlovid must start within 5 days, remdesivir within 7 days." : `Day ${x.onsetDays} of symptoms: Paxlovid window ${x.onsetDays <= 5 ? "open" : "closed"} (≤ 5 days), remdesivir window ${x.onsetDays <= 7 ? "open" : "closed"} (≤ 7 days).`;
  $("av").innerHTML = `<div class="verdict ${p.rows.antiviral.status === "give" ? "t2" : "t1"}"><div class="big">${stb(p.rows.antiviral.status)}${esc(p.rows.antiviral.text)}</div><div>${esc(p.rows.antiviral.why)}</div></div>` +
    (sev.level !== "mild" ? `<p class="muted">The antiviral question applies to mild-moderate COVID. This patient is ${esc(sev.level)}.</p>` : "") +
    `<h3>Risk factors for severe disease</h3>${risk.reasons.length ? ul(risk.reasons.map(esc)) : '<p class="muted">None ticked.</p>'}${risk.lowThreshold.length ? `<p>Low threshold to treat: ${esc(risk.lowThreshold.join(", "))}.</p>` : ""}` +
    `<h3>Timing</h3><p>${esc(late)}</p><h3>Doses for eGFR ${x.egfr ?? "?"}</h3>${ul([esc(pd.dose) + " <span class=\"muted\">(first choice)</span>", esc(rd.dose) + " <span class=\"muted\">(if Paxlovid cannot be used: unmanageable interaction or end-stage liver disease)</span>"])}` +
    `<p class="muted">${esc(ALG.risk)}</p>`;
  $("avsum").textContent = STLAB[p.rows.antiviral.status];

  // DDI
  const meds = f ? f.active : [];
  $("ddi").innerHTML = (meds.length ? "" : '<p class="muted">No medication orders read. Check the medication list by hand.</p>') +
    (ddi.length ? `<table><thead><tr><th>Order</th><th>Level</th><th>What happens / what to do</th></tr></thead><tbody>${ddi.map((d) => `<tr><td>${esc(d.med)}</td><td>${d.level === "avoid" ? '<b class="flag">Do not combine</b>' : "Hold / adjust / monitor"}</td><td>${esc(d.what)}</td></tr>`).join("")}</tbody></table>` : meds.length ? '<p>No interaction from the short screening list. Still check the full list.</p>' : "") +
    `<p class="src">This screening list is NOT from the CTC algorithm and is not complete (written by Claude, unverified). Check every medication in the <a href="https://www.covid19-druginteractions.org/checker" target="_blank" rel="noopener">Liverpool COVID-19 Drug Interactions checker</a> and with pharmacy. "Unmanageable interactions" are the algorithm's reason to use remdesivir instead.</p>`;
  $("ddisum").textContent = ddi.length ? ddi.length + " found" + (ddi.some((d) => d.level === "avoid") ? " (1+ do not combine)" : "") : "";

  // immunomodulators
  const bd = R.baricitinibDose(x.egfr);
  $("im").innerHTML = `<h3>Steroid</h3><p>${stb(p.rows.steroid.status)}${esc(p.rows.steroid.text)}</p>${p.rows.steroid.why ? `<p class="muted">${esc(p.rows.steroid.why)}</p>` : ""}${sev.level === "severe" || sev.level === "critical" ? ul(R.DEX_ALT.map(esc)) : ""}` +
    `<h3>Immunomodulator</h3><p>${stb(p.rows.immuno.status)}${esc(p.rows.immuno.text)}</p>${p.rows.immuno.why ? `<p class="muted">${esc(p.rows.immuno.why)}</p>` : ""}` +
    `<h3>Inflammatory markers</h3><p>${infl.unknown ? "CRP and ferritin not found: order them." : infl.yes ? "Elevated: " + esc(infl.reasons.join(", ")) : `Not elevated (CRP ${x.lab.crp ?? num("crp") ?? "?"}, ferritin ${x.lab.ferritin ?? num("ferritin") ?? "?"})`}</p>` +
    `<h3>Baricitinib check</h3>${ul([bari.list.length ? '<span class="flag">Contraindicated: ' + esc(bari.list.join(", ")) + "</span>" : "No contraindication found" + (bari.missing.length ? " (missing: " + esc(bari.missing.join(", ")) + ")" : ""), bari.gastric ? "No gastric access: discuss with pharmacy (or use tocilizumab)" : "", bari.caution ? esc(bari.caution) : "", "Dose for eGFR " + (x.egfr ?? "?") + ": " + esc(bd.dose)])}`;
  $("imsum").textContent = STLAB[p.rows.immuno.status];

  // anticoagulation
  $("ac").innerHTML = `<div class="verdict ${p.rows.ac.status === "consider" ? "t2" : "t1"}"><div class="big">${stb(p.rows.ac.status)}${esc(p.rows.ac.text)}</div><div>${esc(p.rows.ac.why)}</div></div>` +
    `<h3>High bleeding risk features</h3>${bleed.reasons.length ? ul(bleed.reasons.map((r) => '<span class="flag">' + esc(r) + "</span>")) : '<p class="muted">None found (check the boxes above; recent GI bleed and intracranial conditions are not always on the problem list).</p>'}` +
    `<p class="muted">${esc(ALG.bleed)}</p>` + (x.admitDays != null ? `<p>Hospital day ${Math.floor(x.admitDays + 1)}: ${x.admitDays <= 3 ? "inside" : "past"} the 72-hour window to start therapeutic anticoagulation for COVID.</p>` : "") +
    (f && (f.cls.therAC.length || f.cls.proph.length) ? `<p><b>Ordered:</b> ${esc(f.cls.therAC.concat(f.cls.proph).join("; "))}</p>` : "");
  $("acsum").textContent = STLAB[p.rows.ac.status];

  // doses table
  const bands = [["eGFR ≥ 60", 70], ["eGFR 30-59", 45], ["eGFR 15-29", 20], ["eGFR < 15", 10]];
  const cur = (v) => x.egfr != null && ((v === 70 && x.egfr >= 60) || (v === 45 && x.egfr >= 30 && x.egfr < 60) || (v === 20 && x.egfr >= 15 && x.egfr < 30) || (v === 10 && x.egfr < 15));
  $("doses").innerHTML = `<table class="alg"><thead><tr><th>Drug</th>${bands.map(([b, v]) => `<th class="${cur(v) ? "cur" : ""}">${b}</th>`).join("")}</tr></thead><tbody>` +
    [["Nirmatrelvir/ritonavir x 5 days (≤ 5 days from onset)", (v) => (v >= 30 ? R.paxlovidDose(v).dose.replace("Nirmatrelvir/ritonavir ", "") : R.paxlovidDose(v).dose.replace("Nirmatrelvir/ritonavir ", ""))],
      ["Remdesivir (≤ 7 days from onset)", (v) => R.remdesivirDose(v).dose.replace("Remdesivir ", "")],
      ["Baricitinib (severe / critical)", (v) => R.baricitinibDose(v).dose.replace("Baricitinib ", "")],
      ["Dexamethasone (severe / critical)", () => "6 mg PO/IV daily x 10 days or until discharge"],
      ["Tocilizumab (critical)", () => "400 mg IV x 1 dose"]]
      .map(([n, fn]) => `<tr><td><b>${esc(n)}</b></td>${bands.map(([b, v]) => `<td class="${cur(v) ? "cur" : ""}">${esc(fn(v))}</td>`).join("")}</tr>`).join("") + "</tbody></table>" +
    `<p class="muted">eGFR ${x.egfr ?? "unknown"}${x.egfrCalc != null && num("egfr") == null && x.lab.egfr == null ? " (CKD-EPI 2021 from creatinine " + x.lab.cr + ")" : ""}. The highlighted column is this patient.</p>`;

  // follow-up
  const fu = R.followUp(sev.level, x.on);
  $("fu").innerHTML = (Object.values(x.on).some(Boolean) ? "" : '<p class="muted">Nothing ticked as already started. Tick what is ordered (Patient and situation) to see what to continue or stop.</p>') +
    (fu.length ? ul(fu.map(esc)) : "") +
    `<h3>All follow-up rules</h3><table class="alg"><thead><tr><th>Now</th><th>Rule</th></tr></thead><tbody>${ALG.cols.map((c, i) => `<tr><td class="${ALG.key[i] === sev.level ? "cur" : ""}"><b>${esc(c.split(":")[0])}</b></td><td class="${ALG.key[i] === sev.level ? "cur" : ""}">${esc(ALG.rows[5][1][i])}</td></tr>`).join("")}</tbody></table>`;

  // reference
  $("alg").innerHTML = `<table class="alg"><thead><tr><th></th>${ALG.cols.map((c, i) => `<th class="${ALG.key[i] === sev.level ? "cur" : ""}">${esc(c)}</th>`).join("")}</tr></thead><tbody>${ALG.rows.map(([n, cells]) => `<tr><td><b>${esc(n)}</b></td>${cells.map((c, i) => `<td class="${ALG.key[i] === sev.level ? "cur" : ""}">${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>` +
    `<p class="muted">${esc(ALG.risk)}</p><p class="muted">${esc(ALG.bleed)}</p><p class="muted">Reflection points: assess the trajectory (do not treat patients improving on their own); deteriorating in 48 h despite first-line therapy, excessively high risk (e.g. elderly on rituximab) or recurrent / recalcitrant severe infection: seek expert consultation.</p>`;
  drawGuides(sev.level);
  $("why").innerHTML = WHY.map(([h, a]) => `<h3>${esc(h)}</h3>${ul(a.map(esc))}`).join("");

  if (state.note) state.note.update();
}

/* ---------- note ---------- */
function noteBuild(full) {
  const x = state.x; if (!x) return null;
  const f = x.f, p = x.p;
  const lab = (k, n, u) => (x.lab[k] != null ? `${n} ${x.lab[k]}${u ? " " + u : ""}` : "");
  const summary = [`${f ? [f.age != null ? f.age + " y" : "", f.sex].filter(Boolean).join(" ") : "Patient"} with COVID-19${f && f.firstPos ? " (SARS-CoV-2 positive " + R.fmtD(f.firstPos.t) + ")" : ""}${x.onsetDays != null ? ", symptom onset " + x.onsetDays + " days ago" : ""}.`,
    `Severity: ${x.sev.label} - ${x.sev.why.join(", ")}.`, [lab("crp", "CRP", "mg/L"), lab("ferritin", "ferritin", "ug/L"), x.egfr != null ? "eGFR " + x.egfr : "", lab("neut", "neutrophils"), lab("lymph", "lymphocytes"), lab("plt", "platelets")].filter(Boolean).join(", ")].filter(Boolean);
  if (full && x.sev.cave.length) summary.push(...x.sev.cave);
  const line = (r) => r.text + (full && r.why ? " (" + r.why + ")" : "") + ".";
  const tx = [`Steroid: ${line(p.rows.steroid)}`, `Immunomodulator: ${line(p.rows.immuno)}`, `Antiviral: ${line(p.rows.antiviral)}`].concat(x.ddi.length && x.sev.level === "mild" ? ["Paxlovid interactions: " + x.ddi.map((d) => d.med.split(" ")[0] + (d.level === "avoid" ? " (do not combine)" : " (hold/adjust)")).join(", ") + "."] : []);
  const ac = [line(p.rows.ac)].concat(x.bleed.reasons.length ? ["High bleeding risk: " + x.bleed.reasons.join(", ") + "."] : []);
  const fu = R.followUp(x.sev.level, x.on);
  const plan = p.extra.filter((e) => e[0] !== "info").map((e) => e[1].replace(/<[^>]+>/g, "")).concat(["Reassess daily: symptoms, O2 need, trajectory; do not repeat PCR."]);
  return { stamp: Date.now(), heading: "COVID-19", sections: { summary, tx, ac, fu, plan } };
}
state.note = NoteDraft.mount($("note"), { title: "COVID-19", sections: [{ id: "summary", label: "Summary" }, { id: "tx", label: "COVID treatment", noteLabel: "COVID-19 treatment (BC CTC algorithm)" },
  { id: "ac", label: "Anticoagulation" }, { id: "fu", label: "Follow-up", on: true }, { id: "plan", label: "Plan" }], build: noteBuild });

/* ---------- load ---------- */
function autoFill(preset) {
  const s = (preset && preset.sit) || {}, f = state.f, now = Date.now();
  ["onsetDays", "flow", "fio2", "egfr", "crp", "ferritin", "neut", "lymph", "alt", "ast", "uln", "plt"].forEach((id) => { $(id).value = ""; $(id).classList.remove("typed"); });
  $("symptomatic").value = s.symptomatic || "yes";
  if (s.onsetDays !== undefined && s.onsetDays !== "") $("onsetDays").value = s.onsetDays;
  else if (f && f.firstPos && now - f.firstPos.t < 14 * DAY) $("onsetDays").placeholder = "test " + Math.floor((now - f.firstPos.t) / DAY) + " d ago";
  $("trajectory").value = s.trajectory || "stable";
  $("worse48").checked = !!s.worse48; $("moderate").checked = !!s.moderate;
  $("nosocomial").checked = !!(f && f.admitT && f.firstPos && f.firstPos.t - f.admitT > 4 * DAY);
  $("pregnant").checked = !!(f && f.prob.pregnant && f.sex === "female");
  $("o2").value = ""; // oxygen comes from the chart (device, flow, FiO2) unless picked
  $("cause").value = s.cause || "unsure";
  $("pressors").checked = !!(f && f.cls.pressor.length);
  const sevImmuno = f && (f.recentCd20.length || f.prob.transplant || f.prob.heme || f.cls.immuno.some((m) => /tacrolimus|cyclosporine|mycophenolate|sirolimus|everolimus|alemtuzumab|fludarabine|cyclophosphamide/i.test(m)));
  $("immuno").value = sevImmuno ? "severe" : f && (f.cls.immuno.length || f.prob.hiv) ? "moderate" : "none";
  $("esrd").checked = !!(f && f.prob.esrd); $("lung").checked = !!(f && f.prob.lung); $("insulin").checked = !!(f && f.cls.insulin.length);
  $("disability").checked = !!(f && f.prob.disability); $("rareBlood").checked = !!(f && f.prob.rareBlood);
  $("coag").checked = !!(f && f.prob.coag); $("dapt").checked = !!(f && f.dapt); $("giBleed").checked = !!(f && f.prob.gi); $("intracranial").checked = !!(f && f.prob.intracranial); $("epidural").checked = false;
  $("ddiBad").checked = false; $("esld").checked = !!(f && f.prob.esld && /end.?stage|decompensat|child.?pugh c|failure|K72/i.test(f.prob.esld.join(" "))); $("crrt").checked = false; $("noGastric").checked = false;
  const on = (k) => !!(f && f.cls[k] && f.cls[k].length);
  $("on-dex").checked = on("dex"); $("on-bari").checked = on("bari"); $("on-toci").checked = on("toci") || !!(f && f.meds.some((m) => C.MED.toci.test(m.text)));
  $("on-pax").checked = on("pax"); $("on-rdv").checked = on("rdv"); $("on-therAC").checked = !!(f && f.cls.therAC.some((m) => !C.MED.doac.test(m))); $("on-proph").checked = on("proph");
}
function load(raw, note, errors, preset) {
  state.f = raw ? C.parse(raw) : null;
  autoFill(preset);
  $("pstatus").textContent = note; $("clear").hidden = !raw;
  $("errs").innerHTML = errors && errors.length ? "Could not read: " + errors.map(esc).join("; ") + (errors.some((e) => /\b40[13]\b|Unauthorized|Forbidden/i.test(e)) ? ". Check the scopes in the Code Console." : ". Cerner's sandbox can be slow: reload the patient.") : "";
  if (state.note) state.note.reset();
  draw();
}
document.addEventListener("change", (e) => { const t = e.target; if (t.id === "testsel" || t.closest("#note")) return; if (t.matches("input, select")) draw(); });
document.addEventListener("input", (e) => { const t = e.target; if (t.closest("#note")) return; if (t.matches("input[type=number]")) { t.classList.toggle("typed", t.value !== ""); draw(); } });
$("clear").onclick = () => { $("testsel").value = ""; load(null, "Open from Cerner to read the chart, or pick a made-up patient:"); };
const SAMPLES = window.COVID_SAMPLES || [];
SAMPLES.forEach((p, i) => { const op = document.createElement("option"); op.value = i; op.textContent = p.label; $("testsel").appendChild(op); });
$("testsel").onchange = () => { const p = SAMPLES[$("testsel").value]; if (!p) return $("clear").onclick(); load(p.build(Date.now()), "Made-up patient: " + p.label, [], p); };

async function fromChart() {
  if (typeof FHIR === "undefined" || !(location.search.includes("code=") || location.search.includes("complete=") || sessionStorage.getItem("SMART_KEY"))) return;
  $("pstatus").textContent = "Reading the chart…";
  try {
    const client = await FHIR.oauth2.ready();
    const { raw, errors } = await C.gather(client, (msg) => ($("pstatus").textContent = msg));
    load(raw, "Chart read (read-only). Nothing is sent anywhere. Fill in symptoms, onset and what the oxygen is for: the chart cannot tell.", errors);
  } catch (e) { $("pstatus").textContent = "Could not read the chart: " + (e && e.message ? e.message : e) + ". The made-up patients still work."; }
}
const demo = new URLSearchParams(location.search).get("demo");
if (demo && SAMPLES[+demo - 1]) { $("testsel").value = String(+demo - 1); $("testsel").onchange(); } else { draw(); fromChart(); }
