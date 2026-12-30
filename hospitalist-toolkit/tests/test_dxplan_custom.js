// node tests/test_dxplan_custom.js - Dx Plan pasted / edited plans: parser, storage, backup, search, copy, notebook ticks
const assert = require("assert"), fs = require("fs");
const store = {}; global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
const DP = require("../js/dx-plan.js"), CU = require("../js/dx-plan-custom.js");
const G = JSON.parse(fs.readFileSync(__dirname + "/../data/guidelines.json", "utf8"));

const text = `CIRRHOSIS
Severity: Child-Pugh [A/B/C]

Baseline Workup & Monitoring
- Labs: CBC, INR

1. Ascites & Spontaneous Bacterial Peritonitis (SBP)
q48h review
• Diagnostic paracentesis (before antibiotics); send cell count
* Sodium restriction
Investigations:
- Ascitic fluid culture`;
const d = CU.parse(text, "Cirrhosis");
assert.deepStrictEqual(d.sections.map((s) => [s.title, s.type, s.items.length]), [["Baseline Workup & Monitoring", "therapy", 1], ["1. Ascites & Spontaneous Bacterial Peritonitis (SBP)", "therapy", 2], ["Investigations", "test", 1]]);
assert.strictEqual(d.note, "Severity: Child-Pugh [A/B/C]");
assert.strictEqual(d.sections[1].note, "q48h review");
assert.strictEqual(CU.parse("- a\n- b", "X").sections[0].title, "Plan");

const id = CU.saveCustom("", d, "liver failure, cirrhosis");
let list = CU.merge(G);
assert(list.length === G.length + 1 && DP.search(list, "cirrhosis").some((g) => g.id === id) && !DP.search(list, "paracentesis").some((g) => g.id === id) && DP.mentions(list, "paracentesis").some((g) => g.id === id));
const g = list[list.length - 1], copy = CU.planText(g, null);
assert(copy.includes("(before antibiotics); send cell count") === false && copy.includes("before antibiotics; send cell count") && copy.includes(DP.BADGE));

/* ticks: the bracketed words are kept, and a ";" in an item still unticks cleanly */
const p = { admitDate: "2026-12-27", notes: [], pending: [], tasks: [], admission: { problems: [{ text: "Cirrhosis", status: "Active", plan: "" }] }, noteDraft: { text: "" } };
const op = { g: { id, name: g.name, aliases: g.aliases, keepText: true }, kind: "therapy", item: d.sections[1].items[0] };
assert.strictEqual(DP.setItem(p, Object.assign({ on: true }, op), "2026-12-27"), "added");
assert.strictEqual(p.admission.problems[0].plan, "Diagnostic paracentesis, before antibiotics, send cell count");
assert.strictEqual(DP.itemState(p, op.g, "therapy", op.item), "own");
assert.strictEqual(DP.setItem(p, Object.assign({ on: false }, op), "2026-12-27"), "removed");
assert.strictEqual(p.admission.problems[0].plan, "");

/* built-in override: saved, flagged, searchable by the new and old name, reset; an unchanged save stores nothing */
const cap = G.find((x) => x.id === "cap"), doc = CU.toDoc(cap);
CU.saveOverride(cap, doc); assert.deepStrictEqual(CU.overrides(), {});
doc.title = "My CAP plan"; doc.sections[0].items.push("Zebrafish check");
CU.saveOverride(cap, doc);
const e = CU.merge(G).find((x) => x.id === "cap");
assert(e.edited && e.name === "My CAP plan" && e.aliases.includes(cap.name));
assert(DP.mentions(CU.merge(G), "zebrafish")[0].id === "cap" && CU.planText(e, null).includes("- Zebrafish check") && CU.planText(e, null).includes("Edited locally"));
assert(DP.match(CU.merge(G), [{ text: "CAP", source: "notebook" }]).some((m) => m.id === "cap"));

