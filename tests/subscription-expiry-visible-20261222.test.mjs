import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const hub = readFileSync(new URL("../js/modules/account-hub.js", import.meta.url), "utf8");
const subs = readFileSync(new URL("../js/modules/subscriptions-view.js", import.meta.url), "utf8");
test("account hub shows days left and expiry date", () => {
  assert.match(hub, /function subRemainingDays\(\)/);
  assert.match(hub, /باقي لك \$\{subRemainingDays\(\)\} يوم/);
  assert.match(hub, /اشتراكك يقترب من الانتهاء/);
});
test("subscriptions page warns near expiry", () => {
  assert.match(subs, /remainingDays <= 7 \? "badge-danger"/);
  assert.match(subs, /اشتراكك يقترب من الانتهاء/);
});
