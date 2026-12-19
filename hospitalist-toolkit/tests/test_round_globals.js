/* A page-level const/let/var/function with the same name as a script's window global shadows it (this broke the patient list when `const LS` — a <select> helper — hid window.LS).
   Every module global loaded by tools/round/index.html must not be re-declared inside the page. */
const fs=require('fs'),assert=require('assert');
const h=fs.readFileSync(__dirname+'/../tools/round/index.html','utf8');
const inline=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]).join('\n');
const names=[];
[...h.matchAll(/<script src="\.\.\/\.\.\/js\/([^"?]+)/g)].forEach(m=>{const src=fs.readFileSync(__dirname+'/../js/'+m[1],'utf8');
  [...src.matchAll(/\b(?:root|window|globalThis)\.([A-Za-z_$][\w$]*)\s*=/g)].forEach(g=>{if(/^[A-Z][A-Za-z0-9]*$/.test(g[1]))names.push([g[1],m[1]]);});});
const bad=names.filter(([n])=>new RegExp('^(?:const|let|var|function)\\s+'+n+'\\b','m').test(inline));
assert.deepStrictEqual(bad,[],'page declarations shadow module globals: '+JSON.stringify(bad));
// legacy patient with no new fields must render the list cells
const vm=require('vm');
const pick=(a,b)=>{const i=inline.indexOf(a);return inline.slice(i,inline.indexOf(b,i))};
const PP=require('../js/patient-phone.js'),LV=require('../js/living-status.js');
const esc=s=>String(s);
const ctx={window:{PP,LivingStatus:LV},PP,LivingStatus:LV,esc,S:{patients:[]}};vm.createContext(ctx);
vm.runInContext(pick('function ppLine','function ppEdit')+pick('function lsChip','function lsEdit'),ctx);
const legacy={id:'x',name:'Old'};
assert.strictEqual(ctx.ppLine(legacy,true),'');assert(/\+ phone/.test(ctx.ppLine(legacy)));
assert.strictEqual(ctx.lsChip(legacy),'');assert.strictEqual(ctx.lsChip({id:'y',baseline:null,livingSituation:null,admission:null}),'');
console.log('round globals ok');
