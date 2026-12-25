/**
 * 所持・デッキ・パック・田中石の保管層。
 * 所持枚数を見て、デッキに入れられるカードを決める。
 */

import { CARDS, STARTER_DECKS, allCardIds, catalogCards, getCard } from './cards.js';

export const UNLOCK_ALL = false;
export const TRADE_ENABLED = true;
export const GACHA_ENABLED = true;
export const MAX_DECK_COPIES = 3;
export const MAX_OWNED = 99;
export const MAX_COPIES = MAX_DECK_COPIES;
export const PACK_SIZE = 4;
export const DAILY_PACK_SIZE = 6;
export const PACK_COST = 10;
export const MAX_PACK_OPEN = 10;
export const DAILY_PACK_ID = 'daily';
export const SERIES0_PACK_ID = 'series-0';
export const SERIES1_PACK_ID = 'series-1';
export const SERIES2_PACK_ID = 'series-2';
export const SERIES25_PACK_ID = 'series-25';
export const SERIES3_PACK_ID = 'series-3';
export const SERIES35_PACK_ID = 'series-35';
export const SERIES4_PACK_ID = 'series-4';
export const PROGRESS_EPOCH = '2026-12-22T06:00:00+09:00';

const SERIES0_IDS = CARDS.filter((card) => card.pack === 'starter' || card.pack === 'series0').map((card) => card.id);
const SERIES1_IDS = CARDS.filter((card) => card.pack === 'series1').map((card) => card.id);
const SERIES2_IDS = CARDS.filter((card) => card.pack === 'series2').map((card) => card.id);
const SERIES25_IDS = CARDS.filter((card) => card.pack === 'series25').map((card) => card.id);
const SERIES3_IDS = CARDS.filter((card) => card.pack === 'series3').map((card) => card.id);
const SERIES35_IDS = CARDS.filter((card) => card.pack === 'series35').map((card) => card.id);
const SERIES4_IDS = CARDS.filter((card) => card.pack === 'series4').map((card) => card.id);

export const PACKS = [
  {
    id: DAILY_PACK_ID,
    name: 'デイリーパック',
    size: DAILY_PACK_SIZE,
    cost: 0,
    pool: 'all',
  },
  {
    id: SERIES0_PACK_ID,
    name: '第0弾パック',
    shortName: '第0弾',
    size: PACK_SIZE,
    cost: PACK_COST,
    pool: 'series0',
  },
  {
    id: SERIES1_PACK_ID,
    name: '第1弾パック　召喚',
    shortName: '第1弾　召喚',
    size: PACK_SIZE,
    cost: PACK_COST,
    pool: 'series1',
  },
  {
    id: SERIES2_PACK_ID,
    name: '第2弾パック　喧噪',
    shortName: '第2弾　喧噪',
    size: PACK_SIZE,
    cost: PACK_COST,
    pool: 'series2',
  },
  {
    id: SERIES25_PACK_ID,
    name: '第2.5弾パック　必殺',
    shortName: '第2.5弾　必殺',
    size: PACK_SIZE,
    cost: PACK_COST,
    pool: 'series25',
  },
  {
    id: SERIES3_PACK_ID,
    name: '第3弾パック　スクラップ',
    shortName: '第3弾　スクラップ',
    size: PACK_SIZE,
    cost: PACK_COST,
    pool: 'series3',
  },
  {
    id: SERIES35_PACK_ID,
    name: '第3.5弾パック　潜伏',
    shortName: '第3.5弾　潜伏',
    size: PACK_SIZE,
    cost: PACK_COST,
    pool: 'series35',
  },
  {
    id: SERIES4_PACK_ID,
    name: '第4弾パック　会議',
    shortName: '第4弾　会議',
    size: PACK_SIZE,
    cost: PACK_COST,
    pool: 'series4',
  },
];

export const SHOP_PACKS = PACKS.filter((pack) => pack.cost > 0);

