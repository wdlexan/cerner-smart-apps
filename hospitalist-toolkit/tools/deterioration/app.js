/* Early deterioration page. Read-only from the chart; your selections stay in this page (thresholds are kept in this browser). UNVERIFIED draft. */
const R = window.DETRules, C = window.DETChart, HR = C.HR;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const num = (id) => { const v = parseFloat($(id).value); return isFinite(v) ? v : null; };
const r1 = (x) => Math.round(x * 10) / 10;
const state = { chart: null, manual: [], ev: null, cfg: {} };
try { state.cfg = JSON.parse(localStorage.getItem("det_cfg_v1") || "{}") || {}; } catch (e) { state.cfg = {}; }
const saveCfg = () => { try { localStorage.setItem("det_cfg_v1", JSON.stringify(state.cfg)); } catch (e) {} };
const TIER_CLASS = ["t0", "t1", "t2", "t3"], SEV = { red: ["Red flag", "c-no"], review: ["Review level", "c-unknown"], drift: ["Drift", "c-b"], nurse: ["Nurse", "c-b"] };

/* everything the rules need: the chart first, then typed sets, then the ticks on this page */
function facts() {
  const ch = state.chart, f = { v: {}, l: {}, cls: ch ? ch.cls : {}, prob: ch ? ch.prob : {}, probText: ch ? ch.probText : [], o2Seen: ch ? ch.o2Seen : false, rate: {}, opts: {} };
  Object.keys(ch ? ch.v : {}).forEach((k) => (f.v[k] = ch.v[k].slice()));
  state.manual.forEach((m) => ["hr", "sbp", "rr", "spo2", "o2", "temp"].forEach((k) => { if (m[k] != null) (f.v[k] = f.v[k] || []).push({ t: m.t, v: m[k] }); }));
  Object.keys(f.v).forEach((k) => f.v[k].sort((a, b) => a.t - b.t));
  const named = (k) => (ch && ch.rate[k]) || "ticked on this page";
  if ($("f-bb").checked) f.rate.bb = named("bb"); if ($("f-dilt").checked) f.rate.dilt = named("dilt"); if ($("f-dig").checked) f.rate.dig = named("dig"); if ($("f-amio").checked) f.rate.amio = named("amio");
  if ($("f-paced").checked) f.rate.paced = true;
  f.opts = { concern: $("concern").checked, concernWhy: $("concernWhy").value, newConfusion: $("newconf").checked, scale2: $("target").value === "s2" };
  return f;
}

const tile = (k, big, sub, tone) => `<div class="tile ${tone || ""}"><div class="k">${k}</div><div class="big">${big}</div><div class="s">${sub || ""}</div></div>`;
const bl = (ev, k, u) => (ev.base[k] ? ` · own baseline ${r1(ev.base[k].v)}${u || ""}` : " · no baseline yet");

function draw() {
  const f = facts(), ev = R.evaluate(f, state.cfg, Date.now()); state.ev = ev; state.f = f;
  const c = ev.cur, n = ev.news, nt = n.now.total;
  $("tiles").innerHTML = [
    tile("Early-deterioration tier", esc(ev.name), esc(ev.why), TIER_CLASS[ev.tier]),
    tile("NEWS2 now", nt, n.prior ? `was ${n.prior.total} about 12 h ago (${n.delta >= 0 ? "+" : ""}${n.delta})` : "no reading 12 h ago", nt >= 7 ? "t3" : nt >= 5 ? "t2" : "t0"),
    tile("Heart rate", c.hr != null ? c.hr : "?", (ev.blunted.on ? "<b>blunted</b> by " + esc(ev.blunted.why.join(", ")) : "no rate-limiting drug") + bl(ev, "hr"), ev.triggers.some((t) => t.id === "hr") ? "t2" : ""),
    tile("Respiratory rate", c.rr != null ? c.rr : "?", bl(ev, "rr").slice(3), ev.triggers.some((t) => t.id === "rr") ? "t2" : ""),
    tile("Systolic BP", c.sbp != null ? c.sbp : "?", bl(ev, "sbp").slice(3), ev.triggers.some((t) => t.id === "sbp") ? "t2" : ""),
    tile("SpO2 / oxygen", c.spo2 != null ? c.spo2 + "%" : "?", (c.onO2 ? c.o2L + " L/min" : c.onO2 === false ? "room air" : "oxygen not charted") + bl(ev, "spo2", "%"), ev.triggers.some((t) => t.id === "spo2" || t.id === "o2new" || t.id === "o2up" || t.id === "o2red") ? "t2" : "")].join("");
  drawFlags(ev); drawTrend(f, ev); drawSteps(ev); drawVitals(f);
  const ctx = { patient: $("ptlabel").value.trim(), problems: state.chart ? state.chart.probText : [], nurseText: f.opts.concern ? f.opts.concernWhy : "" };
  $("sbar").value = R.sbar(ev, ctx); $("note").value = R.noteLines(ev).map((x, i) => (i ? "- " : "") + x).join("\n");
  $("tiersum").textContent = ev.name;
}

