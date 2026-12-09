/* COPD tab UI. Chart is read-only; "Sync to Rounding Notebook" writes straight into the notebook patient's p.* fields (js/copd.js applyToPatient), no message bridge. UNVERIFIED draft. */
const R = window.CopdRules, $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const NB_KEY = "rounding-notebook-v1", today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const state = { chart: null, last: null, src: {}, adm: null };
const ul = (a) => "<ul>" + a.filter(Boolean).map((t) => "<li>" + t + "</li>").join("") + "</ul>";
const tile = (k, big, sub, tone) => `<div class="tile ${tone || ""}"><div class="k">${k}</div><div class="big">${big}</div><div class="s">${sub || ""}</div></div>`;
const alertBox = (cls, t) => `<div class="alert ${cls}">${t}</div>`;

/* generated controls: bundle ticks and vaccines already given */
$("bundle").innerHTML = "<b>Non-pharmacologic bundle</b>" + R.BUNDLE.map(([k, t]) => `<div><label class="inl"><input type="checkbox" id="b-${k}" data-in> ${esc(t)}</label></div>`).join("");
$("vaxbox").innerHTML = "<b>Vaccines already given</b> <span class=\"muted\">(unticked ones become a discharge to-do)</span><div class=\"row\">" + R.VACCINES.map((v, i) => `<label class="inl"><input type="checkbox" id="v-${i}" data-in> ${esc(v)}</label>`).join("") + "</div>";

const num = (id) => { const v = parseFloat($(id).value); return isFinite(v) ? v : null; };
const chk = (id) => $(id).checked;
function readInputs() { const o = {}; document.querySelectorAll("[data-in]").forEach((e) => { o[e.id] = e.type === "checkbox" ? e.checked : e.value; }); return o; }
function writeInputs(o) { Object.keys(o || {}).forEach((k) => { const e = $(k); if (!e) return; if (e.type === "checkbox") e.checked = !!o[k]; else { e.value = o[k]; if (o[k] !== "" && e.type === "number") e.classList.add("typed"); } }); }
/* fill a field only if it is empty (or was auto-filled from the admission note and a better source arrives) and you have not typed in it. src: "fhir" | "adm" */
function fill(id, v, src, note) { const e = $(id); if (!e || v == null || e.classList.contains("typed")) return false; if (e.value !== "" && !(state.src[id] === "adm")) return false; e.value = Math.round(v * 100) / 100; state.src[id] = src || "fhir"; if (note) note(); return true; }
function fillBool(id, src) { const e = $(id); if (!e || e.checked) return false; e.checked = true; state.src[id] = src || "adm"; return true; }

function compute() {
  const fev = num("fev1pct"), ratio = num("ratio"), mm = $("mmrc").value === "" ? null : +$("mmrc").value, cat = num("cat"), exac = num("exac"), eos = num("eos");
  const grade = R.goldGrade(fev) || (num("goldN") != null ? num("goldN") : null), grp = R.group({ exac, mmrc: mm, cat }), obs = R.obstruction(ratio);
  const reg = R.regimen({ group: grp, eos, exacOnTriple: chk("exacOnTriple"), chronicBronchitis: chk("chronicBronchitis"), formerSmoker: chk("formerSmoker"), fev1pct: fev });
  reg.short = grp === "E" && eos != null && eos >= 300 ? "triple inhaler (LABA + LAMA + ICS)" : "LABA + LAMA inhaler";
  const vin = { ph: num("ph"), pco2: num("pco2"), hco3: num("hco3"), lactate: num("lactate"), spo2: num("spo2") }, vb = Object.assign({}, vin, R.vbg(vin, nbTargetText()));
  const bo = R.bode({ bmi: num("bmi"), fev1pct: fev, mmrc: mm, sixmwd: num("sixmwd") });
  const o2 = R.homeO2({ pao2: num("pao2"), chfPH: chk("chfph"), spo2Rest6: chk("spo2rest6"), ambDrop: chk("ambdrop"), ambMinutes: num("ambmin"), noctPct: num("noctpct"), noctHours: num("nocthrs"), osaCleared: chk("osa"), smokerUnsafe: chk("unsafe"), raWithin72h: chk("ra72") });
  const sp = vin.spo2, borderline = (sp != null && sp <= 92) || (num("pao2") != null && num("pao2") <= 65) || o2.qualifies || chk("ambdrop");
  const bundle = {}; R.BUNDLE.forEach(([k]) => { bundle[k] = chk("b-" + k); });
  const missingVax = R.VACCINES.filter((v, i) => !chk("v-" + i));
  const an = R.anthonisen({ dyspnea: chk("dysp"), sputumVol: chk("spvol"), purulence: chk("purul"), ventilated: chk("vent") });
  const s = { target: nbTargetText(), today: today(), gradeN: grade, grp, fev1pct: fev, ratio, eos, bode: bo, vbg: vb, reg, o2, exacerbating: chk("exacerbating"), saNeeded: reg.sa, o2Borderline: borderline, bundle, missingVax, smoker: chk("smokerNow") ? true : undefined };
  return { s, grade, grp, obs, reg, vb, bo, o2, an, payload: R.notebook(s), mm, fev };
}

