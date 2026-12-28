/* The Meds window (tools/round/meds-popout.html, opened by "Open Meds" in the Rounding notebook). Every change re-reads the stored notebook
   ('rounding-notebook-v1'), edits only this patient's med list and writes it back; the notebook reloads on the 'storage' event, and so does this page. */
(function (root) {
  "use strict";
  const KEY = "rounding-notebook-v1";
  const MA = root.MedAct || (typeof require === "function" ? require("./med-actions.js") : null);
  const POP = {};
  const isHomeG = (g) => /home|documented|prescri|outpatient/i.test(g || "");
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

  POP.sections = (meds) => { const S = [["active", "Active: inpatient", []], ["home", "Active: home", []], ["held", "Held", []], ["stopped", "Stopped", []]];
    (meds || []).forEach((m) => { if (!m) return; const s = MA.status(m); S[s === "held" ? 2 : s === "stopped" ? 3 : isHomeG(m.group) ? 1 : 0][2].push(m); });
    return S.map((x) => ({ key: x[0], title: x[1], meds: x[2] })); };

  /* read-modify-write: fn(patient) returns a falsy value to leave the notebook untouched */
  POP.update = function (storage, pid, fn) {
    let S; try { S = JSON.parse(storage.getItem(KEY)); } catch (e) { return null; }
    const p = S && (S.patients || []).find((x) => x && x.id === pid); if (!p) return null;
    const r = fn(p); if (!r) return null;
    S.savedAt = Date.now(); storage.setItem(KEY, JSON.stringify(S)); return r;
  };

  POP.mount = function (win) {
    const doc = win.document, $ = (i) => doc.getElementById(i), pid = new win.URLSearchParams(win.location.search).get("pid") || "";
    let open = { id: null, mode: "" }, stale = false; const closed = {};
    const el = (tag, text, cls) => { const e = doc.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
    const btn = (label, fn) => { const b = el("button", label); b.type = "button"; b.addEventListener("click", fn); return b; };
    const say = (t) => { $("st").textContent = t; };
    function change(fn) { let r = null; try { r = POP.update(win.localStorage, pid, fn); } catch (e) { say("Could not save in this browser."); } render(); return r; }
    function toast(rec) {
      const old = $("medUndo"); if (old) old.remove(); const t = el("div", MA.done(rec) + " "); t.id = "medUndo";
      t.appendChild(btn("Undo", () => { change((p) => MA.undo(p, rec)); t.remove(); })); doc.body.appendChild(t); win.setTimeout(() => t.remove(), 9000);
    }
    function act(m, action, opts) { open = { id: null, mode: "" }; const rec = change((p) => MA.apply(p, { id: m.id }, action, opts, today())); if (rec) toast(rec); else { render(); say("That medication is no longer on the list."); } }
    function form(m, mode) {
      const f = el("form"), F = {};
      (mode === "edit" ? ["name", "dose", "route", "freq", "group"] : ["dose", "freq"]).forEach((k) => { const i = el("input"); i.value = m[k] || ""; i.placeholder = k === "freq" ? "Frequency" : k[0].toUpperCase() + k.slice(1); i.setAttribute("aria-label", i.placeholder); F[k] = i; f.appendChild(i); });
      const ok = el("button", mode === "edit" ? "Save" : "Save increase"); ok.type = "submit"; f.appendChild(ok);
      f.appendChild(btn("Cancel", () => { open = { id: null, mode: "" }; render(); }));
      f.addEventListener("submit", (e) => { e.preventDefault(); const v = {}; Object.keys(F).forEach((k) => { v[k] = F[k].value.trim(); });
        if (mode === "increase") { if (v.dose === (m.dose || "") && v.freq === (m.freq || "")) { say("Change the dose or frequency first."); return; } act(m, "increase", v); return; }
        if (!v.name) { say("Name is required."); return; }
        open = { id: null, mode: "" };
        change((p) => { const x = MA.matches(p, { id: m.id })[0]; if (!x) return null; if (["dose", "route", "freq"].some((k) => (x[k] || "") !== v[k])) x.edited = true; Object.assign(x, v); x.nameSet = true; return true; }); });
      return f;
    }
    function row(m) {
      const d = el("div", null, "med"), s = MA.status(m);
      d.appendChild(el("span", m.name || "(no name)", "nm"));
      const pr = win.MedPricing && win.MedPricing.estimate(m); if (pr) { const t = el("span", pr.text, "medprice"); t.title = pr.title; d.appendChild(t); }
      if (s !== "active") d.appendChild(el("span", s.toUpperCase(), "badge " + s));
      d.appendChild(el("span", " " + [m.dose, m.route, m.freq].filter(Boolean).join(" ") + (m.prn ? " PRN" : "") + (m.group ? "  ·  " + m.group : "")));
      if (m.why) d.appendChild(el("div", m.why, "why"));
      if (open.id === m.id) { d.appendChild(form(m, open.mode)); return d; }
      const r = el("div", null, "row"), show = (mode) => () => { open = { id: m.id, mode }; render(); };
      r.appendChild(btn("Edit", show("edit")));
      if (s === "active") r.appendChild(btn("Hold", () => act(m, "hold")));
      else r.appendChild(btn("Resume", () => act(m, "resume")));
      if (s !== "stopped") r.appendChild(btn("Stop", () => act(m, "stop")));
      r.appendChild(btn("Increase", show("increase")));
      r.appendChild(btn("Remove", () => act(m, "remove")));
      d.appendChild(r); return d;
    }
    function render() {
      stale = false; let S = null; try { S = JSON.parse(win.localStorage.getItem(KEY)); } catch (e) {}
      const p = S && (S.patients || []).find((x) => x && x.id === pid), box = $("lists"); box.textContent = "";
      if (!p) { $("who").textContent = "Patient not found"; say("This patient is not in the Rounding notebook."); $("addBox").hidden = true; return; }
      if (((p.admission && p.admission.meds) || []).some((m) => m && !m.id)) POP.update(win.localStorage, pid, (q) => { MA.ensureIds(q); Object.assign(p, q); return true; });
      const label = (p.room ? p.room + " · " : "") + (p.name || "Unnamed"); $("who").textContent = label; doc.title = label + " — Med list"; $("addBox").hidden = false;
      POP.sections(p.admission && p.admission.meds).forEach((sec) => {
        const d = el("details"); d.open = !closed[sec.key]; d.addEventListener("toggle", () => { closed[sec.key] = !d.open; });
        d.appendChild(el("summary", sec.title + " (" + sec.meds.length + ")"));
        if (sec.meds.length) sec.meds.forEach((m) => d.appendChild(row(m))); else d.appendChild(el("div", "None", "med none"));
        box.appendChild(d);
      });
    }
    $("add").addEventListener("submit", (e) => {
      e.preventDefault(); const f = e.target, g = (k) => f.elements[k].value.trim(); if (!g("name")) return;
      const m = { name: g("name"), dose: g("dose"), route: g("route"), freq: g("freq"), prn: f.elements.prn.checked, group: g("group"), cls: [], dc: "Continue", added: true, nameSet: true };
      if (!isHomeG(m.group)) m.startDate = today();
      if (change((p) => { p.admission = p.admission || {}; (p.admission.meds = p.admission.meds || []).push(m); MA.ensureIds(p); return true; })) { f.reset(); say("Added " + m.name); }
    });
    /* do not redraw under the cursor while a row form is being typed in */
    const typing = () => { const a = doc.activeElement; return !!(a && a.tagName === "INPUT" && a.closest && a.closest("#lists")); };
    if (win.MedPricing) win.MedPricing.load("../../data/bc_med_prices.json", () => { if (typing()) stale = true; else render(); });
    win.addEventListener("storage", (e) => { if (e.key !== KEY && e.key !== null) return; if (typing()) { stale = true; return; } render(); });
    doc.addEventListener("focusout", () => { if (stale) win.setTimeout(() => { if (!typing()) render(); }, 60); });
    render();
    return { render };
  };

  root.MedsPop = POP; if (typeof module !== "undefined" && module.exports) module.exports = POP;
})(typeof window !== "undefined" ? window : globalThis);
