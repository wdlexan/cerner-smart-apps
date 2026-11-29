/* node tests/test_covid.js  - hand-worked checks of the COVID-19 rules (BC CTC algorithm, April 2025) and the made-up patients */
const R = require("../tools/covid/rules.js");
const C = require("../tools/covid/chart.js");
global.window = {}; require("../tools/covid/samples.js");
let fail = 0;
const ok = (n, c, extra) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (c || extra == null ? "" : "  -> " + JSON.stringify(extra))); };
const eq = (n, g, w) => { const o = g === w; if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + JSON.stringify(g) + ", want " + JSON.stringify(w)); };

// severity columns
eq("room air, symptoms -> mild", R.severity({ o2: "none", symptomatic: true }).level, "mild");
eq("no symptoms -> asymptomatic", R.severity({ o2: "none", symptomatic: false }).level, "asymptomatic");
eq("intermittent O2 -> mild-moderate", R.severity({ o2: "intermittent", symptomatic: true }).level, "mild");
eq("low-flow for COVID -> severe", R.severity({ o2: "lowflow", symptomatic: true, cause: "covid" }).level, "severe");
eq("HFNC 60 L FiO2 0.7 -> critical", R.severity({ o2: "hfnc", flow: 60, fio2: 0.7, cause: "covid" }).level, "critical");
eq("HFNC 30 L (not > 30) -> severe", R.severity({ o2: "hfnc", flow: 30, fio2: 0.6, cause: "covid" }).level, "severe");
eq("HFNC FiO2 0.4 (not > 0.4) -> severe", R.severity({ o2: "hfnc", flow: 40, fio2: 0.4, cause: "covid" }).level, "severe");
eq("BiPAP -> critical", R.severity({ o2: "niv", cause: "covid" }).level, "critical");
eq("pressors alone -> critical", R.severity({ o2: "none", pressors: true, symptomatic: true, cause: "covid" }).level, "critical");
eq("O2 for heart failure -> treat as mild", R.severity({ o2: "lowflow", symptomatic: true, cause: "other" }).level, "mild");
ok("cause unsure -> warning to check", R.severity({ o2: "lowflow", symptomatic: true, cause: "unsure" }).cave.length === 1);

// antiviral risk
ok("severe immunosuppression -> yes", R.antiviralRisk({ immuno: "severe", age: 40 }).yes);
ok("age 72 COPD -> yes", R.antiviralRisk({ immuno: "none", age: 72, lung: true }).yes);
ok("age 55 COPD -> no (needs 60+)", !R.antiviralRisk({ immuno: "none", age: 55, lung: true }).yes);
ok("age 65 eGFR 25 -> yes", R.antiviralRisk({ immuno: "none", age: 65, egfr: 25 }).yes);
ok("nosocomial only -> consider (low threshold)", R.antiviralRisk({ immuno: "none", age: 50, nosocomial: true }).consider);

// renal doses (straight from the algorithm)
ok("Paxlovid eGFR 75 -> 300/100 BID", /300\/100 mg PO BID/.test(R.paxlovidDose(75).dose));
ok("Paxlovid eGFR 45 -> 150/100 BID", /150\/100 mg PO BID/.test(R.paxlovidDose(45).dose));
ok("Paxlovid eGFR 25 -> 300/100 day 1 then 150/100 daily", /day 1.*150\/100 mg PO ONCE daily/.test(R.paxlovidDose(25).dose));
ok("remdesivir eGFR 25 -> 100 mg 48 h later", /48 hours later/.test(R.remdesivirDose(25).dose));
ok("remdesivir eGFR 40 -> daily x 2", /daily x 2 days/.test(R.remdesivirDose(40).dose));
ok("baricitinib 60 -> 4 mg daily", /4 mg PO daily/.test(R.baricitinibDose(60).dose));
ok("baricitinib 59 -> 2 mg daily", /2 mg PO daily/.test(R.baricitinibDose(59).dose));
ok("baricitinib 20 -> every 2nd day", /every 2nd day/.test(R.baricitinibDose(20).dose));
ok("baricitinib 14 -> not", R.baricitinibDose(14).no);

// contraindications, bleeding, inflammation
eq("bari CI: lymph 0.15 and ALT 250", R.bariCI({ neut: 3, lymph: 0.15, egfr: 70, alt: 250, ast: 50 }).list.length, 2);
eq("bari CI: none", R.bariCI({ neut: 3, lymph: 0.5, egfr: 70, alt: 199, ast: 50 }).list.length, 0);
ok("bleeding: age 75", R.bleeding({ age: 75 }).high); ok("bleeding: plt 49", R.bleeding({ age: 60, plt: 49 }).high); ok("bleeding: none", !R.bleeding({ age: 74, egfr: 30, plt: 50 }).high);
ok("inflamed CRP 50", R.inflamed({ crp: 50 }).yes); ok("inflamed ferritin 1000", R.inflamed({ ferritin: 1000 }).yes); ok("not inflamed CRP 49", !R.inflamed({ crp: 49, ferritin: 999 }).yes);

// Paxlovid interaction screen
const dd = R.paxDDI(["Atorvastatin 40 mg PO daily", "Apixaban 5 mg PO BID", "Amiodarone 200 mg PO daily", "Ramipril 5 mg"]);
eq("3 interactions", dd.length, 3); eq("amiodarone first (do not combine)", dd[0].level, "avoid");

