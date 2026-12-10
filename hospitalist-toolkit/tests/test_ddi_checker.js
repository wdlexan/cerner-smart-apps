/* node tests/test_ddi_checker.js  (from hospitalist-toolkit/) - mock fetch with the real RxNav / OpenFDA response shapes; no network */
const D = require("../js/ddi-checker.js");
let fail = 0;
const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (c || !x ? "" : "  -> " + x)); };
ok("clean: linezolid 600 mg PO q12h", D.cleanName("linezolid 600 mg PO q12h") === "linezolid");
ok("clean: brand + dose", D.cleanName("Escitalopram (Cipralex) 10 mg tab daily") === "escitalopram");
ok("clean: tramadol PRN", D.cleanName("Tramadol 50 mg PO q6h PRN") === "tramadol");
ok("clean: salt dropped", D.cleanName("Sertraline hydrochloride 50mg") === "sertraline");
ok("clean: hyphen name", D.cleanName("piperacillin-tazobactam 4.5 g IV q8h") === "piperacillin-tazobactam");
ok("clean: methylene blue", D.cleanName("methylene blue 1 mg/kg IV") === "methylene blue");
ok("fda url shape", D.fdaUrl("escitalopram", "linezolid") === 'https://api.fda.gov/drug/label.json?search=openfda.generic_name:%22escitalopram%22+AND+drug_interactions:%22linezolid%22&limit=1');

const RXC = { linezolid: "190376", escitalopram: "321988", tramadol: "10689", metoprolol: "6918", vancomycin: "11124" };
const LABELS = { // generic -> label text mentioning others
  escitalopram: { drug_interactions: ["7 DRUG INTERACTIONS 7.1 Monoamine Oxidase Inhibitors Serotonin syndrome has been reported with linezolid, an antibacterial that is a reversible non-selective MAOI. Concomitant use is contraindicated. Other sentence about lithium."], boxed_warning: ["Increased mortality in elderly dementia patients."] },
  tramadol: { drug_interactions: ["Serotonin syndrome may occur when tramadol is used with escitalopram and other serotonergic drugs. Seizure risk is increased."] } };
