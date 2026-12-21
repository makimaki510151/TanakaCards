import test from 'node:test';
import assert from 'node:assert/strict';
import {
  proposeTrade,
  TRADE_ENABLED,
  GACHA_ENABLED,
  validateDeck,
  saveDecks,
  loadDecks,
  saveActiveDeckId,
  loadActiveDeckId,
  savePlayerName,
  loadPlayerName,
} from '../js/collection.js';
import { STARTER_DECKS } from '../js/cards.js';

test('トレードとガチャは初期状態では閉じている', () => {
  assert.equal(TRADE_ENABLED, false);
  assert.equal(GACHA_ENABLED, false);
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
  const result = validateDeck(deck);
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
