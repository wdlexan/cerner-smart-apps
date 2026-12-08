/* node tests/test_mrp_wiring.js - Rounding notebook: MRP & Consult Guidance wiring (banner host, site toggle, drawer, insert) against a tiny fake DOM */
const fs = require("fs");
const html = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const src = html.slice(html.indexOf("if(window.MRP){(function(){"), html.indexOf("/* ---- end MRP & Consult Guidance ---- */"));
let fail = 0;
const eq = (n, g, w) => { const o = JSON.stringify(g) === JSON.stringify(w); if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + (o ? "" : ": got " + JSON.stringify(g) + ", want " + JSON.stringify(w))); };
const els = {}, hosts = [], toasts = [];
const cls = (hidden) => { const s = new Set(hidden ? ["hidden"] : []); return { add: c => s.add(c), remove: c => s.delete(c), toggle: (c, f) => (f ? s.add(c) : s.delete(c)), contains: c => s.has(c), has: c => s.has(c) }; };
const mkEl = (id) => ({ id, value: "", innerHTML: "", classList: cls(false), focus() {}, appendChild() {} });
const document = {
  head: { appendChild() {} },
  body: { appendChild(e) { els[e.id] = e; } },
  createElement() { const e = mkEl(""); e.classList = cls(true); let h = ""; Object.defineProperty(e, "innerHTML", { get: () => h, set: v => { h = v; for (const m of v.matchAll(/id="(\w+)"/g)) els[m[1]] = els[m[1]] || mkEl(m[1]); } }); return e; },
  getElementById: id => els[id] || null,
  querySelectorAll: s => (s === ".mrp-host" ? hosts : []),
  querySelector: () => ta, addEventListener() {}
};
let ta = null;
const p = { id: "p1", reason: "", admission: { raw: "24F anorexia nervosa, K 2.4, HR 55", oneLiner: "" }, noteDraft: { text: "" } };
const store = {};
const w = { MRP: require("../js/mrp-agreements.js"), __tplCursor: false };
let saved = 0;
const H = {};
const f2 = new Function("window", "MRP", "document", "localStorage", "VIEWS", "H", "curP", "tplFhirData", "toast", "save", "todayStr", "Event",
  "let acuBar=()=>'<ACU>';" + src.replace(/\n$/, "") + "\nH.get=()=>({adm:VIEWS.admission(),acu:acuBar()});");
const VIEWS = { admission: () => "<ADM>" };
const labsObs = [{ code: { text: "Potassium" }, valueQuantity: { value: 2.4 }, effectiveDateTime: new Date().toISOString() }, { code: { text: "Potassium" }, valueQuantity: { value: 2.0 }, effectiveDateTime: "2020-01-01T00:00:00Z" }];
f2(w, w.MRP, document, { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } }, VIEWS, H, () => p, async () => ({ observations: labsObs }), m => toasts.push(m), () => { saved++; }, () => "2026-12-07", function () {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  hosts.push({ innerHTML: "" });
  const g = H.get();
  eq("admission view prepends the banner host", g.adm.startsWith('<div class="mrp-host">') && g.adm.endsWith("<ADM>"), true);
  eq("problems (stability) view appends the banner host", g.acu.startsWith("<ACU>") && g.acu.includes("mrp-host"), true);
  await sleep(30);
  eq("banner painted after refresh", hosts[0].innerHTML.includes("Eating Disorders") && hosts[0].innerHTML.includes("BLOCKED"), true);
  eq("banner shows GIM at VGH", hosts[0].innerHTML.includes("GIM MRP"), true);
  eq("chart K (recent) wins; the 2020 value is ignored", hosts[0].innerHTML.includes("K 2.4") && !hosts[0].innerHTML.includes("K 2.0"), true);
  w.mrpSetSite("RJH");
  await sleep(30);
  eq("site stored", store.tk_mrp_site_v1, "RJH");
  eq("banner switches to CTU at RJH", hosts[0].innerHTML.includes("CTU MRP"), true);
  w.mrpOpen();
  eq("drawer opens", els.mrpDrawer.classList.contains("hidden"), false);
  els.mrpQ.value = "cfau"; els.mrpSpec.value = ""; els.mrpDSite.value = "VGH"; w.mrpDrawRender();
  eq("drawer search finds the CFAU fax", els.mrpList.innerHTML.includes("250-727-4441"), true);
  w.mrpClose();
  eq("drawer closes", els.mrpDrawer.classList.contains("hidden"), true);
  w.mrpInsert("ed");
  eq("insert with no editor open goes to the note draft", p.noteDraft.text.includes("Eating disorder admission / transfer questions") && p.noteDraft.text.includes("[X] K < 2.7"), true);
  eq("insert saves and toasts", [saved > 0, toasts.length], [true, 1]);
  eq("insert has no patient identifiers", /\b(MRN|PHN|DOB)\b/.test(p.noteDraft.text), false);
  console.log(fail ? fail + " FAILED" : "all passed");
  process.exit(fail ? 1 : 0);
})();
