/** CPU の思考。オフラインの相手デッキごとに、そのデッキの狙いへ寄せて手を選ぶ。 */

import { getCard, isHelperCard, nameHasMark } from './cards.js';
import {
  applyAction,
  canUnitAttack,
  computedAtk,
  effectiveCost,
  legalAttackTargets,
  listLegalTargets,
  publicUnit,
} from './engine.js';

const PLANS = {
  'tanaka-basic': { id: 'tanaka-basic', style: 'balance', mark: '田', face: 1, keep: 4 },
  'sato-guard': { id: 'sato-guard', style: 'guard', face: -1, keep: 5 },
  'attack-deck': { id: 'attack-deck', style: 'aggro', face: 4, keep: 4 },
  'series1-guard': { id: 'series1-guard', style: 'summon-guard', face: 0, keep: 4 },
  'series1-rally': { id: 'series1-rally', style: 'summon-rally', face: 3, keep: 4 },
  'series2-listen': { id: 'series2-listen', style: 'clamor-listen', face: 1, keep: 5 },
  'series2-burst': { id: 'series2-burst', style: 'clamor-burst', face: 3, keep: 4 },
  'series25-lethal': { id: 'series25-lethal', style: 'aggro', face: 3, keep: 4 },
  'series3-scrap': { id: 'series3-scrap', style: 'scrap', face: 1, keep: 4 },
  'series35-stealth': { id: 'series35-stealth', style: 'guard', face: 1, keep: 4 },
  'series4-meeting': { id: 'series4-meeting', style: 'balance', face: 1, keep: 5 },
};

const LEADER_PLANS = {
  tanaka: PLANS['tanaka-basic'],
  sato: PLANS['sato-guard'],
  watanabe: PLANS['attack-deck'],
  miyazaki: PLANS['series1-guard'],
  sakamoto: PLANS['series1-rally'],
  shibata: PLANS['series2-listen'],
  murata: PLANS['series2-burst'],
  nishida: PLANS['series25-lethal'],
  kubo: PLANS['series3-scrap'],
  uehara: PLANS['series35-stealth'],
  yoshikawa: PLANS['series4-meeting'],
};

function foeSeat(seat) {
  return seat === 0 ? 1 : 0;
}

export function planFor(state, seat) {
  const player = state.players[seat];
  const base = (player?.deckId && PLANS[player.deckId])
    || (player?.deckId ? { id: 'generic', style: 'balance', face: 1, keep: 4 } : null)
    || LEADER_PLANS[player?.leaderId]
    || { id: 'generic', style: 'balance', face: 1, keep: 4 };
  if ((state.turn || 0) < 16) return base;
  return { ...base, face: (base.face || 0) + 2.4 };
}

function helpers(player) {
  return player.board.filter((unit) => isHelperCard(getCard(unit.cardId)));
}

function hasKeyword(unit, keyword) {
  const card = getCard(unit.cardId);
  if (card?.keywords?.some((item) => (item.id || item) === keyword)) return true;
  const equip = unit.equip ? getCard(unit.equip.cardId) : null;
  return !!equip?.keywords?.some((item) => (item.id || item) === keyword);
}

function unitScore(state, seat, unit, plan) {
  const shown = publicUnit(state, seat, unit, 'unit');
  let score = shown.atk * 1.5 + shown.hp * 1.15;
  if (hasKeyword(unit, 'block')) score += plan.style === 'guard' || plan.style === 'summon-guard' ? 4 : 2.2;
  if (hasKeyword(unit, 'rush')) score += plan.style === 'aggro' ? 1.4 : 0.6;
  if (hasKeyword(unit, 'pierce')) score += plan.style === 'aggro' ? 1.2 : 0.4;
  if (isHelperCard(getCard(unit.cardId))) {
    score += plan.style.startsWith('summon') ? 2.4 : 0.8;
  }
  if (plan.mark && nameHasMark(getCard(unit.cardId)?.name, plan.mark)) score += 1.3;
  if (unit.equip) score += 0.6;
  return score;
}

