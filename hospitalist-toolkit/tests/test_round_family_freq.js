// Call-family reminder frequency: famFreqOf / famDue / famSync threshold (functions cut out of tools/round/index.html)
const fs = require('fs'), html = fs.readFileSync(__dirname + '/../tools/round/index.html', 'utf8');
const cut = (a, b) => html.slice(html.indexOf(a), html.indexOf(b));
const dn = (s) => Math.floor(Date.parse(s + 'T00:00:00Z') / 864e5);
const src = 'const dnum=' + '(s)=>{const m=/^\\d{4}-\\d{2}-\\d{2}/.exec(s||"");return m?Math.floor(Date.parse(m[0]+"T00:00:00Z")/864e5):null;};\n'
  + html.slice(html.indexOf('function addDays('), html.indexOf('\n', html.indexOf('function addDays('))) + '\n'
  + html.slice(html.indexOf('function diff('), html.indexOf('\n', html.indexOf('function diff('))) + '\n'
  + cut('function famFreqOf(', 'function famBadge(');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const T = '2026-12-21';
const A = new Function('todayStr', 'fmt', src + '\nreturn {famFreqOf,famDue};')(() => T, (d) => d);
ok(A.famFreqOf({}) === 0 && A.famDue({ status: 'active', admitDate: '2026-12-01' }).off, 'default Off / as needed, never overdue');
ok(A.famFreqOf({ famFreq: 2 }) === 2, 'saved interval kept');
ok(A.famFreqOf({ famFreq: 0 }) === 0 && A.famDue({ status: 'active', famFreq: 0 }).off, 'Off = no reminder');
let d = A.famDue({ status: 'active', famFreq: 2, lastFamilyUpdateDate: '2026-12-21' }); ok(d.late === -2 && d.cls === '' && /Next family call/.test(d.text), 'called today -> next in 2 days');
d = A.famDue({ status: 'active', famFreq: 2, lastFamilyUpdateDate: '2026-12-19' }); ok(d.late === 0 && d.cls === 'amb' && d.text === 'Family call due today', 'due today = amber');
d = A.famDue({ status: 'active', famFreq: 1, lastFamilyUpdateDate: '2026-12-18' }); ok(d.late === 2 && d.cls === 'red' && /overdue by 2 days/.test(d.text), 'overdue = red');
d = A.famDue({ status: 'active', famFreq: 7, admitDate: '2026-12-20' }); ok(d.late === -6, 'weekly, admit date used until first call');
ok(A.famDue({ status: 'discharged', famFreq: 2, admitDate: '2026-12-01' }) === null, 'inactive patient: none');
process.exit(bad ? 1 : 0);
