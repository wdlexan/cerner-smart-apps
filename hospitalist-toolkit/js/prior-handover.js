/* Previous-physician handover note (classic script, no DOM: window.PH + module.exports).
   Stored per patient as p.priorHandover = {rawText, fromPhysician, handoverDate, importedAt}; it is NOT the admission note and NOT a daily note, and nothing here ever edits p.admission, p.notes or p.noteDraft.
   PH.extract(raw, p, opts) reads the pasted text by section and returns candidate items (each marked dup when the patient already has it); PH.apply(p, items) adds ONLY the items you ticked.
   Keyword rules are unverified decision support: the preview is there so nothing is added silently. */
(function (root) {
  "use strict";
  var PH = {};
  var WS = /[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g;
  PH.blank = function () { return { rawText: "", fromPhysician: "", handoverDate: "", importedAt: "" }; };
  /* same normalisation as the Cerner note parser (normNoteWs in tools/round/index.html) when the page has it */
  PH.norm = function (t) {
    if (typeof root.normNoteWs === "function") return root.normNoteWs(t);
    return String(t == null ? "" : t).replace(/[\u2028\u2029]/g, "\n").replace(/[\u200B-\u200D\u2060\uFEFF]/g, "").replace(WS, " ");
  };
  /* importedAt = when the text was imported: stamped when the box goes from empty to text, or when stamp is true (paste / Save); typing more does not move it */
  PH.set = function (p, k, v, now, stamp) {
    p.priorHandover = Object.assign(PH.blank(), p.priorHandover || {});
    var o = p.priorHandover;
    if (k === "rawText") { v = PH.norm(v); if (!v.trim()) o.importedAt = ""; else if (!String(o.rawText).trim() || (stamp && v !== o.rawText) || !o.importedAt) o.importedAt = now || new Date().toISOString(); }
    o[k] = String(v == null ? "" : v);
    return o;
  };
  PH.clear = function (p) { p.priorHandover = PH.blank(); };

  var key = function (s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); };
  var same = function (a, b) { a = key(a); b = key(b); if (!a || !b) return false; return a === b || (Math.min(a.length, b.length) >= 12 && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0)); };

  var SEC = [
    ["pending", /^(?:pending(?:\s+(?:tests?|results?|labs?|investigations?|imaging))?|awaiting(?:\s+results?)?|outstanding(?:\s+(?:tests?|results?))?|results?\s+pending|tests?\s+pending|follow[- ]?ups?|f\/u|tests?\s+to\s+(?:follow|review))$/i],
    ["task", /^(?:to[- ]?dos?(?:\s+list)?|action(?:s|\s+items?)?|tasks?|things\s+to\s+do|jobs?|plan\s+for\s+(?:the\s+)?(?:night|day|today|tonight))$/i],
    ["watch", /^(?:contingenc(?:y|ies)|if[\s\/-]*then|situation\s+awareness(?:\s*(?:&|and)\s*contingency(?:\s+planning)?)?|watch(?:\s+for)?|anticipated\s+problems?|overnight\s+(?:issues|contingencies))$/i],
    ["abx", /^(?:antibiotics?|abx|antimicrobials?|anti-?infectives?)$/i],
    ["dc", /^(?:discharge(?:\s+(?:plan|date|planning))?|d\/c(?:\s+plan)?|dispo(?:sition)?|edd|expected\s+discharge)$/i],
    ["code", /^(?:code(?:\s+status)?|goc|goals?\s+of\s+care|most|resuscitation\s+status)$/i],
    ["other", /^(?:illness\s+severity|patient\s+summary|summary|history|hpi|synthesis(?:\s+by\s+receiver)?|assessment|problems?|meds?|medications?|labs?|vitals?|exam|issues?|plan|allergies|diet|lines?)$/i]
  ];
  var secOf = function (h) { h = h.replace(/[\s*#_]+/g, " ").trim(); for (var i = 0; i < SEC.length; i++) if (SEC[i][1].test(h)) return SEC[i][0]; return null; };
  var HEAD = /^\s*(?:#{1,6}\s*|\*{1,2}|[-•·]\s*)?([A-Za-z][A-Za-z \/&-]{1,38}?)\s*\**\s*(?::|–|—|\s-\s)\s*\**\s*(.*)$/;
  var HEAD_ONLY = /^\s*(?:#{1,6}\s*)?\**\s*([A-Za-z][A-Za-z \/&-]{1,38}?)\s*\**\s*:?\s*$/;
  var BUL = /^\s*(?:[-•·*]|\d{1,2}[.)]|\[\s?[x ]?\s?\]|☐|□)\s*/;
  var clean = function (s) { return String(s || "").replace(BUL, "").replace(/\s+/g, " ").replace(/[\s;,.]+$/, "").trim(); };
  var COND = /^\W*(?:if|should|in case(?: of)?|when)\b\s*(.+?)\s*(?:,|;|:|→|->|=>|\bthen\b|\bplease\b|\bconsider\b|\bcall\b|\bgive\b|\bstart\b|\bpage\b)\s*(.+)$/i;

  var ABXRE = /\b(ceftriaxone|cefazolin|cefepime|ceftazidime|cefuroxime|cephalexin|cefixime|piperacillin[- ]tazobactam|pip[- ]?tazo|tazocin|meropenem|ertapenem|imipenem|vancomycin|daptomycin|linezolid|gentamicin|tobramycin|amikacin|ampicillin|amoxicillin(?:[- ]clavulanate)?|penicillin(?: g| v)?|cloxacillin|cloxacillin|azithromycin|clarithromycin|doxycycline|ciprofloxacin|levofloxacin|moxifloxacin|metronidazole|flagyl|clindamycin|trimethoprim[- ]sulfamethoxazole|tmp[- ]smx|bactrim|nitrofurantoin|fluconazole|micafungin|acyclovir|oseltamivir|rifampin|cefotaxime)\b/i;
  var STOPPED = /\b(?:stopped|discontinued|d\/c'?d|completed|finished|off|held|switch(?:ed)? (?:from|off)|no (?:antibiotics?|abx))\b/i;
  var IVRE = /\b(?:IV|intravenous)\b/i, PORE = /\b(?:PO|oral|by mouth)\b/i;
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var iso = function (y, m, d) { return y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0"); };
  var addDays = function (ymd, n) { var t = new Date(Date.parse(ymd + "T00:00:00Z") + n * 864e5); return t.toISOString().slice(0, 10); };

  PH.sections = function (raw) {
    var lines = PH.norm(raw).split(/\r?\n/), out = [], cur = { name: "pre", items: [] };
    out.push(cur);
    lines.forEach(function (ln) {
      if (!ln.trim()) return;
      var m = ln.match(HEAD), h = null, rest = "";
      if (m && secOf(m[1])) { h = secOf(m[1]); rest = m[2]; }
      else if ((m = ln.match(HEAD_ONLY)) && secOf(m[1]) && !BUL.test(ln)) { h = secOf(m[1]); rest = ""; }
      if (h) { cur = { name: h, items: [] }; out.push(cur); if (rest.trim()) cur.items.push({ text: rest, inline: true }); }
      else cur.items.push({ text: ln, inline: false });
    });
    return out;
  };

  /* opts: {today:'YYYY-MM-DD', dcParse: fn(text, ref) -> 'YYYY-MM-DD' | ''} ; p supplies the lists used for the duplicate check */
  PH.extract = function (raw, p, opts) {
    opts = opts || {}; p = p || {};
    var today = opts.today || new Date().toISOString().slice(0, 10), items = [], id = 0;
    var add = function (it) { it.id = "ph" + (++id); items.push(it); };
    var secs = PH.sections(raw);
    secs.forEach(function (s) {
      s.items.forEach(function (x) {
        var txt = clean(x.text); if (!txt) return;
        if (s.name === "pending") {
          var parts = x.inline ? txt.split(/\s*[;,]\s*|\s+\band\b\s+(?=[A-Z])/) : [txt];
          parts.forEach(function (t) { t = clean(t); if (t.length >= 3 && !/^(?:none|nil|n\/a|nothing)\b/i.test(t)) add({ kind: "pending", text: t }); });
        } else if (s.name === "task") {
          var tp = x.inline ? txt.split(/\s*;\s*/) : [txt];
          tp.forEach(function (t) { t = clean(t); if (t.length >= 3 && !/^(?:none|nil|n\/a|nothing)\b/i.test(t)) { var c = t.match(COND); if (c) add({ kind: "watch", text: t, item: clean(c[1]), plan: clean(c[2]) }); else add({ kind: "task", text: t }); } });
        } else if (s.name === "watch") {
          var wp = x.inline ? txt.split(/\s*;\s*/) : [txt];
          wp.forEach(function (t) { t = clean(t); if (t.length < 5 || /^(?:none|nil|n\/a)\b/i.test(t)) return; var c = t.match(COND); if (c) add({ kind: "watch", text: t, item: clean(c[1]), plan: clean(c[2]) }); else add({ kind: "watch", text: t, item: t, plan: "" }); });
        } else if (s.name !== "abx" && s.name !== "dc" && s.name !== "code") {
          var c2 = txt.match(COND);
          if (c2 && /^\W*(?:if|should|in case|when)\b/i.test(txt)) add({ kind: "watch", text: txt, item: clean(c2[1]), plan: clean(c2[2]) });
        }
        /* antibiotics: the Antibiotics section, or any line naming an antibiotic with a day count */
        if (s.name === "abx" || (ABXRE.test(txt) && /\b(?:day|d)\s*#?\s*\d+|\bD\d+\b|\bx\s*\d+\s*d(?:ays?)?\b|\bstarted\b/i.test(txt) && s.name !== "watch")) {
          var segs = (x.inline || s.name === "abx") ? txt.split(/\s*[;]\s*/) : [txt];
          segs.forEach(function (seg) {
            var dm = seg.match(ABXRE); if (!dm || STOPPED.test(seg)) return;
            var drug = dm[1].replace(/^(.)/, function (a) { return a.toUpperCase(); }).replace(/pip[- ]?tazo$/i, "Pip-tazo");
            var dayM = seg.match(/\b(?:day|d)\s*#?\s*(\d{1,2})(?:\s*(?:\/|of)\s*(\d{1,2}))?\b/i) || seg.match(/\bD(\d{1,2})\b/);
            var dur = seg.match(/\bx\s*(\d{1,2})\s*d(?:ays?)?\b/i) || (dayM && dayM[2] ? [0, dayM[2]] : null);
            var day = dayM ? +dayM[1] : 0;
            var ev = { kind: "abx", text: seg.length > 90 ? seg.slice(0, 89) + "…" : seg, drug: drug, route: PORE.test(seg) && !IVRE.test(seg) ? "PO" : "IV", day: day, days: dur ? +dur[1] : "", start: day ? addDays(today, -(day - 1)) : today };
            if (!items.some(function (i) { return i.kind === "abx" && key(i.drug) === key(ev.drug); })) add(ev);
          });
        }
        /* target discharge date */
        if (s.name === "dc" || /\b(?:d\/c|dc|discharge|edd)\b/i.test(txt)) {
          var d = "";
          if (typeof opts.dcParse === "function") d = opts.dcParse(txt, today);
          if (!d && s.name === "dc") { var dm2 = txt.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/i); if (dm2) { var ry = +today.slice(0, 4), mo = MON[dm2[1].toLowerCase()], dd = +dm2[2], cand = iso(ry, mo, dd); if ((Date.parse(cand + "T00:00Z") - Date.parse(today + "T00:00Z")) / 864e5 < -45) cand = iso(ry + 1, mo, dd); d = cand; } }
          if (d && !items.some(function (i) { return i.kind === "dc"; })) add({ kind: "dc", text: "Target discharge " + d, date: d });
        }
        /* code status / goals of care */
        if (s.name === "code" || /\b(?:code status|goals? of care|\bGOC\b|\bMOST\b)\b/i.test(txt)) {
          var body = txt.replace(/^.*?\b(?:code status|goals? of care|GOC|MOST)\b\s*[:\-–]?\s*/i, "");
          var most = (body || txt).match(/\b(M[123]|C[012])\b/), level = most ? most[1].toUpperCase() : /\bfull\s+code\b/i.test(body || txt) ? "Full code" : /\b(?:DNR|do not resuscitate|no CPR)\b/i.test(body || txt) ? "DNR" : "";
          if (level && !items.some(function (i) { return i.kind === "code"; })) add({ kind: "code", text: "Code status " + level + (body && body.toUpperCase() !== level.toUpperCase() ? " — " + (body.length > 80 ? body.slice(0, 79) + "…" : body) : ""), level: level, detail: body });
        }
      });
    });
    PH.markDups(items, p);
    return items;
  };

  PH.markDups = function (items, p) {
    p = p || {};
    items.forEach(function (it) {
      it.dup = false; it.note = "";
      if (it.kind === "pending") it.dup = (p.pending || []).some(function (x) { return x && same(x.test, it.text); });
      else if (it.kind === "task") it.dup = (p.tasks || []).some(function (x) { return x && same(x.text, it.text); });
      else if (it.kind === "watch") it.dup = (p.watch || []).some(function (x) { return x && (same(x.item, it.item) || same((x.item || "") + " " + (x.plan || ""), it.text)); });
      else if (it.kind === "abx") it.dup = (p.abx || []).some(function (x) { return x && key(x.drug).indexOf(key(it.drug).split(" ")[0]) >= 0 && !x.stopped; });
      else if (it.kind === "dc") { var cur = p.discharge && p.discharge.edd; it.dup = cur === it.date; if (cur && cur !== it.date) it.note = "differs from the current date (" + cur + ")"; }
      else if (it.kind === "code") { var c = p.basics && p.basics.code; it.dup = !!c && key(c).indexOf(key(it.level)) >= 0; if (c && !it.dup) it.note = "differs from the current code status (" + c + ")"; }
      it.checked = !it.dup && !it.note;
    });
    return items;
  };

  /* adds only what is passed in (already filtered to the ticked, non-duplicate rows); never touches notes, noteDraft or the admission note */
  PH.apply = function (p, items, opts) {
    opts = opts || {}; var today = opts.today || new Date().toISOString().slice(0, 10), from = (p.priorHandover && p.priorHandover.handoverDate) || today, n = { pending: 0, task: 0, watch: 0, abx: 0, dc: 0, code: 0 };
    p.pending = p.pending || []; p.tasks = p.tasks || []; p.watch = p.watch || []; p.abx = p.abx || []; p.basics = p.basics || {}; p.discharge = p.discharge || {};
    PH.markDups(items.map(function (i) { return i; }), p);   // re-check against the lists as they are now
    items.forEach(function (it) {
      if (it.dup && !it.force) return;
      if (it.kind === "pending") { p.pending.push({ test: it.text, ordered: from, expected: "", status: "Pending", result: "", src: "handover" }); n.pending++; }
      else if (it.kind === "task") { p.tasks.push({ cat: "Other", text: it.text, due: today, done: false, src: "handover" }); n.task++; }
      else if (it.kind === "watch") { p.watch.push({ level: "Medium", item: it.item, plan: it.plan, src: "handover" }); n.watch++; }
      else if (it.kind === "abx") { p.abx.push({ drug: it.drug, indication: "", route: it.route, start: it.start, days: it.days || 7, ivpo: "", note: "From previous handover" + (it.day ? " (day " + it.day + ")" : ""), src: "handover" }); n.abx++; }
      else if (it.kind === "dc") { p.discharge.edd = it.date; p.discharge.eddManual = true; delete p.discharge.eddAuto; n.dc++; }
      else if (it.kind === "code") { p.basics.code = it.level; if (it.detail && !p.basics.codeDetail) p.basics.codeDetail = "Previous handover: " + it.detail; n.code++; }
    });
    return n;
  };

  root.PH = PH;
  if (typeof module !== "undefined" && module.exports) module.exports = PH;
})(typeof window !== "undefined" ? window : globalThis);
