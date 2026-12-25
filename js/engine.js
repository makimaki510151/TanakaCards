/** 対戦ルール。ホスト権威で動かし、UI と CPU から同じ操作を受け付ける。 */

import {
  cardKeywordValue,
  cardLogRef,
  getCard,
  hasCardKeyword,
  cardUsesClamor,
  cardUsesScrap,
  isHecklerCard,
  isHelperCard,
  nameHasMark,
} from './cards.js';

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

function log(state, text, cards = [], seat = null) {
  const refs = cards.map((item) => {
    const cardId = typeof item === 'string' ? item : item?.cardId;
    const ref = cardLogRef(cardId);
    if (!ref) return null;
    const cardSeat = typeof item === 'object' && (item.seat === 0 || item.seat === 1) ? item.seat : seat;
    if (cardSeat === 0 || cardSeat === 1) ref.seat = cardSeat;
    return ref;
  }).filter(Boolean);
  const entry = { t: Date.now(), text, cards: refs };
  if (seat === 0 || seat === 1) entry.seat = seat;
  state.log.unshift(entry);
  if (state.log.length > 80) state.log.length = 80;
}

function seatOfUnit(state, unit) {
  for (let seat = 0; seat < 2; seat++) {
    const player = state.players[seat];
    if (player.leader.uid === unit.uid || player.board.some((item) => item.uid === unit.uid)) return seat;
  }
  return null;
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

function blankCombat() {
  return {
    bonusAtk: 0,
    bonusHp: 0,
    tempBuffs: [],
    equip: null,
    attacksUsed: 0,
    firstBlock: false,
    stealthBroken: false,
  };
}

function makePlayer(name, deck, isCPU = false) {
  const leaderCard = getCard(deck.leaderId);
  return {
    name,
    isCPU,
    deckId: deck.id || null,
    leaderId: deck.leaderId,
    leader: {
      uid: nextUid(),
      cardId: deck.leaderId,
      atk: leaderCard.leaderAtk ?? leaderCard.atk,
      hp: leaderCard.leaderHp || LEADER_HP_DEFAULT,
      maxHp: leaderCard.leaderHp || LEADER_HP_DEFAULT,
      ...blankCombat(),
    },
    board: [],
    hand: [],
    deck: deck.cards.slice(),
    grave: [],
    maxCost: 0,
    cost: 0,
    fatigue: 0,
    playedUnits: 0,
    mulliganDone: false,
    mulliganReady: false,
    clamor: 0,
    clamorDeck: deckUsesClamor(deck),
    clamorSeen: false,
    scrap: 0,
    scrapDeck: deckUsesScrap(deck),
    scrapSeen: false,
    watchCarry: 0,
    speechesThisTurn: 0,
    speechListenUsed: false,
    speechPingUsed: false,
    hecklerSpeechUsed: false,
    allyDeathAtk: 0,
    firstSpeechUsed: false,
    nextSpeechCut: 0,
    nextSpeechHalfCut: 0,
    handSpeechCuts: {},
  };
}

function deckUsesClamor(deck) {
  if (cardUsesClamor(deck?.leaderId)) return true;
  return (deck?.cards || []).some((id) => cardUsesClamor(id));
}

function noteClamorCard(state, seat, cardId) {
  if (!cardUsesClamor(cardId)) return;
  const viewer = opponentOf(seat);
  if (state.players[viewer]) state.players[viewer].clamorSeen = true;
}

function clamorOf(state, seat) {
  return state.players[seat]?.clamor || 0;
}

function deckUsesScrap(deck) {
  if (cardUsesScrap(deck?.leaderId)) return true;
  return (deck?.cards || []).some((id) => cardUsesScrap(id));
}

function noteScrapCard(state, seat, cardId) {
  if (!cardUsesScrap(cardId)) return;
  const viewer = opponentOf(seat);
  if (state.players[viewer]) state.players[viewer].scrapSeen = true;
}

function scrapOf(state, seat) {
  return state.players[seat]?.scrap || 0;
}

function gainScrap(state, seat, amount = 1) {
  if (!state.players[seat] || amount <= 0) return;
  state.players[seat].scrap = scrapOf(state, seat) + amount;
}

function spendScrap(state, seat, amount) {
  if (scrapOf(state, seat) < amount) return false;
  state.players[seat].scrap = scrapOf(state, seat) - amount;
  fireScrapSpend(state, seat);
  return true;
}

function fireScrapSpend(state, seat) {
  const p = state.players[seat];
  for (const unit of p.board) {
    for (const ef of getCard(unit.cardId)?.effects || []) {
      if (ef.trigger !== 'spend_scrap') continue;
      if (ef.limit && (unit.scrapSpendUsed || 0) >= ef.limit) continue;
      unit.scrapSpendUsed = (unit.scrapSpendUsed || 0) + 1;
      if (ef.op === 'damage_enemy_leader') {
        dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
      }
    }
  }
  for (const ef of leaderKit(state, seat)) {
    if (ef.trigger !== 'spend_scrap') continue;
    if (ef.limit && (p.leader.scrapSpendUsed || 0) >= ef.limit) continue;
    p.leader.scrapSpendUsed = (p.leader.scrapSpendUsed || 0) + 1;
    if (ef.op === 'damage_enemy_leader') {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
    }
  }
  const field = fieldCard(state);
  for (const ef of field?.effects || []) {
    if (ef.trigger !== 'spend_scrap' || ef.op !== 'buff_ally_atk') continue;
    if (state.field?.owner !== seat) continue;
    if (p.scrapBuffUsed) continue;
    p.scrapBuffUsed = true;
    for (const unit of allyCharacters(p)) addBuff(unit, { atk: ef.value || 1, hp: 0, duration: 'turn' });
  }
}

function speechBonus(state, seat) {
  let bonus = 0;
  for (const unit of state.players[seat].board) {
    for (const ef of getCard(unit.cardId)?.effects || []) {
      if (ef.op !== 'speech_power') continue;
      bonus += ef.value || 1;
      if (clamorOf(state, seat) >= (ef.need || 5)) bonus += ef.value || 1;
    }
  }
  return bonus;
}

export function effectiveCost(state, seat, card, heldUid = null) {
  if (!card) return 0;
  let cost = card.cost || 0;
  const player = state?.players?.[seat];
  if (!player) return cost;
  if (card.costIfClamor && clamorOf(state, seat) >= card.costIfClamor.need) {
    cost = card.costIfClamor.cost;
  }
  if (card.type === 'equipment') {
    const field = fieldCard(state);
    if ((field?.effects || []).some((ef) => ef.op === 'equip_cost_cut')) cost -= 1;
    if (heldUid && player.handEquipCuts?.[heldUid]) cost -= player.handEquipCuts[heldUid];
    return Math.max(card.cost > 0 ? 1 : 0, cost);
  }
  if (card.type === 'field') {
    const cut = player.board.some((unit) => (getCard(unit.cardId)?.effects || []).some((ef) => ef.op === 'field_cost_cut'))
      || leaderKit(state, seat).some((ef) => ef.op === 'field_cost_cut');
    if (cut) cost -= 1;
    if (heldUid && player.handFieldCuts?.[heldUid]) cost -= player.handFieldCuts[heldUid];
    return Math.max(0, cost);
  }
  if (card.type !== 'speech') return Math.max(0, cost);
  if (clamorOf(state, seat) >= 2) {
    const cut = player.board.some((unit) => (getCard(unit.cardId)?.effects || []).some((ef) => ef.op === 'speech_cost_if_clamor'));
    if (cut) cost -= 1;
  }
  const field = fieldCard(state);
  if ((field?.effects || []).some((ef) => ef.op === 'speech_cost_cut')) cost -= 1;
  if (
    state.active === seat
    && !player.firstSpeechUsed
    && (field?.effects || []).some((ef) => ef.op === 'first_speech_cut')
  ) {
    cost -= 1;
  }
  cost -= player.nextSpeechCut || 0;
  cost -= player.nextSpeechHalfCut || 0;
  if (heldUid && player.handSpeechCuts?.[heldUid]) cost -= player.handSpeechCuts[heldUid];
  return Math.max(0, cost);
}

function consumeSpeechCostMods(state, seat, heldUid) {
  const player = state.players[seat];
  player.nextSpeechCut = 0;
  player.nextSpeechHalfCut = 0;
  player.firstSpeechUsed = true;
  if (heldUid && player.handSpeechCuts) delete player.handSpeechCuts[heldUid];
}

function leaderKit(state, seat) {
  return getCard(state.players[seat].leaderId)?.leaderEffects || [];
}

function allyCharacters(player) {
  return player?.board || [];
}

function healUnit(unit, amount) {
  if (!unit || amount <= 0) return;
  unit.hp = Math.min(unit.maxHp, unit.hp + amount);
}

function takeLookedCard(state, seat, cardId) {
  const p = state.players[seat];
  if (p.hand.length >= MAX_HAND) {
    addToGrave(p, cardId);
    noteClamorCard(state, seat, cardId);
    noteScrapCard(state, seat, cardId);
    log(state, `${p.name}の手札がいっぱいで${getCard(cardId).name}を捨てた`, [cardId], seat);
    return;
  }
  p.hand.push({ uid: nextUid(), cardId });
  log(state, `${p.name}は見たカードから「${getCard(cardId).name}」を手札に加えた`, [cardId], seat);
}

function beginLook(state, seat, count) {
  const p = state.players[seat];
  const cards = [];
  while (cards.length < count && p.deck.length) cards.push(p.deck.shift());
  if (!cards.length) return;
  if (cards.length === 1) {
    takeLookedCard(state, seat, cards[0]);
    return;
  }
  state.phase = 'look';
  state.pending = { type: 'look', seat, cards };
  log(state, `${p.name}は山札の上から${cards.length}枚を見た`, [], seat);
}

function resolveLook(state, seat, takeIndex, bottomOrder) {
  if (state.phase !== 'look' || state.pending?.type !== 'look' || state.pending.seat !== seat) {
    return { ok: false, error: '今は山札を確認できません' };
  }
  const cards = state.pending.cards || [];
  if (!Number.isInteger(takeIndex) || takeIndex < 0 || takeIndex >= cards.length) {
    return { ok: false, error: '手札に加えるカードを選んでください' };
  }
  const remain = cards.map((_, index) => index).filter((index) => index !== takeIndex);
  const order = Array.isArray(bottomOrder) && bottomOrder.length ? bottomOrder : remain;
  if (order.length !== remain.length || new Set(order).size !== remain.length || order.some((index) => !remain.includes(index))) {
    return { ok: false, error: '山札の下に戻す順番が不正です' };
  }
  takeLookedCard(state, seat, cards[takeIndex]);
  const p = state.players[seat];
  for (const index of order) p.deck.push(cards[index]);
  if (order.length) log(state, `${p.name}は残りのカードを山札の下に戻した`, [], seat);
  state.pending = null;
  state.phase = 'main';
  return { ok: true };
}

function livingAllyBuffTargets(state, pending) {
  const board = state.players[pending.seat]?.board || [];
  return (pending.targets || []).filter((uid) => board.some((unit) => unit.uid === uid && unit.hp > 0));
}

function applyAllyBuff(state, pending, targetUid) {
  const unit = state.players[pending.seat].board.find((item) => item.uid === targetUid);
  if (!unit) return;
  addBuff(unit, { atk: pending.value || 1, hp: 0, duration: 'turn' });
  log(
    state,
    `${getCard(unit.cardId).name}の攻撃力をターン終了時まで+${pending.value || 1}した`,
    [unit.cardId],
    pending.seat,
  );
}

function openStoredConfirm(state, pending) {
  if (state.phase === 'over' || !pending?.resumeConfirm) return;
  openConfirm(state, pending.seat, pending.resumeConfirm);
}

function settleAllyBuff(state, seat, resumeConfirm) {
  const pending = state.allyBuff;
  state.allyBuff = null;
  if (!pending || pending.seat !== seat || state.phase === 'over') {
    if (resumeConfirm && state.phase !== 'over') openConfirm(state, seat, resumeConfirm);
    return;
  }
  const targets = livingAllyBuffTargets(state, pending);
  if (targets.length === 1) {
    applyAllyBuff(state, pending, targets[0]);
    syncHpCaps(state);
    if (resumeConfirm && state.phase !== 'over') openConfirm(state, seat, resumeConfirm);
    return;
  }
  if (targets.length > 1) {
    state.phase = 'leader_choice';
    state.pending = {
      type: 'ally_buff',
      seat,
      targets,
      value: pending.value || 1,
      resumeConfirm,
    };
    return;
  }
  if (resumeConfirm && state.phase !== 'over') openConfirm(state, seat, resumeConfirm);
}

function resolveLeaderTarget(state, seat, targetUid) {
  if (state.phase !== 'leader_choice' || state.pending?.seat !== seat) {
    return { ok: false, error: '今は対象を選べません' };
  }
  if (state.pending.type === 'leader_pick') {
    return resolveLeaderPick(state, seat, { targetUid });
  }
  if (state.pending.type !== 'ally_buff') {
    return { ok: false, error: '今は対象を選べません' };
  }
  const pending = state.pending;
  if (!pending.targets.includes(targetUid) || !livingAllyBuffTargets(state, pending).includes(targetUid)) {
    return { ok: false, error: 'その対象は選べません' };
  }
  applyAllyBuff(state, pending, targetUid);
  const resume = pending.resumeConfirm;
  state.pending = null;
  state.phase = 'main';
  syncHpCaps(state);
  openStoredConfirm(state, { seat, resumeConfirm: resume });
  return { ok: true };
}

function leaderUsed(player, key) {
  return Boolean(player?.leaderOnce?.[key]);
}

function markLeaderUsed(player, key) {
  player.leaderOnce = player.leaderOnce || {};
  player.leaderOnce[key] = true;
}

function openLeaderPick(state, pending) {
  state.phase = 'leader_choice';
  state.pending = { type: 'leader_pick', ...pending };
}

function livingBoardTargets(state, seat, uids) {
  const board = state.players[seat]?.board || [];
  return (uids || []).filter((uid) => board.some((unit) => unit.uid === uid && unit.hp > 0));
}

function foeBoardTargets(state, seat) {
  return allyCharacters(state.players[opponentOf(seat)]).filter((unit) => unit.hp > 0).map((unit) => unit.uid);
}

function applyLeaderPick(state, pending, choice) {
  const seat = pending.seat;
  const p = state.players[seat];
  if (pending.op === 'heal_lowest_block') {
    const unit = p.board.find((item) => item.uid === choice.targetUid);
    if (unit) healUnit(unit, pending.value || 2);
  }
  if (pending.op === 'buff_helper_atk') {
    const unit = p.board.find((item) => item.uid === choice.targetUid);
    if (unit) addBuff(unit, { atk: pending.value || 2, hp: 0, duration: 'turn' });
  }
  if (pending.op === 'cut_hand_speech' && choice.handUid) {
    const held = p.hand.find((item) => item.uid === choice.handUid);
    if (held && getCard(held.cardId)?.type === 'speech') {
      p.handSpeechCuts = p.handSpeechCuts || {};
      p.handSpeechCuts[held.uid] = (p.handSpeechCuts[held.uid] || 0) + (pending.value || 1);
    }
  }
  if (pending.op === 'optional_lethal_all_in') {
    const unit = p.board.find((item) => item.uid === choice.targetUid);
    if (unit) {
      unit.hp = 1;
      addBuff(unit, { atk: pending.value || 2, hp: 0, duration: 'turn' });
    }
  }
  if (pending.op === 'damage_enemy_unit_speech' || pending.op === 'damage_if_lethal_ally_death') {
    const info = findUnit(state, choice.targetUid);
    if (info?.kind === 'unit') dealDamage(state, info, pending.value || 1);
  }
  if (pending.op === 'heal_other_helper' || pending.op === 'heal_block_ally') {
    const unit = p.board.find((item) => item.uid === choice.targetUid);
    if (unit) healUnit(unit, pending.value || 1);
  }
  if (pending.op === 'optional_dismiss_helper_heal') {
    if (pending.step === 'dismiss') {
      const helper = p.board.find((item) => item.uid === choice.targetUid);
      if (helper) dismissUnit(state, seat, helper);
      const targets = allyCharacters(p).filter((unit) => unit.hp > 0).map((unit) => unit.uid);
      if (targets.length === 1) {
        const unit = p.board.find((item) => item.uid === targets[0]);
        if (unit) healUnit(unit, pending.value || 3);
      } else if (targets.length > 1) {
        openLeaderPick(state, { ...pending, step: 'heal', mode: 'unit', targets, prompt: '回復する味方を選んでください。' });
        return;
      }
    } else {
      const unit = p.board.find((item) => item.uid === choice.targetUid);
      if (unit) healUnit(unit, pending.value || 3);
    }
  }
  if (pending.op === 'optional_redirect_helper') {
    const helper = p.board.find((item) => item.uid === choice.targetUid);
    if (helper && state.pausedAttack) state.pausedAttack.targetUid = helper.uid;
    markLeaderUsed(p, 'redirect');
  }
  if (pending.op === 'return_grave_equip' || pending.op === 'optional_spend_return_equip') {
    if (pending.op === 'optional_spend_return_equip' && !pending.spent) {
      if (!spendScrap(state, seat, pending.cost || 2)) return;
      pending.spent = true;
    }
    returnGraveEquips(state, seat, { graveIndex: choice.graveIndex }, 1);
  }
  if (pending.op === 'optional_return_field' || pending.op === 'optional_return_foe_field') {
    returnFieldToHand(state);
    if (pending.op === 'optional_return_foe_field') {
      p.leaderOnce = p.leaderOnce || {};
      p.leaderOnce.oshimaReturn = (p.leaderOnce.oshimaReturn || 0) + 1;
    }
  }
  if (pending.op === 'optional_bury_field_draw') {
    if (buryField(state)) drawCards(state, seat, pending.value || 2);
  }
  if (pending.op === 'optional_play_field' && choice.handUid) {
    playFieldFromHand(state, seat, choice.handUid);
  }
  if (pending.op === 'cut_hand_field' && choice.handUid) {
    const held = p.hand.find((item) => item.uid === choice.handUid);
    if (held && getCard(held.cardId)?.type === 'field') {
      p.handFieldCuts = p.handFieldCuts || {};
      p.handFieldCuts[held.uid] = (p.handFieldCuts[held.uid] || 0) + (pending.value || 1);
    }
  }
  if (pending.op === 'optional_spend_attack') {
    if (!spendScrap(state, seat, pending.need || 2)) return;
    markLeaderUsed(p, 'scrapAttack');
    if (pending.targetKind === 'unit' && pending.targetUid) {
      const info = findUnit(state, pending.targetUid);
      if (info) dealDamage(state, info, pending.value || 2);
    } else {
      healLeader(state, seat, pending.value || 2);
    }
  }
}

function finishLeaderPick(state) {
  const resume = state.leaderResume;
  state.leaderResume = null;
  state.pending = null;
  if (state.phase !== 'over') state.phase = 'main';
  afterChange(state);
  if (state.phase === 'leader_choice' || state.phase === 'over') return;
  if (resume?.kind === 'end_turn') {
    finishEndTurn(state, resume.seat);
    return;
  }
  if (resume?.kind === 'attack') {
    resumeAttack(state);
    return;
  }
  if (resume?.kind === 'attack_confirm' && resume.confirm) {
    openConfirm(state, resume.seat, resume.confirm);
    return;
  }
  if (flushSeriesOffers(state)) return;
  if (resume?.confirm) openConfirm(state, resume.seat, resume.confirm);
}

function resolveLeaderPick(state, seat, choice = {}) {
  if (state.phase !== 'leader_choice' || state.pending?.type !== 'leader_pick' || state.pending.seat !== seat) {
    return { ok: false, error: '今は対象を選べません' };
  }
  const pending = state.pending;
  if (pending.mode === 'optional') {
    if (choice.use !== true && choice.use !== false) return { ok: false, error: '使うか使わないかを選んでください' };
    if (!choice.use) {
      if (pending.op === 'optional_redirect_helper') markLeaderUsed(state.players[seat], 'redirect');
      finishLeaderPick(state);
      return { ok: true };
    }
    if (pending.op === 'optional_spend_attack') {
      applyLeaderPick(state, pending, choice);
      finishLeaderPick(state);
      return { ok: true };
    }
    if (
      pending.op === 'optional_return_field'
      || pending.op === 'optional_return_foe_field'
      || pending.op === 'optional_bury_field_draw'
    ) {
      applyLeaderPick(state, pending, choice);
      finishLeaderPick(state);
      return { ok: true };
    }
    const next = nextLeaderPickAfterOptional(state, pending);
    if (next) {
      openLeaderPick(state, next);
      return { ok: true };
    }
    finishLeaderPick(state);
    return { ok: true };
  }
  if (pending.mode === 'hand') {
    if (!pending.targets.includes(choice.handUid)) return { ok: false, error: 'そのカードは選べません' };
  } else if (pending.mode === 'grave') {
    if (!pending.targets.includes(choice.graveIndex)) return { ok: false, error: 'その装備は選べません' };
  } else if (!pending.targets.includes(choice.targetUid)) {
    return { ok: false, error: 'その対象は選べません' };
  }
  applyLeaderPick(state, pending, choice);
  if (state.phase === 'leader_choice' && state.pending?.type === 'leader_pick' && state.pending.step && state.pending.step !== pending.step) {
    return { ok: true };
  }
  finishLeaderPick(state);
  return { ok: true };
}

function nextLeaderPickAfterOptional(state, pending) {
  const seat = pending.seat;
  const p = state.players[seat];
  if (pending.op === 'optional_lethal_all_in') {
    const targets = p.board.filter((unit) => unitHasKeyword(unit, 'lethal')).map((unit) => unit.uid);
    if (targets.length === 1) {
      applyLeaderPick(state, pending, { targetUid: targets[0] });
      return null;
    }
    if (targets.length > 1) return { ...pending, mode: 'unit', targets, prompt: '捨て身する必殺の人物を選んでください。' };
  }
  if (pending.op === 'optional_dismiss_helper_heal') {
    const targets = p.board.filter((unit) => isHelperUnit(unit)).map((unit) => unit.uid);
    if (!targets.length) return null;
    if (targets.length === 1) {
      applyLeaderPick(state, { ...pending, step: 'dismiss' }, { targetUid: targets[0] });
      if (state.phase === 'leader_choice') return state.pending;
      return null;
    }
    return { ...pending, mode: 'unit', step: 'dismiss', targets, prompt: '退場させる助っ人を選んでください。' };
  }
  if (pending.op === 'optional_redirect_helper') {
    const targets = p.board.filter((unit) => isHelperUnit(unit) && unit.hp > 0).map((unit) => unit.uid);
    if (targets.length === 1) {
      applyLeaderPick(state, pending, { targetUid: targets[0] });
      return null;
    }
    if (targets.length > 1) return { ...pending, mode: 'unit', targets, prompt: '攻撃を受ける助っ人を選んでください。' };
  }
  if (pending.op === 'optional_play_field') {
    const targets = handFields(p).map((held) => held.uid);
    if (!targets.length) return null;
    if (targets.length === 1) {
      applyLeaderPick(state, pending, { handUid: targets[0] });
      return null;
    }
    return { ...pending, mode: 'hand', targets, prompt: '出すフィールドを選んでください。' };
  }
  if (pending.op === 'optional_spend_return_equip') {
    if (scrapOf(state, seat) < (pending.cost || 2)) return null;
    const targets = graveEquips(p).map((item) => item.index);
    if (!targets.length) return null;
    if (targets.length === 1) {
      applyLeaderPick(state, pending, { graveIndex: targets[0] });
      return null;
    }
    return { ...pending, mode: 'grave', targets, prompt: '手札に戻す装備を選んでください。' };
  }
  return null;
}

function offerLeaderPick(state, pending) {
  if (pending.mode === 'optional') {
    state.leaderResume = pending.resume || state.leaderResume || null;
    openLeaderPick(state, pending);
    return true;
  }
  const targets = pending.targets || [];
  if (!targets.length) return false;
  if (targets.length === 1 && pending.mode !== 'hand' && pending.mode !== 'grave') {
    applyLeaderPick(state, pending, { targetUid: targets[0] });
    return state.phase === 'leader_choice';
  }
  if (targets.length === 1 && pending.mode === 'hand') {
    applyLeaderPick(state, pending, { handUid: targets[0] });
    return false;
  }
  if (targets.length === 1 && pending.mode === 'grave') {
    applyLeaderPick(state, pending, { graveIndex: targets[0] });
    return false;
  }
  state.leaderResume = pending.resume || state.leaderResume || null;
  openLeaderPick(state, pending);
  return true;
}

function applyLeaderEffects(state, seat, trigger, ctx = {}) {
  for (const ef of leaderKit(state, seat)) {
    if (ef.trigger !== trigger) continue;
    const p = state.players[seat];
    if (ef.op === 'draw' && trigger !== 'foe_speech' && trigger !== 'ally_equip_leave') {
      if (ef.limit) {
        const used = p.leader.allyDeathDrawUsed || 0;
        if (trigger === 'ally_death' && used >= ef.limit) continue;
        if (trigger === 'ally_death') p.leader.allyDeathDrawUsed = used + 1;
        if (trigger === 'ally_field' || trigger === 'field_overwrite') {
          if (leaderUsed(p, `${trigger}-draw`)) continue;
          markLeaderUsed(p, `${trigger}-draw`);
        }
      }
      drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'draw_if_ally' && allyCharacters(p).length) drawCards(state, seat, ef.value || 1);
    if (ef.op === 'draw_if_hand_at_most' && p.hand.length <= (ef.value || 0)) drawCards(state, seat, 1);
    if (ef.op === 'draw_if_played' && (p.playedUnits || 0) >= (ef.value || 2)) drawCards(state, seat, 1);
    if (ef.op === 'gain_cost') p.cost = Math.min(MAX_COST, p.cost + (ef.value || 0));
    if (ef.op === 'heal_leader') {
      if (ef.limit && leaderUsed(p, `${trigger}-heal`)) continue;
      if (ef.limit) markLeaderUsed(p, `${trigger}-heal`);
      healLeader(state, seat, ef.value || 0);
    }
    if (ef.op === 'draw_if_helpers' && helperCount(state, seat) >= (ef.need || 2)) {
      drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'draw_if_clamor' && clamorOf(state, seat) === (ef.need || 0)) {
      drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'draw_if_clamor_at_most' && clamorOf(state, seat) <= (ef.value || 0)) {
      drawCards(state, seat, 1);
    }
    if (ef.op === 'draw_if_clamor_at_least' && clamorOf(state, seat) >= (ef.need || 0)) {
      drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'draw_if_speeches' && (state.players[seat].speechesThisTurn || 0) >= (ef.need || 2)) {
      drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'damage_if_heckler' && hecklerCount(state, seat) > 0) {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
    }
    if (ef.op === 'damage_leader_if_helpers' && helperCount(state, seat) >= (ef.need || 3)) {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
    }
    if (ef.op === 'heal_if_block' && allyCharacters(p).some((unit) => unitHasKeyword(unit, 'block'))) {
      healLeader(state, seat, ef.value || 0);
    }
    if (ef.op === 'heal_block_allies') {
      for (const unit of allyCharacters(p)) {
        if (unitHasKeyword(unit, 'block')) healUnit(unit, ef.value || 1);
      }
    }
    if (ef.op === 'heal_damaged_allies') {
      for (const unit of allyCharacters(p)) {
        if (unit.hp < unit.maxHp) healUnit(unit, ef.value || 1);
      }
    }
    if (ef.op === 'heal_ally_units') {
      for (const unit of allyCharacters(p)) healUnit(unit, ef.value || 1);
    }
    if (ef.op === 'leader_atk_if_alone' && !allyCharacters(p).length) {
      addBuff(p.leader, { atk: ef.value || 2, hp: 0, duration: 'turn' });
    }
    if (ef.op === 'look_top') {
      if (!p.deck.length) {
        recycleDeck(state, seat);
        if (p.leader.hp <= 0) {
          checkWinner(state);
          continue;
        }
      }
      beginLook(state, seat, ef.value || 3);
    }
    if (ef.op === 'damage_enemy_leader') {
      if (ef.limit && (trigger === 'foe_field' || trigger === 'field_overwrite')) {
        if (leaderUsed(p, `${trigger}-ping`)) continue;
        markLeaderUsed(p, `${trigger}-ping`);
      }
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 0);
    }
    if (ef.op === 'buff_leader_atk_on_ally_death') {
      const cap = ef.max ?? 5;
      const current = p.allyDeathAtk || 0;
      const gain = Math.min(ef.value || 1, Math.max(0, cap - current));
      if (gain > 0) {
        p.allyDeathAtk = current + gain;
        log(state, `${getCard(p.leaderId).name}の攻撃力を+${gain}した`, [p.leaderId], seat);
      }
    }
    if (ef.op === 'damage_enemy_unit') {
      const target = allyCharacters(state.players[opponentOf(seat)])[0];
      if (target) dealDamage(state, { unit: target, kind: 'unit' }, ef.value || 0);
    }
    if (ef.op === 'damage_played_unit' && ctx.unit && ctx.unit.hp > 0) {
      if (trigger === 'foe_play' || trigger === 'foe_equip') {
        if (p.leaderPingUsed) continue;
        p.leaderPingUsed = true;
      }
      dealDamage(state, { unit: ctx.unit, kind: ctx.kind || 'unit' }, ef.value || 1);
    }
    if (ef.op === 'damage_enemy_units_if' && allyCharacters(state.players[opponentOf(seat)]).length >= (ef.value || 3)) {
      for (const unit of allyCharacters(state.players[opponentOf(seat)])) {
        dealDamage(state, { unit, kind: 'unit' }, 1);
      }
    }
    if (ef.op === 'buff_played_hp' && ctx.unit) {
      addBuff(ctx.unit, { atk: 0, hp: ef.value || 1, duration: 'permanent' });
    }
    if (ef.op === 'buff_played_rush_atk' && ctx.unit && unitHasKeyword(ctx.unit, 'rush')) {
      addBuff(ctx.unit, { atk: ef.value || 1, hp: 0, duration: 'turn' });
    }
    if (ef.op === 'buff_played_block_hp' && ctx.unit && unitHasKeyword(ctx.unit, 'block')) {
      addBuff(ctx.unit, { atk: 0, hp: ef.value || 2, duration: 'permanent' });
    }
    if (ef.op === 'buff_played_cost_hp' && ctx.unit && (getCard(ctx.unit.cardId)?.cost || 0) === (ef.cost || 1)) {
      addBuff(ctx.unit, { atk: 0, hp: ef.value || 1, duration: 'permanent' });
    }
    if (ef.op === 'buff_other_ally_atk' && ctx.unit) {
      const targets = allyCharacters(p).filter((unit) => unit.uid !== ctx.unit.uid).map((unit) => unit.uid);
      if (targets.length) state.allyBuff = { seat, targets, value: ef.value || 1 };
    }
    if (ef.op === 'damage_if_kill_unit' && ctx.targetKind === 'unit' && ctx.targetDied) {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 0);
    }
    if (ef.op === 'bonus_vs_unit' && ctx.targetKind === 'unit' && ctx.targetUid) {
      const info = findUnit(state, ctx.targetUid);
      if (info) dealDamage(state, info, ef.value || 0);
    }
    if (ef.op === 'bonus_vs_leader' && ctx.targetKind === 'leader') {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 0);
    }
    if (ef.op === 'extra_attack_if_kill' && ctx.targetKind === 'unit' && ctx.targetDied && !p.leader.extraAttackUsed) {
      p.leader.extraAttackUsed = true;
      p.leader.attacksUsed = Math.max(0, (p.leader.attacksUsed || 1) - 1);
      log(state, `${p.name}のリーダーはもう一度攻撃できる`, [], seat);
    }
    if (ef.op === 'lock_attacked_unit' && ctx.targetKind === 'unit' && ctx.targetUid) {
      const info = findUnit(state, ctx.targetUid);
      if (info?.kind === 'unit' && info.unit.hp > 0) {
        info.unit.attacksUsed = Math.max(info.unit.attacksUsed || 0, maxAttacks(info.unit, 'unit'));
        log(state, `${getCard(info.unit.cardId).name}はターン終了時まで攻撃できない`, [info.unit.cardId], info.seat);
      }
    }
    if (ef.op === 'first_face_bonus' && !p.faceBonusUsed) {
      p.faceBonusUsed = true;
      const dealt = dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 2);
      if (dealt > 0) log(state, `${p.name}の号砲で相手リーダーに${dealt}ダメージ`, [], seat);
    }
    if (ef.op === 'heal_if_dealt' && (ctx.dealt || 0) > 0) healLeader(state, seat, ef.value || 0);
    if (ef.op === 'heal_if_lethal_kill' && p.lethalKillThisTurn) healLeader(state, seat, ef.value || 1);
    if (ef.op === 'damage_if_lethal_kill' && p.lethalKillThisTurn) {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 2);
    }
    if (ef.op === 'draw_if_lethal_ally_death' && ctx.lethal) {
      if (p.lethalDeathDrawUsed) continue;
      p.lethalDeathDrawUsed = true;
      drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'heal_if_equip_left' && p.equipLeftThisTurn) healLeader(state, seat, ef.value || 1);
    if (ef.op === 'gain_scrap_if_grave_equip' && p.grave.some((id) => getCard(id)?.type === 'equipment')) {
      if (p.graveScrapUsed) continue;
      p.graveScrapUsed = true;
      gainScrap(state, seat, ef.value || 1);
    }
    if (ef.op === 'gain_scrap_if_at_most' && scrapOf(state, seat) <= (ef.need || 2)) gainScrap(state, seat, ef.value || 1);
    if (ef.op === 'draw_if_scrap_at_least' && scrapOf(state, seat) >= (ef.need || 0)) drawCards(state, seat, ef.value || 1);
    if (ef.op === 'spend_damage_leader' && spendScrap(state, seat, ef.need || 1)) {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
    }
    if (ef.op === 'damage_if_foe_unequipped' && !equippedUnits(state).some((item) => item.seat === opponentOf(seat))) {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
    }
    if (ef.op === 'heal_if_scrap_at_least' && scrapOf(state, seat) >= (ef.need || 0)) healLeader(state, seat, ef.value || 1);
    if (ef.op === 'draw_if_no_hand_equip' && !handHasEquip(p)) drawCards(state, seat, ef.value || 1);
    if (ef.op === 'damage_if_scrap_at_least' && scrapOf(state, seat) >= (ef.need || 0)) {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
    }
    if (ef.op === 'heal_lowest_block') {
      const blocks = allyCharacters(p).filter((unit) => unitHasKeyword(unit, 'block') && unit.hp > 0);
      if (blocks.length) {
        const lowest = Math.min(...blocks.map((unit) => unit.hp));
        const targets = blocks.filter((unit) => unit.hp === lowest).map((unit) => unit.uid);
        offerLeaderPick(state, {
          seat, op: ef.op, mode: 'unit', targets, value: ef.value || 2,
          prompt: '回復するブロックの人物を選んでください。',
          resume: ctx.resume || null,
        });
      }
    }
    if (ef.op === 'draw_if_helpers_exact' && helperCount(state, seat) === (ef.need || 1)) {
      drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'summon_if_no_helpers' && helperCount(state, seat) === 0) {
      summonHelpers(state, seat, ef.tokenId || 'helper-rush', ef.value || 1);
    }
    if (ef.op === 'summon_if_no_block' && !allyCharacters(p).some((unit) => unitHasKeyword(unit, 'block'))) {
      summonHelpers(state, seat, ef.tokenId || 'helper-guard', ef.value || 1);
    }
    if (ef.op === 'summon_or_draw_helpers') {
      const count = helperCount(state, seat);
      if (count <= (ef.need || 2)) summonHelpers(state, seat, 'helper', ef.value || 1);
      else if (count >= (ef.drawNeed || 3)) drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'buff_helper_atk' && helperCount(state, seat) >= (ef.need || 2)) {
      const targets = p.board.filter((unit) => isHelperUnit(unit) && unit.hp > 0).map((unit) => unit.uid);
      offerLeaderPick(state, {
        seat, op: ef.op, mode: 'unit', targets, value: ef.value || 2,
        prompt: '攻撃力を上げる助っ人を選んでください。',
        resume: ctx.resume || null,
      });
    }
    if (ef.op === 'cut_hand_speech') {
      const targets = p.hand.filter((held) => getCard(held.cardId)?.type === 'speech').map((held) => held.uid);
      offerLeaderPick(state, {
        seat, op: ef.op, mode: 'hand', targets, value: ef.value || 1,
        prompt: 'コストを下げる発言を選んでください。',
        resume: ctx.resume || null,
      });
    }
    if (ef.op === 'summon_heckler_if_none' && hecklerCount(state, seat) === 0) {
      const count = clamorOf(state, seat) >= (ef.need || 4) ? (ef.high || 2) : (ef.value || 1);
      summonHelpers(state, seat, ef.tokenId || 'yaji', count);
    }
    if (ef.op === 'spend_heal_block_allies' && scrapOf(state, seat) >= (ef.need || 4) && spendScrap(state, seat, ef.cost || 1)) {
      for (const unit of allyCharacters(p)) {
        if (unitHasKeyword(unit, 'block')) healUnit(unit, ef.value || 3);
      }
    }
    if (ef.op === 'optional_lethal_all_in' && p.board.some((unit) => unitHasKeyword(unit, 'lethal'))) {
      offerLeaderPick(state, {
        seat, op: ef.op, mode: 'optional', value: ef.value || 2,
        prompt: '捨て身を使いますか。',
        resume: ctx.resume || null,
      });
    }
    if (ef.op === 'heal_allies_if_behind' && allyCharacters(p).length < allyCharacters(state.players[opponentOf(seat)]).length) {
      for (const unit of allyCharacters(p)) healUnit(unit, ef.value || 3);
    }
    if (ef.op === 'draw_if_lethal_kills' && (p.lethalKillsThisTurn || 0) >= (ef.need || 2)) {
      drawCards(state, seat, ef.value || 2);
    }
    if (ef.op === 'heal_lethal_killer' && ctx.unit && ctx.unit.hp > 0) {
      if (ef.limit && leaderUsed(p, 'lethalKillHeal')) continue;
      if (ef.limit) markLeaderUsed(p, 'lethalKillHeal');
      healUnit(ctx.unit, ef.value || 2);
    }
    if (ef.op === 'damage_enemy_leader_if_foe_unequipped' && !equippedUnits(state).some((item) => item.seat === opponentOf(seat))) {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 2);
    }
    if (ef.op === 'optional_dismiss_helper_heal' && helperCount(state, seat) > 0 && !leaderUsed(p, 'kudo')) {
      markLeaderUsed(p, 'kudo');
      offerLeaderPick(state, {
        seat, op: ef.op, mode: 'optional', value: ef.value || 3,
        prompt: '助っ人を退場させて回復しますか。',
        resume: ctx.resume || { kind: 'end_turn', seat },
      });
    }
    if (ef.op === 'optional_spend_return_equip' && scrapOf(state, seat) >= (ef.need || 6) && graveEquips(p).length) {
      offerLeaderPick(state, {
        seat, op: ef.op, mode: 'optional', need: ef.need || 6, cost: ef.cost || 2, value: ef.value || 1,
        prompt: 'スクラップを2消費して装備を戻しますか。',
        resume: ctx.resume || { kind: 'end_turn', seat },
      });
    }
    if (ef.op === 'draw' && trigger === 'foe_speech') {
      if (ef.limit && leaderUsed(p, 'foeSpeechDraw')) continue;
      if (ef.limit) markLeaderUsed(p, 'foeSpeechDraw');
      drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'draw_if_clamor_at_most_foe' && clamorOf(state, seat) <= clamorOf(state, opponentOf(seat))) {
      if (ef.limit && leaderUsed(p, 'foeSpeechDraw')) continue;
      if (ef.limit) markLeaderUsed(p, 'foeSpeechDraw');
      drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'buff_leader_atk_speech') {
      if (ef.limit && leaderUsed(p, 'speechBuff')) continue;
      if (ef.limit) markLeaderUsed(p, 'speechBuff');
      const gain = clamorOf(state, seat) >= (ef.need || 4) ? (ef.high || 2) : (ef.value || 1);
      addBuff(p.leader, { atk: gain, hp: 0, duration: 'turn' });
    }
    if (ef.op === 'damage_enemy_unit_speech') {
      if (ef.limit && leaderUsed(p, 'speechPing')) continue;
      const targets = foeBoardTargets(state, seat);
      if (!targets.length) continue;
      if (ef.limit) markLeaderUsed(p, 'speechPing');
      const dmg = clamorOf(state, seat) >= (ef.need || 5) ? (ef.high || 2) : (ef.value || 1);
      offerLeaderPick(state, {
        seat, op: ef.op, mode: 'unit', targets, value: dmg,
        prompt: 'ダメージを与える相手の人物を選んでください。',
        resume: ctx.resume || null,
      });
    }
    if (ef.op === 'draw_if_lethal_play' && ctx.unit && unitHasKeyword(ctx.unit, 'lethal')) {
      if (ef.limit && leaderUsed(p, 'lethalPlayDraw')) continue;
      if (ef.limit) markLeaderUsed(p, 'lethalPlayDraw');
      drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'bonus_helper_attack' && ctx.targetUid) {
      if (ef.limit && leaderUsed(p, 'helperAttackBonus')) continue;
      const info = findUnit(state, ctx.targetUid);
      if (!info) continue;
      if (ef.limit) markLeaderUsed(p, 'helperAttackBonus');
      dealDamage(state, info, ef.value || 1);
    }
    if (ef.op === 'summon' && trigger === 'helper_kill') {
      if (ef.limit && leaderUsed(p, 'helperKillSummon')) continue;
      if (ef.limit) markLeaderUsed(p, 'helperKillSummon');
      summonHelpers(state, seat, ef.tokenId || 'helper', ef.value || 1);
    }
    if (ef.op === 'debuff_attacker_atk' && ctx.attackerUid) {
      if (ef.limit && leaderUsed(p, 'foeAttackDebuff')) continue;
      const info = findUnit(state, ctx.attackerUid);
      if (info?.kind === 'unit' && info.unit.hp > 0) {
        if (ef.limit) markLeaderUsed(p, 'foeAttackDebuff');
        const turns = state.active === info.seat ? 1 : 2;
        addBuff(info.unit, { atk: -(ef.value || 1), hp: 0, duration: turns });
      }
    }
    if (ef.op === 'retaliate_attacker' && ctx.attackerUid) {
      if (ef.limit && leaderUsed(p, 'blockRetaliate')) continue;
      const info = findUnit(state, ctx.attackerUid);
      if (info?.kind === 'unit' && info.unit.hp > 0) {
        if (ef.limit) markLeaderUsed(p, 'blockRetaliate');
        dealDamage(state, info, ef.value || 1);
      }
    }
    if (ef.op === 'bonus_if_no_ally_attacked' && !allyCharacters(p).some((unit) => (unit.attacksUsed || 0) > 0) && ctx.targetUid) {
      const info = findUnit(state, ctx.targetUid);
      if (info) dealDamage(state, info, ef.value || 1);
    }
    if (ef.op === 'debuff_attacked_atk' && ctx.targetKind === 'unit' && ctx.targetUid) {
      const info = findUnit(state, ctx.targetUid);
      if (info?.kind === 'unit' && info.unit.hp > 0) {
        addBuff(info.unit, { atk: -(ef.value || 1), hp: 0, duration: 2 });
      }
    }
    if (ef.op === 'buff_leader_atk_after_first_rush_attack') {
      if (p.firstRushAttackBuffUsed) continue;
      p.firstRushAttackBuffUsed = true;
      addBuff(p.leader, { atk: ef.value || 2, hp: 0, duration: 'turn' });
      syncHpCaps(state);
      log(state, `${getCard(p.leaderId).name}の攻撃力をターン終了時まで+${ef.value || 2}した`, [p.leaderId], seat);
    }
    if (ef.op === 'optional_spend_attack' && scrapOf(state, seat) >= (ef.need || 2) && !leaderUsed(p, 'scrapAttack')) {
      markLeaderUsed(p, 'scrapAttack');
      offerLeaderPick(state, {
        seat, op: ef.op, mode: 'optional', need: ef.need || 2, value: ef.value || 2,
        targetKind: ctx.targetKind, targetUid: ctx.targetUid,
        prompt: 'スクラップを2消費しますか。',
        resume: ctx.resume || null,
      });
    }
    if (ef.op === 'heal_other_helper' && ctx.helper) {
      if (ef.limit && leaderUsed(p, 'helperDeathHeal')) continue;
      const targets = p.board.filter((unit) => isHelperUnit(unit) && unit.hp > 0 && unit.uid !== ctx.deadUid).map((unit) => unit.uid);
      if (!targets.length) continue;
      if (ef.limit) markLeaderUsed(p, 'helperDeathHeal');
      offerLeaderPick(state, {
        seat, op: ef.op, mode: 'unit', targets, value: ef.value || 2,
        prompt: '回復する助っ人を選んでください。',
        resume: ctx.resume || null,
      });
    }
    if (ef.op === 'summon' && trigger === 'helper_death') {
      if (ef.limit && leaderUsed(p, 'helperDeathSummon')) continue;
      if (ef.limit) markLeaderUsed(p, 'helperDeathSummon');
      summonHelpers(state, seat, ef.tokenId || 'helper-guard', ef.value || 1);
    }
    if (ef.op === 'damage_if_lethal_ally_death' && ctx.lethal) {
      if (ef.limit && leaderUsed(p, 'lethalDeathPing')) continue;
      const targets = foeBoardTargets(state, seat);
      if (!targets.length) continue;
      if (ef.limit) markLeaderUsed(p, 'lethalDeathPing');
      offerLeaderPick(state, {
        seat, op: ef.op, mode: 'unit', targets, value: ef.value || 2,
        prompt: 'ダメージを与える相手の人物を選んでください。',
        resume: ctx.resume || null,
      });
    }
    if (ef.op === 'gain_clamor' && trigger === 'heckler_death') {
      if (ef.limit && leaderUsed(p, 'hecklerDeathClamor')) continue;
      if (ef.limit) markLeaderUsed(p, 'hecklerDeathClamor');
      p.clamor = (p.clamor || 0) + (ef.value || 1);
    }
    if (ef.op === 'gain_scrap' && trigger === 'ally_equip_leave') {
      if (ef.limit && leaderUsed(p, 'equipLeaveScrap')) continue;
      if (ef.limit) markLeaderUsed(p, 'equipLeaveScrap');
      gainScrap(state, seat, ef.value || 1);
    }
    if (ef.op === 'heal_block_ally' && trigger === 'ally_equip_leave') {
      if (ef.limit && leaderUsed(p, 'equipLeaveHeal')) continue;
      const targets = p.board.filter((unit) => unitHasKeyword(unit, 'block') && unit.hp > 0).map((unit) => unit.uid);
      if (!targets.length) continue;
      if (ef.limit) markLeaderUsed(p, 'equipLeaveHeal');
      offerLeaderPick(state, {
        seat, op: ef.op, mode: 'unit', targets, value: ef.value || 3,
        prompt: '回復するブロックの人物を選んでください。',
        resume: ctx.resume || null,
      });
    }
    if (ef.op === 'draw_if_stealthed_ally' && allyCharacters(p).some((unit) => isStealthed(unit, state))) {
      drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'buff_attacker_atk' && ctx.unit) {
      if (ef.limit && leaderUsed(p, 'stealthAttackBuff')) continue;
      if (ef.limit) markLeaderUsed(p, 'stealthAttackBuff');
      addBuff(ctx.unit, { atk: ef.value || 1, hp: 0, duration: 'turn' });
    }
    if (ef.op === 'damage_lost_stealth' && ctx.unit && ctx.unit.hp > 0) {
      if (ef.limit && leaderUsed(p, 'lostStealthPing')) continue;
      if (ef.limit) markLeaderUsed(p, 'lostStealthPing');
      dealDamage(state, { unit: ctx.unit, kind: 'unit' }, ef.value || 1);
    }
    if (ef.op === 'reveal_foe_stealth') revealOneStealth(state, seat);
    if (ef.op === 'heal_per_stealthed') {
      const count = Math.min(ef.max || 2, allyCharacters(p).filter((unit) => isStealthed(unit, state)).length);
      if (count) healLeader(state, seat, count * (ef.value || 1));
    }
    if (ef.op === 'gain_cost_if_field' && fieldCard(state)) {
      p.cost = Math.min(MAX_COST, p.cost + (ef.value || 1));
    }
    if (ef.op === 'heal_leader_if_own_field' && state.field?.owner === seat && fieldCard(state)) {
      healLeader(state, seat, ef.value || 1);
    }
    if (ef.op === 'cut_hand_field') {
      const targets = handFields(p).map((held) => held.uid);
      if (targets.length) {
        offerLeaderPick(state, {
          seat, op: ef.op, mode: 'hand', targets, value: ef.value || 1,
          prompt: 'コストを下げるフィールドを選んでください。',
          resume: ctx.resume || null,
        });
      }
    }
    if (ef.op === 'damage_if_played_field' && p.playedFieldThisTurn) {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 2);
    }
    if (ef.op === 'draw_if_speech_banned' && speechBanned(state)) drawCards(state, seat, ef.value || 1);
    if (ef.op === 'buff_nominated' && ctx.unit) {
      if (ef.limit && leaderUsed(p, 'nominatedBuff')) continue;
      if (ef.limit) markLeaderUsed(p, 'nominatedBuff');
      addBuff(ctx.unit, { atk: ef.value || 1, hp: 0, duration: 'turn' });
    }
    if (ef.op === 'damage_enemy_unit_if_field' && fieldCard(state)) {
      const target = allyCharacters(state.players[opponentOf(seat)])[0];
      if (target) dealDamage(state, { unit: target, kind: 'unit' }, ef.value || 1);
    }
    if (ef.op === 'return_grave_equip' && trigger === 'strip') {
      if (ef.limit && leaderUsed(p, 'stripReturn')) continue;
      const targets = graveEquips(p).map((item) => item.index);
      if (!targets.length) continue;
      if (ef.limit) markLeaderUsed(p, 'stripReturn');
      offerLeaderPick(state, {
        seat, op: ef.op, mode: 'grave', targets, value: ef.value || 1,
        prompt: '手札に戻す装備を選んでください。',
        resume: ctx.resume || null,
      });
    }
  }
}

