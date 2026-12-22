/** カードカタログ。画像は持たず、名前と数値・効果文で表す。 */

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
    text: 'この人物が場にいる限り、自軍リーダーは攻撃されない。',
  },
  multi: {
    id: 'multi',
    name: '複撃',
    text: (n) => `1ターンに${n}回攻撃できる。`,
  },
  first: {
    id: 'first',
    name: '先制',
    text: '攻撃したとき、対象が人物ならその人物はこのターン攻撃できない。対象がリーダーなら追加で1ダメージ。',
  },
  pierce: {
    id: 'pierce',
    name: '貫通',
    text: '人物を攻撃したとき、余ったダメージを相手リーダーに与える。',
  },
  drain: {
    id: 'drain',
    name: '吸収',
    text: 'この人物が攻撃で与えたダメージと同じだけ、自軍リーダーの体力を回復する。',
  },
  stealth: {
    id: 'stealth',
    name: '潜伏',
    text: '攻撃するまで、相手はこの人物を攻撃できない。',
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
  return {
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
    effects: [{ name: '根回し', text: '登場したとき、カードを1枚引く。', trigger: 'on_play', op: 'draw', value: 1 }],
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
    effects: [{ name: '防壁', text: '登場したとき、自分のリーダーを3回復する。', trigger: 'on_play', op: 'heal_leader', value: 3 }],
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
      text: 'この人物が場にいる間、自分の他の人物の攻撃力を+1する。',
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
    leaderHp: 24,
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
    effects: [{ name: '号砲', text: '登場したとき、相手リーダーに1ダメージ。', trigger: 'on_play', op: 'damage_enemy_leader', value: 1 }],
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
    effects: [{ name: '締め', text: '相手の人物すべてに1ダメージ。', op: 'damage_enemy_units', value: 1 }],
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
      { name: '再確認', text: 'カードを1枚引く。', op: 'draw', value: 1 },
      { name: '指摘', text: '相手リーダーに1ダメージ。', op: 'damage_enemy_leader', value: 1 },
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
      text: '場に、名前へ「田」が入っている味方の人物が1体以上いれば、カードを1枚引く。',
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
    effects: [{ name: '肩書き', text: '装備している間、装備者の攻撃力を+1する。' }],
  }),
  equipment({
    id: 'shainsho',
    name: '社員証',
    cost: 1,
    hp: 2,
    effects: [{ name: '身分', text: '装備している間、装備者の体力を+2する。' }],
  }),
  equipment({
    id: 'suit',
    name: 'スーツ',
    cost: 2,
    atk: 1,
    hp: 1,
    effects: [{ name: '正装', text: '装備している間、装備者の攻撃力と体力を+1する。' }],
  }),
  equipment({
    id: 'kasa',
    name: '傘',
    cost: 2,
    keywords: [{ id: 'first_block' }],
    effects: [{ name: '防御', text: '装備している間、装備者が受ける最初のダメージを無効にする。' }],
  }),
  equipment({
    id: 'techo',
    name: '手帳',
    cost: 3,
    atk: 2,
    effects: [{ name: '段取り', text: '装備している間、装備者の攻撃力を+2する。' }],
  }),
  equipment({
    id: 'necktie',
    name: 'ネクタイ',
    cost: 2,
    atk: 1,
    leaderAtk: 2,
    effects: [{ name: '締め', text: '装備している間、装備者がリーダーなら攻撃力+2、人物なら攻撃力+1。' }],
  }),
  equipment({
    id: 'helmet',
    name: 'ヘルメット',
    cost: 2,
    hp: 3,
    effects: [{ name: '保護', text: '装備している間、装備者の体力を+3する。' }],
  }),
  equipment({
    id: 'watch',
    name: '腕時計',
    cost: 3,
    keywords: [{ id: 'rush' }],
    effects: [{ name: '時間厳守', text: '装備している間、装備した人物は出したターンでも攻撃できる。リーダーに装備しても速攻は付かない。' }],
  }),
  equipment({
    id: 'bag',
    name: 'かばん',
    cost: 1,
    hp: 1,
    effects: [{ name: '携行', text: '装備している間、装備者の体力を+1する。' }],
  }),
  equipment({
    id: 'glasses',
    name: '眼鏡',
    cost: 2,
    atk: 1,
    hp: 1,
    effects: [{ name: '観察', text: '装備している間、装備者の攻撃力と体力を+1する。' }],
  }),
  equipment({
    id: 'hanko',
    name: '田中印の判子',
    cost: 2,
    namedMark: '田',
    namedAtk: 2,
    otherAtk: 1,
    effects: [{ name: '押印', text: '装備している間、装備者の名前に「田」が入っていれば攻撃力+2、入っていなければ攻撃力+1。' }],
  }),
  equipment({
    id: 'nafuda',
    name: '名札',
    cost: 1,
    namedMark: '田',
    namedHp: 2,
    effects: [{ name: '表示', text: '装備している間、装備者の名前に「田」が入っていれば体力+2。' }],
  }),
  equipment({
    id: 'anzengutsu',
    name: '安全靴',
    cost: 2,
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
    effects: [{ name: '申し送り', text: '装備している間、装備者が退場したとき、カードを1枚引く。', trigger: 'death', op: 'draw', value: 1 }],
  }),
  equipment({
    id: 'tozan-gutsu',
    name: '登山靴',
    cost: 2,
    namedMark: '山',
    namedHp: 2,
    otherHp: 1,
    effects: [{ name: '足元', text: '装備している間、装備者の名前に「山」が入っていれば体力+2、入っていなければ体力+1。' }],
  }),
  equipment({
    id: 'bokuto',
    name: '木刀',
    cost: 2,
    namedMark: '木',
    namedAtk: 2,
    otherAtk: 1,
    effects: [{ name: '素振り', text: '装備している間、装備者の名前に「木」が入っていれば攻撃力+2、入っていなければ攻撃力+1。' }],
  }),
  equipment({
    id: 'fuji-wansho',
    name: '藤の腕章',
    cost: 2,
    namedMark: '藤',
    namedAtk: 1,
    namedHp: 1,
    effects: [{ name: '印', text: '装備している間、装備者の名前に「藤」が入っていれば攻撃力と体力を+1する。' }],
  }),
  equipment({
    id: 'tate-tome',
    name: '盾の留め具',
    cost: 2,
    keywordMark: 'block',
    keywordHp: 2,
    effects: [{ name: '固定', text: '装備している間、装備者がブロックを持っていれば体力+2。' }],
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
      name: '締め',
      text: 'ターン終了時、ターンプレイヤーの人物のうちこのターンに攻撃した人数だけ、相手リーダーに1ダメージ。最大2。',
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
      text: 'ターン開始時、ターンプレイヤーのリーダーを1回復する。場に名前へ「田」が入っているターンプレイヤーの人物がいれば、さらに1回復する。',
      trigger: 'start_turn',
      op: 'heal_active_leader_named',
      mark: '田',
      value: 1,
      bonus: 1,
    }],
  }),
];

