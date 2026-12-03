/* COPD tab: FEV1 graphs (inline SVG, no libraries, works offline). Classic script, window.CopdGraph + module.exports for Node tests.
   Mode A: population Fletcher-Peto style trajectory for bedside counselling (quit vs continue). Mode B: the patient's own serial FEV1 (L) and the annualized change in mL/yr.
   Rates are round teaching numbers (never-smoker / quitter ~0.35 %pred per year, continuing smoker ~1.1), not patient-specific predictions. UNVERIFIED decision support. */
(function () {
  const A0 = 25, A1 = 85, NORMAL = 0.35, ZONES = [
    { lo: 80, hi: 100, c: "#2e9e5b", t: "≥ 80%: Normal / GOLD 1" }, { lo: 50, hi: 80, c: "#c9b21c", t: "50–79%: Moderate (GOLD 2)" },
    { lo: 30, hi: 50, c: "#e08a1e", t: "30–49%: Severe (GOLD 3, exertional limitation)" }, { lo: 0, hi: 30, c: "#d64545", t: "< 30%: Very Severe (GOLD 4, high risk of respiratory failure / disability)" }];
  const ref = (a) => 100 - NORMAL * (a - A0);
  const quit = (m, a) => m.fev - NORMAL * (a - m.age);
  const cont = (m, a) => m.fev - m.rate * (a - m.age);
  const f1 = (v) => (Math.round(v * 10) / 10).toString();
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  /* age and post-BD FEV1 % pred -> model, or null when either is missing. A age outside 25-85 is clamped for the drawing only. */
  function model(age, fev, rate) {
    age = parseFloat(age); fev = parseFloat(fev); rate = parseFloat(rate) || 1.1;
    if (!isFinite(age) || !isFinite(fev) || age <= 0 || fev <= 0) return null;
    return { age: Math.min(A1, Math.max(A0, age)), realAge: age, fev: Math.min(120, fev), rate: Math.min(2, Math.max(0.5, rate)) };
  }
  /* age at which a line from the patient's dot reaches `lvl` % (null if never before 85; the current age if already at or below it) */
  function crossAge(m, lvl, slope) { if (m.fev <= lvl) return m.age; const a = m.age + (m.fev - lvl) / slope; return a <= A1 ? a : null; }
  function summary(m) {
    const row = (name, slope) => { const a30 = crossAge(m, 30, slope), a50 = crossAge(m, 50, slope); return { name, at85: Math.max(0, m.fev - slope * (A1 - m.age)), a30, a50 }; };
    const q = row("quit", NORMAL), c = row("continue", m.rate), age = (x) => (x == null ? "not before 85" : x <= m.age + 0.01 ? "already there" : "about age " + Math.round(x));
    return { quit: q, cont: c, lines: [`If you continue smoking: FEV1 below 30% ${age(c.a30)}; about ${f1(c.at85)}% at 85.`, `If you quit today: FEV1 below 30% ${age(q.a30)}; about ${f1(q.at85)}% at 85.`] };
  }
  function svgTrajectory(m, opts) {
    opts = opts || {}; const W = 760, H = 440, L = 54, R = 16, T = 14, B = 46, pw = W - L - R, ph = H - T - B;
    const X = (a) => L + ((a - A0) / (A1 - A0)) * pw, Y = (v) => T + (1 - Math.min(100, Math.max(0, v)) / 100) * ph;
    let s = `<svg class="gsvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="FEV1 percent predicted by age: quit smoking versus continue smoking" xmlns="http://www.w3.org/2000/svg" font-family="system-ui,Segoe UI,sans-serif">`;
    ZONES.forEach((z) => { s += `<rect x="${L}" y="${Y(z.hi)}" width="${pw}" height="${Y(z.lo) - Y(z.hi)}" fill="${z.c}" fill-opacity=".17"/>`; });
    [80, 50, 30].forEach((v) => (s += `<line x1="${L}" x2="${L + pw}" y1="${Y(v)}" y2="${Y(v)}" stroke="#888" stroke-opacity=".45" stroke-dasharray="2 4"/>`));
    for (let v = 0; v <= 100; v += 20) s += `<text class="gax" x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
    for (let a = A0; a <= A1; a += 10) s += `<line x1="${X(a)}" x2="${X(a)}" y1="${T + ph}" y2="${T + ph + 4}" stroke="#888"/><text class="gax" x="${X(a)}" y="${T + ph + 18}" text-anchor="middle">${a}</text>`;
    s += `<text class="gax" x="${L + pw / 2}" y="${H - 6}" text-anchor="middle">Age (years)</text><text class="gax" transform="translate(13 ${T + ph / 2}) rotate(-90)" text-anchor="middle">FEV1 (% predicted)</text>`;
    s += `<rect x="${L}" y="${T}" width="${pw}" height="${ph}" fill="none" stroke="#888" stroke-opacity=".6"/>`;
    ZONES.forEach((z) => { const words = z.t.split(": "); s += `<text class="gzone" x="${L + pw - 6}" y="${Y(z.hi) + 15}" text-anchor="end">${esc(words[0])}</text><text class="gzone2" x="${L + pw - 6}" y="${Y(z.hi) + 29}" text-anchor="end">${esc(words[1].replace(/ \(.*$/, "").replace(/,.*$/, ""))}</text>`; });
    s += `<line x1="${X(A0)}" y1="${Y(100)}" x2="${X(A1)}" y2="${Y(ref(A1))}" stroke="#7a8896" stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round"><title>Never-smoker reference: 100% at age 25, about 0.35% per year</title></line>`;
    s += `<text class="glab" x="${X(A0) + 6}" y="${Y(100) + 15}" fill="#5f6c7b">Never-smoker reference</text>`;
    if (m) {
      const eA = (slope) => { const a = m.fev / slope + m.age; return Math.min(A1, a); };
      const cEnd = eA(m.rate), qEnd = A1;
      s += `<line x1="${X(m.age)}" y1="${Y(m.fev)}" x2="${X(qEnd)}" y2="${Y(quit(m, qEnd))}" stroke="#1f9d55" stroke-width="4" stroke-linecap="round"/>`;
      s += `<line x1="${X(m.age)}" y1="${Y(m.fev)}" x2="${X(cEnd)}" y2="${Y(cont(m, cEnd))}" stroke="#d62d2d" stroke-width="4" stroke-dasharray="9 7" stroke-linecap="round"/>`;
      const qy = quit(m, qEnd), cy = cont(m, cEnd), lx = Math.min(X(A1) - 4, X(qEnd));
      s += `<text class="glab" x="${lx}" y="${Y(qy) - 8}" text-anchor="end" fill="#1f9d55" font-weight="700">If you quit today</text>`;
      s += `<text class="glab" x="${Math.min(X(A1) - 4, X(cEnd) + 4)}" y="${Math.min(T + ph - 6, Y(cy) - 8)}" text-anchor="end" fill="#d62d2d" font-weight="700">If you continue smoking</text>`;
      s += `<circle cx="${X(m.age)}" cy="${Y(m.fev)}" r="9" fill="#0b6bcb" stroke="#fff" stroke-width="3"><title>Today: age ${Math.round(m.realAge)}, FEV1 ${f1(m.fev)}% predicted</title></circle>`;
      s += `<text class="glab" x="${X(m.age)}" y="${Y(m.fev) - 15}" text-anchor="middle" font-weight="700">You are here: ${f1(m.fev)}%</text>`;
      s += `<line id="ghv" x1="0" x2="0" y1="${T}" y2="${T + ph}" stroke="#555" stroke-opacity=".55" visibility="hidden"/>`;
    } else s += `<text class="glab" x="${L + pw / 2}" y="${T + ph / 2}" text-anchor="middle">Enter age and post-bronchodilator FEV1 % predicted to draw the patient’s trajectory.</text>`;
    return s + "</svg>";
  }
  /* hover / touch readout: moves a guide line and returns the values at that age */
  function valuesAt(m, a) { a = Math.min(A1, Math.max(m.age, a)); return { age: a, quit: Math.max(0, quit(m, a)), cont: Math.max(0, cont(m, a)) }; }
  function attach(host, m, out) {
    const svg = host.querySelector("svg"), ln = svg && svg.querySelector("#ghv"); if (!svg || !ln || !m) return;
    const move = (ev) => { const r = svg.getBoundingClientRect(), pt = ev.touches ? ev.touches[0] : ev, x = ((pt.clientX - r.left) / r.width) * 760, a = A0 + ((x - 54) / (760 - 54 - 16)) * (A1 - A0);
      if (a < m.age || a > A1) { ln.setAttribute("visibility", "hidden"); out.textContent = ""; return; }
      const v = valuesAt(m, a); ln.setAttribute("x1", 54 + ((v.age - A0) / (A1 - A0)) * (760 - 70)); ln.setAttribute("x2", ln.getAttribute("x1")); ln.setAttribute("visibility", "visible");
      out.textContent = `Age ${Math.round(v.age)}: quit about ${f1(v.quit)}% | continue about ${f1(v.cont)}%`; };
    svg.addEventListener("mousemove", move); svg.addEventListener("touchmove", move, { passive: true }); svg.addEventListener("mouseleave", () => { ln.setAttribute("visibility", "hidden"); out.textContent = ""; });
  }

  /* ---- Mode B: serial FEV1 (L) ---- */
  const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  const DATE_RES = [
    [/\b(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/, (m) => [+m[1], +m[2] - 1, +m[3]]],
    [/\b(\d{1,2})[-\s]([A-Za-z]{3})[a-z]*\.?,?[-\s](\d{4})\b/, (m) => [+m[3], MON[m[2].toLowerCase()], +m[1]]],
    [/\b([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/, (m) => [+m[3], MON[m[1].toLowerCase()], +m[2]]],
    [/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/, (m) => (+m[1] > 12 ? [+m[3], +m[2] - 1, +m[1]] : +m[2] > 12 ? [+m[3], +m[1] - 1, +m[2]] : null)]];
  function parseSerial(text) {
    const pts = [], skipped = [];
    String(text || "").split(/\r?\n|;/).forEach((raw) => {
      const line = raw.trim(); if (!line) return; let d = null, rest = line;
      for (const [re, fn] of DATE_RES) { const m = line.match(re); if (m) { const y = fn(m); if (y && y[1] != null && !isNaN(y[1])) { d = Date.UTC(y[0], y[1], y[2]); rest = line.replace(m[0], " "); break; } } }
      const nm = rest.match(/(?<![A-Za-z\d.])(\d+(?:\.\d+)?)\s*(ml|l)?\b/i); if (!d || !nm || isNaN(d)) { skipped.push(line); return; }
      let v = parseFloat(nm[1]); if (/^ml$/i.test(nm[2] || "") || v >= 20) v /= 1000;
      if (!(v >= 0.2 && v <= 8)) { skipped.push(line); return; }
      pts.push({ t: d, date: new Date(d).toISOString().slice(0, 10), L: Math.round(v * 1000) / 1000 });
    });
    pts.sort((a, b) => a.t - b.t); return { pts, skipped };
  }
  function trend(pts) {
    if (!pts || pts.length < 2) return null; const n = pts.length, yrs = pts.map((p) => (p.t - pts[0].t) / (365.25 * 864e5)), span = yrs[n - 1];
    if (!(span > 0)) return null; const mx = yrs.reduce((a, b) => a + b, 0) / n, my = pts.reduce((a, p) => a + p.L, 0) / n;
    let sxy = 0, sxx = 0; pts.forEach((p, i) => { sxy += (yrs[i] - mx) * (p.L - my); sxx += (yrs[i] - mx) ** 2; });
    const slope = sxx > 0 ? sxy / sxx : 0, mlYr = Math.round(slope * 1000);
    return { slope, mlYr, loss: -mlYr, span, n, b: my - slope * mx, rapid: -mlYr > 50, short: span < 1, yrs };
  }
  function trendText(tr) {
    if (!tr) return "Enter at least two PFT dates with FEV1 in litres.";
    const d = tr.mlYr < 0 ? `Annualized loss ${Math.abs(tr.mlYr)} mL/year` : tr.mlYr > 0 ? `FEV1 rose ${tr.mlYr} mL/year (no decline)` : "No change per year";
    return d + (tr.rapid ? ' — "Rapid Decliner (> 50 mL/yr)"' : "") + ` (${tr.n} tests over ${f1(tr.span)} y)` + (tr.short ? ". Under 1 year of data: treat the slope as unreliable." : ".");
  }
  function svgSerial(pts) {
    const W = 760, H = 340, L = 56, R = 18, T = 16, B = 44, pw = W - L - R, ph = H - T - B;
    let s = `<svg class="gsvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Serial FEV1 in litres over time" xmlns="http://www.w3.org/2000/svg" font-family="system-ui,Segoe UI,sans-serif">`;
    if (!pts || !pts.length) return s + `<text class="glab" x="${W / 2}" y="${H / 2}" text-anchor="middle">Paste PFT dates and FEV1 (L), one per line.</text></svg>`;
    const tr = trend(pts), t0 = pts[0].t, t1 = pts[pts.length - 1].t, span = Math.max(t1 - t0, 30 * 864e5), pad = span * 0.06;
    const ys = pts.map((p) => p.L), lo = Math.max(0, Math.floor((Math.min.apply(0, ys) - 0.3) * 4) / 4), hi = Math.ceil((Math.max.apply(0, ys) + 0.3) * 4) / 4;
    const X = (t) => L + ((t - (t0 - pad)) / (span + 2 * pad)) * pw, Y = (v) => T + (1 - (v - lo) / (hi - lo)) * ph;
    for (let v = lo; v <= hi + 1e-9; v += 0.25) s += `<line x1="${L}" x2="${L + pw}" y1="${Y(v)}" y2="${Y(v)}" stroke="#888" stroke-opacity=".25"/><text class="gax" x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${v.toFixed(2)}</text>`;
    const yrA = new Date(t0).getUTCFullYear(), yrB = new Date(t1).getUTCFullYear(), step = Math.max(1, Math.ceil((yrB - yrA + 1) / 8));
    for (let y = yrA; y <= yrB + 1; y += step) { const t = Date.UTC(y, 0, 1); if (t >= t0 - pad && t <= t1 + pad) s += `<line x1="${X(t)}" x2="${X(t)}" y1="${T + ph}" y2="${T + ph + 4}" stroke="#888"/><text class="gax" x="${X(t)}" y="${T + ph + 18}" text-anchor="middle">${y}</text>`; }
    s += `<text class="gax" transform="translate(13 ${T + ph / 2}) rotate(-90)" text-anchor="middle">FEV1 (L)</text><rect x="${L}" y="${T}" width="${pw}" height="${ph}" fill="none" stroke="#888" stroke-opacity=".6"/>`;
    if (tr) { const f = (t) => tr.b + tr.slope * ((t - t0) / (365.25 * 864e5)); s += `<line x1="${X(t0)}" y1="${Y(f(t0))}" x2="${X(t1)}" y2="${Y(f(t1))}" stroke="${tr.rapid ? "#d62d2d" : "#0b6bcb"}" stroke-width="3" stroke-dasharray="8 6"/>`; }
    s += `<polyline fill="none" stroke="#5f6c7b" stroke-width="1.5" points="${pts.map((p) => X(p.t) + "," + Y(p.L)).join(" ")}"/>`;
    pts.forEach((p) => (s += `<circle cx="${X(p.t)}" cy="${Y(p.L)}" r="6" fill="#0b6bcb" stroke="#fff" stroke-width="2"><title>${p.date}: ${p.L.toFixed(2)} L</title></circle><text class="glab" x="${X(p.t)}" y="${Y(p.L) - 11}" text-anchor="middle">${p.L.toFixed(2)}</text>`));
    return s + "</svg>";
  }
  const api = { A0, A1, NORMAL, ZONES, ref, quit, cont, model, summary, crossAge, svgTrajectory, valuesAt, attach, parseSerial, trend, trendText, svgSerial };
  if (typeof window !== "undefined") window.CopdGraph = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
