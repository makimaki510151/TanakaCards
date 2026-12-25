/** 装備のステータス上昇と、複数の装備で使う効果を組み立てる。 */

function signed(value) {
  return value > 0 ? `+${value}` : `${value}`;
}

function plainStatText(atk, hp) {
  if (atk && hp && atk === hp) return `装備している間、装備者の攻撃力と体力を${signed(atk)}する。`;
  if (atk && hp) return `装備している間、装備者の攻撃力を${signed(atk)}し、体力を${signed(hp)}する。`;
  if (atk) return `装備している間、装備者の攻撃力を${signed(atk)}する。`;
  if (hp) return `装備している間、装備者の体力を${signed(hp)}する。`;
  return '';
}

function plainStatName(atk, hp) {
  if (atk && hp) return '攻体';
  if (atk) return '攻撃力';
  return '体力';
}

function namedStatText(card) {
  const mark = card.namedMark;
  const namedAtk = card.namedAtk || 0;
  const otherAtk = card.otherAtk || 0;
  const namedHp = card.namedHp || 0;
  const otherHp = card.otherHp || 0;
  if (mark === '助っ人') {
    const hp = card.hp || 0;
    if (hp && namedAtk) return `装備している間、装備者の体力を${signed(hp)}する。装備者が助っ人なら、攻撃力も${signed(namedAtk)}する。`;
    if (namedAtk) return `装備している間、装備者が助っ人なら、攻撃力を${signed(namedAtk)}する。`;
  }
  if (namedAtk && namedHp && !otherAtk && otherHp) {
    return `装備している間、装備者の名前に「${mark}」が入っていれば攻撃力と体力を${signed(namedAtk)}し、入っていなければ体力を${signed(otherHp)}する。`;
  }
  if (namedAtk && otherAtk && !namedHp && !otherHp) {
    return `装備している間、装備者の名前に「${mark}」が入っていれば攻撃力を${signed(namedAtk)}し、入っていなければ攻撃力を${signed(otherAtk)}する。`;
  }
  if (namedHp && otherHp && !namedAtk && !otherAtk) {
    return `装備している間、装備者の名前に「${mark}」が入っていれば体力を${signed(namedHp)}し、入っていなければ体力を${signed(otherHp)}する。`;
  }
  return '';
}

function keywordStatText(card) {
  const atk = card.atk || 0;
  const hp = card.hp || 0;
  if (card.keywordMark === 'lethal' && atk && card.keywordAtk) {
    return `装備している間、装備者の攻撃力を${signed(atk)}する。装備者が必殺を持っていれば、攻撃力をさらに${card.keywordAtk}上げる。`;
  }
  if (card.keywordMark === 'block' && card.keywordHp && card.missHp && card.grantSturdyIfKeyword === 'block') {
    return `装備している間、装備者がブロックを持っていれば体力を${signed(card.keywordHp)}し、堅牢を持つ。ブロックを持っていなければ体力を${signed(card.missHp)}する。`;
  }
  if (hp && card.blockHp) {
    return `装備している間、装備者の体力を${signed(hp)}する。装備者がブロックを持っていれば、体力を${signed(card.blockHp)}する。`;
  }
  return '';
}

export function equipStatEffects(card) {
  if (!card || card.type !== 'equipment') return [];
  if (card.helperAtk) {
    const max = card.helperAtkMax || card.helperAtk;
    return [{
      name: '助っ人数',
      text: `装備している間、装備者の攻撃力を、味方の助っ人の数だけ${signed(card.helperAtk)}する。最大${max}。`,
    }];
  }
  if (card.leaderAtk && card.leaderAtk !== (card.atk || 0)) {
    return [{
      name: '結び',
      text: `装備している間、装備者がリーダーなら攻撃力を${signed(card.leaderAtk)}し、人物なら攻撃力を${signed(card.atk || 0)}する。`,
    }];
  }
  if (card.namedAtk || card.otherAtk || card.namedHp || card.otherHp) {
    const text = namedStatText(card);
    if (text) return [{ name: card.namedMark === '助っ人' ? '臨時' : '名前', text }];
  }
  const keywordText = keywordStatText(card);
  if (keywordText) {
    const name = card.blockHp ? '身分' : card.keywordMark === 'lethal' ? '警棒' : '固定';
    return [{ name, text: keywordText }];
  }
  const atk = card.atk || 0;
  const hp = card.hp > 0 ? card.hp : 0;
  const text = plainStatText(atk, hp);
  if (!text) return [];
  return [{ name: plainStatName(atk, hp), text }];
}

export function stripOnAttack() {
  return {
    name: 'はがし',
    text: '装備している間、装備者が人物かリーダーを攻撃したとき、その対象が装備していれば、その装備をはがして墓地へ送る。',
    trigger: 'after_attack',
    op: 'strip_target_equip',
    includeLeader: true,
  };
}

export function withEquipEffects(card) {
  const unique = (card.effects || []).filter((effect) => effect && effect.text);
  return [...equipStatEffects(card), ...unique];
}
