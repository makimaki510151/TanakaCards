import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECKS, catalogCards, getCard, isHelperCard } from '../js/cards.js';
import {
  SERIES0_PACK_ID,
  SERIES1_PACK_ID,
  drawPackCards,
  validateDeck,
} from '../js/collection.js';
import { applyAction, createMatch } from '../js/engine.js';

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

function pass(state) {
  let next = state;
  while (next.phase === 'confirm') {
    const passed = applyAction(next, next.pending.responder, { type: 'pass_confirm' });
    assert.equal(passed.ok, true, passed.error);
    next = passed.state;
  }
  return next;
}

function summonDeck() {
  return {
    leaderId: 'tanaka',
    cards: [
      'nishimura', 'nishimura', 'nishimura',
      'tetsudatte', 'tetsudatte', 'tetsudatte',
      'yamada', 'yamada', 'yamada',
      'ikeda', 'ikeda', 'ikeda',
      'suzuki', 'suzuki', 'suzuki',
      'hayashi', 'hayashi', 'hayashi',
      'ito', 'ito', 'ito',
      'kobayashi', 'kobayashi', 'kobayashi',
      'sasaki', 'sasaki', 'sasaki',
      'yamamoto', 'yamamoto', 'yamamoto',
    ],
  };
}

function match() {
  return finishOpening(createMatch({
    players: [
      { name: '先手', deck: summonDeck() },
      { name: '後手', deck: STARTER_DECKS[1] },
    ],
    rng: seqRng(3),
    firstSeat: 0,
  }));
}

function giveCost(state, seat, cost) {
  state.players[seat].maxCost = Math.max(state.players[seat].maxCost, cost);
  state.players[seat].cost = cost;
  return state;
}

function playNamed(state, seat, cardId) {
  const held = state.players[seat].hand.find((item) => item.cardId === cardId);
  assert.ok(held, `${cardId}が手札にない`);
  const played = applyAction(state, seat, { type: 'play', uid: held.uid });
  assert.equal(played.ok, true, played.error);
  return pass(played.state);
}

test('第1弾は44枚で、助っ人は一覧に出ない', () => {
  const series1 = catalogCards().filter((card) => card.pack === 'series1');
  assert.equal(series1.length, 44);
  assert.equal(catalogCards().some((card) => card.token), false);
  assert.equal(isHelperCard(getCard('helper')), true);
  assert.equal(isHelperCard(getCard('helper-guard')), true);
  assert.equal(isHelperCard(getCard('helper-rush')), true);
  assert.equal(getCard('helper-rush').keywords[0].id, 'rush');
});

test('第1弾パックは第1弾のカードだけを出す', () => {
  const ids = new Set(catalogCards().filter((card) => card.pack === 'series1').map((card) => card.id));
  for (const id of drawPackCards(SERIES1_PACK_ID, () => 0.2)) {
    assert.equal(ids.has(id), true, id);
  }
  const series0 = new Set(catalogCards().filter((card) => card.pack === 'starter' || card.pack === 'series0').map((card) => card.id));
  for (const id of drawPackCards(SERIES0_PACK_ID, () => 0.2)) {
    assert.equal(series0.has(id), true, id);
  }
});

test('助っ人はデッキに入れられない', () => {
  const deck = summonDeck();
  deck.cards[0] = 'helper';
  const checked = validateDeck(deck, null, { checkOwned: false });
  assert.equal(checked.ok, false);
});

test('西村さんを出すと助っ人さんが召喚される', () => {
  let state = match();
  state = giveCost(state, 0, 2);
  state.players[0].hand = [{ uid: 'h-nishi', cardId: 'nishimura' }];
  state = playNamed(state, 0, 'nishimura');
  const names = state.players[0].board.map((unit) => getCard(unit.cardId).name);
  assert.deepEqual(names, ['西村さん', '助っ人さん']);
  assert.equal(state.players[0].board[1].sick, true);
});

