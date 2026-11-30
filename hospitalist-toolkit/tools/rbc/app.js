/* Red cell transfusion page. Read-only from the chart; your entries stay in this page. UNVERIFIED draft. */
const R = window.RbcRules, C = window.RbcChart, DAY = C.DAY;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ul = (a) => "<ul>" + a.filter(Boolean).map((t) => "<li>" + t + "</li>").join("") + "</ul>";
const num = (id) => { const v = parseFloat($(id).value); return isFinite(v) ? v : null; };
const ck = (id) => $(id).checked;
const fmtD = (t) => new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const state = { f: null, x: null };
const alertBox = (lvl, t) => `<div class="alert ${lvl}"><b>${lvl === "urgent" ? "Now" : lvl === "action" ? "Do" : "Note"}</b>${t}</div>`;

/* situation and symptom tick boxes */
$("sitbox").innerHTML = R.ORDER.map((k) => `<label class="inl"><input type="checkbox" id="sit-${k}"> ${esc(R.SIT[k].label)}${R.SIT[k].thr != null ? `<span class="thr">&lt; ${R.SIT[k].thr}</span>` : '<span class="thr">Hb not the trigger</span>'}</label>`).join("");
$("symbox").innerHTML = '<div class="muted" style="width:100%">Symptoms or signs of poor oxygen delivery (one unit is reasonable even above the threshold):</div>' +
  Object.entries(R.SYMPTOMS).map(([k, t]) => `<label class="inl"><input type="checkbox" id="sym-${k}"> ${esc(t)}</label>`).join("");
try { const g = localStorage.getItem("rbc-general"); if (g) $("general").value = g; } catch (e) { /* storage off */ }
$("general").addEventListener("change", () => { try { localStorage.setItem("rbc-general", $("general").value); } catch (e) { /* storage off */ } });

function facts() {
  const f = state.f, now = Date.now();
  const L = (id, days) => (f ? C.latest(f.l[id], days * DAY, now) : null);
  const lab = {}; ["ferritin", "tsat", "mcv", "retic", "b12", "folate", "ldh", "hapto", "cr", "egfr", "trop", "plt", "inr", "lactate", "bili"].forEach((k) => { const v = L(k, /ferritin|tsat|b12|folate/.test(k) ? 90 : 7); lab[k] = v ? v.v : null; });
  if (lab.egfr == null && f && lab.cr) lab.egfr = C.ckdepi(f.age, f.sex, lab.cr);
  const tr = R.trend(f ? f.l.hb : null, now);
  const hbChart = tr.last && now - tr.last.t < 3 * DAY ? tr.last.v : null;
  const hb = num("hb") != null ? num("hb") : hbChart;
  const sel = {}; R.ORDER.forEach((k) => (sel[k] = ck("sit-" + k)));
  const sym = {}; Object.keys(R.SYMPTOMS).forEach((k) => (sym[k] = ck("sym-" + k)));
  const tacoList = f ? R.taco({ age: f.age, hf: !!f.prob.hf, egfr: lab.egfr, ckd: !!f.prob.ckd, o2: f.cls.o2.length > 0 || !!(C.latest(f.v.flow, DAY, now)) }) : [];
  const irr = f ? R.irradiate(f.allMeds, f.probText) : "";
  const userGeneral = +$("general").value;
  const d = R.decide({ hb, sel, sym, userGeneral, bleedingNow: ck("bleedingNow"), drop24: num("hb") != null ? null : tr.drop24,
    tacoRisk: ck("tacoTick") ? (tacoList.length ? tacoList.join(", ") : "ticked") : "", irradiate: ck("irrTick") ? (irr || "ticked") : "" });
  const hr = f ? C.latest(f.v.hr, DAY, now) : null, sbp = f ? C.latest(f.v.sbp, DAY, now) : null;
  return { f, now, lab, tr, hb, hbChart, sel, sym, d, tacoList, irr, userGeneral, hr, sbp };
}

