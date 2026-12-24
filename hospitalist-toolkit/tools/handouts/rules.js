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
  // Only web links and files in the repo's handouts/ folder.
  const safeUrl = (u) => /^https?:\/\//i.test(u || "") || (/^handouts\/[^\\:]+$/i.test(u || "") && !String(u).includes(".."));
  const resolve = (u, siteRoot) => (safeUrl(u) ? new URL(u, siteRoot).href : "");
  function copyText(h, siteRoot) {
    const link = resolve(h.url, siteRoot);
    return [h.title, String(h.summary_blurb || "").trim(), link ? "Full handout: " + link : ""].filter(Boolean).join("\n");
  }
  const api = { search, categories, safeUrl, resolve, copyText };
  root.HandoutRules = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
