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
  computedAtk,
  shouldHoldEndTurn,
  unusedAttackers,
} from '../js/engine.js';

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

function match() {
  return finishOpening(createMatch({
    players: [
      { name: '先手', deck: STARTER_DECKS[0] },
      { name: '後手', deck: STARTER_DECKS[1] },
    ],
    rng: seqRng(3),
    firstSeat: 0,
  }));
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

test('初期デッキは合法', () => {
  const collection = loadCollection();
  assert.equal(STARTER_DECKS.length, 3);
  assert.deepEqual(STARTER_DECKS.map((deck) => deck.name), [
    '田中さんのデッキ',
    '守り的なデッキ',
    '攻撃的なデッキ',
  ]);
  assert.equal(STARTER_DECKS[0].leaderId, 'tanaka');
  assert.equal(STARTER_DECKS[1].leaderId, 'sato');
  assert.equal(STARTER_DECKS[2].leaderId, 'watanabe');
  for (const deck of STARTER_DECKS) {
    const result = validateDeck(deck, collection, { checkOwned: false });
    assert.equal(result.ok, true, `${deck.name}: ${result.errors.join(',')}`);
    assert.ok(deck.cards.length >= 30 && deck.cards.length <= 40);
  }
  assert.equal(UNLOCK_ALL, false);
});

test('初期手札のあと、両者は1度だけ引き直せる', () => {
  let state = createMatch({
    players: [
      { name: '先手', deck: STARTER_DECKS[0] },
      { name: '後手', deck: STARTER_DECKS[1] },
    ],
    rng: seqRng(3),
    firstSeat: 0,
  });
  assert.equal(state.phase, 'mulligan');
  assert.equal(state.turn, 0);
  assert.equal(state.players[0].hand.length, 3);
  assert.equal(state.players[1].hand.length, 4);
  const before = state.players[1].hand.map((held) => held.uid);
  const returned = before.slice(0, 2);
  const redraw = applyAction(state, 1, { type: 'mulligan', uids: returned });
  assert.equal(redraw.ok, true, redraw.error);
  state = redraw.state;
  assert.equal(state.phase, 'mulligan');
  assert.equal(state.players[1].hand.length, 4);
  assert.equal(state.players[1].mulliganDone, true);
  assert.equal(state.players[1].mulliganReady, false);
  assert.equal(returned.every((uid) => state.players[1].hand.some((held) => held.uid === uid)), false);
  assert.equal(state.log.some((entry) => entry.text === '後手が手札を2枚引き直した'), true);
  assert.equal(state.log.some((entry) => entry.cards?.length && entry.text.includes('引き直した')), false);
  const again = applyAction(state, 1, { type: 'mulligan', uids: [] });
  assert.equal(again.ok, false);
  const confirmed = applyAction(state, 1, { type: 'mulligan_confirm' });
  assert.equal(confirmed.ok, true, confirmed.error);
  state = confirmed.state;
  assert.equal(state.phase, 'mulligan');
  const kept = applyAction(state, 0, { type: 'mulligan', uids: [] });
  assert.equal(kept.ok, true, kept.error);
  state = kept.state;
  assert.equal(state.phase, 'main');
  assert.equal(state.turn, 1);
  assert.equal(state.players[0].hand.length, 4);
  assert.equal(state.players[1].hand.length, 4);
});

test('開始時にリーダーが置かれ、先手はコスト1でドローする', () => {
  const state = match();
  assert.equal(state.players[0].leader.cardId, 'tanaka');
  assert.equal(state.players[0].leader.hp, getCard('tanaka').leaderHp);
  assert.equal(state.players[1].leader.hp, getCard('sato').leaderHp);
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

test('席1が先行なら席1から始まり、先行の制限も席1に付く', () => {
  const state = finishOpening(createMatch({
    players: [
      { name: 'ホスト', deck: STARTER_DECKS[0] },
      { name: 'ゲスト', deck: STARTER_DECKS[1] },
    ],
    rng: seqRng(3),
    firstSeat: 1,
  }));
  assert.equal(state.firstSeat, 1);
  assert.equal(state.active, 1);
  assert.equal(state.players[1].hand.length, 4);
  assert.equal(state.players[0].hand.length, 4);
  assert.equal(state.players[1].maxCost, 1);
  assert.equal(state.players[0].maxCost, 0);
  assert.equal(canUnitAttack(state, 1, state.players[1].leader.uid), false);
  assert.ok(state.log.some((entry) => entry.text === 'ゲストが先行'));
});

test('攻撃できる人物がいるターン終了は1度だけ止める', () => {
  const first = match();
  assert.equal(unusedAttackers(first, 0).length, 0);
  assert.equal(shouldHoldEndTurn(first, 0, false), false);

  let state = settle(applyAction(first, 0, { type: 'end_turn' }).state);
  state = settle(applyAction(state, 1, { type: 'end_turn' }).state);
  assert.equal(state.active, 0);
  assert.ok(unusedAttackers(state, 0).some((unit) => unit.uid === state.players[0].leader.uid));
  assert.equal(shouldHoldEndTurn(state, 0, false), true);
  assert.equal(shouldHoldEndTurn(state, 0, true), false);
  assert.equal(shouldHoldEndTurn(state, 1, false), false);
});

test('先行の1ターン目はリーダーで攻撃できない', () => {
  const state = match();
  assert.equal(canUnitAttack(state, 0, state.players[0].leader.uid), false);
  const result = applyAction(state, 0, {
    type: 'attack',
    attackerUid: state.players[0].leader.uid,
    targetUid: state.players[1].leader.uid,
  });
  assert.equal(result.ok, false);
});

test('リーダーを0以下にすると勝利', () => {
  let state = match();
  state.turn = 2;
  state.players[1].leader.hp = 1;
  state.players[0].leader.atk = 2;
  const result = applyAction(state, 0, {
    type: 'attack',
    attackerUid: state.players[0].leader.uid,
    targetUid: state.players[1].leader.uid,
  });
  assert.equal(result.ok, true);
  assert.equal(result.state.phase, 'over');
  assert.equal(result.state.winner, 0);
  assert.equal(result.state.players[1].leader.hp, 0);
});

test('攻撃しても相手から殴り返されない', () => {
  let state = match();
  state.players[0].board = [boardUnit('atk1', 'suzuki')];
  state.players[1].board = [boardUnit('def1', 'ikeda')];
  const hp = state.players[0].board[0].hp;
  state = applyAction(state, 0, { type: 'attack', attackerUid: 'atk1', targetUid: 'def1' }).state;
  assert.equal(state.players[0].board[0].hp, hp);
  assert.equal(state.players[1].board[0].hp, getCard('ikeda').hp - getCard('suzuki').atk);
});

test('フィールドは後から出したカードで上書きされる', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].hand = [
    { uid: 'f1', cardId: 'kaigi' },
    { uid: 'f2', cardId: 'hanbo' },
  ];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'f1' }).state);
  assert.equal(state.field.cardId, 'kaigi');
  state = settle(applyAction(state, 0, { type: 'play', uid: 'f2' }).state);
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
  assert.equal(result.state.players[0].leader.atk, getCard('tanaka').leaderAtk + 1);
});

