/* Dermatome & Sensory Map drawer for the Physical Exam tool. Inline SVG only (no images). Data: dermatome-data.js (window.DERM).
   state.derm = { def: {"L5.L": true, ...}, level: "T10" | "" }. dermatomeParts() feeds the Neurological section of the note. */
const DM_ORDER = DERM.LEVELS.map(l => l.lvl);
const DM_SIDE = { L: "left", R: "right" };
const dmUI = { mode: "def" };            // "def" = decreased sensation on a dermatome, "level" = sensory level
const dmInfo = (lvl) => DERM.LEVELS.find(l => l.lvl === lvl);
const dmIdx = (lvl) => DM_ORDER.indexOf(lvl);

function dmRuns(levels) {
  const idx = levels.map(dmIdx).sort((a, b) => a - b), runs = [];
  idx.forEach(i => { const r = runs[runs.length - 1]; if (r && i === r[1] + 1) r[1] = i; else runs.push([i, i]); });
  return runs.map(([a, b]) => a === b ? DM_ORDER[a] : DM_ORDER[a] + "–" + DM_ORDER[b]);
}
/* note sentences for the Neurological section */
function dermatomeParts() {
  const d = state.derm || { def: {}, level: "" }, out = [];
  const side = { L: [], R: [] };
  Object.keys(d.def).forEach(k => { if (d.def[k]) { const [lv, s] = k.split("."); side[s].push(lv); } });
  const l = dmRuns(side.L), r = dmRuns(side.R), nL = side.L.length, nR = side.R.length;
  if (nL || nR) {
    let phrase;
    if (nL && nR && l.join() === r.join()) phrase = "bilateral " + l.join(", ");
    else phrase = [nL ? "left " + l.join(", ") : "", nR ? "right " + r.join(", ") : ""].filter(Boolean).join(" and ");
    const single = (nL + nR === 1);
    out.push("Sensory: Decreased pinprick/light touch in " + phrase + (single ? " dermatome" : " dermatomes"));
  }
  if (d.level) out.push("Sensory level at " + d.level);
  return out;
}

function dmColor(lvl, region) {
  const i = dmIdx(lvl), hue = DERM.REGION_HUE[region];
  return `hsl(${hue} 58% ${i % 2 ? 76 : 64}%)`;
}
function dmPath(s) { return typeof s === "string" ? s : `M${s[0]},${s[1]}h${s[2]}v${s[3]}h${-s[2]}z`; }
function dmCentroid(s) { return typeof s === "string" ? [112, 28] : [s[0] + s[2] / 2, s[1] + s[3] / 2]; }

function dmSvg(view) {
  const geom = DERM.GEOM[view];
  const side = (sd) => {
    const mirrored = view === "anterior" ? sd === "R" : sd === "L";
    const paths = DERM.LEVELS.map(l => (geom[l.lvl] || []).map(s =>
      `<path class="dm-seg" data-k="${l.lvl}.${sd}" d="${dmPath(s)}" fill="${dmColor(l.lvl, l.region)}"/>`).join("")).join("");
    return `<g transform="${mirrored ? "translate(200,0) scale(-1,1)" : ""}">${paths}</g>`;
  };
  const ctx = DERM.CONTEXT[view].map(c => `<path d="${c.d}" fill="#e5e7eb" stroke="#fff" stroke-width=".6"/><path d="${c.d}" fill="#e5e7eb" stroke="#fff" stroke-width=".6" transform="translate(200,0) scale(-1,1)"/><text x="100" y="30" text-anchor="middle" class="dm-ctx">V1–V3</text>`).join("");
  const hd = view === "posterior" ? "" : "";
  const labels = DERM.LEVELS.map(l => { const s = (geom[l.lvl] || [])[0]; if (!s) return ""; const [x, y] = dmCentroid(s), small = typeof s !== "string" && s[2] < 9;
    const mx = view === "posterior" && l.lvl === "C2" ? 112 : x;
    return `<text class="dm-lbl${small ? " s" : ""}" x="${mx}" y="${y + 2}" text-anchor="middle">${l.lvl}</text>`; }).join("");
  return `<svg viewBox="0 0 200 440" role="img" aria-label="${view} dermatome map" class="dm-svg"><defs></defs>
    ${ctx}<g class="dm-body">${side("L")}${side("R")}</g>${labels}
    <text x="100" y="437" text-anchor="middle" class="dm-ctx" style="font-size:7px">${view === "anterior" ? "ANTERIOR" : "POSTERIOR"}</text></svg>`;
}

function dmRefresh() {
  const d = state.derm, root = document.getElementById("dmDrawer");
  if (!root) return;
  const lvIdx = d.level ? dmIdx(d.level) : -1;
  root.querySelectorAll(".dm-seg").forEach(p => {
    const [lv] = p.dataset.k.split(".");
    p.classList.toggle("def", !!d.def[p.dataset.k]);
    p.classList.toggle("lvl", d.level === lv);
    p.classList.toggle("below", lvIdx >= 0 && dmIdx(lv) > lvIdx);
  });
  const parts = dermatomeParts();
  document.getElementById("dmOut").textContent = parts.length ? parts.join(". ") + "." : "Nothing charted yet. It is added to the Neurological section of the note.";
  const n = Object.keys(d.def).filter(k => d.def[k]).length + (d.level ? 1 : 0);
  const cnt = document.getElementById("dmCount"); cnt.textContent = n ? n + " charted" : "";
  const b = document.querySelector("[data-derm]"); if (b) b.classList.toggle("has", n > 0);
}

