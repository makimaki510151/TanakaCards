import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECKS, SERIES1_OFFLINE_DECKS, SERIES2_OFFLINE_DECKS, getCard, offlineDecks } from '../js/cards.js';
import { applyAction, createMatch } from '../js/engine.js';
import { nextAiAction, planFor } from '../js/ai.js';

function seqRng(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

test('CPU同士で試合が最後まで進む', () => {
  const rng = seqRng(11);
  let state = createMatch({
    players: [
      { name: 'CPU1', deck: STARTER_DECKS[0], isCPU: true },
      { name: 'CPU2', deck: STARTER_DECKS[1], isCPU: true },
    ],
    rng,
    firstSeat: 0,
  });
  for (let i = 0; i < 400 && state.phase !== 'over'; i++) {
    const seat = state.phase === 'mulligan'
      ? state.players.findIndex((player) => !player.mulliganReady)
      : state.phase === 'confirm' ? state.pending.responder : state.active;
    const action = nextAiAction(state, seat, rng);
    assert.ok(action, `手番${seat}で行動がない`);
    const result = applyAction(state, seat, action);
    assert.equal(result.ok, true, result.error);
    state = result.state;
  }
  assert.equal(state.phase, 'over');
  assert.ok(state.winner === 0 || state.winner === 1 || state.winner == null);
});

test('第1弾のオフラインデッキでもCPU同士で試合が最後まで進む', () => {
  const rng = seqRng(23);
  let state = createMatch({
    players: [
      { name: 'CPU1', deck: SERIES1_OFFLINE_DECKS[0], isCPU: true },
      { name: 'CPU2', deck: SERIES1_OFFLINE_DECKS[1], isCPU: true },
    ],
    rng,
    firstSeat: 0,
  });
  for (let i = 0; i < 500 && state.phase !== 'over'; i++) {
    const seat = state.phase === 'mulligan'
      ? state.players.findIndex((player) => !player.mulliganReady)
      : state.phase === 'confirm' ? state.pending.responder : state.active;
    const action = nextAiAction(state, seat, rng);
    assert.ok(action, `手番${seat}で行動がない`);
    const result = applyAction(state, seat, action);
    assert.equal(result.ok, true, result.error);
    state = result.state;
  }
  assert.equal(state.phase, 'over');
  assert.ok(state.winner === 0 || state.winner === 1 || state.winner == null);
});

function finishMulligan(state) {
  let next = state;
  for (const seat of [0, 1]) {
    next = applyAction(next, seat, { type: 'mulligan', uids: [] }).state;
    next = applyAction(next, seat, { type: 'mulligan_confirm' }).state;
  }
  return next;
}

function unit(cardId, uid) {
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
  };
}

function ready(deck, foe = STARTER_DECKS[0]) {
  const state = finishMulligan(createMatch({
    players: [
      { name: 'CPU', deck, isCPU: true },
      { name: '相手', deck: foe, isCPU: true },
    ],
    rng: seqRng(5),
    firstSeat: 0,
  }));
  state.active = 0;
  state.phase = 'main';
  state.turn = 3;
  state.players[0].cost = 6;
  state.players[0].maxCost = 6;
  return state;
}

test('オフラインの相手デッキごとにCPUの狙いが分かれる', () => {
  for (const deck of offlineDecks()) {
    const state = ready(deck);
    assert.equal(state.players[0].deckId, deck.id);
    assert.equal(planFor(state, 0).id, deck.id);
  }
});

test('田中さんのデッキは、田のつく人物へ一声を使う', () => {
  const state = ready(STARTER_DECKS[0]);
  state.players[0].board = [unit('yamada', 'u-yama'), unit('hayashi', 'u-haya')];
  state.players[0].hand = [{ uid: 'h-hitokoe', cardId: 'ta-hitokoe' }];
  const action = nextAiAction(state, 0);
  assert.equal(action.type, 'play');
  assert.equal(action.uid, 'h-hitokoe');
  assert.equal(action.targetUid, 'u-yama');
});

test('守り的なデッキは、先にブロック役を出す', () => {
  const state = ready(STARTER_DECKS[1], STARTER_DECKS[2]);
  state.players[0].leader.hp = 16;
  state.players[0].board = [];
  state.players[0].hand = [
    { uid: 'h-ito', cardId: 'ito' },
    { uid: 'h-sasaki', cardId: 'sasaki' },
  ];
  state.players[1].board = [unit('yamada', 'f-yama')];
  const action = nextAiAction(state, 0);
  assert.equal(action.type, 'play');
  assert.equal(action.uid, 'h-ito');
});

