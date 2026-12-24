/* BC PharmaCare Special Authority request, HLTH 5328 Rev. 2019/09/30 (window.SAForm + module.exports).
   Fills the official form's own AcroForm fields in the browser with pdf-lib and flattens it. Nothing is uploaded:
   the only requests are for the blank form (same site) and the pdf-lib library. Signature is always left blank. */
(function(root){
'use strict';
var KEY='tk_prescriber_profile_v1',FAX='1-800-609-4884';
var FIELDS=['prescriberNameAddress','college','licenseNumber','phone','fax','mailConfirmation'];
function profile(store){var d={};try{d=JSON.parse((store||root.localStorage).getItem(KEY)||'{}')||{};}catch(e){}
  return {prescriberNameAddress:String(d.prescriberNameAddress||''),college:d.college==='CRNBC'?'CRNBC':'CPSBC',licenseNumber:String(d.licenseNumber||''),
    phone:String(d.phone||''),fax:String(d.fax||''),mailConfirmation:!!d.mailConfirmation};}
function saveProfile(p,store){var o={};FIELDS.forEach(function(k){o[k]=p[k];});(store||root.localStorage).setItem(KEY,JSON.stringify(o));}
function pad(n){return (n<10?'0':'')+n;}
function today(d){d=d||new Date();return d.getFullYear()+'/'+pad(d.getMonth()+1)+'/'+pad(d.getDate());}
/* "1950-03-07" -> "1950/03/07"; anything else is left as typed */
function ymd(s){var m=String(s||'').trim().match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);return m?m[1]+'/'+pad(+m[2])+'/'+pad(+m[3]):String(s||'').trim();}
/* "SMITH, Jane Q" or "Jane Q Smith" */
function splitName(n){n=String(n||'').replace(/\s+/g,' ').trim();if(!n)return {family:'',given:''};
  var i=n.indexOf(',');if(i>=0)return {family:n.slice(0,i).trim(),given:n.slice(i+1).trim()};
  var w=n.split(' ');return w.length<2?{family:n,given:''}:{family:w.pop(),given:w.join(' ')};}
/* "pantoprazole 40 mg PO daily" -> {name, regimen} */
function splitMed(s){s=String(s||'').replace(/\s+/g,' ').trim();var m=s.match(/^(.*?[^\d\s])\s+(\d.*)$/);return m?{name:m[1],regimen:m[2]}:{name:s,regimen:''};}
function regimenFor(medName,meds){var want=splitMed(medName),base=want.name.toLowerCase();
  var hit=(meds||[]).find(function(m){return m&&m.name&&splitMed(m.name).name.toLowerCase()===base;});
  if(!hit)return want.regimen;
  var r=[hit.dose,hit.route,hit.freq,hit.prn?'PRN':''].filter(Boolean).join(' ').trim();
  return hit.dose?r:[splitMed(hit.name).regimen||want.regimen,r].filter(Boolean).join(' ');}
function filename(family,drug,date){var c=function(s,f){return String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||f;};
  return 'SA_'+c(family,'Patient')+'_'+c(drug,'Medication')+'_'+String(date||today()).replace(/\D/g,'')+'.pdf';}
/* the standard PDF font only has WinAnsi characters */
function ansi(s){return String(s==null?'':s).replace(/\r\n?/g,'\n').replace(/≥/g,'>=').replace(/≤/g,'<=').replace(/→/g,'->').replace(/[−‐‑]/g,'-').replace(/\t/g,' ')
  .replace(/[^\n\x20-\x7e\xa0-\xff‘’“”•–—…€™]/g,function(c){var p=c.normalize('NFKD').replace(/[\u0300-\u036f]/g,'');return /^[\x20-\x7e]+$/.test(p)?p:'?';});}
function details(d){return [['Diagnosis requiring use',d.diagnosis],['Previously tried therapies, and response',d.tried],['Patient-specific contraindications to alternatives',d.contra]]
  .filter(function(s){return String(s[1]||'').trim();}).map(function(s){return s[0]+':\n'+String(s[1]).trim();}).join('\n');}
function wrap(text,font,size,width){var out=[];ansi(text).split('\n').forEach(function(par){var line='';par.split(' ').forEach(function(w){
    var t=line?line+' '+w:w;if(font.widthOfTextAtSize(t,size)<=width){line=t;return;}if(line)out.push(line);
    while(w.length>1&&font.widthOfTextAtSize(w,size)>width){var n=w.length-1;while(n>1&&font.widthOfTextAtSize(w.slice(0,n),size)>width)n--;out.push(w.slice(0,n));w=w.slice(n);}line=w;});out.push(line);});return out;}
/* d: family, given, dob, phn, date, med, dose, renewal, diagnosis, tried, contra, hasDiagnosis, hasTried, hasContra, profile. Returns {bytes, pages}. */
async function fill(PDFLib,blank,d){
  var doc=await PDFLib.PDFDocument.load(blank),form=doc.getForm(),font=await doc.embedFont(PDFLib.StandardFonts.Helvetica),pr=d.profile||{};
  function text(name,val,size){var f=form.getTextField(name),v=ansi(val),w=f.acroField.getWidgets()[0].getRectangle().width-6,s=size||11;
    if(!f.isMultiline()){v=v.replace(/\n/g,' ');while(s>6&&font.widthOfTextAtSize(v,s)>w)s-=0.5;}
    var max=f.getMaxLength();if(max&&v.length>max)v=v.slice(0,max);f.setText(v);f.setFontSize(s);}
  function box(name,on){var f=form.getCheckBox(name);if(on)f.check();else f.uncheck();}
  /* one checkbox field with two boxes (New / Renewal, CPSBC / CRNBC): turn on the box with that export value */
  function pick(name,value){var a=form.getCheckBox(name).acroField,N=PDFLib.PDFName,on=N.of(value);a.dict.set(N.of('V'),on);
    a.getWidgets().forEach(function(w){w.setAppearanceState(w.getOnValue()===on?on:N.of('Off'));});}
  text('Presciber Name and Mailing Address',pr.prescriberNameAddress,10);
  text('CPSBC or CRNBC Number',pr.licenseNumber);text('Phone Number',pr.phone);text('Fax Number',pr.fax);
  box('Mail Confirmation',pr.mailConfirmation);if(pr.licenseNumber)pick('Certification Number',pr.college==='CRNBC'?'CRNBC':'CPSBC');
  text('Patient Family Name',d.family);text('Patient Given Name',d.given);text('Date of Birth',ymd(d.dob));text('Date of Application',d.date||today());
  text('PHN',String(d.phn||'').replace(/\D/g,''));
  text('Medication Requested',d.med);text('Dose and Regimen',d.dose);pick('Request',d.renewal?'Renewal':'New');
  box('Diagnosis Requiring Use',d.hasDiagnosis);box('Previously Tried Therapies',d.hasTried);box('Patient Specific Contraindications',d.hasContra);
  /* supporting details: largest size that fits the box, otherwise continue on a second page */
  var f=form.getTextField('Supporting Details'),r=f.acroField.getWidgets()[0].getRectangle(),body=details(d),size=10,lines,fit;
  for(;;){lines=wrap(body,font,size,r.width-8);fit=Math.floor((r.height-6)/(size*1.2));if(lines.length<=fit||size<=8)break;size-=0.5;}
  var rest=[];if(lines.length>fit){rest=lines.slice(fit-1);lines=lines.slice(0,fit-1).concat('(continued on page 2)');}
  f.setText(lines.join('\n'));f.setFontSize(size);
  ['Print','Clear Form'].forEach(function(n){try{form.removeField(form.getButton(n));}catch(e){}});
  form.updateFieldAppearances(font);form.flatten();
  var bold=rest.length?await doc.embedFont(PDFLib.StandardFonts.HelveticaBold):null;
  while(rest.length){var pg=doc.addPage([612,792]),y=750;
    pg.drawText('HLTH 5328 Special Authority request: supporting details (continued)',{x:36,y:y,size:11,font:bold});y-=16;
    pg.drawText(ansi('Patient: '+d.family+', '+d.given+'   PHN: '+d.phn+'   Medication: '+d.med).replace(/\n/g,' '),{x:36,y:y,size:9,font:font});y-=24;
    while(rest.length&&y>40){pg.drawText(rest.shift(),{x:36,y:y,size:10,font:font});y-=12;}}
  /* flatten() leaves references to the fields it deleted; copying the pages into a new document drops them, so strict readers and fax software open it cleanly */
  var clean=await PDFLib.PDFDocument.create();(await clean.copyPages(doc,doc.getPageIndices())).forEach(function(p){p.node.delete(PDFLib.PDFName.of('Annots'));clean.addPage(p);});
  return {bytes:await clean.save(),pages:clean.getPageCount()};}
var api={FAX:FAX,KEY:KEY,profile:profile,saveProfile:saveProfile,today:today,ymd:ymd,splitName:splitName,splitMed:splitMed,regimenFor:regimenFor,filename:filename,details:details,fill:fill};
root.SAForm=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof document==='undefined')return;

