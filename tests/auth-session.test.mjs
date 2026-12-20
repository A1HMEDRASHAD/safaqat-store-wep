import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
test('onAuthStateChanged defines nextUid before use (login session sync)', () => {
  const handler = src.slice(src.indexOf('onAuthStateChanged(auth'));
  assert.match(handler, /const nextUid = user\?\.uid \|\| null;/);
  assert.ok(handler.indexOf('const nextUid') < handler.indexOf('lastSyncedUid = nextUid'));
  assert.match(handler, /await syncUserSession\(user\)/);
  assert.match(handler, /syncHeaderAccountUI\(\)/);
});
