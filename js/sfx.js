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

const PATTERNS = {
  click: () => tone({ freq: 620, dur: 0.05, type: 'triangle', gain: 0.03 }),
  play: () => {
    tone({ freq: 420, dur: 0.08, type: 'triangle', gain: 0.04 });
    setTimeout(() => tone({ freq: 640, dur: 0.09, type: 'triangle', gain: 0.035 }), 50);
  },
  attack: () => {
    tone({ freq: 240, dur: 0.08, type: 'sawtooth', gain: 0.04, slide: -90 });
    setTimeout(() => tone({ freq: 120, dur: 0.14, type: 'square', gain: 0.05, slide: -40 }), 70);
  },
  damage: () => tone({ freq: 140, dur: 0.16, type: 'square', gain: 0.04, slide: -60 }),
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

export function isMuted() {
  return muted;
}

export function setMuted(next) {
  muted = !!next;
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (_) { /* ignore */ }
}
