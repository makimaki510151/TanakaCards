/** カードカタログ。画像は持たず、名前と数値・効果文で表す。 */

import { SERIES2_CARDS, SERIES2_KANA } from './series2.js';
import { SERIES25_CARDS, SERIES25_KANA } from './series25.js';
import { SERIES3_CARDS, SERIES3_KANA } from './series3.js';
import { SERIES35_CARDS, SERIES35_KANA } from './series35.js';
import { SERIES4_CARDS, SERIES4_KANA } from './series4.js';
import { withEquipEffects } from './equip-effects.js';

export const CARD_TYPES = {
  character: '人物',
  speech: '発言',
  equipment: '装備',
  field: 'フィールド',
};

export const TIMING_LABELS = {
  own: '自分のターン',
  counter: 'カウンター',
};

/** 人物に載せる汎用効果。数値付きのものは n を持つ。 */
export const KEYWORDS = {
  rush: {
    id: 'rush',
    name: '速攻',
    text: '出したターンでも攻撃できる。',
  },
  block: {
    id: 'block',
    name: 'ブロック',
    text: 'この人物が場にいる間、自分のリーダーは攻撃されない。',
  },
  multi: {
    id: 'multi',
    name: '複撃',
    text: (n) => `1ターンに${n}回攻撃できる。`,
  },
  first: {
    id: 'first',
    name: '先制',
    text: '攻撃したとき、対象が人物ならその人物はこのターンの間攻撃できない。対象がリーダーなら追加で1ダメージ。',
  },
  pierce: {
    id: 'pierce',
    name: '貫通',
    text: '人物を攻撃したとき、余ったダメージを相手リーダーに与える。',
  },
  drain: {
    id: 'drain',
    name: '吸収',
    text: 'この人物が攻撃で与えたダメージと同じだけ、自分のリーダーを回復する。',
  },
  stealth: {
    id: 'stealth',
    name: '潜伏',
    text: '攻撃するまで、相手はこの人物を攻撃できない。相手の場が潜伏している人物だけで、その中にブロックを持つ人物がいるときは、潜伏している人物を攻撃できる。',
  },
  sturdy: {
    id: 'sturdy',
    name: '堅牢',
    text: '受けるダメージが1減る。',
  },
  regen: {
    id: 'regen',
    name: '再生',
    text: (n) => `自分のターン終了時、自身の体力を${n}回復する。`,
  },
  intimidate: {
    id: 'intimidate',
    name: '威圧',
    text: 'この人物が場にいる間、相手の人物の攻撃力を1下げる。',
  },
  lethal: {
    id: 'lethal',
    name: '必殺',
    text: 'この人物が相手の人物を攻撃し、ダメージ計算をしたあとで、その人物を破壊する。リーダーには効かない。傘で防いだ攻撃では破壊しない。',
  },
};

export function normalizeKeywords(list) {
  return (list || []).map((kw) => (typeof kw === 'string' ? { id: kw } : { ...kw }));
}

export function keywordLabel(kw) {
  const def = KEYWORDS[kw?.id];
  if (!def) return kw?.id || '';
  if (kw.n != null && (kw.id === 'multi' || kw.id === 'regen')) return `${def.name}${kw.n}`;
  return def.name;
}

export function keywordText(kw) {
  const def = KEYWORDS[kw?.id];
  if (!def) return '';
  return typeof def.text === 'function' ? def.text(kw.n || 1) : def.text;
}

export function cardKeywordEntries(card) {
  return normalizeKeywords(card?.keywords);
}

export function hasCardKeyword(card, id) {
  return cardKeywordEntries(card).some((kw) => kw.id === id);
}

export function cardKeywordValue(card, id) {
  const found = cardKeywordEntries(card).find((kw) => kw.id === id);
  if (!found) return 0;
  return found.n || 1;
}

export function keywordSummary(card) {
  return cardKeywordEntries(card)
    .filter((kw) => KEYWORDS[kw.id])
    .map((kw) => keywordLabel(kw))
    .join('・');
}

export function nameHasMark(cardOrId, mark = '田') {
  const card = typeof cardOrId === 'string' ? getCard(cardOrId) : cardOrId;
  return Boolean(card?.name && mark && card.name.includes(mark));
}

function character(def) {
  return {
    type: 'character',
    leaderHp: 30,
    leaderAtk: 2,
    rarity: 'common',
    pack: 'starter',
    effects: [],
    keywords: [],
    leaderEffects: [],
    ...def,
    keywords: normalizeKeywords(def.keywords),
  };
}

function speech(def) {
  return {
    type: 'speech',
    rarity: 'common',
    pack: 'starter',
    timing: 'own',
    needsTarget: null,
    effects: [],
    ...def,
  };
}

function equipment(def) {
  const card = {
    type: 'equipment',
    rarity: 'common',
    pack: 'starter',
    needsTarget: 'ally',
    effects: [],
    atk: 0,
    hp: 0,
    leaderAtk: 0,
    keywords: [],
    ...def,
    keywords: normalizeKeywords(def.keywords),
  };
  card.effects = withEquipEffects(card);
  return card;
}

function field(def) {
  return {
    type: 'field',
    rarity: 'uncommon',
    pack: 'starter',
    effects: [],
    unitAtk: 0,
    unitHp: 0,
    ...def,
  };
}

