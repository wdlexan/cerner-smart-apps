/* ECG Interpreter: pure logic (no DOM). window.EcgRules + module.exports. Used by app.js and tests/test_ecg.js.
   qtc(qt, hr, qrs, wideOn)  -> {rr, bazett, fridericia, framingham, adj:{...}|null, max, flag}
   axis(I, aVF)              -> {label, short}   I / aVF are '+', 'iso' or '-'
   note(state, stamp)        -> the "ECG INTERPRETATION" text block
   Formulas: Bazett QT/sqrt(RR); Fridericia QT/cbrt(RR); Framingham QT + 154(1-RR) (RR in s, QT in ms).
   Wide-QRS correction (Bogossian-type, approximation: unverified, check the source before relying on it): QT is reduced by half of the QRS excess over 90 ms before correcting. */
(function (root) {
  "use strict";
  var QT_LIMIT = 500, WIDE_QRS = 120, QRS_REF = 90;
  var num = function (v) { var n = parseFloat(String(v == null ? "" : v).replace(",", ".")); return isFinite(n) && n > 0 ? n : null; };
  var r0 = function (x) { return Math.round(x); };
  function formulas(qt, rr) { return { bazett: r0(qt / Math.sqrt(rr)), fridericia: r0(qt / Math.cbrt(rr)), framingham: r0(qt + 154 * (1 - rr)) }; }
  function qtc(qt, hr, qrs, wideOn) {
    qt = num(qt); hr = num(hr); qrs = num(qrs);
    if (!qt || !hr || hr < 20 || hr > 300) return null;
    var rr = 60 / hr, out = formulas(qt, rr); out.rr = Math.round(rr * 1000) / 1000;
    out.qtAdj = null; out.adj = null;
    if (qrs && qrs >= WIDE_QRS && wideOn !== false) { out.qtAdj = r0(qt - 0.5 * (qrs - QRS_REF)); out.adj = formulas(out.qtAdj, rr); }
    var vals = [out.bazett, out.fridericia, out.framingham].concat(out.adj ? [out.adj.bazett, out.adj.fridericia, out.adj.framingham] : []);
    out.max = Math.max.apply(null, vals); out.flag = out.max >= QT_LIMIT;
    out.flagWhich = [];
    ["bazett", "fridericia", "framingham"].forEach(function (k) { if (out[k] >= QT_LIMIT) out.flagWhich.push(k); if (out.adj && out.adj[k] >= QT_LIMIT) out.flagWhich.push("wide-QRS " + k); });
    out.bazettCaution = hr > 100 || hr < 50;   // Bazett over-corrects at fast rates
    return out;
  }
  /* Lead I and aVF quick axis (each '+', 'iso', '-') */
  function axis(I, aVF) {
    if (!I || !aVF) return null;
    var k = I + "|" + aVF, M = {
      "+|+": ["Normal axis", "Normal"], "+|iso": ["Normal axis (about 0°)", "Normal"], "iso|+": ["Normal axis (about +90°)", "Normal"],
      "+|-": ["Left axis deviation (confirm with lead II: LAD if II also negative)", "LAD"], "iso|-": ["Left axis deviation (about -90°)", "LAD"],
      "-|+": ["Right axis deviation", "RAD"], "-|iso": ["Right axis deviation (about 180°)", "RAD"],
      "-|-": ["Extreme axis deviation (northwest axis)", "Extreme"], "iso|iso": ["Axis indeterminate (both leads isoelectric)", "Indeterminate"] };
    return { label: M[k][0], short: M[k][1] };
  }
  var TERR = { ant: "anterior V1–V4", lat: "lateral I, aVL, V5–V6", inf: "inferior II, III, aVF", post: "posterior V1–V3 (reciprocal)", avr: "aVR", dif: "diffuse" };
  var list = function (set) { return Object.keys(TERR).filter(function (k) { return set && set[k]; }).map(function (k) { return TERR[k]; }); };
  var has = function (f, k) { return !!(f && f[k]); };
  function note(s, stamp) {
    s = s || {}; var L = [], f = s.flags || {}, hr = num(s.hr), q = qtc(s.qt, s.hr, s.qrs, s.wide);
    var rh = [s.rhythm || "", hr ? hr + " bpm" : ""].filter(Boolean).join(", ");
    if (rh) L.push("Rate/rhythm: " + rh + ".");
    var ax = axis(s.I, s.aVF); if (ax) L.push("Axis: " + ax.label + ".");
    var iv = [];
    if (num(s.pr)) iv.push("PR " + r0(num(s.pr)) + " ms" + (num(s.pr) > 200 ? " (1° AV block)" : num(s.pr) < 120 ? " (short)" : ""));
    if (num(s.qrs)) iv.push("QRS " + r0(num(s.qrs)) + " ms" + (num(s.qrs) >= WIDE_QRS ? " (wide)" : ""));
    if (num(s.qt)) {
      var t = "QT " + r0(num(s.qt)) + " ms";
      if (q) { t += ", QTc " + q.fridericia + " ms (Fridericia), " + q.bazett + " (Bazett), " + q.framingham + " (Framingham)"; if (q.adj) t += "; wide-QRS adjusted " + q.adj.fridericia + " (Fridericia), " + q.adj.bazett + " (Bazett)"; if (q.flag) t += " — PROLONGED QTc ≥ 500 ms: torsades risk, review QT-prolonging drugs and K/Mg/Ca"; }
      iv.push(t);
    }
    if (iv.length) L.push("Intervals: " + iv.join("; ") + ".");
    var cm = Object.keys(s.flagLabels || {}).filter(function (k) { return has(f, k) && k !== "nost"; }).map(function (k) { return s.flagLabels[k]; });
    if (cm.length) L.push("Conduction/morphology: " + cm.join(", ") + ".");
    var st = [], a = list(s.ste), b = list(s.std), c = list(s.twi);
    if (a.length) st.push("ST elevation " + a.join("; ")); if (b.length) st.push("ST depression " + b.join("; ")); if (c.length) st.push("T-wave inversion " + c.join("; "));
    if (st.length) L.push("ST-T: " + st.join("; ") + ".");
    else if (has(f, "nost")) L.push("ST-T: No acute ST-T changes.");
    if (s.other && String(s.other).trim()) L.push(String(s.other).trim().replace(/\.?$/, "."));
    if (!L.length) return "";
    return ["ECG INTERPRETATION" + (stamp ? " (" + stamp + ")" : "")].concat(L).join("\n");
  }
  /* QT-prolongation differential (unverified decision support). Drug names are matched as whole words, case-insensitive. */
  var QT_PANEL = 470, QT_DELTA = 60;
  var QT_DRUGS = [
    ["Antiarrhythmics", ["amiodarone", "sotalol", "dofetilide", "procainamide", "flecainide"]],
    ["Antimicrobials", ["levofloxacin", "moxifloxacin", "ciprofloxacin", "azithromycin", "clarithromycin", "fluconazole", "voriconazole"]],
    ["Psychotropics & antiemetics", ["haloperidol", "droperidol", "quetiapine", "olanzapine", "risperidone", "ziprasidone", "citalopram", "escitalopram", "amitriptyline", "ondansetron", "metoclopramide"]],
    ["Analgesics / other", ["methadone", "tacrolimus"]]];
  var QT_OTHER = [
    ["Electrolytes", ["Hypokalemia", "Hypomagnesemia", "Hypocalcemia", "Diuretic wasting (loop / thiazide K, Mg loss)"]],
    ["Medical / cardiac causes", ["Bradycardia / AV block", "Acute ischemia", "Decompensated heart failure", "CNS catastrophe (SAH / ICH / stroke)", "Hypothyroidism", "Hypothermia", "Congenital long QT syndrome"]]];
  /* tier(q, baseline) -> {level:'none'|'elevated'|'high', max, delta, why[]}; q = qtc() result, baseline = prior QTc ms */
  function tier(q, baseline) {
    if (!q) return { level: "none", max: null, delta: null, why: [] };
    var b = num(baseline), d = b ? q.max - b : null, why = [];
    if (q.max > 500) why.push("QTc " + q.max + " ms > 500"); if (d != null && d >= QT_DELTA) why.push("rise of " + d + " ms from baseline " + b + " (≥ " + QT_DELTA + ")");
    return { level: why.length ? "high" : q.max > QT_PANEL ? "elevated" : "none", max: q.max, delta: d, why: why };
  }
  /* scanMeds(text) -> [{cls, drug}] for QT drugs named in pasted note / medication text (not negation-aware: verify each is active) */
  function scanMeds(text) {
    var t = String(text || ""), out = [];
    QT_DRUGS.forEach(function (c) { c[1].forEach(function (d) { if (new RegExp("(^|[^a-z0-9])" + d + "([^a-z0-9]|$)", "i").test(t)) out.push({ cls: c[0], drug: d }); }); });
    return out;
  }
  var api = { QT_PANEL: QT_PANEL, QT_DELTA: QT_DELTA, QT_DRUGS: QT_DRUGS, QT_OTHER: QT_OTHER, tier: tier, scanMeds: scanMeds, qtc: qtc, axis: axis, note: note, num: num, QT_LIMIT: QT_LIMIT, WIDE_QRS: WIDE_QRS, TERR: TERR };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.EcgRules = api;
})(typeof window !== "undefined" ? window : globalThis);