test('コスト0のカウンターは残りコストがなくても使える', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[1].cost = 0;
  state.players[0].hand = [{ uid: 'sp1', cardId: 'aisatsu' }];
  state.players[1].hand = [{ uid: 'ct1', cardId: 'matte' }];
  state = applyAction(state, 0, { type: 'play', uid: 'sp1' }).state;
  const countered = applyAction(state, 1, { type: 'play', uid: 'ct1' });
  assert.equal(countered.ok, true);
  assert.equal(countered.state.players[1].cost, 0);
});

test('カウンターで発言を無効にできる', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[1].cost = 10;
  state.players[0].hand = [{ uid: 'sp1', cardId: 'aisatsu' }];
  state.players[1].hand = [{ uid: 'ct1', cardId: 'matte' }];
  const hp = state.players[1].leader.hp;
  state = applyAction(state, 0, { type: 'play', uid: 'sp1' }).state;
  assert.equal(state.phase, 'confirm');
  assert.equal(state.players[1].leader.hp, hp);
  const countered = applyAction(state, 1, { type: 'play', uid: 'ct1' });
  assert.equal(countered.ok, true);
  state = settle(countered.state);
  assert.equal(state.players[1].leader.hp, hp);
  assert.equal(state.phase, 'main');
});

test('カウンターへの確認中にもカウンターできる', () => {
  let state = match();
  state.players[1].leaderId = 'tanaka';
  state.players[1].leader.cardId = 'tanaka';
  state.players[1].leader.hp = getCard('tanaka').leaderHp;
  state.players[1].leader.maxHp = getCard('tanaka').leaderHp;
  state.players[0].cost = 10;
  state.players[1].cost = 10;
  state.players[0].hand = [
    { uid: 'sp1', cardId: 'aisatsu' },
    { uid: 'ct0', cardId: 'matte' },
  ];
  state.players[1].hand = [{ uid: 'ct1', cardId: 'matte' }];
  const hp = state.players[1].leader.hp;
  state = applyAction(state, 0, { type: 'play', uid: 'sp1' }).state;
  state = applyAction(state, 1, { type: 'play', uid: 'ct1' }).state;
  assert.equal(state.phase, 'confirm');
  assert.equal(state.pending.responder, 0);
  state = applyAction(state, 0, { type: 'play', uid: 'ct0' }).state;
  state = settle(state);
  assert.equal(state.players[1].leader.hp, hp - 1);
});

test('ターン終了で相手の最大コストが増える', () => {
  const state = match();
  const ended = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  assert.equal(ended.active, 1);
  assert.equal(ended.players[1].maxCost, 1);
  assert.equal(ended.players[1].cost, 1);
});

