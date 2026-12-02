/* Hospitalist Toolkit: open a tool tab for a Rounding notebook patient.
   The notebook keeps its own patients (pasted notes, labs, meds). To let any tool tab (Acid-base, Sodium, AKI...) work on one of
   them, this turns the notebook patient into a local "PDF-only" patient (ID pdfpt-nb-<notebook id>), the same mechanism as
   Import PDF > "Open as a separate patient": pdf-overlay.js answers every chart request from these items, and nothing goes to Cerner.
   Items: labs (Observation, LOINC-coded by pdf-extract.js), hospital medication orders (MedicationRequest), the admission note and
   daily notes (DocumentReference). Kept only in this browser tab (sessionStorage) and rebuilt from the notebook each time. Written by Claude.
   TKSyncNotebook (Nov 2026): opening a chart tab from the menus also follows the notebook's open patient (see below). */
(function () {
  const KEY = (pid) => "pdfimport:" + pid;
  const X = () => window.PdfExtract;
  const ALIAS = [[/^carbon dioxide(?: total)?|^total co2|^co2 total/i, "Bicarbonate"], [/^glucose(?: level)?(?: random| fasting)?/i, "Glucose"],
    [/\s+level$/i, ""], [/^hemoglobin whole blood/i, "Hemoglobin"]];
  const labName = (n) => ALIAS.reduce((s, [re, to]) => s.replace(re, to), String(n || "").trim());
  const isHome = (g) => /home|prescri|documented|outpatient/i.test(g || "");
  const NB_KEY = "rounding-notebook-v1", SIG_KEY = "nb-active-sig", DISMISS_KEY = "nb-offer-dismissed", GUARD_KEY = "nb-switch-guard";
  // Tabs that do not follow one patient (lists, the notebook itself, AI, consult box): never switch patient for these
  const NO_FOLLOW = ["today", "plist", "round", "crit", "ai", "consult"];
  /* The patient open in the Rounding notebook right now (its saved list in this browser), or null */
  function nbOpen() {
    let S = null; try { S = JSON.parse(localStorage.getItem(NB_KEY) || "null"); } catch (e) {}
    return (S && S.cur && (S.patients || []).find((x) => x.id === S.cur)) || null;
  }
  /* Echo reports pasted in the notebook's Imaging tab: copied as "Echo report <date>" documents so the Aortic stenosis tab (and any tab that reads echo documents) finds them */
  const echoReports = (p) => (p.imaging || []).filter((x) => x && (x.text || x.impression) && /\becho|\btte\b|\btee\b/i.test((x.exam || "") + " " + (x.mod || "")));
  /* Fingerprint of everything build() copies, so a tab can tell when labs/meds/notes were added in the notebook since the last copy */
  function sig(p) {
    const a = p.admission || {}, s = JSON.stringify([p.id, p.name, p.age, p.sex, p.dob, p.phn, p.mrn, p.labs || [], a.meds || [], a.raw || "", (a.problems || []).map((x) => x && x.text), p.admitDate || "", (p.notes || []).map((n) => [n.date, n.text]), echoReports(p).map((x) => [x.date, x.exam, x.text])]);
    let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36) + "." + s.length;
  }

  function patientResource(id, p) {
    const raw = String(p.name || "").trim(); let family = "", given = "";
    if (/,/.test(raw)) { const [f, g] = raw.split(","); family = f.trim(); given = (g || "").trim(); } else { const w = raw.split(/\s+/); family = w.pop() || ""; given = w.join(" "); }
    const identifier = [];
    if (p.phn) identifier.push({ type: { text: "PHN" }, system: "urn:bc:phn", value: String(p.phn).replace(/\D/g, "") });
    if (p.mrn) identifier.push({ type: { coding: [{ code: "MR" }], text: "MRN" }, value: p.mrn });
    let birthDate = p.dob || undefined; if (!birthDate && p.age) birthDate = (new Date().getFullYear() - +p.age) + "-01-01";
    return { resourceType: "Patient", id, meta: { tag: [{ system: "urn:toolkit:import", code: "pdf-only-patient", display: "From the Rounding notebook" }] },
      name: [{ use: "official", text: [given, family].filter(Boolean).join(" ") || "Notebook patient", family: family || undefined, given: given ? given.split(/\s+/) : undefined }],
      gender: /^f/i.test(p.sex || "") ? "female" : /^m/i.test(p.sex || "") ? "male" : undefined, birthDate, identifier: identifier.length ? identifier : undefined,
      address: p.address ? [{ use: "home", text: p.address }] : undefined, telecom: p.phone ? [{ system: "phone", use: "home", value: p.phone }] : undefined };
  }

  function build(p) {
    const id = "pdfpt-nb-" + p.id, ctx = { patientId: id, now: Date.now(), fileName: "Rounding notebook" }, items = [];
    const push = (r) => { if (r && !items.some((x) => x.id === r.id)) items.push(r); };
    (p.labs || []).forEach((l) => {
      const v = String(l.value || "").trim(); if (!v) return;
      const r = X().fromText(`${labName(l.name)} ${v} ${l.unit || ""}`.trim(), {}); const it = (r.items || []).find((i) => i.kind === "lab"); if (!it) return;
      it.t = new Date(`${l.date}T${l.time || "06:00"}:00`).getTime(); if (l.unit) it.unit = l.unit;
      if (l.flag) it.flag = /critical high/i.test(l.flag) ? "HH" : /critical low/i.test(l.flag) ? "LL" : /high/i.test(l.flag) ? "H" : /low/i.test(l.flag) ? "L" : "A";
      push(X().toResource(it, ctx));
    });
    const meds = ((p.admission && p.admission.meds) || []).filter((m) => m.name && !isHome(m.group) && !/discontinued/i.test(m.group || ""));
    meds.forEach((m) => push(X().toResource({ kind: "med", text: [m.name, m.dose, m.route, m.freq].filter(Boolean).join(", "), label: m.name.split(/\s+/)[0], t: Date.now() }, ctx)));
    const adm = (p.admission && p.admission.raw) || "";
    // problems (diagnoses / past history) and vital signs incl. oxygen ("4 L NP", FiO2) read from the admission note and daily notes,
    // so tabs that use the problem list or O2 (COVID, Falls, CHF…) fill in too. Labs come only from the notebook's Labs list (no duplicates).
    const fromNote = (text, t) => { let r = null; try { r = X().fromText(text, { now: Date.now() }); } catch (e) { return; }
      ((r && r.items) || []).filter((i) => i.kind === "condition" || i.kind === "vital").forEach((i) => { if (!i.t) i.t = t; push(X().toResource(i, ctx)); }); };
    const admT = p.admitDate ? new Date(p.admitDate + "T12:00:00").getTime() : Date.now();
    if (adm.trim()) fromNote(adm, admT);
    ((p.admission && p.admission.problems) || []).filter((x) => x && x.text && !/resolved/i.test(x.status || "")).forEach((x) => push(X().toResource({ kind: "condition", key: "dx", label: String(x.text).split(/\n/)[0].slice(0, 120), icd: "", t: admT }, ctx)));
    (p.notes || []).forEach((n) => { if ((n.text || "").trim()) fromNote(n.text, n.date ? new Date(n.date + "T12:00:00").getTime() : Date.now()); });
    if (adm.trim()) push(X().docResource(adm, Object.assign({}, ctx, { fileName: "Admission note" }), p.admitDate ? new Date(p.admitDate + "T12:00:00").getTime() : null));
    (p.notes || []).forEach((n, i) => { if ((n.text || "").trim()) push(X().docResource(n.text, Object.assign({}, ctx, { fileName: "Daily note " + (n.date || i + 1) }), n.date ? new Date(n.date + "T12:00:00").getTime() : null)); });
    echoReports(p).forEach((x) => push(X().docResource(String(x.text || x.impression), Object.assign({}, ctx, { fileName: "Echo report " + (x.date || "") + (x.exam ? " (" + x.exam + ")" : "") }), x.date ? new Date(x.date + "T12:00:00").getTime() : null)));
    const st = { patient: patientResource(id, p), items, files: [{ name: "Rounding notebook", ids: items.map((x) => x.id), at: Date.now(), text: "" }] };
    sessionStorage.setItem(KEY(id), JSON.stringify(st));
    let l = []; try { l = JSON.parse(sessionStorage.getItem("pdfpatients") || "[]"); } catch (e) {}
    l = l.filter((x) => x.id !== id); l.push({ id, label: [st.patient.name[0].text, "(Rounding notebook)"].join(" "), at: Date.now() });
    sessionStorage.setItem("pdfpatients", JSON.stringify(l));
    sessionStorage.setItem(SIG_KEY, id + "|" + sig(p));
    return { id, n: items.length };
  }

  /* Called by the Rounding notebook: TKOpenForNotebook(patient, toolKey) */
  window.TKOpenForNotebook = function (p, key) {
    if (!X()) return "The toolkit has not finished loading — try again in a moment.";
    if (!TOOLS.some((t) => t.key === key)) return "Unknown tool.";
    const { id } = build(p);
    if (window.TK && window.TK.patientId === id) { // already on this patient: refresh the chart tabs so they pick up new labs, then open the tool
      document.querySelectorAll("#frames iframe").forEach((f) => { if (!OWN_PATIENTS.includes(f.dataset.k)) try { f.contentWindow.location.reload(); } catch (e) {} });
      show(key); return "";
    }
    if (!window.TK || !window.TK.switchPatient) return "Open the toolkit from PowerChart or the test launch first.";
    try { localStorage.setItem(TAB_KEY, key); } catch (e) {}
    window.TK.switchPatient(id); return "";
  };
  /* Called by shell.js every time a tab is shown. Keeps the chart tabs (Electrolytes, AKI, Sodium…) on the patient open in the
     Rounding notebook, so labs, meds and notes typed or pasted there fill the tabs' lab fields.
     - Test mode, pocket mode, or already on a notebook patient: follow the notebook automatically (the sandbox/blank patient is only a placeholder).
     - Opened from PowerChart on a real Cerner patient: never switch silently; show a bar offering to use the notebook patient instead.
     - Same notebook patient but labs/meds/notes changed in the notebook since the last copy: refresh the copy and reload the chart tabs. */
  window.TKSyncNotebook = function (key) {
    hideOffer();
    if (!X() || !window.TK || !window.TK.switchPatient || NO_FOLLOW.includes(key)) return;
    const p = nbOpen(); if (!p) return;
    const id = "pdfpt-nb-" + p.id;
    if (window.TK.patientId === id) {
      if (sessionStorage.getItem(SIG_KEY) !== id + "|" + sig(p)) { build(p); reloadChartTabs(); }
      return;
    }
    let test = false; try { test = sessionStorage.getItem("toolkit-test") === "1"; } catch (e) {}
    const follow = test || window.TK_POCKET === true || /^pdfpt-nb-/.test(window.TK.patientId || "");
    if (!follow) return offer(p, key);
    // loop guard: if a switch to this patient just happened and did not take, stop rather than reload forever
    let g = null; try { g = JSON.parse(sessionStorage.getItem(GUARD_KEY) || "null"); } catch (e) {}
    if (g && g.id === id && Date.now() - g.at < 8000) return;
    sessionStorage.setItem(GUARD_KEY, JSON.stringify({ id, at: Date.now() }));
    build(p);
    try { localStorage.setItem(TAB_KEY, key); } catch (e) {}
    window.TK.switchPatient(id);
  };
  function reloadChartTabs() {
    document.querySelectorAll("#frames iframe").forEach((f) => { if (!OWN_PATIENTS.includes(f.dataset.k)) try { f.contentWindow.location.reload(); } catch (e) {} });
  }
  function hideOffer() { const b = document.getElementById("nboffer"); if (b) b.remove(); }
  function offer(p, key) {
    let d = []; try { d = JSON.parse(sessionStorage.getItem(DISMISS_KEY) || "[]"); } catch (e) {}
    if (d.includes(p.id)) return;
    const hdr = document.querySelector("header"); if (!hdr) return;
    const bar = document.createElement("div"); bar.id = "nboffer";
    bar.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:#fff4e5;color:#6b4a00;border-radius:8px;padding:6px 10px;margin:6px 0 8px;font-size:13px";
    const nm = String(p.name || "Notebook patient").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
    bar.innerHTML = `<span>📓 <b>${nm}</b> is open in the Rounding notebook. This tab shows the Cerner patient in the header, not the notebook patient.</span>
      <button type="button" id="nbuse" style="background:#0b6bcb;color:#fff;border:0;border-radius:6px;padding:4px 10px;font-size:12px;cursor:pointer">Use ${nm}'s notebook labs, meds &amp; notes in the tabs</button>
      <button type="button" id="nbno" style="background:transparent;color:#6b4a00;border:1px solid #e0c48a;border-radius:6px;padding:4px 10px;font-size:12px;cursor:pointer">Stay on the Cerner patient</button>`;
    hdr.appendChild(bar);
    bar.querySelector("#nbuse").onclick = () => { build(p); try { localStorage.setItem(TAB_KEY, key); } catch (e) {} window.TK.switchPatient("pdfpt-nb-" + p.id); };
    bar.querySelector("#nbno").onclick = () => { d.push(p.id); try { sessionStorage.setItem(DISMISS_KEY, JSON.stringify(d)); } catch (e) {} hideOffer(); };
  }
  window.__nbTest = { sig, nbOpen, build, NO_FOLLOW };
  /* Chart data for the Rounding notebook's diagnosis-template auto-fill (js/diagnosis-templates.js populateTemplate): Observations (vitals + labs) and active
     MedicationRequest / MedicationStatement. Only returned when the toolkit is on this notebook patient's own copy (pdfpt-nb-<id>) or on a Cerner chart whose
     MRN / PHN matches the notebook patient, so another patient's values can never land in the note. A real Cerner chart is cached for 5 minutes (sessionStorage);
     the notebook copy is local and rebuilt on every sync, so it is read fresh. */
  window.TKFhirData = async function (nb) {
    const none = { observations: [], meds: [], source: "none" };
    try {
      const client = window.CONSULT_CTX && window.CONSULT_CTX.client; if (!client || !client.patient || !nb) return none;
      const pid = String(client.patient.id || ""), local = /^pdfpt-nb-/.test(pid);
      if (local) { if (pid !== "pdfpt-nb-" + nb.id) return none; }
      else {
        const dig = (x) => String(x || "").replace(/\D/g, ""), mine = [nb.mrn, nb.phn].map(dig).filter(Boolean); if (!mine.length) return none;
        let pat; try { pat = await client.patient.read(); } catch (e) { return none; }
        if (!(pat.identifier || []).some((i) => mine.indexOf(dig(i.value)) >= 0)) return none;
      }
      const CK = "tk-fhirdata:" + pid;
      if (!local) { try { const c = JSON.parse(sessionStorage.getItem(CK) || "null"); if (c && Date.now() - c.at < 5 * 60 * 1000) return c.data; } catch (e) {} }
      const get = async (u) => { try { const r = await client.request(u, { flat: true }); return Array.isArray(r) ? r : []; } catch (e) { return []; } };
      const [vit, lab, mr, ms] = await Promise.all([get("Observation?patient=" + pid + "&category=vital-signs&_count=100"), get("Observation?patient=" + pid + "&category=laboratory&_count=100"),
        get("MedicationRequest?patient=" + pid + "&_count=100"), get("MedicationStatement?patient=" + pid + "&_count=100")]);
      const observations = vit.concat(lab).filter((o) => o && o.valueQuantity && o.valueQuantity.value != null)
        .map((o) => ({ resourceType: "Observation", status: o.status, code: o.code, valueQuantity: o.valueQuantity, effectiveDateTime: o.effectiveDateTime, issued: o.issued }));
      const meds = mr.concat(ms).filter((m) => m && /^(active|intended)$/i.test(m.status || "active"))
        .map((m) => ({ resourceType: m.resourceType, status: m.status, medicationCodeableConcept: m.medicationCodeableConcept, medicationReference: m.medicationReference, contained: m.contained, dosageInstruction: m.dosageInstruction, dosage: m.dosage }));
      const data = { observations, meds, source: local ? "notebook-copy" : "cerner" };
      if (!local) try { sessionStorage.setItem(CK, JSON.stringify({ at: Date.now(), data })); } catch (e) {}
      return data;
    } catch (e) { return none; }
  };
  window.TKToolList = () => TOOLS.filter((t) => !OWN_PATIENTS.includes(t.key) && !["today", "plist", "crit", "ai", "consult"].includes(t.key)).map((t) => ({ key: t.key, label: t.label, tags: t.tags || "" }));
  window.TKCurrentNotebookPt = () => { const id = (window.TK && window.TK.patientId) || ""; return /^pdfpt-nb-/.test(id) ? id.slice(9) : ""; };
})();