export const CARDS = [
  character({
    id: 'tanaka',
    name: '田中さん',
    cost: 2,
    atk: 2,
    hp: 3,
    leaderHp: 30,
    keywords: [{ id: 'rush' }],
    text: '出したその日から動ける標準的な人物。',
  }),
  character({
    id: 'sato',
    name: '佐藤さん',
    cost: 3,
    atk: 3,
    hp: 4,
    leaderHp: 28,
    keywords: [{ id: 'sturdy' }],
    text: '受けが固い中堅。',
  }),
  character({
    id: 'suzuki',
    name: '鈴木さん',
    cost: 1,
    atk: 1,
    hp: 2,
    leaderHp: 28,
    text: '効果はないが、序盤のつなぎになる。',
  }),
  character({
    id: 'takahashi',
    name: '高橋さん',
    cost: 4,
    atk: 3,
    hp: 4,
    leaderHp: 30,
    keywords: [{ id: 'multi', n: 2 }],
    text: '手数で押す主力。',
  }),
  character({
    id: 'ito',
    name: '伊藤さん',
    cost: 2,
    atk: 1,
    hp: 4,
    leaderHp: 27,
    keywords: [{ id: 'block' }],
  }),
  character({
    id: 'watanabe',
    name: '渡辺さん',
    cost: 5,
    atk: 5,
    hp: 5,
    leaderHp: 25,
    keywords: [{ id: 'pierce' }],
    text: '前線を押し上げる。',
  }),
  character({
    id: 'yamamoto',
    name: '山本さん',
    cost: 3,
    atk: 2,
    hp: 3,
    leaderHp: 30,
    effects: [{ name: '報告', text: '登場したとき、カードを1枚引く。', trigger: 'on_play', op: 'draw', value: 1 }],
  }),
  character({
    id: 'nakamura',
    name: '中村さん',
    cost: 6,
    atk: 5,
    hp: 6,
    leaderHp: 35,
    rarity: 'uncommon',
    keywords: [{ id: 'block' }],
    effects: [{
      name: '統率',
      text: '登場したとき、味方の人物すべての体力を永続で+1する。',
      trigger: 'on_play',
      op: 'buff_ally_units',
      hp: 1,
      duration: 'permanent',
    }],
  }),
  character({
    id: 'kobayashi',
    name: '小林さん',
    cost: 2,
    atk: 3,
    hp: 2,
    leaderHp: 23,
    keywords: [{ id: 'stealth' }],
    text: '攻撃寄り。打たれ弱い。',
  }),
  character({
    id: 'kato',
    name: '加藤さん',
    cost: 4,
    atk: 2,
    hp: 6,
    leaderHp: 31,
    keywords: [{ id: 'block' }, { id: 'sturdy' }],
  }),
  character({
    id: 'yoshida',
    name: '吉田さん',
    cost: 7,
    atk: 6,
    hp: 6,
    leaderHp: 28,
    rarity: 'rare',
    keywords: [{ id: 'pierce' }],
    effects: [{ name: '報告', text: '登場したとき、カードを1枚引く。', trigger: 'on_play', op: 'draw', value: 1 }],
  }),
  character({
    id: 'yamada',
    name: '山田さん',
    cost: 1,
    atk: 2,
    hp: 1,
    leaderHp: 21,
    keywords: [{ id: 'rush' }],
    text: '安いが、すぐに倒れる。',
  }),
  character({
    id: 'sasaki',
    name: '佐々木さん',
    cost: 3,
    atk: 2,
    hp: 4,
    leaderHp: 27,
    keywords: [{ id: 'regen', n: 1 }],
  }),
  character({
    id: 'yamaguchi',
    name: '山口さん',
    cost: 5,
    atk: 4,
    hp: 6,
    leaderHp: 28,
    keywords: [{ id: 'drain' }],
    text: '粘り強い中堅。',
  }),
  character({
    id: 'matsumoto',
    name: '松本さん',
    cost: 8,
    atk: 6,
    hp: 7,
    leaderHp: 23,
    rarity: 'rare',
    keywords: [{ id: 'intimidate' }],
    effects: [{ name: '一喝', text: '登場したとき、相手リーダーに2ダメージ。', trigger: 'on_play', op: 'damage_enemy_leader', value: 2 }],
  }),
  character({
    id: 'inoue',
    name: '井上さん',
    cost: 3,
    atk: 3,
    hp: 2,
    leaderHp: 23,
    keywords: [{ id: 'rush' }],
  }),
  character({
    id: 'kimura',
    name: '木村さん',
    cost: 4,
    atk: 3,
    hp: 3,
    leaderHp: 31,
    effects: [{ name: '引き継ぎ', text: '退場したとき、カードを1枚引く。', trigger: 'death', op: 'draw', value: 1 }],
  }),
  character({
    id: 'hayashi',
    name: '林さん',
    cost: 2,
    atk: 2,
    hp: 2,
    leaderHp: 30,
    needsTarget: 'ally_unit',
    effects: [{
      name: '声かけ',
      text: '登場したとき、味方の人物がいれば、その人物1体の攻撃力と体力を永続で+1する。',
      trigger: 'on_play',
      op: 'buff_target',
      atk: 1,
      hp: 1,
      duration: 'permanent',
    }],
  }),
  character({
    id: 'saito',
    name: '斎藤さん',
    cost: 6,
    atk: 4,
    hp: 7,
    leaderHp: 29,
    rarity: 'uncommon',
    keywords: [{ id: 'block' }],
    effects: [{ name: '手当', text: '登場したとき、自分のリーダーを3回復する。', trigger: 'on_play', op: 'heal_leader', value: 3 }],
  }),
  character({
    id: 'shimizu',
    name: '清水さん',
    cost: 9,
    atk: 7,
    hp: 7,
    leaderHp: 23,
    rarity: 'rare',
    keywords: [{ id: 'pierce' }, { id: 'first' }],
    effects: [{
      name: '制圧',
      text: '登場したとき、相手の人物すべてに2ダメージ。',
      trigger: 'on_play',
      op: 'damage_enemy_units',
      value: 2,
    }],
  }),
  character({
    id: 'mori',
    name: '森さん',
    cost: 4,
    atk: 3,
    hp: 4,
    leaderHp: 26,
    needsTarget: 'enemy_unit',
    effects: [{ name: '指摘', text: '登場したとき、相手の人物がいれば、その人物1体に2ダメージ。', trigger: 'on_play', op: 'damage_target', value: 2 }],
  }),
  character({
    id: 'abe',
    name: '阿部さん',
    cost: 5,
    atk: 3,
    hp: 5,
    leaderHp: 27,
    rarity: 'uncommon',
    effects: [{
      name: '号令',
      text: 'この人物が場にいる間、他の味方の人物の攻撃力を+1する。',
      trigger: 'aura',
      op: 'aura_ally_atk',
      value: 1,
    }],
  }),
  character({
    id: 'ikeda',
    name: '池田さん',
    cost: 1,
    atk: 1,
    hp: 3,
    leaderHp: 26,
    text: '効果はないが、小さくても残る。',
  }),
  character({
    id: 'hashimoto',
    name: '橋本さん',
    cost: 3,
    atk: 4,
    hp: 2,
    leaderHp: 22,
    keywords: [{ id: 'first' }],
    text: '一撃は重いが、受けは弱い。',
  }),
  character({
    id: 'yamashita',
    name: '山下さん',
    cost: 2,
    atk: 1,
    hp: 1,
    leaderHp: 23,
    effects: [{ name: '小言', text: '登場したとき、相手リーダーに1ダメージ。', trigger: 'on_play', op: 'damage_enemy_leader', value: 1 }],
  }),
  character({
    id: 'ishikawa',
    name: '石川さん',
    cost: 4,
    atk: 4,
    hp: 3,
    leaderHp: 26,
    keywords: [{ id: 'pierce' }],
    effects: [{ name: '置き土産', text: '退場したとき、相手リーダーに2ダメージ。', trigger: 'death', op: 'damage_enemy_leader', value: 2 }],
  }),
  character({
    id: 'maeda',
    name: '前田さん',
    cost: 7,
    atk: 5,
    hp: 8,
    leaderHp: 29,
    rarity: 'uncommon',
    keywords: [{ id: 'regen', n: 1 }],
    effects: [{ name: '見回り', text: '自分のターン終了時、自分のリーダーを2回復する。', trigger: 'end_turn', op: 'heal_leader', value: 2 }],
  }),
  character({
    id: 'fujita',
    name: '藤田さん',
    cost: 5,
    atk: 5,
    hp: 3,
    leaderHp: 22,
    keywords: [{ id: 'rush' }, { id: 'pierce' }],
    text: '突破力はあるが、長くは持たない。',
  }),
  character({
    id: 'goto',
    name: '後藤さん',
    cost: 3,
    atk: 1,
    hp: 5,
    leaderHp: 27,
    effects: [{ name: '手当', text: '登場したとき、自分のリーダーを3回復する。', trigger: 'on_play', op: 'heal_leader', value: 3 }],
  }),
  character({
    id: 'okada',
    name: '岡田さん',
    cost: 6,
    atk: 5,
    hp: 4,
    leaderHp: 23,
    rarity: 'uncommon',
    keywords: [{ id: 'rush' }],
    effects: [{ name: '小言', text: '登場したとき、相手リーダーに1ダメージ。', trigger: 'on_play', op: 'damage_enemy_leader', value: 1 }],
  }),

  speech({
    id: 'aisatsu',
    name: 'おはようございます',
    cost: 1,
    effects: [{ name: 'あいさつ', text: '相手リーダーに1ダメージ。', op: 'damage_enemy_leader', value: 1 }],
  }),
  speech({
    id: 'sumimasen',
    name: 'すみません',
    cost: 2,
    effects: [{ name: '謝罪', text: '自分のリーダーを4回復する。', op: 'heal_leader', value: 4 }],
  }),
  speech({
    id: 'onegai',
    name: 'お願いします',
    cost: 3,
    effects: [{ name: '依頼', text: 'カードを2枚引く。', op: 'draw', value: 2 }],
  }),
  speech({
    id: 'otsukare',
    name: 'お疲れ様です',
    cost: 2,
    needsTarget: 'ally_unit',
    effects: [{
      name: 'ねぎらい',
      text: '味方の人物1体の攻撃力を永続で+1、体力を永続で+2する。',
      op: 'buff_target',
      atk: 1,
      hp: 2,
      duration: 'permanent',
    }],
  }),
  speech({
    id: 'isoide',
    name: '急いで',
    cost: 1,
    needsTarget: 'ally_unit',
    effects: [{
      name: '急かし',
      text: '味方の人物1体の攻撃力をこのターンの間+2する。',
      op: 'buff_target',
      atk: 2,
      hp: 0,
      duration: 'turn',
    }],
  }),
  speech({
    id: 'nemawashi',
    name: '根回し',
    cost: 2,
    needsTarget: 'ally_unit',
    effects: [{
      name: '根回し',
      text: '味方の人物1体の攻撃力と体力を2ターンの間+1する。',
      op: 'buff_target',
      atk: 1,
      hp: 1,
      duration: 2,
    }],
  }),
  speech({
    id: 'shitsurei',
    name: '失礼します',
    cost: 3,
    needsTarget: 'damaged_unit',
    effects: [{ name: '退室', text: 'ダメージを受けている人物1体を破壊する。', op: 'destroy_target' }],
  }),
  speech({
    id: 'honki',
    name: '本気です',
    cost: 4,
    needsTarget: 'any_unit',
    effects: [{ name: '本気', text: '人物1体に4ダメージ。', op: 'damage_target', value: 4 }],
  }),
  speech({
    id: 'horyu',
    name: '一旦保留',
    cost: 2,
    needsTarget: 'any_unit',
    effects: [{ name: '保留', text: '人物1体を持ち主の手札に戻す。', op: 'bounce_target' }],
  }),
  speech({
    id: 'tasukaru',
    name: '助かります',
    cost: 3,
    effects: [{ name: '感謝', text: '味方の人物すべての体力を2回復する。', op: 'heal_ally_units', value: 2 }],
  }),
  speech({
    id: 'kakunin',
    name: '確認します',
    cost: 1,
    effects: [{ name: '確認', text: 'カードを1枚引く。', op: 'draw', value: 1 }],
  }),
  speech({
    id: 'ryokai',
    name: '了解です',
    cost: 1,
    effects: [{ name: '了解', text: 'このターンのコストを1回復する。使ったコストと同じだけ戻る。', op: 'gain_cost', value: 1 }],
  }),
  speech({
    id: 'ijou',
    name: '以上です',
    cost: 2,
    effects: [{ name: '一斉打ち', text: '相手の人物すべてに1ダメージ。', op: 'damage_enemy_units', value: 1 }],
  }),
  speech({
    id: 'matte',
    name: 'ちょっと待って',
    cost: 0,
    timing: 'counter',
    effects: [{ name: '制止', text: '相手の発言を無効にする。', op: 'counter_cancel' }],
  }),
  speech({
    id: 'chigau',
    name: 'それは違う',
    cost: 1,
    timing: 'counter',
    rarity: 'uncommon',
    effects: [{ name: '訂正', text: '相手の発言を無効にし、カードを1枚引く。', op: 'counter_cancel_draw' }],
  }),
  speech({
    id: 'hanron',
    name: '反論します',
    cost: 1,
    timing: 'counter',
    effects: [{ name: '反論', text: '相手の発言を無効にし、相手リーダーに2ダメージ。', op: 'counter_cancel_damage', value: 2 }],
  }),
  speech({
    id: 'honto',
    name: '本当ですか',
    cost: 1,
    timing: 'counter',
    effects: [{ name: '疑義', text: '相手の発言を無効にし、自分のリーダーを2回復する。', op: 'counter_cancel_heal', value: 2 }],
  }),
  speech({
    id: 'tanaka-call',
    name: '田中コール',
    cost: 2,
    effects: [{
      name: '呼び声',
      text: '味方の人物のうち、名前に「田」が入っている人物すべての攻撃力と体力を永続で+1する。',
      op: 'buff_named_units',
      mark: '田',
      atk: 1,
      hp: 1,
      duration: 'permanent',
    }],
  }),
  speech({
    id: 'ta-hitokoe',
    name: '田の一声',
    cost: 1,
    needsTarget: 'ally_unit',
    effects: [{
      name: '一声',
      text: '味方の人物1体を選ぶ。名前に「田」が入っていれば、攻撃力と体力をこのターンの間+2する。入っていなければ、攻撃力をこのターンの間+1する。',
      op: 'buff_if_named',
      mark: '田',
      namedAtk: 2,
      namedHp: 2,
      atk: 1,
      hp: 0,
      duration: 'turn',
    }],
  }),
  speech({
    id: 'doublecheck',
    name: 'ダブルチェック',
    cost: 3,
    rarity: 'uncommon',
    effects: [
      { name: '確認', text: 'カードを1枚引く。', op: 'draw', value: 1 },
      { name: 'あいさつ', text: '相手リーダーに1ダメージ。', op: 'damage_enemy_leader', value: 1 },
    ],
  }),
  speech({
    id: 'sashiire',
    name: '差し入れ',
    cost: 2,
    effects: [
      { name: '差し入れ', text: '自分のリーダーを2回復する。', op: 'heal_leader', value: 2 },
      { name: '分配', text: '味方の人物すべての体力を1回復する。', op: 'heal_ally_units', value: 1 },
    ],
  }),
  speech({
    id: 'tsuika-shiryo',
    name: '追加の資料',
    cost: 2,
    effects: [{
      name: '追記',
      text: '使ったあと、手札が4枚以下ならカードを2枚引く。そうでなければカードを1枚引く。',
      op: 'draw_by_hand',
      value: 4,
      drawLow: 2,
      drawHigh: 1,
    }],
  }),
  speech({
    id: 'damatte',
    name: 'ちょっと黙って',
    cost: 3,
    rarity: 'uncommon',
    needsTarget: 'enemy_unit',
    effects: [{
      name: '制止',
      text: '相手の人物1体の攻撃力を2ターンの間0にする。',
      op: 'silence_atk',
      duration: 2,
    }],
  }),
  speech({
    id: 'namae-kakunin',
    name: '名前確認',
    cost: 1,
    effects: [{
      name: '点呼',
      text: '場に、名前に「田」が入っている味方の人物が1体以上いれば、カードを1枚引く。',
      op: 'draw_if_named_ally',
      mark: '田',
      value: 1,
    }],
  }),
  speech({
    id: 'yama-yobigoe',
    name: '山の呼び声',
    cost: 2,
    effects: [{
      name: '呼び声',
      text: '味方の人物のうち、名前に「山」が入っている人物すべての攻撃力と体力を永続で+1する。',
      op: 'buff_named_units',
      mark: '山',
      atk: 1,
      hp: 1,
      duration: 'permanent',
    }],
  }),
  speech({
    id: 'ki-no-shirei',
    name: '木の指令',
    cost: 2,
    effects: [{
      name: '指令',
      text: '味方の人物のうち、名前に「木」が入っている人物すべての攻撃力を永続で+1する。',
      op: 'buff_named_units',
      mark: '木',
      atk: 1,
      hp: 0,
      duration: 'permanent',
    }],
  }),
  speech({
    id: 'fuji-no-wa',
    name: '藤の輪',
    cost: 2,
    effects: [{
      name: '結束',
      text: '味方の人物のうち、名前に「藤」が入っている人物すべての体力を永続で+2する。',
      op: 'buff_named_units',
      mark: '藤',
      atk: 0,
      hp: 2,
      duration: 'permanent',
    }],
  }),
  speech({
    id: 'yama-kuzushi',
    name: '山崩し',
    cost: 2,
    effects: [{
      name: '崩し',
      text: '相手の人物のうち、名前に「山」が入っている人物すべての攻撃力を2ターンの間-1する。',
      op: 'debuff_named_enemy_units',
      mark: '山',
      atk: 1,
      duration: 2,
    }],
  }),
  speech({
    id: 'ki-kezuri',
    name: '木削り',
    cost: 2,
    effects: [{
      name: '削り',
      text: '相手の人物のうち、名前に「木」が入っている人物すべての攻撃力を2ターンの間-1する。',
      op: 'debuff_named_enemy_units',
      mark: '木',
      atk: 1,
      duration: 2,
    }],
  }),
  speech({
    id: 'fuji-hodoki',
    name: '藤ほどき',
    cost: 2,
    effects: [{
      name: 'ほどき',
      text: '相手の人物のうち、名前に「藤」が入っている人物すべての体力を2ターンの間-1する。',
      op: 'debuff_named_enemy_units',
      mark: '藤',
      hp: 1,
      duration: 2,
    }],
  }),
  speech({
    id: 'mamori-gatame',
    name: '守り固め',
    cost: 2,
    effects: [{
      name: '固め',
      text: '味方の人物のうち、ブロックを持つ人物すべての体力を永続で+1する。',
      op: 'buff_keyword_units',
      keyword: 'block',
      hp: 1,
      duration: 'permanent',
    }],
  }),
  speech({
    id: 'sokko-kuzushi',
    name: '速攻崩し',
    cost: 2,
    effects: [{
      name: '崩し',
      text: '相手の人物のうち、速攻を持つ人物すべての攻撃力を、相手の次のターンの間-2する。',
      op: 'debuff_keyword_enemy_units',
      keyword: 'rush',
      atk: 2,
      duration: 2,
    }],
  }),
  speech({
    id: 'kiitenai',
    name: 'それは聞いてない',
    cost: 1,
    timing: 'counter',
    rarity: 'uncommon',
    effects: [{
      name: '聞き逃し',
      text: '相手の発言を無効にする。使ったあと手札が5枚以下なら、カードを1枚引く。',
      op: 'counter_cancel_draw_if_hand',
      value: 5,
    }],
  }),

  equipment({
    id: 'meishi',
    name: '名刺',
    cost: 1,
    atk: 1,
    effects: [{ name: '肩書き', text: '装備している間、装備者が初めて相手リーダーを攻撃したとき、カードを1枚引く。', trigger: 'after_attack', op: 'draw_on_first_leader_attack', value: 1 }],
  }),
  equipment({
    id: 'shainsho',
    name: '社員証',
    cost: 1,
    hp: 2,
    blockHp: 1,
    effects: [],
  }),
  equipment({
    id: 'suit',
    name: 'スーツ',
    cost: 2,
    atk: 1,
    hp: 1,
    effects: [{ name: '正装', text: '装備している間、自分のターン開始時、装備者の体力を1回復する。', trigger: 'start_turn', op: 'heal_self', value: 1 }],
  }),
  equipment({
    id: 'kasa',
    name: '傘',
    cost: 2,
    keywords: [{ id: 'first_block' }],
    blockAtk: 1,
    effects: [{ name: '防御', text: '装備している間、装備者が受ける最初のダメージを無効にする。無効にしたとき、自分のターンが終わるまで装備者の攻撃力を+1する。' }],
  }),
  equipment({
    id: 'techo',
    name: '手帳',
    cost: 3,
    atk: 1,
    effects: [{ name: '段取り', text: '装備している間、自分のターン開始時、手札が4枚以下ならカードを1枚引く。', trigger: 'start_turn', op: 'draw_if_hand_at_most', value: 4 }],
  }),
  equipment({
    id: 'necktie',
    name: 'ネクタイ',
    cost: 2,
    atk: 1,
    leaderAtk: 2,
    effects: [],
  }),
  equipment({
    id: 'helmet',
    name: 'ヘルメット',
    cost: 2,
    hp: 2,
    surviveOnce: true,
    effects: [{ name: '保護', text: '装備している間、装備者が退場するダメージを受けたとき、1度だけ体力1で残る。' }],
  }),
  equipment({
    id: 'watch',
    name: '腕時計',
    cost: 3,
    keywords: [{ id: 'rush' }],
    effects: [{ name: '時間厳守', text: '装備している間、装備した人物は出したターンでも攻撃できる。リーダーに装備したときは、自分のターン終了時にコストを1回復する。', trigger: 'end_turn', op: 'gain_cost_if_leader', value: 1 }],
  }),
  equipment({
    id: 'bag',
    name: 'かばん',
    cost: 1,
    hp: 1,
    effects: [{ name: '携行', text: '装備している間、装備者が退場したとき、このかばんを手札に戻す。1試合に1度。', trigger: 'death', op: 'return_equip', value: 1 }],
  }),
  equipment({
    id: 'glasses',
    name: '眼鏡',
    cost: 2,
    atk: 1,
    ignoreStealth: true,
    effects: [{ name: '着眼', text: '装備している間、装備者の攻撃は潜伏を無視する。' }],
  }),
  equipment({
    id: 'hanko',
    name: '田中印の判子',
    cost: 2,
    namedMark: '田',
    namedAtk: 2,
    otherAtk: 1,
    drawIfUnnamed: true,
    effects: [{ name: '押印', text: '装備者の名前に「田」が入っていなければ、装備したときカードを1枚引く。' }],
  }),
  equipment({
    id: 'nafuda',
    name: '名札',
    cost: 1,
    namedMark: '田',
    namedHp: 2,
    otherHp: 1,
    effects: [],
  }),
  equipment({
    id: 'anzengutsu',
    name: '安全靴',
    cost: 3,
    keywords: [{ id: 'sturdy' }],
    effects: [{ name: '足元', text: '装備している間、装備者は堅牢を持つ。受けるダメージが1減る。' }],
  }),
  equipment({
    id: 'megaphone',
    name: 'メガホン',
    cost: 3,
    rarity: 'uncommon',
    keywords: [{ id: 'intimidate' }],
    effects: [{ name: '拡声', text: '装備している間、装備者は威圧を持つ。相手の人物の攻撃力を1下げる。' }],
  }),
  equipment({
    id: 'hikitsugi-memo',
    name: '引き継ぎメモ',
    cost: 2,
    hp: 1,
    effects: [{ name: '引き継ぎ', text: '装備している間、装備者が退場したとき、カードを1枚引く。', trigger: 'death', op: 'draw', value: 1 }],
  }),
  equipment({
    id: 'tozan-gutsu',
    name: '登山靴',
    cost: 2,
    namedMark: '山',
    namedHp: 2,
    otherHp: 1,
    effects: [],
  }),
  equipment({
    id: 'bokuto',
    name: '木刀',
    cost: 2,
    namedMark: '木',
    namedAtk: 2,
    otherAtk: 1,
    effects: [],
  }),
  equipment({
    id: 'fuji-wansho',
    name: '藤の腕章',
    cost: 2,
    namedMark: '藤',
    namedAtk: 1,
    namedHp: 1,
    otherHp: 1,
    effects: [],
  }),
  equipment({
    id: 'tate-tome',
    name: '盾の留め具',
    cost: 2,
    keywordMark: 'block',
    keywordHp: 3,
    grantSturdyIfKeyword: 'block',
    missHp: 1,
    effects: [],
  }),
  equipment({
    id: 'kujo-bako',
    name: '苦情箱',
    cost: 3,
    rarity: 'rare',
    effects: [{ name: '投書', text: '装備している間、装備者が攻撃されたとき、攻撃してきた相手に1ダメージ。', trigger: 'attacked', op: 'retaliate', value: 1 }],
  }),

  field({
    id: 'kaigi',
    name: '会議室',
    cost: 2,
    unitHp: 1,
    effects: [{ name: '着席', text: 'このフィールドがある間、すべての人物の体力を+1する。' }],
  }),
  field({
    id: 'kyukei',
    name: '休憩室',
    cost: 2,
    effects: [{ name: '一息', text: 'ターン終了時、ターンプレイヤーのリーダーを1回復する。', trigger: 'end_turn', op: 'heal_active_leader', value: 1 }],
  }),
  field({
    id: 'hanbo',
    name: '繁忙期',
    cost: 3,
    unitAtk: 1,
    effects: [{ name: '繁忙', text: 'このフィールドがある間、すべての人物の攻撃力を+1する。' }],
  }),
  field({
    id: 'ame',
    name: '雨の日',
    cost: 2,
    unitAtk: -1,
    effects: [{ name: '足元', text: 'このフィールドがある間、すべての人物の攻撃力を-1する（最低0）。' }],
  }),
  field({
    id: 'chorei',
    name: '朝礼',
    cost: 3,
    effects: [{ name: '点呼', text: 'ターン開始時、ターンプレイヤーのリーダーを1回復する。', trigger: 'start_turn', op: 'heal_active_leader', value: 1 }],
  }),
  field({
    id: 'shugyo',
    name: '終業時間',
    cost: 3,
    rarity: 'rare',
    effects: [{ name: '退勤', text: 'ターン終了時、自分と相手のすべての人物に1ダメージ。', trigger: 'end_turn', op: 'damage_all_units', value: 1 }],
  }),
  field({
    id: 'taue',
    name: '田植え',
    cost: 3,
    namedMark: '田',
    namedUnitAtk: 1,
    namedUnitHp: 1,
    effects: [{ name: '苗', text: 'このフィールドがある間、名前に「田」が入っている人物の攻撃力と体力を+1する。' }],
  }),
  field({
    id: 'godo-kaigi',
    name: '合同会議',
    cost: 4,
    unitAtk: 1,
    unitHp: 1,
    effects: [{ name: '同席', text: 'このフィールドがある間、すべての人物の攻撃力と体力を+1する。' }],
  }),
  field({
    id: 'shime-gorei',
    name: '締めの号令',
    cost: 3,
    rarity: 'rare',
    effects: [{
      name: '号令締め',
      text: 'ターン終了時、攻撃した人数に応じて相手リーダーに1ダメージ。最大2回。',
      trigger: 'end_turn',
      op: 'damage_foe_leader_per_attack',
      value: 1,
      max: 2,
    }],
  }),
  field({
    id: 'yamamichi',
    name: '山道',
    cost: 3,
    namedMark: '山',
    namedUnitAtk: 1,
    namedUnitHp: 1,
    effects: [{ name: '登坂', text: 'このフィールドがある間、名前に「山」が入っている人物の攻撃力と体力を+1する。' }],
  }),
  field({
    id: 'zoki-bayashi',
    name: '雑木林',
    cost: 2,
    namedMark: '木',
    namedUnitAtk: 1,
    effects: [{ name: '木陰', text: 'このフィールドがある間、名前に「木」が入っている人物の攻撃力を+1する。' }],
  }),
  field({
    id: 'fuji-dana',
    name: '藤棚',
    cost: 2,
    namedMark: '藤',
    namedUnitHp: 1,
    effects: [{ name: '日陰', text: 'このフィールドがある間、名前に「藤」が入っている人物の体力を+1する。' }],
  }),
  field({
    id: 'nukarumi',
    name: 'ぬかるみ',
    cost: 2,
    keywordMark: 'rush',
    keywordUnitAtk: -1,
    effects: [{ name: '足取り', text: 'このフィールドがある間、速攻を持つ人物の攻撃力を-1する（最低0）。' }],
  }),
  field({
    id: 'boheki-kunren',
    name: '防壁訓練',
    cost: 2,
    keywordMark: 'block',
    keywordUnitHp: 1,
    effects: [{ name: '訓練', text: 'このフィールドがある間、ブロックを持つ人物の体力を+1する。' }],
  }),
  field({
    id: 'kyuto',
    name: '給湯室',
    cost: 2,
    effects: [{
      name: '一杯',
      text: 'ターン開始時、ターンプレイヤーのリーダーを1回復する。場に名前に「田」が入っているターンプレイヤーの人物がいれば、さらに1回復する。',
      trigger: 'start_turn',
      op: 'heal_active_leader_named',
      mark: '田',
      value: 1,
      bonus: 1,
    }],
  }),

  character({
    id: 'helper',
    name: '助っ人さん',
    cost: 0,
    atk: 1,
    hp: 1,
    token: true,
    pack: 'token',
    text: '呼び出されて場に出る助っ人。',
  }),
  character({
    id: 'helper-guard',
    name: '守りの助っ人さん',
    cost: 0,
    atk: 0,
    hp: 3,
    token: true,
    pack: 'token',
    keywords: [{ id: 'block' }],
    text: '守りに入る助っ人。',
  }),
  character({
    id: 'helper-rush',
    name: '急ぎの助っ人さん',
    cost: 0,
    atk: 2,
    hp: 1,
    token: true,
    pack: 'token',
    keywords: [{ id: 'rush' }],
    text: '急いで駆けつける助っ人。',
  }),

  character({
    id: 'nishimura',
    name: '西村さん',
    cost: 2,
    atk: 1,
    hp: 2,
    leaderHp: 28,
    pack: 'series1',
    effects: [{ name: '呼び出し', text: '登場したとき、助っ人さんを1体召喚する。', trigger: 'on_play', op: 'summon', tokenId: 'helper', value: 1 }],
  }),
  character({
    id: 'fukuda',
    name: '福田さん',
    cost: 2,
    atk: 2,
    hp: 1,
    leaderHp: 28,
    pack: 'series1',
    effects: [{ name: '連絡', text: '登場したとき、味方の助っ人がいればカードを1枚引く。', trigger: 'on_play', op: 'draw_if_helper', value: 1 }],
  }),
  character({
    id: 'ota',
    name: '太田さん',
    cost: 2,
    atk: 1,
    hp: 2,
    leaderHp: 30,
    pack: 'series1',
    keywords: [{ id: 'stealth' }],
    effects: [{ name: '呼び出し', text: '登場したとき、助っ人さんを1体召喚する。', trigger: 'on_play', op: 'summon', tokenId: 'helper', value: 1 }],
  }),
  character({
    id: 'miura',
    name: '三浦さん',
    cost: 2,
    atk: 1,
    hp: 3,
    leaderHp: 29,
    pack: 'series1',
    effects: [{ name: '点呼', text: '自分のターン終了時、味方の助っ人が2体以上いれば自分のリーダーを1回復する。', trigger: 'end_turn', op: 'heal_leader_if_helpers', need: 2, value: 1 }],
  }),
  character({
    id: 'okamoto',
    name: '岡本さん',
    cost: 3,
    atk: 1,
    hp: 4,
    leaderHp: 27,
    pack: 'series1',
    keywords: [{ id: 'block' }],
    effects: [{ name: '守り呼び', text: '登場したとき、守りの助っ人さんを1体召喚する。', trigger: 'on_play', op: 'summon', tokenId: 'helper-guard', value: 1 }],
  }),
  character({
    id: 'nakajima',
    name: '中島さん',
    cost: 3,
    atk: 3,
    hp: 2,
    leaderHp: 28,
    pack: 'series1',
    effects: [{ name: '急ぎ呼び', text: '登場したとき、急ぎの助っ人さんを1体召喚する。', trigger: 'on_play', op: 'summon', tokenId: 'helper-rush', value: 1 }],
  }),
  character({
    id: 'harada',
    name: '原田さん',
    cost: 3,
    atk: 2,
    hp: 3,
    leaderHp: 29,
    pack: 'series1',
    needsTarget: 'enemy_unit',
    effects: [{ name: '検分', text: '登場したとき、味方の助っ人が2体以上なら、相手の人物1体に2ダメージ。', trigger: 'on_play', op: 'damage_target_if_helpers', need: 2, value: 2 }],
  }),
  character({
    id: 'takeuchi',
    name: '竹内さん',
    cost: 3,
    atk: 1,
    hp: 5,
    leaderHp: 27,
    pack: 'series1',
    effects: [{ name: '整列', text: 'この人物が場にいる間、味方の助っ人の体力を+1する。', trigger: 'aura', op: 'aura_helper_hp', value: 1 }],
  }),
  character({
    id: 'kaneko',
    name: '金子さん',
    cost: 3,
    atk: 2,
    hp: 3,
    leaderHp: 28,
    pack: 'series1',
    effects: [{ name: '手配', text: '登場したとき、味方の助っ人1体につきカードを1枚引く。最大2枚。', trigger: 'on_play', op: 'draw_per_helper', value: 1, max: 2 }],
  }),
  character({
    id: 'wada',
    name: '和田さん',
    cost: 4,
    atk: 2,
    hp: 4,
    leaderHp: 28,
    pack: 'series1',
    rarity: 'uncommon',
    effects: [{ name: '号令', text: 'この人物が場にいる間、味方の助っ人の攻撃力を+1する。', trigger: 'aura', op: 'aura_helper_atk', value: 1 }],
  }),
  character({
    id: 'ishii',
    name: '石井さん',
    cost: 4,
    atk: 2,
    hp: 5,
    leaderHp: 27,
    pack: 'series1',
    rarity: 'uncommon',
    effects: [{ name: '補充', text: '味方の助っ人が退場したとき、1ターンに1度、助っ人さんを1体召喚する。', trigger: 'helper_death', op: 'summon', tokenId: 'helper', value: 1 }],
  }),
  character({
    id: 'sakai',
    name: '酒井さん',
    cost: 4,
    atk: 3,
    hp: 4,
    leaderHp: 28,
    pack: 'series1',
    rarity: 'uncommon',
    needsTarget: 'ally_helper',
    effects: [{ name: '交代', text: '登場したとき、味方の助っ人がいれば助っ人1体を退場させ、相手リーダーに3ダメージ。', trigger: 'on_play', op: 'sacrifice_helper_damage', value: 3 }],
  }),
  character({
    id: 'kudo',
    name: '工藤さん',
    cost: 4,
    atk: 2,
    hp: 4,
    leaderHp: 27,
    pack: 'series1',
    effects: [{ name: '手当', text: '自分のターン終了時、味方の助っ人すべての体力を1回復する。', trigger: 'end_turn', op: 'heal_helpers', value: 1 }],
  }),
  character({
    id: 'miyazaki',
    name: '宮崎さん',
    cost: 4,
    atk: 2,
    hp: 6,
    leaderHp: 27,
    pack: 'series1',
    keywords: [{ id: 'block' }],
    effects: [{ name: '門番', text: '登場したとき、味方の助っ人がいれば自分のリーダーを2回復する。', trigger: 'on_play', op: 'heal_leader_if_helper', value: 2 }],
  }),
  character({
    id: 'hasegawa',
    name: '長谷川さん',
    cost: 5,
    atk: 3,
    hp: 5,
    leaderHp: 26,
    pack: 'series1',
    rarity: 'uncommon',
    effects: [{ name: '旗振り', text: 'この人物が場にいる間、味方の助っ人が3体以上なら、味方の人物すべての攻撃力を+1する。', trigger: 'aura', op: 'aura_ally_atk_if_helpers', need: 3, value: 1 }],
  }),
  character({
    id: 'sakamoto',
    name: '坂本さん',
    cost: 6,
    atk: 4,
    hp: 6,
    leaderHp: 26,
    pack: 'series1',
    rarity: 'rare',
    effects: [{ name: '総出', text: '登場したとき、助っ人さんを2体召喚する。', trigger: 'on_play', op: 'summon', tokenId: 'helper', value: 2 }],
  }),

  speech({
    id: 'ninzu-kakunin',
    name: '人数を確認します',
    cost: 1,
    pack: 'series1',
    effects: [{ name: '人数確認', text: '味方の助っ人が1体以上いれば、カードを1枚引く。', op: 'draw_if_helper', value: 1 }],
  }),
  speech({
    id: 'kotai-kudasai',
    name: '交代してください',
    cost: 1,
    pack: 'series1',
    needsTarget: 'ally_helper',
    effects: [{ name: '交代', text: '味方の助っ人1体を退場させる。カードを1枚引く。', op: 'dismiss_helper_draw', value: 1 }],
  }),
  speech({
    id: 'tetsudatte',
    name: '手伝ってください',
    cost: 2,
    pack: 'series1',
    effects: [{ name: '手伝い', text: '助っ人さんを1体召喚する。', op: 'summon', tokenId: 'helper', value: 1 }],
  }),
  speech({
    id: 'mamori-yonde',
    name: '守りの人を呼んで',
    cost: 2,
    pack: 'series1',
    effects: [{ name: '守り呼び', text: '守りの助っ人さんを1体召喚する。', op: 'summon', tokenId: 'helper-guard', value: 1 }],
  }),
  speech({
    id: 'mae-ni-dete',
    name: '前に出てください',
    cost: 2,
    pack: 'series1',
    effects: [{ name: '前進', text: '味方の助っ人すべての攻撃力を、このターンの間+1する。', op: 'buff_helpers', atk: 1, hp: 0, duration: 'turn' }],
  }),
  speech({
    id: 'narande',
    name: '並んでください',
    cost: 2,
    pack: 'series1',
    effects: [{ name: '整列', text: '味方の助っ人すべての体力を、2ターンの間+2する。', op: 'buff_helpers', atk: 0, hp: 2, duration: 2 }],
  }),
  speech({
    id: 'isogi-kawatte',
    name: '急ぎの人と代わって',
    cost: 2,
    pack: 'series1',
    rarity: 'uncommon',
    needsTarget: 'ally_helper',
    effects: [{ name: '入れ替え', text: '味方の助っ人1体を退場させ、急ぎの助っ人さんを1体召喚する。', op: 'replace_helper', tokenId: 'helper-rush' }],
  }),
  speech({
    id: 'isoide-kite',
    name: '急いで来てください',
    cost: 3,
    pack: 'series1',
    effects: [{ name: '急ぎ呼び', text: '急ぎの助っ人さんを1体召喚する。', op: 'summon', tokenId: 'helper-rush', value: 1 }],
  }),
  speech({
    id: 'ouen-mawasu',
    name: '応援を回します',
    cost: 3,
    pack: 'series1',
    rarity: 'uncommon',
    effects: [{ name: '応援', text: '助っ人さんを1体召喚する。召喚する前から味方の助っ人がいれば、カードを1枚引く。', op: 'summon_draw_if_helper', tokenId: 'helper', value: 1 }],
  }),
  speech({
    id: 'gorei-kakemasu',
    name: '号令をかけます',
    cost: 3,
    pack: 'series1',
    rarity: 'uncommon',
    effects: [{ name: '号令', text: '味方の助っ人すべての攻撃力と体力を永続で+1する。助っ人が3体以上なら、さらに攻撃力を永続で+1する。', op: 'buff_helpers_rally', atk: 1, hp: 1, extraAtk: 1, need: 3 }],
  }),
  speech({
    id: 'soude',
    name: '総出でいきます',
    cost: 4,
    pack: 'series1',
    rarity: 'uncommon',
    effects: [{ name: '総出', text: '助っ人さんを2体召喚する。', op: 'summon', tokenId: 'helper', value: 2 }],
  }),
  speech({
    id: 'hitode-osu',
    name: '人手で押します',
    cost: 4,
    pack: 'series1',
    rarity: 'rare',
    effects: [{ name: '人海', text: '相手リーダーに、味方の助っ人の数だけダメージ。最大3。', op: 'damage_leader_per_helper', value: 1, max: 3 }],
  }),
  speech({
    id: 'tehai-matte',
    name: 'その手配は待って',
    cost: 1,
    pack: 'series1',
    timing: 'counter',
    rarity: 'uncommon',
    effects: [{ name: '待った', text: '相手の発言を無効にする。味方の助っ人が2体以上なら、カードを1枚引く。', op: 'counter_cancel_draw_if_helpers', need: 2 }],
  }),
  speech({
    id: 'kochira-yobu',
    name: 'こちらも呼びます',
    cost: 1,
    pack: 'series1',
    timing: 'counter',
    rarity: 'rare',
    effects: [{ name: '呼び返し', text: '相手の発言を無効にする。助っ人さんを1体召喚する。', op: 'counter_cancel_summon', tokenId: 'helper', value: 1 }],
  }),

  equipment({
    id: 'rinji-wansho',
    name: '臨時の腕章',
    cost: 1,
    pack: 'series1',
    hp: 1,
    namedMark: '助っ人',
    namedAtk: 1,
    effects: [],
  }),
  equipment({
    id: 'yobidashi-bell',
    name: '呼び出しベル',
    cost: 2,
    pack: 'series1',
    rarity: 'uncommon',
    effects: [{ name: '呼び出し', text: '装備している間、装備者が攻撃したとき、1ターンに1度、助っ人さんを1体召喚する。', trigger: 'after_attack', op: 'summon', tokenId: 'helper', value: 1 }],
  }),
  equipment({
    id: 'yobi-isu',
    name: '予備の椅子',
    cost: 2,
    pack: 'series1',
    hp: 2,
    grantBlockIfHelper: true,
    effects: [{ name: '腰掛け', text: '装備している間、装備者が助っ人なら、ブロックを得る。' }],
  }),
  equipment({
    id: 'naisen',
    name: '内線電話',
    cost: 2,
    pack: 'series1',
    hp: 1,
    effects: [{ name: '内線', text: '装備している間、装備者が退場したとき、助っ人さんを1体召喚する。', trigger: 'death', op: 'summon', tokenId: 'helper', value: 1 }],
  }),
  equipment({
    id: 'shukkinbo',
    name: '出勤簿',
    cost: 2,
    pack: 'series1',
    helperAtk: 1,
    helperAtkMax: 2,
    effects: [],
  }),
  equipment({
    id: 'yudobo',
    name: '誘導棒',
    cost: 3,
    pack: 'series1',
    rarity: 'uncommon',
    effects: [{ name: '号令', text: '装備している間、味方の助っ人の攻撃力を+1する。', trigger: 'aura', op: 'aura_helper_atk', value: 1 }],
  }),
  equipment({
    id: 'hoju-danboru',
    name: '補充の段ボール',
    cost: 3,
    pack: 'series1',
    rarity: 'uncommon',
    effects: [{ name: '補充', text: '装備している間、自分のターン終了時、味方の助っ人が2体未満なら助っ人さんを1体召喚する。', trigger: 'end_turn', op: 'summon_if_helpers_below', need: 2, tokenId: 'helper', value: 1 }],
  }),
  equipment({
    id: 'hancho-boshi',
    name: '班長の帽子',
    cost: 2,
    pack: 'series1',
    rarity: 'rare',
    atk: 1,
    hp: 1,
    effects: [{ name: '班長', text: '装備している間、装備者が攻撃して人物を退場させたとき、助っ人さんを1体召喚する。', trigger: 'kill_unit', op: 'summon', tokenId: 'helper', value: 1 }],
  }),

  field({
    id: 'uketsuke',
    name: '受付',
    cost: 2,
    pack: 'series1',
    rarity: 'uncommon',
    effects: [{ name: '取次', text: 'このフィールドがある間、自分のターンに発言を使ったとき、1ターンに1度、助っ人さんを1体召喚する。', trigger: 'speech', op: 'summon', tokenId: 'helper', value: 1 }],
  }),
  field({
    id: 'taiki-retsu',
    name: '待機列',
    cost: 2,
    pack: 'series1',
    rarity: 'common',
    effects: [{ name: '待機', text: 'このフィールドがある間、味方の助っ人が2体以上なら、味方の人物の体力を+1する。', trigger: 'aura', op: 'ally_hp_if_helpers', need: 2, value: 1 }],
  }),
  field({
    id: 'sagyoba',
    name: '作業場',
    cost: 3,
    pack: 'series1',
    rarity: 'common',
    namedMark: '助っ人',
    namedUnitAtk: 1,
    namedUnitHp: 1,
    namedAllyOnly: true,
    effects: [{ name: '作業', text: 'このフィールドがある間、味方の助っ人の攻撃力と体力を+1する。' }],
  }),
  field({
    id: 'hikaeshitsu',
    name: '控室',
    cost: 3,
    pack: 'series1',
    rarity: 'uncommon',
    effects: [{ name: '控え', text: 'このフィールドがある間、自分のターン開始時、味方の助っ人が3体未満なら助っ人さんを1体召喚する。', trigger: 'start_turn', op: 'summon_if_helpers_below', need: 3, tokenId: 'helper', value: 1 }],
  }),
  field({
    id: 'tsuyoguchi',
    name: '通用口',
    cost: 3,
    pack: 'series1',
    rarity: 'uncommon',
    effects: [{ name: '通用', text: 'このフィールドがある間、助っ人が2体以上いる側のリーダーが受けるダメージを1減らす。', trigger: 'passive', op: 'leader_guard_if_helpers', need: 2, value: 1 }],
  }),
  field({
    id: 'asa-tenko',
    name: '朝の点呼',
    cost: 3,
    pack: 'series1',
    rarity: 'rare',
    effects: [{ name: '点呼', text: 'このフィールドがある間、ターン終了時、ターンプレイヤーの助っ人が3体以上なら、相手リーダーに1ダメージ。', trigger: 'end_turn', op: 'damage_leader_if_helpers', need: 3, value: 1 }],
  }),
  ...SERIES2_CARDS,
  ...SERIES25_CARDS,
  ...SERIES3_CARDS,
  ...SERIES35_CARDS,
  ...SERIES4_CARDS,
];

