import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECKS, catalogCards, cardUsesClamor, getCard, isHecklerCard } from '../js/cards.js';
import {
  SERIES2_PACK_ID,
  drawPackCards,
  packCards,
  validateDeck,
} from '../js/collection.js';
import { applyAction, createMatch, effectiveCost, viewForSeat } from '../js/engine.js';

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

function fillerDeck(leaderId, extras = []) {
  const cards = [...extras];
  for (const id of STARTER_DECKS[0].cards) {
    if (cards.length >= 30) break;
    if (cards.filter((item) => item === id).length >= 3) continue;
    cards.push(id);
  }
  return { leaderId, cards };
}

function match(deck0, deck1 = STARTER_DECKS[1]) {
  return finishOpening(createMatch({
    players: [
      { name: '先手', deck: deck0 },
      { name: '後手', deck: deck1 },
    ],
    rng: seqRng(4),
    firstSeat: 0,
  }));
}

function giveCost(state, seat, cost) {
  state.players[seat].maxCost = Math.max(state.players[seat].maxCost, cost);
  state.players[seat].cost = cost;
  return state;
}

function playHeld(state, seat, cardId, extra = {}) {
  const held = state.players[seat].hand.find((item) => item.cardId === cardId);
  assert.ok(held, `${cardId}が手札にない`);
  const played = applyAction(state, seat, { type: 'play', uid: held.uid, ...extra });
  assert.equal(played.ok, true, played.error);
  return pass(played.state);
}

test('第2弾は44枚で、野次さんは一覧に出ない', () => {
  const series2 = catalogCards().filter((card) => card.pack === 'series2');
  assert.equal(series2.length, 44);
  assert.equal(getCard('yaji').token, true);
  assert.equal(isHecklerCard('yaji'), true);
  assert.equal(catalogCards().some((card) => card.id === 'yaji'), false);
  assert.equal(cardUsesClamor('aoki'), true);
  assert.equal(cardUsesClamor('zawatsuiteru'), false);
  assert.equal(cardUsesClamor('chotto-kiite'), true);
  const deck = fillerDeck('tanaka', ['yaji']);
  assert.equal(validateDeck(deck, null, { checkOwned: false }).ok, false);
});

test('第2弾パックは第2弾のカードだけを出す', () => {
  const listed = packCards(SERIES2_PACK_ID);
  const expected = catalogCards().filter((card) => card.pack === 'series2');
  assert.deepEqual(listed.map((card) => card.id), expected.map((card) => card.id));
  const ids = new Set(expected.map((card) => card.id));
  for (const id of drawPackCards(SERIES2_PACK_ID, () => 0.2)) {
    assert.equal(ids.has(id), true, id);
  }
});

test('発言の解決前は喧噪に数えず、解決後に1増える', () => {
  let state = match(fillerDeck('tanaka', ['kogoe', 'kogoe', 'kogoe']), STARTER_DECKS[0]);
  state = giveCost(state, 0, 3);
  state.players[0].hand = [{ uid: 'h-kogoe', cardId: 'kogoe' }];
  state.players[0].clamor = 0;
  const before = state.players[1].leader.hp;
  state = playHeld(state, 0, 'kogoe');
  assert.equal(state.players[1].leader.hp, before - 1);
  assert.equal(state.players[0].clamor, 1);
});

test('喧噪が3以上なら小声でどうぞのコストは0', () => {
  let state = match(fillerDeck('tanaka', ['kogoe']));
  state = giveCost(state, 0, 1);
  state.players[0].clamor = 3;
  state.players[0].hand = [{ uid: 'h-kogoe', cardId: 'kogoe' }];
  assert.equal(effectiveCost(state, 0, getCard('kogoe'), 'h-kogoe'), 0);
  state = playHeld(state, 0, 'kogoe');
  assert.equal(state.players[0].cost, 1);
  assert.equal(state.players[0].clamor, 4);
});

test('ちょっと聞いては喧噪3以上で2枚引く', () => {
  let state = match(fillerDeck('tanaka', ['chotto-kiite']));
  state = giveCost(state, 0, 2);
  state.players[0].clamor = 3;
  state.players[0].hand = [{ uid: 'h-draw', cardId: 'chotto-kiite' }];
  const handBefore = state.players[0].hand.length;
  const deckBefore = state.players[0].deck.length;
  state = playHeld(state, 0, 'chotto-kiite');
  assert.equal(state.players[0].hand.length, handBefore - 1 + 2);
  assert.equal(state.players[0].deck.length, deckBefore - 2);
});

test('喧噪使用カードがデッキにあるときだけ自分の喧噪を見せる', () => {
  const plain = match(STARTER_DECKS[0], STARTER_DECKS[1]);
  const plainView = viewForSeat(plain, 0);
  assert.equal(plainView.players[0].clamorVisible, false);
  assert.equal(plainView.players[0].clamor, null);

  const using = match(fillerDeck('tanaka', ['chotto-kiite', 'chotto-kiite']));
  const usingView = viewForSeat(using, 0);
  assert.equal(usingView.players[0].clamorVisible, true);
  assert.equal(usingView.players[0].clamor, 0);
});

test('相手の喧噪は、喧噪使用カードを見るまで出さない', () => {
  let state = match(
    STARTER_DECKS[0],
    fillerDeck('tanaka', ['chotto-kiite', 'chotto-kiite', 'chotto-kiite']),
  );
  let view = viewForSeat(state, 0);
  assert.equal(view.players[1].clamorVisible, false);
  assert.equal(view.players[1].clamor, null);
  assert.equal(view.players[1].clamorDeck, undefined);

  state = giveCost(state, 0, 1);
  const end = applyAction(state, 0, { type: 'end_turn' });
  assert.equal(end.ok, true, end.error);
  state = pass(end.state);
  state = giveCost(state, 1, 2);
  state.players[1].hand = [{ uid: 'h-foe', cardId: 'chotto-kiite' }];
  state = playHeld(state, 1, 'chotto-kiite');
  view = viewForSeat(state, 0);
  assert.equal(view.players[1].clamorVisible, true);
  assert.equal(view.players[1].clamor, 1);
});

test('自分が喧噪使用カードを出しても、相手の喧噪は出さない', () => {
  let state = match(fillerDeck('tanaka', ['chotto-kiite', 'chotto-kiite', 'chotto-kiite']), STARTER_DECKS[0]);
  state = giveCost(state, 0, 2);
  state.players[0].hand = [{ uid: 'h-own', cardId: 'chotto-kiite' }];
  state = playHeld(state, 0, 'chotto-kiite');
  const view = viewForSeat(state, 0);
  assert.equal(view.players[0].clamorVisible, true);
  assert.equal(view.players[0].clamor, 1);
  assert.equal(view.players[1].clamorVisible, false);
  assert.equal(view.players[1].clamor, null);
  const foeView = viewForSeat(state, 1);
  assert.equal(foeView.players[0].clamorVisible, true);
  assert.equal(foeView.players[0].clamor, 1);
});

test('相手リーダーが喧噪を使うなら開始時から相手の喧噪を出す', () => {
  const state = match(STARTER_DECKS[0], fillerDeck('aoki', ['tanaka', 'tanaka', 'tanaka']));
  const view = viewForSeat(state, 0);
  assert.equal(view.players[1].clamorVisible, true);
  assert.equal(view.players[1].clamor, 0);
});
