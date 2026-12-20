import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const css = fs.readFileSync("css/store-redesign.css", "utf8");
const accountHub = fs.readFileSync("js/modules/account-hub.js", "utf8");
const subsView = fs.readFileSync("js/modules/subscriptions-view.js", "utf8");
const offersEvents = fs.readFileSync("js/modules/offers-events.js", "utf8");

test("Store fair-space CSS rules prevent coupon button shrinking and vertical wrapping", () => {
  assert.match(css, /\.input-action-row\s*\{[^}]*display:\s*flex;/s);
  assert.match(css, /\.input-action-row\s*>\s*\.form-control[^{]*\{[^}]*flex:\s*1 1 0%;[^}]*width:\s*auto;[^}]*min-width:\s*0;/s);
  assert.match(css, /\.input-action-row\s*>\s*\.btn[^{]*\{[^}]*flex:\s*0 0 auto;[^}]*white-space:\s*nowrap;/s);
  assert.match(css, /\.input-action-row\s*>\s*\.btn span[^{]*\{[^}]*white-space:\s*nowrap;/s);
  assert.match(css, /\.value-action-row\s*>\s*\.btn[^{]*\{[^}]*flex:\s*0 0 auto;[^}]*white-space:\s*nowrap;/s);
});

test("Cart coupon, subscription coupon, GPS input, and copy-phone rows use fair-space classes", () => {
  assert.match(accountHub, /<div class="input-action-row">\s*<input type="text" id="cart-cp-inp"/);
  assert.match(accountHub, /<div class="input-action-row is-wrap">\s*<input type="url" id="chk-maps-link"/);
  assert.match(subsView, /<div class="input-action-row">\s*<input type="text" id="sub-cp-input"/);
  assert.match(offersEvents, /<div class="value-action-row">\s*<strong class="ltr-text">\$\{escapeHtml\(dp\.phone\)\}<\/strong>/);
  // Existing handlers and IDs remain intact
  assert.match(accountHub, /#btn-cart-cp-go/);
  assert.match(accountHub, /btn-auto-gps/);
  assert.match(subsView, /btn-sub-cp-apply/);
});
