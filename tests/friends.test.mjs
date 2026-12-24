import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addFriend,
  formatFriendCode,
  friendPeerId,
  hasFriend,
  listFriends,
  myFriendCode,
  normalizeFriendCode,
  removeFriend,
} from '../js/friends.js';

test('フレンドコードは一度作ると同じ値を返す', () => {
  const code = myFriendCode();
  assert.equal(normalizeFriendCode(code), code);
  assert.equal(myFriendCode(), code);
  assert.equal(formatFriendCode(code), `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8)}`);
  assert.equal(friendPeerId(formatFriendCode(code).toLowerCase()), `tanaka-f-${code}`);
});

test('フレンドは追加と削除ができ、自分のコードは追加できない', () => {
  const mine = myFriendCode();
  assert.equal(addFriend(mine, '自分').ok, false);
  assert.equal(addFriend('ABCD', '短い').ok, false);
  const added = addFriend('abcd-efgh-jklm', '田中');
  assert.equal(added.ok, true);
  assert.equal(hasFriend('ABCDEFGHJKLM'), true);
  assert.equal(listFriends()[0].name, '田中');
  assert.equal(addFriend('ABCDEFGHJKLM', '田中').ok, false);
  assert.equal(removeFriend('ABCDEFGHJKLM').ok, true);
  assert.equal(listFriends().length, 0);
});
