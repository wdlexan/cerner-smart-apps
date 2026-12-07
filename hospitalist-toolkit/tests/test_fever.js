/* node tests/test_fever.js  - checks of the New Fever tab rules, chart reading and made-up patients */
const R = require("../tools/fever/rules.js");
const C = require("../tools/fuo/chart.js");
global.window = {}; require("../tools/fever/samples.js");
let fail = 0;
const ok = (n, c) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n); };
const eq = (n, g, w) => { const o = g === w; if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + g + ", want " + w); };
const S = (c, n, extra) => Object.assign({ c: c || {}, n: n || {}, o: {}, site: "oral", meds: [] }, extra);

// temperature badge
eq("oral ok", R.tempBadge("oral", 38.5).level, "ok");
eq("axillary bad", R.tempBadge("axillary", 38.5).level, "bad");
eq("tympanic bad", R.tempBadge("tympanic", 38.5).level, "bad");
eq("no site warns", R.tempBadge("", 38.5).level, "warn");

// triage
eq("no flags -> no sepsis", R.triage(S()).sepsis, false);
eq("hypotension -> sepsis", R.triage(S({ f_hypo: true })).sepsis, true);
eq("lactate -> sepsis banner urgent", R.triage(S({ f_lact: true })).banners[0].cls, "urgent");
ok("neutropenia text", /neutropenic fever pathway/.test(R.triage(S({ f_neut: true })).banners[0].text));
eq("hyper needs signs", R.triage(S({}, { temp: 41 })).hyper, false);
eq("hyper with clonus", R.triage(S({ e_clonus: true }, { temp: 40.6 })).hyper, true);
eq("39.5 with rigidity not hyper", R.triage(S({ e_rigid: true }, { temp: 39.5 })).hyper, false);
eq("hyper banner is critical", R.triage(S({ e_rigid: true }, { temp: 40.6 })).banners[0].cls, "critical");
eq("stable + noninfectious -> stewardship", R.triage(S({ f_stable: true })).stewardship, true);
eq("stewardship withheld with red flag", R.triage(S({ f_stable: true, f_hypo: true })).stewardship, false);
eq("stewardship withheld with hyperpyrexia", R.triage(S({ f_stable: true, e_auto: true }, { temp: 40.2 })).stewardship, false);

// workup builder
const on = (s) => R.workup(s).filter((x) => x.on).map((x) => x.id).join(",");
eq("baseline only", on(S()), "cbc,bc");
eq("sepsis adds lactate", on(S({ f_lact: true })), "cbc,lactate,bc");
eq("lungs adds resp tests", on(S({ e_lungs: true })), "cbc,bc,cxr,sputum,viral");
eq("foley adds urine", on(S({ dev_foley: true })), "cbc,bc,urine");
eq("diarrhea adds cdiff", on(S({ h_diarrhea: true })), "cbc,bc,cdiff");
eq("no source adds pct", on(S({ w_nosource: true })), "cbc,bc,pct");
ok("pct carries the warning", /Do NOT use to rule out infection/.test(R.workup(S({ w_nosource: true })).find((x) => x.id === "pct").warn));
eq("calf adds VTE imaging", on(S({ e_calf: true })), "cbc,bc,vte");
eq("RUQ adds ultrasound", on(S({ e_ruq: true })), "cbc,bc,ruq");
eq("post-op day 4 + abdomen adds CT", on(S({ e_abd: true }, { pod: 4 })), "cbc,bc,ct");
eq("post-op day 1 + abdomen no CT", on(S({ e_abd: true }, { pod: 1 })), "cbc,bc");
eq("persistent bacteremia adds echo", on(S({ w_bacteremia: true })), "cbc,bc,echo");
eq("manual override off", R.workup(S({ e_lungs: true }, {}, { o: { cxr: false } })).find((x) => x.id === "cxr").on, false);

