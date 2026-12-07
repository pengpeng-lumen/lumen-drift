// The Rust Tide — boot and game loop. Serves the canvas at 1280x720, scales it to
// the window, and steps the world at the display's refresh rate.
// ?shot=cover|map|cards|win stages a frozen scene for screenshots: the world
// is built, staged, and then only rendered — never stepped — so the frame is
// the same on every run.
// Best-run record is kept in localStorage (title screen shows it); each run
// is a fresh deck + map, and the record persists between runs.

import { VIEW_H, VIEW_W, SHIP_PART_SLOTS, ATTACK_BUTTON } from './config.js';
import { consumePresses, createInput } from './input.js';
import { render } from './render.js';
import { SHOT_NAMES, stageShot } from './shots.js';
import { createWorld, launchWorld, nearStation, nearestPlanet, startScan, stepWorld, chooseEvent, chooseDraft, chooseAnomaly, buyUpgrade, toggleMarket, sellResource, firePulse, playCard, endEncounterTurn, fleeEncounter, removeCardAtStation, upgradeCardAtStation, toggleCardsView, runSummary, plantRelay, dropBeacon, cyclePowerRoute, toggleHelp, toggleTech, toggleLogbook, cycleFormation, refine, salvage, buyTechNode, cycleLivery, toggleCustom, chooseCustomSlot, chooseCustomOption, buyEscapePod, mineAsteroid, nearTrader, openBlackMarket, chooseBlackMarket, fireWeapon } from './world.js';
import { setDifficulty } from './difficulty.js';
import { inRadar, inViewButton, screenToCockpitTarget, toggleViewMode } from './cockpit.js';
import { playAlarm, playDiscovery, playHit, playScanTick, playWin, playCard as playCardSound, playDraft, playClick, playLose, playShoot, toggleMute, cycleVolume, setMusicTrack, isMuted, getVolume } from './audio.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? '1') || 1;
const shotName = params.get('shot');
const shotMode = shotName !== null && SHOT_NAMES.includes(shotName);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
// v7: 2x backing store (2560x1440) for finer, higher-resolution rendering —
// all game logic still draws in 1280x720 coordinates (render.js scales the
// context 2x), and screenshots stay 1280x720, just sharper.
canvas.width = VIEW_W * 2;
canvas.height = VIEW_H * 2;

const BEST_KEY = 'lumen-drift-best-run';
function loadBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function saveBest(summary) {
  try {
    const prev = loadBest();
    if (!prev || summary.score > prev.score) window.localStorage.setItem(BEST_KEY, JSON.stringify(summary));
  } catch {
    // Storage is a nicety: never let it break the game.
  }
}

let world = createWorld(seed, loadBest(), new Date().toISOString().slice(0, 10)); // today's daily contract
const input = createInput(canvas);

if (shotMode) {
  stageShot(world, shotName);
  // One still frame, drawn after fonts settle; the loop below keeps painting
  // the same frame because the world is never stepped in shot mode.
  document.title = `The Rust Tide — shot ${shotName}`;
} else {
  document.title = 'The Rust Tide — a space exploration game';
}

