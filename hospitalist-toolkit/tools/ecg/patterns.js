/* "Can't-miss" ECG patterns: content + inline SVG drawing (no images, no network). window.EcgPatterns + module.exports.
   Drawing: beat(o) builds one schematic beat as an SVG path (baseline y=50, 1 mm ≈ 4 px); fig(beats) lays beats side by side with a grid.
   Schematic teaching illustrations only, not real tracings. Criteria are summarized from common teaching sources: unverified decision support, check local protocols / cardiology. */
(function (root) {
  "use strict";
  var Y = 50, BW = 84;
  /* ST + T segments. Each starts at the J point (x, Y - j) and ends at (x+34, Y). j = J-point height above baseline (px, up). */
  var SEG = {
    normal:   { j: 0,  d: function (x) { return "L" + (x + 8) + "," + Y + " Q" + (x + 18) + "," + (Y - 16) + " " + (x + 28) + "," + Y + " L" + (x + 34) + "," + Y; } },
    peaked:   { j: 0,  d: function (x) { return "L" + (x + 6) + "," + Y + " L" + (x + 16) + "," + (Y - 30) + " L" + (x + 26) + "," + Y + " L" + (x + 34) + "," + Y; } },
    coved:    { j: 12, d: function (x) { return "Q" + (x + 9) + "," + (Y - 13) + " " + (x + 16) + "," + (Y + 3) + " Q" + (x + 23) + "," + (Y + 11) + " " + (x + 34) + "," + Y; } },
    saddle:   { j: 9,  d: function (x) { return "L" + (x + 4) + "," + (Y - 10) + " Q" + (x + 11) + "," + (Y - 1) + " " + (x + 16) + "," + (Y - 3) + " Q" + (x + 23) + "," + (Y - 8) + " " + (x + 34) + "," + Y; } },
    concave:  { j: 6,  d: function (x) { return "Q" + (x + 8) + "," + (Y - 1) + " " + (x + 15) + "," + (Y - 8) + " Q" + (x + 22) + "," + (Y - 13) + " " + (x + 34) + "," + Y; } },
    tomb:     { j: 8,  d: function (x) { return "Q" + (x + 8) + "," + (Y - 24) + " " + (x + 20) + "," + (Y - 15) + " Q" + (x + 28) + "," + (Y - 8) + " " + (x + 34) + "," + Y; } },
    horiz:    { j: -7, d: function (x) { return "L" + (x + 20) + "," + (Y + 7) + " Q" + (x + 27) + "," + (Y + 6) + " " + (x + 34) + "," + Y; } },
    dwinter:  { j: -7, d: function (x) { return "L" + (x + 5) + "," + (Y + 6) + " L" + (x + 10) + "," + (Y + 1) + " Q" + (x + 17) + "," + (Y - 28) + " " + (x + 26) + "," + Y + " L" + (x + 34) + "," + Y; } },
    wellA:    { j: 0,  d: function (x) { return "L" + (x + 4) + "," + Y + " Q" + (x + 8) + "," + (Y - 6) + " " + (x + 12) + "," + Y + " Q" + (x + 20) + "," + (Y + 14) + " " + (x + 34) + "," + Y; } },
    wellB:    { j: 0,  d: function (x) { return "L" + (x + 4) + "," + Y + " Q" + (x + 17) + "," + (Y + 26) + " " + (x + 32) + "," + Y + " L" + (x + 34) + "," + Y; } },
    tinv:     { j: 0,  d: function (x) { return "L" + (x + 4) + "," + Y + " Q" + (x + 16) + "," + (Y + 16) + " " + (x + 30) + "," + Y + " L" + (x + 34) + "," + Y; } },
    hypoK:    { j: -4, d: function (x) { return "Q" + (x + 8) + "," + (Y + 7) + " " + (x + 14) + "," + (Y + 3) + " L" + (x + 17) + "," + Y + " Q" + (x + 26) + "," + (Y - 9) + " " + (x + 34) + "," + Y; } },
    flat:     { j: 0,  d: function (x) { return "L" + (x + 34) + "," + Y; } },
    sine:     { j: 0,  d: function (x) { return "Q" + (x + 10) + "," + (Y - 26) + " " + (x + 20) + "," + Y + " Q" + (x + 28) + "," + (Y + 18) + " " + (x + 34) + "," + Y; } }
  };
  /* QRS presets as [dx, dy] steps (dy negative = up). The last step is replaced so the line ends at the J point. */
  var QRS = {
    normal: [[2, -2], [3, -26], [4, 14], [2, 0]],  rS: [[3, 6], [3, 22], [3, 0]], qr: [[2, 10], [3, -14], [3, 0]], Rs: [[3, -34], [4, 8], [2, 0]],
    wide: [[4, -6], [7, -26], [8, 12], [3, 0]], lbbbV1: [[4, 10], [8, 30], [6, 0]], lbbbV5: [[5, -12], [6, -30], [7, -22], [3, 0]],
    rsr: [[2, -3], [2, 8], [3, -2], [5, -22], [3, 0]], tallR: [[2, -3], [3, -30], [3, 8], [2, 0]], delta: [[3, -2], [3, -10], [3, -30], [4, 12], [2, 0]],
    wideSine: [[8, -10], [10, 26], [8, 0]]
  };
  function beat(o) {
    o = o || {}; var x0 = o.x || 0, d = "M" + x0 + "," + Y, x = x0, seg = SEG[o.st || "normal"];
    var pAmp = o.p === undefined ? 7 : o.p, pr = o.pr === undefined ? 12 : o.pr;
    if (pAmp) d += " Q" + (x + 5) + "," + (Y - pAmp * 2) + " " + (x + 10) + "," + Y; else d += " L" + (x + 10) + "," + Y;
    x += 10;
    if (o.prDip) { d += " Q" + (x + pr / 2) + "," + (Y + 5) + " " + (x + pr) + "," + Y; } else d += " L" + (x + pr) + "," + Y;
    x += pr;
    var pts = QRS[o.qrs || "normal"].slice(0, -1), n = pts.length;
    pts.forEach(function (s) { x += s[0]; d += " L" + x + "," + (Y + s[1]); });
    x += QRS[o.qrs || "normal"].slice(-1)[0][0]; d += " L" + x + "," + (Y - seg.j);
    d += " " + seg.d(x);
    return { d: d, end: x + 34 };
  }
  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
  /* beats: [{label, caption?, ...beat options}] */
  function fig(beats, title) {
    var w = beats.length * BW + 8, h = 94, grid = "", i;
    for (i = 0; i <= w; i += 8) grid += "<line x1='" + i + "' y1='0' x2='" + i + "' y2='" + h + "' class='g" + (i % 40 === 0 ? " m" : "") + "'/>";
    for (i = 0; i <= h; i += 8) grid += "<line x1='0' y1='" + i + "' x2='" + w + "' y2='" + i + "' class='g" + (i % 40 === 0 ? " m" : "") + "'/>";
    var body = beats.map(function (b, k) {
      var o = {}; for (var p in b) o[p] = b[p]; o.x = 6 + k * BW; var r = beat(o);
      return "<path d='" + r.d + " L" + (o.x + BW - 4) + "," + Y + "' class='w'/><text x='" + (o.x + 2) + "' y='88' class='l'>" + esc(b.label || "") + "</text>";
    }).join("");
    return "<svg class='ecgfig' viewBox='0 0 " + w + " " + h + "' role='img' aria-label='" + esc(title || "ECG schematic") + "'><title>" + esc(title || "ECG schematic") + "</title>" + grid + body + "</svg>";
  }
  var DISC = "Schematic teaching drawings, not real tracings.";
  var P = [
    { id: "brugada", title: "Brugada syndrome (Type 1 coved vs Type 2 saddleback)", tag: "Sudden-death risk", sev: "red", tags: "brugada coved saddleback v1 v2 rsr fever sodium channel syncope vf",
      figs: [{ t: "V1–V2: Type 1 coved, Type 2 saddleback, normal", b: [{ label: "Type 1 coved", qrs: "rsr", st: "coved" }, { label: "Type 2 saddle", qrs: "rsr", st: "saddle" }, { label: "Normal V1", qrs: "rS", st: "normal" }] }],
      criteria: ["Type 1 (diagnostic): coved ST elevation ≥ 2 mm (0.2 mV) with a negative T wave in ≥ 1 right precordial lead (V1–V2) placed in the 4th, 3rd or 2nd intercostal space; spontaneous or after a sodium-channel-blocker challenge.",
        "Type 2: saddleback ST elevation, J-point ≥ 2 mm and ST trough ≥ 1 mm with positive or biphasic T. Not diagnostic alone: look for Type 1 on high leads, fever, or challenge.",
        "Think of it with syncope, nocturnal agonal breathing, unexplained VF/VT, or a family history of sudden death under 45 y.",
        "Fever unmasking: fever can convert Type 2 or a concealed pattern into Type 1 and trigger VF. Repeat the ECG when febrile, treat fever aggressively (acetaminophen, cooling) and monitor on telemetry."],
      check: ["Lead placement: repeat V1–V2 in the standard 4th space AND one or two spaces higher (3rd, 2nd). High placement can reveal a hidden pattern; V1–V2 placed too high or an electrode error can also mimic one, so confirm on a repeat tracing.",
        "Compare with old ECGs; the pattern fluctuates over hours and days."],
      mimics: ["Reversible phenocopies (Brugada-pattern, not syndrome): hyperkalemia, acute PE or RV strain, tricyclic / sodium-channel-blocker toxicity, cocaine, acute ischemia of the RV outflow tract, hypercalcemia, hypothermia.",
        "Others: RBBB / incomplete RBBB (normal terminal slope), pectus excavatum, ARVC, myo-pericarditis, mediastinal mass compressing the RVOT, athletes' early repolarization. Correct the cause and repeat before labelling it."],
      avoid: ["Avoid sodium-channel blockers: flecainide, propafenone, procainamide, ajmaline (diagnostic only, in a monitored EP setting), quinidine/disopyramide.",
        "Avoid or use cautiously: tricyclic antidepressants, some other psychotropics (lithium, some antipsychotics), local anesthetic overdose (bupivacaine), high-dose or prolonged propofol, cocaine, and large alcohol or heavy-meal loads. Check the current list at brugadadrugs.org before prescribing.",
        "Correct hyperkalemia and hypokalemia; avoid hyperthermia.",
        "Symptomatic Type 1 (syncope, VF/VT) → EP referral for ICD. Asymptomatic: EP review and lifestyle precautions."] },
    { id: "wellens", title: "Wellens syndrome (Type A & B)", tag: "Proximal LAD", sev: "red", tags: "wellens lad t wave inversion biphasic v2 v3 stress test",
      figs: [{ t: "V2–V3: Type A biphasic, Type B deep symmetric inversion", b: [{ label: "Type A biphasic", st: "wellA" }, { label: "Type B deep TWI", st: "wellB" }] }],
      criteria: ["Type A (about 25%): biphasic T waves (initial positive, terminal negative) in V2–V3. Type B (about 75%): deep, symmetric T-wave inversion in V2–V3 (sometimes V1–V4).",
        "Plus: history of recent angina, pain-free at the time of the ECG, ST segment isoelectric or < 1 mm, no precordial Q waves, preserved R-wave progression, normal or minimally elevated troponin.",
        "Means critical proximal LAD stenosis with high risk of large anterior MI within days."],
      check: ["Pattern is typically seen in the pain-free interval; repeat ECG during any chest pain for pseudo-normalization (ST elevation)."],
      mimics: ["Acute PE, CNS events (cerebral T waves), LVH, apical hypertrophic cardiomyopathy, Takotsubo, pre-excitation, post-ischemic or post-conversion T-wave changes."],
      avoid: ["AVOID stress testing (can precipitate infarction).", "Admit, anticoagulate and antiplatelet per ACS pathway, serial troponin, cardiology: early angiography."] },
    { id: "dewinter", title: "De Winter T waves", tag: "LAD occlusion equivalent", sev: "red", tags: "de winter dewinter upsloping st depression peaked t proximal lad occlusion",
      figs: [{ t: "Precordial leads: upsloping ST depression into tall symmetric T", b: [{ label: "De Winter V3", st: "dwinter" }, { label: "Hyperkalemia", st: "peaked" }] }],
      criteria: ["Upsloping ST depression ≥ 1 mm at the J point in V1–V6, merging into tall, prominent, symmetric T waves.", "Often 1–2 mm ST elevation in aVR; absence of ST elevation in the precordial leads.",
        "STEMI-equivalent: proximal LAD occlusion. Treat as a STEMI: activate the cath lab, do not wait for troponin."],
      check: ["Compare with old ECGs; evolution to classic anterior STEMI is common."],
      mimics: ["Hyperkalemia (narrow-based peaked T without the upsloping ST depression), hyperacute T waves of early STEMI, LVH, early repolarization."],
      avoid: ["Do not delay reperfusion for serial ECGs or a negative first troponin."] },
    { id: "sgarbossa", title: "Modified Smith-Sgarbossa criteria (LBBB / paced rhythm)", tag: "Occlusion MI in LBBB", sev: "red", tags: "sgarbossa smith lbbb paced pacemaker concordant discordant st elevation ischemia",
      figs: [{ t: "LBBB: concordant STE, concordant STD V1–V3, proportionally excessive discordant STE", b: [{ label: "Concordant STE", qrs: "lbbbV5", st: "tomb" }, { label: "Concordant STD V1–3", qrs: "lbbbV1", st: "horiz" }, { label: "Excess discordant", qrs: "lbbbV1", st: "tomb" }] }],
      criteria: ["Any ONE positive suggests acute coronary occlusion in LBBB (also applies to ventricular-paced rhythm):",
        "1. Concordant ST elevation ≥ 1 mm in any lead with a positive QRS (original score 5).", "2. Concordant ST depression ≥ 1 mm in V1–V3 (original score 3).",
        "3. Proportionally excessive discordant ST elevation: ST elevation ≥ 25% of the depth of the preceding S wave (ST/S ≤ -0.25) in a lead with negative QRS (modified criterion; replaces the fixed 5 mm rule).",
        "High specificity but moderate sensitivity: a negative result does not exclude MI. Use the clinical picture, serial ECGs and old tracings."],
      check: ["Compare with a prior ECG; new LBBB with an acute coronary syndrome picture is a cath-lab discussion.", "RBBB: ST depression V1–V3 raises posterior MI (see posterior MI)."],
      mimics: ["LVH, hyperkalemia, LV aneurysm, normal discordance in large-voltage leads, paced rhythm with a dominant S wave."],
      avoid: ["Do not dismiss LBBB or pacing as 'uninterpretable'. Do not wait for troponin if criteria are met and symptoms fit."] },
    { id: "lm", title: "Left main / diffuse subendocardial ischemia (aVR STE + diffuse STD) and posterior MI", tag: "High-risk ACS", sev: "red", tags: "left main avr st elevation diffuse st depression posterior mi v1 v2 v3 v7 v8 v9 circumflex",
      figs: [{ t: "aVR elevation with diffuse depression; V1–V3 posterior pattern", b: [{ label: "aVR STE", qrs: "rS", st: "tomb" }, { label: "V4–V6 STD", st: "horiz" }, { label: "V1–V3 posterior", qrs: "tallR", st: "horiz" }] }],
      criteria: ["Left main / multivessel / severe demand ischemia: ST elevation ≥ 1 mm in aVR with diffuse ST depression in ≥ 6 leads (maximal V4–V6, I, II). Suggests critical left main or three-vessel disease, or severe supply-demand mismatch.",
        "Management: treat as high-risk NSTE-ACS; if refractory pain, hemodynamic instability or arrhythmia, emergent angiography. Avoid assuming a non-cardiac cause.",
        "Posterior MI: horizontal ST depression in V1–V3, upright T waves, prominent R wave in V1–V2 (R/S > 1). Confirm with posterior leads V7–V9: ST elevation ≥ 0.5 mm. Treat as a STEMI equivalent (circumflex / RCA occlusion)."],
      check: ["Record V7–V9 whenever V1–V3 ST depression is not explained. In inferior MI also record right-sided leads (V4R)."],
      mimics: ["aVR elevation / diffuse depression: tachyarrhythmia, LVH strain, hypokalemia, digoxin effect, severe anemia or GI bleed, PE.", "V1–V3 depression: anterior ischemia, RVH strain, RBBB, early R-wave progression variants."],
      avoid: ["Nitrates and beta-blockers with caution if RV infarct or hypotension. Do not use stress testing in an unstable picture."] },
    { id: "wpw", title: "WPW pre-excitation", tag: "AV-nodal blockers dangerous in AF", sev: "red", tags: "wpw wolff parkinson white delta wave short pr accessory pathway pre-excited atrial fibrillation procainamide",
      figs: [{ t: "Short PR, delta wave, wide QRS vs normal", b: [{ label: "WPW", pr: 3, qrs: "delta", st: "tinv" }, { label: "Normal", st: "normal" }] }],
      criteria: ["Short PR < 120 ms, slurred upstroke of the QRS (delta wave), QRS > 110 ms, secondary ST-T changes. May mimic infarct Q waves or LVH.",
        "Pre-excited AFib: irregular, fast (often > 200/min), wide-complex tachycardia with varying QRS width. Risk of degeneration to VF.",
        "Orthodromic AVRT is narrow and regular; antidromic AVRT is wide and regular."],
      check: ["Look at the baseline sinus ECG for delta wave. A wide irregular tachycardia with beat-to-beat QRS variation = pre-excited AF until proven otherwise."],
      mimics: ["LBBB or ventricular pacing, hyperkalemia, hypertrophic cardiomyopathy (pseudo-delta), pseudo-infarct patterns."],
      avoid: ["AVOID AV-nodal blockers in pre-excited AF: adenosine, beta-blockers, verapamil / diltiazem, digoxin (IV amiodarone also discouraged). They can speed conduction down the pathway and cause VF.",
        "Unstable: synchronized cardioversion. Stable: procainamide (or ibutilide) with cardiology. Refer for EP study / ablation."] },
    { id: "kcl", title: "Hyperkalemia progression and hypokalemia / torsades risk", tag: "Metabolic killers", sev: "amber", tags: "hyperkalemia peaked t wave p wave loss sine wave hypokalemia u wave torsades qt long magnesium",
      figs: [{ t: "Hyperkalemia: peaked T → flat P / wide QRS → sine wave", b: [{ label: "Peaked T", st: "peaked" }, { label: "Flat P, wide", p: 2, pr: 20, qrs: "wide", st: "flat" }, { label: "Sine wave", p: 0, qrs: "wideSine", st: "sine" }] },
        { t: "Hypokalemia: ST depression, flat T, prominent U", b: [{ label: "Hypo-K / U wave", st: "hypoK" }] }],
      criteria: ["Hyperkalemia (ECG is insensitive and K is not linear): tall narrow symmetric T (about 5.5–6.5) → PR prolongation and P flattening (6.5–7.5) → loss of P, QRS widening (7–8) → sine wave, VF or asystole.",
        "Any ECG change with hyperkalemia: give IV calcium gluconate first (membrane stabilization), then shift (insulin-dextrose, beta-agonist) and remove (diuretic, binder, dialysis).",
        "Hypokalemia: ST depression, T flattening or inversion, prominent U waves, apparent QT(U) prolongation; AF and ventricular ectopy.",
        "Torsades risk rises with QTc ≥ 500 ms (or rise ≥ 60 ms), bradycardia, long-short R-R sequences, female sex, low K / Mg / Ca, structural heart disease and QT-prolonging drugs."],
      check: ["Measure the QT in the lead with the clearest T-wave end (often II or V5), average 3 beats; use Fridericia at fast or slow rates. Wide QRS: use the wide-QRS adjusted values."],
      mimics: ["Peaked T: early repolarization, hyperacute STEMI, LVH, De Winter. Hypokalemia U waves: hypomagnesemia, bradycardia, digoxin, LVH."],
      avoid: ["Torsades: IV magnesium 2 g, keep K ≥ 4.5 and Mg ≥ 2, correct Ca, stop QT-prolonging drugs (macrolides, fluoroquinolones, ondansetron, haloperidol, methadone, citalopram, antiarrhythmics III / Ia), consider overdrive pacing or isoproterenol if pause-dependent; defibrillate if pulseless."] },
    { id: "pe", title: "Acute PE strain pattern and pericarditis", tag: "Mimics of ACS", sev: "amber", tags: "pulmonary embolism s1q3t3 right heart strain t wave inversion v1 v4 inferior pericarditis pr depression diffuse concave st elevation",
      figs: [{ t: "PE: S in I, Q + inverted T in III, anterior TWI; Pericarditis: PR depression and concave STE", b: [{ label: "Lead I: S", qrs: "rS", st: "normal" }, { label: "III: Q + TWI", qrs: "qr", st: "tinv" }, { label: "V1–V4 TWI", st: "tinv" }, { label: "Pericarditis", prDip: 1, st: "concave" }] }],
      criteria: ["PE: sinus tachycardia is commonest. S1Q3T3 (S wave lead I, Q wave and T inversion lead III) is neither sensitive nor specific. Stronger sign: simultaneous T-wave inversion in V1–V4 AND inferior leads (III, aVF). Also new RBBB, right axis, P pulmonale, AF.",
        "Pericarditis: diffuse concave-upward ST elevation (I, II, III, aVF, V2–V6) with PR depression (best in II, V5–V6) and PR elevation with ST depression in aVR; no reciprocal ST depression except aVR / V1. ST/T amplitude ratio > 0.25 in V6 favors pericarditis over early repolarization.",
        "Stages: 1 diffuse STE + PR depression; 2 normalization; 3 diffuse T inversion; 4 normalization."],
      check: ["PE: Wells / PERC and D-dimer or CT; look for RV strain on echo and troponin / BNP.", "Pericarditis: look for pericardial effusion on echo; consider myocarditis if troponin is raised."],
      mimics: ["Inferior + anterior TWI: also Wellens (anterior only), posterior MI recovery, RV strain from COPD or pulmonary hypertension.", "Pericarditis vs STEMI: STEMI has regional (territorial) change with reciprocal depression and convex STE; early repolarization is stable and has a notched J point."],
      avoid: ["Pericarditis: avoid thrombolytics and be cautious with anticoagulation if effusion or hemorrhagic risk; first-line NSAID + colchicine. Do not mislabel as STEMI without territorial pattern."] }
  ];
  function render(p) {
    var li = function (a) { return "<ul>" + a.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; };
    return "<article class='pat' id='pat-" + p.id + "'><h3>" + esc(p.title) + " <span class='tg " + p.sev + "'>" + esc(p.tag) + "</span></h3>" +
      p.figs.map(function (f) { return "<figure>" + fig(f.b, f.t) + "<figcaption>" + esc(f.t) + "</figcaption></figure>"; }).join("") +
      "<h4>Bedside criteria</h4>" + li(p.criteria) + "<h4>Check / confirm</h4>" + li(p.check) + "<h4>Mimics &amp; phenocopies</h4>" + li(p.mimics) + "<h4 class='av'>Avoid / actions</h4>" + li(p.avoid) + "</article>";
  }
  var api = { PATTERNS: P, beat: beat, fig: fig, render: render, DISC: DISC };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.EcgPatterns = api;
})(typeof window !== "undefined" ? window : globalThis);