const LEADER_KITS = {
  tanaka: { leaderAtk: 2, leaderEffects: [{ name: 'まとめ', text: '自分のターン開始時、味方の人物が1体以上いればカードを1枚引く。', trigger: 'start_turn', op: 'draw_if_ally', value: 1 }] },
  sato: { leaderAtk: 2, leaderEffects: [{ name: '受け身', text: '自分のリーダーが受けるダメージを1減らす。', trigger: 'passive', op: 'leader_guard', value: 1 }] },
  suzuki: { leaderAtk: 2, leaderEffects: [{ name: '早出', text: '自分のターン開始時、コストを1回復する。', trigger: 'start_turn', op: 'gain_cost', value: 1 }] },
  takahashi: { leaderAtk: 3, leaderEffects: [{ name: '采配', text: '自分のターン終了時、このターンに人物を2体以上出していればカードを1枚引く。', trigger: 'end_turn', op: 'draw_if_played', value: 2 }] },
  ito: { leaderAtk: 2, leaderEffects: [{ name: '案内', text: '自分のターン開始時、味方のブロックを持つ人物がいれば、そのうち体力が一番低い人物1体を2回復する。', trigger: 'start_turn', op: 'heal_lowest_block', value: 2 }] },
  watanabe: { leaderAtk: 3, leaderEffects: [{ name: '押し上げ', text: '自分のリーダーが人物を攻撃して退場させたとき、相手リーダーに1ダメージ。', trigger: 'after_attack', op: 'damage_if_kill_unit', value: 1 }] },
  yamamoto: { leaderAtk: 2, leaderEffects: [{ name: '聞き取り', text: '相手が発言を使ったとき、1ターンに1度、カードを1枚引く。', trigger: 'foe_speech', op: 'draw', value: 1, limit: 1 }] },
  nakamura: { leaderAtk: 3, leaderEffects: [{ name: 'まとめ役', text: 'リーダーである間、味方の人物の体力を+1する。', trigger: 'aura', op: 'aura_ally_hp', value: 1 }] },
  kobayashi: { leaderAtk: 2, leaderEffects: [{ name: '影打ち', text: '自分のリーダーが攻撃したとき、このターンにまだ味方の人物が攻撃していなければ、追加で1ダメージ。', trigger: 'after_attack', op: 'bonus_if_no_ally_attacked', value: 1 }] },
  kato: { leaderAtk: 2, leaderEffects: [{ name: '門番', text: 'リーダーである間、味方のブロックを持つ人物は堅牢を持つ。', trigger: 'aura', op: 'aura_block_sturdy' }] },
  yoshida: { leaderAtk: 3, leaderEffects: [{ name: '根回し', text: '自分のターン開始時、カードを1枚引く代わりに山札の上から3枚を見る。1枚を手札に加え、残りを好きな順で山札の下に戻す。', trigger: 'start_turn', op: 'look_top', value: 3 }] },
  yamada: { leaderAtk: 2, leaderEffects: [{ name: '先走り', text: '自分のターン開始時、味方の人物がいなければ、自分のリーダーの攻撃力をこのターンの間+2する。', trigger: 'start_turn', op: 'leader_atk_if_alone', value: 2 }] },
  sasaki: { leaderAtk: 2, leaderEffects: [{ name: '休憩', text: '自分のターン終了時、ダメージを受けている味方の人物すべての体力を1回復する。', trigger: 'end_turn', op: 'heal_damaged_allies', value: 1 }] },
  yamaguchi: { leaderAtk: 3, leaderEffects: [{ name: '食い下がり', text: '自分のリーダーの体力が15以下の間、自分のリーダーの攻撃力を+1する。', trigger: 'passive', op: 'leader_atk_if_hp_at_most', need: 15, value: 1 }] },
  matsumoto: { leaderAtk: 3, leaderEffects: [{ name: '釘差し', text: '自分のリーダーが相手の人物を攻撃したとき、その人物の攻撃力を、相手の次のターンの間1下げる。', trigger: 'after_attack', op: 'debuff_attacked_atk', value: 1 }] },
  inoue: { leaderAtk: 2, leaderEffects: [{ name: '即応', text: '速攻を持つ味方の人物を出したとき、その人物の攻撃力をこのターンの間+1する。', trigger: 'ally_play', op: 'buff_played_rush_atk', value: 1 }] },
  kimura: { leaderAtk: 2, leaderEffects: [{ name: '引き継ぎ', text: '味方の人物が退場したとき、1ターンに2度まで、カードを1枚引く。', trigger: 'ally_death', op: 'draw', value: 1, limit: 2 }] },
  hayashi: { leaderAtk: 2, leaderEffects: [{ name: '声かけ', text: '人物を出したとき、すでに場にいる味方の人物1体の攻撃力をこのターンの間+1する。', trigger: 'ally_play', op: 'buff_other_ally_atk', value: 1 }] },
  saito: { leaderAtk: 2, leaderEffects: [{ name: '防壁', text: 'ブロックを持つ人物を出したとき、その人物の体力を永続で+2する。', trigger: 'ally_play', op: 'buff_played_block_hp', value: 2 }] },
  shimizu: { leaderAtk: 3, leaderEffects: [{ name: '睨み', text: '自分のターン終了時、相手の人物が3体以上なら相手の人物すべてに1ダメージ。', trigger: 'end_turn', op: 'damage_enemy_units_if', value: 3 }] },
  mori: { leaderAtk: 2, leaderEffects: [{ name: '指摘', text: '相手が人物を出したとき、その人物に1ダメージ。', trigger: 'foe_play', op: 'damage_played_unit', value: 1 }] },
  abe: { leaderAtk: 3, leaderEffects: [{ name: '号令', text: 'リーダーである間、味方の人物の攻撃力を+1する。', trigger: 'aura', op: 'aura_ally_atk', value: 1 }] },
  ikeda: { leaderAtk: 2, leaderEffects: [{ name: '居残り', text: 'コスト1の人物を出したとき、その人物の体力を永続で+1する。', trigger: 'ally_play', op: 'buff_played_cost_hp', cost: 1, value: 1 }] },
  hashimoto: { leaderAtk: 2, leaderEffects: [{ name: '見切り', text: '相手の人物が攻撃したとき、1ターンに1度、その人物の攻撃力を、相手のターン終了時まで1下げる。', trigger: 'foe_unit_attack', op: 'debuff_attacker_atk', value: 1, limit: 1 }] },
  yamashita: { leaderAtk: 2, leaderEffects: [{ name: '小言', text: '相手が人物を出したとき、相手リーダーに1ダメージ。', trigger: 'foe_play', op: 'damage_enemy_leader', value: 1 }] },
  ishikawa: { leaderAtk: 1, leaderEffects: [{ name: '奮起', text: '味方の人物が退場したとき、自分のリーダーの攻撃力を+1する。この効果による攻撃力の上昇は最大5。上がった攻撃力は自分のターン終了時に戻る。', trigger: 'ally_death', op: 'buff_leader_atk_on_ally_death', value: 1, max: 5 }] },
  maeda: { leaderAtk: 2, leaderEffects: [{ name: '巡回', text: '自分のターン終了時、味方の人物の数が相手より少なければ、味方の人物すべての体力を3回復する。', trigger: 'end_turn', op: 'heal_allies_if_behind', value: 3 }] },
  fujita: { leaderAtk: 3, leaderEffects: [{ name: '駆け抜け', text: 'ターンで初めて味方の速攻を持つ人物が攻撃したあと、このターンの間、自分のリーダーの攻撃力を+2する。', trigger: 'ally_rush_attack', op: 'buff_leader_atk_after_first_rush_attack', value: 2 }] },
  goto: { leaderAtk: 2, leaderEffects: [{ name: '手当', text: '自分のターン開始時、自分のリーダーを2回復する。', trigger: 'start_turn', op: 'heal_leader', value: 2 }] },
  okada: { leaderAtk: 3, leaderEffects: [{ name: '号砲', text: '自分のターンに、味方の人物が初めて相手リーダーを攻撃したとき、追加で2ダメージ。', trigger: 'ally_face_attack', op: 'first_face_bonus', value: 2 }] },
  nishimura: { leaderAtk: 2, leaderEffects: [{ name: '呼び出し', text: '自分のターン開始時、味方の助っ人が2体以上いればカードを1枚引く。', trigger: 'start_turn', op: 'draw_if_helpers', need: 2, value: 1 }] },
  fukuda: { leaderAtk: 2, leaderEffects: [{ name: '連絡', text: '自分のターン開始時、味方の助っ人がちょうど1体なら、カードを1枚引く。', trigger: 'start_turn', op: 'draw_if_helpers_exact', need: 1, value: 1 }] },
  ota: { leaderAtk: 2, leaderEffects: [{ name: '不意', text: '味方の助っ人が攻撃したとき、1ターンに1度、その攻撃に追加で1ダメージ。', trigger: 'helper_attack', op: 'bonus_helper_attack', value: 1, limit: 1 }] },
  miura: { leaderAtk: 2, leaderEffects: [{ name: '点呼', text: '自分のターン開始時、味方の助っ人が2体以上なら、味方の助っ人1体の攻撃力をこのターンの間+2する。', trigger: 'start_turn', op: 'buff_helper_atk', need: 2, value: 2 }] },
  okamoto: { leaderAtk: 2, leaderEffects: [{ name: '守り呼び', text: '自分のターン開始時、味方にブロックを持つ人物がいなければ、守りの助っ人さんを1体召喚する。', trigger: 'start_turn', op: 'summon_if_no_block', tokenId: 'helper-guard', value: 1 }] },
  nakajima: { leaderAtk: 2, leaderEffects: [{ name: '急ぎ呼び', text: '自分のターン開始時、味方の助っ人がいなければ、急ぎの助っ人さんを1体召喚する。', trigger: 'start_turn', op: 'summon_if_no_helpers', tokenId: 'helper-rush', value: 1 }] },
  harada: { leaderAtk: 2, leaderEffects: [{ name: '指摘', text: '自分のターン終了時、相手の人物1体に3ダメージ。', trigger: 'end_turn', op: 'damage_enemy_unit', value: 3 }] },
  takeuchi: { leaderAtk: 2, leaderEffects: [{ name: '立て直し', text: '味方の助っ人が退場したとき、1ターンに1度、別の味方の助っ人1体の体力を2回復する。', trigger: 'helper_death', op: 'heal_other_helper', value: 2, limit: 1 }] },
  kaneko: { leaderAtk: 2, leaderEffects: [{ name: '手配', text: '自分のターン開始時、手札が3枚以下ならカードを1枚引く。', trigger: 'start_turn', op: 'draw_if_hand_at_most', value: 3 }] },
  wada: { leaderAtk: 2, leaderEffects: [{ name: '号令', text: 'リーダーである間、味方の助っ人は速攻を持つ。', trigger: 'aura', op: 'aura_helper_rush' }] },
  ishii: { leaderAtk: 2, leaderEffects: [{ name: '補充', text: '味方の助っ人が退場したとき、1ターンに1度、守りの助っ人さんを1体召喚する。', trigger: 'helper_death', op: 'summon', tokenId: 'helper-guard', value: 1, limit: 1 }] },
  sakai: { leaderAtk: 3, leaderEffects: [{ name: '置き土産', text: '味方の人物が退場したとき、相手リーダーに1ダメージ。', trigger: 'ally_death', op: 'damage_enemy_leader', value: 1 }] },
  kudo: { leaderAtk: 2, leaderEffects: [{ name: '回し', text: '自分のターン終了時、1ターンに1度、味方の助っ人1体を退場させてよい。そうしたなら、味方の人物1体の体力を3回復する。', trigger: 'end_turn', op: 'optional_dismiss_helper_heal', value: 3, limit: 1 }] },
  miyazaki: { leaderAtk: 2, leaderEffects: [{ name: '受け持ち', text: '相手の人物が自分のリーダーを攻撃するとき、味方の助っ人がいれば、1ターンに1度、その攻撃の対象を助っ人1体に変えてもよい。', trigger: 'leader_attacked', op: 'optional_redirect_helper', limit: 1 }] },
  hasegawa: { leaderAtk: 3, leaderEffects: [{ name: '旗振り', text: '味方の助っ人が攻撃して人物を退場させたとき、1ターンに1度、助っ人さんを1体召喚する。', trigger: 'helper_kill', op: 'summon', tokenId: 'helper', value: 1, limit: 1 }] },
  sakamoto: { leaderAtk: 3, leaderEffects: [{ name: '総出', text: '自分のターン開始時、味方の助っ人が2体以下なら助っ人さんを1体召喚する。すでに3体以上なら、カードを1枚引く。', trigger: 'start_turn', op: 'summon_or_draw_helpers', need: 2, drawNeed: 3, value: 1 }] },
};