function leaderAura(state, seat, key) {
  return leaderKit(state, seat)
    .filter((ef) => ef.trigger === 'aura' && ef.op === key)
    .reduce((sum, ef) => sum + (ef.value || 0), 0);
}

function leaderPassive(state, seat, op) {
  return leaderKit(state, seat)
    .filter((ef) => ef.trigger === 'passive' && ef.op === op)
    .reduce((sum, ef) => sum + (ef.value || 0), 0);
}

function addToGrave(player, cardId) {
  if (!player || !cardId) return;
  player.grave.push(cardId);
}

function recycleDeck(state, seat) {
  const p = state.players[seat];
  const before = p.leader.hp;
  const returned = p.grave.length > 0;
  if (returned) {
    p.deck = shuffle(p.grave, Math.random);
    p.grave = [];
  }
  p.leader.hp = Math.floor(before / 2);
  log(state, returned
    ? `${p.name}は山札がなくなったので、使用したカードを山札に戻し、リーダーの体力を${before}から${p.leader.hp}にした`
    : `${p.name}は山札がなくなったので、リーダーの体力を${before}から${p.leader.hp}にした`, [], seat);
}

function drawCards(state, seat, n) {
  const p = state.players[seat];
  for (let i = 0; i < n; i++) {
    if (state.phase === 'over' || p.leader.hp <= 0) return;
    if (!p.deck.length) {
      recycleDeck(state, seat);
      if (p.leader.hp <= 0) {
        checkWinner(state);
        return;
      }
      if (!p.deck.length) return;
    }
    const cardId = p.deck.shift();
    if (p.hand.length >= MAX_HAND) {
      addToGrave(p, cardId);
      noteClamorCard(state, seat, cardId);
      noteScrapCard(state, seat, cardId);
      log(state, `${p.name}の手札がいっぱいで${getCard(cardId).name}を捨てた`, [cardId], seat);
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
  if (!state.field) return null;
  if (state.fieldSilenceTurn === state.turn) return null;
  return getCard(state.field.cardId);
}

function fieldHasOp(state, op) {
  return (fieldCard(state)?.effects || []).some((ef) => ef.op === op);
}

function speechBanned(state) {
  return fieldHasOp(state, 'ban_speech');
}

function equipBanned(state) {
  return fieldHasOp(state, 'ban_equip');
}

function unitPlayLimit(state) {
  const ef = (fieldCard(state)?.effects || []).find((item) => item.op === 'play_unit_limit');
  return ef ? (ef.value || 2) : 0;
}

function equipCard(unit) {
  return unit?.equip ? getCard(unit.equip.cardId) : null;
}

function equippedUnits(state) {
  const list = [];
  for (let seat = 0; seat < 2; seat++) {
    const p = state.players[seat];
    if (p.leader.equip) list.push({ seat, unit: p.leader, kind: 'leader' });
    for (const unit of p.board) {
      if (unit.equip) list.push({ seat, unit, kind: 'unit' });
    }
  }
  return list;
}

function noteEquipLeft(state, ownerSeat, reason) {
  const owner = state.players[ownerSeat];
  owner.equipLeftThisTurn = true;
  for (const unit of owner.board) {
    for (const ef of getCard(unit.cardId)?.effects || []) {
      if (ef.trigger !== 'ally_equip_leave') continue;
      if (ef.op === 'draw') {
        if (unit.equipLeaveDrawUsed) continue;
        unit.equipLeaveDrawUsed = true;
        drawCards(state, ownerSeat, ef.value || 1);
      }
      if (ef.op === 'heal_self') healUnit(unit, ef.value || 1);
    }
    const equipped = equipCard(unit);
    for (const ef of equipped?.effects || []) {
      if (ef.trigger !== 'ally_equip_leave' || ef.op !== 'heal_self') continue;
      if (unit.equipLeaveHealUsed) continue;
      unit.equipLeaveHealUsed = true;
      healUnit(unit, ef.value || 1);
    }
  }
  applyLeaderEffects(state, ownerSeat, 'ally_equip_leave');
  const field = fieldCard(state);
  for (const ef of field?.effects || []) {
    if (ef.trigger !== 'equip_leave' || ef.op !== 'gain_scrap_active_once') continue;
    const active = state.players[state.active];
    if (!active || active.fieldScrapUsed) continue;
    active.fieldScrapUsed = true;
    gainScrap(state, state.active, ef.value || 1);
  }
  if (reason === 'strip') {
    for (const ef of field?.effects || []) {
      if (ef.trigger !== 'strip' || ef.op !== 'damage_enemy_leader') continue;
      const actor = state.players[state.active];
      if (!actor || actor.fieldStripUsed) continue;
      actor.fieldStripUsed = true;
      dealDamage(state, { unit: state.players[opponentOf(state.active)].leader, kind: 'leader' }, ef.value || 1);
    }
  }
}

function removeEquip(state, unit, ownerSeat, actorSeat, reason) {
  if (!unit?.equip) return null;
  const cardId = unit.equip.cardId;
  const card = getCard(cardId);
  const owner = state.players[ownerSeat];
  unit.equip = null;
  unit.firstBlock = false;
  const counts = reason === 'overwrite' || reason === 'strip' || reason === 'return';
  let returned = false;
  if (counts && card?.effects?.some((ef) => ef.op === 'return_self_once') && !owner.bagReturnedScrap && owner.hand.length < MAX_HAND) {
    owner.hand.push({ uid: nextUid(), cardId });
    owner.bagReturnedScrap = true;
    returned = true;
    log(state, `${card.name}が手札に戻った`, [cardId], ownerSeat);
  } else if (reason === 'return' && owner.hand.length < MAX_HAND) {
    owner.hand.push({ uid: nextUid(), cardId });
    returned = true;
    log(state, `${card?.name || '装備'}が手札に戻った`, [cardId], ownerSeat);
  } else {
    addToGrave(owner, cardId);
  }
  if (counts) {
    if (reason === 'strip' && fieldHasOp(state, 'scrap_to_foe_on_strip')) {
      gainScrap(state, opponentOf(actorSeat), 1);
    } else {
      gainScrap(state, actorSeat, 1);
    }
    if (returned && card?.effects?.some((ef) => ef.op === 'return_self_once')) gainScrap(state, ownerSeat, 1);
    for (const ef of card?.effects || []) {
      if (ef.trigger === 'equip_leave' && ef.op === 'gain_scrap') gainScrap(state, ownerSeat, ef.value || 1);
      if (ef.trigger === 'equip_leave' && ef.op === 'heal_wearer' && unit.hp > 0) healUnit(unit, ef.value || 2);
      if (reason === 'overwrite' && ef.trigger === 'overwritten' && ef.op === 'heal_leader') healLeader(state, ownerSeat, ef.value || 2);
    }
    noteEquipLeft(state, ownerSeat, returned ? 'return' : reason);
    if (reason === 'overwrite') fireOverwrite(state, actorSeat);
  } else {
    for (const ef of card?.effects || []) {
      if (ef.trigger === 'equip_leave' && ef.op === 'heal_wearer' && unit.hp > 0) healUnit(unit, ef.value || 2);
    }
    noteEquipLeft(state, ownerSeat, 'death');
  }
  if (reason === 'strip') {
    const equippedNow = equipCard(unit);
    for (const ef of equippedNow?.effects || []) {
      if (ef.trigger === 'foe_strip' && actorSeat !== ownerSeat) healUnit(unit, ef.value || 1);
    }
  }
  return cardId;
}

function fireOverwrite(state, seat) {
  const p = state.players[seat];
  for (const unit of p.board) {
    for (const ef of getCard(unit.cardId)?.effects || []) {
      if (ef.trigger === 'overwrite' && ef.op === 'damage_enemy_leader') {
        dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
      }
    }
  }
  for (const ef of leaderKit(state, seat)) {
    if (ef.trigger !== 'overwrite' || ef.op !== 'damage_enemy_leader_once') continue;
    if (p.leader.overwriteUsed) continue;
    p.leader.overwriteUsed = true;
    dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
  }
}

function stripEquip(state, targetUid, actorSeat, reason = 'strip') {
  const info = findUnit(state, targetUid);
  if (!info?.unit.equip) return false;
  removeEquip(state, info.unit, info.seat, actorSeat, reason);
  log(state, `${getCard(info.unit.cardId).name}の装備をはがした`, [{ cardId: info.unit.cardId, seat: info.seat }], actorSeat);
  if (reason === 'strip') applyLeaderEffects(state, actorSeat, 'strip');
  return true;
}

function returnGraveEquips(state, seat, extra, count) {
  const p = state.players[seat];
  let moved = 0;
  const first = graveEquipIndex(p, extra);
  if (first >= 0) {
    const [cardId] = p.grave.splice(first, 1);
    if (p.hand.length < MAX_HAND) p.hand.push({ uid: nextUid(), cardId });
    else addToGrave(p, cardId);
    moved += 1;
  }
  while (moved < count) {
    const index = p.grave.findIndex((id) => getCard(id)?.type === 'equipment');
    if (index < 0) break;
    const [cardId] = p.grave.splice(index, 1);
    if (p.hand.length < MAX_HAND) p.hand.push({ uid: nextUid(), cardId });
    else addToGrave(p, cardId);
    moved += 1;
  }
  return moved;
}

function namedEquipBonus(eq, card, key) {
  if (!eq) return 0;
  const named = nameHasMark(card, eq.namedMark || '田');
  if (key === 'atk') return named ? (eq.namedAtk || 0) : (eq.otherAtk || 0);
  return named ? (eq.namedHp || 0) : (eq.otherHp || 0);
}

function namedFieldBonus(state, card, key, seat = null) {
  const field = fieldCard(state);
  if (!field?.namedMark || !nameHasMark(card, field.namedMark)) return 0;
  if (field.namedAllyOnly && seat !== state.field?.owner) return 0;
  return key === 'atk' ? (field.namedUnitAtk || 0) : (field.namedUnitHp || 0);
}

function helperCount(state, seat) {
  return state.players[seat].board.filter((unit) => isHelperCard(unit.cardId)).length;
}

function hecklerCount(state, seat) {
  return state.players[seat].board.filter((unit) => isHecklerCard(unit.cardId)).length;
}

function isHecklerUnit(unit) {
  return isHecklerCard(unit?.cardId);
}

function isHelperUnit(unit) {
  return isHelperCard(unit?.cardId);
}

function summonHelpers(state, seat, tokenId, count = 1) {
  const p = state.players[seat];
  const card = getCard(tokenId);
  if (!card) return 0;
  let summoned = 0;
  for (let i = 0; i < count; i++) {
    if (p.board.length >= MAX_BOARD) {
      log(state, `${p.name}の場がいっぱいで${card.name}の召喚に失敗した`, [card.id], seat);
      break;
    }
    const unit = {
      uid: nextUid(),
      cardId: card.id,
      atk: card.atk,
      hp: card.hp,
      maxHp: card.hp,
      ...blankCombat(),
      sick: !hasCardKeyword(card, 'rush'),
      summoned: true,
    };
    p.board.push(unit);
    unit.enteredTurn = state.turn;
    grantEnterStealth(state, unit);
    noteAllyEntered(state, seat, unit);
    summoned += 1;
    log(state, `${p.name}が${card.name}を召喚した`, [card.id], seat);
  }
  if (summoned) syncHpCaps(state);
  return summoned;
}

function dismissUnit(state, seat, unit) {
  const p = state.players[seat];
  const index = p.board.findIndex((item) => item.uid === unit.uid);
  if (index < 0) return;
  p.board.splice(index, 1);
  if (!getCard(unit.cardId)?.token) addToGrave(p, unit.cardId);
  if (unit.equip) removeEquip(state, unit, seat, seat, 'death');
  log(state, `${getCard(unit.cardId).name}が退場した`, [unit.cardId], seat);
}

function helperAura(state, seat, unit, key) {
  if (!isHelperUnit(unit)) return 0;
  let bonus = 0;
  const p = state.players[seat];
  for (const src of p.board) {
    if (src.uid !== unit.uid) {
      for (const ef of getCard(src.cardId)?.effects || []) {
        if (ef.op === (key === 'atk' ? 'aura_helper_atk' : 'aura_helper_hp')) bonus += ef.value || 0;
      }
    }
    for (const ef of equipCard(src)?.effects || []) {
      if (ef.op === (key === 'atk' ? 'aura_helper_atk' : 'aura_helper_hp')) bonus += ef.value || 0;
    }
  }
  if (key === 'atk') {
    bonus += leaderKit(state, seat)
      .filter((ef) => ef.trigger === 'aura' && ef.op === 'aura_helper_atk')
      .reduce((sum, ef) => sum + (ef.value || 0), 0);
  }
  return bonus;
}

function hecklerAura(state, seat, unit, key) {
  if (!isHecklerUnit(unit)) return 0;
  let bonus = 0;
  const p = state.players[seat];
  for (const src of [p.leader, ...p.board]) {
    if (src.uid === unit.uid) continue;
    if (src !== p.leader) {
      for (const ef of getCard(src.cardId)?.effects || []) {
        if (ef.op === (key === 'atk' ? 'aura_heckler_atk' : 'aura_heckler_hp')) bonus += ef.value || 0;
      }
    }
    for (const ef of equipCard(src)?.effects || []) {
      if (ef.op === (key === 'atk' ? 'aura_heckler_atk' : 'aura_heckler_hp')) bonus += ef.value || 0;
    }
  }
  if (key === 'atk') {
    bonus += leaderKit(state, seat)
      .filter((ef) => ef.trigger === 'aura' && ef.op === 'aura_heckler_atk')
      .reduce((sum, ef) => sum + (ef.value || 0), 0);
  }
  const field = fieldCard(state);
  if (state.field?.owner === seat) {
    for (const ef of field?.effects || []) {
      if (ef.op === (key === 'atk' ? 'aura_heckler_atk' : 'aura_heckler_hp')) bonus += ef.value || 0;
    }
  }
  return bonus;
}

function keywordEquipBonus(eq, unit, kind, key) {
  if (!eq?.keywordMark || !unitHasKeyword(unit, eq.keywordMark, kind)) return 0;
  return key === 'atk' ? (eq.keywordAtk || 0) : (eq.keywordHp || 0);
}

function keywordFieldBonus(state, unit, key) {
  const field = fieldCard(state);
  if (!field?.keywordMark || !unitHasKeyword(unit, field.keywordMark, 'unit')) return 0;
  return key === 'atk' ? (field.keywordUnitAtk || 0) : (field.keywordUnitHp || 0);
}

function unitKeywordValue(unit, id, kind = 'unit') {
  if (!unit) return 0;
  let value = 0;
  if (kind === 'unit') value = Math.max(value, cardKeywordValue(getCard(unit.cardId), id));
  value = Math.max(value, cardKeywordValue(equipCard(unit), id));
  if (id === 'first_block' && hasCardKeyword(equipCard(unit), 'first_block')) value = Math.max(value, 1);
  if (id === 'block' && kind === 'unit' && equipCard(unit)?.grantBlockIfHelper && isHelperUnit(unit)) {
    value = Math.max(value, 1);
  }
  if (kind === 'unit' && (unit.grantedKeywords || []).includes(id)) value = Math.max(value, 1);
  return value;
}

function noteAllyEntered(state, seat, unit) {
  if (state.active !== seat || !unit) return;
  const p = state.players[seat];
  if (p.firstAllyEntered) return;
  p.firstAllyEntered = true;
  if (!leaderKit(state, seat).some((ef) => ef.op === 'grant_first_ally_pierce')) return;
  unit.grantedKeywords = [...new Set([...(unit.grantedKeywords || []), 'pierce'])];
  log(state, `${getCard(p.leaderId).name}の先陣で${getCard(unit.cardId).name}は貫通を得た`, [unit.cardId], seat);
}

function unitHasKeyword(unit, id, kind = 'unit') {
  if (id === 'lethal' && unit?.lethalTurn) return true;
  if (id === 'rush' && unit?.rushTurn) return true;
  return unitKeywordValue(unit, id, kind) > 0;
}

function wearerHasLethal(unit, kind = 'unit') {
  if (kind !== 'unit' || !unit) return false;
  return unitHasKeyword(unit, 'lethal', 'unit');
}

function unitHasSturdy(state, unit, kind = 'unit') {
  if (unitHasKeyword(unit, 'sturdy', kind)) return true;
  if (kind !== 'unit' || !unit) return false;
  const eq = equipCard(unit);
  if (eq?.grantSturdyIfKeyword && unitHasKeyword(unit, eq.grantSturdyIfKeyword, kind)) return true;
  if (eq?.grantSturdyIfScrap && state && scrapOf(state, seatOfUnit(state, unit)) >= eq.grantSturdyIfScrap) return true;
  const seat = state.players.findIndex((player) => player.board.some((item) => item.uid === unit.uid));
  if (seat < 0) return false;
  if (!leaderKit(state, seat).some((ef) => ef.trigger === 'aura' && ef.op === 'aura_block_sturdy')) return false;
  return unitHasKeyword(unit, 'block', 'unit');
}

function tempBonus(unit, key) {
  return (unit?.tempBuffs || []).reduce((sum, buff) => sum + (buff[key] || 0), 0);
}

function addBuff(unit, { atk = 0, hp = 0, duration = 'permanent' }) {
  if (!unit) return;
  if (duration === 'permanent' || duration == null) {
    unit.bonusAtk = (unit.bonusAtk || 0) + atk;
    unit.bonusHp = (unit.bonusHp || 0) + hp;
    return;
  }
  const turns = duration === 'turn' ? 1 : Number(duration) || 1;
  unit.tempBuffs = unit.tempBuffs || [];
  unit.tempBuffs.push({ atk, hp, turns });
}

function expireTempBuffs(state) {
  for (const player of state.players) {
    for (const unit of [player.leader, ...player.board]) {
      unit.tempBuffs = (unit.tempBuffs || [])
        .map((buff) => ({ ...buff, turns: buff.turns - 1 }))
        .filter((buff) => buff.turns > 0);
      unit.lethalTurn = false;
      unit.lethalImmuneTurns = Math.max(0, (unit.lethalImmuneTurns || 0) - 1);
      unit.lethalImmuneTurn = (unit.lethalImmuneTurns || 0) > 0;
      unit.extraAttacks = 0;
      unit.rushTurn = false;
      unit.enterStealthTurns = Math.max(0, (unit.enterStealthTurns || 0) - 1);
      if (unit.maxHpCap) unit.hpCapLifted = true;
      unit.maxHpCap = 0;
    }
  }
}

function auraAtkBonus(state, seat, unitUid) {
  let bonus = 0;
  for (const src of state.players[seat].board) {
    if (src.uid === unitUid) continue;
    for (const ef of getCard(src.cardId)?.effects || []) {
      if (ef.op === 'aura_ally_atk') bonus += ef.value || 0;
    }
  }
  return bonus;
}

function intimidatePenalty(state, seat) {
  const foe = state.players[opponentOf(seat)];
  const sources = [
    { unit: foe.leader, kind: 'leader' },
    ...foe.board.map((unit) => ({ unit, kind: 'unit' })),
  ];
  return sources.reduce((sum, src) => sum + (unitHasKeyword(src.unit, 'intimidate', src.kind) ? 1 : 0), 0);
}

export function computedAtk(state, seat, unit, kind) {
  const card = getCard(unit.cardId);
  const eq = equipCard(unit);
  let atk = (kind === 'leader' ? (card?.leaderAtk ?? card?.atk ?? 0) : (card?.atk || 0))
    + (unit.bonusAtk || 0)
    + tempBonus(unit, 'atk');
  if (kind === 'leader') {
    atk += leaderPassive(state, seat, 'leader_atk');
    atk += state.players[seat].allyDeathAtk || 0;
    const low = leaderKit(state, seat).find((ef) => ef.op === 'leader_atk_if_hp_at_most');
    if (low && unit.hp <= (low.need || 15)) atk += low.value || 1;
  }
  if (eq) {
    if (kind === 'leader' && eq.leaderAtk) atk += eq.leaderAtk;
    else atk += eq.atk || 0;
    atk += namedEquipBonus(eq, card, 'atk');
    atk += keywordEquipBonus(eq, unit, kind, 'atk');
    if (eq.helperAtk) {
      atk += Math.min(eq.helperAtkMax || eq.helperAtk, helperCount(state, seat) * eq.helperAtk);
    }
  }
  if (kind === 'unit') {
    atk += fieldCard(state)?.unitAtk || 0;
    atk += namedFieldBonus(state, card, 'atk', seat);
    atk += keywordFieldBonus(state, unit, 'atk');
    atk += auraAtkBonus(state, seat, unit.uid);
    atk += leaderAura(state, seat, 'aura_ally_atk');
    atk += helperAura(state, seat, unit, 'atk');
    atk += hecklerAura(state, seat, unit, 'atk');
    if (helperCount(state, seat) >= 3) {
      for (const src of state.players[seat].board) {
        for (const ef of getCard(src.cardId)?.effects || []) {
          if (ef.op === 'aura_ally_atk_if_helpers' && helperCount(state, seat) >= (ef.need || 3)) {
            atk += ef.value || 0;
          }
        }
      }
    }
    atk -= intimidatePenalty(state, seat);
    const foeSeat = opponentOf(seat);
    const lethalCut = leaderKit(state, foeSeat).find((ef) => ef.op === 'aura_foe_lethal_atk');
    if (lethalCut && unitHasKeyword(unit, 'lethal', 'unit')) atk -= lethalCut.value || 1;
    atk += seriesAtkBonus(state, seat, unit, kind);
  }
  if (kind === 'leader') atk += seriesAtkBonus(state, seat, unit, kind);
  return Math.max(0, atk);
}

function seriesAtkBonus(state, seat, unit, kind) {
  let bonus = 0;
  const field = fieldCard(state);
  if (kind === 'unit' && isStealthed(unit, state)) {
    for (const ef of field?.effects || []) {
      if (ef.op === 'stealth_atk') bonus += ef.value || -1;
    }
    bonus += leaderKit(state, seat)
      .filter((ef) => ef.op === 'aura_stealthed_atk')
      .reduce((sum, ef) => sum + (ef.value || 0), 0);
    const foe = state.players[opponentOf(seat)];
    for (const src of [foe.leader, ...foe.board]) {
      for (const ef of equipCard(src)?.effects || []) {
        if (ef.op === 'foe_stealth_atk') bonus -= ef.value || 1;
      }
    }
  }
  if (kind === 'unit') {
    for (const ef of getCard(unit.cardId)?.effects || []) {
      if (ef.op === 'atk_if_foe_field' && state.field && state.field.owner !== seat && fieldCard(state)) bonus += ef.value || 1;
      if (ef.op === 'atk_if_speech_banned' && speechBanned(state)) bonus += ef.value || 1;
      if (ef.op === 'atk_if_zentai' && fieldCard(state)?.id === 'zentai-kaigi') bonus += ef.value || 2;
    }
    for (const ef of field?.effects || []) {
      if (ef.op === 'lethal_atk' && unitHasKeyword(unit, 'lethal', 'unit')) bonus += ef.value || -1;
      if (ef.op === 'clamor_atk_cut' && clamorOf(state, seat) >= (ef.need || 5)) bonus -= ef.value || 1;
      if (ef.op === 'helper_heckler_stats' && (isHelperUnit(unit) || isHecklerUnit(unit))) bonus += ef.value || 1;
    }
  }
  if (kind === 'leader' && speechBanned(state)) {
    const ef = leaderKit(state, seat).find((item) => item.op === 'leader_atk_if_speech_banned');
    if (ef) bonus += ef.value || 1;
  }
  if (kind === 'leader' && equipBanned(state)) {
    const ef = leaderKit(state, seat).find((item) => item.op === 'leader_atk_if_equip_banned');
    if (ef) bonus += ef.value || 1;
  }
  return bonus;
}

function seriesHpBonus(state, seat, unit, kind) {
  let bonus = 0;
  if (kind !== 'unit') return 0;
  for (const ef of getCard(unit.cardId)?.effects || []) {
    if (ef.op === 'hp_if_field' && fieldCard(state)) bonus += ef.value || 1;
    if (ef.op === 'hp_if_kinkyu' && fieldCard(state)?.id === 'kinkyu-kaigi') bonus += ef.value || 2;
  }
  const eq = equipCard(unit);
  for (const ef of eq?.effects || []) {
    if (ef.op === 'hp_if_field' && fieldCard(state)) bonus += ef.value || 2;
  }
  if (fieldCard(state)) {
    const aura = leaderKit(state, seat).find((ef) => ef.op === 'aura_block_hp_if_field');
    if (aura && unitHasKeyword(unit, 'block')) bonus += aura.value || 1;
  }
  if (unitPlayLimit(state)) {
    const aura = leaderKit(state, seat).find((ef) => ef.op === 'aura_hp_if_unit_limit');
    if (aura) bonus += aura.value || 1;
  }
  for (const ef of fieldCard(state)?.effects || []) {
    if (ef.op === 'helper_heckler_stats' && (isHelperUnit(unit) || isHecklerUnit(unit))) bonus += ef.value || 1;
  }
  return bonus;
}

export function computedMaxHp(state, unit, kind) {
  if (unit?.maxHpCap) return Math.max(1, unit.maxHpCap);
  const card = getCard(unit.cardId);
  const eq = equipCard(unit);
  let hp = kind === 'leader'
    ? (card?.leaderHp || LEADER_HP_DEFAULT)
    : (card?.hp || 0);
  hp += unit.bonusHp || 0;
  hp += tempBonus(unit, 'hp');
  if (eq) {
    hp += eq.hp || 0;
    hp += namedEquipBonus(eq, card, 'hp');
    hp += keywordEquipBonus(eq, unit, kind, 'hp');
    if (eq.blockHp && unitHasKeyword(unit, 'block', kind)) hp += eq.blockHp;
    if (eq.keywordMark && eq.missHp && !unitHasKeyword(unit, eq.keywordMark, kind)) hp += eq.missHp;
  }
  if (kind === 'unit') {
    hp += fieldCard(state)?.unitHp || 0;
    const owner = state.players.findIndex((p) => p.board.some((u) => u.uid === unit.uid));
    hp += namedFieldBonus(state, card, 'hp', owner);
    hp += keywordFieldBonus(state, unit, 'hp');
    if (owner >= 0) {
      hp += leaderAura(state, owner, 'aura_ally_hp');
      hp += helperAura(state, owner, unit, 'hp');
      hp += hecklerAura(state, owner, unit, 'hp');
      hp += seriesHpBonus(state, owner, unit, 'unit');
      const field = fieldCard(state);
      for (const ef of field?.effects || []) {
        if (ef.op === 'ally_hp_if_helpers' && owner === state.field?.owner && helperCount(state, owner) >= (ef.need || 2)) {
          hp += ef.value || 0;
        }
      }
    }
  }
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
        if (!(unit.hpCapLifted && delta > 0)) unit.hp += delta;
        unit.hpCapLifted = false;
      }
      if (unit.hp > unit.maxHp) unit.hp = unit.maxHp;
      unit.atk = computedAtk(state, seat, unit, 'unit');
    }
  }
}

