/** 第3.5弾「潜伏」。人物は共通して潜伏を持つ。 */

import { withEquipEffects } from './equip-effects.js';

function character(def) {
  return {
    type: 'character',
    leaderHp: 30,
    leaderAtk: 2,
    rarity: 'common',
    pack: 'series35',
    effects: [],
    keywords: [],
    leaderEffects: [],
    ...def,
    keywords: (def.keywords || []).map((kw) => (typeof kw === 'string' ? { id: kw } : { ...kw })),
  };
}

function speech(def) {
  return {
    type: 'speech',
    rarity: 'common',
    pack: 'series35',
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
    pack: 'series35',
    needsTarget: 'ally',
    effects: [],
    atk: 0,
    hp: 0,
    leaderAtk: 0,
    keywords: [],
    ...def,
    keywords: (def.keywords || []).map((kw) => (typeof kw === 'string' ? { id: kw } : { ...kw })),
  };
  card.effects = withEquipEffects(card);
  return card;
}

function field(def) {
  return {
    type: 'field',
    rarity: 'uncommon',
    pack: 'series35',
    effects: [],
    unitAtk: 0,
    unitHp: 0,
    ...def,
  };
}

export const SERIES35_CARDS = [
  character({
    id: 'noguchi',
    name: '野口さん',
    cost: 2,
    atk: 1,
    hp: 3,
    leaderHp: 26,
    keywords: ['stealth'],
    effects: [{ name: '息継ぎ', text: '登場したとき、潜伏している味方の人物1体の体力を1回復する。', trigger: 'on_play', op: 'heal_stealthed_ally', value: 1 }],
    leaderEffects: [{ name: '影読み', text: '自分のターン開始時、潜伏している味方の人物がいればカードを1枚引く。1ターンに1度。', trigger: 'start_turn', op: 'draw_if_stealthed_ally', value: 1, limit: 1 }],
  }),
  character({
    id: 'kawano',
    name: '河野さん',
    cost: 2,
    atk: 2,
    hp: 2,
    leaderHp: 23,
    leaderAtk: 2,
    keywords: ['stealth', 'rush'],
    leaderEffects: [{ name: '先走り', text: '味方の潜伏している人物が攻撃したとき、1ターンに1度、その人物の攻撃力をこのターンの間+1する。', trigger: 'ally_stealth_attack', op: 'buff_attacker_atk', value: 1, limit: 1 }],
  }),
  character({
    id: 'endo',
    name: '遠藤さん',
    cost: 3,
    atk: 2,
    hp: 4,
    leaderHp: 28,
    keywords: ['stealth'],
    effects: [{ name: '静養', text: '自分のターン終了時、この人物が潜伏していれば自分のリーダーを1回復する。', trigger: 'end_turn', op: 'heal_leader_if_stealthed', value: 1 }],
    leaderEffects: [{ name: '見送り', text: '味方の人物が潜伏を失ったとき、1ターンに1度、自分のリーダーを2回復する。', trigger: 'ally_stealth_lost', op: 'heal_leader', value: 2, limit: 1 }],
  }),
  character({
    id: 'takeda',
    name: '武田さん',
    cost: 3,
    atk: 3,
    hp: 2,
    leaderHp: 22,
    leaderAtk: 2,
    keywords: ['stealth', 'pierce'],
    leaderEffects: [{ name: '伏せ打ち', text: 'リーダーである間、潜伏している味方の人物の攻撃力を+1する。', trigger: 'aura', op: 'aura_stealthed_atk', value: 1 }],
  }),
  character({
    id: 'uehara',
    name: '上原さん',
    cost: 4,
    atk: 2,
    hp: 5,
    leaderHp: 31,
    keywords: ['stealth', 'block'],
    leaderEffects: [{ name: '見咎め', text: '相手の人物が潜伏を失ったとき、1ターンに1度、その人物に1ダメージ。', trigger: 'foe_stealth_lost', op: 'damage_lost_stealth', value: 1, limit: 1 }],
  }),
  character({
    id: 'matsuda',
    name: '松田さん',
    cost: 4,
    atk: 3,
    hp: 4,
    leaderHp: 27,
    keywords: ['stealth'],
    effects: [{ name: 'あぶり出し', text: 'この人物が攻撃したあと、相手の人物1体の潜伏を解く。', trigger: 'after_attack', op: 'reveal_foe_stealth', value: 1 }],
    leaderEffects: [{ name: 'あぶり出し', text: '自分のターン終了時、相手の潜伏している人物がいれば、そのうち1体の潜伏を解く。', trigger: 'end_turn', op: 'reveal_foe_stealth', value: 1 }],
  }),
  character({
    id: 'nakano',
    name: '中野さん',
    cost: 5,
    atk: 4,
    hp: 5,
    leaderHp: 26,
    leaderAtk: 2,
    keywords: ['stealth', 'drain'],
    leaderEffects: [{ name: '影の手当', text: '自分のターン終了時、潜伏している味方の人物1体につき自分のリーダーを1回復する。最大2。', trigger: 'end_turn', op: 'heal_per_stealthed', value: 1, max: 2 }],
  }),
  character({
    id: 'kojima',
    name: '小島さん',
    cost: 6,
    atk: 5,
    hp: 6,
    leaderHp: 30,
    leaderAtk: 3,
    keywords: ['stealth', 'sturdy'],
    effects: [{ name: 'あぶり出し', text: '自分のターン終了時、相手の潜伏している人物がいれば、そのうち1体の潜伏を解く。', trigger: 'end_turn', op: 'reveal_foe_stealth', value: 1 }],
    leaderEffects: [{ name: '見張り', text: '相手のターン開始時、相手の潜伏している人物がいれば、そのうち1体の潜伏を解く。', trigger: 'foe_start_turn', op: 'reveal_foe_stealth', value: 1 }],
  }),
  speech({
    id: 'iki-hisomete',
    name: '息を潜めて',
    cost: 1,
    needsTarget: 'ally_unit',
    effects: [{ name: '潜伏付与', text: '味方の人物1体は、次に攻撃するまで潜伏する。', op: 'grant_stealth' }],
  }),
  speech({
    id: 'aizu-matsu',
    name: '合図を待つ',
    cost: 2,
    effects: [{ name: '合図', text: '潜伏している味方の人物すべての攻撃力を、このターンの間+1する。カードを1枚引く。', op: 'buff_stealthed_draw', value: 1 }],
  }),
  speech({
    id: 'kage-demasu',
    name: '影から出ます',
    cost: 3,
    needsTarget: 'ally_stealthed',
    effects: [{ name: '飛び出し', text: '潜伏している味方の人物1体は、このターンの間速攻を持つ。その人物の攻撃力をこのターンの間+2する。', op: 'rush_stealthed', value: 2 }],
  }),
  speech({
    id: 'mitsukemashita',
    name: '見つけました',
    cost: 2,
    needsTarget: 'enemy_unit',
    effects: [{ name: '発見', text: '相手の人物1体の潜伏を解く。その人物に1ダメージ。', op: 'reveal_and_damage', value: 1 }],
  }),
  speech({
    id: 'soko-desu',
    name: 'そこです',
    cost: 3,
    needsTarget: 'enemy_unit',
    effects: [{ name: '指摘', text: '相手の潜伏している人物1体を破壊する。潜伏していなければ、代わりに2ダメージ。', op: 'destroy_if_stealthed', value: 2 }],
  }),
  speech({
    id: 'kakurete-itemo',
    name: '隠れていても',
    cost: 1,
    timing: 'counter',
    effects: [
      { name: '制止', text: '相手の発言を無効にする。', op: 'counter_cancel' },
      { name: '見破り', text: '相手の潜伏している人物がいれば、そのうち1体の潜伏を解く。', op: 'reveal_foe_stealth', value: 1 },
    ],
  }),
  equipment({
    id: 'fukumen',
    name: '覆面',
    cost: 2,
    keywords: ['stealth'],
    effects: [{ name: '覆面', text: '装備している間、装備者は潜伏を持つ。装備者が攻撃すると、その潜伏は解ける。' }],
  }),
  equipment({
    id: 'shinobi-kutsu',
    name: '忍び足の靴',
    cost: 1,
    effects: [{ name: '忍び足', text: '装備している間、装備者が潜伏していれば、受けるダメージを1減らす。', op: 'stealth_guard', value: 1 }],
  }),
  equipment({
    id: 'yobidashi-bue',
    name: '呼び出し笛',
    cost: 3,
    effects: [{ name: '笛', text: '装備している間、装備者が攻撃して潜伏を失ったとき、カードを1枚引く。', trigger: 'after_attack', op: 'draw_if_lost_stealth', value: 1 }],
  }),
  equipment({
    id: 'sogankyo',
    name: '双眼鏡',
    cost: 2,
    effects: [{ name: '双眼鏡', text: '装備している間、相手の潜伏している人物の攻撃力を-1する。', op: 'foe_stealth_atk', value: 1 }],
  }),
  field({
    id: 'usugurai',
    name: '薄暗い通路',
    cost: 3,
    effects: [{ name: '薄暗がり', text: 'このフィールドがある間、出したターンの人物は潜伏を持つ。', op: 'enter_stealth' }],
  }),
  field({
    id: 'kanshi-camera',
    name: '監視カメラ',
    cost: 2,
    rarity: 'common',
    effects: [{ name: '監視', text: 'このフィールドがある間、潜伏している人物の攻撃力を-1する。', op: 'stealth_atk', value: -1 }],
  }),
];

export const SERIES35_KANA = {
  noguchi: 'のぐちさん',
  kawano: 'かわのさん',
  endo: 'えんどうさん',
  takeda: 'たけださん',
  uehara: 'うえはらさん',
  matsuda: 'まつださん',
  nakano: 'なかのさん',
  kojima: 'こじまさん',
  'iki-hisomete': 'いきをひそめて',
  'aizu-matsu': 'あいずをまつ',
  'kage-demasu': 'かげからでます',
  mitsukemashita: 'みつけました',
  'soko-desu': 'そこです',
  'kakurete-itemo': 'かくれていても',
  fukumen: 'ふくめん',
  'shinobi-kutsu': 'しのびあしのくつ',
  'yobidashi-bue': 'よびだしぶえ',
  sogankyo: 'そうがんきょう',
  usugurai: 'うすぐらいつうろ',
  'kanshi-camera': 'かんしカメラ',
};
