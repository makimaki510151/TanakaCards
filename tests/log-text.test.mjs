import test from 'node:test';
import assert from 'node:assert/strict';
import { logTextParts } from '../js/log-text.js';

test('同名カード同士の攻撃記録は、先の名前と後の名前を別の席にする', () => {
  const parts = logTextParts('山田さんが山田さんを攻撃', [
    { id: 'yamada', name: '山田さん', seat: 0 },
    { id: 'yamada', name: '山田さん', seat: 1 },
  ]);
  const cards = parts.filter((part) => part.card).map((part) => part.card);
  assert.deepEqual(cards, [
    { id: 'yamada', name: '山田さん', seat: 0 },
    { id: 'yamada', name: '山田さん', seat: 1 },
  ]);
  assert.equal(parts.map((part) => part.card?.name || part.text).join(''), '山田さんが山田さんを攻撃');
});

test('短い名前は、長いカード名の一部では使わない', () => {
  const parts = logTextParts('小林さんが攻撃', [
    { id: 'hayashi', name: '林さん', seat: 1 },
    { id: 'kobayashi', name: '小林さん', seat: 0 },
  ]);
  const cards = parts.filter((part) => part.card).map((part) => part.card);
  assert.deepEqual(cards, [{ id: 'kobayashi', name: '小林さん', seat: 0 }]);
});