function fieldScore(state, seat, plan) {
  const field = state.field;
  if (!field) return 0;
  const own = field.owner === seat;
  const id = field.cardId;
  let score = own ? 1.6 : -1.2;
  if (!own) return score;
  if (plan.mark && id === 'taue') score += 2;
  if (plan.style === 'guard' && (id === 'boheki-kunren' || id === 'kyukei')) score += 2;
  if (plan.style === 'aggro' && id === 'hanbo') score += 2.2;
  if (plan.style === 'summon-guard' && (id === 'taiki-retsu' || id === 'tsuyoguchi' || id === 'hikaeshitsu')) score += 2.2;
  if (plan.style === 'summon-rally' && (id === 'sagyoba' || id === 'uketsuke' || id === 'asa-tenko')) score += 2.2;
  return score;
}

function scoreState(state, seat, plan) {
  if (state.phase === 'over') {
    if (state.winner === seat) return 10000;
    if (state.winner == null) return 0;
    return -10000;
  }
  const me = state.players[seat];
  const foe = state.players[foeSeat(seat)];
  let score = (me.leader.hp - foe.leader.hp) * (plan.style === 'aggro' || plan.style === 'summon-rally' ? 5.2 : 4.2);
  score += me.leader.hp * 0.35;
  for (const unit of me.board) score += unitScore(state, seat, unit, plan);
  for (const unit of foe.board) score -= unitScore(state, foeSeat(seat), unit, plan) * 0.92;
  score += me.hand.length * 1.15;
  score += fieldScore(state, seat, plan);
  const helperN = helpers(me).length;
  if (plan.style === 'summon-guard') {
    score += helperN * 1.6;
    if (helperN >= 2) score += 2.5;
    if (me.board.some((unit) => hasKeyword(unit, 'block'))) score += 2;
  }
  if (plan.style === 'summon-rally') {
    score += helperN * 1.8;
    if (helperN >= 3) score += 4;
  }
  if (plan.style === 'guard' && me.board.some((unit) => hasKeyword(unit, 'block'))) score += 2.4;
  if (plan.mark) {
    score += me.board.filter((unit) => nameHasMark(getCard(unit.cardId)?.name, plan.mark)).length * 0.8;
  }
  if (plan.style === 'balance' && me.board.length) score += 1.2;
  if (plan.style === 'clamor-listen' || plan.style === 'clamor-burst') {
    score += (me.clamor || 0) * (plan.style === 'clamor-burst' ? 0.7 : 0.45);
  }
  if (plan.style === 'clamor-listen') score += me.hand.length * 0.4;
  if (plan.style === 'scrap' || me.scrapVisible) {
    score += (me.scrap || 0) * (plan.style === 'scrap' ? 0.85 : 0.35);
    score -= (foe.scrap || 0) * 0.25;
  }
  score += leftoverAttackScore(state, seat);
  score -= incomingThreat(state, seat, plan);
  return score;
}

function leftoverAttackScore(state, seat) {
  if (state.phase !== 'main' || state.active !== seat) return 0;
  let score = 0;
  const player = state.players[seat];
  for (const attacker of [player.leader, ...player.board]) {
    if (canUnitAttack(state, seat, attacker.uid)) score += 0.35;
  }
  return score;
}

function incomingThreat(state, seat, plan) {
  const foe = state.players[foeSeat(seat)];
  const me = state.players[seat];
  if (foe.board.some((unit) => hasKeyword(unit, 'block')) || me.board.some((unit) => hasKeyword(unit, 'block'))) {
    let blocked = 0;
    for (const unit of foe.board) blocked += Math.max(0, unit.atk || 0);
    return blocked * 0.15;
  }
  let damage = Math.max(0, foe.leader.atk || 0);
  for (const unit of foe.board) {
    if (unit.sick && !hasKeyword(unit, 'rush')) continue;
    damage += Math.max(0, unit.atk || 0);
  }
  if (damage >= me.leader.hp) return 40 + (plan.style === 'guard' ? 8 : 0);
  return damage * (plan.style === 'aggro' ? 0.35 : 0.7);
}

