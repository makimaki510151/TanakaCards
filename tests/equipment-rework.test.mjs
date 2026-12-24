import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECKS, getCard } from '../js/cards.js';
import { applyAction, createMatch, legalAttackTargets } from '../js/engine.js';

function seqRng(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function finishOpening(state) {
  let next = state;
  for (const seat of [0, 1]) {
    if (next.phase !== 'mulligan' || next.players[seat].mulliganDone) continue;
    const kept = applyAction(next, seat, { type: 'mulligan', uids: [] });
    assert.equal(kept.ok, true, kept.error);
    next = kept.state;
  }
  return next;
}

function match() {
  return finishOpening(createMatch({
    players: [
      { name: '先手', deck: STARTER_DECKS[0] },
      { name: '後手', deck: STARTER_DECKS[1] },
    ],
    rng: seqRng(3),
    firstSeat: 0,
  }));
}

function settle(state) {
  let next = state;
  for (let i = 0; i < 8 && next.phase === 'confirm'; i++) {
    const passed = applyAction(next, next.pending.responder, { type: 'pass_confirm' });
    assert.equal(passed.ok, true, passed.error);
    next = passed.state;
  }
  return next;
}

function boardUnit(uid, cardId, extra = {}) {
  const card = getCard(cardId);
  return {
    uid,
    cardId,
    atk: card.atk,
    hp: card.hp,
    maxHp: card.hp,
    bonusAtk: 0,
    bonusHp: 0,
    tempBuffs: [],
    equip: null,
    sick: false,
    attacksUsed: 0,
    firstBlock: false,
    stealthBroken: false,
    ...extra,
  };
}

function playEquip(state, uid, targetUid) {
  state.players[0].cost = 10;
  const played = applyAction(state, 0, { type: 'play', uid, targetUid });
  assert.equal(played.ok, true, played.error);
  return settle(played.state);
}

test('名刺は初めてリーダーを攻撃したときだけ1枚引く', () => {
  let state = match();
  state.turn = 3;
  state.players[0].board = [boardUnit('atk', 'yamada', { equip: { uid: 'eq', cardId: 'meishi' } })];
  const before = state.players[0].hand.length;
  state = settle(applyAction(state, 0, {
    type: 'attack',
    attackerUid: 'atk',
    targetUid: state.players[1].leader.uid,
  }).state);
  assert.equal(state.players[0].hand.length, before + 1);
  state.players[0].board[0].attacksUsed = 0;
  state = settle(applyAction(state, 0, {
    type: 'attack',
    attackerUid: 'atk',
    targetUid: state.players[1].leader.uid,
  }).state);
  assert.equal(state.players[0].hand.length, before + 1);
});

test('社員証はブロック持ちの体力をさらに上げる', () => {
  let state = match();
  state.players[0].board = [boardUnit('guard', 'ito'), boardUnit('plain', 'suzuki')];
  state.players[0].hand = [
    { uid: 'eq1', cardId: 'shainsho' },
    { uid: 'eq2', cardId: 'shainsho' },
  ];
  state = playEquip(state, 'eq1', 'guard');
  state = playEquip(state, 'eq2', 'plain');
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'guard').maxHp, getCard('ito').hp + 3);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'plain').maxHp, getCard('suzuki').hp + 2);
});

test('名札は田でなくても体力を1上げる', () => {
  let state = match();
  state.players[0].board = [boardUnit('plain', 'suzuki')];
  state.players[0].hand = [{ uid: 'eq1', cardId: 'nafuda' }];
  state = playEquip(state, 'eq1', 'plain');
  assert.equal(state.players[0].board[0].maxHp, getCard('suzuki').hp + 1);
});

test('田中印の判子は田でない装備者に付けると1枚引く', () => {
  let state = match();
  state.players[0].board = [boardUnit('plain', 'suzuki')];
  state.players[0].hand = [{ uid: 'eq1', cardId: 'hanko' }];
  const before = state.players[0].hand.length;
  state = playEquip(state, 'eq1', 'plain');
  assert.equal(state.players[0].hand.length, before);
  assert.equal(state.players[0].board[0].atk, getCard('suzuki').atk + 1);
});

