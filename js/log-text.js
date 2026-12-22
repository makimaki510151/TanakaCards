/**
 * 記録文のカード名を、出現順に1回ずつ対応づける。
 * 同名カードが並んでも、先に出た名前と後の名前を別のカードとして扱う。
 */
export function logTextParts(text, cards) {
  const pending = (cards || []).map((card) => ({ ...card, used: false }));
  const parts = [];
  let rest = String(text || '');
  while (rest) {
    let best = null;
    for (const card of pending) {
      if (card.used || !card.name) continue;
      const index = rest.indexOf(card.name);
      if (index < 0) continue;
      if (
        !best
        || index < best.index
        || (index === best.index && card.name.length > best.card.name.length)
      ) {
        best = { index, card };
      }
    }
    if (!best) {
      parts.push({ text: rest });
      break;
    }
    if (best.index > 0) parts.push({ text: rest.slice(0, best.index) });
    parts.push({ card: { id: best.card.id, name: best.card.name, seat: best.card.seat } });
    best.card.used = true;
    rest = rest.slice(best.index + best.card.name.length);
  }
  return parts;
}