function maxAttacks(unit, kind, state = null, seat = null) {
  let base = 1;
  if (kind === 'leader') {
    if (state != null && seat != null) {
      const granted = leaderKit(state, seat).find((ef) => ef.op === 'leader_multi');
      if (granted) base = Math.max(base, granted.value || 2);
    }
  } else {
    base = Math.max(1, unitKeywordValue(unit, 'multi') || 1);
  }
  return base + (unit?.extraAttacks || 0);
}

function canAttackNow(state, seat, unit, kind) {
  if (computedAtk(state, seat, unit, kind) <= 0) return false;
  if ((unit.attacksUsed || 0) >= maxAttacks(unit, kind, state, seat)) return false;
  if (kind === 'leader') {
    if (fieldHasOp(state, 'ban_leader_attack') || fieldHasOp(state, 'nominate_attack')) return false;
    const rush = leaderKit(state, seat).some((ef) => ef.op === 'leader_keyword' && ef.keyword === 'rush');
    if (state.turn === 1 && seat === state.firstSeat && !rush) return false;
    return true;
  }
  if (fieldHasOp(state, 'nominate_attack')) {
    const ignores = (getCard(unit.cardId)?.effects || []).some((ef) => ef.op === 'ignore_nominate');
    const nominee = state.players[seat].nomineeUid;
    if (!ignores && nominee && nominee !== unit.uid) return false;
  }
  const scrapRush = equipCard(unit)?.grantRushIfScrap && scrapOf(state, seat) >= equipCard(unit).grantRushIfScrap;
  const helperRush = isHelperUnit(unit) && leaderKit(state, seat).some((ef) => ef.op === 'aura_helper_rush');
  if (unit.sick && !unitHasKeyword(unit, 'rush') && !scrapRush && !helperRush) return false;
  return true;
}