test('攻撃的なデッキは、止めがいなければリーダーを攻める', () => {
  const state = ready(STARTER_DECKS[2]);
  state.players[0].cost = 0;
  state.players[0].hand = [];
  state.players[0].board = [unit('inoue', 'u-ino')];
  state.players[1].board = [unit('ikeda', 'f-ike')];
  const action = nextAiAction(state, 0);
  assert.equal(action.type, 'attack');
  assert.equal(action.targetUid, state.players[1].leader.uid);
});

test('召喚の守りデッキは、場を埋めずに助っ人を呼ぶ', () => {
  const state = ready(SERIES1_OFFLINE_DECKS[0]);
  state.players[0].board = [unit('miura', 'u1'), unit('takeuchi', 'u2'), unit('kudo', 'u3'), unit('ishii', 'u4')];
  state.players[0].hand = [
    { uid: 'h-help', cardId: 'tetsudatte' },
    { uid: 'h-nishi', cardId: 'nishimura' },
  ];
  const action = nextAiAction(state, 0);
  assert.equal(action.type, 'play');
  assert.equal(action.uid, 'h-help');
});

test('召喚の総出デッキは、助っ人がいるときに人数分の押しを使う', () => {
  const state = ready(SERIES1_OFFLINE_DECKS[1]);
  state.players[0].board = [unit('helper', 'h1'), unit('helper', 'h2'), unit('helper-rush', 'h3')];
  state.players[0].hand = [{ uid: 'h-hitode', cardId: 'hitode-osu' }];
  const action = nextAiAction(state, 0);
  assert.equal(action.type, 'play');
  assert.equal(action.uid, 'h-hitode');
});

test('第2弾のオフラインデッキでもCPU同士で試合が最後まで進む', () => {
  const rng = seqRng(29);
  let state = createMatch({
    players: [
      { name: 'CPU1', deck: SERIES2_OFFLINE_DECKS[0], isCPU: true },
      { name: 'CPU2', deck: SERIES2_OFFLINE_DECKS[1], isCPU: true },
    ],
    rng,
    firstSeat: 0,
  });
  for (let i = 0; i < 500 && state.phase !== 'over'; i++) {
    const seat = state.phase === 'mulligan'
      ? state.players.findIndex((player) => !player.mulliganReady)
      : state.phase === 'confirm' ? state.pending.responder : state.active;
    const action = nextAiAction(state, seat, rng);
    assert.ok(action, `手番${seat}で行動がない`);
    const result = applyAction(state, seat, action);
    assert.equal(result.ok, true, result.error);
    state = result.state;
  }
  assert.equal(state.phase, 'over');
});

test('攻撃的なデッキは、重い人物を引き直す', () => {
  const state = createMatch({
    players: [
      { name: 'CPU', deck: STARTER_DECKS[2], isCPU: true },
      { name: '相手', deck: STARTER_DECKS[0], isCPU: true },
    ],
    rng: seqRng(9),
    firstSeat: 0,
  });
  state.players[0].hand = [
    { uid: 'h-yama', cardId: 'yamada' },
    { uid: 'h-matsu', cardId: 'matsumoto' },
    { uid: 'h-mori', cardId: 'mori' },
  ];
  const action = nextAiAction(state, 0);
  assert.equal(action.type, 'mulligan');
  assert.deepEqual(action.uids, ['h-matsu', 'h-mori']);
});

test('オフラインの各デッキでもCPU同士で試合が終わる', () => {
  for (const deck of offlineDecks()) {
    const rng = seqRng(17);
    let state = createMatch({
      players: [
        { name: 'CPU1', deck, isCPU: true },
        { name: 'CPU2', deck: STARTER_DECKS[1], isCPU: true },
      ],
      rng,
      firstSeat: 0,
    });
    for (let i = 0; i < 500 && state.phase !== 'over'; i++) {
      const seat = state.phase === 'mulligan'
        ? state.players.findIndex((player) => !player.mulliganReady)
        : state.phase === 'confirm' ? state.pending.responder : state.active;
      const action = nextAiAction(state, seat, rng);
      assert.ok(action, `${deck.id}の手番${seat}で行動がない`);
      const result = applyAction(state, seat, action);
      assert.equal(result.ok, true, result.error);
      state = result.state;
    }
    assert.equal(state.phase, 'over', deck.id);
  }
});

