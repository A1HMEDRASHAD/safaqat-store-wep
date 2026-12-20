import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MAX_ADDRESSES, normalizeAddress, validateAddress, sortAddresses,
  defaultAddress, planDefaultChange, planDelete, canAddAddress,
  addressFullLine, addressToCheckout, safeMapsUrl, normalizeCoords, coordsMapsUrl, detectCurrentLocation, geolocationErrorAr
} from "../js/core/address-book.js";

const base = {
  label: "المنزل", recipientName: "أحمد", phone: "+966500000000",
  country: "السعودية", region: "نجران", city: "شرورة",
  detail: "حي كذا، شارع كذا", mapsUrl: "https://maps.google.com/?q=1,2"
};

test("normalize caps, trims and drops unsafe maps urls", () => {
  const a = normalizeAddress({ ...base, label: "  المنزل  ", mapsUrl: "javascript:alert(1)", detail: "x".repeat(999) });
  assert.equal(a.label, "المنزل");
  assert.equal(a.mapsUrl, "");
  assert.equal(a.detail.length, 400);
  assert.equal(safeMapsUrl("http://maps.google.com/?q=1"), "");
  assert.equal(safeMapsUrl(base.mapsUrl), base.mapsUrl);
});

test("validate requires recipient, phone, zone and detail", () => {
  assert.deepEqual(validateAddress(base), []);
  assert.ok(validateAddress({ ...base, recipientName: "" }).length);
  assert.ok(validateAddress({ ...base, phone: "123" }).length);
  assert.ok(validateAddress({ ...base, country: "", region: "", city: "" }).length);
  assert.ok(validateAddress({ ...base, detail: "" }).length);
  assert.ok(validateAddress({ ...base, mapsUrl: "notaurl" }).length);
  // منطقة حرة خارج مناطق الشحن المضبوطة صالحة دائماً (السعر فقط لا المنع)
  assert.deepEqual(validateAddress({ ...base, country: "أي بلد بالعالم", region: "", city: "" }), []);
});

test("default is unique: sort, plan change, plan delete promotion", () => {
  const list = [
    { id: "b", isDefault: false, createdAt: { seconds: 200 } },
    { id: "a", isDefault: true, createdAt: { seconds: 100 } },
    { id: "c", isDefault: false, createdAt: { seconds: 50 } }
  ];
  assert.equal(sortAddresses(list)[0].id, "a");
  assert.equal(defaultAddress(list).id, "a");
  assert.deepEqual(planDefaultChange(list, "b"), ["a"]);
  assert.deepEqual(planDefaultChange(list, "a"), []);
  // حذف الافتراضي يرقّي أقدم الباقي (c أقدم من b)
  assert.deepEqual(planDelete(list, "a"), { promoteId: "c" });
  assert.deepEqual(planDelete(list, "b"), { promoteId: null });
  assert.deepEqual(planDelete([{ id: "x", isDefault: true }], "x"), { promoteId: null });
  assert.equal(defaultAddress([]), null);
});

test("cap and checkout mapping", () => {
  assert.equal(canAddAddress(Array.from({ length: MAX_ADDRESSES }, (_, i) => ({ id: String(i) }))), false);
  assert.equal(canAddAddress([]), true);
  const fill = addressToCheckout({ ...base, zoneId: "z1" });
  assert.equal(fill.name, "أحمد");
  assert.equal(fill.detail, base.detail);
  assert.deepEqual(fill.selection, { country: "السعودية", region: "نجران", city: "شرورة", zoneId: "z1" });
  assert.match(addressFullLine(base), /السعودية — نجران — شرورة — حي كذا/);
});

test("store wiring: account tab, CRUD, checkout picker, cloud path", () => {
  const hub = readFileSync(new URL("../js/modules/account-hub.js", import.meta.url), "utf8");
  for (const needle of [
    'collection(db, "users", Store.user.uid, "addresses")',
    'data-hub-tab="addresses"', "renderAddressesTab", "openAddressModal",
    "setDefaultAddressRecord", "deleteAddressRecord", "confirmAction",
    "chk-saved-addresses", "data-chk-addr", "chk-save-address",
    "applySavedAddress", "writeBatch"
  ]) assert.ok(hub.includes(needle), needle);
  const fb = readFileSync(new URL("../js/core/firebase-client.js", import.meta.url), "utf8");
  assert.match(fb, /writeBatch/);
});

test("coords normalize as valid pair only and build maps url", () => {
  assert.deepEqual(normalizeCoords(17.1234567, 47.1), { lat: 17.123457, lng: 47.1 });
  assert.equal(normalizeCoords(999, 47), null);
  assert.equal(normalizeCoords(17, null), null);
  assert.equal(coordsMapsUrl(17.1, 47.2), "https://maps.google.com/?q=17.1,47.2");
  const a = normalizeAddress({ ...base, mapsUrl: "", lat: 17.1, lng: 47.2 });
  assert.equal(a.lat, 17.1); assert.equal(a.mapsUrl, "https://maps.google.com/?q=17.1,47.2");
  assert.equal(addressToCheckout(a).lat, 17.1);
});
test("detectCurrentLocation resolves coords and Arabic permission error", async () => {
  const ok = { getCurrentPosition: (s) => s({ coords: { latitude: 17.1, longitude: 47.2, accuracy: 12.4 } }) };
  assert.deepEqual(await detectCurrentLocation(ok), { lat: 17.1, lng: 47.2, mapsUrl: "https://maps.google.com/?q=17.1,47.2", accuracy: 12 });
  const denied = { getCurrentPosition: (s, e) => e({ code: 1 }) };
  await assert.rejects(detectCurrentLocation(denied), /رفضت إذن الموقع/);
  assert.match(geolocationErrorAr({ code: 3 }), /مهلة/);
});
