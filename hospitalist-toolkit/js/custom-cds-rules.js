/* Custom CDS rules ("Quick-Add Treatment Rule"; classic script, no DOM): window.CCR + module.exports.
   Local-only diagnosis -> workup / treatment mappings added on the fly during rounds, so they can be promoted to the codebase later (Copy JSON for GitHub).
   localStorage key tk_custom_cds_rules_v1 = [{id, condition, keywords:string[], workup:string[], treatments:string[], createdAt}]. Never holds patient data.
   Note formatting rules are enforced on save: "Treat:" prefixes and "(...)" text are stripped from every workup / treatment line.
   Matching reuses the notebook's negation filter (TS.has in js/test-suggest.js: "no", "denies", "ruled out", "resolved" ... before the keyword = no trigger).
   surface() returns items shaped like the built-in ones, so the "Suggested tests & workup" / "Suggested treatments & orders" panels tick them into the note exactly the same way.
   Unverified decision support: rules are whatever the user typed; check local protocols. */
(function(root){
'use strict';
var KEY='tk_custom_cds_rules_v1',MAX_RULES=200,GROUP='Custom rules';
function esc(s){return String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
function norm(a){return String(a==null?'':a).toLowerCase().replace(/\s+/g,' ').trim();}
var mem=null;
function ls(){try{return typeof localStorage!=='undefined'?localStorage:(root.localStorage||null);}catch(e){return null;}}
function load(){var raw=null,l=ls();if(l){try{raw=l.getItem(KEY);}catch(e){}}if(raw==null)raw=mem;var a=null;try{a=JSON.parse(raw||'null');}catch(e){}
  return Array.isArray(a)?a.filter(function(r){return r&&typeof r==='object'&&Array.isArray(r.keywords)&&r.keywords.length;}):[];}
function save(list){var raw=JSON.stringify(list),l=ls();mem=raw;if(l){try{l.setItem(KEY,raw);}catch(e){}}notify();return list;}
function notify(){try{if(root.dispatchEvent&&typeof root.CustomEvent==='function')root.dispatchEvent(new root.CustomEvent('tk-custom-rules-changed'));}catch(e){}}
/* one workup / treatment line: no "Treat:" prefix, no leading bullet, no "(...)" text (nested too), single spaces */
function cleanLine(s){var t=String(s==null?'':s).replace(/^\s*[-•*]\s*/,'').replace(/^\s*Treat\s*:\s*/i,'');
  for(var i=0;i<4&&/\([^()]*\)/.test(t);i++)t=t.replace(/\s*\([^()]*\)/g,'');
  t=t.replace(/[()]/g,'').replace(/^\s*Treat\s*:\s*/i,'').replace(/\s+([,.;:])/g,'$1').replace(/\s+/g,' ').trim();return t.slice(0,160);}
function lines(v){var a=Array.isArray(v)?v:String(v==null?'':v).split(/\n/),seen={},out=[];a.forEach(function(x){var c=cleanLine(x);if(c.length>=2&&!seen[norm(c)]){seen[norm(c)]=1;out.push(c);}});return out;}
function keywords(v){var a=Array.isArray(v)?v:String(v==null?'':v).split(/[,;\n]/),seen={},out=[];a.forEach(function(x){var c=String(x).replace(/\s+/g,' ').trim();if(c.length>=2&&c.length<=60&&!seen[norm(c)]){seen[norm(c)]=1;out.push(c);}});return out.slice(0,20);}
/* o = {id?, condition, keywords (array or comma text), workup (array or newline text), treatments}; id given = edit that rule in place */
function saveRule(o){o=o||{};var cond=String(o.condition||'').replace(/\([^()]*\)/g,'').replace(/\s+/g,' ').trim().slice(0,80),kws=keywords(o.keywords),wk=lines(o.workup),tx=lines(o.treatments);
  if(!cond)return {ok:false,error:'Condition / diagnosis name is required.'};
  if(!kws.length)return {ok:false,error:'Add at least one trigger keyword (comma-separated).'};
  if(!tx.length)return {ok:false,error:'Add at least one treatment line.'};
  var list=load(),i=o.id?list.findIndex(function(r){return r.id===o.id;}):-1;
  if(i>=0){var r0=list[i];list[i]={id:r0.id,condition:cond,keywords:kws,workup:wk,treatments:tx,createdAt:r0.createdAt||new Date().toISOString()};save(list);return {ok:true,rule:list[i],edited:true};}
  if(list.length>=MAX_RULES)return {ok:false,error:'Too many custom rules (max '+MAX_RULES+'). Delete some first.'};
  var rule={id:'custom-'+(cond.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,28)||'rule')+'-'+Math.random().toString(36).slice(2,6),condition:cond,keywords:kws,workup:wk,treatments:tx,createdAt:new Date().toISOString()};
  list.push(rule);save(list);return {ok:true,rule:rule,edited:false};}
function remove(id){var list=load(),n=list.length;list=list.filter(function(r){return r.id!==id;});if(list.length<n){save(list);return true;}return false;}
/* the note's own "- <line>" lines must not re-trigger the rule that produced them, or an unticked item would vanish from the panel */
function strip(text,list){var set={};list.forEach(function(r){(r.workup||[]).concat(r.treatments||[]).forEach(function(x){set[norm(x)]=1;});});
  return String(text||'').split('\n').filter(function(l){var n=norm(l.replace(/^\s*[-•*]\s*(?:Treat:\s*)?/i,''));return !(set[n]||/^\s*[-•*]\s*test (?:ordered|reviewed):/i.test(l));}).join('\n');}
function kwHit(text,k){var re=new RegExp('(?:^|[^A-Za-z0-9])'+esc(k).replace(/\s+/g,'\\s+')+'(?![A-Za-z0-9])','i');
  if(root.TS&&root.TS.has)return root.TS.has(text,re);   // existing negation filter
  var m=re.exec(text);return !!m&&!/\b(no|denies|denied|negative for|without|not|nil|ruled out|r\/o'?d|resolved)\b[^.;\n]{0,25}$/i.test(String(text).slice(Math.max(0,m.index-40),m.index).split(/[.\n;]/).pop());}
function match(text){var list=load(),t=strip(text,list),out=[];list.forEach(function(r){var hit=null;for(var i=0;i<r.keywords.length&&!hit;i++)if(kwHit(t,r.keywords[i]))hit=r.keywords[i];if(hit)out.push({rule:r,kw:hit});});return out;}
/* kind 'tests' -> [{key,name,group,why:[string],custom}]   kind 'treatments' -> [{key,name,action,group,why:[{t,amb}],custom}]; skips anything the panel already suggests */
function surface(kind,text,existing){var have={},out=[];(existing||[]).forEach(function(it){have[norm(it.action||it.name)]=1;});
  match(text).forEach(function(m){var r=m.rule,list=kind==='tests'?(r.workup||[]):(r.treatments||[]);
    list.forEach(function(name,i){var n=norm(name);if(have[n])return;have[n]=1;
      var it={key:'cc-'+r.id+'-'+(kind==='tests'?'t':'x')+i,name:name,group:GROUP,custom:{id:r.id,condition:r.condition}};
      if(kind==='tests')it.why=['Custom: '+r.condition];else{it.action=name;it.why=[{t:r.condition,amb:true}];}
      out.push(it);});});
  return out;}
function exportJson(){return JSON.stringify(load(),null,2);}
var API={KEY:KEY,GROUP:GROUP,cleanLine:cleanLine,rules:load,saveRule:saveRule,remove:remove,match:match,surface:surface,exportJson:exportJson,_reset:function(){mem=null;var l=ls();if(l){try{l.removeItem(KEY);}catch(e){}}}};
if(typeof module!=='undefined'&&module.exports)module.exports=API;
root.CCR=API;
})(typeof window!=='undefined'?window:globalThis);
