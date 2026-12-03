/* Discharge CC Physician Tracker: finds every doctor named in a notebook patient's data (and FHIR Patient.generalPractitioner / Encounter / CareTeam
   practitioners handed in by the caller) and builds the "CC:" line for the discharge summary. Classic script, no DOM: window.CCD + module.exports.
   State lives on the patient: p.ccDoctors = [{name, role, source, selected}] and p.ccRemoved = [names removed by hand, never re-added].
   Keyword rules are unverified decision support; the list is editable. */
(function (root) {
  const SELF = ['Wayne A. Dong'];
  const SPEC = [['Family Physician', /family (?:physician|doctor|medicine|md)|\bPCP\b|primary care|\bGP\b|general practitioner/i], ['Cardiology', /cardiolog/i], ['Nephrology', /nephrolog/i], ['Respirology', /respirolog|pulmonolog|respirologist/i],
    ['GI', /gastroenterolog|\bGI\b|hepatolog/i], ['Infectious Diseases', /infectious disease|\bID\b/i], ['Neurology', /neurolog(?!ical)/i], ['Endocrinology', /endocrin/i], ['Hematology', /h(?:a)?ematolog/i],
    ['Oncology', /oncolog/i], ['Rheumatology', /rheumatolog/i], ['Geriatrics', /geriatric/i], ['Psychiatry', /psychiatr/i], ['Palliative Care', /palliative/i], ['Surgery', /surg(?:ery|eon)/i],
    ['Orthopedics', /orthop(?:a)?edic|\bortho\b/i], ['Urology', /urolog/i], ['Neurosurgery', /neurosurg/i], ['ICU', /\bICU\b|critical care|intensiv/i], ['Physiatry', /physiatr/i], ['Nephrology', /\brenal\b/i]];
  const STOP = /^(?:Dr|Doctor|MD|The|And|Who|Was|Has|Is|Will|On|In|To|For|Of|At|By|Said|Saw|Seen|Aware|Agrees|Suggests|Recommends|Recs|Note|Notes|Team|Service|Clinic|Following|Called|Consulted|Consult|Consultant|Family|Physician|Doctor|Primary|Care|None|Nil|Unknown|Re|Please|Will|Also|Pending|Today|Tomorrow|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Cardiology|Nephrology|Respirology|Gastroenterology|Hepatology|Neurology|Endocrinology|Hematology|Oncology|Rheumatology|Geriatrics|Psychiatry|Palliative|Surgery|Orthopedics|Ortho|Urology|Neurosurgery|ICU|GI|ID|PCP|GP|FP|MRP|CCU|Physiatry|Medicine|Hospital|Centre|Center|Health)$/;
  const NAME = /(?:[A-Z]\.|[A-Z][A-Za-z'’\-]+)(?:\s+(?:[A-Z]\.|[A-Z][A-Za-z'’\-]+)){0,2}/;
  const LABELS = /\b(PCP|GP|FP|MRP|family (?:physician|doctor|MD)|primary care (?:physician|provider)|consulted|consultants?|attending|referring (?:physician|doctor|MD)|follow(?:ed)?[- ]?up with|seen by|discussed with|cc)\b\s*[:\-–—]?\s*(?:with\s+)?(?:Dr\.?\s*)?/ig;
  const clean = (s) => { const w = String(s || '').replace(/[,;.]+$/, '').trim().split(/\s+/), out = []; for (const t of w) { if (STOP.test(t.replace(/[.,;:)]+$/, ''))) break; out.push(t.replace(/[,;:)]+$/, '')); } return out.join(' ').trim(); };
  const lastOf = (n) => { const t = String(n || '').toLowerCase().replace(/^dr\.?\s*/, '').replace(/[^a-z'’\- ]/g, ' ').trim().split(/\s+/).filter((x) => x.length > 1 || false); return t.length ? t[t.length - 1] : ''; };
  const firstOf = (n) => { const t = String(n || '').replace(/^dr\.?\s*/i, '').trim().split(/\s+/); return t.length > 1 ? t[0][0].toLowerCase() : ''; };
  const same = (a, b) => { const la = lastOf(a), lb = lastOf(b); if (!la || la !== lb) return false; const fa = firstOf(a), fb = firstOf(b); return !fa || !fb || fa === fb; };
  const isSelf = (n, selfNames) => (SELF.concat(selfNames || [])).some((s) => s && same(n, s));
  const pretty = (n) => 'Dr. ' + String(n || '').replace(/^dr\.?\s*/i, '').trim();
  function roleNear(line, idx, len) {
    const lo = Math.max(0, idx - 70), win = line.slice(lo, idx + len + 70); let best = null;
    SPEC.forEach(([r, re]) => { const g = new RegExp(re.source, re.flags.replace('g', '') + 'g'); let m; while ((m = g.exec(win))) { const d = Math.abs(lo + m.index - idx); if (!best || d < best.d) best = { r, d }; if (m.index === g.lastIndex) g.lastIndex++; } });
    return best ? best.r : '';
  }
  const labelRole = (lab) => /pcp|gp|fp|family|primary/i.test(lab) ? 'Family Physician' : /mrp|attending/i.test(lab) ? 'Attending (MRP)' : '';
  /* doctors named in one block of text: [{name, role}] */
  function fromText(text, selfNames) {
    const out = [], add = (name, role) => { name = clean(name); if (!name || lastOf(name).length < 2 || isSelf(name, selfNames)) return; out.push({ name, role: role || '' }); };
    String(text || '').split(/\n/).forEach((line) => {
      if (!line.trim()) return;
      const dr = /\bDr\.?\s+((?:[A-Z]\.|[A-Z][A-Za-z'’\-]+)(?:\s+(?:[A-Z]\.|[A-Z][A-Za-z'’\-]+)){0,2})/g; let m;
      while ((m = dr.exec(line))) add(m[1], roleNear(line, m.index, m[0].length));
      LABELS.lastIndex = 0;
      while ((m = LABELS.exec(line))) {
        const tail = line.slice(m.index + m[0].length), nm = tail.match(/^(?:[A-Z]\.|[A-Z][A-Za-z'’\-]+)(?:\s+(?:[A-Z]\.|[A-Z][A-Za-z'’\-]+)){0,2}/);
        if (nm && clean(nm[0])) add(nm[0], labelRole(m[1]) || roleNear(line, m.index, m[0].length));
        if (m.index === LABELS.lastIndex) LABELS.lastIndex++;
      }
    });
    return out;
  }
  const strs = (o, depth) => { depth = depth || 0; if (o == null || depth > 3) return ''; if (typeof o === 'string') return o; if (Array.isArray(o)) return o.map((x) => strs(x, depth + 1)).join('\n'); if (typeof o === 'object') return Object.keys(o).map((k) => strs(o[k], depth + 1)).join('\n'); return ''; };
  /* every doctor in the patient's inputs and (optionally) fhir = [{name, role, source}] */
  function scan(p, opt) {
    opt = opt || {}; const self = opt.selfNames || [], found = [];
    const push = (src, text) => fromText(text, self).forEach((d) => found.push({ name: d.name, role: d.role, source: src }));
    const a = p.admission || {}, b = p.basics || {}, d = p.discharge || {};
    (opt.fhir || []).forEach((x) => { if (x && x.name && !isSelf(x.name, self)) found.push({ name: clean(String(x.name).replace(/^dr\.?\s*/i, '')) || String(x.name), role: x.role || '', source: x.source || 'FHIR' }); });
    push('Admission note', a.raw);
    Object.keys(p).filter((k) => /nurs/i.test(k)).forEach((k) => push('Nursing note', strs(p[k])));
    push('Nursing note', strs(b.nursing));
    (p.notes || []).forEach((n) => push('Daily note', n && n.text)); push('Daily note', p.noteDraft && p.noteDraft.text);
    (p.consults || []).forEach((c) => {
      if (!c) return;
      const nm = clean(String(c.consultant || '').replace(/^dr\.?\s*/i, ''));
      if (nm && !isSelf(nm, self) && lastOf(nm).length > 1) found.push({ name: nm, role: c.service && c.service !== 'Other' ? c.service : '', source: 'Consult' });
      push('Consult', [c.question, c.followup, c.text, strs(c.recs)].join('\n'));
    });
    (a.problems || []).forEach((x) => x && push('Problems', [x.text, x.plan, x.course, x.admPlan].join('\n')));
    (p.tasks || []).forEach((t) => t && push('To-do', t.text));
    push('Discharge', [d.diagnosis, d.barriers, d.fuText, strs(d.followup), strs(d.custom)].join('\n'));
    if (b.fp) { const nm = clean(String(b.fp).replace(/^dr\.?\s*/i, '').split(/[,(;\n]/)[0]); if (nm && /^[A-Z]/.test(nm) && !isSelf(nm, self) && lastOf(nm).length > 1) found.push({ name: nm, role: 'Family Physician', source: 'Basics' }); }
    String(b.consultants || '').split(/\n/).forEach((l) => { const m = l.match(/^\s*([^—\-:]+?)\s*[—\-:]\s*(?:Dr\.?\s*)?((?:[A-Z]\.|[A-Z][A-Za-z'’\-]+)(?:\s+(?:[A-Z]\.|[A-Z][A-Za-z'’\-]+))?)\s*$/); if (m && clean(m[2]) && !isSelf(m[2], self)) found.push({ name: clean(m[2]), role: (SPEC.find((s) => s[1].test(m[1])) || [m[1].trim()])[0], source: 'Basics' }); });
    push('Basics', [b.consultants, b.contacts].join('\n'));
    return found;
  }
  /* add newly found doctors to the saved list: dedupe, fill blank roles, never re-add ones removed by hand, never drop manual edits */
  function merge(p, found, selfNames) {
    p.ccDoctors = Array.isArray(p.ccDoctors) ? p.ccDoctors : []; p.ccRemoved = Array.isArray(p.ccRemoved) ? p.ccRemoved : []; let changed = false;
    found.forEach((f) => {
      if (!f || !f.name || isSelf(f.name, selfNames)) return;
      const ex = p.ccDoctors.find((x) => same(x.name, f.name));
      if (ex) { if (!ex.role && f.role) { ex.role = f.role; changed = true; } if (String(f.name).length > String(ex.name).length && !ex.edited && same(ex.name, f.name) && String(f.name).toLowerCase().indexOf(String(ex.name).toLowerCase()) >= 0) { ex.name = f.name; changed = true; } return; }
      if (p.ccRemoved.some((r) => same(r, f.name))) return;
      p.ccDoctors.push({ name: f.name, role: f.role || '', source: f.source || '', selected: true }); changed = true;
    });
    const before = p.ccDoctors.length; p.ccDoctors = p.ccDoctors.filter((x) => x && x.name && !isSelf(x.name, selfNames)); if (p.ccDoctors.length !== before) changed = true;
    return changed;
  }
  const refresh = (p, opt) => merge(p, scan(p, opt), (opt || {}).selfNames);
  function add(p, name, role) { name = String(name || '').replace(/^dr\.?\s*/i, '').trim(); if (!name) return false; p.ccDoctors = p.ccDoctors || []; if (p.ccDoctors.some((x) => same(x.name, name))) return false; p.ccRemoved = (p.ccRemoved || []).filter((r) => !same(r, name)); p.ccDoctors.push({ name, role: role || '', source: 'Manual', selected: true }); return true; }
  function remove(p, i) { const x = (p.ccDoctors || [])[i]; if (!x) return; if (x.source !== 'Manual') { p.ccRemoved = p.ccRemoved || []; p.ccRemoved.push(x.name); } p.ccDoctors.splice(i, 1); }
  /* "CC: Dr. Smith (Family Physician), Dr. Lee (Cardiology)" or '' when nobody is ticked */
  function format(list) { const sel = (list || []).filter((x) => x && x.selected && x.name); return sel.length ? 'CC: ' + sel.map((x) => pretty(x.name) + (x.role ? ' (' + x.role + ')' : '')).join(', ') : ''; }
  const stripCC = (text) => String(text || '').replace(/\s*\n+CC:[^\n]*\s*$/, '');
  const DCKW = /\bdischarge(?:d|s)?\b|\bd\/c\b|\bdischarge summary\b/i;
  /* true when To-do (open items) or the latest daily notes / today's draft mention discharge */
  function dischargeSoon(p) {
    const notes = (p.notes || []).slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 3).map((n) => n && n.text);
    return (p.tasks || []).some((t) => t && !t.done && DCKW.test(t.text || '')) || notes.concat([p.noteDraft && p.noteDraft.text]).some((t) => DCKW.test(t || ''));
  }
  const api = { scan, fromText, merge, refresh, add, remove, format, stripCC, dischargeSoon, same, pretty, isSelf, SELF };
  root.CCD = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
