/* Early-deterioration logic (tab "det"). Classic script: window.DETRules + module.exports. No DOM.
   What it does: finds a patient who is DRIFTING from their OWN baseline (any cause, not only sepsis), scores NEWS2 now and 12 h ago, adjusts for drugs that blunt the
   heart rate (beta-blocker, diltiazem/verapamil, digoxin, amiodarone, pacemaker), takes the nurse's "I'm worried" as an input, and sorts the result into a tier:
   1 Watch (FYI), 2 Review within 30 min, 3 Urgent call. It also writes a prefilled SBAR for the physician.
   UNVERIFIED decision support, written by Claude and NOT validated on patients. Every number is in DEFAULTS and can be edited on the page. It orders and calls nothing.
   "No flag" never means the patient is safe. NEWS2 scoring follows the Royal College of Physicians 2017 chart as remembered: check it against the chart before relying on it. */
(function (root) {
  "use strict";
  var H = 36e5;
  var DEFAULTS = {
    baseFromH: 72, baseToH: 12,          // own baseline = median of readings from 72 h to 12 h ago
    curTolH: 12,                         // a "current" reading older than this is not used
    rrRise: 4, rrWatch: 24, rrRed: 28,
    sbpDropAbs: 20, sbpDropPct: 15, sbpLow: 100, sbpRed: 90,
    hrRise: 30, hrRiseBlunted: 20, hrHighBlunted: 100, hrRed: 140,
    spo2Fall: 3, o2Rise: 2, o2Red: 6,
    tempHigh: 38.3, tempLow: 36.0,
    newsReview: 5, newsUrgent: 7, newsRise: 2, newsRiseReview: 3,
    lactateWatch: 2, lactateRed: 4,
    driftToReview: 3, ackMinutesReview: 15
  };
  var num = function (x) { return typeof x === "number" && isFinite(x); };
  var last = function (a) { return a && a.length ? a[a.length - 1] : null; };
  function median(a) { var s = a.slice().sort(function (x, y) { return x - y; }), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; }
  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in (b || {})) if (num(b[k])) o[k] = b[k]; return o; }
  function upto(a, t) { return (a || []).filter(function (r) { return r.t <= t; }); }
  function latest(a, t, maxH) { var x = last(upto(a, t)); return x && (maxH == null || (t - x.t) / H <= maxH) ? x : null; }
  function baseline(a, now, c) {
    var w = (a || []).filter(function (x) { var h = (now - x.t) / H; return h >= c.baseToH && h <= c.baseFromH; });
    if (w.length) return { v: median(w.map(function (x) { return x.v; })), n: w.length };
    var all = upto(a, now);
    if (all.length >= 2 && (all[all.length - 1].t - all[0].t) / H >= 6) return { v: all[0].v, n: 1, early: true }; // only a short record: the first reading stands in
    return null;
  }

  /* ---- NEWS2 (RCP 2017). v = {rr, spo2, onO2, sbp, hr, temp, alert}; null values are left out and listed in miss ---- */
  function spo2s2(x, onO2) { if (x <= 83) return 3; if (x <= 85) return 2; if (x <= 87) return 1; if (x <= 92) return 0; if (!onO2) return 0; return x <= 94 ? 1 : x <= 96 ? 2 : 3; }
  function news2(v, o) {
    var P = {}, miss = [], k, total = 0, any3 = [];
    var put = function (key, val, fn) { if (num(val)) P[key] = fn(val); else miss.push(key); };
    put("rr", v.rr, function (x) { return x <= 8 ? 3 : x <= 11 ? 1 : x <= 20 ? 0 : x <= 24 ? 2 : 3; });
    put("spo2", v.spo2, function (x) { return o && o.scale2 ? spo2s2(x, v.onO2) : x <= 91 ? 3 : x <= 93 ? 2 : x <= 95 ? 1 : 0; });
    if (v.onO2 === true) P.o2 = 2; else if (v.onO2 === false) P.o2 = 0; else miss.push("o2");
    put("sbp", v.sbp, function (x) { return x <= 90 ? 3 : x <= 100 ? 2 : x <= 110 ? 1 : x <= 219 ? 0 : 3; });
    put("hr", v.hr, function (x) { return x <= 40 ? 3 : x <= 50 ? 1 : x <= 90 ? 0 : x <= 110 ? 1 : x <= 130 ? 2 : 3; });
    put("temp", v.temp, function (x) { return x <= 35 ? 3 : x <= 36 ? 1 : x <= 38 ? 0 : x <= 39 ? 1 : 2; });
    if (v.alert === false) P.cns = 3; else if (v.alert === true) P.cns = 0; else miss.push("cns");
    for (k in P) { total += P[k]; if (P[k] === 3) any3.push(k); }
    return { total: total, parts: P, any3: any3, miss: miss };
  }
  var PNAME = { rr: "respiratory rate", spo2: "SpO2", o2: "oxygen", sbp: "systolic BP", hr: "heart rate", temp: "temperature", cns: "alertness" };

  /* ---- snapshot of the newest reading at or before time t (within tolH hours) ---- */
  function snap(f, t, tolH) {
    var v = f.v || {}, g = function (id) { var x = latest(v[id], t, tolH); return x ? x.v : null; };
    var o2 = latest(v.o2, t, tolH), gcs = g("gcs"), alert = null;
    if (f.opts && f.opts.newConfusion && t >= (f.now || t) - 1) alert = false;
    else if (gcs != null && !(f.prob && f.prob.dementia)) alert = gcs >= 15;
    var s = { hr: g("hr"), sbp: g("sbp"), rr: g("rr"), spo2: g("spo2"), temp: g("temp"), gcs: gcs, o2L: o2 ? o2.v : null, onO2: o2 ? o2.v > 0 : null, alert: alert, t: t };
    s.any = [s.hr, s.sbp, s.rr, s.spo2, s.temp].some(num);
    return s;
  }
  function rateLimiting(f) {
    var r = f.rate || {}, why = [];
    if (r.bb) why.push("beta-blocker (" + r.bb + ")"); if (r.dilt) why.push("diltiazem/verapamil (" + r.dilt + ")");
    if (r.dig) why.push("digoxin"); if (r.amio) why.push("amiodarone"); if (r.paced) why.push("pacemaker");
    return why;
  }

  function evaluate(f, cfg, now) {
    now = now || Date.now(); f.now = now;
    var c = merge(DEFAULTS, cfg), v = f.v || {}, T = [], notes = [], assumed = [];
    var cur = snap(f, now, c.curTolH), pri = snap(f, now - 12 * H, 8), scale2 = !!(f.opts && f.opts.scale2);
    var nNow = news2(cur, { scale2: scale2 }), nPri = pri.any ? news2(pri, { scale2: scale2 }) : null;
    var base = { hr: baseline(v.hr, now, c), sbp: baseline(v.sbp, now, c), rr: baseline(v.rr, now, c), spo2: baseline(v.spo2, now, c), temp: baseline(v.temp, now, c) };
    var blWhy = rateLimiting(f), blunted = blWhy.length > 0;
    var add = function (id, sev, label, from, to, detail) { T.push({ id: id, sev: sev, label: label, from: from, to: to, detail: detail || "" }); };
    var r1 = function (x) { return Math.round(x * 10) / 10; };

    if (!cur.any) notes.push("No vital signs within " + c.curTolH + " h: nothing to assess. Enter a set on the Assess tab.");
    if (cur.alert === null) assumed.push("alertness not charted: scored as alert");
    if (cur.onO2 === null && cur.spo2 != null) assumed.push("oxygen use not charted: scored as room air");
    if (cur.onO2 === null) nNow.parts.o2 = 0;
    if (cur.alert === null) nNow.parts.cns = 0;

    // NEWS2
    if (nNow.total >= c.newsUrgent) add("news", "red", "NEWS2 " + nNow.total + " (7 or more)", nPri ? "NEWS2 " + nPri.total + " 12 h ago" : "", "NEWS2 " + nNow.total, "Emergency-level aggregate score");
    else if (nNow.total >= c.newsReview) add("news", "review", "NEWS2 " + nNow.total + " (5-6)", nPri ? "NEWS2 " + nPri.total + " 12 h ago" : "", "NEWS2 " + nNow.total, "Urgent-response-level aggregate score");
    else if (nNow.any3.length) add("news3", "review", "One parameter scores 3: " + nNow.any3.map(function (k) { return PNAME[k]; }).join(", "), "", "", "A single extreme value needs review even when the total is low");
    if (nPri && nNow.total - nPri.total >= c.newsRiseReview) add("newsrise", "review", "NEWS2 rose " + (nNow.total - nPri.total) + " in about 12 h", "NEWS2 " + nPri.total, "NEWS2 " + nNow.total, "A fast rise matters even when the total is still low");
    else if (nPri && nNow.total - nPri.total >= c.newsRise) add("newsrise", "drift", "NEWS2 rose " + (nNow.total - nPri.total) + " in about 12 h", "NEWS2 " + nPri.total, "NEWS2 " + nNow.total);

    // oxygen
    if (cur.onO2 === true) {
      if (cur.o2L >= c.o2Red) add("o2red", "red", "High oxygen need: " + cur.o2L + " L/min", "", cur.o2L + " L/min");
      else if (pri.onO2 === false || (base.spo2 && pri.onO2 === null && !f.o2Seen)) add("o2new", "drift", "New oxygen requirement", "room air", cur.o2L + " L/min");
      else if (pri.o2L != null && cur.o2L - pri.o2L >= c.o2Rise) add("o2up", "drift", "Oxygen need rising", pri.o2L + " L/min", cur.o2L + " L/min");
    }
    // respiratory rate
    if (cur.rr != null) {
      if (cur.rr >= c.rrRed) add("rr", "red", "Respiratory rate " + cur.rr, base.rr ? r1(base.rr.v) : "", cur.rr, "Very fast breathing");
      else if (cur.rr >= c.rrWatch) add("rr", "drift", "Respiratory rate " + cur.rr, base.rr ? r1(base.rr.v) : "", cur.rr);
      else if (base.rr && cur.rr - base.rr.v >= c.rrRise) add("rr", "drift", "Respiratory rate up from own baseline", r1(base.rr.v), cur.rr, "A rising rate is often the first sign and can still look normal");
    }
    // blood pressure against own baseline
    if (cur.sbp != null) {
      var drop = base.sbp ? base.sbp.v - cur.sbp : null, pct = base.sbp ? drop / base.sbp.v * 100 : null;
      if (cur.sbp <= c.sbpRed) add("sbp", "red", "Systolic BP " + cur.sbp + " (90 or less)", base.sbp ? r1(base.sbp.v) : "", cur.sbp);
      else if (cur.sbp < c.sbpLow) add("sbp", "drift", "Systolic BP " + cur.sbp + " (under 100)", base.sbp ? r1(base.sbp.v) : "", cur.sbp);
      else if (drop != null && drop >= c.sbpDropAbs && pct >= c.sbpDropPct) add("sbp", "drift", "Systolic BP down " + Math.round(drop) + " from own baseline", r1(base.sbp.v), cur.sbp, "A normal-looking BP can still be a large drop for this patient");
    }
    // heart rate, adjusted for drugs that blunt it
    if (cur.hr != null) {
      var rise = base.hr ? cur.hr - base.hr.v : null;
      if (cur.hr >= c.hrRed) add("hr", "red", "Heart rate " + cur.hr, base.hr ? r1(base.hr.v) : "", cur.hr);
      else if (blunted && rise != null && rise >= c.hrRiseBlunted) add("hr", "drift", "Heart rate up " + Math.round(rise) + " from own baseline (blunted by " + blWhy[0] + ")", r1(base.hr.v), cur.hr, "On a rate-limiting drug a smaller rise counts; the heart rate under-reads severity");
      else if (blunted && cur.hr >= c.hrHighBlunted) add("hr", "drift", "Heart rate " + cur.hr + " despite " + blWhy[0], base.hr ? r1(base.hr.v) : "", cur.hr, "Tachycardia through a rate-limiting drug is a stronger sign than the number suggests");
      else if (!blunted && rise != null && rise >= c.hrRise) add("hr", "drift", "Heart rate up " + Math.round(rise) + " from own baseline", r1(base.hr.v), cur.hr);
    }
    if (blunted) notes.push("Heart rate is blunted by " + blWhy.join(", ") + ": it under-reads severity, and the shock index (HR / SBP) is unreliable. Weigh breathing rate, oxygen need, BP trend, alertness and urine output more.");
    // oxygen saturation against own baseline
    if (cur.spo2 != null && base.spo2 && base.spo2.v - cur.spo2 >= c.spo2Fall) add("spo2", "drift", "SpO2 down " + r1(base.spo2.v - cur.spo2) + " points from own baseline", r1(base.spo2.v), cur.spo2);
    // temperature
    if (cur.temp != null && cur.temp >= c.tempHigh) add("temp", "drift", "Temperature " + cur.temp, base.temp ? r1(base.temp.v) : "", cur.temp, "Fever");
    else if (cur.temp != null && cur.temp <= c.tempLow) add("temp", "drift", "Temperature " + cur.temp + " (low)", base.temp ? r1(base.temp.v) : "", cur.temp, "Low temperature can be a sign of sepsis, especially when older");
    // alertness
    if (cur.alert === false) add("cns", "review", "New confusion or reduced alertness", "alert", cur.gcs != null ? "GCS " + cur.gcs : "not alert", "New confusion is a red flag in its own right");
    else if (f.prob && f.prob.dementia && cur.gcs != null && cur.gcs < 15) notes.push("Dementia on the problem list: a low GCS is not counted. Tick 'new confusion' if the patient is worse than usual.");
    // lactate
    var lac = latest(v.lactate, now, 24);
    if (lac && lac.v >= c.lactateRed) add("lac", "red", "Lactate " + lac.v, "", lac.v); else if (lac && lac.v >= c.lactateWatch) add("lac", "drift", "Lactate " + lac.v, "", lac.v);
    // the nurse
    if (f.opts && f.opts.concern) add("nurse", "nurse", "Nurse is worried" + (f.opts.concernWhy ? ": " + f.opts.concernWhy : ""), "", "", "Concern often comes before the numbers move");

    var red = T.filter(function (x) { return x.sev === "red"; }).length, rev = T.filter(function (x) { return x.sev === "review"; }).length;
    var drift = T.filter(function (x) { return x.sev === "drift"; }).length, nurse = T.some(function (x) { return x.sev === "nurse"; });
    var tier = red || nNow.total >= c.newsUrgent ? 3 : rev || drift >= c.driftToReview || (nurse && drift >= 1) ? 2 : drift || nurse || nNow.total >= 3 ? 1 : 0;
    if (!cur.any && !nurse) tier = 0;
    var NAMES = ["No flag", "Watch (FYI)", "Review within 30 min", "Urgent: call now"];
    var why = tier === 3 ? "At least one red-flag finding" : tier === 2 ? (rev ? "A review-level finding" : drift >= c.driftToReview ? drift + " signs of drift together" : "Nurse concern plus a sign of drift") : tier === 1 ? (drift ? "A sign of drift" : nurse ? "Nurse concern alone" : "NEWS2 3-4") : "Nothing crosses a line";
    return { tier: tier, name: NAMES[tier], why: why, news: { now: nNow, prior: nPri, delta: nPri ? nNow.total - nPri.total : null }, triggers: T, blunted: { on: blunted, why: blWhy },
      base: base, cur: cur, pri: pri, notes: notes, assumed: assumed, ackMin: tier === 2 ? c.ackMinutesReview : tier === 3 ? 0 : null, cfg: c };
  }

  /* ---- what the nurse does, by tier (a draft: replace with local policy) ---- */
  function steps(ev) {
    var t = ev.tier;
    if (t === 3) return ["Phone the physician now and send the SBAR card as the call connects.", "Call a rapid response if you cannot reach them straight away or local criteria are met.", "Stay with the patient; repeat the full vital signs every 5-15 minutes."];
    if (t === 2) return ["Send the SBAR to the physician with the ask: review orders or see the patient within 30 minutes.", "Wait for a reply that says they own it. If none in " + ev.ackMin + " minutes, phone.", "Repeat the vital signs in 15-30 minutes and send an update if anything worsens (that moves it to Urgent).", "Say what you think is wrong, even if it is only a feeling."];
    if (t === 1) return ["Send a heads-up (no action requested) so the physician has the trend before it becomes a call.", "Repeat the vital signs in 30-60 minutes (or sooner if local policy says so) and write what you are watching for.", "If the next set is worse, move up a level: do not wait for the end of the shift."];
    return ["Nothing crosses a line right now. Keep the usual observations.", "A normal result is not a guarantee: if you are worried, tap 'Nurse is worried' and say why."];
  }

  /* ---- SBAR for the physician ---- */
  function sbar(ev, ctx) {
    ctx = ctx || {}; var t = ev.tier, b = ev.base, n = ev.news, L = [];
    var head = { 0: "NO FLAG", 1: "HEADS-UP: no action requested yet", 2: "PLEASE REVIEW within 30 minutes", 3: "URGENT: calling you now" }[t];
    var bv = function (k, u) { return b[k] ? Math.round(b[k].v * 10) / 10 + (u || "") : "[__]"; };
    L.push("SBAR - " + head);
    L.push("S: " + (ctx.patient || "[patient, bed]") + " is drifting from baseline. NEWS2 " + n.now.total + (n.prior ? " (was " + n.prior.total + " about 12 h ago)" : "") + ". " + ev.why + ".");
    L.push("B: " + ((ctx.problems || []).length ? ctx.problems.slice(0, 4).join("; ") : "[reason for admission]") + "." + (ev.blunted.on ? " On " + ev.blunted.why.join(", ") + ", so the heart rate under-reads severity." : "") +
      " Own baseline (12-72 h ago): HR " + bv("hr") + ", RR " + bv("rr") + ", SBP " + bv("sbp") + ", SpO2 " + bv("spo2", "%") + ".");
    L.push("A: Now HR " + (ev.cur.hr != null ? ev.cur.hr : "[__]") + ", RR " + (ev.cur.rr != null ? ev.cur.rr : "[__]") + ", SBP " + (ev.cur.sbp != null ? ev.cur.sbp : "[__]") + ", SpO2 " + (ev.cur.spo2 != null ? ev.cur.spo2 + "%" : "[__]") +
      (ev.cur.onO2 ? " on " + ev.cur.o2L + " L/min" : ev.cur.onO2 === false ? " on room air" : "") + ", temp " + (ev.cur.temp != null ? ev.cur.temp : "[__]") + (ev.cur.alert === false ? ", not fully alert" : "") + ".");
    ev.triggers.forEach(function (x) { L.push("   - " + x.label + (x.from !== "" && x.to !== "" && x.from !== undefined ? ": " + x.from + " -> " + x.to : "")); });
    if (ctx.nurseText) L.push("   - Nurse impression: " + ctx.nurseText);
    L.push("R: " + (t === 3 ? "Bedside assessment needed now. Calling a rapid response if you cannot come immediately."
      : t === 2 ? "Please review orders or see the patient within 30 minutes. Reply that you own this and when you will see them. If I have not heard in " + ev.ackMin + " minutes I will phone."
      : t === 1 ? "FYI and trend watch. I will recheck vital signs in [30-60] min and message again if worse. No order needed unless you disagree; reply 'seen' or tell me what to watch."
      : "None.") + (ev.notes.length ? "" : ""));
    return L.join("\n");
  }
  function noteLines(ev) {
    var L = ["Early deterioration screen: " + ev.name + " (" + ev.why + "). NEWS2 " + ev.news.now.total + (ev.news.prior ? ", was " + ev.news.prior.total + " about 12 h ago" : "") + "."];
    ev.triggers.slice(0, 6).forEach(function (x) { L.push(x.label); });
    if (ev.blunted.on) L.push("Heart rate under-reads severity (" + ev.blunted.why.join(", ") + ")");
    return L;
  }

  var api = { DEFAULTS: DEFAULTS, news2: news2, evaluate: evaluate, steps: steps, sbar: sbar, noteLines: noteLines, median: median, baseline: baseline, merge: merge, snap: snap, PNAME: PNAME };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.DETRules = api;
})(typeof window !== "undefined" ? window : this);
