/** 操作音。音声ファイルは使わず、Web Audio で短い効果音を鳴らす。 */

const MUTE_KEY = 'tanaka.mute';

let ctx = null;
let muted = false;

try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
} catch (_) { /* ignore */ }

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone({ freq, dur, type = 'square', gain = 0.04, slide = 0 }) {
  const ac = audio();
  if (!ac || muted) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), now + dur);
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(amp);
  amp.connect(ac.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function noiseBurst({ dur = 0.08, gain = 0.1, freq = 600, slide = 0 }) {
  const ac = audio();
  if (!ac || muted) return;
  const length = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  const now = ac.currentTime;
  filter.frequency.setValueAtTime(Math.max(80, freq), now);
  const endFreq = Math.max(80, freq + slide);
  if (endFreq !== freq) filter.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  src.connect(filter);
  filter.connect(amp);
  amp.connect(ac.destination);
  src.start(now);
  src.stop(now + dur + 0.02);
}

function unitHp(player) {
  const map = new Map();
  if (player?.leader) map.set(player.leader.uid, { hp: player.leader.hp, kind: 'leader' });
  for (const unit of player?.board || []) map.set(unit.uid, { hp: unit.hp, kind: 'unit' });
  return map;
}

const PATTERNS = {
  click: () => tone({ freq: 620, dur: 0.05, type: 'triangle', gain: 0.03 }),
  play: () => {
    tone({ freq: 420, dur: 0.08, type: 'triangle', gain: 0.04 });
    setTimeout(() => tone({ freq: 640, dur: 0.09, type: 'triangle', gain: 0.035 }), 50);
  },
  attack: () => {
    noiseBurst({ dur: 0.09, gain: 0.14, freq: 1600, slide: -1100 });
    tone({ freq: 420, dur: 0.07, type: 'sawtooth', gain: 0.06, slide: -220 });
  },
  damage: () => {
    tone({ freq: 110, dur: 0.12, type: 'sine', gain: 0.18, slide: -50 });
    noiseBurst({ dur: 0.07, gain: 0.18, freq: 480, slide: -280 });
  },
  heal: () => tone({ freq: 520, dur: 0.12, type: 'sine', gain: 0.035, slide: 80 }),
  death: () => tone({ freq: 200, dur: 0.18, type: 'triangle', gain: 0.04, slide: -120 }),
  turn: () => tone({ freq: 520, dur: 0.14, type: 'sine', gain: 0.035 }),
  counter: () => {
    tone({ freq: 760, dur: 0.07, type: 'square', gain: 0.035 });
    setTimeout(() => tone({ freq: 540, dur: 0.1, type: 'square', gain: 0.03 }), 60);
  },
  confirm: () => tone({ freq: 480, dur: 0.08, type: 'sine', gain: 0.03 }),
  error: () => tone({ freq: 160, dur: 0.12, type: 'square', gain: 0.035 }),
  warn: () => tone({ freq: 300, dur: 0.1, type: 'triangle', gain: 0.035 }),
  win: () => {
    tone({ freq: 520, dur: 0.1, type: 'triangle', gain: 0.04 });
    setTimeout(() => tone({ freq: 660, dur: 0.1, type: 'triangle', gain: 0.04 }), 90);
    setTimeout(() => tone({ freq: 820, dur: 0.16, type: 'triangle', gain: 0.045 }), 180);
  },
  loss: () => {
    tone({ freq: 220, dur: 0.16, type: 'sawtooth', gain: 0.04, slide: -80 });
    setTimeout(() => tone({ freq: 140, dur: 0.22, type: 'square', gain: 0.04, slide: -50 }), 120);
  },
};

export function unlockSfx() {
  audio();
}

export function playSfx(name) {
  PATTERNS[name]?.();
}

function newLogText(prev, next) {
  const prevHead = prev?.log?.[0];
  const texts = [];
  for (const entry of next?.log || []) {
    if (prevHead && entry.t === prevHead.t && entry.text === prevHead.text) break;
    texts.push(entry.text || '');
  }
  return texts.join('\n');
}

export function combatCues(prev, next, action) {
  const cues = [];
  if (action?.type === 'attack') cues.push('attack');
  if (!prev?.players || !next?.players) return cues;
  const text = newLogText(prev, next);
  let damage = false;
  let heal = false;
  let death = false;
  for (let seat = 0; seat < prev.players.length; seat++) {
    const before = unitHp(prev.players[seat]);
    const after = unitHp(next.players[seat]);
    for (const [uid, old] of before) {
      const now = after.get(uid);
      if (!now) {
        if (old.kind === 'unit' && text.includes('退場')) {
          death = true;
          damage = true;
        }
        continue;
      }
      if (now.hp < old.hp) damage = true;
      else if (now.hp > old.hp) heal = true;
    }
  }
  if (damage) cues.push('damage');
  if (heal) cues.push('heal');
  if (death) cues.push('death');
  return cues;
}

export function playCues(names) {
  names.forEach((name, index) => {
    if (index === 0) playSfx(name);
    else setTimeout(() => playSfx(name), index * 90);
  });
}

export function isMuted() {
  return muted;
}

export function setMuted(next) {
  muted = !!next;
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (_) { /* ignore */ }
}