test('傘で防いだターンは装備者の攻撃力が1上がる', () => {
  let state = match();
  state.turn = 3;
  state.players[0].board = [boardUnit('guard', 'suzuki', {
    equip: { uid: 'eq', cardId: 'kasa' },
    firstBlock: true,
    maxHp: getCard('suzuki').hp,
  })];
  state.players[1].board = [boardUnit('atk', 'yamada')];
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  state = settle(applyAction(state, 1, { type: 'attack', attackerUid: 'atk', targetUid: 'guard' }).state);
  const guard = state.players[0].board.find((unit) => unit.uid === 'guard');
  assert.equal(guard.hp, getCard('suzuki').hp);
  assert.equal(guard.atk, getCard('suzuki').atk + 1);
  state = settle(applyAction(state, 1, { type: 'end_turn' }).state);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'guard').atk, getCard('suzuki').atk + 1);
});

test('ヘルメットは退場するダメージを1度だけ体力1で耐える', () => {
  let state = match();
  state.turn = 3;
  state.players[0].board = [boardUnit('guard', 'suzuki', {
    hp: 1,
    maxHp: getCard('suzuki').hp + 2,
    equip: { uid: 'eq', cardId: 'helmet' },
  })];
  state.players[1].board = [boardUnit('atk', 'yamada')];
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  state = settle(applyAction(state, 1, { type: 'attack', attackerUid: 'atk', targetUid: 'guard' }).state);
  assert.equal(state.players[0].board[0].hp, 1);
  state.players[1].board[0].attacksUsed = 0;
  state = settle(applyAction(state, 1, { type: 'attack', attackerUid: 'atk', targetUid: 'guard' }).state);
  assert.equal(state.players[0].board.length, 0);
});

test('かばんは装備者の退場で1度だけ手札に戻る', () => {
  let state = match();
  state.turn = 3;
  state.players[0].board = [boardUnit('guard', 'suzuki', {
    hp: 1,
    equip: { uid: 'eq', cardId: 'bag' },
  })];
  state.players[1].board = [boardUnit('atk', 'yamada')];
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  state = settle(applyAction(state, 1, { type: 'attack', attackerUid: 'atk', targetUid: 'guard' }).state);
  assert.equal(state.players[0].hand.some((card) => card.cardId === 'bag'), true);
  assert.equal(state.players[0].grave.includes('bag'), false);
});

test('眼鏡を付けた人物は潜伏を攻撃できる', () => {
  let state = match();
  state.turn = 3;
  state.players[0].board = [boardUnit('atk', 'yamada', { equip: { uid: 'eq', cardId: 'glasses' } })];
  state.players[1].board = [boardUnit('hide', 'kobayashi')];
  assert.equal(legalAttackTargets(state, 0, 'atk').includes('hide'), true);
  const attacked = applyAction(state, 0, { type: 'attack', attackerUid: 'atk', targetUid: 'hide' });
  assert.equal(attacked.ok, true, attacked.error);
});

test('腕時計をリーダーに付けるとターン終了時にコストが1戻る', () => {
  let state = match();
  state.players[0].leader.equip = { uid: 'eq', cardId: 'watch' };
  state.players[0].cost = 0;
  const ended = applyAction(state, 0, { type: 'end_turn' });
  assert.equal(ended.ok, true, ended.error);
  assert.equal(ended.state.players[0].cost, 1);
  state = settle(ended.state);
  state = settle(applyAction(state, 1, { type: 'end_turn' }).state);
  assert.equal(state.players[0].maxCost, 2);
  assert.equal(state.players[0].cost, 3);
});

test('スーツは自分のターン開始時に装備者を1回復する', () => {
  let state = match();
  state.players[0].board = [boardUnit('holder', 'suzuki', {
    hp: 1,
    maxHp: getCard('suzuki').hp + 1,
    equip: { uid: 'eq', cardId: 'suit' },
  })];
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  state = settle(applyAction(state, 1, { type: 'end_turn' }).state);
  assert.equal(state.players[0].board[0].hp, 2);
});

test('手帳はターン開始時に手札が4枚以下なら1枚引く', () => {
  let state = match();
  state.players[1].board = [boardUnit('holder', 'suzuki', { equip: { uid: 'eq', cardId: 'techo' } })];
  state.players[1].hand = state.players[1].hand.slice(0, 2);
  const before = state.players[1].hand.length;
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  assert.equal(state.players[1].hand.length, before + 2);
});
