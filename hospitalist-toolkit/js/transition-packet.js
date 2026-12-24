/* Transition & Safety modules 3 and 4 (window.TransitionPacket + module.exports). Deterministic, no DOM, no network.
   resolveCC -> CC recipients (FHIR primary care / care team, then the notebook CC tracker), with Hospital Directory numbers for named services.
   letter    -> plain-text primary care handover.   hahTriage -> Hospital at Home / early discharge screen.   UNVERIFIED decision support. */
(function (root) {
  "use strict";
  var TS = typeof module !== "undefined" && module.exports ? require("./transition-safety.js") : root.TransitionSafety;
  var sq = function (s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); };
  var pad = function (n) { return String(n).padStart(2, "0"); };
  function today(now) { var d = new Date(now || Date.now()); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

  /* PowerChart-friendly: plain ASCII punctuation */
  function plain(s) {
    return String(s || "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/[\u2022\u00b7]/g, "-")
      .replace(/\u2192/g, "->").replace(/\u2265/g, ">=").replace(/\u2264/g, "<=").replace(/\*\*/g, "").replace(/\u00a0/g, " ").replace(/\r\n?/g, "\n");
  }

  /* ---------------- CC ---------------- */
  function directoryPhone(role, directory) {
    var r = sq(role).toLowerCase(); if (!r || /family|primary|attending/.test(r)) return "";
    var hit = (directory || []).filter(function (e) {
      if (!e || e.category === "ward" || !e.phone) return false;
      return [e.name].concat(e.aliases || []).some(function (a) { a = sq(a).toLowerCase(); return a.length > 2 && (a === r || a.indexOf(r + " ") === 0); });
    })[0];
    return hit ? hit.phone + (hit.ext ? " ext " + hit.ext : "") : "";
  }
  /* o: {patient (notebook), fhir [{name, role, source}], ccd (js/cc-physicians.js), directory} */
  function resolveCC(o) {
    var ccd = o.ccd, p = o.patient, out = [];
    var removed = (p && p.ccRemoved) || [], unticked = ((p && p.ccDoctors) || []).filter(function (d) { return d && !d.selected; });
    var same = function (a, b) { return ccd ? ccd.same(a, b) : sq(a).toLowerCase() === sq(b).toLowerCase(); };
    var add = function (d) {
      if (!d || !d.name || (ccd && ccd.isSelf(d.name))) return;
      if (removed.some(function (r) { return same(r, d.name); }) || unticked.some(function (u) { return same(u.name, d.name); })) return;
      var ex = out.filter(function (x) { return same(x.name, d.name); })[0];
      if (ex) { if (!ex.role && d.role) ex.role = d.role; return; }
      out.push({ name: sq(d.name).replace(/^dr\.?\s*/i, ""), role: d.role || "", source: d.source || "notebook" });
    };
    /* the chart's primary care provider first, then the notebook's ticked list, then the care team */
    (o.fhir || []).filter(function (d) { return d.source === "FHIR primary care"; }).forEach(add);
    ((p && p.ccDoctors) || []).forEach(function (d) { if (d && d.selected) add(d); });
    if (p && ccd && !(p.ccDoctors || []).length) ccd.scan(p).forEach(add);
    (o.fhir || []).forEach(add);
    out.forEach(function (d) { d.phone = directoryPhone(d.role, o.directory); });
    return out;
  }

  /* ---------------- letter ---------------- */
  /* o: {p, who, rec, results, skip, cc, conditions, errors, at} */
  function letter(o) {
    var p = o.p || {}, a = p.admission || {}, d = p.discharge || {}, L = [], blank = "[__]";
    var head = function (t) { L.push("", t.toUpperCase()); };
    var list = function (items, none) { if (items.length) items.forEach(function (x) { L.push("- " + sq(x)); }); else L.push("- " + none); };
    if (o.errors && o.errors.length) L.push("DRAFT - INCOMPLETE SOURCE DATA (check, then delete this line): could not read " + o.errors.join("; "), "");
    L.push("PRIMARY CARE HANDOVER", "Patient: " + (o.who || p.name || blank), "Admitted: " + (p.admitDate || blank) + "   Discharge: " + (d.edd || blank), "Prepared: " + o.at);
    head("Reason for admission"); L.push(sq(a.oneLiner || p.reason) || blank);
    if (sq(d.diagnosis)) { head("Discharge diagnosis"); L.push(sq(d.diagnosis)); }
    if (String(a.summary || "").trim()) { head("Admission summary"); L.push(String(a.summary).trim()); }
    head("Problems and hospital course");
    var probs = (a.problems || []).filter(function (x) { return x && sq(x.text); }).map(function (x) {
      var course = sq(x.course || x.plan);
      return sq(x.text).replace(/[:.]+$/, "") + (x.status === "Resolved" ? " (resolved)" : "") + (course ? ": " + course : "");
    });
    list(probs.length ? probs : o.conditions || [], "No problem list found " + blank);
    head("Medication changes");
    var rec = o.rec, c = rec.changes;
    var manual = (d.medChanges || []).filter(function (m) { return m && sq(m.med); }).map(function (m) { return (m.type || "Change") + ": " + m.med + (sq(m.reason) ? " - " + m.reason : ""); });
    if (manual.length) { L.push("Recorded by the discharging team:"); list(manual); }
    if (!rec.compared) L.push("Automatic home vs inpatient comparison not possible (one list is empty). " + blank);
    else {
      L.push("From the home vs inpatient order comparison (confirm the discharge plan):");
      [["Started in hospital", c.started], ["Changed", c.changed], ["Stopped", c.stopped], ["Home medications not restarted", c.notRestarted]].forEach(function (g) {
        L.push(g[0] + ":"); list(g[1], "none found");
      });
    }
    head("Pending results to follow up");
    var items = o.results ? o.results.items.filter(function (i) { return !(o.skip || {})[i.id]; }) : [];
    if (items.length) items.forEach(function (i) { L.push(TS.itemLine(i)); }); else L.push("- None selected or found.");
    head("Follow-up");
    var fu = (d.followup || []).filter(function (f) { return f && sq(f.what); }).map(function (f) { return [f.type, f.what, f.when, f.status].map(sq).filter(Boolean).join(" - "); });
    String(d.fuText || "").split("\n").map(function (x) { return sq(x.replace(/^\s*[-*\u2022]\s*/, "")); }).filter(Boolean).forEach(function (x) { fu.push(x); });
    list(fu, blank);
    L.push("", "CC: " + ((o.cc || []).map(function (x) { return "Dr. " + x.name + (x.role || x.phone ? " (" + [x.role, x.phone].filter(Boolean).join(", ") + ")" : ""); }).join(", ") || blank));
    return plain(L.join("\n"));
  }

  /* ---------------- Hospital at Home / early discharge ---------------- */
  var O2_MAX_LPM = 2;   /* assumption: low-flow nasal prongs up to this is acceptable */
  var VITAL = { "Systolic BP": { loinc: "8480-6", re: /systolic/i }, "Heart rate": { loinc: "8867-4", re: /heart rate|^pulse/i }, "Respiratory rate": { loinc: "9279-1", re: /respiratory rate/i },
    "SpO2": { loinc: "59408-5 2708-6", re: /spo2|oxygen saturation/i }, "Temperature": { loinc: "8310-5 8331-1 8332-9 8333-7", re: /temperature/i } };
  var IV = /(?:^|[^A-Za-z])(?:IV|IVPB)(?![A-Za-z])|intravenous/i;
  var IV_NOT_HOME = /norepinephrine|noradrenaline|epinephrine|vasopressin|phenylephrine|dopamine|dobutamine|milrinone|nitroglycerin|nitroprusside|amiodarone|diltiazem|labetalol|insulin|heparin|argatroban|propofol|midazolam|ketamine|dexmedetomidine|fentanyl|hydromorphone|morphine|\bPCA\b|red cells|parenteral nutrition|\bTPN\b/i;
  function newest(vitals, rule, now) {
    var best = null;
    vitals.forEach(function (v) {
      if (!((v.codes || []).some(function (c) { return rule.loinc.split(" ").indexOf(c) >= 0; }) || rule.re.test(v.name || ""))) return;
      var t = Date.parse(v.date); if (!isFinite(t) || now - t > 24 * 36e5) return;
      var n = parseFloat(v.value); if (!isFinite(n)) return;
      if (/temperature/i.test(v.name || "") && (n > 50 || /f\b/i.test((v.unit || "").replace(/[^a-z]/gi, "").replace(/^deg/i, "")))) n = Math.round((n - 32) * 50 / 9) / 10;
      if (!best || t > best.t) best = { v: n, t: t };
    });
    return best;
  }
  function oxygen(vitals, o2Text, now) {
    var flow = newest(vitals, { loinc: "3151-8", re: /oxygen flow|o2 flow|flow rate.*oxygen/i }, now), fio2 = newest(vitals, { loinc: "3150-0", re: /fio2|inhaled oxygen concentration/i }, now);
    var latest = flow && (!fio2 || flow.t >= fio2.t) ? flow : null;
    if (latest) return { state: latest.v <= O2_MAX_LPM ? "met" : "unmet", detail: latest.v + " L/min (chart, last 24 h)" };
    if (fio2) return { state: fio2.v <= 0.21 || fio2.v === 21 ? "met" : "unmet", detail: "FiO2 " + fio2.v + " (chart, last 24 h)" };
    var t = sq(o2Text), m;
    if (!t) return { state: "unknown", detail: "no oxygen flow charted in 24 h and none recorded in the notebook" };
    if (/HFNC|high[- ]flow|bipap|cpap|venturi|non-?rebreather|NRB|trach|FiO2/i.test(t)) return { state: "unmet", detail: t + " (notebook)" };
    if (/room air|\bRA\b/i.test(t)) return { state: "met", detail: t + " (notebook)" };
    if ((m = /(\d+(?:\.\d+)?)\s*L(?![a-z])|(\d+(?:\.\d+)?)\s*L\/min/i.exec(t))) return { state: +(m[1] || m[2]) <= O2_MAX_LPM ? "met" : "unmet", detail: t + " (notebook)" };
    return { state: "unknown", detail: t + " (notebook, could not read the amount)" };
  }
  function hardStopHits(text, stops) {
    var sentences = String(text || "").split(/(?<=[.!?;])\s+|\n+/), hits = [];
    stops.forEach(function (s) {
      var hit = sentences.some(function (sen) {
        var re = new RegExp(s.yes.source, "gi"), m;
        while ((m = re.exec(sen))) {
          var near = sen.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40);
          if (!TS.NEG_BEFORE.test(sen.slice(0, m.index)) && !(s.ignore && s.ignore.test(near))) return true;
          if (!m[0]) break;
        }
        return false;
      });
      if (hit) hits.push(s.item);
    });
    return hits;
  }
  /* o: {vitals, stability [{name, cond, test}], meds [{name, route, ...}], medsKnown, o2Text, text, stops, edd, now} */
  function hahTriage(o) {
    var now = o.now || Date.now(), items = [], add = function (name, state, detail) { items.push({ name: name, state: state, detail: detail || "" }); };
    var vitals = o.vitals || [];
    if (!o.stability || !o.stability.length) add("Vital-sign stability", "unknown", "stability limits could not be loaded");
    else o.stability.forEach(function (s) {
      var rule = VITAL[s.name]; if (!rule) return;
      var x = newest(vitals, rule, now);
      add(s.name + " (unstable if " + s.cond + ")", !x ? "unknown" : s.test(x.v) ? "unmet" : "met", x ? String(x.v) : "none charted in 24 h");
    });
    var ox = oxygen(vitals, o.o2Text, now);
    add("Oxygen: room air or up to " + O2_MAX_LPM + " L/min", ox.state, ox.detail);
    var iv = (o.meds || []).map(TS.parseMed).filter(function (m, i) { var x = o.meds[i]; return !m.flush && IV.test([x.route, x.name, x.dose, x.freq].filter(Boolean).join(" ")); }).map(function (m) { return m.line; });
    var bad = iv.filter(function (x) { return IV_NOT_HOME.test(x); });
    if (!o.medsKnown) add("IV medications suitable for home", "unknown", "active medication orders not available");
    else add("IV medications suitable for home", bad.length ? "unmet" : "met", bad.length ? "not for home: " + bad.join("; ") : iv.length ? "IV orders to confirm with HaH: " + iv.join("; ") : "no active IV orders found");
    if (!sq(o.text) || !o.stops) add("No chart hard stop", "unknown", !o.stops ? "criteria file could not be loaded" : "no notes to search");
    else { var hits = hardStopHits(o.text, o.stops); add("No chart hard stop", hits.length ? "unmet" : "met", hits.length ? "mentioned: " + hits.join("; ") : "none found in the notes (keyword search)"); }
    ["Lives within the HaH catchment", "Home is safe for visiting staff, with support as needed", "Patient and caregiver agree"].forEach(function (x) { add(x, "confirm"); });
    var candidate = items.every(function (i) { return i.state === "met" || i.state === "confirm"; });
    var missing = items.some(function (i) { return i.state === "unknown"; }), unmet = items.some(function (i) { return i.state === "unmet"; });
    var discharge = "No discharge date set.";
    if (o.edd) {
      var days = Math.round((Date.parse(o.edd + "T00:00:00") - Date.parse(today(now) + "T00:00:00")) / 864e5);
      discharge = "Discharge date " + o.edd + (days <= 1 ? ": due within a day, so an early transfer may add little." : ": " + days + " days away.");
    }
    if (candidate && o.medsKnown && !iv.length) discharge += " No IV orders: also consider early discharge.";
    return { candidate: candidate, items: items, iv: iv, discharge: discharge, label: candidate ? "HaH Candidate \u2014 Review for Early Transfer" : "Not Yet Eligible" + (missing && !unmet ? " (data missing)" : "") };
  }

  var api = { today: today, plain: plain, resolveCC: resolveCC, directoryPhone: directoryPhone, letter: letter, hahTriage: hahTriage, oxygen: oxygen, hardStopHits: hardStopHits, O2_MAX_LPM: O2_MAX_LPM };
  root.TransitionPacket = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
