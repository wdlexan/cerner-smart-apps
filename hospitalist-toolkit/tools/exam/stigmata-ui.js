/* Stigmata & Clusters drawer for the Physical Exam tool. Everything (syndromes, region filters, grouping) is derived from
   DEFAULT_STIGMATA (stigmata-data.js) plus optional window.STIGMATA_EXTRA, so new syndromes need no code changes here.
   Marks live in state.stig {id: "p" | "n"}; noteLines() in app.js writes them into the exam sections via stigParts(). */
const STIG_SYS = { gi: "abdo", abdomen: "abdo", abdo: "abdo", cv: "cvs", cvs: "cvs", cardiac: "cvs", heent: "heent", skin: "skin",
  msk: "msk", neuro: "neuro", resp: "resp", lung: "resp", general: "gen", gen: "gen", psych: "psych", lines: "lines" };
const STIG_REGION_ORDER = ["HEENT / Face", "Hands / Nails", "Skin", "Chest / CV", "Abdomen", "MSK / Neuro"];

function stigItems() {
  const all = (typeof DEFAULT_STIGMATA !== "undefined" ? DEFAULT_STIGMATA : []).concat(window.STIGMATA_EXTRA || []);
  const seen = new Set();
  return all.filter(i => i && i.id && i.syndrome && i.name && !seen.has(i.id) && seen.add(i.id));
}
function stigSysId(item) {
  const k = String(item.targetSystem || "").trim().toLowerCase();
  if (STIG_SYS[k]) return STIG_SYS[k];
  const hit = SYSTEMS.find(s => s.id === k || s.name.toLowerCase() === k);
  return hit ? hit.id : "gen";
}
const stigCap = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;
/* note parts for one exam section: [present findings, negatives]; flag/abnOnly handled by the caller */
function stigParts(sysId) {
  const pos = [], neg = [];
  stigItems().forEach(i => {
    const v = state.stig[i.id];
    if (!v || stigSysId(i) !== sysId) return;
    if (v === "p") pos.push(i.noteText || i.name);
    else neg.push(i.negativeText || ("no " + i.name.toLowerCase()));
  });
  return { pos, neg };
}