test('相手視点では手札が隠される', () => {
  const state = match();
  const view = viewForSeat(state, 0);
  assert.equal(view.players[1].hand.every((c) => c.hidden), true);
  assert.equal(view.players[0].hand.every((c) => c.cardId), true);
  assert.equal(view.players[0].deck.length, 0);
  assert.ok(view.players[0].deckCount > 0);
});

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

test('ブロックがいるとリーダーを攻撃できず、他の人物は攻撃できる', () => {
  const state = match();
  state.turn = 2;
  state.players[1].board = [
    boardUnit('block1', 'ito'),
    boardUnit('other1', 'suzuki'),
  ];
  const targets = legalAttackTargets(state, 0, state.players[0].leader.uid);
  assert.deepEqual(targets, ['block1', 'other1']);
  const blocked = applyAction(state, 0, {
    type: 'attack',
    attackerUid: state.players[0].leader.uid,
    targetUid: state.players[1].leader.uid,
  });
  assert.equal(blocked.ok, false);
  const hit = applyAction(state, 0, {
    type: 'attack',
    attackerUid: state.players[0].leader.uid,
    targetUid: 'other1',
  });
  assert.equal(hit.ok, true);
});

test('速攻は出したターンに攻撃できる', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].hand = [{ uid: 'hand-tanaka', cardId: 'inoue' }];
  state = applyAction(state, 0, { type: 'play', uid: 'hand-tanaka' }).state;
  const uid = state.players[0].board[0].uid;
  assert.equal(canUnitAttack(state, 0, uid), true);
});

test('複撃2は同じターンに2回攻撃できる', () => {
  let state = match();
  state.players[0].board = [boardUnit('atk1', 'takahashi')];
  state.players[1].leader.hp = getCard('sato').leaderHp;
  const first = applyAction(state, 0, {
    type: 'attack',
    attackerUid: 'atk1',
    targetUid: state.players[1].leader.uid,
  });
  assert.equal(first.ok, true);
  state = settle(first.state);
  assert.equal(canUnitAttack(state, 0, 'atk1'), true);
  const second = applyAction(state, 0, {
    type: 'attack',
    attackerUid: 'atk1',
    targetUid: state.players[1].leader.uid,
  });
  assert.equal(second.ok, true);
  assert.equal(canUnitAttack(second.state, 0, 'atk1'), false);
});

test('このターンの攻撃力上昇はターン終了で消える', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('ally1', 'suzuki')];
  state.players[0].hand = [{ uid: 'sp-isoide', cardId: 'isoide' }];
  const before = state.players[0].board[0].atk;
  state = settle(applyAction(state, 0, { type: 'play', uid: 'sp-isoide', targetUid: 'ally1' }).state);
  assert.equal(state.players[0].board[0].atk, before + 2);
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  assert.equal(state.players[0].board[0].atk, before);
});

test('潜伏中の人物は攻撃されない', () => {
  const state = match();
  state.players[1].board = [boardUnit('stealth1', 'kobayashi')];
  const targets = legalAttackTargets(state, 0, state.players[0].leader.uid);
  assert.equal(targets.includes('stealth1'), false);
  assert.equal(targets.includes(state.players[1].leader.uid), true);
});

test('潜伏とブロックだけの場は潜伏人物を攻撃できる', () => {
  const state = match();
  state.players[1].board = [boardUnit('wall1', 'uehara')];
  const targets = legalAttackTargets(state, 0, state.players[0].leader.uid);
  assert.equal(targets.includes('wall1'), true);
  assert.equal(targets.includes(state.players[1].leader.uid), false);
});

test('潜伏していない人物がいると潜伏人物は攻撃されない', () => {
  const state = match();
  state.players[1].board = [
    boardUnit('wall1', 'uehara'),
    boardUnit('seen1', 'suzuki'),
  ];
  const targets = legalAttackTargets(state, 0, state.players[0].leader.uid);
  assert.equal(targets.includes('wall1'), false);
  assert.equal(targets.includes('seen1'), true);
  assert.equal(targets.includes(state.players[1].leader.uid), false);
});

test('高コストのリーダー攻撃力は人物時より低い', () => {
  const shimizu = getCard('shimizu');
  assert.ok(shimizu.leaderAtk < shimizu.atk);
  const state = finishOpening(createMatch({
    players: [
      { name: '先手', deck: { ...STARTER_DECKS[0], leaderId: 'shimizu', cards: STARTER_DECKS[0].cards.map((id) => (id === 'shimizu' ? 'tanaka' : id)) } },
      { name: '後手', deck: STARTER_DECKS[1] },
    ],
    rng: seqRng(3),
    firstSeat: 0,
  }));
  assert.equal(state.players[0].leader.atk, shimizu.leaderAtk);
});

