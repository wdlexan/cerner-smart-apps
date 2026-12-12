// 24h Decline Watchlist: rules storage + matching. Run: node tests/test_decline_watch.js
const assert = require("assert"), fs = require("fs"), path = require("path");
const store = {}; globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
const R = require("../js/decline-rules.js"), D = require("../js/decline-watch.js");
assert.strictEqual(R.DEFAULT_DECLINE_RULES.length, 19); assert.strictEqual(R.getDeclineRules().length, 19);
assert.deepStrictEqual(R.DEFAULT_DECLINE_RULES.map((r) => r.severity), ["high", "high", "high", "high", "watch", "watch", "watch"].concat(["high", "high", "high", "high", "high", "high", "watch", "high"], ["high", "high", "high", "watch"]));
const t = (n, rules) => D.evaluate(rules || R.DEFAULT_DECLINE_RULES, { text: n }).map((x) => x.rule.id);
// thresholds from text
assert.deepStrictEqual(t("BP 94/58"), ["hemodynamics"]); assert(t("SBP: 92").includes("hemodynamics")); assert(!t("BP 114/68").includes("hemodynamics"));
assert(t("MAP 61").includes("hemodynamics") && t("Lactate 2.8").includes("hemodynamics") && !t("Lactate 2.0").includes("hemodynamics"));
assert(t("RR 26").includes("resp-fatigue") && t("SpO2 89%").includes("resp-fatigue") && t("pCO2 58").includes("resp-fatigue") && !t("SpO2 93%").length);
assert(t("Na 119").includes("hyponatremia") && !t("Na 130").length && t("Hb 72").includes("gi-bleed") && t("Cr 245").includes("cardiorenal") && t("HR 122").includes("sepsis"));
// keywords: whole word, case-insensitive, negation
assert(t("Presented with MELENA").includes("gi-bleed") && !t("no melena, denies hematemesis").length && !t("Hypervasopressorx").length && t("on levophed").includes("hemodynamics"));
assert(t("has BiPAP at night").includes("resp-fatigue") && !t("shocking news").includes("hemodynamics"));
// chart values win over the note
assert.strictEqual(D.evaluate(R.DEFAULT_DECLINE_RULES, { text: "Na 119", structured: { Na: 131 } }).length, 0);
assert.strictEqual(D.evaluate(R.DEFAULT_DECLINE_RULES, { text: "", structured: { Na: 120 } }).length, 1);
assert.deepStrictEqual(D.valuesFromObs([{ code: { coding: [{ code: "2951-2" }] }, valueQuantity: { value: 121 }, effectiveDateTime: new Date().toISOString() }]), { Na: 121 });
assert.deepStrictEqual(D.valuesFromLabs([{ name: "Hemoglobin", value: "7.2", unit: "g/dL", date: new Date().toISOString().slice(0, 10) }]), { Hb: 72 });
// operators + disabled + invalid
assert.deepStrictEqual(D.parseThreshold("RR >= 22"), { v: "RR", op: ">=", n: 22, raw: "RR >= 22" }); assert.strictEqual(D.parseThreshold("nonsense < 3"), null);
assert.strictEqual(D.evaluate([{ id: "x", title: "x", enabled: false, severity: "high", keywords: ["melena"], thresholds: [] }], { text: "melena" }).length, 0);
// storage round-trip, custom rule, import / export, reset
const custom = R.sanitizeRule({ title: "Custom", keywords: "foo, bar", thresholds: "K > 6.0", severity: "watch" });
assert.deepStrictEqual(custom.keywords, ["foo", "bar"]); assert(R.saveDeclineRules(R.getDeclineRules().concat(custom)).ok); assert.strictEqual(R.getDeclineRules().length, 20);
assert(t("K 6.4", R.getDeclineRules()).includes(custom.id));
const exp = R.exportJson(R.getDeclineRules()); assert.strictEqual(R.parseImport(exp).rules.length, 20); assert(!R.parseImport("nope").ok && !R.parseImport('{"a":1}').ok);
assert.strictEqual(R.resetDeclineRules().length, 19); assert.strictEqual(R.getDeclineRules().length, 19);
assert(/^24h watch-outs/.test(D.ifThenText(D.evaluate(R.DEFAULT_DECLINE_RULES, { text: "melena" }))));
// CIHI Harm Prevention
const ev = (ctx, rules) => D.evaluate(rules || R.DEFAULT_DECLINE_RULES, ctx).map((x) => x.rule.id);
assert(R.DEFAULT_DECLINE_RULES.filter((r) => r.category === "cihi_harm").length === 4);
assert(ev({ text: "Na 118 -> 126 overnight" }).includes("cihi-electrolyte") && !ev({ text: "Na 118 -> 122" }).includes("cihi-electrolyte"));
assert(ev({ text: "Na 135", deltas: { Na: -7 } }).includes("cihi-electrolyte"));
assert(ev({ text: "on lasix. K 3.1" }).includes("cihi-electrolyte") && !ev({ text: "K 3.1" }).includes("cihi-electrolyte"));
assert(ev({ text: "on NS. Mg 0.6" }).includes("cihi-electrolyte") && !ev({ text: "Mg 0.6, ns" }).includes("cihi-electrolyte"));
assert(ev({ text: "furosemide 40 mg 2 tabs" }).length === 0 && ev({ text: "HCTZ", deltas: { Cr: 30 } }).includes("cihi-electrolyte"));
assert(ev({ text: "glucose 4.0" }).includes("cihi-hypoglycemia") && ev({ text: "NPO, on gliclazide" }).includes("cihi-hypoglycemia") && !ev({ text: "NPO" }).length);
assert(ev({ text: "poor PO", meds: "insulin glargine" }).includes("cihi-hypoglycemia"));
assert(ev({ text: "apixaban. Plt 90" }).includes("cihi-anticoag") && !ev({ text: "Plt 90" }).includes("cihi-anticoag") && ev({ text: "warfarin", structured: { INR: 4 } }).includes("cihi-anticoag"));
assert(ev({ text: "warfarin", deltas: { Hb: -20 } }).includes("cihi-anticoag") && !ev({ text: "warfarin", deltas: { Hb: -19 } }).includes("cihi-anticoag"));
assert(ev({ text: "82 yo on zopiclone" }).includes("cihi-sedative") && ev({ text: "delirium. quetiapine" }).includes("cihi-sedative") && !ev({ text: "no delirium. quetiapine" }).includes("cihi-sedative") && !ev({ text: "60 yo lorazepam" }).includes("cihi-sedative"));
assert(/\[CIHI Harm\]/.test(D.ifThenText(D.evaluate(R.DEFAULT_DECLINE_RULES, { text: "NPO on glyburide" }))));
// user overrides in localStorage win; saved lists from before CIHI existed get the new built-ins added
R.saveDeclineRules(R.DEFAULT_DECLINE_RULES.slice(0, 7)); assert.strictEqual(R.getDeclineRules().length, 19);
const mod = R.getDeclineRules().map((r) => r.id === "cihi-anticoag" ? Object.assign({}, r, { gatedThresholds: ["Plt < 150"] }) : r); R.saveDeclineRules(mod);
assert(ev({ text: "apixaban. Plt 120" }, R.getDeclineRules()).includes("cihi-anticoag") && R.getDeclineRules().find((r) => r.id === "cihi-anticoag").category === "cihi_harm");
R.resetDeclineRules();
// wiring
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
assert(/js\/decline-rules\.js/.test(html) && /js\/decline-watch\.js/.test(html) && !/DW\.html\(p\)/.test(html) && /DW\.popData\(p\)/.test(html))   // the Watch-Out stack is drawn only in the Warnings window;
console.log("ok  decline watch");
