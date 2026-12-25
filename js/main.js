/** 画面操作と、MkMk Street と同じホスト権威の通信。 */

import { APP_VERSION } from './version.js';
import { AUTO_CONFIRM_MS, autoConfirmButtonLabel, autoConfirmDefault } from './auto-confirm.js';
import { layoutMobileBattle, visibleBattleFrame } from './battle-layout.js';
import { logTextParts } from './log-text.js';
import { PATCH_NOTES } from './patch-notes.js';
import {
  claimMailboxMail,
  deleteMailboxMail,
  deliverMailboxMails,
  listMailboxMails,
  mailboxNoticeCount,
  openMailboxMail,
} from './mailbox.js';
import { createNet, createNetFromConnection, createPresence } from './net.js';
import {
  addFriend,
  formatFriendCode,
  hasFriend,
  normalizeFriendCode,
  listFriends,
  myFriendCode,
  rememberRemoteName,
  removeFriend,
  renameFriend,
} from './friends.js';
import {
  catalogCards,
  CARD_TYPES,
  STARTER_DECKS,
  offlineDecks,
  characterCards,
  effectSummary,
  cardMatchesQuery,
  sortCards,
  getCard,
  TEXT_TERMS,
  keywordLabel,
  keywordSummary,
  keywordText,
  cardKeywordEntries,
  hasCardKeyword,
  cardTextParts,
} from './cards.js';
import {
  PACKS,
  SHOP_PACKS,
  cardMatchesPack,
  applyTrade,
  validateTradeOffer,
  validateTradeReceive,
  buyPack,
  chooseStarterDeck,
  cpuOpponentDecks,
  getActiveDeck,
  getFoeDeck,
  grantApologyStonesOnce,
  grantDueDailyPacks,
  loadActiveDeckId,
  loadCollection,
  loadDecks,
  loadFoeDeckId,
  loadPlayerName,
  openOwnedPacks,
  ownedCount,
  packCards,
  MAX_PACK_OPEN,
  tradeableCount,
  surplusTradeCards,
  OFFLINE_WIN_STONES,
  rewardMultiplayer,
  rewardOfflineWin,
  unownedCardIdsFromDeck,
  saveActiveDeckId,
  saveDecks,
  saveFoeDeckId,
  savePlayerName,
  validateDeck,
} from './collection.js';
import {
  formatWinRate,
  loadMatchRecords,
  recordMatchResult,
  summarizeMatchBucket,
} from './records.js';
import {
  applyAction,
  attackBlockReason,
  canUnitAttack,
  canUseCounterNow,
  canUseHandCard,
  createMatch,
  effectiveCost,
  legalAttackTargets,
  listLegalTargets,
  restoreState,
  shouldHoldEndTurn,
  viewForSeat,
} from './engine.js';
import { nextAiAction } from './ai.js';
import { combatCues, isMuted, playCues, playSfx, setMuted, unlockSfx } from './sfx.js';
import { playBattleFx } from './fx.js';

const REJOIN_KEY = 'tanaka.rejoin';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const app = {
  mode: null,
  net: null,
  presence: null,
  presenceError: '',
  pendingInvite: null,
  inviting: false,
  friendMatch: false,
  friendCode: '',
  editingFriendCode: '',
  game: null,
  localSeat: 0,
  viewingSeat: 0,
  localName: '',
  lobbyPlayers: [],
  selectedHandUid: null,
  selectedAttacker: null,
  pendingPlay: null,
  pendingChoice: null,
  graveView: null,
  collectionFilter: 'all',
  collectionPackFilter: 'all',
  collectionQuery: '',
  collectionSort: 'default',
  collectionOrder: 'asc',
  collectionOwnedOnly: false,
  shopPackId: '',
  shopPackFilter: 'all',
  shopOpenUid: '',
  deckFilter: 'all',
  deckPackFilter: 'all',
  deckQuery: '',
  deckSort: 'default',
  deckOrder: 'asc',
  deckOwnedOnly: false,
  tradePackFilter: 'all',
  lobbyTab: 'prep',
  leaderQuery: '',
  leaderSort: 'default',
  leaderOrder: 'asc',
  editingDeck: null,
  deckLeave: null,
  aiTimer: null,
  autoConfirm: false,
  autoConfirmTimer: null,
  autoConfirmKey: '',
  endTurnHeld: false,
  endTurnKey: '',
  hotseatReady: true,
  inspectIds: [],
  inspectIndex: 0,
  inspectExtra: {},
  inspectReturn: null,
  lastAction: null,
  handoffSeat: null,
  pendingLobbyDeckId: null,
  outcomeShown: false,
  mulliganUids: [],
  lookTakeIndex: null,
  lookBottomOrder: [],
  rewardGranted: false,
  lastReward: null,
  openingPack: null,
  openReturn: 'screen-title',
  pendingDailyOpen: false,
  apologyNotice: false,
  mailboxMailId: null,
  tradeDraft: { cards: {}, stones: 0 },
  tradeMine: null,
  tradeTheirs: null,
  tradeMineAccepted: false,
  tradeTheirsAccepted: false,
  tradeFoeOwned: null,
};

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.hidden = true; }, 2200);
}

function leaderStampText(player) {
  const name = getCard(player?.leader?.cardId)?.name || '';
  const stem = name.replace(/さん$/, '');
  return stem.slice(0, 2) || '印';
}

function renderCostMeter(root, player) {
  root.replaceChildren();
  const max = player.maxCost || 0;
  const left = player.cost || 0;
  const spent = Math.max(0, max - left);
  const stamp = leaderStampText(player);
  for (let i = 0; i < max; i++) {
    const pip = document.createElement('span');
    pip.className = `cost-pip ${i < left ? 'ready' : 'spent'}`;
    pip.title = i < left ? '残りコスト' : '使用済みコスト';
    pip.textContent = stamp;
    root.append(pip);
  }
  const label = document.createElement('span');
  label.className = 'cost-readout';
  label.textContent = `残り${left} / 最大${max} / 使用${spent}`;
  root.append(label);
}

async function refreshApp() {
  const button = $('#btn-update');
  button.disabled = true;
  button.textContent = '更新しています';
  deliverMailboxMails();
  try {
    if (navigator.serviceWorker) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
    }
    if (window.caches) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch (_) { /* 保存領域が使えなくても読み直しは続ける */ }
  const url = new URL(location.href);
  url.searchParams.set('u', String(Date.now()));
  location.replace(url.href);
}

const battleViewportQuery = window.matchMedia('(max-width: 800px)');
const BATTLE_VIEW_VARS = [
  '--vv-top',
  '--vv-left',
  '--vv-width',
  '--vv-height',
  '--safe-top',
  '--safe-right',
  '--safe-bottom',
  '--safe-left',
  '--battle-card-w',
  '--battle-card-h',
  '--battle-hand-w',
  '--battle-hand-h',
  '--battle-gap',
  '--battle-unit-gap',
  '--battle-foe-hand',
];

function readSafeArea() {
  const probe = $('#safe-area-probe');
  if (!probe) {
    return {
      top: 0, right: 0, bottom: 0, left: 0,
      maxTop: 0, maxRight: 0, maxBottom: 0, maxLeft: 0,
    };
  }
  const style = getComputedStyle(probe);
  return {
    top: parseFloat(style.paddingTop) || 0,
    right: parseFloat(style.paddingRight) || 0,
    bottom: parseFloat(style.paddingBottom) || 0,
    left: parseFloat(style.paddingLeft) || 0,
    maxTop: parseFloat(style.marginTop) || 0,
    maxRight: parseFloat(style.marginRight) || 0,
    maxBottom: parseFloat(style.marginBottom) || 0,
    maxLeft: parseFloat(style.marginLeft) || 0,
  };
}

function readProbeSize(selector) {
  const probe = $(selector);
  if (!probe) return { width: 0, height: 0 };
  const rect = probe.getBoundingClientRect();
  return { width: rect.width, height: rect.height };
}

function readViewportUnitSize() {
  return readProbeSize('#viewport-size-probe');
}

function readSmallViewportSize() {
  return readProbeSize('#viewport-small-probe');
}

function battleContentBox(screen) {
  const rect = screen.getBoundingClientRect();
  const style = getComputedStyle(screen);
  return {
    top: rect.top + (parseFloat(style.paddingTop) || 0),
    bottom: rect.bottom - (parseFloat(style.paddingBottom) || 0),
  };
}

function battleBottomOverflow(screen) {
  const box = battleContentBox(screen);
  const nodes = [
    screen.querySelector('.battle-bottom'),
    screen.querySelector('#btn-end-turn'),
    ...screen.querySelectorAll('#me-hand .card'),
  ];
  let overflow = 0;
  for (const node of nodes) {
    if (!node) continue;
    overflow = Math.max(overflow, node.getBoundingClientRect().bottom - box.bottom);
  }
  return overflow;
}

function clearBattleViewport(screen) {
  for (const name of BATTLE_VIEW_VARS) screen.style.removeProperty(name);
  screen.classList.remove('battle-roomy');
}

function syncBattleViewport() {
  const screen = $('#screen-battle');
  if (!screen) return;
  if (!screen.classList.contains('active') || !battleViewportQuery.matches) {
    clearBattleViewport(screen);
    return;
  }
  const view = window.visualViewport;
  const safe = readSafeArea();
  const unit = readViewportUnitSize();
  const small = readSmallViewportSize();
  const frame = visibleBattleFrame({
    visualTop: view?.offsetTop || 0,
    visualLeft: view?.offsetLeft || 0,
    visualWidth: view?.width || window.innerWidth,
    visualHeight: view?.height || window.innerHeight,
    layoutWidth: window.innerWidth,
    layoutHeight: window.innerHeight,
    clientWidth: document.documentElement.clientWidth,
    clientHeight: document.documentElement.clientHeight,
    unitWidth: unit.width,
    unitHeight: unit.height,
    smallWidth: small.width,
    smallHeight: small.height,
    safeTop: safe.top,
    safeRight: safe.right,
    safeBottom: safe.bottom,
    safeLeft: safe.left,
    safeMaxTop: safe.maxTop,
    safeMaxRight: safe.maxRight,
    safeMaxBottom: safe.maxBottom,
    safeMaxLeft: safe.maxLeft,
  });
  screen.style.setProperty('--vv-top', `${frame.top}px`);
  screen.style.setProperty('--vv-left', `${frame.left}px`);
  screen.style.setProperty('--vv-width', `${frame.width}px`);
  screen.style.setProperty('--vv-height', `${frame.height}px`);
  screen.style.setProperty('--safe-top', `${frame.padTop}px`);
  screen.style.setProperty('--safe-right', `${frame.padRight}px`);
  screen.style.setProperty('--safe-bottom', `${frame.padBottom}px`);
  screen.style.setProperty('--safe-left', `${frame.padLeft}px`);

  const battle = screen.querySelector('.battle');
  const topBar = screen.querySelector('.battle-top');
  const bottomBar = screen.querySelector('.battle-bottom');
  if (!battle || !topBar || !bottomBar) return;

  const applyLayout = (contentHeight) => {
    const layout = layoutMobileBattle({
      contentWidth: battle.clientWidth,
      contentHeight,
      chromeTop: topBar.getBoundingClientRect().height,
      chromeBottom: bottomBar.getBoundingClientRect().height,
      foeHand: 36,
      gap: 4,
      lanePadX: 4,
      lanePadY: 4,
      unitGap: 4,
      handCount: $('#me-hand')?.children.length || 1,
    });
    screen.style.setProperty('--battle-card-w', `${layout.cardW}px`);
    screen.style.setProperty('--battle-card-h', `${layout.cardH}px`);
    screen.style.setProperty('--battle-hand-w', `${layout.handW}px`);
    screen.style.setProperty('--battle-hand-h', `${layout.handH}px`);
    screen.style.setProperty('--battle-gap', `${layout.gap}px`);
    screen.style.setProperty('--battle-unit-gap', `${layout.unitGap}px`);
    screen.style.setProperty('--battle-foe-hand', `${layout.foeHand}px`);
    screen.classList.toggle('battle-roomy', layout.mode === 'roomy');
    return layout;
  };

  applyLayout(battle.clientHeight);
  const overflow = battleBottomOverflow(screen);
  if (overflow > 1) applyLayout(Math.max(0, battle.clientHeight - overflow));
  placeTargetPrompt();
}

function scheduleBattleViewport() {
  requestAnimationFrame(() => {
    syncBattleViewport();
    requestAnimationFrame(syncBattleViewport);
  });
}

function showScreen(id) {
  $$('.screen').forEach((el) => el.classList.toggle('active', el.id === id));
  document.body.classList.toggle('battle-lock', id === 'screen-battle');
  if (id !== 'screen-battle') {
    setBattleLogOpen(false);
    app.graveView = null;
    const graveOverlay = $('#grave-overlay');
    if (graveOverlay) graveOverlay.hidden = true;
  }
  if (location.hash) history.replaceState(null, '', `${location.pathname}${location.search}`);
  window.scrollTo(0, 0);
  if (id === 'screen-battle') scheduleBattleViewport();
  else syncBattleViewport();
}

function setBattleLogOpen(open) {
  const screen = $('#screen-battle');
  if (!screen) return;
  screen.classList.toggle('log-open', !!open);
  const button = $('#btn-battle-log');
  if (button) button.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) {
    const logEl = $('#battle-log');
    if (logEl) logEl.scrollTop = logEl.scrollHeight;
  }
}

function renderPatchNotes() {
  $('#patch-notes-current').textContent = `現在のバージョン v${APP_VERSION}`;
  const root = $('#patch-notes-list');
  root.replaceChildren();
  for (const note of PATCH_NOTES) {
    const article = document.createElement('article');
    article.className = 'patch-note';
    const meta = document.createElement('p');
    meta.className = 'patch-meta';
    meta.textContent = `v${note.version}　${note.date}`;
    const title = document.createElement('h3');
    title.textContent = note.title;
    const list = document.createElement('ul');
    for (const item of note.items) {
      const li = document.createElement('li');
      li.textContent = item;
      list.append(li);
    }
    article.append(meta, title, list);
    root.append(article);
  }
}

function openPatchNotes() {
  renderPatchNotes();
  showScreen('screen-patch-notes');
}

function playerName() {
  const name = ($('#player-name').value || '').trim() || 'プレイヤー';
  savePlayerName(name === 'プレイヤー' && !($('#player-name').value || '').trim() ? '' : name);
  app.localName = name;
  return name;
}

function effectNames(card) {
  return (card.effects || []).map((effect) => effect.name).filter(Boolean).join('・');
}

function effectTexts(card) {
  return (card.effects || []).map((effect) => effect.text).filter(Boolean).join('');
}

function leaderEffectNames(card) {
  return (card.leaderEffects || []).map((effect) => effect.name).filter(Boolean).join('・');
}

function leaderEffectTexts(card) {
  return (card.leaderEffects || []).map((effect) => effect.text).filter(Boolean).join('');
}

function faceRole(extra = {}, cardId = '') {
  if (extra.role !== 'leader' && extra.role !== 'unit') return '';
  if (extra.roleCardId && cardId && extra.roleCardId !== cardId) return '';
  return extra.role;
}

function keywordTexts(card) {
  return cardKeywordEntries(card)
    .filter((kw) => kw.id !== 'first_block')
    .map((kw) => keywordText(kw))
    .filter(Boolean)
    .join('');
}

function cardFaceText(card, extra = {}) {
  if (faceRole(extra, card.id) === 'leader') {
    const names = leaderEffectNames(card);
    if (extra.inspect || extra.compact) return names;
    return leaderEffectTexts(card) || names;
  }
  const keywords = keywordSummary(card);
  const effects = card.effects || [];
  if (extra.inspect) return effectNames(card) || card.text || '';
  if (extra.compact) return effectNames(card) || '';
  const texts = effectTexts(card);
  if (texts) return texts;
  if (keywords) return card.text || keywordTexts(card);
  return card.text || effectSummary(card) || '';
}

function formatStatDelta(delta) {
  if (!Number.isFinite(delta) || delta === 0) return '';
  const text = delta > 0 ? `(+${delta})` : `(${delta})`;
  const tone = delta > 0 ? 'up' : 'down';
  return `<span class="stat-delta ${tone}">${text}</span>`;
}

function statTitle(label, delta) {
  if (!Number.isFinite(delta) || delta === 0) return '';
  const text = delta > 0 ? `(+${delta})` : `(${delta})`;
  return ` title="${label}${text}"`;
}

function baseCombatStats(card, kind) {
  if (kind === 'leader') {
    return {
      atk: card.leaderAtk ?? card.atk ?? 0,
      hp: card.leaderHp ?? card.hp ?? 0,
    };
  }
  return {
    atk: card.atk ?? 0,
    hp: card.hp ?? 0,
  };
}

const CARD_TYPE_ICONS = {
  character: '<svg class="card-type-icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="3.8" r="2.7"/><path d="M2.4 14.4c.6-3.6 2.7-5.4 5.6-5.4s5 1.8 5.6 5.4z"/></svg>',
  speech: '<svg class="card-type-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.6 6.2h2.6L11.4 2.4v11.2L4.2 9.8H1.6z"/><path d="M4.2 9.8v2.8c0 .9.8 1.5 1.6 1.3l1.1-.3"/><path d="M12.6 4.8c1 .9 1.6 2 1.6 3.2s-.6 2.3-1.6 3.2"/></svg>',
  equipment: '<svg class="card-type-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.3 13.7 3.3v4.6c0 3.5-2.3 6-5.7 7.2C4.6 13.9 2.3 11.4 2.3 7.9V3.3z"/></svg>',
  field: '<svg class="card-type-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.4 14.5V1.8"/><path d="M3.4 2.2h9.4L10.6 5.3l2.2 3.1H3.4z"/></svg>',
};

function cardTypeMark(card, asLeader) {
  const typeLabel = CARD_TYPES[card.type] || '';
  const label = asLeader ? 'リーダー' : typeLabel;
  const icon = CARD_TYPE_ICONS[card.type] || '';
  return `<span class="card-type" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">${icon}<span class="card-type-label">${escapeHtml(label)}</span></span>`;
}

function cardEl(card, extra = {}) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `card ${card?.type || ''} ${extra.className || ''}`.trim();
  if (!card) {
    btn.classList.add('hidden-card');
    btn.textContent = '裏';
    return btn;
  }
  const asLeader = faceRole(extra, card.id) === 'leader';
  const effects = asLeader ? (card.leaderEffects || []) : (card.effects || []);
  const keywords = asLeader ? '' : unitKeywordSummary(card, extra.grantedKeywords);
  const names = asLeader ? leaderEffectNames(card) : effectNames(card);
  const face = cardFaceText(card, extra);
  const atkDelta = extra.atkDelta ?? 0;
  const hpDelta = extra.hpDelta ?? 0;
  const faceAtk = extra.atk ?? (asLeader ? (card.leaderAtk ?? card.atk) : card.atk);
  const faceHp = extra.hp ?? (asLeader ? card.leaderHp : card.hp);
  const faceMaxHp = extra.maxHp ?? faceHp;
  btn.dataset.cardId = card.id;
  btn.innerHTML = `
    <div class="card-top"><span>${extra.cost ?? card.cost}</span>${cardTypeMark(card, asLeader)}</div>
    <div class="card-name">${escapeHtml(card.name)}</div>
    ${keywords ? `<div class="card-keywords">${escapeHtml(keywords)}</div>` : ''}
    ${extra.compact || extra.inspect ? '' : (names ? `<div class="card-effect-name">${escapeHtml(names)}</div>` : '')}
    <div class="${effects.length || keywords ? 'card-effect-text' : 'card-plain'}">${cardTextHtml(face)}</div>
    <div class="card-bottom">
      ${card.type === 'character' ? `<span class="stat-atk"${statTitle('攻撃力', atkDelta)}>${faceAtk}${formatStatDelta(atkDelta)}</span><span class="stat-hp"${statTitle('体力', hpDelta)}>${Math.max(0, faceHp)}/${faceMaxHp}${formatStatDelta(hpDelta)}</span>` : '<span></span>'}
      ${card.type === 'character' && !asLeader && extra.showLeaderHp ? `<span>L${card.leaderHp} 攻${card.leaderAtk ?? card.atk}</span>` : ''}
    </div>
    ${extra.equipName ? `<div class="equip-line">装備：${escapeHtml(extra.equipName)}</div>` : ''}
  `;
  if (!extra.inspect) bindCardInspect(btn, card.id, extra);
  bindTokenLinks(btn);
  return btn;
}

function unitKeywordSummary(card, granted = []) {
  const extra = [];
  for (const id of granted || []) {
    if (!id || hasCardKeyword(card, id)) continue;
    extra.push(keywordLabel({ id }));
  }
  return [keywordSummary(card), ...extra].filter(Boolean).join('・');
}

function cardTextHtml(text) {
  return cardTextParts(text).map((part) => {
    if (part.tokenId) {
      return `<span class="token-link" role="button" tabindex="0" data-token-id="${escapeHtml(part.tokenId)}">${escapeHtml(part.text)}</span>`;
    }
    if (part.termId) {
      return `<span class="token-link term-link" role="button" tabindex="0" data-term-id="${escapeHtml(part.termId)}">${escapeHtml(part.text)}</span>`;
    }
    return escapeHtml(part.text);
  }).join('');
}