/* ---------- static text ---------- */
const ALT = [
  ["Iron deficiency (ferritin < 30, or < 100 with TSAT < 20% when inflamed)", ["Oral iron once daily or every other day (better absorbed, fewer GI effects) if there is time (Hb rises over 2-4 weeks).", "IV iron when oral won't work or time is short: before surgery, malabsorption, CKD, heart failure (HFrEF with iron deficiency), ongoing losses, IBD. Iron sucrose or ferric derisomaltose (Monoferric): dose and product per pharmacy.", "Look for the source: GI blood loss (endoscopy if no other cause), menstrual, celiac."]],
  ["B12 or folate deficiency", ["B12 1000 mcg IM / subcut daily for a week (or high-dose oral) if neuro signs or malabsorption; folic acid 1-5 mg daily.", "Check B12 before giving folate alone."]],
  ["CKD (eGFR < 30)", ["Replete iron first; ESA (darbepoetin / epoetin) via nephrology. ESAs raise thrombotic and stroke risk at higher Hb targets."]],
  ["Bleeding", ["Stop or reverse the cause: hold anticoagulants and antiplatelets when safe, reversal agents, PPI, endoscopy / IR.", "Tranexamic acid for trauma or postpartum hemorrhage; not routinely for GI bleeding (HALT-IT)."]],
  ["Blood conservation", ["Fewer and smaller blood draws (pediatric tubes, stop daily routine labs): phlebotomy alone lowers Hb in long stays.", "Cell salvage and tranexamic acid in surgery."]],
  ["Declines blood (Jehovah's Witness)", ["Ask which products and procedures they accept (albumin, cell salvage, factor concentrates); document an advance directive.", "IV iron, B12/folate, ESA early; minimize draws; hematology and transfusion medicine early."]]];
const SAFE = [
  ["One unit at a time", ["In stable, non-bleeding patients: one unit, then reassess the patient and Hb before a second (Choosing Wisely Canada).", "Each unit raises Hb about 10 g/L in an average adult who is not bleeding.", "Hb can be rechecked from about 15 minutes after the unit ends; equilibrium is reached by about 24 h."]],
  ["Rate", ["Usually over 2-4 h; must finish within 4 h of leaving the blood bank fridge.", "Over 65, heart or kidney impairment (TACO risk): run slower and consider IV furosemide before or between units (Island Health)."]],
  ["Paperwork", ["Informed consent (risks, benefits, alternatives) documented.", "Group and screen current; ask the blood bank how long the sample is valid (often 72 h if transfused or pregnant in the last 3 months).", "Two-person bedside check; vitals before, at 15 minutes, and at the end."]],
  ["Special products", ["Irradiated: purine analogues (fludarabine, cladribine, clofarabine, pentostatin, nelarabine), bendamustine, alemtuzumab, ATG, Hodgkin lymphoma, stem cell transplant, CAR-T, congenital T-cell immunodeficiency. Prevents transfusion-associated GVHD.", "All Canadian red cells are leukoreduced: CMV-safe for most patients.", "Phenotype-matched (extended-matched): sickle cell disease, thalassemia, known red cell antibodies.", "Washed: severe recurrent allergic reactions; IgA deficiency with anti-IgA antibodies (or IgA-deficient donor)."]],
  ["After many units", ["Iron overload after about 20 units (chronic transfusion): ferritin, chelation via hematology.", "New red cell antibodies can make future crossmatch slow: tell the patient and the blood bank."]]];