const STORAGE_KEY = 'tanaka.collection.v1';
const DECK_KEY = 'tanaka.decks.v1';
const ACTIVE_DECK_KEY = 'tanaka.activeDeck.v1';
const FOE_DECK_KEY = 'tanaka.foeDeck.v1';
const NAME_KEY = 'tanaka.playerName';
const RESET_KEY = 'tanaka.dataReset.2026-12-22';
const APOLOGY_KEY = 'tanaka.apologyStones.2026-12-24';
export const APOLOGY_STONES = 50;
const PLAYER_KEYS = [
  STORAGE_KEY,
  DECK_KEY,
  ACTIVE_DECK_KEY,
  FOE_DECK_KEY,
  NAME_KEY,
  'tanaka.rejoin',
  'tanaka.matchRecords.v1',
];

function memoryStore() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

let fallbackStore = null;

function store() {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch (_) { /* ignore */ }
  if (!fallbackStore) fallbackStore = memoryStore();
  return fallbackStore;
}

function emptyOwned() {
  const owned = {};
  for (const id of allCardIds()) owned[id] = 0;
  return owned;
}

function freshCollection() {
  return {
    owned: emptyOwned(),
    stones: 0,
    packs: [],
    starterId: null,
    dailyGranted: 0,
    offlineFirstWins: {},
    unlockedAll: false,
  };
}

export function wipePlayerDataOnce() {
  if (store().getItem(RESET_KEY) === '1') return false;
  for (const key of PLAYER_KEYS) store().removeItem(key);
  store().setItem(RESET_KEY, '1');
  saveCollection(freshCollection());
  return true;
}

export function loadCollection() {
  wipePlayerDataOnce();
  const raw = store().getItem(STORAGE_KEY);
  if (!raw) {
    const fresh = freshCollection();
    saveCollection(fresh);
    return fresh;
  }
  try {
    const data = JSON.parse(raw);
    const owned = { ...emptyOwned(), ...(data.owned || {}) };
    for (const id of Object.keys(owned)) {
      owned[id] = Math.max(0, Math.min(MAX_OWNED, Number(owned[id]) || 0));
    }
    return {
      owned,
      stones: Math.max(0, Number(data.stones ?? data.currency) || 0),
      packs: Array.isArray(data.packs) ? data.packs : [],
      starterId: data.starterId || null,
      dailyGranted: Math.max(0, Number(data.dailyGranted) || 0),
      offlineFirstWins: data.offlineFirstWins && typeof data.offlineFirstWins === 'object' ? data.offlineFirstWins : {},
      unlockedAll: false,
    };
  } catch (_) {
    const fresh = freshCollection();
    saveCollection(fresh);
    return fresh;
  }
}

export function saveCollection(collection) {
  store().setItem(STORAGE_KEY, JSON.stringify(collection));
}

export function ownedCount(collection, cardId) {
  return collection?.owned?.[cardId] || 0;
}

export function canUseCard(collection, cardId, copiesNeeded = 1) {
  if (!getCard(cardId)) return false;
  return ownedCount(collection, cardId) >= copiesNeeded;
}

export function addPacks(collection, packId, count = 1) {
  const pack = PACKS.find((item) => item.id === packId);
  if (!pack || count <= 0) return collection;
  const packs = collection.packs.slice();
  for (let i = 0; i < count; i++) {
    packs.push({
      uid: `mail-${packId}-${Date.now()}-${i}-${Math.floor(Math.random() * 10000)}`,
      packId,
      source: 'mail',
    });
  }
  const next = { ...collection, packs };
  saveCollection(next);
  return next;
}

export function addStones(collection, amount) {
  const next = { ...collection, stones: Math.max(0, (collection.stones || 0) + amount) };
  saveCollection(next);
  return next;
}

function grantCard(collection, cardId) {
  if (!getCard(cardId)) return { collection, converted: false };
  const owned = collection.owned[cardId] || 0;
  if (owned >= MAX_OWNED) {
    return {
      collection: { ...collection, stones: (collection.stones || 0) + 1 },
      converted: true,
    };
  }
  return {
    collection: {
      ...collection,
      owned: { ...collection.owned, [cardId]: owned + 1 },
    },
    converted: false,
  };
}

