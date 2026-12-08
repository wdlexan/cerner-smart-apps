/* Peripheral smear page. Reads the chart (FHIR) and the open Rounding-notebook patient (NB direct, rounding-notebook-v1); your ticks stay in this browser. UNVERIFIED draft. */
(function () {
  "use strict";
  const R = window.SmearRules, C = window.SmearChart, NB = window.NBBridge;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const LABROWS = [["hb", "Hb", "g/L"], ["mcv", "MCV", "fL"], ["rdw", "RDW", "%"], ["wbc", "WBC", "x10⁹/L"], ["plt", "Platelets", "x10⁹/L"], ["ldh", "LDH", "U/L"], ["hapto", "Haptoglobin", "g/L"],
    ["tbili", "Total bili", "µmol/L"], ["dbili", "Direct bili", "µmol/L"], ["retic", "Retic", ""], ["cr", "Creatinine", "µmol/L"], ["inr", "INR", ""]];
  const ADM = { hb: /\b(?:Hgb|Hb|hemoglobin)\s*[:=]?\s*(\d{1,3}(?:\.\d)?)/i, mcv: /\bMCV\s*[:=]?\s*(\d{2,3}(?:\.\d)?)/i, rdw: /\bRDW\s*[:=]?\s*(\d{1,2}(?:\.\d)?)/i, wbc: /\bWBC\s*[:=]?\s*(\d{1,3}(?:\.\d)?)/i,
    plt: /\b(?:Plt|platelets?)\s*[:=]?\s*(\d{1,3})\b/i, ldh: /\bLDH\s*[:=]?\s*(\d{2,4})/i, hapto: /\bhaptoglobin\s*[:=]?\s*(<?\d+(?:\.\d+)?)/i, tbili: /\b(?:total )?bili(?:rubin)?\s*[:=]?\s*(\d{1,3}(?:\.\d)?)/i,
    dbili: /\bdirect bili(?:rubin)?\s*[:=]?\s*(\d{1,3}(?:\.\d)?)/i, retic: /\bretic\w*\s*[:=]?\s*(\d{1,3}(?:\.\d+)?)/i, cr: /\b(?:Cr|creatinine)\s*[:=]?\s*(\d{1,4}(?:\.\d+)?)/i, inr: /\bINR\s*[:=]?\s*(\d(?:\.\d+)?)/i };
  const CANCER = /\b(?:cancer|carcinoma|malignan\w*|lymphoma|leuk[a]?emia|myeloma|metasta\w*|adenocarcinoma|sarcoma)\b/i, TX = /\b(?:transplant\w*|renal transplant|kidney transplant|liver transplant|stem cell transplant|bone marrow transplant)\b/i;
  const state = { v: null, fhirNote: "", nb: null, auto: {}, choice: {}, labs: {}, src: {}, res: null, key: "chart" };

  /* ---- the user's own ticks, remembered per patient ---- */
  const storeKey = () => "smear-sel-v1:" + state.key;
  function loadChoice() { try { state.choice = JSON.parse(localStorage.getItem(storeKey()) || "{}"); } catch (e) { state.choice = {}; } }
  function saveChoice() { try { localStorage.setItem(storeKey(), JSON.stringify(state.choice)); } catch (e) { /* storage off */ } }

  /* ---- gather text sources and lab values (FHIR first, then the notebook, then the admission note; typed values win) ---- */
  function sources(ctx) {
    const s = [];
    if (state.v) { state.v.texts.forEach((t) => s.push({ name: "lab comment (chart)", text: t.text })); if (state.v.probs.length) s.push({ name: "problem list (chart)", text: state.v.probs.join("\n") }); }
    if (ctx) {
      const lt = ctx.labs.map((l) => [l.name, l.value, l.comment, l.note, l.text, l.flag].filter(Boolean).join(" ")).join("\n");
      s.push({ name: "lab comment (notebook)", text: lt }); s.push({ name: "problem list", text: ctx.sec.probs }); s.push({ name: "admission note", text: ctx.sec.adm }); s.push({ name: "PMHx", text: ctx.sec.pmhx });
    }
    return s;
  }
  function labsFrom(ctx) {
    const out = {}, src = {}, v = state.v;
    R.LABS && Object.keys(R.LABS).forEach((k) => {
      if (v && v.labs[k] != null) { out[k] = v.labs[k]; src[k] = "chart"; }
      else if (ctx) {
        const r = NB.lab(ctx, R.LABS[k], ADM[k] || null);
        if (r) { let x = R.norm(k, r.v, r.unit); if (k === "hapto" && /^</.test(String((ADM.hapto.exec(ctx.sec.adm) || [])[1] || ""))) x = 0.05; out[k] = Math.round(x * 100) / 100; src[k] = r.src === "labs" ? "notebook" : "admission note"; if (k === "retic") out.reticPct = /%/.test(r.unit) || r.v < 15; }
      }
    });
    if (v && v.labs.reticPct != null && out.retic != null && src.retic === "chart") out.reticPct = v.labs.reticPct;
    LABROWS.forEach(([k]) => { const t = $("ov-" + k) && parseFloat($("ov-" + k).value); if (isFinite(t)) { out[k] = t; src[k] = "typed"; if (k === "retic" && out.reticPct == null) out.reticPct = t < 15; } });
    return { out, src };
  }

  /* ---- UI ---- */
  function build() {
    $("finds").innerHTML = R.GROUPS.map((g) => `<div class="grp">${esc(g.label)}</div><div class="finds">` + R.FINDINGS.filter((f) => f.group === g.id).map((f) =>
      `<label id="lb-${f.id}" class="${f.urgent ? "urg" : ""}"><input type="checkbox" id="sm-${f.id}"><span>${esc(f.label)}<span class="auto" id="au-${f.id}" hidden></span></span></label>`).join("") + "</div>").join("");
    $("overrides").innerHTML = '<span class="muted">Type a value to override:</span>' + LABROWS.map(([k, n, u]) => `<label class="inl">${esc(n)} <input type="number" step="any" id="ov-${k}" title="${esc(u)}"></label>`).join("");
    const PLAN = { heading: "Plan", key: "smear", plan: true, legacy: /^peripheral smear/i, rx: /smear|blood film|schistocyt|\bTMA\b|\bTTP\b|thrombotic microangiopathy/i, getBullets: () => (state.res ? R.bullets(state.res, state.labs) : []) };
    window.HTDnPlan = { smear: PLAN };   // js/daily-note-btn.js: the "+ Daily Note" button on the plan card uses the same Plan-section insert
    $("insertRow").appendChild(NB.button(Object.assign({ label: "Insert Smear Workup into Daily Note" }, PLAN)));
    document.addEventListener("change", (e) => {
      const t = e.target;
      if (t.id && t.id.indexOf("sm-") === 0) { const id = t.id.slice(3); state.choice[id] = t.checked ? "on" : "off"; saveChoice(); }
      if (t.matches("input")) refresh();
    });
    document.addEventListener("input", (e) => { const t = e.target; if (t.type === "number") { t.classList.toggle("typed", t.value !== ""); refresh(); } });
    window.addEventListener("focus", () => refresh(true)); window.addEventListener("storage", (e) => { if (!e.key || e.key === NB.KEY) refresh(true); });
  }
  const fmt = (k, x) => (x == null ? "—" : k === "retic" ? x + (state.labs.reticPct ? "%" : "") : String(Math.round(x * 100) / 100));
  function tileClass(k, x) {
    if (x == null) return ""; const b = { hb: x < 100 ? 2 : 0, plt: x < 50 ? 3 : x < 150 ? 2 : 0, wbc: x > 100 ? 3 : x > 11 || x < 4 ? 2 : 0, ldh: x > 250 ? 2 : 0, hapto: x < 0.3 ? 2 : 0, cr: x > 130 ? 2 : 0, inr: x > 1.5 ? 2 : 0, mcv: 0 }[k];
    return b === 3 ? "t3" : b === 2 ? "t2" : b === 0 ? "t0" : "";
  }

  function refresh(reload) {
    const tg = NB.current(); state.nb = tg; state.key = tg ? "nb-" + tg.id : "chart";
    const ctx = tg ? NB.contextOf(tg.p) : null;
    if (reload) loadChoice();
    state.auto = R.detect(sources(ctx));
    const L = labsFrom(ctx); state.labs = L.out; state.src = L.src;
    /* PLASMIC context flags, ticked once from text unless the user changed them */
    const txt = sources(ctx).filter((s) => /problem|PMHx/.test(s.name)).map((s) => s.text).join("\n");
    if (!$("fCancer").dataset.touched) $("fCancer").checked = new RegExp(CANCER.source, "i").test(txt) && !R.negated(txt, txt.search(CANCER), txt.search(CANCER) + 1);
    if (!$("fTx").dataset.touched) $("fTx").checked = new RegExp(TX.source, "i").test(txt) && !R.negated(txt, txt.search(TX), txt.search(TX) + 1);
    const sel = {};
    R.FINDINGS.forEach((f) => {
      const a = state.auto[f.id], ch = state.choice[f.id], on = ch === "on" || (ch !== "off" && !!a);
      sel[f.id] = on; const cb = $("sm-" + f.id); cb.checked = on; $("lb-" + f.id).classList.toggle("on", on);
      const tag = $("au-" + f.id); tag.hidden = !a; if (a) { tag.textContent = "auto: " + a.src; tag.title = "…" + a.text + "…"; }
    });
    state.sel = sel;
    state.res = R.analyse(sel, state.labs, { cancer: $("fCancer").checked, transplant: $("fTx").checked });
    draw(ctx);
  }

  function draw(ctx) {
    const res = state.res, L = state.labs, nsel = Object.keys(state.sel).filter((k) => state.sel[k]).length;
    $("tiles").innerHTML = LABROWS.map(([k, n, u]) => `<div class="tile ${tileClass(k, L[k])}"><div class="k">${esc(n)}</div><div class="big">${esc(fmt(k, L[k]))}</div><div class="s">${esc(L[k] != null ? (state.src[k] || "") + (u && k !== "retic" ? " · " + u : "") : "not found")}</div></div>`).join("");
    const ib = res.derived.ibili; $("valsum").textContent = ib != null ? "indirect bilirubin " + Math.round(ib) : "";
    $("srcline").innerHTML = (state.nb ? "<span>NB direct: " + esc(state.nb.p.name || "notebook patient") + "</span>" : "<span>NB direct: no notebook patient open</span>") + " · <span>" + esc(state.fhirNote || "FHIR sync: not connected") + "</span>";
    $("finsum").textContent = nsel ? nsel + " ticked" : "none ticked";
    $("alerts").innerHTML = res.alerts.map((a) => `<div class="alert ${a.level}"><b class="${a.level === "urgent" ? "t" : ""}">${a.level === "urgent" ? "URGENT: " : a.level === "action" ? "Do: " : "Note: "}${esc(a.title)}</b>${esc(a.text)}</div>`).join("");
    $("pills").innerHTML = res.links.map((l) => `<button type="button" class="pill" data-tool="${esc(l.tool)}">${esc(l.label)} ›</button>`).join("");
    $("pillnote").textContent = res.links.length ? "" : "Tick findings to see links to the Asplenia, G6PD and Red cell transfusion tabs.";
    $("ddx").innerHTML = res.ddx.length ? "<table><tr><th></th><th>Possible cause</th><th>Why</th></tr>" + res.ddx.map((d, i) => `<tr><td class="rank">${i + 1}</td><td><b>${esc(d.title)}</b></td><td>${esc(d.why)}</td></tr>`).join("") + "</table>" : '<span class="muted">Tick findings above (or paste a note with smear terms into the notebook) to see a differential.</span>';
    const p = res.plasmic || R.plasmic(L, { cancer: $("fCancer").checked, transplant: $("fTx").checked });
    $("plsum").textContent = state.sel.schisto && L.plt != null && L.plt < 150 ? p.score + " / 7, " + p.tier : "applies when schistocytes + platelets < 150";
    $("plasmic").innerHTML = "<table><tr><th>Item</th><th>Point</th></tr>" + p.items.map((i) => `<tr><td>${esc(i.name)}</td><td>${i.known ? i.pts : '<span class="muted">missing</span>'}</td></tr>`).join("") + `</table><div class="muted" style="margin-top:6px">Score ${p.score} / 7: 0 to 4 low, 5 intermediate, 6 to 7 high probability of severe ADAMTS13 deficiency. Only meaningful when microangiopathic hemolysis with thrombocytopenia is already suspected. Missing items count 0.</div>`;
    $("work").innerHTML = res.work.length ? "<ul>" + res.work.map((w) => `<li>${esc(w)}</li>`).join("") + "</ul>" : '<span class="muted">Nothing yet.</span>';
    const b = R.bullets(res, L); $("plan").textContent = b.length ? b.map((x) => "- " + x).join("\n") : "Tick a finding to build plan lines.";
    $("pstatus").textContent = state.nb ? "Notebook patient: " + (state.nb.p.name || "") : "Open from the Rounding notebook to read the note, or tick findings by hand.";
  }

  document.addEventListener("click", (e) => {
    const k = e.target.closest && e.target.closest("[data-tool]"); if (!k) return;
    try { if (window.parent !== window && typeof window.parent.show === "function") { window.parent.show(k.dataset.tool); return; } } catch (err) { /* cross-origin */ }
    window.open("../" + k.dataset.tool + "/index.html", "_blank");
  });
  ["fCancer", "fTx"].forEach((id) => $(id).addEventListener("change", (e) => { e.target.dataset.touched = "1"; }));

  async function fromChart() {
    if (typeof FHIR === "undefined" || !(location.search.includes("code=") || location.search.includes("complete=") || sessionStorage.getItem("SMART_KEY"))) return;
    state.fhirNote = "FHIR sync: reading…"; draw();
    try {
      const client = await FHIR.oauth2.ready(), { raw, errors } = await C.gather(client);
      state.v = C.parse(raw); state.fhirNote = "FHIR sync: chart read (read-only)";
      $("errs").textContent = errors.length ? "Could not read: " + errors.join("; ") : "";
    } catch (e) { state.fhirNote = "FHIR sync: not available (" + (e && e.message ? e.message : e) + ")"; }
    refresh();
  }
  build(); loadChoice();
  const pre = new URLSearchParams(location.search).get("finding"); if (pre && R.BY[pre]) { state.choice[pre] = "on"; saveChoice(); }   // opened from a notebook pill
  refresh(); fromChart();
  window.__smear = { refresh, state };
})();