/* ---------------- browser ---------------- */
var FORM_URL=new URL('../../assets/forms/hlth-5328-sa.pdf',root.location.href).href;
var LIB='https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';
var css=document.createElement('style');
css.textContent='.saf-card [hidden]{display:none!important}.saf-ov{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:110;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto}'
 +'.saf-card{position:relative;background:#fff;color:#0f172a;border-radius:12px;padding:16px 18px;max-width:640px;width:100%;font-size:14px}.saf-card h3{margin:0 28px 8px 0}.saf-card h4{margin:12px 0 4px}'
 +'.saf-x{position:absolute;top:8px;right:8px}.saf-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}@media(max-width:560px){.saf-grid{grid-template-columns:1fr}}'
 +'.saf-card label{display:flex;flex-direction:column;gap:2px;font-size:12px;font-weight:600}.saf-card label.saf-line{flex-direction:row;align-items:center;gap:6px}'
 +'.saf-card input:not([type=checkbox]):not([type=radio]),.saf-card textarea,.saf-card select{width:100%;box-sizing:border-box;font:inherit;font-weight:400}.saf-card textarea{min-height:64px}'
 +'.saf-fax{background:#fef3c7;color:#92400e;border-radius:8px;padding:8px 10px;font-weight:700;font-size:15px;margin-top:10px}.saf-msg{margin-top:8px;color:#b91c1c;font-weight:600}.saf-act{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}';
