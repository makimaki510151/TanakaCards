import test from 'node:test';
import assert from 'node:assert/strict';
import { AUTO_CONFIRM_MS, autoConfirmDefault } from '../js/auto-confirm.js';

test('自動確認はオンライン戦でオフ、オフライン戦でオンから始まる', () => {
  assert.equal(AUTO_CONFIRM_MS, 1000);
  assert.equal(autoConfirmDefault('host'), false);
  assert.equal(autoConfirmDefault('guest'), false);
  assert.equal(autoConfirmDefault('cpu'), true);
  assert.equal(autoConfirmDefault('offline'), true);
  assert.equal(autoConfirmDefault('local'), true);
});
