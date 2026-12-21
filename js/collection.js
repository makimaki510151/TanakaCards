/**
 * 所持・デッキ・将来のガチャ／トレード用の保管層。
 * いまは UNLOCK_ALL = true のため、全カードを自由に使える。
 * 開発者が切り替えるときは UNLOCK_ALL を false にし、所持枚数を見る。
 */

import { CARDS, STARTER_DECKS, allCardIds, getCard } from './cards.js';

export const UNLOCK_ALL = true;
export const TRADE_ENABLED = false;
export const GACHA_ENABLED = false;

export const PACKS = [
  {
    id: 'starter-pack',
    name: '基本パック',
    size: 5,
    cost: 100,
    weights: { common: 70, uncommon: 24, rare: 6 },
  },
];

const STORAGE_KEY = 'tanaka.collection.v1';
const DECK_KEY = 'tanaka.decks.v1';
const ACTIVE_DECK_KEY = 'tanaka.activeDeck.v1';
const FOE_DECK_KEY = 'tanaka.foeDeck.v1';
const NAME_KEY = 'tanaka.playerName';

function memoryStore() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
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
  for (const id of allCardIds()) owned[id] = UNLOCK_ALL ? 99 : 0;
  return owned;
}

export function loadCollection() {
  const raw = store().getItem(STORAGE_KEY);
  if (!raw) {
    const fresh = {
      owned: emptyOwned(),
      currency: 0,
      unlockedAll: UNLOCK_ALL,
    };
    saveCollection(fresh);
    return fresh;
  }
  try {
    const data = JSON.parse(raw);
    const owned = { ...emptyOwned(), ...(data.owned || {}) };
    if (UNLOCK_ALL) {
      for (const id of allCardIds()) owned[id] = Math.max(owned[id] || 0, 99);
    }
    return {
      owned,
      currency: Number(data.currency) || 0,
      unlockedAll: UNLOCK_ALL,
    };
  } catch (_) {
    return { owned: emptyOwned(), currency: 0, unlockedAll: UNLOCK_ALL };
  }
}

export function saveCollection(collection) {
  store().setItem(STORAGE_KEY, JSON.stringify(collection));
}

export function ownedCount(collection, cardId) {
  if (UNLOCK_ALL) return 99;
  return collection?.owned?.[cardId] || 0;
}

export function canUseCard(collection, cardId, copiesNeeded = 1) {
  if (!getCard(cardId)) return false;
  if (UNLOCK_ALL) return true;
  return ownedCount(collection, cardId) >= copiesNeeded;
}

export function addCards(collection, cardIds) {
  const next = {
    ...collection,
    owned: { ...collection.owned },
  };
  for (const id of cardIds) {
    if (!getCard(id)) continue;
    next.owned[id] = (next.owned[id] || 0) + 1;
  }
  saveCollection(next);
  return next;
}

function pickRarity(weights, rng) {
  const entries = Object.entries(weights);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let roll = rng() * total;
  for (const [rarity, w] of entries) {
    roll -= w;
    if (roll <= 0) return rarity;
  }
  return entries[0][0];
}

/** 将来のガチャ用。GACHA_ENABLED が false のあいだは呼ばない想定。 */
export function openPack(collection, packId, rng = Math.random) {
  const pack = PACKS.find((p) => p.id === packId);
  if (!pack) throw new Error('パックがありません');
  const pulled = [];
  for (let i = 0; i < pack.size; i++) {
    const rarity = pickRarity(pack.weights, rng);
    const pool = CARDS.filter((c) => c.rarity === rarity);
    const fallback = pool.length ? pool : CARDS;
    const card = fallback[Math.floor(rng() * fallback.length)];
    pulled.push(card.id);
  }
  const next = addCards(collection, pulled);
  return { collection: next, pulled };
}

export function validateDeck(deck, collection = loadCollection()) {
  const errors = [];
  if (!deck || !getCard(deck.leaderId) || getCard(deck.leaderId).type !== 'character') {
    errors.push('リーダーは人物カードから1枚選んでください。');
  }
  const cards = Array.isArray(deck?.cards) ? deck.cards : [];
  if (cards.length < 30 || cards.length > 40) {
    errors.push('メインデッキは30〜40枚にしてください。');
  }
  const counts = {};
  for (const id of cards) {
    const card = getCard(id);
    if (!card) {
      errors.push(`不明なカード: ${id}`);
      continue;
    }
    counts[id] = (counts[id] || 0) + 1;
    if (counts[id] > 3) errors.push(`${card.name}は3枚までです。`);
    if (id === deck.leaderId) errors.push('リーダーと同じカードはメインデッキに入れられません。');
    if (!canUseCard(collection, id, counts[id])) {
      errors.push(`${card.name}の所持枚数が足りません。`);
    }
  }
  if (deck?.leaderId && !canUseCard(collection, deck.leaderId, 1)) {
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
  const raw = store().getItem(DECK_KEY);
  if (!raw) {
    const decks = defaultDeckList();
    saveDecks(decks);
    return decks;
  }
  try {
    const decks = JSON.parse(raw);
    if (!Array.isArray(decks) || !decks.length) return defaultDeckList();
    return decks;
  } catch (_) {
    return defaultDeckList();
  }
}

export function saveDecks(decks) {
  store().setItem(DECK_KEY, JSON.stringify(decks));
}

export function loadActiveDeckId() {
  return store().getItem(ACTIVE_DECK_KEY) || STARTER_DECKS[0].id;
}

export function saveActiveDeckId(id) {
  store().setItem(ACTIVE_DECK_KEY, id);
}

export function getActiveDeck() {
  const decks = loadDecks();
  const id = loadActiveDeckId();
  return decks.find((d) => d.id === id) || decks[0];
}

export function loadFoeDeckId() {
  return store().getItem(FOE_DECK_KEY) || STARTER_DECKS[1]?.id || STARTER_DECKS[0].id;
}

export function saveFoeDeckId(id) {
  store().setItem(FOE_DECK_KEY, id);
}

export function getFoeDeck() {
  const decks = loadDecks();
  const id = loadFoeDeckId();
  return decks.find((d) => d.id === id) || decks.find((d) => d.id !== loadActiveDeckId()) || decks[0];
}

export function loadPlayerName() {
  return store().getItem(NAME_KEY) || '';
}

export function savePlayerName(name) {
  store().setItem(NAME_KEY, String(name || '').trim());
}

/**
 * 将来のプレイヤー間トレード用。
 * TRADE_ENABLED が false のあいだは成立させない。
 */
export function proposeTrade({ fromOwned, offerIds, requestIds }) {
  if (!TRADE_ENABLED) {
    return { ok: false, error: 'トレードはまだ開始していません。' };
  }
  if (!offerIds?.length || !requestIds?.length) {
    return { ok: false, error: '出すカードと欲しいカードを指定してください。' };
  }
  for (const id of offerIds) {
    if ((fromOwned?.[id] || 0) <= 0) return { ok: false, error: '出せないカードがあります。' };
  }
  return { ok: true };
}
