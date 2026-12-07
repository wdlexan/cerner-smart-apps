/* Blood Culture Stewardship rules (js/bcx-stewardship.js). Run from hospitalist-toolkit/: node tests/test_bcx_stewardship.js */
const assert = require("assert");
const B = require("../js/bcx-stewardship.js");
let n = 0;
const ev = (text, chart, rec) => B.evaluateBloodCultureStewardship(B.parse(text, chart, rec));
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const ids = r => r.rules.map(x => x.id);

const STROKE = "78F admitted with acute ischemic stroke, left MCA, NIHSS 8. PMH: HTN, AF, DM2. Vitals: T 37.1, HR 88, BP 156/84, RR 16, SpO2 96% RA. No fever, no murmur. No infection. WBC 9.1. Plan: CT angio, permissive HTN, swallow screen.";
t("1a. afebrile acute ischemic stroke -> NONE (stroke restraint)", () => { assert.strictEqual(ev(STROKE).tier, "NONE"); });
t("1b. stroke + prosthetic valve but afebrile, no murmur -> not RECOMMENDED", () => {
  const r = ev(STROKE.replace("PMH:", "PMH: mechanical aortic valve (prosthetic valve),")); assert.notStrictEqual(r.tier, "RECOMMENDED"); });
t("1c. post-stroke isolated fever, no sepsis -> LOW_YIELD with stewardship note", () => {
  const r = ev(STROKE.replace("T 37.1", "T 38.4").replace("No fever, ", "")); assert.strictEqual(r.tier, "LOW_YIELD"); assert.match(r.label, /Post-Stroke/); assert.strictEqual(r.note, B.LOW_NOTE); assert.strictEqual(r.severity, "info"); });
t("1d. post-stroke mild leukocytosis only -> LOW_YIELD", () => { assert.strictEqual(ev(STROKE.replace("WBC 9.1", "WBC 13.4")).tier, "LOW_YIELD"); });

const FN = "58F metastatic breast cancer on chemotherapy, presents with rigors and chills. T 38.9, HR 118, BP 92/58, RR 22. ANC 0.2, WBC 0.8. Febrile neutropenia, possible sepsis. Has a chest port.";
t("2. febrile neutropenia / sepsis -> RECOMMENDED with pre-antibiotic 2-set checklist", () => {
  const r = ev(FN); assert.strictEqual(r.tier, "RECOMMENDED"); assert.ok(ids(r).includes("neutropenia") && ids(r).includes("sepsis"));
  assert.deepStrictEqual(r.checklist, [B.CHECK1]); assert.match(r.checklist[0], /BEFORE first antibiotic dose/); assert.strictEqual(r.severity, "red"); assert.ok(r.triggers.some(x => /ANC 0.2/.test(x))); });
t("2b. neutropenia via ANC < 1.0 alone with Temp >= 38.0", () => { assert.ok(ids(ev("Lymphoma pt, T 38.1, ANC 0.8, feels well.")).includes("neutropenia")); });

const IE = "71M embolic stroke, right MCA. PMH: mechanical aortic valve (prosthetic valve). T 38.6, HR 96, BP 128/70, RR 18. New murmur on exam. WBC 11.";
t("3. stroke + prosthetic valve + fever -> RECOMMENDED with 3-set endocarditis prompt", () => {
  const r = ev(IE); assert.strictEqual(r.tier, "RECOMMENDED"); assert.ok(ids(r).includes("endo")); assert.strictEqual(r.label, "BCx Recommended: Endocarditis / Stroke Risk");
  assert.ok(r.checklist.includes("Recommend 3 sets from separate sites if endocarditis suspected")); assert.strictEqual(r.checklist[0], B.CHECK1); });
t("3b. Osler / Janeway alone fires endocarditis rule", () => { assert.ok(ids(ev("Stroke. Janeway lesions on palms.")).includes("endo")); });
t("3c. ICD-10 code is not an ICD device", () => { assert.ok(!ids(ev("Fever 38.5. ICD-10 I63.9 stroke.")).includes("endo")); assert.ok(ids(ev("Fever 38.5, has ICD in situ.")).includes("endo")); });

t("4. high-risk syndromes", () => {
  assert.strictEqual(ev("Dx: ascending cholangitis, RUQ pain.").tier, "RECOMMENDED");
  assert.strictEqual(ev("Pyelonephritis, afebrile, HR 80, BP 130/80.").tier, "RECOMMENDED");
  assert.strictEqual(ev("Line infection suspected, PICC site erythema.").tier, "RECOMMENDED");
  assert.notStrictEqual(ev("Line infection of the wound.").tier, "RECOMMENDED");
  assert.strictEqual(ev("History of osteomyelitis 2015, now resolved.").tier, "NONE"); });
t("5. clearance follow-up needs blood context, ignores MRSA screens", () => {
  const r = ev("MSSA bacteremia, on cefazolin."); assert.ok(ids(r).includes("clearance")); assert.ok(r.checklist.some(c => /48\u201372 h/.test(c)));
  assert.strictEqual(ev("MRSA screen positive on nares swab.").tier, "NONE"); assert.ok(ids(ev("Candidemia on micafungin.")).includes("clearance")); });
t("6. sepsis thresholds and negation", () => {
  assert.strictEqual(ev("Sepsis suspected. BP 82/40.").severity, "red");
  assert.strictEqual(ev("Possible infection, T 36.8, HR 80, BP 130/80, RR 16, WBC 8.").tier, "NONE");
  assert.strictEqual(ev("Denies fever, denies rigors, no chills. T 37.0 HR 70.").tier, "NONE");
  assert.ok(ids(ev("Infection, WBC 14.2")).includes("sepsis")); });
t("7. uncomplicated localized infection, stable -> LOW_YIELD; unstable -> not", () => {
  const r = ev("RLE cellulitis. T 37.4, HR 78, BP 128/76, RR 16. WBC 9."); assert.strictEqual(r.tier, "LOW_YIELD"); assert.match(r.label, /Uncomplicated/);
  assert.notStrictEqual(ev("Cellulitis, T 37.4, HR 112, BP 98/60.").tier, "LOW_YIELD");
  assert.notStrictEqual(ev("Cellulitis on chemotherapy. T 37.4, HR 78, BP 128/76.").tier, "LOW_YIELD");
  assert.strictEqual(ev("Cellulitis, no vitals recorded.").tier, "NONE"); });
t("8. FHIR chart values win over the pasted note, note is the fallback", () => {
  const obs = [{ code: { coding: [{ code: "8310-5" }] }, valueQuantity: { value: 39.1 }, effectiveDateTime: new Date().toISOString() }, { code: { coding: [{ code: "751-8" }] }, valueQuantity: { value: 0.3 }, effectiveDateTime: new Date().toISOString() }];
  const c = B.fromObs(obs); assert.strictEqual(c.tmax, 39.1); assert.strictEqual(c.anc, 0.3);
  assert.ok(ids(ev("Lymphoma on chemo. T 36.8", c)).includes("neutropenia")); assert.strictEqual(B.parse("T 38.0", { tmax: 36.5 }).tmax, 36.5); assert.strictEqual(B.parse("T 38.0").tmax, 38); });
t("9. Tier 1 wins over Tier 2", () => { assert.strictEqual(ev("Post-op day 2 fever T 39.0, HR 120, sepsis suspected.").tier, "RECOMMENDED"); });
console.log(n + " groups passed");
