/* Diagnosis-driven Hospital at Home (HaH) investigation & referral screen: logic + data only (no DOM).
   Classic script: window.HP + module.exports. UI wiring is the block starting `/* ---- HaH Screen` in tools/round/index.html.
   Clinical content is unverified decision support: check it against the local HaH protocol before relying on it. */
(function (root) {
  'use strict';

  /* ---- HAH_PATHWAYS: id, title, keyword triggers (whole words; a trailing * allows any ending), recommended investigations & monitoring, default treatment plan ---- */
  const HAH_PATHWAYS = [
    { id: 'cellulitis', title: 'Cellulitis',
      keywords: ['cellulitis', 'erysipelas', 'skin and soft tissue infection', 'SSTI', 'soft tissue infection', 'abscess'],
      invest: ['Mark and photograph the erythema margin; re-check daily',
        'Baseline CBC, Cr, lytes; repeat day 3',
        'Blood cultures x2 before antibiotics if febrile / systemic',
        'Point-of-care or outpatient ultrasound if abscess or DVT suspected',
        'IV antibiotic via PICC / midline (or OPAT); document stop / step-down date',
        'Limb elevation and glucose monitoring if diabetic'],
      plan: 'IV beta-lactam per local protocol (e.g. cefazolin), step down to PO once erythema is receding and afebrile 24-48 h; elevate limb; review at 48-72 h.' },
    { id: 'pyelo', title: 'Pyelonephritis / cUTI',
      keywords: ['pyelonephritis', 'cUTI', 'complicated UTI', 'complicated urinary tract infection', 'urosepsis', 'UTI', 'urinary tract infection'],
      invest: ['Urine culture and sensitivities (confirm sent); follow final result',
        'Blood cultures x2 (confirm drawn; follow final result)',
        'Daily or alternate-day Cr and lytes',
        'Renal ultrasound if obstruction / stone suspected or failing to improve at 48-72 h',
        'IV antibiotic via PICC / midline; plan oral step-down from sensitivities',
        'Oral hydration target and urine output check'],
      plan: 'IV antibiotic per local protocol / prior cultures, PO step-down once afebrile and sensitivities known; total course per protocol; review at 48-72 h.' },
    { id: 'cap', title: 'CAP (pneumonia)',
      keywords: ['community-acquired pneumonia', 'community acquired pneumonia', 'CAP', 'pneumonia', 'LRTI', 'lower respiratory tract infection'],
      invest: ['SpO2 spot checks at each visit (target >= 92%); O2 <= 4 L/min',
        'CXR done; repeat outpatient CXR in 6-8 weeks if age > 50 or smoker',
        'Blood and sputum cultures: confirm sent / follow results',
        'CBC and Cr on day 2-3',
        'IV to PO antibiotic step-down plan',
        'Respiratory rate and temperature log'],
      plan: 'Antibiotics per local CAP protocol with early PO step-down; O2 <= 4 L; escalate if SpO2 < 90% or RR rising.' },
    { id: 'hf', title: 'Heart failure / ADHF',
      keywords: ['heart failure', 'CHF', 'ADHF', 'HFrEF', 'HFpEF', 'decompensated heart failure', 'volume overload', 'fluid overload'],
      invest: ['Daily weights (same scale, morning) and strict fluid balance',
        'Daily BMP: K, Cr, Mg while on IV diuretic',
        'IV furosemide dose and response documented; PO conversion plan',
        'TTE: confirm done in the last 12 months, else arrange outpatient TTE',
        'NT-proBNP / BNP baseline',
        'BP, HR and orthostatics each visit; GDMT review before discharge from HaH'],
      plan: 'IV loop diuretic with daily weight and lyte monitoring until near dry weight, then PO diuretic; GDMT review; HF clinic follow-up.' },
    { id: 'aecopd', title: 'AECOPD',
      keywords: ['AECOPD', 'COPD exacerbation', 'exacerbation of COPD', 'COPD flare', 'COPD'],
      invest: ['SpO2 each visit (target 88-92%); O2 <= 4 L/min',
        'CXR done; no pneumonia / pneumothorax',
        'VBG / ABG if drowsy or hypercapnia suspected',
        'Prednisone 5-day course (confirm start and stop date)',
        'Antibiotics if purulent sputum / increased dyspnea; sputum culture if sent',
        'Nebulizer / inhaler technique and spacer check'],
      plan: 'Short-acting bronchodilators, prednisone 5 days, antibiotics if indicated, controlled O2; review inhaler plan and follow-up.' },
    { id: 'vte', title: 'DVT / PE',
      keywords: ['DVT', 'deep vein thrombosis', 'deep venous thrombosis', 'pulmonary embol*', 'VTE', 'venous thromboembolism'],
      invest: ['Diagnosis confirmed on imaging (US / CTPA) and report in chart',
        'sPESI / PESI documented (PE)',
        'Baseline CBC, Cr, INR, liver panel',
        'TTE or troponin / BNP if intermediate-risk PE',
        'Anticoagulant started: agent, dose, first-dose time; teach self-injection if LMWH',
        'Bleeding risk and drug-interaction review'],
      plan: 'Therapeutic anticoagulation (LMWH or DOAC per local protocol), teaching, outpatient follow-up for duration and cancer / thrombophilia work-up as appropriate.' },
    { id: 'bacteremia', title: 'Bacteremia / Osteomyelitis',
      keywords: ['bacteremia', 'bacteraemia', 'bloodstream infection', 'BSI', 'osteomyelitis', 'discitis', 'septic arthritis'],
      invest: ['Serial blood cultures until negative (document clearance date)',
        'Echo: TTE (TEE per ID) for S. aureus / enterococcus / persistent bacteremia',
        'Imaging of the source (MRI / CT / US) done or booked',
        'Weekly OPAT labs: CBC, Cr, LFTs, ESR / CRP; drug levels if vancomycin',
        'PICC / midline for long-course IV antibiotic; confirm tip position',
        'ID consult / OPAT referral with planned stop date'],
      plan: 'Targeted IV antibiotic via PICC under ID / OPAT guidance; duration per source and clearance of cultures; weekly labs.' },
    { id: 'aki', title: 'AKI / Dehydration',
      keywords: ['AKI', 'acute kidney injury', 'acute renal failure', 'dehydration', 'prerenal', 'hypovolemia', 'hypovolaemia'],
      invest: ['Daily Cr, urea and lytes until trend is clear',
        'Urinalysis and urine lytes; bladder scan if retention suspected',
        'Renal ultrasound if no prerenal cause or not improving',
        'Daily weight and orthostatic BP; oral / IV fluid plan',
        'Hold nephrotoxins and ACEi / ARB / SGLT2i / diuretics; renally dose all meds',
        'Document baseline Cr and target'],
      plan: 'IV or oral rehydration with daily Cr and lytes; stop nephrotoxins; repeat labs until Cr plateaus then falls; PCP follow-up.' }
  ];
  HAH_PATHWAYS.forEach(function (p) {
    p.invest = p.invest.map(function (t, i) { return { id: p.id + '.' + i, text: t }; });
  });

  const IV_ACCESS = ['PIV', 'Midline', 'PICC', 'None yet'];
  /* Greater Victoria municipalities (hint only; the catchment box is always ticked by hand) */
  const CATCHMENT_RE = /\b(victoria|saanich|saanichton|oak bay|esquimalt|view royal|langford|colwood|metchosin|highlands|sidney|brentwood bay|royal oak|cordova bay|gordon head)\b/i;

  /* hard exclusions: a match turns off the auto banner; each is ignored when negated just before it ("no telemetry", "off telemetry") */
  const EXCLUSIONS = [
    ['ICU / critical care', /\b(ICU|CCU|HAU|critical care|intubated|ventilated|vasopressors?|inotropes?|BiPAP|high[- ]flow)\b/i],
    ['Telemetry', /\b(telemetry|cardiac monitoring|continuous (ECG|cardiac) monitor\w*)\b/i],
    ['Unhoused / no fixed address', /\b(unhoused|homeless|no fixed (address|abode)|shelter|living (in|on) the street|encampment)\b/i]
  ];
  const NEG_RE = /\b(no|not|without|denies|negative for|nil|off|d\/c'?d?|discontinued|removed|resolved|never)\b[^.\n]{0,25}$/i;

  function esc(s) { return String(s == null ? '' : s).replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&'); }
  function kwRe(k) {
    const open = /\*$/.test(k), core = esc(k.replace(/\*$/, ''));
    return new RegExp('(?<![A-Za-z0-9])' + core + (open ? '' : '(?![A-Za-z0-9])'), 'i');
  }
  const KWRE = {};
  HAH_PATHWAYS.forEach(function (p) { KWRE[p.id] = p.keywords.map(kwRe); });

  function byId(id) { for (let i = 0; i < HAH_PATHWAYS.length; i++) if (HAH_PATHWAYS[i].id === id) return HAH_PATHWAYS[i]; return null; }

  /* ---- Clinical safety exclusion gate: runs BEFORE any diagnosis is matched; ANY hit = "Ineligible for HaH" and match() returns no pathway ----
     ctx may carry structured values (win over note text): ctx.labs = {pH,HCO3,AG,Na,K,Cl,lactate,eGFR} (numbers), ctx.vitals = {sbp,hr,rr,spo2}.
     Missing values are read from the note text (reason, problems, admission, notes). A value is skipped when written as baseline / history / negated.
     Cut-offs are the user's (unverified decision support; check the local HaH protocol). Returns {ineligible, reasons:[strings]}. */
  const GATE_NEG = /\b(no|not|without|denies|denied|negative for|nil|never|resolved|ruled out|r\/o|history of|hx of|h\/o|prior|previous|past|remote|baseline|usual|chronic)\b[^.\n]{0,25}$/i;
  const GATE_STATES = [
    ['DKA', /\bDKA\b/i], ['ketoacidosis', /\bketoacidosis\b/i], ['adrenal crisis', /\badrenal crisis\b/i], ['septic shock', /\bseptic shock\b/i],
    ['GI bleed', /\bGI bleed(?:ing)?\b/i], ['melena', /\bmelena\b/i], ['hematemesis', /\bhaematemesis\b|\bhematemesis\b/i],
    ['acute delirium', /\bacute delirium\b/i], ['intractable vomiting', /\bintractable vomiting\b/i],
    ['unable to tolerate PO', /\bunable to (?:tolerate|take) (?:PO|oral(?:ly)?)\b/i], ['continuous insulin infusion', /\bcontinuous insulin infusion\b|\binsulin infusion\b|\binsulin drip\b/i]];
  /* every reading of a lab/vital in the text; "7.14 -> 7.32" keeps the last number; readings near baseline / history words are skipped */
  function readings(text, nameRe) {
    const out = [], re = new RegExp('(?<![A-Za-z0-9])(?:' + nameRe + ')\\s*(?:level|of|is|was|:|=)?\\s*' + '(\\d+(?:\\.\\d+)?)((?:\\s*(?:→|->|=>)\\s*\\d+(?:\\.\\d+)?)*)', 'gi');
    let m; while ((m = re.exec(text))) {
      if (GATE_NEG.test(text.slice(Math.max(0, m.index - 30), m.index))) continue;
      const chain = (m[2] || '').match(/\d+(?:\.\d+)?/g); out.push(parseFloat(chain ? chain[chain.length - 1] : m[1])); }
    return out;
  }
  function gate(ctx) {
    ctx = ctx || {};
    const text = [ctx.reason, (ctx.problems || []).join('\n'), ctx.admission, ctx.notes].map(function (x) { return String(x || ''); }).join('\n');
    const L = ctx.labs || {}, V = ctx.vitals || {}, why = [];
    const num = function (v) { return v == null || v === '' || isNaN(Number(v)) ? null : Number(v); };
    const pick = function (struct, re, test) { const s = num(struct); if (s != null) return [s]; return readings(text, re).filter(function (x) { return x != null; }); };
    const any = function (arr, f) { return arr.some(f); };
    /* acid-base */
    const ph = pick(L.pH, 'v?pH|venous pH|arterial pH').filter(function (x) { return x > 6.5 && x < 8; }),
      hco3 = pick(L.HCO3, 'HCO3-?|bicarb(?:onate)?').filter(function (x) { return x < 60; });
    let ag = pick(L.AG, 'anion gap|AG').filter(function (x) { return x < 60; });
    if (!ag.length) { const na = pick(L.Na, 'Na\\+?|sodium'), cl = pick(L.Cl, 'Cl-?|chloride'); if (na.length && cl.length && hco3.length) ag = [Math.round(na[na.length - 1] - cl[cl.length - 1] - hco3[hco3.length - 1])]; }
    if (any(ph, function (x) { return x < 7.30; })) why.push('pH < 7.30 (' + Math.min.apply(null, ph) + ')');
    if (any(ph, function (x) { return x > 7.52; })) why.push('pH > 7.52 (' + Math.max.apply(null, ph) + ')');
    if (any(hco3, function (x) { return x < 16; })) why.push('HCO3 < 16 (' + Math.min.apply(null, hco3) + ')');
    if (any(ag, function (x) { return x >= 16; })) why.push('anion gap >= 16 (' + Math.max.apply(null, ag) + ')');
    /* vital signs (structured first, else the note text) */
    const bp = []; { const re = /(?<![A-Za-z0-9])(?:BP|blood pressure)\s*[:=]?\s*(\d{2,3})\s*\/\s*\d{2,3}/gi; let m; while ((m = re.exec(text))) if (!GATE_NEG.test(text.slice(Math.max(0, m.index - 30), m.index))) bp.push(+m[1]); }
    const sbp = num(V.sbp) != null ? [num(V.sbp)] : bp.concat(readings(text, 'SBP')),
      hr = num(V.hr) != null ? [num(V.hr)] : readings(text, 'HR|heart rate|pulse'),
      rr = num(V.rr) != null ? [num(V.rr)] : readings(text, 'RR|resp(?:iratory)? rate'),
      sp = num(V.spo2) != null ? [num(V.spo2)] : readings(text, 'SpO2|O2 sats?|sats?|oxygen saturation').filter(function (x) { return x >= 40 && x <= 100; });
    if (any(sbp, function (x) { return x < 95 && x >= 40; })) why.push('SBP < 95 (' + Math.min.apply(null, sbp.filter(function (x) { return x >= 40; })) + ')');
    if (any(hr, function (x) { return x > 110 && x < 260; })) why.push('HR > 110 (' + Math.max.apply(null, hr) + ')');
    if (any(rr, function (x) { return x > 24 && x < 80; })) why.push('RR > 24 (' + Math.max.apply(null, rr) + ')');
    if (any(sp, function (x) { return x < 90; }) && !/\b(?:chronic (?:hypercapni\w*|CO2 retention)|CO2 retainer|baseline hypercapni\w*)\b/i.test(text)) why.push('SpO2 < 90% (' + Math.min.apply(null, sp) + ')');
    /* electrolytes / renal / metabolic */
    const k = pick(L.K, 'K\\+?|potassium').filter(function (x) { return x > 1 && x < 10; }), na = pick(L.Na, 'Na\\+?|sodium').filter(function (x) { return x > 90 && x < 200; }),
      lac = pick(L.lactate, 'lactate|lactic acid').filter(function (x) { return x < 30; }), gfr = pick(L.eGFR, 'eGFR|GFR').filter(function (x) { return x < 200; });
    if (any(k, function (x) { return x >= 5.5; })) why.push('K >= 5.5 (' + Math.max.apply(null, k) + ')');
    if (any(k, function (x) { return x < 3.0; })) why.push('K < 3.0 (' + Math.min.apply(null, k) + ')');
    if (any(na, function (x) { return x < 128; })) why.push('Na < 128 (' + Math.min.apply(null, na) + ')');
    if (any(na, function (x) { return x > 150; })) why.push('Na > 150 (' + Math.max.apply(null, na) + ')');
    if (any(lac, function (x) { return x >= 2.5; })) why.push('lactate >= 2.5 (' + Math.max.apply(null, lac) + ')');
    if (any(gfr, function (x) { return x < 30; }) && /\b(?:oligur\w*|anuri\w*|vomit\w*|emesis|poor urine output|low urine output)\b/i.test(text)) why.push('acute eGFR < 30 with oliguria / vomiting (' + Math.min.apply(null, gfr) + ')');
    /* high-acuity states */
    GATE_STATES.forEach(function (g) {
      const re = new RegExp(g[1].source, 'gi'); let m;
      while ((m = re.exec(text))) { if (!GATE_NEG.test(text.slice(Math.max(0, m.index - 30), m.index))) { why.push(g[0]); break; } }
    });
    return { ineligible: why.length > 0, reasons: why };
  }

  /* ctx = {reason, problems:[strings], admission, notes}; reason x5, active problems x3, admission note / daily notes x1 (per keyword that hits) */
  function match(ctx) {
    ctx = ctx || {};
    const g = gate(ctx);            /* safety gate FIRST: an unstable / high-acuity patient is never matched to a HaH pathway */
    if (g.ineligible) { const none = []; none.blocked = g.reasons; return none; }
    const reason = String(ctx.reason || ''), probs = (ctx.problems || []).join('\n'),
      other = String(ctx.admission || '') + '\n' + String(ctx.notes || '');
    const res = HAH_PATHWAYS.map(function (p, idx) {
      let s = 0;
      KWRE[p.id].forEach(function (re) {
        if (re.test(reason)) s += 5; if (re.test(probs)) s += 3; if (re.test(other)) s += 1;
      });
      return { id: p.id, title: p.title, score: s, idx: idx };
    }).filter(function (r) { return r.score > 0; });
    res.sort(function (a, b) { return b.score - a.score || a.idx - b.idx; });
    res.blocked = [];
    return res;
  }

  function exclusions(text) {
    const t = String(text || ''), out = [];
    EXCLUSIONS.forEach(function (e) {
      const re = new RegExp(e[1].source, 'gi');
      let m;
      while ((m = re.exec(t))) {
        const before = t.slice(Math.max(0, m.index - 40), m.index);
        if (!NEG_RE.test(before)) { out.push(e[0]); break; }
      }
    });
    return out;
  }

  /* state: {path, chk:{id:false}, custom:[{text,on}], plan, v:{vitals,catch,consent,access}} ; an item is ticked unless chk[id]===false */
  function itemsOn(path, st) {
    const p = byId(path);
    return (p ? p.invest : []).filter(function (it) { return !(st && st.chk && st.chk[it.id] === false); }).map(function (it) { return it.text; });
  }
  function customOn(st) { return ((st && st.custom) || []).filter(function (c) { return c && c.text && c.on !== false; }).map(function (c) { return c.text; }); }
  function planText(path, st) {
    if (st && typeof st.plan === 'string') return st.plan;
    const p = byId(path); return p ? p.plan : '';
  }
  function titleOf(path) { const p = byId(path); return p ? p.title : (path === 'custom' ? 'Custom workup' : ''); }

  /* SMS / Teams referral text. Values that are not in the chart stay [__] */
  function consultText(p, st) {
    p = p || {}; st = st || {};
    const f = function (x) { x = String(x == null ? '' : x).trim(); return x || '[__]'; };
    const v = st.v || {}, yn = function (b) { return b ? 'Yes' : 'Not confirmed'; };
    const demo = [f(p.name), [p.age ? String(p.age).replace(/\D+$/, '') + 'y' : '', p.sex || ''].filter(Boolean).join(' ') || '[__]'].join(', ');
    const dx = titleOf(st.path) || '[__]';
    const inv = itemsOn(st.path, st).concat(customOn(st));
    const L = [];
    L.push('HaH referral - ' + dx);
    L.push('Pt: ' + demo + (p.room ? ' (rm ' + p.room + ')' : ''));
    L.push('MRN ' + f(p.mrn) + ' | PHN ' + f(p.phn) + ' | DOB ' + f(p.dob));
    L.push('Address: ' + f(p.address) + ' | Ph: ' + f(p.phone || p.cell) + (p.phone && p.cell ? ' / cell ' + p.cell : ''));
    if (p.reason) L.push('Admitted for: ' + p.reason);
    L.push('');
    L.push('Dx: ' + dx);
    L.push('Please complete / monitor:');
    if (inv.length) inv.forEach(function (t) { L.push('- ' + t); }); else L.push('- [__]');
    L.push('');
    L.push('Treatment plan: ' + f(planText(st.path, st)));
    L.push('');
    L.push('Safety check:');
    L.push('1. Stable vitals, O2 <= 4 L: ' + yn(v.vitals));
    L.push('2. Greater Victoria catchment + working phone: ' + yn(v.catch));
    L.push('3. Patient / family consent: ' + yn(v.consent));
    L.push('4. IV access: ' + (v.access || '[__]'));
    L.push('');
    L.push('Thanks, Dr. Dong');
    return L.join('\n');
  }

  const api = { HAH_PATHWAYS: HAH_PATHWAYS, IV_ACCESS: IV_ACCESS, CATCHMENT_RE: CATCHMENT_RE, byId: byId, match: match, gate: gate, exclusions: exclusions,
    itemsOn: itemsOn, customOn: customOn, planText: planText, titleOf: titleOf, consultText: consultText };
  root.HP = api; root.HAH_PATHWAYS = HAH_PATHWAYS;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