function fillCardText(el, text) {
  el.innerHTML = cardTextHtml(text);
  bindTokenLinks(el);
}

function bindTokenLinks(root) {
  for (const link of root.querySelectorAll('.token-link')) {
    const open = (event) => {
      event.preventDefault();
      event.stopPropagation();
      openTokenInspect(link.dataset.tokenId);
    };
    link.addEventListener('click', open);
    link.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') open(event);
    });
    link.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openTokenInspect(link.dataset.tokenId);
    });
  }
  for (const link of root.querySelectorAll('.term-link')) {
    const open = (event) => {
      event.preventDefault();
      event.stopPropagation();
      openTermInspect(link.dataset.termId, link.textContent);
    };
    link.addEventListener('click', open);
    link.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') open(event);
    });
    link.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openTermInspect(link.dataset.termId, link.textContent);
    });
  }
}

function openTermInspect(termId, label) {
  const term = TEXT_TERMS.find((item) => item.text === label) || TEXT_TERMS.find((item) => item.id === termId);
  if (!term) return;
  $('#term-title').textContent = term.title;
  $('#term-text').textContent = term.body;
  $('#term-overlay').hidden = false;
}

function closeTermInspect() {
  $('#term-overlay').hidden = true;
}

function openTokenInspect(tokenId) {
  const card = getCard(tokenId);
  if (!card?.token) return;
  if (!$('#inspect-overlay').hidden && app.inspectIds[app.inspectIndex] !== tokenId) {
    app.inspectReturn = {
      cardId: app.inspectIds[app.inspectIndex],
      extra: app.inspectExtra,
    };
  }
  openCardInspect(tokenId, { inspectIds: [tokenId], showLeaderHp: card.type === 'character', keepReturn: true });
}

function bindCardInspect(el, cardId, extra = {}) {
  el.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    event.stopPropagation();
    openCardInspect(cardId, extra);
  });
}

function inspectableIds(filter = 'all') {
  return catalogCards().filter((card) => filter === 'all' || card.type === filter).map((card) => card.id);
}

function visibleCards(filter, query, sort, order, packFilter = 'all') {
  const list = catalogCards().filter((card) => (
    (filter === 'all' || card.type === filter)
    && cardMatchesPack(card, packFilter)
    && cardMatchesQuery(card, query)
  ));
  return sortCards(list, sort, order);
}

function ownedVisibleCards(filter, query, sort, order, ownedOnly, packFilter = 'all') {
  const cards = visibleCards(filter, query, sort, order, packFilter);
  if (!ownedOnly) return cards;
  const collection = loadCollection();
  return cards.filter((card) => ownedCount(collection, card.id) > 0);
}

function renderPackFilters(root, current, onPick) {
  if (!root) return;
  root.replaceChildren();
  for (const [id, label] of [['all', 'すべて'], ...SHOP_PACKS.map((pack) => [pack.id, pack.shortName || pack.name])]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.classList.toggle('active', current === id);
    button.onclick = () => onPick(id);
    root.append(button);
  }
}

function openCardInspect(cardId, extra = {}) {
  if (!extra.keepReturn) app.inspectReturn = null;
  const ids = extra.inspectIds?.length ? extra.inspectIds : [cardId];
  const index = Math.max(0, ids.indexOf(cardId));
  app.inspectIds = ids;
  app.inspectIndex = index;
  app.inspectExtra = extra;
  renderInspect();
}

function stepInspect(delta) {
  if ($('#inspect-overlay').hidden || app.inspectIds.length < 2) return;
  const next = (app.inspectIndex + delta + app.inspectIds.length) % app.inspectIds.length;
  app.inspectIndex = next;
  renderInspect();
}

function renderInspect() {
  const cardId = app.inspectIds[app.inspectIndex];
  const extra = app.inspectExtra || {};
  const card = getCard(cardId);
  if (!card) return;
  const overlay = $('#inspect-overlay');
  const holder = $('#inspect-card');
  const role = faceRole(extra, card.id);
  holder.replaceChildren(cardEl(card, {
    ...extra,
    role,
    inspect: true,
    compact: false,
    showLeaderHp: card.type === 'character' && role !== 'unit',
  }));
  $('#inspect-title').textContent = card.name;
  const box = $('#inspect-effects');
  box.replaceChildren();
  const rows = [];
  const unitInactive = role === 'leader';
  const leaderInactive = role === 'unit';
  for (const kw of cardKeywordEntries(card)) {
    if (kw.id === 'first_block') continue;
    rows.push({
      name: keywordLabel(kw),
      text: keywordText(kw),
      inactive: unitInactive,
      note: unitInactive ? 'リーダーのときは適用されません。' : '',
    });
  }
  for (const id of extra.grantedKeywords || []) {
    if (!id || cardKeywordEntries(card).some((kw) => kw.id === id)) continue;
    rows.push({
      name: keywordLabel({ id }),
      text: keywordText({ id }),
      inactive: unitInactive,
      note: unitInactive ? 'リーダーのときは適用されません。' : '',
    });
  }
  for (const effect of card.effects || []) {
    rows.push({
      name: effect.name,
      text: effect.text,
      inactive: unitInactive,
      note: unitInactive ? 'リーダーのときは適用されません。' : '',
    });
  }
  if (role === 'leader' && card.type === 'character') {
    rows.push({
      name: '人物の数値',
      text: `攻撃力${card.atk}、体力${card.hp}。`,
      inactive: true,
      note: 'リーダーのときは適用されません。',
    });
  }
  for (const effect of card.leaderEffects || []) {
    rows.push({
      name: `リーダー時・${effect.name}`,
      text: effect.text,
      inactive: leaderInactive,
      note: leaderInactive ? '人物のときは適用されません。' : '',
    });
  }
  if (card.type === 'character') {
    rows.push({
      name: 'リーダー時の数値',
      text: `攻撃力${card.leaderAtk ?? card.atk}、体力${card.leaderHp}。`,
      inactive: leaderInactive,
      note: leaderInactive ? '人物のときは適用されません。' : '',
    });
  }
  if (!rows.length) {
    const p = document.createElement('p');
    fillCardText(p, card.text || '効果はありません。');
    box.append(p);
  } else {
    for (const row of rows) {
      const div = document.createElement('div');
      div.className = row.inactive ? 'inspect-effect is-inactive' : 'inspect-effect';
      const name = document.createElement('strong');
      name.textContent = row.inactive ? `${row.name}（未適用）` : row.name;
      const text = document.createElement('span');
      fillCardText(text, row.text);
      div.append(name, text);
      if (row.note) {
        const note = document.createElement('span');
        note.className = 'inactive-note';
        note.textContent = row.note;
        div.append(note);
      }
      box.append(div);
    }
    if (card.text) {
      const note = document.createElement('p');
      note.className = role === 'leader' ? 'hint is-inactive' : 'hint';
      fillCardText(note, role === 'leader' ? `${card.text}（未適用。リーダーのときは適用されません。）` : card.text);
      box.append(note);
    }
  }
  if (extra.equipId) {
    const equip = getCard(extra.equipId);
    if (equip) {
      const block = document.createElement('div');
      block.className = 'inspect-equip';
      const title = document.createElement('strong');
      title.textContent = `装備：${equip.name}`;
      block.append(title);
      const equipRows = [];
      for (const kw of cardKeywordEntries(equip)) {
        if (kw.id === 'first_block') continue;
        equipRows.push({ name: keywordLabel(kw), text: keywordText(kw) });
      }
      for (const effect of equip.effects || []) equipRows.push(effect);
      if (!equipRows.length) {
        const p = document.createElement('p');
        fillCardText(p, equip.text || '効果はありません。');
        block.append(p);
      } else {
        for (const row of equipRows) {
          const div = document.createElement('div');
          div.className = 'inspect-effect';
          const name = document.createElement('strong');
          name.textContent = row.name;
          const text = document.createElement('span');
          fillCardText(text, row.text);
          div.append(name, text);
          block.append(div);
        }
      }
      box.append(block);
    }
  }
  const many = app.inspectIds.length > 1;
  $('#btn-inspect-prev').disabled = !many;
  $('#btn-inspect-next').disabled = !many;
  $('#btn-inspect-prev').classList.toggle('is-idle', !many);
  $('#btn-inspect-next').classList.toggle('is-idle', !many);
  $('#btn-inspect-close').textContent = app.inspectReturn ? '戻る' : '閉じる';
  renderInspectLeaderButton(card);
  overlay.hidden = false;
  scheduleAutoConfirm(currentView());
}

function deckEditorActive() {
  return !!app.editingDeck && !!document.querySelector('#screen-deck')?.classList.contains('active');
}

function canSetInspectLeader(card) {
  if (!deckEditorActive() || !card || card.type !== 'character' || card.token) return false;
  return card.id === app.editingDeck.leaderId || ownedCount(loadCollection(), card.id) > 0;
}

function renderInspectLeaderButton(card) {
  const button = $('#btn-inspect-leader');
  if (!button) return;
  const allowed = canSetInspectLeader(card);
  button.hidden = !allowed;
  if (!allowed) return;
  const already = card.id === app.editingDeck.leaderId;
  button.textContent = already ? 'リーダーです' : 'リーダーにする';
  button.disabled = already;
}

function setInspectLeader() {
  const cardId = app.inspectIds[app.inspectIndex];
  const card = getCard(cardId);
  if (!canSetInspectLeader(card)) return;
  if (cardId === app.editingDeck.leaderId) return;
  app.editingDeck.leaderId = cardId;
  app.editingDeck.cards = app.editingDeck.cards.filter((id) => id !== cardId);
  renderDeckEditor();
  renderInspect();
  toast(`${card.name}をリーダーにしました`);
}

function closeCardInspect() {
  if (app.inspectReturn) {
    const previous = app.inspectReturn;
    app.inspectReturn = null;
    openCardInspect(previous.cardId, previous.extra || {});
    return;
  }
  $('#inspect-overlay').hidden = true;
  scheduleAutoConfirm(currentView());
}

function renderLog(entries) {
  const logEl = $('#battle-log');
  logEl.replaceChildren();
  for (const entry of entries) {
    const row = document.createElement('div');
    appendLogText(row, entry);
    logEl.append(row);
  }
  logEl.scrollTop = logEl.scrollHeight;
}

