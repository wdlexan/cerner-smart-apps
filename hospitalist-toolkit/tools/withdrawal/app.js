/* Withdrawal page. Read-only from the chart; your selections stay in this page. UNVERIFIED draft. */
const R = window.WdRules, C = window.WdChart, DAY = C.DAY;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ul = (a) => "<ul>" + a.filter(Boolean).map((t) => "<li>" + t + "</li>").join("") + "</ul>";
const num = (id) => { const el = $(id); if (!el) return null; const v = parseFloat(el.value); return isFinite(v) ? v : null; };
const chk = (id) => !!($(id) && $(id).checked);
const tile = (k, big, sub, tone) => `<div class="tile t${tone == null ? "" : tone}"><div class="k">${k}</div><div class="big">${big}</div><div class="s">${sub || ""}</div></div>`;
const state = { f: null, ciwa: {}, cows: {}, pawss: {} };
const NUMS = [["n-ethanol", "l", "ethanol", 2], ["n-na", "l", "na", 3], ["n-k", "l", "k", 3], ["n-mg", "l", "mg", 3], ["n-po4", "l", "po4", 3], ["n-glu", "l", "glu", 1],
  ["n-ck", "l", "ck", 3], ["n-plt", "l", "plt", 5], ["n-qtc", "l", "qtc", 30], ["n-hr", "v", "hr", 0.5], ["n-temp", "v", "temp", 1]];

/* ---------- static parts ---------- */
$("sublist").innerHTML = R.SUBST.map((s) => `<div class="subrow"><label class="inl"><input type="checkbox" id="u-${s.id}"> ${esc(s.name)}</label>
  <label class="inl">last use <input type="number" id="h-${s.id}" class="num3" min="0"> h ago</label></div>`).join("");
// one card per substance, placed where the placeholder is (before SubTabs sorts the sections)
(function () {
  const ph = $("subcards");
  R.SUBST.forEach((s) => {
    const d = document.createElement("details"); d.className = "card"; d.id = "sub-" + s.id; d.open = true;
    d.innerHTML = `<summary><span>${esc(s.name)}</span><span class="muted" id="ss-${s.id}"></span></summary><div class="body plan">
      <div id="sx-${s.id}"></div>
      <h3>Timeline</h3><p>${esc(s.timeline)}</p>
      <h3>Symptoms and signs</h3>${ul(s.symptoms.map(esc))}
      <h3>How to score it</h3><p>${esc(s.score)}</p>
      <h3>Treatment</h3>${ul(s.treat.map(esc))}
      <h3>After withdrawal / discharge</h3>${ul(s.relapse.map(esc))}
      <h3>Pitfalls</h3>${ul(s.pitfalls.map(esc))}</div>`;
    ph.parentNode.insertBefore(d, ph);
  });
  ph.remove();
})();
$("ciwa").innerHTML = `<div class="scoregrid">${R.CIWA.map((i) => `<div><b>${esc(i.label)}</b><div class="h">${esc(i.hint)}</div></div>
  <div class="score-sel"><select data-ciwa="${i.id}">${Array.from({ length: i.max + 1 }, (_, n) => `<option value="${n}">${n}</option>`).join("")}</select></div>`).join("")}</div>
  <div class="row"><span class="bigscore" id="ciwaTot">0</span><span id="ciwaBand"></span><button id="ciwaReset">Reset</button></div>
  <div class="muted">Under 10: minimal–mild, usually no medication. 10–15: moderate, treat. Over 15: severe, treat and reassess hourly. Not valid if the patient cannot talk (delirium, intubated) or for GHB.</div>`;
$("cows").innerHTML = `<div class="scoregrid">${R.COWS.map((i) => `<div><b>${esc(i.label)}</b></div>
  <div class="score-sel"><select data-cows="${i.id}">${i.opts.map(([v, t]) => `<option value="${v}">${v} – ${esc(t)}</option>`).join("")}</select></div>`).join("")}</div>
  <div class="row"><span class="bigscore" id="cowsTot">0</span><span id="cowsBand"></span><button id="cowsReset">Reset</button></div>
  <div class="muted">5–12 mild · 13–24 moderate · 25–36 moderately severe · over 36 severe. Buprenorphine standard start usually at 8–12 or more (12–13+ after fentanyl).</div>`;
