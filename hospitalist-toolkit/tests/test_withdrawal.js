/* node tests/test_withdrawal.js  - hand-worked checks of the Withdrawal rules, chart reader and made-up patients */
const R = require("../tools/withdrawal/rules.js");
const C = require("../tools/withdrawal/chart.js");
const S = require("../tools/withdrawal/samples.js");
let fail = 0;
const ok = (n, c) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n); };
const eq = (n, g, w) => { const o = g === w; if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + g + ", want " + w); };
const sub = (id) => R.SUBST.find((s) => s.id === id);

// scores
eq("CIWA max is 67", R.ciwa({ nv: 7, tremor: 7, sweat: 7, anx: 7, agit: 7, tact: 7, aud: 7, vis: 7, head: 7, orient: 4 }).score, 67);
eq("CIWA caps orientation at 4", R.ciwa({ orient: 9 }).score, 4);
eq("CIWA 9 is minimal-mild", R.ciwa({ tremor: 4, anx: 5 }).band, "Minimal–mild");
eq("CIWA 10 is moderate", R.ciwa({ tremor: 5, anx: 5 }).band, "Moderate");
eq("CIWA 16 is severe", R.ciwa({ tremor: 7, anx: 7, sweat: 2 }).band, "Severe");
eq("COWS max is 48", R.cows({ hr: 4, sweat: 4, restless: 5, pupil: 5, ache: 4, nose: 4, gi: 5, tremor: 4, yawn: 4, anx: 4, goose: 5 }).score, 48);
eq("COWS 12 mild", R.cows({ restless: 5, pupil: 5, gi: 2 }).band, "Mild");
eq("COWS 13 moderate", R.cows({ restless: 5, pupil: 5, gi: 3 }).band, "Moderate");
ok("COWS 8 allows buprenorphine", R.cows({ restless: 5, goose: 3 }).buprenorphineOK);
eq("PAWSS 4 is high", R.pawss({ prevWd: 1, prevSz: 1, blackout: 1, autonomic: 1 }).high, true);
eq("PAWSS 3 not high", R.pawss({ prevWd: 1, prevSz: 1, blackout: 1 }).high, false);

// timeline
ok("alcohol 30 h in seizure window", R.phase(sub("etoh"), 30).inSeizure);
ok("alcohol 60 h in delirium window", R.phase(sub("etoh"), 60).inDelirium && !R.phase(sub("etoh"), 60).inSeizure);
eq("alcohol 3 h before onset", R.phase(sub("etoh"), 3).label.startsWith("Before"), true);
eq("cannabis 400 h past window", R.phase(sub("cannabis"), 400).label, "Past the usual window");
eq("unknown hours", R.phase(sub("opioid"), null).label, "Last use not known");

// alerts
const has = (a, re) => a.some((x) => re.test(x.t));
let a = R.alerts({ used: { ghb: true }, hours: { ghb: 3 } });
ok("GHB urgent", a.some((x) => x.lvl === "urgent" && /GHB/.test(x.t)));
a = R.alerts({ used: { opioid: true }, fentanyl: true, onOAT: false });
ok("fentanyl micro-dosing alert", has(a, /micro-dosing/));
ok("no OAT -> offer OAT", has(a, /offer buprenorphine/));
a = R.alerts({ used: { opioid: true, benzo: true }, onOAT: true, oatName: "methadone", qtc: 510 });
ok("OAT confirm dose", has(a, /confirm the dose/));
ok("opioid + sedative alert", has(a, /respiratory depression/));
ok("QTc 510 with opioid", has(a, /QTc 510/));
a = R.alerts({ used: { etoh: true }, hours: { etoh: 30 }, labs: { mg: 0.6, glu: 3.1 } });
ok("seizure window alert", has(a, /seizure window/));
ok("low Mg alert", has(a, /Mg 0.6/));
ok("hypoglycemia urgent with thiamine", a.some((x) => x.lvl === "urgent" && /thiamine then dextrose/.test(x.t)));
eq("no substances, no alerts", R.alerts({ used: {} }).length, 0);
ok("cirrhosis plan uses lorazepam", R.planLines({ used: { etoh: true }, cirrhosis: true })[0].includes("lorazepam"));

// chart reader
const now = Date.UTC(2026, 10, 29, 12);
let f = C.parse(S[0].build(now), { now });
ok("alcohol from problem list", !!f.prob.etoh);
ok("previous DTs from problem list", !!f.prob.prevDt);
eq("ethanol in mmol/L", C.latest(f.l.ethanol).v, 12);
eq("Mg read", C.latest(f.l.mg).v, 0.58);
f = C.parse(S[1].build(now), { now });
ok("UDS fentanyl positive", f.uds.fentanyl === true);
ok("UDS benzo negative not counted", !f.uds.benzo);
ok("UDS amphetamine -> stimulant", f.uds.stim === true);
f = C.parse(S[3].build(now), { now });
eq("methadone found as OAT", f.cls.oat.length, 1);
eq("clonazepam found as benzo", f.cls.benzo.length, 1);
ok("OSA and COPD found", !!f.prob.osa && !!f.prob.copd);
eq("QTc read", C.latest(f.l.qtc).v, 512);
const mg = C.parse({ obs: [{ resourceType: "Observation", status: "final", code: { text: "Ethanol" }, valueQuantity: { value: 200, unit: "mg/dL" }, effectiveDateTime: new Date(now).toISOString() }] }, { now });
eq("ethanol mg/dL converted", Math.round(C.latest(mg.l.ethanol).v), 43);

console.log(fail ? `\n${fail} FAILED` : "\nall passed");
process.exit(fail ? 1 : 0);
