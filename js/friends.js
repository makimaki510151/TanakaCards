/**
 * フレンドコードと、この端末に残すフレンド一覧。
 * コードは一度交換すれば、相手がゲームを開いているあいだ招待に使う。
 */

const FRIEND_KEY = 'tanaka.friends.v1';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const FRIEND_CODE_LENGTH = 12;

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

function emptyFriends() {
  return { myCode: '', friends: [] };
}

function randomCode() {
  const bytes = new Uint8Array(FRIEND_CODE_LENGTH);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (const byte of bytes) out += ALPHABET[byte % ALPHABET.length];
  return out;
}

function cleanName(value) {
  return String(value || '').trim().slice(0, 12);
}

function friendLabel(friend) {
  if (friend.custom && friend.name) return friend.name;
  return friend.remoteName || (friend.custom ? friend.name : '') || formatFriendCode(friend.code);
}

function readFriend(friend) {
  const code = normalizeFriendCode(friend?.code);
  const name = cleanName(friend?.name);
  const remoteName = cleanName(friend?.remoteName);
  const custom = friend?.custom == null
    ? Boolean(name) && name !== code && name !== formatFriendCode(code)
    : Boolean(friend.custom);
  return { code, name, remoteName, custom };
}

function loadState() {
  const raw = store().getItem(FRIEND_KEY);
  if (!raw) return emptyFriends();
  try {
    const data = JSON.parse(raw);
    const friends = Array.isArray(data?.friends) ? data.friends : [];
    return {
      myCode: normalizeFriendCode(data?.myCode) || '',
      friends: friends.map(readFriend).filter((friend) => friend.code),
    };
  } catch (_) {
    return emptyFriends();
  }
}

function saveState(state) {
  store().setItem(FRIEND_KEY, JSON.stringify(state));
}

export function normalizeFriendCode(value) {
  const code = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== FRIEND_CODE_LENGTH) return '';
  if ([...code].some((ch) => !ALPHABET.includes(ch))) return '';
  return code;
}

export function formatFriendCode(value) {
  const code = normalizeFriendCode(value);
  if (!code) return '';
  return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8)}`;
}

export function friendPeerId(value) {
  const code = normalizeFriendCode(value);
  return code ? `tanaka-f-${code}` : '';
}

export function myFriendCode() {
  const state = loadState();
  if (state.myCode) return state.myCode;
  state.myCode = randomCode();
  saveState(state);
  return state.myCode;
}

export function listFriends() {
  return loadState().friends
    .map((friend) => ({
      ...friend,
      name: friendLabel(friend),
      displayCode: formatFriendCode(friend.code),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ja') || a.code.localeCompare(b.code));
}

export function hasFriend(value) {
  const code = normalizeFriendCode(value);
  return Boolean(code) && loadState().friends.some((friend) => friend.code === code);
}

export function addFriend(value, name = '') {
  const code = normalizeFriendCode(value);
  if (!code) return { ok: false, error: 'フレンドコードを確認してください。' };
  if (code === myFriendCode()) return { ok: false, error: '自分のコードは追加できません。' };
  const state = loadState();
  if (state.friends.some((friend) => friend.code === code)) {
    return { ok: false, error: 'すでに追加しています。' };
  }
  const customName = cleanName(name);
  const friend = {
    code,
    name: customName,
    remoteName: '',
    custom: Boolean(customName),
  };
  state.friends.push(friend);
  saveState(state);
  return { ok: true, friend: { ...friend, name: friendLabel(friend), displayCode: formatFriendCode(code) } };
}

export function rememberRemoteName(value, remoteName) {
  const code = normalizeFriendCode(value);
  const remote = cleanName(remoteName);
  if (!code || !remote) return { ok: false };
  const state = loadState();
  const friend = state.friends.find((item) => item.code === code);
  if (!friend) return { ok: false };
  friend.remoteName = remote;
  if (!friend.custom) friend.name = remote;
  saveState(state);
  return { ok: true, friend: { ...friend, name: friendLabel(friend), displayCode: formatFriendCode(code) } };
}

export function renameFriend(value, name) {
  const code = normalizeFriendCode(value);
  const state = loadState();
  const friend = state.friends.find((item) => item.code === code);
  if (!friend) return { ok: false, error: 'そのフレンドはいません。' };
  const customName = cleanName(name);
  friend.custom = Boolean(customName);
  friend.name = customName;
  saveState(state);
  return { ok: true, friend: { ...friend, name: friendLabel(friend), displayCode: formatFriendCode(code) } };
}

export function removeFriend(value) {
  const code = normalizeFriendCode(value);
  const state = loadState();
  const next = state.friends.filter((friend) => friend.code !== code);
  if (next.length === state.friends.length) return { ok: false, error: 'そのフレンドはいません。' };
  state.friends = next;
  saveState(state);
  return { ok: true };
}
