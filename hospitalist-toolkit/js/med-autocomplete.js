/* Autocomplete popover for the inline "+ Add inpatient med" name box: window.MedAC (classic script).
   Searches the lazy-loaded formulary catalog by generic, brand or class. Nothing is highlighted until an arrow key is used,
   so Enter / leaving the box keeps whatever was typed. */
(function(root){
'use strict';
var cfg=null,pop=null,inp=null,rows=[],hi=-1,formularyOnly=true,LIMIT=40;
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function close(){if(pop)pop.remove();pop=null;inp=null;rows=[];hi=-1;}
function target(t){return !!(t&&t.matches&&t.matches('input[data-l="admission.meds"][data-k="name"]')&&cfg&&cfg.isInpatient(+t.dataset.i));}
function place(){if(!pop||!inp)return;var r=inp.getBoundingClientRect(),w=Math.min(520,root.innerWidth-16);
  pop.style.width=w+'px';pop.style.left=Math.max(8,Math.min(r.left,root.innerWidth-w-8))+root.scrollX+'px';var h=pop.offsetHeight,up=r.bottom+h+4>root.innerHeight&&r.top>root.innerHeight-r.bottom;   /* no room below: open upward */
  pop.style.top=(up?Math.max(root.scrollY+4,r.top+root.scrollY-h-2):r.bottom+root.scrollY+2)+'px';}
function draw(){var F=root.FormularyCatalog,q=inp.value.trim(),all=F&&F.ready()?F.search(q,{formularyOnly:formularyOnly}):[];rows=all.slice(0,LIMIT);if(hi>=rows.length)hi=-1;
  var body=!F||!F.ready()?'<div class="acm">Formulary list not loaded — type the name.</div>':!q?'<div class="acm">Type a drug, brand or class (e.g. antihistamine, PPI, diuretic).</div>':
    !rows.length?'<div class="acm">No match'+(formularyOnly?' on formulary — untick “Formulary only” to see the rest':'')+'. Your typed text is kept.</div>':
    rows.map(function(r,i){return '<div class="aci'+(i===hi?' on':'')+'" role="option" aria-selected="'+(i===hi)+'" data-n="'+i+'"><span class="acn">'+esc(r.label)+(r.brand?' <span class="mut">'+esc(r.brand)+'</span>':'')+'</span>'+(r.cls?'<span class="mtag">'+esc(r.cls)+'</span>':'')+F.statusBadge(r.status)+'</div>';}).join('')
    +(all.length>LIMIT?'<div class="acm">'+(all.length-LIMIT)+' more — keep typing.</div>':'');
  pop.innerHTML='<label class="ach"><input type="checkbox"'+(formularyOnly?' checked':'')+'> Formulary only</label><div class="acl" role="listbox">'+body+'</div>';place();
  var on=pop.querySelector('.aci.on');if(on)on.scrollIntoView({block:'nearest'});}
function open(t){if(!target(t))return;if(inp!==t){close();inp=t;formularyOnly=true;pop=document.createElement('div');pop.className='medac no-print';document.body.appendChild(pop);
    pop.addEventListener('mousedown',function(e){e.preventDefault();});   /* keeps the input focused */
    pop.addEventListener('change',function(e){e.stopPropagation();if(e.target.type==='checkbox'){formularyOnly=e.target.checked;hi=-1;draw();}});
    pop.addEventListener('click',function(e){var r=e.target.closest('.aci');if(r)pick(+r.dataset.n);});
    if(cfg.load)cfg.load(function(){if(inp)draw();});}
  draw();}
function pick(n){var r=rows[n],i=inp&&+inp.dataset.i;if(!r)return;inp.value=r.name;   /* the redraw fires "change" on this box: it must save the pick, not the typed search */
  close();cfg.pick(i,r);}
function init(c){cfg=c;
  document.addEventListener('focusin',function(e){if(target(e.target))open(e.target);});
  document.addEventListener('input',function(e){if(target(e.target)){hi=-1;open(e.target);}});
  document.addEventListener('keydown',function(e){if(!pop||e.target!==inp){return;}
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}
    else if(e.key==='ArrowDown'||e.key==='ArrowUp'){if(!rows.length)return;e.preventDefault();hi=e.key==='ArrowDown'?(hi+1)%rows.length:(hi<=0?rows.length-1:hi-1);draw();}
    else if(e.key==='Enter'&&hi>=0){e.preventDefault();e.stopPropagation();pick(hi);}},true);
  document.addEventListener('focusout',function(e){if(e.target===inp)setTimeout(function(){if(inp&&document.activeElement!==inp)close();},0);});
  document.addEventListener('mousedown',function(e){if(pop&&e.target!==inp&&!pop.contains(e.target))close();});
  root.addEventListener('resize',place);}
root.MedAC={init:init,close:close};
})(window);
