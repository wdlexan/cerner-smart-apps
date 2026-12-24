/* Discharge Blocker & Bed-Flow Agent - UI. Everything is stored in this browser only; nothing is sent or ordered. */
(function () {
  "use strict";
  const B = window.BedFlow, S = window.BedFlowSamples;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast("Could not save in this browser."); } };

  const ui = { mode: load("bedflow-mode", "demo"), phase: new Date().getHours() >= 14 ? "pm" : "am", tab: "", cat: "", sev: "", where: "", open: {}, drawer: null };
  const cfg = Object.assign({}, B.DEFAULT_CONFIG, load("bedflow-config", {}));
  const storeKey = () => "bedflow-v1-" + ui.mode; // practice and live data never mix
  let st;
  const readState = () => { const s = load(storeKey(), {}); st = { patients: s.patients || [], actions: s.actions || [], log: s.log || [] }; };
  const persist = () => save(storeKey(), st);

  let toastTimer;
  function toast(t) { const el = $("toast"); el.textContent = t; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.hidden = true), 3500); }
  function copy(text) {
    const done = () => toast("Copied. Nothing was sent.");
    const fail = () => toast("Copy failed: select the text and copy it by hand.");
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, fail); else fail();
  }

  const active = () => st.patients.filter((p) => !p.cleared && !p.offCensus);
  const rank = { red: 0, amber: 1, green: 2 };
  const sorted = (list) => list.slice().sort((a, b) => rank[B.severity(a).level] - rank[B.severity(b).level] || B.daysStuck(b) - B.daysStuck(a) || String(a.bed).localeCompare(String(b.bed), undefined, { numeric: true }));
  const openActions = (pid) => st.actions.filter((a) => !a.resolvedAt && (!pid || a.pid === pid));
  const name = (p) => [p.bed, p.label].filter(Boolean).join(" · ");
  const sevChip = (p) => { const s = B.severity(p); return `<span class="chip ${s.level}">${esc(s.text)}</span>`; };
  const catChip = (p) => `<span class="chip cat">${esc(B.CATS[p.category])}</span>`;
  const hahOf = (p) => B.hahScreen(p, cfg);
  function hahChip(p) {
    if (p.onHah) return `<span class="chip cat">On HaH</span>`;
    if (p.hahDismissed) return "";
    const h = hahOf(p);
    return h.status === "candidate" ? `<span class="chip hah">HaH Candidate</span>` : h.status === "check" ? `<span class="chip check">HaH: needs check</span>` : "";
  }
  const card = (key, cls, head, body, openByDefault) => `<details class="card ${cls}" data-key="${esc(key)}" ${(key in ui.open ? ui.open[key] : openByDefault) ? "open" : ""}><summary>${head}</summary><div class="body">${body}</div></details>`;
  const opts = (list, sel) => list.map(([v, l]) => `<option value="${esc(v)}" ${v === sel ? "selected" : ""}>${esc(l)}</option>`).join("");
  const dateInput = (t) => { if (t == null) return ""; const d = new Date(t); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

  /* ---------- resolve controls ---------- */
  function resolveRow(p) {
    const left = p.course && !p.course.over ? Math.max(1, Math.round((p.course.end - Date.now()) / B.DAY)) : "";
    return `<div class="row"><select data-outcome="${p.id}" aria-label="Outcome">${opts([["Blocker cleared", "Blocker cleared"], ["Discharged", "Discharged"], ["Transferred to Hospital at Home", "Transferred to Hospital at Home"], ["No longer needed", "No longer needed"]], "")}</select>
      <label class="small">Bed-days freed (your estimate) <input type="number" min="0" step="1" style="width:70px" data-freed="${p.id}" placeholder="0" data-hint="${left}"></label>
      <button type="button" data-do="resolve" data-id="${p.id}">Mark resolved</button></div>`;
  }

  /* ---------- views ---------- */
  function tiles() {
    const list = active(), a = B.analytics(st);
    const t = (k, v) => `<div class="tile"><div class="k">${k}</div><div class="big">${v}</div></div>`;
    return `<div class="tiles">${t("Inpatients", list.length)}${t("Stalled 2+ days", list.filter((p) => B.severity(p).level === "red").length)}${t("HaH candidates", list.filter((p) => !p.hahDismissed && hahOf(p).status === "candidate").length)}${t("Awaiting follow-up", openActions().length)}${t("Bed-days lost, open", a.open)}</div>`;
  }

  function patientCard(p) {
    const d = B.daysStuck(p), acts = openActions(p.id);
    const head = `<span class="who">${esc(name(p))} <span class="muted small">${esc([p.age + p.sex, p.dx].filter((x) => x.trim()).join(" · "))}</span></span>${catChip(p)}${sevChip(p)}${hahChip(p)}${acts.length ? `<span class="chip cat">Actioned ×${acts.length}</span>` : ""}`;
    const body = `<div><b>Waiting on:</b> ${esc(p.detail || B.BLANK)} ${p.secondary.length ? `<span class="muted">· also: ${esc(p.secondary.map((c) => B.CATS[c].toLowerCase()).join(", "))}</span>` : ""}</div>
      <div><b>Days stuck on current blocker:</b> ${d}${p.sinceKnown ? "" : ' <span class="muted">(counted from first census here: correct the date if older)</span>'}</div>
      <div class="muted small">Read from ${esc(p.source)}: ${esc(p.evidence.join("; ") || "nothing matched")}</div>
      <div class="row"><label>Blocker <select data-cat="${p.id}">${opts(Object.entries(B.CATS), p.category)}</select></label>
        <label>What <input type="text" value="${esc(p.detail)}" data-detail="${p.id}"></label>
        <label>Since <input type="date" value="${dateInput(p.since)}" data-since="${p.id}"></label>
        <label>Home / caregiver <select data-home="${p.id}">${opts([["unknown", "Unknown"], ["confirmed", "Confirmed"], ["excluded", "Excluded"]], p.home)}</select></label></div>
      <div class="row"><button type="button" class="primary" data-do="draft" data-id="${p.id}">Action draft</button></div>
      ${resolveRow(p)}`;
    return card("pt-" + p.id, B.severity(p).level, head, body, false);
  }

  const views = {
    board() {
      const list = sorted(active()).filter((p) => (!ui.cat || p.category === ui.cat) && (!ui.sev || B.severity(p).level === ui.sev) && (!ui.where || !!p.onHah === (ui.where === "hah")));
      const off = st.patients.filter((p) => p.offCensus && !p.cleared), done = st.patients.filter((p) => p.cleared && !p.offCensus);
      let html = tiles() + `<div class="row"><select data-filter="where" aria-label="Ward or Hospital at Home">${opts([["", "Ward and Hospital at Home"], ["ward", "Ward only"], ["hah", "Hospital at Home only"]], ui.where)}</select><select data-filter="cat" aria-label="Filter by blocker">${opts([["", "All blockers"]].concat(Object.entries(B.CATS)), ui.cat)}</select>
        <select data-filter="sev" aria-label="Filter by severity">${opts([["", "All severities"], ["red", "Red: 2+ days"], ["amber", "Amber: 1 day"], ["green", "Green: on track"]], ui.sev)}</select></div>`;
      html += list.length ? list.map(patientCard).join("") : `<p class="muted">No patients to show. Add a census first.</p>`;
      if (done.length) html += card("cleared", "", `<span class="who">Cleared (${done.length})</span>`, `<ul class="plain">${done.map((p) => `<li>${esc(name(p))}: ${esc(p.clearedOutcome)}</li>`).join("")}</ul>`, false);
      if (off.length) html += card("off", "", `<span class="who">Not on the latest census (${off.length})</span>`, off.map((p) => `<div><b>${esc(name(p))}</b> ${esc(B.CATS[p.category])}${resolveRow(p)}</div>`).join(""), false);
      return html;
    },
    intake() {
      const live = ui.mode === "live";
      return card("in-nb", "", `<span class="who">My patients in the Rounding notebook</span>`,
        `<p class="small muted">Reads your active patients: tests to review, consult requests, open to-dos, problem plans and IV antibiotics. Press it again after rounds to refresh.${live ? "" : " Switches to Live data."}</p>
         <div class="row"><button type="button" class="primary" data-do="notebook">Bring in my notebook patients</button></div>`, true) +
        card("in-text", "", `<span class="who">Paste a rounding list (text or CSV)</span>`,
        `<p class="small muted">One patient per line, starting with the bed: <code>412 AB 78M CHF; IV furosemide; awaiting echo since Dec 22; HR 80 BP 120/70</code>. Or CSV with a header row: bed, patient, age, sex, admit, diagnosis, blocker, since, vitals, home.</p>
         <textarea id="census" rows="9" placeholder="Paste here"></textarea>
         <div class="row"><button type="button" class="primary" data-do="ingest">Read census</button><label>File <input type="file" id="file" accept=".csv,.txt,.json"></label>
         ${live ? "" : '<button type="button" data-do="sample">Load made-up ward</button>'}</div>`, true) +
        card("in-fhir", "", `<span class="who">FHIR R4</span>`,
          `<p class="small muted">Paste a Bundle (Patient, Encounter, MedicationRequest, ServiceRequest, DiagnosticReport, Condition, Observation) or choose a .json file above.</p>
           <textarea id="bundle" rows="6" placeholder='{"resourceType":"Bundle", ...}'></textarea>
           <div class="row"><button type="button" data-do="bundle">Read bundle</button>
           ${live ? '<button type="button" class="primary" data-do="chart">Add the open chart patient</button>' : '<button type="button" data-do="samplefhir">Show a made-up bundle</button>'}<span id="chartmsg" class="muted small"></span></div>`, true);
    },
    hah() {
      const list = sorted(active().filter((p) => !p.onHah)).map((p) => ({ p, h: hahOf(p) }));
      const item = ({ p, h }) => card("hah-" + p.id, B.severity(p).level,
        `<span class="who">${esc(name(p))} <span class="muted small">${esc(h.rationale)}</span></span>${p.hahDismissed ? '<span class="chip cat">Dismissed</span>' : hahChip(p)}`,
        `<ul class="plain">${h.checks.map((c) => `<li>${c.state === "pass" ? "✅" : c.state === "fail" ? "❌" : "❔"} <b>${esc(c.label)}</b>: ${esc(c.note)}</li>`).join("")}</ul>
         <div class="row"><label>Home / caregiver <select data-home="${p.id}">${opts([["unknown", "Unknown"], ["confirmed", "Confirmed"], ["excluded", "Excluded"]], p.home)}</select></label>
         <button type="button" class="primary" data-do="hahref" data-id="${p.id}">Draft HaH referral</button>
         <button type="button" data-do="dismiss" data-id="${p.id}">${p.hahDismissed ? "Restore" : "Dismiss"}</button></div>`, false);
      const yes = list.filter((x) => !x.p.hahDismissed && x.h.status !== "no"), rest = list.filter((x) => !yes.includes(x));
      const num = (k, l) => `<label>${l} <input type="number" step="any" style="width:80px" value="${cfg[k]}" data-cfg="${k}"></label>`;
      const chk = (k, l) => `<label><input type="checkbox" ${cfg[k] ? "checked" : ""} data-cfg="${k}"> ${l}</label>`;
      return card("hah-cfg", "", `<span class="who">Checklist settings</span>`,
        `<div class="row">${chk("stable", "Hemodynamically stable")}${chk("triggers", "No ICU / step-down triggers")}${chk("blocker", "Blocker manageable at home")}${chk("home", "Safe home / caregiver")}</div>
         <div class="row">${num("hrMin", "HR min")}${num("hrMax", "HR max")}${num("sbpMin", "SBP min")}${num("rrMax", "RR max")}${num("spo2Min", "SpO2 min")}${num("o2Max", "O2 L max")}${num("tempMax", "Temp max")}</div>
         <p class="small muted">A screen only, not the programme's admission criteria: check the Hospital at Home tab before referring.</p>`, false) +
        `<h2 style="font-size:15px">Candidates and to check (${yes.length})</h2>` + (yes.map(item).join("") || '<p class="muted">None.</p>') +
        card("hah-no", "", `<span class="who">Not candidates or dismissed (${rest.length})</span>`, rest.map(item).join(""), false);
    },
    queue() {
      const groups = sorted(st.patients.filter((p) => openActions(p.id).length));
      if (!groups.length) return tiles() + `<p class="muted">Nothing is waiting. Items appear here after you click "Mark Sent / Actioned" on a draft.</p>`;
      return tiles() + groups.map((p) => {
        const acts = openActions(p.id), rec = p.recipient || B.RECIPIENTS[0];
        const esced = acts.filter((a) => a.escalatedAt);
        const body = `<ul class="plain">${acts.map((a) => `<li><b>${esc(a.title)}</b>, actioned ${esc(B.fmtDate(a.actionedAt) + " " + B.fmtTime(a.actionedAt))} (${Math.floor((Date.now() - a.actionedAt) / B.HOUR)} h ago)${a.escalatedAt ? ` · escalated to ${esc(a.escalatedTo)} ${esc(B.fmtTime(a.escalatedAt))}` : ""}<details><summary class="small muted">Text that was actioned</summary><pre style="white-space:pre-wrap">${esc(a.text)}</pre></details></li>`).join("")}</ul>
          <div class="row"><label>Escalate to <select data-recipient="${p.id}">${opts(B.RECIPIENTS.map((r) => [r, r]), rec)}</select></label></div>
          <textarea rows="11" id="esc-${p.id}">${esc(B.escalation(p, acts, rec))}</textarea>
          <div class="row"><button type="button" data-do="copyesc" data-id="${p.id}">Copy escalation</button><button type="button" data-do="escalated" data-id="${p.id}">Mark escalation sent</button></div>
          ${resolveRow(p)}`;
        return card("q-" + p.id, B.severity(p).level, `<span class="who">${esc(name(p))} <span class="muted small">${esc(p.detail)}</span></span>${catChip(p)}${sevChip(p)}${esced.length ? '<span class="chip cat">Escalated</span>' : ""}`, body, true);
      }).join("");
    },
    log() {
      const a = B.analytics(st), max = Math.max(1, ...a.rows.map((r) => r.lost + r.open));
      const t = (k, v) => `<div class="tile"><div class="k">${k}</div><div class="big">${v}</div></div>`;
      const byCat = `<div class="scroll"><table><tr><th>Delay category</th><th class="num">Logged lost</th><th class="num">Open now</th><th style="width:32%">Lost + open</th><th class="num">Freed</th><th class="num">Entries</th></tr>${a.rows.map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${r.lost}</td><td class="num">${r.open}</td><td>${r.lost + r.open ? `<div class="bar" style="width:${(100 * (r.lost + r.open)) / max}%"></div>` : ""}</td><td class="num">${r.freed}</td><td class="num">${r.count}</td></tr>`).join("")}</table></div>`;
      const entries = st.log.length ? `<div class="scroll"><table><tr><th>Date</th><th>Patient</th><th>Category</th><th>What</th><th class="num">Lost</th><th class="num">Freed</th><th>Outcome</th></tr>${st.log.slice().reverse().map((e) => `<tr><td>${esc(B.fmtDate(e.at))}</td><td>${esc(name(e))}</td><td>${esc(B.CATS[e.category])}</td><td>${esc(e.detail)}</td><td class="num">${e.lost}</td><td class="num">${e.freed}</td><td>${esc(e.outcome)}</td></tr>`).join("")}</table></div>` : '<p class="muted">Nothing logged yet. Entries are added when a blocker is resolved or changes.</p>';
      return `<div class="tiles">${t("Bed-days lost (logged)", a.lost)}${t("Lost on open blockers", a.open)}${t("Bed-days freed (estimates)", a.freed)}</div>` +
        card("log-cat", "", '<span class="who">By delay category</span>', byCat + `<p class="small muted">Lost = calendar days a blocker had been open when it was resolved or changed. A documented IV course that has not ended counts as on track (0). Freed = the figure you typed when resolving.</p>`, true) +
        card("log-all", "", '<span class="who">Entries</span>', entries + `<div class="row"><button type="button" data-do="csv">Download CSV</button><button type="button" data-do="copycsv">Copy CSV</button></div>`, true) +
        card("log-data", "", '<span class="who">Stored data</span>', `<p class="small muted">Kept only in this browser, separately for practice and live data.</p><div class="row"><button type="button" data-do="wipe">Delete all ${ui.mode === "live" ? "live" : "practice"} data</button></div>`, false);
    },
  };

  function render() {
    const tabs = ui.phase === "am" ? [["board", "Ward board"], ["intake", "Add census"], ["hah", "Hospital at Home"], ["log", "Bed-day log"]] : [["queue", "Follow-up queue"], ["board", "Ward board"], ["log", "Bed-day log"]];
    if (!tabs.some((t) => t[0] === ui.tab)) ui.tab = ui.phase === "pm" ? "queue" : st.patients.length ? "board" : "intake";
    document.querySelectorAll("#phase button").forEach((b) => { b.classList.toggle("on", b.dataset.phase === ui.phase); b.setAttribute("aria-pressed", b.dataset.phase === ui.phase); });
    $("mode").value = ui.mode;
    $("banner").innerHTML = (ui.mode === "live" ? "<b>Live data: may contain patient information, stored in this browser only.</b> Use only where your organisation allows it." : "<b>Practice mode: use made-up patients only.</b>") +
      " Keyword rules, not verified: check the chart. <b>Nothing is sent or ordered</b>; you copy the text and send it yourself.";
    $("nav").innerHTML = tabs.map(([k, l]) => `<button type="button" data-tab="${k}" class="${k === ui.tab ? "on" : ""}">${l}</button>`).join("");
    $("view").innerHTML = views[ui.tab]();
    $("view").style.display = "grid"; $("view").style.gap = "10px";
  }

  /* ---------- action drawer ---------- */
  function renderDrawer() {
    const d = $("drawer"), x = ui.drawer, p = x && st.patients.find((q) => q.id === x.id);
    if (!p) { d.hidden = true; ui.drawer = null; return; }
    const dr = B.draft(p, x.type, Date.now(), x.referral);
    d.hidden = false;
    d.innerHTML = `<div class="row" style="justify-content:space-between;margin-top:0"><h2>Action draft: ${esc(name(p))}</h2><button type="button" data-do="close">Close</button></div>
      <div class="row"><select id="dtype" aria-label="Draft type">${opts(B.DRAFT_TYPES, x.type)}</select>
      ${x.type === "referral" ? `<select id="rtype" aria-label="Referral to">${opts(["Hospital at Home", "PT/OT", "Home Support", "Equipment"].map((r) => [r, r]), x.referral || (/^REFERRAL - (.+)$/m.exec(dr.text) || [])[1])}</select>` : ""}</div>
      <div class="banner small"><b>Why this draft</b><ul class="plain">${dr.why.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></div>
      <p class="small muted">Edit before using. Fill every [__].</p>
      <textarea id="dtext" rows="20">${esc(dr.text)}</textarea>
      <div class="row"><button type="button" data-do="copydraft">Copy</button><button type="button" class="primary" data-do="actioned">Mark Sent / Actioned</button></div>
      <p class="small muted">"Mark Sent / Actioned" only records that you sent or did it yourself, and puts it on the 14:00 list.</p>`;
  }
  function openDrawer(id, type, referral) {
    const p = st.patients.find((q) => q.id === id);
    if (!p) return;
    ui.drawer = { id, type: type || B.defaultDraft(p), referral: referral || "" };
    renderDrawer();
  }

  /* ---------- ingest ---------- */
  function addPatients(list) {
    if (!list.length) return toast("No patients found. Check the format.");
    // a single chart patient or a one-patient bundle adds to the ward; it does not mark everyone else as gone
    const wholeWard = list.length > 1;
    const off = st.patients.map((p) => [p, p.offCensus]);
    B.merge(st, list);
    if (!wholeWard) off.forEach(([p, was]) => { if (st.patients.includes(p)) p.offCensus = was; });
    persist(); ui.tab = "board"; render(); toast(list.length + (list.length === 1 ? " patient" : " patients") + " read.");
  }
  function readBundle(text) {
    let json;
    try { json = JSON.parse(text); } catch (e) { return toast("That is not valid JSON."); }
    addPatients(B.fromFhir(json));
  }
  async function readChart() {
    const msg = (t) => { const el = $("chartmsg"); if (el) el.textContent = t; };
    msg("Reading the chart…");
    try {
      const r = await window.BedFlowChart.gather(msg);
      if (r.errors.length) alert("Some parts of the chart could not be read, so the blocker may be wrong:\n" + r.errors.join("\n"));
      addPatients(B.fromFhir(r.resources));
    } catch (e) { msg("Could not read the chart: " + (e.message || e)); }
  }

  /* ---------- Rounding notebook ---------- */
  // chart vitals where the toolkit's chart matches the notebook patient (TKFhirData returns nothing otherwise)
  async function chartVitals(patients) {
    const out = {};
    let fn = null;
    try { fn = window.parent !== window && window.parent.TKFhirData; } catch (e) {}
    if (!fn) return out;
    for (const p of patients) {
      try { const r = await fn({ id: p.id, mrn: p.mrn, phn: p.phn }); if (r && r.observations) out[p.id] = r.observations; } catch (e) {}
    }
    return out;
  }
  async function readNotebook() {
    const nb = load("rounding-notebook-v1", null);
    if (!nb || !(nb.patients || []).length) return toast("No patients in the Rounding notebook on this device and browser.");
    const vit = await chartVitals(nb.patients);
    const list = B.fromNotebook(nb, Date.now(), vit);
    if (ui.mode !== "live") { ui.mode = "live"; save("bedflow-mode", ui.mode); ui.open = {}; readState(); } // real patients never go in the practice store
    const others = st.patients.filter((p) => !p.nbid).map((p) => [p, p.offCensus]);
    st.patients.filter((p) => p.nbid).forEach((p) => (p.offCensus = true)); // discharged or removed in the notebook
    B.merge(st, list);
    others.forEach(([p, was]) => { if (st.patients.includes(p)) p.offCensus = was; });
    st.patients.forEach((p) => { if (p.nbid && !list.some((n) => n.nbid === p.nbid)) p.offCensus = true; });
    persist(); ui.tab = "board"; render();
    const hah = list.filter((p) => p.onHah).length;
    ui.where = "";
    toast(list.length + " brought in from the Rounding notebook" + (hah ? ", " + hah + " on Hospital at Home" : "") + ".");
  }

  /* ---------- events ---------- */
  const byId = (id) => st.patients.find((p) => p.id === id);
  const q = (sel) => document.querySelector(sel);
  const actionsDo = {
    close() { ui.drawer = null; renderDrawer(); },
    draft(id) { openDrawer(id); },
    hahref(id) { openDrawer(id, "referral", "Hospital at Home"); },
    dismiss(id) { const p = byId(id); p.hahDismissed = !p.hahDismissed; persist(); render(); },
    copydraft() { copy($("dtext").value); },
    actioned() {
      const x = ui.drawer, text = $("dtext").value;
      const title = x.type === "referral" ? "Referral: " + ($("rtype") ? $("rtype").value : x.referral) : B.DRAFT_TYPES.find((t) => t[0] === x.type)[1];
      const p = byId(x.id);
      if (p.cleared) p.cleared = false;
      st.actions.push({ id: "a" + Date.now().toString(36), pid: x.id, title, text, category: p.category, actionedAt: Date.now() });
      persist(); ui.drawer = null; renderDrawer(); render(); toast("Recorded as actioned. It is on the 14:00 list until resolved.");
    },
    resolve(id) {
      B.resolve(st, id, q(`[data-outcome="${id}"]`).value, q(`[data-freed="${id}"]`).value);
      const p = byId(id); if (p.offCensus) p.cleared = true;
      persist(); render(); toast("Resolved and added to the bed-day log.");
    },
    copyesc(id) { copy($("esc-" + id).value); },
    escalated(id) {
      const to = q(`[data-recipient="${id}"]`).value;
      openActions(id).forEach((a) => { a.escalatedAt = Date.now(); a.escalatedTo = to; });
      persist(); render(); toast("Recorded. Nothing was sent by this page.");
    },
    notebook() { readNotebook(); },
    ingest() { addPatients(B.parseCensus($("census").value)); },
    sample() { $("census").value = S.census(); },
    samplefhir() { $("bundle").value = JSON.stringify(S.bundle(), null, 1); },
    bundle() { readBundle($("bundle").value); },
    chart() { readChart(); },
    csv() {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([B.logCsv(st.log)], { type: "text/csv" })); a.download = "bed-day-log.csv";
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    copycsv() { copy(B.logCsv(st.log)); },
    wipe() { if (!confirm("Delete all " + (ui.mode === "live" ? "live" : "practice") + " patients, actions and the bed-day log in this browser?")) return; localStorage.removeItem(storeKey()); readState(); ui.drawer = null; renderDrawer(); render(); },
  };

  document.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.phase) { ui.phase = t.dataset.phase; ui.tab = ""; render(); }
    else if (t.dataset.tab) { ui.tab = t.dataset.tab; render(); }
    else if (t.dataset.do) actionsDo[t.dataset.do](t.dataset.id);
  });
  document.addEventListener("toggle", (e) => { const k = e.target.dataset && e.target.dataset.key; if (k) ui.open[k] = e.target.open; }, true);
  document.addEventListener("change", (e) => {
    const t = e.target, d = t.dataset;
    if (t.id === "mode") { ui.mode = t.value; save("bedflow-mode", ui.mode); ui.tab = ""; ui.open = {}; ui.drawer = null; readState(); renderDrawer(); render(); return; }
    if (t.id === "dtype") { ui.drawer.type = t.value; renderDrawer(); return; }
    if (t.id === "rtype") { ui.drawer.referral = t.value; renderDrawer(); return; }
    if (t.id === "file") {
      const f = t.files && t.files[0];
      if (f) f.text().then((text) => (/^\s*[[{]/.test(text) ? readBundle(text) : addPatients(B.parseCensus(text))));
      return;
    }
    if (d.filter) ui[d.filter] = t.value;
    else if (d.cat) { const p = byId(d.cat); if (p.category !== t.value) { if (B.bedDaysLost(p) > 0) st.log.push({ at: Date.now(), key: p.key, bed: p.bed, label: p.label, category: p.category, detail: p.detail, lost: B.bedDaysLost(p), freed: 0, outcome: "Blocker changed by clinician" }); p.category = t.value; p.since = Date.now(); p.sinceKnown = true; p.detail = ""; p.course = null; } p.manual = true; p.uncertain = false; p.cleared = false; persist(); }
    else if (d.detail) { const p = byId(d.detail); p.detail = t.value; p.manual = true; p.uncertain = false; persist(); }
    else if (d.since) { const p = byId(d.since), v = B.parseDate(t.value, Date.now()); if (v != null) { p.since = v; p.sinceKnown = true; persist(); } }
    else if (d.home) { byId(d.home).home = t.value; persist(); }
    else if (d.recipient) { byId(d.recipient).recipient = t.value; persist(); }
    else if (d.cfg) { cfg[d.cfg] = t.type === "checkbox" ? t.checked : t.value === "" || isNaN(+t.value) ? B.DEFAULT_CONFIG[d.cfg] : +t.value; save("bedflow-config", cfg); }
    else return;
    render();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && ui.drawer) actionsDo.close(); });
  window.addEventListener("storage", (e) => { if (e.key === storeKey()) { readState(); render(); } });

  readState(); render();
})();
