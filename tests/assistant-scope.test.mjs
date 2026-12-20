import test from "node:test"; import assert from "node:assert"; import fs from "node:fs";
const s=fs.readFileSync(new URL("../js/modules/assistant-view.js",import.meta.url),"utf8");
test("rich cards in chat, no canned suggestions",()=>{
 for(const x of ["function bookCard","function invoiceCard","function authorCard","sa-rich-card","هذه فاتورتك","picked.map(invoiceCard)"]) assert.ok(s.includes(x),x);
 assert.ok(!s.includes('pushAssistant(aiReply, [{ label: "تصفح المكتبة"'));
 assert.ok(!s.includes("ملحوظة لطيفة: أنا هنا لمساعدتك في المتجر"));
 assert.ok(!s.includes('class="sa-quick-chips" aria-label')); });
test("approval-gated purchase/cancel/addresses own data only",()=>{
 for(const x of ["بطاقة موافقة الشراء","موافق، اشترِ إلى","createBookOrderViaBridge","cancelOrderViaBridge","بطاقة موافقة الإلغاء",'collection(db, "users", Store.user.uid, "addresses")','where("userId", "==", Store.user.uid)']) assert.ok(s.includes(x),x); });

test("exact title first, tracking steps, ai persona+retry",()=>{
 const exact=s.indexOf("عنوان كتاب دقيق أولاً"), mood=s.indexOf("ترشيح بمزاج");
 assert.ok(exact>0 && exact<mood);
 for(const y of ["لتتبع طلبك","persona: AssistantState.persona","إعادة محاولة واحدة بلا توكن","[exact]"]) assert.ok(s.includes(y),y); });