test('鈴木さんのリーダー時効果で開始コストが増える', () => {
  const state = finishOpening(createMatch({
    players: [
      { name: '先手', deck: { ...STARTER_DECKS[0], leaderId: 'suzuki', cards: STARTER_DECKS[0].cards.map((id) => (id === 'suzuki' ? 'tanaka' : id)) } },
      { name: '後手', deck: STARTER_DECKS[1] },
    ],
    rng: seqRng(3),
    firstSeat: 0,
  }));
  assert.equal(state.players[0].maxCost, 1);
  assert.equal(state.players[0].cost, 2);
});

test('佐藤さんのリーダーは受けるダメージを1減らす', () => {
  let state = match();
  state.turn = 2;
  state.players[0].leader.atk = 2;
  const hp = state.players[1].leader.hp;
  const result = applyAction(state, 0, {
    type: 'attack',
    attackerUid: state.players[0].leader.uid,
    targetUid: state.players[1].leader.uid,
  });
  assert.equal(result.ok, true);
  assert.equal(result.state.players[1].leader.hp, hp - 1);
});

test('先制で攻撃された人物はそのターン攻撃できない', () => {
  let state = match();
  state.players[0].board = [boardUnit('atk1', 'hashimoto')];
  state.players[1].board = [boardUnit('def1', 'watanabe')];
  state = settle(applyAction(state, 0, { type: 'attack', attackerUid: 'atk1', targetUid: 'def1' }).state);
  assert.equal(canUnitAttack(state, 1, 'def1'), false);
  assert.ok(state.players[1].board[0].hp > 0);
});

test('田中コールは名前に田がある味方だけを強化する', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('tanaka-u', 'tanaka'), boardUnit('sato-u', 'sato')];
  state.players[0].hand = [{ uid: 'call', cardId: 'tanaka-call' }];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'call' }).state);
  const tanaka = state.players[0].board.find((unit) => unit.uid === 'tanaka-u');
  const sato = state.players[0].board.find((unit) => unit.uid === 'sato-u');
  assert.equal(tanaka.atk, getCard('tanaka').atk + 1);
  assert.equal(tanaka.maxHp, getCard('tanaka').hp + 1);
  assert.equal(sato.atk, getCard('sato').atk);
  assert.equal(sato.maxHp, getCard('sato').hp);
});

test('田中印の判子は田の名前なら攻撃力を2上げる', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('tanaka-u', 'tanaka'), boardUnit('sato-u', 'sato')];
  state.players[0].hand = [
    { uid: 'hanko1', cardId: 'hanko' },
    { uid: 'hanko2', cardId: 'hanko' },
  ];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'hanko1', targetUid: 'tanaka-u' }).state);
  state.players[0].cost = 10;
  state = settle(applyAction(state, 0, { type: 'play', uid: 'hanko2', targetUid: 'sato-u' }).state);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'tanaka-u').atk, getCard('tanaka').atk + 2);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'sato-u').atk, getCard('sato').atk + 1);
});

test('田植えは名前に田がある人物だけを上げる', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('ikeda-u', 'ikeda')];
  state.players[1].board = [boardUnit('suzuki-u', 'suzuki')];
  state.players[0].hand = [{ uid: 'taue', cardId: 'taue' }];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'taue' }).state);
  assert.equal(state.players[0].board[0].atk, getCard('ikeda').atk + 1);
  assert.equal(state.players[0].board[0].maxHp, getCard('ikeda').hp + 1);
  assert.equal(state.players[1].board[0].atk, getCard('suzuki').atk);
});

test('山の呼び声は名前に山がある味方だけを強化する', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('yama-u', 'yamamoto'), boardUnit('tanaka-u', 'tanaka')];
  state.players[0].hand = [{ uid: 'yama-call', cardId: 'yama-yobigoe' }];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'yama-call' }).state);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'yama-u').atk, getCard('yamamoto').atk + 1);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'tanaka-u').atk, getCard('tanaka').atk);
});

test('山崩しは名前に山がある相手だけ攻撃力を下げる', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[1].board = [boardUnit('yama-u', 'yamamoto'), boardUnit('sato-u', 'sato')];
  state.players[0].hand = [{ uid: 'kuzushi', cardId: 'yama-kuzushi' }];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'kuzushi' }).state);
  assert.equal(state.players[1].board.find((unit) => unit.uid === 'yama-u').atk, getCard('yamamoto').atk - 1);
  assert.equal(state.players[1].board.find((unit) => unit.uid === 'sato-u').atk, getCard('sato').atk);
});

test('防壁訓練はブロックを持つ人物の体力を上げる', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('ito-u', 'ito'), boardUnit('suzuki-u', 'suzuki')];
  state.players[0].hand = [{ uid: 'kunren', cardId: 'boheki-kunren' }];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'kunren' }).state);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'ito-u').maxHp, getCard('ito').hp + 1);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'suzuki-u').maxHp, getCard('suzuki').hp);
});

