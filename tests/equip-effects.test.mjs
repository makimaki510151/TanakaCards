import test from 'node:test';
import assert from 'node:assert/strict';
import { cardsByType, getCard } from '../js/cards.js';

test('装備のステータス上昇は数値から分かれ、独自効果と重ならない', () => {
  for (const card of cardsByType('equipment')) {
    const joined = card.effects.map((effect) => effect.text).join('');
    if ((card.atk || 0) > 0 && !card.leaderAtk && !card.namedAtk && !card.keywordAtk && !card.helperAtk) {
      assert.match(joined, new RegExp(`攻撃力を\\+${card.atk}|攻撃力と体力を\\+${card.atk}`), card.name);
    }
    if ((card.hp || 0) > 0 && !card.namedHp && !card.blockHp && !card.keywordHp) {
      assert.match(joined, new RegExp(`体力を\\+${card.hp}|攻撃力と体力を\\+${card.hp}`), card.name);
    }
    const status = card.effects.filter((effect) => ['攻撃力', '体力', '攻体', '結び', '名前', '臨時', '身分', '警棒', '固定', '助っ人数'].includes(effect.name));
    const unique = card.effects.filter((effect) => !status.includes(effect));
    for (const effect of unique) {
      assert.equal(/装備している間、装備者の攻撃力を\+[0-9]する/.test(effect.text), false, `${card.name}: ${effect.text}`);
      assert.equal(/装備している間、装備者の体力を\+[0-9]する/.test(effect.text), false, `${card.name}: ${effect.text}`);
      assert.equal(/装備している間、装備者の攻撃力と体力を\+[0-9]する/.test(effect.text), false, `${card.name}: ${effect.text}`);
    }
  }
});

test('同じ数値の装備は同じステータス効果文を使う', () => {
  assert.equal(getCard('yobi-neji').effects[0].text, getCard('techo').effects[0].text);
  assert.equal(getCard('yobi-neji').effects[0].name, '攻撃力');
  assert.equal(getCard('kessoku-band').effects[0].text, getCard('bag').effects[0].text);
  assert.equal(getCard('suit').effects[0].text, getCard('hancho-boshi').effects[0].text);
  assert.equal(getCard('nafuda').effects[0].text, '装備している間、装備者の体力を+1する。名前に「田」が入っていれば、さらに体力を+1する。');
  assert.equal(getCard('fuji-wansho').effects[0].text, '装備している間、装備者の体力を+1する。名前に「藤」が入っていれば、さらに攻撃力を+1する。');
  assert.equal(getCard('shukkinbo').effects[0].text, '装備している間、装備者の攻撃力を、味方の助っ人の数だけ+1する。最大2。');
});
