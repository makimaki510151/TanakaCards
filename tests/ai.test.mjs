import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECKS, SERIES1_OFFLINE_DECKS } from '../js/cards.js';
import { applyAction, createMatch } from '../js/engine.js';
import { nextAiAction } from '../js/ai.js';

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
