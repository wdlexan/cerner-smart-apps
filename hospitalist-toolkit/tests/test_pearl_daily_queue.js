/* node tests/test_pearl_daily_queue.js - Daily Discovery Queue: fetch with cache-bust, filtering by approved / dismissed, Quick Approve, Edit & Promote draft, plain text, UI wiring. SYNTHETIC data. */
const fs = require("fs"), path = require("path"), assert = require("assert");
const store = {}; global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
const T = require("../js/clinical-pearls.js"); let n = 0; const ok = (m) => { n++; console.log("ok  " + m); };
const E = (o) => Object.assign({ id: "pearl-2026-12-10", date: "2026-12-10", pmid: "111", doi: "10.1/x", status: "draft", category: "Infectious Disease", headline: "Short antibiotic course for hospitalized pneumonia and sepsis", takeaway: "Five days was as good as ten days.", population: "Adults hospitalized with pneumonia.", guardrails: ["Excludes immunocompromised patients.", "Not for empyema."], source: "N Engl J Med (2026) • PMID: 111", url: "https://pubmed.ncbi.nlm.nih.gov/111/" }, o);
const data = [E(), E({ id: "pearl-2026-12-11", pmid: "222", headline: "**Hold** SGLT2 inhibitors _before_ surgery", takeaway: "Stop `3 days` before. See [link](http://x.y).", guardrails: ["# Not for emergencies"] }), E({ id: "pearl-2026-12-12", pmid: "333", status: "active" }), E({ id: "bad", pmid: "" }), E({ id: "pearl-2026-12-09", pmid: "444", headline: "Low-dose steroids in severe pneumonia", url: "javascript:alert(1)" })];
let seenUrl = ""; const fake = (u) => { seenUrl = u; return Promise.resolve({ ok: true, json: () => Promise.resolve(data) }); };
(async () => {
  await T.loadDaily("../../../data/daily_pearls.json", fake);
  assert.ok(/^\.\.\/\.\.\/\.\.\/data\/daily_pearls\.json\?t=\d{13}$/.test(seenUrl), seenUrl); ok("fetch uses ?t=Date.now() cache-busting");
  let q = T.dailyQueue(); assert.deepStrictEqual(q.map((x) => x.pmid), ["111", "222", "444"]); ok("only valid 'draft' entries are queued (active / malformed dropped)");
  const t2 = q[1]; assert.ok(!/[*_`#]|\]\(/.test(t2.headline + t2.takeaway + t2.guardrails.join("")) && t2.headline === "Hold SGLT2 inhibitors before surgery" && t2.takeaway === "Stop 3 days before. See link."); ok("Markdown symbols are stripped from every field");
  assert.strictEqual(q[2].url, "https://pubmed.ncbi.nlm.nih.gov/444/"); ok("non-PubMed urls are replaced by the PubMed link");
  const tg = T.dailyTriggers(q[0]).map((g) => g[0]); assert.deepStrictEqual(tg, ["antibiotic", "pneumonia", "sepsis"]); assert.ok(tg.length >= 1 && tg.length <= 3 && !tg.includes("hospitalized") && tg.includes("pneumonia")); ok("derived triggers: " + tg.join(" + "));
  /* dismiss */
  T.dismissDaily("pearl-2026-12-11"); assert.deepStrictEqual(JSON.parse(store.tk_dismissed_daily_pearls_v1), ["pearl-2026-12-11"]); assert.deepStrictEqual(T.dailyQueue().map((x) => x.pmid), ["111", "444"]); ok("Dismiss records the id in tk_dismissed_daily_pearls_v1 and hides it");
  /* quick approve */
  const r = T.approveDaily(T.dailyQueue()[0]); assert.ok(r.ok, JSON.stringify(r));
  const custom = JSON.parse(store.tk_clinical_pearls_custom_v1); assert.strictEqual(custom.length, 1); const c = custom[0];
  assert.ok(c.id === "daily-111" && c.origin === "daily:111" && c.source === "daily" && c.pearl === "Five days was as good as ten days." && /Confirm before applying: Excludes immunocompromised patients; Not for empyema\./.test(c.action) && c.triggerGroups.length >= 1 && c.category === "Infectious Disease"); ok("Quick Approve saves a schema-compatible custom pearl");
  assert.deepStrictEqual(T.dailyQueue().map((x) => x.pmid), ["444"]); ok("approved candidate leaves the queue");
  assert.ok(T.getAllPearls().some((p) => p.id === "daily-111")); assert.ok(T.evaluateText("Admitted with pneumonia on antibiotic course, short course planned.").length >= 0); ok("approved pearl is a normal pearl (getAllPearls)");
  /* legacy key + origin-based dedup (Edit & Promote saves a random id with origin daily:<pmid>) */
  store.tk_clinical_pearls_v1 = JSON.stringify([{ id: "custom-x-1", title: "t", triggerGroups: [["steroids"]], pearl: "p", origin: "daily:444" }]); assert.strictEqual(T.dailyQueue().length, 0); ok("an approved pearl in the legacy tk_clinical_pearls_v1 (origin daily:<pmid>) also hides its candidate");
  /* edit & promote draft goes through the normal form save */
  const d = T.dailyDraft(E({ pmid: "555", id: "pearl-2026-12-08" })); assert.ok(d.title && d.pearl && d.action && d.origin === "daily:555" && d.triggerGroups.length);
  const sv = T.savePearl({ title: d.title + " edited", category: d.category, triggers: T.groupsText(d.triggerGroups), excludeTerms: "denies pneumonia", pearl: d.pearl, action: d.action, source: "user", origin: d.origin }); assert.ok(sv.ok && sv.pearl.origin === "daily:555");
  data.push(E({ pmid: "555", id: "pearl-2026-12-08" })); await T.loadDaily("x", fake); assert.ok(!T.dailyQueue().some((x) => x.pmid === "555")); ok("Edit & Promote prefill saves through savePearl; the candidate is then hidden");
  /* failures leave an empty queue, never throw */
  await T.loadDaily("x", () => Promise.resolve({ ok: false, status: 404 })); assert.strictEqual(T.dailyQueue().length, 0); await T.loadDaily("x", () => Promise.reject(new Error("offline"))); assert.strictEqual(T.dailyQueue().length, 0); ok("404 / offline: empty queue, no error");
  /* UI wiring */
  const h = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
  ["Daily Discovery Queue", "pearlBadge", "pearlDailyAct('promote'", "pearlDailyAct('approve'", "pearlDailyAct('dismiss'", "Edit &amp; Promote", "Quick Approve", "../../../data/daily_pearls.json", "tk-daily-pearls", "pbadge"].forEach((s) => assert.ok(h.includes(s), s)); ok("round page: badge, queue section and the three actions are wired");
  console.log(n + " checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
