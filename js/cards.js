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

function character(def) {
  return {
    type: 'character',
    leaderHp: 30,
    rarity: 'common',
    pack: 'starter',
    effects: [],
    keywords: [],
    ...def,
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
    text: '癖のない標準的な人物。',
  }),
  character({
    id: 'sato',
    name: '佐藤さん',
    cost: 3,
    atk: 3,
    hp: 4,
    text: '攻守のバランスがよい。',
  }),
  character({
    id: 'suzuki',
    name: '鈴木さん',
    cost: 1,
    atk: 1,
    hp: 2,
    text: '序盤のつなぎ役。',
  }),
  character({
    id: 'takahashi',
    name: '高橋さん',
    cost: 4,
    atk: 4,
    hp: 5,
    text: '中盤の主力。',
  }),
  character({
    id: 'ito',
    name: '伊藤さん',
    cost: 2,
    atk: 1,
    hp: 4,
    keywords: ['guard'],
    effects: [{ name: '受付', text: '相手はこの人物を先に攻撃しなければならない。' }],
  }),
  character({
    id: 'watanabe',
    name: '渡辺さん',
    cost: 5,
    atk: 5,
    hp: 5,
    text: '前線を押し上げる。',
  }),
  character({
    id: 'yamamoto',
    name: '山本さん',
    cost: 3,
    atk: 2,
    hp: 3,
    effects: [{ name: '報告', text: '登場したとき、カードを1枚引く。', trigger: 'on_play', op: 'draw', value: 1 }],
  }),
  character({
    id: 'nakamura',
    name: '中村さん',
    cost: 6,
    atk: 6,
    hp: 6,
    rarity: 'uncommon',
    text: '盤面を支える大型。',
  }),
  character({
    id: 'kobayashi',
    name: '小林さん',
    cost: 2,
    atk: 3,
    hp: 2,
    text: '攻撃寄り。打たれ弱い。',
  }),
  character({
    id: 'kato',
    name: '加藤さん',
    cost: 4,
    atk: 2,
    hp: 6,
    keywords: ['guard'],
    effects: [{ name: '門番', text: '相手はこの人物を先に攻撃しなければならない。' }],
  }),
  character({
    id: 'yoshida',
    name: '吉田さん',
    cost: 7,
    atk: 7,
    hp: 7,
    rarity: 'rare',
    text: '終盤の決定力。',
  }),
  character({
    id: 'yamada',
    name: '山田さん',
    cost: 1,
    atk: 2,
    hp: 1,
    text: '安いが、すぐに倒れる。',
  }),
  character({
    id: 'sasaki',
    name: '佐々木さん',
    cost: 3,
    atk: 2,
    hp: 4,
    effects: [{ name: '休憩', text: '自分のターン終了時、自身の体力を1回復する。', trigger: 'end_turn', op: 'heal_self', value: 1 }],
  }),
  character({
    id: 'yamaguchi',
    name: '山口さん',
    cost: 5,
    atk: 4,
    hp: 6,
    text: '粘り強い中堅。',
  }),
  character({
    id: 'matsumoto',
    name: '松本さん',
    cost: 8,
    atk: 8,
    hp: 8,
    rarity: 'rare',
    effects: [{ name: '一喝', text: '登場したとき、相手リーダーに2ダメージ。', trigger: 'on_play', op: 'damage_enemy_leader', value: 2 }],
  }),
  character({
    id: 'inoue',
    name: '井上さん',
    cost: 3,
    atk: 3,
    hp: 2,
    keywords: ['charge'],
    effects: [{ name: '即応', text: '出したターンでも攻撃できる。' }],
  }),
  character({
    id: 'kimura',
    name: '木村さん',
    cost: 4,
    atk: 3,
    hp: 3,
    effects: [{ name: '引き継ぎ', text: '退場したとき、カードを1枚引く。', trigger: 'death', op: 'draw', value: 1 }],
  }),
  character({
    id: 'hayashi',
    name: '林さん',
    cost: 2,
    atk: 2,
    hp: 2,
    needsTarget: 'ally_unit',
    effects: [{ name: '声かけ', text: '登場したとき、味方の人物1体に+1/+1。', trigger: 'on_play', op: 'buff_target', atk: 1, hp: 1 }],
  }),
  character({
    id: 'saito',
    name: '斎藤さん',
    cost: 6,
    atk: 4,
    hp: 7,
    rarity: 'uncommon',
    keywords: ['guard'],
    effects: [{ name: '防壁', text: '相手はこの人物を先に攻撃しなければならない。' }],
  }),
  character({
    id: 'shimizu',
    name: '清水さん',
    cost: 9,
    atk: 8,
    hp: 9,
    rarity: 'rare',
    text: 'コストは重いが、盤面を制圧する。',
  }),
  character({
    id: 'mori',
    name: '森さん',
    cost: 4,
    atk: 3,
    hp: 4,
    needsTarget: 'enemy_unit',
    effects: [{ name: '指摘', text: '登場したとき、相手の人物1体に2ダメージ。', trigger: 'on_play', op: 'damage_target', value: 2 }],
  }),
  character({
    id: 'abe',
    name: '阿部さん',
    cost: 5,
    atk: 3,
    hp: 5,
    rarity: 'uncommon',
    effects: [{ name: '号令', text: '自分の他の人物の攻撃力を+1する。', trigger: 'aura', op: 'aura_ally_atk', value: 1 }],
  }),
  character({
    id: 'ikeda',
    name: '池田さん',
    cost: 1,
    atk: 1,
    hp: 3,
    text: '小さくても残る。',
  }),
  character({
    id: 'hashimoto',
    name: '橋本さん',
    cost: 3,
    atk: 4,
    hp: 2,
    text: '一撃は重いが、受けは弱い。',
  }),
  character({
    id: 'yamashita',
    name: '山下さん',
    cost: 2,
    atk: 1,
    hp: 1,
    effects: [{ name: '小言', text: '登場したとき、相手リーダーに1ダメージ。', trigger: 'on_play', op: 'damage_enemy_leader', value: 1 }],
  }),
  character({
    id: 'ishikawa',
    name: '石川さん',
    cost: 4,
    atk: 4,
    hp: 3,
    effects: [{ name: '置き土産', text: '退場したとき、相手リーダーに2ダメージ。', trigger: 'death', op: 'damage_enemy_leader', value: 2 }],
  }),
  character({
    id: 'maeda',
    name: '前田さん',
    cost: 7,
    atk: 5,
    hp: 8,
    rarity: 'uncommon',
    effects: [{ name: '見回り', text: '自分のターン終了時、自分のリーダーを2回復する。', trigger: 'end_turn', op: 'heal_leader', value: 2 }],
  }),
  character({
    id: 'fujita',
    name: '藤田さん',
    cost: 5,
    atk: 6,
    hp: 3,
    text: '突破力はあるが、長くは持たない。',
  }),
  character({
    id: 'goto',
    name: '後藤さん',
    cost: 3,
    atk: 1,
    hp: 5,
    effects: [{ name: '手当', text: '登場したとき、自分のリーダーを3回復する。', trigger: 'on_play', op: 'heal_leader', value: 3 }],
  }),
  character({
    id: 'okada',
    name: '岡田さん',
    cost: 6,
    atk: 7,
    hp: 4,
    rarity: 'uncommon',
    keywords: ['charge'],
    effects: [{ name: '突撃', text: '出したターンでも攻撃できる。' }],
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
    effects: [{ name: 'ねぎらい', text: '味方の人物1体に+1/+2。', op: 'buff_target', atk: 1, hp: 2 }],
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
    cost: 0,
    effects: [{ name: '了解', text: 'このターンのコストを1回復する。', op: 'gain_cost', value: 1 }],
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
    cost: 2,
    timing: 'counter',
    effects: [{ name: '制止', text: '相手の発言を無効にする。', op: 'counter_cancel' }],
  }),
  speech({
    id: 'chigau',
    name: 'それは違う',
    cost: 3,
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
    cost: 2,
    timing: 'counter',
    effects: [{ name: '疑義', text: '相手の発言を無効にし、自分のリーダーを2回復する。', op: 'counter_cancel_heal', value: 2 }],
  }),

  equipment({
    id: 'meishi',
    name: '名刺',
    cost: 1,
    atk: 1,
    effects: [{ name: '肩書き', text: '装備者の攻撃力+1。' }],
  }),
  equipment({
    id: 'shainsho',
    name: '社員証',
    cost: 1,
    hp: 2,
    effects: [{ name: '身分', text: '装備者の体力+2。' }],
  }),
  equipment({
    id: 'suit',
    name: 'スーツ',
    cost: 2,
    atk: 1,
    hp: 1,
    effects: [{ name: '正装', text: '装備者に+1/+1。' }],
  }),
  equipment({
    id: 'kasa',
    name: '傘',
    cost: 2,
    keywords: ['first_block'],
    effects: [{ name: '防御', text: '装備者が受ける最初のダメージを無効にする。' }],
  }),
  equipment({
    id: 'techo',
    name: '手帳',
    cost: 3,
    atk: 2,
    effects: [{ name: '段取り', text: '装備者の攻撃力+2。' }],
  }),
  equipment({
    id: 'necktie',
    name: 'ネクタイ',
    cost: 2,
    atk: 1,
    leaderAtk: 2,
    effects: [{ name: '締め', text: '装備者がリーダーなら攻撃力+2、人物なら攻撃力+1。' }],
  }),
  equipment({
    id: 'helmet',
    name: 'ヘルメット',
    cost: 2,
    hp: 3,
    effects: [{ name: '保護', text: '装備者の体力+3。' }],
  }),
  equipment({
    id: 'watch',
    name: '腕時計',
    cost: 3,
    keywords: ['charge'],
    effects: [{ name: '時間厳守', text: '装備した人物は、出したターンでも攻撃できる。' }],
  }),
  equipment({
    id: 'bag',
    name: 'かばん',
    cost: 1,
    hp: 1,
    effects: [{ name: '携行', text: '装備者の体力+1。' }],
  }),
  equipment({
    id: 'glasses',
    name: '眼鏡',
    cost: 2,
    atk: 1,
    hp: 1,
    effects: [{ name: '観察', text: '装備者に+1/+1。' }],
  }),

  field({
    id: 'kaigi',
    name: '会議室',
    cost: 2,
    unitHp: 1,
    effects: [{ name: '着席', text: 'すべての人物の体力+1。' }],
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
    effects: [{ name: '繁忙', text: 'すべての人物の攻撃力+1。' }],
  }),
  field({
    id: 'ame',
    name: '雨の日',
    cost: 2,
    unitAtk: -1,
    effects: [{ name: '足元', text: 'すべての人物の攻撃力-1（最低0）。' }],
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
    effects: [{ name: '退勤', text: 'ターン終了時、すべての人物に1ダメージ。', trigger: 'end_turn', op: 'damage_all_units', value: 1 }],
  }),
];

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
  if (card.effects?.length) {
    return card.effects.map((e) => `${e.name}：${e.text}`).join(' ');
  }
  return card.text || '';
}

