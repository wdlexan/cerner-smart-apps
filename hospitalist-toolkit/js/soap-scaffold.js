/* Problem-based SOAP scaffolding for the Daily note (classic script, no DOM: window.SOAP + module.exports).
   "# <Problem>:" headings get indented S: / O: / A: / P: sub-lines; empty ones are pruned again when the note is saved, copied or exported. */
(function (root) {
  "use strict";
  const SOAP = {};
  const HEAD = /^\s*#\s*(.*)$/, SLINE = /^(\s*)([SOAP])\s*:(.*)$/;
  const IND = "  ";
  /* "Severe hypotonic hyponatremia (Na 119)" -> { name, detail: "Na 119" }; "(POA)" / "(Post-Admit)" tags are dropped */
  SOAP.split = function (title) {
    let t = String(title || "").replace(/\s+/g, " ").trim().replace(/:\s*$/, ""); const det = [];
    t = t.replace(/\s*\(([^()]*)\)/g, (m, g) => { if (/^\s*(?:POA|post[- ]?admit)\s*$/i.test(g)) return ""; det.push(g.trim()); return ""; }).replace(/\s+/g, " ").trim();
    return { name: t, detail: det.filter(Boolean).join("; ") };
  };
  /* heading text before the first colon that is not inside parentheses */
  function headParts(line) {
    const m = HEAD.exec(line); if (!m) return null; const s = m[1]; let d = 0, cut = -1;
    for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === "(") d++; else if (c === ")") d = Math.max(0, d - 1); else if (c === ":" && !d) { cut = i; break; } }
    return { title: (cut < 0 ? s : s.slice(0, cut)).trim(), rest: cut < 0 ? "" : s.slice(cut + 1) };
  }
  SOAP.lines = function (title, o) {
    const sp = SOAP.split(title); o = o || {};
    return [IND + "S: ", IND + "O: " + sp.detail, IND + "A: " + sp.name + (sp.name ? " (" + (o.poa === false ? "Post-Admit" : "POA") + ")" : ""), IND + "P: "].join("\n");
  };
  const defaultA = (val, name) => { const m = /^(.*?)\s*\((?:POA|post[- ]?admit)\)\s*$/i.exec(val.trim()); if (!m) return false; const n = m[1].trim().toLowerCase(); return !n || n === String(name || "").toLowerCase(); };
  /* blocks: [{h: headingIndex, from, to}] (to exclusive = next heading) */
  function blocks(ls) { const hs = []; ls.forEach((l, i) => { if (HEAD.test(l)) hs.push(i); }); return hs.map((h, k) => ({ h, to: k + 1 < hs.length ? hs[k + 1] : ls.length })); }
  /* add the S/O/A/P lines that are missing under each "# heading"; filled text is never changed */
  SOAP.ensure = function (text, only) {
    const ls = String(text || "").split("\n"); const bl = blocks(ls); let out = ls.slice();
    for (let k = bl.length - 1; k >= 0; k--) {
      const b = bl[k], hp = headParts(ls[b.h]); if (!hp || !hp.title) continue; if (only && !only(hp.title)) continue;
      const sp = SOAP.split(hp.title), want = { S: IND + "S: ", O: IND + "O: " + sp.detail, A: IND + "A: " + sp.name + (sp.name ? " (POA)" : ""), P: IND + "P: " };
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
  /* drop empty S/O/A/P lines; a block whose SOAP lines are all empty (A may be the untouched default) loses them all */
  SOAP.prune = function (text) {
    const ls = String(text || "").split("\n"), kill = {}; const bl = blocks(ls);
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