for (const card of CARDS) {
  if (card.type !== 'character') continue;
  const kit = LEADER_KITS[card.id];
  if (!kit) continue;
  card.leaderAtk = kit.leaderAtk;
  card.leaderEffects = kit.leaderEffects;
}

const CARD_KANA = {
  tanaka: 'たなかさん',
  sato: 'さとうさん',
  suzuki: 'すずきさん',
  takahashi: 'たかはしさん',
  ito: 'いとうさん',
  watanabe: 'わたなべさん',
  yamamoto: 'やまもとさん',
  nakamura: 'なかむらさん',
  kobayashi: 'こばやしさん',
  kato: 'かとうさん',
  yoshida: 'よしださん',
  yamada: 'やまださん',
  sasaki: 'ささきさん',
  yamaguchi: 'やまぐちさん',
  matsumoto: 'まつもとさん',
  inoue: 'いのうえさん',
  kimura: 'きむらさん',
  hayashi: 'はやしさん',
  saito: 'さいとうさん',
  shimizu: 'しみずさん',
  mori: 'もりさん',
  abe: 'あべさん',
  ikeda: 'いけださん',
  hashimoto: 'はしもとさん',
  yamashita: 'やましたさん',
  ishikawa: 'いしかわさん',
  maeda: 'まえださん',
  fujita: 'ふじたさん',
  goto: 'ごとうさん',
  okada: 'おかださん',
  aisatsu: 'おはようございます',
  sumimasen: 'すみません',
  onegai: 'おねがいします',
  otsukare: 'おつかれさまです',
  isoide: 'いそいで',
  nemawashi: 'ねまわし',
  shitsurei: 'しつれいします',
  honki: 'ほんきです',
  horyu: 'いったんほりゅう',
  tasukaru: 'たすかります',
  kakunin: 'かくにんします',
  ryokai: 'りょうかいです',
  ijou: 'いじょうです',
  matte: 'ちょっとまって',
  chigau: 'それはちがう',
  hanron: 'はんろんします',
  honto: 'ほんとうですか',
  'tanaka-call': 'たなかこーる',
  'ta-hitokoe': 'たのひとこえ',
  doublecheck: 'だぶるちぇっく',
  sashiire: 'さしいれ',
  'tsuika-shiryo': 'ついかのしりょう',
  damatte: 'ちょっとだまって',
  'namae-kakunin': 'なまえかくにん',
  'yama-yobigoe': 'やまのよびごえ',
  'ki-no-shirei': 'きのしれい',
  'fuji-no-wa': 'ふじのわ',
  'yama-kuzushi': 'やまくずし',
  'ki-kezuri': 'きけずり',
  'fuji-hodoki': 'ふじほどき',
  'mamori-gatame': 'まもりがため',
  'sokko-kuzushi': 'そっこうくずし',
  kiitenai: 'それはきいてない',
  meishi: 'めいし',
  shainsho: 'しゃいんしょう',
  suit: 'すーつ',
  kasa: 'かさ',
  techo: 'てちょう',
  necktie: 'ねくたい',
  helmet: 'へるめっと',
  watch: 'うでどけい',
  bag: 'かばん',
  glasses: 'めがね',
  hanko: 'たなかじるしのはんこ',
  nafuda: 'なふだ',
  anzengutsu: 'あんぜんぐつ',
  megaphone: 'めがほん',
  'hikitsugi-memo': 'ひきつぎめも',
  'tozan-gutsu': 'とざんぐつ',
  bokuto: 'ぼくとう',
  'fuji-wansho': 'ふじのわんしょう',
  'tate-tome': 'たてのとめぐ',
  'kujo-bako': 'くじょうばこ',
  kaigi: 'かいぎしつ',
  kyukei: 'きゅうけいしつ',
  hanbo: 'はんぼうき',
  ame: 'あめのひ',
  chorei: 'ちょうれい',
  shugyo: 'しゅうぎょうじかん',
  taue: 'たうえ',
  'godo-kaigi': 'ごうどうかいぎ',
  'shime-gorei': 'しめのごうれい',
  yamamichi: 'やまみち',
  'zoki-bayashi': 'ぞうきばやし',
  'fuji-dana': 'ふじだな',
  nukarumi: 'ぬかるみ',
  'boheki-kunren': 'ぼうへきくんれん',
  kyuto: 'きゅうとうしつ',
  helper: 'すけっとさん',
  'helper-guard': 'まもりのすけっとさん',
  'helper-rush': 'いそぎのすけっとさん',
  nishimura: 'にしむらさん',
  fukuda: 'ふくださん',
  ota: 'おおたさん',
  miura: 'みうらさん',
  okamoto: 'おかもとさん',
  nakajima: 'なかじまさん',
  harada: 'はらださん',
  takeuchi: 'たけうちさん',
  kaneko: 'かねこさん',
  wada: 'わださん',
  ishii: 'いしいさん',
  sakai: 'さかいさん',
  kudo: 'くどうさん',
  miyazaki: 'みやざきさん',
  hasegawa: 'はせがわさん',
  sakamoto: 'さかもとさん',
  'ninzu-kakunin': 'にんずうをかくにんします',
  'kotai-kudasai': 'こうたいしてください',
  tetsudatte: 'てつだってください',
  'mamori-yonde': 'まもりのひとをよんで',
  'mae-ni-dete': 'まえにでてください',
  narande: 'ならんでください',
  'isogi-kawatte': 'いそぎのひととかわって',
  'isoide-kite': 'いそいできてください',
  'ouen-mawasu': 'おうえんをまわします',
  'gorei-kakemasu': 'ごうれいをかけます',
  soude: 'そうででいきます',
  'hitode-osu': 'ひとででおします',
  'tehai-matte': 'そのてはいはまって',
  'kochira-yobu': 'こちらもよびます',
  'rinji-wansho': 'りんじのわんしょう',
  'yobidashi-bell': 'よびだしべる',
  'yobi-isu': 'よびのいす',
  naisen: 'ないせんでんわ',
  shukkinbo: 'しゅっきんぼ',
  yudobo: 'ゆうどうぼう',
  'hoju-danboru': 'ほじゅうのだんぼーる',
  'hancho-boshi': 'はんちょうのぼうし',
  uketsuke: 'うけつけ',
  'taiki-retsu': 'たいきれつ',
  sagyoba: 'さぎょうば',
  hikaeshitsu: 'ひかえしつ',
  tsuyoguchi: 'つうようぐち',
  'asa-tenko': 'あさのてんこ',
  ...SERIES2_KANA,
  ...SERIES25_KANA,
  ...SERIES3_KANA,
  ...SERIES35_KANA,
  ...SERIES4_KANA,
};

