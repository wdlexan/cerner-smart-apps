/* node tests/test_interp_card.js - Interpretation card in the notebook Daily note + "+ Daily Note" line from the Acid-Base tab */
const fs=require('fs'),vm=require('vm');let f=0;const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b)){f++;console.log('FAIL',m,'got',JSON.stringify(a),'want',JSON.stringify(b));}};
const R=require('../tools/acidbase/rules.js'),H=require('../js/lab-handoff.js');
const L=i=>R.summaryLine(i,R.interpret(i));
eq(L({pH:7.29,pCO2:64,HCO3:30,specimen:'venous'}),'Blood gas interpretation: Primary respiratory acidosis, acute-on-chronic compensation, pH 7.29, pCO2 64, HCO3 30.','example line');
eq(/Treat:|[()]/.test(L({pH:7.1,pCO2:20,HCO3:6,Na:140,Cl:100,albumin:30})),false,'no Treat: / parentheses');
eq(/high anion gap/.test(L({pH:7.1,pCO2:20,HCO3:6,Na:140,Cl:100})),true,'AG in line');
eq(/anion gap/.test(L({pH:7.29,pCO2:64,HCO3:30})),false,'no AG without Na, Cl');
eq(R.interpret({pH:7.29,pCO2:64,HCO3:30}).steps.find(s=>/Anion gap/.test(s.title)).text,'Need Na, Cl and HCO3/total CO2.','AG prompt');
eq(/^Blood gas interpretation: Primary metabolic acidosis/.test(L({pH:7.2,pCO2:25,HCO3:10})),true,'metabolic');
eq(L({}),'','empty');
// notebook card: run the page's own code
const s=fs.readFileSync(__dirname+'/../tools/round/index.html','utf8');
const a=s.indexOf('function interpInputs'),b=s.indexOf('function tsPanelBody');
const html=[];const ctx={window:null,TSFD:{},MOPEN:{},esc:x=>String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;'),sugOn:k=>true,toast:m=>ctx.t=m,document:{querySelector:()=>null},todayStr:()=>'2026-12-09',save(){},
 htAppendTo(p,t,pre){ctx.app=[p,t,pre];return true;},curP:()=>ctx.p,AcidBaseRules:R,TKLabHandoff:H};ctx.window=ctx;vm.createContext(ctx);vm.runInContext(s.slice(a,b),ctx);
ctx.p={id:'1',labs:[],admission:{raw:'ABG: pH 7.29, pCO2 64, HCO3 30 on arrival',problems:[]},notes:[],noteDraft:{text:'Plan: x'}};
let h=ctx.interpCard(ctx.p);
eq(/Interpretation, step by step/.test(h)&&/Respiratory acidosis/.test(h)&&/1 process/.test(h)&&/\+ Daily Note/.test(h),true,'card from admission note');
eq(/1\. Primary disorder/.test(h)&&/2\. Compensation/.test(h)&&/Need Na, Cl and HCO3\/total CO2/.test(h),true,'steps 1, 2, 3 prompt');
ctx.p.admission.raw='Na 140 Cl 100 ABG: pH 7.29, pCO2 64, HCO3 30';h=ctx.interpCard(ctx.p);eq(/3\. Anion gap/.test(h)&&!/Need Na, Cl/.test(h),true,'AG with Na and Cl');
ctx.p.admission.raw='no gas here';eq(ctx.interpCard(ctx.p),'','no gas, no card');
ctx.p.admission.raw='';ctx.p.labs=[{name:'pH (venous)',value:'7.29',unit:'',date:'2026-12-09',time:'08:00'},{name:'pCO2 (venous)',value:'64',unit:'mmHg',date:'2026-12-09',time:'08:00'},{name:'HCO3',value:'30',unit:'mmol/L',date:'2026-12-09',time:'08:00'}];
eq(/Respiratory acidosis/.test(ctx.interpCard(ctx.p)),true,'card from labs list');
ctx.interpAdd();eq(ctx.app&&ctx.app[1],'Blood gas interpretation: Primary respiratory acidosis, acute-on-chronic compensation, pH 7.29, pCO2 64, HCO3 30.','+ Daily Note line');eq(ctx.app[2],'Blood gas interpretation:','replace prefix');
// wiring
eq(/sw\('interp','Interpretation'/.test(s)&&/return \(full\?interpCard\(p\)\+sugBar\(\)/.test(s),true,'pill + card above the pill bar');
const ai=fs.readFileSync(__dirname+'/../tools/acidbase/app.js','utf8'),ih=fs.readFileSync(__dirname+'/../tools/acidbase/index.html','utf8'),sh=fs.readFileSync(__dirname+'/../shell.js','utf8');
eq(/intDnBtn/.test(ih)&&/summaryLine\(L\.m\.v, L\.out\)/.test(ai)&&/HT_APPEND_DAILY_NOTE/.test(ai),true,'Acid-Base tab button posts the line');
eq(/replacePrefix/.test(sh),true,'shell replaces the earlier line');
console.log(f?f+' failed':'all passed');process.exit(f?1:0);