let dmTip = null;
function dmShowTip(p, ev) {
  const [lv, sd] = p.dataset.k.split("."), l = dmInfo(lv), d = state.derm;
  if (!dmTip) { dmTip = document.createElement("div"); dmTip.className = "dm-tip"; document.body.appendChild(dmTip); }
  const status = d.def[p.dataset.k] ? "Marked: decreased pinprick/light touch" : (d.level === lv ? "Sensory level set here" : "");
  const act = dmUI.mode === "level" ? (d.level === lv ? "Click to clear the sensory level" : `Click to set sensory level at ${lv}`) : (d.def[p.dataset.k] ? "Click to clear" : "Click to mark decreased sensation");
  dmTip.innerHTML = `<b>${lv} · ${DM_SIDE[sd][0].toUpperCase() + DM_SIDE[sd].slice(1)}</b> <span class="r">${l.region}</span><br>Landmark: ${l.landmark}` +
    (l.myotome ? `<br>Myotome: ${l.myotome}` : "") + (l.reflex ? `<br>Reflex: ${l.reflex}` : "") + (status ? `<br><b style="color:#b42318">${status}</b>` : "") + `<br><i>${act}</i>`;
  dmTip.style.display = "block";
  const w = dmTip.offsetWidth, h = dmTip.offsetHeight, vw = document.documentElement.clientWidth, vh = window.innerHeight;
  let x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + w > vw - 8) x = ev.clientX - w - 14;
  if (y + h > vh - 8) y = ev.clientY - h - 14;
  dmTip.style.left = Math.max(8, x) + "px"; dmTip.style.top = Math.max(8, y) + "px";
}
const dmHideTip = () => { if (dmTip) dmTip.style.display = "none"; };

function dmClick(p) {
  const [lv] = p.dataset.k.split("."), d = state.derm;
  if (dmUI.mode === "level") d.level = d.level === lv ? "" : lv;
  else if (d.def[p.dataset.k]) delete d.def[p.dataset.k]; else d.def[p.dataset.k] = true;
  dmRefresh(); build();
}

function dermSetOpen(v) {
  const dr = document.getElementById("dmDrawer"); if (!dr) return;
  if (v && window.stigSetOpen) stigSetOpen(false);
  dr.classList.toggle("on", v); if (!v) dmHideTip();
  if (v) dmRefresh();
}
document.addEventListener("DOMContentLoaded", () => {
  const dr = document.createElement("aside");
  dr.id = "dmDrawer"; dr.setAttribute("role", "dialog"); dr.setAttribute("aria-label", "Dermatome and sensory map");
  const keyRows = DERM.KEY.map(([lv, t]) => { const reg = dmInfo(lv.split("–")[0]).region; return `<li><span class="dm-chip" style="background:hsl(${DERM.REGION_HUE[reg]} 58% 64%)">${lv}</span> ${t}</li>`; }).join("");
  dr.innerHTML = `<div class="dm-top"><b>🧍 Dermatome &amp; Sensory Map</b><span id="dmCount" class="dm-cnt"></span><button id="dmClose" aria-label="Close" title="Close (Esc)">×</button></div>
    <div class="dm-bar"><label><input type="radio" name="dmMode" value="def" checked> Decreased pinprick / light touch (click a dermatome)</label>
      <label><input type="radio" name="dmMode" value="level"> Sensory level (click the level)</label></div>
    <div class="dm-figs"><div class="dm-fig"><div class="dm-cap"><span>Patient R</span><span>Patient L</span></div>${dmSvg("anterior")}</div>
      <div class="dm-fig"><div class="dm-cap"><span>Patient L</span><span>Patient R</span></div>${dmSvg("posterior")}</div></div>
    <div class="dm-regs">${Object.keys(DERM.REGION_HUE).map(r => `<span><i style="background:hsl(${DERM.REGION_HUE[r]} 58% 64%)"></i>${r}</span>`).join("")}</div>
    <div class="dm-out"><b>Goes into the note:</b><div id="dmOut"></div><button class="dm-clear" id="dmClear">Clear sensory map</button></div>
    <div class="dm-key"><b>High-yield landmarks</b><ul>${keyRows}</ul></div>
    <div class="dm-note">Schematic map. Dermatomes overlap and vary between people; confirm against your own exam.</div>`;
  document.body.appendChild(dr);
  dr.querySelectorAll("[name=dmMode]").forEach(r => r.onchange = () => { dmUI.mode = r.value; });
  dr.addEventListener("mouseover", (e) => { const p = e.target.closest(".dm-seg"); if (p) dmShowTip(p, e); });
  dr.addEventListener("mousemove", (e) => { const p = e.target.closest(".dm-seg"); if (p) dmShowTip(p, e); else dmHideTip(); });
  dr.addEventListener("mouseleave", dmHideTip);
  dr.addEventListener("click", (e) => { const p = e.target.closest(".dm-seg"); if (p) { dmClick(p); dmShowTip(p, e); } });
  document.getElementById("dmClose").onclick = () => dermSetOpen(false);
  document.getElementById("dmClear").onclick = () => { state.derm = { def: {}, level: "" }; dmRefresh(); build(); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && dr.classList.contains("on")) dermSetOpen(false); });
  dmRefresh();
});
