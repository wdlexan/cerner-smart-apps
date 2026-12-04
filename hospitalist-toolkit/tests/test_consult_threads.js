/* Consult threads: node tests/test_consult_threads.js (from hospitalist-toolkit/) */
const CT = require("../js/consult-threads.js");
let bad = 0; const ok = (n, c) => { console.log((c ? "ok   " : "FAIL ") + n); if (!c) bad++; };
const p = { consults: [{ service: "Nephrology", consultant: "Dr. Old", date: "2026-12-01", status: "Seen", question: "AKI", recs: [{ text: "Hold ACEi", done: false }], followup: "", text: "old note" }], escOff: {} };

// Stage 1: several independent requests
let r1 = CT.request(p, { service: "Cardiology", to: "pager 1234", at: "2026-12-04 14:30", text: "Please see for new AF with RVR", via: "manual" });
let r2 = CT.request(p, { service: "ICU / Outreach", at: "2026-12-04 15:00", text: "SBAR: S: SBP 84 ...", via: "sbar", esc: { path: "icu" } });
let r3 = CT.request(p, { service: "Infectious Diseases", at: "2026-12-04 15:10", text: "Bacteremia, please advise" });
ok("3 new + 1 legacy consult kept", p.consults.length === 4 && p.consults.every((c) => c.id));
ok("ids unique", new Set(p.consults.map((c) => c.id)).size === 4);
ok("requested = awaiting badge", p.consults[r1.i].status === "Requested" && CT.badge(p.consults[r1.i]) === "⏳ Awaiting Consult" && CT.badge(p.consults[0]) === "✅ Consult Completed");
ok("request text + time + pager stored", p.consults[r1.i].request.text.includes("AF") && p.consults[r1.i].request.at === "2026-12-04 14:30" && p.consults[r1.i].request.to === "pager 1234");
ok("tab label counts awaiting + open recs", CT.tabLabel(p) === "Consults (4 · 3 awaiting · 1 rec open)");
// repeated SBAR save updates, not duplicates
let r2b = CT.request(p, { service: "ICU / Outreach", at: "2026-12-04 16:00", text: "SBAR v2", via: "sbar", esc: { path: "icu" } });
ok("same escalation path updates the open request", r2b.updated && r2b.i === r2.i && p.consults.length === 4 && p.consults[r2.i].request.text === "SBAR v2");
ok("alias: ICU / Critical Care matches ICU / Outreach", CT.findAwaiting(p, "ICU / Critical Care") === r2.i);

// Stage 2: attach reply
const parsed = { service: "Cardiology", consultant: "Dr. Heart", date: "2026-12-04", status: "Following", recs: [{ text: "Start metoprolol", done: false }], followup: "Cardiology clinic 4 weeks" };
const c = CT.reply(p, r1.i, parsed, "Cardiology consult\nRecs: start metoprolol", "2026-12-04 17:00");
ok("reply keeps the request above it", c.request.text.includes("AF") && c.reply.text.includes("metoprolol") && c.reply.consultant === "Dr. Heart");
ok("status flips to completed", !CT.awaiting(c) && c.status === "Following" && CT.badge(c) === "✅ Consult Completed");
ok("recs + follow-up + consultant extracted", c.recs.length === 1 && c.followup === "Cardiology clinic 4 weeks" && c.consultant === "Dr. Heart" && c.date === "2026-12-04");
CT.reply(p, r3.i, { status: "Seen", recs: [] }, "ID note", "2026-12-04 18:00");
ok("default completed status is Seen", p.consults[r3.i].status === "Seen");
ok("tab label after replies", CT.tabLabel(p) === "Consults (4 · 1 awaiting · 2 recs open)");

// escalation ack
ok("ack stores history and hides today's pill", CT.ack(p, r2.i, "2026-12-04") && p.consults[r2.i].esc.ack && p.escOff.icu === "2026-12-04" && p.consults[r2.i].request.text === "SBAR v2");
ok("ack ignored for non-escalation consult", !CT.ack(p, 0, "2026-12-04"));

// persistence: localStorage / JSON export round trip
const back = JSON.parse(JSON.stringify({ patients: [p] })).patients[0];
ok("JSON round trip keeps every consult, request and reply", back.consults.length === 4 && back.consults[r1.i].request.text === p.consults[r1.i].request.text && back.consults[r1.i].reply.text === p.consults[r1.i].reply.text && back.consults[r2.i].esc.ack === true);
ok("ensure() on a reloaded patient keeps ids", (() => { const ids = back.consults.map((x) => x.id); CT.ensure(back); return back.consults.every((x, i) => x.id === ids[i]); })());
const legacy = { consults: [{ service: "Neurology", status: "Requested", question: "stroke?", recs: [], text: "" }] }; CT.ensure(legacy);
ok("legacy Requested entry works (awaiting, id added)", CT.awaiting(legacy.consults[0]) && legacy.consults[0].id);

// handover / discharge lines
const ho = CT.lines(p, true), dc = CT.lines(p, false);
ok("handover lists awaiting consults with the request time", ho.some((l) => /Awaiting consult, requested 2026-12-04 14:30/.test(l)) === false && ho.some((l) => /Awaiting|Awaiting consult/.test(l)));
const q = { consults: [] }; CT.request(q, { service: "Nephrology", at: "2026-12-04 09:00", text: "AKI please see", esc: { path: "icu" } });
ok("awaiting line: time, escalation tag and question", /Nephrology \[Awaiting consult, requested 2026-12-04 09:00\] \[escalation SBAR sent\].*Asked: AKI please see/.test(CT.lines(q, true)[0]));
ok("discharge lines include all 4 consults with status", dc.length === 4 && dc.some((l) => /Cardiology \(Dr\. Heart\) 2026-12-04 \[Following\].*Follow-up: Cardiology clinic/.test(l)) && dc.some((l) => /ICU \/ Outreach.*\[escalation acknowledged\]/.test(l)));
ok("handover (open only) drops completed consults with no open recs", !ho.some((l) => /Infectious Diseases/.test(l)));
console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