test('場が5体なら召喚に失敗する', () => {
  let state = match();
  state = giveCost(state, 0, 4);
  state.players[0].board = ['yamada', 'ikeda', 'suzuki', 'hayashi'].map((cardId, index) => ({
    uid: `b${index}`,
    cardId,
    atk: 1,
    hp: 2,
    maxHp: 2,
    bonusAtk: 0,
    bonusHp: 0,
    tempBuffs: [],
    equip: null,
    attacksUsed: 0,
    sick: false,
  }));
  state.players[0].hand = [{ uid: 'h-nishi', cardId: 'nishimura' }];
  state = playNamed(state, 0, 'nishimura');
  assert.equal(state.players[0].board.length, 5);
  assert.equal(state.players[0].board.some((unit) => unit.cardId === 'helper'), false);
  assert.equal(state.log.some((entry) => entry.text.includes('召喚に失敗')), true);
});

test('手伝ってくださいで助っ人さんを召喚する', () => {
  let state = match();
  state = giveCost(state, 0, 2);
  state.players[0].hand = [{ uid: 'h-help', cardId: 'tetsudatte' }];
  state = playNamed(state, 0, 'tetsudatte');
  assert.equal(state.players[0].board.length, 1);
  assert.equal(state.players[0].board[0].cardId, 'helper');
});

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

test('班長の帽子を付けた人物が人物を退場させると助っ人さんを召喚する', () => {
  let state = match();
  state.turn = 3;
  state.players[0].board = [boardUnit('atk1', 'yamada', { equip: { uid: 'eq1', cardId: 'hancho-boshi' } })];
  state.players[1].board = [boardUnit('foe1', 'ikeda')];
  const attacked = applyAction(state, 0, { type: 'attack', attackerUid: 'atk1', targetUid: 'foe1' });
  assert.equal(attacked.ok, true, attacked.error);
  state = pass(attacked.state);
  assert.equal(state.players[1].board.length, 0);
  assert.deepEqual(state.players[0].board.map((unit) => unit.cardId), ['yamada', 'helper']);
  assert.equal(state.players[0].board[0].atk, getCard('yamada').atk + 1);
  assert.equal(state.players[0].board[0].maxHp, getCard('yamada').hp + 1);
});

test('班長の帽子を付けたリーダーが人物を退場させても助っ人さんを召喚する', () => {
  let state = match();
  state.turn = 3;
  state.players[0].leader.equip = { uid: 'eq-leader', cardId: 'hancho-boshi' };
  state.players[1].board = [boardUnit('foe1', 'ikeda')];
  const attacked = applyAction(state, 0, {
    type: 'attack',
    attackerUid: state.players[0].leader.uid,
    targetUid: 'foe1',
  });
  assert.equal(attacked.ok, true, attacked.error);
  state = pass(attacked.state);
  assert.equal(state.players[1].board.length, 0);
  assert.deepEqual(state.players[0].board.map((unit) => unit.cardId), ['helper']);
  assert.equal(state.players[0].leader.atk, getCard('tanaka').leaderAtk + 1);
  assert.equal(state.players[0].leader.maxHp, getCard('tanaka').leaderHp + 1);
});

test('班長の帽子の装備者が同じ攻撃で倒れても、空いた枠へ助っ人さんを召喚する', () => {
  let state = match();
  state.turn = 3;
  state.players[0].board = [
    boardUnit('atk1', 'yamada', { hp: 1, equip: { uid: 'eq1', cardId: 'hancho-boshi' } }),
    boardUnit('a2', 'ikeda'),
    boardUnit('a3', 'suzuki'),
    boardUnit('a4', 'hayashi'),
    boardUnit('a5', 'ito'),
  ];
  state.players[1].board = [boardUnit('foe1', 'ikeda', { equip: { uid: 'eq-foe', cardId: 'kujo-bako' } })];
  const hatHolder = state.players[0].board[0];
  hatHolder.maxHp = getCard('yamada').hp + 1;
  hatHolder.hp = 1;
  const attacked = applyAction(state, 0, { type: 'attack', attackerUid: 'atk1', targetUid: 'foe1' });
  assert.equal(attacked.ok, true, attacked.error);
  state = pass(attacked.state);
  assert.equal(state.players[0].board.some((unit) => unit.uid === 'atk1'), false);
  assert.equal(state.players[0].board.some((unit) => unit.cardId === 'helper'), true);
  assert.equal(state.players[0].board.length, 5);
});