function openConfirm(state, actor, payload) {
  if (state.phase === 'over' || state.phase === 'leader_choice') return;
  state.phase = 'confirm';
  state.pending = {
    type: 'confirm',
    actor,
    responder: opponentOf(actor),
    notice: payload.notice || '',
    cards: (payload.cards || []).map((item) => (
      typeof item === 'string' ? { id: item, seat: actor } : item
    )),
    stack: payload.stack || [],
  };
}

function canRespondWithCounter(state, seat) {
  const top = state.pending?.stack?.at(-1);
  if (!top) return false;
  const p = state.players[seat];
  if (speechBanned(state)) return false;
  return p.hand.some((held) => {
    const card = getCard(held.cardId);
    return card?.type === 'speech' && card.timing === 'counter' && p.cost >= effectiveCost(state, seat, card, held.uid);
  });
}

function applyCounterEffects(state, seat, card, targetUid = null) {
  for (const ef of card.effects || []) {
    if (ef.op === 'counter_cancel') continue;
    if (ef.op === 'lethal_immune' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit') grantLethalImmune(state, info);
    }
    if (ef.op === 'counter_cancel_draw_if_scrap' && scrapOf(state, seat) >= (ef.need || 2)) drawCards(state, seat, 1);
    if ((ef.op === 'strip_foe_equip' || ef.op === 'strip_any_equip') && targetUid) stripEquip(state, targetUid, seat, 'strip');
    if (ef.op === 'counter_cancel_draw') drawCards(state, seat, 1);
    if (ef.op === 'counter_cancel_damage') {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 0);
    }
    if (ef.op === 'counter_cancel_heal') healLeader(state, seat, ef.value || 0);
    if (ef.op === 'counter_cancel_draw_if_hand' && state.players[seat].hand.length <= (ef.value || 5)) {
      drawCards(state, seat, 1);
    }
    if (ef.op === 'counter_cancel_draw_if_helpers' && helperCount(state, seat) >= (ef.need || 2)) {
      drawCards(state, seat, 1);
    }
    if (ef.op === 'counter_cancel_summon') {
      summonHelpers(state, seat, ef.tokenId || 'helper', speechSummons(state, seat, card, ef.value || 1));
    }
    if (ef.op === 'counter_cancel_draw_if_clamor' && clamorOf(state, seat) >= (ef.need || 3)) {
      drawCards(state, seat, 1);
    }
    if (ef.op === 'counter_cancel_damage_if_speech' && (state.players[seat].speechesThisTurn || 0) > 0) {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, speechDamage(state, seat, card, ef.value || 2));
    }
    if (ef.op === 'counter_cancel_summon_if_clamor' && clamorOf(state, seat) >= (ef.need || 4)) {
      summonHelpers(state, seat, ef.tokenId || 'yaji', speechSummons(state, seat, card, ef.value || 1));
    }
    if (ef.op === 'reveal_foe_stealth') revealOneStealth(state, seat);
    if (ef.op === 'damage_leader_if_field' && fieldCard(state)) {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
    }
  }
}

function fireSpeechTriggers(state, seat) {
  const player = state.players[seat];
  for (const unit of player.board) {
    for (const ef of getCard(unit.cardId)?.effects || []) {
      if (ef.trigger !== 'speech') continue;
      if (ef.op === 'draw') {
        if (player.speechListenUsed) continue;
        drawCards(state, seat, ef.value || 1);
        player.speechListenUsed = true;
      }
      if (ef.op === 'buff_self_atk') addBuff(unit, { atk: ef.value || 1, hp: 0, duration: state.active === seat ? 1 : 2 });
      if (ef.op === 'damage_leader_clamor') {
        if (unit.speechOnceUsed) continue;
        const dmg = clamorOf(state, seat) >= (ef.need || 5) ? (ef.high || 2) : (ef.value || 1);
        dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, dmg);
        unit.speechOnceUsed = true;
      }
    }
    const eq = equipCard(unit);
    for (const ef of eq?.effects || []) {
      if (ef.trigger !== 'speech') continue;
      if (ef.op === 'buff_self_atk') addBuff(unit, { atk: ef.value || 1, hp: 0, duration: 'turn' });
      if (unit.equipSpeechUsed) continue;
      if (ef.op === 'draw') {
        drawCards(state, seat, ef.value || 1);
        unit.equipSpeechUsed = true;
      }
      if (ef.op === 'damage_enemy_leader') {
        dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
        unit.equipSpeechUsed = true;
      }
    }
  }
  const leaderEquip = equipCard(player.leader);
  for (const ef of leaderEquip?.effects || []) {
    if (ef.trigger !== 'speech') continue;
    if (ef.op === 'buff_self_atk') addBuff(player.leader, { atk: ef.value || 1, hp: 0, duration: 'turn' });
    if (player.leader.equipSpeechUsed) continue;
    if (ef.op === 'draw') {
      drawCards(state, seat, ef.value || 1);
      player.leader.equipSpeechUsed = true;
    }
    if (ef.op === 'damage_enemy_leader') {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
      player.leader.equipSpeechUsed = true;
    }
  }
  if (!player.speechLeaderHealUsed) {
    const heal = leaderKit(state, seat).find((ef) => ef.trigger === 'speech' && ef.op === 'heal_leader');
    if (heal) {
      healLeader(state, seat, heal.value || 1);
      player.speechLeaderHealUsed = true;
    }
  }
  const foe = state.players[opponentOf(seat)];
  for (const unit of [foe.leader, ...foe.board]) {
    const eq = equipCard(unit);
    for (const ef of eq?.effects || []) {
      if (ef.trigger !== 'foe_speech' || ef.op !== 'heal_self') continue;
      if ((unit.foeSpeechUsed || 0) >= (ef.limit || 1)) continue;
      unit.hp = Math.min(unit.maxHp, unit.hp + (ef.value || 1));
      unit.foeSpeechUsed = (unit.foeSpeechUsed || 0) + 1;
    }
  }
  const field = fieldCard(state);
  const fieldEf = (field?.effects || []).find((item) => item.trigger === 'speech' && item.op === 'summon' && item.tokenId === 'yaji');
  if (fieldEf && state.field?.owner === seat && !player.hecklerSpeechUsed) {
    player.hecklerSpeechUsed = true;
    summonHelpers(state, seat, 'yaji', fieldEf.value || 1);
  }
}

function noteSpeechUsed(state, seat) {
  const player = state.players[seat];
  fireSpeechTriggers(state, seat);
  player.clamor = (player.clamor || 0) + 1;
  player.speechesThisTurn = (player.speechesThisTurn || 0) + 1;
  applyLeaderEffects(state, seat, 'speech');
  applyLeaderEffects(state, opponentOf(seat), 'foe_speech');
  if (fieldHasOp(state, 'foe_draw')) drawCards(state, opponentOf(seat), 1);
  if (fieldHasOp(state, 'gain_clamor_both')) {
    state.players[opponentOf(seat)].clamor = (state.players[opponentOf(seat)].clamor || 0) + 1;
  }
}

function resolveStackTop(state) {
  const stack = state.pending?.stack || [];
  const top = stack.pop();
  if (!top) return;
  if (top.kind === 'speech') {
    resolveSpeech(state, top.seat, getCard(top.cardId), top.targetUid, top);
    return;
  }
  applyCounterEffects(state, top.seat, getCard(top.cardId), top.targetUid);
  noteSpeechUsed(state, top.seat);
  if (state.phase === 'leader_choice' || state.phase === 'look' || state.phase === 'over') return;
  const cancelled = stack.pop();
  if (cancelled) {
    log(state, `「${getCard(cancelled.cardId).name}」は無効になった`, [cancelled.cardId], cancelled.seat);
  }
  if (stack.length) resolveStackTop(state);
  else afterChange(state);
}

function finishConfirm(state) {
  const pending = state.pending;
  state.pending = null;
  if (pending?.stack?.length) {
    state.pending = pending;
    resolveStackTop(state);
    if (state.phase !== 'leader_choice' && state.phase !== 'look') state.pending = null;
  }
  if (state.phase === 'over') return;
  if (state.phase === 'leader_choice' || state.phase === 'look') return;
  if (pending?.resume === 'end_turn') {
    startTurn(state, opponentOf(pending.actor));
    return;
  }
  state.phase = 'main';
}

function isStealthed(unit, state = null) {
  if (!unit || unit.stealthBroken) return false;
  if (unit.grantedStealth) return true;
  if (unitHasKeyword(unit, 'stealth')) return true;
  if ((unit.enterStealthTurns || 0) > 0) return true;
  return false;
}

function grantEnterStealth(state, unit) {
  if (!fieldHasOp(state, 'enter_stealth')) return;
  unit.enterStealthTurns = state.active === state.field?.owner ? 2 : 1;
}

function grantLethalImmune(state, info) {
  info.unit.lethalImmuneTurns = state.active === info.seat ? 2 : 1;
  info.unit.lethalImmuneTurn = true;
}

function livingBoard(player) {
  return (player?.board || []).filter((unit) => unit.hp > 0);
}

function stealthWallOpen(state, board) {
  return board.length > 0
    && board.every((unit) => isStealthed(unit, state))
    && board.some((unit) => unitHasKeyword(unit, 'block'));
}

function breakStealth(state, unit, seat) {
  if (!unit || !isStealthed(unit, state)) return false;
  unit.stealthBroken = true;
  log(state, `${getCard(unit.cardId).name}の潜伏が解けた`, [{ cardId: unit.cardId, seat }], seat);
  applyLeaderEffects(state, seat, 'ally_stealth_lost', { unit });
  applyLeaderEffects(state, opponentOf(seat), 'foe_stealth_lost', { unit, unitSeat: seat });
  return true;
}