/* Medications card: PDF links + the full Canadian directory; classes recommended for the selected GOLD 2026 group are highlighted */
function drawMeds(c) {
  const M = window.CopdMeds; if (!M) return;
  $("medlinks").innerHTML = M.LINKS.map((l) => `<a class="lnk" href="${l.url}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join("");
  const rec = M.recommended({ group: c.grp, eos: c.s.eos, exacOnTriple: chk("exacOnTriple") });
  const cov = (v) => v ? `<span class="chip ${v === "Special Authority" ? "c-sa" : "c-yes"}">${esc(v === "Special Authority" ? "SA" : v)}</span>` : '<span class="muted">not listed here</span>';
  $("medtable").innerHTML = (c.grp ? `<div class="muted">Highlighted: classes recommended for Group ${esc(c.grp)}.</div>` : '<div class="muted">Stage the patient (section 1) to highlight the recommended classes.</div>')
    + '<table class="meds"><thead><tr><th>Brand</th><th>Generic</th><th>Device / dose</th><th>BC PharmaCare</th></tr></thead>'
    + M.CLASSES.map((k) => { const on = rec.includes(k.key); return `<tbody class="${on ? "medrec" : ""}"><tr><th colspan="4">${on ? "&#9733; " : ""}${esc(k.name)}${k.note ? ` <span class="muted">${esc(k.note)}</span>` : ""}</th></tr>`
      + k.meds.map((m) => `<tr class="${on ? "medrec" : ""}"><td>${esc(m.brand)}</td><td>${esc(m.generic)}</td><td>${esc(m.device)}</td><td>${cov(m.cov)}</td></tr>`).join("") + "</tbody>"; }).join("")
    + '</table><div class="muted">Coverage: Regular Benefit or Special Authority (SA, Form 5362). Check the current PharmaCare formulary. Unverified decision support.</div>';
}

/* COPD Action Plan card (actionplan.js): auto-fills from the notebook patient and the tool state; a field you type in is never overwritten */
const AP_IDS = ["name", "date", "gp", "provider", "spo2", "o2flow", "maint", "reliever", "pred", "abx"], apTyped = {};
function planFields() { const f = {}; AP_IDS.forEach((k) => { f[k] = $("ap-" + k).value; }); return f; }
function drawPlan(c) {
  const P = window.CopdPlan; if (!P) return;
  const tg = nbTarget(), gp = tg && (tg.p.ccDoctors || []).find((x) => /family|gp|general pract/i.test(x.role || "")),
    d = P.defaults({ name: (tg && tg.p.name) || "", today: today(), gp: gp ? gp.name : "", regimen: c.reg.regimen && c.grp ? c.reg.regimen : "", homeO2: c.o2 });
  AP_IDS.forEach((k) => { const el = $("ap-" + k); if (!apTyped[k] && document.activeElement !== el) el.value = d[k]; });
  if (!$("ap-predlist").children.length) { $("ap-predlist").innerHTML = P.PRED.map((x) => `<option value="${esc(x)}">`).join(""); $("ap-abxlist").innerHTML = P.ABX.map((x) => `<option value="${esc(x)}">`).join(""); $("ap-pred").setAttribute("list", "ap-predlist"); $("ap-abx").setAttribute("list", "ap-abxlist"); }
  $("ap-links").innerHTML = P.LINKS.map((l) => `<a class="lnk" href="${l.url}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join("");
}
document.addEventListener("input", (e) => { if (e.target.classList && e.target.classList.contains("apf")) apTyped[e.target.id.slice(3)] = true; });
function planPrint() {
  const fr = document.createElement("iframe"); fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0"; document.body.appendChild(fr);
  fr.srcdoc = window.CopdPlan.html(planFields()); fr.onload = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { toast("Could not open the print dialog."); } setTimeout(() => fr.remove(), 60000); };
}
async function planCopy() {
  const P = window.CopdPlan, f = planFields(), txt = P.text(f), one = P.line(f); let ok = false;
  try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) { const t = document.createElement("textarea"); t.value = txt; document.body.appendChild(t); t.select(); try { ok = document.execCommand("copy"); } catch (e2) {} t.remove(); }
  const tg = nbTarget(); let wrote = false;
  if (tg) {
    try { const fr = window.parent.document.querySelector('#frames iframe[data-k="round"]'), w = fr && fr.contentWindow; if (w && typeof w.copdPlanApply === "function") wrote = w.copdPlanApply(tg.id, one); } catch (e) {}
    if (!wrote) { const S = nbStore(), p = S && S.patients.find((x) => x.id === tg.id); if (p) { P.applyLine(p, one); S.savedAt = Date.now(); try { localStorage.setItem(NB_KEY, JSON.stringify(S)); wrote = true; } catch (e) {} } }
  }
  toast((ok ? "Action plan copied" : "Could not copy") + (wrote ? " and added to the discharge items." : tg ? "; could not write to the notebook." : "; no notebook patient is open."));
}
$("ap-print").onclick = planPrint; $("ap-copy").onclick = planCopy;