export const STARTER_DECKS = [
  {
    id: 'tanaka-basic',
    name: '田中さんの基本',
    leaderId: 'tanaka',
    cards: [
      'suzuki', 'suzuki', 'suzuki',
      'yamada', 'yamada',
      'ikeda', 'ikeda',
      'kobayashi', 'kobayashi',
      'hayashi', 'hayashi',
      'ito', 'ito',
      'sato', 'sato',
      'yamamoto', 'yamamoto',
      'takahashi', 'takahashi',
      'kato',
      'watanabe',
      'nakamura',
      'aisatsu', 'aisatsu',
      'sumimasen', 'sumimasen',
      'onegai',
      'honki',
      'matte', 'matte',
      'meishi', 'meishi',
      'suit',
      'kaigi',
    ],
  },
  {
    id: 'sato-guard',
    name: '佐藤さんの守り',
    leaderId: 'sato',
    cards: [
      'ikeda', 'ikeda', 'ikeda',
      'ito', 'ito', 'ito',
      'suzuki', 'suzuki',
      'goto', 'goto',
      'sasaki', 'sasaki',
      'kato', 'kato',
      'yamaguchi',
      'saito',
      'maeda',
      'sumimasen', 'sumimasen',
      'tasukaru',
      'honto', 'honto',
      'chigau',
      'shainsho', 'shainsho',
      'helmet',
      'kasa',
      'kyukei',
      'kakunin', 'kakunin',
    ],
  },
];
