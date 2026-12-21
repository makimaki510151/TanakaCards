/** 対戦ルール。ホスト権威で動かし、UI と CPU から同じ操作を受け付ける。 */

import { getCard } from './cards.js';

export const LEADER_HP_DEFAULT = 30;
export const MAX_COST = 10;
export const MAX_BOARD = 5;
export const MAX_HAND = 10;
export const OPENING_FIRST = 3;
export const OPENING_SECOND = 4;

let uidSeq = 1;

export function resetUid(n = 1) {
  uidSeq = n;
}

function nextUid() {
  uidSeq += 1;
  return `u${uidSeq}`;
}

function clone(value) {
  return structuredClone(value);
}

function log(state, text) {
  state.log.unshift({ t: Date.now(), text });
  if (state.log.length > 80) state.log.length = 80;
}

function opponentOf(seat) {
  return seat === 0 ? 1 : 0;
}

function shuffle(list, rng) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function makePlayer(name, deck, isCPU = false) {
  const leaderCard = getCard(deck.leaderId);
  return {
    name,
    isCPU,
    leaderId: deck.leaderId,
    leader: {
      uid: nextUid(),
      cardId: deck.leaderId,
      atk: leaderCard.atk,
      hp: leaderCard.leaderHp || LEADER_HP_DEFAULT,
      maxHp: leaderCard.leaderHp || LEADER_HP_DEFAULT,
      bonusAtk: 0,
      bonusHp: 0,
      equip: null,
      attacked: false,
      firstBlock: false,
    },
    board: [],
    hand: [],
    deck: deck.cards.slice(),
    grave: [],
    maxCost: 0,
    cost: 0,
    fatigue: 0,
  };
}

function drawCards(state, seat, n) {
  const p = state.players[seat];
  for (let i = 0; i < n; i++) {
    if (!p.deck.length) {
      p.fatigue += 1;
      p.leader.hp -= p.fatigue;
      log(state, `${p.name}は山札切れで${p.fatigue}ダメージ`);
      continue;
    }
    const cardId = p.deck.shift();
    if (p.hand.length >= MAX_HAND) {
      p.grave.push(cardId);
      log(state, `${p.name}の手札がいっぱいで${getCard(cardId).name}を捨てた`);
      continue;
    }
    p.hand.push({ uid: nextUid(), cardId });
  }
}

function findUnit(state, uid) {
  for (let seat = 0; seat < 2; seat++) {
    const p = state.players[seat];
    if (p.leader.uid === uid) return { seat, kind: 'leader', unit: p.leader, index: -1 };
    const index = p.board.findIndex((u) => u.uid === uid);
    if (index >= 0) return { seat, kind: 'unit', unit: p.board[index], index };
  }
  return null;
}

function fieldCard(state) {
  return state.field ? getCard(state.field.cardId) : null;
}

function equipCard(unit) {
  return unit?.equip ? getCard(unit.equip.cardId) : null;
}

function hasKeyword(card, key) {
  return !!card?.keywords?.includes(key);
}

function auraAtkBonus(state, seat, unitUid) {
  let bonus = 0;
  const p = state.players[seat];
  const sources = [p.leader, ...p.board];
  for (const src of sources) {
    if (src.uid === unitUid) continue;
    const card = getCard(src.cardId);
    for (const ef of card.effects || []) {
      if (ef.op === 'aura_ally_atk') bonus += ef.value || 0;
    }
  }
  return bonus;
}

export function computedAtk(state, seat, unit, kind) {
  const card = getCard(unit.cardId);
  const eq = equipCard(unit);
  let atk = (card?.atk || 0) + (unit.bonusAtk || 0);
  if (eq) {
    if (kind === 'leader' && eq.leaderAtk) atk += eq.leaderAtk;
    else atk += eq.atk || 0;
  }
  if (kind === 'unit') {
    atk += fieldCard(state)?.unitAtk || 0;
    atk += auraAtkBonus(state, seat, unit.uid);
  }
  return Math.max(0, atk);
}

