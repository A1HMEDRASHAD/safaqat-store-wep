import test from "node:test";import assert from "node:assert";import fs from "node:fs";const r=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("author follow neutral adaptive",()=>{assert.ok(r("js/modules/authors-view.js").includes("author-follow-neutral"));assert.ok(r("css/smart-banner.css").includes("#btn-follow-author"));});