function draw() {
  const c = compute(), s = c.s; state.last = c;
  $("tiles").innerHTML = tile("GOLD grade", c.grade ? "GOLD " + c.grade : "?", c.obs === false ? "FEV1/FVC ≥ 0.70: obstruction not confirmed" : c.obs ? "FEV1/FVC &lt; 0.70 confirms obstruction" : "enter FEV1/FVC", c.grade >= 3 ? "t2" : c.grade ? "t1" : "")
    + tile("ABE group", c.grp ? "Group " + c.grp : "?", c.grp === "E" ? "≥ 1 moderate / severe exacerbation" : c.grp === "B" ? "symptomatic, no exacerbations" : c.grp === "A" ? "few symptoms, no exacerbations" : "needs exacerbations + mMRC / CAT", c.grp === "E" ? "t2" : c.grp ? "t1" : "")
    + tile("Home O2", c.o2.status === "QUALIFIES" ? "Qualifies" : c.o2.status === "DOES NOT QUALIFY" ? "Does not qualify" : "Not tested", c.o2.types.join(" / ") || "room-air ABG / walk / overnight oximetry", c.o2.qualifies ? "t0" : c.o2.tested ? "t1" : "")
    + tile("BODE", c.bo.points != null ? c.bo.points + "/10" : "?", c.bo.points != null ? "~" + c.bo.survival + "% 4-year survival" : "needs " + c.bo.missing.join(", "), c.bo.points >= 7 ? "t3" : c.bo.points >= 5 ? "t2" : c.bo.points != null ? "t1" : "")
    + tile("Gas", c.vb.short || (c.vb.ph != null ? "see below" : "?"), c.vb.acidosis ? "hypercapnic acidosis" : "target SpO2 88–92%", c.vb.acidosis ? "t3" : "");
  const al = []; if (c.vb.acidosis) al.push(alertBox("urgent", "<b>pH &lt; 7.35 with hypercapnia.</b> Acute hypercapnic acidosis: consider BiPAP / NIV and repeat the gas."));
  if (c.grp === "E" && c.reg.warns.length) c.reg.warns.forEach((w) => al.push(alertBox("action", esc(w))));
  if (c.bo.goc) al.push(alertBox("action", "<b>BODE ≥ 7:</b> discuss goals of care, palliative care and respirology follow-up."));
  al.push(alertBox("info", "Target SpO2 88–92% in COPD with hypercapnia risk; avoid hyperoxia."));
  $("alerts").innerHTML = al.join("");
  $("regimen").innerHTML = `<div class="alert info"><b>Regimen (GOLD 2026):</b> ${esc(c.reg.regimen)} ${c.reg.sa ? '<span class="chip c-sa">BC PharmaCare Special Authority</span>' : ""}</div>`
    + (c.reg.escalation.length ? `<div class="alert action"><b>Still exacerbating on triple therapy:</b>${ul(c.reg.escalation.map(esc))}</div>` : "");
  drawMeds(c); drawPlan(c);
  $("anth").innerHTML = alertBox(c.an.abx ? "action" : "info", esc(c.an.text)) + (c.s.exacerbating ? `<div><b>Action plan:</b> Prednisone 40 mg PO daily x 5 days (last dose ${R.nice(R.addDays(s.today, 4))}, day 1 = ${R.nice(s.today)}).</div><div><b>Mimic screen:</b>${ul(R.MIMICS.map(esc))}</div>` : "");
  const v = c.vb, vl = []; if (v.flags && v.flags.length) vl.push("Out of venous range: " + v.flags.map(esc).join(", ")); if (v.comp) vl.push("<b>" + esc(v.comp) + "</b>"); (v.lines || []).forEach((t) => vl.push(esc(t)));
  $("vbgout").innerHTML = v.ph == null && v.pco2 == null && v.hco3 == null ? "" : `<div class="muted">Venous reference: pH 7.31–7.41, PvCO2 41–51 mmHg, HCO3 22–29 mmol/L. 1-2-3-4-5 rule: HCO3 rises 1 per 10 mmHg PCO2 (acute) or 4 per 10 (chronic).</div>` + ul(vl);
  const o = c.o2; $("o2out").innerHTML = `<div class="alert ${o.qualifies ? "info" : "action"}"><span class="chip ${o.qualifies ? "c-yes" : "c-no"}">${esc(o.status)}</span> ${esc(o.label)}</div>` + ul(o.notes.concat(o.blockers).map(esc)) + `<div class="muted">MedPRO Respiratory Care hospital discharge fax: <b>1-888-310-1441</b></div>`;
  $("bodeout").innerHTML = c.bo.points != null ? `<div class="alert ${c.bo.goc ? "urgent" : "info"}"><b>BODE ${c.bo.points}/10</b> (B ${c.bo.parts.B} + O ${c.bo.parts.O} + D ${c.bo.parts.D} + E ${c.bo.parts.E}): about ${c.bo.survival}% 4-year survival. Interpret only when stable, not during an acute exacerbation.${c.bo.goc ? " Raise goals of care, palliative care and respirology." : ""}</div>` : `<div class="muted">Missing: ${esc(c.bo.missing.join(", "))}. 4-year survival bands: 0–2 pts ~80%, 3–4 ~67%, 5–6 ~57%, 7–10 ~18%.</div>`;
  const pl = c.payload; $("preview").textContent = `${pl.problemEntry.title} [${pl.problemEntry.status}]\n${pl.problemEntry.summary}\n\nTo-do:\n${pl.problemEntry.todos.map((t) => "- " + t).join("\n")}\n\nDischarge:\n- ${pl.dischargeChecklist.medChanges}\n- Home O2: ${pl.dischargeChecklist.homeOxygen}\n${pl.dischargeChecklist.pendingLoops.map((t) => "- " + t).join("\n")}\n- ${pl.dischargeChecklist.warningSigns}\n\nHandoff:\n${pl.handoffNote}`;
  if (window.TKNoteBridge) TKNoteBridge.setPlan({ problem: "COPD", plan: () => [pl.problemEntry.summary].concat(pl.problemEntry.todos || []) });   // "Insert Plan into Daily Note" bar (js/tk-note-bridge.js)
  $("ptsum").textContent = state.chart ? "chart read" : "";
  drawGraphs();
}
/* ---------- FEV1 graphs (graph.js): A = quit vs continue trajectory, B = serial FEV1 (L) ---------- */
const G = window.CopdGraph;
function drawGraphs() {
  if (!G) return;
  const m = G.model($("age").value, $("fev1pct").value, $("grrate").value);
  $("grsvg").innerHTML = G.svgTrajectory(m); G.attach($("grsvg"), m, $("grread"));
  $("grsum").innerHTML = m ? "<ul>" + G.summary(m).lines.map((l) => `<li>${esc(l)}</li>`).join("") + "</ul>" + (m.realAge !== m.age ? `<div class="muted">Age ${esc(String(m.realAge))} is outside the 25\u201385 axis.</div>` : "") : "";
  const sp = G.parseSerial($("pfthist").value), tr = G.trend(sp.pts);
  $("grbsvg").innerHTML = G.svgSerial(sp.pts);
  $("grbtxt").className = "alert " + (tr && tr.rapid ? "urgent" : "info"); $("grbtxt").textContent = G.trendText(tr) + (sp.skipped.length ? " Skipped: " + sp.skipped.join(" | ") : "");
}
function gMode(b) { $("grA").style.display = b ? "none" : ""; $("grB").style.display = b ? "" : "none"; $("gmA").classList.toggle("on", !b); $("gmB").classList.toggle("on", b); }
function gBed(on) { $("grwrap").classList.toggle("bed", on); $("gbed").textContent = on ? "Exit Bedside View" : "Show Bedside View"; document.body.style.overflow = on ? "hidden" : ""; }
$("gmA").onclick = () => gMode(false); $("gmB").onclick = () => gMode(true);
$("gbed").onclick = () => { gMode(false); gBed(!$("grwrap").classList.contains("bed")); }; $("grexit").onclick = () => gBed(false);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") gBed(false); });
$("grrate").onchange = drawGraphs;
const ageOf = (dob) => { const d = new Date(String(dob).slice(0, 10) + "T12:00:00"); if (isNaN(d)) return null; const n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--; return a >= 1 && a <= 110 ? a : null; };

