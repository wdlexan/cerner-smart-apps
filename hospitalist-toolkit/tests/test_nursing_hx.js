/* node tests/test_nursing_hx.js - Cerner "Admission History Adult" reader (js/nursing-hx.js) + its wiring in the Baseline & Social card. SYNTHETIC text only. */
const fs = require("fs"); global.window = global;
const BS = require("../js/baseline-sdoh.js"); global.BS = BS; const NH = require("../js/nursing-hx.js");
let fail = 0;
const eq = (n, g, w) => { const o = JSON.stringify(g) === JSON.stringify(w); if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + JSON.stringify(g) + (o ? "" : ", want " + JSON.stringify(w))); };
const SAMPLE = "Admission History Adult\nNurse, Sample - 02-Dec-2026 09:15 PST\nSocial/Family Details : Lives with spouse in a split-level house, 6 steps to the front door. Daughter lives nearby.\nRecorder: Nurse, Sample\nContributor System: PowerChart\nClimbing stairs? : Yes\nDo you rely on someone else for any of the following? : Yes\nBathing/dressing? : No\nMaking meals? : Yes\nBanking? : Yes\nPaying bills? : Yes\nLegal decisions? : No\nTransportation? : Yes\nNutrition Details : Meals on Wheels 3 days per week, SNOMED CT 12345\nMobility Details : Uses a cane indoors and a walker outdoors\nMobility Details Past 2 Weeks : Spouse assists with stairs and getting in and out of the tub\nDo you take more than 5 prescribed medications? : Yes\nDo you have difficulty taking your medications as prescribed? : Yes\nDelirium : No\nDementia : No\nDo you have memory problems? : Yes\nFelt sad or anxious? : Yes\nHave you fallen in the last 6 months? : Yes\nFalls Details : fell twice in the kitchen\nDo you drive? : No\nPotential for LLOS or ALC : Yes\nThings at home - worry/feel unsafe? : Yes\nLife Cycle Status: Active\nVocabulary: SNOMED CT\nRetail Pharmacy Name : Sooke Pharmasave\nPhone : 250-555-0142\nFax : 250-555-0143\nLocation : Sooke\nPain/Discomfort Details : Chronic low back pain, 4/10, worse with standing\nBladder incontinence? : Yes\nBowel problems? : No\nLast Tetanus : 2019\nInfluenza Vaccine Status : Received this season\nProcedure Dt/Tm : 14-Jun-2018 10:30\nProcedure Name : Total knee replacement, right\nComments : Uncomplicated, rehab at home\nAnesthesia Minutes : 95\nNurse, Sample - 02-Dec-2026\nProcedure Dt/Tm : 03-Mar-2004\nProcedure Name : Appendectomy\nComments : Laparoscopic\nRecorder: Nurse, Sample\n";
const r = parseCernerAdmissionHistory(SAMPLE), f = r.fields;
eq("living (spouse)", f.living, "With spouse/partner");
eq("home: Climbing stairs Yes + split-level, no railing stated", f.home, "Stairs (railing not documented)");
eq("care: Meals on Wheels + family assists", f.care, "Informal: Meals on Wheels + spouse/family assists");
eq("aid: walker (type not stated) beats cane", f.aid, "Walker (type not stated)");
eq("adl: IADL Yes answers, personal care No", [f.adl, r.adlYes], ["Independent ADLs / Family helps IADLs", ["meals", "banking", "bills", "transportation"]]);
eq("meds: difficulty taking medications", f.meds, "Needs help (difficulty taking meds)");
eq("cog: memory problems Yes", f.cog, "Mild cognitive impairment");
eq("falls: fell twice", f.falls, "Recurrent falls (≥ 2)");
eq("driving: No", f.driving, "Does not drive");
eq("flags: ALC, unsafe at home, sad/anxious, >5 meds", r.flags, { poly: true, mood: true, alc: true, unsafe: true });
eq("pharmacy name / phone / fax / town", r.pharmacy, { name: "Sooke Pharmasave", phone: "250-555-0142", fax: "250-555-0143", location: "Sooke" });
eq("pain + bladder/bowel Yes only", [r.pain, r.elimination], ["Chronic low back pain, 4/10, worse with standing", ["Bladder incontinence"]]);
eq("immunizations", r.immun, { tetanus: "2019", flu: "Received this season" });
eq("procedures: chronological, date + name + comment only", r.procedures, [{ dt: "03-Mar-2004", name: "Appendectomy", comments: "Laparoscopic" }, { dt: "14-Jun-2018 10:30", name: "Total knee replacement, right", comments: "Uncomplicated, rehab at home" }]);
const all = JSON.stringify(r);
eq("Cerner metadata never leaks into the output", /SNOMED|Recorder|Contributor|Life Cycle|Vocabulary|Anesthesia|Nurse, Sample/.test(all), false);
// other answers
const g = (t) => parseCernerAdmissionHistory(t).fields;
eq("lives alone + no falls + drives", [g("Social/Family Details : Lives alone in an apartment\nHave you fallen in the last 6 months? : No\nDo you drive? : Yes").living, g("Have you fallen in the last 6 months? : No").falls, g("Do you drive? : Yes").driving], ["Lives alone", "None", "Drives (no concerns)"]);
eq("falls Yes with no count = 1 fall; 3 times = recurrent", [g("Have you fallen in the last 6 months? : Yes").falls, g("Have you fallen in the last 6 months? : Yes 3 times").falls], ["1 fall", "Recurrent falls (≥ 2)"]);
eq("dementia Yes; all cognition No = Intact", [g("Dementia : Yes").cog, g("Delirium : No\nDementia : No\nMemory problems? : No").cog], ["Dementia", "Intact"]);
eq("handrail documented keeps the railing option", g("Social/Family Details : Split-level house, handrail on both sides\nClimbing stairs? : Yes").home, "Stairs (has railing)");
eq("everything No = fully independent, self-manages meds", [g("Bathing/dressing? : No\nMaking meals? : No\nBanking? : No").adl, g("Do you have difficulty taking your medications? : No").meds], ["Fully independent", "Self-manages"]);
eq("empty / unrelated text finds nothing and does not throw", [parseCernerAdmissionHistory("").found, parseCernerAdmissionHistory("hello world").found, parseCernerAdmissionHistory(null).found], [0, 0, 0]);
// apply / persistence in p.baseline
const p = { baseline: BS.blank(), basics: {}, admission: { raw: "", problems: [], meds: [] } };
p.baseline.nhxRaw = SAMPLE; const n = NH.apply(p, r);
eq("apply sets the 9 dropdown keys it found", [n, p.baseline.living, p.baseline.driving, p.baseline.nhx.pharmacy.location, p.baseline.nhx.procedures.length], [9, "With spouse/partner", "Does not drive", "Sooke", 2]);
eq("raw text kept; Clear empties box + strip, keeps dropdowns", (() => { const raw = p.baseline.nhxRaw.length > 100; NH.clear(p); return [raw, p.baseline.nhxRaw, p.baseline.nhx, p.baseline.living]; })(), [true, "", null, "With spouse/partner"]);
eq("old patient (no nhx keys) works", (() => { const q = { baseline: { sdoh: {} } }; NH.apply(q, parseCernerAdmissionHistory("Dementia : Yes")); return q.baseline.cog; })(), "Dementia");
// UI wiring
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const iHead = s.indexOf("A. Pre-admission functional baseline"), iBox = s.indexOf("Paste Nursing Admission Hx", iHead), iGrid = s.indexOf("class=\"bsgrid\"", iHead), iStrip = s.indexOf("${nhxStrip(p)}", iGrid);
eq("order in section A: heading, paste box, 9 dropdowns, summary strip", iHead > 0 && iHead < iBox && iBox < iGrid && iGrid < iStrip, true);
eq("box: 2 rows, placeholder, Extract + Clear buttons", /rows="2" placeholder="Paste Cerner 'Admission History Adult' text here\.\.\."/.test(s) && /nhxExtract\(\)">Extract Nursing Hx</.test(s) && /nhxClear\(\)">Clear</.test(s), true);
eq("main admission box untouched (still data-b=admission.raw)", /data-b="admission\.raw"/.test(s), true);

