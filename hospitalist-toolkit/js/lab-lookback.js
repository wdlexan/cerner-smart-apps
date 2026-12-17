/* Prior-lab lookback for planned orders ("order b12", "check ferritin"): logic only, no DOM.
   window.LabLB + module.exports. Detects the lab tests a plan says you will order, finds the most recent prior result
   (live Cerner FHIR Observations first, then the notebook's parsed / pasted labs) and says whether it is recent enough
   that a repeat draw may be unnecessary. UI wiring is the "Prior-lab lookback" block in tools/round/index.html.
   Window lengths are unverified decision support; edit TESTS or pick the slow-turnover window in the strip. */
(function (root) {
  "use strict";
  /* key: canonical test key. alias: how a plan names it. lab: how a result is named in a lab list / Observation display.
     loinc: codes for the FHIR query. days: "recent" window in days (slow = true uses the user-chosen slow-turnover window). */
  const TESTS = [
    { key: "b12", label: "Vitamin B12", alias: "(?:vit(?:amin)?\\.?\\s*)?b[\\s-]?12|cobalamin", lab: "b[\\s-]?12|cobalamin", loinc: ["2132-9"], days: 90, slow: true },
    { key: "folate", label: "Folate", alias: "folate|folic\\s+acid", lab: "folate|folic\\s+acid", loinc: ["2284-8"], days: 90, slow: true },
    { key: "tsh", label: "TSH", alias: "tsh|thyroid\\s+stimulating\\s+hormone", lab: "tsh|thyroid\\s+stimulating", loinc: ["3016-3", "11580-8"], days: 30, slow: true },
    { key: "ferritin", label: "Ferritin", alias: "ferritin", lab: "ferritin", loinc: ["2276-4"], days: 30, slow: true },
    { key: "a1c", label: "HbA1c", alias: "hb\\s?a1c|a1c|hemoglobin\\s+a1c|glycated\\s+h(?:a)?emoglobin|glycosylated", lab: "a1c|glycated|glycosylated", loinc: ["4548-4", "17856-6"], days: 90, slow: true },
    { key: "vitd", label: "Vitamin D (25-OH)", alias: "(?:vit(?:amin)?\\.?\\s*d(?:\\s*3)?|25[\\s-]*(?:oh|hydroxy)[\\s-]*(?:vit(?:amin)?\\.?\\s*)?d)", lab: "vit(?:amin)?\\.?\\s*d|25[\\s-]*(?:oh|hydroxy)", loinc: ["1989-3", "62292-8"], days: 90, slow: true },
    { key: "mag", label: "Magnesium", alias: "mag(?:nesium)?", lab: "magnesium|^mg$|^mag$", loinc: ["19123-9"], days: 2, slow: false },
    { key: "troponin", label: "Troponin", alias: "trop(?:onin)?s?|hs[\\s-]?tn[it]?", lab: "troponin|^trop", loinc: ["89579-7", "6598-7", "10839-9", "67151-1", "49563-0"], days: 1, slow: false },
    { key: "bnp", label: "BNP / NT-proBNP", alias: "nt[\\s-]?pro[\\s-]?bnp|bnp", lab: "bnp|natriuretic", loinc: ["30934-4", "33762-6", "83107-3"], days: 3, slow: false },
    { key: "lactate", label: "Lactate", alias: "lactate|lactic\\s+acid", lab: "lactate|lactic\\s+acid", loinc: ["2524-7", "32693-4"], days: 1, slow: false },
    { key: "lipase", label: "Lipase", alias: "lipase", lab: "lipase", loinc: ["3040-3"], days: 3, slow: false }
  ];
  TESTS.forEach((t) => { t.aliasRe = new RegExp("(?:^|[^a-z0-9])(?:" + t.alias + ")(?![a-z0-9])", "i"); t.labRe = new RegExp("(?:" + t.lab + ")", "i"); });
  const byKey = (k) => TESTS.find((t) => t.key === k) || null;

  /* a planned-order verb, then up to ~90 characters of the same clause ("check b12, folate and tsh") */
  const VERB = /\b(?:(?:plan(?:ned|ning)?\s+to|will|to|going\s+to|need\s+to|consider|please)\s+)?(?:order(?:ing)?|check(?:ing)?|send(?:ing)?|get(?:ting)?|add(?:\s*on)?|re-?check|re-?order|repeat|obtain|draw|trend|f\/u)\b/gi;
  const NEG = /\b(?:no|not|don'?t|do\s+not|doesn'?t|without|avoid|defer|deferred|unnecessary|never)\b[^.\n;,]{0,20}$/i;

  /* keys of the tests a plan text says will be ordered (whole words, negation-aware: "no need to check b12" is skipped) */
  function detect(text) {
    const s = String(text || ""), found = [];
    let m; VERB.lastIndex = 0;
    while ((m = VERB.exec(s))) {
      if (NEG.test(s.slice(Math.max(0, m.index - 40), m.index))) continue;
      const seg = s.slice(m.index + m[0].length, m.index + m[0].length + 90).split(/[.\n;]|\bthen\b|\bif\b|\bwhen\b/i)[0];
      TESTS.forEach((t) => { if (t.aliasRe.test(" " + seg) && found.indexOf(t.key) < 0) found.push(t.key); });
    }
    return found;
  }

  const numOf = (v) => { const n = parseFloat(String(v == null ? "" : v).replace(/[^\d.\-]/g, "")); return isFinite(n) ? n : null; };
  const stamp = (date, time) => { const d = String(date || ""); if (!d) return 0; const t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + "T" + (/^\d{1,2}:\d{2}/.test(time || "") ? time : "12:00") : d); return isFinite(t) ? t : 0; };

  /* newest matching result in a list of notebook labs {name,value,unit,flag,date,time}; skips pending / non-numeric-less entries only when empty */
  function fromLabs(labs, key) {
    const t = byKey(key); if (!t) return null; let best = null;
    (labs || []).forEach((l) => {
      if (!l || !t.labRe.test(String(l.name || "").trim()) || /pending/i.test(String(l.value))) return;
      if (String(l.value == null ? "" : l.value).trim() === "") return;
      const at = stamp(l.date, l.time); if (!at) return;
      if (!best || at > best.at) best = { key, value: String(l.value), unit: String(l.unit || ""), flag: String(l.flag || ""), date: l.date || "", time: l.time || "", at, source: "Parsed Labs" };
    });
    return best;
  }

  /* newest matching Observation (FHIR R4): by LOINC code, else display text */
  function fromObservations(obs, key) {
    const t = byKey(key); if (!t) return null; let best = null;
    (obs || []).forEach((o) => {
      if (!o || (o.status && /entered-in-error|cancelled/i.test(o.status))) return;
      const codings = (o.code && o.code.coding) || [], txt = String((o.code && o.code.text) || "") + " " + codings.map((c) => c.display || "").join(" ");
      const hit = codings.some((c) => t.loinc.indexOf(String(c.code || "")) >= 0) || t.labRe.test(txt.trim()) || (codings.some((c) => t.labRe.test(c.display || "")));
      if (!hit) return;
      const q = o.valueQuantity, v = q && q.value != null ? q.value : o.valueString != null ? o.valueString : o.valueCodeableConcept ? o.valueCodeableConcept.text : null;
      if (v == null || v === "") return;
      const when = o.effectiveDateTime || (o.effectivePeriod && o.effectivePeriod.start) || o.issued || "", at = stamp(when); if (!at) return;
      const flag = (((o.interpretation || [])[0] || {}).coding || [{}])[0].display || "";
      if (!best || at > best.at) best = { key, value: String(v), unit: (q && (q.unit || q.code)) || "", flag, date: when, time: "", at, source: "Cerner FHIR" };
    });
    return best;
  }

  /* FHIR result wins when there is one (chart first); otherwise the parsed / pasted labs */
  const pick = (fhir, local) => fhir || local || null;

  function windowDays(key, slowDays) { const t = byKey(key); if (!t) return 0; return t.slow && slowDays > 0 ? slowDays : t.days; }

  /* {state:'none'|'recent'|'old', days, hours, window, text} for one result */
  function status(hit, key, now, slowDays) {
    const w = windowDays(key, slowDays); if (!hit) return { state: "none", window: w, text: "No prior result found in chart/labs" };
    const ms = Math.max(0, (now || Date.now()) - hit.at), days = Math.floor(ms / 86400000), hours = Math.floor(ms / 3600000);
    const ago = days >= 1 ? days + (days === 1 ? " day ago" : " days ago") : (hours < 1 ? "just now" : hours + " h ago");
    return { state: ms <= w * 86400000 ? "recent" : "old", days, hours, window: w, ago };
  }

  /* "142 pmol/L" / "5.4 %" */
  function valueText(hit) { if (!hit) return ""; const n = numOf(hit.value); return (n != null && /^[<>]?\s*-?[\d.]+$/.test(String(hit.value).trim()) ? String(hit.value).trim() : String(hit.value)) + (hit.unit ? " " + hit.unit : ""); }

  const API = { TESTS, byKey, detect, fromLabs, fromObservations, pick, windowDays, status, valueText, stamp };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  root.LabLB = API;
})(typeof window !== "undefined" ? window : globalThis);
