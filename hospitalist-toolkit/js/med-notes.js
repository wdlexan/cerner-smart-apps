/* Per-medication notes (window.MedNotes + module.exports).
   Base notes: data/med_notes.json {version, medications:{key:{name, brand?, aliases?, indication, start, titration, reducedStart, avoid, preDose, sideEffects, monitor, notes, source}}}.
   Changes made in the UI are kept in localStorage "medNotesCustom" {key: note | {deleted:true}} and win over the base file.
   "Export JSON" gives the merged file, to commit back to data/med_notes.json.
   "Save to Drive" / "Load from Drive" keep the same merged file (plus a "deleted" list) as med_notes.json in the rounding notebook's
   Drive folder, using the sign-in in js/gdrive-core.js. Nothing is sent anywhere else. */
(function(root){
'use strict';
var KEY='medNotesCustom',DRIVE_NAME='med_notes.json';
var FIELDS=[['indication','Indication'],['start','Start'],['titration','Titration'],['reducedStart','Reduced start'],['avoid','Avoid'],['preDose','Pre-dose'],['sideEffects','Side effects / risks'],['monitor','Monitor'],['notes','Notes'],['source','Source']];
var base={},baseAlias={},baseOk=false,readyCbs=[];

/* "Metoprolol tartrate 25 mg PO BID" -> "metoprolol tartrate". Salts and XL/SR stay: they can need their own note. */
var STOP=/^(po|oral|orally|iv|ivpb|sc|sq|subcut|subcutaneous(ly)?|im|sl|pr|ng|peg|top|topical|inh|inhaled|neb|nebs|daily|od|bid|tid|qid|qhs|qam|qpm|hs|prn|stat|once|twice|weekly|monthly|q\d+(\.\d+)?(h|hr|d)?)$/;
var FORM=/^(tab|tabs|tablet|tablets|cap|caps|capsule|capsules|puff|puffs|inj|injection|soln|solution|susp|suspension|syrup)$/;
var STRENGTH=/(^|[^a-z0-9.])\d[\d,.]*(\s*-\s*\d[\d,.]*)?\s*(mg|mcg|g|units?|mmol|meq|ml)\b(\s*\/\s*(\d[\d,.]*)?\s*(mg|mcg|g|units?|ml|h|hr|actuation|puff)\b)*/g;
function normalize(s){
  var t=String(s||'').toLowerCase().replace(/[™®]/g,' ').replace(/\([^)]*\)|\[[^\]]*\]/g,' ').replace(STRENGTH,'$1 ').replace(/[\/+\-]/g,' ').replace(/[,;:]/g,' ');
  var w=t.split(/\s+/),out=[];
  for(var i=0;i<w.length;i++){var x=w[i].replace(/^\.+|\.+$/g,'');if(!x||FORM.test(x))continue;if(out.length&&STOP.test(x))break;out.push(x);}
  return out.join(' ');}
/* the name itself first, then what is in parentheses ("Eliquis (apixaban)") */
function candidates(name){var list=[normalize(name)];(String(name||'').match(/\(([^)]*)\)/g)||[]).forEach(function(x){list.push(normalize(x.slice(1,-1)));});
  return list.filter(Boolean);}
function clean(n){var o={};if(!n)return o;if(n.name)o.name=String(n.name).trim();if(n.brand)o.brand=String(n.brand).trim();
  if(Array.isArray(n.aliases)&&n.aliases.length)o.aliases=n.aliases.map(String);
  FIELDS.forEach(function(f){var v=String(n[f[0]]==null?'':n[f[0]]).trim();if(v)o[f[0]]=v;});return o;}
function setBase(d){base={};var m=(d&&d.medications)||{};Object.keys(m).forEach(function(k){var key=normalize(k);if(key)base[key]=clean(m[k]);});
  baseAlias={};Object.keys(base).forEach(function(k){(base[k].aliases||[]).forEach(function(a){var n=normalize(a);if(n&&!has(baseAlias,n))baseAlias[n]=k;});});baseOk=true;}
