const assert=require('assert'),LS=require('../js/living-status.js');
let r=LS.parse('Living with her husband');assert.strictEqual(r.label,'Spouse');assert.strictEqual(r.snippet,'Living with her husband');
assert.strictEqual(LS.parse('Lives alone').label,'Lives alone');
assert.strictEqual(LS.parse('Lives\u00A0alone in a ground-floor apartment').label,'Lives alone');
assert.strictEqual(LS.parse('Widowed, lives alone, daughter nearby').label,'Lives alone');
assert.strictEqual(LS.parse('Married, retired teacher').label,'Married');
assert.strictEqual(LS.parse('Lives with partner').label,'Partner');
assert.strictEqual(LS.parse('Lives in assisted living').label,'Facility');
assert.strictEqual(LS.parse('Daughter visits daily').label,'Family');
assert.strictEqual(LS.parse('Not married. Lives alone').label,'Lives alone');
assert.strictEqual(LS.parse('Divorced, ex-husband in Calgary'),null);
assert.strictEqual(LS.parse('Walks alone with a cane'),null);          // bare "alone" is not a living cue
assert.strictEqual(LS.parse('Family history of CAD'),null);
assert.strictEqual(LS.parse('Johnson, independent in ADLs'),null);
assert.strictEqual(LS.parse('No social concerns'),null);
// patient state: baseline text -> chip, persisted on the patient; "?" case = null view
const p={baseline:{raw:'Living with her husband',living:''},admission:{raw:''}};
let v=LS.sync(p);assert.strictEqual(v.label,'Spouse');assert(/Living with her husband/.test(v.tip));
assert.strictEqual(p.livingSituation.label,'Spouse');
const q=JSON.parse(JSON.stringify({patients:[p]})).patients[0];assert.strictEqual(LS.view(q).label,'Spouse'); // survives JSON (localStorage / Drive)
assert.strictEqual(LS.sync({baseline:{raw:''},admission:{raw:'HPI: chest pain'}}),null);
// manual override wins and survives re-parse
LS.setManual(p,'Lives with son');assert.strictEqual(LS.view(p).label,'Lives with son');p.baseline.raw='Lives alone';LS.sync(p);
assert.strictEqual(LS.view(p).label,'Lives with son');assert.strictEqual(p.livingSituation.label,'Lives alone');
LS.setManual(p,'');assert.strictEqual(LS.view(p).label,'Lives alone');
// admission-note fallback; dropdown value
assert.strictEqual(LS.sync({baseline:{},admission:{raw:'PMH: HTN\nSocial: lives alone, widowed'}}).label,'Lives alone');
assert.strictEqual(LS.sync({baseline:{living:'With spouse/partner'},admission:{}}).label,'Spouse');
// page wiring: "?" only when no contact and no chip; chip shown with contacts
const h=require('fs').readFileSync(__dirname+'/../tools/round/index.html','utf8');
const k=h.indexOf('function lsChip');const seg=h.slice(k,h.indexOf('/* ---- Family update check',k));
assert(/chip\?'<div>'\+chip\+'<\/div>':'<span class="flag amb"/.test(seg));
assert(/LS\.sync\)/.test(h)||/forEach\(LS\.sync\)/.test(h));
console.log('living-status ok');
