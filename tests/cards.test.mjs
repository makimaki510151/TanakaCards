import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KEYWORDS,
  cardMatchesQuery,
  cardsByType,
  catalogCards,
  characterCards,
  effectSummary,
  getCard,
  keywordSummary,
  nameHasMark,
  sortCards,
  cardDescription,
  cardTextParts,
  TEXT_TERMS,
} from '../js/cards.js';

const DURATION_MARKERS = ['永続', 'ターン終了時まで', '装備している間', '場にいる間', 'フィールドがある間', 'このフィールドがある間'];

test('汎用効果の定義がある', () => {
  for (const id of ['rush', 'block', 'multi', 'first', 'pierce', 'drain', 'stealth', 'sturdy', 'regen', 'intimidate', 'lethal']) {
    assert.ok(KEYWORDS[id], id);
  }
});

test('効果のない人物は少数にとどめる', () => {
  const chars = characterCards();
  const blank = chars.filter((card) => !(card.keywords || []).length && !(card.effects || []).length);
  assert.ok(blank.length <= 3, blank.map((c) => c.name).join(','));
  assert.ok(chars.length - blank.length >= 24);
});

test('高コスト人物は特殊効果を持つ', () => {
  for (const card of characterCards().filter((c) => c.cost >= 6)) {
    const lethal = (card.keywords || []).some((keyword) => keyword.id === 'lethal');
    assert.ok((card.effects || []).length > 0 || lethal, card.name);
  }
});

test('リーダー体力は20から40の範囲', () => {
  for (const card of characterCards()) {
    assert.ok(card.leaderHp >= 20 && card.leaderHp <= 40, `${card.name}:${card.leaderHp}`);
  }
});

test('回復・ダメージ軽減・攻撃寄りのリーダー体力を抑える', () => {
  const expected = {
    sato: 28,
    ito: 27,
    watanabe: 25,
    kobayashi: 23,
    kato: 31,
    yamada: 21,
    sasaki: 27,
    yamaguchi: 28,
    matsumoto: 23,
    inoue: 23,
    saito: 29,
    shimizu: 23,
    mori: 26,
    abe: 27,
    ikeda: 26,
    hashimoto: 22,
    yamashita: 23,
    ishikawa: 26,
    maeda: 29,
    fujita: 22,
    goto: 27,
    okada: 23,
  };
  for (const [id, hp] of Object.entries(expected)) {
    assert.equal(getCard(id).leaderHp, hp, id);
  }
  assert.equal(getCard('tanaka').leaderHp, 30);
  assert.equal(getCard('nakamura').leaderHp, 35);
});

test('先制の説明は攻撃後の効果を書く', () => {
  assert.match(KEYWORDS.first.text, /ターン終了時まで攻撃できない/);
  assert.equal(KEYWORDS.first.text.includes('相手からダメージを受けない'), false);
});

test('すべての人物にリーダー時効果がある', () => {
  for (const card of characterCards()) {
    assert.ok((card.leaderEffects || []).length > 0, card.name);
    assert.ok(card.leaderAtk >= 1, card.name);
    if (card.cost >= 6) assert.ok(card.leaderAtk < card.atk, card.name);
  }
});

test('傘の内部キーワード名は表示しない', () => {
  assert.equal(keywordSummary(getCard('kasa')), '');
  assert.equal(effectSummary(getCard('kasa')).includes('first_block'), false);
});

test('安全靴のコストは3', () => {
  assert.equal(getCard('anzengutsu').cost, 3);
});

test('カウンター専用の発言はコスト0か1', () => {
  const counters = cardsByType('speech').filter((card) => card.timing === 'counter');
  assert.ok(counters.length >= 5);
  for (const card of counters) {
    assert.ok(card.cost === 0 || card.cost === 1, `${card.name}:${card.cost}`);
  }
  assert.equal(getCard('matte').cost, 0);
});

test('発言と装備とフィールドが増えている', () => {
  assert.ok(cardsByType('speech').length >= 32);
  assert.ok(cardsByType('equipment').length >= 20);
  assert.ok(cardsByType('field').length >= 15);
  assert.equal(nameHasMark(getCard('tanaka'), '田'), true);
  assert.equal(nameHasMark(getCard('sato'), '田'), false);
  assert.equal(nameHasMark(getCard('yamamoto'), '山'), true);
  assert.equal(nameHasMark(getCard('kimura'), '木'), true);
  assert.equal(nameHasMark(getCard('sato'), '藤'), true);
  assert.ok(getCard('yama-yobigoe'));
  assert.ok(getCard('sokko-kuzushi'));
  assert.ok(getCard('nukarumi'));
});

