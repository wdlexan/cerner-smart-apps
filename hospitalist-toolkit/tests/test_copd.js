// COPD tool logic (js/copd.js). Run: node tests/test_copd.js
const assert = require('assert'), C = require('../js/copd.js'), T = require('../js/diagnosis-templates.js');
assert.deepStrictEqual(C.parsePFT('Post-bronchodilator FEV1 1.1 L (42 % predicted)\nFEV1/FVC 0.55'), { ratio: 0.55, fev1pct: 42, fev1L: 1.1 });
assert.strictEqual(C.parsePFT('FEV1/FVC ratio: 62%').ratio, 0.62);
[[85, 1], [80, 1], [79, 2], [50, 2], [49, 3], [30, 3], [29, 4]].forEach(([p, g]) => assert.strictEqual(C.goldGrade(p), g, 'grade ' + p));
assert.strictEqual(C.obstruction(0.69), true); assert.strictEqual(C.obstruction(0.70), false);
assert.strictEqual(C.group({ exac: 0, mmrc: 1 }), 'A'); assert.strictEqual(C.group({ exac: 0, mmrc: 2 }), 'B'); assert.strictEqual(C.group({ exac: 0, cat: 10 }), 'B'); assert.strictEqual(C.group({ exac: 1, mmrc: 0 }), 'E');
assert.ok(/LAMA or LABA/.test(C.regimen({ group: 'A' }).regimen)); assert.ok(!C.regimen({ group: 'A' }).sa);
assert.ok(/LABA \+ LAMA/.test(C.regimen({ group: 'B' }).regimen) && C.regimen({ group: 'B' }).sa);
assert.ok(/Triple/.test(C.regimen({ group: 'E', eos: 300 }).regimen)); assert.ok(!/Triple therapy/.test(C.regimen({ group: 'E', eos: 299 }).regimen));
assert.ok(C.regimen({ group: 'E', eos: 350 }).warns.some((w) => /LABA \+ ICS/.test(w)));
const esc = C.regimen({ group: 'E', eos: 350, exacOnTriple: true, fev1pct: 40, chronicBronchitis: true, formerSmoker: true }).escalation; assert.strictEqual(esc.length, 3);
assert.strictEqual(C.bode({ bmi: 20, fev1pct: 42, mmrc: 3, sixmwd: 200 }).points, 7); assert.strictEqual(C.bode({ bmi: 25, fev1pct: 70, mmrc: 0, sixmwd: 400 }).survival, 80);
assert.strictEqual(C.bode({ bmi: 22, fev1pct: 55, mmrc: 2, sixmwd: 300 }).survival, 67); assert.strictEqual(C.bode({ bmi: 22, fev1pct: 40, mmrc: 3, sixmwd: 300 }).survival, 57); assert.strictEqual(C.bode({ fev1pct: 50 }).points, null);
let v = C.vbg({ ph: 7.28, pco2: 70, hco3: 26 }); assert.ok(v.acidosis && /Acute respiratory/.test(v.comp));
v = C.vbg({ ph: 7.38, pco2: 66, hco3: 34 }); assert.ok(!v.acidosis && /Chronic compensated/.test(v.comp));
assert.ok(C.vbg({ ph: 7.4, pco2: 45, hco3: 25 }).lines.some((l) => /ABG/.test(l)));
assert.ok(C.homeO2({ pao2: 55, raWithin72h: true }).qualifies); assert.ok(!C.homeO2({ pao2: 58 }).qualifies); assert.ok(C.homeO2({ pao2: 60, chfPH: true }).qualifies);
assert.ok(C.homeO2({ ambDrop: true, ambMinutes: 1 }).qualifies); assert.ok(!C.homeO2({ ambDrop: true, ambMinutes: 0.5 }).qualifies);
assert.ok(C.homeO2({ noctPct: 31, noctHours: 4, osaCleared: true }).qualifies); assert.ok(!C.homeO2({ noctPct: 31, noctHours: 4 }).qualifies);
assert.ok(!C.homeO2({ pao2: 50, unsafe: 1, smokerUnsafe: true }).qualifies);
assert.ok(C.anthonisen({ purulence: true, dyspnea: true }).abx); assert.ok(!C.anthonisen({ dyspnea: true, sputumVol: true }).abx); assert.ok(C.anthonisen({ ventilated: true }).abx);
const s = { today: '2026-12-03', gradeN: 3, grp: 'E', fev1pct: 42, ratio: .55, eos: 350, bode: C.bode({ bmi: 20, fev1pct: 42, mmrc: 3, sixmwd: 200 }), vbg: Object.assign({ ph: 7.28, pco2: 70, hco3: 26 }, C.vbg({ ph: 7.28, pco2: 70, hco3: 26 })), reg: Object.assign(C.regimen({ group: 'E', eos: 350 }), { short: 'triple inhaler' }), o2: C.homeO2({ pao2: 53, raWithin72h: true }), exacerbating: true, saNeeded: true, o2Borderline: true, bundle: {} };
const n = C.notebook(s); assert.strictEqual(n.problemEntry.title, 'COPD — GOLD 3 / Group E'); assert.strictEqual(n.problemEntry.status, 'red');
assert.ok(n.problemEntry.todos[0].startsWith('Prednisone 40 mg PO daily x 5 days (last dose Dec 7')); assert.ok(n.problemEntry.todos.some((t) => /Special Authority/.test(t)) && n.problemEntry.todos.some((t) => /Home O2 assessment/.test(t)));
assert.ok(/pH 7.28, PvCO2 70, HCO3 26 \(Acute\)/.test(n.handoffNote)); assert.ok(/1-888-310-1441/.test(n.dischargeChecklist.homeOxygen));
const p = { admission: { problems: [{ text: 'COPD exacerbation', status: 'Active', plan: 'my own plan' }] }, tasks: [] };
C.applyToPatient(p, n, '2026-12-03', { a: 1 }); C.applyToPatient(p, n, '2026-12-03');
assert.ok(p.admission.problems.length === 1 && p.admission.problems[0].plan.startsWith('my own plan\nCOPD tool:') && p.admission.problems[0].plan.split('COPD tool:').length === 2);   // manual text kept, no duplicates
assert.strictEqual(p.tasks.length, 5); assert.strictEqual(p.watch.length, 1); assert.strictEqual(p.discharge.medChanges.length, 1); assert.deepStrictEqual(p.copd.inputs, { a: 1 });
assert.deepStrictEqual(T.TEMPLATE_TOOLS.copd, { tool: 'copd', label: 'Open COPD Tool' });
const A = C.parseAdmission('Severe COPD, ex-smoker, AECOPD. Non-smoking household. HFpEF.\nFEV1/FVC: 0.47, post-BD FEV1 1.12 L (42% pred). GOLD Stage 3. mMRC 3, CAT 24. 2 outpatient courses of prednisone and 1 ED visit in the past 12 months. 6MWD 190 meters. BMI 19.5.\nAbsolute eosinophils 0.38 x10^9/L, BNP 220, troponin 12. SpO2 88% on 2 L NP.\nVBG: pH 7.31, pCO2 62, HCO3 31, lactate 1.2\nABG on room air: pH 7.36 PaCO2 58 PaO2 54 HCO3 32');
assert.deepStrictEqual([A.f.ratio, A.f.fev1pct, A.f.goldN, A.f.ph, A.f.pco2, A.f.hco3, A.f.lactate, A.f.pao2, A.f.eos, A.f.bmi, A.f.spo2, A.f.bnp, A.f.trop, A.f.mmrc, A.f.cat, A.f.exac, A.f.sixmwd], [0.47, 42, 3, 7.31, 62, 31, 1.2, 54, 380, 19.5, 88, 220, 12, 3, 24, 2, 190]);
assert.ok(A.f.formerSmoker && A.f.chfph && A.f.exacerbating && !A.f.smokerNow && A.notes.some((n) => /supplemental/.test(n)));
assert.strictEqual(C.parseAdmission('Eos 380 cells/\u00b5L. No exacerbations in the past year.').f.eos, 380); assert.strictEqual(C.parseAdmission('Eos 380 cells/\u00b5L. No exacerbations in the past year.').f.exac, 0);
const B = C.parseAdmission('ABG: pH 7.38 PaCO2 50 PaO2 61 on 2 L'); assert.strictEqual(B.f.pao2, undefined); assert.ok(B.notes.some((n) => /not marked room air/.test(n)));   // supplemental-O2 PaO2 never feeds home O2
assert.ok(!C.parseAdmission('No heart failure. Current smoker, 10 cigarettes per day.').f.chfph && C.parseAdmission('Current smoker, 10 cigarettes per day.').f.unsafe);
assert.deepStrictEqual(C.parseAdmission('').f, {});
console.log('ok');
