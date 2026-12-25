import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECKS, getCard } from '../js/cards.js';
import { applyAction, canUnitAttack, createMatch, viewForSeat } from '../js/engine.js';
import { nextAiAction } from '../js/ai.js';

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
  let next = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  next = settle(applyAction(next, 1, { type: 'end_turn' }).state);
  return next;
}

test('伊藤さんの案内は体力が一番低いブロック持ちを2回復する', () => {
  let state = match('ito');
  state.players[0].board = [
    boardUnit('block-u', 'ito', { hp: 2 }),
    boardUnit('plain-u', 'suzuki', { hp: 1 }),
  ];
  state = nextOwnTurn(state);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'block-u').hp, 4);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'plain-u').hp, 1);
});

test('小林さんの影打ちは味方の人物がまだ攻撃していなければ追加ダメージ', () => {
  let state = match('kobayashi', 'tanaka');
  state.turn = 2;
  state.players[1].board = [boardUnit('weak', 'sasaki')];
  const leaderUid = state.players[0].leader.uid;
  const hp = state.players[1].board[0].hp;
  state = settle(applyAction(state, 0, { type: 'attack', attackerUid: leaderUid, targetUid: 'weak' }).state);
  assert.equal(state.players[1].board[0].hp, hp - getCard('kobayashi').leaderAtk - 1);
});

test('加藤さんの門番はブロックを持つ味方のダメージを1減らす', () => {
  let state = match('kato');
  state.players[0].board = [boardUnit('guard', 'ito')];
  state.players[1].board = [boardUnit('atk', 'suzuki')];
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  const hp = state.players[0].board[0].hp;
  state = settle(applyAction(state, 1, { type: 'attack', attackerUid: 'atk', targetUid: 'guard' }).state);
  assert.equal(state.players[0].board[0].hp, hp - Math.max(0, getCard('suzuki').atk - 1));
});

test('吉田さんの根回しは見たカードを選び、相手には中身を見せない', () => {
  let state = match('yoshida');
  assert.equal(state.phase, 'look');
  assert.equal(state.players[0].hand.length, 3);
  assert.equal(state.pending.cards.length, 3);
  const hidden = viewForSeat(state, 1);
  assert.equal(hidden.pending.count, 3);
  assert.deepEqual(hidden.pending.cards, []);
  const takeId = state.pending.cards[1];
  const bottom = [state.pending.cards[2], state.pending.cards[0]];
  const handBefore = state.players[0].hand.length;
  const resolved = applyAction(state, 0, { type: 'look_resolve', takeIndex: 1, bottomOrder: [2, 0] });
  assert.equal(resolved.ok, true, resolved.error);
  state = resolved.state;
  assert.equal(state.phase, 'main');
  assert.equal(state.players[0].hand.length, handBefore + 1);
  assert.equal(state.players[0].hand.at(-1).cardId, takeId);
  assert.deepEqual(state.players[0].deck.slice(-2), bottom);
});

test('山田さんの先走りは人物がいないときだけ攻撃力を上げる', () => {
  let state = match('yamada');
  assert.equal(state.players[0].leader.atk, getCard('yamada').leaderAtk + 2);
  state.players[0].board = [boardUnit('ally', 'suzuki')];
  state = nextOwnTurn(state);
  assert.equal(state.players[0].leader.atk, getCard('yamada').leaderAtk);
});

test('佐々木さんの休憩は傷ついた味方だけ回復する', () => {
  let state = match('sasaki');
  state.players[0].board = [
    boardUnit('hurt', 'suzuki', { hp: 1 }),
    boardUnit('full', 'ito'),
  ];
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'hurt').hp, 2);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'full').hp, getCard('ito').hp);
});

test('井上さんの即応は速攻の人物だけ攻撃力を上げる', () => {
  let state = match('inoue');
  state.players[0].cost = 10;
  state.players[0].hand = [
    { uid: 'rush', cardId: 'inoue' },
    { uid: 'plain', cardId: 'suzuki' },
  ];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'rush' }).state);
  assert.equal(state.players[0].board[0].atk, getCard('inoue').atk + 1);
  state = settle(applyAction(state, 0, { type: 'play', uid: 'plain' }).state);
  assert.equal(state.players[0].board[1].atk, getCard('suzuki').atk);
});

