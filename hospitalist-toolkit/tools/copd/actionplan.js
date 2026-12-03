/* COPD Flare-Up Action Plan (Green / Yellow / Red zones, modelled on the BC Guidelines and Canadian Thoracic Society plans).
   Classic script, no DOM: window.CopdPlan + module.exports. defaults() builds the editable fields, text() the concise plain-text version,
   line() the one-line discharge item, html() a single-page patient handout for printing. Doses are the defaults requested by the user; unverified decision support. */
(function (root) {
  const PROVIDER = "Dr. Wayne A. Dong, VGH Hospitalist Service — 250-819-0168";
  const PRED = ["Prednisone 40 mg PO once daily x 5 days", "Prednisone 50 mg (1 x 50 mg tablet) PO once daily x 5 days", "Prednisone 40 mg (5 mg x 8 tablets) PO once daily x 5 days"];
  const ABX = ["Doxycycline 100 mg PO BID x 5 days", "Amoxicillin-Clavulanate 875/125 mg PO BID x 5 days", "Azithromycin 500 mg PO Day 1 then 250 mg PO daily x 4 days"];
  const RELIEVER = "Salbutamol 100 mcg — 2 to 4 puffs q4h PRN via AeroChamber";
  const GREEN = ["Usual breathing, cough and sputum", "Usual appetite and sleep", "Able to do your usual daily activities"];
  const YELLOW = ["More short of breath than usual", "Coughing or wheezing more than usual", "More, thicker or discoloured sputum (green, yellow or rust)"];
  const RED = ["Severe shortness of breath at rest", "Cannot speak full sentences", "Confusion, agitation or extreme drowsiness (a sign of CO2 build-up)", "Sudden chest pain", "Fever or chills", "Coughing up blood"];
  const FOLLOW = "Call your family doctor / NP or clinic within 48 hours of starting flare-up medicines. If you are not improving after 48 hours, go to urgent care.";
  const LINES = "HealthLink BC 811 (24/7)  |  BC Lung toll-free helpline 1-800-665-5864";
  const LINKS = [
    { label: "BC Guidelines COPD Flare-Up Action Plan (PDF)", url: "https://www2.gov.bc.ca/assets/gov/health/practitioner-pro/bc-guidelines/copd_flare-up_action_plan.pdf" },
    { label: "Canadian Thoracic Society Fillable COPD Action Plan (PDF)", url: "https://cts-sct.ca/wp-content/uploads/2018/03/4915_THOR_COPDActionPlanUpdate_Editable_Eng_v006.pdf" },
    { label: "Canadian Lung Association COPD Action Plan (PDF)", url: "https://www.lung.ca/wp-content/uploads/2026/05/COPD-self-management-action-plan.pdf" }];
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const nice = (iso) => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "-" + MON[+m[2] - 1] + "-" + m[1] : String(iso || ""); };
  const blank = (v) => (v && String(v).trim()) || "[__]";
  /* i: {name, today (YYYY-MM-DD), gp, regimen, homeO2 {qualifies}, o2flow} */
  function defaults(i) {
    i = i || {};
    return { name: i.name || "", date: nice(i.today), provider: PROVIDER, gp: i.gp || "", spo2: "SpO2 88–92%",
      o2flow: i.o2flow || (i.homeO2 && i.homeO2.qualifies ? "[__] L/min" : "Not prescribed"),
      maint: i.regimen || "", reliever: RELIEVER, pred: PRED[0], abx: ABX[0] };
  }
  function line(f) {
    return "COPD Flare-Up Action Plan given: Green = daily " + blank(f.maint) + "; Yellow (worse >= 48 h) = " + f.reliever + "; " + f.pred + "; if sputum increases AND turns green/yellow/rust: " + f.abx
      + "; contact GP/NP within 48 h of starting (urgent care if not improving); Red = 911 / nearest ED. Target " + f.spo2 + ".";
  }
  function text(f) {
    return ["COPD FLARE-UP ACTION PLAN", "Patient: " + blank(f.name) + "   Date: " + blank(f.date), "Provider: " + f.provider, "Family physician / NP: " + blank(f.gp),
      "Target oxygen saturation: " + f.spo2 + "   Home O2: " + blank(f.o2flow), "",
      "GREEN — well controlled: take " + blank(f.maint) + " daily" + (/\d/.test(f.o2flow || "") ? "; oxygen at " + f.o2flow : "") + "; avoid smoke / irritants; keep walking / pulmonary rehab.",
      "YELLOW — flare-up (worse for 48 h or more):", "  1. Reliever: " + f.reliever + "; pursed-lip breathing.",
      "  2. If breathing does not improve: " + f.pred + ".", "  3. If sputum increases AND turns green / yellow / rust: " + f.abx + ".", "  4. " + FOLLOW,
      "RED — call 911 / go to the nearest ED: " + RED.join("; ") + ".", LINES].join("\n");
  }
  const e = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const li = (a) => "<ul>" + a.map((t) => "<li>" + e(t) + "</li>").join("") + "</ul>";
  function html(f) {
    const log = [0, 1, 2, 3].map(() => "<tr><td></td><td></td><td></td><td></td></tr>").join("");
    return `<!doctype html><html><head><meta charset="utf-8"><title>COPD Flare-Up Action Plan</title><style>
@page{size:letter;margin:10mm}*{box-sizing:border-box}body{font:11.5px/1.35 Arial,Helvetica,sans-serif;color:#111;margin:0}h1{font-size:19px;margin:0 0 4px}
.hd{display:grid;grid-template-columns:1fr 1fr;gap:2px 14px;border:1px solid #999;padding:5px 8px;margin-bottom:6px}.z{border:2px solid;border-radius:6px;padding:5px 9px;margin:5px 0;break-inside:avoid}
.z h2{margin:0 0 2px;font-size:14px}.g{border-color:#2e8b3d;background:#e8f6ea}.y{border-color:#d9a400;background:#fff7d6}.r{border-color:#c62828;background:#fdeaea}ul{margin:2px 0 3px 17px;padding:0}li{margin:1px 0}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:12px}table{border-collapse:collapse;width:100%;margin-top:3px}th,td{border:1px solid #777;padding:3px 5px;height:19px;text-align:left;font-size:10.5px}th{background:#eee}
.ft{border-top:2px solid #333;margin-top:6px;padding-top:4px;font-weight:700;text-align:center;font-size:12.5px}.sm{font-size:10px;color:#444}</style></head><body>
<h1>My COPD Flare-Up Action Plan</h1>
<div class="hd"><div><b>Name:</b> ${e(blank(f.name))}</div><div><b>Date:</b> ${e(blank(f.date))}</div><div><b>Provider:</b> ${e(f.provider)}</div><div><b>Family doctor / NP:</b> ${e(blank(f.gp))}</div>
<div><b>My oxygen target:</b> ${e(f.spo2)}</div><div><b>Home oxygen:</b> ${e(blank(f.o2flow))}</div></div>
<div class="z g"><h2>GREEN ZONE &mdash; I feel my usual (every day)</h2><div class="cols"><div>${li(GREEN)}</div><div><b>Every day:</b>${li(["Take my daily inhaler(s): " + blank(f.maint), /\d/.test(f.o2flow || "") ? "Use oxygen at " + f.o2flow : "Oxygen: " + blank(f.o2flow), "Stay away from smoke and irritants", "Keep walking / pulmonary rehab exercises"])}</div></div></div>
<div class="z y"><h2>YELLOW ZONE &mdash; Flare-up: worse for 48 hours or more</h2><div class="cols"><div><b>I have:</b>${li(YELLOW)}</div>
<div><b>1. Reliever:</b> ${e(f.reliever)}. Use pursed-lip breathing.<br><b>2. Prednisone</b> (if breathing does not improve): <b>${e(f.pred)}</b><br><b>3. Antibiotic</b> (only if sputum increases AND turns green, yellow or rust): <b>${e(f.abx)}</b></div></div>
<div><b>4. ${e(FOLLOW)}</b></div></div>
<div class="z r"><h2>RED ZONE &mdash; DANGER: call 911 or go to the nearest Emergency now</h2>${li(RED)}</div>
<div class="ft">${e(LINES)}</div>
<b>Flare-up log</b><table><tr><th>Date</th><th>Prednisone taken?</th><th>Antibiotic taken?</th><th>ED / hospital visit?</th></tr>${log}</table>
<div class="sm">Reviewed with the patient. Doses must be confirmed by the prescriber.</div></body></html>`;
  }
  /* add or refresh the one-line plan in p.discharge.custom (src:'copdplan'); used by the notebook and by the tool when the notebook page is not loaded */
  function applyLine(p, one) { const d = (p.discharge = p.discharge || {}); d.custom = d.custom || []; const x = d.custom.find((y) => y && y.src === "copdplan"); if (x) x.text = one; else d.custom.push({ text: one, done: false, src: "copdplan" }); return true; }
  const api = { applyLine, PROVIDER, PRED, ABX, RELIEVER, LINKS, LINES, FOLLOW, defaults, line, text, html };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.CopdPlan = api;
})(typeof window !== "undefined" ? window : globalThis);
