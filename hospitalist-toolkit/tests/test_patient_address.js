const assert=require('assert'),PA=require('../js/patient-address.js');
const base='https://www.google.com/maps/search/?api=1&query=';
// standard address: trimmed, whitespace collapsed, encoded
assert.strictEqual(PA.url('  4680 Elk Lake Dr,  Victoria, BC  '),base+encodeURIComponent('4680 Elk Lake Dr, Victoria, BC'));
// postal code stays as typed (default query is clean, no unit rewrite)
assert.strictEqual(PA.url('101-662 Main St, Victoria, BC V9B 0N8'),base+encodeURIComponent('101-662 Main St, Victoria, BC V9B 0N8'));
assert.ok(PA.url('12 Oak St, Victoria V8V 1A1').endsWith('V8V%201A1'));
assert.ok(PA.url("O'Brien & Sons Rd 5").includes('%26'));
// empty
assert.strictEqual(PA.url(''),'');assert.strictEqual(PA.url('   '),'');assert.strictEqual(PA.url(null),'');
// unit-street normalisation (opt-in)
assert.strictEqual(PA.normalizeUnit('432-4680 Elk Lake Dr'),'4680 Elk Lake Dr, Unit 432');
assert.strictEqual(PA.normalizeUnit('432-4680 Elk Lake Dr, Victoria, BC V8Z 5M1'),'4680 Elk Lake Dr, Unit 432, Victoria, BC V8Z 5M1');
assert.strictEqual(PA.normalizeUnit('#12 \u2013 880 Fort St'),'880 Fort St, Unit 12');
assert.strictEqual(PA.normalizeUnit('4680 Elk Lake Dr'),'4680 Elk Lake Dr');
assert.strictEqual(PA.normalizeUnit('Suite 5, 100 Main St'),'Suite 5, 100 Main St');
assert.strictEqual(PA.url('432-4680 Elk Lake Dr',{normalize:true}),base+encodeURIComponent('4680 Elk Lake Dr, Unit 432'));
assert.strictEqual(PA.url('432-4680 Elk Lake Dr'),base+encodeURIComponent('432-4680 Elk Lake Dr'));
// link attributes
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;');
const h=PA.html('432-4680 Elk Lake Dr',esc);
assert.ok(/target="_blank"/.test(h)&&/rel="noopener noreferrer"/.test(h)&&/href="https:\/\/www\.google\.com\/maps\/search\/\?api=1&amp;query=/.test(h));
const e=PA.html('',esc);assert.ok(/disabled/.test(e)&&!/href=/.test(e));
console.log('patient-address ok');
