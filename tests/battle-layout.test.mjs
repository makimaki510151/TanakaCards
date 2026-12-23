import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_RATIO, layoutMobileBattle, visibleBattleFrame } from '../js/battle-layout.js';

function usedHeight(layout, { chromeTop, chromeBottom, foeHand = 36, gap = 4, lanePadY = 4, unitGap = 4 }) {
  const lane = layout.mode === 'roomy'
    ? layout.cardH * 2 + lanePadY * 2 + unitGap
    : layout.cardH + lanePadY * 2;
  return chromeTop + chromeBottom + foeHand + gap * 6 + lane * 2 + layout.cardH + layout.handH;
}

test('高い画面ではリーダーを別段にして、盤面のカードを大きくする', () => {
  const input = {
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
  };
  const layout = layoutMobileBattle(input);
  assert.equal(layout.mode, 'roomy');
  const rowWidth = layout.cardW * 5 + 4 * 4 + 4 * 2;
  assert.ok(rowWidth <= 390);
  assert.ok(layout.cardW > 60);
  assert.equal(layout.cardH, Math.floor(layout.cardW * CARD_RATIO * 100) / 100);
  assert.equal(layout.handH, Math.floor(layout.handW * CARD_RATIO * 100) / 100);
  assert.ok(layout.handW >= layout.cardW);
  assert.ok(usedHeight(layout, input) <= 844 + 0.01);
});

test('低い画面では6枚を1段に並べて収める', () => {
  const input = {
    contentWidth: 390,
    contentHeight: 640,
    chromeTop: 72,
    chromeBottom: 52,
    handCount: 4,
  };
  const layout = layoutMobileBattle(input);
  assert.equal(layout.mode, 'compact');
  const rowWidth = layout.cardW * 6 + 4 * 5 + 4 * 2;
  assert.ok(rowWidth <= 390);
  assert.ok(usedHeight(layout, { ...input, foeHand: 36, gap: 4, lanePadY: 4, unitGap: 4 }) <= 640 + 0.01);
});

test('表示がさらに低いときはカードを縮めて1画面に収める', () => {
  const shortInput = {
    contentWidth: 360,
    contentHeight: 500,
    chromeTop: 72,
    chromeBottom: 52,
    handCount: 4,
  };
  const tallInput = {
    contentWidth: 360,
    contentHeight: 640,
    chromeTop: 72,
    chromeBottom: 52,
    handCount: 4,
  };
  const short = layoutMobileBattle(shortInput);
  const tall = layoutMobileBattle(tallInput);
  assert.ok(short.cardW <= tall.cardW);
  assert.ok(usedHeight(short, { ...shortInput, foeHand: 36, gap: 4, lanePadY: 4, unitGap: 4 }) <= 500 + 0.01);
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
  assert.ok(layout.handH > layout.cardH);
});

test('下の安全領域を除いた高さでも、手札と盤面が収まる', () => {
  const input = {
    contentWidth: 412,
    contentHeight: 915 - 24 - 48,
    chromeTop: 72,
    chromeBottom: 52,
    handCount: 4,
  };
  const layout = layoutMobileBattle(input);
  assert.ok(layout.handH > 0);
  assert.ok(usedHeight(layout, { ...input, foeHand: 36, gap: 4, lanePadY: 4, unitGap: 4 }) <= input.contentHeight + 0.01);
});

test('見えている範囲は表示領域とレイアウト領域の小さい方にする', () => {
  const frame = visibleBattleFrame({
    visualTop: 0,
    visualLeft: 0,
    visualWidth: 412,
    visualHeight: 915,
    layoutWidth: 412,
    layoutHeight: 860,
    clientWidth: 412,
    clientHeight: 860,
    unitWidth: 412,
    unitHeight: 860,
    safeBottom: 0,
    safeMaxBottom: 48,
  });
  assert.equal(frame.height, 860);
  assert.equal(frame.padBottom, 48);
});

test('スクロールできない画面では、バーが出ている高さに収める', () => {
  const frame = visibleBattleFrame({
    visualTop: 0,
    visualWidth: 412,
    visualHeight: 915,
    layoutWidth: 412,
    layoutHeight: 915,
    clientWidth: 412,
    clientHeight: 915,
    unitWidth: 412,
    unitHeight: 915,
    smallWidth: 412,
    smallHeight: 780,
    safeMaxBottom: 48,
  });
  assert.equal(frame.height, 780);
  assert.equal(frame.padBottom, 48);
});

test('安全領域は動的な値と最大値の大きい方を使う', () => {
  const frame = visibleBattleFrame({
    visualWidth: 390,
    visualHeight: 844,
    layoutWidth: 390,
    layoutHeight: 844,
    safeTop: 47,
    safeBottom: 20,
    safeMaxTop: 47,
    safeMaxBottom: 34,
  });
  assert.equal(frame.padTop, 47);
  assert.equal(frame.padBottom, 34);
  assert.equal(frame.height, 844);
});
