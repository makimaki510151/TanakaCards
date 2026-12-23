import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_RATIO, layoutMobileBattle } from '../js/battle-layout.js';

test('高い画面ではリーダーを別段にして、盤面のカードを大きくする', () => {
  const layout = layoutMobileBattle({
    contentWidth: 390,
    contentHeight: 844,
    chromeTop: 72,
    chromeBottom: 52,
    foeHand: 36,
    gap: 4,
    lanePadX: 4,
    lanePadY: 4,
    unitGap: 4,
    handCount: 4,
  });
  assert.equal(layout.mode, 'roomy');
  const rowWidth = layout.cardW * 5 + 4 * 4 + 4 * 2;
  assert.ok(rowWidth <= 390);
  assert.ok(layout.cardW > 70);
  assert.equal(layout.cardH, Math.floor(layout.cardW * CARD_RATIO * 100) / 100);
  const used = 72 + 52 + 36 + 4 * 6 + layout.cardH * 6 + 4 * 2 + 4 * 2;
  assert.ok(used <= 844 + 0.01);
});

test('低い画面では6枚を1段に並べて収める', () => {
  const layout = layoutMobileBattle({
    contentWidth: 390,
    contentHeight: 640,
    chromeTop: 72,
    chromeBottom: 52,
    handCount: 4,
  });
  assert.equal(layout.mode, 'compact');
  const rowWidth = layout.cardW * 6 + 4 * 5 + 4 * 2;
  assert.ok(rowWidth <= 390);
  const used = 72 + 52 + 36 + 4 * 6 + layout.cardH * 4 + 4 * 2;
  assert.ok(used <= 640 + 0.01);
});

test('表示がさらに低いときはカードを縮めて1画面に収める', () => {
  const short = layoutMobileBattle({
    contentWidth: 360,
    contentHeight: 500,
    chromeTop: 72,
    chromeBottom: 52,
    handCount: 4,
  });
  const tall = layoutMobileBattle({
    contentWidth: 360,
    contentHeight: 640,
    chromeTop: 72,
    chromeBottom: 52,
    handCount: 4,
  });
  assert.ok(short.cardW <= tall.cardW);
  const rows = short.mode === 'roomy' ? 6 : 4;
  const used = 72 + 52 + 36 + 4 * 6 + short.cardH * rows + 4 * 2;
  assert.ok(used <= 500 + 0.01);
});

test('手札が収まる枚数なら、手札のカードを盤面より大きくする', () => {
  const layout = layoutMobileBattle({
    contentWidth: 390,
    contentHeight: 640,
    chromeTop: 72,
    chromeBottom: 52,
    handCount: 4,
  });
  assert.ok(layout.handW >= layout.cardW);
  assert.ok(layout.handW * 4 + 4 * 3 <= 390 + 0.01);
});