$("pawss").innerHTML = `<div class="muted">Only for patients who drank alcohol in the last 30 days. Score 4 or more = high risk of seizures or delirium tremens.</div>
  ${R.PAWSS.map((i) => `<label class="inl" style="display:flex;margin:4px 0"><input type="checkbox" data-pawss="${i.id}"> ${esc(i.label)}</label>`).join("")}
  <div class="row"><span class="bigscore" id="pawssTot">0</span><span id="pawssBand"></span></div>`;

/* ---------- facts ---------- */
function facts() {
  const used = {}, hours = {};
  R.SUBST.forEach((s) => { if (chk("u-" + s.id)) { used[s.id] = true; const h = num("h-" + s.id); if (h != null) hours[s.id] = h; } });
  const ci = R.ciwa(state.ciwa), co = R.cows(state.cows);
  const pw = R.pawss({ ...state.pawss, prevWd: state.pawss.prevWd || chk("prevSz") || chk("prevDt"), prevSz: state.pawss.prevSz || chk("prevSz"), prevDt: state.pawss.prevDt || chk("prevDt"),
    bal: state.pawss.bal || (num("n-ethanol") || 0) > 43, downers: state.pawss.downers || (used.etoh && used.benzo), other: state.pawss.other || (used.etoh && Object.keys(used).some((k) => !["etoh", "nicotine", "benzo"].includes(k))) });
  const o = { used, hours, ciwa: Object.values(state.ciwa).some((v) => +v) ? ci : null, cows: Object.values(state.cows).some((v) => +v) ? co : null, pawss: used.etoh ? pw : null, ciwaAll: ci, cowsAll: co, pawssAll: pw,
    age: num("n-age"), prevSz: chk("prevSz"), prevDt: chk("prevDt"), fentanyl: chk("fentanyl"), onOAT: chk("onOAT"), oatName: $("oatName").value.trim(), cirrhosis: chk("cirrhosis"), osa: chk("osa"), copd: chk("copd"), wernicke: chk("wernicke"),
    ethanol: num("n-ethanol"), qtc: num("n-qtc"), labs: { na: num("n-na"), k: num("n-k"), mg: num("n-mg"), po4: num("n-po4"), glu: num("n-glu"), ck: num("n-ck"), plt: num("n-plt") }, hr: num("n-hr"), temp: num("n-temp") };
  o.alerts = R.alerts(o); o.plan = R.planLines(o);
  return o;
}