/* ---- free-text sentences (no "Question : Answer" lines) ---- */
const FT = "Lives independently in Victoria, son Brad lives nearby and call frequently. Otherwise independent for fer ADLs. Is an ex smoker and smoked for 30+ pack years. Has about maybe a glass of wine now and then. Is independent has no home care support. She does her own cooking and cleaning. She mobilizes with a walker. She does not drive anymore.";
const ft = parseCernerAdmissionHistory(FT);
eq("free text: all 5 dropdowns", ft.fields, { living: "Lives alone", care: "None", aid: "Walker (type not stated)", adl: "Fully independent", driving: "Does not drive" });
eq("free text: smoking / alcohol / family", ft.social, { smoking: "Ex-smoker, 30+ pack-years", alcohol: "Occasional (a glass of wine now and then)", family: "son Brad lives nearby and call frequently" });
const gf = (t) => parseCernerAdmissionHistory(t).fields;
eq("4-wheeled walker / rollator", [gf("She walks with a 4-wheeled walker.").aid, gf("Uses a rollator at home.").aid], ["4-Wheeled Walker (4WW)", "4-Wheeled Walker (4WW)"]);
eq("cane, wheelchair, independent", [gf("He ambulates with a cane.").aid, gf("Mobilizes with a wheelchair.").aid, gf("Walks independently.").aid], ["Cane", "Wheelchair / Scooter", "None (Independent)"]);
eq("negated walker is ignored", gf("She does not use a walker or cane.").aid, undefined);
eq("lives alone / by herself", [gf("Lives alone in an apartment.").living, gf("She lives by herself.").living], ["Lives alone", "Lives alone"]);
eq("independent ADLs, family helps shopping = IADL help option", gf("Independent for her ADLs. Daughter helps with shopping.").adl, "Independent ADLs / Family helps IADLs");
eq("not independent is ignored", gf("She is not independent for her ADLs.").adl, undefined);
eq("5 adult children", parseCernerAdmissionHistory("Has 5 adult children.").social.family, "5 adult children");
// Cerner Question : Answer lines still win over free text
const mix = parseCernerAdmissionHistory("Do you drive? : Yes\nSocial/Family Details : Lives with spouse\nShe does not drive anymore.");
eq("structured answer beats free-text sentence", [mix.fields.driving, mix.fields.living], ["Drives (no concerns)", "With spouse/partner"]);
// apply: a free-text guess never replaces a choice the user already made; social goes to the summary strip
const pp = { baseline: BS.blank() }; pp.baseline.aid = "Cane"; pp.baseline.living = "";
NH.apply(pp, ft);
eq("apply keeps manual aid, fills empty living", [pp.baseline.aid, pp.baseline.living, pp.baseline.adl], ["Cane", "Lives alone", "Fully independent"]);
eq("apply stores social in the strip data", pp.baseline.nhx.social.smoking, "Ex-smoker, 30+ pack-years");
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
