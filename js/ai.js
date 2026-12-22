/** CPU の簡易思考。合法手を順に試し、攻撃してからターンを終える。 */

import { getCard } from './cards.js';
import { applyAction, canUnitAttack, legalAttackTargets, listLegalTargets } from './engine.js';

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

export function chooseConfirmAction(state, seat, rng = Math.random) {
  const top = state.pending?.stack?.at(-1);
  if (!top) return { type: 'pass_confirm' };
  const p = state.players[seat];
  const counters = p.hand.filter((h) => {
    const c = getCard(h.cardId);
    return c?.timing === 'counter' && p.cost >= c.cost;
  });
  if (!counters.length) return { type: 'pass_confirm' };
  const speech = getCard(top.cardId);
  const dangerous = (speech?.cost || 0) >= 2 || rng() < 0.45;
  if (!dangerous) return { type: 'pass_confirm' };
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
  for (const attacker of attackers) {
    const targetUids = legalAttackTargets(state, seat, attacker.uid);
    if (!targetUids.length) continue;
    const foe = state.players[seat === 0 ? 1 : 0];
    const pool = [foe.leader, ...foe.board].filter((unit) => targetUids.includes(unit.uid));
    const target = pool.find((unit) => unit.hp <= (attacker.atk || 0)) || pool[0];
    if (target) return { type: 'attack', attackerUid: attacker.uid, targetUid: target.uid };
  }

  return { type: 'end_turn' };
}

export function chooseMulliganAction(state, seat) {
  const hand = state.players[seat]?.hand || [];
  const uids = hand
    .filter((held) => (getCard(held.cardId)?.cost || 0) >= 4)
    .map((held) => held.uid);
  return { type: 'mulligan', uids };
}

export function nextAiAction(state, seat, rng = Math.random) {
  if (state.phase === 'over') return null;
  if (state.phase === 'mulligan' && !state.players[seat]?.mulliganDone) {
    return chooseMulliganAction(state, seat);
  }
  if (state.phase === 'mulligan' && state.players[seat]?.mulliganDone && !state.players[seat]?.mulliganReady) {
    return { type: 'mulligan_confirm' };
  }
  if (state.phase === 'confirm' && state.pending?.responder === seat) {
    return chooseConfirmAction(state, seat, rng);
  }
  if (state.phase === 'main' && state.active === seat) {
    return chooseMainAction(state, seat, rng);
  }
  return null;
}