const LEADER_KITS = {
  tanaka: { leaderAtk: 2, leaderEffects: [{ name: 'まとめ', text: '自分のターン開始時、味方の人物が1体以上いればカードを1枚引く。', trigger: 'start_turn', op: 'draw_if_ally', value: 1 }] },
  sato: { leaderAtk: 2, leaderEffects: [{ name: '受け身', text: 'リーダーが受けるダメージを1減らす。', trigger: 'passive', op: 'leader_guard', value: 1 }] },
  suzuki: { leaderAtk: 2, leaderEffects: [{ name: '早出', text: '自分のターン開始時、コストを1回復する。', trigger: 'start_turn', op: 'gain_cost', value: 1 }] },
  takahashi: { leaderAtk: 3, leaderEffects: [{ name: '采配', text: '自分のターン終了時、このターンに人物を2体以上出していればカードを1枚引く。', trigger: 'end_turn', op: 'draw_if_played', value: 2 }] },
  ito: { leaderAtk: 2, leaderEffects: [{ name: '受付', text: '自分のターン開始時、リーダーを1回復する。', trigger: 'start_turn', op: 'heal_leader', value: 1 }] },
  watanabe: { leaderAtk: 3, leaderEffects: [{ name: '押し上げ', text: 'リーダーが人物を攻撃して退場させたとき、相手リーダーに1ダメージ。', trigger: 'after_attack', op: 'damage_if_kill_unit', value: 1 }] },
  yamamoto: { leaderAtk: 2, leaderEffects: [{ name: '報告', text: '自分のターン開始時、手札が4枚以下ならカードを1枚引く。', trigger: 'start_turn', op: 'draw_if_hand_at_most', value: 4 }] },
  nakamura: { leaderAtk: 3, leaderEffects: [{ name: 'まとめ役', text: 'リーダーである間、味方の人物の体力を+1する。', trigger: 'aura', op: 'aura_ally_hp', value: 1 }] },
  kobayashi: { leaderAtk: 2, leaderEffects: [{ name: '不意', text: 'リーダーが人物を攻撃したとき、追加で1ダメージ。', trigger: 'after_attack', op: 'bonus_vs_unit', value: 1 }] },
  kato: { leaderAtk: 2, leaderEffects: [{ name: '門番', text: '味方にブロックを持つ人物がいる間、自分のターン終了時にリーダーを1回復する。', trigger: 'end_turn', op: 'heal_if_block', value: 1 }] },
  yoshida: { leaderAtk: 3, leaderEffects: [{ name: '根回し', text: '自分のターン開始時、手札が3枚以下ならカードを1枚引く。', trigger: 'start_turn', op: 'draw_if_hand_at_most', value: 3 }] },
  yamada: { leaderAtk: 2, leaderEffects: [{ name: '先走り', text: 'リーダーの攻撃力を+1する。', trigger: 'passive', op: 'leader_atk', value: 1 }] },
  sasaki: { leaderAtk: 2, leaderEffects: [{ name: '休憩', text: '自分のターン終了時、リーダーを1回復する。', trigger: 'end_turn', op: 'heal_leader', value: 1 }] },
  yamaguchi: { leaderAtk: 3, leaderEffects: [{ name: '粘り', text: 'リーダーが攻撃してダメージを与えたとき、リーダーを1回復する。', trigger: 'after_attack', op: 'heal_if_dealt', value: 1 }] },
  matsumoto: { leaderAtk: 3, leaderEffects: [{ name: '一喝', text: '自分のターン終了時、相手リーダーに1ダメージ。', trigger: 'end_turn', op: 'damage_enemy_leader', value: 1 }] },
  inoue: { leaderAtk: 2, leaderEffects: [{ name: '即応', text: 'リーダーの攻撃力を+1する。', trigger: 'passive', op: 'leader_atk', value: 1 }] },
  kimura: { leaderAtk: 2, leaderEffects: [{ name: '引き継ぎ', text: '味方の人物が退場したとき、カードを1枚引く。', trigger: 'ally_death', op: 'draw', value: 1 }] },
  hayashi: { leaderAtk: 2, leaderEffects: [{ name: '声かけ', text: '人物を出したとき、その人物の体力を永続で+1する。', trigger: 'ally_play', op: 'buff_played_hp', value: 1 }] },
  saito: { leaderAtk: 2, leaderEffects: [{ name: '防壁', text: '自分のターン終了時、リーダーを1回復する。', trigger: 'end_turn', op: 'heal_leader', value: 1 }] },
  shimizu: { leaderAtk: 3, leaderEffects: [{ name: '睨み', text: '自分のターン終了時、相手の人物が3体以上なら相手の人物すべてに1ダメージ。', trigger: 'end_turn', op: 'damage_enemy_units_if', value: 3 }] },
  mori: { leaderAtk: 2, leaderEffects: [{ name: '指摘', text: '自分のターン終了時、相手の人物1体に1ダメージ。', trigger: 'end_turn', op: 'damage_enemy_unit', value: 1 }] },
  abe: { leaderAtk: 3, leaderEffects: [{ name: '号令', text: 'リーダーである間、味方の人物の攻撃力を+1する。', trigger: 'aura', op: 'aura_ally_atk', value: 1 }] },
  ikeda: { leaderAtk: 2, leaderEffects: [{ name: '居残り', text: '自分のターン終了時、リーダーを1回復する。', trigger: 'end_turn', op: 'heal_leader', value: 1 }] },
  hashimoto: { leaderAtk: 2, leaderEffects: [{ name: '一撃', text: 'リーダーが人物を攻撃したとき、追加で1ダメージ。', trigger: 'after_attack', op: 'bonus_vs_unit', value: 1 }] },
  yamashita: { leaderAtk: 2, leaderEffects: [{ name: '小言', text: '自分のターン開始時、相手リーダーに1ダメージ。', trigger: 'start_turn', op: 'damage_enemy_leader', value: 1 }] },
  ishikawa: { leaderAtk: 3, leaderEffects: [{ name: '置き土産', text: '味方の人物が退場したとき、相手リーダーに1ダメージ。', trigger: 'ally_death', op: 'damage_enemy_leader', value: 1 }] },
  maeda: { leaderAtk: 2, leaderEffects: [{ name: '見回り', text: '自分のターン終了時、リーダーを1回復する。', trigger: 'end_turn', op: 'heal_leader', value: 1 }] },
  fujita: { leaderAtk: 3, leaderEffects: [{ name: '突破', text: 'リーダーが相手リーダーを攻撃したとき、追加で1ダメージ。', trigger: 'after_attack', op: 'bonus_vs_leader', value: 1 }] },
  goto: { leaderAtk: 2, leaderEffects: [{ name: '手当', text: '自分のターン開始時、リーダーを2回復する。', trigger: 'start_turn', op: 'heal_leader', value: 2 }] },
  okada: { leaderAtk: 3, leaderEffects: [{ name: '号砲', text: '自分のターン開始時、相手リーダーに1ダメージ。', trigger: 'start_turn', op: 'damage_enemy_leader', value: 1 }] },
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
};

for (const card of CARDS) {
  card.kana = CARD_KANA[card.id] || card.name;
}

const BY_ID = new Map(CARDS.map((c) => [c.id, c]));

export function getCard(id) {
  return BY_ID.get(id) || null;
}

export function allCardIds() {
  return CARDS.map((c) => c.id);
}

export function characterCards() {
  return CARDS.filter((c) => c.type === 'character');
}

export function cardsByType(type) {
  return CARDS.filter((c) => c.type === type);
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
