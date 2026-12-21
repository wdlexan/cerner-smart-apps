/* SLP (Speech-Language Pathology) note summarizer for the Rounding notebook (no DOM).
   Loaded by tools/round/index.html as <script src="../../js/slp-summary.js">; sets window.SLP and, under Node, module.exports.
   State lives on the patient as p.slp = { note, summary:[{key,label,items[]}], updated } (saved in localStorage 'rounding-notebook-v1' and the JSON export).
   Keyword rules only: unverified decision support, check the SLP note itself. A category with no matching text is left out. */
(function (root) {
  "use strict";
  const SLP = {};
  SLP.CATS = [
    { key: "diet", label: "Diet & Liquids", re: /\b(?:diet|regular|soft|minced|moist|pur[eé]e[ds]?|texture[sd]?|IDDSI|level\s*[0-7]|NPO|nil by mouth|thin|thicken(?:ed|er)?|nectar|honey|(?:mildly|moderately|extremely|slightly) thick|liquids?|fluids?|tube feed(?:s|ing)?|enteral)\b/i },
    { key: "swallow", label: "Swallowing / Aspiration Risk", re: /\b(?:dysphagia|aspirat\w*|cough(?:ing|ed)?|wet voice|wet vocal|gurgly|throat clear\w*|silent|penetrat\w*|delayed (?:swallow|pharyngeal)|swallow\w*|oral phase|pharyngeal|bedside|choking|residue|pocketing|desaturat\w*|bolus|trials?)\b/i },
    { key: "precautions", label: "Precautions & Positioning", re: /\b(?:upright|90\s*(?:°|degrees?)|sit(?:ting)? up|small (?:bites?|sips?)|sips?|bites?|alternat\w*|supervis\w*|1[:\-]1|set[- ]?up|chin[- ]tuck|slow(?:ly)? rate|oral care|position\w*|precautions?|straw|dentures?|HOB|head of bed|feeding assist\w*|assist(?:ance)? (?:with|for) (?:meals?|feeding))\b/i },
    { key: "meds", label: "Medications Route", re: /\b(?:pills?|tablets?|capsules?|crush\w*|meds?|medications?)\b/i },
    { key: "pending", label: "Pending / Follow-Up", re: /\b(?:VFSS|MBS|FEES|barium|videofluoro\w*|modified barium|re-?assess\w*|re-?evaluat\w*|re-?trial|repeat|follow(?:ing)?[- ]?up|f\/u|SLP to (?:follow|see|continue)|will (?:follow|see|trial|re-?assess)|upgrade|advance diet|downgrade|discharge (?:diet|recs?|recommendations?)|pending|outpatient SLP)\b/i },
    { key: "comm", label: "Communication / Cognition", re: /\b(?:aphasi\w*|dysarthri\w*|apraxi\w*|dysphoni\w*|communicat\w*|cognit\w*|expressive|receptive|word[- ]finding|speech|language|voice|hearing|AAC|picture board|follows? (?:simple )?commands?|orient\w*|MoCA|SLUMS|cueing|cues?|strateg\w*)\b/i }
  ];
  const MAXN = 4, MAXLEN = 170;
  function clauses(text) {
    return String(text || "").replace(/\r/g, "").split(/\n+|(?<=[.!?])\s+|;\s+|\s+[•·]\s+/).map(function (s) { return s.replace(/^[\s\-*•·\d.)]+/, "").replace(/\s+/g, " ").trim(); }).filter(function (s) { return s.length > 2; });
  }
  function clip(s) {
    s = s.replace(/[.\s]+$/, "");
    return s.length > MAXLEN ? s.slice(0, MAXLEN - 1).replace(/\s+\S*$/, "") + "…" : s;
  }
  /* summary: [{key,label,items[]}] in CATS order, only categories that matched */
  SLP.summarize = function (text) {
    const cl = clauses(text), out = [];
    SLP.CATS.forEach(function (c) {
      const seen = {}, items = [];
      cl.forEach(function (s) {
        if (items.length >= MAXN || !c.re.test(s)) return;
        const k = s.toLowerCase();
        if (seen[k]) return;
        seen[k] = 1; items.push(clip(s));
      });
      if (items.length) out.push({ key: c.key, label: c.label, items: items });
    });
    return out;
  };
  SLP.state = function (p) { if (!p.slp || typeof p.slp !== "object") p.slp = { note: "", summary: [], updated: "" }; return p.slp; };
  SLP.apply = function (p, today) { const f = SLP.state(p); f.summary = SLP.summarize(f.note); f.updated = today || ""; return f.summary; };
  SLP.toText = function (summary) {
    return (summary || []).map(function (c) { return c.label + ": " + c.items.join("; "); }).join("\n");
  };
  if (typeof module !== "undefined" && module.exports) module.exports = SLP;
  root.SLP = SLP;
})(typeof window !== "undefined" ? window : globalThis);