export function computedMaxHp(state, unit, kind) {
  const card = getCard(unit.cardId);
  const eq = equipCard(unit);
  let hp = kind === 'leader'
    ? (card?.leaderHp || LEADER_HP_DEFAULT)
    : (card?.hp || 0);
  hp += unit.bonusHp || 0;
  if (eq) hp += eq.hp || 0;
  if (kind === 'unit') hp += fieldCard(state)?.unitHp || 0;
  return Math.max(1, hp);
}

function syncHpCaps(state) {
  for (let seat = 0; seat < 2; seat++) {
    const p = state.players[seat];
    const leaderMax = computedMaxHp(state, p.leader, 'leader');
    if (p.leader.maxHp !== leaderMax) {
      const delta = leaderMax - p.leader.maxHp;
      p.leader.maxHp = leaderMax;
      p.leader.hp += delta;
    }
    p.leader.atk = computedAtk(state, seat, p.leader, 'leader');
    for (const unit of p.board) {
      const maxHp = computedMaxHp(state, unit, 'unit');
      if (unit.maxHp !== maxHp) {
        const delta = maxHp - unit.maxHp;
        unit.maxHp = maxHp;
        unit.hp += delta;
      }
      unit.atk = computedAtk(state, seat, unit, 'unit');
    }
  }
}

function unitHasGuard(unit) {
  return hasKeyword(getCard(unit.cardId), 'guard');
}

function canAttackNow(state, seat, unit, kind) {
  if (computedAtk(state, seat, unit, kind) <= 0) return false;
  if (unit.attacked) return false;
  if (kind === 'leader') return true;
  if (unit.sick) {
    const card = getCard(unit.cardId);
    const eq = equipCard(unit);
    if (hasKeyword(card, 'charge') || hasKeyword(eq, 'charge')) return true;
    return false;
  }
  return true;
}

function dealDamage(state, targetInfo, amount) {
  if (amount <= 0) return;
  const { unit } = targetInfo;
  if (unit.firstBlock) {
    unit.firstBlock = false;
    log(state, `${getCard(unit.cardId).name}は傘でダメージを防いだ`);
    return;
  }
  unit.hp -= amount;
}

function destroyDead(state) {
  for (let seat = 0; seat < 2; seat++) {
    const p = state.players[seat];
    const remain = [];
    for (const unit of p.board) {
      if (unit.hp > 0) {
        remain.push(unit);
        continue;
      }
      const card = getCard(unit.cardId);
      log(state, `${card.name}が退場した`);
      p.grave.push(unit.cardId);
      if (unit.equip) p.grave.push(unit.equip.cardId);
      for (const ef of card.effects || []) {
        if (ef.trigger !== 'death') continue;
        if (ef.op === 'draw') drawCards(state, seat, ef.value || 1);
        if (ef.op === 'damage_enemy_leader') {
          dealDamage(state, { unit: state.players[opponentOf(seat)].leader }, ef.value || 0);
        }
      }
    }
    p.board = remain;
  }
}

function checkWinner(state) {
  const a = state.players[0].leader.hp;
  const b = state.players[1].leader.hp;
  if (a <= 0 && b <= 0) {
    state.phase = 'over';
    state.winner = state.active;
    log(state, '両者のリーダーが倒れた');
    return;
  }
  if (a <= 0) {
    state.phase = 'over';
    state.winner = 1;
    log(state, `${state.players[1].name}の勝ち`);
  } else if (b <= 0) {
    state.phase = 'over';
    state.winner = 0;
    log(state, `${state.players[0].name}の勝ち`);
  }
}

function afterChange(state) {
  syncHpCaps(state);
  destroyDead(state);
  syncHpCaps(state);
  checkWinner(state);
}

