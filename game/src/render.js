// Lumen Drift v3 — every pixel the game shows, drawn in Canvas 2D code.
// No images, no fonts from the network: gradients, circles and polygons only.
// v3: three-row HUD (7 resources + credits / score / sol / Echoes / discoveries
// + crew faces, market ticker, drones, pulse), clue + job sections in the log,
// a level-up draft screen, a station market/rooms panel, the comet Moth,
// drift mines, and the First Chart title screen.

import {
  COMET_ORBIT, CREW, DISCOVERIES_MAX, ECHO_SHARDS_NEEDED, FLARE_SHIELD_RANGE,
  MISSION_DEADLINE_SOLS, RESOURCES, SCAN_RANGE_PAD, SUN_RADIUS,
  UPGRADES, VIEW_H, VIEW_W, formatTime,
} from './config.js';
import { CARDS, RARITY_COLOR, cardById } from './cards.js';
import {
  crewLevel, crewMood, distance, fuelMax, hullMax, marketPrice, moodCause,
  nearStation, nearestPlanet, objectiveLine, roomLevel, scoreOf, solOf,
} from './world.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, fraction, fill, label, valueText) {
  ctx.fillStyle = 'rgba(8, 12, 24, 0.72)';
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = fill;
  const inner = Math.max(0, Math.min(1, fraction)) * (w - 4);
  if (inner > 0) {
    roundRect(ctx, x + 2, y + 2, inner, h - 4, 3);
    ctx.fill();
  }
  ctx.fillStyle = '#dfe8ff';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w - 6, y + h / 2 + 0.5);
}