const stigUI = { syndrome: "", region: "", q: "" };
function stigEsc(s) { return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

function stigRender() {
  const items = stigItems(), box = document.getElementById("stigBody");
  if (!box) return;
  const syndromes = [...new Set(items.map(i => i.syndrome))];
  const regions = [...new Set(items.map(i => i.region).filter(Boolean))]
    .sort((a, b) => { const x = STIG_REGION_ORDER.indexOf(a), y = STIG_REGION_ORDER.indexOf(b); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y) || a.localeCompare(b); });
  if (stigUI.syndrome && !syndromes.includes(stigUI.syndrome)) stigUI.syndrome = "";
  if (stigUI.region && !regions.includes(stigUI.region)) stigUI.region = "";
  const q = stigUI.q.trim().toLowerCase();
  const shown = items.filter(i => (!stigUI.syndrome || i.syndrome === stigUI.syndrome) && (!stigUI.region || i.region === stigUI.region) &&
    (!q || (i.name + " " + i.pearl + " " + i.syndrome + " " + (i.region || "")).toLowerCase().includes(q)));
  const nPos = items.filter(i => state.stig[i.id] === "p").length;
  document.getElementById("stigCount").textContent = nPos ? nPos + " present" : "";
  document.getElementById("stigBtn").classList.toggle("has", nPos > 0);
  let html = `<div class="sg-row"><select id="stigSyn" aria-label="Syndrome"><option value="">All syndromes</option>${syndromes.map(s => `<option ${s === stigUI.syndrome ? "selected" : ""}>${stigEsc(s)}</option>`).join("")}</select></div>
    <div class="sg-pills">${["", ...regions].map(r => `<button class="sg-pill ${r === stigUI.region ? "on" : ""}" data-region="${stigEsc(r)}">${r ? stigEsc(r) : "All regions"}</button>`).join("")}</div>
    <input type="search" id="stigQ" placeholder="Search findings…" value="${stigEsc(stigUI.q)}" aria-label="Search findings">`;
  [...new Set(shown.map(i => i.syndrome))].forEach(syn => {
    const all = items.filter(i => i.syndrome === syn), rows = shown.filter(i => i.syndrome === syn);
    const p = all.filter(i => state.stig[i.id] === "p").length;
    html += `<div class="sg-grp"><div class="sg-h"><b>${stigEsc(syn)}</b><span class="sg-n ${p ? "hot" : ""}">${p} of ${all.length} present</span><span class="sp"></span>
      <button class="sg-mini" data-allneg="${stigEsc(syn)}" title="Mark every finding of this syndrome absent">All absent</button><button class="sg-mini" data-clr="${stigEsc(syn)}">Clear</button></div>
      ${rows.map(i => { const v = state.stig[i.id], sid = stigSysId(i), sys = SYSTEMS.find(s => s.id === sid);
        return `<div class="sg-it"><div class="sg-nm"><b>${stigEsc(i.name)}</b><span class="sg-tag">${stigEsc(i.region || "")}</span><span class="sg-tag t">→ ${stigEsc(sys ? sys.name : sid)}</span></div>
          <div class="sg-pearl">${stigEsc(i.pearl || "")}</div>
          <div class="sg-btns"><button class="sg-b p ${v === "p" ? "on" : ""}" data-id="${stigEsc(i.id)}" data-v="p">Present</button><button class="sg-b n ${v === "n" ? "on" : ""}" data-id="${stigEsc(i.id)}" data-v="n">Absent</button></div></div>`; }).join("")}</div>`;
  });
  if (!shown.length) html += `<div class="sg-empty">No findings match these filters.</div>`;
  const keepQ = document.activeElement && document.activeElement.id === "stigQ";
  box.innerHTML = html;
  document.getElementById("stigSyn").onchange = (e) => { stigUI.syndrome = e.target.value; stigRender(); };
  box.querySelectorAll("[data-region]").forEach(b => b.onclick = () => { stigUI.region = b.dataset.region; stigRender(); });
  const qi = document.getElementById("stigQ");
  qi.oninput = () => { stigUI.q = qi.value; stigRender(); };
  if (keepQ) { qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); }
  box.querySelectorAll(".sg-b").forEach(b => b.onclick = () => {
    const id = b.dataset.id; if (state.stig[id] === b.dataset.v) delete state.stig[id]; else state.stig[id] = b.dataset.v;
    stigRender(); build();
  });
  box.querySelectorAll("[data-allneg]").forEach(b => b.onclick = () => { items.filter(i => i.syndrome === b.dataset.allneg).forEach(i => { if (state.stig[i.id] !== "p") state.stig[i.id] = "n"; }); stigRender(); build(); });
  box.querySelectorAll("[data-clr]").forEach(b => b.onclick = () => { items.filter(i => i.syndrome === b.dataset.clr).forEach(i => delete state.stig[i.id]); stigRender(); build(); });
}

function stigSetOpen(v) {
  const d = document.getElementById("stigDrawer");
  if (v && window.dermSetOpen) dermSetOpen(false);
  d.classList.toggle("on", v); document.getElementById("stigBtn").setAttribute("aria-expanded", v ? "true" : "false");
  if (v) stigRender();
}
document.addEventListener("DOMContentLoaded", () => {
  const d = document.createElement("aside");
  d.id = "stigDrawer"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Clinical stigmata and syndrome clusters");
  d.innerHTML = `<div class="sg-top"><b>🔍 Clinical Stigmata &amp; Syndrome Clusters</b><span id="stigCount" class="sg-cnt"></span><button id="stigClose" aria-label="Close" title="Close (Esc)">×</button></div>
    <div class="sg-tip">Mark Present or Absent. Present findings go into the matching exam section of the note; absent ones are written as pertinent negatives.</div><div id="stigBody"></div>`;
  document.body.appendChild(d);
  document.getElementById("stigBtn").onclick = () => stigSetOpen(!d.classList.contains("on"));
  document.getElementById("stigClose").onclick = () => stigSetOpen(false);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && d.classList.contains("on")) stigSetOpen(false); });
});
