// Lumen Drift — sound: synthesised WebAudio SFX plus bundled music loops.
// Music files live under game/audio/ (local files only, no network):
//   title.mp3  — "Frozen Star" by Kevin MacLeod (CC-BY 4.0), trimmed to 75 s
//   flight.mp3 — "Space 1990" by Kevin MacLeod (CC-BY 4.0), trimmed to 90 s
//   combat.mp3 — "Space Fighter Loop" by Kevin MacLeod (CC-BY 4.0), full loop
// Full credits: game/src/AUDIO-CREDITS.md. Music starts only after a user
// gesture (browser autoplay rule); U mutes, V cycles the volume.

let ctx = null;
let muted = false;
let volume = 0.6;
let musicEl = null;
let musicTrack = null;

export function isMuted() {
  return muted;
}

export function getVolume() {
  return volume;
}

export function toggleMute() {
  muted = !muted;
  if (musicEl) musicEl.muted = muted;
  return muted;
}

export function cycleVolume() {
  volume = volume >= 1 ? 0.3 : volume >= 0.6 ? 1 : 0.6;
  if (musicEl) musicEl.volume = volume;
  return volume;
}

export function setMusicTrack(track) {
  // track: 'title' | 'flight' | 'combat' | null. Only runs after a gesture.
  if (muted) return;
  if (track === musicTrack && musicEl && !musicEl.paused) return;
  try {
    if (!musicEl) {
      musicEl = new Audio();
      musicEl.loop = true;
      musicEl.volume = volume;
      musicEl.preload = 'auto';
    }
    if (track === null) {
      musicEl.pause();
      musicTrack = null;
      return;
    }
    const src = `./audio/${track}.mp3`;
    if (musicEl.getAttribute('src') !== src) musicEl.setAttribute('src', src);
    musicTrack = track;
    const p = musicEl.play();
    if (p && typeof p.catch === 'function') p.catch(() => { /* autoplay blocked until a gesture */ });
  } catch {
    // Music is garnish: never let it break the game.
  }
}

export function stopMusic() {
  setMusicTrack(null);
}

function audio() {
  if (muted) return null;
  try {
    if (ctx === null) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      // resume() returns a promise: catch it, or a rejected resume (e.g.
      // the page navigating away mid-resume) surfaces as an unhandled
      // rejection / console error in Firefox.
      ctx.resume().catch(() => {});
    }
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

// v9: the gun's laser zap — a short descending square tone.
export function playShoot() {
  tone(880, 0.12, 'square', 0.05);
  tone(440, 0.1, 'square', 0.04, 0.03);
}

export function playWin() {
  tone(523, 0.15, 'sine', 0.08);
  tone(659, 0.15, 'sine', 0.08, 0.12);
  tone(784, 0.15, 'sine', 0.08, 0.24);
  tone(1047, 0.4, 'sine', 0.09, 0.36);
}

export function playCard() {
  tone(660, 0.08, 'triangle', 0.09);
  tone(990, 0.12, 'triangle', 0.07, 0.05);
}

export function playDraft() {
  tone(392, 0.1, 'sine', 0.08);
  tone(523, 0.1, 'sine', 0.08, 0.08);
  tone(659, 0.18, 'sine', 0.08, 0.16);
}

export function playClick() {
  tone(1200, 0.04, 'sine', 0.04);
}

export function playThrust() {
  tone(160, 0.12, 'sawtooth', 0.03);
}

export function playPickup() {
  tone(880, 0.08, 'sine', 0.06);
  tone(1174, 0.14, 'sine', 0.06, 0.06);
}

export function playLose() {
  tone(330, 0.25, 'sine', 0.08);
  tone(262, 0.25, 'sine', 0.08, 0.22);
  tone(196, 0.5, 'sine', 0.08, 0.44);
}