// made-up patients end to end (rules only; the page adds the bedside boxes)
const S = window.COVID_SAMPLES, now = Date.now();
const run = (i, extra) => {
  const s = S[i], f = C.parse(s.build(now), { now }), L = (k) => (f.l[k] && f.l[k].length ? f.l[k][f.l[k].length - 1].v : null), V = (k) => (f.v[k] && f.v[k].length ? f.v[k][f.v[k].length - 1].v : null);
  const egfr = C.ckdepi(f.age, f.sex, L("cr"));
  const dev = f.device.length ? f.device[f.device.length - 1].text : "";
  const o2 = /high.?flow|optiflow/i.test(dev) ? "hfnc" : dev || V("flow") ? "lowflow" : "none";
  const sev = R.severity({ o2, flow: V("flow"), fio2: V("fio2"), symptomatic: s.sit.symptomatic !== "no", cause: s.sit.cause || "unsure" });
  const risk = R.antiviralRisk(Object.assign({ immuno: f.recentCd20.length ? "severe" : "none", age: f.age, egfr, lung: !!f.prob.lung, insulin: f.cls.insulin.length > 0, moderate: !!s.sit.moderate }, extra || {}));
  const p = R.plan({ sev, risk, egfr, onsetDays: s.sit.onsetDays === "" ? null : s.sit.onsetDays, admitDays: (now - f.admitT) / 864e5, improving: s.sit.trajectory === "better", worsening: s.sit.trajectory === "worse", worsening48: !!s.sit.worse48,
    bari: R.bariCI({ neut: L("neut"), lymph: L("lymph"), egfr, alt: L("alt"), ast: L("ast") }), bleed: R.bleeding({ age: f.age, egfr, plt: L("plt"), dapt: f.dapt }), infl: R.inflamed({ crp: L("crp"), ferritin: L("ferritin") }),
    paxCI: (extra && extra.paxCI) || {}, on: { dex: f.cls.dex.length > 0, bari: f.cls.bari.length > 0, toci: false, pax: false, rdv: false, therAC: f.cls.therAC.length > 0, proph: f.cls.proph.length > 0 }, age: f.age });
  return { f, sev, p, egfr };
};
let r = run(0); eq("A incidental: asymptomatic", r.sev.level, "asymptomatic"); eq("A: no antiviral", r.p.rows.antiviral.status, "not"); eq("A: no steroid", r.p.rows.steroid.status, "not"); ok("A: positive PCR found", !!r.f.firstPos);
r = run(1); eq("B COPD+insulin room air: mild", r.sev.level, "mild"); eq("B: antiviral recommended", r.p.rows.antiviral.status, "give"); ok("B: Paxlovid dose for eGFR " + r.egfr, /Nirmatrelvir/.test(r.p.rows.antiviral.text), r.p.rows.antiviral.text);
ok("B: interactions found (atorvastatin, apixaban, amiodarone)", R.paxDDI(r.f.active).length === 3);
r = run(1, { paxCI: { unmanageableDDI: true } }); ok("B with unmanageable DDI: remdesivir", /Remdesivir/.test(r.p.rows.antiviral.text), r.p.rows.antiviral.text);
r = run(2); eq("C 3 L for COVID: severe", r.sev.level, "severe"); eq("C: dex recommended", r.p.rows.steroid.status, "give");
ok("C: baricitinib 2 mg daily (eGFR " + r.egfr + ")", r.p.rows.immuno.status === "consider" && /2 mg PO daily/.test(r.p.rows.immuno.text), r.p.rows.immuno.text);
eq("C: no remdesivir in severe", r.p.rows.antiviral.status, "not"); eq("C: therapeutic AC may be considered", r.p.rows.ac.status, "consider");
r = run(3); eq("D HFNC 60/0.7: critical", r.sev.level, "critical"); eq("D: dex ordered", r.p.rows.steroid.status, "done");
ok("D: on baricitinib, now critical -> continue/add toci/switch", r.p.rows.immuno.status === "consider" && /tocilizumab/i.test(r.p.rows.immuno.text), r.p.rows.immuno.text);
eq("D: prophylactic LMWH", r.p.rows.ac.status, "give"); ok("D: expert consult (worse at 48 h)", r.p.extra.some((e) => /48 h/.test(e[1])));
r = run(4); eq("E: severe", r.sev.level, "severe"); ok("E: baricitinib contraindicated (lymph 0.15) -> tocilizumab", /Tocilizumab/.test(r.p.rows.immuno.text) || r.p.rows.immuno.status === "not", r.p.rows.immuno);
ok("E: high bleeding risk -> prophylactic", /Prophylactic/.test(r.p.rows.ac.text), r.p.rows.ac.text); ok("E: severely immunosuppressed (rituximab)", r.f.recentCd20.length === 1);
r = run(5); eq("F: O2 for heart failure -> mild", r.sev.level, "mild"); eq("F: dex ordered but not recommended -> stop", r.p.rows.steroid.status, "stop");
eq("F: improving -> no antiviral", r.p.rows.antiviral.status, "not");

{ const sev = R.severity({ o2: "none", symptomatic: true }); const p = R.plan({ sev, risk: R.antiviralRisk({ immuno: "none", age: 50 }), egfr: 80, bari: R.bariCI({}), bleed: R.bleeding({}), infl: R.inflamed({}), paxCI: {}, on: { otherAC: "Apixaban" } });
  eq("on apixaban for AF: anticoagulation already covered", p.rows.ac.status, "done"); }
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
