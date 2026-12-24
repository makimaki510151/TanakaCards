import test from 'node:test';
import assert from 'node:assert/strict';
import { combatCues } from '../js/sfx.js';

function player(leaderHp, board = []) {
  return {
    leader: { uid: 'leader', hp: leaderHp },
    board,
  };
}

test('攻撃で体力が減ったら振りとヒットの効果音を出す', () => {
  const prev = { players: [player(30, [{ uid: 'a', hp: 4 }]), player(30, [{ uid: 'b', hp: 3 }])] };
  const next = { players: [player(30, [{ uid: 'a', hp: 4 }]), player(30, [{ uid: 'b', hp: 1 }])] };
  assert.deepEqual(combatCues(prev, next, { type: 'attack' }), ['attack', 'damage']);
});

test('ダメージがなくても攻撃の効果音は出す', () => {
  const prev = { players: [player(30, [{ uid: 'a', hp: 4 }]), player(30)] };
  const next = { players: [player(30, [{ uid: 'a', hp: 4 }]), player(30)] };
  assert.deepEqual(combatCues(prev, next, { type: 'attack' }), ['attack']);
});

test('効果で体力が減ったらヒット音だけ出す', () => {
  const prev = { players: [player(30), player(20)] };
  const next = { players: [player(30), player(18)] };
  assert.deepEqual(combatCues(prev, next, { type: 'play' }), ['damage']);
});

test('倒した攻撃はヒット音と退場音を出す', () => {
  const prev = { players: [player(30, [{ uid: 'a', hp: 4 }]), player(30, [{ uid: 'b', hp: 1 }])], log: [] };
  const next = {
    players: [player(30, [{ uid: 'a', hp: 4 }]), player(30, [])],
    log: [{ text: '佐藤さんが退場した' }, { text: '田中さんが佐藤さんを攻撃' }],
  };
  assert.deepEqual(combatCues(prev, next, { type: 'attack' }), ['attack', 'damage', 'death']);
});

test('手札に戻しただけではヒット音を出さない', () => {
  const prev = { players: [player(30), player(30, [{ uid: 'b', hp: 3 }])], log: [] };
  const next = {
    players: [player(30), player(30, [])],
    log: [{ text: '田中さんが佐藤さんを手札に戻した' }],
  };
  assert.deepEqual(combatCues(prev, next, { type: 'play' }), []);
});
