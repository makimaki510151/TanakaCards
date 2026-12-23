import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECKS, getCard } from '../js/cards.js';
import { applyAction, createMatch, viewForSeat } from '../js/engine.js';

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

function settle(state) {
  let next = state;
  for (let i = 0; i < 8 && next.phase === 'confirm'; i++) {
    const passed = applyAction(next, next.pending.responder, { type: 'pass_confirm' });
    assert.equal(passed.ok, true, passed.error);
    next = passed.state;
  }
  return next;
}

function match() {
  const state = finishOpening(createMatch({
    players: [
      { name: '先手', deck: { leaderId: 'tanaka', cards: STARTER_DECKS[0].cards } },
      { name: '後手', deck: { leaderId: 'tanaka', cards: STARTER_DECKS[1].cards } },
    ],
    rng: seqRng(3),
    firstSeat: 0,
  }));
  state.turn = 3;
  state.active = 0;
  state.phase = 'main';
  state.players[0].cost = 10;
  state.players[0].maxCost = 10;
  state.players[1].cost = 10;
  return state;
}

test('墓地は入った順にカードを残す', () => {
  let state = match();
  state.players[0].hand = [
    { uid: 'a', cardId: 'aisatsu' },
    { uid: 'b', cardId: 'kakunin' },
  ];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'a' }).state);
  state.players[0].cost = 10;
  state = settle(applyAction(state, 0, { type: 'play', uid: 'b' }).state);
  assert.deepEqual(state.players[0].grave, ['aisatsu', 'kakunin']);
  const view = viewForSeat(state, 1);
  assert.deepEqual(view.players[0].grave, ['aisatsu', 'kakunin']);
});

test('退場した人物と装備は人物、装備の順で墓地に入る', () => {
  let state = match();
  state.players[0].board = [{
    uid: 'u1',
    cardId: 'suzuki',
    atk: getCard('suzuki').atk,
    hp: 0,
    maxHp: getCard('suzuki').hp,
    bonusAtk: 0,
    bonusHp: 0,
    tempBuffs: [],
    equip: { uid: 'eq', cardId: 'meishi' },
    sick: false,
    attacksUsed: 0,
  }];
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  assert.deepEqual(state.players[0].grave.slice(-2), ['suzuki', 'meishi']);
});

test('言い直しますは選んだ位置の発言を手札に戻し、喧噪は減らさない', () => {
  let state = match();
  state.players[0].clamor = 2;
  state.players[0].grave = ['aisatsu', 'suzuki', 'aisatsu', 'kakunin'];
  state.players[0].hand = [{ uid: 'say', cardId: 'iinaoshi' }];
  const played = applyAction(state, 0, { type: 'play', uid: 'say', graveIndex: 2 });
  assert.equal(played.ok, true, played.error);
  state = settle(played.state);
  assert.deepEqual(state.players[0].hand.map((held) => held.cardId), ['aisatsu']);
  assert.deepEqual(state.players[0].grave, ['aisatsu', 'suzuki', 'kakunin', 'iinaoshi']);
  assert.equal(state.players[0].clamor, 3);
});

test('言い直しますは発言以外を墓地から戻せない', () => {
  const state = match();
  state.players[0].grave = ['suzuki', 'aisatsu'];
  state.players[0].hand = [{ uid: 'say', cardId: 'iinaoshi' }];
  const played = applyAction(state, 0, { type: 'play', uid: 'say', graveIndex: 0 });
  assert.equal(played.ok, false);
  assert.equal(played.error, 'その発言は戻せません');
  assert.deepEqual(state.players[0].grave, ['suzuki', 'aisatsu']);
});

test('手札がいっぱいなら言い直しますは墓地の同じ位置に残す', () => {
  let state = match();
  state.players[0].grave = ['aisatsu', 'kakunin'];
  state.players[0].hand = [{ uid: 'say', cardId: 'iinaoshi' }];
  state = applyAction(state, 0, { type: 'play', uid: 'say', graveIndex: 0 }).state;
  state.players[0].hand = Array.from({ length: 10 }, (_, index) => ({ uid: `h${index}`, cardId: 'suzuki' }));
  state = settle(state);
  assert.equal(state.players[0].hand.length, 10);
  assert.deepEqual(state.players[0].grave, ['aisatsu', 'kakunin', 'iinaoshi']);
});

test('言い直しますが無効なら墓地の発言は戻らない', () => {
  let state = match();
  state.players[0].grave = ['aisatsu'];
  state.players[0].hand = [{ uid: 'say', cardId: 'iinaoshi' }];
  state.players[1].hand = [{ uid: 'ct', cardId: 'matte' }];
  state = applyAction(state, 0, { type: 'play', uid: 'say', graveIndex: 0 }).state;
  state = applyAction(state, 1, { type: 'play', uid: 'ct' }).state;
  state = settle(state);
  assert.deepEqual(state.players[0].grave, ['aisatsu', 'iinaoshi']);
  assert.equal(state.players[0].hand.some((held) => held.cardId === 'aisatsu'), false);
});