function revealOneStealth(state, seat) {
  const foe = state.players[opponentOf(seat)];
  const target = livingBoard(foe).find((unit) => isStealthed(unit, state));
  if (target) breakStealth(state, target, opponentOf(seat));
}

function discardLast(state, seat) {
  const p = state.players[seat];
  if (!p?.hand.length) return null;
  const discarded = p.hand.pop();
  addToGrave(p, discarded.cardId);
  noteClamorCard(state, seat, discarded.cardId);
  noteScrapCard(state, seat, discarded.cardId);
  log(state, `${p.name}が${getCard(discarded.cardId).name}を捨てた`, [discarded.cardId], seat);
  return discarded;
}

function buryField(state) {
  if (!state.field) return false;
  const owner = state.field.owner;
  const cardId = state.field.cardId;
  addToGrave(state.players[owner], cardId);
  log(state, `${getCard(cardId).name}を墓地へ送った`, [{ cardId, seat: owner }], owner);
  state.field = null;
  state.fieldSilenceTurn = null;
  return true;
}

function returnFieldToHand(state) {
  if (!state.field) return false;
  const owner = state.field.owner;
  const cardId = state.field.cardId;
  const p = state.players[owner];
  state.field = null;
  state.fieldSilenceTurn = null;
  if (p.hand.length >= MAX_HAND) {
    addToGrave(p, cardId);
    log(state, `${p.name}の手札がいっぱいで${getCard(cardId).name}を戻せなかった`, [cardId], owner);
  } else {
    p.hand.push({ uid: nextUid(), cardId });
    log(state, `${p.name}が${getCard(cardId).name}を手札に戻した`, [cardId], owner);
  }
  return true;
}

function fireFieldWatchers(state, seat, trigger) {
  const p = state.players[seat];
  for (const unit of [p.leader, ...p.board]) {
    const sources = [
      ...(unit === p.leader ? [] : (getCard(unit.cardId)?.effects || [])),
      ...(equipCard(unit)?.effects || []),
    ];
    for (const ef of sources) {
      if (ef.trigger !== trigger) continue;
      if (ef.op === 'buff_self_atk') addBuff(unit, { atk: ef.value || 1, hp: 0, duration: 'turn' });
      if (ef.op === 'draw') drawCards(state, seat, ef.value || 1);
      if (ef.op === 'damage_enemy_leader') {
        if (ef.limit && unit.fieldOverwriteUsed) continue;
        if (ef.limit) unit.fieldOverwriteUsed = true;
        dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
      }
    }
  }
}

function applySeriesFieldPlayed(state, seat, card, replaced) {
  for (const ef of card.effects || []) {
    if (ef.trigger === 'on_play' && ef.op === 'both_discard_draw') {
      for (let side = 0; side < 2; side++) {
        discardLast(state, side);
        drawCards(state, side, ef.value || 2);
      }
    }
  }
  applyLeaderEffects(state, seat, 'ally_field', { card });
  applyLeaderEffects(state, opponentOf(seat), 'foe_field', { card });
  fireFieldWatchers(state, seat, 'ally_field');
  fireFieldWatchers(state, opponentOf(seat), 'foe_field');
  if (replaced) {
    applyLeaderEffects(state, 0, 'field_overwrite', { card });
    applyLeaderEffects(state, 1, 'field_overwrite', { card });
    fireFieldWatchers(state, 0, 'field_overwrite');
    fireFieldWatchers(state, 1, 'field_overwrite');
  }
}

function playFieldFromHand(state, seat, handUid) {
  const p = state.players[seat];
  const index = p.hand.findIndex((item) => item.uid === handUid);
  if (index < 0) return false;
  const card = getCard(p.hand[index].cardId);
  if (card?.type !== 'field') return false;
  p.hand.splice(index, 1);
  const replaced = Boolean(state.field);
  if (state.field) {
    addToGrave(state.players[state.field.owner], state.field.cardId);
    log(state, `${getCard(state.field.cardId).name}が上書きされた`, [{ cardId: state.field.cardId, seat: state.field.owner }], state.field.owner);
  }
  state.field = { cardId: card.id, owner: seat };
  state.fieldSilenceTurn = null;
  p.playedFieldThisTurn = true;
  log(state, `${p.name}がフィールド「${card.name}」を出した`, [card.id], seat);
  applySeriesFieldPlayed(state, seat, card, replaced);
  return true;
}

function applySeriesPlayHooks(state, seat, card, unit) {
  if (unit?.hp > 0 && fieldHasOp(state, 'damage_played_unit')) {
    dealDamage(state, { unit, kind: 'unit' }, 1);
  }
  if (card?.type === 'character' && fieldHasOp(state, 'foe_summon_on_play')) {
    summonHelpers(state, opponentOf(seat), 'helper', 1);
  }
}

function queueSeriesOffer(state, pending) {
  state.seriesOffers = state.seriesOffers || [];
  state.seriesOffers.push(pending);
}

function flushSeriesOffers(state) {
  if (state.phase === 'leader_choice' || state.phase === 'over') return false;
  const next = (state.seriesOffers || []).shift();
  if (!next) return false;
  return offerLeaderPick(state, next);
}

function offerSeriesPlayChoices(state, seat, card, unit, confirm) {
  const p = state.players[seat];
  for (const ef of card.effects || []) {
    if (ef.trigger && ef.trigger !== 'on_play') continue;
    if (ef.op === 'optional_return_field' && state.field) {
      queueSeriesOffer(state, {
        seat, op: ef.op, mode: 'optional',
        prompt: '場のフィールドを持ち主の手札に戻しますか。',
        resume: { confirm },
      });
    }
    if (ef.op === 'optional_play_field' && !state.field) {
      const targets = p.hand.filter((held) => getCard(held.cardId)?.type === 'field').map((held) => held.uid);
      if (targets.length) {
        queueSeriesOffer(state, {
          seat, op: ef.op, mode: 'optional', targets,
          prompt: '手札のフィールドをコストを払わずに出しますか。',
          resume: { confirm },
        });
      }
    }
    if (ef.op === 'bury_then_play_field') {
      const targets = p.hand.filter((held) => getCard(held.cardId)?.type === 'field').map((held) => held.uid);
      if (targets.length) {
        queueSeriesOffer(state, {
          seat, op: 'optional_play_field', mode: 'optional', targets,
          prompt: '手札のフィールドをコストを払わずに出しますか。',
          resume: { confirm },
        });
      }
    }
  }
  flushSeriesOffers(state);
}

function offerSeriesEquipChoices(state, seat, card, confirm) {
  if ((card.effects || []).some((ef) => ef.op === 'optional_return_field') && state.field) {
    queueSeriesOffer(state, {
      seat, op: 'optional_return_field', mode: 'optional',
      prompt: '場のフィールドを持ち主の手札に戻しますか。',
      resume: { confirm },
    });
    flushSeriesOffers(state);
  }
}

function offerSeriesStartChoices(state, seat) {
  const p = state.players[seat];
  const field = fieldCard(state);
  if ((field?.effects || []).some((ef) => ef.op === 'optional_bury_field_draw') && state.field) {
    queueSeriesOffer(state, {
      seat, op: 'optional_bury_field_draw', mode: 'optional', value: 2,
      prompt: '場のフィールドを墓地へ送ってカードを2枚引きますか。',
      resume: { kind: 'start_turn', seat },
    });
  }
  const oshima = leaderKit(state, seat).find((ef) => ef.op === 'optional_return_foe_field');
  if (oshima && state.field && state.field.owner !== seat && (p.leaderOnce?.oshimaReturn || 0) < (oshima.limit || 2)) {
    queueSeriesOffer(state, {
      seat, op: 'optional_return_foe_field', mode: 'optional',
      prompt: '相手のフィールドを持ち主の手札に戻しますか。',
      resume: { kind: 'start_turn', seat },
    });
  }
  flushSeriesOffers(state);
}

function applySeriesEndTurn(state, seat) {
  const p = state.players[seat];
  for (const unit of state.players[opponentOf(seat)].board) {
    for (const ef of getCard(unit.cardId)?.effects || []) {
      if (ef.trigger === 'foe_end_turn' && ef.op === 'reveal_foe_stealth') revealOneStealth(state, opponentOf(seat));
    }
  }
  for (const unit of p.board) {
    for (const ef of getCard(unit.cardId)?.effects || []) {
      if (ef.trigger !== 'end_turn') continue;
      if (ef.op === 'heal_leader_if_stealthed' && isStealthed(unit, state)) healLeader(state, seat, ef.value || 1);
      if (ef.op === 'heal_leader_if_field' && fieldCard(state)) healLeader(state, seat, ef.value || 1);
      if (ef.op === 'reveal_foe_stealth') revealOneStealth(state, seat);
    }
    for (const ef of equipCard(unit)?.effects || []) {
      if (ef.trigger === 'end_turn' && ef.op === 'heal_leader_if_own_field' && state.field?.owner === seat && fieldCard(state)) {
        healLeader(state, seat, ef.value || 1);
      }
    }
  }
  for (const ef of equipCard(p.leader)?.effects || []) {
    if (ef.trigger === 'end_turn' && ef.op === 'heal_leader_if_own_field' && state.field?.owner === seat && fieldCard(state)) {
      healLeader(state, seat, ef.value || 1);
    }
  }
}

function handFields(player, exceptUid = null) {
  return (player?.hand || []).filter((held) => held.uid !== exceptUid && getCard(held.cardId)?.type === 'field');
}

function dealDamage(state, targetInfo, amount) {
  state.damageCalculated = false;
  if (amount <= 0) return 0;
  const { unit } = targetInfo;
  if (unit.firstBlock) {
    unit.firstBlock = false;
    const seat = seatOfUnit(state, unit);
    log(state, `${getCard(unit.cardId).name}は傘でダメージを防いだ`, [{ cardId: unit.cardId, seat }], seat);
    const blocked = equipCard(unit);
    if (blocked?.blockAtk) {
      const owner = seatOfUnit(state, unit);
      addBuff(unit, { atk: blocked.blockAtk, hp: 0, duration: state.active === owner ? 1 : 2 });
    }
    return 0;
  }
  state.damageCalculated = true;
  let dealt = amount;
  if (unitHasSturdy(state, unit, targetInfo.kind)) {
    dealt = Math.max(0, dealt - 1);
  }
  if (targetInfo.kind === 'unit' && isStealthed(unit, state)) {
    const guard = (equipCard(unit)?.effects || []).find((ef) => ef.op === 'stealth_guard');
    if (guard) dealt = Math.max(0, dealt - (guard.value || 1));
  }
  if (state.field && state.field.owner !== seatOfUnit(state, unit) && fieldCard(state)) {
    const key = (equipCard(unit)?.effects || []).find((ef) => ef.op === 'guard_if_foe_field');
    if (key) dealt = Math.max(0, dealt - (key.value || 1));
  }
  if (targetInfo.kind === 'unit') {
    const owner = seatOfUnit(state, unit);
    if (owner >= 0 && unitHasKeyword(unit, 'lethal', 'unit')) {
      const guard = leaderKit(state, owner).find((ef) => ef.op === 'lethal_guard');
      if (guard) dealt = Math.max(0, dealt - (guard.value || 1));
    }
    if (
      owner >= 0
      && state.speechDamage
      && leaderKit(state, owner).some((ef) => ef.op === 'speech_guard_if_block')
      && state.players[owner].board.some((ally) => unitHasKeyword(ally, 'block'))
    ) {
      return 0;
    }
  }
  if (targetInfo.kind === 'leader') {
    const seat = state.players.findIndex((p) => p.leader.uid === unit.uid);
    if (seat >= 0) dealt = Math.max(0, dealt - leaderPassive(state, seat, 'leader_guard'));
    if (seat >= 0 && leaderPassive(state, seat, 'leader_guard_if_block') && state.players[seat].board.some((unit) => unitHasKeyword(unit, 'block'))) {
      dealt = Math.max(0, dealt - leaderPassive(state, seat, 'leader_guard_if_block'));
    }
    const field = fieldCard(state);
    for (const ef of field?.effects || []) {
      if (ef.op === 'leader_guard_if_helpers' && seat >= 0 && helperCount(state, seat) >= (ef.need || 2)) {
        dealt = Math.max(0, dealt - (ef.value || 1));
      }
    }
  }
  if (dealt <= 0) return 0;
  const nextHp = unit.hp - dealt;
  const survive = equipCard(unit);
  if (nextHp <= 0 && survive?.surviveOnce && !unit.helmetUsed) {
    unit.helmetUsed = true;
    unit.hp = 1;
    const seat = seatOfUnit(state, unit);
    log(state, `${getCard(unit.cardId).name}はヘルメットで体力1残った`, [{ cardId: unit.cardId, seat }], seat);
    return dealt;
  }
  unit.hp = Math.max(0, nextHp);
  return dealt;
}

function healLeader(state, seat, amount) {
  if (amount <= 0) return;
  const leader = state.players[seat].leader;
  leader.hp = Math.min(leader.maxHp, leader.hp + amount);
}

function destroyDead(state) {
  const deaths = [];
  for (let seat = 0; seat < 2; seat++) {
    const p = state.players[seat];
    const remain = [];
    for (const unit of p.board) {
      if (unit.hp > 0) {
        remain.push(unit);
        continue;
      }
      const card = getCard(unit.cardId);
      const equipped = equipCard(unit);
      log(state, `${card.name}が退場した`, [card.id], seat);
      if (!card?.token) addToGrave(p, unit.cardId);
      if (unit.equip) {
        const bag = equipped?.effects?.some((ef) => ef.trigger === 'death' && ef.op === 'return_equip');
        if (bag && !p.bagReturned && p.hand.length < MAX_HAND) {
          const cardId = unit.equip.cardId;
          unit.equip = null;
          p.hand.push({ uid: nextUid(), cardId });
          p.bagReturned = true;
          log(state, `${card.name}のかばんが手札に戻った`, [cardId], seat);
          noteEquipLeft(state, seat, 'death');
        } else {
          removeEquip(state, unit, seat, seat, 'death');
        }
      }
      deaths.push({ seat, helper: isHelperUnit(unit), equipped });
      for (const ef of [...(card.effects || []), ...(equipped?.effects || [])]) {
        if (ef.trigger !== 'death') continue;
        if (ef.op === 'draw') drawCards(state, seat, ef.value || 1);
        if (ef.op === 'damage_enemy_leader') {
          dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 0);
        }
      }
      applyLeaderEffects(state, seat, 'ally_death', { lethal: unitHasKeyword(unit, 'lethal', 'unit'), helper: isHelperUnit(unit), deadUid: unit.uid });
      if (isHelperUnit(unit)) applyLeaderEffects(state, seat, 'helper_death', { helper: true, deadUid: unit.uid });
      if (isHecklerUnit(unit)) applyLeaderEffects(state, seat, 'heckler_death');
    }
    p.board = remain;
  }
  for (const death of deaths) {
    if (death.equipped?.effects?.some((ef) => ef.trigger === 'death' && ef.op === 'summon')) {
      const ef = death.equipped.effects.find((item) => item.trigger === 'death' && item.op === 'summon');
      summonHelpers(state, death.seat, ef.tokenId || 'helper', ef.value || 1);
    }
    if (!death.helper) continue;
    const p = state.players[death.seat];
    for (const unit of p.board) {
      const ef = (getCard(unit.cardId)?.effects || []).find((item) => item.trigger === 'helper_death' && item.op === 'summon');
      if (!ef || unit.refillUsed) continue;
      unit.refillUsed = true;
      summonHelpers(state, death.seat, ef.tokenId || 'helper', ef.value || 1);
      break;
    }
  }
}