function startTurn(state, seat) {
  const p = state.players[seat];
  state.active = seat;
  state.phase = 'main';
  state.pending = null;
  state.turn += 1;
  p.maxCost = Math.min(MAX_COST, p.maxCost + 1);
  p.cost = p.maxCost;
  p.leader.attacked = false;
  for (const unit of p.board) {
    unit.sick = false;
    unit.attacked = false;
  }
  log(state, `${p.name}のターン（コスト${p.maxCost}）`);
  const field = fieldCard(state);
  for (const ef of field?.effects || []) {
    if (ef.trigger === 'start_turn' && ef.op === 'heal_active_leader') {
      p.leader.hp = Math.min(p.leader.maxHp, p.leader.hp + (ef.value || 0));
    }
  }
  drawCards(state, seat, 1);
  afterChange(state);
}

function legalTargets(state, seat, card) {
  const me = state.players[seat];
  const foe = state.players[opponentOf(seat)];
  const need = card.needsTarget;
  if (!need) return [];
  if (need === 'ally') return [me.leader.uid, ...me.board.map((u) => u.uid)];
  if (need === 'ally_unit') return me.board.map((u) => u.uid);
  if (need === 'enemy_unit') return foe.board.map((u) => u.uid);
  if (need === 'any_unit') return [...me.board, ...foe.board].map((u) => u.uid);
  if (need === 'damaged_unit') {
    return [...me.board, ...foe.board].filter((u) => u.hp < u.maxHp).map((u) => u.uid);
  }
  return [];
}

function applyOps(state, seat, card, targetUid) {
  const foeSeat = opponentOf(seat);
  for (const ef of card.effects || []) {
    if (ef.trigger && ef.trigger !== 'on_play' && card.type === 'character') continue;
    if (ef.op === 'draw') drawCards(state, seat, ef.value || 1);
    if (ef.op === 'damage_enemy_leader') {
      dealDamage(state, { unit: state.players[foeSeat].leader }, ef.value || 0);
    }
    if (ef.op === 'heal_leader') {
      const leader = state.players[seat].leader;
      leader.hp = Math.min(leader.maxHp, leader.hp + (ef.value || 0));
    }
    if (ef.op === 'heal_ally_units') {
      for (const unit of state.players[seat].board) {
        unit.hp = Math.min(unit.maxHp, unit.hp + (ef.value || 0));
      }
    }
    if (ef.op === 'damage_enemy_units') {
      for (const unit of state.players[foeSeat].board) {
        dealDamage(state, { unit }, ef.value || 0);
      }
    }
    if (ef.op === 'gain_cost') {
      const p = state.players[seat];
      p.cost = Math.min(p.maxCost, p.cost + (ef.value || 0));
    }
    if (ef.op === 'buff_target' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit') {
        info.unit.bonusAtk += ef.atk || 0;
        info.unit.bonusHp += ef.hp || 0;
      }
    }
    if (ef.op === 'damage_target' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info) dealDamage(state, info, ef.value || 0);
    }
    if (ef.op === 'destroy_target' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit') info.unit.hp = 0;
    }
    if (ef.op === 'bounce_target' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit') {
        const owner = state.players[info.seat];
        owner.board.splice(info.index, 1);
        if (info.unit.equip) owner.grave.push(info.unit.equip.cardId);
        if (owner.hand.length < MAX_HAND) {
          owner.hand.push({ uid: nextUid(), cardId: info.unit.cardId });
        } else {
          owner.grave.push(info.unit.cardId);
        }
      }
    }
  }
}

function resolveSpeech(state, seat, card, targetUid) {
  log(state, `${state.players[seat].name}が「${card.name}」`);
  applyOps(state, seat, card, targetUid);
  afterChange(state);
}

function openCounterWindow(state, seat, speech) {
  const defender = opponentOf(seat);
  const foe = state.players[defender];
  const canCounter = foe.hand.some((h) => {
    const c = getCard(h.cardId);
    return c?.type === 'speech' && c.timing === 'counter' && foe.cost >= c.cost;
  });
  if (!canCounter) {
    resolveSpeech(state, seat, getCard(speech.cardId), speech.targetUid);
    return;
  }
  state.phase = 'counter';
  state.pending = {
    type: 'counter',
    actor: seat,
    defender,
    speech,
  };
  log(state, `${foe.name}はカウンターできる`);
}