for (const card of CARDS) {
  card.kana = CARD_KANA[card.id] || card.name;
}

const BY_ID = new Map(CARDS.map((c) => [c.id, c]));

export function getCard(id) {
  return BY_ID.get(id) || null;
}

export function isHelperCard(cardOrId) {
  const card = typeof cardOrId === 'string' ? getCard(cardOrId) : cardOrId;
  return Boolean(card?.name && card.name.includes('助っ人'));
}

export function isHecklerCard(cardOrId) {
  const card = typeof cardOrId === 'string' ? getCard(cardOrId) : cardOrId;
  return Boolean(card?.name && card.name.includes('野次'));
}

export function cardUsesClamor(cardOrId) {
  const card = typeof cardOrId === 'string' ? getCard(cardOrId) : cardOrId;
  if (!card) return false;
  if (card.usesClamor) return true;
  const texts = [...(card.effects || []), ...(card.leaderEffects || [])].map((effect) => effect.text || '').join('');
  return texts.includes('喧噪');
}

const SCRAP_OPS = new Set([
  'strip_target_equip',
  'strip_other_ally',
  'strip_foe_equip',
  'strip_any_equip',
  'strip_target_and_another',
  'spend_strip_foe_all',
  'return_target_equip',
  'spend_return_self',
  'return_self_once',
  'gain_scrap',
  'gain_scrap_if_leader',
  'gain_scrap_if_grave_equip',
  'gain_scrap_if_at_most',
  'gain_scrap_active_once',
]);

