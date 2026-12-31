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
  /* The Cerner FHIR patient id a notebook patient is linked to (p.fhirPatientId, set by the notebook's "Add / Switch to Cerner Patient" button). nb may be the {id,mrn,phn} the
     tabs pass, so the saved patient is looked up by id. A linked patient matches the live Cerner chart by id, with no MRN / PHN comparison needed. */
  function nbFhirId(nb) {
    if (!nb) return "";
    if (nb.fhirPatientId) return String(nb.fhirPatientId);
    let S = null; try { S = JSON.parse(localStorage.getItem(NB_KEY) || "null"); } catch (e) {}
    const q = S && (S.patients || []).find((x) => x.id === nb.id); return q && q.fhirPatientId ? String(q.fhirPatientId) : "";
  }
  /* Live Cerner SMART patient (client.patient.id that is not a local pdfpt-nb- copy) with name / DOB / MRN / PHN / sex from client.patient.read(), cached per patient id. null when none. */
  let cpCache = null;
  window.TKCernerPatient = async function () {
    try {
      const client = window.CONSULT_CTX && window.CONSULT_CTX.client; if (!client || !client.patient || !client.patient.id) return null;
      const id = String(client.patient.id); if (/^pdfpt-nb-/.test(id)) return null;
      if (cpCache && cpCache.id === id) return cpCache;
      const pat = await client.patient.read(), n = (Array.isArray(pat.name) ? (pat.name.find((x) => x.use === "official") || pat.name[0]) : pat.name) || {};
      const name = String(n.text || [(n.given || []).join(" "), n.family].filter(Boolean).join(" ")).replace(/\s+/g, " ").trim();
      const ids = pat.identifier || [], kind = (i) => String(((i.type || {}).coding || [{}])[0].code || (i.type || {}).text || "") + " " + String(i.system || "");
      const mrn = (ids.find((i) => /\bMR\b|MRN|medical record/i.test(kind(i))) || {}).value || "", phn = (ids.find((i) => /\bPHN\b|JHN|health\s*number/i.test(kind(i))) || {}).value || "";
      cpCache = { id, name, family: String(n.family || ""), given: (n.given || []).join(" "), dob: pat.birthDate || "", mrn: String(mrn || ""), phn: String(phn || ""), sex: /^f/i.test(pat.gender || "") ? "F" : /^m/i.test(pat.gender || "") ? "M" : "" };
      return cpCache;
    } catch (e) { return null; }
  };
  /* Echo reports pasted in the notebook's Imaging tab: copied as "Echo report <date>" documents so the Aortic stenosis tab (and any tab that reads echo documents) finds them */
  const echoReports = (p) => (p.imaging || []).filter((x) => x && (x.text || x.impression) && /\becho|\btte\b|\btee\b/i.test((x.exam || "") + " " + (x.mod || "")));
  /* Fingerprint of everything build() copies, so a tab can tell when labs/meds/notes were added in the notebook since the last copy */
  /* the Consults list as plain text: service (or the ordered consult), status and source. A Dx Plan "why" is left out. */
  function consultDoc(p) {
    const l = (p.consults || []).filter(Boolean).map((c) => "- " + (c.service === "Other" && c.label ? c.label : c.service) + " [" + c.status + (c.source === "dx-plan" ? ", from Dx Plan" : "") + "]" + (c.consultant ? " " + c.consultant : ""));
    return l.length ? "Consults:\n" + l.join("\n") : "";
  }
  function sig(p) {
    const a = p.admission || {}, s = JSON.stringify([p.id, p.name, p.age, p.sex, p.dob, p.phn, p.mrn, p.labs || [], a.meds || [], a.raw || "", (a.problems || []).map((x) => x && x.text), p.admitDate || "", (p.baseline && p.baseline.summary) || "", consultDoc(p), (p.basics && p.basics.o2) || null, (p.rt && p.rt.on ? p.rt.note || "on" : ""), (p.ccDoctors || []).filter((d) => d && d.selected).map((d) => [d.name, d.role]), Array.isArray(p.pmhxList) ? p.pmhxList : null, (p.notes || []).map((n) => [n.date, n.text]), echoReports(p).map((x) => [x.date, x.exam, x.text])]);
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

  const SMEAR_RX = /schistocyt|fragmented\s+(?:red\s+)?(?:blood\s+)?(?:cells?|rbcs?)|helmet\s+cells?|spherocyt|bite\s+cells?|blister\s+cells?|howell[-\s]?jolly|target\s+cells?|tear[-\s]?drop|dacrocyt|rouleaux|polychromasi|nucleated\s+(?:red|rbc)|basophilic\s+stippl|(?<![a-z])blasts?(?![a-z])|toxic\s+granulation|d[o\u00f6]hle|hypersegment|smudge\s+cells?|atypical\s+lymph|platelet\s+clump|clumped\s+platelets?|giant\s+platelets?|leuko-?erythroblast/i;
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
    // smear findings typed in the notebook (lab comments, admission note) go to the chart tabs as one "Peripheral smear comment" lab, which the Peripheral smear tab reads
    const smearTxt = [];
    (p.labs || []).forEach((l) => { const t = [l.value, l.comment, l.note, l.text].filter((x) => x && isNaN(+String(x).trim())).join(" "); if (t && SMEAR_RX.test(t)) smearTxt.push(t); });
    adm.split(/(?<=[.;\n])/).forEach((s) => { if (SMEAR_RX.test(s)) smearTxt.push(s.trim()); });
    if (smearTxt.length) push(X().toResource({ kind: "lab", key: "smear", label: "Peripheral smear comment", text: smearTxt.join(" ").slice(0, 1500), t: admT }, ctx));
    ((p.admission && p.admission.problems) || []).filter((x) => x && x.text && !/resolved/i.test(x.status || "")).forEach((x) => push(X().toResource({ kind: "condition", key: "dx", label: String(x.text).split(/\n/)[0].slice(0, 120), icd: "", t: admT }, ctx)));
    (p.notes || []).forEach((n) => { if ((n.text || "").trim()) fromNote(n.text, n.date ? new Date(n.date + "T12:00:00").getTime() : Date.now()); });
    if (adm.trim()) push(X().docResource(adm, Object.assign({}, ctx, { fileName: "Admission note" }), p.admitDate ? new Date(p.admitDate + "T12:00:00").getTime() : null));
    if (Array.isArray(p.pmhxList) && p.pmhxList.length) push(X().docResource("Past Medical History:\n" + p.pmhxList.map((x) => "- " + x).join("\n"), Object.assign({}, ctx, { fileName: "Past Medical History (notebook)" }), Date.now()));   // PMHx tab of the notebook
    const cons = consultDoc(p);
    if (cons) push(X().docResource(cons, Object.assign({}, ctx, { fileName: "Consults (notebook)" }), Date.now()));
    const bsum = (p.baseline && p.baseline.summary) || "";   // "Baseline & Social:" line from the notebook's Basics card (js/baseline-sdoh.js)
    if (bsum.trim()) push(X().docResource(bsum, Object.assign({}, ctx, { fileName: "Baseline & Social (notebook)" }), Date.now()));
    const o2t = window.WardO2 ? [WardO2.line(p.basics && p.basics.o2), WardO2.rtLine(p.rt)].filter(Boolean).join("\n") : "";   // Oxygen + RT line (js/ward-o2.js), shared with the COPD tool
    if (o2t) push(X().docResource(o2t, Object.assign({}, ctx, { fileName: "Oxygen and respiratory support (notebook)" }), Date.now()));
    const ccl = (p.ccDoctors || []).filter((d) => d && d.selected && d.name).map((d) => "Dr. " + String(d.name).replace(/^dr\.?\s*/i, "") + (d.role ? " (" + d.role + ")" : ""));   // Discharge CC tracker (js/cc-physicians.js)
    if (ccl.length) push(X().docResource("CC: " + ccl.join(", "), Object.assign({}, ctx, { fileName: "CC on discharge (notebook)" }), Date.now()));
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
    const lab = stageLabs(key, p);   // acidbase / lytes: parsed lab + blood-gas values from the notebook (js/lab-handoff.js), also staged in localStorage so they survive the reload below
    if (window.TK && window.TK.patientId === id) { // already on this patient: refresh the chart tabs so they pick up new labs, then open the tool
      document.querySelectorAll("#frames iframe").forEach((f) => { if (!OWN_PATIENTS.includes(f.dataset.k)) try { f.contentWindow.location.reload(); } catch (e) {} });
      if (lab && window.HTDeepLink) window.HTDeepLink.jump({ tool: key, params: lab }, ""); else show(key);
      return "";
    }
    if (!window.TK || !window.TK.switchPatient) return "Open the toolkit from PowerChart or the test launch first.";
    try { localStorage.setItem(TAB_KEY, key); } catch (e) {}
    window.TK.switchPatient(id); return "";
  };
  /* Called by the Rounding notebook's "📋 Forms" menu: TKOpenForm(formId, notebookPatientId, {pdfFieldId: value}, {auto:true}?). auto = the Forms tab presses Create PDF itself once the boxes are filled (UMAC suggestion pill).
     Leaves the values for the Forms tab (tools/forms/app.js reads "forms-handoff-v1": it opens that form on the notebook patient,
     fills the real PDF form's boxes, and "Create PDF" writes them into the blank PDF with pdf-lib) and shows the Forms tab. */
  window.TKOpenForm = function (formId, nbId, vals, opts) {
    if (!X()) return "The toolkit has not finished loading — try again in a moment.";
    if (!TOOLS.some((t) => t.key === "forms")) return "Forms tool not found.";
    try { localStorage.setItem("forms-handoff-v1", JSON.stringify({ form: formId, nb: nbId, vals: vals || {}, auto: !!(opts && opts.auto), at: Date.now() })); } catch (e) { return "Could not hand the chart data to the Forms tab: " + e.message; }
    show("forms"); return "";
  };
  /* Lab / blood-gas hand-off (js/lab-handoff.js): values for the Acid-base and Electrolytes tabs from the notebook patient's Labs list and admission / daily-note text.
     stageLabs(key, p) is synchronous (notebook labs + note text; the notebook patient's own FHIR copy is built from those same labs) and leaves {ts, values} in localStorage
     (tk_active_acid_base_inputs / tk_active_lytes_inputs; the tab reads it once on load or from its storage event). TKLabParams(key, extraText) is the async version for the
     "🧭 Open:" pills: live cached FHIR Observations first (TKFhirData: only the notebook patient's own chart), then the notebook, then the live note text typed in the notebook. */
  function stageLabs(key, p) {
    const LH = window.TKLabHandoff; if (!LH || !LH.TOOLS[key] || !p) return null;
    let prm = null; try { prm = LH.paramsFor(key, p, {}); } catch (e) { return null; }
    if (!prm || !Object.keys(prm).length) return null;
    LH.stage(key, prm); return prm;
  }
  window.TKLabParams = async function (key, extraText) {
    const LH = window.TKLabHandoff; if (!LH || !LH.TOOLS[key]) return null;
    const p = nbOpen(); if (!p) return null;
    let fhir = null; try { if (window.TKFhirData) fhir = await window.TKFhirData({ id: p.id, mrn: p.mrn, phn: p.phn }); } catch (e) {}
    let prm = null; try { prm = LH.paramsFor(key, p, { fhir, extraText }); } catch (e) { return null; }
    return prm && Object.keys(prm).length ? prm : null;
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
      const fr = document.querySelector(`#frames iframe[data-k="${key}"]`);   // first load of an acidbase / lytes tab: hand it the notebook's lab values (once, so typed values are never overwritten)
      if (fr && !fr.__labStaged) { fr.__labStaged = true; stageLabs(key, p); }
      if (sessionStorage.getItem(SIG_KEY) !== id + "|" + sig(p)) { build(p); reloadChartTabs(); }
      return;
    }
    try { const lc = window.CONSULT_CTX && window.CONSULT_CTX.client && window.CONSULT_CTX.client.patient; if (lc && p.fhirPatientId && String(lc.id) === String(p.fhirPatientId)) return; } catch (e) {}   // the notebook patient IS the live Cerner chart: keep the live session, no copy / offer
    let test = false; try { test = sessionStorage.getItem("toolkit-test") === "1"; } catch (e) {}
    const follow = test || window.TK_POCKET === true || /^pdfpt-nb-/.test(window.TK.patientId || "");
    if (!follow) return offer(p, key);
    // loop guard: if a switch to this patient just happened and did not take, stop rather than reload forever
    let g = null; try { g = JSON.parse(sessionStorage.getItem(GUARD_KEY) || "null"); } catch (e) {}
    if (g && g.id === id && Date.now() - g.at < 8000) return;
    sessionStorage.setItem(GUARD_KEY, JSON.stringify({ id, at: Date.now() }));
    build(p); stageLabs(key, p);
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
    const none = { observations: [], bp: [], meds: [], orders: [], conditions: [], reports: [], practitioners: [], birthDate: "", phone: "", source: "none" };
    try {
      const client = window.CONSULT_CTX && window.CONSULT_CTX.client; if (!client || !client.patient || !nb) return none;
      const pid = String(client.patient.id || ""), local = /^pdfpt-nb-/.test(pid); let birthDate = "", pat0 = null;
      if (local) { if (pid !== "pdfpt-nb-" + nb.id) return none; try { pat0 = await client.patient.read(); birthDate = pat0.birthDate || ""; } catch (e) {} }
      else {
        let pat;
        if (nbFhirId(nb) === pid) { try { pat = await client.patient.read(); } catch (e) { return none; } }   // linked by fhirPatientId
        else {
          const dig = (x) => String(x || "").replace(/\D/g, ""), mine = [nb.mrn, nb.phn].map(dig).filter(Boolean); if (!mine.length) return none;
          try { pat = await client.patient.read(); } catch (e) { return none; }
          if (!(pat.identifier || []).some((i) => mine.indexOf(dig(i.value)) >= 0)) return none;
        }
        birthDate = pat.birthDate || ""; pat0 = pat;
      }
      const CK = "tk-fhirdata:" + pid;
      if (!local) { try { const c = JSON.parse(sessionStorage.getItem(CK) || "null"); if (c && Date.now() - c.at < 5 * 60 * 1000) return c.data; } catch (e) {} }
      let failed = false;
      const get = async (u) => { try { const r = await client.request(u, { flat: true }); return Array.isArray(r) ? r : []; } catch (e) { failed = true; return []; } };
      const [vit, lab, mr, ms, cond, sreq] = await Promise.all([get("Observation?patient=" + pid + "&category=vital-signs&_count=100"), get("Observation?patient=" + pid + "&category=laboratory&_count=100"),
        get("MedicationRequest?patient=" + pid + "&_count=100"), get("MedicationStatement?patient=" + pid + "&_count=100"),
        get("Condition?patient=" + pid + "&category=problem-list-item&_count=100"), get("ServiceRequest?patient=" + pid + "&_count=100")]);
      // pending / active orders (labs, imaging, consults) for the Plan-vs-Chart Gap Detector (js/plan-gap.js); titles only
      const orders = sreq.filter((o) => o && o.resourceType === "ServiceRequest").map((o) => ({ text: String((o.code && (o.code.text || ((o.code.coding || [])[0] || {}).display)) || (o.orderDetail || []).map((x) => x.text).join(" ") || "").trim(), status: o.status || "", category: ((o.category || [])[0] && ((o.category[0].text) || ((o.category[0].coding || [])[0] || {}).display)) || "", authoredOn: o.authoredOn || "" })).filter((o) => o.text);
      const observations = vit.concat(lab).filter((o) => o && o.valueQuantity && o.valueQuantity.value != null)
        .map((o) => ({ resourceType: "Observation", status: o.status, code: o.code, valueQuantity: o.valueQuantity, effectiveDateTime: o.effectiveDateTime, issued: o.issued }));
      // blood pressure arrives as a panel with components and no valueQuantity of its own (js/gdmt-checker.js)
      const bp = vit.filter((o) => o && o.component && o.component.length).map((o) => ({ code: o.code, component: o.component, effectiveDateTime: o.effectiveDateTime }));
      const meds = mr.concat(ms).filter((m) => m && /^(active|intended)$/i.test(m.status || "active"))
        .map((m) => ({ resourceType: m.resourceType, status: m.status, medicationCodeableConcept: m.medicationCodeableConcept, medicationReference: m.medicationReference, contained: m.contained, dosageInstruction: m.dosageInstruction, dosage: m.dosage }));
      // active problem-list Conditions (names only): the Rounding notebook's PMHx tab merges them with the pasted admission note
      const conditions = cond.filter((c) => c && c.resourceType === "Condition" && (!c.category || !c.category.length || c.category.some((k) => ((k && k.coding) || []).some((x) => x.code === "problem-list-item")))
        && (!c.clinicalStatus || !((c.clinicalStatus.coding || [])[0]) || /^(active|recurrence|relapse)$/i.test(c.clinicalStatus.coding[0].code || "active")))
        .map((c) => ({ resourceType: "Condition", text: String((c.code && (c.code.text || ((c.code.coding || [])[0] || {}).display)) || "").trim(), onset: c.onsetDateTime || "" })).filter((c) => c.text);
      // PE imaging for the PE template (CTPA / CT chest / V/Q): radiology DiagnosticReports and DocumentReferences whose title or text mention a PE study; text only (conclusion, inline text, plain-text Binary)
      const IMG_Q = /CTPA|pulmonary\s*angio|CT\s*(?:of\s*the\s*)?(?:chest|thorax)|PE\s*protocol|embol|V\s*\/\s*Q|ventilation|perfusion|lung\s*scan|\bVQ\b/i;
      const b64 = (s) => { try { return decodeURIComponent(escape(atob(s))); } catch (e) { try { return atob(s); } catch (e2) { return ""; } } };
      const strip = (h) => String(h || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
      let dr = await get("DiagnosticReport?patient=" + pid + "&category=http://loinc.org|LP29684-5,http://terminology.hl7.org/CodeSystem/v2-0074|RAD&_count=50");
      if (!dr.length) dr = await get("DiagnosticReport?patient=" + pid + "&_count=50");
      const dr2 = await get("DocumentReference?patient=" + pid + "&_count=50");
      let fetched = 0; const reports = [];
      for (const r of dr.concat(dr2).filter((x) => x && (x.resourceType === "DiagnosticReport" || x.resourceType === "DocumentReference")).slice(0, 80)) {
        const title = String((r.code && (r.code.text || ((r.code.coding || [])[0] || {}).display)) || (r.type && (r.type.text || ((r.type.coding || [])[0] || {}).display)) || r.description || "").trim();
        const date = r.effectiveDateTime || (r.effectivePeriod && r.effectivePeriod.start) || r.issued || r.date || (r.meta && r.meta.lastUpdated) || "";
        let text = [r.conclusion, strip(r.text && r.text.div)].filter(Boolean).join(" ");
        const atts = (r.presentedForm || []).concat((r.content || []).map((c) => c && c.attachment)).filter(Boolean);
        for (const a of atts) {
          if (!/^text\//i.test(a.contentType || "")) continue;
          if (a.data) text += "\n" + b64(a.data);
          else if (a.url && fetched < 6 && IMG_Q.test(title + " " + (a.title || ""))) { fetched++; try { const t = await client.request({ url: a.url, headers: { Accept: "text/plain" } }); if (typeof t === "string") text += "\n" + t; } catch (e) {} }
        }
        if (IMG_Q.test(title + " " + text)) reports.push({ kind: r.resourceType, title, date, text: text.trim().slice(0, 4000) });
      }
      reports.sort((x, y) => (Date.parse(y.date) || 0) - (Date.parse(x.date) || 0));
      /* practitioners for the notebook's Discharge CC tracker (js/cc-physicians.js): Patient.generalPractitioner, Encounter participants, CareTeam members. Real Cerner charts only (the notebook copy has none). */
      const practitioners = [], seenP = new Set(), addP = (name, role, source) => { name = String(name || "").trim(); if (!name || seenP.has(name.toLowerCase())) return; seenP.add(name.toLowerCase()); practitioners.push({ name, role: String(role || "").trim(), source }); };
      const ptName = (r) => { const n = r && r.name && (Array.isArray(r.name) ? r.name[0] : r.name); return n ? (n.text || [(n.given || []).join(" "), n.family].filter(Boolean).join(" ")) : ""; };
      if (!local) {
        for (const g of ((pat0 && pat0.generalPractitioner) || []).slice(0, 5)) {
          let nm = g.display || ""; if (!nm && /^Practitioner\//.test(g.reference || "")) { try { nm = ptName(await client.request(g.reference)); } catch (e) {} }
          if (/^(Practitioner|PractitionerRole)\b/.test(g.reference || "Practitioner")) addP(nm, "Family Physician", "FHIR GP");
        }
        const [enc, ct] = await Promise.all([get("Encounter?patient=" + pid + "&_count=10"), get("CareTeam?patient=" + pid + "&_count=10")]);
        enc.forEach((e) => (e.participant || []).forEach((q) => { const ind = q.individual || {}; if (/^Practitioner/.test(ind.reference || "Practitioner")) addP(ind.display, ((q.type || [])[0] || {}).text || (((q.type || [])[0] || {}).coding || [{}])[0].display, "FHIR Encounter"); }));
        ct.forEach((c) => (c.participant || []).forEach((q) => { const m = q.member || {}; if (/^Practitioner/.test(m.reference || "Practitioner")) addP(m.display, ((q.role || [])[0] || {}).text || (((q.role || [])[0] || {}).coding || [{}])[0].display, "FHIR CareTeam"); }));
      }
      const data = { observations, bp, meds, orders, conditions, reports: reports.slice(0, 10), practitioners, birthDate, phone: (function () { var ph = ((pat0 && pat0.telecom) || []).filter(function (t) { return t && t.system === "phone" && t.value; }); var t = ph.filter(function (x) { return x.use === "home"; })[0] || ph.filter(function (x) { return x.use === "mobile"; })[0] || ph[0]; return t ? String(t.value) : ""; })(), source: local ? "notebook-copy" : "cerner" };
      if (!local && !failed) try { sessionStorage.setItem(CK, JSON.stringify({ at: Date.now(), data })); } catch (e) {}
      return data;
    } catch (e) { return none; }
  };
  /* Radiology DiagnosticReport impressions for the Incidental Findings tab -> [{title, date, text}]; [] unless the chart is this notebook patient's (same guard as TKFhirData). */
  window.TKFhirImaging = async function (nb) {
    try {
      const client = window.CONSULT_CTX && window.CONSULT_CTX.client; if (!client || !client.patient || !nb) return [];
      const pid = String(client.patient.id || "");
      if (/^pdfpt-nb-/.test(pid)) { if (pid !== "pdfpt-nb-" + nb.id) return []; }
      else if (nbFhirId(nb) !== pid) {
        const dig = (x) => String(x || "").replace(/\D/g, ""), mine = [nb.mrn, nb.phn].map(dig).filter(Boolean); if (!mine.length) return [];
        const pat = await client.patient.read(); if (!(pat.identifier || []).some((i) => mine.indexOf(dig(i.value)) >= 0)) return [];
      }
      const dr = await client.request("DiagnosticReport?patient=" + pid + "&category=http://loinc.org|LP29684-5,http://terminology.hl7.org/CodeSystem/v2-0074|RAD&_count=50", { flat: true });
      return (Array.isArray(dr) ? dr : []).filter((r) => r && r.resourceType === "DiagnosticReport" && r.status !== "entered-in-error").map((r) => ({
        title: (r.code && r.code.text) || "", date: r.effectiveDateTime || r.issued || "",
        text: r.conclusion || String((r.text && r.text.div) || "").replace(/<[^>]+>/g, " ") })).filter((r) => r.text.trim());
    } catch (e) { return []; }
  };
  /* Prior-lab lookback (js/lab-lookback.js). ONE batched request for every planned test:
       Observation?patient=<id>&category=laboratory&code=<loinc1>,<loinc2>,...&date=ge<today - window>&_sort=-date&_count=50   (at most 2 pages)
     If the server rejects the long code list, or the page filled up and some tests came back empty (a truncated, possibly incomplete answer), only those tests' codes are
     re-asked as parallel chunks of 6 codes (Promise.all, never one after another). The date filter keeps Cerner from paging through years of lab history.
     Results are normalised and cached in memory per patient + window (TTL 12 min; dropped when the patient changes or on opts.force = "Re-check chart"); identical
     calls in flight share one request, and the patient record read for the MRN / PHN guard is read once per patient. Same patient guard as TKFhirData (notebook copy,
     fhirPatientId link, or a Cerner chart whose MRN / PHN matches). tests = [{key, loinc[]}], opts = {days (lookback window), force}.
     Returns {key: Observation[]} or null when there is no authorized client / the chart is not this patient's (the caller then uses the notebook's parsed labs). */
  const LBQ = { pid: "", cache: {}, inflight: {}, pat: {}, ttl: 12 * 60 * 1000, chunk: 6, count: 50, pages: 2 };
  window.__lbQuery = LBQ;
  const lbSlim = (o) => ({ resourceType: "Observation", status: o.status, code: o.code ? { text: o.code.text, coding: (o.code.coding || []).map((c) => ({ system: c.system, code: c.code, display: c.display })) } : o.code,
    valueQuantity: o.valueQuantity, valueString: o.valueString, valueCodeableConcept: o.valueCodeableConcept, effectiveDateTime: o.effectiveDateTime, effectivePeriod: o.effectivePeriod, issued: o.issued, interpretation: o.interpretation });
  window.TKFhirLabLookup = async function (nb, tests, opts) {
    try {
      opts = opts || {};
      const client = window.CONSULT_CTX && window.CONSULT_CTX.client; if (!client || !client.patient || !nb || !(tests || []).length) return null;
      const pid = String(client.patient.id || ""), local = /^pdfpt-nb-/.test(pid);
      if (LBQ.pid !== pid) { LBQ.cache = {}; LBQ.inflight = {}; LBQ.pat = {}; LBQ.pid = pid; }   // patient switch: start clean
      if (local) { if (pid !== "pdfpt-nb-" + nb.id) return null; }
      else if (nbFhirId(nb) !== pid) {
        const dig = (x) => String(x || "").replace(/\D/g, ""), mine = [nb.mrn, nb.phn].map(dig).filter(Boolean); if (!mine.length) return null;
        const pat = LBQ.pat[pid] || (LBQ.pat[pid] = await client.patient.read());
        if (!(pat.identifier || []).some((i) => mine.indexOf(dig(i.value)) >= 0)) return null;
      }
      const days = Math.max(1, Math.min(3650, Math.floor(Number(opts.days)) || 90)), now = Date.now(), ck = pid + "|" + days, ent = LBQ.cache[ck] || (LBQ.cache[ck] = {});
      if (opts.force) Object.keys(ent).forEach((k) => delete ent[k]);   // "Re-check chart"
      const need = tests.filter((t) => !(ent[t.key] && now - ent[t.key].at < LBQ.ttl));
      if (need.length) {
        const fk = ck + "|" + need.map((t) => t.key).sort().join(",");
        if (!LBQ.inflight[fk]) LBQ.inflight[fk] = fetchLabs(client, pid, need, days).then((res) => { if (res) { LBQ.cache[ck] = LBQ.cache[ck] || ent; need.forEach((t) => { LBQ.cache[ck][t.key] = { at: Date.now(), obs: res[t.key] || [] }; }); } return !!res; }).finally(() => { delete LBQ.inflight[fk]; });
        if (!(await LBQ.inflight[fk])) return null;
      }
      const cur = LBQ.cache[ck] || ent, out = {}; tests.forEach((t) => { out[t.key] = (cur[t.key] && cur[t.key].obs) || []; }); return out;
    } catch (e) { return null; }
  };
  /* one batched request (+ chunked parallel fallback) -> {key: normalised Observations, newest first}; null when every request failed */
  async function fetchLabs(client, pid, tests, days) {
    const byCode = {}, tok = (c) => encodeURIComponent("http://loinc.org|" + c);
    tests.forEach((t) => (t.loinc || []).forEach((c) => { byCode[c] = t.key; }));
    const since = new Date(Date.now() - days * 86400000), ge = since.getFullYear() + "-" + String(since.getMonth() + 1).padStart(2, "0") + "-" + String(since.getDate()).padStart(2, "0");
    const url = (codes) => "Observation?patient=" + pid + "&category=laboratory&code=" + codes.map(tok).join(",") + "&date=ge" + ge + "&_sort=-date&_count=" + LBQ.count;
    const run = async (codes) => { const r = await client.request(url(codes), { flat: true, pageLimit: LBQ.pages }); return (Array.isArray(r) ? r : []).filter((o) => o && o.resourceType === "Observation"); };
    const all = Object.keys(byCode), res = {}; let okAny = false;
    const add = (list) => list.forEach((o) => { const k = (((o.code || {}).coding) || []).map((c) => byCode[String(c.code)]).find(Boolean); if (k && o.status !== "entered-in-error") (res[k] = res[k] || []).push(lbSlim(o)); });
    const chunks = (codes) => { const o = []; for (let i = 0; i < codes.length; i += LBQ.chunk) o.push(codes.slice(i, i + LBQ.chunk)); return o; };
    let list = null; try { list = await run(all); okAny = true; add(list); } catch (e) { list = null; }
    if (list === null) {   // server refused the long code list: parallel chunks
      const parts = await Promise.all(chunks(all).map((cs) => run(cs).then((l) => { okAny = true; return l; }, () => [])));
      parts.forEach(add);
    } else if (list.length >= LBQ.count) {   // page filled up: tests with nothing may just have been cut off, ask only for their codes in parallel chunks
      const miss = all.filter((c) => !res[byCode[c]]);
      if (miss.length) (await Promise.all(chunks(miss).map((cs) => run(cs).catch(() => [])))).forEach(add);
    }
    if (!okAny) return null;
    const at = (o) => Date.parse(o.effectiveDateTime || (o.effectivePeriod && o.effectivePeriod.start) || o.issued || "") || 0;
    Object.keys(res).forEach((k) => res[k].sort((a, b) => at(b) - at(a)));
    return res;
  }
  window.TKToolList = () => TOOLS.filter((t) => !OWN_PATIENTS.includes(t.key) && !["today", "plist", "crit", "ai", "consult"].includes(t.key)).map((t) => ({ key: t.key, label: t.label, tags: t.tags || "" }));
  window.TKCurrentNotebookPt = () => { const id = (window.TK && window.TK.patientId) || ""; return /^pdfpt-nb-/.test(id) ? id.slice(9) : ""; };
  /* ---- "Edit templates": a button on the Rounding notebook's Templates bar and a modal for the diagnosis templates ----
     The notebook runs in an iframe (#frames iframe[data-k="round"]); its Templates bar (#tplbar, built by tplBar() in tools/round/index.html) is re-created whenever
     that tab re-renders, so a MutationObserver inside the iframe puts the button back each time. The modal is built in the iframe's own document and uses the
     template functions that js/diagnosis-templates.js defines there (getAllTemplates, saveCustomTemplate, ...). After a save / reset / delete / import the pill bar
     and dropdown are rebuilt in place (no page reload). Only works when the notebook is open inside the toolkit (this file is not loaded by the standalone page). */
  (function () {
    const NEED = ["getAllTemplates", "saveCustomTemplate", "deleteCustomTemplate", "resetTemplateToDefault", "exportTemplatesJson", "importTemplatesJson"];
    const NEW = "__new__";
    function refreshBar(win) {
      const doc = win.document, bar = doc.getElementById("tplbar"); if (!bar) return;
      try {
        const p = win.eval("curP()"); if (!p || typeof win.tplBar !== "function") throw new Error("no notebook patient");
        const keep = win.__tplCursor, box = doc.createElement("div"); box.innerHTML = win.tplBar(p) || ""; win.__tplCursor = keep;   // tplBar() output is escaped by the notebook
        let nb = box.firstElementChild;
        if (!nb) { nb = doc.createElement("div"); nb.className = "tplbar"; nb.id = "tplbar"; nb.innerHTML = '<span class="mut">Templates: none</span>'; }
        bar.replaceWith(nb);                                            // the observer below adds the Edit button to the new bar
      } catch (e) { try { win.renderMain(); } catch (e2) {} }
    }
    function openEditor(win) {
      const doc = win.document; if (doc.getElementById("tpl-editor")) return;
      if (NEED.some((n) => typeof win[n] !== "function")) { win.alert("The template editor needs js/diagnosis-templates.js, which did not load."); return; }
      const h = (tag, attrs, ...kids) => { const e = doc.createElement(tag); Object.keys(attrs || {}).forEach((k) => { if (k === "style") e.style.cssText = attrs[k]; else if (k === "text") e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }); kids.forEach((c) => c && e.appendChild(typeof c === "string" ? doc.createTextNode(c) : c)); return e; };
      const BTN = "border:1px solid #bfdfe4;border-radius:6px;background:#fff;color:#0b6bcb;font:inherit;padding:5px 10px;cursor:pointer", PRI = "border:1px solid #0b6bcb;border-radius:6px;background:#0b6bcb;color:#fff;font:inherit;padding:5px 12px;cursor:pointer";
      const INP = "width:100%;box-sizing:border-box;border:1px solid #cfd8e0;border-radius:6px;padding:6px 8px;font:inherit";
      const overlay = h("div", { id: "tpl-editor", style: "position:fixed;inset:0;z-index:2000;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:14px" });
      const dlg = h("div", { role: "dialog", "aria-modal": "true", "aria-label": "Edit templates", style: "background:#fff;color:#1f2933;border-radius:10px;box-shadow:0 12px 40px rgba(0,0,0,.3);width:min(940px,100%);max-height:92vh;display:flex;flex-direction:column;font:13px system-ui,sans-serif" });
      const closeBtn = h("button", { type: "button", style: BTN, text: "Close", "aria-label": "Close" });
      const head = h("div", { style: "display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid #e3e8ee" }, h("b", { text: "Edit templates", style: "font-size:15px;flex:1" }), closeBtn);
      const list = h("div", { style: "width:250px;flex:none;overflow:auto;border-right:1px solid #e3e8ee;padding:6px;display:flex;flex-direction:column;gap:3px" });
      const title = h("input", { type: "text", style: INP, "aria-label": "Title", maxlength: "120" }), kw = h("input", { type: "text", style: INP, "aria-label": "Keywords, comma separated", placeholder: "e.g. chf, heart failure, adhf" });
      const body = h("textarea", { style: INP + ";min-height:240px;resize:vertical;font-family:ui-monospace,Consolas,monospace;font-size:12.5px", "aria-label": "Body", placeholder: "- line one [__]\n- line two [__]" });
      const lab = (t, el, extra) => h("label", { style: "display:block;margin-bottom:8px" + (extra || "") }, h("div", { text: t, style: "font-weight:600;margin-bottom:3px" }), el);
      const status = h("div", { style: "min-height:18px;margin-top:4px;font-size:12.5px;color:#0b6bcb", role: "status", "aria-live": "polite" });
      const form = h("div", { style: "flex:1;min-width:0;overflow:auto;padding:12px 14px" }, lab("Title", title), lab("Keywords (comma-separated; matched as whole words)", kw), lab("Body (one bullet per line; [__] marks a blank to fill)", body), status);
      const newBtn = h("button", { type: "button", style: BTN, text: "+ New Template" }), saveBtn = h("button", { type: "button", style: PRI, text: "Save" }), resetBtn = h("button", { type: "button", style: BTN, text: "Reset to Default" });
      const expBtn = h("button", { type: "button", style: BTN, text: "Export JSON" }), impBtn = h("button", { type: "button", style: BTN, text: "Import JSON" });
      const impText = h("textarea", { style: INP + ";min-height:90px;font-family:ui-monospace,Consolas,monospace;font-size:12px", "aria-label": "Template JSON to import", placeholder: "Paste exported JSON here, or choose a file" });
      const impFile = h("input", { type: "file", accept: ".json,application/json" }), impGo = h("button", { type: "button", style: PRI, text: "Import" }), impCancel = h("button", { type: "button", style: BTN, text: "Cancel" });
      const impPanel = h("div", { style: "display:none;padding:8px 14px;border-top:1px solid #e3e8ee;background:#f7f9fb" }, impText, h("div", { style: "display:flex;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap" }, impFile, impGo, impCancel));
      const foot = h("div", { style: "display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 14px;border-top:1px solid #e3e8ee" }, newBtn, saveBtn, resetBtn, h("span", { style: "flex:1" }), expBtn, impBtn);
      dlg.append(head, h("div", { style: "display:flex;min-height:0;flex:1" }, list, form), impPanel, foot); overlay.appendChild(dlg); doc.body.appendChild(overlay);

      let sel = null, snap = { t: "", k: "", b: "" }, arm = "", armT = 0;
      const say = (m, bad) => { status.textContent = m || ""; status.style.color = bad ? "#b00020" : "#0b6bcb"; };
      const cur = () => (sel && sel !== NEW ? win.getAllTemplates().find((x) => x.id === sel) || null : null);
      const dirty = () => title.value !== snap.t || kw.value !== snap.k || body.value !== snap.b;
      const armed = (k) => { if (arm === k) { arm = ""; return true; } arm = k; clearTimeout(armT); armT = win.setTimeout(() => { arm = ""; syncButtons(); }, 4000); return false; };
      function syncButtons() {
        const t = cur(); resetBtn.disabled = sel === NEW || !t; resetBtn.style.opacity = resetBtn.disabled ? ".5" : "1";
        resetBtn.textContent = arm === "reset" ? "Click again to confirm" : t && t.source === "custom" ? "Delete template" : "Reset to Default";
        resetBtn.title = t && t.source === "custom" ? "Delete this custom template" : "Put the built-in version back";
      }
      function load(t) { sel = t ? t.id : NEW; title.value = t ? t.title : ""; kw.value = t ? t.keywords.join(", ") : ""; body.value = t ? t.body : "- ";
        snap = { t: title.value, k: kw.value, b: body.value }; arm = ""; syncButtons(); renderList(); }
      function renderList() {
        list.textContent = ""; const all = win.getAllTemplates();
        all.forEach((t) => { const b = h("button", { type: "button", style: "text-align:left;border:0;border-radius:6px;padding:6px 8px;font:inherit;cursor:pointer;background:" + (t.id === sel ? "#e3effb" : "transparent") + ";color:#1f2933;font-weight:" + (t.id === sel ? "600" : "400") }, h("span", { text: t.title }),
          t.source === "default" ? null : h("span", { text: t.source === "custom" ? "  (custom)" : "  (edited)", style: "color:#6b7785;font-size:11px;font-weight:400" })); b.addEventListener("click", () => choose(t.id)); list.appendChild(b); });
        if (sel === NEW) list.appendChild(h("div", { text: "New template (not saved yet)", style: "padding:6px 8px;color:#6b7785;font-style:italic" }));
        if (!all.length && sel !== NEW) list.appendChild(h("div", { text: "No templates. Use + New Template or Import JSON.", style: "padding:6px 8px;color:#6b7785" }));
      }
      function choose(id) { if (id === sel) return; if (dirty() && !armed("switch")) { say("Unsaved changes. Click again to discard them.", true); return; } say(""); load(win.getAllTemplates().find((x) => x.id === id)); }
      newBtn.addEventListener("click", () => { if (dirty() && !armed("new")) { say("Unsaved changes. Click again to discard them.", true); return; } say(""); load(null); title.focus(); });
      saveBtn.addEventListener("click", () => {
        const c = cur(), r = win.saveCustomTemplate({ id: c ? c.id : undefined, title: title.value, keywords: kw.value, category: c ? c.category : "Custom", body: body.value });
        if (!r.ok) { say(r.error, true); return; }
        load(r.template); refreshBar(win); say("Saved." + (r.persisted === false ? " " + r.warning : ""), r.persisted === false);
      });
      resetBtn.addEventListener("click", () => {
        const c = cur(); if (!c) return; const isCustom = c.source === "custom";
        if ((isCustom || c.source === "override" || dirty()) && !armed("reset")) { syncButtons(); say(isCustom ? "Click again to delete this template." : "Click again to discard your edits and restore the built-in version.", true); return; }
        if (isCustom) { win.deleteCustomTemplate(c.id); const rest = win.getAllTemplates(); load(rest[0] || null); say("Deleted."); }
        else { win.resetTemplateToDefault(c.id); load(win.getAllTemplates().find((x) => x.id === c.id)); say("Restored the built-in version."); }
        refreshBar(win);
      });
      expBtn.addEventListener("click", () => {
        const json = win.exportTemplatesJson(), n = JSON.parse(json).records.length;
        try { const url = win.URL.createObjectURL(new win.Blob([json], { type: "application/json" })), a = h("a", { href: url, download: "diagnosis-templates.json" }); doc.body.appendChild(a); a.click(); a.remove(); win.setTimeout(() => win.URL.revokeObjectURL(url), 1500); } catch (e) {}
        try { win.navigator.clipboard.writeText(json).catch(() => {}); } catch (e) {}
        say(n ? "Exported " + n + " template change" + (n > 1 ? "s" : "") + " (downloaded and copied)." : "No custom changes yet: exported an empty file (downloaded and copied).");
      });
      impBtn.addEventListener("click", () => { impPanel.style.display = impPanel.style.display === "none" ? "block" : "none"; if (impPanel.style.display === "block") impText.focus(); });
      impCancel.addEventListener("click", () => { impPanel.style.display = "none"; impText.value = ""; });
      impFile.addEventListener("change", () => { const f = impFile.files && impFile.files[0]; if (!f) return; const fr = new win.FileReader(); fr.onload = () => { impText.value = String(fr.result || ""); }; fr.readAsText(f); });
      impGo.addEventListener("click", () => {
        if (!impText.value.trim()) { say("Paste the JSON or choose a file first.", true); return; }
        const r = win.importTemplatesJson(impText.value);
        if (!r.ok) { say(r.error || "Import failed.", true); return; }
        const sk = r.skipped.length ? " Skipped " + r.skipped.length + ": " + r.skipped.slice(0, 3).map((s) => (s.id || "?") + " (" + s.error + ")").join("; ") + (r.skipped.length > 3 ? "…" : "") : "";
        impText.value = ""; impFile.value = ""; impPanel.style.display = "none";
        const keep = cur(); load(keep || win.getAllTemplates()[0] || null); refreshBar(win);
        say("Imported " + r.imported + " template" + (r.imported === 1 ? "" : "s") + "." + sk + (r.persisted === false ? " " + r.warning : ""), !!sk || r.persisted === false);
      });
      const close = () => { doc.removeEventListener("keydown", onKey, true); overlay.remove(); };
      const tryClose = () => { if (dirty() && !armed("close")) { say("Unsaved changes. Click Close again to discard them.", true); return; } close(); };
      const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); tryClose(); } };
      closeBtn.addEventListener("click", tryClose); overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) tryClose(); }); doc.addEventListener("keydown", onKey, true);
      load(win.getAllTemplates()[0] || null); title.focus();
    }
    /* put the button on the notebook's Templates bar; the bar is rebuilt on every render, so watch for it */
    function install(win) {
      const doc = win.document; if (!doc || !doc.body || win.__tplEditorOn || !/\/tools\/round\//.test(win.location.pathname)) return; win.__tplEditorOn = true;
      let raf = 0;
      const ensure = () => { raf = 0; const bar = doc.getElementById("tplbar"); if (!bar || bar.querySelector(".tpl-edit-btn")) return;
        const b = doc.createElement("button"); b.type = "button"; b.className = "tpl-edit-btn"; b.textContent = "✎ Edit templates"; b.title = "Edit, add, reset, export or import the diagnosis templates";
        b.style.cssText = "border:1px solid #bfdfe4;border-radius:14px;background:transparent;color:#0b6bcb;font-size:12px;padding:3px 9px;cursor:pointer";
        b.addEventListener("click", () => openEditor(win)); bar.appendChild(b); };
      new win.MutationObserver(() => { if (!raf) raf = win.requestAnimationFrame(ensure); }).observe(doc.body, { childList: true, subtree: true });
      ensure();
    }
    function watch() {
      const fr = document.getElementById("frames"); if (!fr) return;
      const hook = () => { const f = fr.querySelector('iframe[data-k="round"]'); if (!f || f.__tplEd) return; f.__tplEd = 1;
        const go = () => { try { install(f.contentWindow); } catch (e) {} }; f.addEventListener("load", go); go(); };
      new MutationObserver(hook).observe(fr, { childList: true, subtree: true }); hook();
    }
    try { watch(); } catch (e) {}
  })();
})();