function fitCanvas() {
  // The footer lines (#status, #help) sit below the canvas: leave room for
  // them, or the flex column would push the canvas top out of the viewport.
  const footer = 56;
  const scale = Math.min(window.innerWidth / VIEW_W, (window.innerHeight - footer) / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// Click-to-target: convert the click from screen space to world space.
// v10: in the cockpit view a tap picks a bearing from its x and a distance
// from its y (low on the glass = close, up by the horizon = far); in the
// chase view it is the old top-down offset from the ship.
function screenToWorld(sx, sy) {
  const rect = canvas.getBoundingClientRect();
  const px = ((sx - rect.left) / rect.width) * VIEW_W;
  const py = ((sy - rect.top) / rect.height) * VIEW_H;
  if (world.viewMode !== 'chase' && world.phase === 'playing') {
    return screenToCockpitTarget(world.ship.x, world.ship.y, world.ship.angle, px, py);
  }
  return { x: px - VIEW_W / 2 + world.ship.x, y: py - VIEW_H / 2 + world.ship.y };
}

let lastPhase = world.phase;
let lastSurveyed = world.surveyedCount;
let lastHull = world.ship.hull;
let lastFlare = world.flare.state;
let lastScan = null;
let lastEncounter = null;
let lastTime = performance.now();

function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  const pressed = consumePresses(input);

  if (shotMode) {
    render(ctx, world, input);
    requestAnimationFrame(frame);
    return;
  }

  // Edge actions.
  if (pressed.restart) {
    world = createWorld(seed, loadBest(), new Date().toISOString().slice(0, 10));
    lastPhase = world.phase;
    lastSurveyed = 0;
    lastHull = 100;
    lastFlare = 'quiet';
    lastScan = null;
    lastEncounter = null;
    setMusicTrack('title');
  }
  // Title screen (v6.0.1 fix): EXPLICIT buttons only, matching the rects
  // drawn in render.js. START launches on the FIRST click; HOW TO PLAY
  // opens the tutorial; the tutorial closes only via its BACK button, H,
  // or Esc. A click anywhere else on the title does nothing, a click on
  // the open tutorial does nothing (except its BACK button), and Enter /
  // Space launch only while the tutorial is closed — so no click or key
  // can ever be consumed by the panel it just opened, and no tap can
  // toggle title -> help -> title -> game.
  const TITLE_START = { x0: 120, y0: 530, x1: 640, y1: 606 };
  const TITLE_HELP = { x0: 120, y0: 626, x1: 640, y1: 686 };
  const HELP_BACK = { x0: 440, y0: 660, x1: 840, y1: 710 };
  const inRect = (x, y, r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
  if (world.phase === 'title') {
    // v7 difficulty: keys 1/2/3 pick EASY / STANDARD / HARD on the title
    // screen only — they never launch, and they never fire in flight
    // (there, 1-5 play cards and 1-7 buy upgrades).
    if (pressed.choice !== null && !world.helpOpen) {
      if (setDifficulty(world, pressed.choice)) playClick();
      pressed.choice = null;
    }
    if (input.clickX !== null && input.clickY !== null) {
      const cx = input.clickX;
      const cy = input.clickY;
      input.clickX = null;
      input.clickY = null;
      pressed.launch = false; // clicks never launch by themselves; rects decide
      if (world.helpOpen) {
        if (inRect(cx, cy, HELP_BACK)) {
          toggleHelp(world);
          playClick();
        }
      } else if (inRect(cx, cy, TITLE_START)) {
        launchWorld(world);
        setMusicTrack('flight');
        playClick();
      } else if (inRect(cx, cy, TITLE_HELP)) {
        toggleHelp(world);
        playClick();
      }
    }
    if (pressed.help) {
      toggleHelp(world);
      playClick();
    } else if (pressed.escape && world.helpOpen) {
      toggleHelp(world);
      playClick();
    } else if (pressed.launch && !world.helpOpen) {
      launchWorld(world);
      setMusicTrack('flight');
    }
  }
  if (pressed.volume) {
    const v = cycleVolume();
    if (!isMuted()) setMusicTrack(world.phase === 'title' ? 'title' : world.encounter ? 'combat' : 'flight');
    playClick();
  }
  if (pressed.mute) {
    const m = toggleMute();
    if (m) setMusicTrack(null);
    else setMusicTrack(world.phase === 'title' ? 'title' : world.encounter ? 'combat' : 'flight');
  }
  if (pressed.cards && (world.phase === 'playing' || world.phase === 'map')) {
    toggleCardsView(world);
    playClick();
  }
  // v8: T opens the black market when the trader is close, else the station market.
  if (pressed.market && world.phase === 'playing') {
    if (world.blackMarket !== null) world.blackMarket = null;
    else if (nearTrader(world)) { if (openBlackMarket(world)) playClick(); }
    else toggleMarket(world);
  }
  if (pressed.pulse && world.phase === 'playing') {
    if (firePulse(world)) playDiscovery();
  }
  // v5 breadth keys: G plants the Chart Relay, J drops a named beacon,
  // Y cycles the power routing.
  if (pressed.relay && world.phase === 'playing') {
    if (plantRelay(world)) playDiscovery();
  }
  if (pressed.beacon && world.phase === 'playing') {
    if (dropBeacon(world)) playDiscovery();
  }
  if (pressed.route && world.phase === 'playing') {
    if (cyclePowerRoute(world)) playClick();
  }
  // v6 breadth keys: I tech tree, L logbook, O drone formation, Q refinery,
  // Z salvage. (H is the title-screen help key, handled above.)
  if (pressed.tech && world.phase === 'playing') {
    if (toggleTech(world)) playClick();
  }
  if (pressed.logbook && world.phase === 'playing') {
    if (toggleLogbook(world)) playClick();
  }
  if (pressed.formation && world.phase === 'playing') {
    if (cycleFormation(world)) playClick();
  }
  if (pressed.refinery && world.phase === 'playing') {
    if (refine(world)) playDiscovery();
  }
  if (pressed.salvage && world.phase === 'playing') {
    if (salvage(world)) playDiscovery();
  }
  // v7 livery: K repaints the ship in flight.
  if (pressed.livery && world.phase === 'playing') {
    if (cycleLivery(world)) playClick();
  }
  // v8 shipyard: S opens it at the station; X drills the nearest asteroid.
  if (pressed.shipyard && world.phase === 'playing') {
    if (toggleCustom(world)) playClick();
  }
  if (pressed.endTurn && world.encounter === null && world.phase === 'playing'
    && world.customOpen === false && world.blackMarket === null) {
    if (mineAsteroid(world)) playDiscovery();
  }
  // v8 panels own the number keys while open: shipyard 1-3 picks a part in
  // the current slot, 4 moves to the next slot, 5 buys the escape pod;
  // black market 1-2 buys, 3 leaves.
  if (world.customOpen) {
    if (pressed.choice !== null && pressed.choice < 3) {
      if (chooseCustomOption(world, pressed.choice)) playDiscovery();
    } else if (pressed.upgrade === 3) {
      if (chooseCustomSlot(world, (world.customSlot + 1) % SHIP_PART_SLOTS.length)) playClick();
    } else if (pressed.upgrade === 4) {
      if (buyEscapePod(world)) playDiscovery();
    }
  } else if (world.blackMarket !== null) {
    if (pressed.choice !== null) {
      if (chooseBlackMarket(world, pressed.choice)) playDiscovery();
    }
  } else if (world.encounter !== null) {
    if (pressed.choice !== null && pressed.choice < 5) {
      if (playCard(world, pressed.choice)) playCardSound();
    } else if (pressed.endTurn) {
      endEncounterTurn(world);
      playClick();
    } else if (pressed.flee) {
      fleeEncounter(world);
      playHit();
    }
  } else if (pressed.choice !== null && world.anomaly !== null) {
    // Anomaly cards answer first, then the draft or event under them.
    if (chooseAnomaly(world, pressed.choice)) playDiscovery();
  } else if (pressed.choice !== null && world.draft !== null) {
    if (chooseDraft(world, pressed.choice)) playDraft();
  } else if (pressed.choice !== null && world.event !== null) {
    if (chooseEvent(world, pressed.choice)) playDiscovery();
  } else if (pressed.choice !== null && world.phase === 'playing' && !world.cardsOpen && !world.marketOpen) {
    // Flight hand: keys 1-5 play a card from the hand.
    if (playCard(world, pressed.choice)) playCardSound();
  } else if (pressed.upgrade !== null && world.marketOpen && world.phase === 'playing') {
    if (sellResource(world, pressed.upgrade)) playDiscovery();
  } else if (pressed.upgrade !== null && world.techOpen && world.phase === 'playing') {
    if (buyTechNode(world, pressed.upgrade)) playDiscovery();
  } else if (pressed.upgrade !== null && world.phase === 'playing') {
    if (buyUpgrade(world, pressed.upgrade)) playDiscovery();
  }
  // Card smith (at the station): B removes, N upgrades.
  if (pressed.remove && world.phase === 'playing') {
    if (removeCardAtStation(world)) playDraft();
  }
  if (pressed.upgradeCard && world.phase === 'playing') {
    if (upgradeCardAtStation(world)) playDraft();
  }
  if (pressed.pause && (world.phase === 'playing' || world.phase === 'paused')) {
    world.phase = world.phase === 'playing' ? 'paused' : 'playing';
  }
  if (pressed.map && (world.phase === 'playing' || world.phase === 'map')) {
    world.phase = world.phase === 'playing' ? 'map' : 'playing';
  }
  if (pressed.scan && world.phase === 'playing') {
    if (startScan(world)) playDiscovery();
  }
  if (input.clickX !== null && input.clickY !== null && world.phase === 'playing') {
    // v10: a tap on the VIEW button or the radar scope flips cockpit <->
    // chase view — it never steers the ship and never fires the gun.
    // v9: a tap on the ATTACK button fires the gun — it never steers the
    // ship. Every other tap sets an auto-pilot target as before.
    if (inViewButton(input.clickX, input.clickY)
      || (world.viewMode !== 'chase' && inRadar(input.clickX, input.clickY))) {
      toggleViewMode(world);
      playClick();
    } else if (input.clickX >= ATTACK_BUTTON.x && input.clickX <= ATTACK_BUTTON.x + ATTACK_BUTTON.w
      && input.clickY >= ATTACK_BUTTON.y && input.clickY <= ATTACK_BUTTON.y + ATTACK_BUTTON.h) {
      if (fireWeapon(world)) playShoot();
    } else {
      world.mouseTarget = screenToWorld(input.clickX, input.clickY);
    }
    input.clickX = null;
    input.clickY = null;
  } else {
    input.clickX = null;
    input.clickY = null;
  }

  // Steer toward a clicked target: gentle auto-pilot, cancelled by manual keys.
  const held = { left: input.left, right: input.right, thrust: input.thrust, brake: input.brake };
  if (world.mouseTarget && world.phase === 'playing' && !input.left && !input.right && !input.thrust) {
    const dx = world.mouseTarget.x - world.ship.x;
    const dy = world.mouseTarget.y - world.ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 30) {
      world.mouseTarget = null;
    } else {
      const want = Math.atan2(dy, dx);
      let diff = want - world.ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > 0.25) held.left = diff < 0;
      if (Math.abs(diff) > 0.25) held.right = diff > 0;
      if (Math.abs(diff) < 0.6) held.thrust = true;
    }
  }

  const wasScanning = world.scan !== null;
  // v9: hold Shift or the ATTACK button to keep firing the gun.
  if ((input.fireHeld || input.attackHeld) && world.phase === 'playing') {
    if (fireWeapon(world)) playShoot();
  }
  stepWorld(world, held, dt);

  // Sounds on state changes (edges only).
  if (world.scan !== null && !wasScanning) playDiscovery();
  if (world.scan !== null && world.scan !== lastScan) playScanTick();
  lastScan = world.scan;
  if (world.surveyedCount > lastSurveyed) playDiscovery();
  lastSurveyed = world.surveyedCount;
  if (world.ship.hull < lastHull - 5) playHit();
  lastHull = world.ship.hull;
  if (world.flare.state === 'warning' && lastFlare !== 'warning') playAlarm();
  lastFlare = world.flare.state;
  if (world.encounter !== null && lastEncounter === null) {
    setMusicTrack('combat');
    playAlarm();
  }
  if (world.encounter === null && lastEncounter !== null && world.phase === 'playing') {
    setMusicTrack('flight');
  }
  lastEncounter = world.encounter;
  if (world.phase === 'won' && lastPhase !== 'won') {
    playWin();
    setMusicTrack('title');
    saveBest(runSummary(world));
  }
  if (world.phase === 'lost' && lastPhase !== 'lost') {
    playLose();
    setMusicTrack(null);
    saveBest(runSummary(world));
  }
  lastPhase = world.phase;

  // Status line for the footer (and for headless checks).
  const status = document.getElementById('status');
  if (status) {
    const near = nearestPlanet(world, 400);
    status.textContent = world.phase === 'playing'
      ? (near ? `Nearest: ${near.planet.name} — ${Math.round(near.edgeDistance)}px ${near.planet.surveyed ? '(surveyed)' : '(press E to scan)'}` : 'Deep space — pick a world on the map (M)')
      : '';
  }
  const muteLine = document.getElementById('mute-line');
  if (muteLine) {
    muteLine.textContent = isMuted() ? 'Sound: MUTED (U to unmute)' : `Sound: on · volume ${Math.round(getVolume() * 100)}% (U mute · V volume)`;
  }

  render(ctx, world, held);
  requestAnimationFrame(frame);
}

// Debug handle for play-testing: state, never a cheat in the shipped game.
window.__lumen = {
  get world() {
    return world;
  },
  version: 'the-rust-tide-10.0.0',
};

requestAnimationFrame(frame);