function appendLogText(row, entry) {
  const cards = entry.cards || [];
  if (!cards.length) {
    row.textContent = entry.text || '';
    return;
  }
  for (const part of logTextParts(entry.text, cards)) {
    if (!part.card) {
      row.append(part.text);
      continue;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'log-card';
    if (part.card.seat === app.viewingSeat) btn.classList.add('ally');
    else if (part.card.seat === 0 || part.card.seat === 1) btn.classList.add('enemy');
    btn.textContent = part.card.name;
    btn.onclick = () => openCardInspect(part.card.id, { inspectIds: cards.map((card) => card.id) });
    row.append(btn);
  }
}

function escapeHtml(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function unitButton(state, seat, unit, kind) {
  const card = getCard(unit.cardId);
  const hp = unit.hp;
  const maxHp = unit.maxHp;
  const base = card ? baseCombatStats(card, kind) : { atk: unit.atk ?? 0, hp: maxHp ?? 0 };
  const el = cardEl(card, {
    atk: unit.atk,
    hp,
    maxHp,
    atkDelta: (unit.atk ?? base.atk) - base.atk,
    hpDelta: (maxHp ?? base.hp) - base.hp,
    compact: true,
    role: kind,
    equipName: unit.equip ? getCard(unit.equip.cardId)?.name : '',
    equipId: unit.equip?.cardId || '',
    grantedKeywords: unit.grantedKeywords || [],
    className: `${kind === 'leader' ? 'leader-card' : ''} ${seat === app.viewingSeat ? 'side-ally' : 'side-enemy'}`.trim(),
  });
  el.dataset.uid = unit.uid;
  const mine = seat === app.viewingSeat;
  if (mine && app.game?.phase === 'main' && app.game.active === seat && canUnitAttack(state, seat, unit.uid) && canControl()) {
    el.classList.add('ready');
  }
  if (app.selectedAttacker === unit.uid) el.classList.add('selected');
  if (isTargetable(unit.uid)) el.classList.add('targetable');
  else if (boardPickActive()) el.classList.add('untargetable');
  el.onclick = () => onBoardClick(unit.uid, seat);
  return el;
}

function isTargetable(uid) {
  if (app.game?.phase === 'leader_choice' && canControl()) {
    if (app.game.pending?.type === 'ally_buff' || app.game.pending?.mode === 'unit') {
      return (app.game.pending.targets || []).includes(uid);
    }
  }
  if (app.pendingPlay) return (app.pendingPlay.targets || []).includes(uid);
  if (app.selectedAttacker) {
    return legalAttackTargets(app.game, app.viewingSeat, app.selectedAttacker).includes(uid);
  }
  return false;
}

function boardPickActive() {
  if (app.pendingPlay?.targets?.length) return true;
  if (app.selectedAttacker) return true;
  return app.game?.phase === 'leader_choice' && canControl()
    && (app.game.pending?.type === 'ally_buff' || app.game.pending?.mode === 'unit');
}

function mulliganSeat() {
  if (app.mode === 'local') return app.viewingSeat;
  if (app.mode === 'cpu' || app.mode === 'offline') return 0;
  return app.localSeat;
}

function canControl() {
  if (!app.game || app.game.phase === 'over') return false;
  if (app.mode === 'local' && !app.hotseatReady) return false;
  if (app.game.phase === 'mulligan') {
    const seat = mulliganSeat();
    return !app.game.players[seat]?.mulliganReady;
  }
  if (app.game.phase === 'look' || app.game.phase === 'leader_choice') {
    const chooser = app.game.pending?.seat;
    if (app.mode === 'cpu' || app.mode === 'offline') return chooser === 0;
    if (app.mode === 'local') return chooser === app.viewingSeat;
    if (app.mode === 'host' || app.mode === 'guest') return chooser === app.localSeat;
    return false;
  }
  if (app.mode === 'cpu' || app.mode === 'offline') {
    if (app.game.phase === 'confirm') return app.game.pending?.responder === 0;
    return app.game.active === 0;
  }
  if (app.mode === 'local') return true;
  if (app.mode === 'host' || app.mode === 'guest') {
    if (app.game.phase === 'confirm') return app.game.pending?.responder === app.localSeat;
    return app.game.active === app.localSeat;
  }
  return false;
}

function currentView() {
  if (!app.game) return null;
  if (app.mode === 'guest') return app.game;
  return viewForSeat(app.game, app.viewingSeat);
}

function renderBattle() {
  const state = currentView();
  if (!state) return;
  const me = app.viewingSeat;
  const foe = 1 - me;
  const mine = state.players[me];
  const theirs = state.players[foe];

  $('#me-name').textContent = mine.name;
  $('#foe-name').textContent = theirs.name;
  $('#me-meta').textContent = battleMeta(mine);
  $('#foe-meta').textContent = battleMeta(theirs);
  renderCostMeter($('#me-cost'), mine);
  renderCostMeter($('#foe-cost'), theirs);
  $('#turn-label').textContent = state.phase === 'over'
    ? '試合終了'
    : state.phase === 'mulligan'
      ? '手札の確認'
      : state.phase === 'confirm'
        ? (state.pending?.responder === me ? '確認中' : '相手の確認待ち')
        : state.phase === 'look'
          ? '山札の確認'
          : state.phase === 'leader_choice'
            ? 'リーダー効果の対象を選ぶ'
            : `${state.players[state.active].name}のターン`;

  const meLeader = $('#me-leader');
  const foeLeader = $('#foe-leader');
  meLeader.replaceChildren(unitButton(state, me, mine.leader, 'leader'));
  foeLeader.replaceChildren(unitButton(state, foe, theirs.leader, 'leader'));

  fillUnits($('#me-units'), state, me, mine.board);
  fillUnits($('#foe-units'), state, foe, theirs.board);

  const field = $('#field-slot');
  field.replaceChildren();
  if (state.field) {
    field.append(cardEl(getCard(state.field.cardId), {
      compact: true,
      className: state.field.owner === app.viewingSeat ? 'side-ally' : 'side-enemy',
    }));
  } else {
    const empty = document.createElement('div');
    empty.className = 'empty-slot';
    empty.innerHTML = 'フィールド<br>なし';
    field.append(empty);
  }

  const meHand = $('#me-hand');
  meHand.replaceChildren();
  for (const held of mine.hand) {
    const card = getCard(held.cardId);
    const shownCost = card ? effectiveCost(state, me, card, held.uid) : 0;
    const el = cardEl(card, { className: 'side-ally', role: card?.type === 'character' ? 'unit' : '', cost: shownCost });
    el.dataset.uid = held.uid;
    if (app.pendingPlay?.handUids?.includes(held.uid)) {
      el.classList.add('playable', 'pickable');
    }
    if (state.phase === 'leader_choice' && state.pending?.mode === 'hand' && (state.pending.targets || []).includes(held.uid) && canControl()) {
      el.classList.add('playable', 'pickable');
    }
    const playable = canControl() && canUseHandCard(state, me, held.uid);
    if (playable) el.classList.add('playable');
    else if (card) el.classList.add('unusable');
    if (app.selectedHandUid === held.uid) el.classList.add('selected');
    el.onclick = () => onHandClick(held);
    meHand.append(el);
  }

  const foeHand = $('#foe-hand');
  foeHand.replaceChildren();
  const hiddenCount = theirs.handCount ?? theirs.hand.length;
  for (let i = 0; i < hiddenCount; i++) {
    const hidden = cardEl(null);
    hidden.classList.add('side-enemy');
    foeHand.append(hidden);
  }

  renderLog([...(state.log || [])].reverse());
  if (state.phase === 'over') showOutcome(state);
  const endTurnKey = `${state.turn}:${state.active}:${state.phase}`;
  if (app.endTurnKey !== endTurnKey) {
    app.endTurnKey = endTurnKey;
    app.endTurnHeld = false;
  }
  $('#btn-end-turn').disabled = !(canControl() && state.phase === 'main' && state.active === me);
  $('#btn-cancel').hidden = !(app.selectedHandUid || app.selectedAttacker || app.pendingPlay || app.pendingChoice);
  const skipTarget = $('#btn-skip-target');
  if (skipTarget) skipTarget.hidden = true;
  renderTargetPrompt(state);
  renderPlayChoice();
  renderGraveButtons(mine, theirs);
  renderGrave();

  renderCounter(state);
  renderMulligan(state);
  renderLook(state);
  renderAutoConfirmButton();
  scheduleAutoConfirm(state);
  scheduleBattleViewport();
}

function renderLook(state) {
  const overlay = $('#look-overlay');
  if (!overlay) return;
  const mine = state.phase === 'look' && state.pending?.type === 'look' && state.pending.seat === app.viewingSeat && canControl();
  overlay.hidden = !mine;
  if (!mine) {
    app.lookTakeIndex = null;
    app.lookBottomOrder = [];
    return;
  }
  const cards = state.pending.cards || [];
  if (app.lookTakeIndex != null && (app.lookTakeIndex < 0 || app.lookTakeIndex >= cards.length)) {
    app.lookTakeIndex = null;
    app.lookBottomOrder = [];
  }
  const remain = cards.map((_, index) => index).filter((index) => index !== app.lookTakeIndex);
  if (app.lookTakeIndex != null && remain.length === 1) app.lookBottomOrder = [...remain];
  app.lookBottomOrder = app.lookBottomOrder.filter((index) => remain.includes(index));
  const box = $('#look-cards');
  box.replaceChildren();
  cards.forEach((cardId, index) => {
    const wrap = document.createElement('div');
    const el = cardEl(getCard(cardId), { className: 'side-ally' });
    if (index === app.lookTakeIndex) el.classList.add('look-take');
    const order = app.lookBottomOrder.indexOf(index);
    if (order >= 0) el.classList.add('look-bottom');
    el.onclick = () => {
      if (app.lookTakeIndex == null || app.lookTakeIndex === index) {
        app.lookTakeIndex = app.lookTakeIndex === index ? null : index;
        app.lookBottomOrder = [];
      } else if (app.lookBottomOrder.includes(index)) {
        app.lookBottomOrder = app.lookBottomOrder.filter((item) => item !== index);
      } else {
        app.lookBottomOrder = [...app.lookBottomOrder, index];
      }
      renderLook(currentView());
    };
    wrap.append(el);
    const label = document.createElement('span');
    label.className = 'look-order';
    label.textContent = index === app.lookTakeIndex
      ? '手札に加える'
      : order >= 0
        ? `下から${order + 1}番目`
        : '選ぶ';
    wrap.append(label);
    box.append(wrap);
  });
  const ready = app.lookTakeIndex != null && app.lookBottomOrder.length === Math.max(0, cards.length - 1);
  $('#btn-look-confirm').disabled = !ready;
  $('#look-text').textContent = app.lookTakeIndex == null
    ? '手札に加えるカードを1枚選んでください。'
    : '残りを、山札の下へ戻す順番で選んでください。先に選んだカードが、より下になります。';
}

function renderMulligan(state) {
  const overlay = $('#mulligan-overlay');
  if (state.phase !== 'mulligan' || (app.mode === 'local' && !app.hotseatReady)) {
    overlay.hidden = true;
    return;
  }
  const seat = mulliganSeat();
  const player = state.players[seat];
  const waiting = !!player?.mulliganReady;
  const reviewing = !!player?.mulliganDone && !waiting;
  overlay.hidden = false;
  $('#mulligan-text').textContent = waiting
    ? '相手の引き直しを待っています。'
    : reviewing
      ? '引き直した手札です。この手札で始めます。'
      : '戻すカードを選んでください。選んだ枚数だけ引き直せます。引き直しは1度だけです。';
  const box = $('#mulligan-cards');
  box.replaceChildren();
  $('#btn-mulligan-redraw').hidden = waiting || reviewing;
  $('#btn-mulligan-keep').hidden = waiting;
  if (waiting) return;
  const selected = new Set(app.mulliganUids);
  for (const held of player.hand || []) {
    const card = getCard(held.cardId);
    const el = cardEl(card, { className: 'side-ally', role: card?.type === 'character' ? 'unit' : '' });
    el.dataset.uid = held.uid;
    if (!reviewing && selected.has(held.uid)) el.classList.add('mulligan-pick');
    el.onclick = reviewing ? null : () => {
      if (selected.has(held.uid)) app.mulliganUids = app.mulliganUids.filter((uid) => uid !== held.uid);
      else app.mulliganUids = [...app.mulliganUids, held.uid];
      renderMulligan(currentView());
    };
    box.append(el);
  }
}

function fillUnits(root, state, seat, board) {
  root.replaceChildren();
  for (let i = 0; i < 5; i++) {
    if (board[i]) root.append(unitButton(state, seat, board[i], 'unit'));
    else {
      const empty = document.createElement('div');
      empty.className = 'empty-slot';
      empty.textContent = '空き';
      root.append(empty);
    }
  }
}

function confirmKey(state) {
  if (state?.phase !== 'confirm' || !state.pending) return '';
  const cards = (state.pending.cards || []).map((item) => (typeof item === 'string' ? item : item?.id)).join(',');
  const stack = (state.pending.stack || []).map((item) => item?.cardId || '').join(',');
  return `${state.turn}:${state.pending.actor}:${state.pending.responder}:${state.pending.notice || ''}:${cards}:${stack}`;
}

function clearAutoConfirmTimer() {
  clearTimeout(app.autoConfirmTimer);
  app.autoConfirmTimer = null;
}

function renderAutoConfirmButton() {
  const button = $('#btn-auto-confirm');
  if (!button) return;
  button.setAttribute('aria-pressed', app.autoConfirm ? 'true' : 'false');
  button.classList.toggle('is-on', app.autoConfirm);
  button.classList.toggle('is-off', !app.autoConfirm);
  button.textContent = autoConfirmButtonLabel(app.autoConfirm);
  button.title = app.autoConfirm
    ? '自動確認はオンです。押すとオフになります。'
    : '自動確認はオフです。押すとオンになります。';
  const hint = $('#counter-hint');
  if (!hint) return;
  hint.textContent = app.autoConfirm
    ? '自動確認がオンです。1秒後に閉じます。カード名をクリックすると詳細を見られます。'
    : '確認を押すまで、この画面は閉じません。カード名をクリックすると詳細を見られます。';
}

function scheduleAutoConfirm(state) {
  const overlay = $('#counter-overlay');
  const inspectOpen = !$('#inspect-overlay')?.hidden;
  const graveOpen = !$('#grave-overlay')?.hidden;
  const ready = !!(
    app.autoConfirm
    && overlay
    && !overlay.hidden
    && state?.phase === 'confirm'
    && state.pending?.responder === app.viewingSeat
    && canControl()
    && !app.pendingPlay
    && !app.pendingChoice
    && !inspectOpen
    && !graveOpen
  );
  if (!ready) {
    clearAutoConfirmTimer();
    return;
  }
  const key = confirmKey(state);
  if (app.autoConfirmKey === key && app.autoConfirmTimer) return;
  clearAutoConfirmTimer();
  app.autoConfirmKey = key;
  app.autoConfirmTimer = setTimeout(() => {
    app.autoConfirmTimer = null;
    if (!app.autoConfirm || !app.game) return;
    const view = currentView();
    if (view?.phase !== 'confirm' || view.pending?.responder !== app.viewingSeat) return;
    if (app.pendingPlay || app.pendingChoice) return;
    if (!$('#counter-overlay') || $('#counter-overlay').hidden) return;
    if (!$('#inspect-overlay')?.hidden || !$('#grave-overlay')?.hidden) return;
    sendAction({ type: 'pass_confirm' });
  }, AUTO_CONFIRM_MS);
}

function renderWaitConfirm(state) {
  const overlay = $('#wait-confirm-overlay');
  if (!overlay) return;
  const waiting = state.phase === 'confirm' && state.pending?.responder !== app.viewingSeat;
  overlay.hidden = !waiting;
  if (!waiting) return;
  const responder = state.players[state.pending.responder];
  $('#wait-confirm-text').textContent = `${responder?.name || '相手'}の確認を待っています。`;
}

function renderCounter(state) {
  const overlay = $('#counter-overlay');
  const mine = app.viewingSeat;
  const targeting = !!(app.pendingPlay?.targets?.length || app.pendingPlay?.handUids || app.pendingChoice?.optionalAsk);
  const need = state.phase === 'confirm' && state.pending?.responder === mine && canControl() && !targeting;
  overlay.hidden = !need;
  renderWaitConfirm(state);
  if (!need) return;
  const top = state.pending.stack?.at(-1);
  const topCard = top ? getCard(top.cardId) : null;
  const notice = topCard
    ? `${state.pending.notice || '相手の行動'}。カウンターできる発言があれば使えます。`
    : (state.pending.notice || '相手の行動を確認してください。');
  const rawCards = [
    ...(state.pending.cards || []),
    ...(state.pending.stack || []).map((item) => ({ id: item.cardId, seat: item.seat })),
  ];
  const seen = new Set();
  const cards = [];
  for (const item of rawCards) {
    const id = typeof item === 'string' ? item : item?.id;
    const card = getCard(id);
    if (!card) continue;
    const seat = typeof item === 'object' && (item.seat === 0 || item.seat === 1) ? item.seat : state.pending.actor;
    const key = `${card.id}:${seat}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cards.push({ id: card.id, name: card.name, seat });
  }
  const text = $('#counter-text');
  text.replaceChildren();
  appendLogText(text, { text: notice, cards });
  const box = $('#counter-cards');
  box.replaceChildren();
  if (!canUseCounterNow(state, mine) && !(state.pending.stack || []).length) return;
  const hand = state.players[mine].hand;
  for (const held of hand) {
    const card = getCard(held.cardId);
    if (card?.timing !== 'counter') continue;
    const shownCost = effectiveCost(state, mine, card, held.uid);
    const el = cardEl(card, { className: 'side-ally', role: card?.type === 'character' ? 'unit' : '', cost: shownCost });
    const usable = canUseHandCard(state, mine, held.uid);
    if (usable) el.classList.add('playable', 'pickable');
    else el.classList.add('unusable');
    el.onclick = () => {
      if (!usable) {
        toast('今はこのカウンターを使えません');
        playSfx('error');
        return;
      }
      continuePlay({ uid: held.uid, cardId: held.cardId });
    };
    box.append(el);
  }
}

function battleMeta(player) {
  const graveCount = player.grave?.length ?? 0;
  const base = ` HP ${Math.max(0, player.leader.hp)}  山札 ${player.deckCount ?? player.deck.length}  手札 ${player.handCount ?? player.hand.length}  墓地 ${graveCount}`;
  let text = base;
  if (player.clamorVisible) text += `  喧噪 ${player.clamor ?? 0}`;
  if (player.scrapVisible) text += `  スクラップ ${player.scrap ?? 0}`;
  return text;
}

function renderGraveButtons(mine, theirs) {
  const meBtn = $('#btn-me-grave');
  const foeBtn = $('#btn-foe-grave');
  if (meBtn) meBtn.textContent = `墓地 ${mine.grave?.length ?? 0}`;
  if (foeBtn) foeBtn.textContent = `墓地 ${theirs.grave?.length ?? 0}`;
}

function openGrave(seat, pick = null) {
  if (app.graveView?.pick && !pick) return;
  app.graveView = { seat, pick };
  renderGrave();
  scheduleAutoConfirm(currentView());
}

function closeGrave() {
  const picking = !!app.graveView?.pick;
  app.graveView = null;
  const overlay = $('#grave-overlay');
  if (overlay) overlay.hidden = true;
  if (picking) clearSelection();
  else scheduleAutoConfirm(currentView());
}

function renderGrave() {
  const overlay = $('#grave-overlay');
  if (!overlay) return;
  const view = app.graveView;
  const state = currentView();
  if (!view || !state) {
    overlay.hidden = true;
    return;
  }
  const player = state.players[view.seat];
  const grave = player?.grave || [];
  overlay.hidden = false;
  $('#grave-title').textContent = `${player?.name || '墓地'}の墓地`;
  const pickCard = view.pick ? getCard(view.pick.cardId) : null;
  const pickType = pickCard?.needsGraveEquip ? 'equipment' : 'speech';
  $('#grave-hint').textContent = view.pick
    ? (pickType === 'equipment' ? '入った順に並んでいます。戻す装備を選んでください。' : '入った順に並んでいます。戻す発言を選んでください。')
    : '入った順に並んでいます。カードを押すと詳細を見られます。';
  const list = $('#grave-list');
  list.replaceChildren();
  list.scrollLeft = 0;
  if (!grave.length) {
    const empty = document.createElement('p');
    empty.className = 'grave-empty';
    empty.textContent = '墓地にカードはありません。';
    list.append(empty);
    return;
  }
  grave.forEach((cardId, index) => {
    const card = getCard(cardId);
    const row = document.createElement('div');
    row.className = 'grave-row';
    const order = document.createElement('span');
    order.className = 'grave-order';
    order.textContent = String(index + 1);
    const el = cardEl(card, { compact: true, className: view.seat === app.viewingSeat ? 'side-ally' : 'side-enemy' });
    const allowed = !!view.pick && card?.type === pickType;
    if (allowed) el.classList.add('pickable');
    el.onclick = () => openCardInspect(cardId, {
      inspectIds: grave,
      className: view.seat === app.viewingSeat ? 'side-ally' : 'side-enemy',
    });
    row.append(order, el);
    if (view.pick) {
      const pick = document.createElement('button');
      pick.type = 'button';
      pick.className = 'btn small';
      pick.textContent = allowed ? '戻す' : '対象外';
      pick.disabled = !allowed;
      pick.onclick = () => {
        if (!allowed || !view.pick) return;
        const next = { ...view.pick, graveIndex: index, graveId: cardId };
        app.graveView = null;
        overlay.hidden = true;
        continuePlay(next);
      };
      row.append(pick);
    }
    list.append(row);
  });
}

function playPayload(pending, extra = {}) {
  return {
    type: 'play',
    uid: pending.uid,
    targetUid: extra.targetUid || pending.targetUid || null,
    choice: extra.choice || pending.choice || null,
    handUid: extra.handUid || pending.handUid || null,
    graveId: extra.graveId || pending.graveId || null,
    graveIndex: Number.isInteger(extra.graveIndex) ? extra.graveIndex : (Number.isInteger(pending.graveIndex) ? pending.graveIndex : null),
  };
}

function continuePlay(pending) {
  const state = currentView();
  const card = getCard(pending.cardId);
  const choice = card?.choices?.find((item) => item.id === pending.choice);
  if (card?.choices?.length && !pending.choice) {
    app.pendingChoice = pending;
    app.pendingPlay = pending;
    app.selectedHandUid = pending.uid;
    renderBattle();
    return;
  }
  const need = choice?.needsTarget || card?.needsTarget;
  if (card?.optionalTarget && !pending.optionalDecided && !pending.targetUid && !pending.skipTarget) {
    app.pendingChoice = { ...pending, optionalAsk: true };
    app.pendingPlay = pending;
    app.selectedHandUid = pending.uid;
    renderBattle();
    return;
  }
  if (need && !pending.targetUid && !pending.skipTarget) {
    const targets = listLegalTargets(app.game, app.viewingSeat, card.id, pending.choice || null);
    if (card.type !== 'character' && !targets.length) {
      if (!card.optionalTarget) {
        toast('対象がいません');
        clearSelection();
        return;
      }
    }
    if (targets.length) {
      app.pendingPlay = { ...pending, targets };
      app.selectedHandUid = pending.uid;
      renderBattle();
      return;
    }
  }
  if (card?.needsHandSpeech && !pending.handUid) {
    const handUids = state.players[app.viewingSeat].hand
      .filter((item) => item.uid !== pending.uid && getCard(item.cardId)?.type === 'speech')
      .map((item) => item.uid);
    if (handUids.length) {
      app.pendingPlay = { ...pending, handUids, pick: 'speech' };
      app.selectedHandUid = pending.uid;
      renderBattle();
      return;
    }
  }
  if (choice?.needsHand && !pending.handUid) {
    const handUids = state.players[app.viewingSeat].hand
      .filter((item) => item.uid !== pending.uid)
      .map((item) => item.uid);
    if (!handUids.length) {
      toast('捨てる手札がありません');
      clearSelection();
      return;
    }
    app.pendingPlay = { ...pending, handUids, pick: 'discard' };
    app.selectedHandUid = pending.uid;
    renderBattle();
    return;
  }
  if (card?.needsGraveSpeech && !Number.isInteger(pending.graveIndex)) {
    const grave = state.players[app.viewingSeat].grave || [];
    const hasSpeech = grave.some((id) => getCard(id)?.type === 'speech');
    if (!hasSpeech) {
      toast('戻せる発言がありません');
      clearSelection();
      return;
    }
    app.pendingPlay = pending;
    app.selectedHandUid = pending.uid;
    openGrave(app.viewingSeat, pending);
    renderBattle();
    return;
  }
  if (card?.needsGraveEquip && !Number.isInteger(pending.graveIndex)) {
    const grave = state.players[app.viewingSeat].grave || [];
    const hasEquip = grave.some((id) => getCard(id)?.type === 'equipment');
    if (hasEquip) {
      app.pendingPlay = pending;
      app.selectedHandUid = pending.uid;
      openGrave(app.viewingSeat, pending);
      renderBattle();
      return;
    }
  }
  if (card?.needsHandField && !pending.handUid) {
    const handUids = state.players[app.viewingSeat].hand
      .filter((item) => item.uid !== pending.uid && getCard(item.cardId)?.type === 'field')
      .map((item) => item.uid);
    if (!handUids.length) {
      toast('出せるフィールドがありません');
      clearSelection();
      return;
    }
    app.pendingPlay = { ...pending, handUids, pick: 'field' };
    app.selectedHandUid = pending.uid;
    renderBattle();
    return;
  }
  if (card?.needsHandEquip && !pending.handUid) {
    const handUids = state.players[app.viewingSeat].hand
      .filter((item) => item.uid !== pending.uid && getCard(item.cardId)?.type === 'equipment')
      .map((item) => item.uid);
    if (!handUids.length) {
      toast('下げる装備がありません');
      clearSelection();
      return;
    }
    app.pendingPlay = { ...pending, handUids, pick: 'equip' };
    app.selectedHandUid = pending.uid;
    renderBattle();
    return;
  }
  app.pendingPlay = null;
  app.pendingChoice = null;
  app.selectedHandUid = null;
  sendAction(playPayload(pending));
}

function placeTargetPrompt() {
  const prompt = $('#target-prompt');
  const screen = $('#screen-battle');
  if (!prompt || prompt.hidden) return;
  const battle = screen?.querySelector('.battle');
  const topBar = screen?.querySelector('.battle-top');
  const battleTop = battle?.getBoundingClientRect().top || 0;
  const topBottom = topBar?.getBoundingClientRect().bottom || battleTop;
  prompt.style.top = `${Math.round(topBottom - battleTop + 4)}px`;
}

function renderTargetPrompt(state) {
  const prompt = $('#target-prompt');
  const screen = $('#screen-battle');
  if (!prompt) return;
  const picking = boardPickActive() || !!app.pendingPlay?.handUids || !!app.pendingPlay?.pick;
  screen?.classList.toggle('picking-target', picking);
  if (!picking) {
    prompt.hidden = true;
    prompt.textContent = '';
    prompt.style.top = '';
    return;
  }
  prompt.hidden = false;
  placeTargetPrompt();
  const card = app.pendingPlay ? getCard(app.pendingPlay.cardId) : null;
  const countering = state?.phase === 'confirm';
  const top = state?.pending?.stack?.at(-1);
  const topCard = top ? getCard(top.cardId) : null;
  if (app.pendingPlay?.handUids) {
    prompt.textContent = app.pendingPlay.pick === 'discard'
      ? `「${card?.name || 'カード'}」で捨てる手札を選んでください。`
      : `「${card?.name || 'カード'}」で使う手札を選んでください。`;
    return;
  }
  if (app.selectedAttacker) {
    prompt.textContent = '攻撃する相手を選んでください。選べる相手は点線が点滅しています。';
    return;
  }
  if (state?.phase === 'leader_choice') {
    prompt.textContent = state.pending?.prompt
      || (state.pending?.type === 'ally_buff'
        ? '声かけする味方を選んでください。選べる人物は点線が点滅しています。'
        : '対象を選んでください。');
    return;
  }
  if (countering) {
    const against = topCard ? `「${topCard.name}」への返しです。` : '確認中です。';
    prompt.textContent = `${against}「${card?.name || 'カウンター'}」の対象を選んでください。選べるカードは点線が点滅しています。`;
    return;
  }
  prompt.textContent = `「${card?.name || 'カード'}」の対象を選んでください。選べるカードは点線が点滅しています。`;
}

function renderPlayChoice() {
  const overlay = $('#play-choice-overlay');
  if (!overlay) return;
  if (app.game?.phase === 'leader_choice' && app.game.pending?.type === 'leader_pick' && canControl()) {
    const pending = app.game.pending;
    overlay.hidden = false;
    const title = $('#play-choice-title');
    const box = $('#play-choice-actions');
    box.replaceChildren();
    title.textContent = pending.prompt || 'リーダー効果';
    if (pending.mode === 'optional') {
      const useBtn = document.createElement('button');
      useBtn.type = 'button';
      useBtn.className = 'btn primary';
      useBtn.textContent = '使う';
      useBtn.onclick = () => sendAction({ type: 'leader_optional', use: true });
      const skipBtn = document.createElement('button');
      skipBtn.type = 'button';
      skipBtn.className = 'btn';
      skipBtn.textContent = '使わない';
      skipBtn.onclick = () => sendAction({ type: 'leader_optional', use: false });
      box.append(useBtn, skipBtn);
      return;
    }
    if (pending.mode === 'grave') {
      const mine = app.game.players[pending.seat];
      for (const index of pending.targets || []) {
        const cardId = mine?.grave?.[index];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn';
        btn.textContent = getCard(cardId)?.name || '装備';
        btn.onclick = () => sendAction({ type: 'leader_grave', graveIndex: index });
        box.append(btn);
      }
      return;
    }
    overlay.hidden = pending.mode !== 'optional' && pending.mode !== 'grave';
    return;
  }
  const pending = app.pendingChoice;
  if (!pending) {
    overlay.hidden = true;
    return;
  }
  overlay.hidden = false;
  const title = $('#play-choice-title');
  const box = $('#play-choice-actions');
  box.replaceChildren();
  if (pending.optionalAsk) {
    const card = getCard(pending.cardId);
    title.textContent = `「${card?.name || 'カード'}」の効果を使いますか`;
    const useBtn = document.createElement('button');
    useBtn.type = 'button';
    useBtn.className = 'btn primary';
    useBtn.textContent = '使う';
    useBtn.onclick = () => {
      const next = { ...pending, optionalAsk: false, optionalDecided: true };
      app.pendingChoice = null;
      continuePlay(next);
    };
    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'btn';
    skipBtn.textContent = '使わない';
    skipBtn.onclick = () => {
      const next = { ...pending, optionalAsk: false, optionalDecided: true, skipTarget: true, targets: null };
      app.pendingChoice = null;
      app.pendingPlay = null;
      continuePlay(next);
    };
    box.append(useBtn, skipBtn);
    return;
  }
  if (pending.graves) {
    title.textContent = '戻す発言を選ぶ';
    for (const id of pending.graves) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      btn.textContent = getCard(id)?.name || id;
      btn.onclick = () => {
        const next = { ...pending, graveId: id };
        app.pendingChoice = null;
        continuePlay(next);
      };
      box.append(btn);
    }
    return;
  }
  title.textContent = '効果を選ぶ';
  const card = getCard(pending.cardId);
  for (const choice of card?.choices || []) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = choice.label;
    btn.onclick = () => {
      const next = { uid: pending.uid, cardId: pending.cardId, choice: choice.id };
      app.pendingChoice = null;
      continuePlay(next);
    };
    box.append(btn);
  }
}

function onHandClick(held) {
  if (!canControl()) return;
  const state = currentView();
  const card = getCard(held.cardId);
  if (!card) return;
  if (state.phase === 'leader_choice' && state.pending?.mode === 'hand') {
    if (!(state.pending.targets || []).includes(held.uid)) {
      toast('そのカードは選べません');
      return;
    }
    sendAction({ type: 'leader_hand', handUid: held.uid });
    return;
  }
  if (app.pendingPlay?.handUids) {
    if (!app.pendingPlay.handUids.includes(held.uid)) {
      toast('そのカードは選べません');
      return;
    }
    const pending = { ...app.pendingPlay, handUid: held.uid, handUids: null };
    app.pendingPlay = null;
    continuePlay(pending);
    return;
  }
  if (state.phase === 'confirm') {
    if (card.timing === 'counter') continuePlay({ uid: held.uid, cardId: held.cardId });
    return;
  }
  if (state.phase === 'look' || state.phase === 'leader_choice') return;
  app.selectedAttacker = null;
  continuePlay({ uid: held.uid, cardId: card.id });
}

function onBoardClick(uid, seat) {
  if (!canControl() || !app.game) return;
  if (app.game.phase === 'leader_choice' && (app.game.pending?.type === 'ally_buff' || app.game.pending?.mode === 'unit')) {
    if (!(app.game.pending.targets || []).includes(uid)) {
      toast('その対象は選べません');
      return;
    }
    sendAction({ type: 'leader_target', targetUid: uid });
    return;
  }
  if (app.pendingPlay) {
    if (!(app.pendingPlay.targets || []).includes(uid)) {
      toast('その対象は選べません');
      return;
    }
    const play = { ...app.pendingPlay, targetUid: uid, targets: null };
    app.pendingPlay = null;
    continuePlay(play);
    return;
  }
  if (app.selectedAttacker) {
    if (seat === app.viewingSeat) {
      if (!canUnitAttack(app.game, app.viewingSeat, uid)) {
        toast(attackBlockReason(app.game, app.viewingSeat, uid));
        return;
      }
      app.selectedAttacker = uid;
      renderBattle();
      return;
    }
    if (!legalAttackTargets(app.game, app.viewingSeat, app.selectedAttacker).includes(uid)) {
      toast('先に攻撃しなければならない人物がいます');
      return;
    }
    const attackerUid = app.selectedAttacker;
    app.selectedAttacker = null;
    sendAction({ type: 'attack', attackerUid, targetUid: uid });
    return;
  }
  if (seat === app.viewingSeat) {
    if (canUnitAttack(app.game, app.viewingSeat, uid)) {
      app.selectedAttacker = uid;
      renderBattle();
    } else {
      toast(attackBlockReason(app.game, app.viewingSeat, uid));
    }
  }
}

function clearSelection() {
  app.selectedHandUid = null;
  app.selectedAttacker = null;
  app.pendingPlay = null;
  app.pendingChoice = null;
  app.graveView = null;
  const graveOverlay = $('#grave-overlay');
  if (graveOverlay) graveOverlay.hidden = true;
  renderBattle();
}

function leaderChoiceFallback(state) {
  const pending = state?.pending || {};
  if (pending.mode === 'optional') return { type: 'leader_optional', use: false };
  if (pending.mode === 'hand') return { type: 'leader_hand', handUid: pending.targets?.[0] };
  if (pending.mode === 'grave') return { type: 'leader_grave', graveIndex: pending.targets?.[0] };
  return { type: 'leader_target', targetUid: pending.targets?.[0] };
}

function sendAction(action) {
  if (app.mode === 'guest') {
    const sent = app.net?.sendToHost({ type: 'action', action, seat: app.localSeat });
    if (!sent) toast('ホストに届きませんでした');
    return;
  }
  const seat = app.mode === 'host' ? app.localSeat
    : app.mode === 'local' ? app.viewingSeat
      : actingSeat();
  applyLocalAction(seat, action);
}

function actingSeat() {
  if (app.game?.phase === 'confirm') return app.game.pending.responder;
  if (app.game?.phase === 'look' || app.game?.phase === 'leader_choice') return app.game.pending.seat;
  return app.game?.active ?? 0;
}

function applyLocalAction(seat, action) {
  const result = applyAction(app.game, seat, action);
  if (!result.ok) {
    const reason = result.error === 'need_target' ? '対象を選んでください'
      : result.error === 'need_choice' ? '効果を選んでください'
        : result.error === 'need_hand' ? '手札を選んでください'
          : result.error === 'need_grave' ? '戻す発言を選んでください'
            : (result.error || 'できません');
    if (app.mode === 'host' && seat !== app.localSeat) {
      const guest = app.lobbyPlayers.find((p) => !p.isHost);
      if (guest) app.net.sendTo(guest.peerId, { type: 'reject', reason });
    } else {
      toast(reason);
      playSfx('error');
    }
    return;
  }
  playActionSfx(action, app.game, result.state);
  const prev = app.game;
  app.game = result.state;
  app.lastAction = action;
  app.selectedHandUid = null;
  app.selectedAttacker = null;
  app.pendingPlay = null;
  if (app.mode === 'local') maybeHandoff();
  syncHostState();
  renderBattle();
  playBattleFx(prev, app.game, action);
  scheduleAi();
  scheduleConfirm();
}

function playActionSfx(action, prev, next) {
  if (action?.type === 'play') {
    const top = next.pending?.stack?.at(-1);
    playSfx(top?.kind === 'counter' ? 'counter' : 'play');
  } else if (action?.type === 'end_turn') playSfx('turn');
  else if (action?.type === 'pass_confirm' || action?.type === 'pass_counter') playSfx('confirm');
  playCues(combatCues(prev, next, action));
}

function maybeHandoff() {
  if (app.mode !== 'local' || app.game.phase === 'over') return;
  let nextSeat = app.game.phase === 'confirm' ? app.game.pending.responder : app.game.active;
  if (app.game.phase === 'look' || app.game.phase === 'leader_choice') nextSeat = app.game.pending.seat;
  if (app.game.phase === 'mulligan') {
    const pendingSeat = app.game.players.findIndex((player) => !player.mulliganReady);
    if (pendingSeat < 0) return;
    nextSeat = pendingSeat;
  }
  if (nextSeat !== app.viewingSeat) {
    app.hotseatReady = false;
    app.handoffSeat = nextSeat;
    app.mulliganUids = [];
    $('#handoff-overlay').hidden = false;
    $('#mulligan-overlay').hidden = true;
    $('#handoff-text').textContent = `${app.game.players[nextSeat].name}に画面を渡してください。`;
  }
}

function scheduleAi() {
  clearTimeout(app.aiTimer);
  if (!app.game || app.game.phase === 'over') return;
  let seat = null;
  if (app.mode === 'cpu' || app.mode === 'offline') {
    if (app.game.phase === 'mulligan' && !app.game.players[1].mulliganReady) seat = 1;
    else if (app.game.phase === 'confirm' && app.game.pending.responder === 1) seat = 1;
    else if ((app.game.phase === 'look' || app.game.phase === 'leader_choice') && app.game.pending.seat === 1) seat = 1;
    else if (app.game.phase === 'main' && app.game.active === 1) seat = 1;
  }
  if (app.mode === 'host') {
    const cpuSeat = app.game.players.findIndex((p) => p.isCPU);
    if (cpuSeat >= 0) {
      if (app.game.phase === 'mulligan' && !app.game.players[cpuSeat].mulliganReady) seat = cpuSeat;
      else if (app.game.phase === 'confirm' && app.game.pending.responder === cpuSeat) seat = cpuSeat;
      else if ((app.game.phase === 'look' || app.game.phase === 'leader_choice') && app.game.pending.seat === cpuSeat) seat = cpuSeat;
      else if (app.game.phase === 'main' && app.game.active === cpuSeat) seat = cpuSeat;
    }
  }
  if (seat == null) return;
  app.aiTimer = setTimeout(() => {
    if (!app.game || app.game.phase === 'over') return;
    const fallback = app.game.phase === 'mulligan'
      ? (app.game.players[seat].mulliganDone ? { type: 'mulligan_confirm' } : { type: 'mulligan', uids: [] })
      : app.game.phase === 'confirm' ? { type: 'pass_confirm' }
        : app.game.phase === 'look' ? { type: 'look_resolve', takeIndex: 0, bottomOrder: (app.game.pending?.cards || []).map((_, index) => index).filter((index) => index !== 0) }
          : app.game.phase === 'leader_choice' ? leaderChoiceFallback(app.game)
            : { type: 'end_turn' };
    const action = nextAiAction(app.game, seat) || fallback;
    const before = app.game;
    applyLocalAction(seat, action);
    if (app.game === before && action.type !== fallback.type) applyLocalAction(seat, fallback);
  }, app.game.phase === 'confirm' ? 900 : 450);
}

function scheduleConfirm() {
  renderCounter(currentView());
}

function syncHostState() {
  if (app.mode !== 'host' || !app.net || !app.game) return;
  const guest = app.lobbyPlayers.find((p) => !p.isHost);
  if (!guest) return;
  app.net.sendTo(guest.peerId, { type: 'state', state: viewForSeat(app.game, 1), action: app.lastAction });
}

function startMatch({ mode, players, firstSeat = 0 }) {
  app.mode = mode;
  app.localSeat = mode === 'guest' ? 1 : 0;
  app.viewingSeat = app.localSeat;
  app.hotseatReady = mode !== 'local';
  app.autoConfirm = autoConfirmDefault(mode);
  app.autoConfirmKey = '';
  clearAutoConfirmTimer();
  app.game = createMatch({ players, firstSeat });
  app.endTurnHeld = false;
  app.endTurnKey = '';
  app.handoffSeat = null;
  app.lastAction = null;
  app.outcomeShown = false;
  app.rewardGranted = false;
  app.lastReward = null;
  app.mulliganUids = [];
  $('#handoff-overlay').hidden = true;
  $('#mulligan-overlay').hidden = true;
  $('#outcome-overlay').hidden = true;
  $('#btn-concede').hidden = false;
  $('#btn-battle-reconnect').hidden = true;
  closeCardInspect();
  setBattleLogOpen(false);
  showScreen('screen-battle');
  if (mode === 'local') {
    app.hotseatReady = false;
    app.handoffSeat = 0;
    $('#handoff-overlay').hidden = false;
    $('#handoff-text').textContent = `${app.game.players[0].name}が先手です。準備ができたら進めてください。`;
  }
  renderBattle();
  scheduleAi();
  scheduleConfirm();
}

function outcomeCopy(state) {
  const conceded = (state.log || []).some((l) => String(l.text).includes('投了'));
  if (state.winner == null) {
    return { kind: 'draw', title: '引き分け', text: '両者のリーダーが倒れました。' };
  }
  const winner = state.players[state.winner];
  const won = state.winner === app.viewingSeat;
  if (won) {
    return {
      kind: 'win',
      title: '勝利',
      text: conceded ? `${winner.name}の勝ちです。相手が投了しました。` : '相手リーダーの体力を0にしました。',
    };
  }
  return {
    kind: 'loss',
    title: '敗北',
    text: conceded ? '投了したため、あなたの負けです。' : '自分のリーダーの体力が0になりました。',
  };
}

function dismissBattleBlockers() {
  closeCardInspect();
  closeTermInspect();
  const grave = $('#grave-overlay');
  if (grave) grave.hidden = true;
  const look = $('#look-overlay');
  if (look) look.hidden = true;
  const choice = $('#play-choice-overlay');
  if (choice) choice.hidden = true;
  const counter = $('#counter-overlay');
  if (counter) counter.hidden = true;
  const waiting = $('#wait-confirm-overlay');
  if (waiting) waiting.hidden = true;
  setBattleLogOpen(false);
  const toastEl = $('#toast');
  if (toastEl) toastEl.hidden = true;
}

function showOutcome(state) {
  if (app.outcomeShown) return;
  app.outcomeShown = true;
  dismissBattleBlockers();
  const copy = outcomeCopy(state);
  const overlay = $('#outcome-overlay');
  const panel = $('#outcome-panel');
  panel.className = `outcome-panel ${copy.kind}`;
  $('#outcome-kicker').textContent = '試合終了';
  $('#outcome-title').textContent = copy.title;
  $('#outcome-text').textContent = copy.text;
  overlay.hidden = false;
  $('#btn-concede').hidden = true;
  $('#btn-end-turn').disabled = true;
  grantMatchReward(state, copy.kind);
  recordMatchResult(app.mode, copy.kind);
  renderMatchReward($('#outcome-reward'), { compact: true });
  $('#outcome-panel').classList.toggle('has-reward', !$('#outcome-reward').hidden);
  playSfx(copy.kind === 'win' ? 'win' : copy.kind === 'loss' ? 'loss' : 'confirm');
}

function showResult(state) {
  const copy = outcomeCopy(state);
  $('#result-title').textContent = copy.title;
  $('#result-text').textContent = copy.text;
  renderMatchReward($('#result-reward'));
  const resultPanel = $('#screen-result .panel');
  resultPanel.classList.toggle('wide', Boolean(app.lastReward?.cards?.length));
  const online = app.mode === 'host' || app.mode === 'guest';
  $('#btn-result-lobby').hidden = !online;
  $('#btn-result-title').className = online ? 'btn' : 'btn primary';
  showScreen('screen-result');
}

let tanakaStoneSeq = 0;
function tanakaStone() {
  const stone = document.createElement('span');
  const uid = `tanaka-stone-${++tanakaStoneSeq}`;
  stone.className = 'tanaka-stone';
  stone.setAttribute('aria-hidden', 'true');
  stone.innerHTML = `
    <svg viewBox="0 0 84 72" focusable="false">
      <defs>
        <linearGradient id="${uid}-face" x1="12%" y1="4%" x2="90%" y2="96%">
          <stop offset="0%" stop-color="#f8f2e8"/>
          <stop offset="34%" stop-color="#d8c9b4"/>
          <stop offset="72%" stop-color="#b09f8c"/>
          <stop offset="100%" stop-color="#7d6f61"/>
        </linearGradient>
        <linearGradient id="${uid}-side" x1="8%" y1="0%" x2="30%" y2="100%">
          <stop offset="0%" stop-color="#8d7e70"/>
          <stop offset="100%" stop-color="#3a332d"/>
        </linearGradient>
      </defs>
      <ellipse cx="44" cy="64" rx="26" ry="5.2" fill="rgba(32, 27, 23, 0.26)"/>
      <path d="M18 40c-2-14 10-26 24-24 12-6 30 1 33 16 6 12-2 26-18 29-18 6-36-3-39-21z" transform="translate(2.4 5.2)" fill="url(#${uid}-side)"/>
      <path d="M16 36c-2-15 11-27 26-25 13-6 31 2 34 17 5 13-4 27-20 30-18 5-37-4-40-22z" fill="url(#${uid}-face)" stroke="#5f5449" stroke-width="1.35"/>
      <path d="M24 20c7-8 17-10 25-6-11 1-18 7-22 15-3-2-4-5-3-9z" fill="rgba(255, 252, 246, 0.8)"/>
      <ellipse cx="58" cy="46" rx="7" ry="3.2" fill="rgba(62, 52, 44, 0.16)"/>
      <text x="44.4" y="39.4" text-anchor="middle" class="tanaka-stone-lip">田中</text>
      <text x="42.2" y="37.2" text-anchor="middle" class="tanaka-stone-carve">田中</text>
      <text x="41.5" y="36.5" text-anchor="middle" class="tanaka-stone-cut">田中</text>
    </svg>`;
  return stone;
}

function renderMatchReward(root, options = {}) {
  root.replaceChildren();
  const reward = app.mode === 'offline' || app.mode === 'host' || app.mode === 'guest' ? app.lastReward : null;
  const hasReward = Boolean(reward && (reward.stones > 0 || reward.cards.length || reward.converted.length));
  root.hidden = !hasReward;
  if (!hasReward) return;

  const heading = document.createElement('p');
  heading.className = 'match-reward-title';
  heading.textContent = '入手したもの';
  root.append(heading);

  if (reward.stones > 0) {
    const stoneRow = document.createElement('div');
    stoneRow.className = 'stone-reward';
    const pile = document.createElement('div');
    pile.className = 'stone-pile';
    const shown = Math.min(reward.stones, 6);
    for (let i = 0; i < shown; i++) pile.append(tanakaStone());
    const label = document.createElement('p');
    label.className = 'stone-reward-label';
    label.textContent = `田中石 ${reward.stones}個`;
    stoneRow.append(pile, label);
    root.append(stoneRow);
  }

  if (reward.cards.length) {
    const cardHeading = document.createElement('p');
    cardHeading.className = 'match-reward-cards-title';
    cardHeading.textContent = `カード ${reward.cards.length}枚`;
    root.append(cardHeading);
    if (!options.compact) {
      const grid = document.createElement('div');
      grid.className = 'card-grid compact reward-cards';
      const ids = reward.cards;
      for (const id of ids) {
        const card = getCard(id);
        const el = cardEl(card, { showLeaderHp: card.type === 'character', inspectIds: ids });
        el.onclick = () => openCardInspect(card.id, { inspectIds: ids, showLeaderHp: card.type === 'character' });
        grid.append(el);
      }
      root.append(grid);
    }
  }

  if (reward.converted.length) {
    const converted = document.createElement('p');
    converted.className = 'hint';
    converted.textContent = `所持上限のため、${reward.converted.length}枚は田中石に変わりました。`;
    root.append(converted);
  }
}

function matchInProgress() {
  return !!app.game && app.game.phase !== 'over';
}

function returnToLobby() {
  if (app.mode !== 'host' && app.mode !== 'guest') return;
  clearTimeout(app.aiTimer);
  clearAutoConfirmTimer();
  app.game = null;
  app.outcomeShown = false;
  app.rewardGranted = false;
  app.lastReward = null;
  app.mulliganUids = [];
  $('#outcome-overlay').hidden = true;
  $('#mulligan-overlay').hidden = true;
  $('#handoff-overlay').hidden = true;
  closeCardInspect();
  app.lobbyTab = 'prep';
  fillTitleDeckSelects();
  renderLobby();
  showScreen('screen-lobby');
  if (app.mode === 'host') {
    broadcastLobby();
    setLobbyStatus(app.lobbyPlayers.length >= 2
      ? '部屋に戻りました。デッキを変えて、もう一度対戦できます'
      : '相手が切断しました。同じ部屋で再接続できます');
    return;
  }
  app.net?.sendToHost({ type: 'return_lobby' });
  setLobbyStatus('部屋に戻りました。デッキを変えて、ホストの開始を待ちます');
}

function renderCollection() {
  const collection = loadCollection();
  $('#collection-note').textContent = '所持しているカードだけデッキに入れられます。同じカードは99枚まで持てます。デッキでは3枚までです。';
  const filters = $('#collection-filters');
  filters.replaceChildren();
  for (const [id, label] of [['all', 'すべて'], ...Object.entries(CARD_TYPES)]) {
    const b = document.createElement('button');
    b.textContent = label;
    b.classList.toggle('active', app.collectionFilter === id);
    b.onclick = () => { app.collectionFilter = id; renderCollection(); };
    filters.append(b);
  }
  renderPackFilters($('#collection-pack-filters'), app.collectionPackFilter, (id) => {
    app.collectionPackFilter = id;
    renderCollection();
  });
  $('#collection-owned-only').checked = app.collectionOwnedOnly;
  const cards = ownedVisibleCards(app.collectionFilter, app.collectionQuery, app.collectionSort, app.collectionOrder, app.collectionOwnedOnly, app.collectionPackFilter);
  const ids = cards.map((card) => card.id);
  $('#collection-empty').hidden = cards.length > 0;
  const grid = $('#collection-grid');
  grid.replaceChildren();
  for (const card of cards) {
    const el = cardEl(card, { showLeaderHp: card.type === 'character', inspectIds: ids });
    if (!ownedCount(collection, card.id)) el.classList.add('unowned');
    el.onclick = () => openCardInspect(card.id, { inspectIds: ids, showLeaderHp: card.type === 'character' });
    const count = document.createElement('div');
    count.className = 'hint';
    count.textContent = `所持 ${ownedCount(collection, card.id)}`;
    const wrap = document.createElement('div');
    wrap.append(el, count);
    grid.append(wrap);
  }
}

function currentDecks() {
  return loadDecks();
}

function openDeckEditor() {
  const decks = currentDecks();
  if (!decks.length) {
    showStarterScreen();
    return;
  }
  const active = decks.find((d) => d.id === loadActiveDeckId()) || decks[0];
  app.editingDeck = structuredClone(active);
  fillDeckSelect(decks);
  fillLeaderSelect();
  renderDeckEditor();
  showScreen('screen-deck');
}

function fillDeckSelect(decks) {
  const sel = $('#deck-select');
  sel.replaceChildren();
  for (const deck of decks) {
    const opt = document.createElement('option');
    opt.value = deck.id;
    opt.textContent = deckOptionLabel(deck);
    sel.append(opt);
  }
  sel.value = app.editingDeck.id;
}

function fillLeaderSelect() {
  const sel = $('#deck-leader');
  const selectedId = app.editingDeck.leaderId;
  const leaders = sortCards(
    characterCards().filter((card) => (card.id === selectedId || ownedCount(loadCollection(), card.id) > 0) && cardMatchesQuery(card, app.leaderQuery)),
    app.leaderSort,
    app.leaderOrder,
  );
  sel.replaceChildren();
  for (const card of leaders) {
    const opt = document.createElement('option');
    opt.value = card.id;
    opt.textContent = `${card.name}（攻${card.leaderAtk ?? card.atk} / 体${card.leaderHp}）`;
    sel.append(opt);
  }
  sel.value = selectedId;
}

function renderDeckEditor() {
  $('#deck-name').value = app.editingDeck.name;
  fillLeaderSelect();
  $('#deck-leader').value = app.editingDeck.leaderId;
  const check = validateDeck(app.editingDeck);
  const saved = currentDecks().some((deck) => deck.id === app.editingDeck.id);
  const inUse = loadActiveDeckId() === app.editingDeck.id;
  if (!saved) {
    $('#deck-status').textContent = check.ok
      ? 'まだ保存していません。このデッキで対戦できます。'
      : `まだ保存していません。${check.errors[0]}`;
  } else if (check.ok) {
    $('#deck-status').textContent = inUse ? '使用中です。このデッキで対戦できます。' : 'このデッキで対戦できます。';
  } else {
    $('#deck-status').textContent = `保存できます。${check.errors[0]}`;
  }
  $('#deck-count').textContent = String(app.editingDeck.cards.length);

  const filters = $('#deck-filters');
  filters.replaceChildren();
  for (const [id, label] of [['all', 'すべて'], ...Object.entries(CARD_TYPES)]) {
    const b = document.createElement('button');
    b.textContent = label;
    b.classList.toggle('active', app.deckFilter === id);
    b.onclick = () => { app.deckFilter = id; renderDeckEditor(); };
    filters.append(b);
  }
  renderPackFilters($('#deck-pack-filters'), app.deckPackFilter, (id) => {
    app.deckPackFilter = id;
    renderDeckEditor();
  });

  $('#deck-owned-only').checked = app.deckOwnedOnly;
  const catalog = $('#deck-catalog');
  catalog.replaceChildren();
  const collection = loadCollection();
  const deckCatalog = ownedVisibleCards(app.deckFilter, app.deckQuery, app.deckSort, app.deckOrder, app.deckOwnedOnly, app.deckPackFilter);
  const catalogIds = deckCatalog.map((card) => card.id);
  const inDeck = {};
  for (const id of app.editingDeck.cards) inDeck[id] = (inDeck[id] || 0) + 1;
  $('#deck-empty').hidden = deckCatalog.length > 0;
  for (const card of deckCatalog) {
    const el = cardEl(card, { showLeaderHp: card.type === 'character', inspectIds: catalogIds });
    const owned = ownedCount(collection, card.id);
    const deckCount = (inDeck[card.id] || 0) + (app.editingDeck.leaderId === card.id ? 1 : 0);
    if (!owned) el.classList.add('unowned');
    el.title = `所持 ${owned}　デッキ ${deckCount}`;
    el.onclick = () => addToDeck(card.id);
    const count = document.createElement('div');
    count.className = 'card-count';
    count.textContent = `所持 ${owned}　デッキ ${deckCount}`;
    const wrap = document.createElement('div');
    wrap.append(el, count);
    catalog.append(wrap);
  }

  renderDeckContents();
}

function deckEffectTags(card) {
  const tags = [];
  for (const kw of card.keywords || []) {
    if (kw.id === 'first_block') continue;
    tags.push(keywordLabel(kw));
  }
  for (const effect of card.effects || []) tags.push(effect.name);
  return tags;
}

function renderDeckContents() {
  const leader = getCard(app.editingDeck.leaderId);
  const leaderBox = $('#deck-leader-card');
  leaderBox.replaceChildren();
  if (leader) {
    const ids = [leader.id, ...new Set(app.editingDeck.cards)];
    const el = cardEl(leader, { role: 'leader', showLeaderHp: true, inspectIds: [leader.id] });
    el.onclick = () => openCardInspect(leader.id, { role: 'leader', inspectIds: [leader.id], showLeaderHp: true });
    leaderBox.append(el);
  }

  const counts = {};
  for (const id of app.editingDeck.cards) counts[id] = (counts[id] || 0) + 1;
  const uniqueCards = sortCards(
    Object.keys(counts).map((id) => getCard(id)).filter((card) => card && cardMatchesQuery(card, app.deckQuery)),
    app.deckSort,
    app.deckOrder,
  );
  const uniqueIds = uniqueCards.map((card) => card.id);
  const grid = $('#deck-cards');
  grid.replaceChildren();
  for (const card of uniqueCards) {
    const id = card.id;
    const wrap = document.createElement('div');
    wrap.className = 'deck-card';
    const el = cardEl(card, {
      role: card.type === 'character' ? 'unit' : '',
      showLeaderHp: card.type === 'character',
      inspectIds: uniqueIds,
    });
    el.title = 'クリックで1枚外す';
    el.onclick = () => {
      const idx = app.editingDeck.cards.lastIndexOf(id);
      if (idx >= 0) app.editingDeck.cards.splice(idx, 1);
      renderDeckEditor();
    };
    const badge = document.createElement('div');
    badge.className = 'deck-count';
    badge.textContent = `×${counts[id]}`;
    wrap.append(el, badge);
    grid.append(wrap);
  }

  const summary = $('#deck-summary');
  summary.replaceChildren();
  const typeCounts = { character: 0, speech: 0, equipment: 0, field: 0 };
  const curve = Array.from({ length: 10 }, () => 0);
  const tagCounts = {};
  for (const id of app.editingDeck.cards) {
    const card = getCard(id);
    if (!card) continue;
    typeCounts[card.type] = (typeCounts[card.type] || 0) + 1;
    curve[Math.min(9, card.cost || 0)] += 1;
    for (const tag of deckEffectTags(card)) tagCounts[tag] = (tagCounts[tag] || 0) + 1;
  }
  const types = document.createElement('p');
  types.className = 'hint';
  types.textContent = `人物${typeCounts.character} 発言${typeCounts.speech} 装備${typeCounts.equipment} フィールド${typeCounts.field}`;
  summary.append(types);

  const curveEl = document.createElement('div');
  curveEl.className = 'cost-curve';
  const max = Math.max(1, ...curve);
  curve.forEach((n, cost) => {
    const col = document.createElement('div');
    col.className = 'cost-curve-col';
    const bar = document.createElement('span');
    bar.style.height = `${Math.round((n / max) * 42)}px`;
    bar.title = `コスト${cost}: ${n}枚`;
    const label = document.createElement('small');
    label.textContent = String(cost);
    col.append(bar, label);
    curveEl.append(col);
  });
  summary.append(curveEl);

  const tags = document.createElement('div');
  tags.className = 'deck-tags';
  const ranked = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 12);
  if (!ranked.length) {
    const empty = document.createElement('span');
    empty.className = 'hint';
    empty.textContent = '効果のあるカードはまだありません。';
    tags.append(empty);
  } else {
    for (const [name, n] of ranked) {
      const chip = document.createElement('span');
      chip.className = 'deck-tag';
      chip.textContent = `${name} ${n}`;
      tags.append(chip);
    }
  }
  summary.append(tags);
}

function addToDeck(cardId) {
  if (app.editingDeck.cards.length >= 40) {
    toast('メインデッキは40枚までです');
    return;
  }
  const n = app.editingDeck.cards.filter((id) => id === cardId).length;
  if (n >= 3) {
    toast('同じカードは3枚までです');
    return;
  }
  if (n + 1 > ownedCount(loadCollection(), cardId)) {
    toast('所持枚数が足りません');
    return;
  }
  if (cardId === app.editingDeck.leaderId) {
    toast('リーダーと同じカードは入れられません');
    return;
  }
  app.editingDeck.cards.push(cardId);
  renderDeckEditor();
}

function syncEditingDeckFields() {
  app.editingDeck.name = ($('#deck-name').value || 'デッキ').trim() || 'デッキ';
  app.editingDeck.leaderId = $('#deck-leader').value;
}

function persistEditingDeck() {
  syncEditingDeckFields();
  const decks = currentDecks();
  const idx = decks.findIndex((d) => d.id === app.editingDeck.id);
  if (idx >= 0) decks[idx] = app.editingDeck;
  else decks.push(app.editingDeck);
  saveDecks(decks);
  fillDeckSelect(decks);
  fillTitleDeckSelects();
  return decks;
}

function saveEditingDeck() {
  persistEditingDeck();
  toast('デッキを保存しました');
  renderDeckEditor();
}

function deckEditKey(deck) {
  return JSON.stringify({
    name: (deck?.name || 'デッキ').trim() || 'デッキ',
    leaderId: deck?.leaderId || '',
    cards: [...(deck?.cards || [])].sort(),
  });
}

function editingDeckIsDirty() {
  if (!app.editingDeck) return false;
  syncEditingDeckFields();
  const saved = currentDecks().find((deck) => deck.id === app.editingDeck.id);
  if (!saved) return true;
  return deckEditKey(saved) !== deckEditKey(app.editingDeck);
}

function closeDeckEditor() {
  fillTitleDeckSelects();
  showScreen('screen-title');
}

function startNewDeck() {
  app.editingDeck = {
    id: `deck-${Date.now()}`,
    name: '新しいデッキ',
    leaderId: characterCards().find((card) => ownedCount(loadCollection(), card.id) > 0)?.id || 'tanaka',
    cards: [],
  };
  fillDeckSelect([...currentDecks(), app.editingDeck]);
  renderDeckEditor();
}

function loadDeckForEdit(deckId) {
  const deck = currentDecks().find((item) => item.id === deckId);
  if (!deck) return;
  app.editingDeck = structuredClone(deck);
  renderDeckEditor();
}

function hideDeckUnsavedConfirm() {
  const overlay = $('#deck-unsaved-overlay');
  if (overlay) overlay.hidden = true;
  app.deckLeave = null;
}

function continueDeckLeave() {
  const leave = app.deckLeave;
  hideDeckUnsavedConfirm();
  if (!leave) return;
  if (leave.type === 'back') closeDeckEditor();
  if (leave.type === 'new') startNewDeck();
  if (leave.type === 'select') loadDeckForEdit(leave.deckId);
}

function requestDeckLeave(leave) {
  if (!editingDeckIsDirty()) {
    app.deckLeave = leave;
    continueDeckLeave();
    return;
  }
  app.deckLeave = leave;
  if (leave.type === 'select') $('#deck-select').value = app.editingDeck.id;
  $('#toast').hidden = true;
  $('#deck-unsaved-overlay').hidden = false;
}

function useEditingDeck() {
  syncEditingDeckFields();
  const check = validateDeck(app.editingDeck);
  if (!check.ok) {
    toast(check.errors[0]);
    renderDeckEditor();
    return;
  }
  persistEditingDeck();
  saveActiveDeckId(app.editingDeck.id);
  fillTitleDeckSelects();
  toast('このデッキを使います');
  renderDeckEditor();
}

function deckOptionLabel(deck) {
  return validateDeck(deck).ok ? deck.name : `${deck.name}（未完成）`;
}

function fillTitleDeckSelects() {
  const decks = currentDecks();
  const fill = (sel, selected) => {
    sel.replaceChildren();
    for (const deck of decks) {
      const opt = document.createElement('option');
      opt.value = deck.id;
      opt.textContent = deckOptionLabel(deck);
      sel.append(opt);
    }
    if (decks.some((d) => d.id === selected)) sel.value = selected;
    else if (decks[0]) sel.value = decks[0].id;
  };
  fill($('#title-deck'), loadActiveDeckId());
  fill($('#lobby-deck'), loadActiveDeckId());
  const foeSel = $('#foe-deck-select');
  foeSel.replaceChildren();
  const foes = cpuOpponentDecks();
  for (const deck of foes) {
    const opt = document.createElement('option');
    opt.value = deck.id;
    opt.textContent = deck.name;
    foeSel.append(opt);
  }
  const foeId = loadFoeDeckId();
  foeSel.value = foes.some((deck) => deck.id === foeId) ? foeId : foes[0]?.id || '';
}

function fillDeckSelectOptions(sel, selected) {
  const decks = currentDecks();
  sel.replaceChildren();
  for (const deck of decks) {
    const opt = document.createElement('option');
    opt.value = deck.id;
    opt.textContent = deckOptionLabel(deck);
    sel.append(opt);
  }
  if (decks.some((d) => d.id === selected)) sel.value = selected;
  else if (decks[0]) sel.value = decks[0].id;
}

function applyLobbyDeckChoice() {
  const id = $('#lobby-deck').value;
  const deck = currentDecks().find((item) => item.id === id);
  const check = validateDeck(deck);
  if (!deck || !check.ok) {
    toast(check.errors?.[0] || 'このデッキは使えません');
    fillDeckSelectOptions($('#lobby-deck'), loadActiveDeckId());
    return;
  }
  const previous = loadActiveDeckId();
  saveActiveDeckId(id);
  fillTitleDeckSelects();
  if (app.mode === 'host' && app.lobbyPlayers[0]) {
    app.lobbyPlayers[0].deck = deck;
  }
  if (app.mode === 'guest' && app.net?.connected) {
    const sent = app.net.sendToHost({ type: 'deck_update', deck });
    if (!sent) {
      saveActiveDeckId(previous);
      fillTitleDeckSelects();
      toast('ホストに届きませんでした');
      return;
    }
    app.pendingLobbyDeckId = previous;
  }
}

function openFoeDeckScreen(mode) {
  const deck = requireDeck();
  if (!deck) return;
  app.pendingMatchMode = mode;
  const local = mode === 'local';
  $('#foe-deck-title').textContent = local ? 'オフライン戦' : '相手デッキ';
  $('#foe-deck-hint').textContent = local
    ? '同じ画面で戦う後手のデッキを選んでください。'
    : 'CPUが使うデッキを選んでください。';
  $('#foe-deck-label').textContent = local ? '後手のデッキ' : '相手デッキ';
  fillTitleDeckSelects();
  showScreen('screen-foe-deck');
}

function startPendingMatch() {
  const deck = requireDeck();
  if (!deck) return;
  const foeId = $('#foe-deck-select').value;
  saveFoeDeckId(foeId);
  const foe = getFoeDeck();
  const check = validateDeck(foe, loadCollection(), { checkOwned: false });
  if (!check.ok) {
    toast(check.errors[0]);
    return;
  }
  startMatch({
    mode: 'cpu',
    players: [
      { name: playerName(), deck },
      { name: 'CPU', deck: foe, isCPU: true },
    ],
  });
}

function deleteEditingDeck() {
  const decks = currentDecks();
  if (decks.length <= 1) {
    toast('最後のデッキは削除できません');
    return;
  }
  const next = decks.filter((d) => d.id !== app.editingDeck.id);
  if (next.length === decks.length) {
    toast('保存していないデッキです');
    return;
  }
  saveDecks(next);
  if (loadActiveDeckId() === app.editingDeck.id) saveActiveDeckId(next[0].id);
  if (loadFoeDeckId() === app.editingDeck.id) saveFoeDeckId(next[0].id);
  app.editingDeck = structuredClone(next[0]);
  fillDeckSelect(next);
  renderDeckEditor();
  toast('デッキを削除しました');
}

function requireDeck() {
  const deck = getActiveDeck();
  if (!deck) {
    toast('先にデッキを選んでください');
    showStarterScreen();
    return null;
  }
  const check = validateDeck(deck);
  if (!check.ok) {
    toast(check.errors[0]);
    openDeckEditor();
    return null;
  }
  return deck;
}

function setLobbyStatus(msg) {
  $('#lobby-status').textContent = msg;
}

function resetTrade() {
  app.tradeDraft = { cards: {}, stones: 0 };
  app.tradeMine = null;
  app.tradeTheirs = null;
  app.tradeMineAccepted = false;
  app.tradeTheirsAccepted = false;
}

function ownedSnapshot() {
  const owned = loadCollection().owned || {};
  const snapshot = {};
  for (const [id, count] of Object.entries(owned)) {
    const n = Math.max(0, Math.min(99, Math.floor(Number(count) || 0)));
    if (n > 0 && getCard(id)) snapshot[id] = n;
  }
  return snapshot;
}

function normalizeOwnedSnapshot(owned) {
  const snapshot = {};
  if (!owned || typeof owned !== 'object') return snapshot;
  for (const [id, count] of Object.entries(owned)) {
    const n = Math.max(0, Math.min(99, Math.floor(Number(count) || 0)));
    if (n > 0 && getCard(id)) snapshot[id] = n;
  }
  return snapshot;
}

function publishTradeOwned() {
  if (!tradeReady()) return;
  publishTrade({ type: 'trade_owned', owned: ownedSnapshot() });
}

function receiveTradeOwned(owned) {
  app.tradeFoeOwned = normalizeOwnedSnapshot(owned);
  renderTrade();
}

function selectSurplusTrade() {
  if (!app.tradeFoeOwned) {
    toast('相手の所持枚数がまだ届いていません');
    return;
  }
  const cards = surplusTradeCards(loadCollection(), app.tradeFoeOwned, loadDecks());
  app.tradeDraft.cards = cards;
  app.tradePackFilter = 'all';
  renderTrade();
  const count = Object.keys(cards).length;
  toast(count ? `${count}種類の余りを選びました` : '条件に合うカードはありません');
}

function tradeReady() {
  return (app.mode === 'host' || app.mode === 'guest') && app.lobbyPlayers.length >= 2 && !matchInProgress();
}

function renderLobbyTabs() {
  const tradeTab = app.lobbyTab === 'trade';
  $('#tab-lobby-prep').classList.toggle('active', !tradeTab);
  $('#tab-lobby-trade').classList.toggle('active', tradeTab);
  $('#tab-lobby-prep').setAttribute('aria-selected', tradeTab ? 'false' : 'true');
  $('#tab-lobby-trade').setAttribute('aria-selected', tradeTab ? 'true' : 'false');
  $('#lobby-prep').hidden = tradeTab;
  $('#lobby-trade').hidden = !tradeTab;
}

function inspectTradeCard(cardId, ids) {
  openCardInspect(cardId, { inspectIds: ids, showLeaderHp: getCard(cardId)?.type === 'character' });
}

function renderTrade() {
  renderLobbyTabs();
  const body = $('#lobby-trade-body');
  const wait = $('#trade-wait');
  if (!body || !wait) return;
  const ready = tradeReady();
  wait.hidden = ready;
  body.hidden = !ready;
  if (!ready) return;
  const collection = loadCollection();
  const list = $('#trade-own-list');
  list.replaceChildren();
  const decks = loadDecks();
  for (const id of Object.keys(app.tradeDraft.cards)) {
    const spare = tradeableCount(collection, id, decks);
    if (spare <= 0) delete app.tradeDraft.cards[id];
    else if (app.tradeDraft.cards[id] > spare) app.tradeDraft.cards[id] = spare;
  }
  renderPackFilters($('#trade-pack-filters'), app.tradePackFilter, (id) => {
    app.tradePackFilter = id;
    renderTrade();
  });
  const ownedIds = Object.keys(collection.owned || {}).filter((id) => (
    tradeableCount(collection, id, decks) > 0
    && getCard(id)
    && cardMatchesPack(id, app.tradePackFilter)
  ));
  ownedIds.sort((a, b) => getCard(a).name.localeCompare(getCard(b).name, 'ja'));
  if (!ownedIds.length) {
    const empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = app.tradePackFilter === 'all' ? '出せるカードはありません。' : 'このパックで出せるカードはありません。';
    list.append(empty);
  }
  for (const id of ownedIds) {
    const row = document.createElement('div');
    row.className = 'trade-row';
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'trade-name';
    name.textContent = `${getCard(id).name}（所持${ownedCount(collection, id)}）`;
    name.onclick = () => inspectTradeCard(id, ownedIds);
    const minus = document.createElement('button');
    minus.type = 'button';
    minus.className = 'btn small';
    minus.textContent = '−';
    const count = document.createElement('strong');
    count.textContent = String(app.tradeDraft.cards[id] || 0);
    const plus = document.createElement('button');
    plus.type = 'button';
    plus.className = 'btn small';
    plus.textContent = '＋';
    minus.onclick = () => {
      const next = Math.max(0, (app.tradeDraft.cards[id] || 0) - 1);
      if (next) app.tradeDraft.cards[id] = next;
      else delete app.tradeDraft.cards[id];
      renderTrade();
    };
    plus.onclick = () => {
      const next = Math.min(tradeableCount(collection, id, decks), (app.tradeDraft.cards[id] || 0) + 1);
      app.tradeDraft.cards[id] = next;
      renderTrade();
    };
    row.append(name, minus, count, plus);
    list.append(row);
  }
  const surplusButton = $('#btn-trade-surplus');
  if (surplusButton) surplusButton.disabled = !app.tradeFoeOwned;
  const surplusHint = $('#trade-surplus-hint');
  if (surplusHint) {
    surplusHint.textContent = app.tradeFoeOwned
      ? '自分は3枚残し、相手が受け取っても3枚までのカードを選びます。'
      : '相手の所持枚数を待っています。';
  }
  $('#trade-own-stones').textContent = `所持の田中石 ${collection.stones || 0}`;
  const stoneInput = $('#trade-stones');
  if (document.activeElement !== stoneInput) stoneInput.value = String(app.tradeDraft.stones || 0);
  stoneInput.max = String(collection.stones || 0);
  const foe = $('#trade-foe-list');
  foe.replaceChildren();
  const their = app.tradeTheirs;
  $('#trade-foe-stones').textContent = `田中石 ${their?.stones || 0}`;
  if (!their) {
    const empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = '相手はまだ出していません。';
    foe.append(empty);
  } else {
    const ids = Object.keys(their.cards || {});
    if (!ids.length) {
      const empty = document.createElement('p');
      empty.className = 'hint';
      empty.textContent = 'カードはありません。';
      foe.append(empty);
    }
    for (const id of ids) {
      const row = document.createElement('div');
      row.className = 'trade-row foe';
      const name = document.createElement('button');
      name.type = 'button';
      name.className = 'trade-name';
      name.textContent = getCard(id)?.name || id;
      name.onclick = () => inspectTradeCard(id, ids);
      const count = document.createElement('strong');
      count.textContent = `×${their.cards[id]}`;
      row.append(name, count);
      foe.append(row);
    }
  }
  const status = [];
  if (app.tradeMine) status.push('自分の内容を出しました');
  if (app.tradeTheirs) status.push('相手の内容が出ています');
  if (app.tradeMineAccepted) status.push('自分は承諾済み');
  if (app.tradeTheirsAccepted) status.push('相手は承諾済み');
  $('#trade-status').textContent = status.join('。') || 'カードと田中石を好きな枚数出せます。双方が承諾すると成立します。';
  $('#btn-trade-accept').disabled = !(app.tradeMine && app.tradeTheirs) || app.tradeMineAccepted;
}

function publishTrade(payload) {
  if (app.mode === 'host') {
    const guest = app.lobbyPlayers.find((player) => !player.isHost);
    if (guest) app.net?.sendTo(guest.peerId, payload);
    return;
  }
  app.net?.sendToHost(payload);
}

function offerTrade() {
  app.tradeDraft.stones = Math.max(0, Math.floor(Number($('#trade-stones').value) || 0));
  const check = validateTradeOffer(loadCollection(), app.tradeDraft);
  if (!check.ok) {
    toast(check.error);
    return;
  }
  app.tradeMine = check.offer;
  app.tradeMineAccepted = false;
  app.tradeTheirsAccepted = false;
  publishTrade({ type: 'trade_offer', offer: app.tradeMine });
  renderTrade();
}

function acceptTrade() {
  if (!app.tradeMine || !app.tradeTheirs) {
    toast('双方が出してから承諾できます');
    return;
  }
  const give = validateTradeOffer(loadCollection(), app.tradeMine);
  const receive = validateTradeReceive(loadCollection(), app.tradeTheirs);
  if (!give.ok || !receive.ok) {
    toast(give.error || receive.error);
    return;
  }
  app.tradeMineAccepted = true;
  publishTrade({ type: 'trade_accept' });
  renderTrade();
  maybeFinishTrade();
}

function cancelTrade() {
  resetTrade();
  publishTrade({ type: 'trade_cancel' });
  renderTrade();
}

function maybeFinishTrade() {
  if (app.mode !== 'host') return;
  if (!app.tradeMineAccepted || !app.tradeTheirsAccepted || !app.tradeMine || !app.tradeTheirs) return;
  const result = applyTrade(loadCollection(), app.tradeMine, app.tradeTheirs);
  if (!result.ok) {
    toast(result.error);
    cancelTrade();
    return;
  }
  const guest = app.lobbyPlayers.find((player) => !player.isHost);
  if (guest) {
    app.net?.sendTo(guest.peerId, {
      type: 'trade_commit',
      give: app.tradeTheirs,
      receive: app.tradeMine,
    });
  }
  resetTrade();
  publishTradeOwned();
  renderTrade();
  toast('トレードが成立しました');
}

function receiveTradeOffer(offer) {
  app.tradeTheirs = offer;
  app.tradeMineAccepted = false;
  app.tradeTheirsAccepted = false;
  renderTrade();
}

function receiveTradeAccept() {
  app.tradeTheirsAccepted = true;
  renderTrade();
  maybeFinishTrade();
}

function receiveTradeCommit(give, receive) {
  const result = applyTrade(loadCollection(), give, receive);
  resetTrade();
  renderTrade();
  if (!result.ok) {
    toast(result.error || 'トレードできませんでした');
    return;
  }
  toast('トレードが成立しました');
  publishTradeOwned();
}

function renderLobby() {
  const list = $('#lobby-players');
  list.replaceChildren();
  for (const p of app.lobbyPlayers) {
    const li = document.createElement('li');
    li.textContent = `${p.name}${p.isHost ? '（ホスト）' : ''}`;
    list.append(li);
  }
  if (app.lobbyPlayers.length < 2) app.tradeFoeOwned = null;
  renderTrade();
  publishTradeOwned();
  $('#btn-lobby-start').hidden = !(app.mode === 'host' && app.lobbyPlayers.length >= 2);
}

function broadcastLobby() {
  if (app.mode !== 'host' || !app.net) return;
  app.net.broadcast({
    type: 'lobby_sync',
    players: app.lobbyPlayers.map((p) => ({
      peerId: p.peerId,
      name: p.name,
      isHost: !!p.isHost,
    })),
  });
}

function saveRejoin(room, name, seat) {
  sessionStorage.setItem(REJOIN_KEY, JSON.stringify({ room, name, seat }));
}

function readRejoin() {
  try { return JSON.parse(sessionStorage.getItem(REJOIN_KEY) || 'null'); }
  catch (_) { return null; }
}

async function openLobby(mode) {
  app.mode = mode;
  app.game = null;
  app.lobbyPlayers = [];
  app.lobbyTab = 'prep';
  app.friendMatch = false;
  app.tradeFoeOwned = null;
  $('#lobby-title').textContent = mode === 'host' ? '部屋を作る' : '部屋に入る';
  $('#join-code-field').hidden = mode !== 'guest';
  $('#btn-lobby-connect').hidden = false;
  $('#btn-lobby-connect').textContent = mode === 'host' ? 'コード発行' : '接続';
  $('#btn-copy-code').hidden = true;
  $('#btn-lobby-start').hidden = true;
  $('#btn-lobby-reconnect').hidden = true;
  $('#lobby-code').textContent = '------';
  setLobbyStatus(mode === 'host' ? 'コード未発行' : '未接続');
  fillTitleDeckSelects();
  renderLobby();
  showScreen('screen-lobby');
}

async function copyRoomCode() {
  const code = ($('#lobby-code').textContent || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    toast('先にコードを発行してください');
    return;
  }
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(code);
    else throw new Error('clipboard unavailable');
    toast('部屋コードをコピーしました');
  } catch (_) {
    const input = document.createElement('textarea');
    input.value = code;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    document.body.append(input);
    input.select();
    const copied = document.execCommand('copy');
    input.remove();
    toast(copied ? '部屋コードをコピーしました' : 'コピーできませんでした');
  }
}

async function connectLobby() {
  const name = playerName();
  const deck = requireDeck();
  if (!deck) return;
  const role = app.mode === 'guest' ? 'guest' : 'host';
  const roomCode = role === 'guest'
    ? ($('#join-code').value || readRejoin()?.room || app.net?.roomCode || '').trim().toUpperCase()
    : undefined;
  if (role === 'guest' && roomCode.length !== 6) {
    toast('部屋コードを入力してください');
    return;
  }
  if (role === 'guest') $('#join-code').value = roomCode;
  const previous = app.net;
  let next = null;
  try {
    next = createNet({
      role,
      roomCode,
      onStatus: ({ msg }) => setLobbyStatus(msg),
      onEvent: handleNetEvent,
    });
    const info = await next.start();
    previous?.destroy();
    app.net = next;
    $('#lobby-code').textContent = info.roomCode;
    $('#btn-lobby-connect').hidden = true;
    $('#btn-copy-code').hidden = false;
    if (role === 'host') {
      app.lobbyPlayers = [{ peerId: info.peerId, name, isHost: true, deck }];
      renderLobby();
      broadcastLobby();
      setLobbyStatus(`部屋 ${info.roomCode} を公開中`);
    } else {
      const rejoin = readRejoin();
      app.net.sendToHost({
        type: 'hello',
        name,
        peerId: info.peerId,
        version: APP_VERSION,
        deck,
        rejoinSeat: rejoin?.room === info.roomCode ? rejoin.seat : undefined,
      });
    }
  } catch (e) {
    next?.destroy();
    app.net = previous || null;
    setLobbyStatus(e.message || String(e));
    toast(role === 'host' ? '部屋作成に失敗しました' : '接続に失敗しました');
    return false;
  }
  return true;
}

function handleNetEvent({ from, data }) {
  if (!data) return;
  if (app.mode === 'host') {
    if (data.type === 'hello') {
      if (data.version !== APP_VERSION) {
        app.net.sendTo(from, { type: 'version_mismatch', hostVersion: APP_VERSION, clientVersion: data.version || '?' });
        return;
      }
      const check = validateDeck(data.deck, loadCollection(), { checkOwned: false });
      if (!check.ok) {
        app.net.sendTo(from, { type: 'reject', reason: check.errors[0] });
        return;
      }
      if (matchInProgress()) {
        const seat = app.game.players.findIndex((p, i) => i === 1 && (p.name === data.name || data.rejoinSeat === 1));
        if (seat === 1) {
          app.lobbyPlayers[1] = { ...(app.lobbyPlayers[1] || {}), peerId: data.peerId || from, name: data.name, deck: data.deck };
          app.net.sendTo(from, { type: 'game_rejoin', seat: 1, state: viewForSeat(app.game, 1) });
          syncHostState();
          return;
        }
        app.net.sendTo(from, { type: 'game_already' });
        return;
      }
      if (app.game?.phase === 'over') app.game = null;
      if (app.lobbyPlayers.length >= 2 && !app.lobbyPlayers.some((p) => p.peerId === (data.peerId || from))) {
        app.net.sendTo(from, { type: 'lobby_full' });
        return;
      }
      const peerId = data.peerId || from;
      const existing = app.lobbyPlayers.findIndex((p) => p.peerId === peerId);
      const entry = { peerId, name: data.name || 'ゲスト', isHost: false, deck: data.deck };
      if (existing >= 0) app.lobbyPlayers[existing] = entry;
      else app.lobbyPlayers.push(entry);
      renderLobby();
      broadcastLobby();
      if (app.friendMatch && app.lobbyPlayers.length >= 2) {
        setLobbyStatus('フレンドが参加しました。対戦を開始できます');
        noteFriendName(app.friendCode, data.name);
      }
      return;
    }
    if (data.type === 'deck_update') {
      if (matchInProgress()) return;
      const check = validateDeck(data.deck, loadCollection(), { checkOwned: false });
      if (!check.ok) {
        app.net.sendTo(from, { type: 'reject', reason: check.errors[0] });
        return;
      }
      const guest = app.lobbyPlayers.find((p) => !p.isHost && p.peerId === from);
      if (!guest) return;
      guest.deck = data.deck;
      app.net.sendTo(from, { type: 'deck_ok' });
      return;
    }
    if (data.type === 'action') {
      const seat = 1;
      applyLocalAction(seat, data.action);
      return;
    }
    if (data.type === 'return_lobby') {
      if (app.game?.phase === 'over') app.game = null;
      resetTrade();
      renderLobby();
      return;
    }
    if (data.type === 'trade_owned') {
      receiveTradeOwned(data.owned);
      return;
    }
    if (data.type === 'trade_offer') {
      receiveTradeOffer(data.offer);
      return;
    }
    if (data.type === 'trade_accept') {
      receiveTradeAccept();
      return;
    }
    if (data.type === 'trade_cancel') {
      resetTrade();
      renderTrade();
      toast('相手がトレードを取り消しました');
      return;
    }
    if (data.type === 'peer_left') {
      const leftId = data.peerId || from;
      if (!matchInProgress()) {
        const before = app.lobbyPlayers.length;
        app.lobbyPlayers = app.lobbyPlayers.filter((player) => player.isHost || player.peerId !== leftId);
        if (app.lobbyPlayers.length !== before) {
          resetTrade();
          renderLobby();
          broadcastLobby();
        }
      }
      toast('相手が切断しました');
      setLobbyStatus(app.friendMatch
        ? '相手が切断しました。フレンドから、もう一度招待してください'
        : '相手が切断しました。同じ部屋で再接続できます');
    }
    return;
  }

  if (data.type === 'version_mismatch') {
    toast(`バージョンが違います（ホスト ${data.hostVersion}）`);
    app.net?.destroy();
    app.net = null;
    $('#btn-lobby-connect').hidden = false;
    $('#btn-copy-code').hidden = true;
    setLobbyStatus('バージョンが違うため接続できません');
    return;
  }
  if (data.type === 'lobby_sync') {
    app.lobbyPlayers = data.players || [];
    renderLobby();
    setLobbyStatus('ロビーに入りました。ホストの開始を待ちます');
    if (app.friendMatch) {
      const host = app.lobbyPlayers.find((player) => player.isHost);
      noteFriendName(app.friendCode, host?.name);
    }
    return;
  }
  if (data.type === 'trade_owned') {
    receiveTradeOwned(data.owned);
    return;
  }
  if (data.type === 'trade_offer') {
    receiveTradeOffer(data.offer);
    return;
  }
  if (data.type === 'trade_accept') {
    receiveTradeAccept();
    return;
  }
  if (data.type === 'trade_cancel') {
    resetTrade();
    renderTrade();
    toast('相手がトレードを取り消しました');
    return;
  }
  if (data.type === 'trade_commit') {
    receiveTradeCommit(data.give, data.receive);
    return;
  }
  if (data.type === 'lobby_full' || data.type === 'game_already') {
    toast(data.type === 'lobby_full' ? '部屋がいっぱいです' : 'すでに対戦中です');
    return;
  }
  if (data.type === 'game_start' || data.type === 'game_rejoin') {
    app.localSeat = data.seat ?? 1;
    app.viewingSeat = app.localSeat;
    app.game = restoreState(data.state);
    app.endTurnHeld = false;
    app.endTurnKey = '';
    app.selectedHandUid = null;
    app.selectedAttacker = null;
    app.pendingPlay = null;
    app.pendingChoice = null;
    app.mulliganUids = [];
    app.outcomeShown = false;
    app.rewardGranted = false;
    app.lastReward = null;
    app.lastAction = null;
    $('#btn-concede').hidden = false;
    $('#btn-battle-reconnect').hidden = true;
    $('#handoff-overlay').hidden = true;
    $('#mulligan-overlay').hidden = true;
    $('#outcome-overlay').hidden = true;
    closeCardInspect();
    setBattleLogOpen(false);
    saveRejoin(app.net.roomCode, app.localName, app.localSeat);
    showScreen('screen-battle');
    renderBattle();
    scheduleConfirm();
    return;
  }
  if (data.type === 'state') {
    const prev = app.game;
    app.game = restoreState(data.state);
    app.selectedHandUid = null;
    app.selectedAttacker = null;
    app.pendingPlay = null;
    app.pendingChoice = null;
    renderBattle();
    playActionSfx(data.action, prev, app.game);
    playBattleFx(prev, app.game, data.action);
    scheduleConfirm();
    return;
  }
  if (data.type === 'deck_ok') {
    app.pendingLobbyDeckId = null;
    return;
  }
  if (data.type === 'reject') {
    toast(data.reason || '操作が拒否されました');
    if (app.pendingLobbyDeckId) {
      saveActiveDeckId(app.pendingLobbyDeckId);
      app.pendingLobbyDeckId = null;
      fillTitleDeckSelects();
    }
    return;
  }
  if (data.type === 'host_left') {
    toast('ホストとの接続が切れました');
    if (!app.friendMatch) {
      $('#btn-lobby-reconnect').hidden = false;
      $('#btn-battle-reconnect').hidden = false;
    }
  }
}

let presenceStarting = null;
let presenceRetryTimer = null;

function schedulePresenceRetry() {
  if (presenceRetryTimer || app.presence?.connected) return;
  presenceRetryTimer = setTimeout(() => {
    presenceRetryTimer = null;
    startPresence();
  }, 8000);
}

function friendBusy() {
  return Boolean(app.pendingInvite || app.inviting || matchInProgress() || app.net?.connected);
}

async function startPresence() {
  if (app.presence?.connected) return true;
  if (presenceStarting) return presenceStarting;
  presenceStarting = (async () => {
    let lastError = null;
    for (let attempt = 0; attempt < 8; attempt++) {
      if (attempt) await new Promise((resolve) => setTimeout(resolve, Math.min(4000, 500 * attempt)));
      const presence = createPresence({
        code: myFriendCode(),
        onEvent: handlePresenceEvent,
        onStatus: () => {},
      });
      app.presence = presence;
      try {
        await presence.start();
        app.presenceError = '';
        return true;
      } catch (error) {
        lastError = error;
        presence.destroy();
        if (app.presence === presence) app.presence = null;
        if (error?.type !== 'unavailable-id') break;
        app.presenceError = '招待の準備をしています。';
        if ($('#screen-friends')?.classList.contains('active')) renderFriends();
      }
    }
    app.presenceError = lastError?.type === 'unavailable-id'
      ? 'この端末の別の画面でフレンドを開いています'
      : (lastError?.message || '招待を受けられません');
    if (lastError?.type === 'unavailable-id') schedulePresenceRetry();
    return false;
  })();
  try {
    return await presenceStarting;
  } finally {
    presenceStarting = null;
    if ($('#screen-friends')?.classList.contains('active')) renderFriends();
  }
}

function renderFriends() {
  $('#friend-code').textContent = formatFriendCode(myFriendCode());
  $('#friend-status').textContent = app.presence?.connected
    ? '招待を受けられます。相手がゲームを開いているかは、送る前には分かりません。'
    : (app.presenceError || '招待の準備をしています。');
  const friends = listFriends();
  $('#friend-empty').hidden = friends.length > 0;
  const list = $('#friend-list');
  const draftName = list.querySelector('.friend-rename input')?.value;
  list.replaceChildren();
  for (const friend of friends) {
    const item = document.createElement('article');
    item.className = 'pack-item';
    item.innerHTML = `<strong>${escapeHtml(friend.name)}</strong><span class="hint">${escapeHtml(friend.displayCode)}</span>`;
    if (app.editingFriendCode === friend.code) {
      const editor = document.createElement('div');
      editor.className = 'friend-rename';
      const input = document.createElement('input');
      input.maxLength = 12;
      input.value = draftName ?? (friend.custom ? friend.name : '');
      input.placeholder = friend.remoteName || '相手の名前';
      input.setAttribute('aria-label', '識別名');
      const editorActions = document.createElement('div');
      editorActions.className = 'row-actions';
      const save = document.createElement('button');
      save.className = 'btn primary';
      save.type = 'button';
      save.textContent = '保存';
      save.onclick = () => {
        const result = renameFriend(friend.code, input.value);
        if (!result.ok) {
          toast(result.error);
          return;
        }
        app.editingFriendCode = '';
        renderFriends();
        toast(input.value.trim() ? '識別名を変えました' : '相手の名前に戻しました');
      };
      const cancel = document.createElement('button');
      cancel.className = 'btn';
      cancel.type = 'button';
      cancel.textContent = 'やめる';
      cancel.onclick = () => {
        app.editingFriendCode = '';
        renderFriends();
      };
      editorActions.append(save, cancel);
      editor.append(input, editorActions);
      item.append(editor);
      list.append(item);
      input.focus();
      continue;
    }
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    const invite = document.createElement('button');
    invite.className = 'btn primary';
    invite.type = 'button';
    invite.textContent = '招待';
    invite.onclick = () => inviteFriend(friend.code);
    const rename = document.createElement('button');
    rename.className = 'btn';
    rename.type = 'button';
    rename.textContent = '名前';
    rename.onclick = () => {
      app.editingFriendCode = friend.code;
      renderFriends();
    };
    const remove = document.createElement('button');
    remove.className = 'btn';
    remove.type = 'button';
    remove.textContent = '外す';
    remove.onclick = () => {
      const result = removeFriend(friend.code);
      if (!result.ok) toast(result.error);
      if (app.editingFriendCode === friend.code) app.editingFriendCode = '';
      renderFriends();
    };
    actions.append(invite, rename, remove);
    item.append(actions);
    list.append(item);
  }
}

function noteFriendName(code, remoteName) {
  if (!code || !remoteName) return;
  rememberRemoteName(code, remoteName);
  if ($('#screen-friends')?.classList.contains('active')) renderFriends();
}

function openFriends() {
  renderFriends();
  showScreen('screen-friends');
  startPresence().then(() => renderFriends());
}

async function copyFriendCode() {
  const code = formatFriendCode(myFriendCode());
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(code);
    else throw new Error('clipboard unavailable');
    toast('フレンドコードをコピーしました');
  } catch (_) {
    const input = document.createElement('textarea');
    input.value = code;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    document.body.append(input);
    input.select();
    const copied = document.execCommand('copy');
    input.remove();
    toast(copied ? 'フレンドコードをコピーしました' : 'コピーできませんでした');
  }
}

function addFriendFromForm() {
  const result = addFriend($('#friend-add-code').value, $('#friend-add-name').value);
  if (!result.ok) {
    toast(result.error);
    return;
  }
  $('#friend-add-code').value = '';
  $('#friend-add-name').value = '';
  renderFriends();
  toast('フレンドを追加しました');
}

function inviteReplyMessage(reason) {
  if (reason === 'decline') return '相手が招待を断りました';
  if (reason === 'busy') return '相手はいま別の部屋にいます';
  if (reason === 'version') return 'バージョンが違うため招待できません';
  return '招待が届きませんでした';
}

function openFriendMatch(role, conn) {
  app.mode = role;
  app.game = null;
  app.lobbyPlayers = [];
  app.lobbyTab = 'prep';
  app.friendMatch = true;
  app.tradeFoeOwned = null;
  app.net?.destroy();
  app.net = createNetFromConnection({
    role,
    conn,
    onStatus: ({ msg }) => setLobbyStatus(msg),
    onEvent: handleNetEvent,
  });
  $('#lobby-title').textContent = 'フレンド対戦';
  $('#join-code-field').hidden = true;
  $('#btn-lobby-connect').hidden = true;
  $('#btn-copy-code').hidden = true;
  $('#btn-lobby-start').hidden = true;
  $('#btn-lobby-reconnect').hidden = true;
  $('#lobby-code').textContent = 'フレンド';
  fillTitleDeckSelects();
  renderLobby();
  showScreen('screen-lobby');
  if (role === 'host') {
    const name = playerName();
    const deck = requireDeck();
    if (!deck) {
      app.net.destroy();
      app.net = null;
      return;
    }
    app.lobbyPlayers = [{ peerId: app.presence?.peerId, name, isHost: true, deck }];
    renderLobby();
    broadcastLobby();
    setLobbyStatus('相手の参加を待っています');
    app.net.sendTo(conn.peer, { type: 'invite_ready' });
    return;
  }
  const name = playerName();
  const deck = requireDeck();
  if (!deck) {
    app.net.destroy();
    app.net = null;
    return;
  }
  app.net.sendToHost({
    type: 'hello',
    name,
    peerId: app.presence?.peerId,
    version: APP_VERSION,
    deck,
  });
}

async function inviteFriend(code) {
  if (app.inviting) return;
  if (!requireDeck()) return;
  app.inviting = true;
  renderFriends();
  try {
    const ready = await startPresence();
    if (!ready || !app.presence) {
      toast(app.presenceError || '招待を送れません');
      return;
    }
    setFriendWait('招待を送っています');
    const result = await app.presence.sendInvite(code, {
      type: 'match_invite',
      fromCode: myFriendCode(),
      fromName: playerName(),
      version: APP_VERSION,
    });
    if (!result.msg?.ok) {
      toast(inviteReplyMessage(result.msg?.reason));
      try { result.conn.close(); } catch (_) { /* ignore */ }
      return;
    }
    noteFriendName(code, result.msg.name);
    app.friendCode = code;
    openFriendMatch('host', result.conn);
  } catch (error) {
    toast(error?.message || '招待が届きませんでした');
  } finally {
    app.inviting = false;
    if ($('#screen-friends')?.classList.contains('active')) renderFriends();
  }
}

function setFriendWait(msg) {
  if ($('#screen-friends')?.classList.contains('active')) $('#friend-status').textContent = msg;
}

function clearPendingInvite() {
  const pending = app.pendingInvite;
  app.pendingInvite = null;
  $('#friend-invite-overlay').hidden = true;
  return pending;
}

function handlePresenceEvent({ conn, data }) {
  if (!data) return;
  if (data.type === 'invite_closed') {
    if (app.pendingInvite?.conn === conn) {
      clearPendingInvite();
      toast('招待が取り消されました');
    }
    return;
  }
  if (data.type === 'invite_ready') {
    if (!app.pendingInvite?.waitingReady || app.pendingInvite.conn !== conn) return;
    clearPendingInvite();
    openFriendMatch('guest', conn);
    return;
  }
  if (data.type !== 'match_invite') return;
  if (data.version !== APP_VERSION) {
    app.presence?.reply(conn, { type: 'invite_reply', ok: false, reason: 'version' });
    return;
  }
  if (friendBusy()) {
    app.presence?.reply(conn, { type: 'invite_reply', ok: false, reason: 'busy' });
    return;
  }
  noteFriendName(data.fromCode, data.fromName);
  const shownName = listFriends().find((friend) => friend.code === normalizeFriendCode(data.fromCode))?.name
    || data.fromName
    || '相手';
  app.pendingInvite = {
    conn,
    fromCode: data.fromCode,
    fromName: shownName,
    remoteName: data.fromName || '',
    waitingReady: false,
  };
  $('#friend-invite-text').textContent = `${app.pendingInvite.fromName}から対戦の招待が届きました。受けると、部屋コードなしで対戦と交換ができます。`;
  $('#friend-invite-overlay').hidden = false;
}

function acceptFriendInvite() {
  const pending = app.pendingInvite;
  if (!pending) return;
  if (!requireDeck()) return;
  if (!hasFriend(pending.fromCode)) addFriend(pending.fromCode);
  noteFriendName(pending.fromCode, pending.remoteName);
  app.friendCode = pending.fromCode;
  pending.waitingReady = true;
  $('#friend-invite-overlay').hidden = true;
  app.presence?.reply(pending.conn, { type: 'invite_reply', ok: true, name: playerName() });
  toast('招待を受けました。接続しています');
}

function declineFriendInvite() {
  const pending = clearPendingInvite();
  if (!pending) return;
  app.presence?.reply(pending.conn, { type: 'invite_reply', ok: false, reason: 'decline' });
  setTimeout(() => {
    try { pending.conn.close(); } catch (_) { /* ignore */ }
  }, 300);
}

function packName(packId) {
  return PACKS.find((pack) => pack.id === packId)?.name || 'パック';
}

function renderMailboxButton() {
  const button = $('#btn-mailbox');
  if (!button) return;
  const count = mailboxNoticeCount();
  button.textContent = count ? `メールボックス（${count}）` : 'メールボックス';
}

function mailboxRewardText(mail) {
  const parts = [];
  if (mail?.stones > 0) parts.push(`田中石 ${mail.stones}個`);
  for (const item of mail?.packs || []) {
    const name = PACKS.find((pack) => pack.id === item.packId)?.name || 'パック';
    parts.push(`${name} ${item.count}つ`);
  }
  return parts.join('、');
}

function mailboxClaimText(result) {
  const parts = [];
  if (result?.stones > 0) parts.push(`田中石を${result.stones}個`);
  for (const item of result?.packs || []) {
    const name = PACKS.find((pack) => pack.id === item.packId)?.name || 'パック';
    parts.push(`${name}を${item.count}つ`);
  }
  return `${parts.join('、')}受け取りました。`;
}

function renderMailbox() {
  deliverMailboxMails();
  const list = $('#mailbox-list');
  const detail = $('#mailbox-detail');
  const mails = listMailboxMails();
  list.replaceChildren();
  $('#mailbox-empty').hidden = mails.length > 0 || Boolean(app.mailboxMailId);
  if (app.mailboxMailId) {
    const opened = openMailboxMail(app.mailboxMailId);
    if (!opened.ok) {
      app.mailboxMailId = null;
    } else {
      const mail = opened.mail;
      list.hidden = true;
      detail.hidden = false;
      $('#mailbox-detail-title').textContent = mail.title;
      $('#mailbox-detail-body').textContent = mail.body;
      const stones = $('#mailbox-detail-stones');
      const reward = mailboxRewardText(mail);
      stones.hidden = !reward;
      stones.textContent = mail.claimed ? `${reward}を受け取りました。` : reward;
      $('#btn-mailbox-claim').hidden = !(reward && !mail.claimed);
      $('#btn-mailbox-delete').hidden = !(mail.read && (!reward || mail.claimed));
      renderMailboxButton();
      renderTitleMeta();
      return;
    }
  }
  detail.hidden = true;
  list.hidden = false;
  for (const mail of mails) {
    const item = document.createElement('article');
    item.className = 'pack-item';
    const state = !mail.read ? '未読' : (mailboxRewardText(mail) && !mail.claimed ? '未受取' : '表示済み');
    item.innerHTML = `<strong>${mail.title}</strong><span class="hint">${state}</span>`;
    const button = document.createElement('button');
    button.className = 'btn primary';
    button.type = 'button';
    button.textContent = '開く';
    button.onclick = () => {
      app.mailboxMailId = mail.id;
      renderMailbox();
    };
    item.append(button);
    list.append(item);
  }
  renderMailboxButton();
}

function renderTitleMeta() {
  const collection = loadCollection();
  $('#title-stones').textContent = `田中石 ${collection.stones || 0}`;
  renderMailboxButton();
  const apology = $('#apology-banner');
  if (apology) apology.hidden = !app.apologyNotice;
  const daily = collection.packs.filter((pack) => pack.source === 'daily');
  const banner = $('#daily-banner');
  if (app.pendingDailyOpen && daily.length) {
    banner.hidden = false;
    $('#daily-banner-text').textContent = `デイリーパックが${daily.length}個あります。`;
    const countWrap = $('#daily-open-count-wrap');
    countWrap.hidden = daily.length < 2;
    if (daily.length >= 2) fillOpenCountSelect($('#daily-open-count'), daily.length);
  } else {
    banner.hidden = true;
  }
}

function openLimit(count) {
  return Math.max(0, Math.min(MAX_PACK_OPEN, count));
}

function fillOpenCountSelect(select, count) {
  const max = openLimit(count);
  const previous = Number(select.value) || 1;
  select.replaceChildren();
  for (let n = 1; n <= max; n++) {
    const option = document.createElement('option');
    option.value = String(n);
    option.textContent = `${n}パック`;
    select.append(option);
  }
  select.value = String(Math.min(Math.max(1, previous), Math.max(1, max)));
}

function takePackUids(packs, count) {
  return packs.slice(0, openLimit(count)).map((pack) => pack.uid);
}

function showStarterScreen() {
  const list = $('#starter-list');
  list.replaceChildren();
  for (const deck of STARTER_DECKS) {
    const card = document.createElement('article');
    card.className = 'starter-card';
    const leader = getCard(deck.leaderId);
    card.innerHTML = `<strong>${deck.name}</strong><span class="hint">リーダー ${leader?.name || ''}　${deck.cards.length}枚</span>`;
    const button = document.createElement('button');
    button.className = 'btn primary';
    button.type = 'button';
    button.textContent = 'このデッキで始める';
    button.onclick = () => {
      const result = chooseStarterDeck(deck.id);
      if (!result.ok) {
        toast(result.error);
        return;
      }
      fillTitleDeckSelects();
      enterTitle();
    };
    card.append(button);
    list.append(card);
  }
  showScreen('screen-starter');
}

function enterTitle() {
  deliverMailboxMails();
  const apology = grantApologyStonesOnce();
  if (apology.granted) app.apologyNotice = true;
  const collection = loadCollection();
  if (!collection.starterId) {
    showStarterScreen();
    return;
  }
  const granted = grantDueDailyPacks();
  if (granted.granted > 0 || granted.collection.packs.some((pack) => pack.source === 'daily')) {
    app.pendingDailyOpen = true;
  }
  fillTitleDeckSelects();
  renderTitleMeta();
  showScreen('screen-title');
  startPresence();
}

function renderShop() {
  const collection = loadCollection();
  $('#shop-stones').textContent = `田中石 ${collection.stones || 0}　パック1つは田中石10個です。`;
  const list = $('#shop-list');
  list.replaceChildren();
  for (const pack of SHOP_PACKS) {
    const item = document.createElement('article');
    item.className = 'pack-item';
    item.dataset.packId = pack.id;
    const owned = collection.packs.filter((entry) => entry.packId === pack.id).length;
    item.innerHTML = `<strong>${pack.name}</strong><span class="hint">カード${pack.size}枚　田中石${pack.cost}個　所持${owned}</span>`;
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    const cardsButton = document.createElement('button');
    cardsButton.className = 'btn';
    cardsButton.type = 'button';
    cardsButton.textContent = '出るカード';
    cardsButton.onclick = () => openShopPack(pack.id);
    const button = document.createElement('button');
    button.className = 'btn primary';
    button.type = 'button';
    button.textContent = '獲得する';
    button.onclick = () => {
      const bought = buyPack(pack.id);
      if (!bought.ok) {
        toast(bought.error);
        return;
      }
      app.shopOpenUid = bought.pack.uid;
      renderShop();
      toast('パックを獲得しました');
    };
    actions.append(cardsButton, button);
    const justBought = collection.packs.find((entry) => entry.uid === app.shopOpenUid && entry.packId === pack.id);
    if (justBought) {
      const openNow = document.createElement('button');
      openNow.className = 'btn';
      openNow.type = 'button';
      openNow.textContent = '今すぐ開封';
      openNow.onclick = () => beginPackOpen([justBought.uid], 'screen-shop');
      actions.append(openNow);
    }
    item.append(actions);
    list.append(item);
  }
}

function openShopPack(packId) {
  app.shopPackId = packId;
  app.shopPackFilter = 'all';
  renderShopPack();
  showScreen('screen-shop-pack');
}

function renderShopPack() {
  const pack = SHOP_PACKS.find((item) => item.id === app.shopPackId);
  const collection = loadCollection();
  const pool = pack ? packCards(pack.id) : [];
  $('#shop-pack-title').textContent = pack ? pack.name : 'パックのカード';
  $('#shop-pack-note').textContent = pack
    ? `このパックから出るカードです。${pool.length}枚あります。`
    : 'そのパックはありません。';
  const filters = $('#shop-pack-filters');
  filters.replaceChildren();
  for (const [id, label] of [['all', 'すべて'], ...Object.entries(CARD_TYPES)]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.classList.toggle('active', app.shopPackFilter === id);
    button.onclick = () => { app.shopPackFilter = id; renderShopPack(); };
    filters.append(button);
  }
  const cards = pool.filter((card) => app.shopPackFilter === 'all' || card.type === app.shopPackFilter);
  const ids = cards.map((card) => card.id);
  $('#shop-pack-empty').hidden = cards.length > 0;
  const grid = $('#shop-pack-grid');
  grid.replaceChildren();
  for (const card of cards) {
    const el = cardEl(card, { showLeaderHp: card.type === 'character', inspectIds: ids });
    if (!ownedCount(collection, card.id)) el.classList.add('unowned');
    el.onclick = () => openCardInspect(card.id, { inspectIds: ids, showLeaderHp: card.type === 'character' });
    const count = document.createElement('div');
    count.className = 'hint';
    count.textContent = `所持 ${ownedCount(collection, card.id)}`;
    const wrap = document.createElement('div');
    wrap.append(el, count);
    grid.append(wrap);
  }
}

function renderPacks() {
  const collection = loadCollection();
  const list = $('#packs-list');
  list.replaceChildren();
  $('#packs-empty').hidden = collection.packs.length > 0;
  $('#packs-open-hint').hidden = collection.packs.length === 0;
  for (const def of PACKS) {
    const packs = collection.packs.filter((pack) => pack.packId === def.id);
    if (!packs.length) continue;
    const item = document.createElement('article');
    item.className = 'pack-item';
    item.dataset.packId = def.id;
    item.innerHTML = `<strong>${packName(def.id)}</strong><span class="hint">所持 ${packs.length}</span>`;
    let select = null;
    if (packs.length >= 2) {
      const label = document.createElement('label');
      label.className = 'form-field pack-open-count';
      label.textContent = '開封する数';
      select = document.createElement('select');
      select.setAttribute('aria-label', `${packName(def.id)}の開封する数`);
      fillOpenCountSelect(select, packs.length);
      label.append(select);
      item.append(label);
    }
    const button = document.createElement('button');
    button.className = 'btn primary';
    button.type = 'button';
    button.textContent = '開封する';
    button.onclick = () => {
      const count = select ? Number(select.value) || 1 : 1;
      beginPackOpen(takePackUids(packs, count), 'screen-packs');
    };
    item.append(button);
    list.append(item);
  }
}

function renderMatchRecords() {
  const list = $('#records-list');
  list.replaceChildren();
  const records = loadMatchRecords();
  const groups = [
    { title: 'オフライン戦', bucket: records.offline },
    { title: 'オンライン戦', bucket: records.online },
  ];
  for (const group of groups) {
    const summary = summarizeMatchBucket(group.bucket);
    const card = document.createElement('article');
    card.className = 'record-card';
    card.dataset.mode = group.title === 'オフライン戦' ? 'offline' : 'online';
    const heading = document.createElement('h3');
    heading.textContent = group.title;
    const stats = document.createElement('div');
    stats.className = 'record-stats';
    const rows = [
      ['試合数', String(summary.matches)],
      ['勝ち', String(summary.wins)],
      ['負け', String(summary.losses)],
      ['引き分け', String(summary.draws)],
      ['勝率', formatWinRate(summary.winRate)],
    ];
    for (const [label, value] of rows) {
      const stat = document.createElement('div');
      stat.className = 'record-stat';
      const name = document.createElement('span');
      name.textContent = label;
      const amount = document.createElement('strong');
      amount.textContent = value;
      stat.append(name, amount);
      stats.append(stat);
    }
    card.append(heading, stats);
    list.append(card);
  }
}

function renderOffline() {
  const list = $('#offline-list');
  list.replaceChildren();
  const collection = loadCollection();
  for (const deck of offlineDecks()) {
    const battleId = `offline-${deck.id}`;
    const missing = unownedCardIdsFromDeck(collection, deck).length;
    const item = document.createElement('article');
    item.className = 'pack-item';
    item.dataset.deckId = deck.id;
    const reward = `勝利で田中石${OFFLINE_WIN_STONES}個と、相手デッキの未所持カード1枚。全部持っていれば田中石+1`;
    const remain = missing > 0 ? `<span class="hint offline-missing">未入手のカードがあと${missing}枚</span>` : '';
    item.innerHTML = `<strong>${deck.name}</strong><span class="hint">${reward}</span>${remain}`;
    const button = document.createElement('button');
    button.className = 'btn primary';
    button.type = 'button';
    button.textContent = '対戦する';
    button.onclick = () => startOfflineBattle(deck, battleId);
    item.append(button);
    list.append(item);
  }
}

function startOfflineBattle(foeDeck, battleId) {
  const deck = requireDeck();
  if (!deck) return;
  app.offlineBattleId = battleId;
  app.offlineFoeDeck = foeDeck;
  startMatch({
    mode: 'offline',
    players: [
      { name: playerName(), deck },
      { name: foeDeck.name, deck: foeDeck, isCPU: true },
    ],
  });
}

function grantMatchReward(state, kind) {
  if (app.rewardGranted) return app.lastReward;
  app.rewardGranted = true;
  app.lastReward = null;
  if (app.mode === 'offline') {
    if (kind !== 'win') return null;
    const result = rewardOfflineWin(app.offlineBattleId, app.offlineFoeDeck);
    app.lastReward = {
      stones: result.stones,
      cards: result.gained,
      converted: result.converted || [],
    };
    return app.lastReward;
  }
  if (app.mode === 'host' || app.mode === 'guest') {
    const result = kind === 'win' ? 'win' : 'loss';
    const reward = rewardMultiplayer(result);
    app.lastReward = {
      stones: reward.stones,
      cards: [],
      converted: [],
    };
    $('#outcome-text').textContent = `${$('#outcome-text').textContent} 田中石を${reward.stones}個獲得しました。`;
    return app.lastReward;
  }
  return null;
}

function openNextDailyPack() {
  const daily = loadCollection().packs.filter((pack) => pack.source === 'daily');
  if (!daily.length) {
    app.pendingDailyOpen = false;
    renderTitleMeta();
    return;
  }
  const count = daily.length < 2 ? 1 : Number($('#daily-open-count').value) || 1;
  beginPackOpen(takePackUids(daily, count), 'screen-title');
}

let resetPackTear = () => {};

function beginPackOpen(uids, returnScreen) {
  const list = Array.isArray(uids) ? uids.filter(Boolean) : [];
  if (!list.length) return;
  clearTimeout(toast._t);
  $('#toast').hidden = true;
  app.openingPack = list;
  app.openReturn = returnScreen;
  app.openResolved = null;
  const packId = loadCollection().packs.find((pack) => pack.uid === list[0])?.packId;
  const name = packName(packId);
  $('#open-pack-name').textContent = list.length > 1 ? `${name}　${list.length}パック` : name;
  resetPackTear();
  const pack = $('#pack-wrap');
  pack.classList.remove('cut', 'tearing', 'rushing');
  pack.dataset.tear = '0';
  pack.style.setProperty('--tear', '0');
  $('#open-stage').classList.toggle('many', list.length > 1);
  $('#open-hint').textContent = '長押しして右へ動かすと、点線が伸びて開きます。';
  $('#open-cards').replaceChildren();
  $('#open-cards').classList.toggle('many', list.length > 1);
  $('#open-actions').hidden = true;
  showScreen('screen-open');
}

function bindPackTear() {
  const tear = $('#pack-tear');
  const wrap = $('#pack-wrap');
  const stage = $('#screen-open');
  let holding = false;
  let rushing = false;
  let retracting = false;
  let target = 0;
  let shown = 0;
  let frame = 0;

  const paint = () => {
    wrap.dataset.tear = String(shown);
    wrap.style.setProperty('--tear', String(shown));
    wrap.classList.toggle('tearing', shown > 0.02);
  };

  const progressFromPointer = (clientX) => {
    const rect = wrap.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const nearTearLine = (clientY) => {
    const rect = wrap.getBoundingClientRect();
    return clientY >= rect.top - 18 && clientY <= rect.top + 84;
  };

  const stopLoop = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };

  const tick = () => {
    frame = 0;
    if (wrap.classList.contains('cut')) return;
    if (rushing) {
      shown = Math.min(1, shown + 0.08);
    } else if (retracting) {
      shown = Math.max(0, shown - 0.16);
    } else if (holding) {
      const goal = Math.max(shown, target);
      shown += (goal - shown) * 0.28;
      if (goal - shown < 0.004) shown = goal;
    }
    paint();
    if (!rushing && holding && shown >= 0.5) {
      rushing = true;
      wrap.classList.add('rushing');
      $('#open-hint').textContent = '点線に沿って、パックが開きます。';
    }
    if (rushing && shown >= 1) {
      tearPackOpen();
      return;
    }
    if (retracting && shown <= 0) {
      retracting = false;
      wrap.classList.remove('tearing');
      $('#open-hint').textContent = '長押しして右へ動かすと、点線が伸びて開きます。';
      return;
    }
    if (holding || rushing || retracting) frame = requestAnimationFrame(tick);
  };

  const startLoop = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  stage.addEventListener('pointerdown', (event) => {
    if (!stage.classList.contains('active')) return;
    if (wrap.classList.contains('cut') || rushing || !nearTearLine(event.clientY)) return;
    if (event.target.closest('button') && !event.target.closest('#pack-tear')) return;
    event.preventDefault();
    window.getSelection()?.removeAllRanges();
    holding = true;
    retracting = false;
    target = progressFromPointer(event.clientX);
    stage.setPointerCapture(event.pointerId);
    startLoop();
  });
  stage.addEventListener('pointermove', (event) => {
    if (!holding || rushing || wrap.classList.contains('cut')) return;
    target = Math.max(target, progressFromPointer(event.clientX));
  });
  const release = () => {
    if (!holding || rushing) return;
    holding = false;
    if (shown < 0.5) {
      retracting = true;
      startLoop();
    }
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('selectstart', (event) => {
    if (holding || rushing) event.preventDefault();
  });
  tear.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (wrap.classList.contains('cut') || rushing) return;
    holding = false;
    rushing = true;
    wrap.classList.add('rushing');
    startLoop();
  });

  resetPackTear = () => {
    holding = false;
    rushing = false;
    retracting = false;
    target = 0;
    shown = 0;
    stopLoop();
    paint();
  };
}

function tearPackOpen() {
  if ($('#pack-wrap').classList.contains('cut') || !app.openingPack?.length) return;
  const wrap = $('#pack-wrap');
  wrap.dataset.tear = '1';
  wrap.style.setProperty('--tear', '1');
  wrap.classList.remove('rushing');
  wrap.classList.add('cut');
  $('#open-hint').textContent = 'カードが出てきます。';
  playSfx('confirm');
  const opened = openOwnedPacks(app.openingPack);
  if (!opened.ok) {
    toast(opened.error);
    finishPackOpen();
    return;
  }
  app.openResolved = opened;
  setTimeout(() => revealOpenedCards(opened.pulled), 140);
}

function revealOpenedCards(pulled) {
  const root = $('#open-cards');
  root.replaceChildren();
  const many = pulled.length > 4;
  root.classList.toggle('many', many);
  const start = many ? 160 : 280;
  const step = many ? 80 : 420;
  const hasNew = pulled.some((item) => item.isNew);
  pulled.forEach((item, index) => {
    const card = getCard(item.id);
    const wrap = document.createElement('div');
    wrap.className = item.isNew ? 'open-card is-new' : 'open-card';
    wrap.append(cardEl(card, { showLeaderHp: card.type === 'character' }));
    if (item.isNew) {
      const mark = document.createElement('span');
      mark.className = 'new-mark';
      mark.textContent = 'NEW';
      wrap.append(mark);
    }
    if (item.converted) {
      const note = document.createElement('div');
      note.className = 'convert-note';
      note.textContent = '所持上限のため田中石1個に変化';
      wrap.append(note);
    }
    root.append(wrap);
    setTimeout(() => wrap.classList.add('show'), start + index * step);
  });
  setTimeout(() => {
    $('#open-hint').textContent = hasNew
      ? '獲得したカードです。NEWは、今回初めて手に入れたカードです。'
      : '獲得したカードです。';
    $('#open-actions').hidden = false;
  }, start + pulled.length * step + 200);
}

function finishPackOpen() {
  const nextDaily = app.openReturn === 'screen-title'
    && loadCollection().packs.some((pack) => pack.source === 'daily');
  app.openingPack = null;
  if (nextDaily) {
    app.pendingDailyOpen = true;
    enterTitle();
    return;
  }
  app.pendingDailyOpen = false;
  if (app.openReturn === 'screen-shop') renderShop();
  if (app.openReturn === 'screen-packs') renderPacks();
  renderTitleMeta();
  showScreen(app.openReturn || 'screen-title');
}

function bind() {
  const releasePresence = () => {
    app.presence?.destroy();
    app.presence = null;
    if (presenceRetryTimer) {
      clearTimeout(presenceRetryTimer);
      presenceRetryTimer = null;
    }
  };
  window.addEventListener('pagehide', releasePresence);
  window.addEventListener('beforeunload', releasePresence);
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    if (document.querySelector('#screen-starter')?.classList.contains('active')) return;
    startPresence();
  });
  $('#app-version-label').textContent = `v${APP_VERSION}`;
  $('#app-version-label').onclick = openPatchNotes;
  $('#btn-mute').textContent = isMuted() ? '音オフ' : '音';
  $('#player-name').value = loadPlayerName();
  deliverMailboxMails();
  fillTitleDeckSelects();
  enterTitle();
  $('#player-name').addEventListener('input', () => {
    savePlayerName($('#player-name').value);
  });
  $('#title-deck').onchange = () => {
    const id = $('#title-deck').value;
    const deck = currentDecks().find((item) => item.id === id);
    const check = validateDeck(deck);
    if (!deck || !check.ok) {
      toast(check.errors?.[0] || 'このデッキは使えません');
      fillTitleDeckSelects();
      return;
    }
    saveActiveDeckId(id);
    fillTitleDeckSelects();
  };
  $('#lobby-deck').onchange = () => applyLobbyDeckChoice();
  $('#foe-deck-select').onchange = () => {
    const id = $('#foe-deck-select').value;
    const foe = cpuOpponentDecks().find((deck) => deck.id === id);
    const check = validateDeck(foe, loadCollection(), { checkOwned: false });
    if (!foe || !check.ok) {
      toast(check.errors?.[0] || 'このデッキは使えません');
      fillTitleDeckSelects();
      return;
    }
    saveFoeDeckId(id);
  };

  $('#btn-update').onclick = () => refreshApp();
  $('#btn-mailbox').onclick = () => {
    app.mailboxMailId = null;
    renderMailbox();
    showScreen('screen-mailbox');
  };
  $('#btn-mailbox-back').onclick = () => {
    app.mailboxMailId = null;
    renderTitleMeta();
    showScreen('screen-title');
  };
  $('#btn-mailbox-list').onclick = () => {
    app.mailboxMailId = null;
    renderMailbox();
  };
  $('#btn-mailbox-claim').onclick = () => {
    if (!app.mailboxMailId) return;
    const result = claimMailboxMail(app.mailboxMailId);
    if (!result.ok) {
      toast(result.error);
      return;
    }
    toast(mailboxClaimText(result));
    renderMailbox();
  };
  $('#btn-mailbox-delete').onclick = () => {
    if (!app.mailboxMailId) return;
    const result = deleteMailboxMail(app.mailboxMailId);
    if (!result.ok) {
      toast(result.error);
      return;
    }
    app.mailboxMailId = null;
    renderMailbox();
  };
  $('#btn-records').onclick = () => { renderMatchRecords(); showScreen('screen-records'); };
  $('#btn-records-back').onclick = () => showScreen('screen-title');
  $('#btn-howto').onclick = () => showScreen('screen-howto');
  $('#btn-howto-back').onclick = () => showScreen('screen-title');
  $$('.howto-cats a').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const target = document.getElementById(link.getAttribute('href').slice(1));
      target?.scrollIntoView({ block: 'start' });
    });
  });
  $('#btn-patch-notes').onclick = openPatchNotes;
  $('#btn-patch-notes-back').onclick = () => showScreen('screen-title');
  $('#collection-owned-only').onchange = () => {
    app.collectionOwnedOnly = $('#collection-owned-only').checked;
    renderCollection();
  };
  $('#collection-search').addEventListener('input', () => {
    app.collectionQuery = $('#collection-search').value;
    renderCollection();
  });
  $('#collection-sort').onchange = () => {
    app.collectionSort = $('#collection-sort').value;
    renderCollection();
  };
  $('#collection-order').onchange = () => {
    app.collectionOrder = $('#collection-order').value;
    renderCollection();
  };
  $('#deck-owned-only').onchange = () => {
    app.deckOwnedOnly = $('#deck-owned-only').checked;
    if (app.editingDeck) renderDeckEditor();
  };
  $('#deck-search').addEventListener('input', () => {
    app.deckQuery = $('#deck-search').value;
    if (app.editingDeck) renderDeckEditor();
  });
  $('#deck-sort').onchange = () => {
    app.deckSort = $('#deck-sort').value;
    if (app.editingDeck) renderDeckEditor();
  };
  $('#deck-order').onchange = () => {
    app.deckOrder = $('#deck-order').value;
    if (app.editingDeck) renderDeckEditor();
  };
  $('#leader-search').addEventListener('input', () => {
    app.leaderQuery = $('#leader-search').value;
    if (app.editingDeck) fillLeaderSelect();
  });
  $('#leader-sort').onchange = () => {
    app.leaderSort = $('#leader-sort').value;
    if (app.editingDeck) fillLeaderSelect();
  };
  $('#leader-order').onchange = () => {
    app.leaderOrder = $('#leader-order').value;
    if (app.editingDeck) fillLeaderSelect();
  };
  $('#btn-collection').onclick = () => { renderCollection(); showScreen('screen-collection'); };
  $('#btn-collection-back').onclick = () => showScreen('screen-title');
  $('#btn-deck').onclick = openDeckEditor;
  window.addEventListener('beforeunload', (event) => {
    if (!document.querySelector('#screen-deck')?.classList.contains('active')) return;
    if (!editingDeckIsDirty()) return;
    event.preventDefault();
    event.returnValue = '';
  });
  $('#btn-deck-back').onclick = () => requestDeckLeave({ type: 'back' });
  $('#btn-deck-unsaved-save').onclick = () => {
    persistEditingDeck();
    toast('デッキを保存しました');
    continueDeckLeave();
  };
  $('#btn-deck-unsaved-discard').onclick = () => continueDeckLeave();
  $('#btn-deck-unsaved-cancel').onclick = () => {
    hideDeckUnsavedConfirm();
    renderDeckEditor();
  };
  $('#btn-deck-save').onclick = saveEditingDeck;
  $('#btn-deck-use').onclick = useEditingDeck;
  $('#btn-deck-delete').onclick = deleteEditingDeck;
  $('#btn-deck-new').onclick = () => requestDeckLeave({ type: 'new' });
  $('#deck-select').onchange = () => {
    const deckId = $('#deck-select').value;
    if (deckId === app.editingDeck?.id) return;
    requestDeckLeave({ type: 'select', deckId });
  };
  $('#deck-name').addEventListener('input', () => {
    if (!app.editingDeck) return;
    app.editingDeck.name = $('#deck-name').value;
    const opt = [...$('#deck-select').options].find((item) => item.value === app.editingDeck.id);
    if (opt) opt.textContent = app.editingDeck.name || 'デッキ';
  });
  $('#deck-leader').onchange = () => {
    app.editingDeck.leaderId = $('#deck-leader').value;
    app.editingDeck.cards = app.editingDeck.cards.filter((id) => id !== app.editingDeck.leaderId);
    renderDeckEditor();
  };

  $('#btn-cpu').onclick = () => openFoeDeckScreen('cpu');
  $('#btn-offline').onclick = () => { renderOffline(); showScreen('screen-offline'); };
  $('#btn-offline-back').onclick = () => showScreen('screen-title');
  $('#btn-shop').onclick = () => { renderShop(); showScreen('screen-shop'); };
  $('#btn-shop-back').onclick = () => { renderTitleMeta(); showScreen('screen-title'); };
  $('#btn-shop-pack-back').onclick = () => { renderShop(); showScreen('screen-shop'); };
  $('#btn-packs').onclick = () => { renderPacks(); showScreen('screen-packs'); };
  $('#btn-packs-back').onclick = () => { renderTitleMeta(); showScreen('screen-title'); };
  $('#btn-daily-open').onclick = () => openNextDailyPack();
  $('#btn-apology-close').onclick = () => {
    app.apologyNotice = false;
    $('#apology-banner').hidden = true;
  };
  $('#btn-daily-later').onclick = () => {
    app.pendingDailyOpen = false;
    $('#daily-banner').hidden = true;
  };
  $('#btn-open-done').onclick = () => finishPackOpen();
  bindPackTear();
  $('#btn-foe-deck-start').onclick = startPendingMatch;
  $('#btn-foe-deck-back').onclick = () => {
    fillTitleDeckSelects();
    showScreen('screen-title');
  };
  $('#btn-host').onclick = () => openLobby('host');
  $('#btn-join').onclick = () => openLobby('guest');
  $('#btn-friends').onclick = () => openFriends();
  $('#btn-friends-back').onclick = () => {
    fillTitleDeckSelects();
    renderTitleMeta();
    showScreen('screen-title');
  };
  $('#btn-copy-friend-code').onclick = copyFriendCode;
  $('#btn-friend-add').onclick = addFriendFromForm;
  $('#btn-friend-invite-accept').onclick = acceptFriendInvite;
  $('#btn-friend-invite-decline').onclick = declineFriendInvite;
  $('#btn-lobby-connect').onclick = connectLobby;
  $('#btn-copy-code').onclick = copyRoomCode;
  $('#btn-lobby-back').onclick = () => {
    app.net?.destroy();
    app.net = null;
    app.friendMatch = false;
    resetTrade();
    app.tradeFoeOwned = null;
    app.lobbyTab = 'prep';
    fillTitleDeckSelects();
    renderTitleMeta();
    showScreen('screen-title');
  };
  $('#tab-lobby-prep').onclick = () => { app.lobbyTab = 'prep'; renderLobbyTabs(); };
  $('#tab-lobby-trade').onclick = () => {
    app.lobbyTab = 'trade';
    renderTrade();
    publishTradeOwned();
  };
  $('#btn-trade-surplus').onclick = selectSurplusTrade;
  $('#btn-trade-offer').onclick = offerTrade;
  $('#btn-trade-accept').onclick = acceptTrade;
  $('#btn-trade-cancel').onclick = cancelTrade;
  $('#trade-stones').addEventListener('input', () => {
    app.tradeDraft.stones = Math.max(0, Math.floor(Number($('#trade-stones').value) || 0));
  });
  $('#btn-lobby-start').onclick = () => {
    if (app.lobbyPlayers.length < 2) return;
    if (matchInProgress()) {
      toast('対戦中です');
      return;
    }
    const hostDeck = currentDecks().find((deck) => deck.id === $('#lobby-deck').value);
    const hostCheck = validateDeck(hostDeck);
    if (!hostDeck || !hostCheck.ok) {
      toast(hostCheck.errors?.[0] || '使用デッキを選んでください');
      return;
    }
    saveActiveDeckId(hostDeck.id);
    app.lobbyPlayers[0].deck = hostDeck;
    const host = app.lobbyPlayers[0];
    const guest = app.lobbyPlayers[1];
    const guestCheck = validateDeck(guest.deck, loadCollection(), { checkOwned: false });
    if (!guestCheck.ok) {
      toast(guestCheck.errors[0] || '相手のデッキが不正です');
      return;
    }
    const firstSeat = Math.random() < 0.5 ? 0 : 1;
    startMatch({
      mode: 'host',
      firstSeat,
      players: [
        { name: host.name, deck: host.deck },
        { name: guest.name, deck: guest.deck },
      ],
    });
    app.net.sendTo(guest.peerId, {
      type: 'game_start',
      seat: 1,
      state: viewForSeat(app.game, 1),
    });
  };
  $('#btn-lobby-reconnect').onclick = connectLobby;

  $('#btn-end-turn').onclick = () => {
    unlockSfx();
    const state = currentView();
    if (shouldHoldEndTurn(state, app.viewingSeat, app.endTurnHeld)) {
      app.endTurnHeld = true;
      toast('まだ攻撃できる人物かリーダーがいます。もう一度押すとターンを終了します');
      playSfx('warn');
      return;
    }
    app.endTurnHeld = false;
    sendAction({ type: 'end_turn' });
  };
  $('#btn-cancel').onclick = clearSelection;
  $('#btn-skip-target').onclick = () => {
    if (!app.pendingPlay) return;
    const pending = { ...app.pendingPlay, targets: null, skipTarget: true, optionalDecided: true };
    app.pendingPlay = null;
    continuePlay(pending);
  };
  $('#btn-play-choice-cancel').onclick = clearSelection;
  $('#btn-pass-counter').onclick = () => sendAction({ type: 'pass_confirm' });
  $('#btn-look-confirm').onclick = () => {
    if (app.lookTakeIndex == null) {
      toast('手札に加えるカードを選んでください');
      return;
    }
    sendAction({ type: 'look_resolve', takeIndex: app.lookTakeIndex, bottomOrder: [...app.lookBottomOrder] });
    app.lookTakeIndex = null;
    app.lookBottomOrder = [];
  };
  $('#btn-mulligan-keep').onclick = () => {
    app.mulliganUids = [];
    const player = app.game?.players[mulliganSeat()];
    if (player?.mulliganDone && !player.mulliganReady) sendAction({ type: 'mulligan_confirm' });
    else sendAction({ type: 'mulligan', uids: [] });
  };
  $('#btn-mulligan-redraw').onclick = () => {
    if (!app.mulliganUids.length) {
      toast('戻すカードを選んでください');
      playSfx('error');
      return;
    }
    const uids = [...app.mulliganUids];
    app.mulliganUids = [];
    sendAction({ type: 'mulligan', uids });
  };
  $('#btn-me-grave').onclick = () => openGrave(app.viewingSeat);
  $('#btn-foe-grave').onclick = () => openGrave(1 - app.viewingSeat);
  $('#btn-grave-close').onclick = closeGrave;
  $('#btn-battle-log').onclick = () => {
    setBattleLogOpen(!$('#screen-battle').classList.contains('log-open'));
  };
  $('#btn-battle-log-close').onclick = () => setBattleLogOpen(false);
  $('#btn-mute').onclick = () => {
    unlockSfx();
    setMuted(!isMuted());
    $('#btn-mute').textContent = isMuted() ? '音オフ' : '音';
    if (!isMuted()) playSfx('click');
  };
  $('#btn-auto-confirm').onclick = () => {
    app.autoConfirm = !app.autoConfirm;
    renderAutoConfirmButton();
    scheduleAutoConfirm(currentView());
  };
  $('#btn-concede').onclick = () => {
    if (!window.confirm('投了しますか？')) return;
    sendAction({ type: 'concede' });
  };
  $('#btn-handoff').onclick = () => {
    if (app.handoffSeat != null) app.viewingSeat = app.handoffSeat;
    app.handoffSeat = null;
    app.hotseatReady = true;
    $('#handoff-overlay').hidden = true;
    renderBattle();
    scheduleAi();
    scheduleConfirm();
  };
  $('#btn-battle-reconnect').onclick = () => connectLobby();
  $('#btn-outcome-continue').onclick = () => {
    if (!app.game) {
      $('#outcome-overlay').hidden = true;
      enterTitle();
      return;
    }
    $('#outcome-overlay').hidden = true;
    showResult(app.game);
  };
  $('#btn-result-lobby').onclick = () => returnToLobby();
  $('#btn-result-title').onclick = () => {
    clearTimeout(app.aiTimer);
    clearAutoConfirmTimer();
    app.game = null;
    app.net?.destroy();
    app.net = null;
    app.mode = null;
    enterTitle();
  };
  document.addEventListener('pointerdown', () => unlockSfx(), { once: true });
  document.addEventListener('click', (event) => {
    if (event.target.closest('button')) playSfx('click');
  });
  $('#btn-inspect-close').onclick = closeCardInspect;
  $('#btn-inspect-leader').onclick = setInspectLeader;
  $('#btn-term-close').onclick = closeTermInspect;
  $('#term-overlay').addEventListener('click', (event) => {
    if (event.target === $('#term-overlay')) closeTermInspect();
  });
  $('#btn-inspect-prev').onclick = () => stepInspect(-1);
  $('#btn-inspect-next').onclick = () => stepInspect(1);
  $('#inspect-overlay').addEventListener('click', (event) => {
    if (event.target === $('#inspect-overlay')) closeCardInspect();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (!$('#term-overlay').hidden) closeTermInspect();
      else closeCardInspect();
    }
    if ($('#inspect-overlay').hidden) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      stepInspect(-1);
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepInspect(1);
    }
  });
}

window.addEventListener('resize', scheduleBattleViewport);
window.addEventListener('orientationchange', scheduleBattleViewport);
battleViewportQuery.addEventListener('change', scheduleBattleViewport);
window.visualViewport?.addEventListener('resize', scheduleBattleViewport);
window.visualViewport?.addEventListener('scroll', scheduleBattleViewport);
if (window.ResizeObserver) {
  const safeProbe = document.querySelector('#safe-area-probe');
  if (safeProbe) new ResizeObserver(() => scheduleBattleViewport()).observe(safeProbe);
}

bind();
