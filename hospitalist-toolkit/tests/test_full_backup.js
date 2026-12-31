// node tests/test_full_backup.js  — full toolkit backup: what is collected, secrets left out, restore round trip, upload choice
const assert = require("assert");
const B = require("../js/full-backup.js");
const mkStore = (init) => { const m = Object.assign({}, init); return { m, get length() { return Object.keys(m).length; }, key: (i) => Object.keys(m)[i],
  getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; };
const mkDb = (init) => { const d = Object.assign({ images: [], dxFiles: [], handouts: [] }, init); return { d, all: async (n) => d[n], put: async (n, rows) => { d[n] = d[n].filter((x) => !rows.some((r) => r.key === x.key)).concat(rows); } }; };
const img = (id, cat) => ({ key: id, value: { id, cat, at: 1, caption: "c", data: "data:image/webp;base64,AA" } });

(async () => {
  const src = mkStore({
    "rounding-notebook-v1": JSON.stringify({ savedAt: 5, patients: [{ id: "p1", meds: "x" }, { id: "p2" }], settings: { apiKey: "zzz", weekStart: "" } }),
    dxplan_overrides_v1: '{"chf":{}}', dxplan_custom_plans_v1: '[{"id":"custom-a"}]', dxplan_rationale_v1: '{"chf":{"a":"b"}}',
    tk_dxplan_reflinks_v1: '{"chf":[{"url":"onenote:abc"}]}', "consult-contacts": "Dr X | Cards", tk_token_usage_v1: "{}",
    tk_gdrive_client_id: "id", tk_gdrive_token: "t", tk_gdrive_file_id: "f", tk_preceptor_field_notes_v1: "{}", "rounding-notebook-v1-before-open": "{}",
    some_cfg: "ya29.secret"
  });
  const srcDb = mkDb({ images: [img("i1", "dx:chf"), img("i2", "finding:renal")], dxFiles: [{ key: "att-1", value: new Blob(["%PDF-1"], { type: "application/pdf" }) }],
    handouts: [{ key: "h1", value: { id: "h1", title: "T", file: new Blob(["abc"], { type: "application/pdf" }) } }] });
  const b = await B.build({ storage: src, db: srcDb });
  const text = JSON.stringify(b);
  assert.ok(B.isBackup(text));
  assert.ok(!B.isBackup('{"app":"rounding-notebook","data":{}}'));
  assert.deepStrictEqual(Object.keys(b.localStorage).sort(), ["consult-contacts", "dxplan_custom_plans_v1", "dxplan_overrides_v1", "dxplan_rationale_v1", "rounding-notebook-v1", "tk_dxplan_reflinks_v1", "tk_token_usage_v1"]);
  assert.ok(!text.includes("zzz") && !text.includes("ya29"), "secrets stripped");
  assert.strictEqual(B.describe(b), "2 patients, 2 Dx Plans, 2 images, 2 PDFs");

  const dst = mkStore({ "rounding-notebook-v1": '{"patients":[]}', keep: "me" }), dstDb = mkDb();
  const parsed = B.parse(text);
  parsed.localStorage.tk_gdrive_client_id = "planted";
  await B.restore(parsed, { storage: dst, db: dstDb, now: new Date(1000) });
  assert.strictEqual(dst.m.keep, "me");
  assert.ok(!("tk_gdrive_client_id" in dst.m), "auth keys are never restored");
  assert.strictEqual(JSON.parse(dst.m["rounding-notebook-v1"]).savedAt, 1000);
  assert.strictEqual(JSON.parse(dst.m["rounding-notebook-v1"]).patients.length, 2);
  assert.strictEqual(dst.m["rounding-notebook-v1-before-restore"], '{"patients":[]}');
  assert.deepStrictEqual(dstDb.d.images.map((x) => x.value.cat), ["dx:chf", "finding:renal"]);
  assert.strictEqual(await dstDb.d.dxFiles[0].value.text(), "%PDF-1");
  assert.strictEqual(await dstDb.d.handouts[0].value.file.text(), "abc");

  // a failed write puts localStorage back
  const full = mkStore({ "consult-contacts": "old" }), set = full.setItem;
  full.setItem = (k, v) => { if (k === "tk_token_usage_v1") throw new Error("quota"); set(k, v); };
  await assert.rejects(B.restore(B.parse(text), { storage: full, db: mkDb() }), /Saved data was not changed/);
  assert.deepStrictEqual(Object.assign({}, full.m), { "consult-contacts": "old" });
  assert.throws(() => B.parse('{"app":"hospitalist-toolkit-backup","schemaVersion":9}'), /schema 9/);

  // names
  assert.strictEqual(B.defaultName(new Date(2026, 0, 5)), "hospitalist-toolkit-backup-2026-01-05.json");
  assert.strictEqual(B.fileName(" a/b .json "), "a b.json");
  assert.ok(B.reserved("Rounding-Notebook.json"));

  // small files go multipart, large ones resumable
  const calls = [];
  globalThis.GD_FOLDER = "F";
  globalThis.gdApi = async (url, o) => { calls.push([o.method, url]); return {}; };
  globalThis.gdToken = async () => "tok";
  globalThis.fetch = async (url) => { calls.push(["POST", url]); return { ok: true, headers: { get: () => "https://session" } }; };
  await B.upload("a.json", "{}");
  assert.ok(/uploadType=multipart/.test(calls[0][1]));
  calls.length = 0;
  await B.upload("a.json", "x".repeat(B.MULTIPART_MAX + 1));
  assert.ok(/uploadType=resumable/.test(calls[0][1]) && calls[1][0] === "PUT" && calls[1][1] === "https://session");
  console.log("full backup: all tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