document.head.appendChild(css);
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function inp(k,label,val,extra){return '<label>'+label+'<input data-k="'+k+'" value="'+esc(val)+'" '+(extra||'')+'></label>';}
function profileHtml(p){return '<div class="saf-grid"><label style="grid-column:1/-1">Prescriber name and mailing address<textarea data-k="prescriberNameAddress" rows="3">'+esc(p.prescriberNameAddress)+'</textarea></label>'
  +'<label>College<select data-k="college"><option'+(p.college==='CPSBC'?' selected':'')+'>CPSBC</option><option'+(p.college==='CRNBC'?' selected':'')+'>CRNBC</option></select></label>'
  +inp('licenseNumber','CPSBC / CRNBC License # (not MSP#)',p.licenseNumber)+inp('phone','Phone (with area code)',p.phone)+inp('fax','Fax',p.fax)
  +'<label class="saf-line"><input type="checkbox" data-k="mailConfirmation"'+(p.mailConfirmation?' checked':'')+'> Mail confirmation</label></div>';}
function read(el){var o={};el.querySelectorAll('[data-k]').forEach(function(x){o[x.dataset.k]=x.type==='checkbox'?x.checked:x.value;});return o;}
/* Settings / backup panel: saved as you type, in this browser only */
api.mountProfile=function(el){if(!el)return;el.innerHTML=profileHtml(profile()); /* re-read each time it is opened: the form's popup edits it too */
  if(el.dataset.saf)return;el.dataset.saf='1';el.classList.add('saf-card');el.style.padding='8px 0';
  var keep=function(){try{saveProfile(read(el));}catch(e){}};el.addEventListener('input',keep);el.addEventListener('change',keep);};