function drawFlags(ev) {
  const rows = ev.triggers.map((t) => `<tr><td><span class="chip ${SEV[t.sev][1]}">${SEV[t.sev][0]}</span></td><td class="wrap"><b>${esc(t.label)}</b>${t.detail ? `<br><span class="muted">${esc(t.detail)}</span>` : ""}</td><td class="num">${t.from !== "" && t.from != null ? esc(t.from) + " → " + esc(t.to) : ""}</td></tr>`).join("");
  $("flags").innerHTML = (rows ? `<table><tr><th>Level</th><th>What changed</th><th>Own baseline → now</th></tr>${rows}</table>` : `<div class="alert info"><b>Nothing flagged.</b>No sign of drift from this patient's own baseline in the data shown. That does not mean the patient is safe: if you are worried, tick "Nurse is worried".</div>`) +
    (ev.notes.length ? ev.notes.map((x) => `<div class="alert action">${esc(x)}</div>`).join("") : "") +
    (ev.assumed.length ? `<div class="muted" style="margin-top:6px">Assumed because not charted: ${ev.assumed.map(esc).join("; ")}.</div>` : "") +
    `<div class="muted" style="margin-top:6px">NEWS2 parts now: ${Object.entries(ev.news.now.parts).map(([k, v]) => `${R.PNAME[k]} ${v}`).join(", ") || "none"}${ev.news.now.miss.length ? " · missing: " + ev.news.now.miss.map((k) => R.PNAME[k]).join(", ") : ""}</div>`;
  $("flagsum").textContent = ev.triggers.length ? ev.triggers.length + " finding" + (ev.triggers.length > 1 ? "s" : "") : "none";
}

function spark(label, a, base, unit) {
  const now = Date.now(), W = 300, H = 96, T0 = now - 72 * HR, pts = (a || []).filter((x) => x.t >= T0);
  if (!pts.length) return `<div class="spark"><b>${label}</b><div class="muted">no readings in 72 h</div></div>`;
  const vals = pts.map((x) => x.v).concat(base ? [base.v] : []); let mn = Math.min(...vals), mx = Math.max(...vals); if (mx - mn < 4) { mn -= 2; mx += 2; } const sp = mx - mn; mn -= sp * 0.12; mx += sp * 0.12;
  const xs = (t) => 8 + ((t - T0) / (72 * HR)) * (W - 16), ys = (v) => H - 18 - ((v - mn) / (mx - mn)) * (H - 34);
  const path = pts.map((p, i) => (i ? "L" : "M") + xs(p.t).toFixed(1) + " " + ys(p.v).toFixed(1)).join(" "), lp = pts[pts.length - 1];
  const win = `<rect x="${xs(T0)}" y="14" width="${xs(now - 12 * HR) - xs(T0)}" height="${H - 32}" fill="#0b6bcb" opacity=".07"/>`;
  const bline = base ? `<line x1="8" x2="${W - 8}" y1="${ys(base.v)}" y2="${ys(base.v)}" stroke="#5f6c7b" stroke-dasharray="4 3" opacity=".8"/>` : "";
  return `<div class="spark"><b>${label}</b> <span class="muted">now ${r1(lp.v)}${unit || ""}${base ? " · baseline " + r1(base.v) : ""}</span><svg viewBox="0 0 ${W} ${H}" width="100%">${win}${bline}<path d="${path}" fill="none" stroke="#c0392b" stroke-width="2"/>` +
    pts.map((p) => `<circle cx="${xs(p.t)}" cy="${ys(p.v)}" r="2.6" fill="#c0392b"><title>${r1(p.v)}${unit || ""}, ${new Date(p.t).toLocaleString()}</title></circle>`).join("") +
    `<text x="8" y="${H - 3}">72 h ago</text><text x="${W - 30}" y="${H - 3}">now</text></svg></div>`;
}
function drawTrend(f, ev) {
  $("trend").innerHTML = `<div class="sgrid">${spark("Heart rate", f.v.hr, ev.base.hr)}${spark("Respiratory rate", f.v.rr, ev.base.rr)}${spark("Systolic BP", f.v.sbp, ev.base.sbp)}${spark("SpO2 %", f.v.spo2, ev.base.spo2)}${spark("Oxygen L/min", f.v.o2, null)}${spark("Temperature", f.v.temp, ev.base.temp)}</div>` +
    `<div class="muted">Shaded area and dashed line = this patient's own baseline (median of readings 12-72 h ago). Red dots = readings.</div>`;
}

