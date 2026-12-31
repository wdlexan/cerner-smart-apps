// node tests/test_image_attachments.js  (no IndexedDB in Node, so this exercises the localStorage fallback)
const assert = require("assert");
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
const FIA = require("../js/image-attachments.js");

assert.deepStrictEqual(FIA.fit(2000, 1000), { w: 1000, h: 500 });
assert.deepStrictEqual(FIA.fit(400, 300), { w: 400, h: 300 });   // never enlarged
assert.deepStrictEqual(FIA.fit(1000, 8000), { w: 500, h: 4000 });

const item = (kind, type) => ({ kind: kind, type: type, getAsFile: () => type });
assert.deepStrictEqual(FIA.pastedImages({ clipboardData: { items: [item("string", "text/plain"), item("file", "image/png"), item("file", "application/pdf")] } }), ["image/png"]);
assert.deepStrictEqual(FIA.pastedImages({}), []);

(async () => {
  const rec = (id, cat, at, data) => ({ id: id, cat: cat, at: at, data: data || "data:image/webp;base64,AA", caption: "" });
  await FIA.store.put(rec("b", "renal", 2));
  await FIA.store.put(rec("a", "renal", 1));
  await FIA.store.put(rec("c", "pancreas", 3));
  assert.deepStrictEqual((await FIA.store.list("renal")).map((x) => x.id), ["a", "b"]);
  assert.deepStrictEqual((await FIA.store.list("pancreas")).map((x) => x.id), ["c"]);

  await FIA.store.put(Object.assign(rec("a", "renal", 1), { caption: "Bosniak chart" }));
  assert.strictEqual((await FIA.store.list("renal"))[0].caption, "Bosniak chart");

  // over the fallback cap: refused with the storage-full message, nothing already saved is lost
  await assert.rejects(FIA.store.put(rec("big", "renal", 4, "x".repeat(1600000))), (e) => /Storage is full/.test(FIA.why(e)));
  assert.strictEqual((await FIA.store.list("renal")).length, 2);

  await FIA.store.remove("a");
  assert.deepStrictEqual((await FIA.store.list("renal")).map((x) => x.id), ["b"]);
  // each owner keeps its own gallery; pictures saved before owner keys still show under finding:<category>
  await FIA.store.put(rec("d", "finding:renal", 5));
  await FIA.store.put(rec("e", "dx:chf", 6));
  await FIA.store.put(rec("f", "dx:cap", 7));
  assert.deepStrictEqual((await FIA.store.list("finding:renal")).map((x) => x.id), ["b", "d"]);
  assert.deepStrictEqual((await FIA.store.list("dx:chf")).map((x) => x.id), ["e"]);
  assert.deepStrictEqual((await FIA.store.list("dx:cap")).map((x) => x.id), ["f"]);
  console.log("image attachments: all tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
