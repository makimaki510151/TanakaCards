import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');

function ruleBackground(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{[^}]*background:\\s*([^;]+);`));
  return match?.[1]?.trim() || '';
}

test('種類ごとのカード色は互いに違う', () => {
  const colors = [
    ruleBackground('.card.character'),
    ruleBackground('.card.speech'),
    ruleBackground('.card.equipment'),
    ruleBackground('.card.field'),
  ];
  assert.equal(colors.every(Boolean), true);
  assert.equal(new Set(colors).size, 4);
});

test('カード面に種類の印を出す', () => {
  assert.match(main, /CARD_TYPE_ICONS/);
  assert.match(main, /cardTypeMark/);
  assert.match(main, /character: '.*circle/);
  assert.match(main, /speech: '/);
  assert.match(css, /\.card-type-icon/);
  assert.match(css, /\.foe-hand \.card\.character/);
});

test('攻撃力と体力の増減は括弧付きで出す', () => {
  assert.match(main, /\(\+\$\{delta\}\)/);
  assert.match(main, /\(\$\{delta\}\)/);
});

test('リーダー枠は左揃えで、コストの丸はハンコにする', () => {
  assert.match(css, /\.leader-slot \{ display: flex; justify-content: flex-start; \}/);
  assert.match(css, /\.lane\.me \{ grid-template-columns: 108px minmax\(0, 1fr\); \}/);
  assert.match(css, /\.cost-pip \{[\s\S]*border-radius: 50%;/);
  assert.match(css, /\.cost-pip \{[\s\S]*border: 1\.5px solid var\(--stamp\);/);
  assert.match(main, /leaderStampText/);
  assert.match(main, /相手の確認待ち/);
});