function drawSteps(ev) {
  const ch = ["No flag", "Teams / secure-message heads-up, no reply needed", "Teams / secure message with a reply timer; phone if no reply in " + ev.ackMin + " min", "Phone call now, with the SBAR sent as it connects"][ev.tier];
  $("steps").innerHTML = `<div class="verdict ${TIER_CLASS[ev.tier]}"><div class="big">${esc(ev.name)}</div><div>${esc(ev.why)}. Channel: ${esc(ch)}.</div></div><ul>${R.steps(ev).map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` +
    `<div class="muted">A draft: replace the times and wording with your unit's escalation policy. The nurse can always go up a level; nothing here should ever hold a call back.</div>`;
}

function drawVitals(f) {
  const keys = ["hr", "rr", "sbp", "spo2", "o2", "temp"], rows = {};
  keys.forEach((k) => (f.v[k] || []).forEach((p) => { const m = Math.round(p.t / 120000); (rows[m] = rows[m] || { t: p.t })[k] = p.v; }));
  const list = Object.values(rows).sort((a, b) => b.t - a.t).slice(0, 10);
  $("latest").innerHTML = list.length ? `<div class="scroll"><table><tr><th>Time</th><th>HR</th><th>RR</th><th>SBP</th><th>SpO2</th><th>O2 L/min</th><th>Temp</th></tr>` +
    list.map((r) => `<tr><td>${new Date(r.t).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td>${keys.map((k) => `<td class="num">${r[k] != null ? r1(r[k]) : ""}</td>`).join("")}</tr>`).join("") + `</table></div>` : `<div class="muted">No vital signs yet. Open from Cerner, pick a made-up patient, or add a set above.</div>`;
  $("vlist").innerHTML = state.manual.map((m, i) => `<span class="chip c-b">${new Date(m.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · HR ${m.hr ?? "-"}, RR ${m.rr ?? "-"}, SBP ${m.sbp ?? "-"}, SpO2 ${m.spo2 ?? "-"} <a href="#" data-rm="${i}">remove</a></span> `).join("");
  $("vlist").querySelectorAll("[data-rm]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); state.manual.splice(+a.dataset.rm, 1); draw(); }));
}

/* ---- thresholds editor ---- */
const CFG_LABELS = { rrRise: "Breathing rate rise from own baseline", rrWatch: "Breathing rate: drift at", rrRed: "Breathing rate: red flag at", sbpDropAbs: "BP drop from baseline (mmHg)", sbpDropPct: "BP drop from baseline (%)", sbpLow: "SBP: drift under", sbpRed: "SBP: red flag at or under",
  hrRise: "Heart rate rise (no rate-limiting drug)", hrRiseBlunted: "Heart rate rise ON a rate-limiting drug", hrHighBlunted: "Heart rate that counts on a rate-limiting drug", hrRed: "Heart rate: red flag at", spo2Fall: "SpO2 fall from baseline (points)", o2Rise: "Oxygen rise in 12 h (L/min)", o2Red: "Oxygen: red flag at (L/min)",
  tempHigh: "Temperature: high at", tempLow: "Temperature: low at or under", newsReview: "NEWS2 for Review", newsUrgent: "NEWS2 for Urgent", newsRise: "NEWS2 rise in 12 h: drift", newsRiseReview: "NEWS2 rise in 12 h: Review", lactateWatch: "Lactate: drift at", lactateRed: "Lactate: red flag at", driftToReview: "Drift signs together that make it Review", ackMinutesReview: "Minutes to wait for a reply (Review)" };
function drawCfg() {
  const eff = R.merge(R.DEFAULTS, state.cfg);
  $("cfg").innerHTML = `<div class="cfg">` + Object.keys(R.DEFAULTS).filter((k) => CFG_LABELS[k]).map((k) => `<label>${CFG_LABELS[k]} <input type="number" step="any" data-k="${k}" value="${eff[k]}" class="${state.cfg[k] != null ? "typed" : ""}"></label>`).join("") + `</div>`;
  $("cfg").querySelectorAll("input").forEach((i) => (i.oninput = () => { const v = parseFloat(i.value); if (isFinite(v)) state.cfg[i.dataset.k] = v; else delete state.cfg[i.dataset.k]; saveCfg(); i.classList.toggle("typed", state.cfg[i.dataset.k] != null); draw(); }));
}
$("cfgreset").onclick = () => { state.cfg = {}; saveCfg(); drawCfg(); draw(); };

/* ---- load ---- */
function load(raw, note, errors, preset) {
  state.chart = raw ? C.parse(raw) : null; state.manual = [];
  const p = (preset && preset.sit) || {}, ch = state.chart;
  $("f-bb").checked = !!(ch && ch.rate.bb); $("f-dilt").checked = !!(ch && ch.rate.dilt); $("f-dig").checked = !!(ch && ch.rate.dig); $("f-amio").checked = !!(ch && ch.rate.amio); $("f-paced").checked = !!(ch && ch.rate.paced);
  $("concern").checked = !!p.concern; $("concernWhy").value = p.concernWhy || ""; $("newconf").checked = false;
  $("target").value = p.scale2 ? "s2" : "s1";
  $("ptsum").textContent = ch ? [ch.sex, ch.age != null ? ch.age + " y" : "", ch.probText.slice(0, 2).join(", ")].filter(Boolean).join(", ") : "";
  $("pstatus").textContent = note; $("clear").hidden = !raw;
  $("copdwarn").hidden = !(ch && ch.prob.copd && $("target").value === "s1");
  $("errs").innerHTML = errors && errors.length ? "Could not read: " + errors.map(esc).join("; ") + ". Anything missing can be typed in below." : "";
  draw();
}
["f-bb", "f-dilt", "f-dig", "f-amio", "f-paced", "concern", "concernWhy", "newconf", "target"].forEach((id) => ($(id).onchange = () => { $("copdwarn").hidden = !(state.chart && state.chart.prob.copd && $("target").value === "s1"); draw(); }));
$("ptlabel").oninput = draw;
$("addv").onclick = () => {
  const m = { t: Date.now() - (num("v-ago") || 0) * HR, hr: num("v-hr"), sbp: num("v-sbp"), rr: num("v-rr"), spo2: num("v-spo2"), o2: num("v-o2"), temp: num("v-temp") };
  if (["hr", "sbp", "rr", "spo2", "o2", "temp"].every((k) => m[k] == null)) return;
  state.manual.push(m); ["v-hr", "v-sbp", "v-rr", "v-spo2", "v-o2", "v-temp"].forEach((id) => ($(id).value = "")); draw();
};
const copy = (id) => () => { $(id).select(); try { navigator.clipboard.writeText($(id).value); } catch (e) { document.execCommand("copy"); } };
$("copysbar").onclick = copy("sbar"); $("copy").onclick = copy("note");
$("clear").onclick = () => { $("testsel").value = ""; load(null, "Open from Cerner to read the chart, or pick a made-up patient:"); };
const SAMPLES = window.DET_SAMPLES || [];
SAMPLES.forEach((p, i) => { const o = document.createElement("option"); o.value = i; o.textContent = p.label; $("testsel").appendChild(o); });
$("testsel").onchange = () => { const p = SAMPLES[$("testsel").value]; if (!p) return $("clear").onclick(); load(p.build(Date.now()), "Made-up patient: " + p.label, [], p); };

async function fromChart() {
  if (typeof FHIR === "undefined" || !(location.search.includes("code=") || location.search.includes("complete=") || sessionStorage.getItem("SMART_KEY"))) return;
  $("pstatus").textContent = "Reading the chart…";
  try {
    const client = await FHIR.oauth2.ready();
    const { raw, errors } = await C.gather(client, (msg) => ($("pstatus").textContent = msg));
    load(raw, "Chart read (read-only). Nothing is sent anywhere. Tick the nurse concern, and the oxygen target if it is not the usual.", errors);
  } catch (e) { $("pstatus").textContent = "Could not read the chart: " + (e && e.message ? e.message : e) + ". The made-up patients and typed vital signs still work."; }
}
let planBound = false;
const bindPlan = () => { if (planBound || !window.TKNoteBridge) return; planBound = true; TKNoteBridge.setPlan({ problem: "Early deterioration", plan: () => (state.ev ? R.noteLines(state.ev) : []) }); };   // "Insert Plan into Daily Note" bar; the bridge script loads after this one
bindPlan(); window.addEventListener("load", bindPlan);
drawCfg(); draw(); fromChart();
