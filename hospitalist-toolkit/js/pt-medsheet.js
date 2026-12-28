/* Patient Friendly Medication List (window.MEDSHEET + module.exports): a 1-page printable sheet built from the notebook's
   medication list, discharge medication changes and antibiotics. Runs in this browser only. Doses are never altered.
   A home med that was not ordered, or was ordered differently, in hospital is NOT assumed to continue: it stays under
   "check before taking" until someone picks what happens (p.discharge.msDecide). */
(function(root){
'use strict';
var ASK='Ask your doctor or pharmacist';
/* EHR screen text, HTML and reader warnings that come along with a paste */
function clean(s){return String(s==null?'':s).replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&')
  .replace(/⚠\s*check\b|⚠[^,;|]*/gi,' ').replace(/\bWFTC\b[^|;\n]*/g,' ').replace(/\s*-\s*RANGE DOSE/gi,'')
  .replace(/\b(?:start|stop date\/time|last (?:dose|given|filled|taken)|refills?|order(?:ed)? (?:details|date|by)|dispensed?|prescriber|indication for use)\s*:[^,;|\n]*/gi,' ')
  .replace(/[\[(]\s*(?:un)?(?:reconciled|documented|ordered|active|taking|not taking|verified|suspended|pending)\s*[\])]/gi,' ')
  .replace(/\b(?:order details|unreconciled|duplicate(?: therapy)? (?:warning|alert)|interaction (?:warning|alert))\b/gi,' ')
  .replace(/\s+/g,' ').replace(/^[\s,;|•*\-]+|[\s,;|]+$/g,'');}
var ROUTES=[[/^(po|oral|orally|by mouth)$/i,'by mouth'],[/^(sl|sublingual)$/i,'under the tongue'],[/^(sc|sq|subcut|subcutaneous(ly)?)$/i,'injection under the skin'],
  [/^(iv|ivp|ivpb|intravenous)$/i,'into a vein'],[/^(im|intramuscular)$/i,'injection into a muscle'],[/^(inh|inhaled|inhalation)$/i,'breathed in (inhaler)'],
  [/^(neb|nebulized|nebulised|nebulizer)$/i,'breathed in (nebulizer)'],[/^(pr|rectal|rectally)$/i,'into the rectum'],[/^(top|topical|topically)$/i,'on the skin'],
  [/^(ng|peg|nj|gt|feeding tube)$/i,'by feeding tube'],[/^(td|transdermal|patch)$/i,'skin patch'],[/^(in|nasal|intranasal)$/i,'in the nose'],[/^(ophth|ophthalmic|eye)$/i,'in the eye']];
function route(s){return clean(s).split(/\s*[\/,]\s*/).filter(Boolean).map(function(x){for(var i=0;i<ROUTES.length;i++)if(ROUTES[i][0].test(x))return ROUTES[i][1];return x;}).join(' or ');}
var H='(?:h|hr|hrs|hour|hours)\\b';
var SIG=[
  [/\bAM\s*(?:&|and)\s*(?:at )?supper\b/gi,'in the morning and at supper'],
  [/\bonce\s+(?:daily|a day|per day)\b/gi,'once a day'],[/\bonce\s+weekly\b/gi,'once a week'],[/\btwice\s+(?:daily|a day)\b/gi,'2 times a day'],
  [/\bthree times\s+(?:daily|a day)\b/gi,'3 times a day'],[/\bfour times\s+(?:daily|a day)\b/gi,'4 times a day'],[/\btimes\s+daily\b/gi,'times a day'],[/\bqod\b/gi,'every other day'],
  [new RegExp('\\bq\\.?\\s*(\\d+)\\s*(?:-|–|to)\\s*(\\d+)\\s*'+H,'gi'),'every $1 to $2 hours'],
  [new RegExp('\\bq\\.?\\s*(\\d+)\\s*'+H,'gi'),'every $1 hours'],
  [/\bq\.?\s*(\d+)\s*(?:d|days?)\b/gi,'every $1 days'],[/\bq\.?\s*(\d+)\s*(?:wk|wks|weeks?)\b/gi,'every $1 weeks'],
  [/\bq\.?i\.?d\b\.?/gi,'4 times a day'],[/\bt\.?i\.?d\b\.?/gi,'3 times a day'],[/\bb\.?i\.?d\b\.?/gi,'2 times a day'],
  [/\b(?:qhs|q\.h\.s\.|hs)\b/gi,'at bedtime'],[/\b(?:qam|q\.a\.m\.)/gi,'every morning'],[/\b(?:qpm|q\.p\.m\.)/gi,'every evening'],
  [/\b(?:qweekly|qweek|q\s*wk|(?<!once a )weekly)\b/gi,'once a week'],[/\b(?:q\.?d\.?|qday|q day|od|daily)(?![a-z])/gi,'once a day'],
  [/\bprn\s+(?:for\s+)?(?=[a-z])/gi,'as needed for '],[/\bprn\b/gi,'as needed'],
  [/\bac\b/gi,'before meals'],[/\bpc\b/gi,'after meals'],[/\b(?:cc|wm)\b/gi,'with meals'],[/\bstat\b/gi,'right away']];
/* shorthand -> plain words; numbers and units are left exactly as written */
function plain(s){var t=clean(s);SIG.forEach(function(r){t=t.replace(r[0],r[1]);});
  t=t.replace(/\b(po|oral|sl|sc|sq|subcut|iv|im|inh|neb|pr|ng|peg)\b/gi,function(x){return route(x);})
     .replace(/(\d|½|¼|half)\s*tabs?\b/gi,function(x,n){return n+(/^1$/.test(n)?' tablet':' tablets');}).replace(/(\d)\s*caps?\b/gi,function(x,n){return n+' capsule'+(n==='1'?'':'s');})
     .replace(/(^|[^\d.])((?:0?\.\d+|½|¼) )tablets\b/g,'$1$2tablet');
  return t.replace(/\s+/g,' ').trim();}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
/* escaped text with split doses, food instructions and stop dates in bold */
var BOLD=/((?:(?<![\d.])0\.(?:5|25)|(?<!\d)1\/[24]|½|¼|\bhalf(?: a)?)\s*(?:of a )?(?:tablet|tab|capsule)s?\b|\b(?:with (?:food|meals?|breakfast|lunch|supper|dinner)|before (?:meals?|breakfast)|after meals?|on an empty stomach|without food)\b|\bstop(?: after| on)? (?:[A-Z][a-z]{2} \d{1,2}(?:, \d{4})?|\d{4}-\d\d-\d\d))/gi;
function bold(s){return esc(s).replace(BOLD,'<b>$1</b>');}
function defKey(n){var mn=root.MedNotes||(typeof require==='function'?require('./med-notes.js'):null);return mn?mn.normalize(n):String(n||'').toLowerCase().trim();}
/* a typed "Medication and dose" line -> name + the rest */
function splitMed(s){var t=clean(s),m=t.match(/\s(?=\d|½|¼|(?:po|oral|iv|sc|sl)\b)/i);return m?{name:t.slice(0,m.index),sig:t.slice(m.index+1)}:{name:t,sig:''};}
function price(m){var P=root.MedPricing;return P?P.suffix(m).trim():'';}
/* "Mint-Furosemide 20 mg oral tab" -> ['Mint-Furosemide','20 mg oral tab']. A second ingredient after the strength keeps the name whole. */
var FORM='(?:oral|tablets?|tabs?|capsules?|caps?|inhaler|nebules?|solution|suspension|patch|cream|ointment|drops|injection|EC|SR|XL|MR)';
function splitName(n){var s=String(n||''),m=s.match(new RegExp('\\s(?=\\d[\\d.,/-]*\\s*(?:mg|mcg|g|mL|units?|IU|mEq|mmol|%)(?![a-z])|'+FORM+'\\b)','i'));
  if(!m)return [s,''];var head=s.slice(0,m.index),rest=s.slice(m.index+1);
  var words=rest.replace(new RegExp('\\b'+FORM+'\\b|\\b(?:mg|mcg|g|mL|units?|IU|mEq|mmol|per|puffs?|dose)\\b','gi'),' ').match(/[a-z]{3,}/i);
  return words?[s,'']:[head,rest];}
/* a pasted 3-in-1 answer -> {o1,o2,o3}; LaTeX page breaks are dropped */
function parseOutputs(t){var out={o1:'',o2:'',o3:''},cur='';
  String(t||'').replace(/\\(?:pagebreak|newpage|clearpage)\b(\{\})?/g,'').split('\n').forEach(function(l){
    var h=l.match(/^\s*(?:#{1,6}\s*)?\**\s*OUTPUT\s*([123])\b/i);if(h){cur='o'+h[1];return;}
    if(cur&&!/^\s*-{3,}\s*$/.test(l))out[cur]+=l+'\n';});
  return out;}
/* "What It's For" column of the pasted Output 3 tables -> {drug key: reason}. Only this column is taken from the AI: doses stay the chart's. */
function parseWhatFor(t,key){key=key||defKey;var map={},col=-1,o3=parseOutputs(t).o3;
  o3.split('\n').forEach(function(l){l=l.trim();if(l.charAt(0)!=='|'){col=-1;return;}
    var c=l.replace(/^\||\|$/g,'').split('|').map(function(x){return x.trim();});
    var head=c.map(function(x){return x.toLowerCase().replace(/[*_’']/g,'');}).indexOf('what its for');if(head>=0){col=head;return;}
    if(col<1||!c[col])return;
    var name=splitName(clean(c[0].split(/<br\s*\/?>/i)[0].replace(/\*\*|__/g,'')))[0],use=clean(c[col].replace(/\*\*|__/g,''));
    if(!name||!use||/^(?:[-—–]+|n\/?a|blank|unknown|unclear)$/i.test(use)||/ask your|confirm/i.test(use)||use.split(' ').length>6)return;
    map[key(name)]=use;});
  return map;}
function row(m,note){var sig=clean(m.freq).replace(/,?\s*\bPRN\b(?!\s+[A-Za-z])/i,''),when=plain(sig);
  if(m.prn&&!/as needed/.test(when))when=(when?when+' ':'')+'as needed';
  return {name:clean(m.name),price:price(m),how:plain(m.dose)||ASK,route:route(m.route)||'',when:when||ASK,notes:note?[note]:[]};}
var AUTO=/Home med not ordered in hospital — confirm|Verify manually:|vs home:|formulary swap|New in hospital — continue at discharge\?/i;

/* p = notebook patient. o = {key, isHome(group), isJunk(m), cmp (compareMeds result or null), abxLast(a) -> 'YYYY-MM-DD'|'', fmt(iso), today} */
function build(p,o){o=o||{};var key=o.key||defKey,isHome=o.isHome||function(g){return /home|documented|prescri|outpatient/i.test(g||'');},fmt=o.fmt||function(d){return d;};
  var a=p.admission||{},d=p.discharge||{},dec=d.msDecide||{},out={neu:[],cont:[],stop:[],ask:[],decide:[],warnings:[]};
  var meds=(a.meds||[]).filter(function(m){return m&&clean(m.name)&&!(o.isJunk&&o.isJunk(m));});
  var home=meds.filter(function(m){return isHome(m.group);}),inpt=meds.filter(function(m){return !isHome(m.group);});
  /* lines typed (or edited) by a person win; untouched lines from "Compare / refresh" are only suggestions */
  var typed={};(d.medChanges||[]).forEach(function(x){if(!x||!clean(x.med)||(x.auto&&AUTO.test(x.reason||''))||x.type==='Continued in hospital')return;var s=splitMed(x.med);typed[key(s.name)]={x:x,name:s.name,sig:s.sig};});
  var held={},changed={},newIn=[],r=o.cmp;
  if(r){(r.held||[]).forEach(function(m){held[key(m.name)]=true;});(r.changed||[]).forEach(function(c){if(!(c.alias&&c.kind==='same'))changed[key(c.h.name)]=c.i;});
    newIn=(r.newIn||[]).filter(function(m){return !m.prn&&!/continuous|discontinued/i.test(m.group||'')&&(!m.dc||m.dc==='Continue')&&!(o.isIVF&&o.isIVF(m));});}
  var done={},stopRow=function(name,why){out.stop.push({name:clean(name),why:plain(why)||'Per hospital team'});};
  home.forEach(function(m){var k=key(m.name);if(done[k])return;done[k]=true;var t=typed[k],dc=t?t.x.type:(m.dc||'Continue'),why=clean(t?t.x.reason:m.why),pick=dec[k];
    if(/^Stopped/.test(dc))return stopRow(m.name,why);
    if(/^Held/.test(dc))return stopRow(m.name,'On hold — ask when to restart'+(why?'. '+why:''));
    if(t&&dc==='Dose changed'){out.cont.push({name:clean(m.name),price:price({name:m.name,dose:t.sig,route:m.route,freq:t.sig}),how:plain(t.sig)||ASK,route:route(m.route),when:/\b(od|daily|bid|tid|qid|qod|q\d|q\.|qam|qpm|qhs|hs|weekly|prn|once|twice|times|every|morning|evening|bedtime)/i.test(t.sig)?'':row(m).when,notes:['New dose'+(why?': '+plain(why):'')]});return;}
    if(dc==='New this admission'){out.neu.push(row(m,plain(why)));return;}
    if(pick==='stop')return stopRow(m.name,why);
    if(pick==='hosp'&&changed[k]){out.cont.push(row(Object.assign({},changed[k],{name:m.name}),'Dose changed in hospital'));return;}
    if(!pick&&!t&&(changed[k]||(held[k]&&dc!=='Dose changed'))){var h=changed[k];
      out.ask.push(row(m,h?'Was different in hospital':'Not given in hospital'));
      out.decide.push({key:k,name:clean(m.name),why:h?'ordered differently in hospital ('+[h.dose,h.route,h.freq].filter(Boolean).join(' ')+')':'not ordered in hospital',
        opts:[['home','Continue home dose']].concat(h?[['hosp','Use hospital dose']]:[],[['stop','Stop']])});return;}
    if(dc==='Dose changed'&&!pick){out.ask.push(row(m,'Dose changed — confirm the new dose'));out.warnings.push(clean(m.name)+': marked "Dose changed" but no new dose is written. Add it under Medication changes.');return;}
    var n=plain(why);if(/\bnot taking\b/i.test(m.name+' '+m.freq))out.warnings.push(clean(m.name)+': the pasted list says "Not taking".');
    out.cont.push(row(m,n));});
  var startNew=function(m,note){var k=key(m.name);if(done[k])return;done[k]=true;out.neu.push(row(m,note));};
  inpt.forEach(function(m){if(m.dc==='New this admission')startNew(m,plain(m.why));});
  Object.keys(typed).forEach(function(k){var t=typed[k];if(done[k])return;done[k]=true;var m=inpt.filter(function(i){return key(i.name)===k;})[0],why=plain(t.x.reason);
    if(/^Stopped|^Held/.test(t.x.type))stopRow(t.name,/^Held/.test(t.x.type)?'On hold — ask when to restart'+(why?'. '+why:''):why);
    else{var r2=m&&!t.sig?row(m):{name:t.name,price:price(root.MedPricing?{name:t.name,dose:t.sig,freq:t.sig}:null),how:plain(t.sig)||ASK,route:'',when:'',notes:[]};if(why)r2.notes.push(why);
      (t.x.type==='Dose changed'?out.cont:out.neu).push(r2);}});
  /* antibiotics: stop dates; a finished course is not listed */
  var until=d.edd||o.today||'';
  (p.abx||[]).forEach(function(ab){if(!clean(ab.drug))return;var k=key(ab.drug),last=o.abxLast?o.abxLast(ab):'',note=last?'Stop after '+fmt(last):ASK+' when to stop';
    var all=out.neu.concat(out.cont),hit=all.filter(function(x){return key(x.name)===k;})[0];
    if(last&&until&&last<until){if(hit)hit.notes.push(note);return;}
    if(hit){hit.notes.push(note);return;}
    if(done[k]||dec[k]==='omit')return;done[k]=true;
    var m=inpt.filter(function(i){return key(i.name)===k;})[0];
    if(dec[k]==='start'){var x=m?row(m):{name:clean(ab.drug),how:plain(ab.dose)||ASK,route:route(ab.route),when:plain(ab.freq)||ASK,notes:[]};x.notes.push(note);out.neu.push(x);return;}
    /* a hospital antibiotic is not a discharge prescription until someone says so */
    out.decide.push({key:k,name:clean(ab.drug),why:'antibiotic'+(last?', last dose '+fmt(last):''),opts:[['start','Send home on it'],['omit','Hospital only']]});});
  newIn.forEach(function(m){var k=key(m.name);if(done[k]||dec[k]==='omit')return;done[k]=true;
    if(dec[k]==='start'){out.neu.push(row(m));return;}
    out.decide.push({key:k,name:clean(m.name),why:'new in hospital',opts:[['start','Send home on it'],['omit','Hospital only']]});});
  if(!home.length)out.warnings.push('No home medication list is recorded.');
  if(!r)out.warnings.push('Home and inpatient lists could not be compared, so check the home medications yourself.');
  /* what it is for: the pasted AI table, else a reason written in the order itself ("PRN pain") */
  var uses=parseWhatFor(d.aiText,key);
  out.neu.concat(out.cont,out.ask).forEach(function(x){var why=x.when.match(/as needed for ([a-z][a-z ]{2,30}?)(?=$|[,;.(])/i);x.use=uses[key(splitName(x.name)[0])]||(why?'for '+why[1].trim():'');});
  return out;}

var TITLES=[['neu','New Medications to Start Taking'],['cont','Home Medications — Continue Taking'],['stop','Stop Taking the Following Home Medications']];
var NOTICE='Please take all medications according to directions provided by your pharmacy. Review any questions or concerns with your pharmacist.';
var PILL={neu:['start','START'],cont:['cont','CONTINUE'],stop:['stop','STOP'],ask:['chk','CHECK']};
function amber(h){return '<span class="ms-amber">'+h+'</span>';}
/* bold + amber for anything unconfirmed, conflicting or with a stop date */
var FLAG=/ask your doctor|ask when|confirm|was different in hospital|not given in hospital|\bstop (?:after|on)\b/i;
function cell(v){return v?(FLAG.test(v)?amber(bold(v)):bold(v)):'';}
function medCell(x){var n=splitName(x.name);return '<td><b>'+esc(n[0])+'</b>'+(n[1]?'<span class="ms-str">'+bold(n[1])+'</span>':'')+(x.price?'<span class="ms-price">'+esc(x.price)+'</span>':'')+'</td>';}
function table(rows,stop){var head=stop?['Medication','Reason to Stop']:['Medication','What it’s for','How much','How','When','Additional instructions'];
  return '<table class="'+(stop?'stop':'go')+'"><thead><tr>'+head.map(function(h){return '<th>'+h+'</th>';}).join('')+'</tr></thead><tbody>'
    +(rows.length?rows.map(function(x){if(stop){var n=splitName(x.name);return '<tr><td><b>'+esc(n[0])+'</b>'+(n[1]?'<span class="ms-str">'+esc(n[1])+'</span>':'')+'</td><td>'+cell(x.why)+'</td></tr>';}
      return '<tr>'+medCell(x)+'<td>'+esc(x.use||'')+'</td><td>'+cell(x.how)+'</td><td>'+esc(x.route)+'</td><td>'+cell(x.when)+'</td><td>'+x.notes.filter(Boolean).map(cell).join(' ')+'</td></tr>';}).join('')
    :'<tr><td colspan="'+head.length+'">None</td></tr>')+'</tbody></table>';}
function section(k,title,rows){return '<section class="ms-sec ms-'+PILL[k][0]+'"><h2><span class="ms-pill">'+PILL[k][1]+'</span> '+title+'</h2>'+table(rows,k==='stop')+'</section>';}
/* meta = {name, date} */
function html(sh,meta){meta=meta||{};
  return '<div class="ms-head"><div><h1>Patient Friendly Medication List</h1><div class="ms-sub">Personalized Clinical Medication Instructions</div></div><span class="ms-badge">PATIENT COPY</span></div>'
    +'<div class="ms-notice">'+NOTICE+'</div><div class="ms-who"><b>Name:</b> '+esc(meta.name||'______________')+' &nbsp; <b>Date:</b> '+esc(meta.date||'______________')+'</div>'
    +TITLES.map(function(t){return section(t[0],t[1],sh[t[0]]);}).join('')
    +(sh.ask.length?section('ask','Check With Your Doctor or Pharmacist Before Taking',sh.ask):'')
    +(sh.neu.concat(sh.cont,sh.ask).some(function(x){return x.price;})?'<div class="ms-pnote">Prices are BC PharmaCare list estimates before dispensing fees. Your pharmacy cost and coverage may differ. SA = needs Special Authority. Non-Ben = not covered by PharmaCare.</div>':'');}
/* the same list as text, for the AI prompt */
function text(sh){return TITLES.concat([['ask','Not yet confirmed']]).map(function(t){return t[1]+':\n'+(sh[t[0]].length?sh[t[0]].map(function(x){
  return '- '+(t[0]==='stop'?x.name+' — '+x.why:[x.name+(x.price?' '+x.price:''),x.use,x.how,x.route,x.when,x.notes.filter(Boolean).join('. ')].filter(Boolean).join(' | '));}).join('\n'):'- None');}).join('\n');}

var api={splitName:splitName,parseOutputs:parseOutputs,parseWhatFor:parseWhatFor,clean:clean,plain:plain,route:route,bold:bold,build:build,html:html,text:text,NOTICE:NOTICE};
root.MEDSHEET=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(!root.document)return;

/* ---- preview + print ---- */
var doc=root.document,box=null,src=null;
function close(){if(box)box.remove();box=null;doc.body.classList.remove('msprint');}
/* shrink until the sheet fits one letter page (10 in of printable height) */
function fit(){var s=box.querySelector('.ms-sheet');s.style.zoom='';s.style.width='';var h=s.scrollHeight,z=1;
  /* widen as it shrinks, so the text reflows to the full page instead of leaving a margin */
  for(var i=0;i<6&&s.scrollHeight*z>940;i++){z=Math.max(.3,z*Math.min(.98,940/(s.scrollHeight*z)));s.style.width=(720/z)+'px';s.style.zoom=String(z);}
  return h;}
function draw(){var v=src(),sh=build(v.p,v.opts);
  box.innerHTML='<div class="ms-card" role="dialog" aria-modal="true" aria-label="Patient medication list"><div class="ms-bar no-print">'
    +'<button type="button" class="pri" data-ms="print">Print / Save PDF</button><button type="button" data-ms="close">Close</button>'
    +'<span class="mut">Built in this browser. Check every line against your orders before giving it to the patient.</span></div>'
    +(sh.decide.length||sh.warnings.length?'<div class="ms-todo no-print">'+(sh.decide.length?'<b>Decide before printing ('+sh.decide.length+')</b>'+sh.decide.map(function(x){
        return '<div class="ms-dec"><span><b>'+esc(x.name)+'</b> — '+esc(x.why)+'</span>'+x.opts.map(function(c){return '<button type="button" class="sm" data-ms="dec" data-k="'+esc(x.key)+'" data-v="'+c[0]+'">'+c[1]+'</button>';}).join('')+'</div>';}).join(''):'')
      +sh.warnings.map(function(w){return '<div class="ms-warn">⚠ '+esc(w)+'</div>';}).join('')+'</div>':'')
    +(v.p.discharge&&v.p.discharge.msDecide&&Object.keys(v.p.discharge.msDecide).length?'<div class="no-print"><button type="button" class="sm" data-ms="undo">Undo my choices</button></div>':'')
    +'<div class="ms-sheet">'+html(sh,v.meta)+'</div></div>';
  box.ms=sh;if(fit()>1250)box.querySelector('.ms-bar .mut').textContent='This list is long: the text is shrunk a lot to fit one page. Check it is readable.';}
/* getter() -> {p, opts, meta, save} for the open patient */
function open(getter){close();src=getter;if(!src())return;box=doc.createElement('div');box.id='msOv';doc.body.appendChild(box);
  box.addEventListener('click',function(ev){var b=ev.target.closest('[data-ms]'),a=b&&b.dataset.ms,v;
    if(ev.target===box||a==='close')return close();
    if(a==='dec'||a==='undo'){v=src();v.p.discharge=v.p.discharge||{};if(a==='undo')delete v.p.discharge.msDecide;else{v.p.discharge.msDecide=v.p.discharge.msDecide||{};v.p.discharge.msDecide[b.dataset.k]=b.dataset.v;}v.save();draw();return;}
    if(a==='print'){var n=box.ms.decide.length;
      if(n&&!root.confirm(n+' medication'+(n===1?' is':'s are')+' still undecided. Home medicines print under "check before taking"; new hospital medicines are left off. Print anyway?'))return;
      fit();doc.body.classList.add('msprint');var pg=doc.createElement('style');pg.textContent='@page{size:letter portrait;margin:0.5in}';doc.head.appendChild(pg);
      root.addEventListener('afterprint',function(){doc.body.classList.remove('msprint');pg.remove();},{once:true});root.print();}});
  draw();}
api.open=open;api.close=close;
/* open the sheet and go straight to the print dialog */
api.print=function(getter){open(getter);var b=box&&box.querySelector('[data-ms="print"]');if(b)b.click();};
doc.addEventListener('keydown',function(ev){if(ev.key==='Escape'&&box)close();});
})(typeof window!=='undefined'?window:globalThis);
