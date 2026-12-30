// Dx Plan consult ticks -> Consults tab. Run from hospitalist-toolkit/: node tests/test_dxplan_consults.js
const assert = require("assert");
const DP = require("../js/dx-plan.js"), CT = require("../js/consult-threads.js"), CU = require("../js/dx-plan-custom.js"), G = require("../data/guidelines.json");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const TODAY = "2026-12-30", M = CU.merge(G), g = (id) => M.find((x) => x.id === id);
const mk = () => ({ admitDate: TODAY, notes: [], pending: [], tasks: [], consults: [], admission: { problems: [{ text: "Severe aortic stenosis", status: "Active", plan: "" }] }, noteDraft: { text: "" } });
const find = (id, re) => { for (const s of g(id).doc.sections) for (const item of s.items.concat(s.safe)) if (re.test(item)) return { item, section: s.title }; throw new Error(id + " " + re); };
const tick = (p, id, re, on, extra) => { const f = find(id, re); return DP.setItem(p, Object.assign({ g: { id, name: g(id).name, aliases: g(id).aliases, keepText: true }, kind: "therapy", item: f.item, section: f.section, why: CU.rationale(id, f.item), on }, extra), TODAY); };
const reload = (p) => JSON.parse(JSON.stringify(p));

let p = mk();
tick(p, "aortic-stenosis", /^Cardiology consult/, true); tick(p, "aortic-stenosis", /^TAVI/, true); tick(p, "aortic-stenosis", /^Cardiac Surgery/, true);
ok(p.consults.map(CT.name).join() === "Cardiology,TAVI Heart Team referral,Cardiac Surgery", "added: " + p.consults.map(CT.name));
const c = p.consults[0];
ok(c.source === "dx-plan" && c.label === "Cardiology consult" && c.dxRefs[0].why === "Severity and valve planning." && c.dxRefs[0].dx === "Severe Aortic Stenosis", "label, why, dx");
ok(!JSON.stringify([p.admission.problems, CT.lines(p), p.pending, p.tasks]).includes("valve planning"), "why stays out of notes and handover");
ok(/Noted from Dx Plan, request not logged/.test(CT.lines(p)[0]) && /3 from Dx Plan/.test(CT.tabLabel(p)) && !/awaiting/.test(CT.tabLabel(p)), "not shown as sent");
p = reload(p);
tick(p, "aortic-stenosis", /^Cardiology consult/, true); ok(p.consults.length === 3, "re-tick after reload: no duplicate");
tick(p, "aortic-stenosis", /^Daily weights/, true); ok(p.consults.length === 3, "monitoring line is not a consult");
tick(p, "nstemi-acs", /^Cardiology consult/, true); ok(p.consults.length === 3, "same service from a second plan: no duplicate");
tick(p, "aortic-stenosis", /^TAVI/, false); ok(p.consults.length === 2, "untick removes an untouched entry");

let q = mk(); ok(q.consults.length === 0, "another patient is untouched");
q.consults.push({ service: "Cardiology", consultant: "typed", status: "Requested", recs: [] });
tick(q, "aortic-stenosis", /^Cardiology consult/, true); ok(q.consults.length === 1 && !q.consults[0].source, "manual entry not duplicated");
tick(q, "aortic-stenosis", /^Cardiology consult/, false); ok(q.consults.length === 1, "manual entry never removed");

q = mk(); tick(q, "aortic-stenosis", /^Cardiology consult/, true); q.consults[0].consultant = "Dr. Test";
tick(q, "aortic-stenosis", /^Cardiology consult/, false); ok(q.consults.length === 1 && q.consults[0].dxKept, "edited entry kept");
tick(q, "aortic-stenosis", /^Cardiology consult/, true); ok(q.consults.length === 1 && !q.consults[0].dxKept, "re-tick links it again");

q = mk(); tick(q, "aortic-stenosis", /^Cardiology consult/, true);
const r = CT.request(q, { service: "Cardiology", text: "please see", at: TODAY + " 10:00" });
ok(r.updated && q.consults.length === 1 && /1 awaiting/.test(CT.tabLabel(q)), "a logged request fills the noted entry");
tick(q, "aortic-stenosis", /^Cardiology consult/, false); ok(q.consults.length === 1, "a sent request is kept");

ok(CT.isConsult("Nephrology for dialysis", "3. Monitoring & Consults") && !CT.isConsult("Daily weights, strict I&O", "Monitoring & Consults") && !CT.isConsult("Debrief with team and family", "Discharge") && !CT.isConsult("911 for fever, call HaH team", "Discharge"), "classifier");
console.log("test_dxplan_consults: " + n + " checks passed");