function custom(){try{var o=JSON.parse(root.localStorage.getItem(KEY)||'{}');return o&&typeof o==='object'&&!Array.isArray(o)?o:{};}catch(e){return {};}}
function store(o){root.localStorage.setItem(KEY,JSON.stringify(o));}
function has(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
/* the key a medication's note is filed under: an existing entry or alias if one matches, else the normalized name */
function keyFor(name){var c=custom(),cand=candidates(name);
  for(var i=0;i<cand.length;i++){var k=cand[i];if(has(c,k)||has(base,k))return k;
    var own=Object.keys(c).filter(function(x){return !c[x].deleted&&!has(base,x)&&(c[x].aliases||[]).some(function(a){return normalize(a)===k;});});
    if(own.length)return own[0];
    if(has(baseAlias,k))return baseAlias[k];}
  return cand[0]||'';}
/* {key, note|null, source:'custom'|'base'|'', inBase, changed} */
function get(name){var k=keyFor(name),c=custom(),r={key:k,note:null,source:'',inBase:has(base,k),changed:has(c,k)};
  if(r.changed){if(!c[k].deleted){r.note=c[k];r.source='custom';}}else if(r.inBase){r.note=base[k];r.source='base';}
  return r;}
/* saving an empty note is the same as deleting it */
function save(name,fields){var r=get(name);if(!r.key)return false;var n=clean(fields);
  if(!FIELDS.some(function(f){return n[f[0]];}))return remove(name);
  var prev=r.note||base[r.key]||{};n.name=prev.name||String(name).replace(/\s+/g,' ').trim();if(prev.aliases)n.aliases=prev.aliases;if(prev.brand)n.brand=prev.brand;
  var c=custom();c[r.key]=n;store(c);return true;}
/* a base entry is hidden with a marker; a note that only exists here is dropped */
function remove(name){var k=keyFor(name);if(!k)return false;var c=custom();if(has(base,k))c[k]={deleted:true};else delete c[k];store(c);return true;}
function reset(name){var k=keyFor(name),c=custom();delete c[k];store(c);return true;}
function merged(){var out={},c=custom();Object.keys(base).forEach(function(k){out[k]=base[k];});
  Object.keys(c).forEach(function(k){if(c[k].deleted)delete out[k];else out[k]=clean(c[k]);});
  var sorted={};Object.keys(out).sort().forEach(function(k){sorted[k]=out[k];});return {version:1,medications:sorted};}
function exportText(){return JSON.stringify(merged(),null,2)+'\n';}
/* Drive copy: the merged file, plus which built-in notes were deleted so a load can hide them again */
function driveText(){var o=merged(),c=custom(),del=Object.keys(c).filter(function(k){return c[k].deleted;}).sort();
  if(del.length)o.deleted=del;return JSON.stringify(o,null,2)+'\n';}
/* a merged file -> medNotesCustom. The file wins for every drug it names; notes only in this browser are kept. Returns how many notes it held. */
function importData(d){var m=d&&d.medications;if(!m||typeof m!=='object'||Array.isArray(m))throw new Error('not a med_notes.json file (no "medications")');
  var c=custom(),n=0;
  Object.keys(m).forEach(function(k){var key=normalize(k),v=clean(m[k]);if(!key||!FIELDS.some(function(f){return v[f[0]];}))return;n++;
    if(has(base,key)&&JSON.stringify(clean(base[key]))===JSON.stringify(v))delete c[key];else c[key]=v;});
  (Array.isArray(d.deleted)?d.deleted:[]).forEach(function(k){var key=normalize(k);if(!key)return;if(has(base,key))c[key]={deleted:true};else delete c[key];});
  store(c);return n;}
/* gdToken / gdApi / GD_FOLDER are the globals of js/gdrive-core.js. gdToken has to be called straight from the tap. */
var FILES='https://www.googleapis.com/drive/v3/files',UP='https://www.googleapis.com/upload/drive/v3/files';
function driveFind(){var q="name='"+DRIVE_NAME+"' and '"+GD_FOLDER+"' in parents and trashed=false";
  return gdApi(FILES+'?spaces=drive&supportsAllDrives=true&includeItemsFromAllDrives=true&orderBy=modifiedTime%20desc&fields=files(id,name)&pageSize=1&q='+encodeURIComponent(q))
    .then(function(j){return (j.files&&j.files[0])||null;});}
function driveSave(){return gdToken(true).then(driveFind).then(function(hit){var body=driveText();
  if(hit)return gdApi(UP+'/'+hit.id+'?uploadType=media&supportsAllDrives=true&fields=id,name',{method:'PATCH',headers:{'Content-Type':'application/json'},body:body}).then(function(){return {created:false};});
  var bd='tkmn'+Date.now(),meta={name:DRIVE_NAME,parents:[GD_FOLDER],mimeType:'application/json'};
  var mp='--'+bd+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+bd+'\r\nContent-Type: application/json\r\n\r\n'+body+'\r\n--'+bd+'--';
  return gdApi(UP+'?uploadType=multipart&supportsAllDrives=true&fields=id,name',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+bd},body:mp}).then(function(){return {created:true};});});}
