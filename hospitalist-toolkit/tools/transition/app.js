/* Transition & Safety tab: idle until "Run Agent". READ-ONLY. Sources: FHIR (the Cerner chart, or the notebook copy served by pdf-overlay.js) plus the Rounding
   notebook patient that MATCHES the chart patient. Rules are in js/transition-safety.js. Assistant level (tk_assistant_level): 1 Off, 2 Safety Only (module 1), 3 Full. */
(function () {
  const TS = window.TransitionSafety, $ = (id) => document.getElementById(id), NB = "rounding-notebook-v1", ACK = "tk_transition_ack_v1";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const level = () => (window.TKAssist ? TKAssist.level() : 2);
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
  let client = null, run = null, running = false, seq = 0;

  const label = (cc) => (cc && (cc.text || (cc.coding || []).map((c) => c.display).find(Boolean))) || "";
  const codes = (cc) => ((cc && cc.coding) || []).map((c) => String(c.code || ""));
  const cats = (r) => [].concat(r.category || []).map((c) => label(c) + " " + codes(c).join(" ")).join(" ");

  /* the notebook patient, only when it is the same person as the chart patient */
  function notebookPatient(pid, patient) {
    const S = read(NB), list = (S && S.patients) || [];
    if (/^pdfpt-nb-/.test(pid)) return list.find((p) => "pdfpt-nb-" + p.id === pid) || null;
    const p = list.find((x) => x.id === (S && S.cur)); if (!p) return null;
    if (p.fhirPatientId && String(p.fhirPatientId) === pid) return p;
    const dig = (x) => String(x || "").replace(/\D/g, ""), mine = [p.mrn, p.phn].map(dig).filter(Boolean);
    return mine.length && ((patient && patient.identifier) || []).some((i) => mine.includes(dig(i.value))) ? p : null;
  }
  const nbSig = (p) => (p ? JSON.stringify([p.id, (p.admission || {}).meds, (p.admission || {}).medsRaw, p.labs, p.pending]) : "");

  function fhirMed(r) {
    const d = (r.dosageInstruction || r.dosage || [])[0] || {}, q = ((d.doseAndRate || [])[0] || {}).doseQuantity;
    const rp = (d.timing || {}).repeat || {}, per = { d: 1, h: 24, wk: 1 / 7 }[rp.periodUnit];
    const n = rp.frequency && rp.period && per ? (rp.frequency / rp.period) * per : 0;
    const freq = { 1: "daily", 2: "BID", 3: "TID", 4: "QID", 6: "q4h" }[n] || label((d.timing || {}).code) || "";
    return { name: label(r.medicationCodeableConcept) || (r.medicationReference && r.medicationReference.display) || "",
      dose: q && q.value != null ? q.value + " " + (q.unit || q.code || "") : "", route: label(d.route), freq: freq || d.text || "", prn: !!(d.asNeededBoolean || d.asNeededCodeableConcept) };
  }
  const isHomeReq = (r) => !!r.reportedBoolean || /community|outpatient|discharge/i.test(cats(r)) && !/inpatient/i.test(cats(r));

  async function reportText(r, errors) {
    let text = [r.conclusion, (r.conclusionCode || []).map(label).join(". ")].filter(Boolean).join("\n");
    for (const a of r.presentedForm || []) {
      if (!/^text\//i.test(a.contentType || "")) continue;
      try {
        let t = a.data ? new TextDecoder().decode(Uint8Array.from(atob(a.data), (c) => c.charCodeAt(0))) : a.url ? await client.request({ url: a.url, headers: { Accept: a.contentType } }) : "";
        if (typeof t === "string") text += "\n" + t.replace(/<(?:br|\/p|\/div|\/tr)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ");
      } catch (e) { if (!errors.includes("some report text")) errors.push("some report text"); }
    }
    return text;
  }

  async function gather(full) {
    const errors = [], pid = client ? String(client.patient.id || "") : "";
    const get = async (u, what) => {
      try {
        const r = await client.request(u, { flat: true, pageLimit: 10 }), list = [].concat(r || []);
        return list.filter((x) => x && x.resourceType && x.resourceType !== "OperationOutcome");
      } catch (e) { errors.push(what); return []; }
    };
    let patient = null, mr = [], ms = [], obs = [], dr = [], sr = [];
    if (pid) {
      try { patient = await client.patient.read(); } catch (e) { errors.push("patient record"); }
      const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
      [mr, ms, obs, dr, sr] = await Promise.all([get(`MedicationRequest?patient=${pid}&status=active&_count=100`, "medication orders"), get(`MedicationStatement?patient=${pid}&_count=100`, "home medication statements"),
        get(`Observation?patient=${pid}&category=laboratory&date=ge${since}&_count=200`, "labs"),
        full ? get(`DiagnosticReport?patient=${pid}&_count=100`, "diagnostic reports") : [], full ? get(`ServiceRequest?patient=${pid}&_count=100`, "open orders") : []]);
    } else errors.push("the chart (no FHIR session; notebook data only)");
    const S = read(NB), p = pid ? notebookPatient(pid, patient) : ((S && S.patients) || []).find((x) => x.id === S.cur) || null;
    const local = /^pdfpt-nb-/.test(pid);

    /* notebook meds: structured rows first, then the un-added pasted box */
    const home = [], inpatient = [], a = (p && p.admission) || {};
    (a.meds || []).forEach((m) => {
      if (!m || !m.name) return;
      const isHome = /home|documented|prescri|outpatient/i.test(m.group || "");
      if (isHome) home.push(Object.assign({}, m, { held: /stop|hold|discontinu/i.test(m.dc || "") ? m.dc : "" }));
      else if (m.group && !/discontinued/i.test(m.group) && (local || !pid)) inpatient.push(m);       // on a real chart the live orders are the source of truth
    });
    const loose = (a.meds || []).filter((m) => m && m.name && !m.group).length;
    if (loose) errors.push(loose + " notebook medication(s) with no Home / Inpatient heading (not compared)");
    if ((a.medsAs || "Home") !== "Home" && String(a.medsRaw || "").trim()) errors.push("the unprocessed medication paste box (press Add medications in the notebook)");
    if ((a.medsAs || "Home") === "Home") TS.medsFromLines(a.medsRaw).forEach((m) => home.push(m));
    ms.filter((r) => /^(active|intended|unknown)?$/i.test(r.status || "")).forEach((r) => home.push(fhirMed(r)));
    mr.filter((r) => (r.status || "active") === "active" && !/plan|proposal/i.test(r.intent || "")).forEach((r) => {
      if (isHomeReq(r)) home.push(fhirMed(r));
      else if (!local) inpatient.push(fhirMed(r));                                                   // the notebook copy's orders were already taken from the rows above
    });

    const labs = obs.filter((o) => o.valueQuantity && !/entered-in-error|cancelled/.test(o.status || ""))
      .map((o) => ({ name: label(o.code), codes: codes(o.code), value: o.valueQuantity.value, unit: o.valueQuantity.unit, date: o.effectiveDateTime || o.issued || "" }))
      .concat(((p && p.labs) || []).map((l) => ({ name: l.name, value: l.value, unit: l.unit, date: l.date ? l.date + "T" + (l.time || "00:00") : "" })));

    let results = null;
    if (full) {
      const reports = await Promise.all(dr.filter((r) => !/cancelled|entered-in-error/.test(r.status || "")).map(async (r) => ({ id: r.id, status: r.status, name: label(r.code), category: cats(r),
        date: r.effectiveDateTime || (r.effectivePeriod && r.effectivePeriod.start) || r.issued || "", text: await reportText(r, errors), basedOn: (r.basedOn || []).map((b) => String(b.reference || "").split("/").pop()) })));
      const orders = sr.map((o) => ({ id: o.id, status: o.status, name: label(o.code), category: cats(o), date: o.authoredOn || "" }));
      results = TS.openResults({ reports, orders, tracked: (p && p.pending) || [] });
    }
    const noData = !pid && !p;
    const n = patient && patient.name && patient.name[0];
    return { errors, noData, results, rec: TS.medRec({ inpatient, home, labs, ddi: window.DDI }), nb: !!p, sig: nbSig(p), pid: pid || (p ? "nb:" + p.id : ""),
      who: n ? n.text || [(n.given || []).join(" "), n.family].filter(Boolean).join(" ") : (p && p.name) || "", at: new Date().toLocaleString("en-CA") };
  }

  /* acknowledgements and unticked items, per patient */
  const state = () => { const all = read(ACK) || {}; return (run && all[run.pid]) || { ack: {}, skip: {} }; };
  function setState(kind, id, on) {
    const all = read(ACK) || {}, s = all[run.pid] || { ack: {}, skip: {} };
    if (on) s[kind][id] = 1; else delete s[kind][id];
    all[run.pid] = s; try { localStorage.setItem(ACK, JSON.stringify(all)); } catch (e) { $("status").textContent = "Could not save that choice in this browser."; }
    render();
  }

  function render() {
    const lv = level(), off = lv === 1;
    $("mode").textContent = "Assistant: " + (off ? "Off" : lv === 2 ? "Safety Only" : "Full Assistance");
    $("run").disabled = off || running; $("copy").disabled = off || !run; $("pvcard").hidden = off || !run;
    if (off) { $("errs").innerHTML = ""; $("n1").textContent = $("n2").textContent = ""; $("m1").textContent = $("m2").textContent = "Assistant is Off: recommendations are hidden and nothing runs."; $("pv").textContent = ""; $("status").textContent = "Assistant is Off."; return; }
    if (!run) { $("errs").innerHTML = ""; $("n1").textContent = $("n2").textContent = ""; $("m1").textContent = "Not run."; $("m2").textContent = lv === 3 ? "Not run." : "Runs in Full Assistance only."; return; }
    const st = state(), rec = run.rec, open = rec.flags.filter((f) => !st.ack[f.id]);
    $("errs").innerHTML = (run.who ? `<div class="muted">Patient: <b>${esc(run.who)}</b>${run.nb ? " (with matching notebook entry)" : " (no matching notebook entry)"}</div>` : "") +
      (run.errors.length ? `<div class="warn"><b>Incomplete check.</b> Could not read: ${esc(run.errors.join("; "))}. An empty list does not mean there is nothing to find.</div>` : "");
    $("n1").textContent = `· ${open.filter((f) => f.level === "red").length} high risk, ${open.filter((f) => f.level === "amber").length} to reconcile`;
    $("m1").className = "";
    $("m1").innerHTML = `<div class="muted">${rec.counts.inpatient} active inpatient and ${rec.counts.home} home medications read. ${esc(rec.lytes)}.</div>` +
      (rec.compared ? "" : `<div class="warn">Home vs inpatient comparison not done: one of the two lists is empty.</div>`) +
      (rec.flags.map((f, i) => `<div class="flag ${f.level}${st.ack[f.id] ? " done" : ""}"><span class="badge">${f.level === "red" ? "HIGH RISK" : "RECONCILE"}</span><b>${esc(f.title)}</b><p>${esc(f.why)}</p><p class="muted" style="color:inherit">${f.meds.map(esc).join(" · ")}</p><button type="button" class="small" data-ack="${i}">${st.ack[f.id] ? "Undo acknowledge" : "Acknowledge"}</button></div>`).join("") || `<p class="muted">No flags from the rules run.</p>`) +
      (rec.unknown.length ? `<div class="muted">Not recognised (check by hand): ${esc(rec.unknown.join("; "))}</div>` : "");
    const res = run.results;
    if (lv !== 3) { $("n2").textContent = ""; $("m2").className = "muted"; $("m2").textContent = "Runs in Full Assistance only."; }
    else if (!res) { $("n2").textContent = ""; $("m2").className = "muted"; $("m2").textContent = "Press Run Agent to include this module."; }
    else {
      $("n2").textContent = `· ${res.items.length} open`; $("m2").className = "";
      $("m2").innerHTML = `<div class="muted">Ticked items go into the packet. ${res.finalNoWording} final report(s) had no abnormal wording on a keyword screen (read them anyway). ${res.otherOrders} other open order(s) not listed.</div>` +
        (res.items.map((it, i) => `<label class="item ${it.group}"><input type="checkbox" data-inc="${i}"${st.skip[it.id] ? "" : " checked"}><span><b>${esc(it.name)}</b> <span class="muted">${esc(it.group === "flagged" ? "final, abnormal wording" : it.status)} · ${esc(it.kind)}${it.date ? " · " + esc(String(it.date).slice(0, 10)) : ""}</span>${it.findings.map((f) => `<br>${esc(f.kind)}: “${esc(f.sentence)}”`).join("")}</span></label>`).join("") || `<p class="muted">No pending items found.</p>`);
    }
    $("m1").querySelectorAll("[data-ack]").forEach((b) => (b.onclick = () => { const id = rec.flags[+b.dataset.ack].id; setState("ack", id, !state().ack[id]); }));
    $("m2").querySelectorAll("[data-inc]").forEach((c) => (c.onchange = () => setState("skip", res.items[+c.dataset.inc].id, !c.checked)));
    $("pv").textContent = TS.packet(Object.assign({}, run, { results: lv === 3 ? res : null }), st);
  }

  $("run").onclick = async () => {
    if (level() === 1 || running) return;
    running = true; const mine = ++seq; run = null; render(); $("status").textContent = "Running…";
    try {
      if (!client) try { client = await FHIR.oauth2.ready(); } catch (e) { client = null; }
      const r = await gather(level() === 3);
      if (mine !== seq || level() === 1) return;
      if (r.noData) $("status").textContent = "No patient: open one in the Rounding notebook or launch from Cerner.";
      else { run = r; $("status").textContent = "Done at " + r.at + "."; }
    } catch (e) { if (mine === seq) $("status").textContent = "Run failed: " + (e.message || e); }
    finally { if (mine === seq) { running = false; render(); } }
  };
  $("copy").onclick = async () => {
    if (!run || level() === 1) return;
    const text = $("pv").textContent;
    try { await navigator.clipboard.writeText(text); $("status").textContent = "Discharge packet copied."; }
    catch (e) { $("pvcard").open = true; const r = document.createRange(); r.selectNodeContents($("pv")); getSelection().removeAllRanges(); getSelection().addRange(r); $("status").textContent = "Copy blocked: the text is selected, press Ctrl+C."; }
  };
  /* level changed, or the notebook patient / data changed: drop stale results so they cannot be copied */
  window.addEventListener("storage", (e) => {
    if (e.key === "tk_assistant_level") { seq++; running = false; run = null; $("status").textContent = "Assistant level changed. Press Run Agent."; render(); return; }
    if (e.key !== NB || !run) return;
    const S = read(NB), list = (S && S.patients) || [], p = list.find((x) => (/^pdfpt-nb-/.test(run.pid) ? "pdfpt-nb-" + x.id === run.pid : x.id === S.cur));
    const switched = run.pid.startsWith("nb:") && (!p || "nb:" + p.id !== run.pid);
    if (switched || (run.nb && nbSig(p) !== run.sig)) { run = null; $("status").textContent = "Notebook data changed. Press Run Agent again."; render(); }
  });
  render();
})();