const REACT = [
  ["Stop the transfusion and call the blood bank for", ["Fever ≥ 38 °C and ≥ 1 °C rise, rigors, hypotension, back or chest pain, dark urine, wheeze, stridor, hypoxia, new crackles."]],
  ["TACO (transfusion-associated circulatory overload)", ["The most common serious reaction: dyspnea, high BP, raised JVP, crackles, BNP up, within 12 h. Stop or slow, sit up, furosemide, O2."]],
  ["TRALI", ["Hypoxia and bilateral infiltrates within 6 h, often with fever and low BP; diuretics don't help. Stop, supportive care (often ICU), report to the blood bank."]],
  ["Acute hemolytic (ABO)", ["Fever, pain, hypotension, red urine, DIC, often in the first 15 minutes. Stop, recheck identity, DAT, hemolysis labs, fluids, report."]],
  ["Febrile non-hemolytic and allergic", ["Fever alone or hives only: pause, acetaminophen or antihistamine; may resume if mild and nothing else. Anaphylaxis: stop, epinephrine."]],
  ["Delayed hemolytic (days 3-14)", ["Falling Hb, jaundice, positive DAT after a recent transfusion: new antibody. Tell the blood bank."]]];
const TRIALS = [
  ["TRICC 1999 (ICU)", "70 vs 100 g/L: restrictive at least as good; lower mortality in younger, less sick patients."],
  ["FOCUS 2011 (hip fracture, CVD or risk factors)", "80 g/L or symptoms vs 100: no difference in death or walking at 60 days."],
  ["Villanueva 2013 (upper GI bleed)", "70 vs 90 g/L: restrictive had lower mortality and rebleeding (especially Child-Pugh A/B cirrhosis)."],
  ["TRISS 2014 (septic shock)", "70 vs 90 g/L: same 90-day mortality, half the blood."],
  ["TRICS-III 2017 (cardiac surgery)", "75 vs 95 g/L: restrictive non-inferior."],
  ["MINT 2023 (acute MI, Hb < 100)", "Liberal (< 100) vs restrictive (70-80): death or MI 14.5% vs 16.9%, not significant; deaths 8.3% vs 9.9%. Led to AABB 2025 (liberal, conditional) and ACC/AHA 2025 (class 2b)."],
  ["HEMOTION 2024 (TBI)", "100 vs 70 g/L: unfavourable neuro outcome 68.4% vs 73.5%, not significant."],
  ["TRAIN 2024 (TBI, SAH, ICH)", "90 vs 70 g/L: fewer unfavourable neuro outcomes with liberal; open-label."],
  ["AABB 2023", "45 RCTs, 20,599 adults: restrictive (70-80) vs liberal (90-100) — no difference in 30-day mortality or harm, much less blood."]];

/* ---------- draw ---------- */
function drawTrend(x) {
  const a = x.f && x.f.l.hb ? x.f.l.hb.filter((p) => x.now - p.t < 14 * DAY) : [];
  if (!a.length) { $("trend").innerHTML = '<p class="muted">No hemoglobin in the chart in the last 14 days.</p>'; $("trendsum").textContent = ""; return; }
  const W = 640, H = 170, pl = 38, pr = 10, pt = 10, pb = 22, thr = x.d.th.thr;
  const vs = a.map((p) => p.v).concat(thr != null ? [thr] : []), lo = Math.min(...vs) - 8, hi = Math.max(...vs) + 8;
  const t0 = a[0].t, t1 = Math.max(a[a.length - 1].t, t0 + 36e5);
  const X = (t) => pl + ((t - t0) / (t1 - t0)) * (W - pl - pr), Y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  let s = `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="Hemoglobin trend">`;
  [lo, hi].forEach((v) => (s += `<text x="2" y="${Y(v) + 4}">${Math.round(v)}</text>`));
  if (thr != null) s += `<line x1="${pl}" x2="${W - pr}" y1="${Y(thr)}" y2="${Y(thr)}" stroke="#d0342c" stroke-dasharray="5 4"/><text x="${W - pr - 90}" y="${Y(thr) - 4}" style="fill:#d0342c">threshold ${thr}</text>`;
  s += `<polyline fill="none" stroke="var(--accent)" stroke-width="2" points="${a.map((p) => X(p.t) + "," + Y(p.v)).join(" ")}"/>`;
  a.forEach((p) => (s += `<circle cx="${X(p.t)}" cy="${Y(p.v)}" r="3.5" fill="var(--accent)"><title>${p.v} g/L ${fmtD(p.t)}</title></circle><text x="${X(p.t) - 8}" y="${Y(p.v) - 7}">${p.v}</text>`));
  s += `<text x="${pl}" y="${H - 4}">${esc(fmtD(t0))}</text><text x="${W - pr - 90}" y="${H - 4}">${esc(fmtD(a[a.length - 1].t))}</text></svg>`;
  const rows = a.slice().reverse().slice(0, 8).map((p) => `<tr><td>${esc(fmtD(p.t))}</td><td class="num${thr != null && p.v < thr ? " hi" : ""}">${p.v} g/L</td></tr>`).join("");
  $("trend").innerHTML = s + `<table style="max-width:360px"><tr><th>When</th><th class="num">Hb</th></tr>${rows}</table>`;
  $("trendsum").textContent = x.tr.drop24 != null ? (x.tr.drop24 > 0 ? "down " + x.tr.drop24 + " g/L in 24 h" : "stable over 24 h") : "";
}

