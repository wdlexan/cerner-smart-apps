/* Paste Heidi Dictation: logic only (classic script, no DOM: window.HEIDI + module.exports).
   Turns text exported from Heidi AI Scribe into plain Cerner PowerChart-safe text, splits it into the standard
   progress-note sections, and merges it into (or replaces) today's Daily note draft in the Rounding Notebook.
   The note format is the notebook's own: optional baseline lines, then "# Problem:" blocks with indented S: / O: / A: / P: rows
   (js/soap-scaffold.js ensure / prune keep working on the result).
   Baseline lines (Hospital day..., Code status:, Allergies:) are never changed, and Heidi lines of that kind are dropped.
   UI wiring: tools/round/index.html, block "Paste Heidi Dictation". Tests: tests/test_heidi_import.js */
(function (root) {
  "use strict";
  const HEIDI = {};
  const IND = "  ", CONT = "     ";                 // "  P: " is 5 characters, so continuation lines sit under the text
  const SLINE = /^(\s*)([SOAP])\s*:(.*)$/, HEAD = /^\s*#/;
  /* lines that belong to the baseline of the note and must never be changed or replaced by Heidi text */
  const BASE_RE = /^\s*(?:hospital\s+day\b|code\s+status\s*[:\-]|allergies\s*[:\-]|allergy\s*[:\-])/i;
  HEIDI.isBaseline = (l) => BASE_RE.test(String(l || ""));
  /* a watch-for line added to the note ("- [high] item -> plan"); a checkbox "- [ ]" / "- [x]" is not one */
  const WATCH_RE = /^\s*-\s*\[(?![ xX]?\])[^\]]{1,30}\]\s+\S/;

  /* ---------- section names ---------- */
  const ALIASES = {
    subjective: ["subjective", "interval history", "interval events", "interval update", "overnight events", "events overnight", "hpi", "history of present illness", "subjective complaints", "patient reports", "symptoms", "subjective interval history"],
    objective: ["objective", "physical exam", "physical examination", "exam", "examination", "vitals", "vital signs", "pe", "on exam", "objective physical exam"],
    labs: ["labs", "lab", "lab results", "laboratory", "laboratory results", "imaging", "investigations", "results", "data", "diagnostics", "labs imaging"],
    assessment: ["assessment", "plan", "impression", "impressions", "assessment plan", "a p", "ap", "impression plan", "plan of care", "problem list", "assessment and plan"],
    disposition: ["disposition", "discharge", "discharge planning", "discharge plan", "dispo", "disposition planning", "disposition discharge"],
  };
  const LOOKUP = {}; Object.keys(ALIASES).forEach((k) => ALIASES[k].forEach((a) => { LOOKUP[a] = k; }));
  const plainName = (s) => String(s || "").toLowerCase().replace(/[*_`#]/g, " ").replace(/&/g, " and ").replace(/[^a-z0-9 \/,]+/g, " ").replace(/\s+/g, " ").trim();
  /* "Subjective / Interval History", "Assessment & Plan", "labs and imaging", "A/P": case-insensitive; null when it is not a standard heading */
  HEIDI.knownSection = function (title) {
    const t = plainName(title).replace(/:\s*$/, "").trim(); if (!t || t.length > 60) return null;
    const norm1 = (x) => x.replace(/[\/,]/g, " ").replace(/\s+/g, " ").trim();
    if (LOOKUP[norm1(t)]) return LOOKUP[norm1(t)];
    const parts = t.split(/\s*(?:\/|,|\band\b)\s*/).map(norm1).filter(Boolean);
    if (parts.length > 1) { const keys = parts.map((x) => (x === "a" || x === "p" ? "assessment" : LOOKUP[x] || null)); if (keys.every(Boolean)) return keys[0]; }
    return null;
  };

  /* ---------- sanitizer ---------- */
  const KEEP = "\u0001", KEEP_END = "\u0002";
  /* One line -> { t: clean text (null = line dropped), n: markup characters removed }. Characters that are only normalised
     (smart quotes, odd spaces, arrows) are not counted; only Markdown / HTML markup is. */
  function sanLine(raw, plain) {   // plain = the "Copy All" mode: keep the spacing inside a line and never treat a leading ">" as a quote
    let s = String(raw == null ? "" : raw), n = 0; const keep = [];
    s = s.replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, " ").replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
      .replace(/[\u2018\u2019\u201A\u2032]/g, "'").replace(/[\u201C\u201D\u201E\u2033]/g, '"').replace(/[\u2013\u2014\u2212]/g, "-").replace(/\u2026/g, "...")
      .replace(/\u2265/g, ">=").replace(/\u2264/g, "<=").replace(/\u2192/g, "->").replace(/\u2190/g, "<-").replace(/\u00D7/g, "x").replace(/\u00B1/g, "+/-").replace(/\u2248/g, "~")
      .replace(/[\uD83C-\uD83E][\uDC00-\uDFFF]|[\u2600-\u27BF\uFE0F]/g, "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\t/g, "  ");
    const keepIndent = /^ {1,8}[SOAP]\s*:/.test(s);
    s = s.replace(/\[[ xX_]*\]|_\/_/g, (m) => { keep.push(m); return KEEP + (keep.length - 1) + KEEP_END; });   // [__] blanks and [ ] boxes are note placeholders, not markup
    const cut = (re, rep) => { const t = s.replace(re, rep); n += s.length - t.length; s = t; };
    if (/^\s*\|.*\|\s*$/.test(s)) {                                                   // table row
      if (/^[\s|:\-]+$/.test(s)) return { t: null, n: s.trim().length };
      cut(/^\s*\|\s*/, ""); cut(/\s*\|\s*$/, ""); s = s.replace(/\s*\|\s*/g, " | ");
    }
    cut(/^\s*(?:[-*_]\s*){3,}$/, "");                                                 // horizontal rule
    if (!plain) cut(/^\s*>+\s?/, "");                                                 // quote
    s = s.replace(/^\s+/, "");
    const hm = /^(#{1,6})\s+(.*)$/.exec(s);                                           // "## Subjective" loses the hashes; "## Family meeting" becomes the note's own "# Family meeting" heading
    if (hm) { if (HEIDI.knownSection(hm[2])) cut(/^#{1,6}\s+/, ""); else if (hm[1].length >= 2) cut(/^#{2,6}\s+/, "# "); }
    for (let i = 0; i < 3; i++) cut(/^(?:[-*+\u2022\u25E6\u25AA\u2023\u00B7])\s+/, "");   // bullet / dash prefixes
    const bo = /^\*\*\s*([^*]+?)\s*\*\*\s*:?\s*$/.exec(s);                              // a line that is only bold is a heading: keep it as "Title:" so the parser still sees it
    if (bo) { const inner = bo[1].replace(/:\s*$/, ""); n += 4; s = HEIDI.knownSection(inner) ? inner : inner + ":"; }
    cut(/!\[[^\]]*\]\([^)]*\)/g, "");
    cut(/\[([^\]]+)\]\([^)]*\)/g, "$1");
    cut(/\*\*([^*]+?)\*\*/g, "$1");
    cut(/__([^\s_](?:[^_]*[^\s_])?)__/g, "$1");
    cut(/\*\*+/g, "");
    cut(/(^|[\s(\["'])\*([^\s*](?:[^*]*?[^\s*])?)\*(?=$|[\s).,;:!?\]"'])/g, "$1$2");
    cut(/(^|[\s(\["'])_([^\s_](?:[^_]*?[^\s_])?)_(?=$|[\s).,;:!?\]"'])/g, "$1$2");
    cut(/~~([^~]+)~~/g, "$1");
    cut(/`+/g, "");
    cut(/<\/?(?:b|i|u|strong|em|br|p|div|span|ul|ol|li|h[1-6])\b[^>]*>/gi, "");
    cut(/\\$/, "");
    s = s.replace(new RegExp(KEEP + "(\\d+)" + KEEP_END, "g"), (m, i) => keep[+i]);
    if (!plain) s = s.replace(/ {2,}/g, " ");
    s = s.replace(/\s+$/, "");
    if (keepIndent) s = IND + s.replace(/^\s+/, "");
    return { t: s, n };
  }
  /* sanitize(text) -> { text, stripped }: clean plain text plus the number of markup characters removed */
  HEIDI.sanitize = function (text) {
    let n = 0; const out = [];
    String(text == null ? "" : text).replace(/\r\n?/g, "\n").split("\n").forEach((l) => { const r = sanLine(l); n += r.n; if (r.t !== null) out.push(r.t); });
    return { text: out.join("\n").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, ""), stripped: n };
  };

  /* plainText(text) -> strict plain text for pasting into PowerChart ("Copy All"). Unlike sanitize it keeps the note exactly as laid out:
     every line, blank line and indent (S:/O:/A:/P: rows, plan continuation lines), "# Problem:" headings, [__] blanks and the
     Hospital day / Code status / Allergies lines. Only markup is removed (**, ##, bullet / dash prefixes, backticks, emphasis, links, HTML)
     and smart quotes / odd spaces / arrows are normalised. Empty or whitespace-only input gives "". */
  HEIDI.plainText = function (text) {
    const out = [];
    String(text == null ? "" : text).replace(/\r\n?/g, "\n").split("\n").forEach((l) => {
      const m = /^([ \t]*)(.*)$/.exec(l), ind = m[1].replace(/\t/g, "  "), h = /^# (?!#)(\S.*)$/.exec(m[2]);   // a single "# " line is the note's own problem heading: keep the hash
      const r = sanLine(h ? h[1] : m[2], true); if (r.t === null) return;
      const t = (h ? "# " : "") + r.t.replace(/^\s+/, "");
      out.push(t.trim() ? ind + t.replace(/\s+$/, "") : "");
    });
    return out.join("\n").replace(/^\n+|\n+$/g, "");
  };

  /* ---------- parser ---------- */
  const PLAN_RE = /^(?:continue|cont\b|start|stop|hold|monitor|repeat|check|order|consult|f\/u|follow|trend|recheck|titrate|wean|restart|increase|decrease|resume|discontinue|d\/c|switch|change|avoid|encourage|will\b|plan\b|replace|give|dose|adjust|recommend|obtain|send|refer|arrange|add\b|remove|reduce|taper|aim\b|target|keep|ensure|reassess|re-assess|trial|goal|await|pending|needs?\b|pt\/ot|physio|diet|npo|iv\b|po\b|transition|transfer|dispo|discharge)/i;
  const clean = (s) => { const r = sanLine(s); return r.t == null ? "" : r.t.replace(/^#+\s*/, ""); };
  const stripNum = (s) => String(s || "").replace(/^\s*\d{1,2}[.)]\s*/, "").replace(/\s*:\s*$/, "").replace(/\s+/g, " ").trim();
  /* heading-like raw line -> { title, rest, key (standard section or null), kind } or null */
  function rawHead(line) {
    let m;
    const make = (h, rest, kind) => {
      const t = clean(h).replace(/:\s*$/, "").trim(); rest = rest == null ? "" : String(rest).trim();
      let key = HEIDI.knownSection(t);
      if (!key) { const c = /^([^:]{2,80}?)\s*:\s*(\S.*)$/.exec(t); if (c && HEIDI.knownSection(c[1])) { key = HEIDI.knownSection(c[1]); rest = (c[2] + (rest ? " " + rest : "")).trim(); return { title: c[1].trim(), rest, key, kind }; } if (c) return { title: stripNum(c[1]), rest: (c[2] + (rest ? " " + rest : "")).trim(), key: null, kind }; }
      return { title: stripNum(t), rest, key, kind };
    };
    if ((m = /^\s*#{1,6}\s+(.+?)\s*#*\s*$/.exec(line))) return make(m[1], "", "hash");
    if ((m = /^\s*(?:[-*+\u2022]\s+)?\*\*\s*(.+?)\s*\*\*\s*:?\s*(.*)$/.exec(line))) {
      const inner = m[1], rest = m[2], colonInside = /:\s*$/.test(inner), key = HEIDI.knownSection(inner);
      if (!rest.trim() || key || colonInside) return make(inner, rest, "bold");
      return null;
    }
    if ((m = /^\s*__([^_]+)__\s*:?\s*$/.exec(line))) return make(m[1], "", "bold");
    if ((m = /^\s*([A-Za-z][A-Za-z0-9 \/&,()'.-]{1,70}?)\s*:\s*$/.exec(line))) return make(m[1], "", "plain");
    if ((m = /^\s*([A-Za-z][A-Za-z \/&,]{1,60}?)\s*:\s*(\S.*)$/.exec(line)) && HEIDI.knownSection(m[1])) return make(m[1], m[2], "plain");
    if ((m = /^\s*([A-Za-z][A-Za-z \/&,]{1,50})\s*$/.exec(line)) && HEIDI.knownSection(m[1])) return make(m[1], "", "plain");
    return null;
  }
  /* parse(text) -> { sections:{subjective,objective,labs,assessment,disposition: [lines]}, problems:[{title,s,o,a,p}], general:[], unmatched:[{title,lines}],
                      preamble:[], skipped:[baseline lines dropped], stripped, found:{key:true}, order:[keys], freeText } */
  HEIDI.parse = function (text) {
    const out = { sections: { subjective: [], objective: [], labs: [], assessment: [], disposition: [] }, problems: [], general: [], unmatched: [], preamble: [], skipped: [], stripped: 0, found: {}, order: [], freeText: false };
    const lines = String(text == null ? "" : text).replace(/\r\n?/g, "\n").split("\n");
    let cur = "pre", prob = null, bucket = null, um = null;
    const startProblem = (title) => {
      title = stripNum(clean(title)); if (!title) return;
      prob = out.problems.filter((x) => titleKey(x.title) === titleKey(title))[0];
      if (!prob) { prob = { title, s: [], o: [], a: [], p: [] }; out.problems.push(prob); }
      bucket = null;
    };
    const startUnmatched = (title) => {
      title = stripNum(clean(title)); const ex = out.unmatched.filter((x) => titleKey(x.title) === titleKey(title))[0];
      um = ex || { title, lines: [] }; if (!ex) out.unmatched.push(um); cur = "um"; prob = null; bucket = null;
    };
    const route = (t) => {
      if (cur === "pre") { out.preamble.push(t); return; }
      if (cur === "um") { um.lines.push(t); return; }
      if (cur !== "assessment") { out.sections[cur].push(t); return; }
      let m;
      if (prob && (m = /^\s*([SOAP])\s*:\s*(.*)$/.exec(t))) { if (m[2].trim()) prob[m[1].toLowerCase()].push(m[2].trim()); return; }
      if ((m = /^(\d{1,2})[.)]\s+(.+)$/.exec(t))) {
        const body = m[2], c = /^(.{2,80}?)\s*(?::|\s-\s)\s*(.+)$/.exec(body);
        if (c) { startProblem(c[1]); route(c[2]); return; }
        if (body.length <= 80 && !/[.!?]$/.test(body)) { startProblem(body); return; }
      }
      if (!prob) { out.general.push(t); return; }
      const b = bucket || (PLAN_RE.test(t) ? "p" : "a"); prob[b].push(t);
    };
    const push = (raw) => {
      const r = sanLine(raw); out.stripped += r.n; if (r.t === null || !r.t.trim()) return;
      if (HEIDI.isBaseline(r.t)) { out.skipped.push(r.t.trim()); return; }
      route(r.t.replace(/^\s+/, "").replace(/^#\s*/, ""));
    };
    const enter = (key) => { cur = key; um = null; if (!out.found[key]) { out.found[key] = true; out.order.push(key); } };
    lines.forEach((raw) => {
      if (!raw.trim()) return;
      let sl = /^\s{0,3}([SOAP])\s*:\s*(.*)$/.exec(raw);
      if (sl && !(cur === "assessment" && prob)) {                                   // top-level "S:" / "O:" / "A:" / "P:" lines
        enter(sl[1] === "S" ? "subjective" : sl[1] === "O" ? "objective" : "assessment"); if (sl[1] !== "A" && sl[1] !== "P") prob = null; if (sl[2].trim()) push(sl[2]); return;
      }
      const h = rawHead(raw);
      if (h) {
        if (h.key) {
          if (h.key === "assessment" && cur === "assessment" && prob) {              // "Assessment:" / "Plan:" inside a problem
            const lab = plainName(h.title); bucket = /^(assessment|impression)$/.test(lab) ? "a" : lab === "plan" ? "p" : null; if (h.rest) push(h.rest); return;
          }
          enter(h.key); prob = null; bucket = null; if (h.rest) push(h.rest); return;
        }
        if (cur === "assessment") { startProblem(h.title); if (h.rest) push(h.rest); return; }
        if (h.kind === "hash" || (h.kind === "plain" && (cur === "pre" || cur === "um")) || (h.kind === "bold" && cur === "um")) {
          startUnmatched(h.title); if (!out.found.unmatched) { out.found.unmatched = true; } if (h.rest) push(h.rest); return;
        }
      }
      push(raw);
    });
    if (!out.order.length && !out.unmatched.length && out.preamble.length) { out.freeText = true; out.sections.subjective = out.preamble.slice(); out.preamble = []; out.found.subjective = true; out.order.push("subjective"); }
    return out;
  };

  /* ---------- helpers for merge / replace ---------- */
  const norm = (l) => String(l || "").toLowerCase().replace(/^\s*[soap]\s*:\s*/, "").replace(/[^a-z0-9]+/g, " ").trim();
  HEIDI.norm = norm;
  const ABBR = [[/\b(?:aki|arf)\b/g, "kidney injury"], [/\b(?:chf|hf|hfref|hfpef)\b/g, "heart failure"], [/\b(?:cap|hap|vap)\b/g, "pneumonia"], [/\buti\b/g, "urinary tract infection"], [/\bhtn\b/g, "hypertension"], [/\b(?:afib|af)\b/g, "atrial fibrillation"], [/\bckd\b/g, "kidney disease"]];
  function titleKey(t) {
    let s = String(t || "").toLowerCase().replace(/\[[^\]]*\]/g, " ").replace(/\([^)]*\)/g, " ");
    ABBR.forEach((a) => { s = s.replace(a[0], a[1]); });
    return s.replace(/[^a-z0-9 ]+/g, " ").replace(/\b(?:the|of|and|with|on|due|to|a|an|acute|chronic|new|known|history|hx|possible|likely|poa|type)\b/g, " ").replace(/\s+/g, " ").trim();
  }
  function sameProblem(a, b, custom) {
    if (custom) { try { if (custom(a, b)) return true; } catch (e) {} }
    const x = titleKey(a), y = titleKey(b); if (!x || !y) return false; if (x === y) return true;
    const wb = (h, n) => n.length >= 4 && (" " + h + " ").indexOf(" " + n + " ") >= 0; return wb(x, y) || wb(y, x);
  }
  /* heading text before the first colon that is not inside parentheses (same rule as js/soap-scaffold.js) */
  function headTitle(line) {
    const m = /^\s*#\s*(.*)$/.exec(line); if (!m) return ""; const s = m[1]; let d = 0, cut = -1;
    for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === "(") d++; else if (c === ")") d = Math.max(0, d - 1); else if (c === ":" && !d) { cut = i; break; } }
    return (cut < 0 ? s : s.slice(0, cut)).trim();
  }
  const blockEnd = (ls, h) => { let i = h + 1; while (i < ls.length && !HEAD.test(ls[i])) i++; return i; };
  function findBlock(ls, title, custom) {
    for (let i = 0; i < ls.length; i++) if (HEAD.test(ls[i]) && sameProblem(headTitle(ls[i]), title, custom)) return i;
    return -1;
  }
  function rowsOf(ls, h) {
    const to = blockEnd(ls, h), r = {}; for (let i = h + 1; i < to; i++) { const m = SLINE.exec(ls[i]); if (m && r[m[2]] == null) r[m[2]] = i; } return { rows: r, to };
  }
  const ORDER = ["S", "O", "A", "P"];
  /* where a missing S/O/A/P row goes: after the last existing row that comes before it, else straight under the heading */
  function rowPos(ls, h, letter) {
    const { rows, to } = rowsOf(ls, h); let pos = h + 1;
    for (let k = 0; k < ORDER.indexOf(letter); k++) { const i = rows[ORDER[k]]; if (i != null) { let e = i + 1; if (ORDER[k] === "P") while (e < to && ls[e].trim() && !SLINE.test(ls[e])) e++; pos = Math.max(pos, e); } }
    return pos;
  }
  const pRegionEnd = (ls, i, to) => { let e = i + 1; while (e < to && ls[e].trim() && !SLINE.test(ls[e]) && !HEAD.test(ls[e])) e++; return e; };
  function planRows(p) {
    const rows = [];
    if (p.s.length) rows.push(IND + "S: " + p.s.join(" "));
    if (p.o.length) rows.push(IND + "O: " + p.o.join(" "));
    if (p.a.length) rows.push(IND + "A: " + p.a.join(" "));
    if (p.p.length) { rows.push(IND + "P: " + p.p[0]); p.p.slice(1).forEach((x) => rows.push(CONT + x)); }
    return rows;
  }
  const SEC_LABEL = { subjective: "Subjective", objective: "Objective", labs: "Labs / Imaging", disposition: "Disposition" };
  function labelBlock(label, arr) { if (!arr.length) return []; const o = [label + ": " + arr[0]]; arr.slice(1).forEach((x) => o.push(IND + x)); return o; }
  const asParsed = (h) => (typeof h === "string" ? HEIDI.parse(h) : h);
  const splitLines = (t) => { const ls = String(t == null ? "" : t).replace(/\r\n?/g, "\n").split("\n"); while (ls.length && !ls[ls.length - 1].trim()) ls.pop(); return ls; };
  const header = (opts) => "Interval update (Heidi" + (opts && opts.stamp ? " " + opts.stamp : "") + "):";
  function tailStart(ls) { let i = ls.length; while (i > 0 && (!ls[i - 1].trim() || WATCH_RE.test(ls[i - 1]))) i--; return ls.slice(i).some((l) => WATCH_RE.test(l)) ? i : ls.length; }

  /* merge(currentNote, heidiTextOrParsed, {stamp, match}) -> { text, added, updated, created, skipped, changed }
     - Subjective / Objective / Labs / Disposition lines that are not already in the note go into one "Interval update (Heidi ...)" block above the first "# " heading
     - an A&P problem that matches a "# Problem:" block fills its empty A:/S:/O: row or appends to it, and adds only new plan lines under P:
     - a problem or an unmatched Heidi heading with no block becomes a new "# Title:" block at the end (above any trailing watch-for lines)
     - baseline lines are never touched; Heidi lines of that kind are returned in "skipped" */
  HEIDI.merge = function (current, heidi, opts) {
    opts = opts || {}; const P = asParsed(heidi), ls = splitLines(current), before = ls.join("\n");
    const res = { added: [], updated: [], created: [], skipped: P.skipped.slice(), changed: false, text: before };
    const have = new Set(ls.map(norm).filter(Boolean));
    ls.forEach((l) => { const m = /^\s*(?:Subjective|Objective|Labs \/ Imaging|Disposition)\s*:\s*(\S.*)$/.exec(l); if (m) have.add(norm(m[1])); });   // first line of a label block
    const fresh = (t) => { const k = norm(t); if (!k || have.has(k)) return false; have.add(k); return true; };
    /* 1. problems from the A&P */
    const probs = P.problems.slice();
    probs.forEach((pr) => {
      const h = findBlock(ls, pr.title, opts.match);
      if (h < 0) return;
      const blockNorm = () => norm(ls.slice(h, blockEnd(ls, h)).join(" "));
      let changed = false;
      [["S", pr.s], ["O", pr.o], ["A", pr.a]].forEach(([L, arr]) => {
        if (!arr.length) return; const text = arr.join(" "), k = norm(text); if (!k || blockNorm().indexOf(k) >= 0) return;
        const { rows } = rowsOf(ls, h);
        if (rows[L] == null) { ls.splice(rowPos(ls, h, L), 0, IND + L + ": " + text); changed = true; return; }
        const m = SLINE.exec(ls[rows[L]]);
        if (HEIDI.isBaseline(ls[rows[L]])) return;
        ls[rows[L]] = IND + L + ":" + (m[3].trim() ? m[3].replace(/\s+$/, "") + "; " + text : " " + text); changed = true;
      });
      const items = pr.p.filter((x) => { const k = norm(x); return k && blockNorm().indexOf(k) < 0; });
      if (items.length) {
        const { rows, to } = rowsOf(ls, h);
        if (rows.P == null) { ls.splice(rowPos(ls, h, "P"), 0, IND + "P: " + items[0], ...items.slice(1).map((x) => CONT + x)); }
        else {
          const m = SLINE.exec(ls[rows.P]); let rest = items, at = pRegionEnd(ls, rows.P, to);
          if (!m[3].trim()) { ls[rows.P] = IND + "P: " + items[0]; rest = items.slice(1); }
          ls.splice(at, 0, ...rest.map((x) => CONT + x));
        }
        changed = true;
      }
      if (changed) res.updated.push(pr.title);
      pr._done = true;
    });
    /* 2. interval update block */
    const blk = [];
    ["subjective", "objective", "labs", "disposition"].forEach((k) => {
      const f = P.sections[k].filter(fresh); if (!f.length) return;
      labelBlock(SEC_LABEL[k], f).forEach((x) => blk.push(x)); f.forEach((x) => res.added.push(x));
    });
    if (blk.length) {
      let idx = ls.findIndex((l) => HEAD.test(l)); if (idx < 0) idx = ls.length;
      const ins = [];
      if (idx > 0 && ls[idx - 1].trim()) ins.push("");
      ins.push(header(opts)); blk.forEach((x) => ins.push(x)); if (idx < ls.length) ins.push("");
      ls.splice(idx, 0, ...ins);
    }
    /* 3. new blocks: unmatched problems, unmatched Heidi headings, loose A&P text */
    const nb = [];
    P.problems.forEach((pr) => { if (pr._done) return; const rows = planRows(pr); if (!rows.length) return; nb.push(["# " + pr.title + ":"].concat(rows)); res.created.push(pr.title); });
    const um = P.unmatched.slice(); if (P.general.length) um.push({ title: "Assessment and plan", lines: P.general });
    um.forEach((u) => {
      const h = findBlock(ls, u.title, null);
      if (h >= 0 && !HEIDI.isBaseline(ls[h])) {
        const f = u.lines.filter(fresh); if (!f.length) return;
        let at = blockEnd(ls, h); while (at > h + 1 && !ls[at - 1].trim()) at--;
        ls.splice(at, 0, ...f.map((x) => IND + x)); res.updated.push(u.title); f.forEach((x) => res.added.push(x)); return;
      }
      const f = u.lines.filter(fresh); if (!f.length) return;
      nb.push(["# " + u.title + ":"].concat(f.map((x) => IND + x))); res.created.push(u.title); f.forEach((x) => res.added.push(x));
    });
    if (nb.length) {
      const at = tailStart(ls); const ins = []; nb.forEach((b) => b.forEach((x) => ins.push(x)));
      ls.splice(at, 0, ...ins);
    }
    res.text = ls.join("\n"); res.changed = res.text !== before;
    return res;
  };

  /* replace(currentNote, heidiTextOrParsed, {stamp}) -> { text, kept, changed }
     today's note body is rebuilt from the Heidi sections; the baseline lines of the old note and its watch-for lines are carried over */
  HEIDI.replace = function (current, heidi, opts) {
    const P = asParsed(heidi), old = splitLines(current), before = old.join("\n");
    const baseline = old.filter((l) => HEIDI.isBaseline(l)), watch = old.filter((l) => WATCH_RE.test(l));
    const has = P.problems.length || P.unmatched.length || P.general.length || ["subjective", "objective", "labs", "disposition"].some((k) => P.sections[k].length);
    if (!has) return { text: before, kept: [], changed: false, nothing: true };
    const out = [];
    baseline.forEach((l) => out.push(l));
    ["subjective", "objective", "labs"].forEach((k) => labelBlock(SEC_LABEL[k], P.sections[k]).forEach((x) => out.push(x)));
    const blocks = [];
    P.problems.forEach((pr) => { const rows = planRows(pr); if (rows.length) blocks.push(["# " + pr.title + ":"].concat(rows)); });
    P.unmatched.forEach((u) => { if (u.lines.length) blocks.push(["# " + u.title + ":"].concat(u.lines.map((x) => IND + x))); });
    if (P.general.length) blocks.push(["# Assessment and plan:"].concat(P.general.map((x) => IND + x)));
    if (blocks.length) { if (out.length) out.push(""); blocks.forEach((b) => b.forEach((x) => out.push(x))); }
    const dis = labelBlock(SEC_LABEL.disposition, P.sections.disposition);
    if (dis.length) { out.push(""); dis.forEach((x) => out.push(x)); }
    if (watch.length) { out.push(""); watch.forEach((x) => out.push(x)); }
    const text = out.join("\n").replace(/^\n+/, "");
    return { text, kept: baseline.concat(watch), changed: text !== before };
  };

  /* side-by-side line diff: rows { l:{text,kind:'same'|'del',prot}|null, r:{text,kind:'same'|'add',prot}|null } */
  HEIDI.diff = function (a, b) {
    const A = splitLines(a), B = splitLines(b), n = A.length, m = B.length, rows = [];
    const side = (t, kind) => ({ text: t, kind, prot: HEIDI.isBaseline(t) });
    if (n * m > 4000000) { A.forEach((t) => rows.push({ l: side(t, "del"), r: null })); B.forEach((t) => rows.push({ l: null, r: side(t, "add") })); return rows; }
    const L = []; for (let i = 0; i <= n; i++) L.push(new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0, dels = [], adds = [];
    const flush = () => { const k = Math.max(dels.length, adds.length); for (let x = 0; x < k; x++) rows.push({ l: dels[x] != null ? side(dels[x], "del") : null, r: adds[x] != null ? side(adds[x], "add") : null }); dels = []; adds = []; };
    while (i < n || j < m) {
      if (i < n && j < m && A[i] === B[j]) { flush(); rows.push({ l: side(A[i], "same"), r: side(B[j], "same") }); i++; j++; }
      else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) { adds.push(B[j]); j++; }
      else { dels.push(A[i]); i++; }
    }
    flush(); return rows;
  };

  root.HEIDI = HEIDI;
  if (typeof module !== "undefined" && module.exports) module.exports = HEIDI;
})(typeof window !== "undefined" ? window : globalThis);