/* resolves to the number of notes loaded */
function driveLoad(){return gdToken(true).then(driveFind).then(function(hit){
  if(!hit)throw new Error('There is no '+DRIVE_NAME+' in the Drive folder yet. Save to Drive first.');
  return gdApi(FILES+'/'+encodeURIComponent(hit.id)+'?alt=media&supportsAllDrives=true').then(importData);});}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function button(name){var on=!!get(name).note,t=on?'Medication note':'Add a medication note';
  return ' <button type="button" class="mnbtn no-print'+(on?' on':'')+'" data-mn="'+esc(name)+'" title="'+t+'" aria-label="'+t+' for '+esc(name||'medication')+'">'+(on?'ⓘ':'+ⓘ')+'</button>';}

var api={normalize:normalize,setBase:setBase,keyFor:keyFor,get:get,save:save,remove:remove,reset:reset,merged:merged,exportText:exportText,button:button,fields:FIELDS,driveText:driveText,importData:importData,driveSave:driveSave,driveLoad:driveLoad};
root.MedNotes=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(!root.document)return;

/* ---- UI ---- */
var doc=root.document,box=null,cur='',editing=false,dirty=false,busy=false,changedCb=null;
api.onReady=function(f){readyCbs.push(f);if(baseOk)f();};
api.onChange=function(f){changedCb=f;};
function close(){if(box)box.remove();box=null;editing=false;dirty=false;}
function say(t){if(box)box.querySelector('.mn-msg').textContent=t;}
function changed(){if(changedCb)changedCb();}
function draw(edit){var r=get(cur),n=r.note||{};editing=edit;dirty=false;
  var where=r.source==='custom'?(r.inBase?'Your version (overrides the built-in note)':'Your note, saved in this browser'):r.source==='base'?'Built-in note':r.changed?'Built-in note deleted in this browser':'No note yet';
  var body=edit?'<form class="mn-form">'+FIELDS.map(function(f){return '<label>'+f[1]+'<textarea name="'+f[0]+'" rows="'+(f[0]==='notes'?4:1)+'">'+esc(n[f[0]])+'</textarea></label>';}).join('')
      +'<p class="mut">No patient information: these notes are about the drug, and the exported file goes into the repository.</p>'
      +'<div class="mn-act"><button type="submit" class="pri">Save</button><button type="button" data-a="cancel">Cancel</button></div></form>'
    :(r.note?'<dl>'+FIELDS.filter(function(f){return n[f[0]];}).map(function(f){return '<dt>'+f[1]+'</dt><dd>'+esc(n[f[0]])+'</dd>';}).join('')+'</dl>':'')
      +'<div class="mn-act"><button type="button" class="pri" data-a="edit">'+(r.note?'Edit':'Add note')+'</button>'
      +(r.note?'<button type="button" data-a="del">Delete</button>':'')
      +(r.changed&&r.inBase?'<button type="button" data-a="reset">Reset to default</button>':'')+'</div>';
  box.innerHTML='<div class="mn-card" role="dialog" aria-modal="true" aria-label="Medication note"><button type="button" class="mn-x" data-a="close" aria-label="Close">✕</button>'
    +'<h3>'+esc(n.name||cur)+'</h3>'+(n.brand?'<div>'+esc(n.brand)+'</div>':'')+'<div class="mut">'+where+' · filed as “'+esc(r.key)+'”</div>'
    +(/^draft/i.test(n.source||'')?'<p class="bcsa-warn">DRAFT — not verified. Check every dose against a reference before use.</p>':'')+body
    +'<div class="mn-foot"><button type="button" class="sm" data-a="export" title="Copy and download the merged med_notes.json">Export JSON</button><button type="button" class="sm" data-a="dsave" title="Overwrite med_notes.json in the rounding notebook\'s Google Drive folder">Save to Drive</button><button type="button" class="sm" data-a="dload" title="Read med_notes.json from that folder into this browser">Load from Drive</button><span class="mn-msg mut" role="status"></span></div></div>';
  var el=box.querySelector(edit?'textarea':'[data-a="edit"]');if(el)el.focus();}