function notebookPatient(){try{var S=JSON.parse(root.localStorage.getItem('rounding-notebook-v1')||'null');return (S&&(S.patients||[]).find(function(x){return x.id===S.cur;}))||{};}catch(e){return {};}}
/* the live Cerner Patient, only when it is the same person as the notebook patient */
async function chartPatient(p){try{var w=root.parent;if(!w||w===root||typeof w.TKCernerPatient!=='function')return null;var c=await w.TKCernerPatient();if(!c)return null;
  var dig=function(x){return String(x||'').replace(/\D/g,'');};
  var same=(p.fhirPatientId&&String(p.fhirPatientId)===String(c.id))||(dig(p.phn)&&dig(p.phn)===dig(c.phn))||(dig(p.mrn)&&dig(p.mrn)===dig(c.mrn));return same?c:null;}catch(e){return null;}}
var lib=null;
function loadLib(){if(root.PDFLib)return Promise.resolve(root.PDFLib);return lib||(lib=new Promise(function(ok,no){var s=document.createElement('script');s.src=LIB;
  s.onload=function(){ok(root.PDFLib);};s.onerror=function(){lib=null;s.remove();no(new Error('could not load the PDF library; check the connection'));};document.head.appendChild(s);}));}
var box=null;
function close(){if(box)box.remove();box=null;}
function open(entry,medName){close();
  var p=notebookPatient(),n=splitName(p.name),med=splitMed(medName).name||entry.generic,seed=(entry.indications||[]).join('\n');
  var meds=((p.admission||{}).meds)||[];
  box=document.createElement('div');box.className='saf-ov no-print';
  box.innerHTML='<div class="saf-card" role="dialog" aria-modal="true" aria-label="Special Authority request"><button type="button" class="saf-x" aria-label="Close">✕</button>'
   +'<h3>Special Authority request (HLTH 5328)</h3><div class="saf-src mut">Patient details from the notebook. Check every field.</div>'
   +'<h4>Patient</h4><div class="saf-grid">'+inp('family','Family name',n.family)+inp('given','Given name(s)',n.given)+inp('dob','Date of birth (YYYY/MM/DD)',ymd(p.dob))+inp('phn','BC PHN',p.phn||'','inputmode="numeric"')+inp('date','Date of application',today())+'</div>'
   +'<h4>Medication</h4><div class="saf-grid">'+inp('med','Medication requested',med)+inp('dose','Dose and regimen',regimenFor(medName,meds))
   +'<label class="saf-line"><input type="radio" name="safreq" value="new" checked> New request</label><label class="saf-line"><input type="radio" name="safreq" value="renewal"> Renewal</label></div>'
   +'<h4>Indication(s)</h4><p class="mut">The diagnosis box starts with the listed coverage criteria. Edit it to what is true for this patient.</p>'
   +[['diagnosis','hasDiagnosis','Diagnosis requiring use',seed],['tried','hasTried','Previously tried therapies, and response',''],['contra','hasContra','Patient-specific contraindications to alternatives','']].map(function(s){
      return '<label class="saf-line"><input type="checkbox" data-k="'+s[1]+'"'+(s[3]?' checked':'')+'> '+s[2]+'</label><textarea data-k="'+s[0]+'" aria-label="'+s[2]+'">'+esc(s[3])+'</textarea>';}).join('')
   +'<details class="saf-pr"><summary><b>Prescriber profile</b> <span class="mut">(saved in this browser)</span></summary>'+profileHtml(profile())+'</details>'
   +'<div class="saf-fax">Sign the printed form, then fax to '+FAX+'</div>'
   +'<div class="saf-act"><button type="button" class="pri saf-dl">⬇ Download PDF</button><button type="button" class="saf-pt">🖨 Print</button><label class="saf-line saf-pick" hidden>Blank HLTH 5328 PDF <input type="file" accept=".pdf,application/pdf"></label></div><div class="saf-msg" role="status"></div></div>';
  document.body.appendChild(box);
  var el=box,q=function(s){return el.querySelector(s);},say=function(t){q('.saf-msg').textContent=t;},pr=q('.saf-pr');
  if(!profile().prescriberNameAddress||!profile().licenseNumber)pr.open=true;
  pr.addEventListener('input',function(){saveProfile(read(pr));});pr.addEventListener('change',function(){saveProfile(read(pr));});
  ['tried','contra','diagnosis'].forEach(function(k){q('textarea[data-k="'+k+'"]').addEventListener('input',function(ev){q('[data-k="has'+k[0].toUpperCase()+k.slice(1)+'"]').checked=!!ev.target.value.trim();});});
  var typed={};el.addEventListener('input',function(ev){if(ev.target.dataset.k)typed[ev.target.dataset.k]=1;});
  chartPatient(p).then(function(c){if(!c||box!==el)return;var nm=c.family?{family:c.family,given:c.given}:splitName(c.name),v={family:nm.family,given:nm.given,dob:ymd(c.dob),phn:c.phn};
    Object.keys(v).forEach(function(k){if(v[k]&&!typed[k])q('[data-k="'+k+'"]').value=v[k];});q('.saf-src').textContent='Patient details from the Cerner chart. Check every field.';});
  async function make(print){
    var d=read(el);d.profile=read(pr);d.renewal=q('input[name=safreq]:checked').value==='renewal';
    var miss=[['family','family name'],['given','given name'],['dob','date of birth'],['phn','PHN'],['med','medication']].filter(function(x){return !d[x[0]].trim();}).map(function(x){return x[1];});
    if(d.phn.trim()&&d.phn.replace(/\D/g,'').length!==10)miss.push('a 10-digit PHN');
    if(!d.profile.prescriberNameAddress.trim())miss.push('prescriber name and address');
    if(!d.profile.licenseNumber.trim())miss.push('license #');
    if(!d.profile.fax.trim())miss.push('prescriber fax');
    if(miss.length&&!root.confirm('PharmaCare returns incomplete forms. Missing: '+miss.join(', ')+'. Create it anyway?'))return;
    if(seed&&d.hasDiagnosis&&d.diagnosis.trim()===seed.trim()&&!root.confirm('"Diagnosis requiring use" is still the listed criteria text, not edited for this patient. Create it anyway?'))return;
    var win=print?root.open('','_blank'):null;say('');
    try{var PDFLib=await loadLib(),file=q('.saf-pick input').files[0],blank;
      if(file)blank=await file.arrayBuffer();else{var r=await root.fetch(FORM_URL);if(!r.ok){q('.saf-pick').hidden=false;throw new Error('the blank form is not available; choose the HLTH 5328 PDF below');}blank=await r.arrayBuffer();}
      var out=await fill(PDFLib,blank,d),url=URL.createObjectURL(new Blob([out.bytes],{type:'application/pdf'}));
      if(win)win.location.href=url;else{var a=document.createElement('a');a.href=url;a.download=filename(d.family,d.med,d.date);document.body.appendChild(a);a.click();a.remove();}
      say((print&&!win?'The print window was blocked, so the PDF was downloaded. ':'')+(out.pages>1?'Supporting details continue on page 2: fax both pages.':''));
      setTimeout(function(){URL.revokeObjectURL(url);},60000);
    }catch(e){if(win)win.close();if(box===el){q('.saf-pick').hidden=false;say('Could not create the PDF: '+e.message);}}}
  el.addEventListener('click',function(ev){if(ev.target.closest('.saf-x'))close();else if(ev.target.closest('.saf-dl'))make(false);else if(ev.target.closest('.saf-pt'))make(true);});
  q('[data-k="family"]').focus();}
api.open=open;api.close=close;
})(typeof window!=='undefined'?window:globalThis);
