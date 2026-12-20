import test from "node:test"; import assert from "node:assert"; import fs from "node:fs";
const js=fs.readFileSync(new URL("../js/modules/assistant-view.js",import.meta.url),"utf8");
const css=fs.readFileSync(new URL("../css/assistant-and-quote.css",import.meta.url),"utf8");
test("store assistant opens full dedicated chat page with sidebar/history",()=>{
 for(const x of ["sa-panel sa-panel-full sa-chat-page","sa-chat-sidebar","sa-history-current","محادثة جديدة",'role="log"']) assert.ok(js.includes(x),x);
 assert.ok(!js.includes("sa-btn-expand-chat"));
 for(const x of ["grid-template-columns:280px","100dvh","780px","640px","prefers-reduced-motion","min-height:52px"]) assert.ok(css.includes(x),x);});
test("maintenance countdown read-only history, composer disabled",()=>{
 for(const x of ["sa-maintenance","sa-countdown","maintenanceActive","inputEl.disabled = maint","المساعد تحت الصيانة مؤقتاً","لا نعرف موعد العودة بدقة بعد"]) assert.ok(js.includes(x),x);});
