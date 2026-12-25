import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECKS, catalogCards, getCard } from '../js/cards.js';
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

function give(state, seat, cardId) {
  state.players[seat].hand.push({ uid: `h-${cardId}-${state.players[seat].hand.length}`, cardId });
  state.players[seat].cost = 10;
  state.players[seat].maxCost = 10;
}

function play(state, seat, cardId, extra = {}) {
  const held = state.players[seat].hand.find((item) => item.cardId === cardId);
  assert.ok(held, cardId);
  const played = applyAction(state, seat, { type: 'play', uid: held.uid, ...extra });
  assert.equal(played.ok, true, played.error);
  return pass(played.state);
}

function settleCounter(state) {
  let next = state;
  while (next.phase === 'confirm') {
    const passed = applyAction(next, next.pending.responder, { type: 'pass_confirm' });
    assert.equal(passed.ok, true, passed.error);
    next = passed.state;
  }
  return next;
}

test('それは廃棄ですは装備をはがさなくても使え、敵味方どちらの装備もはがせる', () => {
  const card = getCard('sore-haiki');
  assert.equal(card.needsTarget, 'any_equip');
  assert.equal(card.optionalTarget, true);
  assert.equal(card.effects[1].text, '装備1つをはがして墓地へ送ってもよい。');

  let skip = match(fillerDeck('tanaka'), fillerDeck('sato'));
  skip.players[0].leader.equip = { uid: 'skip-ally-eq', cardId: 'meishi' };
  skip.players[1].leader.equip = { uid: 'skip-foe-eq', cardId: 'meishi' };
  skip = pass(applyAction(skip, 0, { type: 'end_turn' }).state);
  give(skip, 1, 'aisatsu');
  skip = applyAction(skip, 1, { type: 'play', uid: skip.players[1].hand.find((item) => item.cardId === 'aisatsu').uid }).state;
  give(skip, 0, 'sore-haiki');
  const skipped = applyAction(skip, 0, { type: 'play', uid: skip.players[0].hand.find((item) => item.cardId === 'sore-haiki').uid });
  assert.equal(skipped.ok, true, skipped.error);
  skip = settleCounter(skipped.state);
  assert.equal(skip.players[0].leader.hp, getCard('tanaka').leaderHp);
  assert.equal(skip.players[0].leader.equip?.cardId, 'meishi');
  assert.equal(skip.players[1].leader.equip?.cardId, 'meishi');

  let bare = match(fillerDeck('tanaka'), fillerDeck('sato'));
  bare = pass(applyAction(bare, 0, { type: 'end_turn' }).state);
  give(bare, 1, 'aisatsu');
  bare = applyAction(bare, 1, { type: 'play', uid: bare.players[1].hand.find((item) => item.cardId === 'aisatsu').uid }).state;
  give(bare, 0, 'sore-haiki');
  const rejected = applyAction(bare, 0, {
    type: 'play',
    uid: bare.players[0].hand.find((item) => item.cardId === 'sore-haiki').uid,
    targetUid: bare.players[1].leader.uid,
  });
  assert.equal(rejected.ok, false);

  let ally = match(fillerDeck('tanaka'), fillerDeck('sato'));
  ally.players[0].leader.equip = { uid: 'ally-eq', cardId: 'meishi' };
  ally = pass(applyAction(ally, 0, { type: 'end_turn' }).state);
  give(ally, 1, 'aisatsu');
  ally = applyAction(ally, 1, { type: 'play', uid: ally.players[1].hand.find((item) => item.cardId === 'aisatsu').uid }).state;
  give(ally, 0, 'sore-haiki');
  const allyPlay = applyAction(ally, 0, {
    type: 'play',
    uid: ally.players[0].hand.find((item) => item.cardId === 'sore-haiki').uid,
    targetUid: ally.players[0].leader.uid,
  });
  assert.equal(allyPlay.ok, true, allyPlay.error);
  ally = settleCounter(allyPlay.state);
  assert.equal(ally.players[0].leader.equip, null);
  assert.equal(ally.players[0].grave.includes('meishi'), true);

  let foe = match(fillerDeck('tanaka'), fillerDeck('sato'));
  foe.players[1].leader.equip = { uid: 'foe-eq', cardId: 'meishi' };
  foe = pass(applyAction(foe, 0, { type: 'end_turn' }).state);
  give(foe, 1, 'aisatsu');
  foe = applyAction(foe, 1, { type: 'play', uid: foe.players[1].hand.find((item) => item.cardId === 'aisatsu').uid }).state;
  give(foe, 0, 'sore-haiki');
  const foePlay = applyAction(foe, 0, {
    type: 'play',
    uid: foe.players[0].hand.find((item) => item.cardId === 'sore-haiki').uid,
    targetUid: foe.players[1].leader.uid,
  });
  assert.equal(foePlay.ok, true, foePlay.error);
  foe = settleCounter(foePlay.state);
  assert.equal(foe.players[1].leader.equip, null);
  assert.equal(foe.players[1].grave.includes('meishi'), true);
});