test('出勤簿は味方の助っ人の数だけ装備者の攻撃力を上げ、最大2まで', () => {
  let state = match();
  state = giveCost(state, 0, 10);
  state.players[0].board = [boardUnit('u1', 'suzuki')];
  state.players[0].hand = [{ uid: 'eq1', cardId: 'shukkinbo' }];
  const equipped = applyAction(state, 0, { type: 'play', uid: 'eq1', targetUid: 'u1' });
  assert.equal(equipped.ok, true, equipped.error);
  state = pass(equipped.state);
  assert.equal(state.players[0].board[0].atk, getCard('suzuki').atk);

  state.players[0].hand = [{ uid: 'h1', cardId: 'tetsudatte' }];
  state = playNamed(state, 0, 'tetsudatte');
  assert.equal(state.players[0].board.filter((unit) => unit.cardId === 'helper').length, 1);
  assert.equal(state.players[0].board[0].atk, getCard('suzuki').atk + 1);

  state.players[0].board.push(
    boardUnit('h2', 'helper'),
    boardUnit('h3', 'helper-guard'),
  );
  state.players[0].hand = [{ uid: 'h4', cardId: 'tetsudatte' }];
  state = playNamed(state, 0, 'tetsudatte');
  assert.equal(state.players[0].board.filter((unit) => getCard(unit.cardId).name.includes('助っ人')).length, 4);
  assert.equal(state.players[0].board[0].atk, getCard('suzuki').atk + 2);
});

test('出勤簿をリーダーに装備しても、味方の助っ人の数だけ攻撃力が上がる', () => {
  let state = match();
  state = giveCost(state, 0, 10);
  const leaderUid = state.players[0].leader.uid;
  const base = getCard(state.players[0].leader.cardId).leaderAtk;
  state.players[0].hand = [{ uid: 'eq1', cardId: 'shukkinbo' }];
  const equipped = applyAction(state, 0, { type: 'play', uid: 'eq1', targetUid: leaderUid });
  assert.equal(equipped.ok, true, equipped.error);
  state = pass(equipped.state);
  assert.equal(state.players[0].leader.equip.cardId, 'shukkinbo');
  assert.equal(state.players[0].leader.atk, base);

  state.players[0].hand = [{ uid: 'h1', cardId: 'tetsudatte' }];
  state = playNamed(state, 0, 'tetsudatte');
  assert.equal(state.players[0].leader.atk, base + 1);

  state.players[0].board.push(boardUnit('h2', 'helper'), boardUnit('h3', 'helper'));
  state.players[0].hand = [{ uid: 'n1', cardId: 'nishimura' }];
  state = playNamed(state, 0, 'nishimura');
  assert.ok(state.players[0].board.filter((unit) => getCard(unit.cardId).name.includes('助っ人')).length >= 2);
  assert.equal(state.players[0].leader.atk, base + 2);
});

test('出勤簿の装備者は、助っ人が退場すると攻撃力が戻る', () => {
  let state = match();
  state = giveCost(state, 0, 10);
  const leaderUid = state.players[0].leader.uid;
  const base = getCard(state.players[0].leader.cardId).leaderAtk;
  state.players[0].hand = [
    { uid: 'eq1', cardId: 'shukkinbo' },
    { uid: 'h1', cardId: 'tetsudatte' },
  ];
  state = pass(applyAction(state, 0, { type: 'play', uid: 'eq1', targetUid: leaderUid }).state);
  state = playNamed(state, 0, 'tetsudatte');
  assert.equal(state.players[0].leader.atk, base + 1);

  const helper = state.players[0].board.find((unit) => unit.cardId === 'helper');
  helper.hp = 0;
  const ended = applyAction(state, 0, { type: 'end_turn' });
  assert.equal(ended.ok, true, ended.error);
  state = pass(ended.state);
  assert.equal(state.players[0].board.some((unit) => unit.cardId === 'helper'), false);
  assert.equal(state.players[0].leader.atk, base);
});

test('退場した助っ人は使用札に入らない', () => {
  let state = match();
  state = giveCost(state, 0, 2);
  state.players[0].hand = [{ uid: 'h-help', cardId: 'tetsudatte' }];
  state = playNamed(state, 0, 'tetsudatte');
  state.players[0].board[0].hp = 0;
  const ended = applyAction(state, 0, { type: 'end_turn' });
  assert.equal(ended.ok, true, ended.error);
  state = pass(ended.state);
  assert.equal(state.players[0].grave.includes('helper'), false);
});
