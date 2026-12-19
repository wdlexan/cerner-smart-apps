/* Rounding-notebook workflow logic (no DOM). Loaded by tools/round/index.html as <script src="../../js/round-workflow.js">; sets window.RW and, under Node, module.exports.
   Everything here is pure data in / data out over the notebook patient object p ({labs, admission:{raw,meds,medsRaw,problems}, notes, noteDraft, basics, discharge,
   pending, watch, age, sex, ...}); the page stores the results on p (p.snaps, p.loop, p.scores, p.ready ...) so they live in localStorage 'rounding-notebook-v1' and in its JSON export.
   Clinical rules and wording here are decision support written by Claude and UNVERIFIED: check them against local protocols.
   1 snapshot / diff   2 nudges (low-value care)   3 sign-out If/Then   4 loop-closer   5 readiness + discharge block   6 scores   (7 GOC log is plain fields on p.basics) */
(function (root) {
  "use strict";
  const RW = {};

  /* ---------- small helpers ---------- */
  const iso2n = (s) => { const a = String(s || "").split("-").map(Number); return a.length === 3 && a[0] && a[1] && a[2] ? Date.UTC(a[0], a[1] - 1, a[2]) / 864e5 : null; };
  const dayDiff = (a, b) => { const x = iso2n(a), y = iso2n(b); return x == null || y == null ? null : y - x; };            // b - a, in days
  const dLabel = RW.dLabel = (iso) => { const n = iso2n(iso); return n == null ? "" : new Date(n * 864e5).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" }); };
  const val = (x) => { const v = parseFloat(String(x == null ? "" : x).replace(/^[<>]=?/, "")); return isNaN(v) ? null : v; };
  const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);
  const trunc = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
  const probs = (p) => ((p.admission && p.admission.problems) || []).filter((x) => x && x.text && x.status !== "Resolved");
  const probText = (p) => probs(p).map((x) => x.text + " " + (x.plan || "")).join("\n");
  const notesSorted = (p) => [...(p.notes || [])].filter((n) => n && (n.text || "").trim()).sort((a, b) => ((a.date || "") < (b.date || "") ? 1 : -1));
  const allText = (p) => [p.admission && p.admission.raw, probText(p)].concat(notesSorted(p).map((n) => n.text)).filter(Boolean).join("\n");
  const SKIP = /\b(?:discontinued|d\/c'?d?|stopped|held|holding|withheld|hold\s+(?!if\b)|not taking|no longer|allerg\w*|intoleran\w*|adverse|angioedema|contraindicat\w*|plan to|will start|consider|switch(?:ed)? to|no\b|denies)\b|\bstop\s+(?!date\b|:)[a-z]|\b(?:start|initiate|begin)\s+(?!date\b|:)[a-z]/i;
  /* matches of re in text whose own clause (between commas / semicolons) says nothing like held / stopped / "no" */
  function liveHits(text, re) {
    const out = [], g = new RegExp(re.source, "gi"); String(text || "").split(/\n/).forEach((line) => { let m; g.lastIndex = 0;
      while ((m = g.exec(line))) { const cs = Math.max(line.lastIndexOf(",", m.index), line.lastIndexOf(";", m.index)) + 1, c = line.slice(m.index).search(/[,;]/), ce = c < 0 ? line.length : m.index + c;
        if (!SKIP.test(line.slice(cs, ce))) out.push(m[0]); } });
    return out;
  }

  /* ---------- labs ---------- */
  const LABRE = {
    hb: /^(?:h(?:a)?emoglobin|hgb|hb)$/i, wbc: /^(?:white (?:blood )?cell|wbc|leukocytes?)/i, plt: /^platelets?/i, na: /^sodium\b(?!.*\b(?:urine|random)\b)/i, k: /^potassium\b(?!.*\b(?:urine|random)\b)/i,
    cr: /^creatinine\b(?!.*\b(?:urine|random|clearance|ratio)\b)/i, egfr: /^(?:e?gfr)\b/i, lact: /^(?:lactate|lactic acid)\b/i, urea: /^(?:urea|bun)\b/i,
    bili: /^(?:total )?bilirubin(?:,? total)?\s*(?:level)?$/i, inr: /^inr\b/i
  };
  function labNum(key, l) {
    const v = val(l.value); if (v == null) return null; const u = String(l.unit || "").toLowerCase();
    if (key === "hb") return Math.round(/g\s*\/\s*dl/.test(u) || v < 30 ? v * 10 : v);
    if (key === "cr") return Math.round(/mg\s*\/\s*dl/.test(u) ? v * 88.4 : v);
    if (key === "bili") return /mg\s*\/\s*dl/.test(u) ? Math.round(v * 17.1) : v;
    if (key === "urea") return /mg\s*\/\s*dl/.test(u) ? +(v * 0.357).toFixed(1) : v;
    return v;
  }
  /* latest value of each test: { hb:{v,date,t}, cr:{...}, ... }; extra = more lab-shaped rows (chart data) */
  RW.latestLabs = function (labs) {
    const out = {};
    (labs || []).forEach((l) => { if (!l || !l.name) return; Object.keys(LABRE).forEach((k) => { if (!LABRE[k].test(String(l.name).trim())) return; const v = labNum(k, l); if (v == null) return;
      const t = (l.date || "") + (l.time || ""); if (!out[k] || t > out[k].t) out[k] = { v, date: l.date, t, flag: l.flag || "" }; }); });
    return out;
  };
  /* per test, per day: the day's last value (for "same labs every morning" checks) */
  function labDays(labs, key) {
    const byDay = {}; (labs || []).forEach((l) => { if (!l || !l.name || !LABRE[key].test(String(l.name).trim()) || !l.date) return; const v = labNum(key, l); if (v == null) return;
      const t = (l.time || ""); if (!byDay[l.date] || t >= byDay[l.date].t) byDay[l.date] = { v, t, flag: l.flag || "" }; });
    return byDay;
  }

  /* ---------- vitals + O2 from free text and from FHIR Observations ---------- */
  /* "room air" wordings, shared with the Rounding page's Discharge criteria (DR_CRIT.o2.pos); roomAirAt = index of the last non-negated match, else -1 */
  RW.O2_ROOM_AIR = [/\bon\s+RA\b/ig, /\broom\s+air\b/ig, /\b(?:sats?|spo2|saturations?|satting)\b[^.\n]{0,25}\bRA\b/ig, /\boff\s+(?:the\s+)?(?:supplemental\s+)?(?:O2|oxygen)\b/ig, /\bweaned\s+(?:off|to\s+(?:RA|room\s+air))\b/ig];
  RW.roomAirAt = function (text) {
    const t = String(text || ""); let best = -1;
    RW.O2_ROOM_AIR.forEach((re) => { const g = new RegExp(re.source, "ig"); let m; while ((m = g.exec(t))) { if (/\b(?:no|not|without|denies|nil|w\/o)\b[^.\n;,]{0,14}$/i.test(t.slice(Math.max(0, m.index - 24), m.index))) continue; if (m.index > best) best = m.index; if (!m[0].length) g.lastIndex++; } });
    return best;
  };
  /* Structured oxygen delivery from free text (the latest mention wins): {mode:'ra'|'np'|'venturi'|'simple'|'nrb'|'hfnc'|'bipap', lpm, venturi, flow, fio2, ipap, epap, bmode} or null.
     "SpO2 93% on 6 L/min nasal prongs" gives np 6; "on 28% Venturi mask" gives venturi 28; "HFNC 40 L/min FiO2 60%"; "BiPAP 14/6 FiO2 40% overnight". Weaned off, no, or a plan to escalate is skipped. */
  const O2_NEG = /\b(?:no|not|off|without|w\/o|weaned off|d\/c'?d?|discontinued|stopped|trial of|consider\w*|may need|might need|if (?:needs?|requires?)|possible|will need|plan(?:ned)? (?:for|to)|wean\w* (?:to|towards?)|goal of|escalat\w+ to)\b[^.\n;,]{0,22}$/i;
  RW.VENTURI_SET = [24, 28, 31, 35, 40, 60];
  /* CPAP and BiPAP are different devices: never swap one for the other. cpap / continuous positive airway pressure -> 'cpap'; bipap / bpap / bilevel / bi-level -> 'bipap'; bare NIV -> 'bipap' (the generic NIV default) */
  RW.pap = function (word) { const w = String(word || "").toLowerCase().replace(/\s+/g, " "); if (/^(?:cpap|continuous positive airway pressure)$/.test(w)) return "cpap"; if (/^(?:bipap|bpap|bi-?level|bilevel|niv)$/.test(w)) return "bipap"; return ""; };
  RW.CPAP_NONCOMP = /\b(?:non-?compliant|not\s+(?:compliant|using|wearing|tolerating|adherent)|refus(?:es|ed|ing)|declin(?:es|ed|ing)|does\s?n[o']?t\s+(?:use|wear)|no\s+(?:longer\s+)?(?:CPAP|BiPAP)|(?:CPAP|BiPAP)\s+(?:intoleran\w+|non-?adheren\w+))/i;
  /* OSA / CPAP wording in one clause -> "OSA (noncompliant with CPAP)" | "OSA on CPAP" | "" ("on CPAP" only when use is stated with no negation / noncompliance) */
  RW.osaCpap = function (text) {
    const parts = String(text || "").replace(/[\u00A0\u2000-\u200A\u202F]/g, " ").split(/[.\n;]/);
    for (const c of parts) {
      if (!/\b(?:OSA|obstructive sleep apn(?:o)?ea|sleep apn(?:o)?ea)\b/i.test(c) && !/\b(?:CPAP|continuous positive airway pressure)\b/i.test(c)) continue;
      const m = c.match(/\b(?:CPAP|continuous positive airway pressure)\b/i); if (!m) continue;
      if (RW.CPAP_NONCOMP.test(c)) return "OSA (noncompliant with CPAP)";
      if (/\b(?:on|using|uses|wears?|compliant with|adherent to|nightly)\b/i.test(c)) return "OSA on CPAP";
      return "OSA (CPAP)";
    }
    return "";
  };
  RW.o2Detail = function (text) {
    const t = String(text || ""); if (!t.trim()) return null; const c = [];
    const near = (idx, len, re, before) => { const w = t.slice(Math.max(0, idx - (before || 0)), idx + len + 70).split(/[.\n;]/)[0]; return w.match(re); };
    const push = (idx, len, o) => { if (!O2_NEG.test(t.slice(Math.max(0, idx - 32), idx))) c.push(Object.assign({ idx: idx, end: idx + len }, o)); };
    const vset = (v) => (RW.VENTURI_SET.indexOf(v) >= 0 ? String(v) : "");
    let m, g;
    g = /(?:(\d{2})\s*%\s*(?:venturi|venti(?:mask)?|air entrainment mask)|(?:venturi|venti(?:mask)?)(?:\s*mask)?\s*(?:at|@|of|set (?:at|to)|:)?\s*(\d{2})\s*%)/gi;
    while ((m = g.exec(t))) push(m.index, m[0].length, { mode: "venturi", venturi: vset(+(m[1] || m[2])) });
    g = /\b(?:venturi|venti)(?:\s*mask)?\b/gi;
    while ((m = g.exec(t))) { if (c.some((x) => x.mode === "venturi" && x.idx <= m.index && x.end >= m.index)) continue; const w = t.slice(m.index, m.index + 40).match(/(\d{2})\s*%/); push(m.index, m[0].length, { mode: "venturi", venturi: w ? vset(+w[1]) : "" }); }
    g = /\b(?:NRB|non[- ]?rebreather(?:\s*mask)?|NRM)\b/gi;
    while ((m = g.exec(t))) { const f = near(m.index, m[0].length, /(\d{1,2})\s*(?:L|lpm|litres?|liters?)\b/i, 16); push(m.index, m[0].length, { mode: "nrb", lpm: f ? String(+f[1]) : "" }); }
    g = /\b(?:HFNC|HFO|high[- ]?flow(?:\s*(?:nasal\s*cannula|nasal\s*prongs|oxygen|O2))?|optiflow|airvo)\b/gi;
    while ((m = g.exec(t))) { const fl = near(m.index, m[0].length, /(\d{2,3})\s*(?:L|lpm|litres?|liters?)\b/i), fi = near(m.index, m[0].length, /FiO2\s*[:=]?\s*(\d{2,3})\s*%?|(\d{2,3})\s*%/i); push(m.index, m[0].length, { mode: "hfnc", flow: fl ? String(+fl[1]) : "", fio2: fi ? String(+(fi[1] || fi[2])) : "" }); }
    g = /\b(?:BiPAP|bpap|bi-?level|CPAP|continuous positive airway pressure|NIV)\b/gi;
    while ((m = g.exec(t))) { const pre = t.slice(Math.max(0, m.index - 40), m.index).split(/[.\n;]/).pop(), post = t.slice(m.index + m[0].length, m.index + m[0].length + 25).split(/[.\n;]/)[0]; if (RW.CPAP_NONCOMP.test(pre + " " + m[0] + " " + post)) continue; /* noncompliant / refuses / not using: not a current device */
      const w = t.slice(m.index, m.index + 90).split(/[.\n;]/)[0], ip = w.match(/IPAP\s*[:=]?\s*(\d{1,2})/i), ep = w.match(/EPAP\s*[:=]?\s*(\d{1,2})/i), sl = w.match(/\b(\d{1,2})\s*\/\s*(\d{1,2})\b(?!\s*\d)/), cp = w.match(/(\d{1,2})\s*(?:cm\s*H2O|cmH2O|cm)\b/i), fi = w.match(/FiO2\s*[:=]?\s*(\d{2,3})\s*%?|(\d{2,3})\s*%/i);
      const o = { mode: "bipap", bdev: RW.pap(m[0]), ipap: "", epap: "", fio2: fi ? String(+(fi[1] || fi[2])) : "", bmode: /\b(?:nocturnal|overnight|at night|nightly|qhs)\b/i.test(t.slice(Math.max(0, m.index - 30), m.index + 120)) ? "Nocturnal" : "Continuous" };
      if (ip) o.ipap = String(+ip[1]); if (ep) o.epap = String(+ep[1]);
      if (!ip && !ep && sl && +sl[1] > +sl[2] && +sl[1] <= 40) { o.ipap = String(+sl[1]); o.epap = String(+sl[2]); }
      if (!o.epap && !o.ipap && cp && o.bdev === "cpap") o.epap = String(+cp[1]);
      push(m.index, m[0].length, o); }
    g = /\b(?:simple\s*(?:face\s*)?mask|face\s*mask|facemask|oxygen mask|O2 mask)\b/gi;
    while ((m = g.exec(t))) { if (/(?:venturi|venti|rebreather|NRB)\s*$/i.test(t.slice(Math.max(0, m.index - 16), m.index)) || c.some((x) => x.mode === "venturi" && x.idx <= m.index && x.end >= m.index - 4)) continue; const f = near(m.index, m[0].length, /(\d{1,2})\s*(?:L|lpm|litres?|liters?)\b/i, 16); push(m.index, m[0].length, { mode: "simple", lpm: f ? String(+f[1]) : "" }); }
    g = /\b(\d+(?:\.\d+)?)\s*(?:L|lpm|litres?|liters?)(?:\s*\/\s*min)?\s*(?:via\s+|by\s+|of\s+|on\s+)?(?:NP|NC|nasal\s*prongs?|nasal\s*cannula|prongs)\b/gi;
    while ((m = g.exec(t))) { if (/high[- ]?flow\s*$/i.test(t.slice(Math.max(0, m.index - 14), m.index))) continue; push(m.index, m[0].length, { mode: "np", lpm: String(+m[1]) }); }
    g = /\b(?:NP|NC|nasal\s*prongs?|nasal\s*cannula)\s*(?:at|@|of|:|=)?\s*(\d+(?:\.\d+)?)\s*(?:L|lpm|litres?|liters?)?\b/gi;
    while ((m = g.exec(t))) { if (/high[- ]?flow\s*$/i.test(t.slice(Math.max(0, m.index - 14), m.index)) || +m[1] > 15) continue; if (!c.some((x) => x.mode === "np" && x.idx <= m.index && x.end >= m.index)) push(m.index, m[0].length, { mode: "np", lpm: String(+m[1]) }); }
    g = /\b(\d+(?:\.\d+)?)\s*(?:L|lpm|litres?|liters?)(?:\s*\/\s*min)?\s*(?:of\s+)?(?:O2|oxygen)\b/gi;
    while ((m = g.exec(t))) { if (c.some((x) => x.idx <= m.index && x.end + 40 >= m.index)) continue; const v = +m[1]; if (v >= 1 && v <= 6) push(m.index, m[0].length, { mode: "np", lpm: String(v) }); }
    const best = c.sort((a, b) => b.idx - a.idx)[0]; let raAt = RW.roomAirAt(t); if (raAt >= 0 && /^weaned\s+off\s+(?:the\s+)?(?:HFNC|high[- ]?flow|BiPAP|CPAP|NIV|NRB|non[- ]?rebreather|venturi|simple|face\s*mask)/i.test(t.slice(raAt, raAt + 40))) raAt = -1;   // weaned off a device is not room air
    if (raAt >= 0 && (!best || raAt > best.idx)) return { mode: "ra" };
    if (!best) return null; const o = Object.assign({}, best); delete o.idx; delete o.end; return o;
  };
  /* deterministic vital-sign alerts (decision support, unverified): [{id,label,sev:'amb'|'red',why}] from {tmax,hr,sbp,map,rr,spo2} */
  RW.vitalAlerts = function (v) {
    v = v || {}; const a = [], add = (id, label, sev, why) => a.push({ id: id, label: label, sev: sev, why: why });
    if (v.tmax != null) { if (v.tmax >= 38) add("fever", "Fever", v.tmax >= 39 ? "red" : "amb", "T " + v.tmax + " C"); else if (v.tmax < 36) add("hypothermia", "Hypothermia", "amb", "T " + v.tmax + " C"); }
    if (v.hr != null) { if (v.hr > 100) add("tachycardia", "Tachycardia", v.hr > 130 ? "red" : "amb", "HR " + v.hr); else if (v.hr < 50) add("bradycardia", "Bradycardia", v.hr < 40 ? "red" : "amb", "HR " + v.hr); }
    if (v.sbp != null && (v.sbp < 95 || (v.map != null && v.map < 65))) add("hypotension", "Hypotension", v.sbp < 90 || (v.map != null && v.map < 65) ? "red" : "amb", "SBP " + v.sbp + (v.map != null ? ", MAP " + v.map : ""));
    if (v.rr != null && v.rr >= 22) add("tachypnea", "Tachypnea", v.rr >= 30 ? "red" : "amb", "RR " + v.rr);
    if (v.spo2 != null && v.spo2 < 92) add("hypoxia", "Hypoxia", v.spo2 < 90 ? "red" : "amb", "SpO2 " + v.spo2 + "%");
    return a;
  };
  RW.vitalsFromText = function (text) {
    const t = String(text || ""), o = {};
    const temps = [...t.matchAll(/\b(?:tmax|t\s*max|temp(?:erature)?|T)\s*[:=]?(?:\s*(?:of|is|was|at|~|approx\.?))?\s*(3[4-9](?:\.\d)?|4[0-2](?:\.\d)?)\s*(?:°\s*C|C\b|°)?(?!\d|\s*(?:%|L\b|mg|kg|mmol))/gi)].map((x) => parseFloat(x[1]))
      .concat([...t.matchAll(/\b(?:febrile|fever(?:ed)?)(?:\s+(?:to|of|up to))?\s*(3[89](?:\.\d)?|4[0-2](?:\.\d)?)/gi)].map((x) => parseFloat(x[1])));
    if (temps.length) o.tmax = Math.max.apply(null, temps);
    let m = t.match(/\b(?:HR|heart rate|pulse(?: rate)?)\s*[:=]?(?:\s*(?:of|is|was|at|~|approx\.?))?\s*(\d{2,3})\b/i); if (m) o.hr = +m[1];
    if (o.hr == null) { m = t.match(/(?<![A-Za-z0-9])P\s*[:=]?\s*(\d{2,3})\b(?![.\d]*\s*(?:%|mg|mmol|mmHg|\/(?!\s*min)))/); if (m && +m[1] >= 20 && +m[1] <= 250) o.hr = +m[1]; }
    m = t.match(/\b(?:BP|blood pressure)\s*[:=]?(?:\s*(?:of|is|was|at|~|approx\.?))?\s*(\d{2,3})\s*\/\s*(\d{2,3})/i); if (m) { o.sbp = +m[1]; o.dbp = +m[2]; }
    if (o.sbp == null) { m = t.match(/\bSBP\s*[:=]?\s*(?:<|≤|~|of|to)?\s*(\d{2,3})\b(?!\s*\/)/i); if (m) o.sbp = +m[1]; }
    m = t.match(/\bMAP\s*[:=]?\s*(?:<|≤|~|of|to)?\s*(\d{2,3})\b/i); if (m) o.map = +m[1];
    m = t.match(/\b(?:RR|resp(?:iratory)? rate)\s*[:=]?(?:\s*(?:of|is|was|at|~|approx\.?))?\s*(\d{1,2})\b/i); if (m) o.rr = +m[1];
    m = t.match(/\b(?:SpO2|SaO2|O2 sats?|sats?|oxygen saturation)\s*[:=]?\s*(\d{2,3})\s*%?(?:\s*(?:on|@|with)\s*(\d+(?:\.\d+)?\s*L(?:\/min)?(?:\s*(?:NP|NC|nasal prongs?|nasal cannula|O2))?|room air|RA\b|\d{2}\s*%\s*(?:venturi|venti\w*|face ?mask)[^.\n;,]*|(?:high[- ]flow|HFNC|BiPAP|CPAP|NRB|non-rebreather|venturi|face ?mask)[^.\n;,]*))?/i);
    let flow = null, device = "", room = false;
    if (m) { o.spo2 = +m[1]; if (m[2]) { if (/room air|^RA$/i.test(m[2].trim())) room = true; else { const f = m[2].match(/(\d+(?:\.\d+)?)\s*L/i); if (f) flow = +f[1]; device = m[2].replace(/^\d+(?:\.\d+)?\s*L(?:\/min)?\s*/i, "").trim() || (f ? "" : m[2].trim()); } } }
    if (flow == null) { const f = t.match(/\b(\d+(?:\.\d+)?)\s*L(?:\/min)?\s*(NP|NC|nasal prongs?|nasal cannula|O2|oxygen)\b/i); if (f) { flow = +f[1]; device = device || f[2]; } }
    if (!device) { const d = t.match(/\b(HFNC|high[- ]flow|BiPAP|CPAP|NRB|non-rebreather|venturi|nasal prongs?|nasal cannula)\b/i); if (d) device = d[1]; }
    const raAt = RW.roomAirAt(t);   // same room-air patterns as Discharge criteria "Oxygenation" (page DR_CRIT.o2.pos); the later mention wins
    const o2At = Math.max.apply(null, [...t.matchAll(/\b\d+(?:\.\d+)?\s*L(?:\/min)?\s*(?:NP|NC|nasal|O2|oxygen)|\b(?:HFNC|high[- ]flow|BiPAP|CPAP|NRB|non-rebreather|venturi|nasal prongs?|nasal cannula)\b/gi)].map((x) => x.index).concat([-1]));
    if ((flow != null || device) && !(raAt > o2At)) o.o2 = { on: true, flow, device }; else if (room || raAt >= 0) o.o2 = { on: false, flow: null, device: "" };
    { const dd = RW.o2Detail(t); if (o.o2 && o.o2.on && dd && dd.mode && dd.mode !== "ra") { o.o2.detail = dd; if (dd.mode === "venturi") o.o2.device = dd.venturi ? "Venturi " + dd.venturi + "%" : (o.o2.device || "Venturi"); if (o.o2.flow == null) { const fl = dd.lpm ? +dd.lpm : dd.flow ? +dd.flow : null; if (fl != null && isFinite(fl)) o.o2.flow = fl; } } else if (!o.o2 && dd && dd.mode && dd.mode !== "ra") o.o2 = { on: true, flow: dd.lpm ? +dd.lpm : dd.flow ? +dd.flow : null, device: dd.mode, detail: dd }; }
    // "afebrile" written after (or without) a temperature means the fever is over: no Tmax, so an old T 38.4 stops raising "Unstable vitals"
    const afAt = Math.max.apply(null, [...t.matchAll(/\b(?:afebrile|no\s+fevers?|fever\s+resolved|defervesced)\b/gi)].map((x) => x.index).concat([-1]));
    if (afAt >= 0) { const tAt = Math.max.apply(null, [...t.matchAll(/\b(?:tmax|t\s*max|temp(?:erature)?|T|febrile|fever(?:ed)?)\s*(?:to|of|up to|[:=])?\s*(?:3[4-9]|4[0-2])(?:\.\d)?/gi)].map((x) => x.index).concat([-1])); if (afAt > tAt) { delete o.tmax; o.afebrile = true; } }
    return o;
  };
  const q = (o) => (o && o.valueQuantity && o.valueQuantity.value != null ? { v: +o.valueQuantity.value, u: o.valueQuantity.unit || o.valueQuantity.code || "" } : null);
  const oTime = (o) => Date.parse(o.effectiveDateTime || o.issued || "") || 0;
  /* newest vital of each kind within 36 h of now (chart data only) */
  RW.vitalsFromObs = function (obs, nowMs) {
    const out = {}, pick = (codes, re) => { let b = null; (obs || []).forEach((o) => { if (!o || !q(o)) return; const ok = ((o.code && o.code.coding) || []).some((c) => codes.indexOf(String(c.code)) >= 0) || (re && re.test(((o.code && o.code.text) || ""))); if (!ok) return;
      const t = oTime(o); if (nowMs && t && nowMs - t > 36 * 36e5) return; if (!b || t > b.t) b = { t, q: q(o) }; }); return b && b.q; };
    let t = pick(["8310-5", "8331-1", "8329-5"], /body temp|temperature/i); if (t) { let v = t.v; if (/f/i.test(t.u) || v > 45) v = (v - 32) / 1.8; out.tmax = +v.toFixed(1); }
    t = pick(["8867-4"], /heart rate|pulse/i); if (t) out.hr = Math.round(t.v);
    t = pick(["9279-1"], /respiratory rate/i); if (t) out.rr = Math.round(t.v);
    t = pick(["8480-6"], /systolic/i); if (t) out.sbp = Math.round(t.v); t = pick(["8462-4"], /diastolic/i); if (t) out.dbp = Math.round(t.v);
    t = pick(["59408-5", "2708-6"], /spo2|oxygen saturation/i); if (t) out.spo2 = Math.round(t.v);
    const f = pick(["3151-8"], /oxygen flow/i); if (f) out.o2 = { on: f.v > 0, flow: f.v, device: "" };
    return out;
  };

  /* ---------- medicines (structured list + chart orders): active / held base names ---------- */
  const baseName = (s) => { const w = String(s || "").toLowerCase().replace(/\(.*?\)/g, " ").replace(/[^a-z\s/-]/g, " ").trim().split(/\s+/).filter(Boolean); return !w.length ? "" : w[0] === "insulin" && w[1] ? w[0] + " " + w[1] : w[0]; };
  RW.medNames = function (p, fhirMeds) {
    const act = [], held = [];
    ((p.admission && p.admission.meds) || []).forEach((m) => { if (!m || !m.name) return; const st = (m.dc || "") + " " + (m.group || ""), n = baseName(m.name); if (!n) return;
      if (/hold|held/i.test(st)) held.push(n); else if (!/stop|discontinu/i.test(st)) act.push(n); });
    (fhirMeds || []).forEach((r) => { const s = String((r && r.status) || "").toLowerCase(); if (s && s !== "active" && s !== "intended") return; const cc = r.medicationCodeableConcept, n = baseName((cc && (cc.text || ((cc.coding || [])[0] || {}).display)) || (r.medicationReference && r.medicationReference.display) || ""); if (n) act.push(n); });
    const a = uniq(act).filter((x) => held.indexOf(x) < 0);
    return { active: a, held: uniq(held) };
  };
  /* every active medicine line as free text: structured list + pasted med list / admission note lines that are not held / stopped */
  RW.medLines = function (p) {
    const out = []; ((p.admission && p.admission.meds) || []).forEach((m) => { if (m && m.name && !/stop|discontinu|hold|held/i.test((m.dc || "") + " " + (m.group || ""))) out.push([m.name, m.dose, m.route, m.freq].filter(Boolean).join(" ")); });
    let skip = false; [p.admission && p.admission.medsRaw, p.admission && p.admission.raw].forEach((txt) => String(txt || "").split(/\n|;\s+(?=[A-Za-z])/).forEach((raw) => { const l = raw.trim(); if (!l) return;
      if (/^[A-Za-z][A-Za-z /&()'-]{2,45}:?$/.test(l)) { skip = /discontinued|stopped|held|not taking|allerg/i.test(l); return; } if (skip) return; out.push(l); }));
    return out;
  };

  /* ================= 1. morning snapshot + 24 h diff ================= */
  RW.snapshot = function (p, o) {
    o = o || {}; const now = o.now || "", nowMs = iso2n(now) ? iso2n(now) * 864e5 + 12 * 36e5 : Date.now();
    const labs = RW.latestLabs((p.labs || []).concat(o.extraLabs || [])), L = {}; Object.keys(labs).forEach((k) => (L[k] = labs[k].v));
    const draft = (p.noteDraft && p.noteDraft.text) || "", last = notesSorted(p)[0], texts = [draft, last && last.text, p.admission && p.admission.raw];
    const v = {}, o2 = {}; texts.forEach((t) => { if (!t) return; const x = RW.vitalsFromText(t); if (x.afebrile && v.tmax == null) v.afebrile = true; if (x.o2 && !x.o2.on && x.spo2 == null && v.spo2 == null) v.noSpo2 = true; ["tmax", "hr", "sbp", "dbp", "rr", "spo2"].forEach((k) => { if (v[k] == null && !(k === "tmax" && v.afebrile) && !(k === "spo2" && v.noSpo2) && x[k] != null) v[k] = x[k]; }); if (x.o2 && o2.on === undefined) Object.assign(o2, x.o2); });
    const fv = RW.vitalsFromObs(o.fhirObs || [], nowMs); ["tmax", "hr", "sbp", "dbp", "rr", "spo2"].forEach((k) => { if (fv[k] != null) v[k] = fv[k]; }); if (fv.o2) { o2.on = fv.o2.on; o2.flow = fv.o2.flow; o2.device = o2.device || ""; }
    const md = RW.medNames(p, o.fhirMeds);
    return { date: now, vitals: v, o2: { on: !!o2.on, flow: o2.flow == null ? null : o2.flow, device: o2.device || "", known: o2.on !== undefined }, labs: L, meds: md.active.sort(), held: md.held.sort() };
  };
  /* keep one snapshot per day (the day's latest), 14 days */
  RW.record = function (p, snap) { if (!snap || !snap.date) return; p.snaps = p.snaps || {}; p.snaps[snap.date] = snap; const ks = Object.keys(p.snaps).sort(); while (ks.length > 14) delete p.snaps[ks.shift()]; };
  RW.prior = function (p, today) { const ks = Object.keys(p.snaps || {}).filter((k) => k < today).sort(); return ks.length ? p.snaps[ks[ks.length - 1]] : null; };
  /* changes since the earlier snapshot: [{kind, text}] */
  RW.diff = function (prev, cur) {
    const out = []; if (!prev || !cur) return out; const pv = prev.vitals || {}, cv = cur.vitals || {};
    if (cv.tmax >= 38 && !(pv.tmax >= 38)) out.push({ kind: "fever", text: "New fever: T " + cv.tmax + " °C" + (pv.tmax ? " (was " + pv.tmax + ")" : " (afebrile before)") });
    const pl = prev.labs || {}, cl = cur.labs || {};
    if (pl.hb != null && cl.hb != null && pl.hb - cl.hb >= 10) out.push({ kind: "hb", text: "Hb " + cl.hb + " g/L (↓ " + (pl.hb - cl.hb) + " from " + pl.hb + ")" });
    if (pl.cr != null && cl.cr != null && cl.cr - pl.cr >= 26.5) out.push({ kind: "cr", text: "Cr " + cl.cr + " µmol/L (↑ " + (cl.cr - pl.cr) + " from " + pl.cr + ")" });
    const po = prev.o2 || {}, co = cur.o2 || {};
    if (co.on && po.known !== false && !po.on) out.push({ kind: "o2", text: "New O2 requirement: " + [co.flow != null ? co.flow + " L" : "", co.device].filter(Boolean).join(" ") + (po.known ? " (was room air)" : "") });
    const pm = prev.meds || [], cm = cur.meds || [], ch = cur.held || [];
    const started = cm.filter((x) => pm.indexOf(x) < 0), held = pm.filter((x) => ch.indexOf(x) >= 0), stopped = pm.filter((x) => cm.indexOf(x) < 0 && ch.indexOf(x) < 0);
    if (started.length) out.push({ kind: "meds+", text: "Started: " + started.join(", ") });
    if (held.length) out.push({ kind: "held", text: "Held: " + held.join(", ") });
    if (stopped.length) out.push({ kind: "meds-", text: "Stopped / off the list: " + stopped.join(", ") });
    return out;
  };
  RW.changesText = function (changes, prevDate) {
    return "Overnight / 24h Changes" + (prevDate ? " (vs " + dLabel(prevDate) + ")" : "") + ":\n" + (changes.length ? changes.map((c) => "- " + c.text).join("\n") : "- No new fever, Hb drop ≥ 10 g/L, Cr rise ≥ 26.5 µmol/L, new O2 or medication changes since the last snapshot") + "\n";
  };
  /* put the block at the top of the draft, replacing an earlier copy of it */
  RW.prependBlock = function (draft, block) { const rest = String(draft || "").replace(/^Overnight \/ 24h Changes[^\n]*\n(?:- [^\n]*\n?)*\n?/, ""); return block.replace(/\s+$/, "") + "\n" + (rest.trim() ? "\n" + rest.replace(/^\n+/, "") : ""); };

  /* ================= 2. low-value care nudges ================= */
  const TOL = { hb: 8, wbc: 2, plt: 40, na: 3, k: 0.5, cr: 10 };
  const PANELS = [["CBC", ["hb", "wbc", "plt"]], ["Electrolytes / creatinine", ["na", "k", "cr"]]];
  const LBL = { hb: "Hb", wbc: "WBC", plt: "Plt", na: "Na", k: "K", cr: "Cr" };
  RW.nudges = function (p, o) {
    o = o || {}; const now = o.now || "", out = [], labs = p.labs || [], md = RW.medLines(p), mtxt = md.join("\n");
    // a. the same labs every morning, unchanged for more than 3 days
    PANELS.forEach(([name, keys]) => { const stable = [];
      keys.forEach((k) => { const d = labDays(labs, k), dates = Object.keys(d).sort(); if (!dates.length) return; const end = dates[dates.length - 1]; if (now && dayDiff(end, now) > 1) return;
        let run = 1; for (let i = dates.length - 1; i > 0; i--) { if (dayDiff(dates[i - 1], dates[i]) === 1) run++; else break; } if (run < 4) return;
        const vals = dates.slice(-run).map((x) => d[x].v), lastFlag = d[end].flag; if (lastFlag && !/^normal$/i.test(lastFlag)) return;
        if (Math.max.apply(null, vals) - Math.min.apply(null, vals) <= TOL[k]) stable.push({ k, run, end }); });
      if (stable.length >= 2) { const run = Math.min.apply(null, stable.map((s) => s.run)), end = stable[0].end;
        out.push({ id: "labs-" + name.slice(0, 3).toLowerCase() + ":" + end, title: "Daily " + name + " stable for " + run + " days", detail: stable.map((s) => LBL[s.k]).join(", ") + " have been drawn every morning for " + run + " days with no meaningful change and a normal latest value.",
          plan: "De-implement daily AM " + name + ": space to every 48–72 h or PRN while stable (Choosing Wisely)." }); } });
    // b. sliding-scale insulin with no basal insulin
    const recent = notesSorted(p).slice(0, 2).map((n) => n.text).join("\n"), ssi = liveHits(mtxt + "\n" + recent, /\b(?:sliding[- ]scale|correction (?:scale|insulin|dose)|SSI)\b/i), basal = liveHits(mtxt, /\b(?:glargine|detemir|degludec|NPH|lantus|levemir|toujeo|basaglar|tresiba|semglee)\b/i);
    if (ssi.length && !basal.length) out.push({ id: "ssi", title: "Sliding-scale insulin without basal insulin", detail: "Correction / sliding-scale insulin is ordered and no basal insulin is on the list.",
      plan: "Review sliding-scale-only insulin: if BG is persistently above 10 mmol/L start basal (or basal-bolus) insulin; if BG is controlled stop the scale and check BG less often." });
    // c. telemetry for more than 48 h with no arrhythmia / syncope / ACS reason
    const corpus = [{ date: p.admitDate, text: (p.admission && p.admission.raw) || "" }].concat(notesSorted(p).map((n) => ({ date: n.date, text: n.text }))).concat([{ date: p.admitDate, text: (p.tasks || []).map((t) => t.text).join("\n") }]);
    const TELE = /\b(?:telemetry|on tele|tele monitoring|cardiac monitor(?:ing)?)\b/i; let first = null; corpus.forEach((c) => { if (c.text && liveHits(c.text, TELE).length && c.date && (!first || c.date < first)) first = c.date; });
    const IND = /\b(?:arrhythmi\w*|a-?fib|atrial fibrillation|\bAF\b|\bRVR\b|flutter|\bVT\b|ventricular tachycardia|\bVF\b|\bSVT\b|bradycardia|heart block|AV block|QT prolong\w*|syncope|presyncope|ACS|NSTEMI|STEMI|unstable angina|chest pain|myocardial infarct\w*|pacemaker|ICD)\b/i;
    if (first && now && dayDiff(first, now) >= 2 && !IND.test(allText(p))) out.push({ id: "tele", title: "Telemetry for 48 h+ without an indication", detail: "Telemetry mentioned since " + dLabel(first) + " (" + dayDiff(first, now) + " days) and no arrhythmia, syncope or ACS in the note or problem list.",
      plan: "Telemetry: no arrhythmia / syncope / ACS indication documented after 48 h; discontinue unless a reason is added." });
    // d. empiric PPI with no GI bleed / ulcer / reflux reason
    const ppi = liveHits(mtxt, /\b(?:pantoprazole|omeprazole|esomeprazole|lansoprazole|rabeprazole)\b/i), ind = /\b(?:GI bleed\w*|gastrointestinal bleed\w*|melena|hematemesis|ulcer\w*|peptic|PUD|GERD|reflux|esophagitis|Barrett|dyspepsia|H\.? ?pylori|gastritis|varices|upper GI)\b/i;
    const apl = liveHits(mtxt, /\b(?:aspirin|clopidogrel|ticagrelor|prasugrel)\b/i).length > 0, ac = liveHits(mtxt, /\b(?:apixaban|rivaroxaban|dabigatran|edoxaban|warfarin|heparin|enoxaparin|dalteparin|tinzaparin)\b/i).length > 0, dapt = liveHits(mtxt, /\b(?:clopidogrel|ticagrelor|prasugrel)\b/i).length > 0 && liveHits(mtxt, /\baspirin\b/i).length > 0;
    if (ppi.length && !ind.test(allText(p)) && !dapt && !(ac && apl)) out.push({ id: "ppi", title: "PPI without a GI indication", detail: ppi[0].toLowerCase() + " is on the list and no GI bleed, ulcer or reflux is documented.",
      plan: "Review the PPI: no GI bleed / ulcer / GERD indication documented; stop or set a stop date unless there is a gastroprotection reason (e.g. DAPT, anticoagulant + antiplatelet)." });
    const off = p.nudgeOff || {}; return out.filter((n) => !off[n.id]);
  };

  /* ================= 3. cross-coverage "If / Then" sign-out ================= */
  const DRUG = {
    raas: /\b(?:ramipril|perindopril|lisinopril|enalapril|trandolapril|captopril|candesartan|losartan|valsartan|irbesartan|telmisartan|entresto)\b/gi, bp: /\b(?:metoprolol|bisoprolol|carvedilol|atenolol|nebivolol|amlodipine|diltiazem|verapamil|nifedipine|furosemide|hydrochlorothiazide|chlorthalidone|spironolactone|torsemide|bumetanide|isosorbide|hydralazine|labetalol|prazosin|tamsulosin)\b/gi,
    nephro: /\b(?:ibuprofen|naproxen|ketorolac|diclofenac|celecoxib|meloxicam|empagliflozin|dapagliflozin|canagliflozin|vancomycin|gentamicin|tobramycin)\b/gi, antithr: /\b(?:apixaban|rivaroxaban|dabigatran|edoxaban|warfarin|heparin|enoxaparin|dalteparin|aspirin|clopidogrel|ticagrelor|prasugrel)\b/gi,
    insulin: /\binsulin|glargine|detemir|degludec|aspart|lispro\b/gi, krise: /\b(?:ramipril|perindopril|lisinopril|enalapril|candesartan|losartan|valsartan|spironolactone|eplerenone|potassium chloride|slow-?k)\b/gi
  };
  const found = (lines, re) => uniq(liveHits(lines, re).map((x) => x.toLowerCase()));
  RW.signoutRules = function (p, o) {
    o = o || {}; const labs = RW.latestLabs(p.labs), md = RW.medLines(p).join("\n"), pt = probText(p).toLowerCase(), txt = allText(p), snap = o.snap || RW.snapshot(p, { now: o.now }), rules = [];
    const has = (re) => re.test(pt) || re.test(txt.toLowerCase()), cardiac = /\b(?:acs|nstemi|stemi|cad|coronary|myocardial|hfref|heart failure|chf)\b/i;
    const add = (id, cond, ifText, thenText, ctx) => { if (cond) rules.push({ id, text: "If " + ifText + " → " + thenText + (ctx ? "  [" + ctx + "]" : "") }); };
    add("anemia", (labs.hb && labs.hb.v < 100) || has(/anemia|gi bleed|melena|hematemesis|bleed/i), "Hb < 70 g/L" + (cardiac.test(txt) ? " (< 80 g/L with cardiac history)" : ""), "type & screen, consent, transfuse 1 unit, repeat Hb after; look for a bleeding source; call MRP", labs.hb ? "Hb now " + labs.hb.v + " g/L" : "");
    const at = found(md, DRUG.antithr); add("bleed", at.length || has(/gi bleed|melena|hematemesis|hematuria|hemoptysis/i), "melena, hematemesis, new bleeding or Hb drop ≥ 20 g/L", "hold " + (at.length ? at.join(" / ") : "anticoagulants and antiplatelets") + ", STAT CBC and type & screen, call MRP", "");
    const hyp = found(md, DRUG.bp).concat(found(md, DRUG.raas)); add("hypotension", hyp.length > 0, "SBP < 95 or MAP < 65", "hold " + uniq(hyp).slice(0, 5).join(" / ") + ", check volume status, repeat vitals in 30 min, call MRP", snap.vitals.sbp ? "last SBP " + snap.vitals.sbp : "");
    const kr = found(md, DRUG.krise); add("potassium", (labs.k && (labs.k.v >= 5.2 || labs.k.v <= 3.5)) || kr.length > 0 || has(/ckd|aki|renal|kidney/i), "K ≥ 5.5", "STAT ECG, repeat K non-hemolyzed, hold " + (kr.length ? kr.join(" / ") : "K-raising drugs") + ", call MRP; if K ≤ 3.2 replace per protocol, check Mg, ECG", labs.k ? "K now " + labs.k.v : "");
    const nx = found(md, DRUG.nephro); add("renal", (labs.cr && labs.cr.v > 110) || (labs.egfr && labs.egfr.v < 60) || has(/\baki\b|acute kidney|ckd/i), "urine output < 0.5 mL/kg/h for 6 h, or Cr up ≥ 26 µmol/L", "bladder scan, hold " + (nx.length ? nx.join(" / ") : "nephrotoxins") + " and ACEi/ARB, repeat BMP, call MRP", labs.cr ? "Cr now " + labs.cr.v + " µmol/L" : "");
    add("infection", (p.abx || []).length > 0 || has(/pneumonia|sepsis|cellulitis|uti\b|pyelonephritis|infection|abscess/i), "T ≥ 38.3 °C, SBP < 90 or new rigors", "blood cultures ×2, lactate, review antibiotics and source, call MRP", snap.vitals.tmax ? "Tmax " + snap.vitals.tmax : "");
    add("resp", snap.o2.on || has(/copd|pneumonia|chf|heart failure|pulmonary embol|\bpe\b|asthma/i), "SpO2 < 90% (< 88% if COPD) or RR > 28", "increase O2, VBG/ABG, CXR, call MRP", snap.vitals.spo2 ? "SpO2 " + snap.vitals.spo2 + "%" + (snap.o2.on ? " on " + [snap.o2.flow != null ? snap.o2.flow + " L" : "", snap.o2.device].filter(Boolean).join(" ") : "") : "");
    add("glucose", found(md, DRUG.insulin).length || has(/diabet|\bdm2?\b|t2dm|hyperglyc/i), "BG < 4.0 mmol/L", "treat per hypoglycemia protocol, hold or reduce insulin, recheck in 15 min; if BG > 20 check ketones / VBG and call MRP", "");
    add("delirium", has(/delirium|dementia|confus|encephalopathy/i) || (val(p.age) || 0) >= 75, "new agitation or confusion", "vitals and glucose, CAM, check for retention / constipation / pain, non-drug measures, avoid benzodiazepines, call MRP if unsafe", "");
    add("afib", has(/a-?fib|atrial fibrillation|flutter/i), "HR > 120 sustained or SBP < 90 in AF", "12-lead ECG, check K / Mg, rate control per plan, call MRP", snap.vitals.hr ? "last HR " + snap.vitals.hr : "");
    add("seizure", has(/seizure|epilep/i), "seizure ≥ 5 min or recurrent", "seizure protocol, check glucose, call MRP", "");
    (p.watch || []).filter((w) => w && (w.item || "").trim()).sort((a, b) => ({ High: 0, Medium: 1, Low: 2 }[a.level] || 1) - ({ High: 0, Medium: 1, Low: 2 }[b.level] || 1)).forEach((w, i) => rules.push({ id: "watch" + i, text: "If " + w.item.trim().replace(/[.\s]+$/, "") + " → " + ((w.plan || "").trim().replace(/^(?:if[^→:,]*(?:then|→)\s*)/i, "") || "call MRP") + (w.level === "High" ? "  [High]" : "") }));
    return rules;
  };
  RW.signout = function (p, o) {
    o = o || {}; const now = o.now || "", lines = [], bits = [p.name || "Patient", (p.age || "") + (p.sex || ""), p.room ? "Rm " + p.room : "", p.admitDate && now ? "Hospital day " + ((dayDiff(p.admitDate, now) || 0) + 1) : ""].filter(Boolean);
    lines.push("SIGN-OUT  " + bits.join("  ·  ")); if (p.basics && p.basics.code) lines.push("Code status: " + p.basics.code + (p.basics.codeConfirmed ? " (confirmed " + dLabel(p.basics.codeConfirmed) + ")" : ""));
    if (p.basics && (p.basics.sdmName || p.basics.sdmPhone)) lines.push("SDM: " + [p.basics.sdmName, p.basics.sdmPhone].filter(Boolean).join(" "));
    if (p.admission && p.admission.oneLiner) lines.push(trunc(p.admission.oneLiner, 220));
    const ap = probs(p); if (ap.length) { lines.push("", "Active problems:"); ap.forEach((x, i) => lines.push((i + 1) + ". " + x.text + (x.plan ? " — " + trunc(x.plan, 140) : ""))); }
    const ab = Object.keys(RW.latestLabs(p.labs)).length ? (p.labs || []).filter((l) => l.flag && !/^normal$/i.test(l.flag)) : []; const seen = {}, abn = []; ab.sort((a, b) => ((b.date || "") + (b.time || "")).localeCompare((a.date || "") + (a.time || ""))).forEach((l) => { const k = l.name.toLowerCase(); if (!seen[k]) { seen[k] = 1; abn.push(l.name + " " + l.value + (l.unit ? " " + l.unit : "") + " " + l.flag.replace(/^Critical /, "crit ")[0].toUpperCase() + " (" + dLabel(l.date) + ")"); } });
    if (abn.length) lines.push("", "Abnormal labs: " + abn.slice(0, 8).join("; "));
    const pend = (p.pending || []).filter((x) => x.test && x.status !== "Reviewed").map((x) => x.test).concat((p.loop || []).filter((x) => x.status === "Awaiting").map((x) => x.text)); if (pend.length) lines.push("Pending: " + uniq(pend).slice(0, 8).join("; "));
    const vf = RW.verifyLines(p, o); if (vf.length) { lines.push("", "Medication changes, last 24 h:"); vf.forEach((l) => lines.push("- " + l)); }
    const rules = RW.signoutRules(p, o); lines.push("", "If / Then:"); if (rules.length) rules.forEach((r) => lines.push("- " + r.text)); else lines.push("- Nothing specific from the problems, labs or watch list: call MRP for any concern");
    return lines.join("\n");
  };

  /* ================= 3b. transition safety: high-risk medication changes (CIHI harm prevention) ================= */
  /* started / held / dose-changed diuretic, RAAS blocker, SGLT2i, insulin or anticoagulant in the last 24 h -> "[Verify/Recheck]" sign-out prompts;
     sick-day drugs (SGLT2i, ACEi/ARB, diuretics, NSAIDs, anticoagulants) held at any point and not back on the list -> "Held Medications to Reassess:" at discharge / HaH handoff.
     Sources: the morning snapshots (p.snaps: started / held since the last one, names only, so no dose changes) and the saved + draft daily notes (verbs next to a drug name). Keyword rules: unverified. */
  RW.MED_CLASSES = [
    { id: "diuretic", label: "diuretic", sick: true, re: /\b(?:furosemide|lasix|hydrochlorothiazide|hctz|chlorthalidone|metolazone|spironolactone|eplerenone|torsemide|bumetanide|indapamide|acetazolamide)\b/i },
    { id: "raas", label: "ACEi/ARB/ARNI", sick: true, re: /\b(?:ramipril|perindopril|lisinopril|enalapril|trandolapril|captopril|quinapril|candesartan|losartan|valsartan|irbesartan|telmisartan|olmesartan|entresto|sacubitril)\b/i },
    { id: "sglt2", label: "SGLT2i", sick: true, re: /\b(?:empagliflozin|dapagliflozin|canagliflozin|ertugliflozin|jardiance|forxiga|farxiga|invokana)\b/i },
    { id: "insulin", label: "insulin", sick: false, re: /\b(?:insulin|glargine|detemir|degludec|aspart|lispro|glulisine|lantus|tresiba|humulin|novolin|novorapid|humalog)\b/i },
    { id: "anticoag", label: "anticoagulant", sick: true, re: /\b(?:apixaban|rivaroxaban|dabigatran|edoxaban|warfarin|heparin|enoxaparin|dalteparin|tinzaparin|eliquis|xarelto|lovenox)\b/i },
    { id: "nsaid", label: "NSAID", sick: true, track: false, re: /\b(?:ibuprofen|naproxen|ketorolac|diclofenac|celecoxib|meloxicam|indomethacin|nsaids?)\b/i }
  ];
  const medClass = (txt) => RW.MED_CLASSES.filter((c) => c.re.test(String(txt || "")));
  const medBase = (t) => String(t || "").toLowerCase().replace(/\s*\d.*$/, "").replace(/[^a-z0-9 -]/g, "").trim();
  const VERB_HOLD = /\b(?:hold|held|holding|withh[eo]ld|withheld|stopp?ed|stop|discontinued?|d\/c'?d)\b/i, VERB_START = /\b(?:start(?:ed)?|restart(?:ed)?|resum(?:e|ed|ing)|initiat(?:e|ed)|begin|began|commenc(?:e|ed)|add(?:ed)?)\b/i,
    VERB_DOSE = /\b(?:increas(?:e|ed|ing)|decreas(?:e|ed|ing)|reduc(?:e|ed|ing)|up-?titrat\w*|down-?titrat\w*|titrat\w*|dose (?:change|reduction|increase)|changed? (?:the )?dose|switch(?:ed)? to|adjust(?:ed)?)\b/i,
    COND = /\b(?:hold (?:if|for|when|parameters?)|if\b[^.]{0,40}\bhold|no\b|not|never|avoid|continue)\b/i;
  const changeOf = (sent) => (VERB_START.test(sent) && /\b(?:restart|resum)/i.test(sent) ? "restarted" : VERB_HOLD.test(sent) ? "held" : VERB_START.test(sent) ? "started" : VERB_DOSE.test(sent) ? "dose-changed" : null);
  /* [{cls, drug, change, date}] from note text, oldest first; sentences with a drug name and an action verb (not a "hold if SBP < 100" parameter) */
  function scanNoteChanges(text, date) {
    const out = [];
    String(text || "").split(/\n|(?<=[.;])\s+/).forEach((sent) => {
      if (!sent.trim() || /\[_+\]/.test(sent) || /^\s*(?:[-•*]\s*)?\[ \]/.test(sent)) return;
      const cls = medClass(sent); if (!cls.length) return; if (/\bhold (?:if|for|when|parameters?)\b/i.test(sent) || (/^\s*(?:no|not|continue)\b/i.test(sent) && !VERB_HOLD.test(sent))) return;
      const ch = changeOf(sent); if (!ch) return;
      cls.forEach((c) => { const m = c.re.exec(sent); out.push({ cls: c.id, drug: m ? m[0].toLowerCase() : c.label, change: ch, date: date || "" }); });
    });
    return out;
  }
  const yday = (now) => { const n = iso2n(now); return n == null ? "" : new Date((n - 1) * 864e5).toISOString().slice(0, 10); };
  /* [{ id, label, changes:[{drug, change}], prompt }]: one entry per drug class changed in the last 24 h */
  RW.medChanges24 = function (p, o) {
    o = o || {}; const now = o.now || "", found = [];
    const cur = o.snap || RW.snapshot(p, { now }), prev = RW.prior(p, now);
    if (prev) {
      const pm = (prev.meds || []).map(medBase), ph = (prev.held || []).map(medBase);
      (cur.meds || []).forEach((x) => { const b = medBase(x); medClass(x).filter((c) => c.track !== false).forEach((c) => { if (pm.indexOf(b) < 0) found.push({ cls: c.id, drug: b, change: ph.indexOf(b) >= 0 ? "restarted" : "started" }); }); });
      (cur.held || []).forEach((x) => { const b = medBase(x); medClass(x).filter((c) => c.track !== false).forEach((c) => { if (ph.indexOf(b) < 0) found.push({ cls: c.id, drug: b, change: "held" }); }); });
    }
    const since = yday(now), notes = notesSorted(p).filter((n) => !since || (n.date || "") >= since).map((n) => ({ t: n.text, d: n.date }));
    if (p.noteDraft && (p.noteDraft.text || "").trim()) notes.push({ t: p.noteDraft.text, d: now });
    notes.forEach((n) => scanNoteChanges(n.t, n.d).forEach((c) => { if (RW.MED_CLASSES.some((m) => m.id === c.cls && m.track !== false)) found.push(c); }));
    const by = {}, order = [];
    found.forEach((f) => { const g = by[f.cls] || (by[f.cls] = { id: f.cls, label: RW.MED_CLASSES.filter((c) => c.id === f.cls)[0].label, changes: [] }); if (!by[f.cls].n) { by[f.cls].n = 1; order.push(f.cls); }
      if (!g.changes.some((c) => c.drug === f.drug && c.change === f.change)) g.changes.push({ drug: f.drug, change: f.change }); });
    return order.map((id) => { const g = by[id], held = g.changes.some((c) => c.change === "held");
      const prompt = id === "diuretic" ? "Recheck BMP/K+ post-diuretic change" : id === "raas" ? "Recheck BMP/K+ and BP post-ACEi/ARB change" : id === "sglt2" ? "Confirm oral intake; recheck BMP/ketones if unwell post-SGLT2i change"
        : id === "insulin" ? "Recheck glucose q4-6h; confirm insulin matches intake" : held ? "Confirm VTE/anticoagulant restart timing" : "Recheck CBC/Cr post-anticoagulant change; watch for bleeding";
      return { id, label: g.label, changes: g.changes, prompt }; });
  };
  RW.verifyLines = function (p, o) { return RW.medChanges24(p, o).map((g) => "[Verify/Recheck] " + g.prompt + " (" + g.changes.map((c) => c.drug + " " + c.change).join(", ") + ")"); };
  /* sick-day drugs held during the admission and not back on the list: [{drug, label}] */
  RW.heldSickDay = function (p, o) {
    o = o || {}; const sick = (txt) => medClass(txt).filter((c) => c.sick);
    const state = {};   // base -> 'held' | 'back' | 'decided'
    const mark = (name, st) => sick(name).forEach((c) => { const b = medBase(name) || c.label; if (st === "held" && state[b] !== "decided") state[b] = "held"; else if (st !== "held") state[b] = st; if (!state["_l" + b]) state["_l" + b] = c.label; });
    const A = (p.admission && p.admission.meds) || [];
    A.forEach((m) => { if (!m || !m.name) return; const dc = m.dc || ""; if (/hold|held/i.test(dc + " " + (m.group || ""))) mark(m.name, "held"); else if (/^stop|discontinu/i.test(dc)) mark(m.name, "decided"); });
    ((p.discharge && p.discharge.medChanges) || []).forEach((x) => { if (!x || !x.med) return; if (/held|hold/i.test(x.type || "")) mark(x.med, "held"); else if (/stop/i.test(x.type || "")) mark(x.med, "decided"); else if (/start|dose/i.test(x.type || "")) mark(x.med, "back"); });
    Object.keys(p.snaps || {}).sort().forEach((d) => ((p.snaps[d] && p.snaps[d].held) || []).forEach((n) => mark(n, "held")));
    notesSorted(p).slice().reverse().forEach((n) => scanNoteChanges(n.text, n.date).forEach((c) => { if (c.change === "held") mark(c.drug, "held"); else if (c.change === "restarted" || c.change === "started") mark(c.drug, "back"); }));
    if (p.noteDraft && p.noteDraft.text) scanNoteChanges(p.noteDraft.text, o.now).forEach((c) => { if (c.change === "held") mark(c.drug, "held"); else if (c.change === "restarted" || c.change === "started") mark(c.drug, "back"); });
    const cur = RW.medNames(p, o.fhirMeds), activeNow = (cur.active || []).map(medBase);   // currently ordered = not held any more
    return Object.keys(state).filter((b) => b.charAt(0) !== "_" && state[b] === "held" && activeNow.indexOf(b) < 0).map((b) => ({ drug: b, label: state["_l" + b] }));
  };
  RW.heldReassessLine = function (p, o) {
    const h = RW.heldSickDay(p, o); if (!h.length) return "";
    return "Held Medications to Reassess: " + h.map((x) => x.drug + " (" + x.label + ")").join(", ") + " — held in hospital; decide restart vs. stop and document so none is permanently omitted at discharge.";
  };

  /* ================= 4. loop-closer: "Order…", "Rule out…", "Pending…", "Consult…" ================= */
  const LOOP_BAD = /^(?:none|nil|nothing|n\/a|na|results?|discharge|placement|bed|pt|ot|pt\/ot|family|sdm|approval|insurance|transfer|home care|social work|\.\.\.)$|\b(?:discharge|placement|bed available|family meeting|pt\/ot|physio|social work|insurance)\b/i;
  const chip = (s) => String(s || "").replace(/^[\s:,\-–]+|[\s.:,;\-–]+$/g, "").replace(/\s+/g, " ").trim();
  const CONSULT_BEFORE = /\b([A-Za-z][A-Za-z/&-]{1,19})\s+consult(?:ation)?s?\b(?!\s*(?:with|to|for|:))/i, CONSULT_SKIP = /^(?:a|an|the|new|urgent|and|or|no|not|any|of|per|pending|requested|request|awaiting|await|for|with|to|will|please)$/i;
  RW.loopFind = function (texts) {
    const out = [];
    (texts || []).forEach((src) => String((src && src.text) || "").split(/\n/).forEach((line) => {
      const add = (kind, raw) => { raw.split(kind === "consult" ? /\s*[;]\s*/ : /\s*(?:,|;|\band\b|\+)\s*/i).forEach((part) => { const t = chip(part); if (!t || t.length < (kind === "consult" ? 2 : 3) || t.length > 60 || (kind === "consult" ? /^(?:none|nil|nothing|n\/a|na|results?|\.\.\.)$/i : LOOP_BAD).test(t) || /^(?:no|not)\b/i.test(t)) return;
        out.push({ key: kind + ":" + t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), kind, text: kind === "consult" ? "Consult " + t.replace(/^(?:with|to|for)\s+/i, "") : t, date: src.date || "", from: src.from || "" }); }); };
      let m; const body = line.replace(/^\s*(?:[-•*#]|\d+[.)])\s*/, "");
      if ((m = body.match(/\b(?:order(?:ed)?|will order|to order)\s*[:\-]?\s*([^.\n]{3,100})/i)) && !/\border(?:ed)?\s+(?:of|set|sets|entry)\b/i.test(m[0])) add("test", m[1]);
      if ((m = body.match(/\b(?:rule out|r\/o)\s+([^.\n]{2,80})/i))) add("test", "R/O " + chip(m[1]));
      if ((m = body.match(/\bpending\s*[:\-]?\s*([^.\n]{3,100})/i)) && !/\b(?:no|nothing|none)\s+pending\b/i.test(m[0])) add("test", m[1]);
      { const bm = body.match(CONSULT_BEFORE), am = body.match(/\bconsult(?:ation)?s?\b\s*(?:with|to|for)?\s*[:\-]?\s*([A-Za-z][^.\n]{1,60})/i);   // whole-word: "GI consult" -> GI; never the "ation" tail of "consultation"
        if (bm && !CONSULT_SKIP.test(bm[1]) && !/\bconsulted\b/i.test(body)) add("consult", bm[1]);
        else if (am && !/\bconsulted\b/i.test(am[0])) add("consult", am[1]); }
    }));
    const seen = {}; return out.filter((x) => (seen[x.key] ? false : (seen[x.key] = 1)));
  };
  /* merge newly found items into p.loop (never re-adds one that was removed by hand or already exists, incl. tests already on the Tests to review list) */
  RW.loopMerge = function (p, found) {
    p.loop = p.loop || []; p.loopOff = p.loopOff || []; const have = {}; p.loop.forEach((x) => (have[x.key] = 1));
    const pend = (p.pending || []).map((x) => String(x.test || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()).filter(Boolean); let n = 0;
    found.forEach((f) => { const nm = f.text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); if (have[f.key] || p.loopOff.indexOf(f.key) >= 0 || pend.some((x) => x === nm || x.indexOf(nm) >= 0)) return;
      p.loop.push({ id: "L" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), key: f.key, kind: f.kind, text: f.text, date: f.date, from: f.from, status: "Awaiting", result: "" }); have[f.key] = 1; n++; });
    return n;
  };
  const STOP = /\b(?:the|and|for|with|rule|out|r\/o|test|consult|of|to|in|on|a|an)\b/g;
  const TEST_HINT = [[/echo|tte|tee/i, /heart failure|chf|valve|stenosis|cardiomyopathy|\bas\b/i], [/troponin|ecg|ekg|stress/i, /acs|nstemi|chest pain|angina|coronary/i], [/culture|lactate|procalcitonin/i, /sepsis|infection|pneumonia|uti|pyelo|cellulitis|abscess|bacteremia/i],
    [/cxr|chest x|ct chest|sputum/i, /pneumonia|copd|pleural|pe\b|embol|effusion/i], [/cta|ctpa|d-?dimer|v\/q|doppler/i, /\bpe\b|embol|dvt|thromb/i], [/egd|colonoscopy|endoscop|ppi|h\.? ?pylori/i, /gi bleed|melena|anemia|ulcer/i],
    [/ct head|mri brain|eeg|lumbar puncture|\blp\b/i, /stroke|seizure|delirium|encephal|headache|confusion|dementia/i], [/renal (?:us|ultrasound)|ultrasound kidney|urine|bladder scan/i, /aki|kidney|renal|retention/i], [/tsh|t4/i, /a-?fib|thyro/i], [/biopsy|pet|ct (?:abdo|pelvis)|oncology/i, /cancer|mass|malignan|lymphoma/i]];
  /* the active problem a test or consult most likely belongs to, or null */
  RW.matchProblem = function (text, problems) {
    const pr = (problems || []).filter((x) => x && x.text && x.status !== "Resolved"); if (!pr.length) return null; const t = String(text || "").toLowerCase(); let best = null, bs = 0;
    const tok = (s) => String(s).toLowerCase().replace(STOP, " ").split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
    pr.forEach((x) => { const hay = (x.text + " " + (x.plan || "")).toLowerCase(), pt = tok(x.text), ph = tok(hay); let s = tok(t).filter((w) => pt.indexOf(w) >= 0).length * 3 + tok(t).filter((w) => ph.indexOf(w) >= 0).length;
      TEST_HINT.forEach(([a, b]) => { if (a.test(t) && b.test(x.text)) s += 4; }); if (s > bs) { bs = s; best = x; } });
    return bs > 0 ? best : pr.length === 1 ? pr[0] : null;
  };

  /* ================= 5. discharge readiness + summary block ================= */
  RW.readiness = function (p, o) {
    o = o || {}; const dc = p.discharge || {}, ck = dc.checklist || {}, ov = p.ready || {}, ch = o.changes || [], alerts = o.alerts || 0;
    const awaiting = (p.loop || []).filter((x) => x.status === "Awaiting").length + (p.pending || []).filter((x) => x.test && x.status !== "Reviewed" && x.status !== "Follow up after discharge").length + (o.openRecs || 0);
    const pills = [
      { id: "medical", label: "Medical Stability", state: alerts > 0 ? "bad" : ch.some((c) => /fever|hb|cr|o2/.test(c.kind)) ? "warn" : "ok", detail: alerts > 0 ? alerts + " safety alert" + (alerts > 1 ? "s" : "") : ch.some((c) => /fever|hb|cr|o2/.test(c.kind)) ? "overnight change: " + ch.filter((c) => /fever|hb|cr|o2/.test(c.kind)).map((c) => c.kind).join(", ") : "no active safety alerts or overnight red flags" },
      { id: "tests", label: "Pending Tests/Consults", state: awaiting ? "warn" : "ok", detail: awaiting ? awaiting + " awaiting" : "nothing awaiting" },
      { id: "allied", label: "Allied Health / Disposition", state: !dc.dispo ? "todo" : dc.barriers ? "warn" : "ok", detail: !dc.dispo ? "disposition not decided" : dc.barriers ? "barriers: " + trunc(dc.barriers, 60) : "going to " + dc.dispo },
      { id: "medrec", label: "Med Rec / Rx", state: ck.medrec && ck.rx ? "ok" : ck.medrec || ck.rx ? "warn" : "todo", detail: ck.medrec && ck.rx ? "med rec and prescriptions done" : ck.medrec ? "prescriptions not written" : ck.rx ? "med rec not done" : "not started" }
    ];
    pills.forEach((x) => { x.auto = x.state; if (ov[x.id]) { x.state = ov[x.id]; x.manual = true; } }); return pills;
  };
  /* the three-part block the page copies: lists are plain strings prepared by the page; empty lists read "none documented" */
  RW.dischargeBlock = function (p, o) {
    o = o || {}; const sec = (t, a) => t + ":\n" + (a && a.length ? a.map((x) => "- " + x).join("\n") : "- none documented");
    return ["DISCHARGE SUMMARY BLOCK — " + (p.name || "patient") + (p.admitDate ? " (admitted " + dLabel(p.admitDate) + (p.discharge && p.discharge.edd ? ", target discharge " + dLabel(p.discharge.edd) : "") + ")" : ""), "", sec("Stopped/Held Meds", o.stopped), "", sec("Key Inpatient Findings", o.findings), "", sec("Outpatient Follow-Up", o.followup)].join("\n");
  };

  /* ================= 6. clinical scores, pre-filled from what is already parsed ================= */
  RW.scoreContext = function (p, o) {
    o = o || {}; const txt = allText(p).toLowerCase(), lab = RW.latestLabs((p.labs || []).concat(o.extraLabs || [])), draft = (p.noteDraft && p.noteDraft.text) || "", last = notesSorted(p)[0], vit = {};
    [draft, last && last.text, p.admission && p.admission.raw].forEach((t) => { if (!t) return; const x = RW.vitalsFromText(t); ["hr", "sbp", "dbp", "rr", "spo2"].forEach((k) => { if (vit[k] == null && x[k] != null) vit[k] = x[k]; }); });
    const fv = RW.vitalsFromObs(o.fhirObs || [], Date.now()); Object.keys(fv).forEach((k) => { if (k !== "o2" && fv[k] != null) vit[k] = fv[k]; });
    const age = val(p.age) != null ? Math.round(val(p.age)) : null, md = RW.medLines(p).join("\n");
    return { age, female: /^f/i.test(p.sex || ""), txt, probs: probText(p).toLowerCase(), lab, vit, md, has: (re) => re.test(txt), drug: (re) => liveHits(md, re).length > 0 };
  };
  const ck = (k, label, pts, auto, short) => ({ k, label, short: short || label, pts, type: "check", auto });
  const nm = (k, label, unit, auto) => ({ k, label, unit, type: "number", auto });
  const sel = (k, label, options, auto) => ({ k, label, type: "select", options, auto });
  const AGE = (c, lo, hi) => c.age != null && c.age >= lo && (hi == null || c.age <= hi);
  const EFLOW = (c) => { const m = c.txt.match(/\b(?:lvef|ejection fraction|\bEF\b)[^0-9%\n]{0,25}(\d{2})\s*%/i); return m ? +m[1] < 40 : false; };
  RW.SCORES = [
    { id: "cha", name: "CHA₂DS₂-VASc", crit: [ck("chf", "Heart failure / LV dysfunction", 1, (c) => c.has(/\b(?:chf|heart failure|hfref|hfpef|adhf|cardiomyopathy)\b/) || EFLOW(c), "CHF"), ck("htn", "Hypertension", 1, (c) => c.has(/\b(?:hypertension|htn)\b/), "HTN"),
      ck("a75", "Age ≥ 75", 2, (c) => AGE(c, 75), "Age ≥75"), ck("dm", "Diabetes", 1, (c) => c.has(/\b(?:diabetes|dm2|t2dm|t1dm|diabetic)\b/), "DM"), ck("stroke", "Stroke / TIA / systemic embolism", 2, (c) => c.has(/\b(?:stroke|cva|tia|transient ischemic|systemic embol\w*)\b/), "Stroke/TIA"),
      ck("vasc", "Vascular disease (MI, PAD, aortic plaque)", 1, (c) => c.has(/\b(?:myocardial infarct\w*|nstemi|stemi|cad|coronary artery disease|pad|peripheral (?:arter|vascular)\w*|aortic plaque|cabg|stent|pci)\b/), "Vascular"),
      ck("a65", "Age 65–74", 1, (c) => AGE(c, 65, 74), "Age 65–74"), ck("fem", "Female sex", 1, (c) => c.female, "Female")],
      read: (t) => (t >= 2 ? "anticoagulation recommended" : t === 1 ? "consider anticoagulation (men); low risk if it is only the female point" : "low risk, no anticoagulation") },
    { id: "hasbled", name: "HAS-BLED", crit: [ck("htn", "Uncontrolled hypertension (SBP > 160)", 1, (c) => c.vit.sbp > 160, "HTN"), ck("renal", "Abnormal renal function (dialysis, transplant, Cr > 200 µmol/L)", 1, (c) => (c.lab.cr && c.lab.cr.v > 200) || c.has(/\b(?:dialysis|hemodialysis|renal transplant|kidney transplant)\b/), "Renal"),
      ck("liver", "Abnormal liver function (cirrhosis, bilirubin > 34 µmol/L)", 1, (c) => c.has(/\bcirrhosis\b/) || (c.lab.bili && c.lab.bili.v > 34), "Liver"), ck("stroke", "Prior stroke", 1, (c) => c.has(/\b(?:stroke|cva)\b/), "Stroke"),
      ck("bleed", "Bleeding history or predisposition (anemia)", 1, (c) => c.has(/\b(?:gi bleed\w*|melena|hematemesis|hemorrhag\w*|bleeding|anemia)\b/), "Bleeding"), ck("inr", "Labile INR", 1, () => false, "Labile INR"), ck("eld", "Age > 65", 1, (c) => AGE(c, 66), "Elderly"),
      ck("drugs", "Antiplatelet or NSAID", 1, (c) => c.drug(/\b(?:aspirin|clopidogrel|ticagrelor|prasugrel|ibuprofen|naproxen|ketorolac|diclofenac|celecoxib|meloxicam)\b/), "Drugs"), ck("alc", "Alcohol (≥ 8 drinks/week)", 1, (c) => c.has(/\b(?:alcohol use disorder|etoh|alcohol (?:abuse|excess)|heavy drinking)\b/), "Alcohol")],
      read: (t) => (t >= 3 ? "high bleeding risk: review modifiable factors, closer follow-up" : t === 2 ? "moderate bleeding risk" : "lower bleeding risk") },
    { id: "curb", name: "CURB-65", crit: [ck("conf", "New confusion", 1, (c) => c.has(/\b(?:confus\w*|delirium|disorient\w*|altered mental|encephalopathy)\b/), "Confusion"), ck("urea", "Urea > 7 mmol/L", 1, (c) => c.lab.urea && c.lab.urea.v > 7, "Urea"), ck("rr", "Respiratory rate ≥ 30", 1, (c) => c.vit.rr >= 30, "RR"),
      ck("bp", "SBP < 90 or DBP ≤ 60", 1, (c) => c.vit.sbp < 90 || c.vit.dbp <= 60, "BP"), ck("age", "Age ≥ 65", 1, (c) => AGE(c, 65), "Age")],
      read: (t) => (t >= 3 ? "severe pneumonia: consider ICU if 4–5" : t === 2 ? "moderate: consider short hospital stay" : "low risk: consider outpatient care") },
    { id: "wells", name: "Wells PE", crit: [ck("dvt", "Clinical signs of DVT", 3, (c) => c.has(/\b(?:leg swelling|calf (?:swelling|tenderness)|unilateral (?:leg )?(?:swelling|edema)|signs of dvt)\b/), "DVT signs"), ck("pe1", "PE is the #1 diagnosis or equally likely", 3, (c) => /\b(?:pe|pulmonary embol\w*)\b/.test(c.probs), "PE likely"),
      ck("hr", "Heart rate > 100", 1.5, (c) => c.vit.hr > 100, "HR"), ck("imm", "Immobilization ≥ 3 days or surgery in the last 4 weeks", 1.5, (c) => c.has(/\b(?:immobili[sz]\w*|bed[- ]?bound|post-?op\w*|arthroplasty|fracture)\b/), "Immobilized/surgery"),
      ck("prev", "Previous PE or DVT", 1.5, (c) => c.has(/\b(?:prior|previous|history of|hx of|h\/o)\s+(?:dvt|pe|pulmonary embol\w*|venous thromboembol\w*|vte)\b/), "Prior VTE"), ck("hemo", "Hemoptysis", 1, (c) => c.has(/\b(?:hemoptysis|haemoptysis)\b/), "Hemoptysis"),
      ck("ca", "Malignancy (treated within 6 months or palliative)", 1, (c) => c.has(/\b(?:cancer|carcinoma|malignan\w*|metasta\w*|lymphoma|leukemia|myeloma|chemotherapy)\b/), "Cancer")],
      read: (t) => (t > 6 ? "high probability" : t >= 2 ? "moderate probability" : "low probability") + " (two-tier: " + (t > 4 ? "PE likely" : "PE unlikely") + ")" },
    { id: "meld", name: "MELD-Na", inputs: [nm("bili", "Bilirubin", "µmol/L", (c) => (c.lab.bili ? c.lab.bili.v : null)), nm("inr", "INR", "", (c) => (c.lab.inr ? c.lab.inr.v : null)), nm("cr", "Creatinine", "µmol/L", (c) => (c.lab.cr ? c.lab.cr.v : null)), nm("na", "Sodium", "mmol/L", (c) => (c.lab.na ? c.lab.na.v : null))],
      crit: [ck("dial", "Dialysis twice or more in the last week", 0, (c) => c.has(/\b(?:dialysis|hemodialysis)\b/), "Dialysis")], read: (t) => (t == null ? "enter bilirubin, INR, creatinine and sodium" : "MELD-Na " + t) },
    { id: "at4", name: "4AT Delirium", crit: [sel("alert", "Alertness", [["Normal", 0], ["Mild sleepiness < 10 s after waking, then normal", 0], ["Clearly abnormal", 4]], () => 0), sel("amt4", "AMT4 (age, date of birth, place, year)", [["No mistakes", 0], ["1 mistake", 1], ["2+ mistakes or untestable", 2]], () => 0),
      sel("attn", "Attention: months of the year backwards", [["7+ months correct", 0], ["Starts but < 7 months", 1], ["Untestable", 2]], () => 0), sel("acute", "Acute change or fluctuating course", [["No", 0], ["Yes", 4]], (c) => (c.has(/\b(?:delirium|acute confusion|new confusion|fluctuating)\b/) ? 1 : 0))],
      read: (t) => (t >= 4 ? "possible delirium (and/or cognitive impairment)" : t >= 1 ? "possible cognitive impairment" : "delirium or severe cognitive impairment unlikely") }
  ];
  function meldNa(v) {
    const n = (x) => (x == null || x === "" || isNaN(+x) ? null : +x); const bili = n(v.bili), inr = n(v.inr), cr = n(v.cr), na = n(v.na); if (bili == null || inr == null || cr == null || na == null) return null;
    const c = Math.min(4, Math.max(1, v.dial ? 4 : cr / 88.4)), b = Math.max(1, bili / 17.1), i = Math.max(1, inr), s = Math.min(137, Math.max(125, na));
    const m = Math.round((0.957 * Math.log(c) + 0.378 * Math.log(b) + 1.12 * Math.log(i) + 0.643) * 10); if (m <= 11) return m;
    return Math.max(6, Math.min(40, Math.round(m + 1.32 * (137 - s) - 0.033 * m * (137 - s))));
  }
  /* effective state of one score: over[k] (set by the user) wins over the automatic value; { rows, total, text, read, auto } */
  RW.scoreState = function (id, c, over) {
    const def = RW.SCORES.find((s) => s.id === id); over = over || {}; const rows = [];
    (def.inputs || []).forEach((r) => { const a = r.auto(c), o = over[r.k], v = o !== undefined && o !== "" ? o : a; rows.push({ k: r.k, label: r.label, unit: r.unit, type: "number", value: v == null ? "" : v, auto: a, overridden: o !== undefined && o !== "" }); });
    def.crit.forEach((r) => { const a = r.auto(c), o = over[r.k], v = o !== undefined ? o : a; const row = { k: r.k, label: r.label, type: r.type, value: r.type === "select" ? +v || 0 : !!v, auto: r.type === "select" ? +a || 0 : !!a, overridden: o !== undefined && o !== a, pts: r.pts, short: r.short, options: r.options }; rows.push(row); });
    let total, parts = [];
    if (id === "meld") { const vals = {}; rows.forEach((r) => (vals[r.k] = r.value)); total = meldNa(vals); parts = rows.filter((r) => r.type === "number" && r.value !== "").map((r) => r.label + " " + r.value); }
    else { total = 0; rows.forEach((r) => { if (r.type === "check" && r.value) { total += r.pts; parts.push(r.short + (r.pts > 1 ? " " + r.pts : "")); } else if (r.type === "select") { const pts = r.options[r.value] ? r.options[r.value][1] : 0; total += pts; if (pts) parts.push(r.label.split(" ")[0] + " " + pts); } }); }
    return { id, name: def.name, rows, total, parts, read: def.read(total), text: def.name + " " + (total == null ? "n/a" : total) + (parts.length && id !== "meld" ? " (" + parts.join(", ") + ")" : "") + (total == null ? "" : " — " + def.read(total)) };
  };

  root.RW = RW;
  if (typeof module !== "undefined" && module.exports) module.exports = RW;
})(typeof window !== "undefined" ? window : globalThis);
