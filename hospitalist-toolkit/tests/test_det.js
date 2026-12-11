/* node tests/test_det.js  - hand-worked checks of the Early deterioration rules (tools/deterioration) */
const R = require("../tools/deterioration/rules.js");
const C = require("../tools/deterioration/chart.js");
const S = require("../tools/deterioration/samples.js");
let fail = 0;
const ok = (n, c) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n); };
const eq = (n, g, w) => { const o = g === w; if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + g + ", want " + w); };

// NEWS2 hand scores (RCP 2017): HR 120=2, RR 26=3, SpO2 90 scale1=3, oxygen=2, SBP 95=2, temp 38.5=1, alert=0 -> 13
const hi = R.news2({ hr: 120, rr: 26, spo2: 90, onO2: true, sbp: 95, temp: 38.5, alert: true });
eq("NEWS2 high case total", hi.total, 13); eq("NEWS2 high case: two parameters score 3", hi.any3.sort().join(","), "rr,spo2");
eq("NEWS2 normal", R.news2({ hr: 70, rr: 16, spo2: 97, onO2: false, sbp: 125, temp: 36.8, alert: true }).total, 0);
eq("NEWS2 scale 2: 90% on air = 0", R.news2({ spo2: 90, onO2: false }, { scale2: true }).parts.spo2, 0);
eq("NEWS2 scale 2: 95% on oxygen = 2", R.news2({ spo2: 95, onO2: true }, { scale2: true }).parts.spo2, 2);
eq("NEWS2 scale 1: 90% = 3", R.news2({ spo2: 90, onO2: false }).parts.spo2, 3);
[[36.0, 1], [36.1, 0], [38.0, 0], [38.1, 1], [39.0, 1], [39.1, 2], [35.0, 3]].forEach(([t, w]) => eq("NEWS2 temp " + t, R.news2({ temp: t }).parts.temp, w));
[[40, 3], [41, 1], [50, 1], [51, 0], [90, 0], [91, 1], [110, 1], [111, 2], [130, 2], [131, 3]].forEach(([h, w]) => eq("NEWS2 HR " + h, R.news2({ hr: h }).parts.hr, w));
[[90, 3], [100, 2], [110, 1], [111, 0], [219, 0], [220, 3]].forEach(([s, w]) => eq("NEWS2 SBP " + s, R.news2({ sbp: s }).parts.sbp, w));
[[8, 3], [11, 1], [12, 0], [20, 0], [21, 2], [24, 2], [25, 3]].forEach(([r, w]) => eq("NEWS2 RR " + r, R.news2({ rr: r }).parts.rr, w));
eq("NEWS2 confusion = 3", R.news2({ alert: false }).parts.cns, 3);
eq("median even", R.median([1, 2, 3, 10]), 2.5); eq("median odd", R.median([5, 1, 9]), 5);

const now = Date.now();
const load = (i) => { const p = S[i], f = C.parse(p.build(now), { now }); f.opts = Object.assign({ concern: false, scale2: false }, p.sit); return f; };
const ev = (i, mut) => { const f = load(i); if (mut) mut(f); return R.evaluate(f, null, now); };

// A: steady patient -> no flag
let a = ev(0); eq("A tier", a.tier, 0); eq("A no triggers", a.triggers.length, 0);

