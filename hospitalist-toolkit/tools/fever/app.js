/* New fever in a hospitalized patient: UI. Read-only. Chart reading is the FUO tab's chart.js (window.FUOChart), rules are rules.js (window.FeverRules). */
const R = window.FeverRules, C = window.FUOChart;
const $ = (id) => document.getElementById(id), $$ = (sel) => Array.from(document.querySelectorAll(sel));
const esc = (x) => String(x == null ? "" : x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const state = { n: {}, c: {}, o: {}, site: "", admitDx: "", meds: [], medsLoaded: false, f: null, chart: {} };

const VITALS = [
  { id: "temp", label: "Temp (Tmax 24 h)", unit: "deg C" }, { id: "hr", label: "Heart rate", unit: "/min" }, { id: "sbp", label: "Systolic BP", unit: "mmHg" },
  { id: "rr", label: "Resp rate", unit: "/min" }, { id: "spo2", label: "SpO2", unit: "%" }, { id: "wbc", label: "WBC", unit: "x10^9/L" },
  { id: "anc", label: "ANC", unit: "x10^9/L" }, { id: "cr", label: "Creatinine", unit: "umol/L" }, { id: "lactate", label: "Lactate", unit: "mmol/L" }];

/* ---------- chart values ---------- */
function chartVals(f, now) {
  const out = {}, last = (a) => (a && a.length ? a[a.length - 1] : null);
  if (!f) return out;
  const tt = (f.v.temp || []).filter((x) => now - x.t <= 24 * 36e5);
  if (tt.length) { const m = tt.reduce((a, b) => (b.v > a.v ? b : a)); out.temp = { v: m.v, t: m.t }; }
  ["hr", "sbp", "rr", "spo2"].forEach((k) => { const x = last(f.v[k]); if (x) out[k] = { v: x.v, t: x.t }; });
  ["wbc", "anc", "cr", "lactate"].forEach((k) => { const x = last(f.l[k]); if (x) out[k] = { v: x.v, t: x.t }; });
  if (!out.anc && f.l.wbc && f.l.neutPct) { const w = last(f.l.wbc), p = last(f.l.neutPct); if (w && p) out.anc = { v: Math.round(w.v * p.v) / 100, t: w.t, derived: true }; }
  const e = last(f.l.eos); if (e) out.eos = { v: e.v, t: e.t };
  return out;
}
const ago = (t) => { const h = Math.round((Date.now() - t) / 36e5); return h < 1 ? "just now" : h < 48 ? h + " h ago" : Math.round(h / 24) + " d ago"; };
function eff() {
  const o = {};
  VITALS.forEach((v) => { const m = R.num(state.n[v.id]); o[v.id] = m != null ? m : state.chart[v.id] ? state.chart[v.id].v : null; });
  return o;
}
const stateForRules = () => ({ n: Object.assign({}, state.n, { temp: eff().temp }), c: state.c, o: state.o, site: state.site, admitDx: state.admitDx, meds: state.meds, medsLoaded: state.medsLoaded });

/* ---------- build the (static) input sections once ---------- */
function build() {
  $("site").innerHTML = R.SITES.map((s) => `<option value="${s.id}">${esc(s.label)}</option>`).join("");
  $("vit").innerHTML = VITALS.map((v) => `<label>${v.label} (${v.unit})<input type="number" step="any" data-n="${v.id}" placeholder="chart"><span class="ch" id="ch-${v.id}"></span></label>`).join("");
  const cb = (x) => `<label><input type="checkbox" data-c="${x.id}"> <span>${esc(x.label)}</span></label>`;
  $("flags").innerHTML = R.FLAGS.map(cb).join("");
  $("devs").innerHTML = R.DEVICES.map((d) => `<label class="dev"><input type="checkbox" data-c="${d.id}"> <span>${esc(d.label)}</span> <input type="number" min="0" data-n="days_${d.id}" title="days since insertion" placeholder="days"></label>`).join("");
  $("hist").innerHTML = R.HISTORY.map(cb).join("");
  $("exam").innerHTML = R.EXAM.map(cb).join("");
  $("susp").innerHTML = R.SUSPECT.map(cb).join("");
  $("refs").innerHTML = R.REFS.map((r) => `<li>${esc(r)}</li>`).join("");
}
function syncInputs() {
  $$("[data-c]").forEach((e) => (e.checked = !!state.c[e.dataset.c]));
  $$("[data-n]").forEach((e) => (e.value = state.n[e.dataset.n] != null ? state.n[e.dataset.n] : ""));
  $("site").value = state.site || ""; $("admitDx").value = state.admitDx || "";
  VITALS.forEach((v) => { const x = state.chart[v.id]; $("ch-" + v.id).textContent = x ? "chart: " + x.v + (x.derived ? " (from WBC x neutrophil %)" : "") + ", " + ago(x.t) : "not in chart"; $$(`[data-n="${v.id}"]`)[0].placeholder = x ? String(x.v) : ""; });
}

/* ---------- outputs ---------- */
function drawTemp() {
  const e = eff(), b = R.tempBadge(state.site, e.temp);
  const cls = b.level === "ok" ? "ok" : b.level === "bad" ? "bad" : "warnb";
  $("tempbadge").innerHTML = `<div class="alert ${cls}"><b>Temperature verification (SCCM/IDSA 2023):</b> ${esc(b.text)} <span class="muted" style="color:inherit;opacity:.8">Prefer central temperature, or oral/rectal over axillary or tympanic.</span></div>`;
}
function drawActions(t) {
  $("actions").innerHTML = t.banners.length ? t.banners.map((b) => `<div class="alert ${b.cls}"><b>${esc(b.title)}:</b> ${esc(b.text)}</div>`).join("") : `<div class="alert info"><b>No red flag selected.</b> Tick red flags below as the bedside picture develops.</div>`;
  $("flagsum").textContent = t.sepsis ? t.why.join(", ") : t.hyper ? "hyperpyrexia" : "";
}
function drawDdx() {
  const d = R.ddx(stateForRules());
  const one = (x) => `<div class="dx ${x.fit ? "hit" : ""}"><span class="fitchip chip ${x.fit ? "t1" : ""}">${x.fit ? "fits " + x.fit + " clue" + (x.fit > 1 ? "s" : "") : ""}</span>
      <div class="nm">${esc(x.name)}${x.emergency ? ' <span class="chip emg">Emergency</span>' : ""}</div><div class="cl">${esc(x.clue)}</div>
      ${x.warn ? `<div class="wn">${esc(x.warn)}</div>` : ""}${x.pearl ? `<div class="pl">Pearl: ${esc(x.pearl)}</div>` : ""}</div>`;
  const rare = d.rare.some((x) => x.fit) ;
  $("ddx").innerHTML = `<h3 style="font-size:14px;margin:4px 0">Hospital-acquired infections (most likely)</h3>${d.inf.map(one).join("")}
    <details class="dd" ${rare ? "open" : ""}><summary>Less common infectious causes</summary><div class="ddb">${d.rare.map(one).join("")}</div></details>
    <h3 style="font-size:14px;margin:12px 0 4px">Noninfectious causes (time-sensitive first)</h3>${d.non.map(one).join("")}`;
  $("ddxsum").textContent = d.rankInf.length || d.rankNon.length ? "top: " + d.rankInf.concat(d.rankNon).sort((a, b) => b.fit - a.fit).slice(0, 2).map((x) => x.name.split(" / ")[0].split(" (")[0]).join(", ") : "";
}
function drawWork() {
  const w = R.workup(stateForRules()); let g = "", h = "";
  w.forEach((x) => {
    if (x.g !== g) { g = x.g; h += `<h3 style="font-size:14px;margin:12px 0 2px">${esc(g)}</h3>`; }
    h += `<label class="ord"><input type="checkbox" data-o="${x.id}" ${x.on ? "checked" : ""}><span class="t">${esc(x.text)}${x.warn && x.on ? `<div class="wn">${esc(x.warn)}</div>` : ""}<div class="why">${x.manual ? "changed by you" : x.auto ? "matched from the findings above" : "not indicated by the findings above"}</div></span></label>`;
  });
  const on = w.filter((x) => x.on);
  h += `<h3 style="font-size:14px;margin:14px 0 4px">Order-set summary</h3><textarea id="ordersum" readonly style="min-height:${40 + on.length * 22}px">${esc(on.map((x) => "- " + x.text).join("\n"))}</textarea>`;
  $("work").innerHTML = h; $("wsum").textContent = on.length + " selected";
}
function drawTreat(t) {
  const cur = t.sepsis ? "sepsis" : "stable";
  $("treat").innerHTML = `<div class="muted" style="margin-bottom:4px">Current triage state: <b>${t.sepsis ? "sepsis / unstable" + (t.neutropenic ? " / neutropenic" : "") : "stable"}</b>${t.hyper ? " - and hyperpyrexia emergency" : ""}. The matching pathway is outlined.</div>` +
    R.PATHWAYS.map((p) => `<div class="pw ${p.id === cur ? "on" : ""}"><h3>${esc(p.title)}</h3><ul>${p.items.map((i) => "<li>" + esc(i) + "</li>").join("")}</ul></div>`).join("") +
    (t.hyper ? `<div class="alert critical">Hyperpyrexia: evaluate for NMS, serotonin syndrome, malignant hyperthermia or severe withdrawal first; stop offending drugs and start active cooling per local protocol.</div>` : "");
}
function drawNote() {
  const ta = $("note"); ta.value = R.noteText(stateForRules(), eff());
}
function draw() { const t = R.triage(stateForRules()); drawTemp(); drawActions(t); drawDdx(); drawWork(); drawTreat(t); drawNote(); }

function drawMeds() {
  const m = state.meds;
  $("medlist").innerHTML = `<h3 style="font-size:14px;margin:10px 0 2px">New medications (past 1-3 weeks)</h3>` + (!state.medsLoaded ? `<div class="muted">Not read from a chart. Tick the drug history below instead.</div>` :
    m.length ? `<div class="scroll"><table><tr><th>Medicine</th><th>Started</th><th>Flag</th></tr>${m.map((x) => `<tr><td class="wrap">${esc(x.text)}</td><td>${x.days} d ago</td><td>${x.cls.includes("fever") ? '<span class="chip c-unknown">possible drug fever</span> ' : ""}${x.cls.includes("serot") ? '<span class="chip c-no">serotonergic / dopamine-blocking</span>' : ""}</td></tr>`).join("")}</table></div>` : `<div class="muted">No active medicine with a start date in the last 21 days.</div>`);
}

/* ---------- load ---------- */
function load(raw, note, errors, preset) {
  const now = Date.now(), f = raw ? C.parse(raw, { now }) : null;
  state.f = f; state.chart = chartVals(f, now);
  const p = preset && preset.sit ? preset.sit : {};
  state.n = Object.assign({}, p.n); state.c = Object.assign({}, p.c); state.o = {}; state.site = p.site || ""; state.admitDx = p.admitDx || "";
  const auto = [];
  if (f) {
    const ch = state.chart, set = (id, why) => { if (!state.c[id]) { state.c[id] = true; auto.push(why); } };
    const nm = R.newMeds(f, now, 21); state.meds = nm.list; state.medsLoaded = true;
    if (state.n.admitDays == null && f.admitT) { state.n.admitDays = Math.floor((now - f.admitT) / 864e5); auto.push("days since admission"); }
    if (ch.sbp && ch.sbp.v < 90) set("f_hypo", "hypotension (SBP " + ch.sbp.v + ")");
    if (ch.lactate && ch.lactate.v > 2) set("f_lact", "lactate " + ch.lactate.v);
    if (ch.anc && ch.anc.v < 0.5) set("f_neut", "neutropenia (ANC " + ch.anc.v + ")");
    if (ch.eos && ch.eos.v > 0.5) set("h_eos", "eosinophils " + ch.eos.v);
    if (f.cls.abx && f.cls.abx.length) set("h_abx", "antibiotics on the chart");
    if ((f.cls.immuno && f.cls.immuno.length) || (f.cls.chemo && f.cls.chemo.length) || f.prob.transplant || f.prob.hiv) set("h_immuno", "immunosuppression on the chart");
    if (state.meds.some((x) => x.cls.includes("fever"))) set("h_newdrug", "possible drug-fever medicine started in the last 3 weeks");
    if (state.meds.some((x) => x.cls.includes("serot"))) set("h_serot", "serotonergic or dopamine-blocking medicine");
    if (nm.noDate) auto.push(nm.noDate + " active order(s) have no start date and are not in the 1-3 week list");
  } else { state.meds = []; state.medsLoaded = false; }
  $("pstatus").textContent = note; $("clear").hidden = !raw;
  $("errs").innerHTML = errors && errors.length ? "Could not read: " + errors.map(esc).join("; ") + ". The tool still works with manual entry." : "";
  $("autonote").textContent = auto.length ? "Filled from the chart: " + auto.join("; ") + ". Everything can be changed by hand." : "";
  syncInputs(); drawMeds(); draw();
}

/* ---------- events ---------- */
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "testsel") return;
  if (t.matches("[data-c]")) { state.c[t.dataset.c] = t.checked; draw(); }
  else if (t.matches("[data-o]")) { state.o[t.dataset.o] = t.checked; draw(); }
  else if (t.id === "site") { state.site = t.value; draw(); }
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.matches("[data-n]")) {
    state.n[t.dataset.n] = t.value;
    const k = t.dataset.n, v = eff();
    const auto = (id, on) => { if (on != null) { state.c[id] = on; const el = $$(`[data-c="${id}"]`)[0]; if (el) el.checked = on; } };
    if (k === "sbp") auto("f_hypo", v.sbp == null ? null : v.sbp < 90);
    if (k === "lactate") auto("f_lact", v.lactate == null ? null : v.lactate > 2);
    if (k === "anc") auto("f_neut", v.anc == null ? null : v.anc < 0.5);
    draw();
  } else if (t.id === "admitDx") { state.admitDx = t.value; drawNote(); }
});
$("copy").onclick = () => { const ta = $("note"); ta.select(); try { navigator.clipboard.writeText(ta.value); } catch (e) { document.execCommand("copy"); } $("copied").textContent = "Copied. Paste into PowerChart and edit before signing."; };
$("clear").onclick = () => { $("testsel").value = ""; load(null, "Open from Cerner to read the chart, or pick a made-up patient:"); };
const SAMPLES = window.FEVER_SAMPLES || [];
SAMPLES.forEach((p, i) => { const o = document.createElement("option"); o.value = i; o.textContent = p.label; $("testsel").appendChild(o); });
$("testsel").onchange = () => { const p = SAMPLES[$("testsel").value]; if (!p) return $("clear").onclick(); load(p.build(Date.now()), "Made-up patient: " + p.label, [], p); };

async function fromChart() {
  if (typeof FHIR === "undefined" || !(location.search.includes("code=") || location.search.includes("complete=") || sessionStorage.getItem("SMART_KEY"))) return;
  $("pstatus").textContent = "Reading the chart...";
  try {
    const client = await FHIR.oauth2.ready();
    const { raw, errors } = await C.gather(client, (msg) => ($("pstatus").textContent = msg));
    load(raw, "Chart read (read-only). Nothing is sent anywhere. Tick the bedside findings below.", errors);
  } catch (e) { $("pstatus").textContent = "Could not read the chart: " + (e && e.message ? e.message : e) + ". Manual entry and the made-up patients still work."; }
}
build(); syncInputs(); drawMeds(); draw();
const demo = new URLSearchParams(location.search).get("demo");
if (demo && SAMPLES[+demo - 1]) { $("testsel").value = String(+demo - 1); $("testsel").onchange(); } else { fromChart(); }