function effectUsesScrap(effect) {
  if (!effect) return false;
  if (String(effect.text || '').includes('スクラップ')) return true;
  if (SCRAP_OPS.has(effect.op)) return true;
  return (effect.choices || []).some((choice) => (choice.effects || []).some((item) => effectUsesScrap(item)));
}

export function cardUsesScrap(cardOrId) {
  const card = typeof cardOrId === 'string' ? getCard(cardOrId) : cardOrId;
  if (!card) return false;
  if (card.usesScrap) return true;
  return [...(card.effects || []), ...(card.leaderEffects || [])].some((effect) => effectUsesScrap(effect));
}

export function catalogCards() {
  return CARDS.filter((card) => !card.token);
}

export function tokenCards() {
  return CARDS.filter((card) => card.token);
}

export const TEXT_TERMS = [
  {
    id: 'clamor',
    text: '喧噪数',
    title: '喧噪数',
    body: '喧噪数は、そのプレイヤーの喧噪の数です。喧噪は、この試合で使った発言の回数です。',
  },
  {
    id: 'clamor',
    text: '喧噪',
    title: '喧噪',
    body: '喧噪は、そのプレイヤーがこの試合で使った発言の回数です。発言が解決したあとで1増えます。今使っている発言は、まだ数えません。カウンターの発言も数えます。喧噪を使うカードがデッキにあるときだけ、自分の喧噪数を表示します。相手の喧噪数は、相手の喧噪使用カードを見てから表示します。',
  },
  {
    id: 'scrap',
    text: 'スクラップ',
    title: 'スクラップ',
    body: 'スクラップは、装備を上書きしたとき、はがしたとき、手札に戻したときに、その行動をしたプレイヤーが1得ます。人物の退場で外れた装備では増えません。上限はありません。墓地から装備を手札に戻しただけでは増えません。スクラップを使うカードがデッキにあるときだけ、自分のスクラップを表示します。相手のスクラップは、相手のスクラップ使用カードを見てから表示します。',
  },
];