test('第2.5弾は20枚、第3弾は54枚、第3.5弾は20枚、第4弾は54枚', () => {
  assert.equal(catalogCards().filter((card) => card.pack === 'series25').length, 20);
  assert.equal(catalogCards().filter((card) => card.pack === 'series3').length, 54);
  assert.equal(catalogCards().filter((card) => card.pack === 'series35').length, 20);
  assert.equal(catalogCards().filter((card) => card.pack === 'series4').length, 54);
  assert.equal(getCard('sugawara').keywords.some((keyword) => keyword.id === 'lethal'), true);
  assert.equal(getCard('tanaka').keywords.some((keyword) => keyword.id === 'lethal'), false);
  assert.equal(getCard('zumen-case').cost, 2);
});

test('必殺はダメージ計算のあと人物を破壊し、傘では破壊しない', () => {
  let state = match(fillerDeck('tanaka', ['sugawara', 'sugawara', 'sugawara']));
  state = pass(applyAction(state, 0, { type: 'end_turn' }).state);
  give(state, 1, 'ito');
  state = play(state, 1, 'ito');
  const defender = state.players[1].board[0];
  state = pass(applyAction(state, 1, { type: 'end_turn' }).state);
  give(state, 0, 'sugawara');
  state = play(state, 0, 'sugawara');
  const attacker = state.players[0].board[0];
  attacker.sick = false;
  const hit = applyAction(state, 0, { type: 'attack', attackerUid: attacker.uid, targetUid: defender.uid });
  assert.equal(hit.ok, true, hit.error);
  state = pass(hit.state);
  assert.equal(state.players[1].board.length, 0);

  state = match(fillerDeck('tanaka', ['sugawara', 'sugawara', 'sugawara']));
  state = pass(applyAction(state, 0, { type: 'end_turn' }).state);
  give(state, 1, 'ito');
  state = play(state, 1, 'ito');
  give(state, 1, 'kasa');
  const blocked = state.players[1].board[0];
  state = play(state, 1, 'kasa', { targetUid: blocked.uid });
  state = pass(applyAction(state, 1, { type: 'end_turn' }).state);
  give(state, 0, 'sugawara');
  state = play(state, 0, 'sugawara');
  const lethal = state.players[0].board[0];
  lethal.sick = false;
  const umbrella = applyAction(state, 0, { type: 'attack', attackerUid: lethal.uid, targetUid: blocked.uid });
  assert.equal(umbrella.ok, true, umbrella.error);
  state = pass(umbrella.state);
  assert.equal(state.players[1].board.some((unit) => unit.uid === blocked.uid), true);
});

test('装備の上書きではスクラップが増え、退場では増えない', () => {
  let state = match(fillerDeck('tanaka', ['kessoku-band', 'yobi-neji', 'masuda']));
  give(state, 0, 'kessoku-band');
  state = play(state, 0, 'kessoku-band', { targetUid: state.players[0].leader.uid });
  assert.equal(state.players[0].scrap, 0);
  give(state, 0, 'yobi-neji');
  state = play(state, 0, 'yobi-neji', { targetUid: state.players[0].leader.uid });
  assert.equal(state.players[0].scrap, 2);
  give(state, 0, 'yamada');
  state = play(state, 0, 'yamada');
  const unit = state.players[0].board[0];
  give(state, 0, 'kessoku-band');
  state = play(state, 0, 'kessoku-band', { targetUid: unit.uid });
  const before = state.players[0].scrap;
  unit.hp = 0;
  state.players[0].board = state.players[0].board.filter((item) => item.uid !== unit.uid);
  assert.equal(state.players[0].scrap, before);
  const view = viewForSeat(state, 0);
  assert.equal(view.players[0].scrapVisible, true);
});

