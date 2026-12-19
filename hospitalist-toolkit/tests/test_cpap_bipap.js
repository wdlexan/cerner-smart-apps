// CPAP vs BiPAP: never mislabel. Run: node tests/test_cpap_bipap.js (from hospitalist-toolkit/)
const assert = require("assert"), fs = require("fs"), path = require("path");
const RW = require("../js/round-workflow.js"), W = require("../js/ward-o2.js"), CMG = require("../js/cmg-proxy.js");
const R = RW.RW || RW;
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const grab = (re) => { const m = html.match(re); if (!m) throw new Error("not found: " + re); return m[0]; };
const src = [grab(/const ABBR=[\s\S]*?\n(?=function abbr)/), grab(/function abbr\(t\)\{[^\n]*\n/), grab(/function headOnly\(t\)\{[^\n]*\n/),
  grab(/const PMHX_STOP=[\s\S]*?\/\* ---- end PMHx tab ---- \*\//).replace(/VIEWS\.pmhx=function[\s\S]*?\n(?=function pmhxEdit)/, "")].join("\n");
const trunc = (t, n) => String(t || "").slice(0, n);
const api = new Function("trunc", "toast", "S", "curP", "save", "renderMain", "window", "document", "esc", src + "\nreturn {pmhxFromNote,pmhxFromAdmission,pmhxSet,pmhxList};")(trunc, () => {}, { tab: "", view: "" }, () => null, () => {}, () => {}, { parent: null }, {}, (x) => x);

const pmhx = (line) => api.pmhxFromNote("PMHx\n" + line + "\n\nMedications\nramipril 5 mg daily");
const device = (text) => { const d = R.o2Detail(text); return d ? W.format(Object.assign(W.blank(), d)) : ""; };
const badge = (text) => { const d = R.o2Detail(text); return d ? W.badge(Object.assign(W.blank(), d)) : ""; };

// PMHx
assert.deepStrictEqual(pmhx("OSA on CPAP"), ["OSA on CPAP"]);
assert(!/BiPAP/i.test(pmhx("OSA on CPAP").join()));
const nc = pmhx("Severe OSA, noncompliant with CPAP");
assert.deepStrictEqual(nc, ["Severe OSA (noncompliant with CPAP)"]); assert(!/on CPAP|BiPAP/i.test(nc.join()));
assert.deepStrictEqual(pmhx("OSA, non-compliant with CPAP, HTN"), ["OSA (noncompliant with CPAP)", "HTN"]);
assert.deepStrictEqual(pmhx("COPD on BiPAP"), ["COPD on BiPAP"]);
// O2 parser + RT tab / IV-O2 column label
assert.strictEqual(R.o2Detail("OSA on CPAP").bdev, "cpap"); assert.strictEqual(R.o2Detail("COPD on BiPAP").bdev, "bipap");
assert(/^CPAP\b/.test(device("OSA on CPAP")) && !/BiPAP/i.test(device("OSA on CPAP")), device("OSA on CPAP"));
assert.strictEqual(badge("OSA on CPAP"), "CPAP"); assert.strictEqual(badge("COPD on BiPAP"), "BiPAP"); assert(/^BiPAP\b/.test(device("COPD on BiPAP")));
assert.strictEqual(badge("on continuous positive airway pressure 8 cm H2O"), "CPAP");
assert.strictEqual(badge("on bilevel 14/6"), "BiPAP"); assert.strictEqual(badge("on BPAP IPAP 14 EPAP 6"), "BiPAP");
assert(/^CPAP 8 cm H2O/.test(device("on CPAP 8 cm H2O at night")));
// noncompliant / not using / refuses: no current device at all (so nothing can say "on CPAP" or BiPAP)
["Severe OSA, noncompliant with CPAP", "OSA, non-compliant with CPAP", "OSA, not using CPAP", "OSA, refuses CPAP", "OSA with no CPAP at home"].forEach((t) => {
  assert.strictEqual(R.o2Detail(t), null, t); assert.strictEqual(R.osaCpap(t), "OSA (noncompliant with CPAP)", t); });
assert.strictEqual(R.osaCpap("OSA on CPAP"), "OSA on CPAP"); assert.strictEqual(R.osaCpap("COPD on BiPAP"), "");
assert.strictEqual(R.osaCpap("OSA nightly CPAP 10 cm"), "OSA on CPAP");
assert.strictEqual(R.pap("CPAP"), "cpap"); assert.strictEqual(R.pap("Continuous Positive Airway Pressure"), "cpap");
["BiPAP", "bpap", "bilevel", "bi-level"].forEach((w) => assert.strictEqual(R.pap(w), "bipap", w));
// stored state without bdev still behaves as before; two different pressures are BiPAP even if the source said CPAP
assert.strictEqual(W.badge(Object.assign(W.blank(), { mode: "bipap", ipap: "14", epap: "6" })), "BiPAP");
assert.strictEqual(W.badge(Object.assign(W.blank(), { mode: "bipap", bdev: "cpap", ipap: "14", epap: "6" })), "BiPAP");
// CMG+ "BiPAP / NIV" intervention is not triggered by plain CPAP for OSA
assert(!CMG.estimate({ admission: { raw: "PMHx: severe OSA on CPAP", problems: [], summary: "" }, notes: [], labs: [], basics: {} }).interventions.some((x) => /BiPAP/i.test(JSON.stringify(x))));
console.log("ok  CPAP / BiPAP never swapped; noncompliance kept");
