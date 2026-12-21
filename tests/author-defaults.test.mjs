import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { authorAvatarSrc, authorBannerSrc } from "../js/core/author-avatar.js";
import { safeUrl } from "../js/core/safe.js";
test("approved defaults when missing, real wins", () => {
  assert.equal(authorAvatarSrc({}), "./assets/author-default-avatar.svg");
  assert.equal(authorBannerSrc({}), "./assets/author-default-banner.svg");
  assert.equal(authorAvatarSrc({avatarUrl:"https://x.test/a.jpg"}), "https://x.test/a.jpg");
  assert.equal(safeUrl(authorBannerSrc({})), "./assets/author-default-banner.svg");
  for (const f of ["assets/author-default-avatar.svg","assets/author-default-banner.svg"]) assert.ok(fs.statSync(f).size > 10000, f);
});
