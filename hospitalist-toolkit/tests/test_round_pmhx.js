// PMHx tab logic from tools/round/index.html (parser stop headings, merge, promote, list / discharge feed). Run: node tests/test_round_pmhx.js
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const grab = (re) => { const m = html.match(re); if (!m) throw new Error("not found: " + re); return m[0]; };
const src = [grab(/const ABBR=[\s\S]*?\n(?=function abbr)/), grab(/function abbr\(t\)\{[^\n]*\n/), grab(/function headOnly\(t\)\{[^\n]*\n/),
  grab(/const PMHX_STOP=[\s\S]*?\/\* ---- end PMHx tab ---- \*\//).replace(/VIEWS\.pmhx=function[\s\S]*?\n(?=function pmhxEdit)/, "")].join("\n");
const trunc = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
const toasts = []; const toast = (m) => toasts.push(m); const S = { tab: "", view: "" }, curP = () => null, save = () => {}, renderMain = () => {}, window = { parent: null };
const api = new Function("trunc", "toast", "S", "curP", "save", "renderMain", "window", "document", "esc", src + "\nreturn {pmhxFromNote,pmhxClean,pmhxMerge,pmhxList,pmhxItems,pmhxSet,pmhxHas,pmhxFromAdmission,pmhxAutoFill,pmhxRefresh};")(trunc, toast, S, curP, save, renderMain, window, {}, (x) => x);
let bad = 0; const ok = (n, c, x) => { console.log((c ? "ok   " : "FAIL ") + n); if (!c) { bad++; if (x !== undefined) console.log("     ", JSON.stringify(x)); } };
const note = "HPI: 80M with SOB.\n\nPast Medical History:\n- HFrEF (EF 30%)\n- Paroxysmal AF\n- HTN\n- T2DM\n- CKD stage 3a\nMedications & Allergies:\nramipril 5 mg daily\nNKDA\nSocial: lives alone";
const a = api.pmhxFromNote(note);
ok("parses the list and stops at 'Medications & Allergies:'", a.length === 5 && !a.some((x) => /medications|allerg|ramipril|NKDA/i.test(x)), a);
ok("stops at a bare heading line and at markdown # headers", JSON.stringify(api.pmhxFromNote("PMHx\nHTN\nGERD\nAllergies\nPenicillin")) === JSON.stringify(["HTN", "GERD"]) && api.pmhxFromNote("## PMHx\nHTN\nAF\n## Medications\nramipril").join() === "HTN,AF");
ok("stops at Home Meds / Family / Physical Exam / Vitals / Investigations", ["Home Meds", "Family history", "Physical Exam", "Vitals", "Investigations"].every((h) => api.pmhxFromNote("PMHx: HTN; AF\n" + h + ":\nxyz").join() === "HTN,AF" || api.pmhxFromNote("Past medical history\nHTN\nAF\n" + h + "\nxyz").join() === "HTN,AF"));
ok("inline 'PMHx: a; b, c' works, prose 'medical history reviewed' does not", api.pmhxFromNote("PMHx: HTN; Paroxysmal AF, T2DM").join() === "HTN,Paroxysmal AF,T2DM" && api.pmhxFromNote("Medical history reviewed with the family.\nHTN").length === 0);
ok("'Medications & Allergies' is never a condition", api.pmhxClean(["HTN", "Medications & Allergies", "Allergies", "Medications and Allergies"]).join() === "HTN");
ok("no PMHx section: empty", api.pmhxFromNote("HPI: SOB").length === 0);
const p = { admission: { raw: note, summary: "PMHx: Medications & Allergies; HTN", problems: [{ text: "Acute HFrEF exacerbation" }] }, pmhxList: undefined };
ok("list reads the admission note until a list is saved", api.pmhxList(p).join() === a.join() && api.pmhxItems(p, {}).join() === a.join());
ok("stale summary text is cleaned when the note has no section", api.pmhxItems({ admission: { raw: "", summary: "PMHx: Medications & Allergies; HTN" } }, { pmhx: "" }).join() === "HTN");
api.pmhxSet(p, ["HFrEF", "Paroxysmal AF", "HTN", "T2DM", "Stage 3a CKD"], false);
ok("saved list wins and joins with ' · '", api.pmhxItems(p, {}).join(" · ") === "HFrEF · Paroxysmal AF · HTN · T2DM · Stage 3a CKD" && /^PMHx: HFrEF; Paroxysmal AF/.test(p.admission.summary), p.admission.summary);
ok("empty saved list stays empty (no fall back to the note)", (() => { const q = { admission: { raw: note, summary: "" } }; api.pmhxSet(q, [], false); return api.pmhxItems(q, {}).length === 0; })());
ok("merge keeps your lines, adds new ones, ignores duplicates", api.pmhxMerge(["HTN", "GERD"], ["htn", "AF"], ["Gerd", "COPD"]).join() === "HTN,GERD,AF,COPD");
ok("promote check: a problem already in PMHx is detected", api.pmhxHas(p, "HTN") && !api.pmhxHas(p, "Pneumonia"));
ok("manual lines are kept as typed (raw)", api.pmhxClean(["HTN (on ramipril)", "  - T2DM, diet controlled"], true).join("|") === "HTN (on ramipril)|T2DM, diet controlled");
(async () => {
  const q = { admission: { raw: note, summary: "" }, pmhxList: undefined, pmhxAuto: undefined };
  api.pmhxAutoFill(q); ok("auto-fill from the admission note", q.pmhxList.length === 5 && q.pmhxAuto === true, q);
  const e = { admission: { raw: "", summary: "" }, pmhxList: ["Mine"], pmhxAuto: false }; api.pmhxAutoFill(e); ok("auto-fill never overwrites an edited list", e.pmhxList.join() === "Mine");
  console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
})();
