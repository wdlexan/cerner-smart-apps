/* Learned rules (classic script, no DOM): window.LR + module.exports. A privacy-safe, LOCAL-ONLY memory for the Rounding notebook's "Suggested tests & workup" and
   "Suggested treatments & orders" panels. localStorage key tk_learned_rules_v1 (memory fallback when storage is blocked). It never reads or stores patient data:
   - what is stored is only {keywords, category, test labels, treatment labels} the user reviewed in the "+ Learn Rule" modal, and habit counters {diagnosis id, action label, useCount};
   - every string goes through LR.clean(): patient identifiers passed in (name, MRN, PHN, DOB ...), dates, phone numbers, e-mail addresses, long numbers, "Dr. Name" and MRN/PHN/DOB tags are removed;
   - a habit counts once per patient+day, remembered only as a one-way hash (never the patient id itself).
   State: { v:1, rules:[{id,title,category,group,keywords[],tests[],treatments[],body,created,source}], habits:{ "<dxId>||<normalised action>": {dx,label,action,useCount,seen[]} }, dismissed:[habit keys] }
   Rule records are shaped like diagnosis templates ({id,title,category,keywords,body}) so they can be pasted into js/diagnosis-templates.js.
   Unverified decision support: rules are whatever the user taught it; check local protocols. */