/* ---------- notebook target ---------- */
/* ---------- ward oxygen + target SpO2: shared with the notebook (p.basics.o2, js/ward-o2.js). Both pages write the same record in rounding-notebook-v1; the storage event refreshes the other side ---------- */
const WO = window.WardO2;
function nbO2() { const tg = nbTarget(); return Object.assign(WO ? WO.blank() : {}, (tg && tg.p.basics && tg.p.basics.o2) || {}); }
function nbTargetText() { const t = nbO2().target; return (WO && WO.TARGETS[t]) || "88–92%"; }
function o2Write(fn) {
  const S = nbStore(), tg = nbTarget(); if (!S || !tg) { toast("No Rounding Notebook patient is open."); return false; }
  const p = S.patients.find((x) => x.id === tg.id); if (!p) return false; p.basics = p.basics || {};
  const o = (p.basics.o2 = Object.assign(WO.blank(), p.basics.o2 || {})); fn(o); S.savedAt = Date.now();
  try { localStorage.setItem(NB_KEY, JSON.stringify(S)); return true; } catch (e) { toast("Could not save: " + e.message); return false; }
}
function wo2Preview() { const el = $("wo2prev"); if (el) el.textContent = WO.line(nbO2()) || "Choose a device above."; }
function o2Set(k, v) { if (o2Write((o) => { o[k] = v; if (k === "target") o.targetSet = true; else o.src = "manual"; })) { wo2Preview(); draw(); } }
function o2Mode(m) { if (o2Write((o) => { o.mode = o.mode === m ? "" : m; o.src = "manual"; })) wo2Render(); }
function o2Target(t) { if (o2Write((o) => { o.target = o.target === t ? "" : t; o.targetSet = !!o.target; })) { wo2Render(); draw(); } }
function wo2Render() {
  const box = $("wo2"); if (!box || !WO) return; const tg = nbTarget();
  if (!tg) { box.innerHTML = '<div class="muted">No notebook patient open. Open one in the Rounding notebook to set oxygen and target SpO2.</div>'; return; }
  const o = nbO2();
  box.innerHTML = `<div class="o2row">${WO.modesHtml(o)}</div><div class="o2row" style="margin-top:8px">${WO.fields(o)}</div>
    <div class="o2row" style="margin-top:8px"><b>Target SpO2</b>${WO.targetHtml(o)}<span class="muted">88–92% for CO2 retainers</span></div>
    <div id="wo2prev" style="margin-top:8px;font-weight:600">${esc(WO.line(o)) || "Choose a device above."}</div>
    <div class="muted" style="margin-top:4px">Shared with the Rounding notebook Basics tab, Daily note, Admission note and the End of Week Handover. Syncing the COPD plan sets 88–92% unless you picked a target.</div>`;
}
function nbStore() { try { return JSON.parse(localStorage.getItem(NB_KEY) || "null"); } catch (e) { return null; } }
function nbTarget() {
  let id = ""; try { id = (window.parent && window.parent.TKCurrentNotebookPt && window.parent.TKCurrentNotebookPt()) || ""; } catch (e) {}
  const S = nbStore(); if (!id && S) id = S.cur || ""; const p = S && (S.patients || []).find((x) => x.id === id); return p ? { id, p } : null;
}
function toast(msg) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 3200); }
function sync() {
  const tg = nbTarget(); if (!tg) { toast("No Rounding Notebook patient is open."); $("target").textContent = "Open a patient in the Rounding notebook first."; return; }
  const c = state.last, inputs = readInputs(); let done = false;
  try { // the notebook page is open in its own tab frame: write through it so its saved list, screen and toast stay in step
    const fr = window.parent.document.querySelector('#frames iframe[data-k="round"]'), w = fr && fr.contentWindow;
    if (w && typeof w.copdApply === "function") { w.copdApply(tg.id, c.payload, inputs); done = true; }
  } catch (e) {}
  if (!done) { const S = nbStore(), p = S && S.patients.find((x) => x.id === tg.id); if (!p) return toast("Notebook patient not found.");
    R.applyToPatient(p, c.payload, today(), inputs); S.savedAt = Date.now(); try { localStorage.setItem(NB_KEY, JSON.stringify(S)); } catch (e) { return toast("Could not save: " + e.message); } }
  toast("Synced COPD plan to Rounding Notebook");
}

