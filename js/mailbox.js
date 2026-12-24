/**
 * 詫び田中石や全体メッセージを配るメールボックス。
 * 新しいメールは MAILBOX_MAILS の先頭へ足す。届いた記録は端末に残す。
 */

import { addStones, loadCollection } from './collection.js';

const MAILBOX_KEY = 'tanaka.mailbox.v1';

export const MAILBOX_MAILS = [
  {
    id: 'equip-rework-apology-2026-12-24',
    title: '装備カード大幅リワークのお知らせとお詫び',
    body: '装備カードの効果を見直しました。数字だけの装備を減らし、条件や誘発で役割が分かれるようにしています。お詫びとして田中石を30個お送りします。',
    stones: 30,
  },
  {
    id: 'mailbox-created-2026-12-24',
    title: 'メールボックス',
    body: 'メールボックス作ったで',
    stones: 10,
  },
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

function emptyMailbox() {
  return { delivered: {} };
}

function loadMailbox() {
  const raw = store().getItem(MAILBOX_KEY);
  if (!raw) return emptyMailbox();
  try {
    const data = JSON.parse(raw);
    const delivered = data?.delivered && typeof data.delivered === 'object' ? data.delivered : {};
    return { delivered };
  } catch (_) {
    return emptyMailbox();
  }
}

function saveMailbox(mailbox) {
  store().setItem(MAILBOX_KEY, JSON.stringify(mailbox));
}

function mailById(id) {
  return MAILBOX_MAILS.find((mail) => mail.id === id) || null;
}

function entryOf(mailbox, id) {
  const entry = mailbox.delivered[id];
  if (!entry || typeof entry !== 'object') return null;
  return {
    read: Boolean(entry.read),
    claimed: Boolean(entry.claimed),
    deleted: Boolean(entry.deleted),
  };
}

export function deliverMailboxMails() {
  const mailbox = loadMailbox();
  let added = 0;
  for (const mail of MAILBOX_MAILS) {
    if (mailbox.delivered[mail.id]) continue;
    mailbox.delivered[mail.id] = { read: false, claimed: false, deleted: false };
    added += 1;
  }
  if (added) saveMailbox(mailbox);
  return { added, mails: listMailboxMails() };
}

export function listMailboxMails() {
  const mailbox = loadMailbox();
  return MAILBOX_MAILS
    .filter((mail) => {
      const entry = entryOf(mailbox, mail.id);
      return entry && !entry.deleted;
    })
    .map((mail) => {
      const entry = entryOf(mailbox, mail.id);
      return {
        ...mail,
        stones: Math.max(0, Number(mail.stones) || 0),
        read: entry.read,
        claimed: entry.claimed,
      };
    });
}

export function mailboxNoticeCount() {
  return listMailboxMails().filter((mail) => !mail.read || (mail.stones > 0 && !mail.claimed)).length;
}

export function openMailboxMail(id) {
  const mail = mailById(id);
  const mailbox = loadMailbox();
  const entry = entryOf(mailbox, id);
  if (!mail || !entry || entry.deleted) return { ok: false, error: 'そのメールはありません。' };
  mailbox.delivered[id] = { ...entry, read: true };
  saveMailbox(mailbox);
  return { ok: true, mail: listMailboxMails().find((item) => item.id === id) };
}

export function claimMailboxMail(id) {
  const mail = mailById(id);
  const mailbox = loadMailbox();
  const entry = entryOf(mailbox, id);
  if (!mail || !entry || entry.deleted) return { ok: false, error: 'そのメールはありません。' };
  const stones = Math.max(0, Number(mail.stones) || 0);
  if (!stones) return { ok: false, error: '受け取るものはありません。' };
  if (entry.claimed) return { ok: false, error: 'すでに受け取りました。' };
  const collection = addStones(loadCollection(), stones);
  mailbox.delivered[id] = { ...entry, read: true, claimed: true };
  saveMailbox(mailbox);
  return { ok: true, stones, collection, mail: listMailboxMails().find((item) => item.id === id) };
}

export function deleteMailboxMail(id) {
  const mail = mailById(id);
  const mailbox = loadMailbox();
  const entry = entryOf(mailbox, id);
  if (!mail || !entry || entry.deleted) return { ok: false, error: 'そのメールはありません。' };
  if (!entry.read) return { ok: false, error: '表示したメールだけ消せます。' };
  const stones = Math.max(0, Number(mail.stones) || 0);
  if (stones > 0 && !entry.claimed) return { ok: false, error: 'アイテムを受け取ってから消せます。' };
  mailbox.delivered[id] = { ...entry, deleted: true };
  saveMailbox(mailbox);
  return { ok: true };
}
