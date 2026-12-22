import test from 'node:test';
import assert from 'node:assert/strict';
import {
  proposeTrade,
  TRADE_ENABLED,
  GACHA_ENABLED,
  UNLOCK_ALL,
  validateDeck,
  saveDecks,
  loadDecks,
  saveActiveDeckId,
  loadActiveDeckId,
  savePlayerName,
  loadPlayerName,
  chooseStarterDeck,
  loadCollection,
  saveCollection,
  earnedDailyPacks,
  grantDueDailyPacks,
  buyPack,
  openOwnedPack,
  addCards,
  rewardOfflineWin,
  rewardMultiplayer,
  ownedCount,
  PACK_SIZE,
  SERIES0_PACK_ID,
  DAILY_PACK_ID,
} from '../js/collection.js';
import { STARTER_DECKS, allCardIds } from '../js/cards.js';

test('トレードは閉じ、パックは開いている', () => {
  assert.equal(TRADE_ENABLED, false);
  assert.equal(GACHA_ENABLED, true);
  assert.equal(UNLOCK_ALL, false);
  const trade = proposeTrade({ fromOwned: { tanaka: 1 }, offerIds: ['tanaka'], requestIds: ['sato'] });
  assert.equal(trade.ok, false);
});

test('同名4枚は拒否する', () => {
  const deck = {
    leaderId: 'tanaka',
    cards: [...STARTER_DECKS[0].cards],
  };
  deck.cards[0] = 'suzuki';
  deck.cards[1] = 'suzuki';
  deck.cards[2] = 'suzuki';
  deck.cards[3] = 'suzuki';
  const result = validateDeck(deck, loadCollection(), { checkOwned: false });
  assert.equal(result.ok, false);
});

test('構築デッキと名前を保存して読み戻せる', () => {
  const custom = {
    id: 'deck-test',
    name: '試験デッキ',
    leaderId: STARTER_DECKS[0].leaderId,
    cards: STARTER_DECKS[0].cards.slice(),
  };
  saveDecks([custom]);
  saveActiveDeckId(custom.id);
  savePlayerName('試験太郎');
  assert.equal(loadDecks()[0].name, '試験デッキ');
  assert.equal(loadActiveDeckId(), 'deck-test');
  assert.equal(loadPlayerName(), '試験太郎');
});

test('最初に選んだデッキのカードだけを持つ', () => {
  const chosen = chooseStarterDeck('tanaka-basic');
  assert.equal(chosen.ok, true);
  const collection = loadCollection();
  assert.equal(collection.starterId, 'tanaka-basic');
  assert.equal(ownedCount(collection, 'tanaka'), 1);
  assert.equal(ownedCount(collection, 'yamada'), 3);
  assert.equal(ownedCount(collection, 'watanabe'), 0);
  const again = chooseStarterDeck('sato-guard');
  assert.equal(again.ok, false);
});

test('別デッキなら同じ所持カードを再び使える', () => {
  const collection = loadCollection();
  const first = {
    leaderId: STARTER_DECKS[0].leaderId,
    cards: STARTER_DECKS[0].cards.slice(),
  };
  const second = {
    leaderId: STARTER_DECKS[0].leaderId,
    cards: STARTER_DECKS[0].cards.slice(),
  };
  assert.equal(validateDeck(first, collection).ok, true);
  assert.equal(validateDeck(second, collection).ok, true);
});

test('更新日からの日数分デイリーパックが届く', () => {
  assert.equal(earnedDailyPacks(new Date('2026-12-22T05:59:00+09:00')), 0);
  assert.equal(earnedDailyPacks(new Date('2026-12-22T06:00:00+09:00')), 1);
  assert.equal(earnedDailyPacks(new Date('2026-12-23T05:59:00+09:00')), 1);
  assert.equal(earnedDailyPacks(new Date('2026-12-23T06:00:00+09:00')), 2);
  assert.equal(earnedDailyPacks(new Date('2026-12-25T10:00:00+09:00')), 4);
});

test('デイリーパックは未受取分をまとめて所持する', () => {
  const collection = loadCollection();
  collection.dailyGranted = 0;
  collection.packs = collection.packs.filter((pack) => pack.source !== 'daily');
  saveCollection(collection);
  const granted = grantDueDailyPacks(new Date('2026-12-24T07:00:00+09:00'));
  assert.equal(granted.granted, 3);
  assert.equal(granted.collection.packs.filter((pack) => pack.packId === DAILY_PACK_ID).length, 3);
  const again = grantDueDailyPacks(new Date('2026-12-24T08:00:00+09:00'));
  assert.equal(again.granted, 0);
});

test('パックは4枚で、購入すると田中石が減る', () => {
  const collection = loadCollection();
  collection.stones = 20;
  saveCollection(collection);
  const bought = buyPack(SERIES0_PACK_ID);
  assert.equal(bought.ok, true);
  assert.equal(bought.collection.stones, 10);
  const opened = openOwnedPack(bought.pack.uid, () => 0);
  assert.equal(opened.ok, true);
  assert.equal(opened.pulled.length, PACK_SIZE);
});

test('4枚目は所持を増やさず田中石になる', () => {
  const collection = loadCollection();
  collection.owned.hanko = 3;
  const stones = collection.stones;
  saveCollection(collection);
  const granted = addCards(loadCollection(), ['hanko']);
  assert.equal(granted.results[0].converted, true);
  assert.equal(ownedCount(granted.collection, 'hanko'), 3);
  assert.equal(granted.collection.stones, stones + 1);
});

test('デイリーパックは全カードから出る', () => {
  const ids = new Set(allCardIds());
  for (let i = 0; i < 12; i++) {
    const collection = loadCollection();
    collection.packs.push({ uid: `daily-test-${i}`, packId: DAILY_PACK_ID, source: 'daily' });
    saveCollection(collection);
    const result = openOwnedPack(`daily-test-${i}`, () => (i % 10) / 10);
    assert.equal(result.pulled.length, 4);
    for (const item of result.pulled) assert.equal(ids.has(item.id), true);
  }
});

test('オフライン初勝利は未所持カードを渡し、勝利ごとに田中石を1個渡す', () => {
  const stones = loadCollection().stones;
  const first = rewardOfflineWin('offline-sato-guard', STARTER_DECKS[1]);
  assert.equal(first.first, true);
  assert.equal(first.collection.stones, stones + 1);
  assert.ok(ownedCount(first.collection, 'sato') >= 1);
  const second = rewardOfflineWin('offline-sato-guard', STARTER_DECKS[1]);
  assert.equal(second.first, false);
  assert.equal(second.collection.stones, stones + 2);
});

test('マルチの勝敗で田中石を配る', () => {
  const before = loadCollection().stones;
  assert.equal(rewardMultiplayer('win').stones, 10);
  assert.equal(rewardMultiplayer('loss').stones, 5);
  assert.equal(loadCollection().stones, before + 15);
});