function settle(state, seat) {
  let next = state;
  for (let i = 0; i < 8; i++) {
    if (next.phase !== 'confirm' || next.pending?.responder === seat) break;
    const passed = applyAction(next, next.pending.responder, { type: 'pass_confirm' });
    if (!passed.ok) break;
    next = passed.state;
  }
  return next;
}

function preview(state, seat, action) {
  const result = applyAction(state, seat, action);
  if (!result.ok) return null;
  return settle(result.state, seat);
}

function summonNeed(card) {
  let need = card.type === 'character' ? 1 : 0;
  for (const effect of card.effects || []) {
    if (effect.op === 'summon' || effect.op === 'summon_draw_if_helper' || effect.op === 'counter_cancel_summon') {
      need += effect.value || 1;
    }
  }
  return need;
}

function playBias(state, seat, action, after, plan) {
  const held = state.players[seat].hand.find((item) => item.uid === action.uid);
  const card = getCard(held?.cardId);
  if (!card) return 0;
  let bias = 0;
  const free = 5 - state.players[seat].board.length;
  const need = summonNeed(card);
  if (need > free) bias -= plan.style.startsWith('summon') ? 8 : 3;
  if (plan.style.startsWith('summon') && need > 0 && helpers(after.players[seat]).length > helpers(state.players[seat]).length) {
    bias += 2.2;
  }
  if (card.type === 'equipment' && action.targetUid) {
    const target = state.players[seat].board.find((unit) => unit.uid === action.targetUid)
      || (state.players[seat].leader.uid === action.targetUid ? state.players[seat].leader : null);
    if (target?.equip) bias -= 1.4;
    if (plan.mark && target && nameHasMark(getCard(target.cardId)?.name, plan.mark) && (card.namedMark === plan.mark)) bias += 2;
    if (plan.style.startsWith('summon') && target && isHelperCard(getCard(target.cardId)) && (card.id === 'yobi-isu' || card.id === 'rinji-wansho')) {
      bias += 2;
    }
  }
  if (card.id === 'namae-kakunin' && !state.players[seat].board.some((unit) => nameHasMark(getCard(unit.cardId)?.name, '田'))) {
    bias -= 3;
  }
  if (card.id === 'ninzu-kakunin' && helpers(state.players[seat]).length < 1) bias -= 3;
  if ((card.id === 'tanaka-call' || card.id === 'taue') && plan.mark) {
    const named = state.players[seat].board.filter((unit) => nameHasMark(getCard(unit.cardId)?.name, plan.mark)).length;
    if (!named) bias -= 3.5;
    else bias += named;
  }
  if (card.id === 'hitode-osu') bias += Math.min(3, helpers(state.players[seat]).length) * 1.4;
  if (card.id === 'mae-ni-dete' || card.id === 'gorei-kakemasu' || card.id === 'narande') {
    bias += helpers(state.players[seat]).length ? 1.5 : -4;
  }
  if ((card.effects || []).some((effect) => effect.op === 'heal_leader') && state.players[seat].leader.hp >= state.players[seat].leader.maxHp) {
    bias -= 2.5;
  }
  if (plan.style === 'aggro' && card.type === 'character' && card.keywords?.some((item) => (item.id || item) === 'rush')) bias += 1.2;
  if ((plan.style === 'guard' || plan.style === 'summon-guard') && card.keywords?.some((item) => (item.id || item) === 'block')) bias += 1.6;
  if ((plan.style === 'clamor-listen' || plan.style === 'clamor-burst') && card.type === 'speech') bias += 0.9;
  if (plan.style === 'clamor-listen' && (card.effects || []).some((effect) => effect.op === 'draw' || effect.op === 'draw_clamor')) bias += 1.1;
  if (plan.style === 'clamor-burst' && (state.players[seat].clamor || 0) >= 3 && (card.effects || []).some((effect) => String(effect.op || '').includes('damage'))) {
    bias += 1.6;
  }
  return bias;
}

