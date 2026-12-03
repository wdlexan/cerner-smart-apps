// Node test for js/oe-handoff.js (de-identification, OpenEvidence question) and js/usage-learning.js. Run from hospitalist-toolkit/: node tests/test_oe_usage.js
const assert = require("assert");
const OE = require("../js/oe-handoff.js"), U = require("../js/usage-learning.js");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const meta = { name: "Smith, John Paul", mrn: "7654321", fin: "1122334455", phn: "9123 456 789", dob: "1946-03-12", room: "5B-12", phone: "(250) 555-0199", extraNames: ["Mary"] };

// ---- scrubber
const note = `Mr. John Smith, 78-year-old man, MRN 7654321, PHN 9123456789, DOB 1946-03-12, admitted to Royal Jubilee Hospital room 512 on Dec 2, 2026 (also 03/12/2026, 2 Dec 2026).
Lives with his wife Mary and daughter: Jane Brown. Contact 250-555-0123, fax (250) 555-0100, jsmith@example.com, 123 Main St V8V 2P1.
PCP is Dr. Alan Lee. Seen by Sarah Jones, RN. Mary's husband says he is worse.
PMHx: HTN, CKD stage 3, T2DM.
Social History: lives alone in Victoria, drinks 2 beers daily, smokes
works at Acme Corp
Medications: apixaban 5 mg BID
Plan: IV furosemide, Cr 140, K 5.2`;
const out = OE.scrubAdmissionNoteForOE(note, meta);
["Smith", "John", "7654321", "9123", "1946", "Royal Jubilee", "512", "Dec 2", "03/12/2026", "555-0123", "555-0100", "example.com", "V8V", "Alan Lee", "Jane", "Brown", "Sarah Jones", "Mary", "Victoria", "Acme", "beers", "78"].forEach((s) => ok(!out.includes(s), "removed: " + s + "\n" + out));
ok(/adult in their 70s, male/.test(out), "age -> decade: " + out);
ok(out.includes("[REDACTED]"), "tokens present");
["HTN", "CKD stage 3", "apixaban 5 mg BID", "furosemide", "Cr 140", "K 5.2", "wife", "daughter", "PCP"].forEach((s) => ok(out.includes(s), "kept: " + s + "\n" + out));
const keep = OE.scrubAdmissionNoteForOE(note, meta, { stripSocial: false });
ok(/Social History/.test(keep) && /beers/.test(keep) === true, "social kept when unchecked");
ok(OE.scrubAdmissionNoteForOE("65 y/o F with CAP, 82M, aged 91", {}).match(/adult in their 60s, female.*adult in their 80s, male.*adult in their 90s/), "age variants");
ok(/pediatric/.test(OE.scrubAdmissionNoteForOE("9 yo boy", {})), "pediatric");
ok(OE.countRedactions(out) > 5, "countRedactions");

// ---- question builder
const q = OE.buildDeidentifiedOEQuery({ problem: "Acute kidney injury (John Smith, 2026-12-02)", meta,
  labs: { eGFR: 43, Cr: { value: 133, unit: "umol/L" }, K: { value: 5.24 }, correctedCa: 2.47, Na: 131.4 },
  pmhx: ["HTN", "CKD stage 3, Dr. Lee 2019", "T2DM"], meds: ["Ramipril 5 mg daily", "Furosemide 40 mg", "Apixaban 5 mg BID", "Mary's special tonic"] });
ok(/eGFR ~45/.test(q) && /creatinine ~130 /.test(q) && /K 5\.2/.test(q) && /corrected Ca ~2\.45/.test(q) && /Na 131 /.test(q), "rounded labs: " + q);
ok(/CKD, hypertension, diabetes/.test(q) || (/CKD/.test(q) && /hypertension/.test(q) && /diabetes/.test(q)), "comorbidity tags");
ok(/ACE inhibitor/.test(q) && /loop diuretic/.test(q) && /anticoagulant/.test(q), "regimen tags");
["Smith", "John", "2026", "Lee", "Mary", "tonic", "5 mg", "133", "5.24"].forEach((s) => ok(!q.includes(s), "query has no: " + s + "\n" + q));

