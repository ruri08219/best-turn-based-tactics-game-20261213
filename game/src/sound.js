// sound.js — WebAudio synth effects only: no audio files, no network. The context
// is created on the first user gesture; every effect is a short oscillator blip.

let audioCtx = null;
let soundOn = true;

export function setSoundOn(on) { soundOn = on; }
export function isSoundOn() { return soundOn; }

function ctx() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(freq, dur, type = 'square', gain = 0.06, slideTo = null, delay = 0) {
  if (!soundOn) return;
  const c = ctx();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const playSelect = () => tone(660, 0.07, 'square', 0.04);
export const playMoveStep = () => tone(220, 0.05, 'triangle', 0.03);
export const playHit = () => { tone(180, 0.12, 'sawtooth', 0.08, 60); tone(90, 0.1, 'square', 0.05); };
export const playCrit = () => { tone(880, 0.1, 'square', 0.07); tone(140, 0.18, 'sawtooth', 0.09, 50, 0.05); };
export const playMiss = () => tone(500, 0.16, 'sine', 0.05, 140);
export const playHeal = () => { tone(523, 0.12, 'sine', 0.06); tone(784, 0.16, 'sine', 0.06, null, 0.09); };
export const playDeath = () => tone(300, 0.3, 'sawtooth', 0.07, 40);
export const playTurn = () => tone(440, 0.08, 'triangle', 0.04);
export const playVictory = () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.07, null, i * 0.12));
export const playDefeat = () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.22, 'triangle', 0.07, null, i * 0.14));
