const fs=require('fs'),a=require('assert');
const html=fs.readFileSync(__dirname+'/../tools/round/index.html','utf8');
const code=html.slice(html.indexOf('/* ---- Family update check'),html.indexOf('/* ---- end Family update check'));
let TODAY='2026-12-03';const dn=s=>Math.floor(Date.parse(s+'T00:00:00Z')/864e5);
const env={todayStr:()=>TODAY,diff:(x,y)=>(x&&y)?dn(y)-dn(x):null,S:{patients:[]},save(){},esc:s=>String(s),fmt:s=>s,toast(){},curP:()=>null,renderMain(){},
  contactItems:p=>p.contacts||[]};
const F=new Function(...Object.keys(env),code+';return {famSync,famSet,famCarry,famStrip,famNok};')(...Object.values(env));
const P=o=>Object.assign({status:'active',famFreq:2,admitDate:'2026-11-30',tasks:[],noteDraft:{date:TODAY,text:'S: ok',course:''},contacts:[{who:'Smith, Mark (Spouse)',phone:'250-555-0199',role:''}]},o);
let p=P(),fam=()=>p.tasks.filter(x=>x.src==='family_update'&&!x.done);
a(F.famSync(p));a.strictEqual(fam().length,1);a.strictEqual(fam()[0].text,'📞 Family update overdue (3d) — Smith, Mark (Spouse): 250-555-0199');
a(!F.famSync(p),'no duplicate');a.strictEqual(fam().length,1);
p=P({admitDate:'2026-12-01',famFreq:3});F.famSync(p);a.strictEqual(fam().length,0,'<3 days with a 3-day frequency (default is now every 2 days)');
p=P({contacts:[]});F.famSync(p);a(/— \[__\]: \[__\]/.test(fam()[0].text),'placeholders when no contact');
p=P({status:'discharged'});F.famSync(p);a.strictEqual(fam().length,0,'inactive');
p=P({famFreq:undefined,tasks:[{cat:'Call family',text:'old',done:false,src:'family_update'}]});F.famSync(p);a.strictEqual(fam().length,0,'no saved setting = Off, old auto to-do removed');
// complete the To-do item -> state + note
p=P();F.famSync(p);F.famSet(p,true);F.famSync(p);
a.strictEqual(fam().length,0);a(p.familyUpdatedChecked&&p.familyUpdateCarryForward);a.strictEqual(p.lastFamilyUpdateDate,'2026-12-03');
a(p.noteDraft.text.includes('Family update: Family updated (2026-12-03)'));
// carry-forward to next days, then overdue again after 3 days
TODAY='2026-12-04';p.noteDraft={date:TODAY,text:'S: day 2',course:''};F.famCarry(p);a(/Family updated \(2026-12-03\)/.test(p.noteDraft.text));
F.famCarry(p);a.strictEqual(p.noteDraft.text.split('Family update:').length,2,'once per day');
TODAY='2026-12-06';F.famSync(p);a.strictEqual(fam().length,1);a(/\(3d\)/.test(fam()[0].text));
// untick: stops carry-forward, strips line, keeps prior date
p=P({lastFamilyUpdateDate:'2026-11-30'});F.famSet(p,true);a.strictEqual(p.famPrevDate,'2026-11-30');F.famSet(p,false);
a(!/Family update:/.test(p.noteDraft.text));a.strictEqual(p.lastFamilyUpdateDate,'2026-11-30');a(!p.familyUpdateCarryForward&&!p.familyUpdatedChecked);
TODAY='2026-12-04';p.noteDraft={date:TODAY,text:'',course:''};F.famCarry(p);a(!/Family update:/.test(p.noteDraft.text),'no carry after untick');
console.log('test_round_family ok');
