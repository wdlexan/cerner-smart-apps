/* Patient handouts: search, sort and copy text (no DOM). Data: /data/patient_handouts.json. */
(function (root) {
  const norm = (x) => String(x == null ? "" : x).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  // Every typed word must start a word of the title, tags, category or source ("jard" finds Jardiance; "ace" does not match "place").
  function search(list, query, category) {
    const words = norm(query).split(" ").filter(Boolean);
    return (list || []).filter((h) => {
      if (category && h.category !== category) return false;
      const hay = " " + norm([h.title, h.category, h.source].concat(h.tags || []).join(" "));
      return words.every((w) => hay.includes(" " + w));
    });
  }
  const categories = (list) => Array.from(new Set((list || []).map((h) => h.category))).sort();
  const DEFAULT_CATEGORIES = ["Medications", "Sick-Day / Discharge", "Heart Failure", "Respiratory / COPD", "Renal / AKI", "Anticoagulation / DOAC", "Delirium / Seniors", "Infectious Disease"];
  // Trim and collapse spaces; a name that differs only in capitals takes the spelling already known.
  function cleanCategory(name, known) {
    const c = String(name == null ? "" : name).replace(/\s+/g, " ").trim();
    return (known || DEFAULT_CATEGORIES).find((k) => k.toLowerCase() === c.toLowerCase()) || c;
  }
  // Defaults (in their order), then every other category used by a handout.
  function allCategories(list) {
    const out = DEFAULT_CATEGORIES.slice();
    (list || []).forEach((h) => { const c = cleanCategory(h.category, out); if (c && !out.includes(c)) out.push(c); });
    return out.slice(0, DEFAULT_CATEGORIES.length).concat(out.slice(DEFAULT_CATEGORIES.length).sort());
  }
  // Only web links and files in the repo's handouts/ folder.
  const safeUrl = (u) => /^https?:\/\//i.test(u || "") || (/^handouts\/[^\\:]+$/i.test(u || "") && !String(u).includes(".."));
  const resolve = (u, siteRoot) => (safeUrl(u) ? new URL(u, siteRoot).href : "");
  function copyText(h, siteRoot) {
    const link = resolve(h.url, siteRoot);
    return [h.title, String(h.summary_blurb || "").trim(), link ? "Full handout: " + link : ""].filter(Boolean).join("\n");
  }
  /* ---- entries added in this browser ({..., file?: Blob}) ---- */
  const fileName = (name, taken) => {
    const base = String(name || "").replace(/\.pdf$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "handout";
    let out = base + ".pdf", n = 2;
    while ((taken || []).includes(out)) out = base + "-" + n++ + ".pdf";
    return out;
  };
  const FIELDS = ["id", "title", "category", "tags", "source", "url", "summary_blurb", "last_verified"];
  /* Repo entries plus added ones in the data/patient_handouts.json schema. An uploaded PDF gets the path it must be copied to. */
  function exportList(repo, added) {
    const taken = (repo || []).map((h) => String(h.url).replace(/^handouts\//, "")), files = [];
    const ids = new Set((repo || []).map((h) => h.id));
    const mine = (added || []).filter((h) => !ids.has(h.id)).map((h) => {
      const o = {}; FIELDS.forEach((k) => (o[k] = h[k] === undefined ? (k === "tags" ? [] : "") : h[k]));
      if (h.file) { const n = fileName(h.fileName || h.title, taken); taken.push(n); o.url = "handouts/" + n; files.push({ id: h.id, name: n }); }
      return o;
    });
    return { list: (repo || []).concat(mine), files };
  }
  const api = { search, categories, DEFAULT_CATEGORIES, cleanCategory, allCategories, safeUrl, resolve, copyText, fileName, exportList };
  root.HandoutRules = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
