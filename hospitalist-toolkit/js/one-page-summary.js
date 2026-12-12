/* One-Page Summary tab logic (classic script, no DOM): window.OPS + module.exports.
   Turns already-extracted notebook data into 5 plain-text topic sections and keeps the per-card collapsed state
   on the patient (p.summaryCollapsed = {meds:true,...}). The UI wiring is in tools/round/index.html (VIEWS.summary). */
(function (root) {
  const KEYS = ['meds', 'labs', 'imaging', 'problems', 'pmhx'];
  const TITLES = { meds: 'Medications', labs: 'Latest Labs', imaging: 'Imaging', problems: 'Problem List', pmhx: 'PMHx' };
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
  function problemLines(probs) {
    return (probs || []).filter((x) => x && x.text && x.status !== 'Resolved').map((x) => plain(x.text) + (x.plan ? ' - ' + trunc(x.plan, 140) : ''));
  }
  /* data = {meds, labs:[{text,abn}], imaging, problems, pmhx:[string]} */
  function build(data) {
    data = data || {};
    const raw = { meds: medLines(data.meds), labs: labLines(data.labs), imaging: imagingLines(data.imaging), problems: problemLines(data.problems), pmhx: (data.pmhx || []).map(plain).filter(Boolean) };
    return KEYS.map((k) => ({ key: k, title: TITLES[k], count: raw[k].length, lines: raw[k].length ? cap(raw[k], MAX[k]) : ['None recorded'] }));
  }
  function text(sections, header) {
    const out = [];
    if (header) out.push(plain(header));
    sections.forEach((s) => { out.push(''); out.push(s.title.toUpperCase() + (s.count ? ' (' + s.count + ')' : '')); s.lines.forEach((l) => out.push(s.count ? '- ' + l : l)); });
    return out.join('\n').replace(/^\n/, '').replace(/[`*#]/g, '');
  }
  const isCollapsed = (p, k) => !!(p && p.summaryCollapsed && p.summaryCollapsed[k]);
  function toggle(p, k) { p.summaryCollapsed = p.summaryCollapsed || {}; p.summaryCollapsed[k] = !p.summaryCollapsed[k]; return p.summaryCollapsed[k]; }
  function setAll(p, collapsed) { p.summaryCollapsed = {}; KEYS.forEach((k) => { p.summaryCollapsed[k] = !!collapsed; }); }
  const api = { KEYS, TITLES, plain, build, text, isCollapsed, toggle, setAll };
  root.OPS = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