export function cardTextParts(text) {
  const source = String(text ?? '');
  const tokens = tokenCards().slice().sort((a, b) => b.name.length - a.name.length || a.name.localeCompare(b.name, 'ja'));
  const terms = TEXT_TERMS.slice().sort((a, b) => b.text.length - a.text.length);
  const parts = [];
  let index = 0;
  while (index < source.length) {
    const token = tokens.find((card) => source.startsWith(card.name, index));
    if (token) {
      parts.push({ text: token.name, tokenId: token.id });
      index += token.name.length;
      continue;
    }
    const term = terms.find((item) => source.startsWith(item.text, index));
    if (term) {
      parts.push({ text: term.text, termId: term.id });
      index += term.text.length;
      continue;
    }
    let next = source.length;
    for (const card of tokens) {
      const at = source.indexOf(card.name, index + 1);
      if (at !== -1 && at < next) next = at;
    }
    for (const item of terms) {
      const at = source.indexOf(item.text, index + 1);
      if (at !== -1 && at < next) next = at;
    }
    parts.push({ text: source.slice(index, next) });
    index = next;
  }
  return parts;
}

export function allCardIds() {
  return catalogCards().map((c) => c.id);
}

export function characterCards() {
  return catalogCards().filter((c) => c.type === 'character');
}

export function cardsByType(type) {
  return catalogCards().filter((c) => c.type === type);
}

export function effectSummary(card) {
  if (!card) return '';
  const parts = [];
  for (const kw of cardKeywordEntries(card)) {
    if (kw.id === 'first_block') continue;
    parts.push(`${keywordLabel(kw)}：${keywordText(kw)}`);
  }
  for (const effect of card.effects || []) {
    parts.push(`${effect.name}：${effect.text}`);
  }
  for (const effect of card.leaderEffects || []) {
    parts.push(`リーダー時・${effect.name}：${effect.text}`);
  }
  if (!parts.length) return card.text || '';
  return parts.join(' ');
}

export function cardDescription(card) {
  if (!card) return '';
  const summary = effectSummary(card);
  if (card.text && summary && !summary.includes(card.text)) return `${summary} ${card.text}`;
  return summary || card.text || '';
}

function normalizeSearch(value) {
  return String(value || '').normalize('NFKC').trim().toLowerCase();
}

export function cardKana(card) {
  return card?.kana || card?.name || '';
}

export function cardSearchText(card) {
  if (!card) return '';
  return [
    card.name,
    cardKana(card),
    String(card.cost ?? ''),
    CARD_TYPES[card.type] || '',
    cardDescription(card),
  ].join(' ');
}

export function cardMatchesQuery(card, query) {
  const needle = normalizeSearch(query);
  if (!needle) return true;
  if (/^\d+$/.test(needle)) return String(card?.cost ?? '') === needle;
  return normalizeSearch(cardSearchText(card)).includes(needle);
}

function compareText(a, b) {
  return String(a || '').localeCompare(String(b || ''), 'ja');
}

