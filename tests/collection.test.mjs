import test from 'node:test';
import assert from 'node:assert/strict';
import {
  proposeTrade,
  TRADE_ENABLED,
  GACHA_ENABLED,
  UNLOCK_ALL,
  applyTrade,
  tradeableCount,
  surplusTradeCards,
  validateTradeOffer,
  MAX_OWNED,
  validateDeck,
  saveDecks,
  loadDecks,
  saveActiveDeckId,
  loadActiveDeckId,
  cpuOpponentDecks,
  savePlayerName,
  loadPlayerName,
  chooseStarterDeck,
  loadCollection,
  saveCollection,
  earnedDailyPacks,
  grantDueDailyPacks,
  buyPack,
  openOwnedPack,
  openOwnedPacks,
  MAX_PACK_OPEN,
  markNewPackCards,
  addCards,
  rewardOfflineWin,
  rewardMultiplayer,
  grantApologyStonesOnce,
  APOLOGY_STONES,
  ownedCount,
  unownedCardIdsFromDeck,
  PACK_SIZE,
  DAILY_PACK_SIZE,
  SERIES0_PACK_ID,
  SERIES1_PACK_ID,
  SERIES2_PACK_ID,
  SERIES25_PACK_ID,
  SERIES3_PACK_ID,
  SERIES35_PACK_ID,
  SERIES4_PACK_ID,
  DAILY_PACK_ID,
  PACKS,
  drawPackCards,
  packCards,
  cardPackId,
  cardMatchesPack,
} from '../js/collection.js';
import { STARTER_DECKS, SERIES1_OFFLINE_DECKS, SERIES2_OFFLINE_DECKS, SERIES25_OFFLINE_DECKS, SERIES3_OFFLINE_DECKS, SERIES35_OFFLINE_DECKS, SERIES4_OFFLINE_DECKS, allCardIds, catalogCards, getCard, offlineDecks } from '../js/cards.js';

