// The Rust Tide v10 — first-person cockpit presentation.
//
// The simulation stays exactly as it is (top-down x/y world, ship heading,
// planets, prey ships, bullets). Only the rendering changes: every visible
// entity is projected into a forward viewport with a perspective divide,
// far-to-near (painter's algorithm), and the cockpit — canopy struts,
// dashboard with round dials, radar scope, compass strip — is drawn last
// as a static overlay.
//
// Technique, as recommended by the v10 reference research
// (COCKPIT-REFERENCES.md): project the existing 2D world, don't rewrite
// the sim; 3-layer parallax starfield for speed feel; planets as giant
// discs scaled by depth; cockpit frame + dials as a static overlay; the
// old top-down view stays one click away (VIEW button / radar scope).
// Ideas only were borrowed — from suncal/drift (cockpit-mode toggle +
// canopy + 58° camera + thrust shake), jtwebguy/hog-desert (camera-mode
// cycle, HUD layered above the viewport), lauramionel/cayley-flight-
// simulator (real round dials with needles instead of tiny text rows),
// gray0072/ivan (cockpit UI as a separate module, touch support),
// underratedgitter/Event-Horizon (proof that first-person flight works
// in pure Canvas 2D, zero deps) and mbparks/StarshipSimulatorASMR
// (compass + radar + mission clock + lit-side planets + nav-light ships).
// Every line below is our own code, drawn in Canvas 2D, no copied art,
// names or text. No WebGL, no CDN — the game still runs fully offline.

import {
  VIEW_W, VIEW_H, BLACKHOLE, PULSAR, SUN_RADIUS, WARP_GATES,
  SHIP_MAX_SPEED, ATTACK_BUTTON,
} from './config.js';
import { nearestCombatTarget, shieldMax, weaponName } from './combat.js';
import { canEat, preyDef, preyRadius, sizeTierName } from './prey.js';
import { distance, fuelMax, hullMax, nearestPlanet, scoreOf, solOf } from './world.js';
import { diffDeadlineSols } from './difficulty.js';
import { medalCount } from './logbook.js';