/* ---------- chart + notebook restore ---------- */
function applyChart(ch) {
  state.chart = ch; const V = (k) => (ch.vals[k] ? ch.vals[k].v : null);
  fill("eos", V("eos"), "fhir", () => ($("eoswhen").textContent = "(from chart)")); ["fev1pct", "ratio", "ph", "pco2", "hco3", "lactate", "spo2", "bmi", "pao2"].forEach((k) => fill(k, V(k), "fhir"));
  if (ch.birth) fill("age", ageOf(ch.birth), "fhir");
  const sm = ch.smoking.toLowerCase(); if (/former|ex-|quit/.test(sm)) fillBool("formerSmoker", "fhir"); if (/current|every day|some day|^yes/.test(sm)) fillBool("smokerNow", "fhir");
  const have = ch.vax.map((v) => v.name.toLowerCase()), tests = [/influenza|flu/, /covid|sars/, /pneumo|pcv/, /rsv|respiratory syncytial/, /tdap|tetanus|diphtheria|boostrix|adacel/, /zoster|shingrix/];
  tests.forEach((re, i) => { if (have.some((n) => re.test(n))) fillBool("v-" + i, "fhir"); });
  if (ch.dx.some((d) => /bronchitis/i.test(d))) fillBool("chronicBronchitis", "fhir");
}
async function fromChart() {
  try { await fromChartInner(); } catch (e) {}
}
async function fromChartInner() {
  if (typeof FHIR === "undefined" || !(location.search.includes("code=") || location.search.includes("complete=") || sessionStorage.getItem("SMART_KEY"))) return;
  $("pstatus").textContent = "Reading the chart…";
  try { const client = await FHIR.oauth2.ready(); const ch = await window.CopdChart.gather(client, (m) => ($("pstatus").textContent = m));
    applyChart(ch); $("pstatus").textContent = "Chart read (read-only). Check each value; type over anything wrong."; $("errs").textContent = (ch.errors || []).join(" | "); draw();
  } catch (e) { $("pstatus").textContent = "Could not read the chart: " + (e && e.message ? e.message : e) + ". You can still type everything."; }
}
document.addEventListener("input", (e) => { if (e.target.matches("input[type=number]")) e.target.classList.add("typed"); if (e.target.matches("[data-in]")) draw(); });
document.addEventListener("change", (e) => { if (e.target.matches("select[data-in]")) e.target.classList.add("typed"); if (e.target.matches("[data-in]")) draw(); });
$("parsepft").onclick = () => { const r = R.parsePFT($("pft").value); if (r.ratio != null) { $("ratio").value = r.ratio; $("ratio").classList.add("typed"); } if (r.fev1pct != null) { $("fev1pct").value = r.fev1pct; $("fev1pct").classList.add("typed"); }
  $("pftmsg").textContent = r.ratio == null && r.fev1pct == null ? "Nothing found: type the values." : `Found: FEV1/FVC ${r.ratio ?? "?"}, FEV1 ${r.fev1pct ?? "?"}% pred`; draw(); };
