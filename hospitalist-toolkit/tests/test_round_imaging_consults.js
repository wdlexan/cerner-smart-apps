/* node tests/test_round_imaging_consults.js - Rounding notebook: imaging report + consult parsing */
const fs = require("fs");
const html = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const a = html.indexOf("/* ============ Imaging reports + Specialist consults"), b = html.indexOf("const shotZone=");
const c = html.indexOf("/* ---- Specialist consults ---- */"), d = html.indexOf("const CSTAT=");
const src = "function trunc(t,n){t=String(t||'').replace(/\\s+/g,' ').trim();return t.length>n?t.slice(0,n-1)+'…':t;}const todayStr=()=>'2026-11-28';const document={addEventListener(){}};"
  + html.slice(a, b) + html.slice(c, d);
const h1 = html.indexOf("/* radiology reports inside a pasted note"), h2 = html.indexOf("function parseNote(text){");
const P = new Function(src + html.slice(h1, h2) + "; return {parseImagingReport, splitReports, imgUrgent, parseConsult, findDate, imagingFromNote};")();
let fail = 0;
const eq = (n, g, w) => { const o = JSON.stringify(g) === JSON.stringify(w); if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + JSON.stringify(g) + (o ? "" : ", want " + JSON.stringify(w))); };

const ct = `EXAM: CT Chest with contrast
DATE: 27-Nov-2026 14:10
HISTORY: Pneumonia, hypoxia
FINDINGS:
Consolidation in the right lower lobe. No pneumothorax. 6 mm nodule in the left upper lobe.
IMPRESSION:
1. Right lower lobe pneumonia. No pulmonary embolism.
2. 6 mm left upper lobe nodule. Recommend follow-up CT chest in 6-12 months.
Electronically signed by Dr. Smith`;
let r = P.parseImagingReport(ct);
eq("CT date", r.date, "2026-11-27"); eq("CT exam", r.exam, "CT Chest with contrast"); eq("CT modality", r.mod, "CT");
eq("impression stops at sign-off", /Smith/.test(r.impression), false);
eq("follow-up pulled out", /follow-up CT chest in 6-12 months/.test(r.followup), true);
eq("negated PE not flagged", P.imgUrgent(r).length, 0);
r = P.parseImagingReport("CXR PA/lat 2026-11-26\nIMPRESSION: Small right pneumothorax.");
eq("CXR modality", r.mod, "X-ray"); eq("pneumothorax flagged", P.imgUrgent(r).length, 1);
eq("two reports split", P.splitReports(ct + "\n\n" + ct.replace("CT Chest with contrast", "US abdomen")).length, 2);
eq("ambiguous date left blank", P.findDate("05/06/2026"), "");
eq("dd/mm when obvious", P.findDate("27/11/2026"), "2026-11-27");

const con = `Nephrology Consultation  Nov 27, 2026
Reason for consult: AKI on CKD
Impression: Prerenal AKI from diuresis.
Recommendations:
1. Hold furosemide and ramipril.
2. Daily BMP, strict ins and outs.
3. Avoid nephrotoxins and IV contrast.
We will follow along. Please arrange follow up in nephrology clinic in 4 weeks.
Dr. Jane Patel, Nephrology`;
const k = P.parseConsult(con);
eq("service", k.service, "Nephrology"); eq("consultant", k.consultant, "Dr. Jane Patel"); eq("date", k.date, "2026-11-27");
eq("status", k.status, "Following"); eq("question", k.question, "AKI on CKD"); eq("3 recs", k.recs.length >= 3, true);
eq("first rec", k.recs[0].text, "Hold furosemide and ramipril.");
eq("clinic follow-up", /nephrology clinic in 4 weeks/.test(k.followup), true);
r = P.parseImagingReport("US abdomen 2026-11-20\nIMPRESSION: 2 cm adrenal lesion.\nRECOMMENDATION: Adrenal protocol CT suggested.\nSigned by Dr. X");
eq("recommendation section kept", /Adrenal protocol CT suggested/.test(r.followup), true);
eq("signed off", P.parseConsult("ID consult\nRecommendations: stop abx. We will sign off, please reconsult if needed.").status, "Signed off");

const note = "Diagnostic Results\n(11/24/2026 03:49 PST CT Chest for PE w/ Contrast)\n IMPRESSION:\n 1.  Negative study for pulmonary embolism.\n2.  Mild tree-in-bud opacity at the right lung base. [1]\n[1] CT Chest for PE w/ Contrast; Su DR, Ning 11/24/2026 03:49 PST\n\nAssessment/Plan\n1. Pneumonia";
const fr = P.imagingFromNote(note);
eq("report in admission note found", fr.map(x => [x.date, x.exam, x.mod]), [["2026-11-24", "CT Chest for PE w/ Contrast", "CT"]]);
eq("impression without footnote marker", /\[1\]|Su DR|Pneumonia/.test(fr[0].impression), false);
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