test('すべてのカードは効果名と効果文を持つ', () => {
  for (const card of [...cardsByType('speech'), ...cardsByType('equipment'), ...cardsByType('field')]) {
    assert.ok((card.effects || []).length > 0, card.name);
    for (const effect of card.effects) {
      assert.ok(effect.name, `${card.name}の効果名`);
      assert.ok(effect.text, `${card.name}の効果文`);
    }
  }
  for (const card of characterCards()) {
    const hasFace = Boolean(card.text) || (card.keywords || []).length > 0 || (card.effects || []).length > 0;
    assert.ok(hasFace, card.name);
    for (const effect of card.effects || []) {
      assert.ok(effect.name && effect.text, `${card.name} ${effect.name || ''}`);
    }
  }
});

test('複数効果のカードは効果文をすべて持つ', () => {
  for (const id of ['doublecheck', 'sashiire']) {
    const card = getCard(id);
    assert.ok(card.effects.length > 1, card.name);
    for (const effect of card.effects) {
      assert.ok(effect.name && effect.text, `${card.name} ${effect.name}`);
    }
  }
  assert.equal(getCard('doublecheck').effects.map((effect) => effect.text).join(''), 'カードを1枚引く。相手リーダーに1ダメージ。');
  assert.equal(getCard('sashiire').effects.map((effect) => effect.text).join(''), '自分のリーダーを2回復する。味方の人物すべての体力を1回復する。');
});

test('名前とコストと説明文で検索できる', () => {
  assert.equal(cardMatchesQuery(getCard('tanaka'), '田中'), true);
  assert.equal(cardMatchesQuery(getCard('tanaka'), 'たなか'), true);
  assert.equal(cardMatchesQuery(getCard('tanaka'), '2'), true);
  assert.equal(cardMatchesQuery(getCard('yamada'), '2'), false);
  assert.equal(cardMatchesQuery(getCard('yamada'), '1'), true);
  assert.equal(cardMatchesQuery(getCard('isoide'), '攻撃力'), true);
  assert.equal(cardMatchesQuery(getCard('tanaka'), '会議室'), false);
});

test('名前とコストと説明文で並べ替えできる', () => {
  const cards = [getCard('nakamura'), getCard('yamada'), getCard('tanaka')];
  assert.deepEqual(sortCards(cards, 'name').map((card) => card.id), ['tanaka', 'nakamura', 'yamada']);
  assert.deepEqual(sortCards(cards, 'cost').map((card) => card.cost), [1, 2, 6]);
  assert.deepEqual(sortCards(cards, 'cost', 'desc').map((card) => card.cost), [6, 2, 1]);
  const byText = sortCards(cards, 'text');
  const texts = byText.map((card) => cardDescription(card));
  assert.deepEqual(texts, [...texts].sort((a, b) => a.localeCompare(b, 'ja')));
});

test('リーダーを体力と攻撃力で並べ替えできる', () => {
  const leaders = [getCard('nakamura'), getCard('yamada'), getCard('tanaka')];
  assert.deepEqual(sortCards(leaders, 'leaderHp').map((card) => card.leaderHp), [21, 30, 35]);
  assert.deepEqual(sortCards(leaders, 'leaderAtk', 'desc').map((card) => card.leaderAtk), [3, 2, 2]);
});

test('数値上昇の効果文に持続を書く', () => {
  const cards = [
    getCard('hayashi'),
    getCard('otsukare'),
    getCard('isoide'),
    getCard('nemawashi'),
    getCard('meishi'),
    getCard('kaigi'),
    getCard('hanbo'),
    getCard('abe'),
    getCard('nakamura'),
    getCard('tanaka-call'),
    getCard('ta-hitokoe'),
    getCard('hanko'),
    getCard('nafuda'),
    getCard('taue'),
    getCard('godo-kaigi'),
    getCard('yama-yobigoe'),
    getCard('ki-no-shirei'),
    getCard('fuji-no-wa'),
    getCard('yama-kuzushi'),
    getCard('mamori-gatame'),
    getCard('sokko-kuzushi'),
    getCard('tozan-gutsu'),
    getCard('bokuto'),
    getCard('fuji-wansho'),
    getCard('tate-tome'),
    getCard('yamamichi'),
    getCard('nukarumi'),
    getCard('boheki-kunren'),
  ];
  for (const card of cards) {
    const text = effectSummary(card);
    assert.ok(DURATION_MARKERS.some((mark) => text.includes(mark)), `${card.name}: ${text}`);
  }
});

test('カード文中の助っ人名は、長い名前を優先して分ける', () => {
  const guard = cardTextParts('登場したとき、守りの助っ人さんを1体召喚する。');
  assert.deepEqual(guard.filter((part) => part.tokenId).map((part) => part.tokenId), ['helper-guard']);
  const both = cardTextParts('助っ人さんと急ぎの助っ人さん');
  assert.deepEqual(both.filter((part) => part.tokenId).map((part) => part.tokenId), ['helper', 'helper-rush']);
  const generic = cardTextParts('味方の助っ人が2体以上いればカードを1枚引く。');
  assert.equal(generic.some((part) => part.tokenId), false);
  assert.equal(both.map((part) => part.text).join(''), '助っ人さんと急ぎの助っ人さん');
});