function checkWinner(state) {
  if (state.phase === 'over') return;
  const a = state.players[0].leader.hp;
  const b = state.players[1].leader.hp;
  if (a <= 0 && b <= 0) {
    state.phase = 'over';
    state.winner = null;
    log(state, '両者のリーダーが倒れた。引き分け');
    return;
  }
  if (a <= 0) {
    state.phase = 'over';
    state.winner = 1;
    log(state, `${state.players[1].name}の勝ち`, [], 1);
  } else if (b <= 0) {
    state.phase = 'over';
    state.winner = 0;
    log(state, `${state.players[0].name}の勝ち`, [], 0);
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
  p.cost = Math.min(MAX_COST, p.maxCost + (p.watchCarry || 0));
  p.watchCarry = 0;
  p.leader.attacksUsed = 0;
  p.leader.extraAttackUsed = false;
  p.leader.bellUsed = false;
  p.faceBonusUsed = false;
  p.playedUnits = 0;
  p.nomineeUid = null;
  p.playedFieldThisTurn = false;
  for (const player of state.players) player.attackedThisTurn = false;
  p.speechSummonUsed = false;
  p.speechesThisTurn = 0;
  p.speechListenUsed = false;
  p.speechLeaderHealUsed = false;
  p.hecklerSpeechUsed = false;
  p.firstSpeechUsed = false;
  p.nextSpeechCut = 0;
  p.nextSpeechHalfCut = 0;
  p.handSpeechCuts = {};
  p.handEquipCuts = {};
  p.lethalKillThisTurn = false;
  p.lethalKillsThisTurn = 0;
  p.equipLeftThisTurn = false;
  p.lethalFieldHealUsed = false;
  p.fieldScrapUsed = false;
  p.fieldStripUsed = false;
  p.scrapBuffUsed = false;
  for (const player of state.players) {
    player.leaderPingUsed = false;
    player.lethalDeathDrawUsed = false;
    player.graveScrapUsed = false;
    player.leaderOnce = {};
  }
  p.leader.overwriteUsed = false;
  p.leader.scrapSpendUsed = 0;
  p.leader.equipLeaveDrawUsed = false;
  p.firstAllyEntered = false;
  p.firstRushAttackBuffUsed = false;
  for (const player of state.players) player.leader.allyDeathDrawUsed = 0;
  for (const player of state.players) {
    for (const unit of [player.leader, ...player.board]) {
      unit.speechOnceUsed = false;
      unit.equipSpeechUsed = false;
      unit.foeSpeechUsed = 0;
      unit.equipLeaveDrawUsed = false;
      unit.equipLeaveHealUsed = false;
      unit.scrapSpendUsed = 0;
      unit.extraAttackSpendUsed = false;
      unit.fieldOverwriteUsed = false;
      unit.rushTurn = false;
    }
  }
  for (const unit of p.board) {
    unit.sick = false;
    unit.attacksUsed = 0;
    unit.refillUsed = false;
    unit.bellUsed = false;
  }
  log(state, `${p.name}のターン（コスト${p.cost}）`, [], seat);
  const field = fieldCard(state);
  for (const ef of field?.effects || []) {
    if (ef.trigger === 'start_turn' && ef.op === 'heal_active_leader') {
      p.leader.hp = Math.min(p.leader.maxHp, p.leader.hp + (ef.value || 0));
    }
    if (ef.trigger === 'start_turn' && ef.op === 'heal_active_leader_named') {
      let amount = ef.value || 0;
      if (allyCharacters(p).some((unit) => nameHasMark(getCard(unit.cardId), ef.mark || '田'))) amount += ef.bonus || 0;
      healLeader(state, seat, amount);
    }
    if (ef.trigger === 'start_turn' && ef.op === 'summon_if_helpers_below' && helperCount(state, seat) < (ef.need || 3)) {
      summonHelpers(state, seat, ef.tokenId || 'helper', ef.value || 1);
    }
    if (ef.trigger === 'start_turn' && ef.op === 'draw_if_clamor_at_least' && clamorOf(state, seat) >= (ef.need || 4)) {
      drawCards(state, seat, ef.value || 1);
    }
    if (ef.trigger === 'start_turn' && ef.op === 'spend_return_grave_equip' && state.field?.owner === seat && scrapOf(state, seat) >= (ef.need || 1)) {
      if (graveEquips(p).length && spendScrap(state, seat, ef.need || 1)) returnGraveEquips(state, seat, {}, ef.value || 1);
    }
    if (ef.trigger === 'start_turn' && ef.op === 'draw_then_discard_if_hand') {
      drawCards(state, seat, ef.value || 1);
      if (p.hand.length >= (ef.need || 7)) discardLast(state, seat);
    }
    if (ef.trigger === 'start_turn' && ef.op === 'gain_cost') {
      p.cost = Math.min(MAX_COST, p.cost + (ef.value || 1));
    }
  }
  const replaceDraw = leaderKit(state, seat).some((ef) => ef.trigger === 'start_turn' && ef.op === 'look_top');
  if (!replaceDraw) drawCards(state, seat, 1);
  if (state.phase === 'over') return;
  applyLeaderEffects(state, seat, 'start_turn', { resume: { kind: 'start_turn', seat } });
  applyLeaderEffects(state, opponentOf(seat), 'foe_start_turn', { resume: { kind: 'start_turn', seat } });
  applyEquipStartTurn(state, seat);
  offerSeriesStartChoices(state, seat);
  afterChange(state);
}

function applyEquipStartTurn(state, seat) {
  const p = state.players[seat];
  for (const unit of [p.leader, ...p.board]) {
    for (const ef of equipCard(unit)?.effects || []) {
      if (ef.trigger !== 'start_turn') continue;
      if (ef.op === 'heal_self') unit.hp = Math.min(unit.maxHp, unit.hp + (ef.value || 1));
      if (ef.op === 'draw_if_hand_at_most' && p.hand.length <= (ef.value || 4)) {
        drawCards(state, seat, 1);
      }
      if (ef.op === 'draw_if_scrap_at_least' && scrapOf(state, seat) >= (ef.need || 3)) {
        drawCards(state, seat, ef.value || 1);
      }
      if (ef.op === 'return_grave_equip_if_no_hand' && !handHasEquip(p)) {
        returnGraveEquips(state, seat, {}, ef.value || 1);
      }
    }
  }
}

function legalTargets(state, seat, card, need = card?.needsTarget) {
  const me = state.players[seat];
  const foe = state.players[opponentOf(seat)];
  if (!need) return [];
  if (need === 'ally') return [me.leader.uid, ...me.board.map((u) => u.uid)];
  if (need === 'ally_unit') return allyCharacters(me).map((u) => u.uid);
  if (need === 'ally_stealthed') return allyCharacters(me).filter((unit) => isStealthed(unit, state)).map((unit) => unit.uid);
  if (need === 'ally_helper') return me.board.filter((u) => isHelperUnit(u)).map((u) => u.uid);
  if (need === 'ally_heckler') return me.board.filter((u) => isHecklerUnit(u)).map((u) => u.uid);
  if (need === 'enemy_unit') return allyCharacters(foe).map((u) => u.uid);
  if (need === 'any_unit') return [...allyCharacters(me), ...allyCharacters(foe)].map((u) => u.uid);
  if (need === 'any_equip') return equippedUnits(state).map((item) => item.unit.uid);
  if (need === 'foe_equip') {
    return equippedUnits(state).filter((item) => item.seat !== seat).map((item) => item.unit.uid);
  }
  if (need === 'lethal_ally') return allyCharacters(me).filter((unit) => wearerHasLethal(unit)).map((unit) => unit.uid);
  if (need === 'damaged_unit') {
    return [...allyCharacters(me), ...allyCharacters(foe)].filter((u) => u.hp < u.maxHp).map((u) => u.uid);
  }
  return [];
}

function speechDamage(state, seat, card, amount) {
  const base = amount || 0;
  if (card?.type !== 'speech') return base;
  return base + speechBonus(state, seat);
}

function speechSummons(state, seat, card, count) {
  const base = count || 0;
  if (card?.type !== 'speech') return base;
  return base + speechBonus(state, seat);
}

function applyOps(state, seat, card, targetUid, extra = {}) {
  const foeSeat = opponentOf(seat);
  for (const ef of card.effects || []) {
    if (ef.trigger && ef.trigger !== 'on_play' && card.type === 'character') continue;
    if (ef.op === 'draw') drawCards(state, seat, ef.value || 1);
    if (ef.op === 'damage_enemy_leader') {
      dealDamage(state, { unit: state.players[foeSeat].leader, kind: 'leader' }, speechDamage(state, seat, card, ef.value || 0));
    }
    if (ef.op === 'heal_leader') healLeader(state, seat, ef.value || 0);
    if (ef.op === 'heal_ally_units') {
      for (const unit of allyCharacters(state.players[seat])) {
        unit.hp = Math.min(unit.maxHp, unit.hp + (ef.value || 0));
      }
    }
    if (ef.op === 'damage_enemy_units') {
      for (const unit of allyCharacters(state.players[foeSeat])) {
        dealDamage(state, { unit, kind: 'unit' }, ef.value || 0);
      }
    }
    if (ef.op === 'gain_cost') {
      const p = state.players[seat];
      p.cost = Math.min(p.maxCost, p.cost + (ef.value || 0));
    }
    if (ef.op === 'buff_target' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit') {
        addBuff(info.unit, { atk: ef.atk || 0, hp: ef.hp || 0, duration: ef.duration || 'permanent' });
      }
    }
    if (ef.op === 'buff_ally_units') {
      for (const unit of allyCharacters(state.players[seat])) {
        addBuff(unit, { atk: ef.atk || 0, hp: ef.hp || 0, duration: ef.duration || 'permanent' });
      }
    }
    if (ef.op === 'buff_named_units') {
      for (const unit of allyCharacters(state.players[seat])) {
        if (!nameHasMark(getCard(unit.cardId), ef.mark || '田')) continue;
        addBuff(unit, { atk: ef.atk || 0, hp: ef.hp || 0, duration: ef.duration || 'permanent' });
      }
    }
    if (ef.op === 'debuff_named_enemy_units') {
      for (const unit of allyCharacters(state.players[foeSeat])) {
        if (!nameHasMark(getCard(unit.cardId), ef.mark)) continue;
        addBuff(unit, { atk: -(ef.atk || 0), hp: -(ef.hp || 0), duration: ef.duration || 'turn' });
      }
    }
    if (ef.op === 'buff_keyword_units') {
      for (const unit of allyCharacters(state.players[seat])) {
        if (!unitHasKeyword(unit, ef.keyword)) continue;
        addBuff(unit, { atk: ef.atk || 0, hp: ef.hp || 0, duration: ef.duration || 'permanent' });
      }
    }
    if (ef.op === 'debuff_keyword_enemy_units') {
      for (const unit of allyCharacters(state.players[foeSeat])) {
        if (!unitHasKeyword(unit, ef.keyword)) continue;
        addBuff(unit, { atk: -(ef.atk || 0), hp: -(ef.hp || 0), duration: ef.duration || 'turn' });
      }
    }
    if (ef.op === 'buff_if_named' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit') {
        const named = nameHasMark(getCard(info.unit.cardId), ef.mark || '田');
        addBuff(info.unit, named
          ? { atk: ef.namedAtk || 0, hp: ef.namedHp || 0, duration: ef.duration || 'turn' }
          : { atk: ef.atk || 0, hp: ef.hp || 0, duration: ef.duration || 'turn' });
      }
    }
    if (ef.op === 'silence_atk' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit') {
        const current = computedAtk(state, info.seat, info.unit, 'unit');
        addBuff(info.unit, { atk: -current, hp: 0, duration: ef.duration || 'turn' });
      }
    }
    if (ef.op === 'draw_by_hand') {
      const p = state.players[seat];
      const n = p.hand.length <= (ef.value || 4) ? (ef.drawLow || 2) : (ef.drawHigh || 1);
      drawCards(state, seat, n);
    }
    if (ef.op === 'draw_if_named_ally') {
      const hasNamed = allyCharacters(state.players[seat]).some((unit) => nameHasMark(getCard(unit.cardId), ef.mark || '田'));
      if (hasNamed) drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'summon') summonHelpers(state, seat, ef.tokenId || 'helper', speechSummons(state, seat, card, ef.value || 1));
    if (ef.op === 'draw_if_helper' && helperCount(state, seat) > 0) drawCards(state, seat, ef.value || 1);
    if (ef.op === 'draw_per_helper') {
      const drawn = Math.min(ef.max || 2, helperCount(state, seat) * (ef.value || 1));
      if (drawn) drawCards(state, seat, drawn);
    }
    if (ef.op === 'damage_target_if_helpers' && helperCount(state, seat) >= (ef.need || 2) && targetUid) {
      const info = findUnit(state, targetUid);
      if (info) dealDamage(state, info, ef.value || 0);
    }
    if (ef.op === 'heal_leader_if_helper' && helperCount(state, seat) > 0) healLeader(state, seat, ef.value || 0);
    if (ef.op === 'sacrifice_helper_damage' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit' && info.seat === seat && isHelperUnit(info.unit)) {
        dismissUnit(state, seat, info.unit);
        dealDamage(state, { unit: state.players[foeSeat].leader, kind: 'leader' }, ef.value || 0);
      }
    }
    if (ef.op === 'buff_helpers') {
      for (const unit of state.players[seat].board) {
        if (!isHelperUnit(unit)) continue;
        addBuff(unit, { atk: ef.atk || 0, hp: ef.hp || 0, duration: ef.duration || 'turn' });
      }
    }
    if (ef.op === 'buff_helpers_rally') {
      const extra = helperCount(state, seat) >= (ef.need || 3) ? (ef.extraAtk || 0) : 0;
      for (const unit of state.players[seat].board) {
        if (!isHelperUnit(unit)) continue;
        addBuff(unit, { atk: (ef.atk || 0) + extra, hp: ef.hp || 0, duration: 'permanent' });
      }
    }
    if (ef.op === 'summon_draw_if_helper') {
      const hadHelper = helperCount(state, seat) > 0;
      summonHelpers(state, seat, ef.tokenId || 'helper', ef.value || 1);
      if (hadHelper) drawCards(state, seat, 1);
    }
    if (ef.op === 'damage_leader_per_helper') {
      const dmg = Math.min(ef.max || 3, helperCount(state, seat) * (ef.value || 1));
      if (dmg) dealDamage(state, { unit: state.players[foeSeat].leader, kind: 'leader' }, dmg);
    }
    if (ef.op === 'dismiss_helper_draw' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit' && info.seat === seat && isHelperUnit(info.unit)) {
        dismissUnit(state, seat, info.unit);
        drawCards(state, seat, ef.value || 1);
      }
    }
    if (ef.op === 'replace_helper' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit' && info.seat === seat && isHelperUnit(info.unit)) {
        dismissUnit(state, seat, info.unit);
        summonHelpers(state, seat, ef.tokenId || 'helper-rush', 1);
      }
    }
    if (ef.op === 'damage_target' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info) dealDamage(state, info, speechDamage(state, seat, card, ef.value || 0));
    }
    if (ef.op === 'destroy_target' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit') info.unit.hp = 0;
    }
    if (ef.op === 'draw_if_clamor' && clamorOf(state, seat) === (ef.need || 0)) {
      drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'summon_clamor') {
      let count = ef.value || 1;
      if (clamorOf(state, seat) >= (ef.need || 99)) count += ef.extra || 0;
      summonHelpers(state, seat, ef.tokenId || 'yaji', speechSummons(state, seat, card, count));
    }
    if (ef.op === 'cut_hand_speech' && extra.handUid) {
      const held = state.players[seat].hand.find((item) => item.uid === extra.handUid);
      if (held && getCard(held.cardId)?.type === 'speech') {
        state.players[seat].handSpeechCuts = state.players[seat].handSpeechCuts || {};
        state.players[seat].handSpeechCuts[held.uid] = (state.players[seat].handSpeechCuts[held.uid] || 0) + (ef.value || 2);
      }
    }
    if (ef.op === 'draw_clamor') {
      let drawn = ef.value || 1;
      if (clamorOf(state, seat) >= (ef.need || 3)) drawn += ef.extra || 0;
      drawCards(state, seat, drawn);
    }
    if (ef.op === 'draw_and_cut_next') {
      drawCards(state, seat, ef.value || 1);
      state.players[seat].nextSpeechCut = (state.players[seat].nextSpeechCut || 0) + (ef.cut || 1);
    }
    if (ef.op === 'dismiss_heckler_draw' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit' && info.seat === seat && isHecklerUnit(info.unit)) {
        dismissUnit(state, seat, info.unit);
        drawCards(state, seat, ef.value || 1);
      }
    }
    if (ef.op === 'damage_target_clamor' && targetUid) {
      const info = findUnit(state, targetUid);
      const dmg = Math.min(ef.max || 3, (ef.value || 1) + clamorOf(state, seat));
      if (info) dealDamage(state, info, speechDamage(state, seat, card, dmg));
    }
    if (ef.op === 'buff_hecklers_clamor') {
      const duration = clamorOf(state, seat) >= (ef.need || 4) ? 'permanent' : 'turn';
      for (const unit of state.players[seat].board) {
        if (!isHecklerUnit(unit)) continue;
        addBuff(unit, { atk: ef.value || 1, hp: 0, duration });
      }
    }
    if (ef.op === 'discard_draw' && extra.handUid) {
      const player = state.players[seat];
      const index = player.hand.findIndex((item) => item.uid === extra.handUid);
      if (index >= 0) {
        const [discarded] = player.hand.splice(index, 1);
        addToGrave(player, discarded.cardId);
        noteClamorCard(state, seat, discarded.cardId);
        noteScrapCard(state, seat, discarded.cardId);
        log(state, `${player.name}が${getCard(discarded.cardId).name}を捨てた`, [discarded.cardId], seat);
        drawCards(state, seat, ef.value || 2);
      }
    }
    if (ef.op === 'summon_clamor_steps') {
      const clamor = clamorOf(state, seat);
      let count = ef.value || 1;
      if (clamor >= (ef.step2 || 6)) count = 3;
      else if (clamor >= (ef.step1 || 3)) count = 2;
      summonHelpers(state, seat, ef.tokenId || 'yaji', speechSummons(state, seat, card, count));
    }
    if (ef.op === 'damage_if_speeches') {
      const used = state.players[seat].speechesThisTurn || 0;
      const dmg = used >= (ef.need || 2) ? (ef.high || 3) : (ef.value || 1);
      dealDamage(state, { unit: state.players[foeSeat].leader, kind: 'leader' }, speechDamage(state, seat, card, dmg));
    }
    if (ef.op === 'damage_leader_clamor_count') {
      const dmg = Math.min(ef.max || 3, clamorOf(state, seat));
      if (dmg) dealDamage(state, { unit: state.players[foeSeat].leader, kind: 'leader' }, speechDamage(state, seat, card, dmg));
    }
    if (ef.op === 'cut_next_half_clamor') {
      const cut = Math.min(ef.max || 3, Math.floor(clamorOf(state, seat) / 2));
      state.players[seat].nextSpeechHalfCut = (state.players[seat].nextSpeechHalfCut || 0) + cut;
    }
    if (ef.op === 'return_grave_speech') {
      const player = state.players[seat];
      const index = graveSpeechIndex(player, extra);
      if (index >= 0) {
        const [cardId] = player.grave.splice(index, 1);
        if (player.hand.length >= MAX_HAND) {
          player.grave.splice(index, 0, cardId);
          log(state, `${player.name}の手札がいっぱいで${getCard(cardId).name}を戻せなかった`, [cardId], seat);
        } else {
          player.hand.push({ uid: nextUid(), cardId });
          log(state, `${player.name}が${getCard(cardId).name}を手札に戻した`, [cardId], seat);
        }
      }
    }
    if (ef.op === 'draw_buff_clamor') {
      drawCards(state, seat, 1);
      const atk = clamorOf(state, seat) >= (ef.need || 4) ? (ef.high || 2) : (ef.value || 1);
      for (const unit of allyCharacters(state.players[seat])) addBuff(unit, { atk, hp: 0, duration: 'turn' });
    }
    if (ef.op === 'damage_units_clamor') {
      const dmg = clamorOf(state, seat) >= (ef.need || 5) ? (ef.high || 2) : (ef.value || 1);
      for (const unit of allyCharacters(state.players[foeSeat])) {
        dealDamage(state, { unit, kind: 'unit' }, speechDamage(state, seat, card, dmg));
      }
    }
    if (ef.op === 'summon_half_clamor') {
      const count = Math.min(ef.max || 3, Math.floor(clamorOf(state, seat) / 2));
      if (count) summonHelpers(state, seat, ef.tokenId || 'yaji', speechSummons(state, seat, card, count));
    }
    if (ef.op === 'damage_leader_clamor_bonus') {
      const dmg = Math.min(ef.max || 7, (ef.value || 3) + clamorOf(state, seat));
      dealDamage(state, { unit: state.players[foeSeat].leader, kind: 'leader' }, speechDamage(state, seat, card, dmg));
    }
    if (ef.op === 'grant_lethal_hp1' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit') {
        info.unit.lethalTurn = true;
        info.unit.maxHpCap = 1;
        info.unit.maxHp = 1;
        info.unit.hp = 1;
      }
    }
    if (ef.op === 'buff_lethal_atk' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit' && wearerHasLethal(info.unit)) {
        addBuff(info.unit, { atk: ef.value || 2, hp: 0, duration: 'turn' });
      }
    }
    if (ef.op === 'lethal_immune' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit') grantLethalImmune(state, info);
    }
    if (ef.op === 'extra_attack_lethal' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit' && wearerHasLethal(info.unit)) {
        info.unit.extraAttacks = (info.unit.extraAttacks || 0) + 1;
      }
    }
    if (ef.op === 'strip_target_equip' && targetUid) stripEquip(state, targetUid, seat, 'strip');
    if (ef.op === 'return_target_equip' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.unit.equip) removeEquip(state, info.unit, info.seat, seat, 'return');
    }
    if (ef.op === 'return_grave_equip') returnGraveEquips(state, seat, extra, ef.value || 1);
    if (ef.op === 'spend_draw' && spendScrap(state, seat, ef.need || 1)) drawCards(state, seat, ef.value || 1);
    if (ef.op === 'spend_damage_leader' && spendScrap(state, seat, ef.need || 1)) {
      dealDamage(state, { unit: state.players[foeSeat].leader, kind: 'leader' }, ef.value || 1);
    }
    if (ef.op === 'spend_return_grave_equip' && graveEquips(state.players[seat]).length && spendScrap(state, seat, ef.need || 1)) {
      returnGraveEquips(state, seat, extra, ef.value || 1);
    }
    if (ef.op === 'gain_scrap') gainScrap(state, seat, ef.value || 1);
    if (ef.op === 'spend_strip_foe_all' && spendScrap(state, seat, ef.need || 3)) {
      for (const item of equippedUnits(state).filter((entry) => entry.seat === foeSeat)) {
        stripEquip(state, item.unit.uid, seat, 'strip');
      }
    }
    if (ef.op === 'strip_target_and_another' && targetUid) {
      stripEquip(state, targetUid, seat, 'strip');
      const next = equippedUnits(state).find((item) => item.seat === foeSeat) || equippedUnits(state)[0];
      if (next) stripEquip(state, next.unit.uid, seat, 'strip');
    }
    if (ef.op === 'heal_stealthed_ally') {
      const target = allyCharacters(state.players[seat]).find((unit) => unit.uid !== extra.playedUid && isStealthed(unit, state) && unit.hp < unit.maxHp)
        || allyCharacters(state.players[seat]).find((unit) => isStealthed(unit, state));
      if (target) healUnit(target, ef.value || 1);
    }
    if (ef.op === 'grant_stealth' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit') {
        info.unit.grantedStealth = true;
        info.unit.stealthBroken = false;
      }
    }
    if (ef.op === 'buff_stealthed_draw') {
      for (const unit of allyCharacters(state.players[seat])) {
        if (isStealthed(unit, state)) addBuff(unit, { atk: ef.value || 1, hp: 0, duration: 'turn' });
      }
      drawCards(state, seat, 1);
    }
    if (ef.op === 'rush_stealthed' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit' && isStealthed(info.unit, state)) {
        info.unit.rushTurn = true;
        info.unit.sick = false;
        addBuff(info.unit, { atk: ef.value || 2, hp: 0, duration: 'turn' });
      }
    }
    if (ef.op === 'reveal_and_damage' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit') {
        breakStealth(state, info.unit, info.seat);
        dealDamage(state, info, speechDamage(state, seat, card, ef.value || 1));
      }
    }
    if (ef.op === 'destroy_if_stealthed' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit') {
        if (isStealthed(info.unit, state)) info.unit.hp = 0;
        else dealDamage(state, info, speechDamage(state, seat, card, ef.value || 2));
      }
    }
    if (ef.op === 'draw_if_field') {
      if (fieldCard(state)) drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'cut_hand_field') {
      const targets = handFields(state.players[seat]).map((held) => held.uid);
      if (targets.length) {
        offerLeaderPick(state, {
          seat, op: ef.op, mode: 'hand', targets, value: ef.value || 1,
          prompt: 'コストを下げるフィールドを選んでください。',
        });
      }
    }
    if (ef.op === 'bury_then_play_field') buryField(state);
    if (ef.op === 'return_field') returnFieldToHand(state);
    if (ef.op === 'draw_if_field_else') {
      drawCards(state, seat, fieldCard(state) ? (ef.value || 2) : (ef.fallback || 1));
    }
    if (ef.op === 'silence_field') state.fieldSilenceTurn = state.turn;
    if (ef.op === 'both_draw_field_extra') {
      drawCards(state, seat, ef.value || 1);
      drawCards(state, foeSeat, ef.value || 1);
      if (fieldCard(state)) drawCards(state, seat, 1);
    }
    if (ef.op === 'heal_both_field_extra') {
      healLeader(state, seat, ef.value || 2);
      healLeader(state, foeSeat, ef.value || 2);
      if (fieldCard(state)) healLeader(state, seat, ef.extra || 1);
    }
    if (ef.op === 'buff_named_if_field' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit') {
        addBuff(info.unit, { atk: ef.atk || 2, hp: fieldCard(state) ? (ef.hp || 1) : 0, duration: 'turn' });
      }
    }
    if (ef.op === 'bury_field_damage') {
      buryField(state);
      dealDamage(state, { unit: state.players[foeSeat].leader, kind: 'leader' }, speechDamage(state, seat, card, ef.value || 2));
    }
    if (ef.op === 'play_field_free' && extra.handUid) playFieldFromHand(state, seat, extra.handUid);
    if (ef.op === 'damage_units_or_foe_if_field') {
      if (fieldCard(state)) {
        for (const unit of allyCharacters(state.players[foeSeat])) {
          dealDamage(state, { unit, kind: 'unit' }, speechDamage(state, seat, card, ef.fieldValue || 2));
        }
      } else {
        for (const unit of [...allyCharacters(state.players[seat]), ...allyCharacters(state.players[foeSeat])]) {
          dealDamage(state, { unit, kind: 'unit' }, speechDamage(state, seat, card, ef.value || 1));
        }
      }
    }
    if (ef.op === 'return_grave_field') {
      const player = state.players[seat];
      const index = [...player.grave].map((id, graveIndex) => ({ id, graveIndex })).reverse()
        .find((item) => getCard(item.id)?.type === 'field')?.graveIndex;
      if (index >= 0 && player.hand.length < MAX_HAND) {
        const [cardId] = player.grave.splice(index, 1);
        player.hand.push({ uid: nextUid(), cardId });
        log(state, `${player.name}が${getCard(cardId).name}を手札に戻した`, [cardId], seat);
      }
    }
    if (ef.op === 'gain_cost_if_field' && fieldCard(state)) {
      const p = state.players[seat];
      p.cost = Math.min(p.maxCost, p.cost + (ef.value || 1));
    }
    if (ef.op === 'cut_hand_equip' && extra.handUid) {
      const held = state.players[seat].hand.find((item) => item.uid === extra.handUid);
      if (held && getCard(held.cardId)?.type === 'equipment') {
        const cut = scrapOf(state, seat) >= (ef.need || 3) ? (ef.high || 3) : (ef.value || 2);
        state.players[seat].handEquipCuts = state.players[seat].handEquipCuts || {};
        state.players[seat].handEquipCuts[held.uid] = (state.players[seat].handEquipCuts[held.uid] || 0) + cut;
      }
    }
    if (ef.op === 'bounce_target' && targetUid) {
      const info = findUnit(state, targetUid);
      if (info?.kind === 'unit') {
        const owner = state.players[info.seat];
        owner.board.splice(info.index, 1);
        if (info.unit.equip) removeEquip(state, info.unit, info.seat, seat, 'death');
        if (getCard(info.unit.cardId)?.token) {
          log(state, `${getCard(info.unit.cardId).name}は手札に戻らず退場した`, [info.unit.cardId], info.seat);
        } else {
          owner.hand.push({ uid: nextUid(), cardId: info.unit.cardId });
        }
      }
    }
  }
}

