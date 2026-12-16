// Tests for the standalone build (npm run build).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {buildStandalone} from '../scripts/build.js';

test('the standalone page embeds every module and loads nothing from disk', () => {
  const {html, modules} = buildStandalone();
  assert.deepEqual([...modules.keys()].sort(), readdirSync(new URL('../public/js', import.meta.url)).filter(f => f.endsWith('.js')).sort());
  assert.doesNotMatch(html, /<(?:script|link|img)\b[^>]*\b(?:src|href)=/);
  const {imports} = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  for (const [name, src] of modules) {
    assert.doesNotMatch(src, /['"]\.\.?\/[^'"]*\.js['"]/, `${name} still has a relative import`);
    for (const [, dep] of src.matchAll(/from 'primes\/([\w-]+\.js)'/g)) assert.ok(imports['primes/' + dep], `${name} imports ${dep}`);
  }
});