test('林さんの声かけは他の味方が複数なら対象を選ぶ', () => {
  let state = match('hayashi');
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('a', 'suzuki'), boardUnit('b', 'ito')];
  state.players[0].hand = [{ uid: 'play', cardId: 'yamada' }];
  const played = applyAction(state, 0, { type: 'play', uid: 'play' });
  assert.equal(played.ok, true, played.error);
  state = played.state;
  assert.equal(state.phase, 'leader_choice');
  assert.deepEqual(state.pending.targets, ['a', 'b']);
  state = applyAction(state, 0, { type: 'leader_target', targetUid: 'b' }).state;
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'b').atk, getCard('ito').atk + 1);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'a').atk, getCard('suzuki').atk);
  assert.equal(state.phase, 'confirm');
});

test('斎藤さんの防壁はブロックを持つ人物の体力を永続で上げる', () => {
  let state = match('saito');
  state.players[0].cost = 10;
  state.players[0].hand = [{ uid: 'block', cardId: 'ito' }];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'block' }).state);
  assert.equal(state.players[0].board[0].maxHp, getCard('ito').hp + 2);
  assert.equal(state.players[0].board[0].hp, getCard('ito').hp + 2);
});

test('森さんの指摘は相手が出した人物に1ダメージ', () => {
  let state = match('mori', 'tanaka');
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  state.players[1].cost = 10;
  state.players[1].hand = [{ uid: 'play', cardId: 'suzuki' }];
  state = settle(applyAction(state, 1, { type: 'play', uid: 'play' }).state);
  assert.equal(state.players[1].board[0].hp, getCard('suzuki').hp - 1);
});

test('池田さんの居残りはコスト1の人物だけ体力を上げる', () => {
  let state = match('ikeda');
  state.players[0].cost = 10;
  state.players[0].hand = [
    { uid: 'one', cardId: 'yamada' },
    { uid: 'two', cardId: 'ito' },
  ];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'one' }).state);
  assert.equal(state.players[0].board[0].maxHp, getCard('yamada').hp + 1);
  state = settle(applyAction(state, 0, { type: 'play', uid: 'two' }).state);
  assert.equal(state.players[0].board[1].maxHp, getCard('ito').hp);
});

test('橋本さんの見切りは攻撃した相手の人物の攻撃力を下げる', () => {
  let state = match('tanaka', 'hashimoto');
  state.players[0].board = [boardUnit('atk', 'sasaki')];
  state = settle(applyAction(state, 0, {
    type: 'attack',
    attackerUid: 'atk',
    targetUid: state.players[1].leader.uid,
  }).state);
  assert.equal(state.players[0].board[0].atk, getCard('sasaki').atk - 1);
});

test('山下さんの小言は相手が人物を出すと相手リーダーに1ダメージ', () => {
  let state = match('yamashita', 'tanaka');
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  const hp = state.players[1].leader.hp;
  state.players[1].cost = 10;
  state.players[1].hand = [{ uid: 'foe-play', cardId: 'ito' }];
  state = settle(applyAction(state, 1, { type: 'play', uid: 'foe-play' }).state);
  assert.equal(state.players[1].leader.hp, hp - 1);
});

test('前田さんの巡回は味方の人物が少ないときだけ3回復する', () => {
  let state = match('maeda');
  state.players[0].board = [boardUnit('hurt', 'ito', { hp: 1 })];
  state.players[1].board = [boardUnit('foe-a', 'ito'), boardUnit('foe-b', 'yamada')];
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  assert.equal(state.players[0].board[0].hp, 4);
});