test('速攻崩しは速攻を持つ相手だけ攻撃力を下げる', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[1].board = [boardUnit('tanaka-u', 'tanaka'), boardUnit('sato-u', 'sato')];
  state.players[0].hand = [{ uid: 'sokko', cardId: 'sokko-kuzushi' }];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'sokko' }).state);
  assert.equal(state.players[1].board.find((unit) => unit.uid === 'tanaka-u').atk, Math.max(0, getCard('tanaka').atk - 2));
  assert.equal(state.players[1].board.find((unit) => unit.uid === 'sato-u').atk, getCard('sato').atk);
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  assert.equal(state.players[1].board.find((unit) => unit.uid === 'tanaka-u').atk, Math.max(0, getCard('tanaka').atk - 2));
  state = settle(applyAction(state, 1, { type: 'end_turn' }).state);
  assert.equal(state.players[1].board.find((unit) => unit.uid === 'tanaka-u').atk, getCard('tanaka').atk);
});

test('手札が上限でも一旦保留は人物を手札に戻す', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[1].hand = Array.from({ length: 10 }, (_, i) => ({ uid: `full-${i}`, cardId: 'yamada' }));
  state.players[1].board = [boardUnit('foe', 'suzuki')];
  state.players[0].hand = [{ uid: 'bounce', cardId: 'horyu' }];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'bounce', targetUid: 'foe' }).state);
  assert.equal(state.players[1].board.length, 0);
  assert.equal(state.players[1].hand.length, 11);
  assert.equal(state.players[1].hand.some((held) => held.cardId === 'suzuki'), true);
  assert.equal(state.players[1].grave.includes('suzuki'), false);
});

test('勝敗が決まったあとに勝利の記録を重ねない', () => {
  let state = finishOpening(createMatch({
    players: [
      { name: '先手', deck: { leaderId: 'matsumoto', cards: STARTER_DECKS[0].cards } },
      { name: '後手', deck: { leaderId: 'tanaka', cards: STARTER_DECKS[1].cards } },
    ],
    firstSeat: 0,
  }));
  state.players[1].leader.hp = 1;
  state.players[0].cost = 10;
  state.players[0].hand = [{ uid: 'aisatsu', cardId: 'aisatsu' }];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'aisatsu' }).state);
  assert.equal(state.phase, 'over');
  assert.equal(state.winner, 0);
  assert.equal(state.log.filter((entry) => entry.text.includes('勝ち')).length, 1);
});

test('両者のリーダーが同時に倒れたら引き分け', () => {
  let state = match();
  state.players[0].leader.hp = 0;
  state.players[1].leader.hp = 0;
  state.players[0].cost = 10;
  state.players[0].hand = [{ uid: 'unit', cardId: 'yamada' }];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'unit' }).state);
  assert.equal(state.phase, 'over');
  assert.equal(state.winner, null);
});

test('傘を外すと最初のダメージ無効もなくなる', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('guard', 'saito', { equip: { uid: 'eq-kasa', cardId: 'kasa' }, firstBlock: true })];
  state.players[0].hand = [{ uid: 'meishi', cardId: 'meishi' }];
  state.players[1].board = [boardUnit('atk', 'watanabe')];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'meishi', targetUid: 'guard' }).state);
  assert.equal(state.players[0].board[0].equip.cardId, 'meishi');
  assert.equal(state.players[0].board[0].firstBlock, false);
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  const hp = state.players[0].board[0].hp;
  state = settle(applyAction(state, 1, { type: 'attack', attackerUid: 'atk', targetUid: 'guard' }).state);
  assert.equal(state.players[0].board[0].hp, hp - getCard('watanabe').atk);
});

test('山札切れでリーダーが倒れても開始時回復では戻らない', () => {
  let state = finishOpening(createMatch({
    players: [
      { name: '先手', deck: STARTER_DECKS[0] },
      { name: '後手', deck: { leaderId: 'ito', cards: STARTER_DECKS[1].cards } },
    ],
    firstSeat: 0,
  }));
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  state = settle(applyAction(state, 1, { type: 'end_turn' }).state);
  state.players[1].leader.hp = 1;
  state.players[1].deck = [];
  state.players[1].grave = ['yamada'];
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  assert.equal(state.phase, 'over');
  assert.equal(state.winner, 0);
  assert.equal(state.players[1].leader.hp, 0);
});

test('ダブルチェックは1枚引いて相手リーダーに1ダメージ', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].hand = [{ uid: 'dc', cardId: 'doublecheck' }];
  state.players[1].leaderId = 'tanaka';
  state.players[1].leader.cardId = 'tanaka';
  state.players[1].leader.hp = getCard('tanaka').leaderHp;
  state.players[1].leader.maxHp = getCard('tanaka').leaderHp;
  const handBefore = state.players[0].hand.length;
  const hp = state.players[1].leader.hp;
  state = settle(applyAction(state, 0, { type: 'play', uid: 'dc' }).state);
  assert.equal(state.players[0].hand.length, handBefore);
  assert.equal(state.players[1].leader.hp, hp - 1);
});