(function(root){
'use strict';
var KEY='tk_learned_rules_v1',MAX_RULES=100,MAX_HABITS=300,MAX_ITEMS=12,MAX_KW=12;
var CATS=['ENDOCRINE / METABOLIC','CARDIAC','RESPIRATORY','INFECTIOUS DISEASE','GI / HEPATIC','NEURO / TOX','RENAL / FLUIDS','OTHER'];
/* category -> the group header it joins in each panel (same names the built-in rules use, so learned items land under the existing headers) */
var GROUP_TESTS={'ENDOCRINE / METABOLIC':'Endocrine & metabolic','CARDIAC':'Cardiac & respiratory','RESPIRATORY':'Cardiac & respiratory','INFECTIOUS DISEASE':'Infection & sepsis','GI / HEPATIC':'GI & hepatic','NEURO / TOX':'Neuro & medication toxicity','RENAL / FLUIDS':'Electrolytes & renal','OTHER':'Learned'};
var GROUP_TREAT={'ENDOCRINE / METABOLIC':'Endocrine & steroids','CARDIAC':'Cardiac & VTE prophylaxis','RESPIRATORY':'Respiratory & antimicrobials','INFECTIOUS DISEASE':'Respiratory & antimicrobials','GI / HEPATIC':'GI & hepatic','NEURO / TOX':'Neuro & medication toxicity','RENAL / FLUIDS':'Fluids, sepsis & electrolytes','OTHER':'Learned'};
var KW_RE=/^[A-Za-z0-9](?:[A-Za-z0-9 ./+&'-]{0,58}[A-Za-z0-9])?$/;
/* a Plan line is a test (not a treatment) when it names a test AND has no treatment verb / drug unit */
var TESTW=/\b(cbc|lytes?|electrolytes?|bmp|cmp|creatinine|urea|lactate|troponins?|bnp|nt-?probnp|inr|ptt|d-?dimer|cortisol|acth|tsh|a1c|hba1c|cultures?|urinalysis|urine|ecg|ekg|echo|echocardiogram|tte|cxr|x-?ray|ct|mri|ultrasound|u\/s|doppler|vbg|abg|blood gas|levels?|panel|group (?:&|and) screen|crossmatch|serology|titre|titer|ck|ldh|ferritin|b12|folate|lipase|ammonia|osmolality)\b/i;
var TREATW=/\b(hold|start|give|continue|stop|increase|decrease|titrate|restart|discontinue|bolus|protocol|target|prednisone|hydrocortisone|insulin|antibiotic|mg|mcg|units?|iv|po|sc|im|nebs?|bronchodilators?|oxygen|o2|fluids?)\b/i;
function esc(s){return String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
function norm(a){return String(a==null?'':a).toLowerCase().replace(/\s+/g,' ').trim();}
function hash(str){var h=5381,i;str=String(str);for(i=0;i<str.length;i++)h=((h<<5)+h+str.charCodeAt(i))|0;return (h>>>0).toString(36);}
/* ---- storage ---- */
var mem=null,dirty=false;
function ls(){try{return typeof localStorage!=='undefined'?localStorage:(root.localStorage||null);}catch(e){return null;}}
function fresh(s){s=s&&typeof s==='object'?s:{};return {v:1,rules:Array.isArray(s.rules)?s.rules.filter(function(r){return r&&typeof r==='object'&&Array.isArray(r.keywords);}):[],habits:(s.habits&&typeof s.habits==='object'&&!Array.isArray(s.habits))?s.habits:{},dismissed:Array.isArray(s.dismissed)?s.dismissed:[]};}
function load(){var raw=null,l;if(dirty)raw=mem;else{l=ls();if(l){try{raw=l.getItem(KEY);}catch(e){}}if(raw==null)raw=mem;}var s=null;try{s=JSON.parse(raw||'null');}catch(e){}return fresh(s);}
function save(s){var raw=JSON.stringify(s),l=ls();mem=raw;dirty=true;if(l){try{l.setItem(KEY,raw);dirty=false;}catch(e){}}return true;}
function reset(){mem=null;dirty=false;var l=ls();if(l){try{l.removeItem(KEY);}catch(e){}}}
/* ---- PHI scrub ---- */
function clean(text,ids){var s=String(text==null?'':text);
  (ids||[]).forEach(function(id){id=String(id==null?'':id).trim();if(id.length<3)return;s=s.replace(new RegExp(esc(id),'gi'),' ');});
  s=s.replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g,' ')
     .replace(/(?:\+?1[-. ]?)?\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/g,' ')
     .replace(/\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/g,' ').replace(/\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b/g,' ')
     .replace(/\b(?:jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,?\s+\d{4})?\b/gi,' ')
     .replace(/\b(?:MRN|PHN|DOB|HCN)\b[:#\s-]*\S*/gi,' ')
     .replace(/\b(?:Dr|Mr|Mrs|Ms|Miss)\.?\s+[A-Z][\w'-]+/g,' ')
     .replace(/\b\d{5,}\b(?!\s*(?:mg|mcg|u|units?|ml|iu)\b)/gi,' ');
  s=s.replace(/\(\s*\)/g,' ').replace(/\s+([,.;:)])/g,'$1').replace(/\s+/g,' ').trim().replace(/^[-–•*\s]+/,'');
  return s.slice(0,140);}
function cleanKw(k,ids){var s=clean(k,ids).replace(/^[,;\s]+|[,;\s]+$/g,'');return KW_RE.test(s)?s:'';}
function uniq(list,fn){var seen={},out=[];list.forEach(function(x){var k=fn(x);if(k&&!seen[k]){seen[k]=1;out.push(x);}});return out;}
function cleanList(list,ids,max){return uniq((list||[]).map(function(x){return clean(x,ids);}).filter(function(x){return x.length>=3;}),norm).slice(0,max||MAX_ITEMS);}
/* ---- Plan section -> candidate tests / treatments ---- */
function isTest(c){return TESTW.test(c)&&!TREATW.test(c);}
function planItems(note,ids){var X=root.TX,lines=(X&&X.planLines)?X.planLines(note):[],t=[],r=[];
  lines.forEach(function(l){var m=String(l).match(/^\s*[-•*]\s+(.*\S)\s*$/);if(!m)return;var body=m[1],to=body.match(/^Test ordered:\s*(.*)$/i);
    if(to){to[1].split(/\s*,\s*/).forEach(function(x){x=clean(x,ids);if(x.length>=3)t.push(x);});return;}
    if(/^Test reviewed:/i.test(body))return;
    var c=clean(body,ids);if(c.length<3)return;(isTest(c)?t:r).push(c);});
  return {tests:uniq(t,norm).slice(0,MAX_ITEMS),treatments:uniq(r,norm).slice(0,MAX_ITEMS)};}
/* ---- rules ---- */
function kwHit(text,k){var re=new RegExp('(?:^|[^A-Za-z0-9])'+esc(k).replace(/\s+/g,'\\s+')+'(?![A-Za-z0-9])','i');return root.TS&&root.TS.has?root.TS.has(text,re):re.test(text);}
/* the note's own bullet lines (a ticked learned item, "- Test ordered: ...") must not re-trigger the rule that produced them, or an unticked item would vanish from the panel */
function strip(text,rules){var set={};rules.forEach(function(r){(r.tests||[]).concat(r.treatments||[]).forEach(function(x){set[norm(x)]=1;});});
  return String(text||'').split('\n').filter(function(l){var n=norm(l.replace(/^\s*[-•*]\s*/,''));return !(set[n]||/^\s*[-•*]\s*test (?:ordered|reviewed):/i.test(l));}).join('\n');}
function matchRules(text){var s=load(),t=strip(text,s.rules),out=[];s.rules.forEach(function(r){var hit=null;for(var i=0;i<r.keywords.length&&!hit;i++)if(kwHit(t,r.keywords[i]))hit=r.keywords[i];if(hit)out.push({rule:r,kw:hit});});return out;}
/* kind 'tests' -> [{key,name,group,why:[string],learned}]   kind 'treatments' -> [{key,name,action,group,why:[{t,amb}],learned}]; skips anything already suggested */
function surface(kind,text,existing){var have={};(existing||[]).forEach(function(it){have[norm(it.action||it.name)]=1;});var out=[];
  matchRules(text).forEach(function(m){var r=m.rule,list=kind==='tests'?(r.tests||[]):(r.treatments||[]),map=kind==='tests'?GROUP_TESTS:GROUP_TREAT;
    list.forEach(function(name,i){var n=norm(name);if(have[n])return;have[n]=1;
      var it={key:'lr-'+r.id+'-'+(kind==='tests'?'t':'x')+i,name:name,group:map[r.group]||'Learned',learned:{id:r.id,kind:'rule'}};
      if(kind==='tests')it.why=['Learned: '+m.kw];else{it.action=name;it.why=[{t:m.kw,amb:false}];}
      out.push(it);});});
  return out;}
function mergeGroups(items){var order=[];items.forEach(function(it){if(order.indexOf(it.group)<0)order.push(it.group);});
  var out=[];order.forEach(function(g){items.forEach(function(it){if(it.group===g)out.push(it);});});return out;}
function saveRule(o,ids){o=o||{};var kws=uniq((Array.isArray(o.keywords)?o.keywords:String(o.keywords||'').split(/[,;\n]/)).map(function(k){return cleanKw(k,ids);}).filter(Boolean),norm).slice(0,MAX_KW),
    tests=cleanList(o.tests,ids),treat=cleanList(o.treatments,ids),cat=CATS.indexOf(o.group)>=0?o.group:'OTHER';
  if(!kws.length)return {ok:false,error:'Add at least one trigger keyword.'};
  if(!tests.length&&!treat.length)return {ok:false,error:'Tick at least one test or treatment.'};
  var s=load(),sig=kws.map(norm).sort().join('|'),ex=null;
  s.rules.forEach(function(r){if(r.keywords.map(norm).sort().join('|')===sig)ex=r;});
  if(ex){ex.tests=uniq((ex.tests||[]).concat(tests),norm).slice(0,MAX_ITEMS*2);ex.treatments=uniq((ex.treatments||[]).concat(treat),norm).slice(0,MAX_ITEMS*2);ex.group=cat;ex.category=cat;ex.body=body(ex);save(s);return {ok:true,rule:ex,merged:true};}
  if(s.rules.length>=MAX_RULES)return {ok:false,error:'Too many learned rules (max '+MAX_RULES+'). Forget some first.'};
  var r={id:'learned-'+(kws[0].toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,28)||'rule')+'-'+Math.random().toString(36).slice(2,6),title:kws[0].charAt(0).toUpperCase()+kws[0].slice(1),category:cat,group:cat,keywords:kws,tests:tests,treatments:treat,created:new Date().toISOString().slice(0,10),source:'manual'};
  r.body=body(r);s.rules.push(r);save(s);return {ok:true,rule:r,merged:false};}
function body(r){return (r.treatments||[]).concat(r.tests||[]).map(function(x){return '- '+x;}).join('\n');}
/* ---- habits (2-use promotion) ---- */
/* dx = [{id,label}] diagnosis tags matched right now; actions = "- <action>" labels typed by hand in the Plan; seed = patient-id + date (only its hash is kept). Returns the habits that just reached 2 uses. */
function recordHabits(dx,actions,seed,ids){var s=load(),promoted=[],changed=false;
  (actions||[]).forEach(function(a){var act=clean(a,ids);if(act.length<3)return;var na=norm(act);
    (dx||[]).forEach(function(d){var key=d.id+'||'+na;if(s.dismissed.indexOf(key)>=0)return;var h=s.habits[key];
      if(!h){if(Object.keys(s.habits).length>=MAX_HABITS)return;h=s.habits[key]={dx:d.id,label:String(d.label||d.id).slice(0,60),action:act,useCount:0,seen:[]};}
      var sh=hash(seed+'|'+key);if((h.seen||[]).indexOf(sh)>=0)return;h.seen=(h.seen||[]).concat(sh).slice(-40);h.useCount=(h.useCount||0)+1;changed=true;if(h.useCount===2)promoted.push(h);});});
  if(changed)save(s);return promoted;}
function habitItems(dx,existing){var s=load(),have={},out=[];(existing||[]).forEach(function(it){have[norm(it.action||it.name)]=1;});
  (dx||[]).forEach(function(d){Object.keys(s.habits).forEach(function(k){var h=s.habits[k];if(!h||h.dx!==d.id||(h.useCount||0)<2||s.dismissed.indexOf(k)>=0)return;var n=norm(h.action);if(have[n])return;have[n]=1;
    out.push({key:'lh-'+hash(k),name:h.action,action:h.action,group:'Learned',why:[{t:d.label||h.label,amb:false}],learned:{id:k,kind:'habit'}});});});
  return out;}
function forget(id,kind){var s=load(),ok=false;
  if(kind==='rule'){var n=s.rules.length;s.rules=s.rules.filter(function(r){return r.id!==id;});ok=s.rules.length<n;}
  else{if(s.habits[id]){delete s.habits[id];ok=true;}if(s.dismissed.indexOf(id)<0){s.dismissed.push(id);ok=true;}s.dismissed=s.dismissed.slice(-200);}
  if(ok)save(s);return ok;}
/* ---- backup (also carried inside exportTemplatesJson / importTemplatesJson in js/diagnosis-templates.js) ---- */
function exportState(){var s=load(),h={};Object.keys(s.habits).forEach(function(k){var x=s.habits[k];if(x&&(x.useCount||0)>=1)h[k]={dx:x.dx,label:x.label,action:x.action,useCount:x.useCount};});
  return {version:1,rules:s.rules,habits:h,dismissed:s.dismissed};}
function exportJson(){return JSON.stringify(exportState(),null,2);}
function importState(o){var res={rules:0,habits:0,skipped:0};if(!o||typeof o!=='object')return res;var s=load();
  (Array.isArray(o.rules)?o.rules:[]).slice(0,MAX_RULES).forEach(function(r){if(!r||typeof r!=='object'){res.skipped++;return;}
    var kws=uniq((Array.isArray(r.keywords)?r.keywords:[]).map(function(k){return cleanKw(k);}).filter(Boolean),norm).slice(0,MAX_KW),t=cleanList(r.tests),x=cleanList(r.treatments),g=CATS.indexOf(r.group||r.category)>=0?(r.group||r.category):'OTHER';
    if(!kws.length||(!t.length&&!x.length)){res.skipped++;return;}
    var id=/^[a-z0-9][a-z0-9_-]{0,47}$/.test(String(r.id||''))?r.id:('learned-'+hash(kws.join('|')));
    var rec={id:id,title:String(r.title||kws[0]).slice(0,60),category:g,group:g,keywords:kws,tests:t,treatments:x,created:/^\d{4}-\d{2}-\d{2}$/.test(r.created||'')?r.created:'',source:'import'};rec.body=body(rec);
    var i=s.rules.findIndex(function(q){return q.id===id;});if(i>=0)s.rules[i]=rec;else if(s.rules.length<MAX_RULES)s.rules.push(rec);res.rules++;});
  var hb=(o.habits&&typeof o.habits==='object'&&!Array.isArray(o.habits))?o.habits:{};
  Object.keys(hb).slice(0,MAX_HABITS).forEach(function(k){var h=hb[k];if(!h||typeof h!=='object'||!/^[A-Za-z0-9_-]{1,48}$/.test(String(h.dx||''))){res.skipped++;return;}
    var act=clean(h.action);if(act.length<3){res.skipped++;return;}var key=h.dx+'||'+norm(act),c=Math.max(0,Math.min(99,parseInt(h.useCount,10)||0)),cur=s.habits[key];
    if(cur)cur.useCount=Math.max(cur.useCount||0,c);else if(Object.keys(s.habits).length<MAX_HABITS)s.habits[key]={dx:h.dx,label:String(h.label||h.dx).slice(0,60),action:act,useCount:c,seen:[]};res.habits++;});
  (Array.isArray(o.dismissed)?o.dismissed:[]).slice(0,200).forEach(function(k){k=String(k).slice(0,200);if(s.dismissed.indexOf(k)<0)s.dismissed.push(k);});
  save(s);return res;}
/* merge a tk_learned_rules.json file (a bare rules array, or exportState() output) into the saved rules: same id = replaced (updated); same keyword set = tests/treatments unioned; otherwise appended. Habits are left alone. */
function mergeRules(o){var res={added:0,updated:0,skipped:0},list=Array.isArray(o)?o:(o&&Array.isArray(o.rules)?o.rules:null);if(!list)return {ok:false,error:'No rules array found in that file.'};
  var s=load(),sigOf=function(k){return k.map(norm).sort().join('|');};
  list.slice(0,MAX_RULES).forEach(function(r){if(!r||typeof r!=='object'){res.skipped++;return;}
    var kws=uniq((Array.isArray(r.keywords)?r.keywords:[]).map(function(k){return cleanKw(k);}).filter(Boolean),norm).slice(0,MAX_KW),t=cleanList(r.tests),x=cleanList(r.treatments),g=CATS.indexOf(r.group||r.category)>=0?(r.group||r.category):'OTHER';
    if(!kws.length||(!t.length&&!x.length)){res.skipped++;return;}
    var id=/^[a-z0-9][a-z0-9_-]{0,47}$/.test(String(r.id||''))?r.id:('learned-'+hash(kws.join('|'))),sig=sigOf(kws),i=s.rules.findIndex(function(q){return q.id===id;});
    if(i>=0){var old=s.rules[i],rec={id:id,title:String(r.title||kws[0]).slice(0,60),category:g,group:g,keywords:kws,tests:t,treatments:x,created:old.created||(/^\d{4}-\d{2}-\d{2}$/.test(r.created||'')?r.created:''),source:old.source||'import'};rec.body=body(rec);
      if(JSON.stringify([old.keywords,old.tests,old.treatments,old.group])===JSON.stringify([rec.keywords,rec.tests,rec.treatments,rec.group]))res.skipped++;else{s.rules[i]=rec;res.updated++;}return;}
    i=s.rules.findIndex(function(q){return sigOf(q.keywords||[])===sig;});
    if(i>=0){var ex=s.rules[i],nt=uniq((ex.tests||[]).concat(t),norm).slice(0,MAX_ITEMS*2),nx=uniq((ex.treatments||[]).concat(x),norm).slice(0,MAX_ITEMS*2);
      if(nt.length===(ex.tests||[]).length&&nx.length===(ex.treatments||[]).length){res.skipped++;return;}ex.tests=nt;ex.treatments=nx;ex.body=body(ex);res.updated++;return;}
    if(s.rules.length>=MAX_RULES){res.skipped++;return;}
    var rec2={id:id,title:String(r.title||kws[0]).slice(0,60),category:g,group:g,keywords:kws,tests:t,treatments:x,created:/^\d{4}-\d{2}-\d{2}$/.test(r.created||'')?r.created:'',source:'import'};rec2.body=body(rec2);s.rules.push(rec2);res.added++;});
  if(res.added||res.updated)save(s);res.ok=true;return res;}
var LRX={KEY:KEY,mergeRules:mergeRules,CATS:CATS,GROUP_TESTS:GROUP_TESTS,GROUP_TREAT:GROUP_TREAT,clean:clean,planItems:planItems,matchRules:matchRules,surface:surface,mergeGroups:mergeGroups,saveRule:saveRule,recordHabits:recordHabits,habitItems:habitItems,forget:forget,
  rules:function(){return load().rules;},state:load,exportState:exportState,exportJson:exportJson,importState:importState,_reset:reset};
if(typeof module!=='undefined'&&module.exports)module.exports=LRX;
root.LR=LRX;
})(typeof window!=='undefined'?window:globalThis);
