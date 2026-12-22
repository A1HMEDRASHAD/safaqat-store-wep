import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
const read=(p)=>readFileSync(new URL(p,import.meta.url),"utf8");
test("store shows signature service in cart totals and client invoice",()=>{
 const hub=read("../js/modules/account-hub.js"), ui=read("../js/core/ui.js");
 assert.match(hub,/invoiceSignatureService\(\)/); assert.match(hub,/calc\.total \+ svc\.amount/);
 assert.match(hub,/serviceText: Number\(order\.signatureService/);
 assert.match(ui,/serviceLabel/); assert.match(ui,/serviceText/);
});