test('トレードとパックは開いている', () => {
  assert.equal(TRADE_ENABLED, true);
  assert.equal(GACHA_ENABLED, true);
  assert.equal(UNLOCK_ALL, false);
  const trade = proposeTrade({ fromOwned: { tanaka: 1 }, offerIds: ['tanaka'], requestIds: [] });
  assert.equal(trade.ok, true);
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

test('未完成のデッキも保存して読み戻せる', () => {
  const incomplete = {
    id: 'deck-draft',
    name: '作りかけ',
    leaderId: STARTER_DECKS[0].leaderId,
    cards: STARTER_DECKS[0].cards.slice(0, 5),
  };
  saveDecks([incomplete]);
  assert.equal(loadDecks()[0].name, '作りかけ');
  assert.equal(loadDecks()[0].cards.length, 5);
  assert.equal(validateDeck(loadDecks()[0], loadCollection(), { checkOwned: false }).ok, false);
});

test('未完成の構築デッキは相手デッキに出ない', () => {
  const complete = {
    id: 'deck-ready',
    name: '完成デッキ',
    leaderId: STARTER_DECKS[0].leaderId,
    cards: STARTER_DECKS[0].cards.slice(),
  };
  const incomplete = {
    id: 'deck-draft',
    name: '作りかけ',
    leaderId: STARTER_DECKS[0].leaderId,
    cards: STARTER_DECKS[0].cards.slice(0, 5),
  };
  const collection = loadCollection();
  for (const id of [complete.leaderId, ...complete.cards]) {
    collection.owned[id] = Math.max(collection.owned[id] || 0, 3);
  }
  saveCollection(collection);
  saveDecks([complete, incomplete]);
  const ids = cpuOpponentDecks().map((deck) => deck.id);
  assert.equal(ids.includes('deck-ready'), true);
  assert.equal(ids.includes('deck-draft'), false);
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

test('同じ種類のパックは1パックから10パックまでまとめて開ける', () => {
  const collection = loadCollection();
  collection.stones = 400;
  collection.packs = collection.packs.filter((pack) => pack.packId !== SERIES0_PACK_ID);
  saveCollection(collection);
  const bought = [];
  for (let i = 0; i < 12; i++) {
    const result = buyPack(SERIES0_PACK_ID);
    assert.equal(result.ok, true);
    bought.push(result.pack.uid);
  }
  assert.equal(MAX_PACK_OPEN, 10);

  const one = openOwnedPacks([bought[0]], () => 0);
  assert.equal(one.ok, true);
  assert.equal(one.packs.length, 1);
  assert.equal(one.pulled.length, PACK_SIZE);
  assert.equal(loadCollection().packs.filter((pack) => pack.packId === SERIES0_PACK_ID).length, 11);

  const ten = openOwnedPacks(bought.slice(1, 11), () => 0);
  assert.equal(ten.ok, true);
  assert.equal(ten.packs.length, 10);
  assert.equal(ten.pulled.length, PACK_SIZE * 10);
  assert.equal(loadCollection().packs.filter((pack) => pack.packId === SERIES0_PACK_ID).length, 1);

  const extra = [];
  for (let i = 0; i < 10; i++) extra.push(buyPack(SERIES0_PACK_ID).pack.uid);
  const tooMany = openOwnedPacks([bought[11], ...extra], () => 0);
  assert.equal(tooMany.ok, false);
  assert.match(tooMany.error, /10パック/);
  assert.equal(loadCollection().packs.filter((pack) => pack.packId === SERIES0_PACK_ID).length, 11);

  const daily = loadCollection();
  daily.packs.push({ uid: 'daily-mix', packId: DAILY_PACK_ID, source: 'daily' });
  saveCollection(daily);
  const mixed = openOwnedPacks([bought[11], 'daily-mix'], () => 0);
  assert.equal(mixed.ok, false);
  assert.equal(loadCollection().packs.some((pack) => pack.uid === bought[11]), true);
  assert.equal(loadCollection().packs.some((pack) => pack.uid === 'daily-mix'), true);
});

test('まとめて開けたとき、初めて手に入れたカードだけNEWになる', () => {
  const collection = loadCollection();
  collection.stones = 20;
  collection.packs = [];
  collection.owned.watanabe = 0;
  saveCollection(collection);
  const first = buyPack(SERIES0_PACK_ID);
  const second = buyPack(SERIES0_PACK_ID);
  const before = loadCollection();
  const opened = openOwnedPacks([first.pack.uid, second.pack.uid], () => 0);
  assert.equal(opened.ok, true);
  assert.equal(opened.pulled.length, PACK_SIZE * 2);
  const firstHalf = opened.pulled.slice(0, PACK_SIZE);
  const secondHalf = opened.pulled.slice(PACK_SIZE);
  for (const item of firstHalf) {
    assert.equal(item.isNew, ownedCount(before, item.id) === 0 && !item.converted);
  }
  for (const item of secondHalf) {
    const gainedEarlier = firstHalf.some((card) => card.id === item.id && !card.converted);
    assert.equal(item.isNew, ownedCount(before, item.id) === 0 && !gainedEarlier && !item.converted);
  }
});

test('パックで初めて手に入れたカードだけNEWになる', () => {
  const collection = loadCollection();
  collection.owned.watanabe = 0;
  collection.owned.hanko = 2;
  saveCollection(collection);
  const marked = markNewPackCards(loadCollection(), [
    { id: 'watanabe', converted: false },
    { id: 'watanabe', converted: false },
    { id: 'hanko', converted: false },
    { id: 'hanko', converted: true },
  ]);
  assert.equal(marked[0].isNew, true);
  assert.equal(marked[1].isNew, true);
  assert.equal(marked[2].isNew, false);
  assert.equal(marked[3].isNew, false);

  collection.stones = 20;
  collection.packs = [];
  saveCollection(collection);
  const bought = buyPack(SERIES0_PACK_ID);
  const before = loadCollection();
  const opened = openOwnedPack(bought.pack.uid, () => 0);
  assert.equal(opened.ok, true);
  for (const item of opened.pulled) {
    assert.equal(item.isNew, ownedCount(before, item.id) === 0);
  }
  const againBuy = buyPack(SERIES0_PACK_ID);
  const ownedBeforeSecond = loadCollection();
  const second = openOwnedPack(againBuy.pack.uid, () => 0);
  for (const item of second.pulled) {
    assert.equal(item.isNew, ownedCount(ownedBeforeSecond, item.id) === 0);
    if (ownedCount(before, item.id) > 0 || opened.pulled.some((first) => first.id === item.id)) {
      assert.equal(item.isNew, false);
    }
  }
});

test('所持は99枚までで、100枚目は田中石になる', () => {
  const collection = loadCollection();
  collection.owned.hanko = 4;
  saveCollection(collection);
  const kept = addCards(loadCollection(), ['hanko']);
  assert.equal(kept.results[0].converted, false);
  assert.equal(ownedCount(kept.collection, 'hanko'), 5);
  kept.collection.owned.hanko = MAX_OWNED;
  const stones = kept.collection.stones;
  saveCollection(kept.collection);
  const granted = addCards(loadCollection(), ['hanko']);
  assert.equal(granted.results[0].converted, true);
  assert.equal(ownedCount(granted.collection, 'hanko'), MAX_OWNED);
  assert.equal(granted.collection.stones, stones + 1);
});

test('カードと田中石を好きな枚数トレードできる', () => {
  const collection = loadCollection();
  collection.owned.yamada = 5;
  collection.owned.sato = 1;
  collection.stones = 8;
  saveCollection(collection);
  const result = applyTrade(loadCollection(), { cards: { yamada: 2 }, stones: 3 }, { cards: { sato: 1 }, stones: 1 });
  assert.equal(result.ok, true);
  assert.equal(ownedCount(result.collection, 'yamada'), 3);
  assert.equal(ownedCount(result.collection, 'sato'), 2);
  assert.equal(result.collection.stones, 6);
});

test('デッキに必要なカードは、余りがなければトレードできない', () => {
  const collection = loadCollection();
  collection.owned.tanaka = 1;
  collection.owned.yamada = 3;
  collection.owned.sato = 2;
  collection.owned.watanabe = 1;
  saveCollection(collection);
  const decks = loadDecks();
  assert.equal(tradeableCount(collection, 'tanaka', decks), 0);
  assert.equal(tradeableCount(collection, 'yamada', decks), 0);
  assert.equal(tradeableCount(collection, 'sato', decks), 1);
  assert.equal(tradeableCount(collection, 'watanabe', decks), 1);
  assert.equal(validateTradeOffer(collection, { cards: { tanaka: 1 }, stones: 0 }, decks).ok, false);
  assert.equal(validateTradeOffer(collection, { cards: { yamada: 1 }, stones: 0 }, decks).ok, false);
  assert.equal(validateTradeOffer(collection, { cards: { sato: 1 }, stones: 0 }, decks).ok, true);
  assert.equal(validateTradeOffer(collection, { cards: { sato: 2 }, stones: 0 }, decks).ok, false);
  assert.equal(validateTradeOffer(collection, { cards: { watanabe: 1 }, stones: 0 }, decks).ok, true);
});

test('余り選択は自分を3枚残し、相手が4枚以上にならない枚数だけ選ぶ', () => {
  const collection = loadCollection();
  collection.owned.yamada = 5;
  collection.owned.sato = 4;
  collection.owned.tanaka = 3;
  collection.owned.watanabe = 6;
  saveCollection(collection);
  const picked = surplusTradeCards(collection, { yamada: 2, sato: 3, tanaka: 0, watanabe: 0 }, []);
  assert.equal(picked.yamada, 1);
  assert.equal(picked.watanabe, 3);
  assert.equal(picked.sato, undefined);
  assert.equal(picked.tanaka, undefined);
  collection.owned.yamada = 4;
  const spare = surplusTradeCards(collection, { yamada: 0 }, [{ id: 'keep', name: '残す', leaderId: 'tanaka', cards: ['yamada', 'yamada', 'yamada'] }]);
  assert.equal(spare.yamada, 1);
  collection.owned.watanabe = 6;
  const capped = surplusTradeCards(collection, { watanabe: 2 }, []);
  assert.equal(capped.watanabe, 1);
});

test('同じカードを4枚以上持っていれば、デッキに入れていても1枚はトレードできる', () => {
  const collection = loadCollection();
  collection.owned.yamada = 4;
  collection.owned.tanaka = 4;
  saveCollection(collection);
  const decks = loadDecks();
  assert.equal(tradeableCount(collection, 'yamada', decks), 1);
  assert.equal(tradeableCount(collection, 'tanaka', decks), 3);
  assert.equal(validateTradeOffer(collection, { cards: { yamada: 1 }, stones: 0 }, decks).ok, true);
  assert.equal(validateTradeOffer(collection, { cards: { yamada: 2 }, stones: 0 }, decks).ok, false);
  const result = applyTrade(loadCollection(), { cards: { yamada: 1 }, stones: 0 }, { cards: {}, stones: 0 });
  assert.equal(result.ok, true);
  assert.equal(ownedCount(result.collection, 'yamada'), 3);
  assert.equal(validateDeck(decks[0], result.collection).ok, true);
});

test('デイリーパックは6枚で、先に届いた未開封パックも6枚出る', () => {
  assert.equal(DAILY_PACK_SIZE, 6);
  assert.equal(PACKS.find((pack) => pack.id === DAILY_PACK_ID).size, 6);
  assert.equal(PACKS.find((pack) => pack.id === SERIES0_PACK_ID).size, PACK_SIZE);
  const collection = loadCollection();
  collection.packs.push({ uid: 'daily-already-granted', packId: DAILY_PACK_ID, source: 'daily' });
  saveCollection(collection);
  const opened = openOwnedPack('daily-already-granted', () => 0);
  assert.equal(opened.ok, true);
  assert.equal(opened.pulled.length, 6);
});

test('デイリーパックは全カードから出る', () => {
  const ids = new Set(allCardIds());
  for (let i = 0; i < 12; i++) {
    const collection = loadCollection();
    collection.packs.push({ uid: `daily-test-${i}`, packId: DAILY_PACK_ID, source: 'daily' });
    saveCollection(collection);
    const result = openOwnedPack(`daily-test-${i}`, () => (i % 10) / 10);
    assert.equal(result.pulled.length, DAILY_PACK_SIZE);
    for (const item of result.pulled) assert.equal(ids.has(item.id), true);
  }
});

function seededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

test('パックの収録カードは同じ確率で出る', () => {
  for (const pack of PACKS) {
    const pool = packCards(pack.id);
    assert.ok(pool.length > 0, pack.id);
    assert.deepEqual(drawPackCards(pack.id, () => 0), Array(pack.size).fill(pool[0].id));
    assert.deepEqual(drawPackCards(pack.id, () => 0.999999), Array(pack.size).fill(pool[pool.length - 1].id));

    const counts = Object.fromEntries(pool.map((card) => [card.id, 0]));
    const rng = seededRng(20261225);
    const draws = pool.length * 80;
    for (let i = 0; i < draws; i++) {
      const [id] = drawPackCards(pack.id, rng);
      counts[id] += 1;
    }
    const expected = draws / pool.length;
    for (const card of pool) {
      assert.ok(counts[card.id] > 0, `${pack.id} ${card.id}`);
      assert.ok(Math.abs(counts[card.id] - expected) < expected * 0.45, `${pack.id} ${card.id} ${counts[card.id]}`);
    }
  }
});

function deckCardIds(deck) {
  return [...new Set([deck.leaderId, ...deck.cards])];
}

test('オフラインの未入手枚数は、相手デッキのまだ持っていない種類を数える', () => {
  const deck = STARTER_DECKS[1];
  const collection = loadCollection();
  const missing = unownedCardIdsFromDeck(collection, deck);
  assert.deepEqual(missing, deckCardIds(deck).filter((id) => ownedCount(collection, id) === 0));
  assert.ok(missing.length > 0);
  collection.owned[missing[0]] = 1;
  assert.equal(unownedCardIdsFromDeck(collection, deck).length, missing.length - 1);
  for (const id of deckCardIds(deck)) collection.owned[id] = 1;
  assert.equal(unownedCardIdsFromDeck(collection, deck).length, 0);
});

test('オフライン勝利は未所持カードを1枚と田中石を5個渡す', () => {
  const deck = STARTER_DECKS[1];
  const before = loadCollection();
  const missing = deckCardIds(deck).filter((id) => ownedCount(before, id) === 0);
  assert.ok(missing.length > 1);
  const first = rewardOfflineWin('offline-sato-guard', deck, () => 0);
  assert.equal(first.stones, 5);
  assert.equal(first.collection.stones, before.stones + 5);
  assert.equal(first.gained.length, 1);
  assert.equal(first.gained[0], missing[0]);
  assert.equal(ownedCount(first.collection, missing[0]), 1);
  assert.deepEqual(first.converted, []);
  const stillMissing = deckCardIds(deck).filter((id) => ownedCount(first.collection, id) === 0);
  const second = rewardOfflineWin('offline-sato-guard', deck, () => 0.999);
  assert.equal(second.stones, 5);
  assert.equal(second.gained.length, 1);
  assert.equal(second.gained[0], stillMissing[stillMissing.length - 1]);
  assert.equal(second.collection.stones, before.stones + 10);
});

test('相手デッキのカードを全部持っていると田中石を1個多く渡す', () => {
  const deck = STARTER_DECKS[1];
  const collection = loadCollection();
  for (const id of deckCardIds(deck)) collection.owned[id] = Math.max(1, collection.owned[id] || 0);
  saveCollection(collection);
  const stones = loadCollection().stones;
  const result = rewardOfflineWin('offline-sato-guard', deck, () => 0);
  assert.equal(result.stones, 6);
  assert.deepEqual(result.gained, []);
  assert.deepEqual(result.converted, []);
  assert.equal(result.collection.stones, stones + 6);
});

test('第1弾のオフラインデッキは第1弾のカードだけで合法', () => {
  assert.equal(SERIES1_OFFLINE_DECKS.length, 2);
  assert.equal(offlineDecks().length, STARTER_DECKS.length + SERIES1_OFFLINE_DECKS.length + SERIES2_OFFLINE_DECKS.length + SERIES25_OFFLINE_DECKS.length + SERIES3_OFFLINE_DECKS.length + SERIES35_OFFLINE_DECKS.length + SERIES4_OFFLINE_DECKS.length);
  for (const deck of SERIES1_OFFLINE_DECKS) {
    const result = validateDeck(deck, loadCollection(), { checkOwned: false });
    assert.equal(result.ok, true, `${deck.name}: ${result.errors.join(',')}`);
    assert.equal(getCard(deck.leaderId).pack, 'series1');
    for (const id of deck.cards) assert.equal(getCard(id).pack, 'series1', id);
  }
});

test('第2弾のオフラインデッキは第2弾のカードだけで合法', () => {
  assert.equal(SERIES2_OFFLINE_DECKS.length, 2);
  for (const deck of SERIES2_OFFLINE_DECKS) {
    const result = validateDeck(deck, loadCollection(), { checkOwned: false });
    assert.equal(result.ok, true, `${deck.name}: ${result.errors.join(',')}`);
    assert.equal(getCard(deck.leaderId).pack, 'series2');
    for (const id of deck.cards) assert.equal(getCard(id).pack, 'series2', id);
  }
});

test('第2.5弾と第3弾のオフラインデッキはそれぞれのカードだけで合法', () => {
  assert.equal(SERIES25_OFFLINE_DECKS.length, 1);
  assert.equal(SERIES3_OFFLINE_DECKS.length, 1);
  assert.equal(SERIES35_OFFLINE_DECKS.length, 1);
  assert.equal(SERIES4_OFFLINE_DECKS.length, 1);
  for (const deck of SERIES25_OFFLINE_DECKS) {
    const result = validateDeck(deck, loadCollection(), { checkOwned: false });
    assert.equal(result.ok, true, `${deck.name}: ${result.errors.join(',')}`);
    assert.equal(getCard(deck.leaderId).pack, 'series25');
    for (const id of deck.cards) assert.equal(getCard(id).pack, 'series25', id);
  }
  for (const deck of SERIES3_OFFLINE_DECKS) {
    const result = validateDeck(deck, loadCollection(), { checkOwned: false });
    assert.equal(result.ok, true, `${deck.name}: ${result.errors.join(',')}`);
    assert.equal(getCard(deck.leaderId).pack, 'series3');
    for (const id of deck.cards) assert.equal(getCard(id).pack, 'series3', id);
  }
  for (const deck of SERIES35_OFFLINE_DECKS) {
    const result = validateDeck(deck, loadCollection(), { checkOwned: false });
    assert.equal(result.ok, true, `${deck.name}: ${result.errors.join(',')}`);
    assert.equal(getCard(deck.leaderId).pack, 'series35');
    for (const id of deck.cards) assert.equal(getCard(id).pack, 'series35', id);
  }
  for (const deck of SERIES4_OFFLINE_DECKS) {
    const result = validateDeck(deck, loadCollection(), { checkOwned: false });
    assert.equal(result.ok, true, `${deck.name}: ${result.errors.join(',')}`);
    assert.equal(getCard(deck.leaderId).pack, 'series4');
    for (const id of deck.cards) assert.equal(getCard(id).pack, 'series4', id);
  }
});

test('第1弾のオフライン勝利も未所持カード1枚と田中石5個を渡す', () => {
  const deck = SERIES1_OFFLINE_DECKS[0];
  const before = loadCollection();
  const missing = deckCardIds(deck).filter((id) => ownedCount(before, id) === 0);
  assert.ok(missing.length > 0);
  const first = rewardOfflineWin(`offline-${deck.id}`, deck, () => 0);
  assert.equal(first.stones, 5);
  assert.equal(first.collection.stones, before.stones + 5);
  assert.equal(first.gained.length, 1);
  assert.equal(missing.includes(first.gained[0]), true);
  assert.deepEqual(first.converted, []);
  const owned = loadCollection();
  for (const id of deckCardIds(deck)) owned.owned[id] = Math.max(1, owned.owned[id] || 0);
  saveCollection(owned);
  const second = rewardOfflineWin(`offline-${deck.id}`, deck, () => 0);
  assert.equal(second.stones, 6);
  assert.deepEqual(second.gained, []);
  assert.equal(second.collection.stones, owned.stones + 6);
});

test('マルチの勝敗で田中石を配る', () => {
  const before = loadCollection().stones;
  assert.equal(rewardMultiplayer('win').stones, 40);
  assert.equal(rewardMultiplayer('loss').stones, 20);
  assert.equal(loadCollection().stones, before + 60);
});

test('マルチ敗北の田中石は続けて配れる', () => {
  const before = loadCollection().stones;
  assert.equal(rewardMultiplayer('loss').stones, 20);
  assert.equal(rewardMultiplayer('loss').stones, 20);
  assert.equal(loadCollection().stones, before + 40);
});

test('お詫びの田中石は一度だけ50個配る', () => {
  const before = loadCollection().stones;
  const first = grantApologyStonesOnce();
  assert.equal(first.granted, true);
  assert.equal(first.stones, APOLOGY_STONES);
  assert.equal(loadCollection().stones, before + 50);
  const second = grantApologyStonesOnce();
  assert.equal(second.granted, false);
  assert.equal(second.stones, 0);
  assert.equal(loadCollection().stones, before + 50);
});

test('ショップのパックごとに出るカードが分かれる', () => {
  const series0 = packCards(SERIES0_PACK_ID);
  const series1 = packCards(SERIES1_PACK_ID);
  const series2 = packCards(SERIES2_PACK_ID);
  const series25 = packCards(SERIES25_PACK_ID);
  const series3 = packCards(SERIES3_PACK_ID);
  const series35 = packCards(SERIES35_PACK_ID);
  const series4 = packCards(SERIES4_PACK_ID);
  const expected0 = catalogCards().filter((card) => card.pack === 'starter' || card.pack === 'series0');
  const expected1 = catalogCards().filter((card) => card.pack === 'series1');
  const expected2 = catalogCards().filter((card) => card.pack === 'series2');
  const expected25 = catalogCards().filter((card) => card.pack === 'series25');
  const expected3 = catalogCards().filter((card) => card.pack === 'series3');
  const expected35 = catalogCards().filter((card) => card.pack === 'series35');
  const expected4 = catalogCards().filter((card) => card.pack === 'series4');
  assert.deepEqual(series0.map((card) => card.id), expected0.map((card) => card.id));
  assert.deepEqual(series1.map((card) => card.id), expected1.map((card) => card.id));
  assert.deepEqual(series2.map((card) => card.id), expected2.map((card) => card.id));
  assert.deepEqual(series25.map((card) => card.id), expected25.map((card) => card.id));
  assert.deepEqual(series3.map((card) => card.id), expected3.map((card) => card.id));
  assert.deepEqual(series35.map((card) => card.id), expected35.map((card) => card.id));
  assert.deepEqual(series4.map((card) => card.id), expected4.map((card) => card.id));
  assert.equal(series25.length, 20);
  assert.equal(series3.length, 54);
  assert.equal(series35.length, 20);
  assert.equal(series4.length, 54);
  assert.equal(series0.some((card) => card.token), false);
  assert.equal(series1.some((card) => card.token), false);
  assert.equal(series2.some((card) => card.token), false);
  assert.equal(series0.some((card) => expected1.some((other) => other.id === card.id)), false);
  assert.equal(series2.some((card) => expected1.some((other) => other.id === card.id)), false);
  assert.deepEqual(packCards('missing'), []);
});

test('カードは収録パックごとに分けられる', () => {
  assert.equal(cardPackId('tanaka'), SERIES0_PACK_ID);
  assert.equal(cardPackId(getCard('tanaka')), SERIES0_PACK_ID);
  const series1 = packCards(SERIES1_PACK_ID)[0];
  const series2 = packCards(SERIES2_PACK_ID)[0];
  const series25 = packCards(SERIES25_PACK_ID)[0];
  const series3 = packCards(SERIES3_PACK_ID)[0];
  const series35 = packCards(SERIES35_PACK_ID)[0];
  const series4 = packCards(SERIES4_PACK_ID)[0];
  assert.equal(cardPackId(series1), SERIES1_PACK_ID);
  assert.equal(cardPackId(series2), SERIES2_PACK_ID);
  assert.equal(cardPackId(series25), SERIES25_PACK_ID);
  assert.equal(cardPackId(series3), SERIES3_PACK_ID);
  assert.equal(cardPackId(series35), SERIES35_PACK_ID);
  assert.equal(cardPackId(series4), SERIES4_PACK_ID);
  assert.equal(cardMatchesPack('tanaka', 'all'), true);
  assert.equal(cardMatchesPack('tanaka', SERIES0_PACK_ID), true);
  assert.equal(cardMatchesPack('tanaka', SERIES1_PACK_ID), false);
  assert.equal(cardMatchesPack(series1, SERIES1_PACK_ID), true);
  assert.equal(cardMatchesPack(series2, SERIES0_PACK_ID), false);
  assert.equal(cardPackId('missing'), '');
  const tokens = catalogCards().filter((card) => card.token);
  assert.equal(tokens.length, 0);
});
