/* Problem-based SOAP scaffolding for the Daily note (classic script, no DOM: window.SOAP + module.exports).
   "# <Problem>:" headings get indented S: / O: / A: / P: sub-lines; empty ones are pruned again when the note is saved, copied or exported.
   A: is created BLANK (the clinician writes the assessment; the heading already names the problem and carries the [POA - Type 1] tag). O: still gets the title's parenthetical detail.
   An A: line that already has text is never changed. An old untouched default "A: <problem> (POA)" from earlier drafts is still recognised by prune() so it does not keep an otherwise empty block alive. */
(function (root) {
  "use strict";
  const SOAP = {};
  const HEAD = /^\s*#\s*(.*)$/, SLINE = /^(\s*)([SOAP])\s*:(.*)$/;
  const IND = "  ";
  /* CIHI: abnormalities found at admission (labs / baseline conditions) are Diagnosis Type 1, present on admission. Hospital-acquired ones (Type 2) are never auto-tagged. */
  SOAP.POA_TAG = "[POA - Type 1]";
  const TAG_RE = /\s*\[\s*POA\s*-\s*Type\s*1\s*\]/gi;
  const POA_RE = /\b(?:hypo|hyper)(?:natr|kal|calc|magnes|phosphat|glyc|tension|capn|xem|xi|thyroid)\w*|\b(?:aki|acute kidney injury|acute renal failure|renal failure|ckd|chronic kidney disease|an[a]?emi\w*|delirium|dementia|cognitive impairment|encephalopathy|acidosis|alkalosis|dka|sepsis|bacter[a]?emia|pneumonia|cap|uti|urosepsis|cellulitis|leukocytosis|thrombocytopeni\w*|neutropeni\w*|coagulopathy|rhabdo\w*|dehydration|volume overload|hf|chf|copd|afib|atrial fibrillation|gi bleed|ugib|lgib|hypoxi\w*|elevated (?:troponin|creatinine|lactate|inr|lfts?))\b/i;
  const HAC_RE = /\b(?:hospital[- ]acquired|nosocomial|iatrogenic|post[- ]?op(?:erative)?|post[- ]?admit|in[- ]hospital|hap|cauti|clabsi|pressure (?:injury|ulcer)|new since admission)\b/i;
  /* a problem title that names an admission / baseline abnormality and is not marked hospital-acquired */
  SOAP.isPoaType1 = (title) => { const t = String(title || "").replace(TAG_RE, " "); return !!t.trim() && POA_RE.test(t) && !HAC_RE.test(t); };
  /* "Hyponatremia (Na 119)" -> "Hyponatremia (Na 119) [POA - Type 1]"; never doubles the tag, never tags Post-Admit / hospital-acquired titles */
  SOAP.tagPoa = (title) => { const t = String(title || ""); if (!t.trim() || TAG_RE.test(t)) { TAG_RE.lastIndex = 0; return t; } TAG_RE.lastIndex = 0; return SOAP.isPoaType1(t) ? t.replace(/\s+$/, "") + " " + SOAP.POA_TAG : t; };
  /* unedited stewardship prompts from the diagnosis templates ("- [ ] ..." lines, inline "[Stop Date: ___ | Day _/_]") are dropped by prune(); a ticked "[x]" line or a filled-in prompt stays */
  const PROMPT_RE = /^\s*(?:[-•*]\s*)?\[ \]\s*(?:⚠\s*)?(?:PPI\b|Review\/Hold FRIDs|Orthostatic vitals|Bladder scan \/ Bowel protocol|Hip protectors \/ PT mobility|\[Sick-Day Hold:|\[Target K\+)/i;
  const STOP_RE = /[ \t]*\[Stop Date: ___ \| Day _\/_\]/g;
  SOAP.PROMPT_RE = PROMPT_RE;
  /* "Severe hypotonic hyponatremia (Na 119)" -> { name, detail: "Na 119" }; "(POA)" / "(Post-Admit)" tags are dropped */
  SOAP.split = function (title) {
    let t = String(title || "").replace(/\s+/g, " ").trim().replace(/:\s*$/, ""); const det = [];
    const poa1 = TAG_RE.test(t); TAG_RE.lastIndex = 0; t = t.replace(TAG_RE, "");
    t = t.replace(/\s*\(([^()]*)\)/g, (m, g) => { if (/^\s*(?:POA|post[- ]?admit)\s*$/i.test(g)) return ""; det.push(g.trim()); return ""; }).replace(/\s+/g, " ").trim();
    return { name: t, detail: det.filter(Boolean).join("; "), ...(poa1 ? { poa1: true } : {}) };
  };
  /* heading text before the first colon that is not inside parentheses */
  function headParts(line) {
    const m = HEAD.exec(line); if (!m) return null; const s = m[1]; let d = 0, cut = -1;
    for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === "(") d++; else if (c === ")") d = Math.max(0, d - 1); else if (c === ":" && !d) { cut = i; break; } }
    return { title: (cut < 0 ? s : s.slice(0, cut)).trim(), rest: cut < 0 ? "" : s.slice(cut + 1) };
  }
  SOAP.lines = function (title, o) {
    const sp = SOAP.split(title); o = o || {};
    return [IND + "S: ", IND + "O: " + sp.detail, IND + "A: ", IND + "P: "].join("\n");
  };
  const defaultA = (val, name) => { const m = /^(.*?)\s*\((?:POA|post[- ]?admit)\)(?:\s*\[\s*POA\s*-\s*Type\s*1\s*\])?\s*$/i.exec(val.trim()); if (!m) return false; const n = m[1].trim().toLowerCase(); return !n || n === String(name || "").toLowerCase(); };
  /* blocks: [{h: headingIndex, from, to}] (to exclusive = next heading) */
  function blocks(ls) { const hs = []; ls.forEach((l, i) => { if (HEAD.test(l)) hs.push(i); }); return hs.map((h, k) => ({ h, to: k + 1 < hs.length ? hs[k + 1] : ls.length })); }
  /* add the S/O/A/P lines that are missing under each "# heading"; filled text is never changed */
  SOAP.ensure = function (text, only) {
    const ls = String(text || "").split("\n"); const bl = blocks(ls); let out = ls.slice();
    for (let k = bl.length - 1; k >= 0; k--) {
      const b = bl[k], hp = headParts(ls[b.h]); if (!hp || !hp.title) continue; if (only && !only(hp.title)) continue;
      const sp = SOAP.split(hp.title), want = { S: IND + "S: ", O: IND + "O: " + sp.detail, A: IND + "A: ", P: IND + "P: " };
      const idx = {}; for (let i = b.h + 1; i < b.to; i++) { const m = SLINE.exec(ls[i]); if (m && idx[m[2]] == null) idx[m[2]] = i; }
      const order = ["S", "O", "A", "P"], add = []; // [position, line]
      order.forEach((L, oi) => { if (idx[L] != null) return;
        let pos = null; for (let j = oi + 1; j < 4 && pos == null; j++) if (idx[order[j]] != null) pos = idx[order[j]];
        if (pos == null) { let last = b.h; for (const L2 of order) if (idx[L2] != null && idx[L2] > last) last = idx[L2]; pos = last + 1; }
        add.push([pos, want[L], oi]); });
      if (!add.length) continue;
      add.sort((x, y) => y[0] - x[0] || y[2] - x[2]); add.forEach(([pos, line]) => out.splice(pos, 0, line));
    }
    return out.join("\n");
  };
  /* put the "# problem" blocks of a note into the order of `titles` (the Problems list). Only blocks that match a title move, and only between the
     places those blocks already hold; the header, unmatched blocks and trailing lines (Pending / To do / free text after a blank line) stay put. */
  SOAP.reorder = function (text, titles, match) {
    const ls = String(text || "").split("\n");
    const TAIL = /^(?:pending|to ?do|dispo(?:sition)?|hospital day|most\b|code status)/i;
    const found = [];
    for (let i = 0; i < ls.length; i++) {
      if (!HEAD.test(ls[i])) continue;
      let j = i + 1, end = i + 1;
      for (let gap = false; j < ls.length && !HEAD.test(ls[j]); j++) {
        const l = ls[j];
        if (!l.trim()) { gap = true; continue; }
        if (TAIL.test(l) || (gap && !/^(?:\s|[-•*]|[SOAP]\s*:)/.test(l))) break;
        gap = false; end = j + 1;
      }
      const hp = headParts(ls[i]);
      found.push({ from: i, to: end, name: hp ? SOAP.split(hp.title).name.toLowerCase() : "", at: -1 });
    }
    const names = (titles || []).map((t) => SOAP.split(t).name.toLowerCase());
    const taken = new Set();
    const claim = (test) => names.forEach((n, k) => { if (!n || taken.has(k)) return; const b = found.find((x) => x.at < 0 && x.name && test(x.name, n, k)); if (b) { b.at = k; taken.add(k); } });
    claim((h, n) => h === n);
    if (match) claim((h, n, k) => match(h, titles[k]));
    const slots = found.filter((b) => b.at >= 0);
    const sorted = slots.slice().sort((a, b) => a.at - b.at).map((b) => ls.slice(b.from, b.to));
    const out = ls.slice();
    for (let s = slots.length - 1; s >= 0; s--) out.splice(slots[s].from, slots[s].to - slots[s].from, ...sorted[s]);
    return out.join("\n");
  };
  /* drop empty S/O/A/P lines; a block whose SOAP lines are all empty (A may be the untouched default) loses them all */
  SOAP.prune = function (text) {
    const ls = String(text || "").split("\n").filter((l) => !PROMPT_RE.test(l)).map((l) => l.replace(STOP_RE, "")), kill = {}; const bl = blocks(ls);
    const firstH = bl.length ? bl[0].h : ls.length;
    for (let i = 0; i < firstH; i++) { const m = SLINE.exec(ls[i]); if (m && !m[3].trim()) kill[i] = 1; }
    bl.forEach((b) => { const hp = headParts(ls[b.h]) || { title: "" }, name = SOAP.split(hp.title).name, rows = [];
      for (let i = b.h + 1; i < b.to; i++) { const m = SLINE.exec(ls[i]); if (m) rows.push({ i, L: m[2], v: m[3] }); }
      rows.forEach((r) => { if (!r.v.trim()) kill[r.i] = 1; });
      const filled = rows.filter((r) => r.v.trim() && !(r.L === "A" && defaultA(r.v, name)));
      if (!filled.length) rows.forEach((r) => (kill[r.i] = 1)); });
    return ls.filter((l, i) => !kill[i]).join("\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]+$/gm, "");
  };
  SOAP.hasEmpty = (text) => SOAP.prune(text) !== String(text || "").replace(/\n{3,}/g, "\n\n").replace(/[ \t]+$/gm, "");
  root.SOAP = SOAP;
  if (typeof module !== "undefined" && module.exports) module.exports = SOAP;
})(typeof window !== "undefined" ? window : globalThis);
