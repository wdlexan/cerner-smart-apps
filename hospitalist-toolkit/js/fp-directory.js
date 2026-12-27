/* FP / PCP directory: physician name -> practitioner / MSP number (+ phone, fax). No patient data.
   Stored in localStorage "fpDirectory"; optional copy in the toolkit's Google Drive folder as fp_directory.json (js/gdrive-core.js).
   Classic script: window.FPD in the browser, module.exports for tests/test_fp_directory.js. */
(function (root) {
  "use strict";
  const KEY = "fpDirectory", FILE = "fp_directory.json", CPSBC = "https://www.cpsbc.ca/directory";
  const CRED = /^(?:dr|drs|md|np|do|mbbs|mbchb|ccfp|frcpc)\.?$/i;
  const PARTICLE = /^(?:du|de|da|di|van|von|der|den|la|le|mac|st\.?|del|dos|al|el|ten|ter)$/i;
  const NOBODY = /^(?:none|nil|no\b|n\/a|na$|unknown|unattached|not\b|\[)/i;

  /* "Bachynsky DR, Theodore John" | "Dr. Theodore John Bachynsky" | "Theodore Bachynsky, NP" -> {last, first, given, cred} or null */
  function splitName(text) {
    const s = String(text || "").replace(/^\s*(?:PCP|FP|GP|Primary Care (?:Physician|Provider)|Family (?:Physician|Doctor))\s*:\s*/i, "").split(/[(;\n\t|]|\s{2,}|\s[-–]\s|\bph(?:one)?\b|\bfax\b|\d/i)[0].replace(/[\s,:]+$/, "").trim();
    if (!s || NOBODY.test(s)) return null;
    let cred = "";
    const words = (v) => v.split(/\s+/).filter((w) => { if (!CRED.test(w)) return !!w; const c = w.replace(/\./g, "").toUpperCase(); if (cred !== "NP") cred = c; return false; });
    const parts = s.split(",").map((x) => x.trim()), lead = /^(?:dr\.?|doctor)\s/i.test(s);
    let last, given = words((parts[1] || "").replace(/[^A-Za-z'’. -]/g, ""));
    const head = words(parts[0].replace(/^doctor\s+/i, ""));
    if (given.length && !(lead && head.length > 1)) last = head;                 // Cerner "Surname CRED, Given Middle"
    else {                                                                        // typed by hand "Given Surname"
      let i = head.length - 1;
      while (i > 1 && PARTICLE.test(head[i - 1])) i--;
      last = head.slice(Math.max(i, 0)); given = head.slice(0, Math.max(i, 0));
    }
    if (!last.length) return null;
    return { last: last.join(" "), first: given[0] || "", given: given.join(" "), cred };
  }
  function normalizeKey(text) {
    const n = splitName(text);
    return n ? (n.last + (n.first ? ", " + n.first : "")).toLowerCase().replace(/’/g, "'").replace(/\./g, "") : "";
  }
  const titled = (v) => (v && (v === v.toUpperCase() || v === v.toLowerCase()) ? v.toLowerCase().replace(/(^|[\s'-])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : v);

  /* first "PCP:" / "Family Physician:" value of a pasted PowerChart header, as written; "" when none */
  function fromHeader(text) {
    const m = String(text || "").match(/\b(?:PCP|Primary Care (?:Physician|Provider)|Family (?:Physician|Doctor))[ \t]*:[ \t]*([^\n\t|;]*)/i);
    if (!m) return "";
    const v = m[1].split(/\s{2,}|\s+(?=(?:(?:Code|Enc(?:ounter)?|Admit|Admission|Medical|Date of|Referring|Attending) [A-Za-z]+|[A-Za-z][A-Za-z\/]*)[ \t]*:)/)[0].trim().replace(/[,.]+$/, "");
    return splitName(v) ? v : "";
  }
  /* header form -> the form shown in the Family physician box */
  function display(raw) {
    const n = splitName(raw);
    if (!n) return "";
    const name = [titled(n.given), titled(n.last)].filter(Boolean).join(" ");
    return n.cred === "NP" ? name + ", NP" : "Dr. " + name;
  }
  /* fill an empty Family physician box from the admission note; a value the user cleared is not filled again */
  function sync(p) {
    if (!p || !p.basics || String(p.basics.fp || "").trim()) return false;
    const raw = fromHeader(p.admission && p.admission.raw), k = normalizeKey(raw);
    if (!k || p.fpAuto === k) return false;
    p.basics.fp = display(raw); p.fpAuto = k;
    return true;
  }

  const store = () => (typeof localStorage === "undefined" ? null : localStorage);
  function load() {
    try { const d = JSON.parse(store().getItem(KEY) || "{}"); return d && typeof d === "object" && !Array.isArray(d) ? d : {}; } catch (e) { return {}; }
  }
  const write = (d) => store().setItem(KEY, JSON.stringify(d));
  function lookup(text) { const k = normalizeKey(text), d = load(); return k && Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; }
  /* blank fields are stored blank, so a wrong number can be removed (and the removal wins a later Drive merge) */
  function upsert(text, rec, now) {
    const k = normalizeKey(text);
    if (!k) return null;
    const d = load(), n = splitName(text), clean = (v) => String(v || "").trim();
    d[k] = { name: titled(n.last) + (n.given ? ", " + titled(n.given) : ""), number: clean(rec.number).replace(/^#\s*/, ""), phone: clean(rec.phone), fax: clean(rec.fax), updated: now || Date.now() };
    write(d);
    return d[k];
  }
  /* per physician, the newer entry wins */
  function merge(a, b) {
    const out = Object.assign({}, a);
    Object.keys(b || {}).forEach((k) => { const r = b[k]; if (r && typeof r === "object" && (!out[k] || (r.updated || 0) > (out[k].updated || 0))) out[k] = r; });
    return out;
  }

  /* ---- Google Drive (gdToken / gdApi / GD_FOLDER are globals of js/gdrive-core.js; gdToken has to be called straight from the tap) ---- */
  const FILES = "https://www.googleapis.com/drive/v3/files", UP = "https://www.googleapis.com/upload/drive/v3/files";
  function driveFind() {
    const q = "name='" + FILE + "' and '" + GD_FOLDER + "' in parents and trashed=false";
    return gdApi(FILES + "?spaces=drive&supportsAllDrives=true&includeItemsFromAllDrives=true&orderBy=modifiedTime%20desc&fields=files(id,name)&pageSize=1&q=" + encodeURIComponent(q))
      .then((r) => (r.files && r.files[0]) || null);
  }
  const driveRead = (id) => gdApi(FILES + "/" + encodeURIComponent(id) + "?alt=media&supportsAllDrives=true").then((j) => (j && j.entries) || {});
  function driveLoad() {
    return gdToken(true).then(driveFind).then((hit) => {
      if (!hit) throw new Error("There is no " + FILE + " in the Drive folder yet. Save to Drive first.");
      return driveRead(hit.id).then((remote) => { const d = merge(load(), remote); write(d); return Object.keys(d).length; });
    });
  }
  /* reads the Drive copy first and merges, so saving from one computer never drops numbers added on another */
  function driveSave() {
    return gdToken(true).then(driveFind).then((hit) => (hit ? driveRead(hit.id) : Promise.resolve({})).then((remote) => {
      const d = merge(load(), remote); write(d);
      const body = JSON.stringify({ app: "fp-directory", entries: d }, null, 2);
      if (hit) return gdApi(UP + "/" + hit.id + "?uploadType=media&supportsAllDrives=true&fields=id,name", { method: "PATCH", headers: { "Content-Type": "application/json" }, body }).then(() => Object.keys(d).length);
      const bd = "tkfp" + Date.now(), meta = { name: FILE, parents: [GD_FOLDER], mimeType: "application/json" };
      const mp = "--" + bd + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(meta) + "\r\n--" + bd + "\r\nContent-Type: application/json\r\n\r\n" + body + "\r\n--" + bd + "--";
      return gdApi(UP + "?uploadType=multipart&supportsAllDrives=true&fields=id,name", { method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + bd }, body: mp }).then(() => Object.keys(d).length);
    }));
  }

  /* ---- UI: chip beside "Family physician" and its popover ---- */
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function chipInner(text) {
    if (!normalizeKey(text)) return "";
    const r = lookup(text), num = r && r.number;
    return '<button type="button" class="sm fpd-btn" data-fpd-open title="' + esc(num ? "Practitioner / MSP number (click to edit)" : "Add this physician's practitioner / MSP number") + '">' + (num ? "#" + esc(num) : "(+ #)") + "</button>";
  }
  const chip = (text) => '<span class="fpd-chip no-print">' + chipInner(text) + "</span>";

  function boot(doc) {
    const st = doc.createElement("style");
    st.textContent = ".fpd-btn{padding:0 6px;margin-left:4px;font-size:12px}#fpdPop{position:absolute;z-index:12;background:#fff;color:#1d2a33;border:1px solid #9aa7b2;border-radius:8px;box-shadow:0 6px 20px rgba(0,0,0,.2);padding:10px;width:260px;box-sizing:border-box;display:grid;gap:6px;font-size:13px}#fpdPop label{display:grid;gap:2px;font-size:12px}#fpdPop input{font-size:14px;width:100%;box-sizing:border-box}#fpdPop .row{display:flex;gap:6px;flex-wrap:wrap;margin:0}";
    doc.head.appendChild(st);
    const box = () => doc.querySelector('[data-b="basics.fp"]');
    const refresh = () => { const c = doc.querySelector(".fpd-chip"), t = box(); if (c && t) c.innerHTML = chipInner(t.value); };
    const close = () => { const p = doc.getElementById("fpdPop"); if (p) p.remove(); };

    function open(btn) {
      close();
      const t = box(), text = t ? t.value : "", n = splitName(text);
      if (!n) return;
      const r = lookup(text) || {}, who = titled(n.last) + (n.first ? ", " + titled(n.first) : ""), rect = btn.getBoundingClientRect();
      const field = (label, k, mode) => "<label>" + label + '<input data-k="' + k + '" inputmode="' + mode + '" autocomplete="off" value="' + esc(r[k] || "") + '"></label>';
      const p = doc.createElement("div");
      p.id = "fpdPop"; p.className = "no-print"; p.setAttribute("role", "dialog"); p.setAttribute("aria-label", "Practitioner number for " + who);
      p.innerHTML = "<b>" + esc(who) + "</b>" + field("Practitioner / MSP #", "number", "numeric") + field("Phone (optional)", "phone", "tel") + field("Fax (optional)", "fax", "tel") +
        '<div class="row"><button type="button" class="sm pri" data-a="save">Save</button><button type="button" class="sm" data-a="cpsbc" title="Copy the name and open the CPSBC directory">Copy name + CPSBC ↗</button></div>' +
        '<div class="row"><button type="button" class="sm" data-a="dsave" title="Save the whole FP directory to fp_directory.json in the toolkit Drive folder">Save list to Drive</button><button type="button" class="sm" data-a="dload">Load from Drive</button><button type="button" class="sm" data-a="close">Close</button></div>' +
        '<div class="mut" data-msg role="status"></div>';
      doc.body.appendChild(p);
      p.style.top = (root.scrollY + rect.bottom + 4) + "px";
      p.style.left = Math.max(8, root.scrollX + Math.min(rect.left, doc.documentElement.clientWidth - 268)) + "px";
      const say = (m) => { p.querySelector("[data-msg]").textContent = m; };
      const val = (k) => p.querySelector('[data-k="' + k + '"]').value;
      const fill = () => { const x = lookup(text) || {}; p.querySelectorAll("[data-k]").forEach((i) => { i.value = x[i.dataset.k] || ""; }); };
      const save = () => { try { upsert(text, { number: val("number"), phone: val("phone"), fax: val("fax") }); refresh(); return true; } catch (e) { say("Not saved: this browser refused local storage."); return false; } };
      const drive = (load_) => {
        if (typeof root.gdToken !== "function" && typeof gdToken !== "function") { say("Google Drive is not available on this page."); return; }
        say(load_ ? "Loading from Drive…" : "Saving to Drive…");
        (load_ ? driveLoad() : driveSave()).then((count) => { if (load_) { fill(); refresh(); } say((load_ ? "Loaded. " : "Saved to Drive. ") + count + " physician(s) in the list."); }).catch((e) => {
          if (e && e.needCid && typeof root.gdCidForm === "function") { close(); root.gdCidForm(() => say("")); return; }
          say((load_ ? "Not loaded: " : "Not saved: ") + ((typeof gdExplain === "function" && gdExplain(e)) || (e && e.message) || e));
        });
      };
      p.addEventListener("click", (e) => {
        const a = e.target.dataset && e.target.dataset.a;
        if (a === "save") { if (save()) close(); }
        else if (a === "cpsbc") {   // both calls stay inside the click, or the browser blocks them
          const cb = root.navigator && root.navigator.clipboard;
          if (cb && cb.writeText) cb.writeText(who).then(() => say("Copied “" + who + "”."), () => say("Copy was blocked. Name: " + who)); else say("Name: " + who);
          root.open(CPSBC, "_blank", "noopener,noreferrer");
        }
        else if (a === "dsave") { if (save()) drive(false); }
        else if (a === "dload") drive(true);
        else if (a === "close") close();
      });
      p.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") { if (save()) close(); } else if (e.key === "Escape") close(); });
      p.querySelector('[data-k="number"]').focus();
    }

    doc.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest("[data-fpd-open]");
      if (b) { e.preventDefault(); open(b); return; }
      const p = doc.getElementById("fpdPop");
      if (p && !p.contains(e.target)) close();
    });
    doc.addEventListener("input", (e) => { if (e.target && e.target.dataset && e.target.dataset.b === "basics.fp") { close(); refresh(); } });
  }

  const api = { KEY, FILE, splitName, normalizeKey, fromHeader, display, sync, load, lookup, upsert, merge, driveSave, driveLoad, chip };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else { root.FPD = api; if (root.document) boot(root.document); }
})(this);
