/* CIHI Hospital Harm pearls: passive decision-support hints. Classic script: window.CIHI + module.exports. No DOM work until you call a function.
   Benchmark (CIHI): harmed stay avg $44,641 vs $9,729 unharmed = ~$34,912 excess per stay; 1 in 17 hospitalizations affected. Cost/intervention wording is unverified: check local protocols.
   Surfaces (all passive, never a modal): Rounding Delights pearl rotation (tidbitPool), pills on 24h Decline Watch cards + CMG+ card (badges / pill), grey template hints under the template bar (hint).
   Switch: localStorage 'showCihiPearls' ('0' = off, default on). setEnabled() toggles <html class="cihi-off">, which hides every .cihi-pill / .cihi-hint at once. Hints are rendered outside the note textarea, so they are never in a copy or export. */
(function (root) {
  "use strict";
  var BENCH = { harmed: 44641, unharmed: 9729, excess: 34912, oneIn: 17 };
  var KEY = "showCihiPearls";
  var P = [
    { code: "A09", area: "Electrolyte / Fluid", tpl: ["chf"], rules: ["hyponatremia", "cardiorenal"],
      re: /hyponatr|hypokal|hyperkal|hypomagn|hypophosph|overcorrect|diures|furosemide|IV fluids?|maintenance fluids?/i,
      pearl: "Electrolyte/fluid harm (A09): recheck Na/K/Mg 6-12 h after any IV fluid change or diuretic dose; cap Na correction at 8 mmol/L per 24 h.",
      act: "Time-stamp the next lytes and set a stop/reassess time on IV fluids and diuretics today." },
    { code: "A05", area: "Delirium", tpl: ["delirium"], rules: ["delirium-falls"],
      re: /delirium|acute confusion|\bCAM[- ]?\+|agitat|sundown/i,
      pearl: "Delirium (A05): screen daily (4AT/CAM), then stop deliriogenic drugs (benzodiazepines, anticholinergics, opioids) before adding an antipsychotic.",
      act: "Daily 4AT, glasses/hearing aids, sleep, mobilize; deprescribe one deliriogenic drug today." },
    { code: "B13", area: "CAUTI", tpl: ["uti"], tether: "foley",
      re: /foley|indwelling (?:urinary )?catheter|urinary catheter/i,
      pearl: "CAUTI (B13): every catheter day raises risk; document an indication daily and remove at 48 h unless one applies.",
      act: "Remove the Foley today or document the indication (retention, strict I&O in shock, sacral wound)." },
    { code: "A07", area: "Hypoglycemia", tpl: [], rules: [],
      re: /hypoglyc|\bBG\s*<\s*4|glucose\s*<\s*4|sliding scale|insulin/i,
      pearl: "Hypoglycemia (A07): lower insulin when intake drops, renal function falls or steroids stop; do not leave a sliding scale on alone.",
      act: "Review basal/correction doses against today's intake, eGFR and steroid plan." },
    { code: "A01", area: "Hemorrhage", tpl: [], rules: ["gi-bleed"],
      re: /melena|hematemesis|gi bleed|hemorrhage|bleeding|anticoag|heparin|enoxaparin|apixaban|rivaroxaban/i,
      pearl: "Hemorrhage (A01): daily bleeding-risk check on anticoagulant plus antiplatelet; confirm renal dosing and hold criteria.",
      act: "Check Hb trend, renal dosing and the hold/restart plan for every anticoagulant today." },
    { code: "C21", area: "Falls / Fractures", tpl: ["delirium"], rules: ["delirium-falls"],
      re: /\bfalls?\b|\bfell\b|fracture|orthostat|benzodiazepine|zopiclone|sedative|hypnotic/i,
      pearl: "Falls/fractures (C21): orthostatic vitals and stopping sedatives/hypnotics cut in-hospital falls more than sitters do.",
      act: "Orthostatic vitals, deprescribe a sedative, bed alarm and toileting schedule." },
    { code: "POA1", area: "POA Type 1 documentation", tpl: [], gaps: true,
      re: null,
      pearl: "POA Type 1: document each condition that was present on admission (and its wording) in the admission note so it is not coded as a hospital-acquired harm.",
      act: "Add the missing diagnosis wording (e.g. hyponatremia, delirium, AKI) to the problem list with 'present on admission'." }
  ];
  var byCode = {}; P.forEach(function (x) { byCode[x.code] = x; });
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var money = function (n) { return "$" + (n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : n); };
  var EXCESS = "~" + money(BENCH.excess);

  function enabled() { try { return localStorage.getItem(KEY) !== "0"; } catch (e) { return true; } }
  function applyClass() { try { if (root.document) root.document.documentElement.classList.toggle("cihi-off", !enabled()); } catch (e) {} }
  function setEnabled(on) { try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) {} applyClass(); }

  var CSS = ".cihi-pill{position:relative;display:inline-block;font-size:10.5px;line-height:15px;padding:0 6px;margin:0 4px 2px 0;border:1px solid #e5e7eb;border-radius:9px;background:#f9fafb;color:#6b7280;cursor:help;white-space:nowrap;font-weight:500}" +
    ".cihi-pill:hover::after,.cihi-pill:focus::after{content:attr(data-tip);position:absolute;left:0;top:100%;z-index:50;margin-top:3px;width:max-content;max-width:280px;white-space:normal;background:#111827;color:#f9fafb;padding:5px 8px;border-radius:6px;font-size:11.5px;line-height:1.35;font-weight:400;box-shadow:0 2px 8px rgba(0,0,0,.25)}" +
    ".cihi-hint{display:block;font-size:11px;color:#9ca3af;user-select:none;-webkit-user-select:none;margin:2px 0 0 6px;flex-basis:100%}" +
    "html.cihi-off .cihi-pill,html.cihi-off .cihi-hint,html.cihi-off .dwcihi{display:none!important}@media print{.cihi-pill,.cihi-hint{display:none!important}}";
  function injectCss() { try { var d = root.document; if (!d || d.getElementById("cihiCss")) { applyClass(); return; } var s = d.createElement("style"); s.id = "cihiCss"; s.textContent = CSS; d.head.appendChild(s); applyClass(); } catch (e) {} }

  var negated = function (t, m) { var pre = t.slice(Math.max(0, m.index - 25), m.index), cut = Math.max(pre.lastIndexOf("."), pre.lastIndexOf("\n")); return /\b(?:no|denies|without|nil|negative for|not|resolved|removed)\b/i.test(pre.slice(cut + 1)); };
  function textHit(re, text) { if (!re) return false; var g = new RegExp(re.source, "gi"), m; while ((m = g.exec(text))) { if (!negated(text, m)) return true; if (m.index === g.lastIndex) g.lastIndex++; } return false; }
  function pText(p) { p = p || {}; var n = (p.notes || []).slice(-2).map(function (x) { return x && x.text; }); return [(p.admission && p.admission.raw) || "", p.reason || "", (p.noteDraft && p.noteDraft.text) || ""].concat(n).join("\n"); }

  /* which pearls apply to this patient: a rule with cihi_harm:'A09' firing, the built-in rule ids, a tether, a CMG gap, or wording in the notes. dw = DW.results(p) (optional). */
  function match(p, dw) {
    var out = [], text = pText(p), fired = {};
    (dw || []).forEach(function (x) { var r = x.rule || {}; if (r.cihi_harm) fired[r.cihi_harm] = 1; P.forEach(function (e) { if ((e.rules || []).indexOf(r.id) >= 0) fired[e.code] = 1; }); });
    P.forEach(function (e) {
      var on = !!fired[e.code];
      if (!on && e.tether && p && p.tether && p.tether[e.tether] && p.tether[e.tether].on) on = true;
      if (!on && e.gaps && p && p.cmgEstimate && p.cmgEstimate.gaps && p.cmgEstimate.gaps.length) on = true;
      if (!on && e.re && e.code !== "A07" && e.code !== "A01" && textHit(e.re, text)) on = true;
      if (!on && e.code === "A07" && /hypoglyc|\bBG\s*<\s*4|glucose\s*<\s*4/i.test(text)) on = true;
      if (!on && e.code === "A01" && /melena|hematemesis|gi bleed|hemorrhage/i.test(text) && textHit(/melena|hematemesis|gi bleed|hemorrhage/i, text)) on = true;
      if (on) out.push(e);
    });
    return out;
  }
  function tip(e) { return e.code + ": " + e.act + " Avoids ~" + money(BENCH.excess) + " excess cost per harmed stay (CIHI)."; }
  function pill(e) { if (!enabled()) return ""; return '<span class="cihi-pill no-print" tabindex="0" data-tip="' + esc(tip(e)) + '">CIHI · ' + EXCESS + " risk · " + esc(e.code) + "</span>"; }
  function badges(p, dw, max) { if (!enabled()) return ""; return match(p, dw).slice(0, max || 3).map(pill).join(""); }
  /* pill for one decline-watch rule (rule.cihi_harm code, or built-in rule id) */
  function rulePill(rule) { if (!enabled() || !rule) return ""; var c = rule.cihi_harm, e = c ? byCode[c] : null; if (!e) for (var i = 0; i < P.length && !e; i++) if ((P[i].rules || []).indexOf(rule.id) >= 0) e = P[i]; return e ? pill(e) : ""; }

  /* template hints (UI only): one grey line per stewardship item for the given template ids */
  function hint(ids) { if (!enabled()) return ""; var seen = {}, h = [];
    P.forEach(function (e) { if ((e.tpl || []).some(function (t) { return (ids || []).indexOf(t) >= 0; }) && !seen[e.code]) { seen[e.code] = 1; h.push('<span class="cihi-hint no-print" aria-hidden="true">CIHI ' + esc(e.code) + " · " + esc(e.act) + " (~" + money(BENCH.excess) + ")</span>"); } });
    return h.join(""); }
  /* template ids with a hint (HF/diuresis, delirium, infection) */
  var HINT_TPL = ["chf", "delirium", "uti", "cap", "cellulitis"];
  P.forEach(function (e) { if (e.code === "B13") e.tpl = ["uti", "cap", "cellulitis"]; });

  function tidbitPool() { return enabled() ? P.map(function (e) { return "💡 " + e.pearl + " [CIHI Harm · $ " + EXCESS + " per harmed stay; 1 in " + BENCH.oneIn + " stays]"; }) : []; }
  function mix(list) { var pool = tidbitPool(); if (!pool.length) return list; var out = [], i, j = 0; for (i = 0; i < list.length; i++) { out.push(list[i]); if ((i + 1) % 3 === 0 && j < pool.length) out.push(pool[j++]); } while (j < pool.length) out.push(pool[j++]); return out; }

  var api = { BENCH: BENCH, PEARLS: P, HINT_TPL: HINT_TPL, enabled: enabled, setEnabled: setEnabled, injectCss: injectCss, match: match, pill: pill, badges: badges, rulePill: rulePill, hint: hint, tidbitPool: tidbitPool, mix: mix, CSS: CSS };
  root.CIHI = api; injectCss();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
