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
  rememberRemoteName,
  removeFriend,
  renameFriend,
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

test('識別名の初期値は相手の名前で、自分で変えた名前は上書きしない', () => {
  const added = addFriend('HJKLMNPQRSTU');
  assert.equal(added.ok, true);
  assert.equal(listFriends().find((friend) => friend.code === 'HJKLMNPQRSTU').name, 'HJKL-MNPQ-RSTU');
  rememberRemoteName('HJKLMNPQRSTU', '相手の名前');
  assert.equal(listFriends().find((friend) => friend.code === 'HJKLMNPQRSTU').name, '相手の名前');
  renameFriend('HJKLMNPQRSTU', '自分用');
  rememberRemoteName('HJKLMNPQRSTU', '新しい相手名');
  const renamed = listFriends().find((friend) => friend.code === 'HJKLMNPQRSTU');
  assert.equal(renamed.name, '自分用');
  assert.equal(renamed.remoteName, '新しい相手名');
  renameFriend('HJKLMNPQRSTU', '');
  assert.equal(listFriends().find((friend) => friend.code === 'HJKLMNPQRSTU').name, '新しい相手名');
  const unnamed = addFriend('JKLMNPQRSTUV');
  assert.equal(unnamed.friend.name, 'JKLM-NPQR-STUV');
  removeFriend('JKLMNPQRSTUV');
  removeFriend('HJKLMNPQRSTU');
});
