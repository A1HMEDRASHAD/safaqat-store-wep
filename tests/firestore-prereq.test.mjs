import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
test("لا قراءة coupons مباشرة من المتجر", () => {
  for (const f of ["../js/modules/account-hub.js", "../js/modules/subscriptions-view.js", "../js/core/store.js"]) {
    assert.ok(!read(f).includes('"coupons"'), f);
  }
  assert.match(read("../js/modules/account-hub.js"), /previewCouponViaBridge/);
  assert.match(read("../js/modules/subscriptions-view.js"), /previewCouponViaBridge/);
  assert.match(read("../js/core/store.js"), /getAutoCouponsViaBridge/);
  assert.match(read("../js/core/store.js"), /getMyAuthorViaBridge/);
});