function playFromHand(state, seat, uid, targetUid) {
  const p = state.players[seat];
  const index = p.hand.findIndex((h) => h.uid === uid);
  if (index < 0) return { ok: false, error: 'そのカードは手札にありません' };
  const held = p.hand[index];
  const card = getCard(held.cardId);
  if (!card) return { ok: false, error: '不明なカードです' };

  if (state.phase === 'counter') {
    if (state.pending?.defender !== seat) return { ok: false, error: '今はカウンター側の操作です' };
    if (card.type !== 'speech' || card.timing !== 'counter') {
      return { ok: false, error: 'カウンターの発言だけ使えます' };
    }
    if (p.cost < card.cost) return { ok: false, error: 'コストが足りません' };
    p.cost -= card.cost;
    p.hand.splice(index, 1);
    p.grave.push(card.id);
    log(state, `${p.name}が「${card.name}」で返した`);
    const original = state.pending.speech;
    const actor = state.pending.actor;
    state.pending = null;
    state.phase = 'main';
    for (const ef of card.effects || []) {
      if (ef.op === 'counter_cancel_draw') drawCards(state, seat, 1);
      if (ef.op === 'counter_cancel_damage') {
        dealDamage(state, { unit: state.players[actor].leader }, ef.value || 0);
      }
      if (ef.op === 'counter_cancel_heal') {
        p.leader.hp = Math.min(p.leader.maxHp, p.leader.hp + (ef.value || 0));
      }
    }
    const origCard = getCard(original.cardId);
    log(state, `「${origCard.name}」は無効になった`);
    afterChange(state);
    return { ok: true };
  }

  if (state.phase !== 'main' || state.active !== seat) {
    return { ok: false, error: 'あなたのメインフェイズではありません' };
  }
  if (card.type === 'speech' && card.timing === 'counter') {
    return { ok: false, error: 'この発言は相手の発言に合わせて使います' };
  }
  if (p.cost < card.cost) return { ok: false, error: 'コストが足りません' };

  if (card.needsTarget) {
    const targets = legalTargets(state, seat, card);
    if (card.type === 'character' && card.needsTarget === 'ally_unit' && !targets.length) {
      // 対象がいなくても人物自体は出せる
    } else if (card.type === 'character' && card.needsTarget === 'enemy_unit' && !targets.length) {
      // 同上
    } else if (!targets.length) {
      return { ok: false, error: '対象がいません' };
    } else if (!targetUid) {
      return { ok: false, error: 'need_target', targets };
    } else if (!targets.includes(targetUid)) {
      return { ok: false, error: 'その対象は選べません' };
    }
  }

  if (card.type === 'character' && p.board.length >= MAX_BOARD) {
    return { ok: false, error: '人物エリアがいっぱいです' };
  }

  p.cost -= card.cost;
  p.hand.splice(index, 1);

  if (card.type === 'character') {
    const unit = {
      uid: nextUid(),
      cardId: card.id,
      atk: card.atk,
      hp: card.hp,
      maxHp: card.hp,
      bonusAtk: 0,
      bonusHp: 0,
      equip: null,
      sick: !hasKeyword(card, 'charge'),
      attacked: false,
      firstBlock: false,
    };
    p.board.push(unit);
    log(state, `${p.name}が${card.name}を出した`);
    syncHpCaps(state);
    applyOps(state, seat, card, targetUid);
    afterChange(state);
    return { ok: true };
  }

  if (card.type === 'equipment') {
    const info = findUnit(state, targetUid);
    if (!info || info.seat !== seat) return { ok: false, error: '装備先が不正です' };
    if (info.unit.equip) {
      p.grave.push(info.unit.equip.cardId);
    }
    info.unit.equip = { uid: nextUid(), cardId: card.id };
    if (hasKeyword(card, 'first_block')) info.unit.firstBlock = true;
    if (hasKeyword(card, 'charge') && info.kind === 'unit') info.unit.sick = false;
    log(state, `${getCard(info.unit.cardId).name}に${card.name}を装備した`);
    afterChange(state);
    return { ok: true };
  }

  if (card.type === 'field') {
    if (state.field) {
      log(state, `${getCard(state.field.cardId).name}が上書きされた`);
    }
    state.field = { cardId: card.id, owner: seat };
    log(state, `${p.name}がフィールド「${card.name}」を出した`);
    afterChange(state);
    return { ok: true };
  }

  if (card.type === 'speech') {
    p.grave.push(card.id);
    openCounterWindow(state, seat, { uid: held.uid, cardId: card.id, targetUid: targetUid || null });
    return { ok: true };
  }

  return { ok: false, error: '使えないカードです' };
}

