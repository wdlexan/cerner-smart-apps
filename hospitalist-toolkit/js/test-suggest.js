/* Suggested tests & workup (classic script, no DOM): window.TS + module.exports.
   Deterministic rules over labs, vitals, meds, antibiotics, problems, PMHx and note text -> a de-duplicated list of tests.
   TS.suggest(ctx) -> [{key,name,group,why:[...]}].  ctx = {labs:[{name,value,unit,flag,date,time}], vitals:{sbp,hr,spo2,rr}, text, meds:[name], abx:[name]}
   Unverified decision support: thresholds and wording are the user's rules; check local protocols. */
(function(root){
'use strict';
var NEG=/\b(no|not|denies|denied|without|negative for|neg for|nil|r\/o|rule out|ruled out|unlikely|resolved)\b[^.\n;]{0,25}$/i;
function has(text,re){var t=String(text||''),g=new RegExp(re.source,'gi'),m;while((m=g.exec(t))){var pre=t.slice(Math.max(0,m.index-40),m.index);var cl=pre.split(/[.\n;]/).pop();if(!NEG.test(cl))return true;if(m[0].length===0)g.lastIndex++;}return false;}
function num(v){var x=parseFloat(String(v==null?'':v).replace(/^[<>]=?/,''));return isNaN(x)?null:x;}
function day(d){var t=Date.parse(d);return isNaN(t)?null:t/864e5;}
var NAMES={
 k:/^potassium\b(?!.*\b(?:urine|random)\b)/i,na:/^sodium\b(?!.*\b(?:urine|random)\b)/i,
 cr:/^creatinine\b(?!.*\b(?:urine|random|clearance|ratio)\b)/i,egfr:/^(?:e?gfr)\b|\begfr\b/i,
 hb:/^(?:hemoglobin|haemoglobin|hgb|hb)\b/i,lact:/^(?:lactate|lactic acid)\b/i,
 cl:/^chloride\b(?!.*\b(?:urine|random|csf)\b)/i,hco3:/^(?:bicarbonate|hco3|total co2|co2)\b/i,ag:/^anion gap\b/i,
 gluc:/^(?:glucose|poc glucose|point of care glucose|random glucose|glucose,? (?:random|poc|bedside))\b(?!.*\b(?:urine|csf|fluid)\b)/i,cort:/\bcortisol\b/i,
 trop:/troponin|\bhs-?tn[it]?\b|^tn[it]\b/i,
 alb:/^albumin\b(?!.*\b(?:urine|random|fluid|ratio|ascit\w*|pleural)\b)/i,
 ph:/^(?:(?:venous|arterial|vbg|abg|blood)\s+)?ph\b(?!.*\burine\b)/i,
 pco2:/\bp(?:a|v)?co2\b/i};
/* time-ordered numeric series (oldest first) for one lab; units normalised: Cr umol/L, Hb g/L, lactate mmol/L */
function series(labs,key){var out=[];(labs||[]).forEach(function(l){if(!l||!l.name||!NAMES[key].test(String(l.name).trim()))return;var v=num(l.value);if(v==null)return;var u=String(l.unit||'');
  if(key==='cr'&&/mg\s*\/\s*dl/i.test(u))v=Math.round(v*88.4);if(key==='hb'&&(/g\s*\/\s*dl/i.test(u)||v<30))v=Math.round(v*10);if(key==='lact'&&/mg\s*\/\s*dl/i.test(u))v=+(v*0.111).toFixed(1);
  if(key==='alb'&&(/g\s*\/\s*dl/i.test(u)||v<10))v=Math.round(v*10);if(key==='pco2'&&(/kpa/i.test(u)||v<15))v=Math.round(v*7.5*10)/10;
  if(key==='gluc'&&(/mg\s*\/\s*dl/i.test(u)||(!u&&v>40)))v=+(v/18).toFixed(1);
  out.push({v:v,d:l.date||'',t:(l.date||'')+(l.time||''),flag:l.flag||''});});
  return out.sort(function(a,b){return a.t<b.t?-1:a.t>b.t?1:0;});}
/* systemic glucocorticoid on a med / history line (inhaled / nasal budesonide does not count; oral budesonide does) */
var GC=/\b(prednisone|prednisolone|methylprednisolone|hydrocortisone|dexamethasone|budesonide)\b/i;
function gcHas(str){var ls=String(str||'').split('\n'),i,l;for(i=0;i<ls.length;i++){l=ls[i];if(!GC.test(l))continue;if(/\bbudesonide\b/i.test(l)&&!/\b(?:prednisone|prednisolone|methylprednisolone|hydrocortisone|dexamethasone)\b/i.test(l)&&(/\b(?:inhal\w*|turbuhaler|pulmicort|symbicort|nasal|rhinocort|nebul\w*)\b/i.test(l)||!/\b(?:oral|entocort|uceris|cortiment|capsule|po|ec)\b/i.test(l)))continue;if(has(l,GC))return true;}return false;}
function last(s){return s.length?s[s.length-1]:null;}
/* Acid-base from parsed labs (shared with js/treatment-suggest.js as TS.acidBase). Needs Na, Cl, HCO3 for the gap; pH / pCO2 / albumin are used when present.
   AG = Na - (Cl + HCO3); albumin-corrected AG = AG + 0.25 x (40 - albumin) is used for the classification when albumin is known. deltaAG = AG - 12, deltaHCO3 = 24 - HCO3. */
function acidBase(labs,text){
  var NA=last(series(labs,'na')),CL=last(series(labs,'cl')),HC=last(series(labs,'hco3')),AL=last(series(labs,'alb')),PH=last(series(labs,'ph')),PC=last(series(labs,'pco2'));
  var o={ph:PH?PH.v:null,pco2:PC?PC.v:null,hco3:HC?HC.v:null,ag:null,agRaw:null,corrected:false,dAG:null,dHCO3:null,hagma:false,mixed:false,nagma:false,severe:false,resp:false};
  var r1=function(x){return Math.round(x*10)/10;};
  if(NA&&CL&&HC){var raw=NA.v-(CL.v+HC.v),ag=raw;o.agRaw=r1(raw);if(AL){ag=raw+0.25*(40-AL.v);o.corrected=true;}
    o.ag=r1(ag);o.dAG=r1(ag-12);o.dHCO3=r1(24-HC.v);
    o.hagma=ag>=16;
    var vomit=has(text,/\b(vomit\w*|emesis)\b/);
    o.mixed=o.hagma&&((o.dAG-o.dHCO3)>=5||(CL.v<95&&vomit));
    o.nagma=HC.v<20&&ag<16;}
  o.severe=(PH&&PH.v<7.20)||(HC&&HC.v<12)||false;
  o.resp=!!(PC&&PH&&PC.v>45&&PH.v<7.35);
  return o;}
/* Dementia / cognitive decline / delirium trigger (whole words; negation-aware via has()). Shared with js/treatment-suggest.js (TS.DEM_RE). */
var DEM_RE=/\b(?:dementia|alzheimer(?:'?s)?|vascular dementia|lewy bod(?:y|ies)|cognitive decline|cognitive impairment|memory loss|delirium|confusion|encephalopathy)\b/;
var DEM_ACUTE=/\b(?:delirium|confusion|encephalopathy|(?:acute|new|sudden|recent|worsening)\s+(?:\w+\s+){0,2}(?:cognitive|memory|mental status)\s*(?:change|decline|impairment|loss)?)\b/;
var DEM_REDFLAG=/\b(?:falls?|fell|head trauma|anticoagulants?|apixaban|rivaroxaban|warfarin|dabigatran|clopidogrel|focal|weakness|rapid|acute onset|gait)\b/;
var DEFS={ // key -> [name, group]; first rule that adds a key sets the name
 ecgs:['12-lead ECG STAT'],ecg:['12-lead ECG'],kre:['Repeat K+ in 1–2 h (post-shift)'],mg:['Serum Mg2+'],krr:['Repeat K+ after repletion'],
 sosm:['Serum & urine osmolality'],una:['Urine Na+'],tsh:['TSH'],cort:['AM cortisol'],nare:['Repeat Na+ q4–6h'],
 ua:['Urinalysis / microscopy'],rus:['Renal ultrasound (if obstruction possible)'],crk:['Repeat Cr / K+'],
 lacre:['Repeat lactate in 2 h'],bcx:['Blood cultures ×2 (prior to abx)'],cxr:['CXR'],uaS:['Urinalysis'],
 tte:['Transthoracic echocardiogram (TTE)'],bcxr:['Repeat blood cultures q48h until clear'],
 trop:['Serial troponin (3–6 h)'],
 ddimer:['D-dimer or CTPA (r/o PE)'],
 gs:['Group & screen / crossmatch'],cbc:['Repeat CBC in 6–12 h'],coag:['INR / PTT / fibrinogen'],
 ck:['Serum CK (creatine kinase)'],bhb:['Serum beta-hydroxybutyrate'],vbg:['VBG'],acth:['ACTH'],cortacth:['Stat random/morning cortisol & ACTH']};
var ALIAS={uaS:'ua',ecgs:'ecg',cort:'cort'};
function suggest(ctx){
  ctx=ctx||{};var labs=ctx.labs||[],vit=ctx.vitals||{},text=String(ctx.text||''),meds=(ctx.meds||[]).map(String),abx=(ctx.abx||[]).map(String);
  var items=[],byKey={};
  function add(key,why,group,name){var k=ALIAS[key]||key;var it=byKey[k];
    if(!it){it={key:k,name:name||DEFS[key][0],group:group,why:[]};byKey[k]=it;items.push(it);}
    else if(key==='ecgs'&&/STAT/.test(DEFS.ecgs[0]))it.name=DEFS.ecgs[0]; // a STAT request outranks a routine one
    if(it.why.indexOf(why)<0)it.why.push(why);}
  var K=last(series(labs,'k')),NA=last(series(labs,'na')),CRs=series(labs,'cr'),CR=last(CRs),EG=last(series(labs,'egfr')),HBs=series(labs,'hb'),HB=last(HBs),LAC=last(series(labs,'lact')),TR=last(series(labs,'trop'));
  var cl=last(series(labs,'cl')),hc=last(series(labs,'hco3')),agl=last(series(labs,'ag')),agv=agl?agl.v:(NA&&cl&&hc?NA.v-cl.v-hc.v:null);
  var sbp=num(vit.sbp),hr=num(vit.hr),spo2=num(vit.spo2);
  // --- Electrolytes & renal
  if(K&&K.v>=5.5){var w='K '+K.v;add('ecgs',w,'Electrolytes & renal');add('kre',w,'Electrolytes & renal');}
  if(K&&K.v<=3.3){var w2='K '+K.v;add('mg',w2,'Electrolytes & renal');add('ecg',w2,'Electrolytes & renal');add('krr',w2,'Electrolytes & renal');}
  if(NA&&NA.v<=128){var w3='Na '+NA.v;['sosm','una','tsh','cort','nare'].forEach(function(k){add(k,w3,'Electrolytes & renal');});}
  var aki=null;if(CR&&CRs.length>1){var base=Math.min.apply(null,CRs.slice(0,-1).map(function(x){return x.v;}));if(base>0&&CR.v>=1.5*base)aki='Cr '+CR.v+' (≥1.5× baseline '+base+')';}
  if(!aki&&EG&&EG.v<30)aki='eGFR '+EG.v;
  if(aki){['ua','rus','crk'].forEach(function(k){add(k,'AKI: '+aki,'Electrolytes & renal');});}
  // --- Infection & sepsis
  var sepsisTxt=has(text,/\b(sepsis|septic|urosepsis)\b/);
  var sw=[];if(sbp!=null&&sbp<95)sw.push('SBP '+sbp);if(LAC&&LAC.v>=2)sw.push('lactate '+LAC.v);if(sepsisTxt)sw.push('sepsis in notes');
  if(sw.length){var s=sw.join(', ');['lacre','bcx','cxr','uaS'].forEach(function(k){add(k,s,'Infection & sepsis');});}
  var sab=has(text,/(?:s\.?\s*aureus|staph(?:ylococcus)?\s+aureus|\bMRSA\b|\bMSSA\b)[^.\n]{0,40}(?:bacter(?:a)?emia|\bBSI\b|blood\s*cult)|bacter(?:a)?emia[^.\n]{0,30}(?:aureus|MRSA|MSSA)|\bSAB\b/);
  if(sab){add('tte','S. aureus bacteremia','Infection & sepsis');add('bcxr','S. aureus bacteremia','Infection & sepsis');}
  // --- Cardiac & respiratory
  var tw=[];if(TR&&(/high|crit|abn|elev/i.test(TR.flag)))tw.push('troponin elevated');else if(has(text,/troponin[^.\n]{0,15}(?:elevated|positive|rising|raised|↑)|(?:elevated|raised|positive)\s+troponin/))tw.push('troponin elevated');
  if(has(text,/\bchest\s*(?:pain|pressure|tightness)\b|\bangina\b/))tw.push('chest pain');
  if(tw.length){var t=tw.join(', ');['trop','ecg','echo'].forEach(function(k){add(k==='echo'?'tte':k,t,'Cardiac & respiratory',k==='echo'?'Echocardiogram (LV function)':undefined);});}
  var pe=[];if(has(text,/\b(?:unexplained|new|persistent|ongoing|non-?improving|worsening)\s+(?:\w+\s+){0,2}(?:hypox\w*|tachycardi\w*|dyspn\w*|shortness of breath|SOB)\b/))pe.push('unexplained hypoxia / tachycardia / dyspnea in notes');
  if(spo2!=null&&spo2<90&&hr!=null&&hr>110)pe.push('SpO2 '+spo2+' with HR '+hr);
  if(pe.length){add('ddimer',pe.join(', '),'Cardiac & respiratory');add('cxr',pe.join(', '),'Cardiac & respiratory','Repeat CXR');}
  // --- Bleeding & hematology
  var bw=[];if(HB&&HBs.length>1){var hd=day(HB.d),mx=0;HBs.slice(0,-1).forEach(function(x){var xd=day(x.d);if(hd!=null&&xd!=null&&hd-xd>7)return;if(x.v>mx)mx=x.v;});if(mx&&mx-HB.v>=20)bw.push('Hgb drop '+(mx-HB.v)+' g/L ('+mx+' → '+HB.v+')');}
  if(HB&&HB.v<80)bw.push('Hgb '+HB.v);
  if(has(text,/\b(melena|melaena|hematemesis|haematemesis|UGIB|upper GI bleed\w*|GI bleed\w*|coffee[- ]ground)\b/))bw.push('melena / UGIB');
  if(bw.length){var b=bw.join(', ');['gs','cbc','coag'].forEach(function(k){add(k,b,'Bleeding & hematology');});}
  // --- Endocrine & metabolic
  var sgl=meds.some(function(n){return /\b(empagliflozin|dapagliflozin|canagliflozin|ertugliflozin|jardiance|farxiga|invokana|synjardy|xigduo)\b/i.test(n);})||has(text,/\bSGLT-?2\b/);
  var npo=has(text,/\b(vomit\w*|emesis|NPO|nil per os|poor oral intake|not eating|nausea)\b/);
  if(sgl&&((agv!=null&&agv>14)||npo)){var e='SGLT2i + '+((agv!=null&&agv>14)?'AG '+agv:'vomiting/NPO');add('bhb',e,'Endocrine & metabolic');add('vbg',e,'Endocrine & metabolic');}
  var refr=sbp!=null&&sbp<90&&has(text,/\b(refractory|fluid[- ]resistant|vasopress\w*|pressors?|norepinephrine|noradrenaline|levophed)\b/);
  if(refr){var cw=[];if(NA&&NA.v<135)cw.push('Na '+NA.v);if(K&&K.v>5.0)cw.push('K '+K.v);
    var pm=String(ctx.pmhx||'');var ster=meds.some(function(n){return /\b(prednisone|prednisolone|dexamethasone|methylprednisolone|hydrocortisone)\b/i.test(n);})||has(text+'\n'+pm,/\b(steroid|prednisone|prednisolone|dexamethasone)s?\b[^.\n]{0,20}\b(history|chronic|long[- ]term|taper|home|course)\b|\b(chronic|long[- ]term|home)\s+(?:steroid|prednisone)/);if(ster)cw.push('steroid history');
    if(cw.length){var r='refractory hypotension + '+cw.join(', ');add('cort',r,'Endocrine & metabolic','Random serum cortisol');add('acth',r,'Endocrine & metabolic');}}
  // --- Adrenal insufficiency / occult adrenal crisis: chronic systemic glucocorticoid + hypotension or hyponatremia, and no cortisol result yet -> ONE item "Stat random/morning cortisol & ACTH"
  // (folds in the cortisol / ACTH items other rules added). Treatment side: js/treatment-suggest.js.
  var gcOn=gcHas(ctx.gcHist!=null?ctx.gcHist:meds.join('\n')),cortDoc=last(series(labs,'cort'))||has(text,/\bcortisol\b[^.\n]{0,15}\d/);
  var aiw=[];if(gcOn&&sbp!=null&&sbp<95)aiw.push('Chronic steroid + SBP '+sbp);if(gcOn&&NA&&NA.v<132)aiw.push('Chronic steroid + Na '+NA.v);
  if(aiw.length&&!cortDoc){add('cortacth',aiw.join('; '),'Endocrine & metabolic');
    ['cort','acth'].forEach(function(k){var o=byKey[k];if(!o)return;o.why.forEach(function(w){if(byKey.cortacth.why.indexOf(w)<0)byKey.cortacth.why.push(w);});items.splice(items.indexOf(o),1);delete byKey[k];});}
  // --- Neuro & medication toxicity: NMS screen (DeclineRules.evaluateNMS, js/decline-rules.js) -> serum CK when no recent CK is known. ctx.nms = the banner's result (window.DW), else evaluated here from the same ctx.
  var nr=ctx.nms;
  if(!nr&&root.DeclineRules&&root.DeclineRules.evaluateNMS){try{nr=root.DeclineRules.evaluateNMS({text:text,meds:meds,vitals:{Temp:num(vit.tmax!=null?vit.tmax:vit.temp),HR:hr,SBP:sbp}},labs);}catch(e){nr=null;}}
  if(nr&&nr.triggered&&(nr.suggestTests||[]).length)add('ck','NMS screen: '+nr.why,'Neuro & medication toxicity');
  // --- Acid-base: HAGMA work-up (anion gap from parsed Na / Cl / HCO3, albumin-corrected when albumin is present). Same calculation drives js/treatment-suggest.js.
  var AB=acidBase(labs,text);
  if(AB.hagma){var agw='HAGMA: AG '+AB.ag;
    function hasLab(re){return (labs||[]).some(function(l){return l&&l.name&&re.test(String(l.name));});}
    if(!(hasLab(/hydroxybutyr|bhb|ketone/i)&&last(series(labs,'lact'))&&hasLab(/osmol/i)))add('abHagmaWork',agw,'Acid-base','Serum ketones / beta-hydroxybutyrate, lactate, osmolar gap & toxicology screen');
    add('abRepeatVbg','Acid-base monitoring','Acid-base','Repeat VBG / electrolytes in 4–6h');}
  // --- Dementia / cognitive decline / delirium: reversible-cause workup, delirium screen, CT head only with a red flag. Skips anything already in the labs / imaging text.
  var demText=text+'\n'+String(ctx.pmhx||'');
  if(has(demText,DEM_RE)){
    function labHas(re){return (labs||[]).some(function(l){return l&&l.name&&re.test(String(l.name));});}
    var G1='Metabolic & reversible cognitive workup',G2='Infectious & delirium screen',G3='Neuroimaging';
    if(!(labHas(/\btsh\b|thyroid stimulating/i)&&labHas(/\bb-?12\b|cobalamin/i)))add('demTshB12','Dementia / cognitive workup',G1,'TSH & Vitamin B12');
    if(!(labHas(/^calcium\b|^ca\b/i)&&labHas(/\bmagnesium\b|^mg\b/i)&&labHas(/phosph|^po4\b/i)&&labHas(/\b(?:alt|ast|alanine|aspartate|alkaline phos\w*|alp|liver)\b/i)))add('demLytesLft','Dementia / delirium screen',G1,'Extended electrolytes (Ca, Mg, PO4) & LFTs');
    if(has(demText,DEM_ACUTE)){
      var uaDone=labHas(/urinalysis|urine culture|^ua\b/i),cxrDone=has(demText,/\b(?:cxr|chest x-?ray|chest radiograph|chest xr)\b/);
      if(!(uaDone&&cxrDone))add('demUaCxr','Delirium / infection screen',G2,'Urinalysis / culture & Chest X-ray');
      if(!(labHas(/\becg\b|\bekg\b/i)||has(demText,/\b(?:ecg|ekg|12-?lead|qtc)\b/)))add('demEcg','Delirium / baseline QTc',G2,'12-lead ECG (baseline QTc)');
      if(!has(demText,/\b(?:bladder scan|post-?void residual|PVR)\b/))add('demBladder','Delirium trigger check',G2,'Bladder scan / post-void residual');
    }
    if(has(demText,DEM_REDFLAG)&&!has(demText,/\bCT\s+(?:head|brain)\b/))add('demCtHead','Cognitive decline + red flag: trauma/anticoag/focal/acute',G3,'CT Head without contrast');
  }
  return items;
}
var TSX={acidBase:acidBase,DEM_RE:DEM_RE,suggest:suggest,series:series,has:has,gcHas:gcHas,DEFS:DEFS};
if(typeof module!=='undefined'&&module.exports)module.exports=TSX;
root.TS=TSX;
})(typeof window!=='undefined'?window:globalThis);