test('耳栓は堅牢を持たず、締めの効果名は効果ごとに分かれる', () => {
  const earplug = getCard('mimisen');
  assert.equal((earplug.keywords || []).some((keyword) => keyword.id === 'sturdy'), false);
  assert.equal(earplug.effects[0].text.includes('堅牢'), false);
  assert.equal(earplug.effects[0].text, '装備しているとき、相手が発言を使ったとき、装備者の体力を1回復する。1ターンに2回まで。');
  assert.equal(earplug.effects[0].limit, 2);
  assert.equal(getCard('anzengutsu').keywords.some((keyword) => keyword.id === 'sturdy'), true);
  assert.equal(getCard('ijou').effects[0].name, '一斉打ち');
  assert.equal(getCard('necktie').effects[0].name, '結び');
  assert.equal(getCard('necktie').effects[0].text, '装備している間、装備者の攻撃力を+1する。装備者がリーダーなら、攻撃力を+2する。');
  assert.equal(getCard('fuji-wansho').effects[0].text, '装備している間、装備者の体力を+1する。名前に「藤」が入っていれば、さらに攻撃力を+1する。');
  assert.equal(getCard('bag').effects[1].text, 'これを装備している装備者が退場したとき、このかばんを手札に戻す。1試合に1度。');
  assert.equal(getCard('hikitsugi-memo').effects[1].text, 'これを装備している装備者が退場したとき、カードを1枚引く。');
  assert.equal(getCard('sakurai').leaderEffects[0].text, '自身は複撃2を持つ。');
  assert.equal(getCard('namae-kakunin').cost, 2);
  assert.equal(getCard('meishi').effects[0].name, '攻撃力');
  assert.equal(getCard('meishi').effects[1].name, '肩書き');
  assert.equal(getCard('suit').effects.map((effect) => effect.name).join('・'), '攻体・正装');
  assert.equal(getCard('shime-gorei').effects[0].name, '号令締め');
  assert.equal(getCard('shime-gorei').effects[0].text, 'ターン終了時、攻撃した人数に応じて相手リーダーに1ダメージ。最大2回。');
  assert.deepEqual(getCard('honjitsu-shime').effects.map((effect) => effect.name), ['締めの一撃', '締めの引き']);
  const shime = [];
  for (const card of catalogCards()) {
    for (const effect of [...(card.effects || []), ...(card.leaderEffects || [])]) {
      if (effect.name === '締め') shime.push(card.name);
    }
  }
  assert.deepEqual(shime, []);
});

test('同じ効果文は同じ効果名にする', () => {
  const byText = new Map();
  for (const card of catalogCards()) {
    for (const effect of [...(card.effects || []), ...(card.leaderEffects || [])]) {
      if (!byText.has(effect.text)) byText.set(effect.text, new Set());
      byText.get(effect.text).add(effect.name);
    }
  }
  for (const [text, names] of byText) {
    assert.equal(names.size, 1, `${text} => ${[...names].join('・')}`);
  }
  assert.equal(getCard('yamamoto').effects[0].name, '報告');
  assert.equal(getCard('yoshida').effects[0].name, '報告');
  assert.equal(getCard('yamamoto').effects[0].text, getCard('yoshida').effects[0].text);
});

test('効果文の表記ゆれを残さない', () => {
  const texts = [];
  for (const card of catalogCards()) {
    if (card.text) texts.push(card.text);
    for (const effect of [...(card.effects || []), ...(card.leaderEffects || [])]) texts.push(effect.text);
  }
  for (const keyword of Object.values(KEYWORDS)) {
    texts.push(typeof keyword.text === 'function' ? keyword.text(1) : keyword.text);
  }
  for (const text of texts) {
    assert.equal(text.includes('自軍'), false, text);
    assert.equal(text.includes('名前へ'), false, text);
    assert.equal(/攻撃力\+[0-9]/.test(text), false, text);
    assert.equal(/体力\+[0-9]/.test(text), false, text);
    assert.equal(text.includes('最大+'), false, text);
    assert.equal(/このターン[、も自]/.test(text), false, text);
  }
});

test('カード文中の喧噪数は、喧噪より先に分ける', () => {
  const parts = cardTextParts('喧噪が3以上なら、喧噪数は関係なくカードを1枚引く。');
  assert.deepEqual(parts.filter((part) => part.termId).map((part) => part.text), ['喧噪', '喧噪数']);
  assert.equal(parts.map((part) => part.text).join(''), '喧噪が3以上なら、喧噪数は関係なくカードを1枚引く。');
  assert.equal(TEXT_TERMS.some((term) => term.text === '喧噪'), true);
});
