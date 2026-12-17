// My Pearls: storage, merge by newer updatedAt, tombstones, search, Markdown, sync via clinical-pearls getSyncState/importJSON.  Run: node tests/test_my_pearls.js
const assert = require("assert");
const MP = require("../js/my-pearls.js"); global.TKMyPearls = MP;
const CP = require("../js/clinical-pearls.js");
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log("ok  ", m); };
MP._reset();
let r = MP.add({ targetType: "tool", targetId: "chf", targetLabel: "Heart failure (CHF)", siteTag: "VGH", text: "- weigh daily\n- check K" });
ok(r.ok && r.pearl.source === "user" && r.pearl.siteTag === "VGH" && /^\d{4}-/.test(r.pearl.updatedAt), "add stores the schema (id, targetType, targetId, targetLabel, siteTag, text, updatedAt)");
ok(!MP.add({ targetType: "tool", targetId: "chf", text: "  " }).ok, "empty text is refused");
const c = MP.add({ targetType: "condition", targetId: "COPD", targetLabel: "COPD", text: "check inhaler technique" }).pearl;
ok(c.targetId === "copd" && c.siteTag === "All", "ids are slugged, site defaults to All");
ok(MP.forTarget("tool", "chf").length === 1 && MP.forTarget("condition", "chf").length === 0, "forTarget separates tool and condition");
ok(MP.search({ q: "inhaler" }).length === 1 && MP.search({ q: "vgh" }).length === 1 && MP.search({ type: "tool" }).length === 1, "search by keyword, site tag, category");
ok(MP.search({ site: "RJH" }).length === 1 && MP.search({ site: "VGH" }).length === 2, "site filter: an 'All' pearl shows under every site");
ok(/## Tools \/ apps[\s\S]*### Heart failure[\s\S]*- weigh daily\n- check K _\[VGH\]_/.test(MP.toMarkdown()), "Markdown groups by type and topic, bullets, site tag");
// merge: newer wins, older ignored, tombstone beats older live copy
const base = MP.raw().find((p) => p.id === c.id), newer = Object.assign({}, base, { text: "newer text", updatedAt: new Date(Date.parse(base.updatedAt) + 5000).toISOString() });
let m = MP.merge([newer]); ok(m.updated === 1 && MP.byId(c.id).text === "newer text", "merge: newer updatedAt overwrites");
m = MP.merge([Object.assign({}, base, { text: "older", updatedAt: "2020-01-01T00:00:00.000Z" })]); ok(m.skipped === 1 && MP.byId(c.id).text === "newer text", "merge: older copy is ignored");
m = MP.merge([{ id: "x-1", targetType: "general", text: "new one", updatedAt: "2026-01-01T00:00:00Z" }]); ok(m.added === 1 && MP.all().length === 3, "merge adds unknown ids");
MP.remove("x-1"); m = MP.merge([{ id: "x-1", targetType: "general", text: "new one", updatedAt: "2026-01-01T00:00:00Z" }]);
ok(MP.all().length === 2 && m.added === 0, "a deleted pearl is not resurrected by an older copy");
ok(MP.merge("not json").error && MP.merge({ foo: 1 }).error, "bad import is reported");
ok(JSON.parse(MP.exportJSON()).userNotes.length === MP.raw().length && MP.BACKUP_NAME === "my-pearls-backup.json", "export holds userNotes");
// legacy key untouched; clinical-pearls sync carries userNotes
CP._reset && 0;
const st = CP.getSyncState(); ok(Array.isArray(st.userNotes) && st.userNotes.length === MP.raw().length && Array.isArray(st.custom), "getSyncState carries userNotes next to the custom pearls");
const snap = JSON.parse(JSON.stringify(st)); MP._reset();
const ir = CP.importJSON(snap); ok(MP.all().length === 2 && ir.notes.added === 2 && !ir.error, "importJSON of a sync state restores userNotes");
ok(CP.importJSON([]).error === undefined, "plain array import still works");
// conditions from active problems
const mc = MP.matchConditions(["Acute on chronic CHF", "hypertension"], [{ id: "chf", title: "CHF Template", keywords: ["chf", "heart failure"] }, { id: "uti", title: "UTI", keywords: ["uti"] }]);
ok(mc.length === 1 && mc[0].targetId === "chf" && mc[0].targetLabel === "CHF", "matchConditions maps problems to template ids");
// plain-text copy: no Markdown marks / bullets, no empty parts
ok(MP.toPlain({ targetLabel: "CHF", text: "## Weigh **daily**\n- hold ARNI\n\n* check K" }) === "[CHF] Weigh daily\nhold ARNI\ncheck K", "toPlain strips Markdown and bullets, drops blank lines");
ok(MP.toPlain({ targetLabel: "", text: "  - only body " }) === "only body" && MP.toPlain({ targetLabel: "X", text: " " }) === "", "toPlain omits an empty label and returns nothing for an empty body");
ok(MP.toPlainList([{ targetLabel: "A", text: "x" }, { targetLabel: "B", text: "" }, { targetLabel: "C", text: "z" }]) === "[A] x\n\n[C] z", "toPlainList joins with one blank line and skips empty pearls");
console.log("\nall passed (" + n + ")");