function playActions(state, seat) {
  const player = state.players[seat];
  const actions = [];
  for (const held of player.hand) {
    const card = getCard(held.cardId);
    if (!card || card.timing === 'counter' || player.cost < effectiveCost(state, seat, card, held.uid)) continue;
    const choices = card.choices?.length ? card.choices : [null];
    for (const choice of choices) {
      if (choice?.needsHand && player.hand.every((item) => item.uid === held.uid)) continue;
      const targets = listLegalTargets(state, seat, card.id, choice?.id || null);
      const optional = card.type === 'character' && !targets.length;
      const need = choice?.needsTarget || card.needsTarget;
      const extras = playExtras(state, seat, held, card, choice);
      if (!extras) continue;
      if (need && !optional) {
        if (card.optionalTarget) {
          for (const extra of extras) actions.push({ type: 'play', uid: held.uid, targetUid: null, choice: choice?.id || null, ...extra });
        }
        for (const targetUid of targets) {
          for (const extra of extras) actions.push({ type: 'play', uid: held.uid, targetUid, choice: choice?.id || null, ...extra });
        }
      } else {
        for (const extra of extras) actions.push({ type: 'play', uid: held.uid, targetUid: null, choice: choice?.id || null, ...extra });
      }
    }
  }
  return actions;
}

function playExtras(state, seat, held, card, choice) {
  const player = state.players[seat];
  const extras = [{}];
  if (card.needsHandSpeech) {
    const speeches = player.hand.filter((item) => item.uid !== held.uid && getCard(item.cardId)?.type === 'speech');
    if (speeches.length) return speeches.map((item) => ({ handUid: item.uid }));
    return extras;
  }
  if (choice?.needsHand) {
    const others = player.hand.filter((item) => item.uid !== held.uid);
    if (!others.length) return null;
    return others.map((item) => ({ handUid: item.uid }));
  }
  if (card.needsGraveSpeech) {
    const graveIndexes = player.grave
      .map((id, graveIndex) => ({ id, graveIndex }))
      .filter((item) => getCard(item.id)?.type === 'speech')
      .map((item) => item.graveIndex);
    if (!graveIndexes.length) return null;
    return graveIndexes.map((graveIndex) => ({ graveIndex }));
  }
  if (card.needsGraveEquip) {
    const graveIndexes = player.grave
      .map((id, graveIndex) => ({ id, graveIndex }))
      .filter((item) => getCard(item.id)?.type === 'equipment')
      .map((item) => item.graveIndex);
    if (!graveIndexes.length) return card.type === 'speech' ? null : extras;
    return graveIndexes.map((graveIndex) => ({ graveIndex }));
  }
  if (card.needsHandEquip) {
    const equips = player.hand.filter((item) => item.uid !== held.uid && getCard(item.cardId)?.type === 'equipment');
    if (!equips.length) return null;
    return equips.map((item) => ({ handUid: item.uid }));
  }
  if (card.needsHandField) {
    const fields = player.hand.filter((item) => item.uid !== held.uid && getCard(item.cardId)?.type === 'field');
    if (!fields.length) return null;
    return fields.map((item) => ({ handUid: item.uid }));
  }
  return extras;
}

function attackActions(state, seat) {
  const player = state.players[seat];
  const actions = [];
  for (const attacker of [player.leader, ...player.board]) {
    if (!canUnitAttack(state, seat, attacker.uid)) continue;
    for (const targetUid of legalAttackTargets(state, seat, attacker.uid)) {
      actions.push({ type: 'attack', attackerUid: attacker.uid, targetUid });
    }
  }
  return actions;
}

function bestScored(state, seat, plan, actions, biasFn) {
  const before = scoreState(state, seat, plan);
  let best = null;
  for (const action of actions) {
    const after = preview(state, seat, action);
    if (!after) continue;
    const delta = scoreState(after, seat, plan) - before + (biasFn ? biasFn(state, seat, action, after, plan) : 0);
    if (!best || delta > best.delta) best = { action, delta, after };
  }
  return best;
}