test('岡田さんの号砲はそのターン最初の人物のリーダー攻撃だけ追加する', () => {
  let state = match('okada', 'tanaka');
  state.players[0].board = [
    boardUnit('a', 'suzuki'),
    boardUnit('b', 'yamada'),
  ];
  const hp = state.players[1].leader.hp;
  state = settle(applyAction(state, 0, {
    type: 'attack',
    attackerUid: 'a',
    targetUid: state.players[1].leader.uid,
  }).state);
  assert.equal(state.players[1].leader.hp, hp - getCard('suzuki').atk - 2);
  const mid = state.players[1].leader.hp;
  state = settle(applyAction(state, 0, {
    type: 'attack',
    attackerUid: 'b',
    targetUid: state.players[1].leader.uid,
  }).state);
  assert.equal(state.players[1].leader.hp, mid - getCard('yamada').atk);
});

test('盾の留め具はブロック持ちだけ体力と堅牢を与える', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('guard', 'ito'), boardUnit('plain', 'suzuki')];
  state.players[0].hand = [
    { uid: 'eq1', cardId: 'tate-tome' },
    { uid: 'eq2', cardId: 'tate-tome' },
  ];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'eq1', targetUid: 'guard' }).state);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'guard').maxHp, getCard('ito').hp + 2);
  state = settle(applyAction(state, 0, { type: 'play', uid: 'eq2', targetUid: 'plain' }).state);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'plain').maxHp, getCard('suzuki').hp + 1);
  state.players[1].board = [boardUnit('atk', 'yamada')];
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  const hp = state.players[0].board.find((unit) => unit.uid === 'guard').hp;
  state = settle(applyAction(state, 1, { type: 'attack', attackerUid: 'atk', targetUid: 'guard' }).state);
  assert.equal(
    state.players[0].board.find((unit) => unit.uid === 'guard').hp,
    hp - Math.max(0, getCard('yamada').atk - 1),
  );
});

function killAlly(state, uid) {
  state.players[0].cost = 10;
  state.players[0].hand = [{ uid: `kill-${uid}`, cardId: 'honki' }];
  const played = applyAction(state, 0, { type: 'play', uid: `kill-${uid}`, targetUid: uid });
  assert.equal(played.ok, true, played.error);
  return settle(played.state);
}

test('石川さんの奮起は味方の退場でリーダーの攻撃力を上げ、最大5で自分のターン終了時に戻る', () => {
  let state = match('ishikawa');
  assert.equal(getCard('ishikawa').leaderAtk, 1);
  assert.equal(getCard('ishikawa').leaderHp, 26);
  assert.equal(state.players[0].leader.atk, 1);
  assert.equal(state.players[0].leader.hp, 26);
  const foeHp = state.players[1].leader.hp;
  state.players[0].board = [boardUnit('fallen', 'yamashita')];
  state = killAlly(state, 'fallen');
  assert.equal(state.players[0].leader.atk, 2);
  assert.equal(state.players[1].leader.hp, foeHp);

  state.players[0].board = Array.from({ length: 5 }, (_, index) => boardUnit(`more-${index}`, 'yamashita'));
  for (let index = 0; index < 5; index++) state = killAlly(state, `more-${index}`);
  assert.equal(state.players[0].leader.atk, 6);

  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  assert.equal(state.players[0].leader.atk, 1);
});

test('石川さんの奮起は相手のターンに得た攻撃力を自分のターンまで残す', () => {
  let state = match('ishikawa', 'tanaka');
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  state.players[0].board = [boardUnit('fallen', 'yamashita')];
  state.players[1].cost = 10;
  state.players[1].hand = [{ uid: 'foe-hit', cardId: 'honki' }];
  const played = applyAction(state, 1, { type: 'play', uid: 'foe-hit', targetUid: 'fallen' });
  assert.equal(played.ok, true, played.error);
  state = settle(played.state);
  assert.equal(state.players[0].leader.atk, 2);
  state = settle(applyAction(state, 1, { type: 'end_turn' }).state);
  assert.equal(state.active, 0);
  assert.equal(state.players[0].leader.atk, 2);
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  assert.equal(state.players[0].leader.atk, 1);
});

