/**
 * オフライン戦とオンライン戦の対戦結果。
 * 試合数、勝敗、勝率を出すために、終わった試合だけを数える。
 */

const STORAGE_KEY = 'tanaka.matchRecords.v1';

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

function emptyBucket() {
  return { wins: 0, losses: 0, draws: 0 };
}

function emptyRecords() {
  return { offline: emptyBucket(), online: emptyBucket() };
}

function countOf(value) {
  return Math.max(0, Math.floor(Number(value) || 0));
}

function normalizeBucket(raw) {
  return {
    wins: countOf(raw?.wins),
    losses: countOf(raw?.losses),
    draws: countOf(raw?.draws),
  };
}

function bucketForMode(mode) {
  if (mode === 'offline') return 'offline';
  if (mode === 'host' || mode === 'guest' || mode === 'online') return 'online';
  return null;
}

export function loadMatchRecords() {
  const raw = store().getItem(STORAGE_KEY);
  if (!raw) return emptyRecords();
  try {
    const data = JSON.parse(raw);
    return {
      offline: normalizeBucket(data.offline),
      online: normalizeBucket(data.online),
    };
  } catch (_) {
    return emptyRecords();
  }
}

function saveMatchRecords(records) {
  store().setItem(STORAGE_KEY, JSON.stringify(records));
}

export function recordMatchResult(mode, kind) {
  const bucket = bucketForMode(mode);
  if (!bucket || (kind !== 'win' && kind !== 'loss' && kind !== 'draw')) return loadMatchRecords();
  const records = loadMatchRecords();
  if (kind === 'win') records[bucket].wins += 1;
  else if (kind === 'loss') records[bucket].losses += 1;
  else records[bucket].draws += 1;
  saveMatchRecords(records);
  return records;
}

export function summarizeMatchBucket(bucket) {
  const wins = countOf(bucket?.wins);
  const losses = countOf(bucket?.losses);
  const draws = countOf(bucket?.draws);
  const matches = wins + losses + draws;
  return {
    matches,
    wins,
    losses,
    draws,
    winRate: matches ? wins / matches : null,
  };
}

export function formatWinRate(winRate) {
  if (winRate == null) return '—';
  return `${(winRate * 100).toFixed(1)}%`;
}