function draw() {
  const x = facts(); state.x = x;
  const f = x.f, d = x.d;
  $("hbinfo").textContent = x.tr.last ? `chart: ${x.tr.last.v} g/L at ${fmtD(x.tr.last.t)}${x.hbChart == null ? " (older than 3 days: enter today's)" : ""}${x.tr.drop24 ? ", " + (x.tr.drop24 > 0 ? "down " : "up ") + Math.abs(x.tr.drop24) + " in 24 h" : ""}` : "no Hb in the chart: type one";
  $("ptsum").textContent = f ? [f.age != null ? f.age + " y" : "", f.sex].filter(Boolean).join(" ") : "";
  /* tiles */
  const lvlTile = { give: "t3", urgent: "t3", consider: "t2", watch: "t1", not: "t0", info: "" }[d.level];
  const tiles = [
    ["Hb", x.hb != null ? x.hb + " g/L" : "—", x.tr.drop24 > 0 ? "down " + x.tr.drop24 + " in 24 h" : "", x.hb != null && d.th.thr != null && x.hb < d.th.thr ? "t3" : ""],
    ["Threshold", d.th.thr != null ? "< " + d.th.thr + " g/L" : "—", R.SIT[d.th.key] ? R.SIT[d.th.key].label : "", "t1"],
    ["Decision", { give: "Transfuse 1 unit", urgent: "Bleeding: act now", consider: "1 unit reasonable", watch: "Recheck", not: "Don't transfuse", info: "—" }[d.level], "", lvlTile],
    ["Iron", x.lab.ferritin != null ? "ferritin " + x.lab.ferritin : "not checked", x.lab.tsat != null ? "TSAT " + x.lab.tsat + "%" : "", x.lab.ferritin != null && x.lab.ferritin < 30 ? "t2" : ""]];
  $("tiles").innerHTML = tiles.map(([k, big, s, c]) => `<div class="tile ${c}"><div class="k">${esc(k)}</div><div class="big">${esc(big)}</div><div class="s">${esc(s)}</div></div>`).join("");
  /* alerts */
  const al = [];
  if (x.tr.drop24 != null && x.tr.drop24 >= 20) al.push(alertBox("urgent", `Hb fell ${x.tr.drop24} g/L in 24 h: look for bleeding or hemolysis.`));
  if (ck("jw") || (f && f.prob.jw)) al.push(alertBox("urgent", "Declines blood: confirm what they accept and document; see Alternatives."));
  if (x.irr) al.push(alertBox(ck("irrTick") ? "action" : "urgent", "Irradiated red cells needed: " + esc(x.irr) + "."));
  if (f && (f.cls.anticoag.length || f.cls.antiplatelet.length) && (x.tr.drop24 >= 10 || ck("bleedingNow"))) al.push(alertBox("action", "Falling Hb on " + esc(f.cls.anticoag.concat(f.cls.antiplatelet).map((m) => m.split(" ")[0]).join(", ")) + ": review holding or reversing."));
  if (x.tacoList.length >= 2) al.push(alertBox("action", "TACO risk: " + esc(x.tacoList.join(", ")) + ". Slow rate, consider furosemide, one unit at a time."));
  if (x.lab.ferritin != null && (x.lab.ferritin < 30 || (x.lab.ferritin < 100 && x.lab.tsat != null && x.lab.tsat < 20)) && f && !f.cls.iron.length) al.push(alertBox("action", `Iron deficient (ferritin ${x.lab.ferritin}${x.lab.tsat != null ? ", TSAT " + x.lab.tsat + "%" : ""}) and no iron ordered: consider IV iron.`));
  if (f && !x.lab.ferritin && x.hb != null && x.hb < 100) al.push(alertBox("info", "No ferritin in 90 days: send iron studies (and B12, folate, retic) before the first unit."));
  if (f && f.rbcOrders.length) al.push(alertBox("info", "Red cells ordered in the last 7 days: " + f.rbcOrders.length + ". Did the last unit help?"));
  if (f && f.prob.acs && x.lab.trop != null) al.push(alertBox("info", "Acute MI on the problem list (troponin " + x.lab.trop + "): the ACS threshold (100 g/L, conditional) applies while acute."));
  $("alerts").innerHTML = al.length ? al.join("") : '<p class="muted">No alerts.</p>';
  $("alertsum").textContent = al.length ? al.length + " alert" + (al.length > 1 ? "s" : "") : "";
  /* decision */
  $("dec").innerHTML = `<div class="verdict v-${d.level}"><div class="big">${esc(d.head)}</div></div>` +
    (d.why.length ? "<h3>Why</h3>" + ul(d.why.map(esc)) : "") + (d.doList.length ? "<h3>Do</h3>" + ul(d.doList.map(esc)) : "") +
    (d.cave.length ? "<h3>Watch</h3>" + ul(d.cave.map(esc)) : "") +
    (x.hr || x.sbp ? `<p class="muted">Last vitals: ${x.hr ? "HR " + x.hr.v : ""}${x.sbp ? ", SBP " + x.sbp.v : ""}${x.hr && x.sbp && x.hr.v > x.sbp.v ? " (shock index > 1: think bleeding)" : ""}.</p>` : "");
  $("decsum").textContent = d.head;
  drawTrend(x);
  /* work-up */
  const w = R.workup(x.lab);
  $("work").innerHTML = '<p class="muted">Transfused cells change iron studies, B12/folate, retic count and hemolysis tests: send what is missing before the first unit if it won\'t delay urgent blood.</p>' +
    `<table><tr><th>Test</th><th>Result</th><th>Send?</th><th>Reading</th></tr>${w.map((r) => `<tr><td>${esc(r.name)}</td><td>${r.have ? esc(r.val) : '<span class="muted">none</span>'}</td><td>${r.have ? "✓ have" : esc(r.need)}</td><td>${esc(r.read)}</td></tr>`).join("")}</table>`;
  $("alt").innerHTML = ALT.map(([h, a]) => `<details class="dd"${(h.startsWith("Iron") && x.lab.ferritin != null && x.lab.ferritin < 100) || (h.startsWith("Bleeding") && ck("bleedingNow")) || (h.startsWith("Declines") && ck("jw")) ? " open" : ""}><summary>${esc(h)}</summary><div class="ddb">${ul(a.map(esc))}</div></details>`).join("");
  $("safe").innerHTML = SAFE.map(([h, a]) => `<h3>${esc(h)}</h3>${ul(a.map(esc))}`).join("");
  $("react").innerHTML = REACT.map(([h, a]) => `<h3>${esc(h)}</h3>${ul(a.map(esc))}`).join("");
  drawRef(d.th.key);
  if (state.note) state.note.update();
}

