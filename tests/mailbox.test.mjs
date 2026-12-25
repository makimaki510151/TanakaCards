import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCollection } from '../js/collection.js';
import {
  MAILBOX_MAILS,
  claimMailboxMail,
  deleteMailboxMail,
  deliverMailboxMails,
  listMailboxMails,
  mailboxNoticeCount,
  openMailboxMail,
} from '../js/mailbox.js';

test('メールボックスに記念の田中石と文面が届く', () => {
  const delivered = deliverMailboxMails();
  assert.equal(delivered.added, 5);
  const mails = listMailboxMails();
  assert.equal(mails.length, 5);
  assert.equal(mails[0].id, MAILBOX_MAILS[0].id);
  assert.equal(mails[0].title, '3.5＆4実装記念');
  assert.equal(mails[0].stones, 0);
  assert.deepEqual(mails[0].packs, [
    { packId: 'series-35', count: 1 },
    { packId: 'series-4', count: 3 },
  ]);
  assert.equal(mails[1].id, MAILBOX_MAILS[1].id);
  assert.equal(mails[1].title, 'リーダー効果大幅リワークのお詫び');
  assert.equal(mails[1].stones, 50);
  assert.equal(mails[2].id, MAILBOX_MAILS[2].id);
  assert.equal(mails[2].title, '2.5＆3実装記念');
  assert.equal(mails[2].stones, 0);
  assert.deepEqual(mails[2].packs, [
    { packId: 'series-25', count: 1 },
    { packId: 'series-3', count: 3 },
  ]);
  assert.equal(mails[3].id, MAILBOX_MAILS[3].id);
  assert.equal(mails[3].title, '装備カード大幅リワークのお知らせとお詫び');
  assert.equal(mails[3].stones, 30);
  assert.equal(mails[4].id, MAILBOX_MAILS[4].id);
  assert.equal(mails[4].body, 'メールボックス作ったで');
  assert.equal(mails[4].stones, 10);
  assert.equal(mails[0].read, false);
  assert.equal(mails[0].claimed, false);
  assert.equal(mailboxNoticeCount(), 5);
  assert.equal(deliverMailboxMails().added, 0);
});

test('表示する前はメールを消せず、受け取り後に消せる', () => {
  deliverMailboxMails();
  const id = MAILBOX_MAILS[4].id;
  assert.equal(deleteMailboxMail(id).ok, false);
  const before = loadCollection().stones;
  const opened = openMailboxMail(id);
  assert.equal(opened.ok, true);
  assert.equal(opened.mail.read, true);
  assert.equal(deleteMailboxMail(id).ok, false);
  const claimed = claimMailboxMail(id);
  assert.equal(claimed.ok, true);
  assert.equal(claimed.stones, 10);
  assert.equal(loadCollection().stones, before + 10);
  assert.equal(claimMailboxMail(id).ok, false);
  assert.equal(loadCollection().stones, before + 10);
  assert.equal(deleteMailboxMail(id).ok, true);
  assert.equal(listMailboxMails().length, 4);
  assert.equal(deliverMailboxMails().added, 0);
  assert.equal(listMailboxMails().length, 4);
  assert.equal(listMailboxMails()[3].stones, 30);
});

test('記念メールから第2.5弾と第3弾のパックを受け取れる', () => {
  deliverMailboxMails();
  const id = MAILBOX_MAILS[2].id;
  openMailboxMail(id);
  const before = loadCollection().packs.length;
  const claimed = claimMailboxMail(id);
  assert.equal(claimed.ok, true);
  assert.equal(claimed.stones, 0);
  assert.equal(loadCollection().packs.length, before + 4);
  assert.equal(loadCollection().packs.filter((pack) => pack.packId === 'series-25').length, 1);
  assert.equal(loadCollection().packs.filter((pack) => pack.packId === 'series-3').length, 3);
  assert.equal(claimMailboxMail(id).ok, false);
});

test('記念メールから第3.5弾と第4弾のパックを受け取れる', () => {
  deliverMailboxMails();
  const id = MAILBOX_MAILS[0].id;
  openMailboxMail(id);
  const before = loadCollection().packs.length;
  const claimed = claimMailboxMail(id);
  assert.equal(claimed.ok, true);
  assert.equal(claimed.stones, 0);
  assert.equal(loadCollection().packs.length, before + 4);
  assert.equal(loadCollection().packs.filter((pack) => pack.packId === 'series-35').length, 1);
  assert.equal(loadCollection().packs.filter((pack) => pack.packId === 'series-4').length, 3);
  assert.equal(claimMailboxMail(id).ok, false);
});