test('スクラップ使用カードがデッキにあるときだけ自分のスクラップを見せる', () => {
  const plain = match(STARTER_DECKS[0]);
  const plainView = viewForSeat(plain, 0);
  assert.equal(plainView.players[0].scrapVisible, false);
  assert.equal(plainView.players[0].scrap, null);
  const scrap = match(fillerDeck('tanaka', ['kessoku-band', 'kessoku-band', 'kessoku-band']));
  const view = viewForSeat(scrap, 0);
  assert.equal(view.players[0].scrapVisible, true);
  assert.equal(view.players[0].scrap, 0);
  const stripOnly = match(fillerDeck('tanaka', ['hazushite', 'hazushite', 'hazushite']));
  assert.equal(viewForSeat(stripOnly, 0).players[0].scrapVisible, true);
});

test('相手リーダーがスクラップを使うなら開始時から相手のスクラップを出す', () => {
  const state = match(STARTER_DECKS[0], fillerDeck('kikuchi', ['kessoku-band', 'kessoku-band', 'kessoku-band']));
  const view = viewForSeat(state, 0);
  assert.equal(view.players[1].scrapVisible, true);
  assert.equal(view.players[1].scrap, 0);
});

test('相手のスクラップは、スクラップ使用カードを見るまで出さない', () => {
  let state = match(STARTER_DECKS[0], fillerDeck('tanaka', ['kessoku-band', 'kessoku-band', 'kessoku-band']));
  let view = viewForSeat(state, 0);
  assert.equal(view.players[1].scrapVisible, false);
  assert.equal(view.players[1].scrap, null);
  assert.equal(view.players[1].scrapDeck, undefined);
  state = pass(applyAction(state, 0, { type: 'end_turn' }).state);
  give(state, 1, 'kessoku-band');
  state = play(state, 1, 'kessoku-band', { targetUid: state.players[1].leader.uid });
  view = viewForSeat(state, 0);
  assert.equal(view.players[1].scrapVisible, true);
  assert.equal(view.players[1].scrap, 0);
});

test('自分がスクラップ使用カードを出しても、相手のスクラップは出さない', () => {
  let state = match(fillerDeck('tanaka', ['kessoku-band', 'kessoku-band', 'kessoku-band']), STARTER_DECKS[0]);
  give(state, 0, 'kessoku-band');
  state = play(state, 0, 'kessoku-band', { targetUid: state.players[0].leader.uid });
  const view = viewForSeat(state, 0);
  assert.equal(view.players[0].scrapVisible, true);
  assert.equal(view.players[0].scrap, 0);
  assert.equal(view.players[1].scrapVisible, false);
  assert.equal(view.players[1].scrap, null);
  const foeView = viewForSeat(state, 1);
  assert.equal(foeView.players[0].scrapVisible, true);
  assert.equal(foeView.players[0].scrap, 0);
});

test('装備をはがすカードを見ると相手のスクラップを出す', () => {
  let state = match(STARTER_DECKS[0], fillerDeck('tanaka', ['hazushite', 'hazushite', 'hazushite']));
  assert.equal(viewForSeat(state, 0).players[1].scrapVisible, false);
  state = pass(applyAction(state, 0, { type: 'end_turn' }).state);
  give(state, 1, 'yamada');
  state = play(state, 1, 'yamada');
  give(state, 1, 'kasa');
  state = play(state, 1, 'kasa', { targetUid: state.players[1].board[0].uid });
  give(state, 1, 'hazushite');
  state = play(state, 1, 'hazushite', { targetUid: state.players[1].board[0].uid });
  const view = viewForSeat(state, 0);
  assert.equal(view.players[1].scrapVisible, true);
  assert.equal(view.players[1].scrap, 1);
});