/* ---------- draw ---------- */
const TONE = ["Low", "", "Moderate", "High"];
function draw() {
  const o = facts(); state.x = o;
  const usedSubs = R.SUBST.filter((s) => o.used[s.id]);
  // tiles
  const t = [];
  t.push(tile("Substances", usedSubs.length ? usedSubs.map((s) => esc(s.name.split(" (")[0])).join(", ") : "None ticked", usedSubs.length ? "" : "Tick what they use on the Assess tab", usedSubs.length ? Math.max(...usedSubs.map((s) => Math.min(3, s.danger))) : 1));
  usedSubs.filter((s) => o.hours[s.id] != null).slice(0, 3).forEach((s) => { const ph = R.phase(s, o.hours[s.id]); t.push(tile(esc(s.name.split(" (")[0]) + " · " + Math.round(o.hours[s.id]) + " h", esc(ph.label), [ph.inSeizure ? "seizure window" : "", ph.inDelirium ? "delirium window" : ""].filter(Boolean).join(" · "), ph.tone)); });
  if (o.ciwa) t.push(tile("CIWA-Ar", o.ciwa.score, o.ciwa.band, o.ciwa.tone));
  if (o.cows) t.push(tile("COWS", o.cows.score, o.cows.band, o.cows.tone));
  if (o.pawss) t.push(tile("PAWSS", o.pawss.score, o.pawss.high ? "High risk (≥ 4)" : "Lower risk", o.pawss.tone));
  $("tiles").innerHTML = t.join("");
  // alerts
  $("alerts").innerHTML = o.alerts.length ? o.alerts.map((a) => `<div class="alert ${a.lvl}"><b>${a.lvl === "urgent" ? "Urgent" : a.lvl === "action" ? "Do" : "Note"}</b>${esc(a.t)}</div>`).join("") : '<div class="muted">No alerts. Tick the substances used on the Assess tab.</div>';
  $("alertsum").textContent = o.alerts.length ? o.alerts.filter((a) => a.lvl === "urgent").length + " urgent · " + o.alerts.length + " total" : "";
  $("ptsum").textContent = usedSubs.length + " substance" + (usedSubs.length === 1 ? "" : "s");
  // timeline
  $("timeline").innerHTML = usedSubs.length ? `<table><tr><th>Substance</th><th class="num">Since last use</th><th>Onset · peak · usually over by</th><th>Now</th><th>Danger windows</th></tr>${usedSubs.map((s) => {
    const h = o.hours[s.id], ph = R.phase(s, h), fmt = (x) => (x >= 48 ? Math.round(x / 24) + " d" : x + " h");
    const win = [s.seizure ? `seizures ${s.seizure[0]}–${s.seizure[1]} h` : "", s.delirium ? `delirium ${s.delirium[0]}–${s.delirium[1]} h` : ""].filter(Boolean).join("; ") || "–";
    return `<tr><td><a href="#sub-${s.id}">${esc(s.name)}</a></td><td class="num">${h != null ? Math.round(h) + " h" : '<span class="muted">?</span>'}</td><td>${fmt(s.onset)} · ${fmt(s.peak)} · ${fmt(s.end)}</td>
      <td><span class="chip ${ph.tone >= 3 ? "c-bad" : ph.tone >= 2 ? "c-miss" : "c-have"}">${esc(ph.label)}</span></td><td${ph.inSeizure || ph.inDelirium ? ' class="hi"' : ""}>${esc(win)}${ph.inSeizure ? " ← now" : ph.inDelirium ? " ← now" : ""}</td></tr>`; }).join("")}</table>
    <div class="muted">Timings are typical ranges; heavy or long use, fentanyl and long-acting drugs shift them.</div>` : '<div class="muted">Tick substances on the Assess tab.</div>';
  // plan
  $("plan").innerHTML = o.plan.length ? ul(o.plan.map(esc)) + `<p class="muted">Full treatment options on each substance's tab. Addiction medicine early for OUD, GHB, severe AUD or complex cases.</p>` : '<div class="muted">Tick substances to build a plan.</div>';
  // scores
  $("ciwaTot").textContent = o.ciwaAll.score; $("ciwaBand").innerHTML = `<span class="chip ${o.ciwaAll.tone >= 3 ? "c-bad" : o.ciwaAll.tone >= 2 ? "c-miss" : "c-have"}">${o.ciwaAll.band}</span>`; $("ciwasum").textContent = o.ciwa ? o.ciwa.score + " · " + o.ciwa.band : "";
  $("cowsTot").textContent = o.cowsAll.score; $("cowsBand").innerHTML = `<span class="chip ${o.cowsAll.tone >= 3 ? "c-bad" : o.cowsAll.tone >= 2 ? "c-miss" : "c-have"}">${o.cowsAll.band}</span>`; $("cowssum").textContent = o.cows ? o.cows.score + " · " + o.cows.band : "";
  $("pawssTot").textContent = o.pawssAll.score; $("pawssBand").innerHTML = `<span class="chip ${o.pawssAll.high ? "c-bad" : "c-have"}">${o.pawssAll.high ? "High risk" : "Lower risk"}</span> <span class="muted">(previous seizures/DTs, BAL &gt; 43 and mixing with downers are ticked from the Assess tab)</span>`; $("pawsssum").textContent = o.pawss ? String(o.pawss.score) : "";
  document.querySelectorAll("[data-pawss]").forEach((el) => { const k = el.dataset.pawss; el.checked = !!o.pawssAll && !!({ prevWd: state.pawss.prevWd || o.prevSz || o.prevDt, prevSz: state.pawss.prevSz || o.prevSz, prevDt: state.pawss.prevDt || o.prevDt, bal: state.pawss.bal || (o.ethanol || 0) > 43, downers: state.pawss.downers || (o.used.etoh && o.used.benzo) }[k] ?? state.pawss[k]); });
  // per-substance status line
  R.SUBST.forEach((s) => { const el = $("ss-" + s.id); if (!el) return; el.textContent = o.used[s.id] ? "in use" + (o.hours[s.id] != null ? " · " + Math.round(o.hours[s.id]) + " h ago" : "") : "";
    const sx = $("sx-" + s.id); const mine = o.alerts.filter((a) => o.used[s.id] && new RegExp(s.name.split(/[ /(]/)[0].replace(/s$/, ""), "i").test(a.t)); sx.innerHTML = mine.map((a) => `<div class="alert ${a.lvl}"><b>${a.lvl === "urgent" ? "Urgent" : a.lvl === "action" ? "Do" : "Note"}</b>${esc(a.t)}</div>`).join(""); });
  if (state.note) state.note.update();
}

/* ---------- note ---------- */
function noteBuild(full) {
  const o = state.x; if (!o || !Object.keys(o.used).length) return null;
  const subs = R.SUBST.filter((s) => o.used[s.id]);
  const summary = [`${o.age != null ? o.age + " y " : ""}patient using ${subs.map((s) => s.name.split(" (")[0].toLowerCase() + (o.hours[s.id] != null ? " (last " + Math.round(o.hours[s.id]) + " h ago)" : "")).join(", ")}.`];
  const hx = [o.prevSz ? "previous withdrawal seizure" : "", o.prevDt ? "previous DTs" : "", o.onOAT ? "on OAT" + (o.oatName ? " (" + o.oatName + ")" : "") : "", o.fentanyl ? "fentanyl exposure" : "", o.cirrhosis ? "cirrhosis" : "", o.osa ? "OSA" : "", o.copd ? "COPD" : ""].filter(Boolean);
  if (hx.length) summary.push("Relevant: " + hx.join(", ") + ".");
  const L = o.labs, labs = [o.ethanol != null ? "ethanol " + o.ethanol : "", L.k != null ? "K " + L.k : "", L.mg != null ? "Mg " + L.mg : "", L.po4 != null ? "PO4 " + L.po4 : "", L.na != null ? "Na " + L.na : "", L.glu != null ? "glucose " + L.glu : "", L.ck != null ? "CK " + L.ck : "", o.qtc != null ? "QTc " + o.qtc : ""].filter(Boolean);
  if (labs.length) summary.push("Labs: " + labs.join(", ") + ".");
  const scores = [o.ciwa ? `CIWA-Ar ${o.ciwa.score} (${o.ciwa.band.toLowerCase()})` : "", o.cows ? `COWS ${o.cows.score} (${o.cows.band.toLowerCase()})` : "", o.pawss ? `PAWSS ${o.pawss.score}${o.pawss.high ? " – high risk" : ""}` : ""].filter(Boolean);
  const risk = o.alerts.filter((a) => full || a.lvl !== "info").map((a) => a.t);
  return { stamp: Date.now(), heading: "SUBSTANCE WITHDRAWAL", sections: { summary, scores: scores.length ? [scores.join("; ") + "."] : [], risk, plan: o.plan } };
}
state.note = NoteDraft.mount($("note"), { title: "Withdrawal", sections: [{ id: "summary", label: "Summary" }, { id: "scores", label: "Scores" }, { id: "risk", label: "Risks / alerts" }, { id: "plan", label: "Plan" }], build: noteBuild });

/* ---------- load ---------- */
function autoFill(preset) {
  const p = (preset && preset.sit) || {}, f = state.f;
  NUMS.forEach(([id, src, key, days]) => { const v = f ? C.latest(f[src][key], days * DAY) : null; $(id).value = v ? v.v : ""; $(id).classList.remove("typed"); });
  $("n-age").value = f && f.age != null ? f.age : "";
  const fromChart = (id) => !!(f && (f.prob[id] || f.uds[id] || (id === "opioid" && (f.uds.fentanyl || f.uds.methadone || f.uds.bup || f.cls.oat.length)) || (id === "benzo" && f.cls.benzo.length) || (id === "gaba" && f.cls.gaba.length) || (id === "baclofen" && f.cls.baclofen.length) || (id === "nicotine" && f.cls.nrt.length)));
  R.SUBST.forEach((s) => { $("u-" + s.id).checked = !!((p.used && p.used[s.id]) || fromChart(s.id)); $("h-" + s.id).value = p.hours && p.hours[s.id] != null ? p.hours[s.id] : ""; });
  $("prevSz").checked = !!(f && f.prob.prevSz); $("prevDt").checked = !!(f && f.prob.prevDt); $("fentanyl").checked = !!(f && f.uds.fentanyl);
  $("onOAT").checked = !!(f && f.cls.oat.length); $("oatName").value = f && f.cls.oat.length ? f.cls.oat[0] : "";
  $("cirrhosis").checked = !!(f && f.prob.cirrhosis); $("osa").checked = !!(f && f.prob.osa); $("copd").checked = !!(f && f.prob.copd); $("wernicke").checked = false;
  $("udsline").textContent = f && f.udsText.length ? "Urine drug screen (last 7 days): " + f.udsText.join("; ") : "";
  state.ciwa = { ...(p.ciwa || {}) }; state.cows = { ...(p.cows || {}) }; state.pawss = { ...(p.pawss || {}) };
  document.querySelectorAll("[data-ciwa]").forEach((el) => (el.value = state.ciwa[el.dataset.ciwa] || 0));
  document.querySelectorAll("[data-cows]").forEach((el) => (el.value = state.cows[el.dataset.cows] || 0));
}
function load(raw, note, errors, preset) {
  state.f = raw ? C.parse(raw) : null;
  autoFill(preset);
  $("pstatus").textContent = note; $("clear").hidden = !raw;
  $("errs").innerHTML = errors && errors.length ? "Could not read: " + errors.map(esc).join("; ") + (errors.some((e) => /\b40[13]\b|Unauthorized|Forbidden/i.test(e)) ? ". Check the scopes in the Code Console." : ". Cerner's sandbox can be slow: reload the patient to try again.") : "";
  state.note.reset();
  draw();
}
document.addEventListener("change", (e) => {
  const t = e.target; if (t.id === "testsel" || t.closest("#note")) return;
  if (t.dataset.ciwa) state.ciwa[t.dataset.ciwa] = +t.value;
  if (t.dataset.cows) state.cows[t.dataset.cows] = +t.value;
  if (t.dataset.pawss) state.pawss[t.dataset.pawss] = t.checked;
  if (/^h-/.test(t.id) && t.value !== "") $("u-" + t.id.slice(2)).checked = true;
  if (t.matches("input, select")) draw();
});
document.addEventListener("input", (e) => { const t = e.target; if (t.closest("#note")) return; if (t.matches("input[type=number]")) { t.classList.add("typed"); draw(); } });
$("ciwaReset").onclick = () => { state.ciwa = {}; document.querySelectorAll("[data-ciwa]").forEach((el) => (el.value = 0)); draw(); };
$("cowsReset").onclick = () => { state.cows = {}; document.querySelectorAll("[data-cows]").forEach((el) => (el.value = 0)); draw(); };
$("clear").onclick = () => { $("testsel").value = ""; load(null, "Open from Cerner to read the chart, or pick a made-up patient:"); };
const SAMPLES = window.WD_SAMPLES || [];
SAMPLES.forEach((p, i) => { const op = document.createElement("option"); op.value = i; op.textContent = p.label; $("testsel").appendChild(op); });
$("testsel").onchange = () => { const p = SAMPLES[$("testsel").value]; if (!p) return $("clear").onclick(); load(p.build(Date.now()), "Made-up patient: " + p.label, [], p); };

async function fromChart() {
  if (typeof FHIR === "undefined" || !(location.search.includes("code=") || location.search.includes("complete=") || sessionStorage.getItem("SMART_KEY"))) return;
  $("pstatus").textContent = "Reading the chart…";
  try {
    const client = await FHIR.oauth2.ready();
    const { raw, errors } = await C.gather(client, (msg) => ($("pstatus").textContent = msg));
    load(raw, "Chart read (read-only). Nothing is sent anywhere. Check the substances and add hours since last use.", errors);
  } catch (e) { $("pstatus").textContent = "Could not read the chart: " + (e && e.message ? e.message : e) + ". The made-up patients still work."; }
}
const demo = new URLSearchParams(location.search).get("demo");
if (demo && SAMPLES[+demo - 1]) { $("testsel").value = String(+demo - 1); $("testsel").onchange(); } else { draw(); fromChart(); }
