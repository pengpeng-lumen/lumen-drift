// Lumen Drift — boot and game loop. Serves the canvas at 1280x720, scales it to
// the window, and steps the world at the display's refresh rate.
// ?shot=cover|map|survey|win stages a frozen scene for screenshots: the world
// is built, staged, and then only rendered — never stepped — so the frame is
// the same on every run.

import { VIEW_H, VIEW_W } from './config.js';
import { consumePresses, createInput } from './input.js';
import { render } from './render.js';
import { SHOT_NAMES, stageShot } from './shots.js';
import { createWorld, launchWorld, nearStation, nearestPlanet, startScan, stepWorld, chooseEvent, chooseDraft, buyUpgrade, toggleMarket, sellResource, firePulse } from './world.js';
import { playAlarm, playDiscovery, playHit, playScanTick, playWin } from './audio.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? '1') || 1;
const shotName = params.get('shot');
const shotMode = shotName !== null && SHOT_NAMES.includes(shotName);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

let world = createWorld(seed);
const input = createInput(canvas);

if (shotMode) {
  stageShot(world, shotName);
  // One still frame, drawn after fonts settle; the loop below keeps painting
  // the same frame because the world is never stepped in shot mode.
  document.title = `Lumen Drift — shot ${shotName}`;
} else {
  document.title = 'Lumen Drift — a space exploration game';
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
function screenToWorld(sx, sy) {
  const rect = canvas.getBoundingClientRect();
  const px = ((sx - rect.left) / rect.width) * VIEW_W;
  const py = ((sy - rect.top) / rect.height) * VIEW_H;
  return { x: px - VIEW_W / 2 + world.ship.x, y: py - VIEW_H / 2 + world.ship.y };
}

let lastPhase = world.phase;
let lastSurveyed = world.surveyedCount;
let lastHull = world.ship.hull;
let lastFlare = world.flare.state;
let lastScan = null;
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
    world = createWorld(seed);
    lastPhase = world.phase;
    lastSurveyed = 0;
    lastHull = 100;
    lastFlare = 'quiet';
    lastScan = null;
  }
  if (pressed.launch && world.phase === 'title') launchWorld(world);
  if (pressed.market && world.phase === 'playing') toggleMarket(world);
  if (pressed.pulse && world.phase === 'playing') {
    if (firePulse(world)) playDiscovery();
  }
  // Draft first, then events (both ride on keys 1-3); market selling rides on
  // keys 1-7 while the market panel is open; otherwise keys buy upgrades.
  if (pressed.choice !== null && world.draft !== null) {
    if (chooseDraft(world, pressed.choice)) playDiscovery();
  } else if (pressed.choice !== null && world.event !== null) {
    if (chooseEvent(world, pressed.choice)) playDiscovery();
  } else if (pressed.upgrade !== null && world.marketOpen && world.phase === 'playing') {
    if (sellResource(world, pressed.upgrade)) playDiscovery();
  } else if (pressed.upgrade !== null && world.phase === 'playing') {
    if (buyUpgrade(world, pressed.upgrade)) playDiscovery();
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
    world.mouseTarget = screenToWorld(input.clickX, input.clickY);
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
  if (world.phase === 'won' && lastPhase !== 'won') playWin();
  if (world.phase === 'lost' && lastPhase !== 'lost') playAlarm();
  lastPhase = world.phase;

  // Docking hint.
  if (world.phase === 'playing' && nearStation(world) && world.ship.fuel > 95 && world.ship.hull > 98) {
    // Fully serviced: nothing to say.
  }

  // Status line for the footer (and for headless checks).
  const status = document.getElementById('status');
  if (status) {
    const near = nearestPlanet(world, 400);
    status.textContent = world.phase === 'playing'
      ? (near ? `Nearest: ${near.planet.name} — ${Math.round(near.edgeDistance)}px ${near.planet.surveyed ? '(surveyed)' : '(press E to scan)'}` : 'Deep space — pick a world on the map (M)')
      : '';
  }

  render(ctx, world, held);
  requestAnimationFrame(frame);
}

// Debug handle for play-testing: state, never a cheat in the shipped game.
window.__lumen = {
  get world() {
    return world;
  },
  version: 'lumen-drift-3.0.0',
};

requestAnimationFrame(frame);
