import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const moduleFiles = readdirSync(new URL('../js', import.meta.url))
  .filter((name) => name.endsWith('.js'))
  .map((name) => `./js/${name}`)
  .sort();

test('更新用の読み直し対象に、js内のモジュールがすべてある', () => {
  const listed = [...html.matchAll(/'\.\/js\/[^']+\.js'/g)].map((match) => match[0].slice(1, -1));
  const unique = [...new Set(listed)].sort();
  assert.deepEqual(unique, moduleFiles);
});

test('更新後は入口の main.js も時刻付きで読み直す', () => {
  assert.match(html, /src="\.\/js\/main\.js'\s*\+\s*\(stamp \? '\?u=' \+ stamp : ''\)/);
  assert.doesNotMatch(html, /<script type="module" src="\.\/js\/main\.js"><\/script>/);
});
