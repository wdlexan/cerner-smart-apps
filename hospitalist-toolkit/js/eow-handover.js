/* End of Week Handover Note (Rounding notebook header button). Classic script: window.EOW + module.exports.
   No DOM. tools/round/index.html gathers one plain "facts" object per patient (eowFacts) from the notebook record,
   cached Cerner FHIR first and the pasted admission note as fallback, then EOW.format(facts, hdr) renders the exact
   I-PASS style template as plain text for Cerner PowerChart. Missing values stay [__].
   Generated text drops "Treat:" prefixes and parenthetical glosses (clean). Unverified decision support. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.EOW = api;
})(typeof window !== "undefined" ? window : null, function () {
  var BLANK = "[__]";
  var DEFAULT_OUTGOING = "Dr. Wayne A. Dong";
  var SEVS = ["Stable", "Watcher", "Unstable"];

  function s(v) { return v == null ? "" : String(v).replace(/\s+/g, " ").trim(); }
  function or(v) { v = s(v); return v ? v : BLANK; }
  /* drop "Treat:" prefixes and parenthetical glosses from generated clinical text */
  function clean(t) {
    t = s(t);
    for (var i = 0; i < 3; i++) t = t.replace(/\s*\([^()]*\)/g, "");
    return t.replace(/(^|[;:.]\s+|^\s*[-•]\s*)treat(?:ment)?\s*:\s*/gi, "$1").replace(/\s+([,;.])/g, "$1").replace(/\s{2,}/g, " ").trim();
  }
  function dnum(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(d)); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : null; }
  function dayDiff(a, b) { var x = dnum(a), y = dnum(b); return x == null || y == null ? null : y - x; }
  function hospDay(admit, today) { var d = dayDiff(admit, today); return d == null ? null : d + 1; }
  function datePart(dt) { var m = /^(\d{4}-\d{2}-\d{2})/.exec(s(dt)); return m ? m[1] : ""; }
  function prettyDT(dt) { dt = s(dt); if (!dt) return BLANK; var m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(dt); return m ? m[1] + " " + m[2] : dt; }

  /* who follows up an item: due before the transfer date = outgoing, otherwise (or undated) = incoming */
  function owner(due, transfer, outgoing, incoming) {
    var t = datePart(transfer), d = datePart(due);
    if (d && t && dnum(d) < dnum(t)) return or(outgoing);
    return incoming ? s(incoming) : "incoming attending";
  }

  /* Illness severity with a 1-line rationale.
     o = {state, manual, signals:{sbp,hr,rr,spo2,lact,hgb,k}, dw:[rule titles, high first], hospDay, o2Rising} */
  function severity(o) {
    o = o || {};
    var st = SEVS.indexOf(o.state) >= 0 ? o.state : "Stable", v = o.signals || {}, n = function (x) { return x != null && isFinite(x); };
    var why = [];
    if (n(v.sbp) && v.sbp < 100) why.push("SBP " + v.sbp);
    if (n(v.hr) && v.hr > 110) why.push("HR " + v.hr);
    if (n(v.rr) && v.rr > 22) why.push("RR " + v.rr);
    if (n(v.spo2) && v.spo2 < 92) why.push("SpO2 " + v.spo2 + "%");
    if (n(v.lact) && v.lact >= 2) why.push("lactate " + v.lact);
    if (n(v.hgb) && v.hgb < 90) why.push("Hgb " + v.hgb);
    if (n(v.k) && (v.k > 5.5 || v.k < 3.2)) why.push("K " + v.k);
    if (o.o2Rising) why.unshift("O2 need rising over past 24 h");
    var dw = (o.dw || []).filter(Boolean);
    var reason;
    if (st === "Stable") reason = dw.length ? "no unstable vitals or labs; still on decline watch for " + dw.slice(0, 2).join(", ").toLowerCase()
      : "no acute vital-sign or lab triggers in the past 24 h";
    else if (why.length || dw.length) reason = why.concat(dw.slice(0, 2).map(function (t) { return t.toLowerCase(); })).slice(0, 4).join(", ");
    else if (o.hospDay != null && o.hospDay <= 1) reason = "admitted within the past 24 h";
    else reason = o.manual ? "set by attending" : BLANK;
    return { state: st, reason: st.toLowerCase() + ": " + reason, line: st + " — " + st.toLowerCase() + ": " + reason };
  }

  function oneLiner(f) {
    var as = s(f.age) ? s(f.age) + s(f.sex) : BLANK;
    var cm = (f.comorbid || []).map(clean).filter(Boolean).slice(0, 4);
    return as + " with " + (cm.length ? cm.join(", ") : BLANK) + " admitted " + or(f.admitDate) + " for " + or(clean(f.reason)) + ", now " + or(clean(f.trajectory)) + ".";
  }

  function format(f, hdr) {
    f = f || {}; hdr = hdr || {};
    var o = [], P = function (x) { o.push(x); };
    var outgoing = s(hdr.outgoing) || s(f.outgoing) || DEFAULT_OUTGOING, incoming = s(hdr.incoming), transfer = hdr.transfer;
    var sev = f.sev || severity({});
    var hd = f.hospDay != null ? f.hospDay : null;
    P("END OF WEEK HANDOVER NOTE");
    P("Patient: " + or(f.name) + ", " + (s(f.mrn) ? "MRN " + s(f.mrn) : "MRN " + BLANK) + ", " + (s(f.age) ? s(f.age) + s(f.sex) : BLANK) + ", Room " + or(f.room));
    P("Admit date: " + or(f.admitDate) + " | Hospital day " + (hd != null ? hd : BLANK));
    P("Outgoing attending: " + outgoing + " → Incoming attending: " + or(incoming) + " | Ownership transfers: " + prettyDT(transfer));
    P("Code status: " + or(f.code) + " | Health care proxy: " + or(f.hcp));
    P("Allergies: " + or(f.allergies) + " | Weight: " + (f.weightKg != null && s(f.weightKg) ? s(f.weightKg) + " kg" : BLANK));
    P("");
    P("I — Illness severity " + sev.state + " and the reason: " + sev.reason);
    P("");
    P("P — Patient summary");
    P("- One-liner: " + oneLiner(f));
    P("- Hospital course (brief, by problem; leave out daily vitals and labs):");
    var probs = (f.problems || []).filter(function (x) { return x && s(x.text); }), k = 0;
    if (!probs.length) P("  " + (++k) + ". " + BLANK);
    probs.forEach(function (x) {
      var bits = [clean(x.course), x.plan ? "plan: " + clean(x.plan) : ""].filter(Boolean);
      P("  " + (++k) + ". " + clean(x.text) + ": " + (bits.length ? bits.join("; ") : BLANK));
    });
    var ch = (f.chronic || []).filter(Boolean);
    P("  " + (++k) + ". Chronic problems: " + (ch.length ? ch.map(function (m) { return clean(m.med) + " " + s(m.change).toLowerCase() + (m.why ? ", " + clean(m.why) : ""); }).join("; ") : "home meds continued, none held or changed"));
    var ab = f.abx || [];
    P("- Antimicrobials: " + (ab.length ? ab.map(function (a) {
      return clean(a.drug) + (a.route ? " " + s(a.route) : "") + (a.indication ? " for " + clean(a.indication) : "") + ", day " + (a.day != null ? a.day : BLANK) + " of " + (a.total ? a.total : BLANK) + ", stop date " + or(a.stop);
    }).join("; ") + ", culture data " + ((f.cultures || []).length ? f.cultures.map(clean).join("; ") : BLANK) : "None"));
    var ac = [s(f.vte) ? "VTE prophylaxis: " + clean(f.vte) : ""].concat((f.anticoag || []).map(clean)).filter(Boolean);
    var hold = (f.interruptions || []).map(clean).filter(Boolean);
    var km = (f.keyMeds || []).map(clean).filter(Boolean);   // pinned on the Medications tab (Key Med checkbox)
    P("- Anticoagulation/VTE prophylaxis: " + (ac.length ? ac.join("; ") : BLANK) + (hold.length ? "; planned interruptions: " + hold.join("; ") : "; no planned interruptions"));
    if (km.length) P("- Key meds pinned: " + km.join("; "));
    var ld = (f.lines || []).map(function (l) { return clean(l.type) + ", inserted " + or(l.inserted) + ", removal plan " + (s(l.plan) ? clean(l.plan) : BLANK); });
    if (s(f.o2)) ld.push("Oxygen: " + clean(f.o2));
    P("- Lines, drains, devices & oxygen: " + (ld.length ? ld.join("; ") : "None"));
    P("- Diet / activity / fall risk / isolation: " + [or(f.diet), or(f.activity), or(f.fall), s(f.isolation) || "no isolation"].join(" / "));
    P("");
    P("Consultants");
    P("Service | Following? | Current recommendations | Pending from them");
    var cs = f.consults || [];
    if (!cs.length) P("None");
    cs.forEach(function (c) { P([or(c.service), or(c.following), s(c.recs) ? clean(c.recs) : "none open", s(c.pending) ? clean(c.pending) : "none"].join(" | ")); });
    P("");
    P("A — Action list (owner and timing for each)");
    var item = function (x) { return clean(x.text) + (x.due ? ", " + s(x.due) : "") + " — " + owner(x.due, transfer, outgoing, incoming); };
    var pe = f.pending || [];
    P("- Pending results: " + (pe.length ? pe.map(function (x) { return item({ text: x.test + (x.result ? ": " + x.result : ""), due: x.expected }); }).join("; ") : "None"));
    P("- Planned procedures/studies: " + ((f.procedures || []).length ? f.procedures.map(item).join("; ") : "None"));
    P("- Med changes still to make: " + ((f.medTodo || []).length ? f.medTodo.map(item).join("; ") : "None"));
    P("- Items the outgoing attending will still complete: " + ((f.outgoingTodo || []).length ? f.outgoingTodo.map(function (x) { return clean(x.text) + (x.due ? ", " + s(x.due) : ""); }).join("; ") : "None"));
    P("");
    P("S — Situation awareness and contingencies");
    var ct = (f.contingencies || []).filter(function (x) { return x && s(x.if); });
    if (!ct.length) P("- If " + BLANK + ", then " + BLANK + ".");
    ct.forEach(function (x) { P("- If " + clean(x.if).replace(/\.$/, "") + ", then " + (s(x.then) ? clean(x.then).replace(/\.$/, "") : BLANK) + "."); });
    (f.escalation || []).forEach(function (x) { P("- If " + clean(x.if).replace(/\.$/, "") + ", then " + clean(x.then).replace(/\.$/, "") + "."); });
    P("");
    P("Discharge planning");
    P("- Expected discharge date: " + or(f.edd) + " | Disposition: " + or(f.dispo));
    P("- Barriers: " + ((f.barriers || []).length ? f.barriers.map(clean).join("; ") : "None documented"));
    P("- Case management / social work contact: " + or(f.cm));
    P("- Outpatient follow-up needed: " + ((f.followup || []).length ? f.followup.map(clean).join("; ") : BLANK));
    P("");
    P("Goals of care and family");
    P("- GOC conversations to date: " + ((f.goc || []).length ? f.goc.map(s).join("; ") : BLANK) + (s(f.gocOpen) ? "; not yet decided: " + s(f.gocOpen) : ""));
    P("- Family dynamics / communication preferences: " + or(f.family));
    P("- Patient priorities: " + or(f.priorities));
    return o.join("\n");
  }

  function batch(list, hdr) { return (list || []).map(function (f) { return format(f, hdr); }).join("\n\n---\n\n"); }

  return { BLANK: BLANK, DEFAULT_OUTGOING: DEFAULT_OUTGOING, SEVS: SEVS, clean: clean, hospDay: hospDay, owner: owner, severity: severity, oneLiner: oneLiner, format: format, batch: batch };
});
