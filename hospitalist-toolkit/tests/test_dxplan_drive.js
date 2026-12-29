// node tests/test_dxplan_drive.js - Dx Plan save / load on Google Drive, against a fake Drive
const assert = require("assert"), fs = require("fs"), path = require("path");
const store = {};
globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
const CU = require("../js/dx-plan-custom.js"), DP = require("../js/dx-plan.js"), DR = require("../js/dx-plan-drive.js");
const GUIDES = require("../data/guidelines.json"), FOLDER = "1bzeFDmIMtNV9EsUMprliFqBcuWTpAvBv", WHY = "Because of local resistance";

const files = [{ id: "nb", name: "round dec 19.json", body: '{"app":"rounding-notebook","data":{"patients":[]}}' }, { id: "r", name: "rounding-notebook.json", body: "{}" }];
const calls = [];
globalThis.GD_FOLDER = FOLDER;
globalThis.gdApi = async (url, opt = {}) => {
  const u = decodeURIComponent(url), method = opt.method || "GET"; calls.push({ method, url: u, body: opt.body });
  if (method === "PATCH") { const f = files.find((x) => u.includes("/files/" + x.id + "?")); f.body = opt.body; return { id: f.id }; }
  if (method === "POST") { const parts = opt.body.split("\r\n\r\n"), meta = JSON.parse(parts[1].split("\r\n--")[0]); files.push({ id: "n" + files.length, name: meta.name, parents: meta.parents, body: parts[2].split("\r\n--")[0] }); return { id: "x" }; }
  if (u.includes("alt=media")) return JSON.parse(files.find((x) => u.includes("/files/" + x.id + "?")).body);
  const nm = (u.match(/name='([^']*)'/) || [])[1]; return { files: files.filter((f) => !nm || f.name === nm) };
};

(async () => {
  assert.strictEqual(DR.fileName(""), "dx-plans.json");
  assert.strictEqual(DR.fileName(" ward/plans.JSON "), "ward plans.json");

  CU.merge(GUIDES);
  const g = GUIDES[0], doc = CU.toDoc(g); doc.sections[0].items.push("Edited order || Why: " + WHY); doc.updated = "2026-12-28";
  assert(CU.saveOverride(g, doc));
  const custom = CU.saveCustom("", CU.parse("Plan:\n- Paracentesis || why: rule out SBP", "Ascites"), "ascites");
  const body = DR.snapshot(CU.merge(GUIDES)), data = JSON.parse(body);
  assert.strictEqual(data.app, "dxplan");
  assert(body.includes("\n  "), "formatted JSON");
  const mine = data.plans.find((p) => p.id === g.id);
  assert(mine.badges.includes(DP.BADGE) && mine.badges.includes("Edited") && mine.lastReviewed === g.last_reviewed);
  assert(mine.sections[0].items.includes("Edited order || Why: " + WHY));
  assert.strictEqual(data.plans.length, GUIDES.length + 1);

  let r = await DR.save("dx-plans", body);
  const post = calls.find((c) => c.method === "POST");
  assert(r.created && r.name === "dx-plans.json" && post.body.includes('"parents":["' + FOLDER + '"]') && calls[0].url.includes("'" + FOLDER + "' in parents"));
  calls.length = 0; r = await DR.save("dx-plans.json", body);
  assert(!r.created && calls.some((c) => c.method === "PATCH") && !calls.some((c) => c.method === "POST"), "second save updates in place");

  for (const name of ["rounding-notebook.json", "round dec 19", "med_notes.json", "fp_directory.json"]) {
    calls.length = 0;
    await assert.rejects(DR.save(name, body), (e) => e.taken === true, name);
    assert(!calls.some((c) => c.method !== "GET"), name + " is never written");
  }

  assert.deepStrictEqual((await DR.list()).map((f) => f.name).sort(), ["dx-plans.json", "round dec 19.json"]);
  assert.strictEqual(await DR.load("nb"), null, "a notebook file is not loaded as Dx Plans");

  for (const k of Object.keys(store)) delete store[k];   // another browser
  const saved = files.find((f) => f.name === "dx-plans.json");
  assert(CU.applyImport(await DR.load(saved.id)));
  const merged = CU.merge(GUIDES), back = merged.find((x) => x.id === g.id), pasted = merged.find((x) => x.id === custom);
  assert(back.edited && back.doc.sections[0].items.includes("Edited order") && pasted.doc.sections[0].items.includes("Paracentesis"));
  assert.strictEqual(CU.rationale(g.id, "Edited order"), WHY);
  assert.strictEqual(CU.rationale(custom, "Paracentesis"), "rule out SBP");

  // whys stay out of stored items, copied plan text and notebook ticks
  assert(!JSON.stringify(CU.overrides()).includes(WHY) && !CU.planText(back, null).includes(WHY));
  const p = { id: "p1", admission: { problems: [] }, pending: [], notes: [] };
  DP.setItem(p, { g: { id: back.id, name: back.name, aliases: back.aliases, keepText: true }, kind: "test", item: "Edited order", on: true }, "2026-12-28");
  assert(JSON.stringify(p).includes("Edited order") && !JSON.stringify(p).includes(WHY));

  for (const page of ["index.html", "dx-plan-popout.html"]) {
    const html = fs.readFileSync(path.join(__dirname, "../tools/dxplan", page), "utf8");
    assert(/data-drive="open-save"/.test(html) && /data-drive="open-load"/.test(html) && html.indexOf("gdrive-core.js") < html.indexOf("dx-plan-drive.js") && html.indexOf("dx-plan-drive.js") < html.indexOf("app.js?"), page);
  }
  // as in a browser: GD_FOLDER is a const (not a window property), so the module has to read it by name
  const vm = require("vm"), src = fs.readFileSync(path.join(__dirname, "../js/dx-plan-drive.js"), "utf8");
  const browser = (decl) => {
    const c = vm.createContext({ urls: [] }); vm.runInContext("var window = this;" + decl + "function gdApi(u) { urls.push(decodeURIComponent(u)); return Promise.resolve({ files: [] }); }", c);
    vm.runInContext(src, c); return c;
  };
  let b = browser("const GD_FOLDER = '" + FOLDER + "';");
  await b.DxPlanDrive.list(); await b.DxPlanDrive.save("dx-plans", "{}");
  assert(b.urls.length === 3 && b.urls[0].includes("'" + FOLDER + "' in parents") && !b.urls.join().includes("undefined"), b.urls.join("\n"));
  b = browser("");
  await assert.rejects(b.DxPlanDrive.list(), /folderId/);
  await assert.rejects(b.DxPlanDrive.save("dx-plans", "{}"), /folderId/);
  b = browser("const GD_FOLDER = '" + FOLDER + "';");
  for (const name of [undefined, "", "  ", "undefined"]) await assert.rejects(b.DxPlanDrive.save(name, "{}"), /fileName/);
  assert.strictEqual(b.urls.length, 0, "nothing is sent without a folder and a file name");

  console.log("test_dxplan_drive: all passed");
})().catch((e) => { console.error(e); process.exit(1); });
