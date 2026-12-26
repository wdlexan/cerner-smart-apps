/* "Extract meds from admission note": parse medications out of free text, compare them with the patient's list (no DOM).
   Loaded by tools/round/index.html as <script src="../../js/med-extract.js">; sets window.MX and, under Node, module.exports.
   The notebook's own line parser (parseMeds) and name-key function (medKeys) are passed in as `deps`, so this module has no copy of them:
   deps = { parseMeds(text) -> [{name,dose,route,freq,prn,group,cls}], medKeys(name) -> Set<string> }.
   Rows: { name, dose, route, freq, prn, group, cls, dc, status:'active'|'held'|'stopped'|'unknown', source:'admission-note', mode:'block'|'inline', line }.
   Nothing here writes to the notebook except MX.apply, which the UI calls only for rows the user ticked. Rules are unverified decision support. */
(function (root) {
  "use strict";
  const MX = {};
  MX.SOURCE = "admission-note";

  const HEAD_MEDS = /^\s*(?:#+\s*)?[*_]*\s*((?:(?:home|pre-?\s?admission|prior(?:\s+to\s+admission)?|current|admission|discharge|outpatient|inpatient|regular|scheduled|usual)\s+)*(?:medications?|meds|medication list|bpmh)(?:\s*\(\s*(?:n\s*=\s*)?\d+\s*\))?(?:\s*\([^)]*\))?)\s*[*_]*\s*[:\-–—]?\s*[*_]*\s*(.*)$/i;
  const HEAD_ACTIVE = /^\s*[*_#]*\s*active(?:\s+(?:medications?|meds))?(?:\s*\(\s*\d+\s*\))?\s*[*_]*\s*:?\s*[*_]*\s*$/i;
  const HEAD_SUB = /^\s*[*_#-]*\s*(stopped|discontinued|d\/c'?d|dc'?d|held|on hold|withheld|not taking)(?:\s+(?:medications?|meds))?\s*(?:\(\s*\d+\s*\))?\s*[*_]*\s*:?\s*[*_]*\s*$/i;
  const HEAD_OTHER = /^\s*[*_#]*\s*(?:allerg\w*|social|family|pmhx?|past (?:medical|surgical)|pshx|ros|review of systems|physical|exam\w*|vitals?|labs?|laboratory|investigations?|assessment|plan|hpi|history|impression|diagnos\w*|imaging|code status|disposition|problems?|summary|reason for|chief complaint|cc|one-liner|consults?|immuni[sz]ations?|smok\w*|alcohol|substance|functional|baseline|isolation)\b[^\n]{0,40}$/i;
  const STOPPED = /\b(?:stopped|discontinued|d\/c['’]?d?|dc['’]d|dc(?=\b)|d\/ced|no longer taking|not taking|ceased)\b/i;
  const HELD = /\b(?:held|on hold|withheld|holding)\b|\bhold\b(?!\s+(?:if|for|when|parameters?|prior|before|on|until))/i;

  const clean = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  MX.statusOf = (t) => (STOPPED.test(t || "") ? "stopped" : HELD.test(t || "") ? "held" : "");
  MX.dcFor = (status) => (status === "stopped" ? "Stopped" : status === "held" ? "Held — restart later" : "Continue");

  /* strength like "25mg" from dose, else from the name */
  MX.strength = (m) => {
    for (const t of [m && m.dose, m && m.name]) {
      const x = String(t || "").replace(/(\d),(\d{3})(?!\d)/g, "$1$2").match(/(\d+(?:\.\d+)?)\s*(mg|mcg|µg|g|units?|iu|ml|meq|mmol|%)(?![a-z])/i);
      if (x) return (+x[1]) + x[2].toLowerCase().replace(/^µg$/, "mcg").replace(/s$/, "");
    }
    return "";
  };

  /* ---- 1. find medication blocks and loose lines ---- */
  MX.blocks = (text) => {
    const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n"), blocks = [], loose = [];
    let cur = null, blank = 0;
    const close = () => { if (cur && cur.lines.length) blocks.push(cur); cur = null; blank = 0; };
    lines.forEach((ln) => {
      const t = ln.trim();
      if (!t) { if (cur && ++blank >= 2) close(); return; }
      if (cur && (HEAD_OTHER.test(t) && (/:\s*$/.test(t) || t.length < 30))) { close(); loose.push(ln); return; }
      let m;
      if ((m = t.match(HEAD_SUB)) && cur) { cur.sub = /held|hold|withheld/i.test(m[1]) ? "held" : "stopped"; blank = 0; return; }
      if ((m = t.match(HEAD_MEDS)) && (m[2] !== undefined) && (t.length < 80 || m[2])) {
        close();
        const head = m[1], home = /home|pre-?\s?admission|prior|outpatient|bpmh|usual/i.test(head), inpt = /inpatient|current|admission(?!\s+(?:med|note))|scheduled|regular/i.test(head) && !home;
        /* section = what the heading clearly says; "" (Medications, Current medications, Active…) means the user has to choose */
        const section = home ? "home" : /inpatient|scheduled/i.test(head) ? "inpatient" : "";
        cur = { head: clean(head), group: inpt ? "Inpatient" : "Home", section, sub: "", lines: [] };
        if (clean(m[2])) cur.lines.push({ text: m[2], sub: "" });
        blank = 0; return;
      }
      if (HEAD_ACTIVE.test(t)) { close(); cur = { head: "Active", group: "Home", section: "", sub: "", lines: [] }; return; }
      if (cur) { blank = 0; cur.lines.push({ text: ln, sub: cur.sub }); return; }
      loose.push(ln);
    });
    close();
    return { blocks, loose };
  };

  /* ---- 1b. one-line lists: "ramipril, hydrochlorothiazide, amlodipine" ----
     A comma / semicolon (or a closing "and") starts a new medication only when what follows looks like one: a drug the notebook knows (deps.isDrug),
     a name followed by a dose, or a single drug-like word. Anything else (hold if…, taper, with food, Mon, 5 mg at HS…) stays with the drug before it. */
  const SIG = new Set("hold held holding stop stopped discontinued taper tapering take takes taking for if max maximum min with without prn as then until unless when while before after and or but not no do also only new old dose dosed increase increased decrease decreased reduce reduced resume restart continue start started titrate give given use apply at in on to up of per the every each once twice daily nightly weekly monthly morning evening bedtime noon night days weeks months hours food meals breakfast lunch supper dinner goal target inr sbp dbp monday tuesday wednesday thursday friday saturday sunday tablet tablets capsule capsules puff puffs drops units unit same home inpatient current diet controlled patient compliance adherent nonadherent unknown unsure verify confirmed intolerance allergy allergic none nil".split(" "));
  MX.looksLikeDrug = (piece, deps) => {
    const t = clean(piece), first = (t.match(/^[A-Za-z][A-Za-z\-\/]*/) || [""])[0];
    if (!first || first.split(/[-\/]/).some((w) => SIG.has(w.toLowerCase()))) return false;
    if (deps && deps.isDrug && deps.isDrug(first)) return true;
    if (/^[A-Za-z][A-Za-z\-\/]+(?:\s+[A-Za-z][A-Za-z\-\/]*){0,2}\s+\d/.test(t)) return true;
    return /^[A-Za-z][A-Za-z\-\/]{4,}(?:\s*\([^)]*\))?\.?$/.test(t);
  };
  /* "metoprolol 25 mg BID, hold if…": drop the comma before an instruction, so the line parser does not read the whole "drug dose freq" as the name */
  MX.forParse = (t) => String(t).replace(/^([A-Za-z][^,;]*?\s\d[^,;]*)[,;]\s*([A-Za-z]+)/, (x, head, word) => (SIG.has(word.toLowerCase()) ? head + " " + word : x));
  MX.splitList = (line, deps) => {
    const s = String(line || ""), cuts = [];
    let depth = 0, seen = false;
    const re = /[()]|[,;](?!\d)|\s+and\s+(?!vitamin|clavul)/gi;
    let m;
    while ((m = re.exec(s))) {
      if (m[0] === "(") depth++;
      else if (m[0] === ")") depth = Math.max(0, depth - 1);
      else if (!depth) {
        const comma = /[,;]/.test(m[0]), rest = s.slice(m.index + m[0].length).split(/[,;]|\s+and\s+/)[0].replace(/^\s*(?:and|&)\s+/i, "");
        if ((comma || seen) && MX.looksLikeDrug(rest, deps)) { cuts.push([m.index, m.index + m[0].length]); seen = true; }
      }
    }
    if (!cuts.length) return [s];
    const out = [];
    let from = 0;
    cuts.concat([[s.length, s.length]]).forEach(([a, b]) => { const p = clean(s.slice(from, a)).replace(/^(?:and|&)\s+/i, "").replace(/\.$/, ""); if (p) out.push(p); from = b; });
    return out;
  };

  /* ---- 2. inline "drug dose route freq" patterns in prose ---- */
  const STOPW = new Set("takes taking taken on with and of dose doses started start increase increased decrease decreased to at by for from then plus x total daily extra additional another mg tablet tablets cap caps capsule capsules her his the a an given received give hold held stop stopped continue continued resume restart trial initiated begin dc d/c was were is are she he has had have now currently also only about around approximately approx of or per each every once twice new old same last first".split(" "));
  const TOK = "PO|IV|SC|SQ|IM|SL|PR|INH|BID|TID|QID|QD|QHS|HS|OD|QAM|QPM|daily|nightly|weekly|twice daily|once daily|q\\d+h";
  const INLINE = new RegExp("\\b([A-Za-z][A-Za-z\\-]{3,})\\s+(\\d+(?:[.,]\\d+)?(?:\\s*[-–\\/]\\s*\\d+(?:\\.\\d+)?)?)\\s*(mg|mcg|µg|g|units?|IU|mL|%)(?![A-Za-z])((?:\\s+(?:tabs?|tablets?|caps?|capsules?))?[^.;\\n,]{0,40}?)\\b((?:"+TOK+")(?:[\\s\\/]+(?:"+TOK+"|PRN))*)\\b", "gi");

  MX.inline = (text, deps) => {
    const out = [];
    String(text || "").split("\n").forEach((line) => {
      INLINE.lastIndex = 0; let m;
      while ((m = INLINE.exec(line))) {
        const name = m[1];
        if (STOPW.has(name.toLowerCase()) || /^(?:creatinine|sodium|potassium|hemoglobin|glucose|bilirubin|albumin|lactate|troponin)$/i.test(name)) continue;
        /* qualifier: look at the clause that holds the match (between , ; . or line ends) */
        const cuts = [0]; line.replace(/[;.,]|\b(?:and|but|while|then|although)\b/gi, (x, i) => { cuts.push(i + x.length); return x; });
        const ends = []; line.replace(/[;.,]|\b(?:and|but|while|then|although)\b/gi, (x, i) => { ends.push(i); return x; });
        const s0 = Math.max.apply(null, cuts.filter((c) => c <= m.index));
        const e0 = (ends.filter((c) => c >= m.index + m[0].length)[0]);
        const eEnd = e0 === undefined ? line.length : e0;
        const clause = line.slice(s0, eEnd), pre = line.slice(Math.max(0, m.index - 28), m.index);
        const st = MX.statusOf(clause) || (/\b(?:stopped|discontinued|held|hold|d\/c'?d?)\s*(?:the\s+)?$/i.test(pre) ? MX.statusOf(pre) : "");
        const rest = clean(m[4] + " " + m[5]), freqM = rest.match(/\b(?:PO|IV|SC|SQ|IM|SL|PR|INH)\b/i);
        const seg = clean(m[0]).slice(name.length).trim();
        const rows = deps.parseMeds ? deps.parseMeds(name + " " + clean(m[2]) + " " + m[3] + " " + rest) : [];
        const r = rows[0] || { name, dose: clean(m[2]) + " " + m[3], route: "", freq: rest, prn: /prn/i.test(rest), group: "", cls: [] };
        out.push(Object.assign({}, r, { name: r.name || name, group: "", status: st || "unknown", mode: "inline", line: clean(clause) || seg, route: r.route || (freqM ? freqM[0].toUpperCase() : "") }));
      }
    });
    return out;
  };

  /* ---- 3. extract everything ---- */
  MX.extract = (text, deps) => {
    deps = deps || {};
    const { blocks, loose } = MX.blocks(text), rows = [];
    blocks.forEach((b) => b.lines.forEach((l) => MX.splitList(clean(l.text), deps).forEach((piece, _, pieces) => {
      const t = clean(piece); if (!t || /^[-–—•*]+$/.test(t)) return;
      const lineSt = MX.statusOf(t) || l.sub || "";
      (deps.parseMeds ? deps.parseMeds(MX.forParse(t), pieces.length > 1 ? { bare: true } : undefined) : []).forEach((r) => {   /* a split-off name may have no dose */
        if (!r || !r.name) return;
        rows.push(Object.assign({}, r, { group: b.group, section: b.section, status: lineSt || "active", mode: "block", line: t, block: b.head }));
      });
    })));
    MX.inline(loose.join("\n"), deps).forEach((r) => rows.push(Object.assign(r, { group: "Home", section: "" })));
    /* dedupe inside the parse: same drug keys + strength. A drug listed under both a Home and an Inpatient heading is kept once on each;
       an unlabelled mention of a drug that a labelled list already has is dropped. */
    const seen = new Set(), out = [], labelled = new Set(rows.filter((r) => r.section).map((r) => MX.rowKey(r, deps)));
    rows.forEach((r) => {
      const base = MX.rowKey(r, deps), k = base + "|" + r.section; if (seen.has(k) || (!r.section && labelled.has(base))) return; seen.add(k);
      r.dc = MX.dcFor(r.status); r.source = MX.SOURCE; r.name = clean(r.name); r.dose = clean(r.dose); r.freq = clean(r.freq); r.route = clean(r.route);
      out.push(r);
    });
    return out;
  };
  MX.keysOf = (name, deps) => { const ks = deps && deps.medKeys ? [...deps.medKeys(name)] : [clean(name).toLowerCase().split(" ")[0]]; return ks.filter(Boolean); };
  MX.rowKey = (m, deps) => (MX.keysOf(m.name, deps).sort().join("|") || clean(m.name).toLowerCase()) + "@" + MX.strength(m);
  const isHome = (g) => /home|documented|prescri|outpatient/i.test(g || "");

  /* ---- 4. compare with the list ---- */
  MX.analyze = (rows, existing, deps) => {
    const ex = (existing || []).filter((m) => m && m.name);
    return rows.map((r) => {
      const ks = MX.keysOf(r.name, deps), same = (m) => MX.keysOf(m.name, deps).some((k) => ks.indexOf(k) >= 0);
      const hits = ex.filter(same), side = hits.filter((m) => isHome(m.group) === isHome(r.group));
      const match = side.find((m) => MX.strength(m) === MX.strength(r)) || side[0] || null, other = !match && hits[0] ? hits[0] : null;
      const b = [];
      if (match) {
        b.push({ t: "already in list", k: "dup" });
        const a = MX.strength(match), c = MX.strength(r);
        if (a && c && a !== c) b.push({ t: `dose mismatch: list ${clean(match.dose) || a} vs note ${clean(r.dose) || c}`, k: "warn" });
        const ms = (window_PM_status(match));
        if (ms !== r.status && r.status !== "unknown") b.push({ t: `status differs: list ${ms}, note ${r.status}`, k: "warn" });
      } else { b.push({ t: other ? "on the " + (isHome(other.group) ? "home" : "inpatient") + " list only" : "new", k: other ? "info" : "new" }); }
      if (r.status === "stopped") b.push({ t: "marked stopped", k: "stop" });
      if (r.status === "held") b.push({ t: "marked held", k: "held" });
      if (r.status === "unknown") b.push({ t: "status unclear", k: "info" });
      return Object.assign({}, r, { match, other, badges: b });
    });
  };
  function window_PM_status(m) { const t = (m.dc || "") + " " + (m.group || ""); return STOPPED.test(t) ? "stopped" : HELD.test(t) ? "held" : "active"; }

  /* ---- 5. apply the ticked rows ---- */
  MX.newId = () => "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  /* mode 'new': add rows that have no match.  mode 'update': change the matched list entry from the note (old values kept in m.was).
     Returns {created, updated, matched, ids} (med ids, so the problem linker can use them at once). */
  MX.apply = (meds, rows, mode, opts) => {
    opts = opts || {}; const res = { created: [], updated: [], matched: [], ids: [] };
    const ensure = (m) => { if (!m.id) m.id = MX.newId(); return m.id; };
    rows.forEach((r) => {
      if (mode === "update" ? r.match : !r.match) {
        if (mode === "update") {
          const m = r.match, was = {}; let ch = false;
          [["dose", r.dose], ["route", r.route], ["freq", r.freq]].forEach(([k, v]) => { if (v && clean(m[k]) !== clean(v)) { was[k] = m[k]; m[k] = v; ch = true; } });
          if (r.status !== "unknown" && window_PM_status(m) !== r.status) { was.dc = m.dc; m.dc = r.dc; ch = true; }
          if (ch) { m.was = Object.assign(m.was || {}, was); m.updatedFrom = MX.SOURCE; res.updated.push(ensure(m)); } else res.matched.push(ensure(m));
          res.ids.push(m.id);
        } else {
          const m = { name: r.name, dose: r.dose, route: r.route || "oral", freq: r.freq, prn: !!r.prn, group: opts.group || r.group || "Home", cls: r.cls || [], dc: r.dc, added: true, src: MX.SOURCE, status: r.status };
          if (r.startDate) m.startDate = r.startDate;
          if (r.note) m.note = r.note;
          meds.push(m); res.created.push(ensure(m)); res.ids.push(m.id);
        }
      } else if (r.match) { res.matched.push(ensure(r.match)); res.ids.push(r.match.id); }
    });
    return res;
  };

  root.MX = MX;
  if (typeof module !== "undefined" && module.exports) module.exports = MX;
})(typeof window !== "undefined" ? window : globalThis);