// ---- usage learning
const store = {}; global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => (store[k] = v) };
// module captured globalThis.localStorage at load: reload it
delete require.cache[require.resolve("../js/usage-learning.js")]; const V = require("../js/usage-learning.js");
V.logTool("copd"); V.logTool("copd"); V.logTool("chf"); V.logSearchPick("tool:copd");
const st = JSON.parse(store.ht_usage_stats_v1); ok(st.tools.copd.n === 2 && st.search["tool:copd"].n === 1, "counts stored");
ok(!/smith|john/i.test(JSON.stringify(st)), "no PHI in stats");
ok(V.logZero("mascc score", "John Smith") === "mascc score", "zero query logged");
ok(V.logZero("john smith", "John Smith") === "" && V.logZero("mrn 7654321", "") === "" && V.logZero("a@b.com test", "") === "", "PHI-looking queries refused");
ok(V.boostEntry({ id: "tool:copd", tool: "copd", title: "COPD", pill: "x" }) > V.boostEntry({ id: "tool:af", tool: "af", title: "AF", pill: "x" }), "frecency boost");
ok(V.boostEntry({ id: "o", tool: "onc", title: "Febrile neutropenia", pill: "Oncology · Emergencies" }) >= 8, "urgency boost");
ok(V.frecency({ n: 4, last: Date.now() - 14 * 864e5 }) < 2.1 && V.frecency({ n: 4, last: Date.now() - 14 * 864e5 }) > 1.9, "half-life 14 days");
for (let i = 0; i < 4; i++) V.logDismiss("alert", "frm:umac"); ok(!V.isQuiet("alert", "frm:umac"), "4 dismissals not yet quiet");
V.logDismiss("alert", "frm:umac"); ok(V.isQuiet("alert", "frm:umac"), "5 dismissals, 0 accepts -> quiet");
V.logAccept("alert", "frm:umac"); ok(!V.isQuiet("alert", "frm:umac"), "an accept un-quiets");
for (let i = 0; i < 6; i++) V.logDismiss("tpl", "dka"); ok(!V.isQuiet("tpl", "dka"), "emergency template never quieted");
for (let i = 0; i < 6; i++) V.logDismiss("tpl", "uti"); ok(V.isQuiet("tpl", "uti"), "non-emergency template quieted");
const ins = V.insights(); ok(ins.modules[0].key === "copd" && ins.zero[0].q === "mascc score", "insights");
const pr = V.claudePrompt(); ok(/copd x2/.test(pr) && /mascc score/.test(pr) && /push to main/.test(pr), "claude prompt");

// ---- template diff
const T = "- Weight [__] kg\n- Cr [__]\n- Plan: diurese";
const I = "- Weight 82 kg\n- Cr 140\n- Plan: diurese";
const edited = ["- Weight 82 kg", "- Cr 140", "- Plan: diurese, restrict fluid 1.5 L", "- Call family 250-555-1234"];
const d = V.diffTemplate(T, I, edited);
ok(d.body.startsWith("- Weight [__] kg\n- Cr [__]") && !/82|140|555|1234/.test(d.body) && /restrict fluid \[__\]\.\[__\] L|restrict fluid \[__\] L/.test(d.body), "diff keeps blanks, masks numbers: " + d.body);
ok(d.changed && V.diffTemplate(T, I, I.split("\n")).changed === false, "unchanged detected");
ok(V.diffTemplate(T, I, ["- Weight 82 kg", "- Plan: diurese"]).removed === 1, "removed line");
const block = V.extractBlock("# CHF:\n- Weight 82 kg\n- Cr 140\n- Plan: diurese\n\n# AKI: x", I);
ok(block && block.length === 3, "extractBlock");
console.log("test_oe_usage.js: " + n + " checks passed");
