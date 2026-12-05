// Lumen Drift — sound, synthesised with WebAudio. No audio files, no network:
// short beeps for scans, a little arpeggio for a discovery, a low alarm for
// flares and hits. Silent until the first user gesture creates the context.

let ctx = null;
let muted = false;

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function audio() {
  if (muted) return null;
  try {
    if (ctx === null) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq, duration, type = 'sine', gain = 0.08, when = 0) {
  const ac = audio();
  if (ac === null) return;
  try {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const t0 = ac.currentTime + when;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  } catch {
    // Sound is garnish: never let it break the game.
  }
}

export function playScanTick() {
  tone(880, 0.07, 'sine', 0.05);
}

export function playDiscovery() {
  tone(523, 0.12, 'sine', 0.08);
  tone(659, 0.12, 'sine', 0.08, 0.09);
  tone(784, 0.22, 'sine', 0.08, 0.18);
}

export function playAlarm() {
  tone(196, 0.3, 'sawtooth', 0.05);
  tone(196, 0.3, 'sawtooth', 0.05, 0.35);
}

export function playHit() {
  tone(90, 0.25, 'square', 0.09);
}

export function playWin() {
  tone(523, 0.15, 'sine', 0.08);
  tone(659, 0.15, 'sine', 0.08, 0.12);
  tone(784, 0.15, 'sine', 0.08, 0.24);
  tone(1047, 0.4, 'sine', 0.09, 0.36);
}
