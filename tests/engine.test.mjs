import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECKS, getCard } from '../js/cards.js';
import { validateDeck, loadCollection, UNLOCK_ALL } from '../js/collection.js';
import {
  applyAction,
  createMatch,
  viewForSeat,
  canUnitAttack,
  legalAttackTargets,
} from '../js/engine.js';

function seqRng(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function match() {
  return createMatch({
    players: [
      { name: '先手', deck: STARTER_DECKS[0] },
      { name: '後手', deck: STARTER_DECKS[1] },
    ],
    rng: seqRng(3),
    firstSeat: 0,
  });
}

test('初期デッキは合法', () => {
  const collection = loadCollection();
  for (const deck of STARTER_DECKS) {
    const result = validateDeck(deck, collection);
    assert.equal(result.ok, true, result.errors.join(','));
    assert.ok(deck.cards.length >= 30 && deck.cards.length <= 40);
  }
  assert.equal(UNLOCK_ALL, true);
});

test('開始時にリーダーが置かれ、先手はコスト1でドローする', () => {
  const state = match();
  assert.equal(state.players[0].leader.cardId, 'tanaka');
  assert.equal(state.players[0].leader.hp, 30);
  assert.equal(state.players[1].leader.hp, 30);
  assert.equal(state.players[0].maxCost, 1);
  assert.equal(state.players[0].cost, 1);
  assert.equal(state.players[0].hand.length, 4);
  assert.equal(state.players[1].hand.length, 4);
  assert.equal(state.active, 0);
});

test('人物は出したターンに攻撃できない', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].maxCost = 10;
  const suzuki = { uid: 'hand-suzuki', cardId: 'suzuki' };
  state.players[0].hand = [suzuki];
  const played = applyAction(state, 0, { type: 'play', uid: suzuki.uid });
  assert.equal(played.ok, true);
  state = played.state;
  assert.equal(state.players[0].board.length, 1);
  assert.equal(canUnitAttack(state, 0, state.players[0].board[0].uid), false);
});

test('リーダーを0以下にすると勝利', () => {
  let state = match();
  state.players[1].leader.hp = 2;
  state.players[0].leader.atk = 2;
  const result = applyAction(state, 0, {
    type: 'attack',
    attackerUid: state.players[0].leader.uid,
    targetUid: state.players[1].leader.uid,
  });
  assert.equal(result.ok, true);
  assert.equal(result.state.phase, 'over');
  assert.equal(result.state.winner, 0);
});

test('フィールドは後から出したカードで上書きされる', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].hand = [
    { uid: 'f1', cardId: 'kaigi' },
    { uid: 'f2', cardId: 'hanbo' },
  ];
  state = applyAction(state, 0, { type: 'play', uid: 'f1' }).state;
  assert.equal(state.field.cardId, 'kaigi');
  state = applyAction(state, 0, { type: 'play', uid: 'f2' }).state;
  assert.equal(state.field.cardId, 'hanbo');
});

test('装備は破壊されるまで残る', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].hand = [{ uid: 'eq1', cardId: 'meishi' }];
  const leaderUid = state.players[0].leader.uid;
  const result = applyAction(state, 0, { type: 'play', uid: 'eq1', targetUid: leaderUid });
  assert.equal(result.ok, true);
  assert.equal(result.state.players[0].leader.equip.cardId, 'meishi');
  assert.equal(result.state.players[0].leader.atk, getCard('tanaka').atk + 1);
});

test('カウンターで発言を無効にできる', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[1].cost = 10;
  state.players[0].hand = [{ uid: 'sp1', cardId: 'aisatsu' }];
  state.players[1].hand = [{ uid: 'ct1', cardId: 'matte' }];
  const hp = state.players[1].leader.hp;
  state = applyAction(state, 0, { type: 'play', uid: 'sp1' }).state;
  assert.equal(state.phase, 'counter');
  const countered = applyAction(state, 1, { type: 'play', uid: 'ct1' });
  assert.equal(countered.ok, true);
  assert.equal(countered.state.players[1].leader.hp, hp);
  assert.equal(countered.state.phase, 'main');
});

test('ターン終了で相手の最大コストが増える', () => {
  const state = match();
  const ended = applyAction(state, 0, { type: 'end_turn' });
  assert.equal(ended.ok, true);
  assert.equal(ended.state.active, 1);
  assert.equal(ended.state.players[1].maxCost, 1);
  assert.equal(ended.state.players[1].cost, 1);
});

test('相手視点では手札が隠される', () => {
  const state = match();
  const view = viewForSeat(state, 0);
  assert.equal(view.players[1].hand.every((c) => c.hidden), true);
  assert.equal(view.players[0].hand.every((c) => c.cardId), true);
  assert.equal(view.players[0].deck.length, 0);
  assert.ok(view.players[0].deckCount > 0);
});

test('守護がいるときの攻撃対象は守護だけ', () => {
  const state = match();
  state.players[1].board = [{
    uid: 'guard1',
    cardId: 'ito',
    atk: 1,
    hp: 4,
    maxHp: 4,
    bonusAtk: 0,
    bonusHp: 0,
    equip: null,
    sick: false,
    attacked: false,
    firstBlock: false,
  }];
  const targets = legalAttackTargets(state, 0, state.players[0].leader.uid);
  assert.deepEqual(targets, ['guard1']);
});

test('守護がいるとリーダーを直接攻撃できない', () => {
  let state = match();
  state.players[1].board = [{
    uid: 'guard1',
    cardId: 'ito',
    atk: 1,
    hp: 4,
    maxHp: 4,
    bonusAtk: 0,
    bonusHp: 0,
    equip: null,
    sick: false,
    attacked: false,
    firstBlock: false,
  }];
  const result = applyAction(state, 0, {
    type: 'attack',
    attackerUid: state.players[0].leader.uid,
    targetUid: state.players[1].leader.uid,
  });
  assert.equal(result.ok, false);
});
