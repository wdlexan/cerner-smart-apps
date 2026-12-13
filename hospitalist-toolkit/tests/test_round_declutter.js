/* node tests/test_round_declutter.js - Rounding notebook declutter: deduplicated controls, grouped menus, Demographics drawer, 2-row tabs */
const fs=require('fs');let f=0;const ok=(c,m)=>{if(!c){f++;console.log('FAIL',m);}};
const s=fs.readFileSync(__dirname+'/../tools/round/index.html','utf8'),sh=fs.readFileSync(__dirname+'/../shell.js','utf8');
// 1 duplicates
ok(!/id="cloudSide"/.test(s)&&/id="cloudBtn"/.test(s),'sidebar OneDrive button gone, header one kept');
ok(!/id="ptoolq"/.test(s)&&!/Find a tool for this patient/.test(s),'patient search input gone');
ok(!/Patient list with to-dos/.test(s)&&/id="vtList"/.test(s)&&/Show to-dos only/.test(s)&&/S\.todoOnly/.test(s),'one Patient list entry + to-dos-only toggle');
ok(/nbContextOpen/.test(sh)&&/TKOpenForNotebook\(JSON\.parse/.test(sh),'global search opens tools with the active notebook patient');
// 2 demographics + lines & orders
ok(/id="demoBtn"[^>]*>Demographics/.test(s)&&/id="demoRow"/.test(s)&&/let DEMO_OPEN=false/.test(s),'Demographics drawer collapsed by default');
ok(/wrap\('frmOpen'\);wrap\('hpOpen'\)/.test(s)&&/function demoMissing/.test(s),'auto-expand when blank on Forms / HaH');
ok(/function loPop/.test(s)&&/Lines &amp; Orders ▾/.test(s)&&!/<span id="tetherBar">\$\{tetherBar\(p\)\}<\/span><span id="escBar">/.test(s)&&/id="tetherBar"/.test(s),'device chips in Lines & Orders popover, not the alert strip');
ok(/id="dtoHdr"/.test(s)&&/id="escBar"/.test(s),'Time-Out and ICU / Outreach stay in the header strip');
// 3 action + utility bars
const act=s.slice(s.indexOf('<div class="actions"><button class="pri" onclick="showHandover()">'));const row=act.slice(0,act.indexOf('<div class="tabs'));
ok(row.indexOf('showDischarge()')<0,'Discharge summary moved out of the patient action bar into the Discharge tab');
['showHandover()','toolBar(p)','famBox(p)','frmMenu(p)'].forEach(x=>ok(row.indexOf(x)>=0&&row.indexOf(x)<row.indexOf('Actions ▾'),x+' visible before Actions'));
['tmOpen()','hpOpen()','toggleDischarged()','delPatient()'].forEach(x=>ok(row.indexOf(x)>row.indexOf('Actions ▾'),x+' inside Actions menu'));
const adm=s.slice(s.indexOf('id="adminMenu"'),s.indexOf('<div id="cloudBar"'));
['id="mrpBtn"','id="gdTopBtn"','id="tokWrap"','toggleData()','id="fnBtn"'].forEach(x=>ok(adm.includes(x),x+' inside Admin & Rules'));
ok(/⚙ Admin &amp; Rules ▾/.test(s),'Admin & Rules label');
ok(/id="wkPill"/.test(s)&&/id="wkStart"/.test(s)&&/id="wkEnd"/.test(s)&&/function wkToggle/.test(s)&&/wkPillUpdate\(\);/.test(s),'My week pill keeps the date inputs');
// 4 sidebar
ok(/id="sideTg"/.test(s)&&/function sideToggle/.test(s)&&/tk_side_collapsed/.test(s)&&/\+ Import \/ Demo ▾/.test(s),'collapsible sidebar + Import / Demo menu');
ok(/onclick="openListReader\(\)"/.test(s)&&/onclick="loadDemo\(\)"/.test(s),'import + demo handlers kept');
// 5 tabs
const order=(s.match(/const PT_TAB_ORDER=\[([^\]]*)\]/)||[])[1]||'',row2=(s.match(/const TAB_ROW2=\[([^\]]*)\]/)||[])[1]||'';
ok(order.replace(/'/g,'')==='notes,problems,meds,abx,admission,basics,pmhx,labs,imaging,rt,physio,consults,watch,tasks,pending,discharge','tab order');
ok(row2.replace(/'/g,'')==='rt,physio,consults,watch,tasks,pending,discharge','row 2 members');
ok(/class="tabs tabs2"/.test(s)&&/setTab\('\$\{t\[0\]\}'\)/.test(s),'two rows, same setTab routing');
// every handler named in the notebook's new markup exists
['wkToggle','demoToggle','sideToggle','demoShow','loPop','tetherSum','tetherRefresh','openListReader','loadDemo','tmOpen','hpOpen','toggleDischarged','delPatient','showHandover','showDischarge','frmOpen','toggleData','mrpOpen','tokToggle','fnOpen','fnToggleMode','cloudClick'].forEach(n=>ok(new RegExp('(function\\s+|window\\.)'+n+'\\b').test(s),'function '+n+' exists'));
// script still parses
const m=s.match(/<script>([\s\S]*?)<\/script>/g).map(x=>x.slice(8,-9)).sort((a,b)=>b.length-a.length)[0];try{new Function(m);}catch(e){ok(false,'page script parses: '+e.message);}
console.log(f?f+' failed':'all passed');process.exit(f?1:0);
