/* Assessment & Plan -> Medication list sync (classic script, no DOM: window.MedSync + module.exports).
   Reads medication orders written in problem plans (p.admission.problems[].plan) and under "# Problem" headings of daily notes,
   and applies them to the inpatient entries of p.admission.meds. Home / PTA entries are never changed.
   deps = { isDrug(word) -> bool, medKeys(name) -> Set<string>, probMatch(a, b) -> bool }.
   State: p.medSync = { seen: {"loc|sig"}, done: {sig}, last: {drug: sig} }, so a line is applied once and later hand edits stay.
   Each entry keeps dxLinks (problem titles) and syncSigs (the order lines that touched it). Keyword rules, unverified decision support. */
(function (root) {
  "use strict";
  var MS = {};
  var HELD = "Held — restart later";
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var clean = function (s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); };
  var sq = function (s) { return String(s || "").toLowerCase().replace(/\s+/g, ""); };
  var isHome = function (g) { return /home|documented|prescri|outpatient/i.test(g || ""); };

  var VERB = "restart|re-start|resume|start|begin|initiate|order|add|give|continue|increase|decrease|reduce|change|titrate|up-?titrate|down-?titrate|adjust|switch|transition|taper|wean|double|holding|hold|held|stop|discontinue|d\\/c|dc";
  var KIND = function (v) {
    v = v.toLowerCase();
    if (/^(restart|re-start|resume)$/.test(v)) return "resume";
    if (/^(start|begin|initiate|order|add|give)$/.test(v)) return "start";
    if (v === "continue") return "continue";
    if (/^(hold|holding|held)$/.test(v)) return "hold";
    if (/^(stop|discontinue|d\/c|dc)$/.test(v)) return "stop";
    return "change";
  };
  /* anything conditional, negated, historic or for later is not an order */
  var SKIP = /\?|\b(?:if|unless|consider\w*|discuss\w*|may|might|could|would|should|whether|avoid\w*|do not|don['’]t|not|no|never|hold off|prior to|previously|was|were|has been|had been|at discharge|on discharge|upon discharge|after discharge|at home|allerg\w*|intoleran\w*|once (?:stable|tolerating|able)|when|until|plan(?:ning)? to|recommend\w*|suggest\w*|option\w*)\b/i;
  var NOTDRUG = /^(?:iv|po|fluids?|diet|oxygen|o2|antibiotics?|anticoagulation|diuretics?|diuresis|therapy|treatment|home|meds?|medications?|same|current|dose|the)$/i;
  var LABWORD = /^\s*(?:levels?|studies|panel|test|screen|check|trend|monitoring|diet|restriction|scale protocol)\b/i;
  var NEEDS_DOSE = /^(?:potassium|magnesium|calcium|phosphate|iron|sodium|glucose|albumin|vitamin)\b/i;
  var TWO_WORD = /^(?:insulin|potassium|sodium|magnesium|calcium|vitamin|ferrous|folic)$/i;
  var DOSE = /(\d[\d,]*(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?)\s*(mg|mcg|g|units?|mmol|mEq|mL)((?:\/(?:kg|h|hr|day))*)(?![a-z])/ig;
  var ROUTE = /\b(PO|IV|SC|SQ|IM|SL|PR|NG|inhaled|nebulized|topical)\b/i;
  var FREQ = /\b(BID|TID|QID|daily|q\.?h\.?s|hs|qam|qpm|nightly|weekly|q\s?\d+(?:\s?-\s?\d+)?\s?h(?:ours?|rs?)?|once|x\s?1|stat)\b/i;

  function drugAt(text, deps) {
    var m = /^([A-Za-z][A-Za-z0-9\-\/]*)(?:\s+([A-Za-z][A-Za-z0-9\-\/]*))?/.exec(text);
    if (!m || NOTDRUG.test(m[1])) return null;
    var name = TWO_WORD.test(m[1]) && m[2] ? m[1] + " " + m[2] : m[1];
    if (!deps.isDrug(name) && !deps.isDrug(m[1])) return null;
    return { name: name, rest: text.slice(name.length) };
  }
  function order(action, drug, rest, deps) {
    if (LABWORD.test(rest)) return null;
    var t = rest, to = /\bto\b(.*)$/i.exec(rest), doses, m;
    if (action === "change" && to && (DOSE.lastIndex = 0, DOSE.test(to[1]))) t = to[1];
    DOSE.lastIndex = 0; doses = [];
    while ((m = DOSE.exec(t))) doses.push(clean(m[1] + " " + m[2] + m[3]));
    var route = (ROUTE.exec(rest) || [])[1] || "", freq = (FREQ.exec(rest) || [])[1] || "";
    if (NEEDS_DOSE.test(drug) && !doses.length) return null;
    return { action: action, name: drug.replace(/^./, function (c) { return c.toUpperCase(); }), dose: doses[0] || "", route: route, freq: freq, prn: /\bPRN\b/i.test(rest) };
  }
  /* the orders in one clause */
  MS.parseClause = function (clause, deps) {
    var s = clean(clause).replace(/^[-*•\d.)\s]*(?:\[[ xX]?\]\s*)?/, "")
      .replace(/,?\s*beta-lactam allergy recorded, confirm the reaction/i, "").replace(/,?\s*eGFR \d+, confirm renal dose/i, "")
      .replace(/[,(]?\s*\b(?:hold|skip)\s+(?:if|for|when|parameters?)\b.*$/i, "");
    if (!s || SKIP.test(s)) return [];
    var verbAt = new RegExp("^(?:(?:will|please|also|then|and|pt to)\\s+)*(" + VERB + ")(?![\\w\\/])\\s*:?\\s*", "i");
    /* strip "ADHF:" / "Therapy:" labels, unless the label is the verb or the drug itself */
    for (var p; (p = /^([A-Za-z][A-Za-z \/\-]{1,30}):\s*/.exec(s)) && !verbAt.test(s) && !drugAt(s, deps);) {
      if (/^(?:workup|follow-?up|monitoring|consults?|discharge|meds|home meds|pta|allergies)$/i.test(p[1])) return [];
      s = s.slice(p[0].length);
    }
    var v = verbAt.exec(s), action, body;
    if (v) { action = KIND(v[1]); body = s.slice(v[0].length); }
    else {
      var d = drugAt(s, deps); if (!d) return [];
      var post = new RegExp("(?:^|[\\s:])(" + VERB + "|stopped|discontinued|on hold|resumed|started|increased|decreased)\\b", "i").exec(d.rest);
      if (post) {   // "metformin held", "furosemide: increase to 80 mg"
        var w = post[1].toLowerCase();
        action = /^(stopped|discontinued)$/.test(w) ? "stop" : w === "on hold" ? "hold" : w === "resumed" ? "resume" : w === "started" ? "start" : /^(increased|decreased)$/.test(w) ? "change" : KIND(w);
        var one = order(action, d.name, d.rest, deps); return one ? [one] : [];
      }
      /* bare "Drug 40 mg IV BID" (first comma piece only): needs a drug dose and a route or frequency */
      var head = s.split(",")[0], o = order("start", d.name, drugAt(head, deps).rest, deps);
      return o && /\d\s*(?:mg|mcg|g|units?)\b/i.test(o.dose) && (o.route || o.freq) ? [o] : [];
    }
    body = body.replace(/^(?:(?:the|home|pt'?s|their|on|with|IV|PO|SC|scheduled|regular|low[- ]dose|high[- ]dose)\s+)+/i, "");
    if (action === "change") {
      var sw = /^(.+?)\s+to\s+(.+)$/i.exec(body), a = sw && drugAt(sw[1], deps), b = sw && drugAt(sw[2].replace(/^(?:(?:PO|IV)\s+)+/i, ""), deps);
      if (a && b && /^(?:switch|change|transition)/i.test(v[1]) && !sameDrug(a.name, b.name, deps)) {
        return [order("stop", a.name, "", deps), order("start", b.name, b.rest, deps)].filter(Boolean);
      }
    }
    var out = [];
    body.split(/\s*(?:,|\+|&|\band\b)\s*/i).every(function (piece) {
      var d2 = drugAt(piece.replace(/^(?:IV|PO)\s+/i, ""), deps);
      if (!d2) return false;                              // the rest of the line is not another drug
      var o2 = order(action, d2.name, d2.rest, deps); if (o2) out.push(o2); return true;
    });
    return out;
  };
  MS.clauses = function (line) {
    var lead = "(?:(?:will|then|also|please)\\s+)*(?:" + VERB + ")(?![\\w\\/])";
    return String(line || "").split(new RegExp(";|\\.\\s+|,\\s*(?=" + lead + ")|\\s+(?:and|then)\\s+(?=" + lead + ")", "i")).map(clean).filter(Boolean);
  };

  /* plan lines of a note, under "# Problem" headings only; S: / O: / A: and pasted "Meds:" blocks are left out */
  function noteLines(text) {
    var out = [], prob = null, sec = "P", meds = false;
    String(text || "").split("\n").forEach(function (raw) {
      var t = raw.trim(), h = /^#+\s*(.+)$/.exec(t);
      if (h) {
        var parts = h[1].split(":"); prob = clean(parts[0]); sec = "P"; meds = false;
        if (/^(?:meds|medications|home med|allerg|subjective|objective|hpi|exam|vitals|labs|imaging|pending|to do)/i.test(prob)) prob = null;
        else if (clean(parts.slice(1).join(":"))) out.push({ problem: prob, line: clean(parts.slice(1).join(":")) });
        return;
      }
      if (!t) { meds = false; return; }
      var soap = /^(S|O|A|P|A\/P)\s*:\s*(.*)$/i.exec(t);
      if (soap) { sec = /P$/i.test(soap[1]) ? "P" : soap[1].toUpperCase(); t = soap[2]; }
      if (/^Meds:/i.test(t)) { meds = true; return; }
      if (prob && sec === "P" && !meds && t) out.push({ problem: /^plan$/i.test(prob) ? "" : prob, line: t });
    });
    return out;
  }
  function planLines(x) {
    var meds = false, out = [];
    String(x.plan || "").split("\n").forEach(function (l) {
      var t = l.trim(); if (!t) { meds = false; return; }
      if (/^Meds:/i.test(t)) { meds = true; return; }
      if (!meds) out.push({ problem: x.text === "General plan" ? "" : x.text, line: t });
    });
    return out;
  }

  function keys(name, deps) { return Array.from(deps.medKeys(name)); }
  function sameDrug(a, b, deps) { var k = keys(b, deps); return keys(a, deps).some(function (x) { return k.indexOf(x) >= 0; }); }
  var status = function (m) { var t = (m.dc || "") + " " + (m.group || ""); return /stop|discontinu/i.test(t) ? "stopped" : /hold|held/i.test(t) ? "held" : "active"; };
  MS.status = status;
  var newId = function () { return "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  var shortDay = function (iso) { var a = String(iso || "").split("-").map(Number); return a[1] ? MON[a[1] - 1] + " " + a[2] : ""; };

  function link(p, m, title, deps) {
    if (!title) return false;
    var prob = ((p.admission || {}).problems || []).filter(function (x) { return x && x.text && x.text !== "General plan" && deps.probMatch(x.text, title); })[0];
    var label = prob ? prob.text : title, ch = false;
    m.dxLinks = m.dxLinks || [];
    if (!m.dxLinks.some(function (t) { return t === label || deps.probMatch(t, label); })) { m.dxLinks.push(label); ch = true; }
    if (prob) { if (!m.id) m.id = newId(); prob.linkedMedIds = prob.linkedMedIds || []; if (prob.linkedMedIds.indexOf(m.id) < 0) { prob.linkedMedIds.push(m.id); ch = true; } }
    return ch;
  }

  /* one order against the inpatient list -> { entries: touched meds, change: "Held" | ... | "" } */
  function apply(p, o, deps, today) {
    var ms = p.admission.meds = p.admission.meds || [], day = shortDay(today), why = o.problem ? " — " + o.problem : "";
    var same = ms.filter(function (m) { return m && m.name && sameDrug(m.name, o.name, deps); });
    var home = same.filter(function (m) { return isHome(m.group); })[0];
    var inpt = same.filter(function (m) { return !isHome(m.group); });
    var verbs = { hold: "Held", stop: "Discontinued", resume: "Resumed" }, change = "";
    if (!inpt.length) {
      var h = home || {}, grp = (ms.filter(function (m) { return m && m.group && !isHome(m.group) && /^inpatient/i.test(m.group); })[0] || {}).group || "Inpatient";
      var n = { id: newId(), name: o.name, dose: o.dose || h.dose || "", route: o.route || h.route || "", freq: o.freq || h.freq || "", prn: o.prn || !!h.prn, group: grp, cls: [], dc: "Continue",
        added: true, nameSet: true, startDate: today, listType: "inpatient", source: "plan-sync" };
      if (o.action === "hold") { n.dc = HELD; n.why = "Held " + day + why; }
      else if (o.action === "stop") { n.dc = "Stopped"; n.why = "Stopped " + day + why; }
      else if (o.action === "change" || (home && o.dose && sq(home.dose) && sq(home.dose) !== sq(o.dose))) { n.dc = "Dose changed"; n.why = "Changed " + day + (h.dose ? " (home " + h.dose + ")" : "") + why; }
      ms.push(n);
      return { entries: [n], change: (verbs[o.action] || (o.action === "change" ? "Changed" : "Added")) + " " + o.name };
    }
    if (o.action === "hold" || o.action === "stop") {
      inpt.forEach(function (m) {
        var want = o.action === "hold" ? "held" : "stopped";
        if (status(m) === want || (want === "held" && status(m) === "stopped")) return;
        m.dc = want === "held" ? HELD : "Stopped"; m.why = (want === "held" ? "Held " : "Stopped ") + day + why; change = verbs[o.action] + " " + m.name;
      });
      return { entries: inpt, change: change };
    }
    var m = inpt.filter(function (x) { return !!x.prn === o.prn && status(x) === "active"; })[0] || inpt.filter(function (x) { return status(x) === "active"; })[0] || inpt[0];
    if (status(m) !== "active" && o.action !== "change" && o.action !== "continue") { m.dc = "Continue"; m.why = "Resumed " + day + why; change = "Resumed " + m.name; }
    var was = [m.dose, m.route, m.freq].filter(Boolean).join(" "), differs = false;
    ["dose", "route", "freq"].forEach(function (k) {
      if (!o[k]) return;
      var have = sq(m[k]), got = sq(o[k]);
      if (!have) m[k] = o[k];
      else if (have !== got && (k !== "freq" || have.indexOf(got) !== 0)) { m[k] = o[k]; differs = true; }
    });
    if (differs) { if (status(m) === "active") { m.dc = "Dose changed"; m.why = "Changed " + day + (was ? " (was " + was + ")" : "") + why; } change = "Changed " + m.name; }
    return { entries: [m], change: change };
  }

  /* reads every plan and applies only what is new -> { changed, changes: ["Held metformin", ...] } */
  MS.run = function (p, deps, today) {
    var res = { changed: false, changes: [] };
    if (!p || !p.admission) return res;
    var first = !p.medSync, st = p.medSync = p.medSync || { seen: {}, done: {}, last: {} };
    var sources = [];
    (p.admission.problems || []).forEach(function (x) { if (x && x.text) sources.push({ loc: "p:" + clean(x.text).toLowerCase(), lines: planLines(x) }); });
    (p.notes || []).slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); }).forEach(function (n) {
      if (n) sources.push({ loc: "n:" + (n.id || n.date), old: n.date < today, lines: noteLines(n.text) });
    });
    var d = p.noteDraft;
    if (d && !d.editId && d.text) sources.push({ loc: "draft", lines: noteLines(d.text) });   // an old note reopened for editing is not a new order
    var present = {};
    sources.forEach(function (src) {
      src.lines.forEach(function (ln) {
        MS.clauses(ln.line).forEach(function (c) {
          MS.parseClause(c, deps).forEach(function (o) {
            o.problem = ln.problem;
            var drug = keys(o.name, deps).sort().join("|") || sq(o.name), sig = [drug, o.action, sq(o.dose), sq(o.route), sq(o.freq), o.prn ? "prn" : ""].join("~"), at = src.loc + "|" + sig;
            present[sig] = true;
            if (st.seen[at]) return;
            st.seen[at] = 1; res.changed = true;
            /* orders in notes from before the first sync are history: remembered, never replayed over today's list */
            var skip = first && src.old;
            var repeat = o.action === "hold" || o.action === "stop" || o.action === "resume" ? st.last[drug] === sig : !!st.done[sig];
            var touched = [];
            if (!skip && !repeat) {
              var r = apply(p, o, deps, today); touched = r.entries;
              if (r.change) res.changes.push(r.change);
            } else touched = (p.admission.meds || []).filter(function (m) { return m && m.name && !isHome(m.group) && sameDrug(m.name, o.name, deps); });
            st.done[sig] = 1; st.last[drug] = sig;
            touched.forEach(function (m) { link(p, m, o.problem, deps); m.syncSigs = m.syncSigs || []; if (m.syncSigs.indexOf(sig) < 0) m.syncSigs.push(sig); });
          });
        });
      });
    });
    /* never delete: a synced entry whose order line is no longer written anywhere is only flagged */
    (p.admission.meds || []).forEach(function (m) {
      if (!m || m.source !== "plan-sync" || !m.syncSigs) return;
      var gone = !m.syncSigs.some(function (s) { return present[s]; });
      if (!!m.planGone !== gone) { m.planGone = gone; res.changed = true; }
    });
    return res;
  };

  root.MedSync = MS;
  if (typeof module !== "undefined" && module.exports) module.exports = MS;
})(typeof window !== "undefined" ? window : globalThis);
