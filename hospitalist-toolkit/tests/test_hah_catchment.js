const assert=require('assert'),C=require('../js/hah-catchment.js'),g=C.getHaHCatchment;
const is=(s,site)=>{const r=g(s);assert.strictEqual(r.site,site,s+' -> '+r.site+' ('+r.note+')');assert(r.note&&r.note.length>3);};
['View Royal','Colwood','Langford','Metchosin','Highlands','Brentwood','Brentwood Bay','Sidney','North Saanich','Sidney / North Saanich','  langford, BC '].forEach(s=>is(s,'VGH'));
['Oak Bay','Gordon Head','Cordova Bay','Broadmead','Vic West','Victoria West'].forEach(s=>is(s,'RJH'));
// Esquimalt / Lampson
is('Esquimalt west of Lampson St','VGH');is('Esquimalt, west of Lampson','VGH');is('Esquimalt east of Lampson St','RJH');is('esquimalt E of lampson','RJH');
is('Esquimalt','AMBIGUOUS');assert(/Lampson/.test(g('Esquimalt').note));is('Esquimalt west and east of Lampson','AMBIGUOUS');
// Royal Oak / Wilkinson
is('Royal Oak west of Wilkinson Rd','VGH');is('Royal Oak east of Wilkinson Rd at Highway 17','RJH');is('Royal Oak','AMBIGUOUS');assert(/Wilkinson/.test(g('Royal Oak').note));
// Saanichton / Island View Rd
is('Saanichton','AMBIGUOUS');assert(/Island View/.test(g('Saanichton').note));is('Saanichton south of Island View Rd (within 30 min)','RJH');is('Saanichton north of Island View Rd (beyond 30 min)','OUT_OF_AREA');
// other
is('Saanich','AMBIGUOUS');is('Duncan','OUT_OF_AREA');is('','AMBIGUOUS');is('Langford and Oak Bay','AMBIGUOUS');is('Langford and Colwood','VGH');
// every picker option resolves to a definite answer, and covers all listed communities
C.OPTIONS.forEach(o=>assert(['VGH','RJH','OUT_OF_AREA'].includes(g(o.value).site),o.value));
assert.strictEqual(C.OPTIONS.filter(o=>g(o.value).site==='VGH').length,10);assert.strictEqual(C.OPTIONS.filter(o=>g(o.value).site==='RJH').length,8);
assert.strictEqual(C.label('VGH'),'VGH HaH');assert.strictEqual(C.label('RJH'),'RJH HaH');
console.log('hah-catchment ok');
