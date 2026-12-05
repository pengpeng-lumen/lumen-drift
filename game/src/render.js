// Lumen Drift v2 — every pixel the game shows, drawn in Canvas 2D code.
// No images, no fonts from the network: gradients, circles and polygons only.
// v2 densifies the frame: textured planets, a bigger detailed ship, a two-row
// HUD (6 resources + credits / score / sol / fragments / discoveries), an
// event-choice panel, and a mission title screen.

import {
  BEACON_FRAGMENTS_NEEDED, DISCOVERIES_MAX, FLARE_SHIELD_RANGE,
  MISSION_DEADLINE_SOLS, RESOURCES, SCAN_RANGE_PAD, SUN_RADIUS,
  UPGRADES, VIEW_H, VIEW_W, formatTime,
} from './config.js';
import {
  distance, fuelMax, hullMax, nearStation, nearestPlanet, objectiveLine,
  scoreOf, solOf,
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
  // Beacon fragment marker.
  if (p.fragment && !p.surveyed) {
    ctx.fillStyle = '#f0d47a';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('◆ BEACON FRAGMENT', sx, sy - r - 26);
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
  // Cockpit + beacon light.
  ctx.fillStyle = '#ff7847';
  ctx.beginPath();
  ctx.arc(8 * zoom, 0, 4.5 * zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f0d47a';
  ctx.beginPath();
  ctx.arc(-8 * zoom, 0, 2.5 * zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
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

function drawHud(ctx, world) {
  // Two-row top bar: row 1 title/objective + fuel/hull, row 2 all six
  // resources + credits / score / sol / fragments / discoveries / worlds.
  ctx.fillStyle = 'rgba(5, 8, 18, 0.82)';
  ctx.fillRect(0, 0, VIEW_W, 78);
  ctx.fillStyle = 'rgba(140, 170, 255, 0.25)';
  ctx.fillRect(0, 78, VIEW_W, 1);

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
  ctx.fillText(`BEACON ${world.fragments}/${BEACON_FRAGMENTS_NEEDED}`, rx, 64);
  rx += 118;
  ctx.fillStyle = '#8fe8dd';
  ctx.fillText(`DISC ${world.discoveries}/${DISCOVERIES_MAX}`, rx, 64);
  rx += 108;
  ctx.fillStyle = '#e8eeff';
  ctx.fillText(`WORLDS ${world.surveyedCount}/14`, rx, 64);

  if (world.flare.state !== 'quiet') {
    const warn = world.flare.state === 'warning';
    ctx.fillStyle = warn ? 'rgba(255, 170, 40, 0.9)' : 'rgba(255, 80, 50, 0.9)';
    ctx.fillRect(0, 78, VIEW_W, 24);
    ctx.fillStyle = '#101018';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      warn ? '⚠ SOLAR FLARE INCOMING — SHELTER WITHIN 300 OF THE SUN ⚠' : '☀ SOLAR FLARE ACTIVE — HULL TAKING DAMAGE OUTSIDE THE SHIELD ☀',
      VIEW_W / 2, 90,
    );
  }

  if (world.toast && world.time < world.toast.until) {
    ctx.font = 'bold 15px monospace';
    const w = ctx.measureText(world.toast.text).width + 28;
    ctx.fillStyle = 'rgba(5, 8, 18, 0.8)';
    roundRect(ctx, (VIEW_W - w) / 2, 110, w, 30, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(143, 232, 221, 0.6)';
    ctx.stroke();
    ctx.fillStyle = '#8fe8dd';
    ctx.textAlign = 'center';
    ctx.fillText(world.toast.text, VIEW_W / 2, 125);
  }

  // Docked upgrade strip.
  if (world.phase === 'playing' && nearStation(world)) {
    const y = VIEW_H - 58;
    ctx.fillStyle = 'rgba(5, 8, 18, 0.82)';
    roundRect(ctx, 14, y, 640, 44, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(143, 232, 221, 0.5)';
    ctx.stroke();
    ctx.fillStyle = '#8fe8dd';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('STATION UPGRADES — press 1-4:', 26, y + 12);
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
  const y = 90;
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
}

function drawHints(ctx, world) {
  if (world.phase !== 'playing') return;
  ctx.fillStyle = 'rgba(200, 212, 255, 0.65)';
  ctx.font = '12px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const near = nearestPlanet(world, SCAN_RANGE_PAD);
  let hint = 'WASD / arrows thrust · SPACE brake · click to mark a target · M map · P pause · 1-4 upgrades at station';
  if (world.event !== null) hint = 'Press 1 or 2 to choose';
  else if (near && !near.planet.surveyed && world.scan === null) {
    hint = `Press E to scan ${near.planet.name} — ${near.planet.kind}${near.planet.fragment ? ' ◆ BEACON FRAGMENT here' : ''}`;
  } else if (world.scan !== null) {
    hint = 'Hold position — scan in progress…';
  } else if (nearStation(world)) {
    hint = 'Docked at home station — refuelling + repairs · press 1-4 for upgrades';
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
  ctx.fillText('Fourteen worlds · two asteroid belts · one station · ◆ = Beacon fragment · press M to return', cx, 68);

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
    ctx.fillText(`${p.surveyed ? '✓ ' : ''}${p.fragment && !p.surveyed ? '◆ ' : ''}${p.name}`, px + 9, labelBelow ? py + 16 : py - 3);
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
  ctx.fillText(`FUEL ${Math.round(world.ship.fuel)}%   HULL ${Math.round(world.ship.hull)}%   WORLDS ${world.surveyedCount}/14   BEACON ${world.fragments}/3   ◆ ${world.credits} cr   SCORE ${scoreOf(world)}   SOL ${solOf(world)}/48`, 24, VIEW_H - 20);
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
  drawStation(ctx, world, camX, camY, zoom);
  for (const p of world.planets) drawPlanet(ctx, p, camX, camY, zoom, world.time);
  drawAsteroids(ctx, world, camX, camY, zoom);
  drawShip(ctx, world, camX, camY, zoom, input);

  if (world.phase === 'map') {
    drawMap(ctx, world);
    return;
  }
  if (world.phase === 'won' || world.phase === 'lost') {
    if (world.phase === 'won') {
      overlay(ctx, 'BEACON LIT — SURVEY COMPLETE', [
        `All fourteen worlds surveyed, ${world.fragments}/3 fragments found, in ${formatTime(world.time)} — welcome home, Pilot.`,
        `SCORE ${scoreOf(world)} · ◆ ${world.credits} credits · discoveries ${world.discoveries}/28`,
        `Haul: ${RESOURCES.map((r) => `${r.label} ${world.resources[r.key]}`).join(' · ')}`,
        `Scans ${world.stats.scans} · events ${world.stats.events} · asteroid hits ${world.stats.hits} · hull ${Math.round(world.ship.hull)}%`,
        '',
        'Press R to fly again',
      ], '#f0d47a');
    } else {
      overlay(ctx, 'MISSION LOST', [
        world.loseReason,
        `Surveyed ${world.surveyedCount}/14 worlds · fragments ${world.fragments}/3 · score ${scoreOf(world)}`,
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

  if (world.phase === 'title') {
    overlay(ctx, 'LUMEN DRIFT', [
      'THE ANCIENT BEACON — find its 3 fragments, survey all 14 worlds, home by Sol 48.',
      'Pilot the survey ship SS Lumen across one star system. Every survey banks',
      'credits — spend them at the home station on Tank, Hull, Scanner and Engine.',
      'Derelicts, pirates and ion storms will test you. Every jump is a bet.',
      '',
      'WASD / arrows — thrust & steer      SPACE — brake',
      'E — scan a world up close      Click — mark a target      1-4 — upgrades at station',
      'M — system map      P — pause      R — restart',
      '',
      'Press ENTER or click to launch',
    ], '#f0d47a');
  } else if (world.phase === 'paused') {
    overlay(ctx, 'PAUSED', ['Press P to resume', 'Press R to restart the run'], '#c8d4ff');
  }
}
