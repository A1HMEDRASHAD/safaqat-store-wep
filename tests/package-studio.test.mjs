import test from "node:test"; import assert from "node:assert/strict"; import {readFileSync} from "node:fs";
test("store displays dynamic package limits",()=>{const s=readFileSync(new URL("../js/modules/subscriptions-view.js",import.meta.url),"utf8"); assert.ok(s.includes("pkg.maxProfiles")); assert.ok(s.includes("pkg.description")); assert.ok(s.includes("pkg.maxDevices"));});