export function addCards(collection, cardIds) {
  let next = { ...collection, owned: { ...collection.owned } };
  const results = [];
  for (const id of cardIds) {
    const granted = grantCard(next, id);
    next = granted.collection;
    results.push({ id, converted: granted.converted });
  }
  saveCollection(next);
  return { collection: next, results };
}

export function earnedDailyPacks(now = new Date()) {
  const start = Date.parse(PROGRESS_EPOCH);
  const time = now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(time) || time < start) return 0;
  return Math.floor((time - start) / 86400000) + 1;
}

export function grantDueDailyPacks(now = new Date()) {
  const collection = loadCollection();
  if (!collection.starterId) return { collection, granted: 0 };
  const earned = earnedDailyPacks(now);
  const due = Math.max(0, earned - (collection.dailyGranted || 0));
  if (!due) return { collection, granted: 0 };
  const packs = collection.packs.slice();
  for (let i = 0; i < due; i++) {
    packs.push({
      uid: `daily-${collection.dailyGranted + i + 1}-${Date.now()}-${i}`,
      packId: DAILY_PACK_ID,
      source: 'daily',
    });
  }
  const next = { ...collection, packs, dailyGranted: earned };
  saveCollection(next);
  return { collection: next, granted: due };
}

function packPool(pack) {
  if (pack.pool === 'all') return catalogCards();
  const ids = new Set(
    pack.pool === 'series4' ? SERIES4_IDS
      : pack.pool === 'series35' ? SERIES35_IDS
        : pack.pool === 'series3' ? SERIES3_IDS
          : pack.pool === 'series25' ? SERIES25_IDS
            : pack.pool === 'series2' ? SERIES2_IDS
              : pack.pool === 'series1' ? SERIES1_IDS
                : SERIES0_IDS,
  );
  return CARDS.filter((card) => ids.has(card.id));
}

export function packCards(packId) {
  const pack = PACKS.find((item) => item.id === packId);
  if (!pack) return [];
  return packPool(pack).filter((card) => !card.token);
}

export function cardPackId(cardOrId) {
  const card = typeof cardOrId === 'string' ? getCard(cardOrId) : cardOrId;
  if (!card || card.token) return '';
  if (card.pack === 'series1') return SERIES1_PACK_ID;
  if (card.pack === 'series2') return SERIES2_PACK_ID;
  if (card.pack === 'series25') return SERIES25_PACK_ID;
  if (card.pack === 'series3') return SERIES3_PACK_ID;
  if (card.pack === 'series35') return SERIES35_PACK_ID;
  if (card.pack === 'series4') return SERIES4_PACK_ID;
  if (card.pack === 'starter' || card.pack === 'series0') return SERIES0_PACK_ID;
  return '';
}

export function cardMatchesPack(cardOrId, packFilter = 'all') {
  if (!packFilter || packFilter === 'all') return true;
  return cardPackId(cardOrId) === packFilter;
}

export function drawPackCards(packId, rng = Math.random) {
  const pack = PACKS.find((item) => item.id === packId);
  if (!pack) throw new Error('パックがありません');
  const pool = packCards(packId);
  if (!pool.length) throw new Error('パックのカードがありません');
  const pulled = [];
  for (let i = 0; i < pack.size; i++) {
    const card = pool[Math.floor(rng() * pool.length)];
    pulled.push(card.id);
  }
  return pulled;
}

