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
  assert.equal(delivered.added, 2);
  const mails = listMailboxMails();
  assert.equal(mails.length, 2);
  assert.equal(mails[0].id, MAILBOX_MAILS[0].id);
  assert.equal(mails[0].title, '装備カード大幅リワークのお知らせとお詫び');
  assert.equal(mails[0].stones, 30);
  assert.equal(mails[1].id, MAILBOX_MAILS[1].id);
  assert.equal(mails[1].body, 'メールボックス作ったで');
  assert.equal(mails[1].stones, 10);
  assert.equal(mails[0].read, false);
  assert.equal(mails[0].claimed, false);
  assert.equal(mailboxNoticeCount(), 2);
  assert.equal(deliverMailboxMails().added, 0);
});

test('表示する前はメールを消せず、受け取り後に消せる', () => {
  deliverMailboxMails();
  const id = MAILBOX_MAILS[1].id;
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
  assert.equal(listMailboxMails().length, 1);
  assert.equal(deliverMailboxMails().added, 0);
  assert.equal(listMailboxMails().length, 1);
  assert.equal(listMailboxMails()[0].stones, 30);
});