test('ちょっと黙っては相手人物の攻撃力を相手のターンまで0にする', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[1].board = [boardUnit('foe', 'watanabe')];
  state.players[0].hand = [{ uid: 'mute', cardId: 'damatte' }];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'mute', targetUid: 'foe' }).state);
  assert.equal(state.players[1].board[0].atk, 0);
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  assert.equal(state.players[1].board[0].atk, 0);
  state = settle(applyAction(state, 1, { type: 'end_turn' }).state);
  assert.equal(state.players[1].board[0].atk, getCard('watanabe').atk);
});

test('耳栓は相手の発言で1ターンに2度まで装備者を回復する', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].hand = [
    { uid: 'sp1', cardId: 'aisatsu' },
    { uid: 'sp2', cardId: 'aisatsu' },
    { uid: 'sp3', cardId: 'aisatsu' },
  ];
  state.players[1].hand = [];
  const worn = boardUnit('ears', 'suzuki', {
    equip: { uid: 'eq-ears', cardId: 'mimisen' },
    bonusHp: 4,
    hp: 1,
    maxHp: 6,
  });
  state.players[1].board = [worn];
  const startHp = worn.hp;
  state = settle(applyAction(state, 0, { type: 'play', uid: 'sp1' }).state);
  assert.equal(state.players[1].board[0].hp, startHp + 1);
  state = settle(applyAction(state, 0, { type: 'play', uid: 'sp2' }).state);
  assert.equal(state.players[1].board[0].hp, startHp + 2);
  state = settle(applyAction(state, 0, { type: 'play', uid: 'sp3' }).state);
  assert.equal(state.players[1].board[0].hp, startHp + 2);
  state.players[0].leader.attacksUsed = 1;
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  state.players[1].leader.attacksUsed = 1;
  state.players[1].board[0].attacksUsed = 1;
  state = settle(applyAction(state, 1, { type: 'end_turn' }).state);
  state.players[0].hand = [{ uid: 'sp4', cardId: 'aisatsu' }];
  state.players[0].cost = 10;
  state = settle(applyAction(state, 0, { type: 'play', uid: 'sp4' }).state);
  assert.equal(state.players[1].board[0].hp, startHp + 3);
});

test('安全靴を装備した人物は受けるダメージが1減る', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[1].board = [boardUnit('guard', 'suzuki', { equip: { uid: 'eq1', cardId: 'anzengutsu' } })];
  state.players[0].board = [boardUnit('atk', 'tanaka')];
  const hp = state.players[1].board[0].hp;
  state = settle(applyAction(state, 0, { type: 'attack', attackerUid: 'atk', targetUid: 'guard' }).state);
  assert.equal(state.players[1].board[0].hp, hp - 1);
});

test('苦情箱は攻撃してきた相手に1ダメージ', () => {
  let state = match();
  state.players[1].board = [boardUnit('box', 'suzuki', { equip: { uid: 'eq2', cardId: 'kujo-bako' } })];
  state.players[0].board = [boardUnit('atk', 'watanabe')];
  const hp = state.players[0].board[0].hp;
  state = settle(applyAction(state, 0, { type: 'attack', attackerUid: 'atk', targetUid: 'box' }).state);
  assert.equal(state.players[0].board[0].hp, hp - 1);
});

test('山札がなくなったら使用札を戻しリーダー体力を半分にする', () => {
  let state = match();
  const hp = state.players[0].leader.hp;
  const keptHand = state.players[0].hand.map((held) => held.cardId);
  state.players[0].deck = [];
  state.players[0].grave = ['yamada', 'ikeda', 'hayashi'];
  state.players[0].board = [];
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  state = settle(applyAction(state, 1, { type: 'end_turn' }).state);
  assert.equal(state.players[0].leader.hp, Math.floor(hp / 2));
  assert.equal(state.players[0].grave.length, 0);
  assert.equal(state.players[0].deck.length, 2);
  const returned = [...state.players[0].deck, ...state.players[0].hand.map((held) => held.cardId)];
  for (const id of ['yamada', 'ikeda', 'hayashi']) assert.equal(returned.includes(id), true);
  for (const id of keptHand) assert.equal(state.players[0].hand.some((held) => held.cardId === id), true);
  assert.equal(state.log.some((entry) => entry.text.includes('山札がなくなった')), true);
});

test('上書きされたフィールドは使用札に入る', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].hand = [
    { uid: 'field-a', cardId: 'kyukei' },
    { uid: 'field-b', cardId: 'taue' },
  ];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'field-a' }).state);
  state = settle(applyAction(state, 0, { type: 'play', uid: 'field-b' }).state);
  assert.equal(state.field.cardId, 'taue');
  assert.equal(state.players[0].grave.includes('kyukei'), true);
});