export function buyPack(packId) {
  const pack = SHOP_PACKS.find((item) => item.id === packId);
  if (!pack) return { ok: false, error: 'そのパックはありません。' };
  const collection = loadCollection();
  if ((collection.stones || 0) < pack.cost) return { ok: false, error: '田中石が足りません。' };
  const entry = {
    uid: `shop-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    packId: pack.id,
    source: 'shop',
  };
  const next = {
    ...collection,
    stones: collection.stones - pack.cost,
    packs: [...collection.packs, entry],
  };
  saveCollection(next);
  return { ok: true, collection: next, pack: entry };
}

export function markNewPackCards(collection, results) {
  return (results || []).map((item) => ({
    ...item,
    isNew: !item.converted && ownedCount(collection, item.id) === 0,
  }));
}

export function openOwnedPack(uid, rng = Math.random) {
  const opened = openOwnedPacks([uid], rng);
  if (!opened.ok) return opened;
  return {
    ok: true,
    collection: opened.collection,
    pack: opened.packs[0],
    pulled: opened.pulled,
  };
}

export function openOwnedPacks(uids, rng = Math.random) {
  const list = Array.isArray(uids) ? uids : [];
  if (!list.length) return { ok: false, error: '開けるパックがありません。' };
  if (list.length > MAX_PACK_OPEN) return { ok: false, error: '一度に開けられるのは10パックまでです。' };
  if (new Set(list).size !== list.length) return { ok: false, error: '同じパックは一度に開けません。' };

  let collection = loadCollection();
  const entries = [];
  for (const uid of list) {
    const entry = collection.packs.find((pack) => pack.uid === uid);
    if (!entry) return { ok: false, error: 'そのパックは持っていません。' };
    entries.push(entry);
  }
  const packId = entries[0].packId;
  if (entries.some((entry) => entry.packId !== packId)) {
    return { ok: false, error: '同じ種類のパックだけまとめて開けます。' };
  }

  const pulled = [];
  for (const entry of entries) {
    const before = collection;
    const drawn = drawPackCards(entry.packId, rng);
    const packs = collection.packs.filter((pack) => pack.uid !== entry.uid);
    const granted = addCards({ ...collection, packs }, drawn);
    collection = granted.collection;
    pulled.push(...markNewPackCards(before, granted.results));
  }
  return {
    ok: true,
    collection,
    packs: entries,
    pulled,
  };
}

export function starterCardCounts(starter) {
  const counts = {};
  const ids = [starter.leaderId, ...(starter.cards || [])];
  for (const id of ids) counts[id] = (counts[id] || 0) + 1;
  return counts;
}

export function chooseStarterDeck(starterId) {
  const starter = STARTER_DECKS.find((deck) => deck.id === starterId);
  if (!starter) return { ok: false, error: 'そのデッキはありません。' };
  const collection = loadCollection();
  if (collection.starterId) return { ok: false, error: '最初のデッキはすでに選んでいます。' };
  const owned = emptyOwned();
  for (const [id, count] of Object.entries(starterCardCounts(starter))) {
    owned[id] = Math.min(MAX_OWNED, count);
  }
  const next = { ...collection, owned, starterId: starter.id };
  saveCollection(next);
  const deck = {
    id: starter.id,
    name: starter.name,
    leaderId: starter.leaderId,
    cards: starter.cards.slice(),
  };
  saveDecks([deck]);
  saveActiveDeckId(deck.id);
  grantDueDailyPacks();
  return { ok: true, collection: loadCollection(), deck };
}

export function unownedCardIdsFromDeck(collection, deck) {
  const missing = [];
  const seen = new Set();
  for (const id of [deck?.leaderId, ...(deck?.cards || [])]) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if ((collection.owned?.[id] || 0) > 0) continue;
    missing.push(id);
  }
  return missing;
}

export const OFFLINE_WIN_STONES = 5;
export const OFFLINE_COMPLETE_BONUS_STONES = 1;
export const MULTI_WIN_STONES = 40;
export const MULTI_LOSS_STONES = 20;

export function rewardOfflineWin(_battleId, foeDeck, random = Math.random) {
  let collection = loadCollection();
  const missing = unownedCardIdsFromDeck(collection, foeDeck);
  let stones = OFFLINE_WIN_STONES;
  let gained = [];
  let converted = [];
  if (missing.length) {
    const index = Math.min(missing.length - 1, Math.floor(random() * missing.length));
    const granted = addCards(collection, [missing[index]]);
    collection = granted.collection;
    gained = granted.results.filter((item) => !item.converted).map((item) => item.id);
    converted = granted.results.filter((item) => item.converted).map((item) => item.id);
  } else {
    stones += OFFLINE_COMPLETE_BONUS_STONES;
  }
  collection = addStones(collection, stones);
  return { collection: loadCollection(), stones, gained, converted };
}

export function rewardMultiplayer(result) {
  const amount = result === 'win' ? MULTI_WIN_STONES : MULTI_LOSS_STONES;
  const collection = addStones(loadCollection(), amount);
  return { collection, stones: amount };
}

export function grantApologyStonesOnce() {
  wipePlayerDataOnce();
  if (store().getItem(APOLOGY_KEY) === '1') {
    return { granted: false, stones: 0, collection: loadCollection() };
  }
  const collection = addStones(loadCollection(), APOLOGY_STONES);
  store().setItem(APOLOGY_KEY, '1');
  return { granted: true, stones: APOLOGY_STONES, collection };
}

export function validateDeck(deck, collection = loadCollection(), options = {}) {
  const checkOwned = options.checkOwned !== false;
  const errors = [];
  if (!deck || !getCard(deck.leaderId) || getCard(deck.leaderId).type !== 'character' || getCard(deck.leaderId).token) {
    errors.push('リーダーは人物カードから1枚選んでください。');
  }
  const cards = Array.isArray(deck?.cards) ? deck.cards : [];
  if (cards.length < 30 || cards.length > 40) {
    errors.push('メインデッキは30〜40枚にしてください。');
  }
  const counts = {};
  for (const id of cards) {
    const card = getCard(id);
    if (!card || card.token) {
      errors.push(`不明なカード: ${id}`);
      continue;
    }
    counts[id] = (counts[id] || 0) + 1;
    if (counts[id] > MAX_DECK_COPIES) errors.push(`${card.name}は3枚までです。`);
    if (id === deck.leaderId) errors.push('リーダーと同じカードはメインデッキに入れられません。');
    if (checkOwned && !canUseCard(collection, id, counts[id])) {
      errors.push(`${card.name}の所持枚数が足りません。`);
    }
  }
  if (checkOwned && deck?.leaderId && !canUseCard(collection, deck.leaderId, 1)) {
    errors.push('リーダーの所持がありません。');
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)] };
}

export function defaultDeckList() {
  return STARTER_DECKS.map((d) => ({
    id: d.id,
    name: d.name,
    leaderId: d.leaderId,
    cards: d.cards.slice(),
  }));
}

export function loadDecks() {
  wipePlayerDataOnce();
  const raw = store().getItem(DECK_KEY);
  if (!raw) return [];
  try {
    const decks = JSON.parse(raw);
    if (!Array.isArray(decks)) return [];
    return decks;
  } catch (_) {
    return [];
  }
}

export function saveDecks(decks) {
  store().setItem(DECK_KEY, JSON.stringify(decks));
}

export function loadActiveDeckId() {
  return store().getItem(ACTIVE_DECK_KEY) || loadDecks()[0]?.id || '';
}

export function saveActiveDeckId(id) {
  store().setItem(ACTIVE_DECK_KEY, id);
}

export function getActiveDeck() {
  const decks = loadDecks();
  const id = loadActiveDeckId();
  return decks.find((d) => d.id === id) || decks[0] || null;
}

export function loadFoeDeckId() {
  return store().getItem(FOE_DECK_KEY) || STARTER_DECKS[1]?.id || STARTER_DECKS[0].id;
}

export function saveFoeDeckId(id) {
  store().setItem(FOE_DECK_KEY, id);
}

export function cpuOpponentDecks() {
  const custom = loadDecks().filter((deck) => (
    !STARTER_DECKS.some((starter) => starter.id === deck.id) && validateDeck(deck).ok
  ));
  return [
    ...STARTER_DECKS.map((deck) => ({
      id: deck.id,
      name: deck.name,
      leaderId: deck.leaderId,
      cards: deck.cards.slice(),
    })),
    ...custom,
  ];
}

export function getFoeDeck() {
  const decks = cpuOpponentDecks();
  const id = loadFoeDeckId();
  return decks.find((d) => d.id === id) || decks[0];
}

export function loadPlayerName() {
  wipePlayerDataOnce();
  return store().getItem(NAME_KEY) || '';
}

export function savePlayerName(name) {
  store().setItem(NAME_KEY, String(name || '').trim());
}

export function emptyTradeOffer() {
  return { cards: {}, stones: 0 };
}

export function normalizeTradeOffer(offer) {
  const cards = {};
  for (const [id, raw] of Object.entries(offer?.cards || {})) {
    const count = Math.floor(Number(raw) || 0);
    if (!getCard(id) || count <= 0) continue;
    cards[id] = Math.min(MAX_OWNED, count);
  }
  return {
    cards,
    stones: Math.max(0, Math.floor(Number(offer?.stones) || 0)),
  };
}

export function tradeOfferEmpty(offer) {
  const next = normalizeTradeOffer(offer);
  return next.stones <= 0 && Object.keys(next.cards).length === 0;
}

export function deckCopiesNeeded(decks, cardId) {
  let needed = 0;
  for (const deck of decks || []) {
    let count = deck?.leaderId === cardId ? 1 : 0;
    for (const id of deck?.cards || []) {
      if (id === cardId) count += 1;
    }
    if (count > needed) needed = count;
  }
  return needed;
}

export function tradeableCount(collection, cardId, decks = loadDecks()) {
  return Math.max(0, ownedCount(collection, cardId) - deckCopiesNeeded(decks, cardId));
}

export function surplusTradeCards(collection, foeOwned, decks = loadDecks()) {
  const cards = {};
  for (const id of Object.keys(collection?.owned || {})) {
    const owned = ownedCount(collection, id);
    if (owned < 4) continue;
    const foe = Number(foeOwned?.[id]) || 0;
    const room = 3 - foe;
    if (room <= 0) continue;
    const spare = Math.min(tradeableCount(collection, id, decks), owned - 3, room);
    if (spare > 0) cards[id] = spare;
  }
  return cards;
}

export function validateTradeOffer(collection, offer, decks = loadDecks()) {
  const next = normalizeTradeOffer(offer);
  if ((collection?.stones || 0) < next.stones) {
    return { ok: false, error: '田中石が足りません。' };
  }
  for (const [id, count] of Object.entries(next.cards)) {
    if (ownedCount(collection, id) < count) {
      return { ok: false, error: `${getCard(id).name}の所持枚数が足りません。` };
    }
    if (count > tradeableCount(collection, id, decks)) {
      return { ok: false, error: `${getCard(id).name}はデッキに必要なので出せません。` };
    }
  }
  return { ok: true, offer: next };
}

export function validateTradeReceive(collection, offer) {
  const next = normalizeTradeOffer(offer);
  for (const [id, count] of Object.entries(next.cards)) {
    if (ownedCount(collection, id) + count > MAX_OWNED) {
      return { ok: false, error: `${getCard(id).name}の所持が99枚を超えます。` };
    }
  }
  return { ok: true, offer: next };
}

export function applyTrade(collection, give, receive) {
  const giving = validateTradeOffer(collection, give);
  if (!giving.ok) return giving;
  const receiving = validateTradeReceive(collection, receive);
  if (!receiving.ok) return receiving;
  const owned = { ...collection.owned };
  for (const [id, count] of Object.entries(giving.offer.cards)) {
    owned[id] = (owned[id] || 0) - count;
  }
  for (const [id, count] of Object.entries(receiving.offer.cards)) {
    owned[id] = (owned[id] || 0) + count;
  }
  const next = {
    ...collection,
    owned,
    stones: (collection.stones || 0) - giving.offer.stones + receiving.offer.stones,
  };
  saveCollection(next);
  return { ok: true, collection: next };
}

export function proposeTrade({ fromOwned, offerIds, requestIds }) {
  if (!TRADE_ENABLED) {
    return { ok: false, error: 'トレードはまだ開始していません。' };
  }
  if (!offerIds?.length && !requestIds?.length) {
    return { ok: false, error: '出すカードか田中石を指定してください。' };
  }
  for (const id of offerIds || []) {
    if ((fromOwned?.[id] || 0) <= 0) return { ok: false, error: '出せないカードがあります。' };
  }
  return { ok: true };
}
