import test from 'node:test';
import assert from 'node:assert/strict';
import { PATCH_NOTES } from '../js/patch-notes.js';
import { APP_VERSION } from '../js/version.js';

test('パッチノートは新しい版から並び、現行バージョンを先頭に持つ', () => {
  assert.ok(PATCH_NOTES.length > 0);
  assert.equal(PATCH_NOTES[0].version, APP_VERSION);
  const versions = PATCH_NOTES.map((note) => note.version);
  assert.equal(new Set(versions).size, versions.length);
  for (let i = 1; i < PATCH_NOTES.length; i++) {
    assert.ok(compareVersion(PATCH_NOTES[i - 1].version, PATCH_NOTES[i].version) > 0);
  }
});

test('各パッチノートに日付、見出し、項目がある', () => {
  for (const note of PATCH_NOTES) {
    assert.match(note.version, /^\d+\.\d+\.\d+$/);
    assert.match(note.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(note.title);
    assert.ok(Array.isArray(note.items) && note.items.length > 0);
    for (const item of note.items) assert.ok(item);
  }
});

function compareVersion(a, b) {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return 0;
}