// --- Cockpit geometry (view space, 1280x720) ---
export const COCKPIT = {
  CX: VIEW_W / 2, // viewport centre x
  HORIZON: 300, // vanishing line: far objects sit here, near ones sink below it
  FOCAL: 1150, // focal length in px — 2*atan(640/1150) ≈ 58° field of view
  DASH_TOP: 528, // dashboard starts here; the viewport is everything above it
  NEAR: 30, // cull anything closer than this (behind / inside the nose)
  FAR: 2600, // depth at which an object sinks onto the horizon line
  MAX_R: 430, // biggest disc a planet may paint on screen
};
export const VIEW_BUTTON = { x: 800, y: 600, w: 140, h: 80 }; // toggles cockpit <-> chase
export const RADAR = { x: 140, y: 636, r: 62, range: 1500 }; // radar scope on the dashboard

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
// Deterministic hash in [0,1) — star placement must not flicker frame to frame.
function hash(n, salt) {
  const s = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function hexA(hex, a) {
  const h = String(hex || '#ffffff').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return hex;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

// --- Pure projection (unit-testable, no canvas) ---
// Rotate a world point into camera space: depth = forward distance,
// lateral = sideways offset (positive = to the ship's right). Then the
// perspective divide: screenX = CX + lateral/depth * FOCAL, and the
// screenY sinks from the horizon toward the dashboard as depth shrinks,
// so near things look big and low and far things sit small on the horizon.
export function projectCockpit(shipX, shipY, heading, x, y) {
  const dx = x - shipX;
  const dy = y - shipY;
  const cosH = Math.cos(heading);
  const sinH = Math.sin(heading);
  const depth = dx * cosH + dy * sinH;
  const lateral = dx * -sinH + dy * cosH;
  if (depth <= COCKPIT.NEAR) return { depth, lateral, visible: false, sx: 0, sy: 0, scale: 0 };
  const scale = COCKPIT.FOCAL / depth;
  const sx = COCKPIT.CX + (lateral / depth) * COCKPIT.FOCAL;
  const t = clamp(1 - depth / COCKPIT.FAR, 0, 1);
  const sy = COCKPIT.HORIZON + t * t * 190;
  return { depth, lateral, visible: true, sx, sy, scale };
}

// Inverse of the projection, for click-to-steer: a tap on the viewport
// picks a bearing from its x and a distance from its y (low on the glass
// = close, up by the horizon = far), and the autopilot flies there.
export function screenToCockpitTarget(shipX, shipY, heading, sx, sy) {
  const bearing = Math.atan2(sx - COCKPIT.CX, COCKPIT.FOCAL);
  const t = clamp((sy - COCKPIT.HORIZON) / 190, 0, 1);
  const dist = clamp(COCKPIT.FAR * (1 - t * t), 250, 2400);
  const a = heading + bearing;
  return { x: shipX + Math.cos(a) * dist, y: shipY + Math.sin(a) * dist };
}

export function toggleViewMode(world) {
  world.viewMode = world.viewMode === 'chase' ? 'cockpit' : 'chase';
  return world.viewMode;
}

// --- Small drawing helpers (own code, same realistic style as render.js) ---
function disc(ctx, x, y, r, base, dark, light) {
  const atmo = ctx.createRadialGradient(x, y, r * 0.92, x, y, r * 1.18);
  atmo.addColorStop(0, hexA(light, 0.28));
  atmo.addColorStop(0.6, hexA(light, 0.1));
  atmo.addColorStop(1, hexA(light, 0));
  ctx.fillStyle = atmo;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.18, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.45, y - r * 0.5, r * 0.08, x, y, r * 1.05);
  g.addColorStop(0, light);
  g.addColorStop(0.45, base);
  g.addColorStop(0.85, dark);
  g.addColorStop(1, dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  const t = ctx.createRadialGradient(x + r * 0.7, y + r * 0.65, r * 0.1, x + r * 0.7, y + r * 0.65, r * 1.35);
  t.addColorStop(0, 'rgba(2, 4, 12, 0.55)');
  t.addColorStop(0.55, 'rgba(2, 4, 12, 0.22)');
  t.addColorStop(1, 'rgba(2, 4, 12, 0)');
  ctx.fillStyle = t;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

function label(ctx, text, x, y, size, color, align = 'center') {
  // Centre-aligned labels are clamped inside the glass so an object at
  // the viewport edge (trader, warp gate, wreck) never paints half its
  // name off the screen; left-aligned labels (top bar, ticker) are untouched.
  // v11: labels high on the glass (y < 270) are also kept clear of the two
  // diagonal canopy struts, which are drawn last and would otherwise cover
  // the middle of any long label that crosses them (the trader's label
  // was unreadable on the v10 cover for exactly this reason).
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (align === 'center') {
    const w = ctx.measureText(text).width;
    // 30px clear of each 22px side pillar (drawn last, it would eat the
    // first letters of any label that touches the glass edge — the v11
    // cover lost "On" off Onyx-14 and "Si" off "Silent seas" that way).
    x = Math.max(w / 2 + 30, Math.min(VIEW_W - w / 2 - 30, x));
    if (y < 270) x = Math.max(250, Math.min(1030, x));
  }
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
}

// --- v11 motion helpers (pure, unit-tested): shooting stars + shake ---
// A shooting star crosses the glass every ~4 s, deterministic in mission
// time so staged screenshots are reproducible: 3 lanes, one streak each.
export function shootingStarAt(time, k) {
  const cycle = 4;
  const t = ((time + k * 1.33) % cycle + cycle) % cycle;
  if (t > 0.9) return null;
  const p = t / 0.9;
  const sx0 = 260 + hash(k, 11) * 760;
  const sy0 = 60 + hash(k, 12) * 160;
  const dx = 160 + hash(k, 13) * 120;
  const dy = 26 + hash(k, 14) * 30;
  return { x0: sx0 + dx * p, y0: sy0 + dy * p, x1: sx0 + dx * p - dx * 0.22, y1: sy0 + dy * p - dy * 0.22, alpha: 1 - p };
}
// Nebula shimmer: slow breathing glow, phase per nebula, 0.64..1.
export function nebulaShimmer(time, phase) {
  return 0.82 + 0.18 * Math.sin(time * 0.6 + phase);
}
// Camera shake amount 0..1: thrust rumble + a kick while the gun fires.
// Dials stay readable — the shake only ever moves the viewport, never the
// dashboard overlay (drawCockpit translates the viewport, then restores).
export function shakeAmount(speed, fireCooldown) {
  const thrust = clamp((speed - 150) / 430, 0, 1);
  const tremor = speed > 30 ? 0.08 : 0;
  const kick = (fireCooldown ?? 0) > 0.15 ? 0.3 : 0;
  return clamp(thrust + tremor + kick, 0, 1);
}

// --- The forward viewport: everything the pilot sees through the glass ---
function drawStars(ctx, world) {
  const speed = Math.hypot(world.ship.vx, world.ship.vy);
  const heading = world.ship.angle;
  // Three parallax layers: far stars barely move with heading, near ones
  // sweep past — plus speed streaks, so thrust reads as motion even
  // when nothing else is in view (the Princeton / StarshipSimulator trick:
  // dust + star streaks are what sell forward flight).
  for (let layer = 0; layer < 3; layer++) {
    const n = 70 - layer * 15;
    for (let i = 0; i < n; i++) {
      const bearing = hash(i, layer * 7 + 1) * Math.PI * 2;
      const elev = (hash(i, layer * 7 + 2) - 0.52) * 0.95;
      const rel = wrapAngle(bearing - heading);
      if (Math.abs(rel) > 0.62) continue;
      const sx = COCKPIT.CX + Math.tan(rel) * COCKPIT.FOCAL;
      const sy = COCKPIT.HORIZON - Math.tan(elev) * COCKPIT.FOCAL * 0.55;
      if (sy < -10 || sy > COCKPIT.DASH_TOP + 10) continue;
      const bright = hash(i, layer * 7 + 3);
      const size = layer === 0 ? 1 : layer === 1 ? 1.6 : 2.4;
      // v11: stars twinkle — a slow sine per star, so the sky feels alive
      // even when the ship is still.
      const twinkle = 0.72 + 0.28 * Math.sin(world.time * 2 + i * 1.7 + layer);
      const alpha = (0.35 + layer * 0.25 + bright * 0.25) * twinkle;
      ctx.fillStyle = bright > 0.85 ? `rgba(255, 240, 200, ${alpha})` : `rgba(232, 238, 255, ${alpha})`;
      if (speed > 40 && layer === 2) {
        // Streak: a short line radiating away from the vanishing point.
        const dx = sx - COCKPIT.CX;
        const dy = sy - COCKPIT.HORIZON;
        const len = Math.hypot(dx, dy) || 1;
        const streak = clamp(speed / 430, 0, 1) * 22;
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + (dx / len) * streak, sy + (dy / len) * streak);
        ctx.stroke();
      } else {
        ctx.fillRect(sx - size / 2, sy - size / 2, size, size);
      }
    }
  }
  // v11: shooting stars — one streak always somewhere in the glass.
  for (let k = 0; k < 3; k++) {
    const s = shootingStarAt(world.time, k);
    if (!s) continue;
    const g = ctx.createLinearGradient(s.x0, s.y0, s.x1, s.y1);
    g.addColorStop(0, `rgba(255, 250, 230, ${0.9 * s.alpha})`);
    g.addColorStop(1, 'rgba(255, 250, 230, 0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x0, s.y0);
    ctx.lineTo(s.x1, s.y1);
    ctx.stroke();
  }
}

function drawNebulaGlows(ctx, world) {
  const { x, y, angle } = world.ship;
  for (const nb of world.nebulae || []) {
    const p = projectCockpit(x, y, angle, nb.x, nb.y);
    if (!p.visible) continue;
    const r = clamp(nb.r * p.scale * 0.35, 40, 520);
    if (p.sx < -r || p.sx > VIEW_W + r || p.sy < -r || p.sy > COCKPIT.DASH_TOP + r) continue;
    // v11: nebulae shimmer — the glow breathes slowly instead of sitting flat.
    const shimmer = nebulaShimmer(world.time, nb.x * 0.001 + nb.y * 0.0017);
    const g = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, r);
    g.addColorStop(0, hexA(nb.color, 0.32 * shimmer));
    g.addColorStop(0.6, hexA(nb.color, 0.13 * shimmer));
    g.addColorStop(1, hexA(nb.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// One projected entity: { depth, kind, x, y, r, draw } — collected, then
// painted far-to-near so near ships correctly cover far planets.
function collectEntities(world) {
  const { x, y, angle } = world.ship;
  const out = [];
  const add = (wx, wy, kind, data) => {
    const p = projectCockpit(x, y, angle, wx, wy);
    if (p.visible) out.push({ ...p, kind, ...data });
  };
  add(0, 0, 'sun', {});
  for (const p of world.planets) add(p.x, p.y, 'planet', { planet: p });
  add(world.station.x, world.station.y, 'station', {});
  add(world.comet.x, world.comet.y, 'comet', {});
  add(Math.cos(BLACKHOLE.angle) * BLACKHOLE.orbit, Math.sin(BLACKHOLE.angle) * BLACKHOLE.orbit, 'blackhole', {});
  add(Math.cos(PULSAR.angle) * PULSAR.orbit, Math.sin(PULSAR.angle) * PULSAR.orbit, 'pulsar', {});
  for (const a of world.asteroids || []) add(a.x, a.y, 'asteroid', { a });
  for (const m of world.mines || []) if (m.armed) add(m.x, m.y, 'mine', {});
  for (const w of world.wrecks || []) add(w.x, w.y, 'wreck', { wreck: w });
  for (const g of WARP_GATES) add(g.x, g.y, 'gate', { gate: g });
  for (const b of world.beacons || []) add(b.x, b.y, 'beacon', { name: b.name });
  if (world.relay) {
    const rp = world.planets.find((pl) => pl.id === world.relay.planetId);
    if (rp) add(rp.x, rp.y, 'relay', {});
  }
  for (const t of world.traffic || []) {
    const a = t.angle + t.speed * world.time;
    add(Math.cos(a) * t.orbit, Math.sin(a) * t.orbit, 'traffic', { traffic: t, heading: a + (t.speed >= 0 ? Math.PI / 2 : -Math.PI / 2) });
  }
  for (const prey of world.prey || []) add(prey.x, prey.y, 'prey', { prey });
  add(world.trader.x, world.trader.y, 'trader', {});
  if (world.rescuePod) add(world.rescuePod.x, world.rescuePod.y, 'rescue', {});
  if (world.pet) add(world.pet.x, world.pet.y, 'pet', {});
  for (const b of world.scannables || []) add(b.x, b.y, 'scannable', { body: b });
  out.sort((a, b) => b.depth - a.depth);
  return out;
}

function drawEntity(ctx, world, e) {
  const r = (worldUnits) => clamp(worldUnits * e.scale, 2, COCKPIT.MAX_R);
  switch (e.kind) {
    case 'sun': {
      const sr = r(SUN_RADIUS);
      const glow = ctx.createRadialGradient(e.sx, e.sy, 0, e.sx, e.sy, sr * 3);
      glow.addColorStop(0, 'rgba(255, 200, 90, 0.85)');
      glow.addColorStop(0.4, 'rgba(255, 150, 60, 0.35)');
      glow.addColorStop(1, 'rgba(255, 140, 50, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(e.sx, e.sy, sr * 3, 0, Math.PI * 2);
      ctx.fill();
      disc(ctx, e.sx, e.sy, sr, '#ffd94d', '#c07a20', '#fff3c4');
      if (e.depth < 2000) label(ctx, 'SOL', e.sx, e.sy + sr + 16, 13, '#ffc95e');
      break;
    }
    case 'planet': {
      const p = e.planet;
      const pr = r(p.size);
      disc(ctx, e.sx, e.sy, pr, p.color, p.dark, p.accent);
      if (p.size >= 40 && pr > 30) {
        // Gas-giant bands + ring, clipped to the disc.
        ctx.save();
        ctx.beginPath();
        ctx.arc(e.sx, e.sy, pr, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = hexA(p.dark, 0.5);
        for (let i = 0; i < 3; i++) {
          const by = e.sy - pr + (0.25 + i * 0.25) * pr * 2;
          ctx.fillRect(e.sx - pr, by - pr * 0.06, pr * 2, pr * 0.12);
        }
        ctx.restore();
        ctx.strokeStyle = hexA(p.accent, 0.55);
        ctx.lineWidth = Math.max(2, pr * 0.05);
        ctx.beginPath();
        ctx.ellipse(e.sx, e.sy, pr * 1.5, pr * 0.4, -0.3, 0, Math.PI * 2);
        ctx.stroke();
      }
      const showLabel = pr > 14 || p.id === world.scan?.planet?.id;
      if (showLabel) {
        const tag = `${p.surveyed ? '✓ ' : ''}${p.echo && !p.surveyed ? '♪ ' : ''}${p.name}`;
        label(ctx, tag, e.sx, e.sy - pr - 14, 13, p.surveyed ? '#8fe8dd' : '#e8eeff');
        if (pr > 30 && e.sy + pr + 15 < 470) label(ctx, `${p.kind} · ${Math.round(e.depth)}px`, e.sx, e.sy + pr + 15, 11, 'rgba(200, 212, 255, 0.8)');
      }
      if (world.scan && world.scan.planet && world.scan.planet.id === p.id) {
        ctx.strokeStyle = '#8fe8dd';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.sx, e.sy, pr + 10, -Math.PI / 2, -Math.PI / 2 + world.scan.progress * Math.PI * 2);
        ctx.stroke();
        label(ctx, `SCANNING ${p.name} ${Math.floor(world.scan.progress * 100)}%`, e.sx, e.sy - pr - 32, 14, '#8fe8dd');
      }
      if (world.relay && world.relay.planetId === p.id) {
        label(ctx, world.colony ? `★ COLONY Lv${world.colony.level}` : '★ CHART RELAY', e.sx, e.sy + pr + 30, 12, '#f0d47a');
      }
      break;
    }
    case 'station': {
      const sr = r(30);
      ctx.strokeStyle = '#8fe8dd';
      ctx.lineWidth = Math.max(2, sr * 0.12);
      ctx.beginPath();
      ctx.arc(e.sx, e.sy, sr, 0, Math.PI * 2);
      ctx.stroke();
      disc(ctx, e.sx, e.sy, sr * 0.45, '#c8d4ff', '#5d6a8a', '#f0f4ff');
      if (e.depth < 1500) label(ctx, 'HOME STATION', e.sx, e.sy + sr + 15, 12, '#8fe8dd');
      break;
    }
    case 'comet': {
      // v11: the Comet Moth is a CREATURE now, not a snowball — a glowing
      // nucleus with big translucent moth wings that flap slowly, a long
      // tail, and a halo, so it reads at a glance through the glass.
      const cr = clamp(world.comet.size * e.scale * 1.5, 6, 130);
      const flap = Math.sin(world.time * 3) * 0.45;
      const halo = ctx.createRadialGradient(e.sx, e.sy, 0, e.sx, e.sy, cr * 3.2);
      halo.addColorStop(0, 'rgba(190, 240, 250, 0.35)');
      halo.addColorStop(0.5, 'rgba(240, 212, 122, 0.12)');
      halo.addColorStop(1, 'rgba(190, 240, 250, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(e.sx, e.sy, cr * 3.2, 0, Math.PI * 2);
      ctx.fill();
      // Wings: two pairs, upper big + lower small, flapping around the head.
      ctx.save();
      ctx.translate(e.sx, e.sy);
      ctx.rotate(-0.5);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(1, side);
        ctx.rotate(flap * side * 0.4);
        ctx.fillStyle = 'rgba(240, 212, 122, 0.45)';
        ctx.strokeStyle = 'rgba(255, 240, 200, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(-cr * 0.9, -cr * 1.1, cr * 1.5, cr * 0.85, -0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(168, 232, 240, 0.4)';
        ctx.beginPath();
        ctx.ellipse(-cr * 0.7, -cr * 2.1, cr * 0.9, cr * 0.5, -0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      const tail = cr * 5;
      const tg = ctx.createLinearGradient(e.sx, e.sy, e.sx - tail, e.sy - tail * 0.3);
      tg.addColorStop(0, 'rgba(190, 240, 250, 0.9)');
      tg.addColorStop(1, 'rgba(190, 240, 250, 0)');
      ctx.strokeStyle = tg;
      ctx.lineWidth = Math.max(3, cr * 0.6);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(e.sx, e.sy);
      ctx.lineTo(e.sx - tail, e.sy - tail * 0.3);
      ctx.stroke();
      ctx.lineCap = 'butt';
      disc(ctx, e.sx, e.sy, cr, '#dff8ff', '#7ab8c8', '#ffffff');
      label(ctx, world.mothRun !== null && !world.mothCaught ? '☄ COMET MOTH — CATCH IT! +150cr' : '☄ COMET MOTH · THE MAIL MOTH', e.sx, e.sy + cr * 2.6 + 14, 13, '#a8e8f0');
      break;
    }
    case 'blackhole': {
      const br = r(BLACKHOLE.size);
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(e.sx, e.sy, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(200, 140, 255, 0.8)';
      ctx.lineWidth = Math.max(2, br * 0.08);
      ctx.beginPath();
      ctx.ellipse(e.sx, e.sy, br * 1.6, br * 0.45, -0.3, 0, Math.PI * 2);
      ctx.stroke();
      label(ctx, '● BLACK HOLE', e.sx, e.sy + br + 14, 12, '#c9a8f0');
      break;
    }
    case 'pulsar': {
      const pr = r(PULSAR.size);
      ctx.strokeStyle = 'rgba(143, 232, 221, 0.5)';
      ctx.lineWidth = Math.max(1, pr * 0.2);
      const beam = Math.sin(world.time * PULSAR.beamSpeed) * 0.6;
      ctx.beginPath();
      ctx.moveTo(e.sx, e.sy);
      ctx.lineTo(e.sx + Math.cos(beam) * pr * 6, e.sy + Math.sin(beam) * pr * 6);
      ctx.stroke();
      disc(ctx, e.sx, e.sy, pr, '#e8eeff', '#5d7fa3', '#ffffff');
      label(ctx, '✦ PULSAR', e.sx, e.sy + pr + 14, 12, '#8fe8dd');
      break;
    }
    case 'asteroid': {
      const a = e.a;
      const ar = clamp(a.r * e.scale, 2, 120);
      ctx.beginPath();
      for (let i = 0; i < a.verts.length; i++) {
        const ang = a.rot + (i / a.verts.length) * Math.PI * 2;
        const rr = ar * a.verts[i];
        const px = e.sx + Math.cos(ang) * rr;
        const py = e.sy + Math.sin(ang) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      const ag = ctx.createRadialGradient(e.sx - ar * 0.3, e.sy - ar * 0.35, ar * 0.1, e.sx, e.sy, ar * 1.1);
      ag.addColorStop(0, '#b8a88e');
      ag.addColorStop(0.6, '#8a7a64');
      ag.addColorStop(1, '#4a4034');
      ctx.fillStyle = ag;
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 16, 12, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }
    case 'mine': {
      ctx.fillStyle = '#ff6b5e';
      ctx.beginPath();
      ctx.arc(e.sx, e.sy, clamp(3 * e.scale, 2, 8), 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'wreck': {
      const w = e.wreck;
      const wr = clamp(14 * e.scale, 4, 30);
      ctx.save();
      ctx.translate(e.sx, e.sy);
      ctx.rotate(0.4);
      ctx.fillStyle = w.salvaged ? '#5d6a8a' : '#c9a86a';
      ctx.fillRect(-wr, -wr * 0.3, wr, wr * 0.6);
      ctx.fillRect(wr * 0.2, -wr * 0.3, wr, wr * 0.6);
      ctx.restore();
      if (e.scale > 0.12 && e.depth < 1200 && e.sy + wr + 12 < 470) label(ctx, w.salvaged ? `✓ ${w.name}` : `${w.name} — Z to salvage`, e.sx, e.sy + wr + 12, 11, w.salvaged ? '#8fe8dd' : '#f0d47a');
      break;
    }
    case 'gate': {
      const gr = clamp(52 * e.scale, 6, 200);
      ctx.strokeStyle = 'rgba(155, 232, 255, 0.85)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.lineDashOffset = -world.time * 30;
      ctx.beginPath();
      ctx.arc(e.sx, e.sy, gr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(155, 232, 255, 0.12)';
      ctx.beginPath();
      ctx.arc(e.sx, e.sy, gr, 0, Math.PI * 2);
      ctx.fill();
      if (e.depth < 1500) label(ctx, `WARP ${e.gate.name}`, e.sx, e.sy - gr - 12, 12, '#9be8ff');
      break;
    }
    case 'beacon': {
      ctx.fillStyle = '#f0d47a';
      ctx.beginPath();
      ctx.moveTo(e.sx, e.sy - 8);
      ctx.lineTo(e.sx + 8, e.sy);
      ctx.lineTo(e.sx, e.sy + 8);
      ctx.lineTo(e.sx - 8, e.sy);
      ctx.closePath();
      ctx.fill();
      label(ctx, e.name, e.sx, e.sy + 20, 11, '#f0d47a');
      break;
    }
    case 'relay': break; // the star is painted on its planet's label
    case 'traffic': {
      const t = e.traffic;
      const tr = clamp((t.size || 18) * e.scale, 3, 40);
      const blink = 0.5 + 0.5 * Math.sin(world.time * 4 + t.orbit);
      ctx.save();
      ctx.translate(e.sx, e.sy);
      ctx.rotate(wrapAngle(e.heading - world.ship.angle) + Math.PI / 2);
      ctx.fillStyle = t.kind === 'liner' ? '#f4f6ff' : '#c8d4ff';
      ctx.beginPath();
      ctx.moveTo(tr, 0);
      ctx.lineTo(-tr * 0.7, tr * 0.6);
      ctx.lineTo(-tr * 0.4, 0);
      ctx.lineTo(-tr * 0.7, -tr * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = `rgba(255, 80, 60, ${blink})`;
      ctx.beginPath();
      ctx.arc(e.sx, e.sy - tr - 4, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'prey': {
      const prey = e.prey;
      const def = preyDef(prey.kind);
      const edible = canEat(world, prey);
      const pr = clamp(preyRadius(prey) * e.scale, 5, 90);
      const color = def.hostile ? '#ff6b5e' : def.kind === 'freighter' ? '#e8c88a' : '#c8d4ff';
      ctx.save();
      ctx.translate(e.sx, e.sy);
      ctx.rotate(wrapAngle(prey.angle - world.ship.angle) + Math.PI / 2);
      ctx.fillStyle = color;
      ctx.strokeStyle = 'rgba(12, 14, 24, 0.9)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pr, 0);
      ctx.lineTo(-pr * 0.7, pr * 0.6);
      ctx.lineTo(-pr * 0.4, 0);
      ctx.lineTo(-pr * 0.7, -pr * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = edible ? 'rgba(143, 232, 221, 0.9)' : def.hostile ? 'rgba(255, 107, 94, 0.9)' : 'rgba(240, 212, 122, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(e.sx, e.sy, pr + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      const tag = prey.fleeing ? `${def.name} · FLEEING`
        : edible ? `${def.name} · EAT`
        : def.hostile && prey.hp <= (prey.maxHp || 25) / 2 ? `${def.name} · SOFTENED — EATABLE`
        : def.hostile ? `${def.name} · TOO BIG — FIGHTS BACK` : `${def.name} · TOO BIG`;
      label(ctx, tag, e.sx, e.sy - pr - 12, 12, prey.fleeing || edible ? '#8fe8dd' : def.hostile ? '#ff6b5e' : '#f0d47a');
      if (prey.hp !== undefined && prey.maxHp !== undefined && prey.hp < prey.maxHp) {
        const bw = Math.max(28, pr * 2);
        ctx.fillStyle = 'rgba(12, 14, 24, 0.8)';
        ctx.fillRect(e.sx - bw / 2, e.sy + pr + 6, bw, 5);
        ctx.fillStyle = prey.hp / prey.maxHp > 0.5 ? '#ffd34d' : '#ff6b5e';
        ctx.fillRect(e.sx - bw / 2, e.sy + pr + 6, bw * Math.max(0, prey.hp / prey.maxHp), 5);
      }
      break;
    }
    case 'trader': {
      // v11: THE GILDED MOTH is a moth-ship now — big gold wings flapping
      // slowly, a glowing body, antennae, a halo — unmistakable in the glass.
      const tr = clamp(30 * e.scale, 8, 110);
      const halo = ctx.createRadialGradient(e.sx, e.sy, 0, e.sx, e.sy, tr * 3);
      halo.addColorStop(0, 'rgba(255, 217, 77, 0.3)');
      halo.addColorStop(1, 'rgba(255, 217, 77, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(e.sx, e.sy, tr * 3, 0, Math.PI * 2);
      ctx.fill();
      const flapT = Math.sin(world.time * 1.5) * 0.3;
      ctx.save();
      ctx.translate(e.sx, e.sy);
      ctx.rotate(wrapAngle(Math.atan2(world.ship.y - world.trader.y, world.ship.x - world.trader.x) - world.ship.angle) + Math.PI / 2);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(1, side);
        ctx.rotate(flapT * side * 0.5);
        ctx.fillStyle = 'rgba(232, 200, 138, 0.55)';
        ctx.strokeStyle = 'rgba(255, 217, 77, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, -tr * 1.15, tr * 1.15, tr * 0.8, side * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, -tr * 2.0, tr * 0.7, tr * 0.45, side * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Body: the old gold dart, bigger, with a bright gold heart.
      ctx.fillStyle = '#e8c88a';
      ctx.beginPath();
      ctx.moveTo(tr, 0);
      ctx.lineTo(-tr * 0.7, tr * 0.55);
      ctx.lineTo(-tr * 0.4, 0);
      ctx.lineTo(-tr * 0.7, -tr * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.arc(tr * 0.25, 0, tr * 0.28, 0, Math.PI * 2);
      ctx.fill();
      // Antennae, sweeping forward.
      ctx.strokeStyle = 'rgba(255, 217, 77, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tr * 0.9, -tr * 0.15);
      ctx.quadraticCurveTo(tr * 1.5, -tr * 0.7, tr * 1.7, -tr * 0.3);
      ctx.moveTo(tr * 0.9, tr * 0.15);
      ctx.quadraticCurveTo(tr * 1.5, tr * 0.7, tr * 1.7, tr * 0.3);
      ctx.stroke();
      ctx.restore();
      // v11: the name rides ABOVE the moth, short — the long label used to
      // cross the canopy strut; the label() strut clamp now keeps it clear.
      // (Below the moth it fell behind the dashboard when the moth flew low.)
      if (e.depth < 1500) label(ctx, '★ THE GILDED MOTH ★', e.sx, e.sy - tr * 2.6 - 12, 13, '#ffd94d');
      if (world.traderNear) label(ctx, 'press T to trade · BLACK MARKET', e.sx, e.sy - tr * 2.6 - 30, 12, '#f0d47a');
      break;
    }
    case 'rescue': {
      const blink = 0.5 + 0.5 * Math.sin(world.time * 6);
      const rr = clamp(10 * e.scale, 4, 26);
      ctx.save();
      ctx.translate(e.sx, e.sy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#8fe8dd';
      ctx.fillRect(-rr, -rr, rr * 2, rr * 2);
      ctx.restore();
      ctx.fillStyle = `rgba(143, 232, 221, ${0.5 + 0.5 * blink})`;
      label(ctx, 'SOS · RESCUE POD', e.sx, e.sy - rr - 12, 12, '#8fe8dd');
      break;
    }
    case 'pet': {
      // v11: Pip is a visible companion now, not a speck — a glowing drone
      // with an eye, antenna and fast-flapping wings, riding just off the nose.
      const pr = clamp(7 * e.scale, 6, 26);
      const halo = ctx.createRadialGradient(e.sx, e.sy, 0, e.sx, e.sy, pr * 2.6);
      halo.addColorStop(0, 'rgba(155, 232, 255, 0.4)');
      halo.addColorStop(1, 'rgba(155, 232, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(e.sx, e.sy, pr * 2.6, 0, Math.PI * 2);
      ctx.fill();
      const flapP = Math.sin(world.time * 8) * 0.5;
      ctx.save();
      ctx.translate(e.sx, e.sy);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(1, side);
        ctx.rotate(flapP * side * 0.5);
        ctx.fillStyle = 'rgba(155, 232, 255, 0.5)';
        ctx.beginPath();
        ctx.ellipse(0, -pr * 1.1, pr * 0.9, pr * 0.5, side * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#9be8ff';
      ctx.strokeStyle = 'rgba(12, 14, 24, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Eye + antenna + scoop claw.
      ctx.fillStyle = '#0a1220';
      ctx.beginPath();
      ctx.arc(pr * 0.35, 0, pr * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pr * 0.45, -pr * 0.12, pr * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#9be8ff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -pr);
      ctx.lineTo(0, -pr * 1.7);
      ctx.stroke();
      ctx.fillStyle = '#f0d47a';
      ctx.beginPath();
      ctx.arc(0, -pr * 1.8, pr * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      label(ctx, `PIP · Lv${world.pet.level} · PET DRONE`, e.sx, e.sy - pr * 2.2 - 10, 12, '#9be8ff');
      break;
    }
    case 'scannable': {
      const b = e.body;
      const br = clamp((b.size || 12) * e.scale, 3, 60);
      disc(ctx, e.sx, e.sy, br, '#d4d4e8', '#8a8aa8', '#f0f0ff');
      if (!b.surveyed) label(ctx, `♪ ${b.name}`, e.sx, e.sy - br - 12, 11, '#f0d47a');
      break;
    }
    default:
      break;
  }
}

// Edge indicators (the Galaxy-client idea): a target outside the glass
// still gets an arrow on the viewport edge with its distance, so the
// pilot can always turn toward the next world, the station, or a prey ship.
function drawEdgeIndicators(ctx, world) {
  const { x, y, angle } = world.ship;
  const marks = [];
  const near = nearestPlanet(world, Infinity);
  if (near) marks.push({ x: near.planet.x, y: near.planet.y, text: near.planet.surveyed ? near.planet.name : `♪ ${near.planet.name}`, color: '#8fe8dd' });
  marks.push({ x: world.station.x, y: world.station.y, text: 'HOME', color: '#7fd4ff' });
  for (const prey of world.prey || []) {
    marks.push({ x: prey.x, y: prey.y, text: preyDef(prey.kind).name, color: canEat(world, prey) ? '#8fe8dd' : '#ff6b5e' });
  }
  for (const m of marks) {
    const p = projectCockpit(x, y, angle, m.x, m.y);
    if (p.visible && p.sx > 40 && p.sx < VIEW_W - 40 && p.sy > 40 && p.sy < COCKPIT.DASH_TOP - 20) continue;
    const bearing = wrapAngle(Math.atan2(m.y - y, m.x - x) - angle);
    const ex = clamp(COCKPIT.CX + Math.tan(clamp(bearing, -1.1, 1.1)) * COCKPIT.FOCAL, 30, VIEW_W - 30);
    const ey = bearing > 0.9 ? COCKPIT.DASH_TOP - 24 : bearing < -0.9 ? 60 : 300;
    const dist = Math.round(distance(x, y, m.x, m.y));
    ctx.fillStyle = m.color;
    ctx.beginPath();
    ctx.moveTo(ex, ey - 8);
    ctx.lineTo(ex + 8, ey + 6);
    ctx.lineTo(ex - 8, ey + 6);
    ctx.closePath();
    ctx.fill();
    label(ctx, `${m.text} ${dist}px`, ex, ey + 20, 11, m.color);
  }
}

function drawBulletsCockpit(ctx, world) {
  const { x, y, angle } = world.ship;
  for (const b of world.bullets || []) {
    const p = projectCockpit(x, y, angle, b.x, b.y);
    if (!p.visible) continue;
    const color = b.from === 'pirate' ? '#ff6b5e' : '#ffd34d';
    let x0;
    let y0;
    if (b.from === 'player') {
      // Player tracers leave the nose gun, bottom-centre of the glass.
      x0 = COCKPIT.CX;
      y0 = COCKPIT.DASH_TOP - 8;
    } else {
      // v11: pirate tracers are longer — a 0.12 s tail, so incoming fire
      // reads as a streak, not a dot.
      const tail = projectCockpit(x, y, angle, b.x - b.vx * 0.12, b.y - b.vy * 0.12);
      x0 = tail.visible ? tail.sx : p.sx;
      y0 = tail.visible ? tail.sy : p.sy;
    }
    // v11: tracers glow — a wide faint pass under a bright core, plus a
    // hot head, so gunfire pops against the starfield.
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(p.sx, p.sy);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(p.sx, p.sy);
    ctx.stroke();
    ctx.fillStyle = b.from === 'pirate' ? '#ffb3ad' : '#fff3c4';
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // The gun's target reticle rides on the ship it will hit.
  const target = nearestCombatTarget(world);
  if (target) {
    const p = projectCockpit(x, y, angle, target.x, target.y);
    if (p.visible) {
      const rr = clamp(preyRadius(target) * p.scale, 8, 90) + 12;
      ctx.strokeStyle = 'rgba(255, 211, 77, 0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        ctx.moveTo(p.sx + Math.cos(a) * rr, p.sy + Math.sin(a) * rr);
        ctx.lineTo(p.sx + Math.cos(a + 0.35) * rr * 0.55, p.sy + Math.sin(a + 0.35) * rr * 0.55);
      }
      ctx.stroke();
      label(ctx, `${preyDef(target.kind).name} · ${Math.round(p.depth)}px`, p.sx, p.sy + rr + 14, 12, '#ffd34d');
    }
  }
  // Centre crosshair: the pilot's own line of fire.
  ctx.strokeStyle = 'rgba(232, 238, 255, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(COCKPIT.CX - 14, COCKPIT.HORIZON);
  ctx.lineTo(COCKPIT.CX + 14, COCKPIT.HORIZON);
  ctx.moveTo(COCKPIT.CX, COCKPIT.HORIZON - 14);
  ctx.lineTo(COCKPIT.CX, COCKPIT.HORIZON + 14);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(COCKPIT.CX, COCKPIT.HORIZON, 5, 0, Math.PI * 2);
  ctx.stroke();
}

// The ship's own nose, seen from the cockpit — a dark wedge with the
// livery stripe at the bottom of the glass, so the view reads as
// first-person even when the sky is empty.
function drawNose(ctx, world) {
  const cx = COCKPIT.CX;
  const top = COCKPIT.DASH_TOP - 62;
  const livery = { teal: '#8fe8dd', gold: '#f0d47a', crimson: '#ff6b5e' }[world.livery] || '#8fe8dd';
  const g = ctx.createLinearGradient(cx - 70, 0, cx + 70, 0);
  g.addColorStop(0, '#1a2032');
  g.addColorStop(0.5, '#39415c');
  g.addColorStop(1, '#1a2032');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(cx - 78, COCKPIT.DASH_TOP);
  ctx.lineTo(cx - 26, top + 18);
  ctx.lineTo(cx, top);
  ctx.lineTo(cx + 26, top + 18);
  ctx.lineTo(cx + 78, COCKPIT.DASH_TOP);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(12, 14, 24, 0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = livery;
  ctx.fillRect(cx - 4, top + 6, 8, COCKPIT.DASH_TOP - top - 6);
  // Muzzle flash when the gun just fired — v11: bigger, with rays.
  if ((world.fireCooldown ?? 0) > 0.05) {
    ctx.fillStyle = 'rgba(255, 211, 77, 0.85)';
    ctx.beginPath();
    ctx.arc(cx, top - 4, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 243, 196, 0.9)';
    ctx.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      const a = -Math.PI / 2 + (k - 1.5) * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx, top - 4);
      ctx.lineTo(cx + Math.cos(a) * 26, top - 4 + Math.sin(a) * 26);
      ctx.stroke();
    }
  }
}

// --- The cockpit frame + dashboard (drawn last, static overlay) ---
function drawDial(ctx, cx, cy, r, fraction, color, name, valueText) {
  // Round instrument, cayley-style: tick ring, needle, big number.
  ctx.fillStyle = '#0a0e1c';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 212, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(200, 212, 255, 0.5)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
    ctx.lineTo(cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10));
    ctx.stroke();
  }
  const a = -Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 7, -Math.PI * 0.75, a);
  ctx.stroke();
  ctx.strokeStyle = '#e8eeff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (r - 16), cy + Math.sin(a) * (r - 16));
  ctx.stroke();
  ctx.fillStyle = '#e8eeff';
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  label(ctx, name, cx, cy + r + 13, 11, '#c8d4ff');
  label(ctx, valueText, cx, cy + 2, 13, '#e8eeff');
}

function drawRadar(ctx, world) {
  const { x, y, r, range } = RADAR;
  ctx.fillStyle = '#04140d';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(143, 232, 221, 0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(143, 232, 221, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.moveTo(x, y - r);
  ctx.lineTo(x, y + r);
  ctx.stroke();
  // Sweep line, rotating with the mission clock.
  const sweep = world.time * 1.5;
  const sg = ctx.createLinearGradient(x, y, x + Math.cos(sweep) * r, y + Math.sin(sweep) * r);
  sg.addColorStop(0, 'rgba(143, 232, 221, 0.5)');
  sg.addColorStop(1, 'rgba(143, 232, 221, 0)');
  ctx.strokeStyle = sg;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(sweep) * r, y + Math.sin(sweep) * r);
  ctx.stroke();
  const blip = (wx, wy, color, size = 3) => {
    const dx = (wx - world.ship.x) / range;
    const dy = (wy - world.ship.y) / range;
    if (Math.hypot(dx, dy) > 1) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + dx * r, y + dy * r, size, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const p of world.planets) blip(p.x, p.y, p.surveyed ? '#8fe8dd' : p.echo ? '#f0d47a' : '#c8d4ff', p.surveyed ? 2.5 : 3.5);
  blip(world.station.x, world.station.y, '#7fd4ff', 4);
  for (const prey of world.prey || []) blip(prey.x, prey.y, canEat(world, prey) ? '#8fe8dd' : '#ff6b5e', 3.5);
  for (const g of WARP_GATES) blip(g.x, g.y, '#9be8ff', 2.5);
  blip(world.trader.x, world.trader.y, '#ffd94d', 3);
  if (world.rescuePod) blip(world.rescuePod.x, world.rescuePod.y, '#8fe8dd', 3);
  // Own ship: a gold wedge pointing along the heading (radar is north-up
  // relative to the ship — the wedge rotates with the heading).
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(world.ship.angle + Math.PI / 2);
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(5, 6);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  label(ctx, 'RADAR · tap to switch view', x, y + r + 13, 11, '#8fe8dd');
}

function drawCompass(ctx, world) {
  const y = COCKPIT.DASH_TOP + 14;
  const heading = wrapAngle(world.ship.angle);
  ctx.fillStyle = '#0a0e1c';
  ctx.fillRect(0, COCKPIT.DASH_TOP, VIEW_W, 34);
  ctx.strokeStyle = 'rgba(240, 212, 122, 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, COCKPIT.DASH_TOP);
  ctx.lineTo(VIEW_W, COCKPIT.DASH_TOP);
  ctx.stroke();
  // Tick every 15° across the strip; cardinal points labelled.
  const deg = (a) => Math.round(((a * 180) / Math.PI + 360) % 360);
  const names = { 0: 'E', 90: 'S', 180: 'W', 270: 'N' };
  for (let off = -180; off <= 180; off += 15) {
    const a = heading + (off * Math.PI) / 180;
    const d = deg(a);
    const sx = COCKPIT.CX + (off / 180) * (VIEW_W / 2 - 40);
    const major = d % 45 === 0;
    ctx.strokeStyle = major ? '#e8eeff' : 'rgba(200, 212, 255, 0.4)';
    ctx.beginPath();
    ctx.moveTo(sx, y + 2);
    ctx.lineTo(sx, y + (major ? 12 : 7));
    ctx.stroke();
    if (names[d] !== undefined) label(ctx, names[d], sx, y + 20, 11, '#f0d47a');
    else if (d % 90 === 0) label(ctx, String(d), sx, y + 20, 10, '#c8d4ff');
  }
  // Gold diamond: bearing of the nearest unsurveyed world. Teal: home station.
  const mark = (wx, wy, color) => {
    const rel = wrapAngle(Math.atan2(wy - world.ship.y, wx - world.ship.x) - heading);
    if (Math.abs(rel) > Math.PI * 0.9) return;
    const sx = COCKPIT.CX + (rel / Math.PI) * (VIEW_W / 2 - 40);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(sx, y + 2);
    ctx.lineTo(sx + 5, y + 8);
    ctx.lineTo(sx, y + 14);
    ctx.lineTo(sx - 5, y + 8);
    ctx.closePath();
    ctx.fill();
  };
  const near = nearestPlanet(world, Infinity);
  if (near) mark(near.planet.x, near.planet.y, '#f0d47a');
  mark(world.station.x, world.station.y, '#7fd4ff');
  // Centre lubber line.
  ctx.strokeStyle = '#ffd34d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(COCKPIT.CX, y);
  ctx.lineTo(COCKPIT.CX, y + 6);
  ctx.stroke();
}

export function drawCockpitFrame(ctx, world) {
  // Canopy struts: dark A-frame beams at the glass edges + a top bar
  // carrying the title and the chart clock. The glass stays open —
  // the struts frame the view, they never cover the planet.
  ctx.fillStyle = '#10141f';
  ctx.fillRect(0, 0, VIEW_W, 36);
  ctx.fillStyle = 'rgba(240, 212, 122, 0.85)';
  ctx.fillRect(0, 36, VIEW_W, 2);
  label(ctx, 'THE RUST TIDE', 24, 20, 16, '#f0d47a', 'left');
  const deadline = diffDeadlineSols(world);
  const solsLeft = deadline - solOf(world) + 1;
  label(ctx, `⏰ CHART CLOCK · SOL ${solOf(world)}/${deadline} · ${solsLeft} SOLS LEFT`, VIEW_W - 24, 20, 13, '#ffd94d', 'right');
  ctx.fillStyle = '#10141f';
  ctx.beginPath();
  ctx.moveTo(0, 38);
  ctx.lineTo(52, 38);
  ctx.lineTo(215, 260);
  ctx.lineTo(150, 260);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(VIEW_W, 38);
  ctx.lineTo(VIEW_W - 52, 38);
  ctx.lineTo(VIEW_W - 215, 260);
  ctx.lineTo(VIEW_W - 150, 260);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(240, 212, 122, 0.35)';
  ctx.fillRect(52, 38, 2, 222);
  ctx.fillRect(VIEW_W - 54, 38, 2, 222);
  // Side pillars, thin, at the glass edges.
  ctx.fillStyle = '#10141f';
  ctx.fillRect(0, 38, 22, COCKPIT.DASH_TOP - 38);
  ctx.fillRect(VIEW_W - 22, 38, 22, COCKPIT.DASH_TOP - 38);

  // Dashboard: metal panel, compass strip on top, dials + radar + guns.
  const dg = ctx.createLinearGradient(0, COCKPIT.DASH_TOP, 0, VIEW_H);
  dg.addColorStop(0, '#232a3d');
  dg.addColorStop(0.12, '#161c2c');
  dg.addColorStop(1, '#0a0e1c');
  ctx.fillStyle = dg;
  ctx.fillRect(0, COCKPIT.DASH_TOP, VIEW_W, VIEW_H - COCKPIT.DASH_TOP);
  drawCompass(ctx, world);
  // One big figures line replaces the six tiny HUD rows: credits, score,
  // Echoes, worlds, size tier — 14px, one line, lots of air around it.
  const sols = deadline;
  label(
    ctx,
    `◆ ${world.credits} cr   ·   SCORE ${scoreOf(world)}   ·   ♪ ECHO ${world.echoShards}/9   ·   WORLDS ${world.surveyedCount}/20   ·   SOL ${solOf(world)}/${sols}`,
    COCKPIT.CX, COCKPIT.DASH_TOP + 48, 14, '#e8eeff',
  );
  // Warning lamps: flare / oxygen / heat — lit when they bite, dim otherwise.
  const lamp = (x, text, lit, color) => {
    ctx.fillStyle = lit ? color : 'rgba(120, 130, 160, 0.35)';
    ctx.beginPath();
    ctx.arc(x, COCKPIT.DASH_TOP + 48, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(12, 14, 24, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    label(ctx, text, x + 12, COCKPIT.DASH_TOP + 48, 10, lit ? color : '#7f8fc9', 'left');
  };
  lamp(1010, 'FLARE', world.flare.state !== 'quiet', '#ff6b5e');
  lamp(1100, 'O2', (world.oxygen ?? 100) < 25, '#7fd4ff');
  lamp(1170, 'HEAT', (world.heat ?? 0) > 80, '#ff9a70');
  drawRadar(ctx, world);
  const speed = Math.hypot(world.ship.vx, world.ship.vy);
  drawDial(ctx, 320, 640, 50, world.ship.fuel / fuelMax(world), world.ship.fuel < 25 ? '#ff6b5e' : '#7fd4ff', 'FUEL', `${Math.round(world.ship.fuel)}`);
  drawDial(ctx, 450, 640, 50, world.ship.hull / hullMax(world), world.ship.hull < 30 ? '#ff6b5e' : '#8fe8dd', 'HULL', `${Math.round(world.ship.hull)}`);
  drawDial(ctx, 580, 640, 50, (world.shield ?? 0) / shieldMax(), (world.shield ?? 0) < 8 ? '#ff6b5e' : '#c78bff', 'SHIELD', `${Math.round(world.shield ?? 0)}`);
  drawDial(ctx, 710, 640, 50, speed / SHIP_MAX_SPEED, '#ffb347', 'SPEED', `${Math.round(speed)}`);
  // Gun + bounty readout between the dials and the ATTACK button — short
  // lines only: the column is 160px wide and the old lines ran under ATTACK.
  label(ctx, `GUN ${weaponName(world)}`, 1020, 612, 13, '#f0d47a');
  label(ctx, `KILLS ${world.kills ?? 0} · STREAK ×${world.killStreak ?? 0}`, 1020, 636, 12, '#e8eeff');
  label(ctx, `SIZE ${sizeTierName(world)} · EATEN ${world.eaten}`, 1020, 660, 11, '#c8d4ff');
  label(ctx, `BOUNTY ${world.bounties} · MEDALS ${medalCount(world)}/20`, 1020, 682, 11, '#8fe8dd');
  // VIEW toggle button (cockpit <-> chase) — same gold treatment as ATTACK.
  drawViewButton(ctx, world);
  // The ATTACK button itself is drawn by render.js (same rect, same place).
  // Toast line, centred over the glass.
  if (world.toast && world.time < world.toast.until) {
    ctx.font = 'bold 15px monospace';
    const w = ctx.measureText(world.toast.text).width + 28;
    ctx.fillStyle = 'rgba(5, 8, 18, 0.8)';
    rr(ctx, (VIEW_W - w) / 2, 190, w, 30, 6);
    ctx.fill();
    ctx.strokeStyle = '#0c0a14';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    label(ctx, world.toast.text, VIEW_W / 2, 206, 15, '#8fe8dd');
  }
  // Last log line as a ticker above the dashboard — one line, not a panel.
  const last = world.log && world.log.length ? world.log[world.log.length - 1] : null;
  if (last) {
    ctx.fillStyle = 'rgba(200, 212, 255, 0.75)';
    ctx.font = '12px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`▸ ${last.text}`, 30, COCKPIT.DASH_TOP - 12);
    ctx.textAlign = 'left';
  }
  // Low fuel / hull warning, one line over the glass.
  if ((world.ship.fuel < 25 || world.ship.hull < 30) && world.phase === 'playing') {
    label(ctx, world.ship.fuel < 25 ? '⚠ LOW FUEL — DOCK AT THE STATION ⚠' : '⚠ HULL CRITICAL ⚠', VIEW_W / 2, 150, 14, '#ff6b5e');
  }
}

// --- Full cockpit render: background, entities, bullets, nose, frame ---
export function drawCockpit(ctx, world) {
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // v11: stronger camera shake — thrust rumble, a kick while the gun
  // fires, a constant engine tremor. The shake only ever moves the
  // viewport (inside this save/restore); the dashboard stays steady.
  const speed = Math.hypot(world.ship.vx, world.ship.vy);
  const shake = shakeAmount(speed, world.fireCooldown ?? 0);
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 10, (Math.random() - 0.5) * shake * 10);
  drawNebulaGlows(ctx, world);
  drawStars(ctx, world);
  const entities = collectEntities(world);
  for (const e of entities) drawEntity(ctx, world, e);
  drawBulletsCockpit(ctx, world);
  // Floating combat / gain text, projected into the glass.
  for (const t of world.fxText || []) {
    const p = projectCockpit(world.ship.x, world.ship.y, world.ship.angle, t.x, t.y);
    if (!p.visible) continue;
    const alpha = Math.max(0, 1 - t.life / t.maxLife);
    ctx.globalAlpha = alpha;
    label(ctx, t.text, p.sx, p.sy, 14, t.color);
    ctx.globalAlpha = 1;
  }
  drawEdgeIndicators(ctx, world);
  drawNose(ctx, world);
  ctx.restore();
  drawCockpitFrame(ctx, world);
}

// Standalone VIEW button, for the chase (top-down) view — the cockpit
// frame draws its own copy; the chase view has no dashboard, so the
// button rides above the old HUD instead. Same rect, same behaviour.
export function drawViewButton(ctx, world) {
  ctx.fillStyle = 'rgba(143, 232, 221, 0.9)';
  ctx.strokeStyle = 'rgba(12, 14, 24, 0.9)';
  ctx.lineWidth = 2;
  rr(ctx, VIEW_BUTTON.x, VIEW_BUTTON.y, VIEW_BUTTON.w, VIEW_BUTTON.h, 12);
  ctx.fill();
  ctx.stroke();
  label(ctx, 'VIEW', VIEW_BUTTON.x + VIEW_BUTTON.w / 2, VIEW_BUTTON.y + 30, 20, '#14161f');
  label(ctx, world.viewMode === 'chase' ? 'CHASE ▸ COCKPIT' : 'COCKPIT ▸ CHASE', VIEW_BUTTON.x + VIEW_BUTTON.w / 2, VIEW_BUTTON.y + 58, 11, '#14161f');
}

// Radar-scope hit test (shared by main.js click routing).
export function inRadar(x, y) {
  return Math.hypot(x - RADAR.x, y - RADAR.y) <= RADAR.r + 14;
}
export function inViewButton(x, y) {
  return x >= VIEW_BUTTON.x && x <= VIEW_BUTTON.x + VIEW_BUTTON.w
    && y >= VIEW_BUTTON.y && y <= VIEW_BUTTON.y + VIEW_BUTTON.h;
}