function lethalAttack(state, seat) {
  const foe = state.players[foeSeat(seat)];
  if (foe.board.some((unit) => hasKeyword(unit, 'block'))) return null;
  let damage = 0;
  const attacks = [];
  const player = state.players[seat];
  for (const attacker of [...player.board, player.leader]) {
    if (!canUnitAttack(state, seat, attacker.uid)) continue;
    if (!legalAttackTargets(state, seat, attacker.uid).includes(foe.leader.uid)) continue;
    damage += computedAtk(state, seat, attacker, attacker.uid === player.leader.uid ? 'leader' : 'unit');
    attacks.push({ type: 'attack', attackerUid: attacker.uid, targetUid: foe.leader.uid });
    if (damage >= foe.leader.hp) return attacks[0];
  }
  return null;
}

function counterActions(state, seat) {
  const player = state.players[seat];
  const actions = [];
  for (const held of player.hand) {
    const card = getCard(held.cardId);
    if (!card || card.timing !== 'counter' || player.cost < effectiveCost(state, seat, card, held.uid)) continue;
    if (!card.needsTarget) {
      actions.push({ type: 'play', uid: held.uid });
      continue;
    }
    const targets = listLegalTargets(state, seat, card.id);
    if (card.optionalTarget) actions.push({ type: 'play', uid: held.uid });
    for (const targetUid of targets) actions.push({ type: 'play', uid: held.uid, targetUid });
  }
  return actions;
}

function previewConfirm(state, seat, action) {
  const result = applyAction(state, seat, action);
  if (!result.ok) return null;
  return result.state;
}

export function chooseConfirmAction(state, seat) {
  const top = state.pending?.stack?.at(-1);
  if (!top) return { type: 'pass_confirm' };
  const plan = planFor(state, seat);
  const speech = getCard(top.cardId);
  const threat = speechThreat(speech);
  const careful = plan.style === 'guard' || plan.style === 'summon-guard';
  const lethalSoon = incomingThreat(state, seat, plan) >= 40 || threat >= 6;
  const before = scoreState(state, seat, plan);
  let best = null;
  for (const action of counterActions(state, seat)) {
    const after = previewConfirm(state, seat, action);
    if (!after) continue;
    const card = getCard(state.players[seat].hand.find((item) => item.uid === action.uid)?.cardId);
    let delta = scoreState(after, seat, plan) - before + counterValue(state, seat, card, plan);
    if (top.seat !== seat) delta += threat * 0.55;
    if (card?.effects?.some((effect) => String(effect.op || '').startsWith('counter_cancel'))) delta += threat * 0.8;
    if (!best || delta > best.delta) best = { action, delta };
  }
  const need = careful || lethalSoon ? 1.4 : 2.2;
  if (best && (best.delta >= need || (threat >= (careful ? 2 : 3) && best.delta > 0.4))) return best.action;
  return { type: 'pass_confirm' };
}

function speechThreat(card) {
  if (!card) return 0;
  let threat = card.cost || 0;
  for (const effect of card.effects || []) {
    if (effect.op === 'damage_enemy_leader' || effect.op === 'damage_leader_per_helper') threat += 3;
    if (effect.op === 'damage_enemy_units' || effect.op === 'damage_target' || effect.op === 'destroy_target') threat += 3;
    if (effect.op === 'summon' || effect.op === 'summon_draw_if_helper') threat += 2;
    if (effect.op === 'draw' || effect.op === 'draw_by_hand') threat += 2;
    if (effect.op === 'heal_leader') threat += 1;
    if (effect.op === 'buff_target' || effect.op === 'buff_helpers' || effect.op === 'buff_named_units') threat += 2;
  }
  return threat;
}

function counterValue(state, seat, card, plan) {
  let value = 4 - (card.cost || 0);
  const helperN = helpers(state.players[seat]).length;
  if (card.id === 'tehai-matte' && helperN >= 2) value += 2;
  if (card.id === 'kochira-yobu' && state.players[seat].board.length < 5) value += 2;
  if (card.id === 'hanron' && (plan.style === 'aggro' || plan.style === 'summon-rally')) value += 1.5;
  if (card.id === 'honto' && (plan.style === 'guard' || plan.style === 'summon-guard')) value += 1.5;
  if (card.id === 'matte') value += 0.4;
  return value;
}