function mk(opts) {
  opts = opts || {}; const calls = [];
  const f = async url => {
    calls.push(url);
    if (opts.offline) throw new TypeError("failed to fetch");
    const j = o => ({ ok: true, status: 200, json: async () => o });
    let m;
    if ((m = url.match(/rxcui\.json\?name=([^&]+)/))) { const n = decodeURIComponent(m[1]); return j({ idGroup: RXC[n] ? { rxnormId: [RXC[n]] } : {} }); }
    if (/approximateTerm/.test(url)) return j({ approximateGroup: { candidate: [] } });
    if ((m = url.match(/rxcui\/(\d+)\/properties/))) return j({ properties: { rxcui: m[1], name: Object.keys(RXC).find(k => RXC[k] === m[1]), tty: "IN" } });
    if ((m = url.match(/openfda\.generic_name:%22([^%]+)%22\+AND\+drug_interactions:%22([^%]+)%22/))) {
      if (opts.limit) return { ok: false, status: 429, json: async () => ({}) };
      const a = decodeURIComponent(m[1]), b = decodeURIComponent(m[2]), lab = LABELS[a];
      if (lab && JSON.stringify(lab).toLowerCase().includes(b)) return j({ results: [lab] });
      return { ok: false, status: 404, json: async () => ({ error: { code: "NOT_FOUND" } }) };
    }
    return { ok: false, status: 500, json: async () => ({}) };
  };
  f.calls = calls; return f;
}
(async () => {
  D._reset();
  let f = mk();
  const n = await D.normalize("linezolid 600 mg PO q12h", { fetch: f, assumeOnline: true });
  ok("normalize via RxNav", n.name === "linezolid" && n.rxcui === "190376" && n.source === "rxnav");
  const calls1 = f.calls.length; const n2 = await D.normalize("Linezolid 600 mg IV q12h", { fetch: f, assumeOnline: true });
  ok("rxcui cached (no new calls)", n2.source === "cache" && f.calls.length === calls1);

  D._reset(); f = mk();
  const names = ["linezolid 600 mg PO q12h", "escitalopram 10 mg PO daily", "tramadol 50 mg PO q6h PRN", "metoprolol 25 mg PO BID"];
  let r = await D.check(names, { fetch: f, assumeOnline: true });
  const keys = r.hits.map(h => D.pairKey(h.a, h.b));
  ok("finds linezolid+escitalopram (reverse-direction label hit)", keys.includes("escitalopram|linezolid"), JSON.stringify(keys));
  ok("finds escitalopram+tramadol", keys.includes("escitalopram|tramadol"));
  ok("status ok + message", r.status === "ok" && /FDA label interaction/.test(r.message), r.message);
  const h = r.hits.find(x => /linezolid/.test(x.a + x.b));
  ok("snippet names the other drug, trimmed, section-number stripped", /linezolid/i.test(h.snippet) && h.snippet.length <= 480 && !/^7\b/.test(h.sections[0].text) && !/lithium/.test(h.snippet), h.snippet);
  ok("boxed warning not included when it does not name the drug", !h.sections.some(s => s.section === "Boxed warning"));
  const nCalls = f.calls.length;
  r = await D.check(names, { fetch: f, assumeOnline: true });
  ok("repeat check is fully cached", f.calls.length === nCalls && r.cachedOnly && r.hits.length === 2, f.calls.length + " vs " + nCalls);
  ok("cache keyed by sorted pair", D.pairKey("tramadol", "Escitalopram".toLowerCase()) === "escitalopram|tramadol" && D.pairKey("linezolid", "a") === D.pairKey("a", "linezolid"));

  // offline with cache -> still shows hits; offline without cache -> clean message
  r = await D.check(names, { fetch: mk({ offline: true }), assumeOnline: true });
  ok("offline + cache still returns cached hits", r.hits.length === 2);
  D._reset();
  r = await D.check(names, { fetch: mk({ offline: true }), assumeOnline: true });
  ok("offline, nothing cached -> 'Offline — showing local rules only'", r.status === "offline" && r.message === "Offline — showing local rules only" && r.hits.length === 0, r.message);
  D._reset();
  r = await D.check(["vancomycin 1 g IV q12h", "metoprolol 25 mg"], { fetch: mk(), assumeOnline: true });
  ok("no hit -> 'No FDA label interaction found'", r.status === "none" && r.message === "No FDA label interaction found", r.message);
  D._reset();
  r = await D.check(names, { fetch: mk({ limit: true }), assumeOnline: true });
  ok("429 rate limit handled quietly", r.status === "limit" && /rate limit/i.test(r.message), r.message);
  D._reset();
  const f2 = mk(); r = await D.check(["linezolid", "escitalopram", "tramadol"], { fetch: f2, assumeOnline: true, maxPairs: 1 });
  ok("maxPairs caps lookups; priority pair first", r.pairs === 1 && r.skipped === 2 && r.hits.length === 1 && /linezolid/.test(r.hits[0].a + r.hits[0].b));
  D._reset();
  const f3 = mk(); await D.check(["metoprolol", "pantoprazole", "atorvastatin"], { fetch: f3, assumeOnline: true });
  ok("pairs with no high-risk drug are not looked up", !f3.calls.some(u => /api\.fda\.gov/.test(u)));
  // TTL
  D._reset(); const f4 = mk(); await D.check(["linezolid", "escitalopram"], { fetch: f4, assumeOnline: true });
  const c1 = f4.calls.length; await D.check(["linezolid", "escitalopram"], { fetch: f4, assumeOnline: true, now: Date.now() + D.TTL + 1000 });
  ok("30-day TTL expires cache", f4.calls.length > c1);

  // med list assembly: FHIR first, pasted fills gaps, inactive/stopped removed, dedupe
  const out = D.collectMedNames({ fhir: [{ resourceType: "MedicationRequest", status: "active", medicationCodeableConcept: { text: "Linezolid 600 mg tablet" } }, { resourceType: "MedicationStatement", status: "stopped", medicationCodeableConcept: { text: "Warfarin 5 mg" } }],
    pasted: [{ name: "escitalopram 10 mg" }, { name: "linezolid", dc: "Continue" }, { name: "tramadol", dc: "Stopped" }], abx: ["Vancomycin"] });
  ok("collectMedNames: FHIR first, merged, deduped, inactive dropped", JSON.stringify(out.map(D.cleanName)) === JSON.stringify(["linezolid tablet".replace(" tablet", ""), "escitalopram", "vancomycin"]) || out.length === 3 && out[0].startsWith("Linezolid") && !out.some(x => /warfarin|tramadol/i.test(x)), JSON.stringify(out));
  ok("shouldAuto for high-risk", D.shouldAuto(["linezolid 600 mg"]) && !D.shouldAuto(["pantoprazole", "atorvastatin"]));
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
