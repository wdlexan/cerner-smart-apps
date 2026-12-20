/* Overview & DC handover format. Classic script: window.OVDC + module.exports. Pure text logic, no DOM.
   OVDC.build(ctx) -> text in the fixed 5-section layout; each problem is a "- Title:" line with its details on the next line (plain text, no asterisks); other sections use "- ".
   ctx = {overview[], status[], problems[{text,plan}], abx[{drug,route,day,days,last,indication}],
          pending[{test,expected,status,result}], watch[{item,plan}], meds[], followup[], target}  (all strings/arrays optional) */
(function(root){
  var STOP={with:1,from:1,that:1,this:1,acute:1,chronic:1,disease:1,likely:1,rule:1,plan:1,start:1,continue:1,check:1,daily:1};
  function words(s){return String(s||'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').split(/\s+/).filter(function(w){return w.length>=3&&!STOP[w];});}
  function hit(a,b){var wa=words(a),wb=words(b);return wa.some(function(w){return wb.some(function(v){return v===w||(w.length>=5&&v.length>=5&&(v.indexOf(w)===0||w.indexOf(v)===0));});});}
  function clean(s){return String(s==null?'':s).replace(/\s+/g,' ').trim();}
  function plain(s){return clean(String(s==null?'':s).replace(/\*+/g,'').replace(/^#+\s*/,''));}
  function sentence(s){s=clean(s);return s&&!/[.!?]$/.test(s)?s+'.':s;}
  function title(s){return plain(s).replace(/:+$/,'');}
  /* one problem = a "- Title:" line, then its details on the next line (plain text, no Markdown) */
  function block(t,parts){var d=parts.map(sentence).filter(Boolean).join(' ');return d?['- '+title(t)+':',d]:['- '+title(t)+':'];}
  function bullets(a){a=(a||[]).map(clean).filter(Boolean);return a.length?a.map(function(x){return '- '+x.replace(/^[-•*]\s*/,'');}):['- [__]'];}
  function ifThen(text){var out=[];String(text||'').split(/[\n;]+|(?<=\.)\s+/).forEach(function(s){s=clean(s);if(/\bif\b[^,]*(,|\bthen\b)/i.test(s)||/\bif\b.*\b(then|->|→)/i.test(s))out.push(s.replace(/\.$/,''));});return out;}
  function abxTxt(a){return a.drug+(a.route?' '+a.route:'')+(a.day&&a.days?' day '+a.day+' of '+a.days:a.day?' day '+a.day:'')+(a.last?' (last dose '+a.last+')':'');}
  function issueLine(pr,ctx,used){
    var m=clean(pr.text),bits=[];
    var plan=clean(pr.plan);
    var cond=ifThen(pr.plan);
    var planMain=plan;cond.forEach(function(c){planMain=planMain.replace(c,'');});
    planMain=clean(planMain.replace(/^[;,.\s-]+|[;,.\s-]+$/g,'').replace(/\s*;\s*;/g,';'));
    var head=planMain;
    (ctx.abx||[]).forEach(function(a,i){if(!used.abx[i]&&(hit(a.indication,m)||hit(pr.plan,a.drug))){used.abx[i]=1;bits.push('Abx: '+abxTxt(a));}});
    var pend=[];(ctx.pending||[]).forEach(function(t,i){if(!used.pend[i]&&hit(t.test,m+' '+pr.plan)){used.pend[i]=1;pend.push(clean(t.test)+(t.expected?' ('+t.expected+')':'')+(t.result?': '+clean(t.result):''));}});
    if(pend.length)bits.push('Pending: '+pend.join(', '));
    (ctx.watch||[]).forEach(function(w,i){if(!used.watch[i]&&hit(w.item,m)){used.watch[i]=1;if(w.plan)cond.push('if '+clean(w.item).replace(/^if\s+/i,'')+', then '+clean(w.plan));else bits.push('Watch: '+clean(w.item));}});
    var parts=[plain(head)].concat(bits.map(plain));
    cond.forEach(function(c){c=plain(c);parts.push(/^if\b/i.test(c)?c.replace(/^if/,'If'):'If '+c);});
    return block(m,parts.filter(Boolean));}
  function issues(ctx){
    var used={abx:{},pend:{},watch:{}},out=[];
    (ctx.problems||[]).forEach(function(pr){if(clean(pr.text))out.push.apply(out,issueLine(pr,ctx,used));});
    var ab=(ctx.abx||[]).filter(function(a,i){return !used.abx[i];}).map(abxTxt);
    if(ab.length)out.push.apply(out,block('Antimicrobials',[ab.join('; ')]));
    var pe=(ctx.pending||[]).filter(function(t,i){return !used.pend[i];}).map(function(t){return clean(t.test)+(t.expected?' ('+t.expected+')':'')+(t.result?': '+clean(t.result):'');});
    if(pe.length)out.push.apply(out,block('Pending tests',[pe.join('; ')]));
    (ctx.watch||[]).forEach(function(w,i){if(!used.watch[i]&&clean(w.item))out.push.apply(out,block(w.item,w.plan?['If '+plain(w.item).replace(/^if\s+/i,'')+', then '+plain(w.plan)]:[]));});
    return out.length?out:['- [__]'];}
  function build(ctx){ctx=ctx||{};var o=[];
    o.push('Patient Overview & Course');o.push.apply(o,bullets(ctx.overview));
    o.push('Current Status & Vitals');o.push.apply(o,bullets(ctx.status));
    o.push('Issues/Plan');o.push.apply(o,issues(ctx));
    o.push('Medication Changes');o.push.apply(o,bullets(ctx.meds));
    o.push('Discharge & Follow-Up Plan (Target: '+(clean(ctx.target)||'TBD')+')');o.push.apply(o,bullets(ctx.followup));
    return o.join('\n');}
  var api={build:build,issues:issues,ifThen:ifThen};
  root.OVDC=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
