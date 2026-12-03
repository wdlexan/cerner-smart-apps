/* Canadian COPD medication directory (class, brand, generic, device, BC PharmaCare status). Data only, classic script: window.CopdMeds + module.exports.
   Coverage as supplied by the user (BC Regular Benefit vs Special Authority, Form 5362); verify against the current PharmaCare formulary. Unverified decision support. */
(function (root) {
  const RB = "Regular Benefit", SA = "Special Authority";
  const CLASSES = [
    { key: "saba", name: "SABA (relievers)", note: "", meds: [
      { brand: "Ventolin", generic: "salbutamol", device: "MDI / Diskus", cov: RB }, { brand: "Airomir", generic: "salbutamol", device: "MDI", cov: RB },
      { brand: "Teva-Salbutamol", generic: "salbutamol", device: "MDI", cov: RB }, { brand: "Bricanyl", generic: "terbutaline", device: "Turbuhaler", cov: RB }] },
    { key: "sama", name: "SAMA / SABA + SAMA", note: "", meds: [
      { brand: "Atrovent HFA", generic: "ipratropium", device: "MDI", cov: RB }, { brand: "Combivent", generic: "ipratropium + salbutamol", device: "Respimat", cov: RB }] },
    { key: "laba", name: "LABA", note: "", meds: [
      { brand: "Serevent", generic: "salmeterol", device: "Diskus", cov: SA }, { brand: "Onbrez", generic: "indacaterol", device: "Breezhaler", cov: SA },
      { brand: "Oxeze", generic: "formoterol", device: "Turbuhaler", cov: SA }, { brand: "Striverdi", generic: "olodaterol", device: "Respimat", cov: SA }] },
    { key: "lama", name: "LAMA", note: "", meds: [
      { brand: "Spiriva", generic: "tiotropium", device: "HandiHaler / Respimat", cov: RB }, { brand: "Incruse", generic: "umeclidinium", device: "Ellipta", cov: RB },
      { brand: "Seebri", generic: "glycopyrronium", device: "Breezhaler", cov: SA }, { brand: "Tudorza", generic: "aclidinium", device: "Genuair", cov: SA }] },
    { key: "lamalaba", name: "LAMA / LABA", note: "All require BC PharmaCare Special Authority (Form 5362).", meds: [
      { brand: "Anoro", generic: "umeclidinium + vilanterol", device: "Ellipta", cov: SA }, { brand: "Inspiolto", generic: "tiotropium + olodaterol", device: "Respimat", cov: SA },
      { brand: "Ultibro", generic: "glycopyrronium + indacaterol", device: "Breezhaler", cov: SA }, { brand: "Duaklir", generic: "aclidinium + formoterol", device: "Genuair", cov: SA }] },
    { key: "triple", name: "ICS / LAMA / LABA (triple therapy)", note: "Require BC PharmaCare Special Authority (Form 5362).", meds: [
      { brand: "Trelegy", generic: "fluticasone furoate + umeclidinium + vilanterol", device: "Ellipta", cov: SA }, { brand: "Breztri", generic: "budesonide + glycopyrronium + formoterol", device: "Aerosphere MDI", cov: SA }] },
    { key: "icslaba", name: "ICS / LABA", note: "Only if concomitant asthma; avoid in COPD without a LAMA.", meds: [
      { brand: "Symbicort", generic: "budesonide + formoterol", device: "Turbuhaler", cov: "" }, { brand: "Advair", generic: "fluticasone + salmeterol", device: "Diskus / HFA", cov: "" },
      { brand: "Breo", generic: "fluticasone furoate + vilanterol", device: "Ellipta", cov: "" }] },
    { key: "addon", name: "Oral / biologic add-ons (refractory, Group E)", note: "", meds: [
      { brand: "Daxas", generic: "roflumilast", device: "500 mcg PO daily", cov: "" }, { brand: "Azithromycin", generic: "azithromycin", device: "250 mg PO daily or 500 mg 3x/week", cov: "" },
      { brand: "Dupixent / Nucala", generic: "dupilumab / mepolizumab", device: "SC biologic, if eosinophils ≥ 300 cells/µL", cov: "" }] }];
  const LINKS = [
    { label: "Canadian Inhaler Visual Chart (PDF)", url: "https://hcp.lunghealth.ca/wp-content/uploads/2025/03/2025-PRINT-Respiratory-Medications-References-Booklet-031425.pdf" },
    { label: "COPD Inhalers Quick Sheet (PDF)", url: "https://www.lungsask.ca/document/copd-inhaled-medications.pdf" },
    { label: "BC PharmaCare SA Criteria & Form 5362 (PDF)", url: "https://www2.gov.bc.ca/assets/gov/health/forms/5362fil.pdf" }];
  /* class keys to highlight for a GOLD 2026 group: i = {group, eos, exacOnTriple} */
  function recommended(i) {
    i = i || {}; const g = i.group, out = [];
    if (!g) return out;
    out.push("saba");
    if (g === "A") out.push("lama", "laba");
    else { out.push("lamalaba"); if (g === "E" && i.eos != null && i.eos >= 300) out.push("triple"); if (g === "E" && i.exacOnTriple) out.push("addon"); }
    return out;
  }
  const api = { CLASSES, LINKS, recommended };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.CopdMeds = api;
})(typeof window !== "undefined" ? window : globalThis);