$("parsevbg").onclick = () => { const r = R.parseVBG($("vbgtext").value); ["ph", "pco2", "hco3", "lactate", "spo2"].forEach((k) => { if (r[k] != null) { $(k).value = r[k]; $(k).classList.add("typed"); } }); draw(); };
$("sync").onclick = sync;
(function init() {
  const tg = nbTarget(); $("target").textContent = tg ? `Notebook patient: ${tg.p.name || tg.p.room || "unnamed"}. Adds to Problems, To-do, Discharge and Watch for / sign-out; your own text is kept.` : "No notebook patient open.";
  if (tg && tg.p.copd && tg.p.copd.inputs) writeInputs(tg.p.copd.inputs);
  wo2Render(); draw();
  fromChart().then(() => readAdmission(false));        // chart first (FHIR), then the pasted admission note fills whatever is still empty
})();

/* ---------- admission note of the open notebook patient (p.admission.raw in rounding-notebook-v1) ---------- */
const ADM_IDS = ["ratio", "fev1pct", "goldN", "ph", "pco2", "hco3", "lactate", "pao2", "eos", "bmi", "spo2", "bnp", "trop", "mmrc", "cat", "exac", "sixmwd"];
const ADM_BOOL = ["formerSmoker", "smokerNow", "unsafe", "chfph", "chronicBronchitis", "exacerbating"];
const admSig = (tg) => (tg ? tg.id + "|" + String((tg.p.admission && tg.p.admission.raw) || "").length + "|" + String((tg.p.admission && tg.p.admission.raw) || "").slice(0, 80) : "");
function readAdmission(force) {
  const tg = nbTarget(), bar = $("admbar"); state.adm = admSig(tg);
  const raw = tg && tg.p.admission && tg.p.admission.raw ? String(tg.p.admission.raw) : "";
  if (!tg) { bar.style.display = "none"; return; }
  const nm = tg.p.name || tg.p.room || "patient";
  if (!raw.trim()) { bar.style.display = ""; bar.innerHTML = `\u{1F4D3} No admission note pasted for ${esc(nm)} yet. <button type="button" id="reparse">Re-parse Admission</button>`; $("reparse").onclick = () => readAdmission(true); return; }
  const r = R.parseAdmission(raw); let n = 0;
  { const pa = parseFloat(tg.p.age) || ageOf(tg.p.dob) || (raw.match(/\b(\d{2,3})\s*[- ]?\s*(?:y\.?\s*o\.?|yo|y\/o|yr|year[- ]?old)\b/i) || [])[1]; if (pa && +pa >= 18 && +pa <= 110 && fill("age", +pa, "adm")) n++; }
  ADM_IDS.forEach((k) => { if (r.f[k] != null && fill(k, r.f[k], "adm")) n++; });
  ADM_BOOL.forEach((k) => { if (r.f[k] && fillBool(k, "adm")) n++; });
  bar.style.display = ""; bar.innerHTML = `\u{1F4D3} Auto-parsed from <b>${esc(nm)}</b>\u2019s Admission Note \u2014 ${n} field${n === 1 ? "" : "s"} filled${r.notes.length ? " <span class=\"muted\">(" + r.notes.map(esc).join("; ") + ")</span>" : ""}. Chart values win; anything you type is kept. <button type="button" id="reparse">Re-parse Admission</button>`;
  $("reparse").onclick = () => readAdmission(true); draw();
}
/* the notebook patient or admission text changed while this tab stayed open: a different patient reloads the tab, new admission text is re-read */
function checkNb() { const tg = nbTarget(), sig = admSig(tg); if (state.adm == null || sig === state.adm) return; if (!tg || (state.adm || "").split("|")[0] !== tg.id) { location.reload(); return; } readAdmission(false); }
window.addEventListener("focus", () => { checkNb(); if (!document.activeElement || !document.activeElement.closest || !document.activeElement.closest("#wo2")) wo2Render(); }); window.addEventListener("storage", (e) => { if (e.key === NB_KEY) { checkNb(); const a = document.activeElement; if (!(a && a.closest && a.closest("#wo2"))) { wo2Render(); draw(); } } }); document.addEventListener("visibilitychange", () => { if (!document.hidden) checkNb(); });
