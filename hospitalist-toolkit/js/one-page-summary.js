/* One-Page Summary tab logic (classic script, no DOM): window.OPS + module.exports.
   Turns already-extracted notebook data into 5 plain-text topic sections and keeps the per-card collapsed state
   on the patient (p.summaryCollapsed = {meds:true,...}). The UI wiring is in tools/round/index.html (VIEWS.summary). */
(function (root) {
  const KEYS = ['meds', 'labs', 'imaging', 'problems', 'pmhx'];
  const TITLES = { meds: 'Medications', labs: 'Latest Labs', imaging: 'Imaging', problems: 'Problems', pmhx: 'PMHx' };
  const MAX = { meds: 30, labs: 24, imaging: 6, problems: 15, pmhx: 20 };
  /* plain text only: no markdown symbols */
  const plain = (s) => String(s == null ? '' : s).replace(/[`*#]/g, '').replace(/\s+/g, ' ').trim();
  const trunc = (s, n) => { s = plain(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const cap = (arr, n) => (arr.length > n ? arr.slice(0, n).concat(['+' + (arr.length - n) + ' more']) : arr);
  function medLines(meds) {
    return (meds || []).filter((m) => m && m.name).map((m) => {
      const held = /hold|held|stop|discontinu/i.test(m.dc || '') && m.dc !== 'Continue';
      return plain(m.name + (m.dose ? ' ' + m.dose : '') + (m.route ? ' ' + m.route : '') + (m.freq ? ' ' + String(m.freq).replace(/,?\s*Start:.*$/i, '') : '') + (m.prn && !/prn/i.test(m.freq || '') ? ' PRN' : '') + (held ? ' (' + m.dc + ')' : ''));
    });
  }
  /* labs: [{text, abn}] -> abnormal first */
  function labLines(labs) {
    const l = (labs || []).filter((x) => x && x.text);
    return l.filter((x) => x.abn).concat(l.filter((x) => !x.abn)).map((x) => plain(x.text));
  }
  function imagingLines(img) {
    return (img || []).slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).map((x) =>
      plain((x.date ? x.date + ' ' : '') + (x.exam || x.mod || 'Imaging') + ': ' + trunc(x.impression || x.text || 'no impression recorded', 200)));
  }
  /* One-liner: p.oneLiner wins; else the first sentence (or ~140 chars cut at a word boundary) of the problem's details (plan, then course). */
  const LINER_MAX = 140;
  function autoOneLiner(x) {
    let t = plain((x && (x.plan || x.course || x.admPlan)) || '').replace(/^(plan|course)\s*:\s*/i, '');
    if (!t) return '';
    const m = t.match(/^.*?[.!?](?=\s|$)/);
    if (m && m[0].length <= LINER_MAX) return m[0].replace(/[.;:,\s]+$/, '');
    if (t.length <= LINER_MAX) return t.replace(/[.;:,\s]+$/, '');
    let cut = t.slice(0, LINER_MAX + 1);
    const sp = cut.lastIndexOf(' ');
    cut = sp > 40 ? cut.slice(0, sp) : t.slice(0, LINER_MAX);
    return cut.replace(/[\s.,;:\-–—]+$/, '') + '…';
  }
  const oneLiner = (x) => plain(x && x.oneLiner) || autoOneLiner(x);
  /* linked meds: x.linkedMedIds matched against med.id, else the med's list position or lower-case name */
  function linkedMeds(x, meds) {
    const ids = (x && x.linkedMedIds) || [];
    if (!ids.length) return [];
    const keys = ids.map((i) => String(i).toLowerCase());
    const out = [];
    (meds || []).forEach((m, i) => {
      if (!m || !m.name) return;
      const byId = m.id != null && keys.indexOf(String(m.id).toLowerCase()) >= 0;
      const byPos = m.id == null && keys.indexOf(String(i)) >= 0;
      if (byId || byPos || keys.indexOf(String(m.name).toLowerCase()) >= 0) out.push(m);
    });
    return out;
  }
  function linkedMedText(x, meds) {
    return linkedMeds(x, meds).map((m) => {
      const mk = /hold|held/i.test(m.dc || '') ? ' (held)' : /stop|discontinu|dc/i.test(m.dc || '') && m.dc !== 'Continue' ? " (DC'd)" : '';
      return plain(m.name + (m.dose ? ' ' + m.dose : '') + (m.route && !/^oral$/i.test(m.route) ? ' ' + m.route : '') + (m.freq ? ' ' + String(m.freq).replace(/,?\s*Start:.*$/i, '') : '')) + mk;
    });
  }
  /* items for the Problems block: [{idx, status, title, liner, auto, meds:[text]}] (resolved problems skipped) */
  function problemItems(probs, meds, opts) {
    opts = opts || {};
    const on = opts.liners !== false;
    const out = [];
    (probs || []).forEach((x, idx) => {
      if (!x || !x.text || x.status === 'Resolved') return;
      out.push({ idx, status: plain(x.status || 'Active'), title: plain(x.text), liner: on ? oneLiner(x) : '', auto: !plain(x.oneLiner), meds: on ? linkedMedText(x, meds) : [] });
    });
    return out;
  }
  function problemLine(it) { return '[' + it.status + '] ' + it.title + (it.liner ? ' — ' + it.liner : '') + (it.meds.length ? ' | Meds: ' + it.meds.join('; ') : ''); }
  function problemLines(probs, meds, opts) { return problemItems(probs, meds, opts).map(problemLine); }
  /* data = {meds, labs:[{text,abn}], imaging, problems, pmhx:[string]} */
  function build(data) {
    data = data || {};
    const raw = { meds: medLines(data.meds), labs: labLines(data.labs), imaging: imagingLines(data.imaging), problems: problemLines(data.problems, data.meds, data.opts), pmhx: (data.pmhx || []).map(plain).filter(Boolean) };
    return KEYS.map((k) => ({ key: k, title: TITLES[k], count: raw[k].length, lines: raw[k].length ? cap(raw[k], MAX[k]) : ['None recorded'] }));
  }
  /* toggle state: p.summaryLiners === false means off; default ON */
  const linersOn = (p) => !(p && p.summaryLiners === false);
  function text(sections, header) {
    const out = [];
    if (header) out.push(plain(header));
    sections.forEach((s) => { out.push(''); out.push(s.title.toUpperCase() + (s.count ? ' (' + s.count + ')' : '')); s.lines.forEach((l) => out.push(s.count ? '- ' + l : l)); });
    return out.join('\n').replace(/^\n/, '').replace(/[`*#]/g, '');
  }
  const isCollapsed = (p, k) => !!(p && p.summaryCollapsed && p.summaryCollapsed[k]);
  function toggle(p, k) { p.summaryCollapsed = p.summaryCollapsed || {}; p.summaryCollapsed[k] = !p.summaryCollapsed[k]; return p.summaryCollapsed[k]; }
  function setAll(p, collapsed) { p.summaryCollapsed = {}; KEYS.forEach((k) => { p.summaryCollapsed[k] = !!collapsed; }); }
  const api = { problemItems, problemLine, oneLiner, autoOneLiner, linkedMeds, linkedMedText, linersOn, KEYS, TITLES, plain, build, text, isCollapsed, toggle, setAll };
  root.OPS = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
