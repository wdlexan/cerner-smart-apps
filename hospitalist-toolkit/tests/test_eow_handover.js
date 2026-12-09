/* node tests/test_eow_handover.js - End of Week Handover Note: js/eow-handover.js formatter + notebook wiring */
const fs = require("fs");
const EOW = require("../js/eow-handover.js");
let fail = 0;
const ok = (n, c, extra) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (c || !extra ? "" : " :: " + extra)); };

const f = {
  name: "Ann Test", mrn: "700123", age: "82", sex: "F", room: "S7B-12", admitDate: "2026-12-02", hospDay: 7,
  code: "MOST M2", hcp: "Bob Test (son), 250-555-0101", allergies: "penicillin", weightKg: 61.5,
  sev: EOW.severity({ state: "Watcher", signals: { spo2: 90 }, o2Rising: true, hospDay: 7 }),
  comorbid: ["CKD 3b", "AF on apixaban"], reason: "Treat: community-acquired pneumonia (CURB-65 2)", trajectory: "improving on day 5 of antibiotics",
  problems: [{ text: "CAP (RLL)", course: "Treat: ceftriaxone + azithro, afebrile 48 h", plan: "IV to PO tomorrow (if afebrile)" }],
  chronic: [{ med: "ramipril 5 mg daily", change: "Held — restart later", why: "AKI" }],
  abx: [{ drug: "ceftriaxone", route: "IV", indication: "CAP", day: 5, total: 7, stop: "2026-12-10" }], cultures: ["Blood culture x2: no growth 5 days"],
  vte: "", anticoag: ["apixaban 2.5 mg BID"], interruptions: [],
  lines: [{ type: "PIV", inserted: "2026-12-02", plan: "" }], o2: "2 L NP, rising",
  diet: "minced, mildly thick", activity: "1PA with 4WW", fall: "high fall risk", isolation: "",
  consults: [{ service: "Geriatrics", following: "yes", recs: "melatonin qhs (delirium prevention)", pending: "" }],
  pending: [{ test: "CT chest", expected: "2026-12-09", result: "" }, { test: "Echo", expected: "2026-12-16", result: "" }],
  procedures: [], medTodo: [{ text: "restart ramipril when SBP > 130", due: "" }], outgoingTodo: [{ text: "Call family: update son", due: "2026-12-08" }],
  contingencies: [{ if: "O2 need > 4 L", then: "CXR, VBG, consider CT-PE" }], escalation: [{ if: "acute deterioration", then: "call rapid response" }],
  edd: "2026-12-12", dispo: "home with home health", barriers: ["PT clearance"], cm: "Jo CM, local 1234", followup: ["PCP in 1 week"],
  goc: ["Dec 3: GOC with son, MOST M2 confirmed"], family: "update son daily", priorities: ""
};
const hdr = { incoming: "Dr. Incoming", transfer: "2026-12-14T08:00" };
const t = EOW.format(f, hdr), L = t.split("\n");

ok("title line", L[0] === "END OF WEEK HANDOVER NOTE");
ok("patient line", L[1] === "Patient: Ann Test, MRN 700123, 82F, Room S7B-12", L[1]);
ok("admit + hospital day", L[2] === "Admit date: 2026-12-02 | Hospital day 7", L[2]);
ok("default outgoing attending", /^Outgoing attending: Dr\. Wayne A\. Dong → Incoming attending: Dr\. Incoming \| Ownership transfers: 2026-12-14 08:00$/.test(L[3]), L[3]);
ok("code + proxy", L[4] === "Code status: MOST M2 | Health care proxy: Bob Test (son), 250-555-0101", L[4]);
ok("allergies + weight", L[5] === "Allergies: penicillin | Weight: 61.5 kg", L[5]);
ok("severity line", /^I — Illness severity Watcher and the reason: watcher: O2 need rising over past 24 h, SpO2 90%$/.test(L[7]), L[7]);
ok("no Treat: prefix anywhere generated", !/Treat:/i.test(t));
ok("parenthetical glosses removed from problems", t.includes("  1. CAP: ceftriaxone + azithro, afebrile 48 h; plan: IV to PO tomorrow"), t.split("\n").find(l => /1\. CAP/.test(l)));
ok("one-liner", t.includes("- One-liner: 82F with CKD 3b, AF on apixaban admitted 2026-12-02 for community-acquired pneumonia, now improving on day 5 of antibiotics."));
ok("chronic problems numbered after active", t.includes("  2. Chronic problems: ramipril 5 mg daily held — restart later, AKI"));
ok("antimicrobials", t.includes("- Antimicrobials: ceftriaxone IV for CAP, day 5 of 7, stop date 2026-12-10, culture data Blood culture x2: no growth 5 days"));
ok("consult table header + row", t.includes("Service | Following? | Current recommendations | Pending from them\nGeriatrics | yes | melatonin qhs | none"));
ok("pending owner before transfer = outgoing", t.includes("CT chest, 2026-12-09 — Dr. Wayne A. Dong"));
ok("pending owner after transfer = incoming", t.includes("Echo, 2026-12-16 — Dr. Incoming"));
ok("undated med change = incoming", t.includes("restart ramipril when SBP > 130 — Dr. Incoming"));
ok("contingency if/then", t.includes("- If O2 need > 4 L, then CXR, VBG, consider CT-PE."));
ok("discharge planning", t.includes("- Expected discharge date: 2026-12-12 | Disposition: home with home health"));
ok("missing priorities = [__]", t.includes("- Patient priorities: [__]"));
ok("all section headers in order", ["I — Illness", "P — Patient summary", "Consultants", "A — Action list", "S — Situation awareness", "Discharge planning", "Goals of care and family"].every((h, i, a) => i === 0 || t.indexOf(a[i - 1]) < t.indexOf(h)));

const empty = EOW.format({}, {});
ok("empty patient: no undefined/null", !/undefined|null|NaN/.test(empty), empty);
ok("empty patient: antimicrobials None", empty.includes("- Antimicrobials: None"));
ok("empty patient: blanks", empty.includes("Patient: [__], MRN [__], [__], Room [__]"));

const b = EOW.batch([f, f], hdr);
ok("batch divider", b.split("\n\n---\n\n").length === 2);
ok("stable rationale", EOW.severity({ state: "Stable" }).reason === "stable: no acute vital-sign or lab triggers in the past 24 h");
ok("owner without transfer = incoming", EOW.owner("2026-12-09", "", "A", "B") === "B");

/* notebook wiring */
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
ok("header button calls eowOpen", /<button onclick="eowOpen\(\)"[^>]*>End of Week Handover<\/button>/.test(s));
ok("header button sits between date inputs and Reviewed pill", s.indexOf('id="wkEnd"') < s.indexOf('onclick="eowOpen()"') && s.indexOf('onclick="eowOpen()"') < s.indexOf('id="revMenu"'));
ok("script tag loaded", s.includes('<script src="../../js/eow-handover.js?v='));
const a0 = s.indexOf("/* ---- End of Week Handover Note"), a1 = s.indexOf("/* ---- end End of Week Handover Note ---- */");
ok("UI block present", a0 > 0 && a1 > a0);
try { new Function(s.slice(a0, a1)); ok("UI block parses", true); } catch (e) { ok("UI block parses", false, e.message); }

console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