function shouldMulligan(card, hand, plan) {
  if (!card) return false;
  if (card.timing === 'counter') return false;
  if (card.cost >= 6) return true;
  if (card.cost > plan.keep && !(plan.style === 'guard' && card.keywords?.some((item) => (item.id || item) === 'block'))) return true;
  if (plan.style === 'aggro' && card.cost >= 4 && !card.keywords?.some((item) => (item.id || item) === 'rush')) return true;
  const cheap = hand.filter((held) => (getCard(held.cardId)?.cost || 0) <= 2).length;
  if (cheap === 0 && card.cost >= 4) return true;
  if (plan.style === 'scrap' && card.type === 'speech' && card.cost >= 4) return true;
  return false;
}

export function chooseMulliganAction(state, seat) {
  const plan = planFor(state, seat);
  const hand = state.players[seat]?.hand || [];
  const uids = hand.filter((held) => shouldMulligan(getCard(held.cardId), hand, plan)).map((held) => held.uid);
  return { type: 'mulligan', uids };
}

function attackBias(before, who, action, after, plan) {
  const foe = before.players[foeSeat(who)];
  let bias = 0;
  if (action.targetUid === foe.leader.uid) bias += plan.face;
  const target = foe.board.find((unit) => unit.uid === action.targetUid);
  if (target && hasKeyword(target, 'block')) bias += plan.style === 'aggro' ? 1.2 : 2;
  if (target && (target.atk || 0) >= 3) bias += 1.1;
  if (after.players[foeSeat(who)].leader.hp <= 0) bias += 50;
  return bias;
}

function scoredActions(state, seat, plan) {
  const before = scoreState(state, seat, plan);
  const scored = [];
  for (const action of playActions(state, seat)) {
    const after = preview(state, seat, action);
    if (!after) continue;
    const delta = scoreState(after, seat, plan) - before + playBias(state, seat, action, after, plan);
    scored.push({ action, delta, after });
  }
  for (const action of attackActions(state, seat)) {
    const after = preview(state, seat, action);
    if (!after) continue;
    const delta = scoreState(after, seat, plan) - before + attackBias(state, seat, action, after, plan);
    scored.push({ action, delta, after });
  }
  scored.sort((a, b) => b.delta - a.delta);
  return scored;
}

function searchScore(state, seat, plan, depth, budget) {
  if (state.phase === 'over' || depth <= 0 || budget.n <= 0) return scoreState(state, seat, plan);
  if (state.phase !== 'main' || state.active !== seat) return scoreState(state, seat, plan);
  const lethal = lethalAttack(state, seat);
  if (lethal) {
    const after = preview(state, seat, lethal);
    if (after) return scoreState(after, seat, plan) + 80;
  }
  let best = scoreState(state, seat, plan);
  const ranked = scoredActions(state, seat, plan).filter((item) => item.delta > -0.8).slice(0, 7);
  for (const item of ranked) {
    budget.n -= 1;
    let score = item.delta + scoreState(state, seat, plan);
    if (item.after.phase === 'over') score = scoreState(item.after, seat, plan);
    else if (depth > 1 && item.after.phase === 'main' && item.after.active === seat) {
      score = searchScore(item.after, seat, plan, depth - 1, budget);
    } else {
      score = scoreState(item.after, seat, plan);
    }
    if (score > best) best = score;
    if (budget.n <= 0) break;
  }
  return best;
}

function bestLookahead(state, seat, plan, items, budget) {
  let best = null;
  for (const item of items) {
    budget.n -= 1;
    let score = item.delta + scoreState(state, seat, plan);
    if (item.after.phase === 'over') score = scoreState(item.after, seat, plan) + 80;
    else if (item.after.phase === 'main' && item.after.active === seat) {
      score = searchScore(item.after, seat, plan, 2, budget);
    } else {
      score = scoreState(item.after, seat, plan);
    }
    if (!best || score > best.score) best = { action: item.action, score, delta: item.delta };
    if (budget.n <= 0) break;
  }
  return best;
}

