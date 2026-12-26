// node tests/test_dxplan_popout.js - Dx Plan pop-out window: size, named window, blocked notice
const assert = require("assert");
const P = require("../js/dx-plan-popout.js");
assert.strictEqual(P.features({ availWidth: 1601, availHeight: 900 }), "width=801,height=900,left=801,top=0,resizable=yes,scrollbars=yes");
assert.strictEqual(P.url({ base: "../../", q: "Acute Kidney Injury", pid: "a b" }), "../../tools/dxplan/dx-plan-popout.html?complete=1&q=Acute%20Kidney%20Injury&pid=a%20b");
const el = () => ({ style: {}, children: [], appendChild(c) { this.children.push(c); }, setAttribute() {}, remove() {} });
const body = el(), calls = [];
global.screen = { availWidth: 1600, availHeight: 900 };
global.document = { body, getElementById: () => null, createElement: el, createTextNode: (t) => ({ textContent: t }) };
global.open = (u, n) => { calls.push(n); return null; };
assert.strictEqual(P.open({}), null);
assert(body.children[0].children[0].textContent.startsWith(P.MSG), "blocked notice shown");
let focused = 0; global.open = (u, n) => { calls.push(n); return { focus() { focused++; } }; };
assert(P.open({}) && focused === 1 && calls.every((n) => n === "dxPlanPopout"), "one named window, focused");
console.log("ok: dx plan pop-out");