test('使用カードの記録にカードIDが残る', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].hand = [{ uid: 'hand-suzuki', cardId: 'suzuki' }];
  state = applyAction(state, 0, { type: 'play', uid: 'hand-suzuki' }).state;
  const line = state.log.find((entry) => entry.text.includes('鈴木さんを出した'));
  assert.ok(line);
  assert.equal(line.cards.some((card) => card.id === 'suzuki' && card.seat === 0), true);
  assert.equal(line.seat, 0);
  assert.equal(state.log.find((entry) => entry.text === '試合開始')?.seat, undefined);
});

test('攻撃ログのカードに持ち主の席が残る', () => {
  let state = match();
  state.players[0].board = [boardUnit('atk1', 'suzuki')];
  state.players[1].board = [boardUnit('def1', 'ikeda')];
  state = applyAction(state, 0, { type: 'attack', attackerUid: 'atk1', targetUid: 'def1' }).state;
  const line = state.log.find((entry) => entry.text.includes('鈴木さんが池田さんを攻撃'));
  assert.ok(line);
  assert.equal(line.cards.some((card) => card.id === 'suzuki' && card.seat === 0), true);
  assert.equal(line.cards.some((card) => card.id === 'ikeda' && card.seat === 1), true);
});

test('複数選択肢の発言は選んだ効果だけを使う', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].hand = [
    { uid: 'choice-draw', cardId: 'docchi' },
    { uid: 'choice-buff', cardId: 'hanashi-hiroge' },
    { uid: 'choice-cycle', cardId: 'naisho-mawasu' },
    { uid: 'discard-me', cardId: 'suzuki' },
  ];
  state.players[0].board = [boardUnit('ally', 'tanaka')];
  const blocked = applyAction(state, 0, { type: 'play', uid: 'choice-draw' });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, 'need_choice');

  const handBefore = state.players[0].hand.length;
  state = settle(applyAction(state, 0, { type: 'play', uid: 'choice-draw', choice: 'draw' }).state);
  assert.equal(state.players[0].hand.length, handBefore);
  assert.equal(state.players[0].board.some((unit) => unit.cardId === 'yaji'), false);

  const atk = state.players[0].board[0].atk;
  state = settle(applyAction(state, 0, { type: 'play', uid: 'choice-buff', choice: 'buff', targetUid: 'ally' }).state);
  assert.equal(state.players[0].board[0].atk, atk + 2);

  state = settle(applyAction(state, 0, { type: 'play', uid: 'choice-cycle', choice: 'cycle', handUid: 'discard-me' }).state);
  assert.equal(state.players[0].hand.some((held) => held.uid === 'discard-me'), false);
  assert.equal(state.players[0].grave.includes('suzuki'), true);
});

test('安全靴のコストは3', () => {
  assert.equal(getCard('anzengutsu').cost, 3);
});

test('阿部さんのリーダー号令は人物効果と重ならない', () => {
  const deck = { ...STARTER_DECKS[0], leaderId: 'abe' };
  let state = finishOpening(createMatch({
    players: [
      { name: '先手', deck },
      { name: '後手', deck: STARTER_DECKS[1] },
    ],
    rng: seqRng(3),
    firstSeat: 0,
  }));
  state.players[0].board = [boardUnit('ally', 'suzuki')];
  assert.equal(computedAtk(state, 0, state.players[0].board[0], 'unit'), getCard('suzuki').atk + 1);

  state.players[0].board = [boardUnit('ally', 'suzuki'), boardUnit('abe-unit', 'abe')];
  assert.equal(computedAtk(state, 0, state.players[0].board[0], 'unit'), getCard('suzuki').atk + 2);
  assert.equal(computedAtk(state, 0, state.players[0].board[1], 'unit'), getCard('abe').atk + 1);
});

test('場の阿部さんは他の味方だけ攻撃力を上げる', () => {
  let state = match();
  state.players[0].board = [boardUnit('ally', 'suzuki'), boardUnit('abe-unit', 'abe')];
  assert.equal(computedAtk(state, 0, state.players[0].board[0], 'unit'), getCard('suzuki').atk + 1);
  assert.equal(computedAtk(state, 0, state.players[0].board[1], 'unit'), getCard('abe').atk);
});

test('フィールドを上書きすると前の攻撃力と体力は残らない', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('ally', 'suzuki')];
  state.players[1].board = [boardUnit('foe', 'ikeda')];
  state.players[0].hand = [
    { uid: 'field-hp', cardId: 'kaigi' },
    { uid: 'field-atk', cardId: 'hanbo' },
    { uid: 'field-plain', cardId: 'kyukei' },
  ];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'field-hp' }).state);
  assert.equal(state.players[0].board[0].maxHp, getCard('suzuki').hp + 1);
  assert.equal(state.players[1].board[0].maxHp, getCard('ikeda').hp + 1);
  state = settle(applyAction(state, 0, { type: 'play', uid: 'field-atk' }).state);
  assert.equal(state.field.cardId, 'hanbo');
  assert.equal(state.players[0].board[0].atk, getCard('suzuki').atk + 1);
  assert.equal(state.players[0].board[0].maxHp, getCard('suzuki').hp);
  assert.equal(state.players[0].board[0].hp, getCard('suzuki').hp);
  state = settle(applyAction(state, 0, { type: 'play', uid: 'field-plain' }).state);
  assert.equal(state.field.cardId, 'kyukei');
  assert.equal(state.players[0].board[0].atk, getCard('suzuki').atk);
  assert.equal(state.players[1].board[0].atk, getCard('ikeda').atk);
});

