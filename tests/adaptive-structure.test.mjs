import test from "node:test";import assert from "node:assert";import fs from "node:fs";
const css=fs.readFileSync(new URL("../css/store-redesign.css",import.meta.url),"utf8");
test("store dock bottom bar on phone, extended full-width on desktop (Ahmed 2026-12-23)",()=>{
 for(const x of ["@media (max-width:767px)","border-radius:24px 24px 0 0","@media (min-width:768px)",".store-dock{left:24px;right:24px","justify-content:space-evenly","@media (min-width:1024px)",".store-dock{left:32px;right:32px}"])assert.ok(css.includes(x),x);
 for(const x of ["width:84px","width:216px","padding-inline-start:244px","padding-inline-start:112px"])assert.ok(!css.includes(x),x);});
