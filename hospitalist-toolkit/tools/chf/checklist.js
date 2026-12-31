/* Heart failure order checklist with trial evidence (GDMT tab). Static list: ticks are not saved.
   "Copy ticked lines" copies the order text only, never the evidence. */
(function () {
  const PM = "https://pubmed.ncbi.nlm.nih.gov/";
  // [order line, evidence, PubMed ids]
  const SECTIONS = [
    ["Workup & baseline assessment", [
      ["Recent echocardiogram (confirm LVEF ≤40% for HFrEF)",
        "[Guideline/Consensus] CCS/CHFS HF Guidelines: establishes HFrEF (LVEF ≤40%), HFmrEF (41–49%) or HFpEF (≥50%), which directs evidence-based GDMT selection and device eligibility."],
      ["Baseline labs: BMP/chem panel (Na+, K+, Cr/eGFR), CBC, ferritin & TSAT, BNP/NT-proBNP",
        "[Guideline/Consensus] Guides safe initiation/titration of ARNI/ACEi/MRA/SGLT2i and screens for iron deficiency (common reversible contributor to exercise intolerance and hospitalizations)."],
      ["12-lead ECG (assess QRS duration/morphology, rhythm, HR)",
        "[Guideline/Consensus] Evaluates for atrial fibrillation, bradycardia/heart block (beta-blocker caution) and CRT eligibility (LVEF ≤35% despite GDMT, with LBBB and QRS ≥130–150 ms)."]
    ]],
    ["Core 4 pillars of GDMT (HFrEF, LVEF ≤40%)", [
      ["Sacubitril-valsartan (Entresto) 24/26 mg PO BID (or 49/51 mg BID if already on full-dose ACEi/ARB). Stop ACEi 36 h before. Contraindicated with a history of angioedema.",
        "PARADIGM-HF (NEJM 2014): vs enalapril in NYHA II–IV HFrEF (LVEF ≤40%), reduced CV death/HF hospitalization 20% (HR 0.80, NNT 21 at 27 mo), CV death 20% (NNT 32) and all-cause mortality 16% (HR 0.84, NNT 36). Monitor BP, K+ and Cr.", ["25176015"]],
      ["ACE inhibitor (e.g., ramipril 1.25–2.5 mg PO daily, target 10 mg daily) if ARNI not tolerated/available",
        "SOLVD-Treatment (NEJM 1991): enalapril vs placebo in symptomatic HFrEF (LVEF ≤35%) reduced all-cause mortality 16% (RR 0.84, NNT 22 at 41 mo) and death/HF hospitalization 26%. The trial used enalapril, so ramipril is extrapolated. Monitor K+ (<5.0 mmol/L), Cr and cough/angioedema.", ["2057034"]],
      ["Beta-blocker: bisoprolol 1.25 mg PO daily (target 10 mg), carvedilol 3.125 mg BID, or metoprolol succinate 12.5–25 mg daily",
        "CIBIS-II (Lancet 1999): bisoprolol in NYHA III–IV HFrEF (LVEF ≤35%) reduced all-cause mortality 34% (HR 0.66, NNT 18 at 1.3 yr). Start/uptitrate only when euvolemic and hemodynamically stable; avoid in cardiogenic shock, severe bradycardia or 2nd–3rd degree block.", ["10023943"]],
      ["Spironolactone 25 mg PO daily (or 12.5 mg daily if borderline eGFR/K+; alternative: eplerenone 25 mg daily)",
        "RALES (NEJM 1999): in NYHA III–IV HFrEF (LVEF ≤35%) on ACEi + loop diuretic, reduced all-cause mortality 30% (35% vs 46%, RR 0.70, NNT 9 at 24 mo) and HF hospitalization 35% (RR 0.65, NNT 12). Exclude/hold if K+ >5.0 mmol/L or Cr >221 μmol/L. Watch for gynecomastia (NNH 11; switch to eplerenone).", ["10471456"]],
      ["SGLT2 inhibitor: dapagliflozin 10 mg PO daily or empagliflozin 10 mg PO daily",
        "DAPA-HF (NEJM 2019): in NYHA II–IV HFrEF (LVEF ≤40%), dapagliflozin reduced worsening HF/CV death 26% (HR 0.74, NNT 21 at 18 mo). EMPEROR-Reduced (NEJM 2020): empagliflozin reduced CV death/HF hospitalization 25% (HR 0.75, NNT 19 at 16 mo). Benefit with or without diabetes. Check eGFR before starting; watch volume status and genital infections; hold on sick days (ketoacidosis risk); avoid in type 1 diabetes.", ["31535829", "32865377"]]
    ]]
  ];
  const box = document.getElementById("ocl");
  if (!box) return;
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const item = ([order, why, ids]) => `<li style="list-style:none;margin:6px 0"><label class="inl" style="align-items:flex-start"><input type="checkbox" class="ocl-x" data-order="${esc(order)}"> <span>${esc(order)}</span></label>` +
    `<details style="margin-left:26px"><summary class="muted" style="cursor:pointer" title="Evidence">[i]</summary><div class="muted">${esc(why)}${(ids || []).map((id) => ` <a href="${PM}${id}/" target="_blank" rel="noopener">PubMed ${id}</a>`).join("")}</div></details></li>`;
  box.innerHTML = SECTIONS.map(([title, items]) => `<details open><summary style="cursor:pointer;font-weight:700;margin:8px 0 4px">${esc(title)}</summary><ul style="margin:0;padding:0">${items.map(item).join("")}</ul></details>`).join("") +
    `<div class="row"><button type="button" id="ocl-copy" class="primary">Copy ticked lines</button><span id="ocl-msg" class="muted"></span></div>` +
    `<div class="muted">Not verified: doses, cautions, the Cr cut-off and the RALES hospitalization NNT. Ticks are not saved.</div>`;
  document.getElementById("ocl-copy").onclick = () => {
    const lines = Array.from(box.querySelectorAll(".ocl-x:checked")).map((x) => "- " + x.dataset.order), msg = document.getElementById("ocl-msg");
    if (!lines.length) { msg.textContent = "Tick at least one line first."; return; }
    const text = lines.join("\n"), done = () => { msg.textContent = `Copied ${lines.length} line${lines.length > 1 ? "s" : ""}.`; };
    const fallback = () => { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); const ok = document.execCommand("copy"); t.remove(); if (ok) done(); else msg.textContent = "Copy failed."; };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  };
})();
