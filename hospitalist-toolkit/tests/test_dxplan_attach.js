// node tests/test_dxplan_attach.js - reference PDFs on a Dx Plan: metadata only, built-in text not frozen, import / bundle / copy behaviour
const assert = require("assert"), fs = require("fs"), path = require("path");
const store = {};
global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
const DP = require("../js/dx-plan.js"), CU = require("../js/dx-plan-custom.js"), BL = require("../js/bundle-loader.js"), FL = require("../js/dx-plan-files.js");
const G = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/guidelines.json"), "utf8"));
const link = { id: "a1", name: "Example Guideline.pdf", type: "pdf", source: "url", url: "https://example.org/g.pdf", size: 123456, addedAt: "2026-12-30T00:00:00Z" };
const local = { id: "a2", name: "Order set.pdf", type: "pdf", source: "local-idb", size: 2048, addedAt: "2026-12-30T00:00:00Z" };

/* shape: defaults to [], unsafe links and file bytes never get in */
assert.deepStrictEqual(CU.cleanDoc({ title: "x", sections: [] }).attachments, []);
const bad = CU.cleanAttachments([link, local, { id: "j", name: "x", url: "javascript:alert(1)" }, { id: "d", name: "x", url: "data:application/pdf;base64,AAAA" }, { id: "n", name: "no link" },
  Object.assign({}, local, { id: "a3", data: "JVBERi0x", url: "blob:x" }), link]);
assert.deepStrictEqual(bad.map((a) => a.id), ["a1", "a2", "a3"]);
assert(!("data" in bad[2]) && !("url" in bad[2]));
assert.strictEqual(CU.cleanAttachments([{ id: "g", name: "x", url: "https://drive.google.com/file/d/1/view" }])[0].source, "drive");

/* attaching to a built-in does not turn it into an edited copy, so later guideline updates still show */
const cap = G.find((g) => g.id === "cap"), doc = CU.toDoc(cap);
doc.attachments = [link];
assert(CU.saveOverride(cap, doc));
const changed = JSON.parse(JSON.stringify(G)); changed.find((g) => g.id === "cap").monitoring.push("New repo line");
let card = CU.merge(changed).find((g) => g.id === "cap");
assert(!card.edited && !card.doc && card.monitoring.includes("New repo line"));
assert.deepStrictEqual(CU.toDoc(card).attachments, [link]);
const sec = CU.merge(G).find((g) => g.id === "cirrhosis"), sd = JSON.parse(JSON.stringify(sec.doc)); sd.attachments = [local];
CU.saveOverride(G.find((g) => g.id === "cirrhosis"), sd);
card = CU.merge(G).find((g) => g.id === "cirrhosis");
assert(!card.edited && card.doc.attachments[0].id === "a2");
assert.deepStrictEqual(CU.localFileIds(), ["a2"]);

/* text edit + attachment, then reset: text goes back, the PDF stays; removing the last one clears the override */
doc.title = "My CAP"; CU.saveOverride(cap, doc);
assert(CU.merge(G).find((g) => g.id === "cap").edited);
CU.resetOverride("cap");
card = CU.merge(G).find((g) => g.id === "cap");
assert(!card.edited && card.name === cap.name && card.attachments.length === 1);
CU.saveOverride(cap, CU.toDoc(cap));
assert(!CU.overrides().cap);

/* attachments never reach copied text */
for (const g of CU.merge(G).filter((x) => x.id === "cirrhosis")) assert(!CU.planText(g, null).includes("Order set.pdf"));
assert(!DP.search(CU.merge(G), "Order set.pdf").length);

/* pasted plans: kept through storage, backup, merged duplicates, and an older file without attachments */
const pd = CU.parse("Plan:\n- Paracentesis || Why: rule out SBP", "Ascites"); pd.attachments = [link];
const id = CU.saveCustom("", pd, "ascites");
const backup = CU.exportJson();
assert(!/base64|JVBER/.test(backup) && JSON.parse(backup).custom[0].doc.attachments[0].url === link.url);
const old = JSON.parse(backup); old.custom.forEach((c) => delete c.doc.attachments);
assert(CU.applyImport(CU.readImport(JSON.stringify(old))));
assert.strictEqual(CU.custom().find((c) => c.id === id).doc.attachments.length, 1);
const twin = CU.parse("Plan:\n- Albumin", "ascites"); twin.attachments = [local];
CU.saveCustom("", twin, "");
assert.deepStrictEqual(CU.merge(G).find((g) => /^ascites$/i.test(g.name)).doc.attachments.map((a) => a.id).sort(), ["a1", "a2"]);

/* bundles: attachments load, unusable ones are warned about, the why rules are unchanged */
const bundle = { schemaVersion: 1, exportedAt: "2026-12-30", dxPlans: [{ id: "b1", title: "Bundle plan", items: ["Order one || Why: reason"], attachments: [link, { id: "z", name: "z", url: "ftp://x" }] }] };
const r = BL.check(bundle, {});
assert(!r.errors.length && !r.why.length && r.warnings.some((w) => /1 attachment\(s\) that will be skipped/.test(w)));
BL.load(bundle, { storage: global.localStorage, state: { patients: [] }, template: () => ({}), now: new Date() });
assert.deepStrictEqual(CU.custom().find((c) => c.id === "custom-b1").doc.attachments, [link]);
assert.strictEqual(CU.rationale("custom-b1", "Order one"), "reason");

/* local files: only real .pdf files */
const file = (name, text, n) => ({ name, size: n || text.length, slice: () => ({ text: async () => text }) });
(async () => {
  assert.strictEqual(await FL.check(file("a.PDF", "%PDF-1.7")), "");
  assert(/Only .pdf/.test(await FL.check(file("a.docx", "%PDF-"))));
  assert(/not a PDF/.test(await FL.check(file("a.pdf", "<html>"))));
  assert(/over/.test(await FL.check(file("a.pdf", "%PDF-", FL.MAX + 1))));
  assert.strictEqual(FL.size(123456), "121 KB");
  let sent; global.GD_FOLDER = "folder1"; global.gdApi = async (url, opt) => { sent = await opt.body.text(); return { id: "f9" }; };
  assert.strictEqual(await FL.upload("Order set.pdf", new Blob(["%PDF-1.7"])), "https://drive.google.com/file/d/f9/view");
  assert(sent.includes('"parents":["folder1"]') && sent.includes("%PDF-1.7"));
  console.log("ok: dx plan attachments");
})().catch((e) => { console.error(e); process.exit(1); });
