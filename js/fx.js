/** 対戦中の攻撃・登場・回復を、短い動きと数字で見せる。 */

function reducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function unitMap(state) {
  const map = new Map();
  if (!state?.players) return map;
  for (const player of state.players) {
    map.set(player.leader.uid, { hp: player.leader.hp, cardId: player.leader.cardId, kind: 'leader' });
    for (const unit of player.board || []) {
      map.set(unit.uid, { hp: unit.hp, cardId: unit.cardId, kind: 'unit' });
    }
  }
  return map;
}

function findCardEl(uid) {
  return document.querySelector(`.battle [data-uid="${uid}"]`);
}

function floatText(target, text, kind) {
  if (!target) return;
  const rect = target.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = `fx-float ${kind}`;
  el.textContent = text;
  el.style.left = `${rect.left + rect.width / 2}px`;
  el.style.top = `${rect.top + rect.height * 0.28}px`;
  document.body.append(el);
  setTimeout(() => el.remove(), 900);
}

function slashAt(target) {
  if (!target) return;
  const rect = target.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'fx-slash';
  el.style.left = `${rect.left + rect.width / 2}px`;
  el.style.top = `${rect.top + rect.height / 2}px`;
  document.body.append(el);
  setTimeout(() => el.remove(), 420);
}

export function playBattleFx(prev, next, action = null) {
  if (!prev || !next || reducedMotion()) return;
  const before = unitMap(prev);
  const after = unitMap(next);
  const battle = document.querySelector('.battle');

  if (action?.type === 'attack') {
    const attacker = findCardEl(action.attackerUid);
    const target = findCardEl(action.targetUid);
    attacker?.classList.add('fx-lunge');
    target?.classList.add('fx-hit');
    slashAt(target);
    setTimeout(() => {
      attacker?.classList.remove('fx-lunge');
      target?.classList.remove('fx-hit');
    }, 420);
  }

  if (action?.type === 'play') {
    battle?.classList.add('fx-play');
    setTimeout(() => battle?.classList.remove('fx-play'), 280);
  }

  let leaderHit = false;
  for (const [uid, oldUnit] of before) {
    const now = after.get(uid);
    const el = findCardEl(uid);
    if (!now) {
      floatText(el, '退場', 'death');
      continue;
    }
    const delta = now.hp - oldUnit.hp;
    if (delta < 0) {
      floatText(el, String(delta), 'damage');
      el?.classList.add('fx-hit');
      setTimeout(() => el?.classList.remove('fx-hit'), 420);
      if (now.kind === 'leader') leaderHit = true;
    } else if (delta > 0) {
      floatText(el, `+${delta}`, 'heal');
      el?.classList.add('fx-heal');
      setTimeout(() => el?.classList.remove('fx-heal'), 420);
    }
  }

  if (leaderHit) {
    battle?.classList.add('fx-shake');
    setTimeout(() => battle?.classList.remove('fx-shake'), 320);
  }
}