// B: on metoprolol, NEWS2 only 3 but drifting from own baseline -> Review
let b = ev(1);
eq("B reads the beta-blocker", /metoprolol/i.test(load(1).rate.bb || ""), true);
eq("B NEWS2 now", b.news.now.total, 3); eq("B NEWS2 12 h ago", b.news.prior.total, 0); eq("B tier", b.tier, 2);
ok("B heart-rate trigger mentions the blunting", b.triggers.some((t) => t.id === "hr" && /blunted by beta-blocker/.test(t.label)));
ok("B own-baseline BP drop", b.triggers.some((t) => t.id === "sbp" && /down \d+ from own baseline/.test(t.label)));
ok("B respiratory rate drift", b.triggers.some((t) => t.id === "rr")); ok("B SpO2 drift", b.triggers.some((t) => t.id === "spo2"));
ok("B nurse concern recorded", b.triggers.some((t) => t.id === "nurse"));
// same chart without the beta-blocker: the heart-rate rise of 22 is under the unadjusted limit of 30
let b2 = ev(1, (f) => { f.rate = {}; });
ok("B without the drug: no heart-rate trigger", !b2.triggers.some((t) => t.id === "hr"));
eq("B baseline HR", Math.round(b.base.hr.v), 62); eq("B baseline RR", Math.round(b.base.rr.v), 16);
// no nurse tap and no beta-blocker: fewer signs, still flagged by the other drift signs
let b3 = ev(1, (f) => { f.rate = {}; f.opts.concern = false; });
ok("B quieter version stays below Urgent", b3.tier < 3);

// C: COPD with a lower oxygen target
eq("C with the lower target: no flag", ev(2).tier, 0);
let c2 = ev(2, (f) => { f.opts.scale2 = false; });
ok("C on the standard scale a stable 90% scores 3 and calls for review", c2.tier === 2 && c2.news.now.parts.spo2 === 3);

// D: rapid decline -> Urgent
let d = ev(3); eq("D tier", d.tier, 3);
ok("D lactate 3.1 is a drift sign (red starts at 4)", d.triggers.some((t) => t.id === "lac" && t.sev === "drift")); ok("D BP red", d.triggers.some((t) => t.id === "sbp" && t.sev === "red"));
ok("D respiratory rate red", d.triggers.some((t) => t.id === "rr" && t.sev === "red"));

// nurse concern alone = Watch; with nothing else, no vitals = no flag
let n1 = ev(0, (f) => { f.opts.concern = true; }); eq("Nurse concern alone = Watch", n1.tier, 1);
let n2 = R.evaluate({ v: {}, opts: { concern: false } }, null, now); eq("No vitals = no flag", n2.tier, 0);
ok("No vitals explains itself", n2.notes.length > 0);
// dementia: a low GCS is not counted as new confusion
let dm = ev(0, (f) => { f.prob = { dementia: ["Dementia"] }; f.v.gcs = [{ t: now - 3600e3, v: 13 }]; });
ok("Dementia: low GCS not counted", dm.cur.alert === null && dm.notes.some((x) => /Dementia/.test(x)));
let cf = ev(0, (f) => { f.opts.newConfusion = true; }); ok("Ticked new confusion is a review-level sign", cf.triggers.some((t) => t.id === "cns") && cf.tier >= 2);
// stale data: readings older than the limit are not used
let st = R.evaluate({ v: { hr: [{ t: now - 30 * 36e5, v: 150 }] }, opts: {} }, null, now); eq("Stale reading ignored", st.tier, 0);

// SBAR and note text
const sb = R.sbar(b, { patient: "81 M, 4 West bed 12", problems: ["Hip fracture"], nurseText: "more restless" });
ok("SBAR has S B A R", /\nS: /.test(sb) && /\nB: /.test(sb) && /\nA: /.test(sb) && /\nR: /.test(sb));
ok("SBAR names the blunting", /rate-limiting|under-reads/.test(sb)); ok("SBAR asks for review within 30 minutes", /30 minutes/.test(sb));
ok("SBAR blanks stay [__]", /\[__\]/.test(R.sbar(R.evaluate({ v: { hr: [{ t: now - 3600e3, v: 150 }] }, opts: {} }, null, now), {})));
eq("Steps: Urgent starts with a phone call", /^Phone/.test(R.steps(d)[0]), true);
eq("Note lines start with the tier", /^Early deterioration screen: Review/.test(R.noteLines(b)[0]), true);

console.log(fail ? "\n" + fail + " FAILED" : "\nall passed"); process.exit(fail ? 1 : 0);
