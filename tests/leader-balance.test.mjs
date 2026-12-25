import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECKS, getCard } from '../js/cards.js';
import { applyAction, canUnitAttack, createMatch } from '../js/engine.js';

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

function match(leader0 = 'tanaka', leader1 = 'sato') {
  return finishOpening(createMatch({
    players: [
      { name: '先手', deck: { leaderId: leader0, cards: STARTER_DECKS[0].cards } },
      { name: '後手', deck: { leaderId: leader1, cards: STARTER_DECKS[1].cards } },
    ],
    rng: seqRng(3),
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
    sick: false,
    attacksUsed: 0,
    firstBlock: false,
    stealthBroken: false,
    ...extra,
  };
}

function nextOwnTurn(state) {
  let next = settle(applyAction(state, state.active, { type: 'end_turn' }).state);
  next = settle(applyAction(next, next.active, { type: 'end_turn' }).state);
  return next;
}

function play(state, seat, uid, extra = {}) {
  const played = applyAction(state, seat, { type: 'play', uid, ...extra });
  assert.equal(played.ok, true, played.error);
  return settle(played.state);
}

test('調整したリーダー効果の文と数値', () => {
  assert.equal(getCard('otsuka').leaderEffects[0].name, '先陣');
  assert.match(getCard('otsuka').leaderEffects[0].text, /永続で貫通/);
  assert.equal(getCard('katayama').leaderEffects[0].value, 3);
  assert.equal(getCard('onishi').leaderEffects[0].value, 2);
  assert.equal(getCard('matsuo').leaderEffects[0].limit, 5);
  assert.match(getCard('yoshida').leaderEffects[0].text, /カードを1枚引く代わりに/);
  assert.equal(getCard('kimura').leaderEffects[0].limit, 2);
  assert.equal(getCard('harada').leaderEffects[0].value, 3);
});

test('大塚さんの先陣は自分のターンに初めて出た人物へ貫通を付ける', () => {
  let state = match('otsuka', 'tanaka');
  assert.equal(canUnitAttack(state, 0, state.players[0].leader.uid), false);
  state.players[0].cost = 10;
  state.players[0].hand = [
    { uid: 'first', cardId: 'yamada' },
    { uid: 'second', cardId: 'inoue' },
  ];
  state.players[1].board = [
    boardUnit('weak-a', 'helper', { hp: 1, maxHp: 1 }),
    boardUnit('weak-b', 'helper', { hp: 1, maxHp: 1 }),
  ];
  state = play(state, 0, 'first');
  state = play(state, 0, 'second');
  const first = state.players[0].board.find((unit) => unit.cardId === 'yamada');
  const second = state.players[0].board.find((unit) => unit.cardId === 'inoue');
  assert.deepEqual(first.grantedKeywords, ['pierce']);
  assert.equal(second.grantedKeywords, undefined);
  const foeHp = state.players[1].leader.hp;
  state = settle(applyAction(state, 0, { type: 'attack', attackerUid: first.uid, targetUid: 'weak-a' }).state);
  assert.equal(state.players[1].leader.hp, foeHp - 1);
  state = settle(applyAction(state, 0, { type: 'attack', attackerUid: second.uid, targetUid: 'weak-b' }).state);
  assert.equal(state.players[1].leader.hp, foeHp - 1);
});

test('片山さんの付け替え打ちは上書きで相手リーダーに3ダメージ', () => {
  let state = match('katayama', 'tanaka');
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('wearer', 'suzuki', { equip: { uid: 'old', cardId: 'kessoku-band' } })];
  state.players[0].hand = [{ uid: 'eq', cardId: 'yobi-neji' }];
  const hp = state.players[1].leader.hp;
  state = play(state, 0, 'eq', { targetUid: 'wearer' });
  assert.equal(state.players[1].leader.hp, hp - 3);
});

test('大西さんの横やりは相手の装備者に2ダメージ', () => {
  let state = match('onishi');
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  state.players[1].cost = 10;
  state.players[1].board = [boardUnit('foe', 'ito')];
  state.players[1].hand = [{ uid: 'eq', cardId: 'yobi-neji' }];
  const hp = state.players[1].board[0].hp;
  state = play(state, 1, 'eq', { targetUid: 'foe' });
  assert.equal(state.players[1].board[0].hp, hp - 2);
});

test('松尾さんの消費一打は1ターンに5度まで', () => {
  let state = match('matsuo', 'tanaka');
  state.players[0].cost = 20;
  state.players[0].scrap = 20;
  const hp = state.players[1].leader.hp;
  for (let i = 0; i < 6; i++) {
    state.players[0].hand = [{ uid: `spend-${i}`, cardId: 'kuminaoshimasu' }];
    state = play(state, 0, `spend-${i}`);
  }
  assert.equal(state.players[1].leader.hp, hp - 5);
});

test('吉田さんの根回しは通常ドローの代わりになる', () => {
  let state = match('yoshida');
  assert.equal(state.players[0].hand.length, 3);
  const resolved = applyAction(state, 0, { type: 'look_resolve', takeIndex: 0, bottomOrder: [1, 2] });
  assert.equal(resolved.ok, true, resolved.error);
  state = resolved.state;
  assert.equal(state.players[0].hand.length, 4);
  state.players[0].deck = [];
  state.players[0].grave = ['yamada', 'suzuki', 'ito', 'kato'];
  const hp = state.players[0].leader.hp;
  state = nextOwnTurn(state);
  assert.equal(state.players[0].leader.hp, Math.floor(hp / 2));
  assert.equal(state.phase, 'look');
});

test('木村さんの引き継ぎは1ターンに2度まで', () => {
  let state = match('kimura');
  state.players[0].cost = 10;
  state.players[0].board = [
    boardUnit('h1', 'helper', { hp: 0 }),
    boardUnit('h2', 'helper', { hp: 0 }),
    boardUnit('h3', 'helper', { hp: 0 }),
  ];
  state.players[0].hand = [{ uid: 'play', cardId: 'yamada' }];
  const handBefore = state.players[0].hand.length;
  state = play(state, 0, 'play');
  assert.equal(state.players[0].board.some((unit) => unit.cardId === 'helper'), false);
  assert.equal(state.players[0].hand.length, handBefore + 1);
});

test('藤田さんの駆け抜けは初めての速攻のあとリーダーの攻撃力を上げる', () => {
  assert.equal(
    getCard('fujita').leaderEffects[0].text,
    'ターンで初めて味方の速攻を持つ人物が攻撃したあと、このターンの間、自分のリーダーの攻撃力を+2する。',
  );
  let state = match('fujita', 'tanaka');
  state.players[0].board = [
    boardUnit('plain', 'suzuki'),
    boardUnit('rush-a', 'yamada'),
    boardUnit('rush-b', 'inoue'),
  ];
  const base = getCard('fujita').leaderAtk;
  state = settle(applyAction(state, 0, { type: 'attack', attackerUid: 'plain', targetUid: state.players[1].leader.uid }).state);
  assert.equal(state.players[0].leader.atk, base);
  state = settle(applyAction(state, 0, { type: 'attack', attackerUid: 'rush-a', targetUid: state.players[1].leader.uid }).state);
  assert.equal(state.players[0].leader.atk, base + 2);
  state = settle(applyAction(state, 0, { type: 'attack', attackerUid: 'rush-b', targetUid: state.players[1].leader.uid }).state);
  assert.equal(state.players[0].leader.atk, base + 2);
  state = nextOwnTurn(state);
  assert.equal(state.players[0].leader.atk, base);
});

test('堀さんの丸腰は相手に装備がなければ相手リーダーへ2ダメージ', () => {
  assert.equal(getCard('hori').leaderEffects[0].text, '自分のターン終了時、相手の装備が1つもなければ、相手リーダーに2ダメージ。');
  let state = match('hori', 'tanaka');
  state.players[1].board = [boardUnit('foe', 'ito')];
  const leaderHp = state.players[1].leader.hp;
  const unitHp = state.players[1].board[0].hp;
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  assert.equal(state.players[1].leader.hp, leaderHp - 2);
  assert.equal(state.players[1].board[0].hp, unitHp);
  assert.equal(state.phase, 'main');

  state = match('hori', 'tanaka');
  state.players[1].board = [boardUnit('foe', 'ito', { equip: { uid: 'eq', cardId: 'kessoku-band' } })];
  const guarded = state.players[1].leader.hp;
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  assert.equal(state.players[1].leader.hp, guarded);
});

test('原田さんの指摘はターン終了時に相手の人物へ3ダメージ', () => {
  let state = match('harada');
  state.players[1].board = [boardUnit('foe', 'ito')];
  const hp = state.players[1].board[0].hp;
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  assert.equal(state.players[1].board[0].hp, hp - 3);
});