export function chooseMainAction(state, seat) {
  const plan = planFor(state, seat);
  const lethal = lethalAttack(state, seat);
  if (lethal) return lethal;

  const ranked = scoredActions(state, seat, plan);
  const budget = { n: 70 };
  let plays = ranked.filter((item) => item.action.type === 'play' && item.delta > 0.6).slice(0, 6);
  if ((plan.style === 'guard' || plan.style === 'summon-guard') && !state.players[seat].board.some((unit) => hasKeyword(unit, 'block'))) {
    const blocks = plays.filter((item) => {
      const held = state.players[seat].hand.find((card) => card.uid === item.action.uid);
      return getCard(held?.cardId)?.keywords?.some((keyword) => (keyword.id || keyword) === 'block');
    });
    if (blocks.length) plays = blocks;
  }
  const play = bestLookahead(state, seat, plan, plays, budget);
  if (play) return play.action;

  const attacks = ranked.filter((item) => item.action.type === 'attack' && item.delta > (plan.style === 'guard' ? 0.2 : -0.4)).slice(0, 8);
  const attack = bestLookahead(state, seat, plan, attacks, budget);
  if (attack) return attack.action;
  return { type: 'end_turn' };
}

function chooseLookAction(state, seat) {
  const cards = state.pending?.cards || [];
  if (!cards.length) return null;
  let takeIndex = 0;
  let best = -1;
  cards.forEach((cardId, index) => {
    const card = getCard(cardId);
    const score = (card?.cost || 0) + (card?.type === 'character' ? 2 : 0) + (card?.type === 'speech' ? 1 : 0);
    if (score > best) {
      best = score;
      takeIndex = index;
    }
  });
  const bottomOrder = cards.map((_, index) => index).filter((index) => index !== takeIndex);
  return { type: 'look_resolve', takeIndex, bottomOrder };
}

function chooseLeaderTargetAction(state, seat) {
  const pending = state.pending || {};
  if (pending.type === 'leader_pick' && pending.mode === 'optional') {
    return { type: 'leader_optional', use: true };
  }
  if (pending.type === 'leader_pick' && pending.mode === 'hand') {
    const handUid = pending.targets?.[0];
    return handUid ? { type: 'leader_hand', handUid } : { type: 'leader_optional', use: false };
  }
  if (pending.type === 'leader_pick' && pending.mode === 'grave') {
    const graveIndex = pending.targets?.[0];
    return Number.isInteger(graveIndex) ? { type: 'leader_grave', graveIndex } : { type: 'leader_optional', use: false };
  }
  const targets = pending.targets || [];
  let bestUid = targets[0] || null;
  let bestAtk = -1;
  for (const uid of targets) {
    const unit = state.players[seat].board.find((item) => item.uid === uid)
      || state.players[1 - seat].board.find((item) => item.uid === uid);
    if (!unit) continue;
    const atk = computedAtk(state, seat, unit, 'unit');
    if (atk > bestAtk) {
      bestAtk = atk;
      bestUid = uid;
    }
  }
  if (!bestUid) return null;
  return { type: 'leader_target', targetUid: bestUid };
}

export function nextAiAction(state, seat, rng = Math.random) {
  void rng;
  if (state.phase === 'over') return null;
  if (state.phase === 'mulligan' && !state.players[seat]?.mulliganDone) {
    return chooseMulliganAction(state, seat);
  }
  if (state.phase === 'mulligan' && state.players[seat]?.mulliganDone && !state.players[seat]?.mulliganReady) {
    return { type: 'mulligan_confirm' };
  }
  if (state.phase === 'confirm' && state.pending?.responder === seat) {
    return chooseConfirmAction(state, seat);
  }
  if (state.phase === 'look' && state.pending?.seat === seat) {
    return chooseLookAction(state, seat);
  }
  if (state.phase === 'leader_choice' && state.pending?.seat === seat) {
    return chooseLeaderTargetAction(state, seat);
  }
  if (state.phase === 'main' && state.active === seat) {
    return chooseMainAction(state, seat);
  }
  return null;
}
