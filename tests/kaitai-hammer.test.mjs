import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECKS, getCard } from '../js/cards.js';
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

function settle(state) {
  let next = state;
  while (next.phase === 'confirm') {
    const passed = applyAction(next, next.pending.responder, { type: 'pass_confirm' });
    assert.equal(passed.ok, true, passed.error);
    next = passed.state;
  }
  return next;
}

function match() {
  return finishOpening(createMatch({
    players: [
      { name: '先手', deck: STARTER_DECKS[0] },
      { name: '後手', deck: STARTER_DECKS[1] },
    ],
    rng: seqRng(5),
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

test('解体ハンマーは人物かリーダーを攻撃したとき装備をはがす', () => {
  const card = getCard('kaitai-hammer');
  const strip = card.effects.find((effect) => effect.op === 'strip_target_equip');
  assert.equal(strip.includeLeader, true);
  assert.equal(strip.name, 'はがし');
  assert.match(strip.text, /人物かリーダー/);
  assert.equal(card.effects.some((effect) => effect.name === '攻撃力' && effect.text.includes('攻撃力を+2')), true);

  let unitHit = match();
  unitHit.turn = 3;
  unitHit.players[0].board = [boardUnit('atk', 'ikeda', { equip: { uid: 'hammer', cardId: 'kaitai-hammer' } })];
  unitHit.players[1].board = [boardUnit('foe', 'sato', { equip: { uid: 'foe-eq', cardId: 'meishi' } })];
  unitHit = settle(applyAction(unitHit, 0, { type: 'attack', attackerUid: 'atk', targetUid: 'foe' }).state);
  assert.equal(unitHit.players[1].board[0].equip, null);
  assert.ok(unitHit.players[1].grave.includes('meishi'));

  let leaderHit = match();
  leaderHit.turn = 3;
  leaderHit.players[0].board = [boardUnit('atk', 'ikeda', { equip: { uid: 'hammer', cardId: 'kaitai-hammer' } })];
  leaderHit.players[1].leader.equip = { uid: 'leader-eq', cardId: 'meishi' };
  leaderHit = settle(applyAction(leaderHit, 0, {
    type: 'attack',
    attackerUid: 'atk',
    targetUid: leaderHit.players[1].leader.uid,
  }).state);
  assert.equal(leaderHit.players[1].leader.equip, null);
  assert.ok(leaderHit.players[1].grave.includes('meishi'));
});

test('軍手もリーダーを攻撃したとき装備をはがす', () => {
  const card = getCard('gunte');
  const strip = card.effects.find((effect) => effect.op === 'strip_target_equip');
  const hammer = getCard('kaitai-hammer').effects.find((effect) => effect.op === 'strip_target_equip');
  assert.equal(strip.includeLeader, true);
  assert.equal(strip.name, hammer.name);
  assert.equal(strip.text, hammer.text);
  assert.match(strip.text, /人物かリーダー/);
  assert.equal(card.effects.some((effect) => effect.name === '体力' && effect.text.includes('体力を+1')), true);

  let state = match();
  state.turn = 3;
  state.players[0].board = [boardUnit('atk', 'ikeda', { equip: { uid: 'gloves', cardId: 'gunte' } })];
  state.players[1].leader.equip = { uid: 'leader-eq', cardId: 'meishi' };
  state = settle(applyAction(state, 0, {
    type: 'attack',
    attackerUid: 'atk',
    targetUid: state.players[1].leader.uid,
  }).state);
  assert.equal(state.players[1].leader.equip, null);
  assert.ok(state.players[1].grave.includes('meishi'));
});
