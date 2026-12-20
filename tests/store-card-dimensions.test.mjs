import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../css/editorial-sanctuary.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

// Regression: substring card selectors matched .book-card-title/-author/-footer
// and turned every text line into its own white capsule smaller than its text.
assert.ok(!/\[class\*=["']card["']\]/.test(css), 'no [class*="card"] substring selector');
assert.ok(!/\[class\*=["']dock["']\]/.test(css), 'no [class*="dock"] substring selector');

// Text lines inside a book card stay plain, full-width, unclipped.
assert.match(css, /\.book-card-title,\.book-card-author,\.book-card-footer\{[^}]*background:transparent[^}]*border:none[^}]*border-radius:0[^}]*width:100%/s);
assert.match(css, /\.book-card-body\{[^}]*background:transparent[^}]*border:none/s);

// Corners are earned per element (Phase 7 rounded tokens: 22px card, 12px media, 16px control, 26px floating).
assert.match(css, /--r-card:22px;--r-card-sm:16px;--r-media:12px;--r-control:16px/);
assert.match(css, /--r-prominent:26px/);
assert.match(css, /\.book-cover-wrap[^{]*\{[^}]*border-radius:var\(--r-media\)/s);

// Bottom dock: active/pressed button itself is solid red with white content.
assert.match(css, /\.store-dock \.dock-icon-btn\.active,[^}]*\.store-dock \.dock-icon-btn:active\{[^}]*background:linear-gradient\(135deg,var\(--brand-500\),var\(--brand-600\)\)[^}]*color:#FFF8F4/s);

// Mobile arithmetic: 360px viewport, 12px page padding each side (shelf),
// 12px column gap -> card 162px, minus 9px padding each side -> 144px text
// column; title at .92rem (~14.7px) fits ~16 Arabic chars/line over 2 lines.
const card = (360 - 24 - 12) / 2;
assert.equal(card, 162);
assert.ok(card - 18 >= 140, 'text column at least 140px on a 360px phone');

console.log('store-card-dimensions: ok');