function chosenSpeech(card, choiceId) {
  if (!card?.choices?.length) return card;
  const choice = card.choices.find((item) => item.id === choiceId) || card.choices[0];
  return { ...card, effects: choice.effects || [], needsTarget: choice.needsTarget || null };
}

function resolveSpeech(state, seat, card, targetUid, extra = {}) {
  log(state, `${state.players[seat].name}が「${card.name}」`, [card.id], seat);
  state.speechDamage = true;
  applyOps(state, seat, chosenSpeech(card, extra.choice), targetUid, extra);
  state.speechDamage = false;
  const field = fieldCard(state);
  const p = state.players[seat];
  if (state.active === seat && !p.speechSummonUsed) {
    const ef = (field?.effects || []).find((item) => item.trigger === 'speech' && item.op === 'summon' && item.tokenId !== 'yaji');
    if (ef) {
      p.speechSummonUsed = true;
      summonHelpers(state, seat, ef.tokenId || 'helper', ef.value || 1);
    }
  }
  noteSpeechUsed(state, seat);
  afterChange(state);
}

function handSpeeches(player, exceptUid) {
  return player.hand.filter((held) => held.uid !== exceptUid && getCard(held.cardId)?.type === 'speech');
}

function graveSpeeches(player) {
  return player.grave
    .map((id, index) => ({ id, index }))
    .filter((item) => getCard(item.id)?.type === 'speech');
}

function graveEquips(player) {
  return player.grave
    .map((id, index) => ({ id, index }))
    .filter((item) => getCard(item.id)?.type === 'equipment');
}

function graveEquipIndex(player, extra = {}) {
  if (Number.isInteger(extra.graveIndex)) {
    const cardId = player.grave[extra.graveIndex];
    if (cardId && getCard(cardId)?.type === 'equipment') return extra.graveIndex;
    return -1;
  }
  if (!extra.graveId) return -1;
  return player.grave.findIndex((id) => id === extra.graveId && getCard(id)?.type === 'equipment');
}

function handHasEquip(player) {
  return player.hand.some((held) => getCard(held.cardId)?.type === 'equipment');
}

function applyEquipPlay(state, seat, info, card, extra = {}) {
  for (const ef of card.effects || []) {
    if (ef.trigger && ef.trigger !== 'on_play') continue;
    if (ef.op === 'draw_if_scrap_at_least' && scrapOf(state, seat) >= (ef.need || 0)) drawCards(state, seat, ef.value || 1);
    if (ef.op === 'return_grave_equip') returnGraveEquips(state, seat, extra, ef.value || 1);
    if (ef.op === 'gain_scrap') gainScrap(state, seat, ef.value || 1);
    if (ef.op === 'spend_gain_cost' && spendScrap(state, seat, ef.need || 2)) {
      const p = state.players[seat];
      p.cost = Math.min(MAX_COST, p.cost + (ef.value || 1));
    }
    if (ef.op === 'spend_damage_leader' && spendScrap(state, seat, ef.need || 1)) {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
    }
    if (ef.op === 'strip_other_ally') {
      const p = state.players[seat];
      const other = [p.leader, ...p.board].find((unit) => unit.uid !== info.unit.uid && unit.equip);
      if (other) stripEquip(state, other.uid, seat, 'strip');
    }
    if (ef.op === 'draw_if_field' && fieldCard(state)) drawCards(state, seat, ef.value || 1);
  }
}

function graveSpeechIndex(player, extra = {}) {
  if (Number.isInteger(extra.graveIndex)) {
    const cardId = player.grave[extra.graveIndex];
    if (cardId && getCard(cardId)?.type === 'speech') return extra.graveIndex;
    return -1;
  }
  if (!extra.graveId) return -1;
  return player.grave.findIndex((id) => id === extra.graveId && getCard(id)?.type === 'speech');
}

function playFromHand(state, seat, uid, targetUid, extra = {}) {
  const p = state.players[seat];
  const index = p.hand.findIndex((h) => h.uid === uid);
  if (index < 0) return { ok: false, error: 'そのカードは手札にありません' };
  const held = p.hand[index];
  const card = getCard(held.cardId);
  if (!card) return { ok: false, error: '不明なカードです' };
  const cost = effectiveCost(state, seat, card, held.uid);

  if (state.phase === 'confirm') {
    if (state.pending?.responder !== seat) return { ok: false, error: '今は確認側の操作です' };
    if (!state.pending.stack?.length) return { ok: false, error: '今はカードを使えません' };
    if (card.type !== 'speech' || card.timing !== 'counter') {
      return { ok: false, error: 'カウンターの発言だけ使えます' };
    }
    if (speechBanned(state)) return { ok: false, error: '今は発言を使えません' };
    if (p.cost < cost) return { ok: false, error: 'コストが足りません' };
    p.cost -= cost;
    p.hand.splice(index, 1);
    addToGrave(p, card.id);
    noteClamorCard(state, seat, card.id);
    noteScrapCard(state, seat, card.id);
    if (card.type === 'speech') consumeSpeechCostMods(state, seat, held.uid);
    if (card.needsTarget) {
      const targets = legalTargets(state, seat, card, card.needsTarget);
      if (!targetUid) {
        if (!card.optionalTarget) return { ok: false, error: 'need_target', targets };
      } else if (!targets.includes(targetUid)) {
        return { ok: false, error: 'その対象は選べません' };
      }
    }
    log(state, `${p.name}が「${card.name}」で返した`, [card.id], seat);
    const stack = [...state.pending.stack, { seat, cardId: card.id, kind: 'counter', targetUid: targetUid || null }];
    openConfirm(state, seat, {
      notice: `${p.name}が「${card.name}」で返した`,
      cards: [card.id],
      stack,
    });
    return { ok: true };
  }

  if (state.phase !== 'main' || state.active !== seat) {
    return { ok: false, error: 'あなたのメインフェイズではありません' };
  }
  if (card.type === 'speech' && card.timing === 'counter') {
    return { ok: false, error: 'この発言は相手の発言に合わせて使います' };
  }
  if (p.cost < cost) return { ok: false, error: 'コストが足りません' };

  let choice = null;
  if (card.choices?.length) {
    if (!extra.choice) return { ok: false, error: 'need_choice', choices: card.choices };
    choice = card.choices.find((item) => item.id === extra.choice);
    if (!choice) return { ok: false, error: 'その選択はできません' };
  }
  const need = choice?.needsTarget || card.needsTarget;
  if (need) {
    const targets = legalTargets(state, seat, card, need);
    if (card.type === 'character' && need === 'ally_unit' && !targets.length) {
      // 対象がいなくても人物自体は出せる
    } else if (card.type === 'character' && need === 'enemy_unit' && !targets.length) {
      // 同上
    } else if (card.type === 'character' && need === 'ally_helper' && !targets.length) {
      // 助っ人がいなくても人物自体は出せる
    } else if (!targets.length) {
      return { ok: false, error: '対象がいません' };
    } else if (!targetUid) {
      return { ok: false, error: 'need_target', targets };
    } else if (!targets.includes(targetUid)) {
      return { ok: false, error: 'その対象は選べません' };
    }
  }
  if (card.needsHandSpeech) {
    const options = handSpeeches(p, held.uid);
    if (options.length && !extra.handUid) return { ok: false, error: 'need_hand', handUids: options.map((item) => item.uid) };
    if (extra.handUid && !options.some((item) => item.uid === extra.handUid)) {
      return { ok: false, error: 'その発言は選べません' };
    }
  }
  if (choice?.needsHand) {
    const options = p.hand.filter((item) => item.uid !== held.uid);
    if (!options.length) return { ok: false, error: '捨てる手札がありません' };
    if (!extra.handUid) return { ok: false, error: 'need_hand', handUids: options.map((item) => item.uid) };
    if (!options.some((item) => item.uid === extra.handUid)) return { ok: false, error: 'その手札は選べません' };
  }
  if (card.needsGraveSpeech) {
    const options = graveSpeeches(p);
    if (!options.length) return { ok: false, error: '戻せる発言がありません' };
    if (extra.graveIndex == null && !extra.graveId) {
      return { ok: false, error: 'need_grave', graveIds: options.map((item) => item.id), graveIndexes: options.map((item) => item.index) };
    }
    if (graveSpeechIndex(p, extra) < 0) return { ok: false, error: 'その発言は戻せません' };
  }
  if (card.needsGraveEquip) {
    const options = graveEquips(p);
    if (card.type === 'speech' && !options.length) return { ok: false, error: '戻せる装備がありません' };
    if (options.length && extra.graveIndex == null && !extra.graveId) {
      return { ok: false, error: 'need_grave', graveIds: options.map((item) => item.id), graveIndexes: options.map((item) => item.index) };
    }
    if (options.length && graveEquipIndex(p, extra) < 0) return { ok: false, error: 'その装備は戻せません' };
  }
  if (card.needsHandEquip) {
    const options = p.hand.filter((item) => item.uid !== held.uid && getCard(item.cardId)?.type === 'equipment');
    if (!options.length) return { ok: false, error: '下げる装備がありません' };
    if (!extra.handUid) return { ok: false, error: 'need_hand', handUids: options.map((item) => item.uid) };
    if (!options.some((item) => item.uid === extra.handUid)) return { ok: false, error: 'その装備は選べません' };
  }
  if (card.needsHandField) {
    const options = p.hand.filter((item) => item.uid !== held.uid && getCard(item.cardId)?.type === 'field');
    if (!options.length) return { ok: false, error: '出せるフィールドがありません' };
    if (!extra.handUid) return { ok: false, error: 'need_hand', handUids: options.map((item) => item.uid) };
    if (!options.some((item) => item.uid === extra.handUid)) return { ok: false, error: 'そのフィールドは選べません' };
  }

  if (card.type === 'character' && p.board.length >= MAX_BOARD) {
    return { ok: false, error: '人物エリアがいっぱいです' };
  }
  if (card.type === 'character' && unitPlayLimit(state) && (p.playedUnits || 0) >= unitPlayLimit(state)) {
    return { ok: false, error: 'このターンはこれ以上人物を出せません' };
  }
  if (card.type === 'speech' && speechBanned(state)) {
    return { ok: false, error: '今は発言を使えません' };
  }
  if (card.type === 'equipment' && equipBanned(state)) {
    return { ok: false, error: '今は装備を使えません' };
  }

  p.cost -= cost;
  p.hand.splice(index, 1);
  noteClamorCard(state, seat, card.id);
  noteScrapCard(state, seat, card.id);
  if (card.type === 'speech') consumeSpeechCostMods(state, seat, held.uid);

  if (card.type === 'character') {
    const unit = {
      uid: nextUid(),
      cardId: card.id,
      atk: card.atk,
      hp: card.hp,
      maxHp: card.hp,
      ...blankCombat(),
      sick: !hasCardKeyword(card, 'rush'),
    };
    p.board.push(unit);
    unit.enteredTurn = state.turn;
    grantEnterStealth(state, unit);
    noteAllyEntered(state, seat, unit);
    p.playedUnits = (p.playedUnits || 0) + 1;
    log(state, `${p.name}が${card.name}を出した`, [card.id], seat);
    applyLeaderEffects(state, seat, 'ally_play', { unit });
    syncHpCaps(state);
    applyOps(state, seat, card, targetUid, extra);
    applyLeaderEffects(state, opponentOf(seat), 'foe_play', { unit });
    applySeriesPlayHooks(state, seat, card, unit);
    afterChange(state);
    const playConfirm = { notice: `${p.name}が${card.name}を出した`, cards: [card.id] };
    offerSeriesPlayChoices(state, seat, card, unit, playConfirm);
    if (state.phase === 'leader_choice') {
      state.leaderResume = state.leaderResume || { confirm: playConfirm };
      return { ok: true };
    }
    settleAllyBuff(state, seat, playConfirm);
    return { ok: true };
  }

  if (card.type === 'equipment') {
    const info = findUnit(state, targetUid);
    if (!info || info.seat !== seat) return { ok: false, error: '装備先が不正です' };
    if (info.unit.equip) {
      removeEquip(state, info.unit, info.seat, seat, 'overwrite');
    }
    info.unit.equip = { uid: nextUid(), cardId: card.id };
    info.unit.firstBlock = hasCardKeyword(card, 'first_block');
    info.unit.helmetUsed = false;
    info.unit.meishiUsed = false;
    if (hasCardKeyword(card, 'rush') && info.kind === 'unit') info.unit.sick = false;
    if (card.drawIfUnnamed && !nameHasMark(getCard(info.unit.cardId), card.namedMark || '田')) {
      drawCards(state, seat, 1);
    }
    applyEquipPlay(state, seat, info, card, extra);
    applyLeaderEffects(state, opponentOf(seat), 'foe_equip', { unit: info.unit, kind: info.kind });
    offerSeriesEquipChoices(state, seat, card, {
      notice: `${getCard(info.unit.cardId).name}に${card.name}を装備した`,
      cards: [
        { id: info.unit.cardId, seat },
        { id: card.id, seat },
      ],
    });
    if (fieldHasOp(state, 'both_draw_on_equip')) {
      drawCards(state, seat, 1);
      drawCards(state, opponentOf(seat), 1);
    }
    log(state, `${getCard(info.unit.cardId).name}に${card.name}を装備した`, [
      { cardId: info.unit.cardId, seat },
      { cardId: card.id, seat },
    ], seat);
    afterChange(state);
    if (state.phase === 'leader_choice') return { ok: true };
    openConfirm(state, seat, {
      notice: `${getCard(info.unit.cardId).name}に${card.name}を装備した`,
      cards: [
        { id: info.unit.cardId, seat },
        { id: card.id, seat },
      ],
    });
    return { ok: true };
  }

  if (card.type === 'field') {
    if (state.field) {
      addToGrave(state.players[state.field.owner], state.field.cardId);
      log(state, `${getCard(state.field.cardId).name}が上書きされた`, [{ cardId: state.field.cardId, seat: state.field.owner }], state.field.owner);
    }
    const replaced = Boolean(state.field);
    state.field = { cardId: card.id, owner: seat };
    state.fieldSilenceTurn = null;
    p.playedFieldThisTurn = true;
    log(state, `${p.name}がフィールド「${card.name}」を出した`, [card.id], seat);
    applySeriesFieldPlayed(state, seat, card, replaced);
    afterChange(state);
    openConfirm(state, seat, { notice: `${p.name}がフィールド「${card.name}」を出した`, cards: [card.id] });
    return { ok: true };
  }

  if (card.type === 'speech') {
    addToGrave(p, card.id);
    log(state, `${p.name}が「${card.name}」を使おうとした`, [card.id], seat);
    openConfirm(state, seat, {
      notice: `${p.name}が「${card.name}」を使おうとした`,
      cards: [card.id],
      stack: [{
        seat,
        cardId: card.id,
        targetUid: targetUid || null,
        kind: 'speech',
        choice: extra.choice || null,
        handUid: extra.handUid || null,
        graveId: extra.graveId || null,
        graveIndex: Number.isInteger(extra.graveIndex) ? extra.graveIndex : null,
      }],
    });
    return { ok: true };
  }

  return { ok: false, error: '使えないカードです' };
}

function strike(state, attackerInfo, targetInfo) {
  const atk = computedAtk(state, attackerInfo.seat, attackerInfo.unit, attackerInfo.kind);
  const hpBefore = targetInfo.unit.hp;
  const dealt = dealDamage(state, targetInfo, atk);
  if (dealt > 0 && attackerInfo.kind === 'unit' && unitHasKeyword(attackerInfo.unit, 'drain')) {
    healLeader(state, attackerInfo.seat, dealt);
  }
  if (
    dealt > 0
    && targetInfo.kind === 'unit'
    && (
      (attackerInfo.kind === 'unit' && unitHasKeyword(attackerInfo.unit, 'pierce'))
      || (attackerInfo.kind === 'leader' && leaderKit(state, attackerInfo.seat).some((ef) => ef.op === 'leader_keyword' && ef.keyword === 'pierce'))
    )
  ) {
    const excess = Math.max(0, dealt - hpBefore);
    if (excess > 0) {
      dealDamage(state, { unit: state.players[targetInfo.seat].leader, kind: 'leader' }, excess);
      log(
        state,
        `${getCard(attackerInfo.unit.cardId).name}の貫通で相手リーダーに${excess}ダメージ`,
        [{ cardId: attackerInfo.unit.cardId, seat: attackerInfo.seat }],
        attackerInfo.seat,
      );
    }
  }
  return dealt;
}

function applyRetaliate(state, attackerInfo, targetInfo) {
  const eq = equipCard(targetInfo.unit);
  const ef = (eq?.effects || []).find((effect) => effect.trigger === 'attacked' && effect.op === 'retaliate');
  if (!ef) return;
  const dealt = dealDamage(state, attackerInfo, ef.value || 1);
  if (dealt > 0) {
    log(
      state,
      `${getCard(targetInfo.unit.cardId).name}の${eq.name}で${getCard(attackerInfo.unit.cardId).name}に${dealt}ダメージ`,
      [
        { cardId: targetInfo.unit.cardId, seat: targetInfo.seat },
        { cardId: eq.id, seat: targetInfo.seat },
        { cardId: attackerInfo.unit.cardId, seat: attackerInfo.seat },
      ],
      targetInfo.seat,
    );
  }
}

function noteLethalKill(state, attackerInfo) {
  const owner = state.players[attackerInfo.seat];
  owner.lethalKillThisTurn = true;
  owner.lethalKillsThisTurn = (owner.lethalKillsThisTurn || 0) + 1;
  applyLeaderEffects(state, attackerInfo.seat, 'lethal_kill', { unit: attackerInfo.unit });
}

function applyLethal(state, attackerInfo, targetInfo, calculated) {
  if (!calculated || targetInfo.kind !== 'unit') return;
  if (attackerInfo.kind === 'leader') return;
  if (!wearerHasLethal(attackerInfo.unit, attackerInfo.kind)) return;
  const field = fieldCard(state);
  for (const ef of field?.effects || []) {
    if (ef.trigger !== 'lethal_attack' || ef.op !== 'heal_leader') continue;
    if (attackerInfo.seat !== state.field?.owner) continue;
    if (state.players[attackerInfo.seat].lethalFieldHealUsed) continue;
    state.players[attackerInfo.seat].lethalFieldHealUsed = true;
    healLeader(state, attackerInfo.seat, ef.value || 1);
  }
  if ((targetInfo.unit.lethalImmuneTurns || 0) > 0 || targetInfo.unit.lethalImmuneTurn) return;
  if (targetInfo.unit.hp <= 0) {
    noteLethalKill(state, attackerInfo);
    if (fieldHasOp(state, 'draw_on_lethal')) drawCards(state, targetInfo.seat, 1);
    return;
  }
  targetInfo.unit.hp = 0;
  noteLethalKill(state, attackerInfo);
  if (fieldHasOp(state, 'draw_on_lethal')) drawCards(state, targetInfo.seat, 1);
  log(
    state,
    `${getCard(attackerInfo.unit.cardId).name}の必殺で${getCard(targetInfo.unit.cardId).name}を破壊した`,
    [
      { cardId: attackerInfo.unit.cardId, seat: attackerInfo.seat },
      { cardId: targetInfo.unit.cardId, seat: targetInfo.seat },
    ],
    attackerInfo.seat,
  );
}

function applyAttackEquip(state, seat, attackerInfo, targetInfo) {
  const eq = equipCard(attackerInfo.unit);
  if (!eq) return;
  for (const ef of eq.effects || []) {
    if (ef.trigger !== 'after_attack') continue;
    if (ef.op === 'spend_damage_leader' && spendScrap(state, seat, ef.need || 1)) {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
    }
    if (ef.op === 'strip_target_equip' && targetInfo.unit.hp > 0 && targetInfo.unit.equip) {
      const leaderOk = ef.includeLeader && targetInfo.kind === 'leader';
      if (targetInfo.kind === 'unit' || leaderOk) {
        stripEquip(state, targetInfo.unit.uid, seat, 'strip');
      }
    }
  }
  if (attackerInfo.kind === 'unit') {
    for (const ef of getCard(attackerInfo.unit.cardId)?.effects || []) {
      if (ef.trigger !== 'after_attack' || ef.op !== 'spend_extra_attack') continue;
      if (attackerInfo.unit.extraAttackSpendUsed) continue;
      if (!spendScrap(state, seat, ef.need || 2)) continue;
      attackerInfo.unit.extraAttackSpendUsed = true;
      attackerInfo.unit.extraAttacks = (attackerInfo.unit.extraAttacks || 0) + 1;
    }
  }
}

