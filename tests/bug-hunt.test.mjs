import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECKS, getCard } from '../js/cards.js';
import { applyAction, canUseHandCard, createMatch, listLegalTargets } from '../js/engine.js';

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

function match(leader0 = 'tanaka', leader1 = 'yamamoto') {
  return finishOpening(createMatch({
    players: [
      { name: '先手', deck: { leaderId: leader0, cards: STARTER_DECKS[0].cards } },
      { name: '後手', deck: { leaderId: leader1, cards: STARTER_DECKS[1].cards } },
    ],
    rng: seqRng(4),
    firstSeat: 0,
  }));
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
    attacksUsed: 0,
    firstBlock: false,
    stealthBroken: false,
    sick: false,
    ...extra,
  };
}

function give(state, seat, cardId, uid = `h-${cardId}`) {
  state.players[seat].hand.push({ uid, cardId });
  state.players[seat].cost = 10;
  state.players[seat].maxCost = 10;
  return uid;
}

function play(state, seat, uid, extra = {}) {
  const played = applyAction(state, seat, { type: 'play', uid, ...extra });
  assert.equal(played.ok, true, played.error);
  return pass(played.state);
}

test('助っ人がいても田中さんのまとめは引き、人物がいれば追加で引く', () => {
  let state = match('tanaka');
  state.players[0].board = [boardUnit('h1', 'helper')];
  const handBefore = state.players[0].hand.length;
  state = pass(applyAction(state, 0, { type: 'end_turn' }).state);
  state = pass(applyAction(state, 1, { type: 'end_turn' }).state);
  assert.equal(state.active, 0);
  assert.equal(state.players[0].hand.length, handBefore + 2);

  state = match('tanaka');
  state.players[0].board = [boardUnit('u1', 'yamada')];
  const withAlly = state.players[0].hand.length;
  state = pass(applyAction(state, 0, { type: 'end_turn' }).state);
  state = pass(applyAction(state, 1, { type: 'end_turn' }).state);
  assert.equal(state.players[0].hand.length, withAlly + 2);
});

test('助っ人の退場でも木村さんと石川さんの人物退場効果は働く', () => {
  let state = match('kimura');
  state.players[0].board = [boardUnit('h1', 'helper')];
  const honki = give(state, 0, 'honki');
  state = play(state, 0, honki, { targetUid: 'h1' });
  assert.equal(state.players[0].board.some((unit) => unit.cardId === 'helper'), false);

  state = match('kimura');
  state.players[0].board = [boardUnit('h1', 'helper')];
  state.players[0].board[0].hp = 0;
  const yamada = give(state, 0, 'yamada', 'play-yamada');
  const handBefore = state.players[0].hand.length;
  state = play(state, 0, yamada);
  assert.equal(state.players[0].board.some((unit) => unit.cardId === 'helper'), false);
  assert.equal(state.players[0].hand.length, handBefore);

  state = match('ishikawa');
  state.players[0].board = [boardUnit('h1', 'helper')];
  state.players[0].board[0].hp = 0;
  const ishikawaPlay = give(state, 0, 'yamada', 'play-yamada');
  state = play(state, 0, ishikawaPlay);
  assert.equal(state.players[0].allyDeathAtk || 0, 1);
  assert.equal(state.players[0].leader.atk, 2);
});

test('人物を対象にする発言は助っ人も選べる', () => {
  const state = match();
  state.players[0].board = [boardUnit('h1', 'helper'), boardUnit('u1', 'yamada')];
  state.players[1].board = [boardUnit('h2', 'helper'), boardUnit('u2', 'ikeda')];
  give(state, 0, 'honki');
  const targets = listLegalTargets(state, 0, 'honki');
  assert.deepEqual(targets.sort(), ['h1', 'h2', 'u1', 'u2']);
});

