import test from "node:test";import assert from "node:assert";import fs from "node:fs";
const css=fs.readFileSync(new URL("../css/store-redesign.css",import.meta.url),"utf8");
test("store three-tier structure phone dock tablet rail desktop sidebar sheet",()=>{
 for(const x of ["@media (max-width:767px)","border-radius:24px 24px 0 0","@media (min-width:768px)","width:84px","@media (min-width:1024px)","width:216px","padding-inline-start:244px"])assert.ok(css.includes(x),x);});
