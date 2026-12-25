import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatWinRate,
  loadMatchRecords,
  recordMatchResult,
  summarizeMatchBucket,
} from '../js/records.js';

test('対戦履歴は最初はオフラインもオンラインも0', () => {
  const records = loadMatchRecords();
  assert.deepEqual(records.offline, { wins: 0, losses: 0, draws: 0 });
  assert.deepEqual(records.online, { wins: 0, losses: 0, draws: 0 });
  assert.equal(summarizeMatchBucket(records.offline).matches, 0);
  assert.equal(formatWinRate(summarizeMatchBucket(records.offline).winRate), '—');
});

test('オフライン戦とオンライン戦の勝敗を分けて数え、勝率を出す', () => {
  recordMatchResult('offline', 'win');
  recordMatchResult('offline', 'loss');
  recordMatchResult('offline', 'draw');
  recordMatchResult('host', 'win');
  recordMatchResult('guest', 'loss');
  recordMatchResult('cpu', 'win');
  recordMatchResult('local', 'loss');
  const records = loadMatchRecords();
  assert.deepEqual(records.offline, { wins: 1, losses: 1, draws: 1 });
  assert.deepEqual(records.online, { wins: 1, losses: 1, draws: 0 });
  const offline = summarizeMatchBucket(records.offline);
  assert.equal(offline.matches, 3);
  assert.equal(offline.wins, 1);
  assert.equal(offline.losses, 1);
  assert.equal(formatWinRate(offline.winRate), '33.3%');
  const online = summarizeMatchBucket(records.online);
  assert.equal(online.matches, 2);
  assert.equal(formatWinRate(online.winRate), '50.0%');
});