// differential
const d = R.ddx(S({ e_calf: true, e_vteSys: true, dev_foley: true }));
eq("top noninfectious VTE", d.rankNon[0].id, "vte");
eq("VTE fits 2", d.rankNon[0].fit, 2);
eq("CAUTI infectious", d.rankInf[0].id, "cauti");
ok("CAUTI carries bacteriuria warning", /Asymptomatic bacteriuria is common/.test(R.INF.find((x) => x.id === "cauti").warn));
ok("atelectasis pearl", /atelectasis/.test(R.NONINF.find((x) => x.id === "excl").pearl));
eq("early postop fits exclusion", R.ddx(S({}, { pod: 1 })).rankNon[0].id, "excl");
eq("candidemia in drawer", R.ddx(S({ h_tpn: true })).rankInf[0].id, "r_candida");

// drug classes and new meds
eq("cefazolin possible drug fever", R.classify("cefazolin 2 g IV").join(), "fever");
eq("linezolid serotonergic", R.classify("linezolid 600 mg PO").join(), "serot");
eq("acetaminophen neither", R.classify("acetaminophen 650 mg").length, 0);
const now = Date.now(), DAY = 864e5;
const nm = R.newMeds({ activeMeds: [{ text: "phenytoin", t: now - 5 * DAY }, { text: "old drug", t: now - 40 * DAY }, { text: "no date" }] }, now, 21);
eq("only 21 d meds listed", nm.list.length, 1); eq("no-date counted", nm.noDate, 1);

// made-up patients through the real chart parser
const SM = window.FEVER_SAMPLES;
eq("three samples", SM.length, 3);
SM.forEach((p) => {
  const f = C.parse(p.build(now), { now }), m = R.newMeds(f, now, 21);
  ok(p.label + ": parses temp and SBP", f.v.temp && f.v.temp.length === 1 && f.v.sbp.length === 1);
  p._m = m.list; p._f = f;
});
const [sep, drug, nms] = SM;
eq("sepsis sample SBP", sep._f.v.sbp[0].v, 84); eq("sepsis sample lactate", sep._f.l.lactate[0].v, 3.4);
ok("drug sample flags phenytoin, cefazolin, enoxaparin (heparin class)", ["phenytoin", "cefazolin", "enoxaparin"].every((d) => drug._m.some((x) => x.text.includes(d) && x.cls.includes("fever"))));
ok("NMS sample: haloperidol + linezolid serotonergic", nms._m.filter((x) => x.cls.includes("serot")).length >= 2);
ok("sertraline started 20 d ago listed", nms._m.some((x) => /sertraline/.test(x.text) && x.days === 20));

// note: ASCII only, placeholders, key sections
const ns = S({ f_hypo: true, dev_cvc: true, e_line: true }, { temp: 39.1, admitDays: 6, days_dev_cvc: 5 }, { admitDx: "Diverticulitis", meds: nm.list, medsLoaded: true });
const note = R.noteText(ns, { hr: 118, sbp: 84, lactate: 3.4 });
ok("note is plain ASCII", /^[\x09\x0A\x20-\x7E]*$/.test(note));
ok("note has red-flag status", /SEPSIS \/ ESCALATION/.test(note));
ok("note has hospital day 7", /hospital day 7/.test(note));
ok("note uses [__] for missing", /post-op day \[__\]/.test(note) && /RR \[__\]/.test(note));
ok("note has no undefined/null", !/undefined|null|NaN/.test(note));
ok("note lists device with day", /Central line.*\(day 5\)/.test(note));
ok("note has references-free plan and decision line", /My decision:/.test(note) && /Reassess culture results/.test(note));
ok("note warns on unreliable site", /UNRELIABLE/.test(R.noteText(S({}, { temp: 38.6 }, { site: "axillary" }), {})));
ok("7 references", R.REFS.length === 7);
console.log(fail ? "\n" + fail + " FAILED" : "\nall passed"); process.exit(fail ? 1 : 0);