function doExport(){
  if(!baseOk){say('The built-in file did not load, so an export would leave its notes out. Reload and try again.');return;}
  var t=exportText(),a=doc.createElement('a');a.href=root.URL.createObjectURL(new root.Blob([t],{type:'application/json'}));a.download='med_notes.json';
  doc.body.appendChild(a);a.click();a.remove();root.setTimeout(function(){root.URL.revokeObjectURL(a.href);},1000);
  var c=root.navigator.clipboard;
  if(c&&c.writeText)c.writeText(t).then(function(){say('Copied and downloaded med_notes.json.');},function(){say('Downloaded med_notes.json (copy was blocked).');});
  else say('Downloaded med_notes.json.');}
function doDrive(load){
  if(busy)return;
  if(typeof gdToken!=='function'){say('Google Drive is not available on this page.');return;}
  if(!baseOk){say('The built-in file did not load. Reload and try again.');return;}
  if(!load&&dirty){say('Save your edit first, then Save to Drive.');return;}
  if(load&&!root.confirm('Load med_notes.json from Google Drive? For drugs in that file it replaces your notes; other notes here are kept.'))return;
  busy=true;say(load?'Loading from Drive…':'Saving to Drive…');
  (load?driveLoad():driveSave()).then(function(r){
    var msg=load?'Loaded '+r+' note'+(r===1?'':'s')+' from Drive.':'Saved med_notes.json to Drive'+(r.created?' (new file).':'.');
    if(load){changed();if(box&&!dirty)draw(!get(cur).note);else if(dirty)msg+=' Your unsaved edit is still in the form.';}
    say(msg);
  }).catch(function(e){
    if(e&&e.needCid&&typeof gdCidForm==='function'){var name=cur;close();gdCidForm(function(){open(name);doDrive(load);});return;}
    say((load?'Not loaded: ':'Not saved: ')+((typeof gdExplain==='function'&&gdExplain(e))||(e&&e.message)||e));
  }).then(function(){busy=false;});}
function open(name){close();cur=String(name||'').trim();if(!normalize(cur)&&!candidates(cur).length)return false;
  box=doc.createElement('div');box.className='mn-ov no-print';doc.body.appendChild(box);
  box.addEventListener('click',function(ev){var b=ev.target.closest('[data-a]'),a=b&&b.dataset.a;
    if(ev.target===box){if(!editing)close();return;}
    if(a==='close')close();else if(a==='edit')draw(true);else if(a==='cancel')draw(false);else if(a==='export')doExport();else if(a==='dsave')doDrive(false);else if(a==='dload')doDrive(true);
    else if(a==='del'&&root.confirm('Delete the note for '+cur+'?')){remove(cur);draw(false);changed();}
    else if(a==='reset'&&root.confirm('Discard your changes and show the built-in note?')){reset(cur);draw(false);changed();}});
  box.addEventListener('input',function(){dirty=true;});
  box.addEventListener('submit',function(ev){ev.preventDefault();var o={};FIELDS.forEach(function(f){o[f[0]]=ev.target.elements[f[0]].value;});
    try{save(cur,o);}catch(e){say('Not saved: this browser refused to store it.');return;}draw(false);say('Saved.');changed();});
  draw(!get(cur).note);return true;}
api.open=open;api.close=close;
doc.addEventListener('click',function(ev){var b=ev.target.closest&&ev.target.closest('.mnbtn');if(!b)return;ev.preventDefault();
  /* a hand-added row keeps its name in a text box until the page redraws */
  var row=b.closest('tr'),inp=row&&row.querySelector('[data-k="name"]');
  if(!open(inp?inp.value:b.dataset.mn)&&root.toast)root.toast('Enter the medication name first.');});
doc.addEventListener('keydown',function(ev){if(ev.key==='Escape'&&!editing)close();});
if(root.fetch)root.fetch(new root.URL('../../data/med_notes.json',root.location.href).href,{cache:'no-cache'})
  .then(function(r){if(!r.ok)throw new Error(r.status);return r.json();})
  .then(function(d){setBase(d);readyCbs.forEach(function(f){f();});})
  .catch(function(e){root.console.warn('med_notes.json not loaded',e);});
})(typeof window!=='undefined'?window:globalThis);
