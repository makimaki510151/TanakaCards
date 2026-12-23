/** カードの縦横比。幅に対する高さ。 */
export const CARD_RATIO = Math.SQRT2;

function floorPx(value) {
  return Math.max(0, Math.floor(value * 100) / 100);
}

function widthForSlots(width, slots, lanePadX, unitGap) {
  const laneInner = Math.max(0, width - lanePadX * 2);
  if (slots <= 0) return 0;
  return Math.max(0, (laneInner - unitGap * (slots - 1)) / slots);
}

function heightFor(cardW, rows, lanePadY, innerGap = 0) {
  return cardW * CARD_RATIO * rows + lanePadY * 2 + innerGap;
}

/**
 * スマホ対戦で、上のバーと下の操作を除いた範囲に収まるカード寸法を求める。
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
  const boardHeight = Math.max(0, height - chromeTop - chromeBottom - foeHand - rowGap * 6);
  const compactW = widthForSlots(width, 6, lanePadX, unitGap);
  const roomyW = widthForSlots(width, 5, lanePadX, unitGap);
  const roomyFits = heightFor(roomyW, 6, lanePadY, unitGap * 2) <= boardHeight + 0.5;
  const mode = roomyFits && roomyW > compactW ? 'roomy' : 'compact';
  const rows = mode === 'roomy' ? 6 : 4;
  const widthLimited = mode === 'roomy' ? roomyW : compactW;
  const heightLimited = boardHeight > lanePadY * 2
    ? ((boardHeight - lanePadY * 2) / rows) / CARD_RATIO
    : 0;
  const cardW = floorPx(Math.min(widthLimited, heightLimited));
  const cardH = floorPx(cardW * CARD_RATIO);
  const count = Math.max(1, handCount);
  const fitted = (width - unitGap * (count - 1)) / count;
  const handW = floorPx(fitted >= cardW ? Math.min(fitted, 140) : cardW);
  return { mode, cardW, cardH, handW, foeHand, gap: rowGap, unitGap };
}
