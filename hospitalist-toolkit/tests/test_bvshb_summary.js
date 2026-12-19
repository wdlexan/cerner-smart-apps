// B.V.S.H.B. summary of a pasted free-text Hospital at Home note (pasted twice). Run: node tests/test_bvshb_summary.js
const B = require("../js/bvshb-summary.js");
const one = `Mrs. Tan is an 84F admitted to Hospital at Home on Dec 3 with AKI and poor PO intake, history of CHF, CKD3, T2DM and osteoarthritis. At baseline she walks with a 4WW and lives with her daughter. Goals of care: Full code, MOST M2, to be revisited.

She received a 500 mL NS bolus on Dec 3 and IV fluids 1 L overnight. Creatinine 142 (baseline 90), eGFR 38. ALP 410, bilirubin 28, ALT 60. Urine dip: nitrite positive, leuks 2+. UCx pending. Repeat bloods Dec 6 (Cr, lytes, LFTs).

She reports dysuria since Dec 2 and itching worse at night. Slept poorly. Thankfully once I saw her, she was able to drink more. She missed her morning meds on Dec 4 as the caregiver had difficulty with the MAR.

Started nitrofurantoin 100 mg BID on Dec 4, to stop on Dec 8. If UCx grows resistant organism, then switch abx per sensitivities. Continue cholestyramine 4 g daily for itching; hydroxyzine 10 mg qHS PRN. If creatinine rises above 160, send to ED. OT to assess medication administration. I am concerned that she is not drinking enough and I do not have a good understanding of why her ALP is elevated.

Plan: review UCx on Dec 5, reassess abx on Dec 8, confirm med administration with caregiver tomorrow, revisit GOC on Dec 6.`;
const note = one + "\n\n" + one;   // pasted twice
const r = B.summarize(note), t = r.text;
let bad = 0; const ok = (n, c, x) => { console.log((c ? "ok   " : "FAIL ") + n); if (!c) { bad++; if (x !== undefined) console.log("     ", x); } };
console.log(t + "\n");
const count = (re) => (t.match(re) || []).length;
ok("exactly the five headers, once each", ["B – Background", "V – Vitals / Volume & Labs", "S – Subjective / Symptoms", "H – Health Issues / Management", "B – Big Picture / Plan"].every((h) => count(new RegExp("^" + h.replace(/[\/&]/g, "\\$&") + "$", "mg")) === 1));
ok("duplicated note gives the same output as the note once", B.summarize(one).text === t);
ok("no raw sentence is echoed", !/Thankfully|I am concerned|I do not have a good understanding|once I saw/i.test(t) && !t.includes(one.slice(0, 80)));
ok("background: demographics, admission, PMHx list, baseline, GOC", /- Pt: Mrs\. Tan, 84F/.test(t) && /Admitted to Hospital at Home on Dec 3/.test(t) && /- PMHx: CHF; CKD3; T2DM; osteoarthritis/.test(t) && /4WW/.test(t) && /Full code, MOST M2/.test(t), t);
ok("presenting complaint kept", /Presenting complaint:\n\s+- AKI and poor PO intake/.test(t));
ok("volume, labs, pending and next-lab date", /500 mL NS bolus on Dec 3/.test(t) && /Creatinine 142 \(baseline 90\), eGFR 38/.test(t) && /- Pending: UCx/.test(t) && /- Next labs: Dec 6 \(Cr, lytes, LFTs\)/.test(t), t);
ok("subjective: dysuria / itch, sleep, missed morning meds + MAR", /dysuria since Dec 2/.test(t) && /Slept poorly/.test(t) && /missed pt's morning meds on Dec 4/i.test(t) && /MAR/.test(t));
ok("problem groups under H", /- Dysuria \/ \?UTI:/.test(t) && /- Pruritus:/.test(t) && /- Medication adherence \/ OT:/.test(t) && /- AKI \/ Poor PO intake:/.test(t), t);
ok("treatments, doses and stop date preserved", /nitrofurantoin 100 mg BID on Dec 4, to stop on Dec 8/.test(t) && /cholestyramine 4 g daily/.test(t) && /hydroxyzine 10 mg qHS PRN/.test(t));
ok("contingencies as if X, then Y", /If UCx grows resistant organism, then switch abx per sensitivities/.test(t) && /If creatinine rises above 160, then send to ED/.test(t), t);
ok("filler becomes shorthand in Big Picture", /Concern: pt is not drinking enough/.test(t) && /unclear why pt's ALP is elevated/.test(t), t);
ok("dated checklist, sorted, with tomorrow first", /- \[ \] Tomorrow – Confirm med administration with caregiver/.test(t) && t.indexOf("Dec 5 – Review UCx") < t.indexOf("Dec 6 – Revisit GOC") && t.indexOf("Dec 6 – Revisit GOC") < t.indexOf("Dec 8 – Reassess abx") && t.indexOf("Tomorrow") < t.indexOf("Dec 5 –"), t);
const lines = t.split("\n").filter((l) => /^\s*-/.test(l)).map((l) => l.replace(/\W+/g, " ").trim().toLowerCase());
ok("no bullet appears twice", new Set(lines).size === lines.length, lines.filter((l, i) => lines.indexOf(l) !== i));
ok("bold display of headers / groups (text stays plain)", /<b>B – Background<\/b>/.test(B.boldHtml(t)) && /<b>- Pruritus:<\/b>/.test(B.boldHtml(t)) && !t.includes("<b>"));
ok("empty / non-clinical text gives no summary (caller keeps its own)", B.summarize("").empty && B.summarize("   \n ").text === "");
console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
