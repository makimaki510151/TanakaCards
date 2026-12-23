/** カードの縦横比。幅に対する高さ。 */
export const CARD_RATIO = Math.SQRT2;

function floorPx(value) {
  return Math.max(0, Math.floor(value * 100) / 100);
}

function positive(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function widthForSlots(width, slots, lanePadX, unitGap) {
  const laneInner = Math.max(0, width - lanePadX * 2);
  if (slots <= 0) return 0;
  return Math.max(0, (laneInner - unitGap * (slots - 1)) / slots);
}

function laneHeight(cardH, mode, lanePadY, unitGap) {
  if (mode === 'roomy') return cardH * 2 + lanePadY * 2 + unitGap;
  return cardH + lanePadY * 2;
}

function boardHeightFor(cardH, mode, lanePadY, unitGap) {
  return laneHeight(cardH, mode, lanePadY, unitGap) * 2 + cardH;
}

function preferredHandWidth(width, handCount, unitGap, cardW) {
  const count = Math.max(1, handCount);
  const fitted = (width - unitGap * (count - 1)) / count;
  if (fitted >= cardW) return Math.min(fitted, 140);
  return Math.max(0, cardW);
}

/**
 * 見えている範囲を、表示領域とレイアウト領域の小さい方に合わせる。
 * 下側の安全領域は、動的な値と最大値の大きい方を使う。
 */
export function visibleBattleFrame({
  visualTop = 0,
  visualLeft = 0,
  visualWidth = 0,
  visualHeight = 0,
  layoutWidth = 0,
  layoutHeight = 0,
  clientWidth = 0,
  clientHeight = 0,
  unitWidth = 0,
  unitHeight = 0,
  smallWidth = 0,
  smallHeight = 0,
  safeTop = 0,
  safeRight = 0,
  safeBottom = 0,
  safeLeft = 0,
  safeMaxTop = 0,
  safeMaxRight = 0,
  safeMaxBottom = 0,
  safeMaxLeft = 0,
} = {}) {
  const top = Math.max(0, Number(visualTop) || 0);
  const left = Math.max(0, Number(visualLeft) || 0);
  const widths = [
    positive(visualWidth),
    positive(layoutWidth) ? Math.max(0, layoutWidth - left) : 0,
    positive(clientWidth),
    positive(unitWidth),
    positive(smallWidth),
  ].filter((value) => value > 0);
  const heights = [
    positive(visualHeight),
    positive(layoutHeight) ? Math.max(0, layoutHeight - top) : 0,
    positive(clientHeight),
    positive(unitHeight),
    positive(smallHeight) ? Math.max(0, smallHeight - top) : 0,
  ].filter((value) => value > 0);
  return {
    top,
    left,
    width: widths.length ? Math.min(...widths) : 0,
    height: heights.length ? Math.min(...heights) : 0,
    padTop: Math.max(0, safeTop, safeMaxTop),
    padRight: Math.max(0, safeRight, safeMaxRight),
    padBottom: Math.max(0, safeBottom, safeMaxBottom),
    padLeft: Math.max(0, safeLeft, safeMaxLeft),
  };
}

function sizeBattleMode({
  mode,
  width,
  height,
  chrome,
  handCount,
  lanePadX,
  lanePadY,
  unitGap,
}) {
  const slots = mode === 'roomy' ? 5 : 6;
  const rows = mode === 'roomy' ? 5 : 3;
  const widthLimited = widthForSlots(width, slots, lanePadX, unitGap);
  const boardFixed = lanePadY * 4 + (mode === 'roomy' ? unitGap * 2 : 0);

  const measure = (handW) => {
    const handH = handW * CARD_RATIO;
    const remain = height - chrome - handH;
    const heightLimited = remain > boardFixed
      ? ((remain - boardFixed) / rows) / CARD_RATIO
      : 0;
    const cardW = floorPx(Math.min(widthLimited, Math.max(0, heightLimited)));
    const cardH = floorPx(cardW * CARD_RATIO);
    const used = chrome + handH + boardHeightFor(cardH, mode, lanePadY, unitGap);
    return {
      mode,
      cardW,
      cardH,
      handW: floorPx(handW),
      handH: floorPx(handH),
      used,
    };
  };

  let handW = preferredHandWidth(width, handCount, unitGap, widthLimited);
  let sized = measure(handW);
  handW = preferredHandWidth(width, handCount, unitGap, sized.cardW || widthLimited);
  sized = measure(handW);

  let guard = 0;
  while (sized.used > height + 0.5 && handW > 24 && guard < 48) {
    handW = Math.max(24, handW - 2);
    sized = measure(handW);
    guard += 1;
  }
  return sized;
}

/**
 * スマホ対戦で、上のバーと下の安全領域を除いた範囲に収まるカード寸法を求める。
 * 手札は盤面より大きくなりやすいので、手札の高さを先に確保する。
 * 高さが余るときは、リーダーを別の段にして盤面のカードを大きくする。
 */
export function layoutMobileBattle({
  contentWidth,
  contentHeight,
  chromeTop = 0,
  chromeBottom = 0,
  foeHand = 36,
  gap = 4,
  lanePadX = 4,
  lanePadY = 4,
  unitGap = 4,
  handCount = 1,
} = {}) {
  const width = Math.max(0, Number(contentWidth) || 0);
  const height = Math.max(0, Number(contentHeight) || 0);
  const rowGap = Math.max(0, gap);
  const chrome = chromeTop + chromeBottom + foeHand + rowGap * 6;
  const roomy = sizeBattleMode({
    mode: 'roomy',
    width,
    height,
    chrome,
    handCount,
    lanePadX,
    lanePadY,
    unitGap,
  });
  const compact = sizeBattleMode({
    mode: 'compact',
    width,
    height,
    chrome,
    handCount,
    lanePadX,
    lanePadY,
    unitGap,
  });
  const roomyOk = roomy.cardW > 0 && roomy.used <= height + 0.5 && roomy.cardW > compact.cardW;
  const chosen = roomyOk ? roomy : compact;
  return {
    mode: chosen.mode,
    cardW: chosen.cardW,
    cardH: chosen.cardH,
    handW: chosen.handW,
    handH: chosen.handH,
    foeHand,
    gap: rowGap,
    unitGap,
  };
}
