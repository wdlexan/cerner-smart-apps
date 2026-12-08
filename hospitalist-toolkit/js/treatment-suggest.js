/* Suggested treatments & orders (classic script, no DOM): window.TX + module.exports. Sits under "Suggested tests & workup" (js/test-suggest.js, window.TS) in the Rounding notebook.
   TX.suggest(ctx) -> [{key,group,name,action,why:[{t,amb}]}]  (one item per drug for the hold rules; `why` = the trigger pills: amb = a measured abnormal value, otherwise grey)
   ctx = {labs:[{name,value,unit,flag,date,time}], vitals:{sbp,dbp,hr,spo2}, text (note + problems + admission note + imaging), pmhx, meds:[name] (active home + inpatient + FHIR),
          abx:[name], allergies (string), age, sex, vte (VTE plan text), held:[item keys the user already ticked]}
   TX.noteLine(item) -> "- <action>" (no prefix, no trigger text);  TX.planSync(text,line,on,planMade) -> {text,res,planMade} puts / removes ONE line in the Plan section of a daily note, never twice.
   Reuses TS.series / TS.has (labs normalised, negation-aware text match). Unverified decision support: thresholds are the user's rules; check local protocols. */
(function(root){
'use strict';
if(!root.TS&&typeof require==='function'){try{require('./test-suggest.js');}catch(e){}}
if(!root.LytesRules&&typeof require==='function'){try{root.LytesRules=require('../js/lytes-rules.js');}catch(e){}}
if(!root.HyperRules&&typeof require==='function'){try{root.HyperRules=require('../tools/hypona/hyper.js');}catch(e){}}
if(!root.HypoRules&&typeof require==='function'){try{root.HypoRules=require('../tools/hypona/rules.js');}catch(e){}}
if(!root.AcidBase&&typeof require==='function'){try{require('./acid-base-engine.js');}catch(e){}}
var TS=root.TS;
var G={endo:'Endocrine & steroids',meds:'Medication holds & renal adjustments',fluids:'Fluids, sepsis & electrolytes',resp:'Respiratory & antimicrobials',card:'Cardiac & VTE prophylaxis',dem:'Dementia / delirium',acid:'ACID-BASE & ELECTROLYTES',el:'ELECTROLYTES (NOW)',elAlso:'ELECTROLYTES (ALSO)'};
var GROUPS=[G.meds,G.fluids,G.resp,G.card,G.endo,G.dem,G.acid,G.el,G.elAlso];
function num(v){var x=parseFloat(String(v==null?'':v).replace(/^[<>]=?/,''));return isNaN(x)?null:x;}
function has(t,re){return TS?TS.has(t,re):re.test(String(t||''));}
function last(s){return s&&s.length?s[s.length-1]:null;}
function round1(v){return Math.round(v*10)/10;}
/* drug classes: generic -> regex over the med list (brands map back to the generic for display) */
var ACEARB={ramipril:/\b(ramipril|altace)\b/i,lisinopril:/\b(lisinopril|zestril|prinivil)\b/i,perindopril:/\b(perindopril|coversyl)\b/i,losartan:/\b(losartan|cozaar)\b/i,valsartan:/\b(valsartan|diovan)\b/i,candesartan:/\b(candesartan|atacand)\b/i};
var SGLT2={empagliflozin:/\b(empagliflozin|jardiance|synjardy)\b/i,dapagliflozin:/\b(dapagliflozin|farxiga|forxiga|xigduo)\b/i,canagliflozin:/\b(canagliflozin|invokana)\b/i};
var DOAC={apixaban:/\b(apixaban|eliquis)\b/i,rivaroxaban:/\b(rivaroxaban|xarelto)\b/i,dabigatran:/\b(dabigatran|pradax[a]?)\b/i};
var METFORMIN=/\b(metformin|glucophage|janumet|jentadueto|synjardy|xigduo)\b/i;
var THERAPEUTIC=/\b(apixaban|eliquis|rivaroxaban|xarelto|dabigatran|pradax|warfarin|coumadin|edoxaban|lixiana|heparin\s*(?:infusion|drip|gtt)|therapeutic\s+(?:enoxaparin|dalteparin|tinzaparin|lmwh))\b/i;
var STEROID=/\b(prednisone|prednisolone|methylprednisolone|dexamethasone|hydrocortisone)\b/i;
function medHit(meds,table){var out=[];Object.keys(table).forEach(function(g){if((meds||[]).some(function(n){return table[g].test(String(n));}))out.push(g);});return out;}
function anyMed(meds,re){return (meds||[]).some(function(n){return re.test(String(n));});}
/* CKD-EPI 2021, only used when no eGFR is reported and age + sex are known */
function ckdepi(cr,age,sex){if(cr==null||!age||!/^[MF]/i.test(sex||''))return null;var f=/^F/i.test(sex),k=f?0.7:0.9,a=f?-0.241:-0.302,s=cr/88.4;
  return Math.round(142*Math.pow(Math.min(s/k,1),a)*Math.pow(Math.max(s/k,1),-1.2)*Math.pow(0.9938,age)*(f?1.012:1));}
function pill(t,amb){return {t:t,amb:!!amb};}
function suggest(ctx){
  ctx=ctx||{};if(!TS)return [];
  var labs=ctx.labs||[],vit=ctx.vitals||{},text=String(ctx.text||''),pm=String(ctx.pmhx||''),meds=(ctx.meds||[]).map(String),abx=(ctx.abx||[]).map(String),all=String(ctx.allergies||''),held=ctx.held||[];
  var items=[],by={};
  function add(key,group,action,why){var it=by[key];if(!it){it={key:key,group:group,name:action,action:action,why:[]};by[key]=it;items.push(it);}
    (why||[]).forEach(function(w){if(!it.why.some(function(x){return x.t===w.t;}))it.why.push(w);});}
  var K=last(TS.series(labs,'k')),CRs=TS.series(labs,'cr'),CR=last(CRs),EGl=last(TS.series(labs,'egfr')),LAC=last(TS.series(labs,'lact'));
  var sbp=num(vit.sbp),dbp=num(vit.dbp),hr=num(vit.hr),spo2=num(vit.spo2);
  var egfr=EGl?EGl.v:null,egfrCalc=false;if(egfr==null&&CR){var c=ckdepi(CR.v,num(ctx.age),ctx.sex);if(c!=null){egfr=c;egfrCalc=true;}}
  var egTxt=egfr!=null?'eGFR '+egfr+(egfrCalc?' (calc)':''):'';
  /* AKI: eGFR < 30, a Cr rise (>= 1.5x the lowest earlier value, or >= 27 umol/L), or "AKI" written in the notes */
  var aki=null,renalLow=egfr!=null&&egfr<30,crRise=false,crBase=null;
  if(CR&&CRs.length>1){crBase=Math.min.apply(null,CRs.slice(0,-1).map(function(x){return x.v;}));if(crBase>0&&(CR.v>=1.5*crBase||CR.v-crBase>=27))crRise=true;}
  var akiTxt=has(text,/\b(AKI|acute kidney injury|acute renal failure)\b/);
  if(renalLow)aki=pill('AKI: '+egTxt,true);else if(crRise)aki=pill('AKI: Cr '+CR.v+' (from '+crBase+')',true);else if(akiTxt)aki=pill('AKI (notes)',false);
  var kHigh52=K&&K.v>=5.2,kHigh55=K&&K.v>=5.5,hypot=sbp!=null&&sbp<95,bpTxt=sbp!=null?'BP '+sbp+(dbp!=null?'/'+dbp:''):'';
  var lacHigh=LAC&&LAC.v>2.0,lacHigh2=LAC&&LAC.v>=2.0;
  var sepsis=has(text,/\b(sepsis|septic|urosepsis)\b/),poorPO=has(text,/\b(poor oral intake|poor PO|decreased oral intake|reduced oral intake|not eating|NPO|vomit\w*)\b/);
  var hf=has(text+'\n'+pm,/\b(heart failure|CHF|HFrEF|HFpEF|congestive)\b/);
  // ---- Medication holds & renal adjustments
  medHit(meds,ACEARB).forEach(function(d){var w=[];if(aki)w.push(aki);if(kHigh52)w.push(pill('K+ '+K.v,true));if(hypot)w.push(pill(bpTxt,true));
    if(w.length)add('hold-acearb-'+d,G.meds,'Hold '+d,w);});
  medHit(meds,SGLT2).forEach(function(d){var w=[];if(sepsis)w.push(pill('Sepsis (notes)',false));if(aki)w.push(aki);if(poorPO)w.push(pill('Poor oral intake',false));if(hypot)w.push(pill(bpTxt,true));
    if(w.length)add('hold-sglt2-'+d,G.meds,'Hold '+d,w);});
  if(anyMed(meds,METFORMIN)){var wm=[];if(renalLow)wm.push(pill(egTxt,true));if(lacHigh)wm.push(pill('Lactate '+LAC.v,true));if(wm.length)add('hold-metformin',G.meds,'Hold metformin',wm);}
  medHit(meds,DOAC).forEach(function(d){var w=[];if(renalLow)w.push(pill(egTxt,true));else if(crRise)w.push(pill('Cr '+CR.v+' (from '+crBase+')',true));
    if(w.length)add('hold-doac-'+d,G.meds,'Review '+d+' dose / hold (renal function)',w);});
  // ---- Fluids, sepsis & electrolytes
  if(hypot||lacHigh2){var wf=[];if(hypot)wf.push(pill(bpTxt,true));if(lacHigh2)wf.push(pill('Lactate '+LAC.v,true));if(hf)wf.push(pill('HF: watch volume',false));
    add('fluid-bolus',G.fluids,'Balanced crystalloid bolus 500 mL, then repeat lactate + BP reassessment',wf);}
  // ---- Respiratory & antimicrobials
  var copdDx=has(text+'\n'+pm,/\b(COPD|emphysema|chronic bronchitis)\b/),exac=has(text,/\bAECOPD\b|\bCOPD\b[^.\n]{0,25}\bexacerbat\w*|\bexacerbat\w*[^.\n]{0,25}\bCOPD\b/),wheeze=has(text,/\bwheez\w*\b/),
      hypox=(spo2!=null&&spo2<90)||has(text,/\bhypox\w*\b/);
  var wr=[];if(exac)wr.push(pill('COPD exacerbation',false));if(copdDx&&wheeze)wr.push(pill('Wheezes + COPD',false));if(copdDx&&hypox)wr.push(pill(spo2!=null&&spo2<90?'Hypoxia: SpO2 '+spo2+'%':'Hypoxia (notes)',spo2!=null&&spo2<90));
  if(exac||(copdDx&&(wheeze||hypox))){
    if(!anyMed(meds,STEROID))add('copd-steroid',G.resp,'Prednisone 40–50 mg PO daily × 5 days',wr);
    add('copd-bronch',G.resp,'Scheduled bronchodilators',wr);
    add('copd-spo2',G.resp,'Target SpO2 88–92%',wr);}
  var pneu=has(text,/\b(pneumonia|consolidation|lobar infiltrate|\bCAP\b)\b/),pcn=/\b(penicillin|pcn|amoxicillin|ampicillin|piperacillin|augmentin)\b/i.test(all)||has(text,/\b(penicillin|pcn|amoxicillin|ampicillin)\b[^.\n]{0,25}\ballerg\w*|\ballerg\w*[^.\n]{0,25}\b(?:penicillin|pcn|amoxicillin|ampicillin)\b/);
  if(pneu&&pcn&&!abx.some(function(a){return /doxycycline|levofloxacin|moxifloxacin/i.test(a);}))
    add('cap-nonpcn',G.resp,'Non-penicillin CAP antibiotic (e.g. respiratory fluoroquinolone or doxycycline)',[pill('Pneumonia / consolidation',false),pill('PCN allergy',true)]);
  // ---- Cardiac & VTE prophylaxis
  var af=has(text+'\n'+pm,/\b(atrial fibrillation|a-?fib|AF)\b/),rvr=(hr!=null&&hr>110)||has(text,/\bRVR\b|rapid ventricular response/);
  if(af&&rvr&&sbp!=null&&sbp<100)add('af-caution',G.card,'Caution: IV beta-blocker / CCB for rate control (borderline BP)',[pill('AF RVR'+(hr!=null?' HR '+hr:''),true),pill(bpTxt,true)]);
  var ther=anyMed(meds,THERAPEUTIC),therHeldByUser=held.some(function(k){return /^hold-doac-/.test(k);}),ufhOn=anyMed(meds,/\b(heparin|UFH)\b/i)||has(String(ctx.vte||''),/\b(heparin|UFH)\b/),
      bleed=has(text,/\b(melena|melaena|hematemesis|haematemesis|UGIB|GI bleed\w*|active bleed\w*|hemorrhag\w*|haemorrhag\w*)\b/);
  if(renalLow&&(!ther||therHeldByUser)&&!ufhOn&&!bleed)add('vte-ufh',G.card,'Unfractionated heparin 5,000 U SC q8–12h instead of LMWH',[pill(egTxt,true),pill(ther?'Therapeutic anticoag held':'No therapeutic anticoag',false)]);
  // ---- Endocrine & steroids: adrenal insufficiency / occult adrenal crisis -> stress-dose glucocorticoid
  // Trigger A: explicit mention (adrenal insufficiency / crisis, Addison, HPA axis suppression). Trigger B: a systemic glucocorticoid on the home / history list AND any of
  // steroid held / missed, NPO / vomiting / cannot take PO, SBP < 95, Na < 132, or unexplained glucose < 4.0. IV if NPO / vomiting / SBP < 95 / crisis, otherwise oral prednisone.
  var NAs=last(TS.series(labs,'na')),GLU=last(TS.series(labs,'gluc')),gc=TS.gcHas(ctx.gcHist!=null?ctx.gcHist:meds.join('\n')),
      aiExp=has(text+'\n'+pm,/\b(adrenal insufficiency|adrenal crisis|addison\w*|HPA[- ]axis suppression)\b/),crisis=has(text,/\badrenal crisis\b/),
      GCW='(?:prednisone|prednisolone|methylprednisolone|hydrocortisone|dexamethasone|budesonide|steroids?)',
      gcMissed=has(text,new RegExp('\\b'+GCW+'\\b[^.\\n]{0,30}\\b(?:held|withheld|missed|stopped|omitted|ran out|not given)\\b|\\b(?:held|withheld|missed|stopped|omitted|ran out of)\\b[^.\\n]{0,30}\\b'+GCW+'\\b')),
      noPO=has(text,/\b(NPO|nil per os|vomit\w*|emesis|not tolerating (?:PO|oral)|unable to (?:take|tolerate|keep down)[^.\n]{0,25}(?:PO|oral|pills|meds))\b/),
      lowNa=NAs&&NAs.v<132,diabMed=anyMed(meds,/\b(insulin|glargine|lantus|humalog|novorapid|glyburide|glibenclamide|gliclazide|glimepiride|repaglinide)\b/i),lowGlu=GLU&&GLU.v<4.0&&!diabMed;
  if(aiExp||(gc&&(gcMissed||noPO||hypot||lowNa||lowGlu))){
    var iv=noPO||hypot||crisis,wa=[];
    if(gc)wa.push(pill(iv?'Chronic steroid + NPO/hypotension':'Chronic steroid + acute illness',true));
    if(aiExp)wa.push(pill(crisis?'Adrenal crisis (notes)':'Adrenal insufficiency (notes)',crisis));
    if(gcMissed)wa.push(pill('Steroid held / missed',false));if(noPO)wa.push(pill('NPO / vomiting',false));
    if(hypot)wa.push(pill(bpTxt,true));if(lowNa)wa.push(pill('Na '+NAs.v,true));if(lowGlu)wa.push(pill('Glucose '+GLU.v,true));
    if(iv)add('ai-iv-hydrocortisone',G.endo,'Stress-dose IV hydrocortisone 100 mg IV stat, then 50 mg IV q8h (or IV methylprednisolone if preferred)',wa);
    else add('ai-oral-prednisone',G.endo,'Stress-dose oral prednisone 20–40 mg PO daily',wa);}
  // ---- Acid-base: js/acid-base-engine.js (window.AcidBase): labs + a fresh manual result from the Acid-Base tab (ctx.abManual); clean action text, group "ACID-BASE & ELECTROLYTES"
  try{var ABE=root.AcidBase;if(ABE){var abr=ABE.analyzeFromLabList(labs,{text:text,manual:ctx.abManual,aki:!!(renalLow||crRise)});
    abr.suggestedTreatments.forEach(function(t){add(t.key,G.acid,t.action,t.why.map(function(w){return pill(w.t,w.amb);}));});}}catch(e){}
  // ---- Electrolytes (K, Na, PO4, Mg, Ca; high or low): the NOW / ALSO lines of the Electrolytes tab (js/lytes-rules.js suggestLines) and the Sodium tab (tools/hypona), cleaned (no "Treat:", no parentheses).
  // Trigger = a lab value outside the range, or the word ("hypokalemia", "hyponatremia" ...) in the notes. One set per electrolyte however many triggers fire: this replaces the old generic K >= 5.5 rule.
  try{var LR2=root.LytesRules;
    if(LR2){
      var sx={npo:has(text,/\b(NPO|nil per os|unable to (?:take|swallow)[^.\n]{0,15}(?:PO|oral|pills))\b/),dialysis:has(text+'\n'+pm,/\b(dialysis|hemodialysis|haemodialysis)\b/)};
      var labv=function(re){return last((labs||[]).filter(function(l){return l&&re.test(String(l.name||'').trim())&&num(l.value)!=null;}).map(function(l){return {v:num(l.value)};}));};
      var mgL=labv(/^magnesium\b/i),poL=labv(/^phosph(?:ate|orus)\b/i),caL=labv(/^calcium\b(?!.*ioni)/i),icaL=labv(/ioni[sz]ed calcium|calcium.*ioni/i),albL=last(TS.series(labs,'alb'));
      var kv={K:K?K.v:null,Mg:mgL?mgL.v:null,phos:poL?poL.v:null,Ca:caL?caL.v:null,iCa:icaL?icaL.v:null,albumin:albL?albL.v:null,eGFR:egfr,creatinine:CR?CR.v:null,age:num(ctx.age),sex:/^F/i.test(ctx.sex||'')?'female':/^M/i.test(ctx.sex||'')?'male':null};
      var wkeys=LR2.wordKeysIn(text+'\n'+pm,function(t,re){return has(t,re);});
      var kPill={K:function(){return K&&(K.v<3.5||K.v>5.0)?pill('K+ '+K.v,true):null;},Mg:function(){return kv.Mg!=null&&(kv.Mg<0.7||kv.Mg>1.0)?pill('Mg '+kv.Mg,true):null;},
        phos:function(){return kv.phos!=null&&(kv.phos<0.8||kv.phos>1.45)?pill('PO4 '+kv.phos,true):null;},Ca:function(){var c=kv.iCa!=null?pill('iCa '+kv.iCa,true):kv.Ca!=null?pill('Ca '+kv.Ca,true):null;return c;}};
      var WL={hypoK:'Hypokalemia',hyperK:'Hyperkalemia',hypoMg:'Hypomagnesemia',hyperMg:'Hypermagnesemia',hypoPhos:'Hypophosphatemia',hyperPhos:'Hyperphosphatemia',hypoCa:'Hypocalcemia',hyperCa:'Hypercalcemia'};
      LR2.suggestLines(kv,sx,meds,[text,pm],wkeys).forEach(function(t,i){
        var w=[],lp=kPill[t.el]&&t.lab?kPill[t.el]():null;if(lp)w.push(lp);
        if(wkeys.indexOf(t.key)>-1)w.push(pill(WL[t.key]+' (notes)',false));if(!w.length)w.push(pill(WL[t.key],false));
        add('elec-'+t.key+'-'+t.tier+'-'+i,t.tier==='now'?G.el:G.elAlso,t.text,w);});
    }
    // Sodium: > 145 -> HyperRules.treatment (Sodium tab, high), < 135 -> HypoRules.plan blocks; the word alone counts too
    var NAv=last(TS.series(labs,'na')),hiNa=NAv&&NAv.v>145,loNa=NAv&&NAv.v<135,wHi=has(text+'\n'+pm,/\bhypernat(?:r)?(?:a)?emi[ac]\b/i),wLo=has(text+'\n'+pm,/\bhyponat(?:r)?(?:a)?emi[ac]\b/i);
    var naW=[];if(NAv&&(hiNa||loNa))naW.push(pill('Na+ '+NAv.v,true));
    var wt=num(ctx.weight);
    if((hiNa||(wHi&&!loNa))&&root.HyperRules){var HR=root.HyperRules,nav=NAv&&hiNa?NAv.v:null,hw=[].concat(naW);if(wHi)hw.push(pill('Hypernatremia (notes)',false));
      if(nav!=null){var water=HR.tbw?HR.tbw(wt,num(ctx.age),/^F/i.test(ctx.sex||'')?'female':'male'):null;
        HR.treatment({na:nav,symptoms:'none',water:water,acute:false,volume:'',meds:HR.meds?HR.meds(meds):undefined}).forEach(function(t,i){if(t.tier==='next')return;
          var a=LR2.cleanLine(t.text);if(a&&!/deficit needs weight/.test(a))add('elec-hyperNa-'+t.tier+'-'+i,t.tier==='now'?G.el:G.elAlso,a,hw);});}}
    if((loNa||(wLo&&!hiNa))&&root.HypoRules){var HY=root.HypoRules,lw=[].concat(naW);if(wLo)lw.push(pill('Hyponatremia (notes)',false));
      if(NAv&&loNa)(HY.plan({lim:HY.limits(false),st:null,wt:wt,na:NAv.v,symptoms:'none',acute:false,highRisk:false,meds:{},causeLabel:'incomplete',volume:''})||[]).forEach(function(b,bi){
        if(b.level==='info')return;b.items.forEach(function(it,ii){var a=LR2.cleanLine(it);if(a)add('elec-hypoNa-'+bi+'-'+ii,G.el,a,lw);});});}
  }catch(e){}
  // ---- Dementia / cognitive decline / delirium (same trigger as the workup rules in js/test-suggest.js); action text only, no prefix or rationale in the note line
  if(TS.DEM_RE&&has(text+'\n'+pm,TS.DEM_RE)){
    add('dem-hold-deliriogenic',G.dem,'Review & hold deliriogenic meds (anticholinergics, benzodiazepines, sedatives)',[pill('Dementia / delirium',false)]);
    add('dem-delirium-bundle',G.dem,'Non-pharmacologic delirium bundle (reorientation, sleep hygiene, glasses/hearing aids, bowel/bladder care)',[pill('Dementia / delirium',false)]);
    add('dem-precautions',G.dem,'Fall & wandering precautions + collateral baseline function history',[pill('Dementia admission',false)]);}
  items.sort(function(a,b){return GROUPS.indexOf(a.group)-GROUPS.indexOf(b.group);});
  return items;
}
function whyText(it){return (it.why||[]).map(function(w){return w.t;}).join('; ');}
function noteLine(it){return '- '+String(it.action||it.name).replace(/\s+/g,' ').trim();}   // label only: the trigger pills stay in the panel, never in the note
/* ---- Plan section of a daily note (plain text, "\n" lines) ---- */
var PLAN_H=/^\s*(?:#{1,3}\s*)?\**(?:plan|a\s*&\s*p|a\/p|assessment\s*(?:and|&|\/)\s*plan|impression\s*(?:and|&|\/)\s*plan)\**\s*:?\s*$/i,
    PLAN_WHOLE=/a\s*&\s*p|a\/p|assessment|impression/i,
    HEAD=/^\s*(?:#{1,3}\s+\S.*|[A-Z][A-Za-z0-9 &\/()'-]{1,40}:)\s*$/;
function findPlan(lines){var whole=-1,plain=-1;for(var i=0;i<lines.length;i++){if(!PLAN_H.test(lines[i]))continue;if(PLAN_WHOLE.test(lines[i])){if(whole<0)whole=i;}else plain=i;}
  var i0=whole>=0?whole:plain;if(i0<0)return null;var end=lines.length;
  if(whole<0){for(var j=i0+1;j<lines.length;j++){if(!/^\s*[-*•]/.test(lines[j])&&HEAD.test(lines[j])){end=j;break;}}}
  return {i:i0,end:end};}
function planSync(text,line,on,planMade){
  var base=String(text||''),want=String(line).trim(),lines=base.split('\n'),idx=-1;
  for(var k=0;k<lines.length;k++){if(lines[k].trim()===want){idx=k;break;}}
  if(on){if(idx>=0)return {text:base,res:'',planMade:!!planMade};   // already there: no duplicate
    var pl=findPlan(lines);
    if(!pl){var t=base.replace(/\s+$/,'');return {text:(t?t+'\n\n':'')+'Plan:\n'+line+'\n',res:'added',planMade:true};}
    var at=pl.i;for(var m=pl.end-1;m>pl.i;m--){if(lines[m].trim()){at=m;break;}}
    lines.splice(at+1,0,line);return {text:lines.join('\n'),res:'added',planMade:!!planMade};}
  if(idx<0)return {text:base,res:'',planMade:!!planMade};
  lines.splice(idx,1);if(idx>0&&lines[idx-1].trim()===''&&(idx>=lines.length||lines[idx].trim()===''))lines.splice(idx,1);
  if(planMade){var p2=findPlan(lines);if(p2&&/^\s*plan\s*:\s*$/i.test(lines[p2.i])){var body=false;for(var q=p2.i+1;q<p2.end;q++){if(lines[q].trim()){body=true;break;}}
    if(!body){lines.splice(p2.i,1);while(p2.i>0&&lines[p2.i-1].trim()===''&&(p2.i>=lines.length||lines[p2.i].trim()===''))lines.splice(--p2.i,1);planMade=false;while(lines.length&&!lines[lines.length-1].trim())lines.pop();}}}
  return {text:lines.join('\n'),res:'removed',planMade:!!planMade};}
function planLines(text){var lines=String(text||'').split('\n'),pl=findPlan(lines);return pl?lines.slice(pl.i+1,pl.end):[];}   // the lines inside the note's Plan section (used by js/learned-rules.js)
var TXX={planLines:planLines,suggest:suggest,noteLine:noteLine,whyText:whyText,planSync:planSync,GROUPS:GROUPS,ckdepi:ckdepi};
if(typeof module!=='undefined'&&module.exports)module.exports=TXX;
root.TX=TXX;
})(typeof window!=='undefined'?window:globalThis);