test('傘がダメージを防いだら記録に残る', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('guard', 'saito')];
  state.players[0].hand = [{ uid: 'kasa1', cardId: 'kasa' }];
  state.players[1].board = [boardUnit('atk', 'watanabe')];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'kasa1', targetUid: 'guard' }).state);
  assert.equal(state.players[0].board[0].firstBlock, true);
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  const hp = state.players[0].board[0].hp;
  state = applyAction(state, 1, { type: 'attack', attackerUid: 'atk', targetUid: 'guard' }).state;
  assert.equal(state.players[0].board[0].hp, hp);
  assert.equal(state.players[0].board[0].firstBlock, false);
  assert.equal(state.log.some((entry) => entry.text.includes('傘でダメージを防いだ')), true);
});

test('追加の資料は使ったあとの手札枚数で引く枚数を決める', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].hand = [
    { uid: 'doc', cardId: 'tsuika-shiryo' },
    { uid: 'a', cardId: 'aisatsu' },
    { uid: 'b', cardId: 'aisatsu' },
    { uid: 'c', cardId: 'aisatsu' },
    { uid: 'd', cardId: 'aisatsu' },
  ];
  const deckBefore = state.players[0].deck.length;
  state = settle(applyAction(state, 0, { type: 'play', uid: 'doc' }).state);
  assert.equal(state.players[0].deck.length, deckBefore - 2);
  assert.equal(state.players[0].hand.length, 6);
});

test('名前確認はコスト2で田の味方がいれば3枚引く', () => {
  assert.equal(getCard('namae-kakunin').cost, 2);
  let state = match();
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('named', 'tanaka')];
  state.players[0].hand = [{ uid: 'check', cardId: 'namae-kakunin' }];
  const deckBefore = state.players[0].deck.length;
  state = settle(applyAction(state, 0, { type: 'play', uid: 'check' }).state);
  assert.equal(state.players[0].deck.length, deckBefore - 3);
});

test('ここは任せろは最大体力を1にし、ターン終了後も体力は戻らない', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('ally', 'suzuki')];
  state.players[0].hand = [{ uid: 'leave', cardId: 'koko-makasero' }];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'leave', targetUid: 'ally' }).state);
  const unit = state.players[0].board[0];
  assert.equal(unit.maxHp, 1);
  assert.equal(unit.hp, 1);
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  const after = state.players[0].board[0];
  assert.equal(after.maxHp, getCard('suzuki').hp);
  assert.equal(after.hp, 1);
});

test('薄暗い通路の潜伏は相手のターン終了時まで残る', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].hand = [
    { uid: 'field', cardId: 'usugurai' },
    { uid: 'unit', cardId: 'suzuki' },
  ];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'field' }).state);
  state = settle(applyAction(state, 0, { type: 'play', uid: 'unit' }).state);
  assert.equal(state.players[0].board[0].enterStealthTurns > 0, true);
  state = settle(applyAction(state, 0, { type: 'end_turn' }).state);
  assert.equal(state.players[0].board[0].enterStealthTurns > 0, true);
  state = settle(applyAction(state, 1, { type: 'end_turn' }).state);
  assert.equal(state.players[0].board[0].enterStealthTurns || 0, 0);
});

test('待機列と観覧席の味方効果はフィールドを出した側だけに効く', () => {
  let state = match();
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('h1', 'helper'), boardUnit('h2', 'helper'), boardUnit('ally', 'suzuki')];
  state.players[1].board = [boardUnit('foe', 'suzuki')];
  state.players[0].hand = [{ uid: 'line', cardId: 'taiki-retsu' }];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'line' }).state);
  assert.equal(state.players[0].board.find((unit) => unit.uid === 'ally').maxHp, getCard('suzuki').hp + 1);
  assert.equal(state.players[1].board[0].maxHp, getCard('suzuki').hp);

  state = match();
  state.players[0].cost = 10;
  state.players[0].board = [boardUnit('mine', 'yaji')];
  state.players[1].board = [boardUnit('theirs', 'yaji')];
  state.players[0].hand = [{ uid: 'seat', cardId: 'kanranseki' }];
  state = settle(applyAction(state, 0, { type: 'play', uid: 'seat' }).state);
  assert.equal(state.players[0].board[0].maxHp, getCard('yaji').hp + 1);
  assert.equal(state.players[1].board[0].maxHp, getCard('yaji').hp);
});