export function sortCards(cards, key = 'default', order = 'asc') {
  const list = cards.slice();
  const dir = order === 'desc' ? -1 : 1;
  if (key === 'default') return dir < 0 ? list.reverse() : list;
  list.sort((a, b) => {
    let cmp = 0;
    if (key === 'cost') cmp = (a.cost || 0) - (b.cost || 0);
    else if (key === 'text') cmp = compareText(cardDescription(a), cardDescription(b));
    else if (key === 'leaderHp') cmp = (a.leaderHp || 0) - (b.leaderHp || 0);
    else if (key === 'leaderAtk') cmp = (a.leaderAtk ?? a.atk ?? 0) - (b.leaderAtk ?? b.atk ?? 0);
    else cmp = compareText(cardKana(a), cardKana(b));
    if (cmp === 0) cmp = compareText(cardKana(a), cardKana(b));
    if (cmp === 0) cmp = (a.cost || 0) - (b.cost || 0);
    return cmp * dir;
  });
  return list;
}

export function cardLogRef(cardOrId) {
  const card = typeof cardOrId === 'string' ? getCard(cardOrId) : cardOrId;
  if (!card) return null;
  return { id: card.id, name: card.name };
}

export const STARTER_DECKS = [
  {
    id: 'tanaka-basic',
    name: '田中さんのデッキ',
    leaderId: 'tanaka',
    cards: [
      'yamada', 'yamada', 'yamada',
      'ikeda', 'ikeda', 'ikeda',
      'hayashi', 'hayashi',
      'yamamoto', 'yamamoto',
      'ito', 'ito',
      'fujita', 'fujita',
      'okada', 'okada',
      'sato',
      'yoshida',
      'maeda',
      'tanaka-call', 'tanaka-call',
      'ta-hitokoe', 'ta-hitokoe',
      'namae-kakunin', 'namae-kakunin',
      'aisatsu', 'aisatsu',
      'kakunin', 'kakunin',
      'hanko', 'hanko',
      'nafuda', 'nafuda',
      'meishi',
      'taue',
      'kyuto',
    ],
  },
  {
    id: 'sato-guard',
    name: '守り的なデッキ',
    leaderId: 'sato',
    cards: [
      'ito', 'ito', 'ito',
      'ikeda', 'ikeda', 'ikeda',
      'goto', 'goto', 'goto',
      'kato', 'kato',
      'sasaki', 'sasaki',
      'saito', 'saito',
      'yamaguchi', 'yamaguchi',
      'maeda',
      'nakamura',
      'sumimasen', 'sumimasen', 'sumimasen',
      'tasukaru', 'tasukaru',
      'sashiire', 'sashiire',
      'honto', 'honto',
      'matte', 'matte',
      'shainsho', 'shainsho',
      'helmet',
      'kasa',
      'anzengutsu',
      'kyukei',
      'boheki-kunren',
    ],
  },
  {
    id: 'attack-deck',
    name: '攻撃的なデッキ',
    leaderId: 'watanabe',
    cards: [
      'yamada', 'yamada', 'yamada',
      'inoue', 'inoue', 'inoue',
      'hashimoto', 'hashimoto', 'hashimoto',
      'kobayashi', 'kobayashi',
      'fujita', 'fujita',
      'ishikawa', 'ishikawa',
      'okada', 'okada',
      'takahashi', 'takahashi',
      'mori', 'mori',
      'yamashita', 'yamashita',
      'matsumoto',
      'shimizu',
      'aisatsu', 'aisatsu',
      'honki', 'honki',
      'isoide', 'isoide',
      'ijou',
      'hanron',
      'techo', 'techo',
      'meishi',
      'hanbo',
    ],
  },
];

export const SERIES1_OFFLINE_DECKS = [
  {
    id: 'series1-guard',
    name: '召喚の守りデッキ',
    leaderId: 'miyazaki',
    cards: [
      'nishimura', 'nishimura', 'nishimura',
      'ota', 'ota',
      'miura', 'miura', 'miura',
      'okamoto', 'okamoto', 'okamoto',
      'takeuchi', 'takeuchi', 'takeuchi',
      'kudo', 'kudo',
      'ishii', 'ishii',
      'tetsudatte', 'tetsudatte', 'tetsudatte',
      'mamori-yonde', 'mamori-yonde', 'mamori-yonde',
      'narande', 'narande',
      'ninzu-kakunin', 'ninzu-kakunin',
      'tehai-matte', 'tehai-matte',
      'yobi-isu', 'yobi-isu',
      'naisen', 'naisen',
      'hoju-danboru',
      'taiki-retsu',
      'hikaeshitsu',
      'tsuyoguchi',
    ],
  },
  {
    id: 'series1-rally',
    name: '召喚の総出デッキ',
    leaderId: 'sakamoto',
    cards: [
      'nishimura', 'nishimura',
      'fukuda', 'fukuda',
      'nakajima', 'nakajima', 'nakajima',
      'harada', 'harada',
      'kaneko', 'kaneko',
      'wada', 'wada',
      'sakai', 'sakai',
      'hasegawa', 'hasegawa',
      'tetsudatte', 'tetsudatte',
      'isoide-kite', 'isoide-kite',
      'mae-ni-dete', 'mae-ni-dete',
      'soude', 'soude',
      'gorei-kakemasu',
      'hitode-osu',
      'kochira-yobu',
      'rinji-wansho', 'rinji-wansho',
      'yobidashi-bell', 'yobidashi-bell',
      'shukkinbo',
      'yudobo',
      'hancho-boshi',
      'uketsuke',
      'sagyoba',
      'asa-tenko',
    ],
  },
];

export const SERIES2_OFFLINE_DECKS = [
  {
    id: 'series2-listen',
    name: '喧噪の聞き役デッキ',
    leaderId: 'shibata',
    cards: [
      'aoki', 'aoki', 'aoki',
      'arai', 'arai', 'arai',
      'hirano', 'hirano',
      'yokoyama', 'yokoyama',
      'ueda', 'ueda',
      'chotto-kiite', 'chotto-kiite', 'chotto-kiite',
      'zawatsuiteru', 'zawatsuiteru', 'zawatsuiteru',
      'mouikkai', 'mouikkai',
      'naisho-mawasu', 'naisho-mawasu',
      'docchi', 'docchi',
      'kogoe', 'kogoe',
      'mada-owaranai', 'mada-owaranai',
      'iinaoshi',
      'shuzai-memo', 'shuzai-memo',
      'mimisen', 'mimisen',
      'enzetsudai',
      'kisha-kaiken',
    ],
  },
  {
    id: 'series2-burst',
    name: '喧噪の決め手デッキ',
    leaderId: 'murata',
    cards: [
      'ono', 'ono', 'ono',
      'ando', 'ando',
      'ueda', 'ueda',
      'hirano', 'hirano',
      'chotto-kiite', 'chotto-kiite',
      'kogoe', 'kogoe', 'kogoe',
      'yaji-tobasu', 'yaji-tobasu', 'yaji-tobasu',
      'issei', 'issei',
      'tatamikakeru', 'tatamikakeru',
      'zawameki', 'zawameki',
      'doyomeki', 'doyomeki',
      'kimezerifu', 'kimezerifu',
      'honjitsu-shime',
      'manjo',
      'sozawameki',
      'hakushu',
      'kogata-speaker', 'kogata-speaker',
      'yudo-hata', 'yudo-hata',
      'gogai',
      'zatto',
      'kanranseki',
      'heikai-kenso',
    ],
  },
];

export const SERIES25_OFFLINE_DECKS = [
  {
    id: 'series25-lethal',
    name: '必殺の前線デッキ',
    leaderId: 'nishida',
    cards: [
      'sugawara', 'sugawara', 'sugawara',
      'sugiyama', 'sugiyama', 'sugiyama',
      'otsuka', 'otsuka',
      'imai', 'imai',
      'uchida', 'uchida',
      'fujiwara', 'fujiwara',
      'kitamura', 'kitamura',
      'tatamimasu', 'tatamimasu', 'tatamimasu',
      'mada-tatemasu', 'mada-tatemasu',
      'koko-makasero', 'koko-makasero',
      'shikomi-tebukuro', 'shikomi-tebukuro',
      'furui-keibo', 'furui-keibo',
      'iwata',
      'oikomi',
      'saigo-no-hitoshii',
    ],
  },
];

export const SERIES3_OFFLINE_DECKS = [
  {
    id: 'series3-scrap',
    name: 'スクラップの作業デッキ',
    leaderId: 'kubo',
    cards: [
      'masuda', 'masuda', 'masuda',
      'kono', 'kono',
      'kikuchi', 'kikuchi',
      'fukushima', 'fukushima',
      'hamada', 'hamada',
      'kessoku-band', 'kessoku-band', 'kessoku-band',
      'yobi-neji', 'yobi-neji',
      'hazushite', 'hazushite', 'hazushite',
      'sore-kashite', 'sore-kashite',
      'sutenaide', 'sutenaide',
      'kuminaoshimasu', 'kuminaoshimasu',
      'soko-hazushite', 'soko-hazushite',
      'haiki-seal',
      'shizai-okiba',
      'sagyodai',
    ],
  },
];

export const SERIES35_OFFLINE_DECKS = [
  {
    id: 'series35-stealth',
    name: '潜伏の隠れデッキ',
    leaderId: 'uehara',
    cards: [
      'noguchi', 'noguchi', 'noguchi',
      'kawano', 'kawano', 'kawano',
      'endo', 'endo', 'endo',
      'takeda', 'takeda',
      'matsuda', 'matsuda',
      'nakano', 'nakano',
      'kojima',
      'iki-hisomete', 'iki-hisomete', 'iki-hisomete',
      'aizu-matsu', 'aizu-matsu',
      'kage-demasu', 'kage-demasu',
      'mitsukemashita', 'mitsukemashita',
      'soko-desu',
      'kakurete-itemo', 'kakurete-itemo',
      'fukumen', 'fukumen',
      'shinobi-kutsu', 'shinobi-kutsu',
      'yobidashi-bue',
      'sogankyo', 'sogankyo',
      'usugurai', 'usugurai',
      'kanshi-camera',
    ],
  },
];

export const SERIES4_OFFLINE_DECKS = [
  {
    id: 'series4-meeting',
    name: '会議の進行デッキ',
    leaderId: 'yoshikawa',
    cards: [
      'fujii', 'fujii', 'fujii',
      'kondo', 'kondo',
      'sakai-ban', 'sakai-ban', 'sakai-ban',
      'hoshino', 'hoshino',
      'naito', 'naito',
      'oshima',
      'shimada', 'shimada',
      'honda', 'honda',
      'akiyama',
      'matsui',
      'nakayama',
      'teirei-kaigi', 'teirei-kaigi',
      'kinkyu-kaigi',
      'asa-uchiawase',
      'shiryo-haifu',
      'kyukei-hasamu',
      'gidai-henko',
      'saiketsu-shimasu', 'saiketsu-shimasu',
      'giji-susume',
      'hantai-shimasu',
      'shiryo-kubaru',
      'kyukei-shimasu',
      'zokko-shimasu', 'zokko-shimasu',
      'gicho-kizuchi',
      'haifu-shiryo', 'haifu-shiryo',
      'tsuika-isu',
    ],
  },
];

export function offlineDecks() {
  return [...STARTER_DECKS, ...SERIES1_OFFLINE_DECKS, ...SERIES2_OFFLINE_DECKS, ...SERIES25_OFFLINE_DECKS, ...SERIES3_OFFLINE_DECKS, ...SERIES35_OFFLINE_DECKS, ...SERIES4_OFFLINE_DECKS];
}