function attack(state, seat, attackerUid, targetUid) {
  if (state.phase !== 'main' || state.active !== seat) {
    return { ok: false, error: '今は攻撃できません' };
  }
  const attacker = findUnit(state, attackerUid);
  const target = findUnit(state, targetUid);
  if (!attacker || attacker.seat !== seat) return { ok: false, error: '攻撃側が不正です' };
  if (!target || target.seat === seat) return { ok: false, error: '攻撃対象が不正です' };
  if (!canAttackNow(state, seat, attacker.unit, attacker.kind)) {
    return { ok: false, error: 'この人物はまだ攻撃できません' };
  }
  const foe = state.players[target.seat];
  const guards = foe.board.filter(unitHasGuard);
  if (guards.length && !(target.kind === 'unit' && unitHasGuard(target.unit))) {
    return { ok: false, error: '先に攻撃しなければならない人物がいます' };
  }
  const atkA = computedAtk(state, attacker.seat, attacker.unit, attacker.kind);
  const atkB = computedAtk(state, target.seat, target.unit, target.kind);
  attacker.unit.attacked = true;
  log(state, `${getCard(attacker.unit.cardId).name}が${getCard(target.unit.cardId).name}を攻撃`);
  dealDamage(state, target, atkA);
  dealDamage(state, attacker, atkB);
  afterChange(state);
  return { ok: true };
}

function endTurn(state, seat) {
  if (state.phase === 'counter') return { ok: false, error: 'カウンターの処理中です' };
  if (state.phase !== 'main' || state.active !== seat) {
    return { ok: false, error: 'ターンを終了できません' };
  }
  const p = state.players[seat];
  const sources = [...p.board];
  for (const unit of sources) {
    const card = getCard(unit.cardId);
    for (const ef of card.effects || []) {
      if (ef.trigger !== 'end_turn') continue;
      if (ef.op === 'heal_self') unit.hp = Math.min(unit.maxHp, unit.hp + (ef.value || 0));
      if (ef.op === 'heal_leader') p.leader.hp = Math.min(p.leader.maxHp, p.leader.hp + (ef.value || 0));
    }
  }
  const field = fieldCard(state);
  for (const ef of field?.effects || []) {
    if (ef.trigger !== 'end_turn') continue;
    if (ef.op === 'heal_active_leader') {
      p.leader.hp = Math.min(p.leader.maxHp, p.leader.hp + (ef.value || 0));
    }
    if (ef.op === 'damage_all_units') {
      for (const pl of state.players) {
        for (const unit of pl.board) dealDamage(state, { unit }, ef.value || 0);
      }
    }
  }
  afterChange(state);
  if (state.phase === 'over') return { ok: true };
  startTurn(state, opponentOf(seat));
  return { ok: true };
}