function applyFirstStrike(state, attackerInfo, targetInfo) {
  const leaderFirst = attackerInfo.kind === 'leader'
    && leaderKit(state, attackerInfo.seat).some((ef) => ef.op === 'leader_keyword' && ef.keyword === 'first');
  if (attackerInfo.kind !== 'unit' && !leaderFirst) return;
  if (attackerInfo.kind === 'unit' && !unitHasKeyword(attackerInfo.unit, 'first')) return;
  if (targetInfo.kind === 'unit') {
    if (targetInfo.unit.hp <= 0) return;
    targetInfo.unit.attacksUsed = Math.max(targetInfo.unit.attacksUsed || 0, maxAttacks(targetInfo.unit, 'unit'));
    log(
      state,
      `${getCard(attackerInfo.unit.cardId).name}の先制で${getCard(targetInfo.unit.cardId).name}はターン終了時まで攻撃できない`,
      [
        { cardId: attackerInfo.unit.cardId, seat: attackerInfo.seat },
        { cardId: targetInfo.unit.cardId, seat: targetInfo.seat },
      ],
      attackerInfo.seat,
    );
    return;
  }
  if (targetInfo.kind === 'leader') {
    const extra = dealDamage(state, targetInfo, 1);
    if (extra > 0) {
      log(
        state,
        `${getCard(attackerInfo.unit.cardId).name}の先制で相手リーダーに${extra}ダメージ`,
        [{ cardId: attackerInfo.unit.cardId, seat: attackerInfo.seat }],
        attackerInfo.seat,
      );
    }
  }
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
  const legal = legalAttackTargets(state, seat, attackerUid);
  if (!legal.includes(targetUid)) {
    if (target.kind === 'leader' && state.players[target.seat].board.some((u) => unitHasKeyword(u, 'block'))) {
      return { ok: false, error: 'ブロックしている人物がいるため、リーダーを攻撃できません' };
    }
    if (target.kind === 'unit' && isStealthed(target.unit, state)) {
      return { ok: false, error: '潜伏している人物は攻撃できません' };
    }
    return { ok: false, error: 'その対象は攻撃できません' };
  }

  if (
    attacker.kind === 'unit'
    && target.kind === 'leader'
    && !leaderUsed(state.players[target.seat], 'redirect')
    && leaderKit(state, target.seat).some((ef) => ef.op === 'optional_redirect_helper')
    && state.players[target.seat].board.some((unit) => isHelperUnit(unit) && unit.hp > 0)
  ) {
    state.pausedAttack = { seat, attackerUid, targetUid };
    state.leaderResume = { kind: 'attack', seat: target.seat };
    openLeaderPick(state, {
      seat: target.seat,
      op: 'optional_redirect_helper',
      mode: 'optional',
      prompt: '攻撃の対象を助っ人に変えますか。',
    });
    return { ok: true };
  }

  return resolveAttack(state, seat, attackerUid, targetUid);
}

function resumeAttack(state) {
  const paused = state.pausedAttack;
  state.pausedAttack = null;
  if (!paused) return;
  resolveAttack(state, paused.seat, paused.attackerUid, paused.targetUid, true);
}

function resolveAttack(state, seat, attackerUid, targetUid, redirected = false) {
  const attacker = findUnit(state, attackerUid);
  const target = findUnit(state, targetUid);
  if (!attacker || !target) return { ok: false, error: '攻撃対象が不正です' };
  if (!redirected && target.seat === seat) return { ok: false, error: '攻撃対象が不正です' };

  attacker.unit.attacksUsed = (attacker.unit.attacksUsed || 0) + 1;
  state.players[seat].attackedThisTurn = true;
  const wasStealthed = attacker.kind === 'unit' && isStealthed(attacker.unit, state);
  if (attacker.kind === 'unit') {
    if (fieldHasOp(state, 'nominate_attack') && !state.players[seat].nomineeUid) {
      state.players[seat].nomineeUid = attacker.unit.uid;
      applyLeaderEffects(state, seat, 'ally_nominated', { unit: attacker.unit });
    }
    breakStealth(state, attacker.unit, seat);
  }
  log(
    state,
    `${getCard(attacker.unit.cardId).name}が${getCard(target.unit.cardId).name}を攻撃`,
    [
      { cardId: attacker.unit.cardId, seat: attacker.seat },
      { cardId: target.unit.cardId, seat: target.seat },
    ],
    seat,
  );

  const dealt = strike(state, attacker, target);
  const calculated = Boolean(state.damageCalculated);
  applyLethal(state, attacker, target, calculated);
  applyFirstStrike(state, attacker, target);
  applyRetaliate(state, attacker, target);
  applyAttackEquip(state, seat, attacker, target);
  const attackEquip = equipCard(attacker.unit);
  const targetDied = target.unit.hp <= 0;
  destroyDead(state);
  syncHpCaps(state);
  if (attackEquip) {
    const bell = (attackEquip.effects || []).find((ef) => ef.trigger === 'after_attack' && ef.op === 'summon');
    if (bell && !attacker.unit.bellUsed) {
      attacker.unit.bellUsed = true;
      summonHelpers(state, seat, bell.tokenId || 'helper', bell.value || 1);
    }
    const hat = (attackEquip.effects || []).find((ef) => ef.trigger === 'kill_unit' && ef.op === 'summon');
    if (hat && target.kind === 'unit' && targetDied) {
      summonHelpers(state, seat, hat.tokenId || 'helper', hat.value || 1);
    }
    const extraDraw = (attackEquip.effects || []).find((ef) => ef.trigger === 'after_attack' && ef.op === 'draw_if_clamor_at_least');
    if (extraDraw && clamorOf(state, seat) >= (extraDraw.need || 3)) {
      drawCards(state, seat, extraDraw.value || 1);
    }
    const meishi = (attackEquip.effects || []).find((ef) => ef.trigger === 'after_attack' && ef.op === 'draw_on_first_leader_attack');
    if (meishi && target.kind === 'leader' && !attacker.unit.meishiUsed) {
      attacker.unit.meishiUsed = true;
      drawCards(state, seat, meishi.value || 1);
    }
  }
  if (attacker.kind === 'leader') {
    applyLeaderEffects(state, seat, 'after_attack', {
      targetKind: target.kind,
      targetUid: target.unit.uid,
      targetDied,
      dealt,
    });
  }
  if (attacker.kind === 'unit' && unitHasKeyword(attacker.unit, 'rush')) {
    applyLeaderEffects(state, seat, 'ally_rush_attack', { attackerUid: attacker.unit.uid });
  }
  if (attacker.kind === 'unit' && wasStealthed) {
    applyLeaderEffects(state, seat, 'ally_stealth_attack', { unit: attacker.unit });
    const whistle = (equipCard(attacker.unit)?.effects || []).find((ef) => ef.op === 'draw_if_lost_stealth');
    if (whistle) drawCards(state, seat, whistle.value || 1);
  }
  if (attacker.kind === 'unit') {
    for (const ef of getCard(attacker.unit.cardId)?.effects || []) {
      if (ef.trigger === 'after_attack' && ef.op === 'reveal_foe_stealth') revealOneStealth(state, seat);
    }
  }
  if (attacker.kind === 'unit' && target.kind === 'leader') {
    applyLeaderEffects(state, seat, 'ally_face_attack', { attackerUid: attacker.unit.uid });
  }
  if (attacker.kind === 'unit' && isHelperUnit(attacker.unit)) {
    applyLeaderEffects(state, seat, 'helper_attack', { targetUid: target.unit.uid, targetKind: target.kind });
    if (target.kind === 'unit' && targetDied) {
      applyLeaderEffects(state, seat, 'helper_kill', { targetUid: target.unit.uid });
    }
  }
  if (attacker.kind === 'unit') {
    applyLeaderEffects(state, opponentOf(seat), 'foe_unit_attack', { attackerUid: attacker.unit.uid });
  }
  if (attacker.kind === 'unit' && target.kind === 'unit' && unitHasKeyword(target.unit, 'block')) {
    applyLeaderEffects(state, target.seat, 'ally_block_attacked', { attackerUid: attacker.unit.uid });
  }
  afterChange(state);
  const confirm = {
    notice: `${getCard(attacker.unit.cardId).name}が${getCard(target.unit.cardId).name}を攻撃`,
    cards: [
      { id: attacker.unit.cardId, seat: attacker.seat },
      { id: target.unit.cardId, seat: target.seat },
    ],
  };
  if (state.phase === 'leader_choice') {
    state.leaderResume = { kind: 'attack_confirm', seat, confirm };
    return { ok: true };
  }
  openConfirm(state, seat, confirm);
  return { ok: true };
}

function endTurn(state, seat) {
  if (state.phase === 'confirm') return { ok: false, error: '確認の処理中です' };
  if (state.phase !== 'main' || state.active !== seat) {
    return { ok: false, error: 'ターンを終了できません' };
  }
  const p = state.players[seat];
  const sources = [...p.board];
  for (const unit of sources) {
    const card = getCard(unit.cardId);
    const regen = unitKeywordValue(unit, 'regen');
    if (regen) unit.hp = Math.min(unit.maxHp, unit.hp + regen);
    for (const ef of card.effects || []) {
      if (ef.trigger !== 'end_turn') continue;
      if (ef.op === 'heal_self') unit.hp = Math.min(unit.maxHp, unit.hp + (ef.value || 0));
      if (ef.op === 'heal_leader') healLeader(state, seat, ef.value || 0);
      if (ef.op === 'heal_leader_if_helpers' && helperCount(state, seat) >= (ef.need || 2)) {
        healLeader(state, seat, ef.value || 0);
      }
      if (ef.op === 'heal_helpers') {
        for (const helper of p.board) {
          if (!isHelperUnit(helper)) continue;
          helper.hp = Math.min(helper.maxHp, helper.hp + (ef.value || 0));
        }
      }
      if (ef.op === 'draw_if_speeches' && (p.speechesThisTurn || 0) >= (ef.need || 2)) {
        drawCards(state, seat, ef.value || 1);
      }
      if (ef.op === 'spend_draw' && spendScrap(state, seat, ef.need || 2)) drawCards(state, seat, ef.value || 1);
      if (ef.op === 'heal_if_scrap_at_least' && scrapOf(state, seat) >= (ef.need || 0)) healLeader(state, seat, ef.value || 1);
    }
    const equipped = equipCard(unit);
    for (const ef of equipped?.effects || []) {
      if (ef.trigger !== 'end_turn') continue;
      if (ef.op === 'summon_if_helpers_below' && helperCount(state, seat) < (ef.need || 2)) {
        summonHelpers(state, seat, ef.tokenId || 'helper', ef.value || 1);
      }
      if (ef.op === 'spend_draw' && spendScrap(state, seat, ef.need || 2)) drawCards(state, seat, ef.value || 1);
      if (ef.op === 'spend_return_self' && unit.equip && spendScrap(state, seat, ef.need || 1)) {
        removeEquip(state, unit, seat, seat, 'return');
      }
    }
  }
  for (const ef of equipCard(p.leader)?.effects || []) {
    if (ef.trigger !== 'end_turn') continue;
    if (ef.op === 'gain_scrap_if_leader') gainScrap(state, seat, ef.value || 1);
    if (ef.op === 'gain_cost_if_leader') {
      const before = p.cost;
      p.cost = Math.min(p.maxCost, p.cost + (ef.value || 1));
      p.watchCarry = (p.watchCarry || 0) + (p.cost - before);
    }
  }
  const field = fieldCard(state);
  for (const ef of field?.effects || []) {
    if (ef.trigger !== 'end_turn') continue;
    if (ef.op === 'heal_active_leader') healLeader(state, seat, ef.value || 0);
    if (ef.op === 'damage_all_units') {
      for (const pl of state.players) {
        for (const unit of allyCharacters(pl)) dealDamage(state, { unit, kind: 'unit' }, ef.value || 0);
      }
    }
    if (ef.op === 'damage_leader_if_helpers' && helperCount(state, seat) >= (ef.need || 3)) {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
    }
    if (ef.op === 'damage_leader_if_clamor' && clamorOf(state, seat) >= (ef.need || 6)) {
      dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
    }
    if (ef.op === 'draw_if_scrap_at_least' && scrapOf(state, seat) >= (ef.need || 3)) {
      drawCards(state, seat, ef.value || 1);
    }
    if (ef.op === 'damage_foe_leader_per_attack') {
      const attacked = p.board.filter((unit) => (unit.attacksUsed || 0) > 0).length;
      const dmg = Math.min(ef.max || 2, attacked * (ef.value || 1));
      if (dmg > 0) {
        dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, dmg);
      }
    }
    if (ef.op === 'discard_or_damage') {
      if (p.hand.length) discardLast(state, seat);
      else dealDamage(state, { unit: p.leader, kind: 'leader' }, ef.value || 1);
    }
    if (ef.op === 'damage_if_more_units') {
      const mine = livingBoard(p).length;
      const theirs = livingBoard(state.players[opponentOf(seat)]).length;
      if (mine > theirs) dealDamage(state, { unit: state.players[opponentOf(seat)].leader, kind: 'leader' }, ef.value || 1);
    }
    if (ef.op === 'heal_both_unless_attacked') {
      for (let side = 0; side < 2; side++) {
        if (state.players[side].attackedThisTurn) continue;
        healLeader(state, side, ef.value || 1);
      }
    }
  }
  applySeriesEndTurn(state, seat);
  applyLeaderEffects(state, seat, 'end_turn', { resume: { kind: 'end_turn', seat } });
  if (state.phase === 'leader_choice') return { ok: true };
  return finishEndTurn(state, seat);
}

function finishEndTurn(state, seat) {
  const p = state.players[seat];
  p.nextSpeechCut = 0;
  p.nextSpeechHalfCut = 0;
  p.handSpeechCuts = {};
  p.handEquipCuts = {};
  p.handFieldCuts = {};
  afterChange(state);
  if (state.phase === 'leader_choice') return { ok: true };
  if (state.phase !== 'over') {
    expireTempBuffs(state);
    p.allyDeathAtk = 0;
    afterChange(state);
  }
  if (state.phase === 'over') return { ok: true };
  log(state, `${p.name}がターンを終了した`, [], seat);
  openConfirm(state, seat, { notice: `${p.name}がターンを終了した` });
  if (state.pending) state.pending.resume = 'end_turn';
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
    firstSeat,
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
  for (let seat = 0; seat < 2; seat++) {
    noteClamorCard(state, seat, state.players[seat].leaderId);
    noteScrapCard(state, seat, state.players[seat].leaderId);
  }
  const second = opponentOf(firstSeat);
  drawCards(state, firstSeat, OPENING_FIRST);
  drawCards(state, second, OPENING_SECOND);
  log(state, '試合開始');
  log(state, `${state.players[firstSeat].name}が先行`, [], firstSeat);
  state.phase = 'mulligan';
  return state;
}

function mulligan(state, seat, uids = []) {
  if (state.phase !== 'mulligan') return { ok: false, error: '今は手札を引き直せません' };
  const p = state.players[seat];
  if (!p) return { ok: false, error: '不明なプレイヤーです' };
  if (p.mulliganDone) return { ok: false, error: '引き直しは1度だけです' };
  const unique = [...new Set(uids)];
  const returning = [];
  for (const uid of unique) {
    const held = p.hand.find((item) => item.uid === uid);
    if (!held) return { ok: false, error: 'そのカードは手札にありません' };
    returning.push(held);
  }
  if (returning.length) {
    const returnedIds = new Set(returning.map((held) => held.uid));
    p.hand = p.hand.filter((held) => !returnedIds.has(held.uid));
    p.deck.push(...returning.map((held) => held.cardId));
    p.deck = shuffle(p.deck, Math.random);
    drawCards(state, seat, returning.length);
    log(state, `${p.name}が手札を${returning.length}枚引き直した`, [], seat);
  } else {
    log(state, `${p.name}はこの手札で始める`, [], seat);
  }
  p.mulliganDone = true;
  if (!returning.length) p.mulliganReady = true;
  if (state.players.every((player) => player.mulliganReady)) startTurn(state, state.firstSeat);
  return { ok: true };
}

function confirmMulligan(state, seat) {
  if (state.phase !== 'mulligan') return { ok: false, error: '今は手札を確定できません' };
  const p = state.players[seat];
  if (!p?.mulliganDone) return { ok: false, error: '先に手札を決めてください' };
  if (p.mulliganReady) return { ok: false, error: 'この手札は確定済みです' };
  p.mulliganReady = true;
  log(state, `${p.name}はこの手札で始める`, [], seat);
  if (state.players.every((player) => player.mulliganReady)) startTurn(state, state.firstSeat);
  return { ok: true };
}

export function applyAction(state, seat, action) {
  if (!state || state.phase === 'over') return { ok: false, error: '試合は終了しています', state };
  const next = clone(state);
  let result = { ok: false, error: '不明な操作です' };
  if (action?.type === 'mulligan') result = mulligan(next, seat, action.uids || []);
  else if (action?.type === 'mulligan_confirm') result = confirmMulligan(next, seat);
  else if (action?.type === 'play') {
    result = playFromHand(next, seat, action.uid, action.targetUid || null, {
      choice: action.choice || null,
      handUid: action.handUid || null,
      graveId: action.graveId || null,
      graveIndex: Number.isInteger(action.graveIndex) ? action.graveIndex : null,
    });
  }
  else if (action?.type === 'attack') result = attack(next, seat, action.attackerUid, action.targetUid);
  else if (action?.type === 'end_turn') result = endTurn(next, seat);
  else if (action?.type === 'look_resolve') {
    result = resolveLook(next, seat, action.takeIndex, action.bottomOrder);
  } else if (action?.type === 'leader_target') {
    result = resolveLeaderTarget(next, seat, action.targetUid);
  } else if (action?.type === 'leader_optional') {
    result = resolveLeaderPick(next, seat, { use: action.use });
  } else if (action?.type === 'leader_hand') {
    result = resolveLeaderPick(next, seat, { handUid: action.handUid });
  } else if (action?.type === 'leader_grave') {
    result = resolveLeaderPick(next, seat, { graveIndex: action.graveIndex });
  }
  else if (action?.type === 'pass_confirm' || action?.type === 'pass_counter') {
    if (next.phase !== 'confirm' || next.pending?.responder !== seat) {
      result = { ok: false, error: '見送れません' };
    } else {
      finishConfirm(next);
      result = { ok: true };
    }
  } else if (action?.type === 'concede') {
    next.phase = 'over';
    next.winner = opponentOf(seat);
    log(next, `${next.players[seat].name}が投了した`, [], seat);
    result = { ok: true };
  }
  if (!result.ok) return { ...result, state };
  return { ok: true, state: next };
}

export function viewForSeat(state, seat) {
  const view = clone(state);
  const viewer = state.players[seat];
  for (let i = 0; i < 2; i++) {
    const player = state.players[i];
    view.players[i].deckCount = player.deck.length;
    view.players[i].deck = [];
    const visible = i === seat ? Boolean(player.clamorDeck) : Boolean(viewer?.clamorSeen);
    view.players[i].clamorVisible = visible;
    view.players[i].clamor = visible ? (player.clamor || 0) : null;
    delete view.players[i].clamorDeck;
    delete view.players[i].clamorSeen;
    const scrapVisible = i === seat ? Boolean(player.scrapDeck) : Boolean(viewer?.scrapSeen);
    view.players[i].scrapVisible = scrapVisible;
    view.players[i].scrap = scrapVisible ? (player.scrap || 0) : null;
    delete view.players[i].scrapDeck;
    delete view.players[i].scrapSeen;
    if (i !== seat) {
      view.players[i].handCount = player.hand.length;
      view.players[i].hand = player.hand.map(() => ({ hidden: true }));
    } else {
      view.players[i].handCount = player.hand.length;
    }
  }
  if (view.pending?.type === 'look' && view.pending.seat !== seat) {
    view.pending = {
      type: 'look',
      seat: view.pending.seat,
      count: (view.pending.cards || []).length,
      cards: [],
    };
  }
  if (view.pending?.type === 'leader_pick' && view.pending.seat !== seat && view.pending.mode === 'hand') {
    view.pending = {
      ...view.pending,
      targets: [],
      count: (state.pending.targets || []).length,
    };
  }
  return view;
}

export function serializeState(state) {
  return clone(state);
}

export function restoreState(data) {
  return clone(data);
}

export function listLegalTargets(state, seat, cardId, choiceId = null) {
  const card = getCard(cardId);
  if (!card) return [];
  const choice = choiceId ? card.choices?.find((item) => item.id === choiceId) : null;
  return legalTargets(state, seat, card, choice?.needsTarget || card.needsTarget);
}

export function canUseHandCard(state, seat, uid) {
  const probe = applyAction(state, seat, { type: 'play', uid });
  if (probe.ok) return true;
  return probe.error === 'need_target'
    || probe.error === 'need_choice'
    || probe.error === 'need_hand'
    || probe.error === 'need_grave';
}

export function canUnitAttack(state, seat, uid) {
  const info = findUnit(state, uid);
  if (!info || info.seat !== seat) return false;
  return canAttackNow(state, seat, info.unit, info.kind);
}

export function attackBlockReason(state, seat, uid) {
  const info = findUnit(state, uid);
  if (!info || info.seat !== seat) return '攻撃できません';
  if (info.kind === 'leader' && state.turn === 1 && seat === state.firstSeat) {
    return '先行の1ターン目はリーダーで攻撃できません';
  }
  if (info.kind === 'unit' && info.unit.sick && !canAttackNow(state, seat, info.unit, info.kind)) {
    return '出したターンは攻撃できません';
  }
  if ((info.unit.attacksUsed || 0) >= maxAttacks(info.unit, info.kind)) {
    return 'このターンはすでに攻撃しています';
  }
  if (computedAtk(state, seat, info.unit, info.kind) <= 0) return '攻撃力がありません';
  if (!legalAttackTargets(state, seat, uid).length) return '攻撃できる対象がいません';
  return '今は攻撃できません';
}

export function legalAttackTargets(state, seat, attackerUid) {
  const attacker = findUnit(state, attackerUid);
  if (!attacker || attacker.seat !== seat) return [];
  const foe = state.players[opponentOf(seat)];
  const seesStealth = Boolean(equipCard(attacker.unit)?.ignoreStealth);
  const living = livingBoard(foe);
  const visible = living.filter((unit) => seesStealth || !isStealthed(unit, state));
  const blocked = living.some((unit) => unitHasKeyword(unit, 'block'));
  const units = stealthWallOpen(state, living) ? living : visible;
  if (blocked) return units.map((unit) => unit.uid);
  return [foe.leader.uid, ...visible.map((unit) => unit.uid)];
}

export function confirmResponder(state) {
  return state?.phase === 'confirm' ? state.pending?.responder : null;
}

export function canUseCounterNow(state, seat) {
  return state?.phase === 'confirm' && state.pending?.responder === seat && canRespondWithCounter(state, seat);
}

export function unusedAttackers(state, seat) {
  const p = state.players[seat];
  return [p.leader, ...p.board].filter((unit) => canUnitAttack(state, seat, unit.uid));
}

export function shouldHoldEndTurn(state, seat, alreadyHeld) {
  if (alreadyHeld || !state || state.phase !== 'main' || state.active !== seat) return false;
  return unusedAttackers(state, seat).length > 0;
}

export function publicUnit(state, seat, unit, kind) {
  return {
    ...unit,
    atk: computedAtk(state, seat, unit, kind),
    maxHp: computedMaxHp(state, unit, kind),
    name: getCard(unit.cardId)?.name,
  };
}
