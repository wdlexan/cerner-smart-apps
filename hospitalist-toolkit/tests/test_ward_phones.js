const assert=require('assert'),W=require('../js/ward-phones.js');
['S4B-VGH S413 P','S4B-VGH S414 A','S4B-VGH S414 B','S4B-VGH S414 C','S4B-VGH S414 D','S4B-VGH S415 A'].forEach(l=>{const w=W.lookup(l);assert(w,l);assert.strictEqual(w.label,'4B South');assert.strictEqual(w.tel,'tel:14433');assert.strictEqual(w.code,'S4B');});
assert.strictEqual(W.keyOf('S4B'),'4B South');assert.strictEqual(W.keyOf('4B South'),'4B South');assert.strictEqual(W.keyOf('South 4B'),'4B South');
assert.strictEqual(W.keyOf('N4A'),'4A North');assert.strictEqual(W.keyOf('S4A'),'4A South');assert.strictEqual(W.keyOf('N4B'),'4B North');
assert.strictEqual(W.lookup('4B South').tel,'tel:14433');
assert.strictEqual(W.lookup('N4A-VGH N401 A'),null);assert.strictEqual(W.lookup('7B-12'),null);assert.strictEqual(W.lookup(''),null);assert.strictEqual(W.html('7B-12'),'');
assert(/href="tel:14433"[^>]*>4B South · 14433</.test(W.html('S4B-VGH S414 C')));
W.ALIASES.S4BX='4B South';assert.strictEqual(W.lookup('S4BX-VGH S1 A').ext,'14433');delete W.ALIASES.S4BX;
console.log('ward-phones ok');