test('助かりますは味方の人物と助っ人を回復する', () => {
  let state = match();
  state.players[0].board = [
    boardUnit('u1', 'ikeda', { hp: 1 }),
    boardUnit('h1', 'helper-guard', { hp: 1 }),
  ];
  const uid = give(state, 0, 'tasukaru');
  state = play(state, 0, uid);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'u1').hp, 3);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'h1').hp, Math.min(getCard('helper-guard').hp, 3));
});

test('会議室の体力上昇は人物と助っ人に入る', () => {
  let state = match();
  state.players[0].board = [boardUnit('u1', 'yamada'), boardUnit('h1', 'helper')];
  const uid = give(state, 0, 'kaigi');
  state = play(state, 0, uid);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'u1').maxHp, getCard('yamada').hp + 1);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'h1').maxHp, getCard('helper').hp + 1);
});

test('作り直しますは墓地に装備がないと使えず、スクラップも減らない', () => {
  let state = match();
  state.players[0].scrap = 2;
  const uid = give(state, 0, 'tsukurinaoshimasu');
  const empty = applyAction(state, 0, { type: 'play', uid });
  assert.equal(empty.ok, false);
  assert.equal(empty.error, '戻せる装備がありません');
  assert.equal(state.players[0].scrap, 2);
  assert.equal(state.players[0].hand.some((item) => item.uid === uid), true);
  assert.equal(canUseHandCard(state, 0, uid), false);

  state.players[0].grave = ['meishi'];
  const need = applyAction(state, 0, { type: 'play', uid });
  assert.equal(need.ok, false);
  assert.equal(need.error, 'need_grave');
  assert.equal(canUseHandCard(state, 0, uid), true);
  state = play(state, 0, uid, { graveIndex: 0 });
  assert.equal(state.players[0].scrap, 0);
  assert.equal(state.players[0].hand.some((item) => item.cardId === 'meishi'), true);
});

test('捨てないでは墓地に装備がないと使えない', () => {
  const state = match();
  const uid = give(state, 0, 'sutenaide');
  const empty = applyAction(state, 0, { type: 'play', uid });
  assert.equal(empty.ok, false);
  assert.equal(empty.error, '戻せる装備がありません');
  assert.equal(canUseHandCard(state, 0, uid), false);
});

test('解体現場は今のターンの相手リーダーにダメージを与える', () => {
  let state = match('tanaka', 'yamamoto');
  state.field = { cardId: 'kaitai-genba', owner: 0 };
  state.players[1].leader.equip = { uid: 'eq1', cardId: 'meishi' };
  const uid = give(state, 0, 'matomete-kaishu');
  const hp0 = state.players[0].leader.hp;
  const hp1 = state.players[1].leader.hp;
  state = play(state, 0, uid, { targetUid: state.players[1].leader.uid });
  assert.equal(state.players[1].leader.equip, null);
  assert.equal(state.players[0].leader.hp, hp0);
  assert.equal(state.players[1].leader.hp, hp1 - 1);

  state = match('tanaka', 'yamamoto');
  state.field = { cardId: 'kaitai-genba', owner: 0 };
  state.players[0].leader.equip = { uid: 'eq2', cardId: 'meishi' };
  state = pass(applyAction(state, 0, { type: 'end_turn' }).state);
  const before0 = state.players[0].leader.hp;
  const before1 = state.players[1].leader.hp;
  const foeUid = give(state, 1, 'matomete-kaishu');
  state = play(state, 1, foeUid, { targetUid: state.players[0].leader.uid });
  assert.equal(state.players[0].leader.equip, null);
  assert.equal(state.players[0].leader.hp, before0 - 1);
  assert.equal(state.players[1].leader.hp, before1);
});

test('コスト不足や対象なしの手札は今は使えない', () => {
  const state = match();
  const uid = give(state, 0, 'yamada');
  state.players[0].cost = 0;
  assert.equal(canUseHandCard(state, 0, uid), false);
  state.players[0].cost = 10;
  assert.equal(canUseHandCard(state, 0, uid), true);
  const speech = give(state, 0, 'honki', 'h-honki');
  assert.equal(canUseHandCard(state, 0, speech), false);
});
