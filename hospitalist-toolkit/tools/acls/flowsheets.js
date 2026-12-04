/* ACLS Flowsheets: five built-in, color-coded algorithm cards (no PDFs). Classic script, window.ACLSFlow + module.exports (data only under Node).
   A compact pill bar is inserted at the top of <main> in index.html; a pill opens the card in an overlay with Print / Save PDF (window.print scoped to the card).
   Modelled on the AHA / Heart & Stroke adult ACLS pathways, written in our own words. UNVERIFIED decision support: check doses against the code cart sheet and local protocols.
   Cardioversion energies match rules.js (2025: narrow / monomorphic VT 100 J, AF / flutter 200 J). Box click = tick it off during a code (display only, nothing is stored). */
(function (root) {
  "use strict";
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  // block helpers: kinds  s=start/stop (dark)  a=assess/rhythm (blue)  x=shock (red)  d=drug (amber)  g=goal/ROSC (green)  n=neutral action
  var B = function (k, t, sub) { return { k: k, t: t, sub: sub || "" }; };
  var SPLIT = function (cols) { return { split: cols }; };
  var NOTE = function (t) { return { note: t }; };

  var SHOCKABLE = [B("x", "Shock", "biphasic per device (typically 120–200 J), then resume CPR at once"), B("n", "CPR 2 min", "IV / IO access"), B("a", "Rhythm check", "shockable?"),
    B("x", "Shock", "same or higher energy"), B("n", "CPR 2 min", "Epinephrine 1 mg IV/IO every 3–5 min · advanced airway or supraglottic device"), B("a", "Rhythm check", "shockable?"),
    B("x", "Shock"), B("d", "CPR 2 min · antiarrhythmic", "Amiodarone 300 mg IV/IO, then 150 mg  —or—  Lidocaine 1–1.5 mg/kg, then 0.5–0.75 mg/kg"), B("n", "Treat reversible causes", "see H's & T's")];
  var NONSHOCK = [B("d", "CPR 2 min · Epinephrine 1 mg IV/IO as soon as possible", "then every 3–5 min · IV / IO access"), B("a", "Rhythm check", "shockable?  If yes → VF/pVT pathway"),
    B("n", "CPR 2 min", "advanced airway or supraglottic device · waveform capnography"), B("n", "Treat reversible causes", "see H's & T's"), B("a", "Rhythm check", "if no pulse, repeat CPR / epinephrine cycle")];

  var SHEETS = [
    { id: "arrest", pill: "Cardiac arrest", title: "Adult Cardiac Arrest", sub: "VF / pulseless VT vs asystole / PEA", blocks: [
      B("s", "Cardiac arrest — unresponsive, no normal breathing, no pulse", "shout for help · activate the code team · get the defibrillator"),
      B("n", "Start CPR", "push hard and fast 100–120/min, ≥ 5 cm deep, full recoil, minimal pauses · give O2 · attach monitor / defibrillator"),
      B("a", "Rhythm check", "VF / pVT (shockable)  or  asystole / PEA (non-shockable)"),
      { split: [{ h: "VF / pVT — shockable", c: "x", blocks: SHOCKABLE }, { h: "Asystole / PEA — non-shockable", c: "a", blocks: NONSHOCK }] },
      B("g", "Pulse and organized rhythm / abrupt rise in ETCO2 (usually > 40 mmHg)?", "→ ROSC: go to Post–Cardiac Arrest Care"),
      NOTE("CPR quality: change compressor every 2 min · ETCO2 < 10 mmHg after 20 min of good CPR = poor prognostic sign and a prompt to reassess · arterial diastolic < 20 mmHg: improve CPR."),
      { box: "ht", h: "Reversible causes — H's & T's", cols: [["Hypovolemia", "Hypoxia", "Hydrogen ion (acidosis)", "Hypo- / hyperkalemia", "Hypothermia"], ["Tension pneumothorax", "Tamponade (cardiac)", "Toxins", "Thrombosis — pulmonary (PE)", "Thrombosis — coronary (MI)"]] }] },

    { id: "brady", pill: "Bradycardia", title: "Adult Bradycardia With a Pulse", sub: "HR < 50 /min with persistent bradyarrhythmia", blocks: [
      B("s", "Bradycardia (HR < 50/min) with a pulse", "support airway and breathing · O2 if hypoxic · cardiac monitor, BP, oximetry · 12-lead ECG · IV access"),
      B("a", "Identify and treat the cause", "hypoxia, drugs (beta-blocker, CCB, digoxin), ischemia / inferior MI, high K, hypothyroid, raised ICP"),
      B("a", "Persistent bradyarrhythmia causing signs of instability?", "hypotension · acutely altered mental status · signs of shock · ischemic chest discomfort · acute heart failure"),
      SPLIT([{ h: "No — stable", c: "g", blocks: [B("g", "Observe and monitor", "treat the cause · expert consultation as needed")] },
        { h: "Yes — unstable", c: "x", blocks: [B("d", "Atropine 1 mg IV", "repeat every 3–5 min · maximum 3 mg"),
          B("a", "Atropine ineffective?"),
          B("x", "Transcutaneous pacing (TCP)", "sedate / analgesia as able — and/or —"),
          B("d", "Dopamine 5–20 mcg/kg/min  or  Epinephrine 2–10 mcg/min", "infusion, titrate to response"),
          B("n", "Expert consultation", "consider transvenous pacing · treat the cause")] }]),
      NOTE("Atropine is unlikely to work in Mobitz II or third-degree AV block with a wide QRS and in transplanted hearts: go to pacing or a chronotrope infusion early.")] },

    { id: "tachy", pill: "Tachycardia", title: "Adult Tachycardia With a Pulse", sub: "usually HR ≥ 150 /min; at lower rates look for another cause of instability", blocks: [
      B("s", "Tachycardia with a pulse", "support airway and breathing · O2 if hypoxic · monitor, BP, oximetry · 12-lead ECG if it does not delay care · IV access"),
      B("a", "Persistent tachyarrhythmia causing instability?", "hypotension · altered mental status · signs of shock · ischemic chest discomfort · acute heart failure"),
      SPLIT([{ h: "Unstable", c: "x", blocks: [B("x", "Synchronized cardioversion", "narrow regular or monomorphic VT: 100 J · AF / flutter: 200 J (increase if it fails) · re-press SYNC before each shock · sedate if feasible"),
          B("d", "Consider adenosine", "only if regular and monomorphic, while preparing cardioversion"),
          NOTE("Polymorphic VT / irregular wide QRS: defibrillate (unsynchronized).")] },
        { h: "Stable", c: "a", blocks: [B("a", "12-lead ECG or rhythm strip", "QRS narrow (< 0.12 s) or wide (≥ 0.12 s)? Regular or irregular?"),
          SPLIT([{ h: "Narrow QRS", c: "d", blocks: [B("n", "Regular: vagal maneuvers"), B("d", "Adenosine 6 mg rapid IV push", "if no conversion: 12 mg, may repeat once"), B("n", "Irregular: probable AF / flutter / MAT", "rate control (beta-blocker or diltiazem) · anticoagulation decision · expert consultation")] },
            { h: "Wide QRS", c: "d", blocks: [B("d", "Regular, monomorphic: adenosine may help diagnose / treat if SVT with aberrancy"), B("d", "Procainamide 20–50 mg/min", "until arrhythmia stops, hypotension, QRS widens 50% or max 17 mg/kg  —or—"), B("d", "Amiodarone 150 mg IV over 10 min", "repeat as needed"), NOTE("Avoid procainamide and sotalol if the QT is prolonged. Expert consultation. Cardiovert if drugs fail.")] }])] }]),
    ] },

    { id: "post", pill: "Post–arrest care", title: "Adult Post–Cardiac Arrest Care", sub: "after return of spontaneous circulation (ROSC)", blocks: [
      B("g", "ROSC", "ABCs · monitor · IV access · look for and treat the cause of the arrest"),
      B("n", "Airway and breathing", "SpO2 92–98% (avoid hyperoxia) · PaCO2 35–45 mmHg · avoid hyperventilation · waveform capnography"),
      B("n", "Hemodynamics", "SBP ≥ 90 mmHg and MAP ≥ 65 mmHg · fluids and vasopressors / inotropes as needed"),
      B("a", "12-lead ECG as soon as possible", "STEMI or high suspicion of acute MI?"),
      SPLIT([{ h: "Yes", c: "x", blocks: [B("x", "Emergent coronary angiography / PCI", "cardiology now, do not wait for neurologic recovery")] },
        { h: "No", c: "a", blocks: [B("a", "Consider urgent angiography", "if ongoing ischemia, shock or electrical instability · look for other causes (PE, bleed, sepsis, toxin)")] }]),
      B("a", "Follows commands?"),
      SPLIT([{ h: "No — comatose", c: "d", blocks: [B("d", "Targeted temperature management (TTM)", "hold a constant 32–37.5 °C for ≥ 24 h, then avoid fever"), B("n", "EEG for seizures", "treat seizures · CT head · avoid early withdrawal of care")] },
        { h: "Yes", c: "g", blocks: [B("g", "ICU monitoring", "serial exams · cardiology and rehab planning")] }]),
      B("n", "Other ICU care", "glucose 7.8–10 mmol/L (140–180 mg/dL) · avoid hypotension and hypoxia · treat precipitants · check K / Mg"),
      B("a", "Neuroprognostication", "multimodal (exam, SSEP, EEG, imaging, NSE) no earlier than 72 h after reaching normothermia · exclude sedatives and confounders · family communication")] },

    { id: "triage", pill: "ACS & stroke triage", title: "Acute Coronary Syndromes & Suspected Stroke — Rapid Triage", sub: "first minutes in the ED or on the ward", blocks: [
      SPLIT([{ h: "Chest pain / suspected ACS", c: "x", blocks: [
          B("s", "Chest pain or equivalent", "monitor, IV, O2 only if SpO2 < 90%"),
          B("x", "12-lead ECG within 10 min", "repeat q15–30 min if non-diagnostic and still symptomatic"),
          B("d", "ASA 160–325 mg chewed", "unless allergic · avoid nitrates with hypotension, RV infarct or recent PDE-5 inhibitor"),
          B("a", "ST elevation / new LBBB equivalent?"),
          B("x", "STEMI: activate cath lab", "primary PCI, first-medical-contact to device ≤ 90 min (≤ 120 min if transferred) · if PCI not available in time: fibrinolysis, door-to-needle ≤ 30 min"),
          B("d", "No ST elevation: NSTE-ACS pathway", "serial high-sensitivity troponin · anticoagulation · risk score (e.g. GRACE / HEART) · cardiology")] },
        { h: "Suspected stroke", c: "a", blocks: [
          B("s", "BE-FAST positive or sudden focal deficit", "balance, eyes, face, arm, speech, time · note the last-known-well time"),
          B("a", "Glucose, airway / SpO2, IV, bloods", "treat hypoglycemia · O2 only if SpO2 < 94%"),
          B("x", "Stroke code: non-contrast CT head ± CT angiogram", "door-to-CT ≤ 25 min"),
          B("a", "Hemorrhage on CT?"),
          B("d", "Ischemic and eligible: IV thrombolysis", "within 4.5 h of last known well · BP < 185/110 first · goal door-to-needle ≤ 60 min (many centres ≤ 30)"),
          B("x", "Large-vessel occlusion: endovascular thrombectomy", "up to 24 h in selected patients · transfer early"),
          B("n", "Hemorrhage: neurosurgery / reverse anticoagulation", "BP control · ICU")] }]),
      NOTE("Both: reassess ABCs, keep NPO until swallow screen (stroke), and know the local code / transfer pathway.")] }
  ];

  var CSS = "#fsBar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 4px}#fsBar b{font-size:12px;color:var(--muted)}#fsBar button{border-radius:14px;padding:2px 11px;font-weight:600;border-color:var(--accent);color:var(--accent)}" +
    "#fsOv{position:fixed;inset:0;z-index:2000;background:rgba(15,23,42,.55);display:flex;align-items:flex-start;justify-content:center;padding:18px;overflow:auto}" +
    "#fsOv .fsbox{background:#fff;color:#1f2933;border-radius:10px;max-width:980px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,.35)}" +
    "#fsOv .fshd{display:flex;gap:8px;align-items:center;padding:10px 16px;border-bottom:1px solid #dde3ea;position:sticky;top:0;background:#fff;border-radius:10px 10px 0 0}#fsOv .fshd h2{margin:0;font-size:17px;flex:1}#fsOv .fshd small{display:block;font-weight:400;color:#5f6c7b;font-size:12px}" +
    "#fsOv .fsbd{padding:12px 16px 16px}.fsleg{display:flex;flex-wrap:wrap;gap:6px;font-size:11.5px;margin-bottom:10px}.fsleg span{padding:1px 8px;border-radius:9px;border:1px solid}" +
    ".fsflow{display:flex;flex-direction:column;align-items:stretch;gap:0}.fsb{border:2px solid;border-radius:9px;padding:6px 10px;text-align:center;cursor:pointer;font-size:13.5px;position:relative}.fsb b{display:block}.fsb small{display:block;font-size:12px;opacity:.9}" +
    ".fsb.done{opacity:.45;text-decoration:line-through}.fsarr{text-align:center;line-height:14px;font-size:13px;color:#64748b}.fsarr:before{content:'▼'}" +
    ".k-s{background:#1f2933;color:#fff;border-color:#1f2933}.k-a{background:#e3eefc;color:#0b4a99;border-color:#0b4a99}.k-x{background:#fde8e8;color:#9b1c1c;border-color:#9b1c1c}.k-d{background:#fff1d6;color:#8a5200;border-color:#b86e00}.k-g{background:#e4f4ea;color:#1d6b3a;border-color:#1d6b3a}.k-n{background:#f1f5f9;color:#1f2933;border-color:#64748b}" +
    ".fssp{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;margin:2px 0}.fscol{border:2px dashed;border-radius:10px;padding:6px 8px}.fscol>h4{margin:0 0 6px;font-size:13px;text-align:center}" +
    ".fsnote{font-size:12px;background:#fff4e5;border:1px solid #f0c27b;border-radius:7px;padding:5px 9px;margin:6px 0;color:#5a3b00}.fsht{border:2px solid #64748b;border-radius:9px;padding:6px 10px;margin-top:8px}.fsht h4{margin:0 0 4px;font-size:13px}.fsht div{display:grid;grid-template-columns:1fr 1fr;gap:0 14px;font-size:13px}.fsft{font-size:11px;color:#5f6c7b;margin-top:10px}" +
    "@media print{body.fs-print>*:not(#fsOv){display:none!important}body.fs-print #fsOv{position:static;background:none;padding:0;display:block}body.fs-print #fsOv .fsbox{box-shadow:none;max-width:none}body.fs-print .fshd button{display:none}body.fs-print .fshd{position:static}body.fs-print *{-webkit-print-color-adjust:exact;print-color-adjust:exact}.fsb{break-inside:avoid}}";

  function node(x) {
    if (x.k) return '<div class="fsb k-' + x.k + '" onclick="this.classList.toggle(\'done\')"><b>' + esc(x.t) + "</b>" + (x.sub ? "<small>" + esc(x.sub) + "</small>" : "") + "</div>";
    if (x.note) return '<div class="fsnote">' + esc(x.note) + "</div>";
    if (x.box) return '<div class="fsht"><h4>' + esc(x.h) + "</h4><div>" + x.cols.map(function (c) { return "<ul style='margin:0;padding-left:16px'>" + c.map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") + "</ul>"; }).join("") + "</div></div>";
    if (x.split) return '<div class="fssp">' + x.split.map(function (c) { return '<div class="fscol" style="border-color:' + ({ x: "#9b1c1c", a: "#0b4a99", d: "#b86e00", g: "#1d6b3a" }[c.c] || "#64748b") + '"><h4>' + esc(c.h) + "</h4>" + flow(c.blocks) + "</div>"; }).join("") + "</div>";
    return "";
  }
  function flow(blocks) { var o = [], prev = null; blocks.forEach(function (b) { if (prev && prev.k && b.k) o.push('<div class="fsarr"></div>'); o.push(node(b)); prev = b; }); return '<div class="fsflow">' + o.join("") + "</div>"; }
  function sheetHtml(s) {
    return '<div class="fsleg"><span class="k-x">Shock / pacing / emergent</span><span class="k-d">Drug</span><span class="k-a">Assess / decide</span><span class="k-g">Goal / ROSC</span><span class="k-n">Action</span><span style="color:#5f6c7b;border-color:#cbd5e1">Click a box to tick it off</span></div>' + flow(s.blocks) +
      '<div class="fsft">Decision-support draft modelled on AHA / Heart &amp; Stroke adult ACLS pathways, in our own words; unverified. Check doses with the code cart sheet and pharmacy. It orders nothing and does not replace ACLS training or the code leader.</div>';
  }
  function close() { var o = document.getElementById("fsOv"); if (o) o.remove(); document.body.classList.remove("fs-print"); document.removeEventListener("keydown", esc2, true); }
  function esc2(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
  function open(id) {
    var s = SHEETS.filter(function (x) { return x.id === id; })[0]; if (!s) return; close();
    var o = document.createElement("div"); o.id = "fsOv";
    o.innerHTML = '<div class="fsbox" role="dialog" aria-modal="true" aria-label="' + esc(s.title) + '"><div class="fshd"><h2>' + esc(s.title) + "<small>" + esc(s.sub) + '</small></h2><button type="button" id="fsPrint">Print / Save PDF</button><button type="button" id="fsClose" aria-label="Close">✕</button></div><div class="fsbd">' + sheetHtml(s) + "</div></div>";
    o.addEventListener("mousedown", function (e) { if (e.target === o) close(); });
    document.body.appendChild(o);
    document.getElementById("fsClose").onclick = close;
    document.getElementById("fsPrint").onclick = function () { document.body.classList.add("fs-print"); var done = function () { document.body.classList.remove("fs-print"); window.removeEventListener("afterprint", done); }; window.addEventListener("afterprint", done); window.print(); };
    document.addEventListener("keydown", esc2, true);
  }
  function mount() {
    var m = document.querySelector("main"); if (!m || document.getElementById("fsBar")) return;
    var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    var bar = document.createElement("div"); bar.id = "fsBar"; bar.className = "noprint";
    bar.innerHTML = "<b>ACLS Flowsheets:</b>" + SHEETS.map(function (s) { return '<button type="button" data-fs="' + s.id + '" title="' + esc(s.title) + '">' + esc(s.pill) + "</button>"; }).join("");
    bar.addEventListener("click", function (e) { var b = e.target.closest("button[data-fs]"); if (b) open(b.getAttribute("data-fs")); });
    m.insertBefore(bar, m.firstChild);
  }
  var api = { SHEETS: SHEETS, sheetHtml: sheetHtml, open: open, close: close, mount: mount };
  root.ACLSFlow = api;
  if (typeof document !== "undefined") { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount(); }
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