export function createMatch({
  players,
  rng = Math.random,
  firstSeat = 0,
} = {}) {
  resetUid(1);
  const state = {
    turn: 0,
    active: firstSeat,
    phase: 'main',
    winner: null,
    field: null,
    pending: null,
    log: [],
    players: players.map((pl) => makePlayer(pl.name, pl.deck, !!pl.isCPU)),
  };
  for (let seat = 0; seat < 2; seat++) {
    state.players[seat].deck = shuffle(state.players[seat].deck, rng);
  }
  const second = opponentOf(firstSeat);
  drawCards(state, firstSeat, OPENING_FIRST);
  drawCards(state, second, OPENING_SECOND);
  log(state, '試合開始');
  startTurn(state, firstSeat);
  return state;
}

export function applyAction(state, seat, action) {
  if (!state || state.phase === 'over') return { ok: false, error: '試合は終了しています', state };
  const next = clone(state);
  let result = { ok: false, error: '不明な操作です' };
  if (action?.type === 'play') result = playFromHand(next, seat, action.uid, action.targetUid || null);
  else if (action?.type === 'attack') result = attack(next, seat, action.attackerUid, action.targetUid);
  else if (action?.type === 'end_turn') result = endTurn(next, seat);
  else if (action?.type === 'pass_counter') {
    if (next.phase !== 'counter' || next.pending?.defender !== seat) {
      result = { ok: false, error: '見送れません' };
    } else {
      const speech = next.pending.speech;
      const actor = next.pending.actor;
      next.pending = null;
      next.phase = 'main';
      resolveSpeech(next, actor, getCard(speech.cardId), speech.targetUid);
      result = { ok: true };
    }
  } else if (action?.type === 'concede') {
    next.phase = 'over';
    next.winner = opponentOf(seat);
    log(next, `${next.players[seat].name}が投了した`);
    result = { ok: true };
  }
  if (!result.ok) return { ...result, state };
  return { ok: true, state: next };
}

export function viewForSeat(state, seat) {
  const view = clone(state);
  for (let i = 0; i < 2; i++) {
    view.players[i].deckCount = state.players[i].deck.length;
    view.players[i].deck = [];
    if (i !== seat) {
      view.players[i].handCount = state.players[i].hand.length;
      view.players[i].hand = state.players[i].hand.map(() => ({ hidden: true }));
    } else {
      view.players[i].handCount = state.players[i].hand.length;
    }
  }
  return view;
}

export function serializeState(state) {
  return clone(state);
}

export function restoreState(data) {
  return clone(data);
}

export function listLegalTargets(state, seat, cardId) {
  const card = getCard(cardId);
  if (!card) return [];
  return legalTargets(state, seat, card);
}

export function canUnitAttack(state, seat, uid) {
  const info = findUnit(state, uid);
  if (!info || info.seat !== seat) return false;
  return canAttackNow(state, seat, info.unit, info.kind);
}

export function attackBlockReason(state, seat, uid) {
  const info = findUnit(state, uid);
  if (!info || info.seat !== seat) return '攻撃できません';
  if (info.kind === 'unit' && info.unit.sick && !canAttackNow(state, seat, info.unit, info.kind)) {
    return '出したターンは攻撃できません';
  }
  if (info.unit.attacked) return 'このターンはすでに攻撃しています';
  if (computedAtk(state, seat, info.unit, info.kind) <= 0) return '攻撃力がありません';
  return '今は攻撃できません';
}

export function legalAttackTargets(state, seat, attackerUid) {
  const attacker = findUnit(state, attackerUid);
  if (!attacker || attacker.seat !== seat) return [];
  const foe = state.players[opponentOf(seat)];
  const guards = foe.board.filter(unitHasGuard);
  if (guards.length) return guards.map((u) => u.uid);
  return [foe.leader.uid, ...foe.board.map((u) => u.uid)];
}

export function publicUnit(state, seat, unit, kind) {
  return {
    ...unit,
    atk: computedAtk(state, seat, unit, kind),
    maxHp: computedMaxHp(state, unit, kind),
    name: getCard(unit.cardId)?.name,
  };
}
