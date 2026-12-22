// One-Page Summary tab: 5 collapsible cards, 2-column grid, per-patient collapse state, plain text. Run: node tests/test_one_page_summary.js
const fs = require("fs"), path = require("path");
const OPS = require("../js/one-page-summary.js");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
let bad = 0; const ok = (n, c, x) => { console.log((c ? "ok   " : "FAIL ") + n); if (!c) { bad++; if (x !== undefined) console.log("     ", JSON.stringify(x)); } };
const data = { meds: [{ name: "**ramipril**", dose: "5 mg", route: "PO", freq: "daily", dc: "Continue" }, { name: "metformin", dose: "500 mg", freq: "BID", dc: "Held" }],
  labs: [{ text: "Na 138 mmol/L (Dec 1)", abn: false }, { text: "K 5.6 mmol/L H (Dec 1)", abn: true }],
  imaging: [{ date: "2026-12-01", exam: "CXR", impression: "# Right lower lobe `consolidation`" }], problems: [{ text: "CAP", status: "Active", plan: "ceftriaxone" }, { text: "old", status: "Resolved" }], pmhx: ["HTN", "T2DM"] };
const s = OPS.build(data);
ok("5 sections in order", s.map((x) => x.key).join() === "problems,meds,labs,imaging,pmhx");
ok("abnormal lab first", s[2].lines[0].startsWith("K 5.6"));
ok("resolved problem skipped", s[0].lines.length === 1 && /^\[Active\] CAP — ceftriaxone/.test(s[0].lines[0]), s[0].lines);
const long = "Continue IV ceftriaxone for community acquired pneumonia and reassess oxygen needs tomorrow morning before any step down to oral therapy is considered by the team";
const al = OPS.autoOneLiner({ plan: long });
ok("auto one-liner cut at word boundary, <=141 chars, no mid-word", al.length <= 141 && al.endsWith("…") && long.startsWith(al.slice(0, -1)) && /\s/.test(long[al.length - 1]), al);
ok("auto one-liner uses first sentence", OPS.autoOneLiner({ plan: "Start lasix. Recheck BMP in AM." }) === "Start lasix");
ok("manual oneLiner wins", OPS.oneLiner({ plan: "x y", oneLiner: " Mine " }) === "Mine");
const lm = OPS.build({ meds: [{ id: "m1", name: "ceftriaxone", dose: "1 g", route: "IV", freq: "daily", dc: "Continue" }, { id: "m2", name: "metformin", dc: "Held" }], problems: [{ text: "CAP", status: "Active", plan: "abx", linkedMedIds: ["m1", "m2"] }] })[0].lines[0];
ok("linked meds with held marker", /Meds: ceftriaxone 1 g IV daily; metformin \(held\)/.test(lm), lm);
const off = OPS.build({ problems: [{ text: "CAP", status: "Active", plan: "abx", linkedMedIds: ["m1"] }], opts: { liners: false } })[0].lines[0];
ok("toggle off drops one-liner and meds", off === "[Active] CAP", off);
ok("toggle default ON", OPS.linersOn({}) && !OPS.linersOn({ summaryLiners: false }));
ok("held med labelled", /metformin.*\(Held\)/.test(s[1].lines[1]));
const empty = OPS.build({});
ok("empty fields say None recorded", empty.every((x) => x.lines.length === 1 && x.lines[0] === "None recorded"));
const t = OPS.text(s, "One-Page Summary: Test");
ok("copy text has no markdown symbols", !/[#*`]/.test(t) && /INPATIENT MEDICATIONS \(2\)/.test(t) && /PMHX \(2\)/.test(t), t);
const p = {};
ok("collapse state defaults open", OPS.KEYS.every((k) => !OPS.isCollapsed(p, k)));
OPS.toggle(p, "labs"); ok("toggle persists on patient", OPS.isCollapsed(p, "labs") && !OPS.isCollapsed(p, "meds") && p.summaryCollapsed.labs === true);
OPS.setAll(p, true); ok("collapse all", OPS.KEYS.every((k) => OPS.isCollapsed(p, k)));
OPS.setAll(p, false); ok("expand all", OPS.KEYS.every((k) => !OPS.isCollapsed(p, k)));
ok("tab wired (label, order, view, script)", /\['summary','One-Page Summary'\]/.test(html) && /PT_TAB_ORDER=\['notes','problems','meds','abx','admission','basics','summary'/.test(html) && /VIEWS\.summary=function/.test(html) && /js\/one-page-summary\.js/.test(html));
ok("2-column grid + stacks on narrow", /\.ops-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(html) && /@media \(max-width:900px\)\{\.ops-grid\{grid-template-columns:1fr\}/.test(html));
ok("Expand All / Collapse All / Copy buttons", /opsAll\(false\)">Expand All/.test(html) && /opsAll\(true\)">Collapse All/.test(html) && /Copy One-Page Summary/.test(html));
// render the view with stubs and check 5 toggleable cards, state preserved
const src = html.match(/function opsData\(p\)[\s\S]*?\/\* ---- end One-Page Summary tab ---- \*\//)[0];
const pt = { name: "A", admission: { meds: data.meds, problems: data.problems }, imaging: data.imaging, summaryCollapsed: {} };
const VIEWS = {}; let saved = 0;
const PM = require("../js/problem-meds.js");
const filt = [/const isHomeG=.*;/, /const kmMeds=.*;/, /const opsMeds=.*;/].map((re) => html.match(re)[0]).join("\n");
const api = new Function("OPS", "VIEWS", "sec", "esc", "labGroups", "labLine", "isAbn", "pmhxList", "curP", "save", "renderMain", "toast", "rwShow", "window", "navigator", "PM", "NOTMED",
  filt + "\n" + src + "\nreturn {opsToggle,opsAll,opsMeds,view:VIEWS.summary,opsText};")(OPS, VIEWS, (a, b) => b, (x) => String(x), () => [], () => "", () => false, () => ["HTN"], () => pt, () => { saved++; }, () => {}, () => {}, () => {}, { OPS, PM }, {}, PM, /^none$/i);
let h = api.view(pt);
const mix = { admission: { meds: [{ name: "a", group: "Inpatient", dc: "Continue" }, { name: "b", group: "Home medications" }, { name: "c", group: "Outpatient" }, { name: "d", group: "Inpatient", dc: "Stopped" },
  { name: "e", group: "Inpatient", dc: "Held" }, { name: "f", group: "Discontinued" }, { name: "g", group: "Documented by Hx" }, { name: "h", group: "" }] } };
ok("only active inpatient meds (ungrouped count, as for the star)", api.opsMeds(mix).map((m) => m.name).join() === "a,h", api.opsMeds(mix).map((m) => m.name));
ok("renders 5 cards, all expanded", (h.match(/class="ops-card"/g) || []).length === 5 && !/ops-card col/.test(h));
api.opsToggle("imaging"); h = api.view(pt);
ok("toggled card renders collapsed, others not; saved", (h.match(/ops-card col/g) || []).length === 1 && /ops-card col" data-ops="imaging"/.test(h) && saved === 1);
api.opsAll(true); ok("collapse all renders 5 collapsed", (api.view(pt).match(/ops-card col/g) || []).length === 5);
console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
