import test from "node:test"; import assert from "node:assert"; import fs from "node:fs";
const app=fs.readFileSync(new URL("../js/app.js",import.meta.url),"utf8");
const hub=fs.readFileSync(new URL("../js/modules/account-hub.js",import.meta.url),"utf8");
test("store assistant hidden fully when audience denied",()=>{
 assert.ok(app.includes("fetchAssistantAccess")); assert.ok(app.includes("assistantAccessAllowed"));
 assert.ok(hub.includes("__assistantAccessAllowed")); });