test('安藤さんの便乗は発言のあと相手の人物を選んでダメージを与える', () => {
  let state = match('ando', 'tanaka');
  state.players[0].cost = 10;
  state.players[0].hand = [{ uid: 'speech', cardId: 'aisatsu' }];
  state.players[1].board = [boardUnit('foe-a', 'suzuki'), boardUnit('foe-b', 'ito')];
  const played = applyAction(state, 0, { type: 'play', uid: 'speech' });
  assert.equal(played.ok, true, played.error);
  state = settle(played.state);
  assert.equal(state.phase, 'leader_choice');
  assert.equal(state.pending.seat, 0);
  assert.deepEqual(state.pending.targets, ['foe-a', 'foe-b']);
  const hp = state.players[1].board.find((unit) => unit.uid === 'foe-b').hp;
  const chosen = applyAction(state, 0, { type: 'leader_target', targetUid: 'foe-b' });
  assert.equal(chosen.ok, true, chosen.error);
  state = chosen.state;
  assert.equal(state.players[1].board.find((unit) => unit.uid === 'foe-b').hp, hp - 1);
  assert.equal(state.players[1].board.find((unit) => unit.uid === 'foe-a').hp, getCard('suzuki').hp);
});

test('宮崎さんの受け持ちはリーダーへの攻撃を助っ人へ移せる', () => {
  let state = match('tanaka', 'miyazaki');
  state.players[0].board = [boardUnit('atk', 'sasaki')];
  state.players[1].board = [boardUnit('helper', 'helper')];
  const leaderHp = state.players[1].leader.hp;
  const attacked = applyAction(state, 0, {
    type: 'attack',
    attackerUid: 'atk',
    targetUid: state.players[1].leader.uid,
  });
  assert.equal(attacked.ok, true, attacked.error);
  state = attacked.state;
  assert.equal(state.phase, 'leader_choice');
  assert.equal(state.pending.seat, 1);
  const used = applyAction(state, 1, { type: 'leader_optional', use: true });
  assert.equal(used.ok, true, used.error);
  state = settle(used.state);
  assert.equal(state.players[1].leader.hp, leaderHp);
  assert.equal(state.players[1].board.length, 0);
});

test('和田さんの号令は出したターンの助っ人も攻撃できる', () => {
  const state = match('wada', 'tanaka');
  state.players[0].board = [boardUnit('helper', 'helper', { sick: true })];
  assert.equal(canUnitAttack(state, 0, 'helper'), true);
});

test('横山さんの根回しで選ぶ手札は相手に見せない', () => {
  let state = match('yokoyama', 'tanaka');
  if (state.phase === 'leader_choice') {
    const opened = applyAction(state, 0, { type: 'leader_hand', handUid: state.pending.targets[0] });
    assert.equal(opened.ok, true, opened.error);
    state = opened.state;
  }
  state.players[0].hand = [
    { uid: 'speech-a', cardId: 'aisatsu' },
    { uid: 'speech-b', cardId: 'sumimasen' },
  ];
  state = nextOwnTurn(state);
  assert.equal(state.phase, 'leader_choice');
  assert.equal(state.pending.mode, 'hand');
  const hidden = viewForSeat(state, 1);
  assert.deepEqual(hidden.pending.targets, []);
  assert.equal(hidden.pending.count, 2);
});

test('CPUは根回しと声かけを自分で決める', () => {
  let look = match('yoshida');
  const lookAction = nextAiAction(look, 0);
  assert.equal(lookAction.type, 'look_resolve');
  look = applyAction(look, 0, lookAction).state;
  assert.equal(look.phase, 'main');

  let state = match('hayashi');
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('a', 'suzuki'), boardUnit('b', 'ito')];
  state.players[0].hand = [{ uid: 'play', cardId: 'yamada' }];
  state = applyAction(state, 0, { type: 'play', uid: 'play' }).state;
  const choice = nextAiAction(state, 0);
  assert.equal(choice.type, 'leader_target');
  state = applyAction(state, 0, choice).state;
  assert.equal(state.phase, 'confirm');
});