function drawStarfield(ctx, world, camX, camY, zoom) {
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bg.addColorStop(0, '#05070f');
  bg.addColorStop(0.55, '#0a0d1f');
  bg.addColorStop(1, '#120a24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  for (const n of world.nebulae) {
    const sx = (n.x - camX * 0.12) * zoom + VIEW_W / 2;
    const sy = (n.y - camY * 0.12) * zoom + VIEW_H / 2;
    const r = n.r * zoom;
    if (sx < -r || sx > VIEW_W + r || sy < -r || sy > VIEW_H + r) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const starColors = ['#e8eeff', '#ffe9a8', '#a8d4ff', '#ffb8a8'];
  for (const s of world.stars) {
    const sx = (s.x - camX * s.depth) * zoom + VIEW_W / 2;
    const sy = (s.y - camY * s.depth) * zoom + VIEW_H / 2;
    if (sx < -4 || sx > VIEW_W + 4 || sy < -4 || sy > VIEW_H + 4) continue;
    const a = 0.45 + 0.4 * Math.sin(world.time * s.twinkle + s.phase);
    ctx.globalAlpha = clamp(a, 0.15, 0.95);
    ctx.fillStyle = starColors[Math.floor(s.phase * 10) % starColors.length];
    ctx.beginPath();
    ctx.arc(sx, sy, s.r * zoom, 0, Math.PI * 2);
    ctx.fill();
    // A few bright stars get a cross sparkle.
    if (s.r > 1.6) {
      ctx.strokeStyle = starColors[0];
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx - 5 * zoom, sy);
      ctx.lineTo(sx + 5 * zoom, sy);
      ctx.moveTo(sx, sy - 5 * zoom);
      ctx.lineTo(sx, sy + 5 * zoom);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawSun(ctx, camX, camY, zoom) {
  const sx = (0 - camX) * zoom + VIEW_W / 2;
  const sy = (0 - camY) * zoom + VIEW_H / 2;
  const r = SUN_RADIUS * zoom;
  const glow = ctx.createRadialGradient(sx, sy, r * 0.4, sx, sy, r * 3.2);
  glow.addColorStop(0, 'rgba(255, 190, 80, 0.55)');
  glow.addColorStop(0.4, 'rgba(255, 140, 50, 0.18)');
  glow.addColorStop(1, 'rgba(255, 140, 50, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(sx - r * 0.25, sy - r * 0.25, r * 0.1, sx, sy, r);
  body.addColorStop(0, '#fff3c4');
  body.addColorStop(0.55, '#ffc95e');
  body.addColorStop(1, '#ff8a2a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = `bold ${Math.max(11, 13 * zoom)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('SOL', sx, sy + r + 8);
}

function drawOrbit(ctx, radius, camX, camY, zoom) {
  const cx = (0 - camX) * zoom + VIEW_W / 2;
  const cy = (0 - camY) * zoom + VIEW_H / 2;
  ctx.strokeStyle = 'rgba(160, 180, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * zoom, 0, Math.PI * 2);
  ctx.stroke();
}

function drawPlanet(ctx, p, camX, camY, zoom, time) {
  const sx = (p.x - camX) * zoom + VIEW_W / 2;
  const sy = (p.y - camY) * zoom + VIEW_H / 2;
  const r = p.size * zoom;
  if (sx < -r - 110 || sx > VIEW_W + r + 110 || sy < -r - 110 || sy > VIEW_H + r + 110) return;
  const halo = ctx.createRadialGradient(sx, sy, r * 0.8, sx, sy, r * 1.7);
  halo.addColorStop(0, p.color + '44');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 1.7, 0, Math.PI * 2);
  ctx.fill();
  const lx = sx - (p.x / (Math.hypot(p.x, p.y) || 1)) * r * 0.35;
  const ly = sy - (p.y / (Math.hypot(p.x, p.y) || 1)) * r * 0.35;
  const body = ctx.createRadialGradient(lx, ly, r * 0.1, sx, sy, r);
  body.addColorStop(0, p.accent);
  body.addColorStop(0.55, p.color);
  body.addColorStop(1, p.dark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  // Surface texture: bands + craters, fixed by the planet's id hash.
  let h = 0;
  for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = p.dark;
  ctx.globalAlpha = 0.4;
  for (let i = 0; i < 3; i++) {
    const by = sy - r + ((h >>> (i * 4)) % 60) / 60 * r * 2;
    ctx.fillRect(sx - r, by - r * 0.08, r * 2, r * 0.16);
  }
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < 6; i++) {
    const a = ((h >>> (i * 5)) % 628) / 100;
    const rr = r * (0.2 + ((h >>> (i * 3)) % 40) / 100);
    const px = sx + Math.cos(a) * r * 0.45;
    const py = sy + Math.sin(a) * r * 0.45;
    ctx.beginPath();
    ctx.arc(px, py, rr * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Terminator shadow on the far side from the sun.
  const sh = ctx.createLinearGradient(sx - r, sy, sx + r, sy);
  sh.addColorStop(0, 'rgba(0,0,0,0)');
  sh.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = sh;
  ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  ctx.restore();
  // Rings for the banded worlds.
  if (p.id === 'nym' || p.id === 'zephyr') {
    ctx.strokeStyle = p.id === 'nym' ? 'rgba(221, 184, 240, 0.55)' : 'rgba(240, 255, 255, 0.5)';
    ctx.lineWidth = Math.max(2, 3 * zoom);
    ctx.beginPath();
    ctx.ellipse(sx, sy, r * 1.6, r * 0.45, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Echo marker: a voice-log of the First Crew hides here.
  if (p.echo && !p.surveyed) {
    ctx.fillStyle = '#f0d47a';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('♪ ECHO HERE', sx, sy - r - 26);
  }
  if (p.surveyed) {
    ctx.strokeStyle = '#8fe8dd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#8fe8dd';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('✓ SURVEYED', sx, sy - r - 12);
  }
  ctx.fillStyle = '#e8eeff';
  ctx.font = `bold ${Math.max(12, 14 * zoom)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(p.name, sx, sy + r + 8);
  ctx.fillStyle = 'rgba(200, 212, 255, 0.75)';
  ctx.font = `${Math.max(10, 11 * zoom)}px monospace`;
  ctx.fillText(p.kind, sx, sy + r + 24);
  // Yield chips under the kind line, so the frame reads as a survey map.
  const gains = RESOURCES.filter((res) => (p.yield[res.key] ?? 0) > 0)
    .map((res) => `${res.label} ${p.yield[res.key]}`).join(' · ');
  if (gains) {
    ctx.fillStyle = 'rgba(232, 238, 255, 0.85)';
    ctx.font = `${Math.max(10, 11 * zoom)}px monospace`;
    ctx.fillText(gains, sx, sy + r + 40);
  }
}

function drawStation(ctx, world, camX, camY, zoom) {
  const s = world.station;
  const sx = (s.x - camX) * zoom + VIEW_W / 2;
  const sy = (s.y - camY) * zoom + VIEW_H / 2;
  ctx.strokeStyle = nearStation(world) ? '#8fe8dd' : 'rgba(140, 200, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(sx, sy, 46 * zoom, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#c8d4ff';
  ctx.beginPath();
  ctx.arc(sx, sy, 10 * zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8fa8e8';
  ctx.lineWidth = 3 * zoom;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.6;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(a) * 26 * zoom, sy + Math.sin(a) * 26 * zoom);
    ctx.stroke();
  }
  ctx.fillStyle = '#e8a860';
  ctx.beginPath();
  ctx.arc(sx + 20 * zoom, sy - 14 * zoom, 4 * zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8eeff';
  ctx.font = `bold ${Math.max(11, 12 * zoom)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('HOME STATION', sx, sy + 52 * zoom);
  ctx.fillStyle = 'rgba(200, 212, 255, 0.75)';
  ctx.font = `${Math.max(10, 11 * zoom)}px monospace`;
  ctx.fillText('dock: refuel + repair + upgrades 1-4', sx, sy + 68 * zoom);
}

function drawComet(ctx, world, camX, camY, zoom) {
  const c = world.comet;
  const sx = (c.x - camX) * zoom + VIEW_W / 2;
  const sy = (c.y - camY) * zoom + VIEW_H / 2;
  if (sx < -200 || sx > VIEW_W + 200 || sy < -200 || sy > VIEW_H + 200) return;
  // Tail: a fading streak behind the head.
  const tx = sx - Math.cos(c.angle) * 90 * zoom;
  const ty = sy - Math.sin(c.angle) * 90 * zoom;
  const g = ctx.createLinearGradient(sx, sy, tx, ty);
  g.addColorStop(0, 'rgba(168, 232, 240, 0.7)');
  g.addColorStop(1, 'rgba(168, 232, 240, 0)');
  ctx.strokeStyle = g;
  ctx.lineWidth = 10 * zoom;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.fillStyle = '#dff8ff';
  ctx.beginPath();
  ctx.arc(sx, sy, c.size * 0.6 * zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a8e8f0';
  ctx.beginPath();
  ctx.arc(sx, sy, c.size * zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8eeff';
  ctx.font = `bold ${Math.max(12, 13 * zoom)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(c.surveyed ? '✓ COMET MOTH' : '☄ COMET MOTH — press E to scan', sx, sy + c.size * zoom + 8);
}

function drawMines(ctx, world, camX, camY, zoom) {
  for (const m of world.mines) {
    if (!m.armed) continue;
    const sx = (m.x - camX) * zoom + VIEW_W / 2;
    const sy = (m.y - camY) * zoom + VIEW_H / 2;
    if (sx < -30 || sx > VIEW_W + 30 || sy < -30 || sy > VIEW_H + 30) continue;
    const blink = 0.5 + 0.5 * Math.sin(world.time * 3 + m.blink);
    ctx.fillStyle = `rgba(255, 107, 94, ${0.4 + 0.6 * blink})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff6b5e';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * 6, sy + Math.sin(a) * 6);
      ctx.lineTo(sx + Math.cos(a) * 11, sy + Math.sin(a) * 11);
      ctx.stroke();
    }
  }
}

function drawAsteroids(ctx, world, camX, camY, zoom) {
  ctx.fillStyle = '#8d8578';
  ctx.strokeStyle = '#5d564a';
  ctx.lineWidth = 1;
  for (const a of world.asteroids) {
    const sx = (a.x - camX) * zoom + VIEW_W / 2;
    const sy = (a.y - camY) * zoom + VIEW_H / 2;
    if (sx < -40 || sx > VIEW_W + 40 || sy < -40 || sy > VIEW_H + 40) continue;
    ctx.beginPath();
    const n = a.verts.length;
    for (let i = 0; i < n; i++) {
      const ang = a.rot + (i / n) * Math.PI * 2;
      const rr = a.r * a.verts[i] * zoom;
      const px = sx + Math.cos(ang) * rr;
      const py = sy + Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawShip(ctx, world, camX, camY, zoom, input) {
  const ship = world.ship;
  const sx = (ship.x - camX) * zoom + VIEW_W / 2;
  const sy = (ship.y - camY) * zoom + VIEW_H / 2;
  if (input.thrust && ship.fuel > 0 && world.phase === 'playing') {
    const flame = 16 + Math.random() * 10;
    ctx.fillStyle = 'rgba(255, 150, 60, 0.9)';
    ctx.beginPath();
    ctx.moveTo(sx - Math.cos(ship.angle) * 14 * zoom, sy - Math.sin(ship.angle) * 14 * zoom);
    const fx = sx - Math.cos(ship.angle) * (14 + flame) * zoom;
    const fy = sy - Math.sin(ship.angle) * (14 + flame) * zoom;
    ctx.lineTo(fx + Math.cos(ship.angle + Math.PI / 2) * 5 * zoom, fy + Math.sin(ship.angle + Math.PI / 2) * 5 * zoom);
    ctx.lineTo(fx + Math.cos(ship.angle - Math.PI / 2) * 5 * zoom, fy + Math.sin(ship.angle - Math.PI / 2) * 5 * zoom);
    ctx.closePath();
    ctx.fill();
  }
  // Bigger, detailed survey ship: dart hull, swept wings, cockpit, antenna.
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  ctx.fillStyle = '#e8eeff';
  ctx.strokeStyle = '#5d7fa3';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(22 * zoom, 0);
  ctx.lineTo(-12 * zoom, 13 * zoom);
  ctx.lineTo(-6 * zoom, 0);
  ctx.lineTo(-12 * zoom, -13 * zoom);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Wings.
  ctx.fillStyle = '#8fa8e8';
  ctx.beginPath();
  ctx.moveTo(-2 * zoom, 6 * zoom);
  ctx.lineTo(-14 * zoom, 16 * zoom);
  ctx.lineTo(-10 * zoom, 4 * zoom);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-2 * zoom, -6 * zoom);
  ctx.lineTo(-14 * zoom, -16 * zoom);
  ctx.lineTo(-10 * zoom, -4 * zoom);
  ctx.closePath();
  ctx.fill();
  // Cockpit + chart light.
  ctx.fillStyle = '#ff7847';
  ctx.beginPath();
  ctx.arc(8 * zoom, 0, 4.5 * zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f0d47a';
  ctx.beginPath();
  ctx.arc(-8 * zoom, 0, 2.5 * zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Lantern Bees: escort drones in a wedge behind the ship.
  for (let i = 0; i < (world.drones || 0); i++) {
    const off = (i - ((world.drones || 1) - 1) / 2) * 26;
    const bx = sx - Math.cos(ship.angle) * 30 * zoom + Math.cos(ship.angle + Math.PI / 2) * off * zoom;
    const by = sy - Math.sin(ship.angle) * 30 * zoom + Math.sin(ship.angle + Math.PI / 2) * off * zoom;
    ctx.fillStyle = '#f0d47a';
    ctx.beginPath();
    ctx.arc(bx, by, 5 * zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a7a3a';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.fillStyle = '#e8eeff';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('SS LUMEN', sx, sy + 22);
  if (world.mouseTarget) {
    const tx = (world.mouseTarget.x - camX) * zoom + VIEW_W / 2;
    const ty = (world.mouseTarget.y - camY) * zoom + VIEW_H / 2;
    ctx.strokeStyle = 'rgba(143, 232, 221, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(tx, ty, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tx - 14, ty);
    ctx.lineTo(tx - 6, ty);
    ctx.moveTo(tx + 6, ty);
    ctx.lineTo(tx + 14, ty);
    ctx.moveTo(tx, ty - 14);
    ctx.lineTo(tx, ty - 6);
    ctx.moveTo(tx, ty + 6);
    ctx.lineTo(tx, ty + 14);
    ctx.stroke();
  }
  if (world.scan) {
    const p = world.scan.planet;
    const px = (p.x - camX) * zoom + VIEW_W / 2;
    const py = (p.y - camY) * zoom + VIEW_H / 2;
    const rr = (p.size + SCAN_RANGE_PAD * 0.45) * zoom;
    ctx.strokeStyle = 'rgba(143, 232, 221, 0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(px, py, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#8fe8dd';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(px, py, rr + 8, -Math.PI / 2, -Math.PI / 2 + world.scan.progress * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#8fe8dd';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`SCANNING ${p.name} ${Math.floor(world.scan.progress * 100)}%`, px, py - rr - 14);
  }
  for (const pt of world.fx) {
    const px = (pt.x - camX) * zoom + VIEW_W / 2;
    const py = (pt.y - camY) * zoom + VIEW_H / 2;
    ctx.globalAlpha = clamp(1 - pt.life / pt.maxLife, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(px, py, pt.size * zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawCrewFace(ctx, x, y, mood) {
  // Code-drawn mood face: bright = smile, steady = flat, low = frown.
  ctx.fillStyle = '#e8d8a8';
  ctx.beginPath();
  ctx.arc(x, y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#101018';
  ctx.beginPath();
  ctx.arc(x - 3.5, y - 2, 1.4, 0, Math.PI * 2);
  ctx.arc(x + 3.5, y - 2, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#101018';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  if (mood === 2) ctx.arc(x, y + 1, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
  else if (mood === 0) ctx.arc(x, y + 7, 4.5, 1.15 * Math.PI, 1.85 * Math.PI);
  else { ctx.moveTo(x - 4, y + 4); ctx.lineTo(x + 4, y + 4); }
  ctx.stroke();
}


function drawMiniCard(ctx, x, y, w, h, card, entry, index, selected) {
  const up = entry?.up === true;
  const cost = card.cost;
  ctx.fillStyle = selected ? 'rgba(240,212,122,0.22)' : 'rgba(8,12,24,0.85)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = RARITY_COLOR[card.rarity] || '#c8d4ff';
  ctx.lineWidth = selected ? 3 : 1.5;
  ctx.stroke();
  ctx.fillStyle = '#7fd4ff';
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`⚡${cost}`, x + 8, y + 14);
  ctx.fillStyle = RARITY_COLOR[card.rarity] || '#e8eeff';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`${card.icon} ${card.name}${up ? '+' : ''}`, x + 8, y + 36);
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '11px monospace';
  ctx.fillText(`${card.type} · ${card.rarity}`, x + 8, y + 54);
  ctx.fillStyle = '#dfe8ff';
  ctx.font = '11px monospace';
  const words = card.desc.split(' ');
  const lines = [''];
  for (const word of words) {
    const cur = lines[lines.length - 1];
    if (cur.length === 0) lines[lines.length - 1] = word;
    else if (cur.length + 1 + word.length <= 22) lines[lines.length - 1] = `${cur} ${word}`;
    else lines.push(word);
  }
  lines.slice(0, 2).forEach((line, i) => ctx.fillText(line, x + 8, y + 72 + i * 14));
  if (index !== null && index !== undefined) {
    ctx.fillStyle = '#8fe8dd';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`[${index + 1}]`, x + w - 26, y + 14);
  }
}

function drawHand(ctx, world) {
  if (world.phase !== 'playing' || world.event !== null || world.draft !== null
    || world.encounter !== null || world.marketOpen || world.cardsOpen) return;
  const hand = world.cards.hand;
  if (hand.length === 0) return;
  const cw = 168;
  const ch = 96;
  const gap = 10;
  const total = hand.length * cw + (hand.length - 1) * gap;
  const x0 = (VIEW_W - total) / 2;
  const y = VIEW_H - ch - 34;
  ctx.fillStyle = 'rgba(5,8,18,0.55)';
  roundRect(ctx, x0 - 12, y - 22, total + 24, ch + 34, 10);
  ctx.fill();
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`HAND — press 1-${hand.length} to play · ⚡ ${world.cards.energy}/${world.cards.energyMax} energy · C = collection`, x0, y - 10);
  hand.forEach((entry, i) => {
    const card = cardById(entry.cardId);
    if (card) drawMiniCard(ctx, x0 + i * (cw + gap), y, cw, ch, card, entry, i, false);
  });
}

function drawEncounter(ctx, world) {
  const enc = world.encounter;
  if (!enc) return;
  ctx.fillStyle = 'rgba(3,5,12,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const px = (VIEW_W - 980) / 2;
  const py = 120;
  ctx.fillStyle = 'rgba(5,8,18,0.95)';
  roundRect(ctx, px, py, 980, 180, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,107,94,0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ff6b5e';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`⚔ ${enc.def.title} — ${enc.def.name}`, VIEW_W / 2, py + 34);
  ctx.fillStyle = '#dfe8ff';
  ctx.font = '14px monospace';
  ctx.fillText(enc.def.text, VIEW_W / 2, py + 66);
  const bw = 420;
  ctx.fillStyle = 'rgba(8,12,24,0.8)';
  roundRect(ctx, (VIEW_W - bw) / 2, py + 84, bw, 20, 5);
  ctx.fill();
  ctx.fillStyle = '#ff6b5e';
  roundRect(ctx, (VIEW_W - bw) / 2 + 2, py + 86, Math.max(0, (enc.hp / enc.max) * (bw - 4)), 16, 4);
  ctx.fill();
  ctx.fillStyle = '#dfe8ff';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`HP ${Math.max(0, enc.hp)}/${enc.max}`, VIEW_W / 2, py + 94);
  ctx.fillStyle = '#f0d47a';
  ctx.font = '13px monospace';
  ctx.fillText(enc.intent === 'attack' ? `Intent: ATTACK ${enc.def.atk} next turn` : 'Intent: BRACE (+6 HP)', VIEW_W / 2, py + 128);
  ctx.fillStyle = '#c8d4ff';
  ctx.fillText(`Turn ${enc.turn} · your block ${world.block} · press X to end turn · press 0 to flee (-6 hull, -10 fuel)`, VIEW_W / 2, py + 154);
  // Hand, big, in the middle of the frame.
  const hand = world.cards.hand;
  const cw = 168;
  const ch = 110;
  const gap = 12;
  const total = hand.length * cw + (hand.length - 1) * gap;
  const x0 = (VIEW_W - total) / 2;
  const y = 340;
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`YOUR HAND — ⚡ ${world.cards.energy}/${world.cards.energyMax} energy · press 1-${hand.length} to play a card`, x0, y - 14);
  hand.forEach((entry, i) => {
    const card = cardById(entry.cardId);
    if (card) drawMiniCard(ctx, x0 + i * (cw + gap), y, cw, ch, card, entry, i, false);
  });
  ctx.fillStyle = '#7f8fc9';
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('Synergy: play a SCAN card, then a STRIKE hits +6 · play a SHIELD, then a REPAIR heals +6', VIEW_W / 2, y + ch + 26);
}

function drawCardsView(ctx, world) {
  if (!world.cardsOpen) return;
  ctx.fillStyle = 'rgba(3,5,12,0.7)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const px = 90;
  const py = 110;
  const pw = VIEW_W - 180;
  const ph = 500;
  ctx.fillStyle = 'rgba(5,8,18,0.96)';
  roundRect(ctx, px, py, pw, ph, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(143,232,221,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('◆ CARD COLLECTION ◆', VIEW_W / 2, py + 28);
  const counts = {};
  for (const e of [...world.cards.deck, ...world.cards.hand, ...world.cards.discard, ...world.cards.exhaust]) {
    counts[e.cardId] = (counts[e.cardId] ?? 0) + 1;
  }
  const owned = Object.keys(counts).length;
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '13px monospace';
  ctx.fillText(`Deck ${world.cards.deck.length + world.cards.hand.length + world.cards.discard.length + world.cards.exhaust.length} cards · ${owned}/30 in collection · B = remove a card (30cr, at station) · N = upgrade a card (40cr, at station) · C to close`, VIEW_W / 2, py + 54);
  const cw = 168;
  const ch = 62;
  const gapX = 12;
  const gapY = 10;
  const cols = 6;
  CARDS.forEach((card, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = px + 24 + col * (cw + gapX);
    const y = py + 76 + row * (ch + gapY);
    const n = counts[card.id] ?? 0;
    ctx.fillStyle = n > 0 ? 'rgba(143,232,221,0.14)' : 'rgba(120,130,160,0.08)';
    roundRect(ctx, x, y, cw, ch, 8);
    ctx.fill();
    ctx.strokeStyle = n > 0 ? RARITY_COLOR[card.rarity] : 'rgba(120,130,160,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = n > 0 ? '#e8eeff' : '#7f8fc9';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${card.icon} ${card.name}`, x + 8, y + 16);
    ctx.fillStyle = '#c8d4ff';
    ctx.font = '11px monospace';
    ctx.fillText(`${card.type} · ${card.rarity} · ⚡${card.cost}`, x + 8, y + 34);
    ctx.fillStyle = n > 0 ? '#f0d47a' : '#5d6a8a';
    ctx.fillText(n > 0 ? `owned ×${n}` : 'not yet found', x + 8, y + 50);
  });
}

function drawFx(ctx, world, camX, camY, zoom) {
  // Expanding rings (scan, card play, pulse, upgrade).
  for (const r of world.rings) {
    const sx = (r.x - camX) * zoom + VIEW_W / 2;
    const sy = (r.y - camY) * zoom + VIEW_H / 2;
    const alpha = Math.max(0, 1 - r.life / r.maxLife);
    ctx.globalAlpha = alpha * 0.9;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, r.r * zoom, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Floating texts (gains, damage, level-ups, job rewards).
  for (const t of world.fxText) {
    const sx = (t.x - camX) * zoom + VIEW_W / 2;
    const sy = (t.y - camY) * zoom + VIEW_H / 2;
    const alpha = Math.max(0, 1 - t.life / t.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = t.color;
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.text, sx, sy);
  }
  ctx.globalAlpha = 1;
  // Full-screen flash (hull hit, flare, Echo, win/lose).
  if (world.flash && world.time < world.flash.until) {
    const total = 0.5;
    const left = world.flash.until - world.time;
    ctx.globalAlpha = Math.max(0, Math.min(1, left / total));
    ctx.fillStyle = world.flash.color;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.globalAlpha = 1;
  }
  // Low fuel / low hull: pulsing warning border (cheap, always readable).
  const danger = world.ship.fuel < 25 || world.ship.hull < 30;
  if (danger && world.phase === 'playing') {
    const pulse = 0.25 + 0.2 * Math.sin(world.time * 5);
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#ff6b5e';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, VIEW_W - 6, VIEW_H - 6);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ff6b5e';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(world.ship.fuel < 25 ? '⚠ LOW FUEL — DOCK AT THE STATION ⚠' : '⚠ HULL CRITICAL ⚠', VIEW_W / 2, 132);
  }
}

function drawHud(ctx, world) {
  // Three-row top bar: row 1 title/objective + fuel/hull, row 2 all seven
  // resources + credits / score / sol / Echoes / discoveries / worlds,
  // row 3 crew faces + market ticker + drones + pulse.
  ctx.fillStyle = 'rgba(5, 8, 18, 0.82)';
  ctx.fillRect(0, 0, VIEW_W, 100);
  ctx.fillStyle = 'rgba(140, 170, 255, 0.25)';
  ctx.fillRect(0, 100, VIEW_W, 1);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 17px monospace';
  ctx.fillText('LUMEN DRIFT', 14, 18);
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '12px monospace';
  ctx.fillText(objectiveLine(world), 14, 38);

  const fuelColor = world.ship.fuel < 25 ? '#ff6b5e' : '#7fd4ff';
  const hullColor = world.ship.hull < 30 ? '#ff6b5e' : '#8fe8dd';
  bar(ctx, 940, 10, 150, 15, world.ship.fuel / fuelMax(world), fuelColor, 'FUEL', `${Math.round(world.ship.fuel)}/${fuelMax(world)}`);
  bar(ctx, 940, 29, 150, 15, world.ship.hull / hullMax(world), hullColor, 'HULL', `${Math.round(world.ship.hull)}/${hullMax(world)}`);
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`T+${formatTime(world.time)}`, 1108, 26);

  // Row 2: resources + mission figures.
  ctx.font = 'bold 12px monospace';
  let rx = 14;
  for (const r of RESOURCES) {
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(rx, 64, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8eeff';
    ctx.textAlign = 'left';
    ctx.fillText(`${r.label} ${world.resources[r.key]}`, rx + 9, 64);
    rx += 104;
  }
  ctx.fillStyle = '#f0d47a';
  ctx.fillText(`◆ ${world.credits} cr`, rx + 6, 64);
  rx += 104;
  ctx.fillStyle = '#e8eeff';
  ctx.fillText(`SCORE ${scoreOf(world)}`, rx, 64);
  rx += 118;
  ctx.fillStyle = '#ffb347';
  ctx.fillText(`SOL ${solOf(world)}/${MISSION_DEADLINE_SOLS}`, rx, 64);
  rx += 96;
  ctx.fillStyle = '#f0d47a';
  ctx.fillText(`♪ ECHO ${world.echoShards}/${ECHO_SHARDS_NEEDED}`, rx, 64);
  rx += 118;
  ctx.fillStyle = '#8fe8dd';
  ctx.fillText(`DISC ${world.discoveries}/${DISCOVERIES_MAX}`, rx, 64);
  rx += 108;
  ctx.fillStyle = '#e8eeff';
  ctx.fillText(`WORLDS ${world.surveyedCount}/20`, rx, 64);

  // Row 3: crew faces + market ticker + drones + pulse.
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  let cx = 14;
  ctx.fillStyle = '#c8d4ff';
  ctx.fillText('CREW', cx, 90);
  cx += 46;
  for (const c of CREW) {
    drawCrewFace(ctx, cx + 9, 90, crewMood(world, c.key));
    ctx.fillStyle = '#e8eeff';
    ctx.fillText(`${c.name} Lv${crewLevel(world, c.key)}`, cx + 22, 90);
    cx += 108;
  }
  ctx.fillStyle = '#7f8fc9';
  ctx.fillText(`mood: ${moodCause(world)}`, cx, 90);
  cx += 120;
  ctx.fillStyle = '#f0d47a';
  const ticker = RESOURCES.slice(0, 3).map((r) => `${r.label} ${marketPrice(world, r.key)}cr`).join(' · ');
  ctx.fillText(`MARKET ${ticker}`, cx, 90);
  ctx.fillStyle = '#8fe8dd';
  ctx.textAlign = 'right';
  ctx.fillText(`DECK ${world.cards.deck.length} · HAND ${world.cards.hand.length} · ⚡ ${world.cards.energy}/${world.cards.energyMax} · BLOCK ${world.block} · DRONES ×${world.drones || 0} · PULSE ×${world.pulseLeft}`, VIEW_W - 14, 90);
  ctx.textAlign = 'left';

  if (world.flare.state !== 'quiet') {
    const warn = world.flare.state === 'warning';
    ctx.fillStyle = warn ? 'rgba(255, 170, 40, 0.9)' : 'rgba(255, 80, 50, 0.9)';
    ctx.fillRect(0, 100, VIEW_W, 24);
    ctx.fillStyle = '#101018';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      warn ? '⚠ SOLAR FLARE INCOMING — SHELTER WITHIN 300 OF THE SUN ⚠' : '☀ SOLAR FLARE ACTIVE — HULL TAKING DAMAGE OUTSIDE THE SHIELD ☀',
      VIEW_W / 2, 112,
    );
  }

  if (world.toast && world.time < world.toast.until) {
    ctx.font = 'bold 15px monospace';
    const w = ctx.measureText(world.toast.text).width + 28;
    ctx.fillStyle = 'rgba(5, 8, 18, 0.8)';
    roundRect(ctx, (VIEW_W - w) / 2, 132, w, 30, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(143, 232, 221, 0.6)';
    ctx.stroke();
    ctx.fillStyle = '#8fe8dd';
    ctx.textAlign = 'center';
    ctx.fillText(world.toast.text, VIEW_W / 2, 147);
  }

  // Docked upgrade strip: seven upgrades, keys 1-7, plus the market key.
  if (world.phase === 'playing' && nearStation(world) && !world.marketOpen) {
    const y = VIEW_H - 58;
    ctx.fillStyle = 'rgba(5, 8, 18, 0.82)';
    roundRect(ctx, 14, y, 980, 44, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(143, 232, 221, 0.5)';
    ctx.stroke();
    ctx.fillStyle = '#8fe8dd';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('STATION UPGRADES — press 1-7:  T = market & rooms', 26, y + 12);
    ctx.font = '12px monospace';
    ctx.fillStyle = '#dfe8ff';
    const offers = UPGRADES.map((u, i) => {
      const level = world.upgrades[u.key] || 0;
      return `[${i + 1}] ${u.label} Mk${level} ${level >= 3 ? 'MAX' : `${u.costs[level]}cr`}`;
    }).join('   ');
    ctx.fillText(offers, 26, y + 30);
  }
}

function drawLog(ctx, world) {
  const x = VIEW_W - 350;
  const y = 112;
  const w = 336;
  const wrap = (text, maxLen) => {
    const words = text.split(' ');
    const lines = [''];
    for (const word of words) {
      const cur = lines[lines.length - 1];
      if (cur.length === 0) lines[lines.length - 1] = word;
      else if (cur.length + 1 + word.length <= maxLen) lines[lines.length - 1] = `${cur} ${word}`;
      else if (lines.length < 2) lines.push(word);
    }
    return lines;
  };
  const rows = [];
  for (const entry of world.log.slice(-6)) {
    const lines = wrap(entry.text, 36);
    lines.forEach((line, i) => rows.push({ t: i === 0 ? formatTime(entry.t) : '', text: line }));
  }
  const h = 30 + rows.length * 18;
  ctx.fillStyle = 'rgba(5, 8, 18, 0.72)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140, 170, 255, 0.3)';
  ctx.stroke();
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('▸ DISCOVERY LOG', x + 12, y + 16);
  ctx.font = '11.5px monospace';
  rows.forEach((row, i) => {
    const ly = y + 36 + i * 18;
    ctx.fillStyle = '#7f8fc9';
    ctx.fillText(row.t, x + 12, ly);
    ctx.fillStyle = '#dfe8ff';
    ctx.fillText(row.text, x + 56, ly);
  });
  // Clue web: how many Echoes are still open, and the next one to chase.
  const openClues = world.clues.filter((c) => !c.solved);
  const cy = y + h + 10;
  ctx.fillStyle = 'rgba(5, 8, 18, 0.72)';
  roundRect(ctx, x, cy, w, 52, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240, 212, 122, 0.35)';
  ctx.stroke();
  ctx.fillStyle = '#f0d47a';
  ctx.font = 'bold 12px monospace';
  ctx.fillText(`♪ CLUES ${world.clues.length - openClues.length}/9`, x + 12, cy + 16);
  ctx.fillStyle = '#dfe8ff';
  ctx.font = '11.5px monospace';
  ctx.fillText(openClues.length > 0 ? `Next: ${openClues[0].world} — listen for it` : 'All Echoes recovered', x + 12, cy + 36);
  // Job board: three jobs, done ones ticked.
  const jy = cy + 62;
  ctx.fillStyle = 'rgba(5, 8, 18, 0.72)';
  roundRect(ctx, x, jy, w, 76, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140, 170, 255, 0.3)';
  ctx.stroke();
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('▸ JOB BOARD', x + 12, jy + 16);
  ctx.font = '11.5px monospace';
  world.jobs.forEach((job, i) => {
    const ly = jy + 36 + i * 18;
    ctx.fillStyle = job.done ? '#8fe8dd' : '#dfe8ff';
    ctx.fillText(`${job.done ? '✓' : '·'} ${job.title} +${job.reward}cr`, x + 12, ly);
  });
}

function drawHints(ctx, world) {
  if (world.phase !== 'playing') return;
  ctx.fillStyle = 'rgba(200, 212, 255, 0.65)';
  ctx.font = '12px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const near = nearestPlanet(world, SCAN_RANGE_PAD);
  let hint = 'WASD thrust · SPACE brake · click target · M map · P pause · T market · F pulse · 1-5 play a card · C deck · U mute';
  if (world.event !== null) hint = 'Press 1 or 2 to choose';
  else if (near && !near.planet.surveyed && world.scan === null) {
    hint = `Press E to scan ${near.planet.name} — ${near.planet.kind}${near.planet.echo ? ' ♪ ECHO here' : ''}`;
  } else if (world.scan !== null) {
    hint = 'Hold position — scan in progress…';
  } else if (nearStation(world)) {
    hint = 'Docked at home station — refuelling + repairs · press 1-7 for upgrades · T for market & rooms';
  }
  ctx.fillText(hint, 14, VIEW_H - 14);
}

function drawEvent(ctx, world) {
  if (world.event === null) return;
  const ev = world.event.def;
  const panelW = 760;
  const panelH = 200;
  const px = (VIEW_W - panelW) / 2;
  const py = 440; // low on the frame: the planet and ship stay visible above it
  ctx.fillStyle = 'rgba(3, 5, 12, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(5, 8, 18, 0.92)';
  roundRect(ctx, px, py, panelW, panelH, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240, 212, 122, 0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f0d47a';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`◆ ${ev.title} ◆`, VIEW_W / 2, py + 34);
  // Wrap the event text to two lines so it never runs past the panel.
  ctx.fillStyle = '#dfe8ff';
  ctx.font = '15px monospace';
  const words = ev.text.split(' ');
  const lines = [''];
  for (const word of words) {
    const cur = lines[lines.length - 1];
    if (cur.length === 0) lines[lines.length - 1] = word;
    else if (cur.length + 1 + word.length <= 62) lines[lines.length - 1] = `${cur} ${word}`;
    else lines.push(word);
  }
  lines.slice(0, 2).forEach((line, i) => {
    ctx.fillText(line, VIEW_W / 2, py + 70 + i * 20);
  });
  ev.choices.forEach((c, i) => {
    const bx = px + 40 + i * (panelW / 2 - 20);
    const by = py + 120;
    ctx.fillStyle = 'rgba(143, 232, 221, 0.15)';
    roundRect(ctx, bx, by, panelW / 2 - 60, 72, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(143, 232, 221, 0.6)';
    ctx.stroke();
    ctx.fillStyle = '#8fe8dd';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(`[${i + 1}] ${c.label}`, bx + (panelW / 2 - 60) / 2, by + 26);
    ctx.fillStyle = '#c8d4ff';
    ctx.font = '13px monospace';
    ctx.fillText(c.desc, bx + (panelW / 2 - 60) / 2, by + 52);
  });
}

function drawMap(ctx, world) {
  ctx.fillStyle = '#03050c';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = VIEW_W / 2;
  const cy = VIEW_H / 2 + 10;
  const scale = 0.125; // whole system (radius ~2600) fits
  const toMap = (x, y) => [cx + x * scale, cy + y * scale];

  ctx.fillStyle = '#e8eeff';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SYSTEM MAP — LUMEN DRIFT', cx, 44);
  ctx.font = '13px monospace';
  ctx.fillStyle = '#c8d4ff';
  ctx.fillText('Twenty worlds · two asteroid belts · drift mines · one station · ♪ = Echo · ☄ = Comet Moth · press M to return', cx, 68);

  const [sunX, sunY] = toMap(0, 0);
  const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 60);
  glow.addColorStop(0, 'rgba(255, 190, 80, 0.8)');
  glow.addColorStop(1, 'rgba(255, 140, 50, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffc95e';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8eeff';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('SOL', sunX, sunY + 26);

  for (const p of world.planets) {
    ctx.strokeStyle = 'rgba(160, 180, 255, 0.25)';
    ctx.beginPath();
    ctx.arc(sunX, sunY, p.orbit * scale, 0, Math.PI * 2);
    ctx.stroke();
    const [px, py] = toMap(p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(4, p.size * scale * 1.6), 0, Math.PI * 2);
    ctx.fill();
    if (p.surveyed) {
      ctx.strokeStyle = '#8fe8dd';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(7, p.size * scale * 1.6) + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#e8eeff';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'left';
    // Planets near the top edge get their label below them, clear of the subtitle.
    const labelBelow = py < 100;
    ctx.fillText(`${p.surveyed ? '✓ ' : ''}${p.echo && !p.surveyed ? '♪ ' : ''}${p.name}`, px + 9, labelBelow ? py + 16 : py - 3);
    ctx.fillStyle = 'rgba(200, 212, 255, 0.75)';
    ctx.font = '10px monospace';
    ctx.fillText(p.kind, px + 9, labelBelow ? py + 29 : py + 10);
  }
  ctx.strokeStyle = 'rgba(160, 150, 130, 0.4)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 1175 * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sunX, sunY, 2070 * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.fillStyle = 'rgba(200, 190, 170, 0.8)';
  ctx.font = '11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('ASTEROID BELT', sunX - 200, sunY + 150);
  ctx.fillText('OUTER BELT', sunX - 200, sunY + 262);
  // Drift mines on the map.
  ctx.fillStyle = '#ff6b5e';
  for (const m of world.mines) {
    if (!m.armed) continue;
    const [mx, my] = toMap(m.x, m.y);
    ctx.beginPath();
    ctx.arc(mx, my, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Comet Moth on the map.
  const [cmX, cmY] = toMap(world.comet.x, world.comet.y);
  ctx.fillStyle = '#a8e8f0';
  ctx.beginPath();
  ctx.arc(cmX, cmY, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(world.comet.surveyed ? '✓ COMET MOTH' : '☄ COMET MOTH', cmX + 8, cmY + 4);
  const [stX, stY] = toMap(world.station.x, world.station.y);
  ctx.strokeStyle = '#8fe8dd';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(stX, stY, 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e8eeff';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('HOME STATION', stX + 12, stY - 2);
  // Return circle: how far you can still fly home on current fuel.
  const returnR = (world.ship.fuel / 100) * 1400 * scale;
  ctx.strokeStyle = 'rgba(143, 232, 221, 0.45)';
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.arc(stX, stY, returnR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(143, 232, 221, 0.8)';
  ctx.font = '11px monospace';
  ctx.fillText('RETURN CIRCLE — fuel range home', stX + 10, stY - returnR - 6);
  const [shX, shY] = toMap(world.ship.x, world.ship.y);
  ctx.save();
  ctx.translate(shX, shY);
  ctx.rotate(world.ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-7, 7);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, -7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('YOU — SS LUMEN', shX + 12, shY + 4);

  ctx.textAlign = 'left';
  ctx.font = '12px monospace';
  ctx.fillStyle = '#c8d4ff';
  const priceLine = RESOURCES.map((r) => `${r.label} ${marketPrice(world, r.key)}`).join(' · ');
  ctx.fillText(`FUEL ${Math.round(world.ship.fuel)}%   HULL ${Math.round(world.ship.hull)}%   WORLDS ${world.surveyedCount}/20   ♪ ECHO ${world.echoShards}/9   ◆ ${world.credits} cr   SCORE ${scoreOf(world)}   SOL ${solOf(world)}/48`, 24, VIEW_H - 48);
  ctx.fillStyle = '#f0d47a';
  ctx.fillText(`MARKET ${priceLine}`, 24, VIEW_H - 30);
  ctx.fillStyle = '#c8d4ff';
  const jobLine = world.jobs.map((j) => `${j.done ? '✓' : '·'} ${j.title}`).join('   ');
  ctx.fillText(`JOBS: ${jobLine}`, 24, VIEW_H - 12);
}

function drawMarket(ctx, world) {
  if (!world.marketOpen || world.phase !== 'playing') return;
  const panelW = 980;
  const panelH = 430;
  const px = (VIEW_W - panelW) / 2;
  const py = 130;
  ctx.fillStyle = 'rgba(3, 5, 12, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(5, 8, 18, 0.94)';
  roundRect(ctx, px, py, panelW, panelH, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240, 212, 122, 0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f0d47a';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('◆ HOME STATION — MARKET & ROOMS ◆', VIEW_W / 2, py + 30);
  // Market: 7 resources, price this Sol, amount held, sell key.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('MARKET — press 1-7 to sell all of one resource (prices change every Sol)', px + 30, py + 62);
  ctx.font = '13px monospace';
  RESOURCES.forEach((r, i) => {
    const y = py + 88 + i * 22;
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(px + 40, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8eeff';
    ctx.fillText(`[${i + 1}] ${r.label}`, px + 54, y);
    ctx.fillStyle = '#c8d4ff';
    ctx.fillText(`have ${world.resources[r.key]} · ${marketPrice(world, r.key)} cr each · worth ${world.resources[r.key] * marketPrice(world, r.key)} cr`, px + 220, y);
  });
  // Rooms: 4 rooms, level pips, assigned crew.
  const ry = py + 252;
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('ROOMS — crew assigned double the room once they reach level 1', px + 30, ry);
  const rooms = [
    { name: 'DOCK', level: roomLevel(world, 'dock'), crew: '—', desc: 'Refuel + repair' },
    { name: 'LAB', level: roomLevel(world, 'lab'), crew: 'ILYA', desc: 'Scanner + Lens' },
    { name: 'WORKSHOP', level: roomLevel(world, 'workshop'), crew: 'BEX', desc: 'Engine + Cargo' },
    { name: 'MEDBAY', level: roomLevel(world, 'medbay'), crew: 'MARA', desc: 'Crew rest + XP' },
  ];
  rooms.forEach((rm, i) => {
    const bx = px + 30 + i * 235;
    ctx.fillStyle = 'rgba(143, 232, 221, 0.12)';
    roundRect(ctx, bx, ry + 18, 215, 86, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(143, 232, 221, 0.5)';
    ctx.stroke();
    ctx.fillStyle = '#e8eeff';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(rm.name, bx + 14, ry + 40);
    ctx.fillStyle = '#f0d47a';
    ctx.font = '13px monospace';
    ctx.fillText(`Lv ${rm.level} ${'●'.repeat(rm.level)}${'○'.repeat(2 - rm.level)}`, bx + 14, ry + 62);
    ctx.fillStyle = '#c8d4ff';
    ctx.fillText(`${rm.desc} · ${rm.crew}`, bx + 14, ry + 84);
  });
  ctx.fillStyle = '#7f8fc9';
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('Press T to close the station panel', VIEW_W / 2, py + panelH - 16);
}

function drawDraft(ctx, world) {
  if (world.draft === null) return;
  const panelW = 1020;
  const panelH = 300;
  const px = (VIEW_W - panelW) / 2;
  const py = 210;
  ctx.fillStyle = 'rgba(3, 5, 12, 0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(5, 8, 18, 0.95)';
  roundRect(ctx, px, py, panelW, panelH, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(143, 232, 221, 0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`◆ CARD DRAFT — CHOOSE 1 OF 3 ◆`, VIEW_W / 2, py + 36);
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '14px monospace';
  ctx.fillText(world.draft.fromEncounter ? `Victory draft — press 1, 2 or 3 to add a card to your deck` : `After ${world.draft.forSurveys} surveys — press 1, 2 or 3 to add a card to your deck`, VIEW_W / 2, py + 66);
  world.draft.cards.forEach((c, i) => {
    const bx = px + 30 + i * 330;
    ctx.fillStyle = 'rgba(143, 232, 221, 0.14)';
    roundRect(ctx, bx, py + 92, 300, 170, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(143, 232, 221, 0.6)';
    ctx.stroke();
    ctx.fillStyle = '#f0d47a';
    ctx.font = 'bold 17px monospace';
    ctx.fillText(`[${i + 1}] ${c.name}`, bx + 150, py + 130);
    ctx.fillStyle = '#dfe8ff';
    ctx.font = '14px monospace';
    ctx.fillText(c.desc, bx + 150, py + 170);
    ctx.fillStyle = '#7f8fc9';
    ctx.font = '12px monospace';
    ctx.fillText(`⚡${c.cost} · ${c.type} · ${c.rarity}`, bx + 150, py + 210);
  });
}

function overlay(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(3, 5, 12, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Narrow panel placed left of the discovery log (log starts at x=930):
  // panel spans 120..840, text centers on the panel, not the screen.
  const panelW = 720;
  const panelX = 120;
  const panelCx = panelX + panelW / 2;
  const wrapLine = (text) => {
    ctx.font = '16px monospace';
    const words = text.split(' ');
    const out = [''];
    for (const word of words) {
      const cur = out[out.length - 1];
      const next = cur.length === 0 ? word : `${cur} ${word}`;
      if (ctx.measureText(next).width <= panelW - 80) out[out.length - 1] = next;
      else out.push(word);
    }
    return out;
  };
  const wrapped = lines.flatMap((line) => (line === '' ? [''] : wrapLine(line)));
  const panelH = 150 + wrapped.length * 28;
  ctx.fillStyle = 'rgba(5, 8, 18, 0.85)';
  roundRect(ctx, panelX, 165, panelW, panelH, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140, 170, 255, 0.35)';
  ctx.stroke();
  // Shrink the title until it fits inside the panel.
  let titleSize = 44;
  ctx.font = `bold ${titleSize}px monospace`;
  while (ctx.measureText(title).width > panelW - 60 && titleSize > 24) {
    titleSize -= 2;
    ctx.font = `bold ${titleSize}px monospace`;
  }
  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, panelCx, 220);
  ctx.fillStyle = '#dfe8ff';
  ctx.font = '16px monospace';
  wrapped.forEach((line, i) => {
    ctx.fillText(line, panelCx, 280 + i * 28);
  });
}

export function render(ctx, world, input) {
  const zoom = 1;
  let camX = world.ship.x;
  let camY = world.ship.y;
  if (world.phase === 'title') {
    camX = Math.cos(world.time * 0.05) * 500;
    camY = Math.sin(world.time * 0.05) * 500;
  }
  if (world.shake > 0) {
    camX += (Math.random() - 0.5) * world.shake * 22;
    camY += (Math.random() - 0.5) * world.shake * 22;
  }

  drawStarfield(ctx, world, camX, camY, zoom);
  drawSun(ctx, camX, camY, zoom);
  for (const p of world.planets) drawOrbit(ctx, p.orbit, camX, camY, zoom);
  ctx.strokeStyle = 'rgba(168, 232, 240, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc((0 - camX) * zoom + VIEW_W / 2, (0 - camY) * zoom + VIEW_H / 2, COMET_ORBIT * zoom, 0, Math.PI * 2);
  ctx.stroke();
  drawStation(ctx, world, camX, camY, zoom);
  for (const p of world.planets) drawPlanet(ctx, p, camX, camY, zoom, world.time);
  drawComet(ctx, world, camX, camY, zoom);
  drawMines(ctx, world, camX, camY, zoom);
  drawAsteroids(ctx, world, camX, camY, zoom);
  drawShip(ctx, world, camX, camY, zoom, input);

  if (world.phase === 'map') {
    drawMap(ctx, world);
    return;
  }
  if (world.phase === 'won' || world.phase === 'lost') {
    if (world.phase === 'won') {
      overlay(ctx, 'THE FIRST CHART REPLAYED', [
        `All twenty worlds surveyed, ${world.echoShards}/9 Echoes recovered, in ${formatTime(world.time)} — welcome home, Pilot.`,
        `The First Crew's voices are home at last. The colony can plot its way home.`,
        `SCORE ${scoreOf(world)} · ◆ ${world.credits} credits · discoveries ${world.discoveries}/40`,
        `Haul: ${RESOURCES.map((r) => `${r.label} ${world.resources[r.key]}`).join(' · ')}`,
        `Crew: ILYA Lv${crewLevel(world, 'ilya')} · BEX Lv${crewLevel(world, 'bex')} · MARA Lv${crewLevel(world, 'mara')} · drones ${world.drones || 0}`,
        `Scans ${world.stats.scans} · events ${world.stats.events} · drafts ${world.draftsDone} · asteroid hits ${world.stats.hits} · hull ${Math.round(world.ship.hull)}%`,
        `Deck: ${world.cards.deck.length + world.cards.hand.length + world.cards.discard.length + world.cards.exhaust.length} cards · played ${world.cards.played} · encounters won ${world.cards.encountersWon} · best run score ${world.bestRun ? world.bestRun.score : scoreOf(world)}`,
        '',
        'Press R to fly again',
      ], '#f0d47a');
    } else {
      overlay(ctx, 'MISSION LOST', [
        world.loseReason,
        `Surveyed ${world.surveyedCount}/20 worlds · Echoes ${world.echoShards}/9 · score ${scoreOf(world)}`,
        `Deck: ${world.cards.deck.length + world.cards.hand.length + world.cards.discard.length + world.cards.exhaust.length} cards · played ${world.cards.played} · encounters won ${world.cards.encountersWon}`,
        '',
        'Press R to try again',
      ], '#ff6b5e');
    }
    drawHud(ctx, world);
    drawLog(ctx, world);
    return;
  }
  drawHud(ctx, world);
  drawLog(ctx, world);
  drawHints(ctx, world);
  drawEvent(ctx, world);
  drawMarket(ctx, world);
  drawDraft(ctx, world);
  drawEncounter(ctx, world);
  drawCardsView(ctx, world);
  drawHand(ctx, world);
  drawFx(ctx, world, camX, camY, zoom);

  if (world.phase === 'title') {
    const bestLine = world.bestRun
      ? `Best run: score ${world.bestRun.score} · ${world.bestRun.worlds}/20 worlds · ${world.bestRun.echoes}/9 Echoes · deck ${world.bestRun.deckSize} cards`
      : 'No run yet — your first flight writes the record';
    const unlockLine = world.bestRun
      ? `Unlocked starters: ${(world.cards.deck.length > 10 ? 'LANTERN BEE / ECHO EAR / VOID LANCE (as earned)' : 'none yet — survey 10 worlds, recover 5 Echoes, or score 8000 to unlock')}`
      : 'Unlocks: survey 10 worlds · recover 5 Echoes · score 8000';
    overlay(ctx, 'LUMEN DRIFT', [
      'THE FIRST CHART — a roguelike card game in space: recover the 9 Echoes',
      'of the First Crew, survey all 20 worlds, and bring their voices home',
      'by Sol 48. Forty years ago they charted this system and never came',
      'back. Their logs are still out there.',
      'Your deck is your ship: 10 starter cards, draft new ones after surveys',
      'and victories, trim and upgrade them at the station card smith. Pirates,',
      'storms and the Void Marauder are fought card by card — 3 energy a turn.',
      bestLine,
      unlockLine,
      '',
      'WASD / arrows — thrust & steer      SPACE — brake      F — pulse (once)',
      'E — scan a world up close      Click — mark a target      T — market & rooms',
      '1-5 — play a card      C — card collection      X — end turn in combat',
      'B — remove a card (station)      N — upgrade a card (station)      U — mute',
      'M — system map      P — pause      R — restart',
      '',
      'Press ENTER or click to launch',
    ], '#f0d47a');
  } else if (world.phase === 'paused') {
    overlay(ctx, 'PAUSED', ['Press P to resume', 'Press R to restart the run'], '#c8d4ff');
  }
}