/* the built-in cirrhosis card: sections, test items, edit and reset */
const ci = CU.merge(G).find((x) => x.id === "cirrhosis");
assert(!ci.edited && ci.doc.sections.length === 6 && ci.doc.sections[0].tests.length === 3 && ci.doc.sections[1].safe.length === 1);
assert(!CU.planText(ci, null).includes("Edited locally"));
const cd = CU.toDoc(G.find((x) => x.id === "cirrhosis")); CU.saveOverride(G.find((x) => x.id === "cirrhosis"), cd); assert(!CU.overrides().cirrhosis);
/* backup round trip; rubbish is refused or dropped */
const backup = CU.exportJson();
CU.resetOverride("cap"); CU.removeCustom(id);
assert(CU.merge(G).length === G.length && !CU.merge(G).some((x) => x.edited));
assert(CU.applyImport(CU.readImport(backup)) && CU.merge(G).length === G.length + 1 && CU.overrides().cap.title === "My CAP plan");
assert.strictEqual(CU.readImport("{}"), null);
assert.strictEqual(CU.readImport("nope"), null);
assert.deepStrictEqual(CU.readImport('{"app":"dxplan","overrides":{"__proto__":{"title":"x","sections":[]}},"custom":[{"id":"cap","doc":{"title":"x","sections":[]}}]}'), { overrides: {}, custom: [] });
store[CU.CKEY] = "{bad"; assert.strictEqual(CU.custom().length, 0);
/* Gemini: the prompt carries no identifiers; the answer parses; the download matches guidelines.json and re-imports */
const meta = { name: "Jane Doe", mrn: "1234567", phn: "9123456789", dob: "1950-02-03" };
const term = CU.safeTerm("Jane Doe's mesenteric ischemia MRN 1234567 PHN 9123 456 789 DOB 1950-02-03 76F", meta);
assert.strictEqual(term, "mesenteric ischemia", term);
assert(CU.geminiPrompt(term).includes("Dx Plan for mesenteric ischemia tailored to Canadian/BC practice") && CU.safeTerm("type 2 diabetes", meta) === "type 2 diabetes");
const answer = "```\nTitle: Acute Mesenteric Ischemia\nKeywords: [mesenteric ischemia, AP]\n**1. Immediate Workup Tests:**\n- Lipase\n2. Empiric Therapy / Management:\n* Treat: Lactated Ringer's (goal directed)\n3. Monitoring & Consults:\n- Urine output\n4. Discharge / Follow-up & Safety Flags:\n- Eating\n```";
const r = CU.parseGemini(answer, "mesenteric ischemia");
assert(r.doc.title === "Acute Mesenteric Ischemia" && r.keywords.join() === "mesenteric ischemia,AP" && r.doc.sections.length === 4 && r.doc.sections[0].type === "test");
assert(!/\*|Treat:|```/.test(JSON.stringify(r.doc)));
const out = CU.toGuideline(r.doc, r.keywords, true);
assert(out.id === "acute-mesenteric-ischemia" && out.workup_immediate[0] === "Lipase" && out.severity_branches[0].first_line_options.length === 1 && out.monitoring[0] === "Urine output" && out.discharge_criteria[0] === "Eating");
Object.keys(G[0]).forEach((k) => assert(k in out, "guidelines.json key " + k));
delete store[CU.CKEY]; delete store[CU.OKEY];
assert(CU.applyImport(CU.readImport(JSON.stringify(out))) && CU.applyImport(CU.readImport(JSON.stringify(out))));
const im = CU.merge(G).filter((x) => x.custom);
assert(im.length === 1 && im[0].ai && im[0].doc.sections.length === 4 && CU.planText(im[0], null).includes("not verified"));
const { dxplan_sections, ...plain } = out;
assert(CU.readImport(JSON.stringify([plain])).custom[0].doc.sections.length > 3);
/* ---------- rationale ("why"): stored beside the items, backed up, never in any exported text ---------- */
{
  const cap = CU.merge(G).find((x) => x.id === "cap"), label = DP.options(cap.doc ? cap.doc.sections[0] : cap.severity_branches[0], cap.doc ? "items" : "first_line_options")[0] || cap.doc.sections[0].items[0];
  const WHY = "ZZWHY r/o GB wall thickening";
  assert(CU.setRationale("cap", label, "  " + WHY + " ") && CU.rationale("cap", label) === WHY && CU.rationale("cap", "other order") === "" && CU.rationale("uti", label) === "");
  const merged = CU.merge(G).find((x) => x.id === "cap");
  const p = { id: "w", admitDate: "2026-12-28", admission: { problems: [{ text: "CAP", status: "Active", plan: "" }] } };
  ["therapy", "test"].forEach((kind, i) => DP.setItem(p, { g: merged, kind, item: i ? "U/S abd" : label, on: true }, "2026-12-28"));
  CU.setRationale("cap", "U/S abd", WHY);
  const texts = [JSON.stringify(p), JSON.stringify(merged), DP.planText(merged, null), CU.planText(Object.assign({}, merged, { doc: CU.toDoc(merged) }), null), DP.oePrompt({ term: merged.name, meta: {} }), CU.geminiPrompt(merged.name), JSON.stringify(CU.toGuideline(CU.toDoc(merged), [], false))];
  assert(texts.every((t) => !t.includes("ZZWHY")), "rationale stays out of notes, tasks and prompts, and of copied text");
  const copied = [DP.planText(G.find((x) => x.id === "cap"), null), CU.planText(Object.assign({}, merged, { doc: CU.toDoc(merged) }), null)];
  assert(copied.every((t) => t.length > 100 && !/Why:|ZZWHY/.test(t)), "copied plan has no why");
  const backup = CU.exportJson();
  assert(CU.setRationale("cap", label, "") && CU.rationale("cap", label) === "");
  assert(CU.applyImport(CU.readImport(backup)) && CU.rationale("cap", label) === WHY);
  assert(CU.applyImport(CU.readImport('{"app":"dxplan","overrides":{},"custom":[]}')) && CU.rationale("cap", label) === WHY, "a backup without rationales still imports");
}
/* { text, why } items: accepted from storage, save and import; kept as strings, why moved to the rationale store */
{
  const obj = { title: "Obj", sections: [{ id: "s0", type: "therapy", title: "T", items: ["plain", { text: "with", why: "because" }, { text: "blank", why: "" }], safe: [] }] };
  store[CU.CKEY] = JSON.stringify([{ id: "custom-obj", keywords: [], doc: obj }]);
  assert.deepStrictEqual(CU.custom()[0].doc.sections[0].items, ["plain", "with", "blank"]);
  assert(CU.rationale("custom-obj", "with") === "because" && CU.rationale("custom-obj", "plain") === "" && !store[CU.CKEY].includes('"why"'));
  const id = CU.saveCustom("", obj, "x"); assert(CU.rationale(id, "with") === "because");
  const im = CU.readImport(JSON.stringify({ app: "dxplan", custom: [{ id: "custom-imp", doc: obj }] }));
  assert(im.rationale["custom-imp"].with === "because" && im.custom[0].doc.sections[0].items[1] === "with");
  /* notebook file backup: restores into an empty browser, never over existing plans on an automatic load */
  const file = CU.backup(); Object.keys(store).forEach((k) => delete store[k]);
  assert(CU.backup() === null && CU.restore(file, true) && CU.rationale(id, "with") === "because");
  CU.setRationale(id, "with", "local"); assert(!CU.restore(file, true) && CU.rationale(id, "with") === "local");
}
/* "[ ] order || Why: rationale" in pasted text, and whys inside a built-in guideline's JSON */
{
  const d = CU.parse("Plan:\n[ ] Lipase || Why: confirm diagnosis\n- CT abd || why:\n- [ ] Fluids", "P");
  assert.deepStrictEqual(d.sections[0].items, [{ text: "Lipase", why: "confirm diagnosis" }, "CT abd", "Fluids"]);
  const id = CU.saveCustom("", d, "p");
  assert(CU.custom().find((c) => c.id === id).doc.sections[0].items.join() === "Lipase,CT abd,Fluids" && CU.rationale(id, "Lipase") === "confirm diagnosis");
  const out = CU.toGuideline(d, ["p"], true);
  assert(out.workup.concat(out.severity_branches.map((b) => b.first_line)).join().indexOf("Why") < 0 && CU.readImport(JSON.stringify(out)).rationale[CU.readImport(JSON.stringify(out)).custom[0].id].Lipase === "confirm diagnosis");
  const base = { id: "zz", name: "ZZ", source: "s", severity_branches: [{ label: "x", first_line_options: [{ text: "Drug A", why: "first" }] }], monitoring: ["Weights || Why: volume"], discharge_criteria: [] };
  const g = CU.merge([base]).find((x) => x.id === "zz");
  assert(g.monitoring[0] === "Weights" && DP.options(g.severity_branches[0], "first_line_options")[0] === "Drug A" && CU.rationale("zz", "Drug A") === "first" && CU.rationale("zz", "Weights") === "volume");
  assert(!DP.planText(g, null).includes("Why") && !DP.planText(g, null).includes("||"));
  CU.setRationale("zz", "Drug A", ""); assert(CU.rationale("zz", "Drug A") === "", "a built-in why can be cleared");
  const p = { id: "w2", admitDate: "2026-12-28", admission: { problems: [{ text: "ZZ", status: "Active", plan: "" }] } };
  DP.setItem(p, { g: g, kind: "test", item: "Weights", on: true }, "2026-12-28");
  assert(!/volume|Why/.test(JSON.stringify(p)), "ticks carry the text only");
}
/* section paragraph (notes / paragraph): line breaks kept through save, backup and bundle; why stays out of copied text */
{
  const B = require("../js/bundle-loader.js");
  const doc = { title: "Para", sections: [{ id: "s0", title: "T", note: "5 days", paragraph: "First line || Why: ZZWHY\n\n- pearl two", items: ["order"] }, { id: "s1", title: "U", items: ["x"] }] };
  const c = CU.cleanDoc(doc);
  assert(c.sections[0].notes === doc.sections[0].paragraph && !("paragraph" in c.sections[0]) && !("notes" in c.sections[1]));
  const id = CU.saveCustom("", doc, "para"), file = CU.exportJson();
  CU.removeCustom(id); assert(CU.applyImport(CU.readImport(file)));
  const g = CU.merge(G).find((x) => x.id === id);
  assert(g.doc.sections[0].notes === c.sections[0].notes && DP.mentions(CU.merge(G), "pearl two").some((x) => x.id === id));
  for (const copied of [CU.planText(g, null), DP.planText({ name: "P", source: "s", last_reviewed: "x", sections: g.doc.sections }, null)]) assert(copied.includes("First line\n") && copied.includes("pearl two") && !/Why|ZZWHY/.test(copied), copied);
  const bundle = (notes) => ({ schemaVersion: 1, exportedAt: "2026-12-30", dxPlans: [{ title: "P", sections: [{ title: "T", notes, items: ["a || Why: b"] }] }] });
  assert.deepStrictEqual(B.check(bundle("text")).errors, []);
  assert(B.check(bundle(["no"])).errors[0].includes("notes should be string"));
}
console.log("ok: dx plan custom plans and edits");