function drawRef(curKey) {
  if (!$("refsel")) {
    $("ref").innerHTML = `<div class="row"><label class="inl">Situation <select id="refsel"><option value="">Pick a situation…</option>${R.REF.map((r, i) => `<option value="${i}">${esc(r[0])}</option>`).join("")}</select></label></div><div id="refone"></div>
      <details class="dd"><summary>Whole table</summary><div class="ddb scroll"><table class="ref" id="reftab"></table></div></details>`;
    $("refsel").onchange = () => { const r = R.REF[$("refsel").value]; $("refone").innerHTML = r ? `<div class="lookup"><b>${esc(r[0])}</b>: transfuse ${esc(r[1])}<div class="muted">${esc(r[2])}</div></div>` : ""; };
    $("trials").innerHTML = `<table class="ref"><tr><th>Trial / guideline</th><th>Finding</th></tr>${TRIALS.map((t) => `<tr><td><b>${esc(t[0])}</b></td><td>${esc(t[1])}</td></tr>`).join("")}</table>`;
  }
  const map = { general: 0, cvd: 1, acs: 2, ortho: 3, cardsurg: 4, icu: 5, ugib: 6, varices: 7, brain: 8, bleeding: 9, heme: 0, palliative: 11, sickle: 12 };
  $("reftab").innerHTML = "<tr><th>Situation</th><th>Transfuse when</th><th>Notes and evidence</th></tr>" + R.REF.map((r, i) => `<tr${map[curKey] === i ? ' class="cur"' : ""}><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join("");
}

/* ---------- note ---------- */
function noteBuild(full) {
  const x = state.x; if (!x || x.hb == null && !ck("bleedingNow")) return null;
  const f = x.f, d = x.d;
  const who = f ? [f.age != null ? f.age + " y" : "", f.sex].filter(Boolean).join(" ") : "Patient";
  const sits = R.ORDER.filter((k) => x.sel[k]).map((k) => R.SIT[k].label);
  const summary = [`${who} with anemia, Hb ${x.hb != null ? x.hb + " g/L" : "pending"}${x.tr.drop24 > 0 ? " (down " + x.tr.drop24 + " g/L in 24 h)" : ""}.`,
    sits.length ? "Context: " + sits.join("; ") + "." : "", d.symList.length ? "Symptoms: " + d.symList.join("; ").toLowerCase() + "." : "No symptoms of poor oxygen delivery.",
    ck("bleedingNow") ? "Actively bleeding." : ""].filter(Boolean);
  const dec = [d.head + (d.th.thr != null ? ` (threshold ${d.th.thr} g/L${full ? ": " + d.th.s.src : ""}).` : ".")].concat(full ? d.cave : []);
  const wk = R.workup(x.lab).filter((r) => r.have && r.read).map((r) => `${r.name} ${r.val}: ${r.read}.`);
  const plan = (d.level === "give" || d.level === "consider") ? ["1 unit RBC over 2-4 h" + (ck("tacoTick") ? ", slow rate with furosemide IV (TACO risk)" : "") + (ck("irrTick") ? ", IRRADIATED" : "") + "; obtain and document consent.", "Recheck Hb and reassess before any further unit."]
    : d.level === "urgent" ? ["Transfuse to hemodynamics; Massive Hemorrhage Protocol if unstable; source control."] : ["No transfusion now. Recheck Hb; transfuse if Hb < " + d.th.thr + " g/L or symptoms."];
  const lowIron = x.lab.ferritin != null && (x.lab.ferritin < 30 || (x.lab.ferritin < 100 && x.lab.tsat != null && x.lab.tsat < 20));
  if (lowIron) plan.push("Iron deficiency: IV iron.");
  const missing = R.workup(x.lab).filter((r) => !r.have && r.need === "yes").map((r) => r.name);
  if (missing.length) plan.push("Send: " + missing.join(", ") + ".");
  return { stamp: Date.now(), heading: "ANEMIA / TRANSFUSION", sections: { summary, dec, work: wk, plan } };
}
state.note = NoteDraft.mount($("note"), { title: "Transfusion", sections: [{ id: "summary", label: "Summary" }, { id: "dec", label: "Transfusion decision" },
  { id: "work", label: "Anemia work-up", on: true }, { id: "plan", label: "Plan" }], build: noteBuild });

/* ---------- load ---------- */
function autoFill(preset) {
  const s = (preset && preset.sit) || {}, f = state.f, P = (k) => !!(f && f.prob[k]);
  $("hb").value = ""; $("hb").classList.remove("typed");
  const set = (k, v) => ($("sit-" + k).checked = !!v);
  set("acs", P("acs")); set("cvd", P("cad") || P("hf") || P("stroke") || P("pad")); set("ortho", P("hip")); set("cardsurg", P("cardsurg"));
  set("varices", P("varices")); set("ugib", P("ugib") && !P("varices")); set("brain", P("brain")); set("icu", P("sepsis"));
  set("heme", P("heme") || !!(f && f.cls.chemo.length)); set("palliative", P("palliative")); set("sickle", P("sickle"));
  set("bleeding", false);
  Object.keys(R.SYMPTOMS).forEach((k) => ($("sym-" + k).checked = !!(s.sym && s.sym[k])));
  $("bleedingNow").checked = !!s.bleeding;
  const egfr = f ? (C.latest(f.l.egfr) || {}).v || C.ckdepi(f.age, f.sex, (C.latest(f.l.cr) || {}).v) : null;
  const tl = f ? R.taco({ age: f.age, hf: P("hf"), egfr, ckd: P("ckd"), o2: f.cls.o2.length > 0 || !!C.latest(f.v.flow, DAY) }) : [];
  $("tacoTick").checked = tl.length >= 2 || P("hf");
  $("irrTick").checked = !!(f && R.irradiate(f.allMeds, f.probText));
  $("jw").checked = P("jw");
}
function load(raw, note, errors, preset) {
  state.f = raw ? C.parse(raw) : null;
  autoFill(preset);
  $("pstatus").textContent = note; $("clear").hidden = !raw;
  $("errs").innerHTML = errors && errors.length ? "Could not read: " + errors.map(esc).join("; ") + (errors.some((e) => /\b40[13]\b|Unauthorized|Forbidden/i.test(e)) ? ". Check the scopes in the Code Console." : ". Cerner's sandbox can be slow: reload the patient.") : "";
  if (state.note) state.note.reset();
  draw();
}
document.addEventListener("change", (e) => { const t = e.target; if (t.id === "testsel" || t.id === "refsel" || t.closest("#note")) return; if (t.matches("input, select")) draw(); });
document.addEventListener("input", (e) => { const t = e.target; if (t.closest("#note")) return; if (t.matches("input[type=number]")) { t.classList.toggle("typed", t.value !== ""); draw(); } });
$("clear").onclick = () => { $("testsel").value = ""; load(null, "Open from Cerner to read the chart, or pick a made-up patient:"); };
const SAMPLES = window.RBC_SAMPLES || [];
SAMPLES.forEach((p, i) => { const op = document.createElement("option"); op.value = i; op.textContent = p.label; $("testsel").appendChild(op); });
$("testsel").onchange = () => { const p = SAMPLES[$("testsel").value]; if (!p) return $("clear").onclick(); load(p.build(Date.now()), "Made-up patient: " + p.label, [], p); };

async function fromChart() {
  if (typeof FHIR === "undefined" || !(location.search.includes("code=") || location.search.includes("complete=") || sessionStorage.getItem("SMART_KEY"))) return;
  $("pstatus").textContent = "Reading the chart…";
  try {
    const client = await FHIR.oauth2.ready();
    const { raw, errors } = await C.gather(client, (msg) => ($("pstatus").textContent = msg));
    load(raw, "Chart read (read-only). Nothing is sent anywhere. Tick symptoms and active bleeding: the chart cannot tell.", errors);
  } catch (e) { $("pstatus").textContent = "Could not read the chart: " + (e && e.message ? e.message : e) + ". The made-up patients still work."; }
}
const demo = new URLSearchParams(location.search).get("demo");
if (demo && SAMPLES[+demo - 1]) { $("testsel").value = String(+demo - 1); $("testsel").onchange(); } else { draw(); fromChart(); }
