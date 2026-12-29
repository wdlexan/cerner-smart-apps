// Google Drive sync in the Rounding notebook: folder 1bzeFDmIMtNV9EsUMprliFqBcuWTpAvBv, update in place, messages, load from folder. Run: node tests/test_round_gdrive.js
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const core = fs.readFileSync(path.join(__dirname, "../js/gdrive-core.js"), "utf8");
const m = html.match(/let gdWarn=[\s\S]*?(?=\/\* Google Drive header link)/); if (!m) throw new Error("Drive block not found");
const FOLDER = "1bzeFDmIMtNV9EsUMprliFqBcuWTpAvBv";
let bad = 0; const ok = (n, c, x) => { console.log((c ? "ok   " : "FAIL ") + n); if (!c) { bad++; if (x !== undefined) console.log("     ", JSON.stringify(x)); } };
function rig(script) {   // fake Drive: files = [{id,name,parent}]; every fetch is recorded
  const calls = [], store = {}, files = (script.files || []).map((f) => Object.assign({}, f));
  const ui = []; let adopted = null, nextId = 1;
  const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  const fetch = async (url, opt = {}) => {
    const method = opt.method || "GET", u = decodeURIComponent(url); calls.push({ method, url: u, body: opt.body });
    const res = (status, j) => ({ ok: status < 300, status, json: async () => j, text: async () => (typeof j === "string" ? j : JSON.stringify(j)) });
    if (script.fail) return res(script.fail, { error: { message: "boom" } });
    if (method === "GET" && /alt=media/.test(u)) return res(200, script.content || "{}");
    if (method === "GET") { const nm = (u.match(/name='([^']*)'/) || [])[1]; const inF = u.includes("'" + FOLDER + "' in parents"); return res(200, { files: files.filter((f) => inF && (!nm || f.name === nm)).map((f) => ({ id: f.id, name: f.name, modifiedTime: "2026-12-19T10:00:00Z" })) }); }
    if (method === "PATCH") { const id = u.match(/files\/([^?]+)/)[1], f = files.find((x) => x.id === id); if (!f) return res(404, { error: { message: "not found" } }); return res(200, { id, name: f.name }); }
    if (method === "POST") { const meta = JSON.parse(opt.body.split("\r\n\r\n")[1].split("\r\n--")[0]); const f = { id: "new" + nextId++, name: meta.name, parents: meta.parents }; files.push(f); return res(200, { id: f.id, name: f.name }); }
  };
  const src = core + m[0] + "\ngdTok='tok';gdExp=Date.now()+3e6;\nreturn {gdSave,gdClick,gdReset,gdCid,gdCidStore,gdPick,gdLoadFile,gdExplain,GD_SCOPE,GD_FOLDER,setBad:()=>{gdTok=null;},msg:()=>gdMsg,files:()=>gdFiles};";
  const api = new Function("fetch", "localStorage", "navigator", "document", "window", "wrap", "cloudUI", "esc", "fh", "fhOK", "cloudWrite", "unwrap", "KEY", "S", "pearlMerge", "adopt", "toast", "confirm", "prompt", src)(
    fetch, localStorage, { onLine: true }, { createElement() {} }, {}, () => '{"app":"rounding-notebook"}', (h, w) => ui.push({ h, w }), (x) => String(x), null, false, () => {},
    (t) => JSON.parse(t).data, "rounding-notebook-v1", { patients: [] }, () => {}, (d) => { adopted = d; }, () => {}, () => true, () => "");
  return { api, calls, store, files, ui, adopted: () => adopted };
}
(async () => {
  let r = rig({ files: [] });
  ok("default folder id and drive scope", r.api.GD_FOLDER === FOLDER && r.api.GD_SCOPE === "https://www.googleapis.com/auth/drive");
  const a = await r.api.gdSave(false);
  const post = r.calls.find((c) => c.method === "POST");
  ok("first save: looks in the folder, then creates inside it", r.calls[0].url.includes("'" + FOLDER + "' in parents") && post && /"parents":\["1bzeFDmIMtNV9EsUMprliFqBcuWTpAvBv"\]/.test(post.body) && a.created, r.calls.map((c) => c.method + " " + c.url.slice(0, 90)));
  ok("file id and name remembered", r.store.tk_gdrive_file_id === a.id && r.store.tk_gdrive_file_name === "rounding-notebook.json");
  r.calls.length = 0; const b = await r.api.gdSave(false);
  ok("repeat save PATCHes the same file, no second create", r.calls.length === 1 && r.calls[0].method === "PATCH" && r.calls[0].url.includes("/files/" + a.id) && !b.created && r.files.length === 1, r.calls.map((c) => c.method));
  // an existing hand-made file is found by name and updated, never duplicated
  r = rig({ files: [{ id: "abc", name: "round dec 19.json", parents: [FOLDER] }] }); r.store.tk_gdrive_file_name = "round dec 19.json";
  const c = await r.api.gdSave(false);
  ok("linked name 'round dec 19.json' is found in the folder and PATCHed in place", c.id === "abc" && !r.calls.some((x) => x.method === "POST") && r.calls.some((x) => x.method === "PATCH" && x.url.includes("/files/abc")), r.calls.map((x) => x.method));
  // linked id deleted -> falls back to find / create
  r = rig({ files: [] }); r.store.tk_gdrive_file_id = "gone";
  const d = await r.api.gdSave(false);
  ok("a deleted linked file (404) falls back to a fresh create in the folder", d.created && r.store.tk_gdrive_file_id === d.id);
  // messages
  r = rig({ files: [], fail: 401 }); await r.api.gdClick();
  ok("expired sign-in: clear message, warning style, local save mentioned", /sign-in expired/.test(r.ui[r.ui.length - 1].h) && r.ui[r.ui.length - 1].w === true && /saved in this browser/.test(r.ui[r.ui.length - 1].h), r.ui.map((x) => x.h));
  r = rig({ files: [], fail: 403 }); await r.api.gdClick(); ok("inaccessible folder (403) names the folder id", r.ui[r.ui.length - 1].h.includes(FOLDER));
  r = rig({ files: [] }); await r.api.gdClick();
  ok("success message: Saved to Drive: <folder> / <file> (<time>)", /^Saved to Drive: hospitalist toolkit rounding \/ rounding-notebook\.json \(.+\)$/.test(r.api.msg()), r.api.msg());
  // load from folder
  r = rig({ files: [{ id: "abc", name: "round dec 19.json", parents: [FOLDER] }], content: '{"app":"rounding-notebook","data":{"patients":[{"id":"p1"}]}}' });
  await r.api.gdPick();
  ok("picker lists the folder's JSON files (query scoped to the folder)", r.calls[0].url.includes("'" + FOLDER + "' in parents") && r.api.files().length === 1 && /round dec 19\.json/.test(r.ui[r.ui.length - 1].h), r.ui.map((x) => x.h));
  await r.api.gdLoadFile(0);
  ok("loading adopts the notebook and links the file for later in-place saves", r.adopted() && r.adopted().patients.length === 1 && r.store.tk_gdrive_file_id === "abc" && r.store.tk_gdrive_file_name === "round dec 19.json");
  // Reset Drive auth keeps the saved Client ID; a refused write is reported, not swallowed
  r = rig({ files: [] }); ok("Client ID is trimmed and stored", r.api.gdCidStore("  abc.apps.googleusercontent.com ") && r.store.tk_gdrive_client_id === "abc.apps.googleusercontent.com");
  r.api.gdReset();
  ok("Reset Drive auth keeps the Client ID", r.store.tk_gdrive_client_id === "abc.apps.googleusercontent.com" && /Client ID is kept/.test(r.ui[r.ui.length - 1].h), r.ui.map((x) => x.h));
  Object.defineProperty(r.store, "tk_gdrive_client_id", { set() { }, get: () => "old", configurable: true });
  ok("a Client ID the browser will not store returns false and is still used", r.api.gdCidStore("new-id") === false && r.api.gdCid() === "new-id");
  // other code paths untouched
  ok("OAuth client id uses an inline form (no native prompt) and is kept in localStorage", /tk_gdrive_client_id/.test(core) && !/prompt\('Paste your Google OAuth Client ID/.test(html) && /function gdCidForm\(/.test(html));
  ok("local autosave and Export / Import still present", /function exportData\(/.test(html) && /function importData\(/.test(html) && /localStorage\.setItem\(KEY,JSON\.stringify\(S\)\)/.test(html));
  console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
})();
