const assert=require('assert'),fs=require('fs'),PP=require('../js/patient-phone.js');
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
assert.strictEqual(PP.format('250-555-0199'),'(250) 555-0199');
assert.strictEqual(PP.format('1 (250) 555\u00A00199'),'(250) 555-0199');
assert.strictEqual(PP.format('250.555.0199 x12'),'(250) 555-0199 x12');
assert.strictEqual(PP.format('555-0199'),'555-0199');assert.strictEqual(PP.format('abc'),'abc');assert.strictEqual(PP.format(''),'');
// (b) tel: strips non-numeric characters
assert.strictEqual(PP.tel('(250) 555-0199'),'tel:2505550199');
assert.strictEqual(PP.tel('+1 250-555-0199'),'tel:+12505550199');
assert.strictEqual(PP.tel('(250) 555-0199 x12'),'tel:2505550199;ext=12');
assert.strictEqual(PP.tel(''),'');
// (a) renders under the name once edited; empty shows the tiny add link
let p={name:'Doe, J',phone:''};
assert(/\+ phone/.test(PP.html(p,esc,"ppEdit('1')")));assert.strictEqual(PP.html(p,esc),'');
p.phone=PP.format('250-555-0199');const h=PP.html(p,esc);
assert(/href="tel:2505550199"/.test(h)&&/\(250\) 555-0199/.test(h));
// FHIR Patient.telecom (phone only, home first)
assert.strictEqual(PP.fromTelecom([{system:'email',value:'a@b.c'},{system:'phone',use:'mobile',value:'778 555 0100'},{system:'phone',use:'home',value:'250-555-0199'}]),'(250) 555-0199');
assert.strictEqual(PP.fromTelecom([{system:'phone',use:'mobile',value:'778 555 0100'}]),'(778) 555-0100');
assert.strictEqual(PP.fromTelecom([{system:'email',value:'x'}]),'');assert.strictEqual(PP.fromTelecom(),'');
// (c) persists across reload / Drive sync (plain JSON field on the patient)
const S2=JSON.parse(JSON.stringify({patients:[Object.assign({},p,{phoneManual:true})]}));
assert.strictEqual(S2.patients[0].phone,'(250) 555-0199');assert.strictEqual(PP.tel(S2.patients[0].phone),'tel:2505550199');
// page wiring: under the name in the list (after MRN) and in the sidebar; Basics input; FHIR phone
const html=fs.readFileSync(__dirname+'/../tools/round/index.html','utf8');
assert(/\$\{esc\(r\.name\|\|'Unnamed'\)\}<\/b><\/a>[\s\S]{0,400}\$\{r\.mrn\?[^\n]*\$\{ppLine\(p\)\}/.test(html));
assert(/sideDelBtn\(p\)\}<\/div>\n\s*\$\{ppLine\(p,true\)\}/.test(html));
assert(/B\('phone'/.test(html));
assert(/phone: \(function/.test(fs.readFileSync(__dirname+'/../notebook-open.js','utf8')));
console.log('patient-phone ok');
