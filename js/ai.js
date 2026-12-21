/** CPU の簡易思考。合法手を順に試し、攻撃してからターンを終える。 */

import { getCard } from './cards.js';
import { applyAction, canUnitAttack, listLegalTargets } from './engine.js';

function pick(list, rng) {
  if (!list.length) return null;
  return list[Math.floor(rng() * list.length)];
}

function tryPlay(state, seat, held, rng) {
  const card = getCard(held.cardId);
  const targets = listLegalTargets(state, seat, card.id);
  const targetUid = card.needsTarget ? pick(targets, rng) : null;
  if (card.needsTarget && card.type !== 'character' && !targetUid) return null;
  if (card.needsTarget && card.type === 'character' && targets.length && !targetUid) return null;
  const action = { type: 'play', uid: held.uid, targetUid };
  const result = applyAction(state, seat, action);
  return result.ok ? action : null;
}

export function chooseCounterAction(state, seat, rng = Math.random) {
  const p = state.players[seat];
  const counters = p.hand.filter((h) => {
    const c = getCard(h.cardId);
    return c?.timing === 'counter' && p.cost >= c.cost;
  });
  if (!counters.length) return { type: 'pass_counter' };
  const speech = getCard(state.pending?.speech?.cardId);
  const dangerous = (speech?.cost || 0) >= 2 || rng() < 0.45;
  if (!dangerous) return { type: 'pass_counter' };
  counters.sort((a, b) => getCard(a.cardId).cost - getCard(b.cardId).cost);
  return { type: 'play', uid: counters[0].uid };
}

export function chooseMainAction(state, seat, rng = Math.random) {
  const p = state.players[seat];
  const playable = p.hand
    .filter((h) => {
      const c = getCard(h.cardId);
      if (!c || c.timing === 'counter') return false;
      return p.cost >= c.cost;
    })
    .sort((a, b) => getCard(b.cardId).cost - getCard(a.cardId).cost);

  for (const held of playable) {
    const action = tryPlay(state, seat, held, rng);
    if (action) return action;
  }

  const attackers = [p.leader, ...p.board].filter((u) => canUnitAttack(state, seat, u.uid));
  if (attackers.length) {
    const foe = state.players[seat === 0 ? 1 : 0];
    const guards = foe.board.filter((u) => getCard(u.cardId)?.keywords?.includes('guard'));
    const targets = guards.length ? guards : [...foe.board, foe.leader];
    const attacker = attackers[0];
    const target = targets.find((t) => t.hp <= (attacker.atk || 0)) || targets[0];
    return { type: 'attack', attackerUid: attacker.uid, targetUid: target.uid };
  }

  return { type: 'end_turn' };
}

export function nextAiAction(state, seat, rng = Math.random) {
  if (state.phase === 'over') return null;
  if (state.phase === 'counter' && state.pending?.defender === seat) {
    return chooseCounterAction(state, seat, rng);
  }
  if (state.phase === 'main' && state.active === seat) {
    return chooseMainAction(state, seat, rng);
  }
  return null;
}
