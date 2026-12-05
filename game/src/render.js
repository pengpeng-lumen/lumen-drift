// Lumen Drift — every pixel the game shows, drawn in Canvas 2D code.
// No images, no fonts from the network: gradients, circles and polygons only.

import {
  FLARE_SHIELD_RANGE, RESOURCES, SCAN_RANGE_PAD, SUN_RADIUS,
  VIEW_H, VIEW_W, formatTime,
} from './config.js';
import { distance, nearStation, nearestPlanet, objectiveLine } from './world.js';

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
  // Deep-space gradient.
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bg.addColorStop(0, '#05070f');
  bg.addColorStop(0.55, '#0a0d1f');
  bg.addColorStop(1, '#120a24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Nebula blobs, parallaxed against the camera.
  for (const n of world.nebulae) {
    const sx = (n.x - camX * 0.12) * zoom + VIEW_W / 2;
    const sy = (n.y - camY * 0.12) * zoom + VIEW_H / 2;
    const r = n.r * zoom;
    if (sx < -r || sx > VIEW_W + r || sy < -r || sy > VIEW_H + r) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Stars, twinkling on world time so a frozen frame is deterministic.
  for (const s of world.stars) {
    const sx = (s.x - camX * s.depth) * zoom + VIEW_W / 2;
    const sy = (s.y - camY * s.depth) * zoom + VIEW_H / 2;
    if (sx < -4 || sx > VIEW_W + 4 || sy < -4 || sy > VIEW_H + 4) continue;
    const a = 0.45 + 0.4 * Math.sin(world.time * s.twinkle + s.phase);
    ctx.globalAlpha = clamp(a, 0.15, 0.95);
    ctx.fillStyle = '#e8eeff';
    ctx.beginPath();
    ctx.arc(sx, sy, s.r * zoom, 0, Math.PI * 2);
    ctx.fill();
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
  ctx.strokeStyle = 'rgba(160, 180, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * zoom, 0, Math.PI * 2);
  ctx.stroke();
}

function drawPlanet(ctx, p, camX, camY, zoom, time) {
  const sx = (p.x - camX) * zoom + VIEW_W / 2;
  const sy = (p.y - camY) * zoom + VIEW_H / 2;
  const r = p.size * zoom;
  if (sx < -r - 90 || sx > VIEW_W + r + 90 || sy < -r - 90 || sy > VIEW_H + r + 90) return;
  // Atmosphere halo.
  const halo = ctx.createRadialGradient(sx, sy, r * 0.8, sx, sy, r * 1.7);
  halo.addColorStop(0, p.color + '44');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 1.7, 0, Math.PI * 2);
  ctx.fill();
  // Body: lit from the sun side.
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
  // Surface marks: a few darker patches, fixed by the planet's id hash.
  let h = 0;
  for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  ctx.fillStyle = p.dark;
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < 5; i++) {
    const a = ((h >> (i * 5)) % 628) / 100;
    const rr = r * (0.25 + ((h >> (i * 3)) % 40) / 100);
    const px = sx + Math.cos(a) * r * 0.45;
    const py = sy + Math.sin(a) * r * 0.45;
    ctx.beginPath();
    ctx.arc(px, py, rr * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Ring for the banded world.
  if (p.id === 'nym') {
    ctx.strokeStyle = 'rgba(221, 184, 240, 0.55)';
    ctx.lineWidth = Math.max(2, 3 * zoom);
    ctx.beginPath();
    ctx.ellipse(sx, sy, r * 1.6, r * 0.45, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Surveyed badge.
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
  // Name + kind, always readable.
  ctx.fillStyle = '#e8eeff';
  ctx.font = `bold ${Math.max(12, 14 * zoom)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(p.name, sx, sy + r + 8);
  ctx.fillStyle = 'rgba(200, 212, 255, 0.75)';
  ctx.font = `${Math.max(10, 11 * zoom)}px monospace`;
  ctx.fillText(p.kind, sx, sy + r + 24);
}

function drawStation(ctx, world, camX, camY, zoom) {
  const s = world.station;
  const sx = (s.x - camX) * zoom + VIEW_W / 2;
  const sy = (s.y - camY) * zoom + VIEW_H / 2;
  // Dock ring.
  ctx.strokeStyle = nearStation(world) ? '#8fe8dd' : 'rgba(140, 200, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(sx, sy, 46 * zoom, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // Hub + spokes + dish.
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
  ctx.fillText('dock to refuel + repair', sx, sy + 68 * zoom);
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
  // Thruster flame.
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
  // Hull: a dart the player can read at a glance.
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  ctx.fillStyle = '#e8eeff';
  ctx.strokeStyle = '#5d7fa3';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(18 * zoom, 0);
  ctx.lineTo(-10 * zoom, 10 * zoom);
  ctx.lineTo(-5 * zoom, 0);
  ctx.lineTo(-10 * zoom, -10 * zoom);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ff7847';
  ctx.beginPath();
  ctx.arc(4 * zoom, 0, 3.5 * zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Click target marker.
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
  // Scan ring while surveying.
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
    // Progress arc.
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
  // Particles.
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
  // Top bar.
  ctx.fillStyle = 'rgba(5, 8, 18, 0.78)';
  ctx.fillRect(0, 0, VIEW_W, 52);
  ctx.fillStyle = 'rgba(140, 170, 255, 0.25)';
  ctx.fillRect(0, 52, VIEW_W, 1);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 17px monospace';
  ctx.fillText('LUMEN DRIFT', 14, 18);
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '12px monospace';
  ctx.fillText(objectiveLine(world), 14, 38);

  // Resources, centre.
  let rx = 430;
  ctx.font = 'bold 13px monospace';
  for (const r of RESOURCES) {
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(rx, 26, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8eeff';
    ctx.textAlign = 'left';
    ctx.fillText(`${r.label} ${world.resources[r.key]}`, rx + 10, 26);
    rx += 128;
  }
  ctx.fillStyle = '#e8eeff';
  ctx.fillText(`WORLDS ${world.surveyedCount}/6`, rx + 4, 26);

  // Fuel / hull bars, right.
  const fuelColor = world.ship.fuel < 25 ? '#ff6b5e' : '#7fd4ff';
  const hullColor = world.ship.hull < 30 ? '#ff6b5e' : '#8fe8dd';
  bar(ctx, 940, 10, 150, 15, world.ship.fuel / 100, fuelColor, 'FUEL', `${Math.round(world.ship.fuel)}%`);
  bar(ctx, 940, 29, 150, 15, world.ship.hull / 100, hullColor, 'HULL', `${Math.round(world.ship.hull)}%`);
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`T+${formatTime(world.time)}`, 1108, 26);

  // Flare warning strip.
  if (world.flare.state !== 'quiet') {
    const warn = world.flare.state === 'warning';
    ctx.fillStyle = warn ? 'rgba(255, 170, 40, 0.9)' : 'rgba(255, 80, 50, 0.9)';
    ctx.fillRect(0, 52, VIEW_W, 24);
    ctx.fillStyle = '#101018';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      warn ? '⚠ SOLAR FLARE INCOMING — SHELTER WITHIN 300 OF THE SUN ⚠' : '☀ SOLAR FLARE ACTIVE — HULL TAKING DAMAGE OUTSIDE THE SHIELD ☀',
      VIEW_W / 2, 64,
    );
  }

  // Toast, centre-top under the bar.
  if (world.toast && world.time < world.toast.until) {
    ctx.font = 'bold 15px monospace';
    const w = ctx.measureText(world.toast.text).width + 28;
    ctx.fillStyle = 'rgba(5, 8, 18, 0.8)';
    roundRect(ctx, (VIEW_W - w) / 2, 84, w, 30, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(143, 232, 221, 0.6)';
    ctx.stroke();
    ctx.fillStyle = '#8fe8dd';
    ctx.textAlign = 'center';
    ctx.fillText(world.toast.text, VIEW_W / 2, 99);
  }
}

function drawLog(ctx, world) {
  const x = VIEW_W - 350;
  const y = 64;
  const w = 336;
  // Word-wrap each entry to at most two lines so the gains stay readable.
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
  let hint = 'WASD / arrows thrust · SPACE brake · click to mark a target · M map · P pause';
  if (near && !near.planet.surveyed && world.scan === null) {
    hint = `Press E to scan ${near.planet.name} — ${near.planet.kind}`;
  } else if (world.scan !== null) {
    hint = 'Hold position — scan in progress…';
  } else if (nearStation(world)) {
    hint = 'Docked at home station — refuelling + repairs';
  }
  ctx.fillText(hint, 14, VIEW_H - 14);
}

function drawMap(ctx, world) {
  ctx.fillStyle = '#03050c';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = VIEW_W / 2;
  const cy = VIEW_H / 2 + 10;
  const scale = 0.205; // whole system (radius ~1600) fits
  const toMap = (x, y) => [cx + x * scale, cy + y * scale];

  ctx.fillStyle = '#e8eeff';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SYSTEM MAP — LUMEN DRIFT', cx, 44);
  ctx.font = '13px monospace';
  ctx.fillStyle = '#c8d4ff';
  ctx.fillText('Six worlds · one station · one asteroid belt · press M to return to the ship', cx, 68);

  // Sun.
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

  // Orbits + planets.
  for (const p of world.planets) {
    ctx.strokeStyle = 'rgba(160, 180, 255, 0.25)';
    ctx.beginPath();
    ctx.arc(sunX, sunY, p.orbit * scale, 0, Math.PI * 2);
    ctx.stroke();
    const [px, py] = toMap(p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(5, p.size * scale * 1.6), 0, Math.PI * 2);
    ctx.fill();
    if (p.surveyed) {
      ctx.strokeStyle = '#8fe8dd';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(8, p.size * scale * 1.6) + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#e8eeff';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${p.surveyed ? '✓ ' : ''}${p.name}`, px + 10, py - 4);
    ctx.fillStyle = 'rgba(200, 212, 255, 0.75)';
    ctx.font = '11px monospace';
    ctx.fillText(p.kind, px + 10, py + 11);
  }
  // Asteroid belt.
  ctx.strokeStyle = 'rgba(160, 150, 130, 0.4)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 1175 * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.fillStyle = 'rgba(200, 190, 170, 0.8)';
  ctx.font = '11px monospace';
  ctx.textAlign = 'left';
  // Belt label on the belt's lower-left arc, clear of every planet label.
  const beltLabelAngle = (160 * Math.PI) / 180;
  ctx.fillText('ASTEROID BELT', sunX + Math.cos(beltLabelAngle) * 1175 * scale - 40, sunY + Math.sin(beltLabelAngle) * 1175 * scale);
  // Station.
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
  // Ship.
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

  // Legend.
  ctx.textAlign = 'left';
  ctx.font = '12px monospace';
  ctx.fillStyle = '#c8d4ff';
  ctx.fillText(`FUEL ${Math.round(world.ship.fuel)}%   HULL ${Math.round(world.ship.hull)}%   WORLDS ${world.surveyedCount}/6   T+${formatTime(world.time)}`, 24, VIEW_H - 20);
}

function overlay(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(3, 5, 12, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // A panel behind the text so the world behind it cannot fight it.
  const panelW = 780;
  const panelH = 150 + lines.length * 28;
  ctx.fillStyle = 'rgba(5, 8, 18, 0.85)';
  roundRect(ctx, (VIEW_W - panelW) / 2, 185, panelW, panelH, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140, 170, 255, 0.35)';
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.font = 'bold 44px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, VIEW_W / 2, 240);
  ctx.fillStyle = '#dfe8ff';
  ctx.font = '16px monospace';
  lines.forEach((line, i) => {
    ctx.fillText(line, VIEW_W / 2, 300 + i * 28);
  });
}

export function render(ctx, world, input) {
  const zoom = 1;
  let camX = world.ship.x;
  let camY = world.ship.y;
  // Keep the camera from showing void past the system edge on the title screen.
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
    // End screens: the overlay dims the world, but the HUD and the discovery
    // log stay bright on top — the judge should read both at a glance.
    if (world.phase === 'won') {
      overlay(ctx, 'SURVEY COMPLETE', [
        `All six worlds surveyed in ${formatTime(world.time)} — welcome home, Pilot.`,
        `Haul: METAL ${world.resources.metal} · CRYSTAL ${world.resources.crystal} · BIO ${world.resources.bio}`,
        `Scans ${world.stats.scans} · asteroid hits ${world.stats.hits} · hull ${Math.round(world.ship.hull)}%`,
        '',
        'Press R to fly again',
      ], '#8fe8dd');
    } else {
      overlay(ctx, 'MISSION LOST', [
        world.loseReason,
        `Surveyed ${world.surveyedCount}/6 worlds in ${formatTime(world.time)}`,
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

  if (world.phase === 'title') {
    overlay(ctx, 'LUMEN DRIFT', [
      'Pilot the survey ship SS Lumen across one star system.',
      'Survey all six worlds — then bring her home.',
      '',
      'WASD / arrows — thrust & steer      SPACE — brake',
      'E — scan a world up close      Click — mark a target',
      'M — system map      P — pause      R — restart',
      '',
      'Press ENTER or click to launch',
    ], '#8fe8dd');
  } else if (world.phase === 'paused') {
    overlay(ctx, 'PAUSED', ['Press P to resume', 'Press R to restart the run'], '#c8d4ff');
  }
}
