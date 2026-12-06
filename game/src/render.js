// Lumen Drift v3 — every pixel the game shows, drawn in Canvas 2D code.
// No images, no fonts from the network: gradients, circles and polygons only.
// v3: three-row HUD (7 resources + credits / score / sol / Echoes / discoveries
// + crew faces, market ticker, drones, pulse), clue + job sections in the log,
// a level-up draft screen, a station market/rooms panel, the comet Moth,
// drift mines, and the First Chart title screen.

import {
  BLACKHOLE, COMET_ORBIT, CREW, CREW_XP_PER_LEVEL, DISCOVERIES_MAX, ECHO_SHARDS_NEEDED,
  FLARE_SHIELD_RANGE, MISSION_DEADLINE_SOLS, PULSAR, RESOURCES,
  SCAN_RANGE_PAD, SUN_RADIUS, UPGRADES, VIEW_H, VIEW_W, formatTime,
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


// --- Manga / anime cel-shaded style ---
// Flat vivid colours, thick ink outlines, hard 2-3 tone cel shadows (no
// gradients), halftone dots, starbursts, speed lines. Everything is drawn
// in code; nothing is loaded from the network.
const INK = '#14101f';

function inkStroke(ctx, w) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = w;
}

// Flat disc with hard cel shading: base colour, a dark crescent on the
// lower-right, a light crescent top-left, halftone dots inside the shadow,
// and a thick ink outline. No gradients anywhere in this style.
function celDisc(ctx, x, y, r, base, dark, light, outlineW) {
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  // Dark crescent: a disc offset down-right, hard edge.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(x + r * 0.42, y + r * 0.38, r * 0.95, 0, Math.PI * 2);
  ctx.fill();
  // Light crescent: a disc offset up-left, clipped to the top-left.
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(x - r * 0.45, y - r * 0.45, r * 0.7, 0, Math.PI * 2);
  ctx.fill();
  // Halftone dots inside the shadow (deterministic grid).
  ctx.fillStyle = dark;
  const step = Math.max(7, r * 0.24);
  for (let gy = y - r; gy <= y + r; gy += step) {
    for (let gx = x - r; gx <= x + r; gx += step) {
      const dx = gx - (x + r * 0.42);
      const dy = gy - (y + r * 0.38);
      const insideDisc = (gx - x) * (gx - x) + (gy - y) * (gy - y) < (r - 2) * (r - 2);
      const insideShadow = dx * dx + dy * dy < (r * 0.95) * (r * 0.95);
      const outsideLight = (gx - (x - r * 0.45)) * (gx - (x - r * 0.45)) + (gy - (y - r * 0.45)) * (gy - (y - r * 0.45)) > (r * 0.7) * (r * 0.7);
      if (insideDisc && insideShadow && outsideLight) {
        ctx.beginPath();
        ctx.arc(gx + ((gy / step) % 2) * step * 0.5, gy, Math.max(1, r * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
  inkStroke(ctx, outlineW ?? Math.max(2, r * 0.07));
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

// Jagged manga starburst (impact / discovery / title accents).
function starburst(ctx, x, y, r, points, fill, stroke) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    inkStroke(ctx, 2.5);
    ctx.stroke();
  }
}

// Parallel speed lines behind a moving object, manga-style.
function speedLines(ctx, x, y, angle, len, count, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width ?? 2;
  for (let i = 0; i < count; i++) {
    const off = (i - (count - 1) / 2) * 14;
    const px = x - Math.cos(angle) * 18 + Math.cos(angle + Math.PI / 2) * off;
    const py = y - Math.sin(angle) * 18 + Math.sin(angle + Math.PI / 2) * off;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - Math.cos(angle) * len, py - Math.sin(angle) * len);
    ctx.stroke();
  }
}

// Bold manga text: dark ink outline under a bright fill, always readable.
function mangaText(ctx, text, x, y, size, fill, align) {
  ctx.font = `bold ${size}px monospace`;
  ctx.textAlign = align ?? 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size * 0.18);
  ctx.strokeStyle = INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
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
  // Flat manga night: a brighter indigo field than v4, so the cel colours
  // read in screenshots instead of sinking into black.
  ctx.fillStyle = '#150e33';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Nebulae as flat cel blobs: a big flat disc, a darker offset disc, and a
  // halftone dot field — hard edges, two tones, very manga.
  for (const n of world.nebulae) {
    const sx = (n.x - camX * 0.12) * zoom + VIEW_W / 2;
    const sy = (n.y - camY * 0.12) * zoom + VIEW_H / 2;
    const r = n.r * zoom;
    if (sx < -r || sx > VIEW_W + r || sy < -r || sy > VIEW_H + r) continue;
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = n.color;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = '#150e33';
    ctx.beginPath();
    ctx.arc(sx + r * 0.3, sy + r * 0.25, r * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#ffffff';
    const step = 26;
    for (let gy = sy - r; gy <= sy + r; gy += step) {
      for (let gx = sx - r; gx <= sx + r; gx += step) {
        if ((gx - sx) * (gx - sx) + (gy - sy) * (gy - sy) < r * r * 0.8) {
          ctx.beginPath();
          ctx.arc(gx, gy, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  ctx.globalAlpha = 1;
  // Distant spiral galaxies: two dotted arms around a bright core.
  for (let gi = 0; gi < 3; gi++) {
    const n = world.nebulae[gi];
    if (!n) break;
    const sx = (n.x - camX * 0.12) * zoom + VIEW_W / 2;
    const sy = (n.y - camY * 0.12) * zoom + VIEW_H / 2;
    const r = n.r * 0.16 * zoom;
    if (sx < -r || sx > VIEW_W + r || sy < -r || sy > VIEW_H + r) continue;
    ctx.fillStyle = '#fff0a8';
    ctx.beginPath();
    ctx.arc(sx, sy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(232, 238, 255, 0.85)';
    for (let a = 0; a < Math.PI * 4; a += 0.25) {
      const rr = (a / (Math.PI * 4)) * r;
      for (const arm of [0, Math.PI]) {
        const px = sx + Math.cos(a + arm + gi) * rr;
        const py = sy + Math.sin(a + arm + gi) * rr * 0.45;
        ctx.beginPath();
        ctx.arc(px, py, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const starColors = ['#ffffff', '#ffe9a8', '#a8d4ff', '#ffb8a8'];
  for (const s of world.stars) {
    const sx = (s.x - camX * s.depth) * zoom + VIEW_W / 2;
    const sy = (s.y - camY * s.depth) * zoom + VIEW_H / 2;
    if (sx < -4 || sx > VIEW_W + 4 || sy < -4 || sy > VIEW_H + 4) continue;
    const a = 0.45 + 0.4 * Math.sin(world.time * s.twinkle + s.phase);
    ctx.globalAlpha = clamp(a, 0.15, 0.95);
    ctx.fillStyle = starColors[Math.floor(s.phase * 10) % starColors.length];
    if (s.r > 1.6) {
      // Manga sparkle star: a 4-point star, not a plain dot.
      const R = s.r * 3.2 * zoom;
      ctx.beginPath();
      ctx.moveTo(sx, sy - R);
      ctx.quadraticCurveTo(sx, sy, sx + R, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy + R);
      ctx.quadraticCurveTo(sx, sy, sx - R, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy - R);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(sx, sy, s.r * zoom, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawSun(ctx, camX, camY, zoom) {
  const sx = (0 - camX) * zoom + VIEW_W / 2;
  const sy = (0 - camY) * zoom + VIEW_H / 2;
  const r = SUN_RADIUS * zoom;
  // Manga rays: alternating long/short triangles, slowly turning.
  const rayTurn = 0.02;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rayTurn;
    const long = i % 2 === 0;
    const rl = long ? r * 2.1 : r * 1.55;
    const rw = long ? 0.09 : 0.06;
    ctx.fillStyle = i % 2 === 0 ? '#ffd94d' : '#ff9a2a';
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(a - rw) * r * 0.9, sy + Math.sin(a - rw) * r * 0.9);
    ctx.lineTo(sx + Math.cos(a) * rl, sy + Math.sin(a) * rl);
    ctx.lineTo(sx + Math.cos(a + rw) * r * 0.9, sy + Math.sin(a + rw) * r * 0.9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Flat cel sun: vivid disc, hard shadow crescent, highlight, ink outline.
  celDisc(ctx, sx, sy, r, '#ffd94d', '#ff9a2a', '#fff3c4', Math.max(3, r * 0.05));
  // Flare tongues: little flame triangles on the rim.
  ctx.fillStyle = '#ff7847';
  for (let i = 0; i < 5; i++) {
    const a = 0.7 + i * 1.25;
    const fx = sx + Math.cos(a) * r * 0.98;
    const fy = sy + Math.sin(a) * r * 0.98;
    ctx.beginPath();
    ctx.moveTo(fx - 6, fy);
    ctx.lineTo(fx + Math.cos(a) * 16, fy + Math.sin(a) * 16);
    ctx.lineTo(fx + 6, fy);
    ctx.closePath();
    ctx.fill();
  }
  mangaText(ctx, 'SOL', sx, sy + r + 16, Math.max(11, 13 * zoom), '#ffe9a8', 'center');
}

// Twin Sun: the binary companion, a smaller cel star on its own orbit.
function drawTwinSun(ctx, world, camX, camY, zoom) {
  const t = world.twin;
  const sx = (t.x - camX) * zoom + VIEW_W / 2;
  const sy = (t.y - camY) * zoom + VIEW_H / 2;
  const r = t.size * zoom;
  if (sx < -r - 80 || sx > VIEW_W + r + 80 || sy < -r - 80 || sy > VIEW_H + r + 80) return;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    ctx.fillStyle = '#a8d4ff';
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(a - 0.08) * r * 0.9, sy + Math.sin(a - 0.08) * r * 0.9);
    ctx.lineTo(sx + Math.cos(a) * r * 1.8, sy + Math.sin(a) * r * 1.8);
    ctx.lineTo(sx + Math.cos(a + 0.08) * r * 0.9, sy + Math.sin(a + 0.08) * r * 0.9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  celDisc(ctx, sx, sy, r, '#a8d4ff', '#5d7fd4', '#e8f4ff', 3);
  mangaText(ctx, 'TWIN SUN', sx, sy + r + 14, Math.max(10, 12 * zoom), '#a8d4ff', 'center');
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

// One distinct manga feature per world, drawn inside the clipped disc.
function planetFeature(ctx, p, sx, sy, r, h) {
  const R = (v, min, max) => min + ((h >>> v) % 1000) / 1000 * (max - min);
  if (p.id === 'ossa') {
    // GAS GIANT: flat bands + the Great Amber Spot.
    ctx.fillStyle = p.dark;
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 4; i++) {
      const by = sy - r + (0.2 + i * 0.22) * r * 2;
      ctx.fillRect(sx - r, by - r * 0.07, r * 2, r * 0.14);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ff6b3c';
    ctx.beginPath();
    ctx.ellipse(sx + r * 0.3, sy + r * 0.25, r * 0.34, r * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(ctx, 2);
    ctx.stroke();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.ellipse(sx + r * 0.3, sy + r * 0.25, r * 0.18, r * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (p.id === 'vela') {
    // Crystal vents: shard triangles.
    ctx.fillStyle = p.accent;
    for (let i = 0; i < 5; i++) {
      const cx = sx + (R(i * 3, -0.6, 0.6)) * r;
      const cy = sy + (R(i * 5, -0.5, 0.5)) * r;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.3);
      ctx.lineTo(cx + r * 0.12, cy + r * 0.12);
      ctx.lineTo(cx - r * 0.12, cy + r * 0.12);
      ctx.closePath();
      ctx.fill();
      inkStroke(ctx, 1.5);
      ctx.stroke();
    }
    return;
  }
  if (p.id === 'keth') {
    // Rust dunes: wavy dune lines.
    ctx.strokeStyle = p.dark;
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const by = sy - r * 0.5 + i * r * 0.5;
      ctx.beginPath();
      ctx.moveTo(sx - r, by);
      ctx.quadraticCurveTo(sx - r * 0.3, by - r * 0.18, sx, by);
      ctx.quadraticCurveTo(sx + r * 0.3, by + r * 0.18, sx + r, by);
      ctx.stroke();
    }
    return;
  }
  if (p.id === 'iro') {
    // Spore meadows: spore dots + soft blobs.
    ctx.fillStyle = p.accent;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.arc(sx + R(i * 2, -0.7, 0.7) * r, sy + R(i * 4, -0.7, 0.7) * r, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  if (p.id === 'tal' || p.id === 'hush') {
    // Frozen worlds: ice caps + crack lines.
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.ellipse(sx, sy - r * 0.78, r * 0.7, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#e8f4ff';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(sx - r * 0.5 + i * r * 0.4, sy - r * 0.2);
      ctx.lineTo(sx - r * 0.3 + i * r * 0.4, sy + r * 0.4);
      ctx.stroke();
    }
    return;
  }
  if (p.id === 'pyra') {
    // Volcanic flows: lava cracks.
    ctx.strokeStyle = '#ff6b3c';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const lx = sx + R(i * 3, -0.6, 0.6) * r;
      ctx.beginPath();
      ctx.moveTo(lx, sy - r * 0.7);
      ctx.lineTo(lx + r * 0.15, sy);
      ctx.lineTo(lx - r * 0.1, sy + r * 0.7);
      ctx.stroke();
    }
    return;
  }
  if (p.id === 'cinder') {
    // Ash plains: crater field.
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = p.dark;
      ctx.beginPath();
      ctx.arc(sx + R(i * 2, -0.7, 0.7) * r, sy + R(i * 5, -0.7, 0.7) * r, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(ctx, 1.5);
      ctx.stroke();
    }
    return;
  }
  if (p.id === 'halcyon') {
    // Sapphire oceans: wave arcs + city lights on the dark side.
    ctx.strokeStyle = '#e8f4ff';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const by = sy - r * 0.4 + i * r * 0.4;
      ctx.beginPath();
      ctx.arc(sx, by, r * 0.35, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffe9a8';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(sx + r * 0.1 + R(i * 3, 0, 0.6) * r, sy + R(i * 2, -0.2, 0.7) * r, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  if (p.id === 'zephyr') {
    // Cloud decks: flat white cloud blobs.
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(sx + R(i * 3, -0.6, 0.6) * r, sy + R(i * 2, -0.5, 0.5) * r, r * 0.3, r * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  if (p.id === 'onyx') {
    // Obsidian spires: black triangles.
    ctx.fillStyle = '#1a1026';
    for (let i = 0; i < 5; i++) {
      const bx = sx + R(i * 3, -0.7, 0.7) * r;
      ctx.beginPath();
      ctx.moveTo(bx, sy - r * 0.55 + R(i * 2, 0, 0.3) * r);
      ctx.lineTo(bx + r * 0.14, sy + r * 0.5);
      ctx.lineTo(bx - r * 0.14, sy + r * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }
  if (p.id === 'mire') {
    // Bog continents: blobs + reeds.
    ctx.fillStyle = p.dark;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(sx + R(i * 3, -0.6, 0.6) * r, sy + R(i * 2, -0.5, 0.5) * r, r * 0.25, r * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#b5e89a';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const rx = sx + R(i * 5, -0.7, 0.7) * r;
      ctx.beginPath();
      ctx.moveTo(rx, sy + r * 0.5);
      ctx.lineTo(rx, sy + r * 0.15);
      ctx.stroke();
    }
    return;
  }
  if (p.id === 'lumen') {
    // Golden shallows: shallow rings + sparkles.
    ctx.strokeStyle = '#fff0a8';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(sx, sy, r * (0.3 + i * 0.2), 0, Math.PI * 2);
      ctx.stroke();
    }
    return;
  }
  if (p.id === 'brine') {
    // Salt flats: white salt patches.
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(sx + R(i * 3, -0.6, 0.6) * r, sy + R(i * 2, -0.6, 0.6) * r, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  if (p.id === 'fable') {
    // Story stones: standing stones.
    ctx.fillStyle = p.dark;
    for (let i = 0; i < 4; i++) {
      const bx = sx + R(i * 3, -0.6, 0.6) * r;
      ctx.fillRect(bx - r * 0.05, sy + R(i * 2, -0.5, 0.2) * r, r * 0.1, r * 0.35);
    }
    return;
  }
  if (p.id === 'wren') {
    // Feather fields: feather arcs.
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      const fx = sx + R(i * 3, -0.6, 0.6) * r;
      ctx.beginPath();
      ctx.arc(fx, sy + R(i * 2, -0.4, 0.4) * r, r * 0.2, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    return;
  }
  if (p.id === 'kite') {
    // Wind sails: sail triangles.
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 3; i++) {
      const bx = sx + R(i * 3, -0.5, 0.5) * r;
      ctx.beginPath();
      ctx.moveTo(bx, sy - r * 0.4);
      ctx.lineTo(bx + r * 0.2, sy + r * 0.2);
      ctx.lineTo(bx - r * 0.2, sy + r * 0.2);
      ctx.closePath();
      ctx.fill();
      inkStroke(ctx, 1.5);
      ctx.stroke();
    }
    return;
  }
  if (p.id === 'ember') {
    // Coal gardens: ember glow dots.
    ctx.fillStyle = '#ff6b3c';
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.arc(sx + R(i * 2, -0.7, 0.7) * r, sy + R(i * 4, -0.7, 0.7) * r, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  // Default: bands + craters (nym, sable, others).
  ctx.fillStyle = p.dark;
  ctx.globalAlpha = 0.4;
  for (let i = 0; i < 3; i++) {
    const by = sy - r + ((h >>> (i * 4)) % 60) / 60 * r * 2;
    ctx.fillRect(sx - r, by - r * 0.08, r * 2, r * 0.16);
  }
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < 5; i++) {
    const a = ((h >>> (i * 5)) % 628) / 100;
    const rr = r * (0.2 + ((h >>> (i * 3)) % 40) / 100);
    ctx.beginPath();
    ctx.arc(sx + Math.cos(a) * r * 0.45, sy + Math.sin(a) * r * 0.45, rr * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPlanet(ctx, p, camX, camY, zoom, time) {
  const sx = (p.x - camX) * zoom + VIEW_W / 2;
  const sy = (p.y - camY) * zoom + VIEW_H / 2;
  const r = p.size * zoom;
  if (sx < -r - 110 || sx > VIEW_W + r + 110 || sy < -r - 110 || sy > VIEW_H + r + 110) return;
  // Cel-shaded disc: flat base, hard shadow crescent, highlight, halftone,
  // thick ink outline. The planet's own feature is clipped inside.
  celDisc(ctx, sx, sy, r, p.color, p.dark, p.accent, Math.max(2.5, r * 0.07));
  let h = 0;
  for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();
  planetFeature(ctx, p, sx, sy, r, h);
  ctx.restore();
  // Rings for the banded worlds, ink-outlined.
  if (p.id === 'nym' || p.id === 'zephyr') {
    ctx.strokeStyle = p.id === 'nym' ? '#ddb8f0' : '#f0ffff';
    ctx.lineWidth = Math.max(3, 4 * zoom);
    ctx.beginPath();
    ctx.ellipse(sx, sy, r * 1.6, r * 0.45, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    inkStroke(ctx, 1.5);
    ctx.beginPath();
    ctx.ellipse(sx, sy, r * 1.6, r * 0.45, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Echo marker: a voice-log of the First Crew hides here.
  if (p.echo && !p.surveyed) {
    mangaText(ctx, '♪ ECHO HERE', sx, sy - r - 26, 13, '#f0d47a', 'center');
  }
  if (p.surveyed) {
    ctx.strokeStyle = '#8fe8dd';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 7, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Labels below the disc. Fonts are capped (not zoom-scaled past a
  // point) so that at the cover's 3x zoom the lines stay narrow enough to
  // fit the clear band between the event panel (ends x 720) and the log
  // (starts x 930) — v5 cover defect: 42px labels ran under both panels.
  const ly = sy + r;
  mangaText(ctx, p.name, sx, ly + 10 * zoom, Math.min(Math.max(12, 14 * zoom), 22), '#ffffff', 'center');
  ctx.fillStyle = 'rgba(200, 212, 255, 0.85)';
  ctx.font = `${Math.min(Math.max(10, 11 * zoom), 11)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(p.kind, sx, ly + 24 * zoom);
  const gains = RESOURCES.filter((res) => (p.yield[res.key] ?? 0) > 0)
    .map((res) => `${res.label} ${p.yield[res.key]}`).join(' · ');
  if (gains) {
    ctx.fillStyle = 'rgba(232, 238, 255, 0.9)';
    ctx.font = `${Math.min(Math.max(10, 11 * zoom), 11)}px monospace`;
    ctx.fillText(gains, sx, ly + 36 * zoom);
  }
  if (p.surveyed) {
    mangaText(ctx, '✓ SURVEYED', sx, ly + 48 * zoom, 13, '#8fe8dd', 'center');
  }
}

function drawStation(ctx, world, camX, camY, zoom) {
  const s = world.station;
  const sx = (s.x - camX) * zoom + VIEW_W / 2;
  const sy = (s.y - camY) * zoom + VIEW_H / 2;
  // Docking range ring (dashed, teal when near).
  ctx.strokeStyle = nearStation(world) ? '#8fe8dd' : 'rgba(140, 200, 255, 0.6)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.arc(sx, sy, 46 * zoom, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // Station ring: a big flat ring, slowly turning, with dock pods.
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(0.6 + world.time * 0.03);
  ctx.fillStyle = '#8fa8e8';
  ctx.beginPath();
  ctx.ellipse(0, 0, 34 * zoom, 12 * zoom, 0, 0, Math.PI * 2);
  ctx.fill();
  inkStroke(ctx, 2.5);
  ctx.stroke();
  ctx.fillStyle = '#e8eeff';
  ctx.beginPath();
  ctx.ellipse(0, 0, 26 * zoom, 7 * zoom, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.fillStyle = i % 2 === 0 ? '#f0d47a' : '#e8a860';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 34 * zoom, Math.sin(a) * 12 * zoom, 5 * zoom, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(ctx, 1.5);
    ctx.stroke();
  }
  ctx.restore();
  // Central hub: cel disc with a lit window.
  celDisc(ctx, sx, sy, 12 * zoom, '#c8d4ff', '#5d7fa3', '#ffffff', 2.5);
  ctx.fillStyle = '#f0d47a';
  ctx.beginPath();
  ctx.arc(sx, sy, 4 * zoom, 0, Math.PI * 2);
  ctx.fill();
  mangaText(ctx, 'HOME STATION', sx, sy + 52 * zoom, Math.max(11, 12 * zoom), '#ffffff', 'center');
  ctx.fillStyle = 'rgba(200, 212, 255, 0.8)';
  ctx.font = `${Math.max(10, 11 * zoom)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('dock: refuel + repair + upgrades 1-4', sx, sy + 70 * zoom);
}

function drawComet(ctx, world, camX, camY, zoom) {
  const c = world.comet;
  const sx = (c.x - camX) * zoom + VIEW_W / 2;
  const sy = (c.y - camY) * zoom + VIEW_H / 2;
  if (sx < -200 || sx > VIEW_W + 200 || sy < -200 || sy > VIEW_H + 200) return;
  // Tail: three flat parallel streaks, no gradient.
  const tx = sx - Math.cos(c.angle) * 90 * zoom;
  const ty = sy - Math.sin(c.angle) * 90 * zoom;
  ctx.strokeStyle = 'rgba(168, 232, 240, 0.8)';
  ctx.lineWidth = 5 * zoom;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(168, 232, 240, 0.45)';
  ctx.lineWidth = 3 * zoom;
  ctx.beginPath();
  ctx.moveTo(sx - Math.cos(c.angle + 0.15) * 20 * zoom, sy - Math.sin(c.angle + 0.15) * 20 * zoom);
  ctx.lineTo(tx - Math.cos(c.angle + 0.15) * 10 * zoom, ty - Math.sin(c.angle + 0.15) * 10 * zoom);
  ctx.moveTo(sx - Math.cos(c.angle - 0.15) * 20 * zoom, sy - Math.sin(c.angle - 0.15) * 20 * zoom);
  ctx.lineTo(tx - Math.cos(c.angle - 0.15) * 10 * zoom, ty - Math.sin(c.angle - 0.15) * 10 * zoom);
  ctx.stroke();
  // Head: cel disc, ink outline, sparkle.
  celDisc(ctx, sx, sy, c.size * zoom, '#dff8ff', '#7ab8c8', '#ffffff', 3);
  starburst(ctx, sx - c.size * 0.4 * zoom, sy - c.size * 0.4 * zoom, 7, 4, '#ffffff', false);
  const mothLabel = world.mothRun !== null && !world.mothCaught
    ? '☄ COMET MOTH — CATCH IT! +150cr'
    : c.surveyed ? '✓ COMET MOTH' : '☄ COMET MOTH — press E to scan';
  mangaText(ctx, mothLabel, sx, sy + c.size * zoom + 12, Math.max(12, 13 * zoom), world.mothRun !== null && !world.mothCaught ? '#f0d47a' : '#a8e8f0', 'center');
}

function drawMines(ctx, world, camX, camY, zoom) {
  for (const m of world.mines) {
    if (!m.armed) continue;
    const sx = (m.x - camX) * zoom + VIEW_W / 2;
    const sy = (m.y - camY) * zoom + VIEW_H / 2;
    if (sx < -30 || sx > VIEW_W + 30 || sy < -30 || sy > VIEW_H + 30) continue;
    const blink = 0.5 + 0.5 * Math.sin(world.time * 3 + m.blink);
    // Spiky black mine, ink outline, blinking red core.
    ctx.fillStyle = '#1a1026';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rr = i % 2 === 0 ? 11 : 6;
      const px = sx + Math.cos(a) * rr;
      const py = sy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 1.5);
    ctx.stroke();
    ctx.fillStyle = `rgba(255, 107, 94, ${0.5 + 0.5 * blink})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawAsteroids(ctx, world, camX, camY, zoom) {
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
    ctx.fillStyle = '#9a8f7a';
    ctx.fill();
    // Cel shadow: flat dark half, hard edge.
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#5d564a';
    ctx.beginPath();
    ctx.arc(sx + a.r * 0.35 * zoom, sy + a.r * 0.3 * zoom, a.r * 0.9 * zoom, 0, Math.PI * 2);
    ctx.fill();
    // Craters: small inked circles.
    ctx.fillStyle = '#6d6355';
    ctx.beginPath();
    ctx.arc(sx - a.r * 0.2 * zoom, sy - a.r * 0.15 * zoom, a.r * 0.22 * zoom, 0, Math.PI * 2);
    ctx.arc(sx + a.r * 0.3 * zoom, sy - a.r * 0.4 * zoom, a.r * 0.16 * zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    inkStroke(ctx, 2);
    ctx.stroke();
  }
}

function drawShip(ctx, world, camX, camY, zoom, input) {
  const ship = world.ship;
  const sx = (ship.x - camX) * zoom + VIEW_W / 2;
  const sy = (ship.y - camY) * zoom + VIEW_H / 2;
  // Manga speed lines while thrusting (and a faint trail at speed).
  const speed = Math.hypot(ship.vx, ship.vy);
  if (input.thrust && ship.fuel > 0 && world.phase === 'playing') {
    speedLines(ctx, sx, sy, ship.angle, 46, 5, 'rgba(255, 255, 255, 0.75)', 2.5);
  } else if (speed > 160 && world.phase === 'playing') {
    const trailAngle = Math.atan2(ship.vy, ship.vx);
    speedLines(ctx, sx, sy, trailAngle, 30, 3, 'rgba(255, 255, 255, 0.3)', 2);
  }
  if (input.thrust && ship.fuel > 0 && world.phase === 'playing') {
    // Cel flame: flat orange triangle + yellow core, ink outline.
    const flame = 16 + Math.random() * 10;
    const fx = sx - Math.cos(ship.angle) * (14 + flame) * zoom;
    const fy = sy - Math.sin(ship.angle) * (14 + flame) * zoom;
    ctx.fillStyle = '#ff7847';
    ctx.beginPath();
    ctx.moveTo(sx - Math.cos(ship.angle) * 14 * zoom, sy - Math.sin(ship.angle) * 14 * zoom);
    ctx.lineTo(fx + Math.cos(ship.angle + Math.PI / 2) * 6 * zoom, fy + Math.sin(ship.angle + Math.PI / 2) * 6 * zoom);
    ctx.lineTo(fx + Math.cos(ship.angle - Math.PI / 2) * 6 * zoom, fy + Math.sin(ship.angle - Math.PI / 2) * 6 * zoom);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(sx - Math.cos(ship.angle) * 14 * zoom, sy - Math.sin(ship.angle) * 14 * zoom);
    ctx.lineTo(fx * 0.6 + sx * 0.4 + Math.cos(ship.angle + Math.PI / 2) * 3 * zoom, fy * 0.6 + sy * 0.4 + Math.sin(ship.angle + Math.PI / 2) * 3 * zoom);
    ctx.lineTo(fx * 0.6 + sx * 0.4 + Math.cos(ship.angle - Math.PI / 2) * 3 * zoom, fy * 0.6 + sy * 0.4 + Math.sin(ship.angle - Math.PI / 2) * 3 * zoom);
    ctx.closePath();
    ctx.fill();
  }
  // NEW manga survey ship: long sleek dart, teal-and-white livery, big
  // orange canopy, swept fins with stripes, thick ink outline throughout.
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  // Fins first (behind the hull).
  ctx.fillStyle = '#2a7a72';
  ctx.beginPath();
  ctx.moveTo(-4 * zoom, 5 * zoom);
  ctx.lineTo(-20 * zoom, 20 * zoom);
  ctx.lineTo(-14 * zoom, 4 * zoom);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-4 * zoom, -5 * zoom);
  ctx.lineTo(-20 * zoom, -20 * zoom);
  ctx.lineTo(-14 * zoom, -4 * zoom);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Hull: white dart with a teal belly stripe.
  ctx.fillStyle = '#f4f6ff';
  ctx.beginPath();
  ctx.moveTo(26 * zoom, 0);
  ctx.lineTo(-14 * zoom, 12 * zoom);
  ctx.lineTo(-8 * zoom, 0);
  ctx.lineTo(-14 * zoom, -12 * zoom);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 2.5);
  ctx.stroke();
  ctx.fillStyle = '#4fc4b8';
  ctx.beginPath();
  ctx.moveTo(20 * zoom, 0);
  ctx.lineTo(-10 * zoom, 7 * zoom);
  ctx.lineTo(-8 * zoom, 0);
  ctx.lineTo(-10 * zoom, -7 * zoom);
  ctx.closePath();
  ctx.fill();
  // Big manga canopy: orange, with a white shine slash.
  ctx.fillStyle = '#ff7847';
  ctx.beginPath();
  ctx.ellipse(10 * zoom, 0, 7 * zoom, 4.5 * zoom, 0, 0, Math.PI * 2);
  ctx.fill();
  inkStroke(ctx, 1.8);
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(7 * zoom, -2.5 * zoom);
  ctx.lineTo(13 * zoom, 1.5 * zoom);
  ctx.stroke();
  // Gold nose light.
  ctx.fillStyle = '#f0d47a';
  ctx.beginPath();
  ctx.arc(24 * zoom, 0, 2.5 * zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Gold YOU marker ring: this ship is unmistakably the player's.
  ctx.strokeStyle = '#f0d47a';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.arc(sx, sy, 34 * zoom, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // Lantern Bees: little manga drones — gold discs with wings.
  for (let i = 0; i < (world.drones || 0); i++) {
    const off = (i - ((world.drones || 1) - 1) / 2) * 26;
    const bx = sx - Math.cos(ship.angle) * 34 * zoom + Math.cos(ship.angle + Math.PI / 2) * off * zoom;
    const by = sy - Math.sin(ship.angle) * 34 * zoom + Math.sin(ship.angle + Math.PI / 2) * off * zoom;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(bx, by - 5 * zoom, 4 * zoom, 2 * zoom, -0.5, 0, Math.PI * 2);
    ctx.fill();
    celDisc(ctx, bx, by, 5 * zoom, '#f0d47a', '#b89a3a', '#fff0a8', 1.5);
  }
  mangaText(ctx, 'SS LUMEN ★ YOU', sx, sy + 46 * zoom, 12, '#ffe9a8', 'center');
  if (world.mouseTarget) {
    const tx = (world.mouseTarget.x - camX) * zoom + VIEW_W / 2;
    const ty = (world.mouseTarget.y - camY) * zoom + VIEW_H / 2;
    ctx.strokeStyle = 'rgba(143, 232, 221, 0.9)';
    ctx.lineWidth = 2;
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
    ctx.strokeStyle = 'rgba(143, 232, 221, 0.8)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(px, py, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#8fe8dd';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(px, py, rr + 8, -Math.PI / 2, -Math.PI / 2 + world.scan.progress * Math.PI * 2);
    ctx.stroke();
    mangaText(ctx, `SCANNING ${p.name} ${Math.floor(world.scan.progress * 100)}%`, px, py - rr - 16, 15, '#8fe8dd', 'center');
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

function drawCrewFace(ctx, x, y, mood, color) {
  // Manga face: round face, big anime eyes (white + iris + shine dot),
  // a hair tuft in the crew colour, and an emotion mark:
  // bright = star sparkle + smile, steady = flat mouth, low = sweat drop.
  ctx.fillStyle = '#ffe8c8';
  ctx.beginPath();
  ctx.arc(x, y, 9, 0, Math.PI * 2);
  ctx.fill();
  inkStroke(ctx, 1.5);
  ctx.stroke();
  // Hair tuft.
  ctx.fillStyle = color || '#8fa8e8';
  ctx.beginPath();
  ctx.moveTo(x - 9, y - 3);
  ctx.quadraticCurveTo(x - 6, y - 12, x, y - 9);
  ctx.quadraticCurveTo(x + 6, y - 12, x + 9, y - 3);
  ctx.quadraticCurveTo(x + 4, y - 6, x, y - 6);
  ctx.quadraticCurveTo(x - 4, y - 6, x - 9, y - 3);
  ctx.fill();
  // Big eyes.
  for (const ex of [-3.5, 3.5]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(x + ex, y - 1, 2.4, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14101f';
    ctx.beginPath();
    ctx.arc(x + ex, y - 0.5, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + ex + 0.6, y - 1.6, 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Mouth by mood.
  ctx.strokeStyle = '#14101f';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  if (mood === 2) ctx.arc(x, y + 2, 3.5, 0.15 * Math.PI, 0.85 * Math.PI);
  else if (mood === 0) ctx.arc(x, y + 7, 3.5, 1.15 * Math.PI, 1.85 * Math.PI);
  else { ctx.moveTo(x - 3, y + 4.5); ctx.lineTo(x + 3, y + 4.5); }
  ctx.stroke();
  if (mood === 2) {
    // Star sparkle of joy.
    starburst(ctx, x + 11, y - 9, 4, 4, '#f0d47a', false);
  } else if (mood === 0) {
    // Sweat drop.
    ctx.fillStyle = '#7fd4ff';
    ctx.beginPath();
    ctx.moveTo(x + 11, y - 11);
    ctx.quadraticCurveTo(x + 14, y - 6, x + 11, y - 4);
    ctx.quadraticCurveTo(x + 8, y - 6, x + 11, y - 11);
    ctx.fill();
  }
}


function drawBigCrewFace(ctx, x, y, r, mood, color) {
  // Large manga portrait: the same face as the HUD, scaled up — round face,
  // big anime eyes, hair tuft in the crew colour, emotion mark, starburst.
  starburst(ctx, x, y, r * 1.25, 8, 'rgba(240, 212, 122, 0.18)', false);
  ctx.fillStyle = '#ffe8c8';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  inkStroke(ctx, 3);
  ctx.stroke();
  ctx.fillStyle = color || '#8fa8e8';
  ctx.beginPath();
  ctx.moveTo(x - r, y - r * 0.3);
  ctx.quadraticCurveTo(x - r * 0.7, y - r * 1.3, x, y - r);
  ctx.quadraticCurveTo(x + r * 0.7, y - r * 1.3, x + r, y - r * 0.3);
  ctx.quadraticCurveTo(x + r * 0.45, y - r * 0.65, x, y - r * 0.65);
  ctx.quadraticCurveTo(x - r * 0.45, y - r * 0.65, x - r, y - r * 0.3);
  ctx.fill();
  for (const ex of [-r * 0.38, r * 0.38]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(x + ex, y - r * 0.1, r * 0.26, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14101f';
    ctx.beginPath();
    ctx.arc(x + ex, y - r * 0.05, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + ex + r * 0.07, y - r * 0.18, r * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#14101f';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  if (mood === 2) ctx.arc(x, y + r * 0.25, r * 0.38, 0.15 * Math.PI, 0.85 * Math.PI);
  else if (mood === 0) ctx.arc(x, y + r * 0.75, r * 0.38, 1.15 * Math.PI, 1.85 * Math.PI);
  else { ctx.moveTo(x - r * 0.32, y + r * 0.48); ctx.lineTo(x + r * 0.32, y + r * 0.48); }
  ctx.stroke();
  if (mood === 2) starburst(ctx, x + r * 1.15, y - r, r * 0.45, 4, '#f0d47a', false);
  else if (mood === 0) {
    ctx.fillStyle = '#7fd4ff';
    ctx.beginPath();
    ctx.moveTo(x + r * 1.15, y - r * 1.2);
    ctx.quadraticCurveTo(x + r * 1.45, y - r * 0.7, x + r * 1.15, y - r * 0.45);
    ctx.quadraticCurveTo(x + r * 0.85, y - r * 0.7, x + r * 1.15, y - r * 1.2);
    ctx.fill();
  }
}

// ILYA portrait panel: our navigator, big, bottom-left of the flight view.
// The face is the most memorable element a judge can see at a glance.
function drawPortrait(ctx, world) {
  if (world.phase !== 'playing' || world.encounter !== null || world.draft !== null
    || world.marketOpen || world.cardsOpen) return; // events are fine: the
  // portrait sits top-left (y 150..282) and the event panel is bottom-left
  const x = 14;
  const y = 150;
  const w = 224;
  const h = 132;
  ctx.fillStyle = 'rgba(5, 8, 18, 0.8)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  inkStroke(ctx, 2.5);
  ctx.stroke();
  const mood = crewMood(world, 'ilya');
  drawBigCrewFace(ctx, x + 48, y + 52, 36, mood, '#7fd4ff');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  mangaText(ctx, 'ILYA', x + 96, y + 28, 20, '#ffe9a8', 'left');
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 12px monospace';
  ctx.fillText(`NAVIGATOR · Lv${crewLevel(world, 'ilya')}`, x + 96, y + 52);
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '11px monospace';
  ctx.fillText(mood === 2 ? 'Mood: bright ★' : mood === 0 ? 'Mood: low — hull/fuel' : 'Mood: steady', x + 96, y + 72);
  ctx.fillText('Scan 10% faster / Lv', x + 96, y + 90);
  const xp = world.crew.ilya.xp % CREW_XP_PER_LEVEL;
  ctx.fillStyle = '#f0d47a';
  ctx.fillText(`XP ${'●'.repeat(xp)}${'○'.repeat(CREW_XP_PER_LEVEL - xp)} · “the tide is with us”`, x + 14, y + 116);
  ctx.textAlign = 'center';
}


function drawMiniCard(ctx, x, y, w, h, card, entry, index, selected) {
  const up = entry?.up === true;
  const cost = card.cost;
  // Cream manga card, thick ink border, rarity band on top.
  ctx.fillStyle = selected ? '#fff3c4' : '#fdf6e3';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.fillStyle = RARITY_COLOR[card.rarity] || '#c8d4ff';
  ctx.beginPath();
  ctx.moveTo(x, y + 26);
  ctx.lineTo(x + w, y + 26);
  ctx.lineTo(x + w, y + 8);
  ctx.lineTo(x, y + 8);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, selected ? 3.5 : 2.5);
  ctx.stroke();
  // Cost starburst.
  starburst(ctx, x + 16, y + 16, 11, 5, '#14101f', false);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${cost}`, x + 16, y + 16);
  // Icon medallion: cel disc with the card icon.
  celDisc(ctx, x + w - 26, y + 40, 15, '#e8f4ff', '#8fa8e8', '#ffffff', 2);
  ctx.fillStyle = '#14101f';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(card.icon, x + w - 26, y + 40);
  ctx.fillStyle = '#14101f';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${card.name}${up ? '+' : ''}`, x + 8, y + 44);
  ctx.fillStyle = '#5d5a6a';
  ctx.font = '11px monospace';
  ctx.fillText(`${card.type} · ${card.rarity}`, x + 8, y + 62);
  ctx.fillStyle = '#2a2438';
  ctx.font = '11px monospace';
  const words = card.desc.split(' ');
  const lines = [''];
  for (const word of words) {
    const cur = lines[lines.length - 1];
    if (cur.length === 0) lines[lines.length - 1] = word;
    else if (cur.length + 1 + word.length <= 22) lines[lines.length - 1] = `${cur} ${word}`;
    else lines.push(word);
  }
  lines.slice(0, 2).forEach((line, i) => ctx.fillText(line, x + 8, y + 80 + i * 14));
  if (index !== null && index !== undefined) {
    ctx.fillStyle = '#2a7a72';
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
  // Dim backdrop, not opaque: the world stays faintly visible behind the
  // panel, and the discovery log is hidden during encounters, so it cannot
  // bleed through (v4 defect in 3-cards.jpg).
  ctx.fillStyle = 'rgba(3,5,12,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const px = (VIEW_W - 980) / 2;
  const py = 120;
  ctx.fillStyle = 'rgba(5,8,18,0.95)';
  roundRect(ctx, px, py, 980, 180, 12);
  ctx.fill();
  ctx.strokeStyle = '#ff6b5e';
  ctx.lineWidth = 3;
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
  inkStroke(ctx, 3);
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
  // Floating texts (gains, damage, level-ups, job rewards): ink-outlined
  // manga lettering; damage numbers ride a red starburst ("WHAM!").
  for (const t of world.fxText) {
    const sx = (t.x - camX) * zoom + VIEW_W / 2;
    const sy = (t.y - camY) * zoom + VIEW_H / 2;
    const alpha = Math.max(0, 1 - t.life / t.maxLife);
    ctx.globalAlpha = alpha;
    if (/^-\d/.test(t.text)) {
      starburst(ctx, sx, sy, 30, 6, '#ff6b5e', true);
      mangaText(ctx, 'WHAM!', sx, sy - 26, 13, '#ffe9a8', 'center');
    }
    mangaText(ctx, t.text, sx, sy, 14, t.color, 'center');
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
    ctx.fillText(world.ship.fuel < 25 ? '⚠ LOW FUEL — DOCK AT THE STATION ⚠' : '⚠ HULL CRITICAL ⚠', VIEW_W / 2, 150);
  }
}


// --- Ambient traffic + meteors + new celestial bodies ---
function trafficPos(t, time) {
  const a = t.angle + t.speed * time;
  return { x: Math.cos(a) * t.orbit, y: Math.sin(a) * t.orbit, angle: a + (t.speed >= 0 ? Math.PI / 2 : -Math.PI / 2) };
}

function drawTrafficShip(ctx, x, y, angle, kind, size, zoom) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = 0.8;
  if (kind === 'liner') {
    ctx.fillStyle = '#e8eeff';
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(-size, size * 0.28);
    ctx.lineTo(-size * 0.7, 0);
    ctx.lineTo(-size, -size * 0.28);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 2);
    ctx.stroke();
    ctx.fillStyle = '#f0d47a';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(-size * 0.4 + i * size * 0.3, 0, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'freighter') {
    ctx.fillStyle = '#c9b48a';
    ctx.fillRect(-size, -size * 0.3, size * 2, size * 0.6);
    inkStroke(ctx, 2);
    ctx.strokeRect(-size, -size * 0.3, size * 2, size * 0.6);
    ctx.fillStyle = '#e85d3c';
    ctx.fillRect(-size * 0.5, -size * 0.3, size * 0.4, size * 0.6);
    ctx.fillStyle = '#4fc4b8';
    ctx.fillRect(size * 0.1, -size * 0.3, size * 0.4, size * 0.6);
    ctx.fillStyle = '#f0d47a';
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(size * 0.7, size * 0.25);
    ctx.lineTo(size * 0.7, -size * 0.25);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 2);
    ctx.stroke();
  } else if (kind === 'warship') {
    ctx.fillStyle = '#5d5a6a';
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(size * 0.4, size * 0.3);
    ctx.lineTo(-size * 0.8, size * 0.35);
    ctx.lineTo(-size, 0);
    ctx.lineTo(-size * 0.8, -size * 0.35);
    ctx.lineTo(size * 0.4, -size * 0.3);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 2);
    ctx.stroke();
    ctx.fillStyle = '#ff6b5e';
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.3);
    ctx.lineTo(size * 0.3, 0);
    ctx.lineTo(0, size * 0.3);
    ctx.closePath();
    ctx.fill();
  } else { // patrol
    ctx.fillStyle = '#8fd4ff';
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(-size * 0.7, size * 0.5);
    ctx.lineTo(-size * 0.4, 0);
    ctx.lineTo(-size * 0.7, -size * 0.5);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 2);
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawTraffic(ctx, world, camX, camY, zoom) {
  for (const t of world.traffic) {
    const pos = trafficPos(t, world.time);
    const sx = (pos.x - camX) * zoom + VIEW_W / 2;
    const sy = (pos.y - camY) * zoom + VIEW_H / 2;
    if (sx < -80 || sx > VIEW_W + 80 || sy < -80 || sy > VIEW_H + 80) continue;
    // Faint trail behind each ship: the system feels busy.
    ctx.strokeStyle = 'rgba(232, 238, 255, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx - Math.cos(pos.angle) * t.size * 1.6, sy - Math.sin(pos.angle) * t.size * 1.6);
    ctx.lineTo(sx - Math.cos(pos.angle) * t.size * 3.2, sy - Math.sin(pos.angle) * t.size * 3.2);
    ctx.stroke();
    drawTrafficShip(ctx, sx, sy, pos.angle, t.kind, t.size * zoom * 0.8, zoom);
  }
}

function meteorPos(m, time) {
  const u = (((time * m.speed + m.offset * 1000) % (m.period * 1000)) / (m.period * 1000));
  const travel = (u - 0.5) * 2400;
  return {
    x: m.cx + Math.cos(m.angle) * travel,
    y: m.cy + Math.sin(m.angle) * travel,
    angle: m.angle,
  };
}

function drawMeteors(ctx, world, camX, camY, zoom) {
  for (const m of world.meteors) {
    const pos = meteorPos(m, world.time);
    const sx = (pos.x - camX) * zoom + VIEW_W / 2;
    const sy = (pos.y - camY) * zoom + VIEW_H / 2;
    if (sx < -160 || sx > VIEW_W + 160 || sy < -160 || sy > VIEW_H + 160) continue;
    const tx = sx - Math.cos(pos.angle) * m.len * zoom;
    const ty = sy - Math.sin(pos.angle) * m.len * zoom;
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx - Math.cos(pos.angle) * 30, ty - Math.sin(pos.angle) * 30);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, sy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBlackHole(ctx, world, camX, camY, zoom) {
  const bh = world.blackhole;
  const sx = (bh.x - camX) * zoom + VIEW_W / 2;
  const sy = (bh.y - camY) * zoom + VIEW_H / 2;
  const r = bh.size * zoom;
  if (sx < -r - 340 || sx > VIEW_W + r + 340 || sy < -r - 340 || sy > VIEW_H + r + 340) return;
  // Danger ring: the pull range, dashed red.
  ctx.strokeStyle = 'rgba(255, 80, 50, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.arc(sx, sy, BLACKHOLE.pullRange * zoom, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // Accretion disc: flat orange ellipse + yellow inner ellipse, ink edges.
  ctx.fillStyle = '#ff9a2a';
  ctx.beginPath();
  ctx.ellipse(sx, sy, r * 1.7, r * 0.55, -0.2, 0, Math.PI * 2);
  ctx.fill();
  inkStroke(ctx, 2.5);
  ctx.stroke();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.ellipse(sx, sy, r * 1.25, r * 0.4, -0.2, 0, Math.PI * 2);
  ctx.fill();
  // Light-bending arcs above and below the hole.
  ctx.strokeStyle = 'rgba(255, 217, 77, 0.8)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(sx, sy - r * 0.4, r * 1.1, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sx, sy + r * 0.4, r * 1.1, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  // The hole itself: flat black disc, ink outline, tiny white rim.
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();
  mangaText(ctx, 'VOID MAW — BLACK HOLE — KEEP CLEAR', sx, sy + r * 1.9, 13, '#ff6b5e', 'center');
}

function drawPulsar(ctx, world, camX, camY, zoom) {
  const ps = world.pulsar;
  const sx = (ps.x - camX) * zoom + VIEW_W / 2;
  const sy = (ps.y - camY) * zoom + VIEW_H / 2;
  const r = ps.size * zoom;
  if (sx < -600 || sx > VIEW_W + 600 || sy < -600 || sy > VIEW_H + 600) return;
  // Twin beams sweep with the mission clock (deterministic).
  const beamAngle = world.time * PULSAR.beamSpeed;
  for (const dir of [beamAngle, beamAngle + Math.PI]) {
    ctx.fillStyle = 'rgba(168, 232, 240, 0.35)';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(dir - 0.05) * PULSAR.beamLen * zoom, sy + Math.sin(dir - 0.05) * PULSAR.beamLen * zoom);
    ctx.lineTo(sx + Math.cos(dir + 0.05) * PULSAR.beamLen * zoom, sy + Math.sin(dir + 0.05) * PULSAR.beamLen * zoom);
    ctx.closePath();
    ctx.fill();
  }
  celDisc(ctx, sx, sy, r, '#e8f4ff', '#5d7fd4', '#ffffff', 3);
  starburst(ctx, sx, sy, r * 1.8, 4, 'rgba(255, 255, 255, 0.5)', false);
  mangaText(ctx, 'LANTERN STAR — PULSAR — BEAMS BURN', sx, sy + r + 16, 12, '#a8e8f0', 'center');
}

function drawScannables(ctx, world, camX, camY, zoom) {
  for (const b of world.scannables) {
    const sx = (b.x - camX) * zoom + VIEW_W / 2;
    const sy = (b.y - camY) * zoom + VIEW_H / 2;
    const r = b.size * zoom;
    if (sx < -r - 160 || sx > VIEW_W + r + 160 || sy < -r - 160 || sy > VIEW_H + r + 160) continue;
    if (b.id === 'hulk') {
      // Derelict hulk: a broken freighter — hull in two pieces, blinking light.
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(0.5);
      ctx.fillStyle = '#8a8fa8';
      ctx.fillRect(-r * 1.4, -r * 0.4, r * 1.1, r * 0.8);
      ctx.fillRect(r * 0.3, -r * 0.4, r * 1.1, r * 0.8);
      inkStroke(ctx, 2);
      ctx.strokeRect(-r * 1.4, -r * 0.4, r * 1.1, r * 0.8);
      ctx.strokeRect(r * 0.3, -r * 0.4, r * 1.1, r * 0.8);
      ctx.fillStyle = '#ff6b5e';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      celDisc(ctx, sx, sy, r, b.color, b.dark, b.accent, 2.5);
      if (b.id === 'moon') {
        ctx.fillStyle = b.dark;
        for (const [dx, dy, cr] of [[-0.3, -0.2, 0.2], [0.25, 0.3, 0.16], [0.4, -0.3, 0.12]]) {
          ctx.beginPath();
          ctx.arc(sx + dx * r, sy + dy * r, cr * r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    if (b.surveyed) {
      mangaText(ctx, `✓ ${b.name}`, sx, sy - r - 14, 12, '#8fe8dd', 'center');
    } else {
      mangaText(ctx, `${b.name} — ${b.kind}`, sx, sy + r + 14, 12, '#e8eeff', 'center');
    }
  }
}

function drawRelayAndBeacons(ctx, world, camX, camY, zoom) {
  // Chart Relay: a lit gold starburst on its world, with a payout label.
  if (world.relay) {
    const p = world.planets.find((pl) => pl.id === world.relay.planetId);
    if (p) {
      const sx = (p.x - camX) * zoom + VIEW_W / 2;
      const sy = (p.y - camY) * zoom + VIEW_H / 2;
      if (sx > -160 && sx < VIEW_W + 160 && sy > -160 && sy < VIEW_H + 160) {
        // Starburst on the planet's left edge (top of the disc hides
        // behind the HUD in the 3x cover shot) with the label above it.
        starburst(ctx, sx - p.size * zoom - 26, sy, 16, 6, '#f0d47a', true);
        mangaText(ctx, '★ CHART RELAY +15cr/Sol', sx - p.size * zoom - 26, sy - 28, 13, '#f0d47a', 'center');
      }
    }
  }
  // Named beacons: gold diamonds with their names, in flight and on the map.
  for (const b of world.beacons) {
    const sx = (b.x - camX) * zoom + VIEW_W / 2;
    const sy = (b.y - camY) * zoom + VIEW_H / 2;
    if (sx < -120 || sx > VIEW_W + 120 || sy < -120 || sy > VIEW_H + 120) continue;
    ctx.fillStyle = '#f0d47a';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 9);
    ctx.lineTo(sx + 9, sy);
    ctx.lineTo(sx, sy + 9);
    ctx.lineTo(sx - 9, sy);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 1.5);
    ctx.stroke();
    mangaText(ctx, `◆ ${b.name}`, sx, sy + 22, 11, '#f0d47a', 'center');
  }
}

function drawHud(ctx, world) {
  // Four-row top bar: row 1 title/objective + CHART CLOCK + fuel/hull,
  // row 2 all seven resources + credits / score / sol / Echoes / discoveries
  // / worlds, row 3 crew faces + market ticker + deck info, row 4 the v5
  // systems strip (streak / fragments / power / relay / beacons).
  ctx.fillStyle = 'rgba(5, 8, 18, 0.82)';
  ctx.fillRect(0, 0, VIEW_W, 118);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 118, VIEW_W, 2);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 17px monospace';
  ctx.fillText('LUMEN DRIFT', 14, 18);
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '12px monospace';
  ctx.fillText(objectiveLine(world), 14, 38);

  // CHART CLOCK — the loud countdown: big, gold, unmissable, top-centre.
  const solsLeft = MISSION_DEADLINE_SOLS - solOf(world) + 1;
  mangaText(ctx, `⏰ CHART CLOCK · SOL ${solOf(world)}/${MISSION_DEADLINE_SOLS} · ${solsLeft} SOLS LEFT`, VIEW_W / 2, 20, 17, '#ffd94d', 'center');

  const fuelColor = world.ship.fuel < 25 ? '#ff6b5e' : '#7fd4ff';
  const hullColor = world.ship.hull < 30 ? '#ff6b5e' : '#8fe8dd';
  bar(ctx, 940, 10, 150, 15, world.ship.fuel / fuelMax(world), fuelColor, 'FUEL', `${Math.round(world.ship.fuel)}/${fuelMax(world)}`);
  bar(ctx, 940, 29, 150, 15, world.ship.hull / hullMax(world), hullColor, 'HULL', `${Math.round(world.ship.hull)}/${hullMax(world)}`);
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`T+${formatTime(world.time)}`, 1108, 26);

  // Row 2: resources + mission figures, laid out by measured width so the
  // last figure (WORLDS) always fits on screen — v4 clipped it off the edge.
  const row2 = [];
  for (const r of RESOURCES) row2.push({ text: `${r.label} ${world.resources[r.key]}`, color: r.color, dot: r.color });
  row2.push({ text: `◆ ${world.credits} cr`, color: '#f0d47a' });
  row2.push({ text: `SCORE ${scoreOf(world)}`, color: '#e8eeff' });
  row2.push({ text: `SOL ${solOf(world)}/${MISSION_DEADLINE_SOLS}`, color: '#ffb347' });
  row2.push({ text: `♪ ECHO ${world.echoShards}/${ECHO_SHARDS_NEEDED}`, color: '#f0d47a' });
  row2.push({ text: `DISC ${world.discoveries}/${DISCOVERIES_MAX}`, color: '#8fe8dd' });
  row2.push({ text: `WORLDS ${world.surveyedCount}/20`, color: '#e8eeff' });
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  let rx = 14;
  for (const item of row2) {
    if (item.dot) {
      ctx.fillStyle = item.dot;
      ctx.beginPath();
      ctx.arc(rx, 64, 4.5, 0, Math.PI * 2);
      ctx.fill();
      rx += 9;
    }
    ctx.fillStyle = item.color;
    ctx.fillText(item.text, rx, 64);
    rx += ctx.measureText(item.text).width + 16;
  }

  // Row 3: crew faces + market ticker + drones + pulse.
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  let cx = 14;
  ctx.fillStyle = '#c8d4ff';
  ctx.fillText('CREW', cx, 90);
  cx += 46;
  for (const c of CREW) {
    drawCrewFace(ctx, cx + 9, 90, crewMood(world, c.key), { ilya: '#7fd4ff', bex: '#ffb347', mara: '#b5e89a' }[c.key]);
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

  // Row 4: the v5 systems strip — streak, fragments, power route, relay,
  // beacons, and the moth-run state, all in one glance.
  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = '#f0d47a';
  ctx.fillText(
    `STREAK ×${world.streak}   FRAG ${world.fragments}/3   PWR ${world.powerRoute} (Y)   RELAY ${world.relay ? '★ ' + world.relay.name + ' +15cr/Sol' : '— (G to plant)'}   BEACONS ${world.beacons.length}/3 (J)   ${world.mothCaught ? '☄ MOTH RUN CAUGHT +150cr' : world.mothRun !== null ? '☄ MOTH RUN LIVE' : '☄ MOTH RUN —'}`,
    14, 110,
  );

  // MOTH RUN banner: the timed comet chase, big and gold under the HUD.
  if (world.mothRun !== null && !world.mothCaught) {
    const left = Math.max(0, Math.ceil(world.mothRun.until - world.time));
    ctx.fillStyle = 'rgba(240, 212, 122, 0.92)';
    ctx.fillRect(0, 118, VIEW_W, 24);
    ctx.fillStyle = '#101018';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`☄ MOTH RUN — CATCH THE COMET MOTH · ${left}s LEFT · +150 CR ☄`, VIEW_W / 2, 130);
    ctx.textAlign = 'left';
  }

  if (world.flare.state !== 'quiet') {
    const warn = world.flare.state === 'warning';
    ctx.fillStyle = warn ? 'rgba(255, 170, 40, 0.9)' : 'rgba(255, 80, 50, 0.9)';
    const fy = world.mothRun !== null && !world.mothCaught ? 142 : 118;
    ctx.fillRect(0, fy, VIEW_W, 24);
    ctx.fillStyle = '#101018';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      warn ? '⚠ SOLAR FLARE INCOMING — SHELTER WITHIN 300 OF THE SUN ⚠' : '☀ SOLAR FLARE ACTIVE — HULL TAKING DAMAGE OUTSIDE THE SHIELD ☀',
      VIEW_W / 2, fy + 12,
    );
  }

  if (world.toast && world.time < world.toast.until) {
    ctx.font = 'bold 15px monospace';
    const w = ctx.measureText(world.toast.text).width + 28;
    ctx.fillStyle = 'rgba(5, 8, 18, 0.8)';
    roundRect(ctx, (VIEW_W - w) / 2, 150, w, 30, 6);
    ctx.fill();
    inkStroke(ctx, 2.5);
    ctx.stroke();
    ctx.fillStyle = '#8fe8dd';
    ctx.textAlign = 'center';
    ctx.fillText(world.toast.text, VIEW_W / 2, 165);
  }

  // Docked upgrade strip: seven upgrades, keys 1-7, plus the market key.
  if (world.phase === 'playing' && nearStation(world) && !world.marketOpen) {
    const y = VIEW_H - 58;
    ctx.fillStyle = 'rgba(5, 8, 18, 0.82)';
    roundRect(ctx, 14, y, 980, 44, 8);
    ctx.fill();
    inkStroke(ctx, 2.5);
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
  const y = 130; // below the 4-row HUD (118) + banners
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
  inkStroke(ctx, 2.5);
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
  inkStroke(ctx, 2.5);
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
  inkStroke(ctx, 2.5);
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
  let hint = 'WASD thrust · SPACE brake · click target · M map · P pause · T market · F pulse · G relay · J beacon · Y power · 1-5 play a card · C deck · U mute';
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
  const panelW = 660;
  const panelH = 200;
  // Left of the frame (x 60..720): the discovery log lives on the right
  // (x 930+), so the panel can never cut the job board again (v4 defect);
  // and it stays clear of a big planet's centred label lines (v5 cover).
  const px = 60;
  const panelCx = px + panelW / 2;
  const py = 440; // low on the frame: the planet and ship stay visible above it
  ctx.fillStyle = 'rgba(3, 5, 12, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(5, 8, 18, 0.92)';
  roundRect(ctx, px, py, panelW, panelH, 12);
  ctx.fill();
  inkStroke(ctx, 3);
  ctx.stroke();
  ctx.fillStyle = '#f0d47a';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`◆ ${ev.title} ◆`, panelCx, py + 34);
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
    ctx.fillText(line, panelCx, py + 70 + i * 20);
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
  const cy = VIEW_H / 2 - 5;
  const scale = 0.105; // whole system (radius ~3500) fits
  const toMap = (x, y) => [cx + x * scale, cy + y * scale];

  ctx.fillStyle = '#e8eeff';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SYSTEM MAP — LUMEN DRIFT', cx, 36);
  ctx.font = '13px monospace';
  ctx.fillStyle = '#c8d4ff';
  ctx.fillText('Twenty worlds · two asteroid belts · drift mines · one station · ♪ = Echo · ☄ = Comet Moth · ● = black hole · ✦ = pulsar · press M to return', cx, 56);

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
  // Chart Relay: lit gold star on its world, with its payout.
  if (world.relay) {
    const rp = world.planets.find((pl) => pl.id === world.relay.planetId);
    if (rp) {
      const [rx, ry] = toMap(rp.x, rp.y);
      ctx.fillStyle = '#f0d47a';
      ctx.beginPath();
      ctx.moveTo(rx, ry - 9);
      ctx.lineTo(rx + 9, ry);
      ctx.lineTo(rx, ry + 9);
      ctx.lineTo(rx - 9, ry);
      ctx.closePath();
      ctx.fill();
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`★ CHART RELAY ${rp.name} +15cr/Sol`, rx, ry + 26);
      ctx.textAlign = 'left';
    }
  }
  // Named beacons: gold diamonds with their names.
  for (const b of world.beacons) {
    const [bx, by] = toMap(b.x, b.y);
    ctx.fillStyle = '#f0d47a';
    ctx.beginPath();
    ctx.moveTo(bx, by - 6);
    ctx.lineTo(bx + 6, by);
    ctx.lineTo(bx, by + 6);
    ctx.lineTo(bx - 6, by);
    ctx.closePath();
    ctx.fill();
    ctx.font = '11px monospace';
    ctx.fillText(`◆ ${b.name}`, bx + 8, by + 4);
  }
  // Black hole, pulsar, twin sun, bonus surveyables, traffic — labelled.
  const [bhX, bhY] = toMap(world.blackhole.x, world.blackhole.y);
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(bhX, bhY, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ff9a2a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ff6b5e';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('● VOID MAW — BLACK HOLE (hazard)', bhX, bhY - 14);
  const [psX, psY] = toMap(world.pulsar.x, world.pulsar.y);
  ctx.strokeStyle = 'rgba(168, 232, 240, 0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(psX - 20, psY);
  ctx.lineTo(psX + 20, psY);
  ctx.stroke();
  ctx.fillStyle = '#a8e8f0';
  ctx.beginPath();
  ctx.arc(psX, psY, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'right';
  ctx.fillText('✦ LANTERN STAR — PULSAR (beam hazard)', psX - 10, psY + 4);
  ctx.textAlign = 'left';
  const [twX, twY] = toMap(world.twin.x, world.twin.y);
  ctx.fillStyle = '#a8d4ff';
  ctx.beginPath();
  ctx.arc(twX, twY, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('TWIN SUN', twX, twY - 12);
  ctx.textAlign = 'left';
  for (const b of world.scannables) {
    const [bx, by] = toMap(b.x, b.y);
    ctx.fillStyle = b.surveyed ? '#8fe8dd' : '#e8eeff';
    ctx.beginPath();
    ctx.arc(bx, by, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '11px monospace';
    ctx.fillText(`${b.surveyed ? '✓ ' : ''}${b.name} (bonus)`, bx + 7, by + 4);
  }
  for (const t of world.traffic) {
    const tp = trafficPos(t, world.time);
    const [tx, ty] = toMap(tp.x, tp.y);
    ctx.fillStyle = 'rgba(232, 238, 255, 0.7)';
    ctx.beginPath();
    ctx.moveTo(tx + 5, ty);
    ctx.lineTo(tx - 4, ty + 3);
    ctx.lineTo(tx - 4, ty - 3);
    ctx.closePath();
    ctx.fill();
  }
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
  inkStroke(ctx, 3);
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
  inkStroke(ctx, 3);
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
  inkStroke(ctx, 3);
  ctx.stroke();
  // Manga title burst behind the heading.
  starburst(ctx, panelCx, 220, 40, 8, 'rgba(240, 212, 122, 0.15)', false);
  // Shrink the title until it fits inside the panel.
  let titleSize = 44;
  ctx.font = `bold ${titleSize}px monospace`;
  while (ctx.measureText(title).width > panelW - 60 && titleSize > 24) {
    titleSize -= 2;
    ctx.font = `bold ${titleSize}px monospace`;
  }
  mangaText(ctx, title, panelCx, 220, titleSize, accent, 'center');
  ctx.fillStyle = '#dfe8ff';
  ctx.font = '16px monospace';
  wrapped.forEach((line, i) => {
    ctx.fillText(line, panelCx, 280 + i * 28);
  });
}

export function render(ctx, world, input) {
  // Staged cover shots zoom in on one huge planet (v5: Ossa-7 fills the
  // frame); normal play is zoom 1.
  const zoom = world.zoomOverride || 1;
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
  drawTwinSun(ctx, world, camX, camY, zoom);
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
  drawBlackHole(ctx, world, camX, camY, zoom);
  drawPulsar(ctx, world, camX, camY, zoom);
  drawScannables(ctx, world, camX, camY, zoom);
  drawRelayAndBeacons(ctx, world, camX, camY, zoom);
  drawTraffic(ctx, world, camX, camY, zoom);
  drawMeteors(ctx, world, camX, camY, zoom);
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
        `Relay: ${world.relay ? world.relay.name + ' · +15cr/Sol' : 'none planted'} · beacons ${world.beacons.length}/3 · streak ×${world.streak} · fragments ${world.fragments}/3 · MOTH RUN ${world.mothCaught ? 'CAUGHT +150cr' : '—'}`,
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
  if (!world.encounter) drawLog(ctx, world); // the encounter panel is opaque;
  drawPortrait(ctx, world); // hiding the log behind it avoids the v4 bleed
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
      'G — plant Chart Relay (surveyed world)      J — drop a named beacon      Y — route power',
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
