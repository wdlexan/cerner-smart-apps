// Diagnostic Time-Out logic (js/diagnostic-timeout.js). Run from hospitalist-toolkit/: node tests/test_diagnostic_timeout.js
const assert = require("assert"), D = require("../js/diagnostic-timeout.js");
const today = "2026-12-04", mk = (admit, dto) => ({ admitDate: admit, dto });
// LOS trigger: day 3+ (>= 3 days since admit) and not discharge-ready
assert.strictEqual(D.status(mk("2026-12-02"), { today }).show, false, "2 d");
assert.ok(D.status(mk("2026-12-01"), { today }).show); assert.ok(/Day 4/.test(D.status(mk("2026-12-01"), { today }).why));
assert.strictEqual(D.status(mk("2026-12-01"), { today, dcReady: true }).show, false, "discharge-ready clears LOS");
assert.strictEqual(D.status({}, { today }).show, false, "no admit date");
// decline watch trigger even on day 0
let s = D.status(mk(today), { today, declineTitles: ["Rising O2"], dcReady: true }); assert.ok(s.show && /Decline watch: Rising O2/.test(s.why));
// manual trigger only today
assert.ok(D.status(mk(today, { manual: today }), { today }).show); assert.strictEqual(D.status(mk(today, { manual: "2026-12-03" }), { today }).show, false);
// completed today / snoozed today hide; tomorrow they return
const p = mk("2026-12-01", { done: today }); assert.strictEqual(D.status(p, { today }).show, false); assert.ok(D.status(p, { today: "2026-12-05" }).show);
assert.strictEqual(D.status(mk("2026-12-01", { snooze: today }), { today }).show, false);
assert.ok(D.status(mk("2026-12-01", { done: today, manual: today }), { today }).done);
// mimics by keyword
const L = (t) => D.mimics(t).map(g => g.label);
assert.deepStrictEqual(L("Pneumonia"), ["Pneumonia / COPD", "Always consider"]);
assert.ok(D.mimics("COPD exacerbation")[0].items.includes("Empyema / parapneumonic effusion") && D.mimics("COPD")[0].items.includes("Pulmonary embolism"));
assert.ok(D.mimics("UTI with delirium")[0].items.includes("Urinary retention / fecal impaction"));
assert.ok(D.mimics("cellulitis")[0].items.includes("Necrotizing soft-tissue infection") && D.mimics("AKI on CKD")[0].items.includes("Obstruction (bladder scan / renal US)"));
assert.deepStrictEqual(D.mimics("hypertension").map(g => g.label), ["Always consider"]); assert.ok(D.mimics("")[0].items.includes("Adrenal insufficiency"));
// summary wording
const c = { disc: ["Persistent fever >48h", "Rising O2 requirement"], mimics: ["Pulmonary embolism", "Drug fever"], actions: ["Order imaging/consult", "Repeat targeted physical exam"], reframe: "PE or empyema", note: "" };
assert.strictEqual(D.summary(c), "Diagnostic Time-Out: Re-assessed working diagnosis due to persistent fever >48h, rising O2 requirement; evaluated mimics (Pulmonary embolism, Drug fever); plan: order imaging/consult, repeat targeted physical exam. Fresh-eyes re-frame: PE or empyema.");
assert.ok(/routine review/.test(D.summary({})) && /continue current plan/.test(D.summary({})));
// merge placement + replacement
const line = D.summary(c);
let n = D.merge("S: x\nA/P:\n# CHF: plan", line); assert.strictEqual(n.split("\n")[2], line);
n = D.merge(n, D.summary({ disc: ["Unexplained tachycardia"] })); assert.strictEqual((n.match(/Diagnostic Time-Out/g) || []).length, 1); assert.ok(n.includes("unexplained tachycardia") && n.includes("# CHF: plan"));
assert.ok(D.merge("Hospital day 3\n# AKI: x", line).indexOf("A/P:") < D.merge("Hospital day 3\n# AKI: x", line).indexOf("# AKI"));
assert.ok(D.merge("", line).startsWith("A/P:\nDiagnostic")); assert.ok(D.merge("free", line).startsWith("free\n\nA/P:"));
console.log("test_diagnostic_timeout: all passed");
