// The Rust Tide v10 — every pixel the game shows, drawn in Canvas 2D code.
// No images, no fonts from the network: gradients, circles and polygons only.
// v7 restyle: HIGHER FIDELITY REALISM. The canvas renders at a 2x backing
// store (2560x1440, scaled into the 1280x720 frame), so every line is finer;
// ships carry weathering, portholes, a name plate and a livery stripe;
// planets get atmosphere rims, specular light, terrain speckle and layered
// cloud decks; the starfield is deeper — dust clouds, five more galaxies,
// shooting stars, solar wind streaming off the sun, and a lens flare.
// v6 restyle: REALISTIC. Soft layered gradients, radial-lit planets with a
// terminator and clouds, a detailed survey ship (panel seams, canopy,
// dishes, radiators, nozzles), realistic crew portraits, glass/metal UI.
// v5: five-row HUD, priced log, CHART CLOCK, MOTH RUN, Chart Relay, beacons,
// power routing, streak, near-miss, cards, music, effects, traffic, meteors,
// celestial bodies. v6 adds: colony, tech tree, refinery, guild, blueprints,
// anomalies, drone formations, crew needs, medals, logbook, ferry jobs,
// per-world prices, named discoveries. v7 adds: difficulty modes, daily
// contract, liveries, oxygen + heat, triangulation, clue web + crew roster
// in the logbook, 6 more cards, 2 more jobs, 3 more events, 2 more
// anomalies, 4 more medals, ending ranks, and a six-row HUD.

import {
  BLACKHOLE, BLUEPRINTS, COMET_ORBIT, CREW, CREW_XP_PER_LEVEL, DISCOVERIES_MAX,
  ECHO_SHARDS_NEEDED, FLARE_SHIELD_RANGE, LIVERIES, PULSAR,
  REFINERY_RECIPES, RELAY_TRICKLE, RESOURCES, SCAN_RANGE_PAD, SUN_RADIUS,
  TECH_NODES, UPGRADES, VIEW_H, VIEW_W, formatTime,
  // v8: eat-to-grow, shipyard, warp gates, trader, black market.
  SIZE_TIERS, WARP_GATES, TRADER, SHIP_PARTS, SHIP_PART_SLOTS, ESCAPE_POD_COST,
  BLACK_MARKET_CARD_COST, BLACK_MARKET_ALLOY_COST, RESCUE_REWARD,
  // v9: combat — the ATTACK button rect and the gun table.
  ATTACK_BUTTON,
} from './config.js';
import { weaponName, nearestCombatTarget, preySoftened, bountyProgress, bountyBoardDefs, shieldMax } from './combat.js';
import { shipScale, sizeTierName, preyDef, preyRadius, canEat } from './prey.js';
import { customLine, partOptions, partById } from './custom.js';
import { CARDS, RARITY_COLOR, cardById } from './cards.js';
import {
  crewLevel, crewMood, distance, endingRank, fuelMax, hullMax, liveryOf, marketPrice, moodCause,
  nearStation, nearestPlanet, objectiveLine, roomLevel, scoreOf, solOf,
} from './world.js';
import { diffDeadlineSols, difficultyDef, difficultyLine } from './difficulty.js';
import { dailyLine } from './daily.js';
import { colonyLine } from './colony.js';
import { refineryLine } from './refinery.js';
import { guildLine } from './guild.js';
import { computeMedals, medalCount } from './logbook.js';
import { blueprintLine } from './salvage.js';
import { COCKPIT, drawCockpit, drawViewButton } from './cockpit.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// '#rrggbb' (or '#rgb') + alpha -> 'rgba(r, g, b, a)'.
function hexA(hex, a) {
  const h = String(hex || '#ffffff').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return hex;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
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


// --- Realistic style (v6, replaces the manga cel-shading) ---
// Soft layered gradients, radial light, terminators, atmosphere rims,
// glass/metal panels, thin dark outlines. Everything is still drawn in
// code; nothing is loaded from the network.
const INK = '#0c0a14';

function inkStroke(ctx, w) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = w;
}

// Flat disc with hard cel shading: base colour, a dark crescent on the
// lower-right, a light crescent top-left, halftone dots inside the shadow,
// and a thick ink outline. No gradients anywhere in this style.
// Realistic sphere: radial light from the upper-left, a soft terminator
// fading to darkness on the lower-right, a thin lit rim, and a soft
// (not ink) outline. Gradients are the point of the v6 restyle.
// v7: finer — a thin atmosphere rim glow outside the disc, a small
// specular highlight where the light catches, and a two-stop terminator
// so the night side falls away in stages instead of one flat shadow.
function celDisc(ctx, x, y, r, base, dark, light, outlineW) {
  // Atmosphere rim: a soft halo hugging the disc, brightest on the lit side.
  const atmo = ctx.createRadialGradient(x, y, r * 0.92, x, y, r * 1.18);
  atmo.addColorStop(0, hexA(light, 0.28));
  atmo.addColorStop(0.6, hexA(light, 0.10));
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
  // Terminator: soft shadow on the side away from the light, in two stages.
  const t = ctx.createRadialGradient(x + r * 0.7, y + r * 0.65, r * 0.1, x + r * 0.7, y + r * 0.65, r * 1.35);
  t.addColorStop(0, 'rgba(2, 4, 12, 0.55)');
  t.addColorStop(0.55, 'rgba(2, 4, 12, 0.22)');
  t.addColorStop(1, 'rgba(2, 4, 12, 0)');
  ctx.fillStyle = t;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  // Specular highlight: a small bright catch of light, upper-left.
  const sp = ctx.createRadialGradient(x - r * 0.42, y - r * 0.48, 0, x - r * 0.42, y - r * 0.48, r * 0.34);
  sp.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
  sp.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sp;
  ctx.beginPath();
  ctx.arc(x - r * 0.42, y - r * 0.48, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Lit rim on the upper-left, soft outline around the rest.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r - 0.5, Math.PI * 0.75, Math.PI * 1.75);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(10, 12, 22, 0.7)';
  ctx.lineWidth = outlineW ?? Math.max(1.5, r * 0.04);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}
// Soft glow burst: a radial glow plus thin rays (no jagged manga star).
function starburst(ctx, x, y, r, points, fill, stroke) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, fill);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = fill;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3);
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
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
// Realistic text: soft drop shadow under a bright fill, always readable.
// (Name kept — it is called everywhere; the manga ink outline is gone.)
function mangaText(ctx, text, x, y, size, fill, align) {
  ctx.font = `bold ${size}px monospace`;
  ctx.textAlign = align ?? 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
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
  // Realistic deep space: near-black blue field, soft layered nebulae
  // (radial gradients, no hard edges), distant galaxies as glowing cores
  // with dotted arms, stars as tiny points — the brightest get a thin
  // diffraction cross instead of a manga sparkle.
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  for (const n of world.nebulae) {
    const sx = (n.x - camX * 0.12) * zoom + VIEW_W / 2;
    const sy = (n.y - camY * 0.12) * zoom + VIEW_H / 2;
    const r = n.r * zoom;
    if (sx < -r || sx > VIEW_W + r || sy < -r || sy > VIEW_H + r) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, hexA(n.color, 0.5));
    g.addColorStop(0.55, hexA(n.color, 0.22));
    g.addColorStop(1, hexA(n.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    // A second, offset, warmer core so the cloud has depth.
    const g2 = ctx.createRadialGradient(sx + r * 0.25, sy - r * 0.2, 0, sx + r * 0.25, sy - r * 0.2, r * 0.55);
    g2.addColorStop(0, 'rgba(255, 220, 180, 0.14)');
    g2.addColorStop(1, 'rgba(255, 220, 180, 0)');
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.arc(sx + r * 0.25, sy - r * 0.2, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  // v7 dust clouds: soft brown-grey puffs between the nebulae, slow
  // parallax, barely there — the depth between the nebula fields.
  for (const d of world.dust || []) {
    const sx = (d.x - camX * 0.06) * zoom + VIEW_W / 2;
    const sy = (d.y - camY * 0.06) * zoom + VIEW_H / 2;
    const r = d.r * zoom;
    if (sx < -r || sx > VIEW_W + r || sy < -r || sy > VIEW_H + r) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, hexA(d.color, d.alpha));
    g.addColorStop(0.6, hexA(d.color, d.alpha * 0.45));
    g.addColorStop(1, hexA(d.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    // A darker core knot inside the puff, so it reads as cloud, not fog.
    const g2 = ctx.createRadialGradient(sx - r * 0.2, sy + r * 0.15, 0, sx - r * 0.2, sy + r * 0.15, r * 0.4);
    g2.addColorStop(0, hexA(d.color, d.alpha * 0.9));
    g2.addColorStop(1, hexA(d.color, 0));
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.arc(sx - r * 0.2, sy + r * 0.15, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant spiral galaxies: glowing cores, two dotted arms.
  for (let gi = 0; gi < 3; gi++) {
    const n = world.nebulae[gi];
    if (!n) break;
    const sx = (n.x - camX * 0.12) * zoom + VIEW_W / 2;
    const sy = (n.y - camY * 0.12) * zoom + VIEW_H / 2;
    const r = n.r * 0.16 * zoom;
    if (sx < -r || sx > VIEW_W + r || sy < -r || sy > VIEW_H + r) continue;
    const core = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 0.5);
    core.addColorStop(0, 'rgba(255, 240, 200, 0.9)');
    core.addColorStop(1, 'rgba(255, 240, 200, 0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.5, 0, Math.PI * 2);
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
  // v7: five more far galaxies, each tilted and tinted, beyond the nebulae.
  for (let gi = 0; gi < (world.galaxies || []).length; gi++) {
    const gal = world.galaxies[gi];
    const sx = (gal.x - camX * 0.08) * zoom + VIEW_W / 2;
    const sy = (gal.y - camY * 0.08) * zoom + VIEW_H / 2;
    const r = gal.r * zoom;
    if (sx < -r || sx > VIEW_W + r || sy < -r || sy > VIEW_H + r) continue;
    const core = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 0.4);
    core.addColorStop(0, hexA(gal.hue, 0.95));
    core.addColorStop(1, hexA(gal.hue, 0));
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hexA(gal.hue, 0.7);
    for (let a = 0; a < Math.PI * 4; a += 0.3) {
      const rr = (a / (Math.PI * 4)) * r;
      for (const arm of [0, Math.PI]) {
        const px = sx + Math.cos(a + arm + gi * 1.7) * rr;
        const py = sy + Math.sin(a + arm + gi * 1.7) * rr * (0.35 + gal.tilt * 0.2);
        ctx.beginPath();
        ctx.arc(px, py, 1.3, 0, Math.PI * 2);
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
      // Bright star: soft glow + thin diffraction cross.
      const R = s.r * 3.2 * zoom;
      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, R);
      sg.addColorStop(0, starColors[Math.floor(s.phase * 10) % starColors.length]);
      sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx - R * 1.4, sy);
      ctx.lineTo(sx + R * 1.4, sy);
      ctx.moveTo(sx, sy - R * 1.4);
      ctx.lineTo(sx, sy + R * 1.4);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(sx, sy, s.r * zoom, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // v7 shooting stars: three lanes, one streak always somewhere in the
  // sky — a 6 s cycle, 1.5 s of flight each, offset 2 s apart, so a frozen
  // screenshot (time 277) still catches one mid-flight.
  for (let lane = 0; lane < 3; lane++) {
    const phase = (world.time + lane * 2) % 6;
    if (phase >= 1.5) continue;
    const p = phase / 1.5;
    const hx = 180 + lane * 420 + p * 260;
    const hy = 90 + lane * 150 - p * 60;
    const tx = hx - 90 - p * 40;
    const ty = hy + 34 + p * 14;
    const sg = ctx.createLinearGradient(hx, hy, tx, ty);
    sg.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.strokeStyle = sg;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.beginPath();
    ctx.arc(hx, hy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // v7 solar wind: charged dust streaming away from the sun, a pure
  // function of the mission clock so a frozen frame still shows it.
  const sunSx = (0 - camX) * zoom + VIEW_W / 2;
  const sunSy = (0 - camY) * zoom + VIEW_H / 2;
  for (let i = 0; i < 36; i++) {
    const a = (i * 2.39996) % (Math.PI * 2); // golden-angle spread
    const rr = 90 + ((world.time * 42 + i * 97) % 820);
    const px = sunSx + Math.cos(a) * rr * zoom;
    const py = sunSy + Math.sin(a) * rr * zoom;
    if (px < -10 || px > VIEW_W + 10 || py < -10 || py > VIEW_H + 10) continue;
    const fade = 1 - rr / 910;
    ctx.strokeStyle = `rgba(255, 200, 120, ${0.35 * fade})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(a) * 14, py + Math.sin(a) * 14);
    ctx.stroke();
  }
}
function drawSun(ctx, camX, camY, zoom) {
  const sx = (0 - camX) * zoom + VIEW_W / 2;
  const sy = (0 - camY) * zoom + VIEW_H / 2;
  const r = SUN_RADIUS * zoom;
  // Halo: three layered radial glows, fading into space.
  const halo = ctx.createRadialGradient(sx, sy, r * 0.8, sx, sy, r * 3.2);
  halo.addColorStop(0, 'rgba(255, 190, 80, 0.5)');
  halo.addColorStop(0.5, 'rgba(255, 140, 50, 0.16)');
  halo.addColorStop(1, 'rgba(255, 140, 50, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  // Disc: bright core to limb-darkened edge.
  const g = ctx.createRadialGradient(sx - r * 0.2, sy - r * 0.25, r * 0.08, sx, sy, r);
  g.addColorStop(0, '#fff8d0');
  g.addColorStop(0.55, '#ffd94d');
  g.addColorStop(0.85, '#ff9a2a');
  g.addColorStop(1, '#e85d1e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Granulation: deterministic speckles on the surface.
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();
  for (let i = 0; i < 42; i++) {
    const h1 = Math.sin(i * 127.1) * 43758.5453;
    const h2 = Math.sin(i * 311.7) * 12543.1234;
    const gx = sx + (h1 - Math.floor(h1) - 0.5) * r * 1.7;
    const gy = sy + (h2 - Math.floor(h2) - 0.5) * r * 1.7;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 120, 40, 0.35)' : 'rgba(255, 243, 196, 0.4)';
    ctx.beginPath();
    ctx.arc(gx, gy, r * 0.05 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // v7 lens flare: an anamorphic horizontal streak through the sun plus
  // two ghost rings along the line to the centre of the frame — the sun
  // reads as a light source, not just a bright disc. All code-drawn.
  const flareY = sy;
  const fg2 = ctx.createLinearGradient(sx - r * 3.4, flareY, sx + r * 3.4, flareY);
  fg2.addColorStop(0, 'rgba(255, 200, 120, 0)');
  fg2.addColorStop(0.5, 'rgba(255, 220, 160, 0.5)');
  fg2.addColorStop(1, 'rgba(255, 200, 120, 0)');
  ctx.fillStyle = fg2;
  ctx.fillRect(sx - r * 3.4, flareY - Math.max(1.5, r * 0.03), r * 6.8, Math.max(3, r * 0.06));
  const cxp = VIEW_W / 2;
  const cyp = VIEW_H / 2;
  for (const [f, fr, fa] of [[0.35, 0.16, 0.22], [0.62, 0.09, 0.16]]) {
    const gx = sx + (cxp - sx) * f;
    const gy = sy + (cyp - sy) * f;
    ctx.strokeStyle = `rgba(255, 210, 140, ${fa})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(gx, gy, r * fr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(255, 220, 160, ${fa * 0.5})`;
    ctx.beginPath();
    ctx.arc(gx, gy, r * fr * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  mangaText(ctx, 'SOL', sx, sy + r + 16, Math.max(11, 13 * zoom), '#ffe9a8', 'center');
}
// Twin Sun: the binary companion — a smaller blue-white star on its orbit.
function drawTwinSun(ctx, world, camX, camY, zoom) {
  const t = world.twin;
  const sx = (t.x - camX) * zoom + VIEW_W / 2;
  const sy = (t.y - camY) * zoom + VIEW_H / 2;
  const r = t.size * zoom;
  if (sx < -r - 80 || sx > VIEW_W + r + 80 || sy < -r - 80 || sy > VIEW_H + r + 80) return;
  const halo = ctx.createRadialGradient(sx, sy, r * 0.8, sx, sy, r * 2.6);
  halo.addColorStop(0, 'rgba(168, 212, 255, 0.45)');
  halo.addColorStop(1, 'rgba(168, 212, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 2.6, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(sx - r * 0.2, sy - r * 0.25, r * 0.08, sx, sy, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.55, '#cfe4ff');
  g.addColorStop(0.85, '#7fa8e8');
  g.addColorStop(1, '#4a6ab8');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(220, 235, 255, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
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
  // Realistic disc: radial-lit sphere with a terminator, then the planet's
  // own terrain feature clipped inside, plus thin cloud wisps.
  celDisc(ctx, sx, sy, r, p.color, p.dark, p.accent, Math.max(2, r * 0.04));
  let h = 0;
  for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();
  planetFeature(ctx, p, sx, sy, r, h);
  // Terminator: the night side falls away from the sun (light comes from
  // the origin), plus thin cloud wisps drifting over the day side.
  const la = Math.atan2(-p.y, -p.x);
  const tx = sx + Math.cos(la + Math.PI) * r;
  const ty = sy + Math.sin(la + Math.PI) * r;
  const tg = ctx.createRadialGradient(tx, ty, r * 0.15, tx, ty, r * 1.6);
  tg.addColorStop(0, 'rgba(2, 4, 12, 0.5)');
  tg.addColorStop(0.55, 'rgba(2, 4, 12, 0.2)');
  tg.addColorStop(1, 'rgba(2, 4, 12, 0)');
  ctx.fillStyle = tg;
  ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  for (let i = 0; i < 3; i++) {
    const cw = r * (0.45 + ((h >> (i * 3)) % 40) / 100);
    const cxp = sx + (((h >> (i * 5)) % 100) / 100 - 0.5) * r;
    const cyp = sy + (((h >> (i * 7)) % 100) / 100 - 0.5) * r * 0.8;
    ctx.beginPath();
    ctx.ellipse(cxp, cyp, cw, cw * 0.2, 0.1 * i, 0, Math.PI * 2);
    ctx.fill();
  }
  // v7 detail pass: a second, higher cloud deck (thinner, brighter,
  // drifting the other way) plus fine terrain speckle — craters, dunes,
  // ice cracks — deterministic from the planet's hash, so every world
  // keeps its own texture.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  for (let i = 0; i < 4; i++) {
    const cw = r * (0.3 + ((h >> (i * 4 + 11)) % 30) / 100);
    const cxp = sx + (((h >> (i * 6 + 3)) % 100) / 100 - 0.5) * r * 1.2;
    const cyp = sy + (((h >> (i * 8 + 5)) % 100) / 100 - 0.5) * r;
    ctx.beginPath();
    ctx.ellipse(cxp, cyp, cw, cw * 0.14, -0.12 * i, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 9; i++) {
    const txp = sx + (((h >> (i * 2 + 1)) % 100) / 100 - 0.5) * r * 1.7;
    const typ = sy + (((h >> (i * 3 + 7)) % 100) / 100 - 0.5) * r * 1.7;
    const tr = Math.max(1, r * (0.03 + ((h >> i) % 10) / 200));
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 0, 0, 0.18)' : 'rgba(255, 255, 255, 0.12)';
    ctx.beginPath();
    ctx.arc(txp, typ, tr, 0, Math.PI * 2);
    ctx.fill();
    if (i % 2 === 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(txp, typ, tr + 1, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
  // Rings for the banded worlds: thin, with a fainter inner ring.
  if (p.id === 'nym' || p.id === 'zephyr') {
    ctx.strokeStyle = p.id === 'nym' ? '#ddb8f0' : '#f0ffff';
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = Math.max(2, 3 * zoom);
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
  ctx.save();
  ctx.translate(sx, sy);
  // Solar arrays: two blue panel wings with grid lines, shaded like glass.
  for (const side of [-1, 1]) {
    const gx = side * 52 * zoom;
    const gw = 44 * zoom;
    const gh = 11 * zoom;
    const grad = ctx.createLinearGradient(gx - gw / 2, 0, gx + gw / 2, 0);
    grad.addColorStop(0, '#16294d');
    grad.addColorStop(0.5, '#2a5aa8');
    grad.addColorStop(1, '#16294d');
    ctx.fillStyle = grad;
    ctx.fillRect(gx - gw / 2, -gh / 2, gw, gh);
    ctx.strokeStyle = 'rgba(180, 210, 255, 0.5)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(gx - gw / 2 + (i * gw) / 5, -gh / 2);
      ctx.lineTo(gx - gw / 2 + (i * gw) / 5, gh / 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(10, 12, 22, 0.8)';
    ctx.strokeRect(gx - gw / 2, -gh / 2, gw, gh);
  }
  // Rotating ring: a metallic gradient band with panel segments and dock
  // pods carrying small lights.
  ctx.rotate(0.6 + world.time * 0.03);
  const rg = ctx.createLinearGradient(0, -12 * zoom, 0, 12 * zoom);
  rg.addColorStop(0, '#aeb8d4');
  rg.addColorStop(0.5, '#5d6a8a');
  rg.addColorStop(1, '#2a3248');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.ellipse(0, 0, 34 * zoom, 12 * zoom, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(10, 12, 22, 0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#1c2440';
  ctx.beginPath();
  ctx.ellipse(0, 0, 26 * zoom, 7 * zoom, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const px = Math.cos(a) * 34 * zoom;
    const py = Math.sin(a) * 12 * zoom;
    ctx.fillStyle = i % 2 === 0 ? '#f0d47a' : '#e8a860';
    ctx.beginPath();
    ctx.arc(px, py, 4 * zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10, 12, 22, 0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
  // Central hub: a gradient sphere with lit windows.
  celDisc(ctx, sx, sy, 12 * zoom, '#c8d4ff', '#5d7fa3', '#ffffff', 2);
  ctx.fillStyle = '#ffd94d';
  for (let i = 0; i < 3; i++) {
    const a = -0.6 + i * 0.6;
    ctx.beginPath();
    ctx.arc(sx + Math.cos(a) * 6 * zoom, sy + Math.sin(a) * 6 * zoom, 1.6 * zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  // v7 station detail: two docking arms reaching for visiting ships, an
  // antenna farm on the spine, a truss spine under the ring, and a row of
  // blinking approach lights along the dock ring.
  ctx.strokeStyle = 'rgba(140, 160, 200, 0.85)';
  ctx.lineWidth = 1.6 * zoom;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sx + s * 12 * zoom, sy + 8 * zoom);
    ctx.lineTo(sx + s * 30 * zoom, sy + 26 * zoom);
    ctx.stroke();
    ctx.fillStyle = '#f0d47a';
    ctx.beginPath();
    ctx.arc(sx + s * 30 * zoom, sy + 26 * zoom, 2.2 * zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(140, 160, 200, 0.7)';
  ctx.lineWidth = 1.1 * zoom;
  for (const [ax, ah] of [[-6, 16], [0, 22], [6, 15]]) {
    ctx.beginPath();
    ctx.moveTo(sx + ax * zoom, sy - 12 * zoom);
    ctx.lineTo(sx + ax * zoom, sy - (12 + ah) * zoom);
    ctx.stroke();
    const blink = 0.5 + 0.5 * Math.sin(world.time * 3 + ax);
    ctx.fillStyle = `rgba(255, 90, 70, ${0.35 + 0.65 * blink})`;
    ctx.beginPath();
    ctx.arc(sx + ax * zoom, sy - (12 + ah) * zoom, 1.5 * zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(90, 110, 150, 0.6)';
  ctx.lineWidth = 1 * zoom;
  ctx.beginPath();
  ctx.moveTo(sx - 34 * zoom, sy);
  ctx.lineTo(sx + 34 * zoom, sy);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + world.time * 0.03;
    const blink = 0.5 + 0.5 * Math.sin(world.time * 2.4 + i * 1.1);
    ctx.fillStyle = `rgba(143, 232, 221, ${0.3 + 0.7 * blink})`;
    ctx.beginPath();
    ctx.arc(sx + Math.cos(a) * 46 * zoom, sy + Math.sin(a) * 46 * zoom, 1.4 * zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  mangaText(ctx, 'HOME STATION', sx, sy + 52 * zoom, Math.max(11, 12 * zoom), '#ffffff', 'center');
  ctx.fillStyle = 'rgba(200, 212, 255, 0.8)';
  ctx.font = `${Math.max(10, 11 * zoom)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('dock: refuel + repair + upgrades 1-4 · Q refinery · I tech', sx, sy + 70 * zoom);
}
function drawComet(ctx, world, camX, camY, zoom) {
  const c = world.comet;
  const sx = (c.x - camX) * zoom + VIEW_W / 2;
  const sy = (c.y - camY) * zoom + VIEW_H / 2;
  if (sx < -260 || sx > VIEW_W + 260 || sy < -260 || sy > VIEW_H + 260) return;
  // v11: the Comet Moth is a creature — long tail, glowing wings that flap.
  const tailLen = 170 * zoom;
  const tx = sx - Math.cos(c.angle) * tailLen;
  const ty = sy - Math.sin(c.angle) * tailLen;
  const tg = ctx.createLinearGradient(sx, sy, tx, ty);
  tg.addColorStop(0, 'rgba(190, 240, 250, 0.9)');
  tg.addColorStop(1, 'rgba(190, 240, 250, 0)');
  ctx.strokeStyle = tg;
  ctx.lineWidth = 9 * zoom;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2 * zoom;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(tx * 0.6 + sx * 0.4, ty * 0.6 + sy * 0.4);
  ctx.stroke();
  ctx.lineCap = 'butt';
  // Moth wings: two pairs flapping around the nucleus, gold + cyan.
  const flap = Math.sin(world.time * 3) * 0.4;
  const wr = c.size * zoom * 1.6;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(c.angle);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(1, side);
    ctx.rotate(flap * side * 0.4);
    ctx.fillStyle = 'rgba(240, 212, 122, 0.45)';
    ctx.strokeStyle = 'rgba(255, 240, 200, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(-wr * 0.6, -wr * 0.8, wr * 1.1, wr * 0.6, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(168, 232, 240, 0.4)';
    ctx.beginPath();
    ctx.ellipse(-wr * 0.5, -wr * 1.5, wr * 0.65, wr * 0.35, -0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // Head: a glowing icy nucleus.
  starburst(ctx, sx, sy, c.size * zoom * 2, 6, 'rgba(200, 240, 255, 0.5)', false);
  celDisc(ctx, sx, sy, c.size * zoom * 1.2, '#dff8ff', '#7ab8c8', '#ffffff', 2);
  const mothLabel = world.mothRun !== null && !world.mothCaught
    ? '☄ COMET MOTH — CATCH IT! +150cr'
    : c.surveyed ? '✓ COMET MOTH' : '☄ COMET MOTH — press E to scan';
  mangaText(ctx, mothLabel, sx, sy + c.size * zoom * 2.2 + 12, Math.max(12, 13 * zoom), world.mothRun !== null && !world.mothCaught ? '#f0d47a' : '#a8e8f0', 'center');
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
    // Lit rock: warm grey with a soft shadow gradient and crater rims.
    const ag = ctx.createRadialGradient(sx - a.r * 0.3 * zoom, sy - a.r * 0.35 * zoom, a.r * 0.1 * zoom, sx, sy, a.r * 1.1 * zoom);
    ag.addColorStop(0, '#b8a88e');
    ag.addColorStop(0.6, '#8a7a64');
    ag.addColorStop(1, '#4a4034');
    ctx.fillStyle = ag;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#6d6355';
    ctx.beginPath();
    ctx.arc(sx - a.r * 0.2 * zoom, sy - a.r * 0.15 * zoom, a.r * 0.22 * zoom, 0, Math.PI * 2);
    ctx.arc(sx + a.r * 0.3 * zoom, sy - a.r * 0.4 * zoom, a.r * 0.16 * zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 24, 16, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sx - a.r * 0.2 * zoom, sy - a.r * 0.15 * zoom, a.r * 0.22 * zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx + a.r * 0.3 * zoom, sy - a.r * 0.4 * zoom, a.r * 0.16 * zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(20, 16, 12, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}
// One shared detailed survey vessel, used by the flight view and the
// title hero shot. Realistic: metallic gradient hull, panel seams and
// rivets, glass canopy with a reflection, sensor dishes, antenna mast with
// a blinking beacon, radiator fins, three engine nozzles, a docking ring
// and running lights. Drawn pointing along `angle` in world space.
function drawDetailedShip(ctx, x, y, angle, scale, world, thrusting) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const z = scale;
  const liv = liveryOf(world); // v7: stripe, canopy and trail follow the livery
  // Engine plume: layered gradient flame, flickering with the clock, plus
  // a long ion trail ribbon behind the ship while thrusting.
  if (thrusting) {
    const fl = 26 + (world ? Math.sin(world.time * 40) * 6 : 0);
    const tg = ctx.createLinearGradient(-14 * z, 0, (-14 - fl - 34) * z, 0);
    tg.addColorStop(0, hexA(liv.trail, 0.5));
    tg.addColorStop(1, hexA(liv.trail, 0));
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-13 * z, -3.5 * z);
    ctx.lineTo((-14 - fl - 34) * z, 0);
    ctx.lineTo(-13 * z, 3.5 * z);
    ctx.closePath();
    ctx.fill();
    // Ion sparkles riding the trail.
    ctx.fillStyle = hexA(liv.trail, 0.85);
    for (let i = 0; i < 3; i++) {
      const tt = world ? (world.time * 3 + i * 0.7) % 1 : i * 0.3;
      ctx.beginPath();
      ctx.arc((-16 - tt * (fl + 26)) * z, (Math.sin(i * 2.4) * 3.5) * z, 1.1 * z, 0, Math.PI * 2);
      ctx.fill();
    }
    const fg = ctx.createLinearGradient(-14 * z, 0, (-14 - fl) * z, 0);
    fg.addColorStop(0, 'rgba(255, 240, 180, 0.95)');
    fg.addColorStop(0.4, 'rgba(255, 160, 60, 0.8)');
    fg.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-13 * z, -5 * z);
    ctx.lineTo((-14 - fl) * z, 0);
    ctx.lineTo(-13 * z, 5 * z);
    ctx.closePath();
    ctx.fill();
  }
  // Radiator fins above and below the mid-hull, dark with hot seams.
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#3a2a28';
    ctx.fillRect(-6 * z, s * 10 * z - 1.5 * z, 16 * z, 3 * z);
    ctx.strokeStyle = 'rgba(255, 120, 80, 0.5)';
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo((-4 + i * 4) * z, s * 10 * z - 1.5 * z);
      ctx.lineTo((-4 + i * 4) * z, s * 10 * z + 1.5 * z);
      ctx.stroke();
    }
  }
  // v8 shipyard wings: DELTA are wide triangles, SWEPT sweep back,
  // TWIN are twin booms with tip pods. Drawn behind the hull.
  const wings = world?.custom?.wings || 'delta';
  ctx.fillStyle = '#aeb8cc';
  ctx.strokeStyle = 'rgba(12, 14, 24, 0.9)';
  ctx.lineWidth = 1.2;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    if (wings === 'swept') {
      ctx.moveTo(2 * z, s * 8 * z);
      ctx.lineTo(-16 * z, s * 20 * z);
      ctx.lineTo(-20 * z, s * 20 * z);
      ctx.lineTo(-8 * z, s * 8 * z);
    } else if (wings === 'twin') {
      ctx.moveTo(-2 * z, s * 8 * z);
      ctx.lineTo(-22 * z, s * 9 * z);
      ctx.lineTo(-22 * z, s * 13 * z);
      ctx.lineTo(-2 * z, s * 10 * z);
    } else { // delta
      ctx.moveTo(10 * z, s * 8 * z);
      ctx.lineTo(-14 * z, s * 22 * z);
      ctx.lineTo(-18 * z, s * 22 * z);
      ctx.lineTo(-2 * z, s * 8 * z);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (wings === 'twin') {
      ctx.fillStyle = '#dfe8ff';
      ctx.beginPath();
      ctx.arc(-22 * z, s * 11 * z, 2.4 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#aeb8cc';
    }
  }
  // Main hull: metallic gradient, light from above.
  const hg = ctx.createLinearGradient(0, -12 * z, 0, 12 * z);
  hg.addColorStop(0, '#f8fafc');
  hg.addColorStop(0.45, '#c8d2e0');
  hg.addColorStop(0.8, '#6a7488');
  hg.addColorStop(1, '#3c4454');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(28 * z, 0);
  ctx.quadraticCurveTo(14 * z, -7 * z, -2 * z, -9 * z);
  ctx.lineTo(-16 * z, -11 * z);
  ctx.lineTo(-18 * z, -6 * z);
  ctx.lineTo(-18 * z, 6 * z);
  ctx.lineTo(-16 * z, 11 * z);
  ctx.lineTo(-2 * z, 9 * z);
  ctx.quadraticCurveTo(14 * z, 7 * z, 28 * z, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(12, 14, 24, 0.9)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Panel seams and rivets — finer in v7: a second row of seams and a
  // horizontal spine seam, so the hull reads as built, not drawn.
  ctx.strokeStyle = 'rgba(30, 36, 54, 0.55)';
  ctx.lineWidth = 1;
  for (const px of [-10, -2, 6, 14]) {
    ctx.beginPath();
    ctx.moveTo(px * z, -8 * z);
    ctx.lineTo(px * z, 8 * z);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(30, 36, 54, 0.35)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(-16 * z, 0);
  ctx.lineTo(26 * z, 0);
  ctx.stroke();
  ctx.fillStyle = 'rgba(30, 36, 54, 0.6)';
  for (const [rx, ry] of [[-6, -6], [-6, 6], [2, -7], [2, 7], [10, -5], [10, 5], [18, -3], [18, 3]]) {
    ctx.beginPath();
    ctx.arc(rx * z, ry * z, 0.8 * z, 0, Math.PI * 2);
    ctx.fill();
  }
  // v8 armored plate: extra gold-rimmed plates bolted over the mid-hull.
  if (world?.custom?.hull === 'armored') {
    ctx.strokeStyle = 'rgba(240, 212, 122, 0.9)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-8 * z, -7 * z, 12 * z, 14 * z);
    ctx.strokeStyle = 'rgba(240, 212, 122, 0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(4 * z, -6 * z, 9 * z, 12 * z);
  }
  // v7 weathering: faint scorch streaks aft of the canopy, dust wear along
  // the belly, and a patched plate over the mid-hull.
  ctx.fillStyle = 'rgba(40, 30, 20, 0.28)';
  for (const [wx, wy, wl] of [[-12, -4, 8], [-8, 5, 10], [4, -6, 6]]) {
    ctx.beginPath();
    ctx.ellipse(wx * z, wy * z, wl * z, 1.1 * z, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(30, 36, 54, 0.5)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(-4 * z, -5 * z, 7 * z, 10 * z);
  // Lit portholes: a row of warm windows along the flank.
  for (const px of [-12, -6, 0, 6]) {
    const pg = ctx.createRadialGradient(px * z, -6.5 * z, 0, px * z, -6.5 * z, 1.8 * z);
    pg.addColorStop(0, '#ffe9a8');
    pg.addColorStop(1, 'rgba(255, 190, 90, 0.15)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(px * z, -6.5 * z, 1.8 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 24, 36, 0.8)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
  // Survey stripe along the flank, in the livery colour, with a light edge.
  ctx.fillStyle = liv.stripe;
  ctx.fillRect(-14 * z, -2.5 * z, 34 * z, 2.5 * z);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(-14 * z, -2.5 * z, 34 * z, 0.8 * z);
  // Name plate: SS LUMEN on the nose, legible at title scale.
  if (z >= 1.4) {
    ctx.fillStyle = 'rgba(20, 26, 40, 0.85)';
    ctx.font = `bold ${Math.max(6, 4.6 * z)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SS RUST TIDE', 12 * z, 5.2 * z);
  }
  // v8 decal, painted on the hull: STAR / COMET / CHART EYE.
  const decal = world?.custom?.decal || 'star';
  ctx.fillStyle = '#f0d47a';
  ctx.strokeStyle = 'rgba(20, 26, 40, 0.7)';
  ctx.lineWidth = 0.8;
  if (decal === 'comet') {
    ctx.beginPath();
    ctx.arc(-10 * z, 0, 2.2 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f0d47a';
    ctx.beginPath();
    ctx.moveTo(-12 * z, 0);
    ctx.lineTo(-19 * z, -2.5 * z);
    ctx.moveTo(-12 * z, 0);
    ctx.lineTo(-19 * z, 2.5 * z);
    ctx.stroke();
  } else if (decal === 'eye') {
    ctx.beginPath();
    ctx.ellipse(-10 * z, 0, 3.2 * z, 2 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a2236';
    ctx.beginPath();
    ctx.arc(-10 * z, 0, 1.1 * z, 0, Math.PI * 2);
    ctx.fill();
  } else { // star
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = (i % 2 === 0 ? 3.4 : 1.5) * z;
      const px = -10 * z + Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  // Canopy: dark glass in the livery tint, with a bright reflection slash
  // and a metal frame.
  const cg = ctx.createLinearGradient(8 * z, -4 * z, 18 * z, 4 * z);
  cg.addColorStop(0, liv.canopy);
  cg.addColorStop(1, '#0a1220');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.ellipse(13 * z, -1 * z, 7.5 * z, 4.2 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(180, 200, 230, 0.7)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(10 * z, -3.5 * z);
  ctx.lineTo(16 * z, 1.5 * z);
  ctx.stroke();
  // Sensor dishes on stalks, fore and aft.
  for (const [dx, dy] of [[4, -10], [-8, 9]]) {
    ctx.strokeStyle = '#8a94a8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(dx * z, dy * 0.75 * z);
    ctx.lineTo(dx * z, dy * z);
    ctx.stroke();
    ctx.fillStyle = '#dfe8ff';
    ctx.beginPath();
    ctx.arc(dx * z, dy * z, 2.6 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(12, 14, 24, 0.8)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // Antenna mast with a blinking beacon light.
  ctx.strokeStyle = '#8a94a8';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-16 * z, -8 * z);
  ctx.lineTo(-20 * z, -14 * z);
  ctx.stroke();
  const blink = world ? 0.5 + 0.5 * Math.sin(world.time * 4) : 1;
  ctx.fillStyle = `rgba(255, 80, 60, ${0.4 + 0.6 * blink})`;
  ctx.beginPath();
  ctx.arc(-20 * z, -14 * z, 1.8 * z, 0, Math.PI * 2);
  ctx.fill();
  // Engine nozzles: three dark bells with hot cores, scorched around the rims.
  // v8: the core colour follows the fitted drive — ion blue, plasma violet,
  // fusion gold — so the shipyard choice is visible in every screenshot.
  const engine = world?.custom?.engine || 'ion';
  const coreColor = engine === 'plasma' ? '#c48cff' : engine === 'fusion' ? '#ffd94d' : '#7fd4ff';
  for (const ny of [-6, 0, 6]) {
    ctx.fillStyle = 'rgba(30, 22, 16, 0.5)';
    ctx.beginPath();
    ctx.ellipse((-18.5) * z, ny * z, 3.4 * z, 3.4 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a3248';
    ctx.fillRect(-20 * z, ny * z - 2.2 * z, 5 * z, 4.4 * z);
    ctx.fillStyle = thrusting ? coreColor : '#5d4a3a';
    ctx.beginPath();
    ctx.arc(-20 * z, ny * z, 1.8 * z, 0, Math.PI * 2);
    ctx.fill();
  }
  // Docking port ring on the spine.
  ctx.strokeStyle = '#8a94a8';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(-4 * z, -9.5 * z, 2.4 * z, 0, Math.PI * 2);
  ctx.stroke();
  // Running lights: red port, green starboard, white nose — each with a
  // soft glow halo so they read at a distance.
  for (const [lx, ly, lc] of [[-2, -9, '#ff5a4a'], [-2, 9, '#5aff8a'], [27, 0, '#ffffff']]) {
    const lg = ctx.createRadialGradient(lx * z, ly * z, 0, lx * z, ly * z, 4 * z);
    lg.addColorStop(0, lc);
    lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lx * z, ly * z, 4 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = lc;
    ctx.beginPath();
    ctx.arc(lx * z, ly * z, 1.3 * z, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawShip(ctx, world, camX, camY, zoom, input) {
  const ship = world.ship;
  const sx = (ship.x - camX) * zoom + VIEW_W / 2;
  const sy = (ship.y - camY) * zoom + VIEW_H / 2;
  // Soft motion streaks while thrusting (and a faint trail at speed).
  const speed = Math.hypot(ship.vx, ship.vy);
  if (input.thrust && ship.fuel > 0 && world.phase === 'playing') {
    speedLines(ctx, sx, sy, ship.angle, 46, 5, 'rgba(255, 255, 255, 0.6)', 2);
  } else if (speed > 160 && world.phase === 'playing') {
    const trailAngle = Math.atan2(ship.vy, ship.vx);
    speedLines(ctx, sx, sy, trailAngle, 30, 3, 'rgba(255, 255, 255, 0.25)', 1.5);
  }
  const thrusting = input.thrust && ship.fuel > 0 && world.phase === 'playing';
  // v8: the ship visibly grows as it eats — drawDetailedShip takes the
  // growth scale, so the tier is readable in every screenshot.
  drawDetailedShip(ctx, sx, sy, ship.angle, zoom * shipScale(world), world, thrusting);
  // Gold YOU marker ring: this ship is unmistakably the player's.
  ctx.strokeStyle = 'rgba(240, 212, 122, 0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.arc(sx, sy, 34 * zoom * shipScale(world), 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // Lantern Bees: small escort drones in formation (WEDGE / RING / LINE).
  const n = world.drones || 0;
  for (let i = 0; i < n; i++) {
    let ox = 0;
    let oy = 0;
    if (world.droneFormation === 'RING') {
      const a = ship.angle + (i / Math.max(1, n)) * Math.PI * 2;
      ox = Math.cos(a) * 44 * zoom;
      oy = Math.sin(a) * 44 * zoom;
    } else if (world.droneFormation === 'LINE') {
      ox = -Math.cos(ship.angle) * (36 + i * 22) * zoom;
      oy = -Math.sin(ship.angle) * (36 + i * 22) * zoom;
    } else { // WEDGE (default)
      const side = i % 2 === 0 ? -1 : 1;
      const rank = Math.floor(i / 2) + 1;
      ox = -Math.cos(ship.angle) * 34 * rank * zoom + Math.cos(ship.angle + Math.PI / 2) * side * 24 * rank * zoom;
      oy = -Math.sin(ship.angle) * 34 * rank * zoom + Math.sin(ship.angle + Math.PI / 2) * side * 24 * rank * zoom;
    }
    const bx = sx + ox;
    const by = sy + oy;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ship.angle);
    const dg = ctx.createLinearGradient(0, -4 * zoom, 0, 4 * zoom);
    dg.addColorStop(0, '#e8ecf4');
    dg.addColorStop(1, '#5d6a8a');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.moveTo(8 * zoom, 0);
    ctx.lineTo(-6 * zoom, 5 * zoom);
    ctx.lineTo(-4 * zoom, 0);
    ctx.lineTo(-6 * zoom, -5 * zoom);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(12, 14, 24, 0.8)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#f0d47a';
    ctx.fillRect(-2 * zoom, -1 * zoom, 6 * zoom, 2 * zoom);
    ctx.fillStyle = '#ff5a4a';
    ctx.beginPath();
    ctx.arc(-5 * zoom, 0, 1.2 * zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  mangaText(ctx, 'SS RUST TIDE ★ YOU', sx, sy + 46 * zoom, 12, '#ffe9a8', 'center');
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
  // Realistic small portrait: shaded skin, hair mass with strands,
  // proportioned eyes, nose line, mouth by mood. No anime marks.
  const g = ctx.createRadialGradient(x - 3, y - 4, 1, x, y, 10);
  g.addColorStop(0, '#ffe0b8');
  g.addColorStop(0.7, '#e8b98a');
  g.addColorStop(1, '#c98f5f');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 16, 12, 0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Hair: shaped mass over the crown, in the crew colour, with strands.
  ctx.fillStyle = color || '#8fa8e8';
  ctx.beginPath();
  ctx.moveTo(x - 9, y - 2);
  ctx.quadraticCurveTo(x - 8, y - 10, x, y - 9.5);
  ctx.quadraticCurveTo(x + 8, y - 10, x + 9, y - 2);
  ctx.quadraticCurveTo(x + 5, y - 6, x, y - 6);
  ctx.quadraticCurveTo(x - 5, y - 6, x - 9, y - 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(x - 4, y - 8);
  ctx.quadraticCurveTo(x - 2, y - 6, x - 4, y - 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 4, y - 8);
  ctx.quadraticCurveTo(x + 2, y - 6, x + 4, y - 4);
  ctx.stroke();
  // Eyes: small, proportioned, with iris, pupil and catchlight.
  for (const ex of [-3.5, 3.5]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(x + ex, y - 1, 2.1, 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a4a6a';
    ctx.beginPath();
    ctx.arc(x + ex, y - 1, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14101f';
    ctx.beginPath();
    ctx.arc(x + ex, y - 1, 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + ex + 0.4, y - 1.5, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 28, 16, 0.8)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x + ex - 2, y - 3.8);
    ctx.lineTo(x + ex + 2, y - 3.8);
    ctx.stroke();
  }
  // Nose: a single short shadow line.
  ctx.strokeStyle = 'rgba(120, 70, 40, 0.7)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x + 0.5, y + 0.5);
  ctx.lineTo(x - 0.3, y + 2.5);
  ctx.stroke();
  // Mouth by mood: smile / flat / tired frown.
  ctx.strokeStyle = '#5a2a1a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  if (mood === 2) ctx.arc(x, y + 2.5, 3, 0.15 * Math.PI, 0.85 * Math.PI);
  else if (mood === 0) {
    ctx.moveTo(x - 2.5, y + 5);
    ctx.quadraticCurveTo(x, y + 3.5, x + 2.5, y + 5);
  } else {
    ctx.moveTo(x - 2.5, y + 4.5);
    ctx.lineTo(x + 2.5, y + 4.5);
  }
  ctx.stroke();
}
function drawBigCrewFace(ctx, x, y, r, mood, color) {
  // Realistic portrait: shaded face with cheekbone and jaw shading, hair
  // with volume and strands, proportioned eyes with irises, nose shading,
  // lips, ears, neck, and a uniform collar with a rank stripe and name
  // tape. No anime eyes, no star or sweat-drop marks.
  const halo = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 1.5);
  halo.addColorStop(0, 'rgba(127, 212, 255, 0.16)');
  halo.addColorStop(1, 'rgba(127, 212, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.5, 0, Math.PI * 2);
  ctx.fill();
  // Shoulders + uniform.
  ctx.fillStyle = '#1e2a44';
  ctx.beginPath();
  ctx.moveTo(x - r * 1.15, y + r * 1.9);
  ctx.quadraticCurveTo(x - r * 1.05, y + r * 0.75, x - r * 0.35, y + r * 0.7);
  ctx.lineTo(x + r * 0.35, y + r * 0.7);
  ctx.quadraticCurveTo(x + r * 1.05, y + r * 0.75, x + r * 1.15, y + r * 1.9);
  ctx.closePath();
  ctx.fill();
  // Collar, rank stripe and name tape.
  ctx.fillStyle = '#2a3a5c';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.35, y + r * 0.7);
  ctx.lineTo(x, y + r * 0.95);
  ctx.lineTo(x + r * 0.35, y + r * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f0d47a';
  ctx.fillRect(x - r * 0.5, y + r * 1.05, r * 0.28, r * 0.08);
  // v7 uniform detail: a second rank bar and a gold service star on the
  // opposite shoulder, plus collar pins.
  ctx.fillStyle = '#f0d47a';
  ctx.fillRect(x - r * 0.5, y + r * 1.18, r * 0.28, r * 0.05);
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(x + r * 0.78, y + r * 1.12, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c8d4ff';
  ctx.beginPath();
  ctx.arc(x - r * 0.2, y + r * 0.82, r * 0.045, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + r * 0.2, y + r * 0.82, r * 0.045, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c8d4ff';
  ctx.font = `bold ${Math.max(8, r * 0.18)}px monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ILYA', x + r * 0.45, y + r * 1.1);
  // Neck with a shadow under the chin.
  ctx.fillStyle = '#dfa878';
  ctx.fillRect(x - r * 0.22, y + r * 0.45, r * 0.44, r * 0.45);
  ctx.fillStyle = 'rgba(120, 60, 30, 0.35)';
  ctx.fillRect(x - r * 0.22, y + r * 0.45, r * 0.44, r * 0.12);
  // Face: oval, shaded skin.
  const fg = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r * 1.05);
  fg.addColorStop(0, '#ffe3c0');
  fg.addColorStop(0.6, '#eec39a');
  fg.addColorStop(1, '#cf9a6a');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.05, r * 0.82, r * 0.95, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30, 20, 12, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Cheek shading.
  ctx.fillStyle = 'rgba(180, 100, 60, 0.18)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.5, y + r * 0.15, r * 0.22, r * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + r * 0.5, y + r * 0.15, r * 0.22, r * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  ctx.fillStyle = '#e0aa7a';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.82, y, r * 0.1, r * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + r * 0.82, y, r * 0.1, r * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  // Hair: volume over the crown, side strands, in the crew colour.
  ctx.fillStyle = color || '#8fa8e8';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.85, y - r * 0.15);
  ctx.quadraticCurveTo(x - r * 0.95, y - r * 1.05, x, y - r * 1.0);
  ctx.quadraticCurveTo(x + r * 0.95, y - r * 1.05, x + r * 0.85, y - r * 0.15);
  ctx.quadraticCurveTo(x + r * 0.6, y - r * 0.55, x + r * 0.35, y - r * 0.6);
  ctx.quadraticCurveTo(x, y - r * 0.75, x - r * 0.35, y - r * 0.6);
  ctx.quadraticCurveTo(x - r * 0.6, y - r * 0.55, x - r * 0.85, y - r * 0.15);
  ctx.fill();
  // Hair strands.
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.lineWidth = 1.2;
  for (const [sx0, sx1] of [[-0.5, -0.55], [0, -0.05], [0.5, 0.55]]) {
    ctx.beginPath();
    ctx.moveTo(x + sx0 * r, y - r * 0.95);
    ctx.quadraticCurveTo(x + sx1 * r, y - r * 0.7, x + sx0 * r * 0.9, y - r * 0.55);
    ctx.stroke();
  }
  // v7: fine highlight strands catching the light, and a soft shadow
  // under the hairline so the crown sits on the face.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 0.9;
  for (const [sx0, sx1] of [[-0.3, -0.35], [0.2, 0.15], [0.62, 0.58]]) {
    ctx.beginPath();
    ctx.moveTo(x + sx0 * r, y - r * 0.92);
    ctx.quadraticCurveTo(x + sx1 * r, y - r * 0.68, x + sx0 * r * 0.9, y - r * 0.52);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(90, 50, 25, 0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.58, r * 0.55, r * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  // Brows.
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = r * 0.05;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y - r * 0.32);
  ctx.quadraticCurveTo(x - r * 0.38, y - r * 0.38, x - r * 0.2, y - r * 0.32);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + r * 0.2, y - r * 0.32);
  ctx.quadraticCurveTo(x + r * 0.38, y - r * 0.38, x + r * 0.55, y - r * 0.32);
  ctx.stroke();
  // Eyes: proportioned — white, iris, pupil, catchlight, lash line.
  for (const ex of [-r * 0.38, r * 0.38]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(x + ex, y - r * 0.12, r * 0.2, r * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a6a9a';
    ctx.beginPath();
    ctx.arc(x + ex, y - r * 0.12, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14101f';
    ctx.beginPath();
    ctx.arc(x + ex, y - r * 0.12, r * 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + ex + r * 0.035, y - r * 0.16, r * 0.025, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2a1a10';
    ctx.lineWidth = r * 0.04;
    ctx.beginPath();
    ctx.moveTo(x + ex - r * 0.2, y - r * 0.22);
    ctx.quadraticCurveTo(x + ex, y - r * 0.28, x + ex + r * 0.2, y - r * 0.22);
    ctx.stroke();
  }
  // Nose: shading line and tip.
  ctx.strokeStyle = 'rgba(140, 80, 40, 0.6)';
  ctx.lineWidth = r * 0.045;
  ctx.beginPath();
  ctx.moveTo(x + r * 0.05, y - r * 0.05);
  ctx.quadraticCurveTo(x - r * 0.02, y + r * 0.2, x - r * 0.06, y + r * 0.32);
  ctx.stroke();
  ctx.fillStyle = 'rgba(140, 80, 40, 0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.34, r * 0.09, r * 0.05, 0, 0, Math.PI * 2);
  ctx.fill();
  // Lips by mood: smile / flat / tired frown.
  ctx.strokeStyle = '#7a3428';
  ctx.lineWidth = r * 0.05;
  ctx.beginPath();
  if (mood === 2) ctx.arc(x, y + r * 0.42, r * 0.28, 0.15 * Math.PI, 0.85 * Math.PI);
  else if (mood === 0) {
    ctx.moveTo(x - r * 0.24, y + r * 0.62);
    ctx.quadraticCurveTo(x, y + r * 0.5, x + r * 0.24, y + r * 0.62);
  } else {
    ctx.moveTo(x - r * 0.24, y + r * 0.55);
    ctx.lineTo(x + r * 0.24, y + r * 0.55);
  }
  ctx.stroke();
  // Smile lines, or tired shadow under the eyes.
  if (mood === 2) {
    ctx.strokeStyle = 'rgba(140, 80, 40, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x - r * 0.6, y + r * 0.2, r * 0.12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + r * 0.6, y + r * 0.2, r * 0.12, 0, Math.PI * 2);
    ctx.stroke();
  } else if (mood === 0) {
    ctx.fillStyle = 'rgba(90, 50, 30, 0.25)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.38, y + r * 0.02, r * 0.16, r * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + r * 0.38, y + r * 0.02, r * 0.16, r * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
function drawPortrait(ctx, world) {
  if (world.phase !== 'playing' || world.encounter !== null || world.draft !== null
    || world.marketOpen || world.cardsOpen) return; // events are fine: the
  // portrait sits top-left (y 150..282) and the event panel is bottom-left
  const x = 14;
  const y = 150;
  const w = 224;
  const h = 132;
  // Dark glass panel with a soft teal edge.
  const pg = ctx.createLinearGradient(x, y, x, y + h);
  pg.addColorStop(0, 'rgba(16, 22, 40, 0.92)');
  pg.addColorStop(1, 'rgba(5, 8, 18, 0.85)');
  ctx.fillStyle = pg;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(143, 232, 221, 0.45)';
  ctx.lineWidth = 1.5;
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
  ctx.fillText(mood === 2 ? 'Mood: bright' : mood === 0 ? 'Mood: low — hull/fuel' : 'Mood: steady', x + 96, y + 72);
  ctx.fillText(`Needs: Rest ${Math.round(world.needs.ilya.value)}`, x + 96, y + 90);
  const xp = world.crew.ilya.xp % CREW_XP_PER_LEVEL;
  ctx.fillStyle = '#f0d47a';
  ctx.fillText(`XP ${'●'.repeat(xp)}${'○'.repeat(CREW_XP_PER_LEVEL - xp)} · “the tide is with us”`, x + 14, y + 116);
  ctx.textAlign = 'center';
}


function drawMiniCard(ctx, x, y, w, h, card, entry, index, selected) {
  const up = entry?.up === true;
  const cost = card.cost;
  // Cream card with a soft gradient body, thin dark border, rarity band.
  const cg = ctx.createLinearGradient(x, y, x, y + h);
  cg.addColorStop(0, selected ? '#fff8dc' : '#fdf6e3');
  cg.addColorStop(1, selected ? '#f0d47a' : '#e8ddc0');
  ctx.fillStyle = cg;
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
  // Cost medallion: dark disc with a gold number.
  celDisc(ctx, x + 16, y + 16, 11, '#2a2438', '#14101f', '#4a4458', 1.5);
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
  // v7 card finish: a rarity gem in the top corner and fine corner
  // rivets, so the card reads as a machined plate, not a flat tile.
  ctx.fillStyle = RARITY_COLOR[card.rarity] || '#c8d4ff';
  ctx.beginPath();
  ctx.arc(x + w - 12, y + 12, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 16, 31, 0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(42, 36, 56, 0.55)';
  for (const [rx, ry] of [[8, h - 8], [w - 8, h - 8]]) {
    ctx.beginPath();
    ctx.arc(x + rx, y + ry, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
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
    || world.anomaly !== null || world.techOpen || world.logbookOpen
    || world.encounter !== null || world.marketOpen || world.cardsOpen) return;
  const hand = world.cards.hand;
  if (hand.length === 0) return;
  const cw = 168;
  const ch = 96;
  const gap = 10;
  const total = hand.length * cw + (hand.length - 1) * gap;
  const x0 = (VIEW_W - total) / 2;
  // v10: in the cockpit the dashboard owns the bottom of the screen, so
  // the hand rides just above it (bottom at DASH_TOP - 8) instead of
  // covering the dials, the radar and the ATTACK button.
  const bottom = world.viewMode === 'chase' ? VIEW_H : COCKPIT.DASH_TOP - 8;
  const y = bottom - ch - 34;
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
  // Realistic small craft: gradient hulls, lit windows, container stripes.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = 0.85;
  const hullGrad = (c1, c2) => {
    const g = ctx.createLinearGradient(0, -size * 0.4, 0, size * 0.4);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    return g;
  };
  if (kind === 'liner') {
    ctx.fillStyle = hullGrad('#f4f6ff', '#8a94a8');
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(-size, size * 0.28);
    ctx.lineTo(-size * 0.7, 0);
    ctx.lineTo(-size, -size * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(12, 14, 24, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Row of lit passenger windows.
    ctx.fillStyle = '#ffd94d';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(-size * 0.4 + i * size * 0.3, 0, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'freighter') {
    ctx.fillStyle = hullGrad('#d8c49a', '#7a6a48');
    ctx.fillRect(-size, -size * 0.3, size * 2, size * 0.6);
    ctx.strokeStyle = 'rgba(12, 14, 24, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-size, -size * 0.3, size * 2, size * 0.6);
    // Shaded container blocks.
    ctx.fillStyle = '#b84a30';
    ctx.fillRect(-size * 0.5, -size * 0.3, size * 0.4, size * 0.6);
    ctx.fillStyle = '#3a8a80';
    ctx.fillRect(size * 0.1, -size * 0.3, size * 0.4, size * 0.6);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(-size * 0.5, -size * 0.3, size * 0.4, size * 0.12);
    ctx.fillRect(size * 0.1, -size * 0.3, size * 0.4, size * 0.12);
    ctx.fillStyle = '#f0d47a';
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(size * 0.7, size * 0.25);
    ctx.lineTo(size * 0.7, -size * 0.25);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'warship') {
    ctx.fillStyle = hullGrad('#7a7688', '#2e2c38');
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(size * 0.4, size * 0.3);
    ctx.lineTo(-size * 0.8, size * 0.35);
    ctx.lineTo(-size, 0);
    ctx.lineTo(-size * 0.8, -size * 0.35);
    ctx.lineTo(size * 0.4, -size * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(12, 14, 24, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Turret + red running light.
    ctx.fillStyle = '#ff6b5e';
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.3);
    ctx.lineTo(size * 0.3, 0);
    ctx.lineTo(0, size * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(size * 0.6, 0, 1.6, 0, Math.PI * 2);
    ctx.fill();
  } else { // patrol
    ctx.fillStyle = hullGrad('#bfe0ff', '#4a6a9a');
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(-size * 0.7, size * 0.5);
    ctx.lineTo(-size * 0.4, 0);
    ctx.lineTo(-size * 0.7, -size * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(12, 14, 24, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();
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
  // Accretion disc: a glowing gradient ellipse, fading outward.
  const disc = ctx.createRadialGradient(sx, sy, r * 0.4, sx, sy, r * 1.7);
  disc.addColorStop(0, 'rgba(255, 180, 60, 0.9)');
  disc.addColorStop(0.5, 'rgba(255, 120, 40, 0.45)');
  disc.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.ellipse(sx, sy, r * 1.7, r * 0.55, -0.2, 0, Math.PI * 2);
  ctx.fill();
  // Bright approaching side (doppler beaming) and the thin photon ring.
  ctx.strokeStyle = 'rgba(255, 220, 140, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(sx, sy, r * 1.35, r * 0.45, -0.2, Math.PI * 0.9, Math.PI * 1.6);
  ctx.stroke();
  // Light-bending arcs above and below the hole.
  ctx.strokeStyle = 'rgba(255, 217, 77, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy - r * 0.4, r * 1.1, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sx, sy + r * 0.4, r * 1.1, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  // The hole itself: black disc with a bright photon rim.
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.9)';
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
  // Twin beams sweep with the mission clock (deterministic), fading
  // from bright at the star to nothing at the beam's end.
  const beamAngle = world.time * PULSAR.beamSpeed;
  for (const dir of [beamAngle, beamAngle + Math.PI]) {
    const bx = sx + Math.cos(dir) * PULSAR.beamLen * zoom;
    const by = sy + Math.sin(dir) * PULSAR.beamLen * zoom;
    const bg = ctx.createLinearGradient(sx, sy, bx, by);
    bg.addColorStop(0, 'rgba(168, 232, 240, 0.5)');
    bg.addColorStop(1, 'rgba(168, 232, 240, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(dir - 0.05) * PULSAR.beamLen * zoom, sy + Math.sin(dir - 0.05) * PULSAR.beamLen * zoom);
    ctx.lineTo(sx + Math.cos(dir + 0.05) * PULSAR.beamLen * zoom, sy + Math.sin(dir + 0.05) * PULSAR.beamLen * zoom);
    ctx.closePath();
    ctx.fill();
  }
  // The star itself: a glowing white-blue core.
  const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 1.8);
  sg.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  sg.addColorStop(0.4, 'rgba(200, 230, 255, 0.5)');
  sg.addColorStop(1, 'rgba(200, 230, 255, 0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 1.8, 0, Math.PI * 2);
  ctx.fill();
  celDisc(ctx, sx, sy, r, '#e8f4ff', '#5d7fd4', '#ffffff', 2);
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
      const hg = ctx.createLinearGradient(-r * 1.4, 0, r * 1.4, 0);
      hg.addColorStop(0, '#6a7088');
      hg.addColorStop(0.5, '#9aa0b8');
      hg.addColorStop(1, '#4a5068');
      ctx.fillStyle = hg;
      ctx.fillRect(-r * 1.4, -r * 0.4, r * 1.1, r * 0.8);
      ctx.fillRect(r * 0.3, -r * 0.4, r * 1.1, r * 0.8);
      inkStroke(ctx, 2);
      ctx.strokeRect(-r * 1.4, -r * 0.4, r * 1.1, r * 0.8);
      ctx.strokeRect(r * 0.3, -r * 0.4, r * 1.1, r * 0.8);
      // Panel seams on the wreck plates.
      ctx.strokeStyle = 'rgba(20, 22, 36, 0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, -r * 0.4);
      ctx.lineTo(-r * 0.9, r * 0.4);
      ctx.moveTo(r * 0.8, -r * 0.4);
      ctx.lineTo(r * 0.8, r * 0.4);
      ctx.stroke();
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
  // Chart Relay: a lit gold glow on its world, with a payout label — and
  // the colony domes once the relay has grown into a colony.
  if (world.relay) {
    const p = world.planets.find((pl) => pl.id === world.relay.planetId);
    if (p) {
      const sx = (p.x - camX) * zoom + VIEW_W / 2;
      const sy = (p.y - camY) * zoom + VIEW_H / 2;
      if (sx > -160 && sx < VIEW_W + 160 && sy > -160 && sy < VIEW_H + 160) {
        // Glow on the planet's left edge (top of the disc hides
        // behind the HUD in the 3x cover shot) with the label above it.
        starburst(ctx, sx - p.size * zoom - 26, sy, 16, 6, '#f0d47a', true);
        const relayLabel = world.colony
          ? `★ COLONY Lv${world.colony.level} +${RELAY_TRICKLE * world.colony.level}cr/Sol`
          : '★ CHART RELAY +15cr/Sol';
        mangaText(ctx, relayLabel, sx - p.size * zoom - 26, sy - 28, 13, '#f0d47a', 'center');
        if (world.colony) {
          // Three lit domes on the planet's lower-left rim.
          for (let i = 0; i < 3; i++) {
            const dx = sx - p.size * zoom * 0.55 + i * 16 * zoom;
            const dy = sy + p.size * zoom * 0.78;
            ctx.fillStyle = '#f0d47a';
            ctx.beginPath();
            ctx.arc(dx, dy, 5 * zoom, Math.PI, 0);
            ctx.fill();
            ctx.fillStyle = '#fff0a8';
            ctx.beginPath();
            ctx.arc(dx, dy, 2 * zoom, Math.PI, 0);
            ctx.fill();
          }
        }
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

// Wreck sites: broken hulls adrift, gold while salvageable (Z), grey once
// their blueprint has been recovered.
function drawWrecks(ctx, world, camX, camY, zoom) {
  for (const w of world.wrecks || []) {
    const sx = (w.x - camX) * zoom + VIEW_W / 2;
    const sy = (w.y - camY) * zoom + VIEW_H / 2;
    if (sx < -80 || sx > VIEW_W + 80 || sy < -80 || sy > VIEW_H + 80) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(0.4);
    ctx.fillStyle = w.salvaged ? '#5d6a8a' : '#c9a86a';
    ctx.fillRect(-14, -4, 12, 8);
    ctx.fillRect(4, -4, 12, 8);
    ctx.strokeStyle = 'rgba(12, 14, 24, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-14, -4, 12, 8);
    ctx.strokeRect(4, -4, 12, 8);
    ctx.restore();
    if (!w.salvaged) {
      ctx.fillStyle = '#ff6b5e';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    mangaText(ctx, w.salvaged ? `✓ ${w.name}` : `${w.name} — Z to salvage`, sx, sy + 24, 11, w.salvaged ? '#8fe8dd' : '#f0d47a', 'center');
  }
}

function drawHud(ctx, world) {
  // Six-row top bar: row 1 title/objective + CHART CLOCK + fuel/hull,
  // row 2 all seven resources + credits / score / sol / Echoes / discoveries
  // / worlds, row 3 crew faces + market ticker + deck info, row 4 the v5
  // systems strip (streak / fragments / power / relay / beacons), row 5
  // the v6 systems strip (colony / guild / tech / blueprints / drones /
  // medals / best price / refinery), row 6 the v7 strip (oxygen / heat /
  // difficulty / livery / daily contract / clue web).
  const deadline = diffDeadlineSols(world);
  const pg = ctx.createLinearGradient(0, 0, 0, 158);
  pg.addColorStop(0, 'rgba(12, 16, 32, 0.92)');
  pg.addColorStop(1, 'rgba(5, 8, 18, 0.82)');
  ctx.fillStyle = pg;
  ctx.fillRect(0, 0, VIEW_W, 158);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 158, VIEW_W, 2);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 17px monospace';
  ctx.fillText('THE RUST TIDE', 14, 18);
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '12px monospace';
  ctx.fillText(objectiveLine(world), 14, 38);

  // CHART CLOCK — the loud countdown: big, gold, unmissable, top-centre.
  const solsLeft = deadline - solOf(world) + 1;
  mangaText(ctx, `⏰ CHART CLOCK · SOL ${solOf(world)}/${deadline} · ${solsLeft} SOLS LEFT`, VIEW_W / 2, 20, 17, '#ffd94d', 'center');

  const fuelColor = world.ship.fuel < 25 ? '#ff6b5e' : '#7fd4ff';
  const hullColor = world.ship.hull < 30 ? '#ff6b5e' : '#8fe8dd';
  const shieldColor = (world.shield ?? 0) < 8 ? '#ff6b5e' : '#c78bff';
  bar(ctx, 940, 8, 150, 13, world.ship.fuel / fuelMax(world), fuelColor, 'FUEL', `${Math.round(world.ship.fuel)}/${fuelMax(world)}`);
  bar(ctx, 940, 24, 150, 13, world.ship.hull / hullMax(world), hullColor, 'HULL', `${Math.round(world.ship.hull)}/${hullMax(world)}`);
  // v9: the rechargeable shield sits under the hull bar.
  bar(ctx, 940, 40, 150, 13, (world.shield ?? 0) / shieldMax(), shieldColor, 'SHLD', `${Math.round(world.shield ?? 0)}/${shieldMax()}`);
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
  row2.push({ text: `SOL ${solOf(world)}/${deadline}`, color: '#ffb347' });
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
  // v8: the growth rule lives here too — size tier, ships eaten, bounties.
  // v9: the gun lives here — weapon and kills. (The shield is NOT repeated
  // here: its bar already sits in row 1, and the line ran past the right
  // edge with it in. 11px keeps the worst case — LEVIATHAN + MOTH RUN
  // CAUGHT +150cr — inside 1280px.)
  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = '#f0d47a';
  ctx.fillText(
    `STREAK ×${world.streak}   FRAG ${world.fragments}/3   PWR ${world.powerRoute} (Y)   RELAY ${world.relay ? '★ ' + world.relay.name + ' +15cr/Sol' : '— (G to plant)'}   BEACONS ${world.beacons.length}/3 (J)   ${world.mothCaught ? '☄ MOTH RUN CAUGHT +150cr' : world.mothRun !== null ? '☄ MOTH RUN LIVE' : '☄ MOTH RUN —'}   SIZE ${sizeTierName(world)} · EATEN ${world.eaten} · BOUNTY ${world.bounties}   GUN ${weaponName(world)} · KILLS ${world.kills ?? 0}`,
    14, 110,
  );

  // Row 5 (v6): colony, Guild standing, tech, blueprints, drones, medals,
  // best per-world price, refinery — the breadth systems at a glance.
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f0d47a';
  const colonyText = colonyLine(world);
  ctx.fillText(colonyText, 14, 132);
  let r5x = 14 + ctx.measureText(colonyText).width + 24;
  ctx.fillStyle = '#8fe8dd';
  const guildText = guildLine(world);
  ctx.fillText(guildText, r5x, 132);
  r5x += ctx.measureText(guildText).width + 24;
  ctx.fillStyle = '#e8eeff';
  const r5mid = `TECH ${(world.techOwned || []).length}/6 · ${blueprintLine(world)} · DRONES ${world.droneFormation} ×${world.drones || 0} · MEDALS ${medalCount(world)}/20`;
  ctx.fillText(r5mid, r5x, 132);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffb347';
  const r5right = `${world.priceBoost ? `BEST ${world.priceBoost.key.toUpperCase()} ×1.8 · ` : ''}${refineryLine(world)}`;
  ctx.fillText(r5right, VIEW_W - 14, 132);
  ctx.textAlign = 'left';

  // Row 6 (v7): oxygen + heat gauges as text, difficulty, livery, the
  // daily contract and the clue web — the new systems at a glance.
  // v8: mining, warp jumps, rescues and Pip ride along.
  ctx.font = 'bold 11px monospace';
  const o2Color = (world.oxygen ?? 100) < 25 ? '#ff6b5e' : '#7fd4ff';
  const heatColor = (world.heat ?? 0) > 80 ? '#ff6b5e' : (world.heat ?? 0) > 50 ? '#ffb347' : '#ff9a70';
  const cluesSolved = (world.clues || []).filter((c) => c.solved).length;
  ctx.fillStyle = o2Color;
  const r6left = `O2 ${Math.round(world.oxygen ?? 100)}%`;
  ctx.fillText(r6left, 14, 152);
  let r6x = 14 + ctx.measureText(r6left).width + 20;
  ctx.fillStyle = heatColor;
  const r6heat = `HEAT ${Math.round(world.heat ?? 0)}°`;
  ctx.fillText(r6heat, r6x, 152);
  r6x += ctx.measureText(r6heat).width + 20;
  ctx.fillStyle = '#c8d4ff';
  // v8: compact row 6 — the full difficulty/livery/daily words plus the new
  // stats run under the log panel (x 930), so the difficulty is bare, the
  // livery is one word, the daily is short, and the v8 tail is abbreviated.
  const r6mid = `${difficultyDef(world).name} · ${difficultyDef(world).sols} SOLS · ${liveryOf(world).name.split(' ')[0]} (K) · DAILY ${world.daily.done ? '✓ DONE' : world.daily.targetName} +${world.daily.reward}cr · CLUES ${cluesSolved}/9${world.triangulated ? ' · TRIANGULATED ✓' : ''} · MINE ${world.mined} · WARP ${world.gatesUsed} · RESC ${world.rescues} · PIP ${world.pet?.level ?? 1}`;
  ctx.fillText(r6mid, r6x, 152);
  ctx.textAlign = 'left';

  // MOTH RUN banner: the timed comet chase, big and gold under the HUD.
  if (world.mothRun !== null && !world.mothCaught) {
    const left = Math.max(0, Math.ceil(world.mothRun.until - world.time));
    ctx.fillStyle = 'rgba(240, 212, 122, 0.92)';
    ctx.fillRect(0, 158, VIEW_W, 24);
    ctx.fillStyle = '#101018';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`☄ MOTH RUN — CATCH THE COMET MOTH · ${left}s LEFT · +150 CR ☄`, VIEW_W / 2, 170);
    ctx.textAlign = 'left';
  }

  if (world.flare.state !== 'quiet') {
    const warn = world.flare.state === 'warning';
    ctx.fillStyle = warn ? 'rgba(255, 170, 40, 0.9)' : 'rgba(255, 80, 50, 0.9)';
    const fy = world.mothRun !== null && !world.mothCaught ? 182 : 158;
    ctx.fillRect(0, fy, VIEW_W, 24);
    ctx.fillStyle = '#101018';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      warn ? '⚠ SOLAR FLARE INCOMING — SHELTER WITHIN 300 OF THE SUN ⚠' : '☀ SOLAR FLARE ACTIVE — HULL TAKING DAMAGE OUTSIDE THE SHIELD ☀',
      VIEW_W / 2, fy + 12,
    );
  }

  // v7 warnings: oxygen low and heat high get their own banner line, like
  // the flare — the second clock must be loud, not a quiet number.
  if ((world.oxygen ?? 100) < 25 || (world.heat ?? 0) > 80) {
    const warnY = (world.mothRun !== null && !world.mothCaught ? 182 : 158)
      + (world.flare.state !== 'quiet' ? 24 : 0);
    ctx.fillStyle = (world.oxygen ?? 100) < 25 ? 'rgba(127, 212, 255, 0.92)' : 'rgba(255, 154, 112, 0.92)';
    ctx.fillRect(0, warnY, VIEW_W, 24);
    ctx.fillStyle = '#101018';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      (world.oxygen ?? 100) < 25
        ? `⚠ OXYGEN ${Math.round(world.oxygen)}% — DOCK AT THE STATION TO REFILL ⚠`
        : `⚠ HEAT ${Math.round(world.heat)}° — FLY AWAY FROM THE SUN OR DOCK TO VENT ⚠`,
      VIEW_W / 2, warnY + 12,
    );
    ctx.textAlign = 'left';
  }

  if (world.toast && world.time < world.toast.until) {
    ctx.font = 'bold 15px monospace';
    const w = ctx.measureText(world.toast.text).width + 28;
    ctx.fillStyle = 'rgba(5, 8, 18, 0.8)';
    roundRect(ctx, (VIEW_W - w) / 2, 190, w, 30, 6);
    ctx.fill();
    inkStroke(ctx, 2.5);
    ctx.stroke();
    ctx.fillStyle = '#8fe8dd';
    ctx.textAlign = 'center';
    ctx.fillText(world.toast.text, VIEW_W / 2, 205);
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
    ctx.fillText('STATION UPGRADES — press 1-7:  T = market & rooms · S = shipyard', 26, y + 12);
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
  const y = 152; // below the 5-row HUD (140) + banners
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
  let hint = 'WASD thrust · SPACE · E scan · SHIFT / ATTACK fire · M map · T market · G relay · J beacon · Y power · 1-5 card · H help · I tech · L log · O drones · Q refine · Z salvage · S shipyard · X drill';
  if (world.event !== null) hint = 'Press 1 or 2 to choose';
  else if (near && !near.planet.surveyed && world.scan === null) {
    hint = `Press E to scan ${near.planet.name} — ${near.planet.kind}${near.planet.echo ? ' ♪ ECHO here' : ''}${world.prey?.length ? ' · a ship is near — ram it to eat it' : ''}`;
  } else if (world.scan !== null) {
    hint = 'Hold position — scan in progress…';
  } else if (nearStation(world)) {
    hint = 'Docked at home station — refuelling + repairs · press 1-7 for upgrades · T for market & rooms · S for shipyard';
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
  ctx.fillText('HOLO TABLE — THE RUST TIDE', cx, 36);
  ctx.font = '13px monospace';
  ctx.fillStyle = '#c8d4ff';
  ctx.fillText('Twenty worlds · two asteroid belts · drift mines · one station · ♪ = Echo · ☄ = Comet Moth · ● = black hole · ✦ = pulsar · press M to return to the cockpit', cx, 56);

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
      const relayLabel = world.colony
        ? `★ COLONY ${rp.name} Lv${world.colony.level} +${RELAY_TRICKLE * world.colony.level}cr/Sol`
        : `★ CHART RELAY ${rp.name} +15cr/Sol`;
      // Above the planet: the name/kind lines sit below it (py-3/py+10),
      // so a label at ry+26 would strike through them.
      ctx.fillText(relayLabel, rx, ry - 22);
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
  // Wreck sites on the map (gold while salvageable, grey once done).
  for (const w of world.wrecks || []) {
    const [wx, wy] = toMap(w.x, w.y);
    ctx.fillStyle = w.salvaged ? '#5d6a8a' : '#f0d47a';
    ctx.font = '11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${w.salvaged ? '✓' : '✚'} ${w.name}`, wx + 7, wy + 4);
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
  // v8 markers: warp gates, prey ships, rescue pod, the trader, Pip.
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  for (const g of WARP_GATES) {
    const [gx, gy] = toMap(g.x, g.y);
    ctx.strokeStyle = '#9be8ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(gx, gy, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#9be8ff';
    ctx.fillText(`WARP ${g.name}`, gx + 10, gy + 4);
  }
  for (const prey of world.prey || []) {
    const [px2, py2] = toMap(prey.x, prey.y);
    ctx.fillStyle = prey.kind === 'patrol' ? '#ff6b5e' : '#f0d47a';
    ctx.beginPath();
    ctx.moveTo(px2 + 5, py2);
    ctx.lineTo(px2 - 4, py2 + 3);
    ctx.lineTo(px2 - 4, py2 - 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillText(prey.name, px2 + 8, py2 + 4);
  }
  if (world.rescuePod) {
    const [rx2, ry2] = toMap(world.rescuePod.x, world.rescuePod.y);
    ctx.fillStyle = '#8fe8dd';
    ctx.fillText('SOS RESCUE POD', rx2 + 8, ry2 + 4);
  }
  const [trX, trY] = toMap(world.trader.x, world.trader.y);
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('◆ THE GILDED MOTH (black market)', trX + 8, trY + 4);
  const [pipX, pipY] = toMap(world.pet.x, world.pet.y);
  ctx.fillStyle = '#9be8ff';
  ctx.fillText(`PIP Lv${world.pet.level}`, pipX + 6, pipY - 6);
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
  ctx.fillText('YOU — SS RUST TIDE', shX + 12, shY + 4);

  ctx.textAlign = 'left';
  ctx.font = '12px monospace';
  ctx.fillStyle = '#c8d4ff';
  const priceLine = RESOURCES.map((r) => `${r.label} ${marketPrice(world, r.key)}`).join(' · ');
  ctx.fillText(`FUEL ${Math.round(world.ship.fuel)}%   HULL ${Math.round(world.ship.hull)}%   WORLDS ${world.surveyedCount}/20   ♪ ECHO ${world.echoShards}/9   ◆ ${world.credits} cr   SCORE ${scoreOf(world)}   SOL ${solOf(world)}/${diffDeadlineSols(world)}   GUILD ${world.guildRep}   TECH ${(world.techOwned || []).length}/6   BLUEPRINTS ${(world.blueprints || []).length}/3`, 24, VIEW_H - 48);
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
  const panelH = 140 + wrapped.length * 26;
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
    ctx.fillText(line, panelCx, 272 + i * 26);
  });
}

// --- v6 panels: title scene, help screen, tech tree, logbook, anomaly ---
function drawTitleScreen(ctx, world) {
  // The title screen is a scene, not a panel: a giant planet on the
  // right, the detailed ship crossing it, the logo treatment, and two
  // buttons — the tutorial lives on its own screen (H / HOW TO PLAY).
  ctx.fillStyle = 'rgba(3, 5, 12, 0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Giant Ossa-7 on the right: bands + Great Spot + terminator + ring.
  const px = 960;
  const py = 330;
  const pr = 250;
  celDisc(ctx, px, py, pr, '#e8a860', '#8a5a28', '#ffb347', 3);
  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(138, 90, 40, 0.55)';
  for (let i = 0; i < 4; i++) {
    const by = py - pr + (0.2 + i * 0.22) * pr * 2;
    ctx.fillRect(px - pr, by - pr * 0.07, pr * 2, pr * 0.14);
  }
  ctx.fillStyle = '#ff6b3c';
  ctx.beginPath();
  ctx.ellipse(px + pr * 0.3, py + pr * 0.25, pr * 0.34, pr * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.ellipse(px + pr * 0.3, py + pr * 0.25, pr * 0.18, pr * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  const tg = ctx.createRadialGradient(px + pr * 0.7, py + pr * 0.6, pr * 0.1, px + pr * 0.7, py + pr * 0.6, pr * 1.4);
  tg.addColorStop(0, 'rgba(2, 4, 12, 0.55)');
  tg.addColorStop(0.6, 'rgba(2, 4, 12, 0.2)');
  tg.addColorStop(1, 'rgba(2, 4, 12, 0)');
  ctx.fillStyle = tg;
  ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  ctx.restore();
  ctx.strokeStyle = 'rgba(240, 220, 180, 0.6)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(px, py, pr * 1.55, pr * 0.42, -0.3, 0, Math.PI * 2);
  ctx.stroke();
  // Hero ship: the detailed survey vessel, large, crossing the planet.
  drawDetailedShip(ctx, 640, 470, -0.35, 2.4, world, true);
  // Logo treatment: gold gradient, soft shadow, generous tracking.
  const lg = ctx.createLinearGradient(120, 0, 760, 0);
  lg.addColorStop(0, '#ffd94d');
  lg.addColorStop(0.5, '#fff3c4');
  lg.addColorStop(1, '#ffb347');
  ctx.font = 'bold 64px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = lg;
  ctx.fillText('THE RUST TIDE', 120, 130);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('— THE FIRST CHART —', 124, 176);
  ctx.fillStyle = '#dfe8ff';
  ctx.font = '16px monospace';
  ctx.fillText('Recover the 9 Echoes of the First Crew. Survey all 20 worlds.', 124, 216);
  ctx.fillText(`Bring their voices home by Sol ${diffDeadlineSols(world)} — your deck is your ship.`, 124, 242);
  const bestLine = world.bestRun
    ? `Best run: score ${world.bestRun.score} · ${world.bestRun.worlds}/20 worlds · ${world.bestRun.echoes}/9 Echoes`
    : 'No run yet — your first flight writes the record';
  ctx.fillStyle = '#f0d47a';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(bestLine, 124, 282);
  // v7: difficulty, livery and the daily contract on the title — the run
  // is configured before it starts, and the day's contract is visible.
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(`${difficultyLine(world)}  —  press 1 EASY · 2 STANDARD · 3 HARD`, 124, 314);
  ctx.fillStyle = '#8fe8dd';
  ctx.font = '15px monospace';
  ctx.fillText(`LIVERY: ${liveryOf(world).name} — K repaints the ship in flight`, 124, 340);
  ctx.fillStyle = '#c8d4ff';
  ctx.fillText(`${dailyLine(world)}  ·  O2 100% · heat vents at the station`, 124, 366);
  // Buttons: START MISSION (click the button, or Enter/Space) and
  // HOW TO PLAY (H / click). Big, separated rects — on a phone the
  // 1280x720 canvas is tiny, so the buttons must be large and far apart:
  // the old stacked layout let one finger tap open the tutorial instead
  // of launching. Rects must match TITLE_START / TITLE_HELP in main.js.
  ctx.fillStyle = 'rgba(240, 212, 122, 0.92)';
  roundRect(ctx, 120, 530, 520, 76, 10);
  ctx.fill();
  ctx.fillStyle = '#101018';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('▶  START MISSION', 380, 569);
  ctx.fillStyle = 'rgba(5, 8, 18, 0.75)';
  roundRect(ctx, 120, 626, 520, 60, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(143, 232, 221, 0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('HOW TO PLAY  (H)', 380, 657);
  ctx.textAlign = 'left';
}

function drawHelpScreen(ctx, world) {
  // The tutorial on its own screen: it never covers the title anymore.
  ctx.fillStyle = 'rgba(3, 5, 12, 0.8)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const px = 190;
  const py = 70;
  const pw = 900;
  const ph = 580;
  const pg = ctx.createLinearGradient(px, py, px, py + ph);
  pg.addColorStop(0, 'rgba(16, 22, 40, 0.97)');
  pg.addColorStop(1, 'rgba(5, 8, 18, 0.95)');
  ctx.fillStyle = pg;
  roundRect(ctx, px, py, pw, ph, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(143, 232, 221, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f0d47a';
  ctx.font = 'bold 30px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HOW TO PLAY', VIEW_W / 2, py + 40);
  const lines = [
    'MISSION — recover the 9 Echoes of the First Crew, survey all 20 worlds,',
    'and dock home before the deadline. Hull 0, fuel 0, oxygen 0, or the deadline ends the run.',
    '',
    'WASD / arrows — thrust & steer      SPACE — brake      Click — mark a target',
    'VIEW button / tap the radar scope — cockpit view ↔ top-down chase view',
    'E — scan a world up close      M — system map      P — pause      R — restart',
    'T — market & rooms (at station)      F — pulse (once per run)',
    'G — plant Chart Relay on a surveyed world      J — drop a named beacon',
    'Y — route power (ENGINE / SHIELD / SCANNER)      O — drone formation',
    'Q — refine at the station      Z — salvage a wreck      I — tech tree',
    'L — captain’s logbook & medals      C — card collection',
    '1-5 — play a card      X — end turn in combat / drill an asteroid      0 — flee a fight',
    'B — remove a card (station)      N — upgrade a card (station)',
    'K — repaint the ship (livery)      1-3 — difficulty, on the title',
    '1-7 — station upgrades / sell in the market      U — mute      V — volume',
    'S — shipyard at the station (parts & escape pod)',
    '',
    'EAT TO GROW — ram a smaller ship to absorb it: +credits, +resources, and the SS Rust Tide grows.',
    'DART → SKIFF → FRIGATE → CRUISER → LEVIATHAN. Patrols fight back until you outgrow them.',
    'Eating costs 2 fuel. Warp gates jump you across the system (3 fuel). Rescue pods pay 30 cr.',
    'PIP, your pet drone, scoops metal. The Gilded Moth sells cards and alloy — hail it with T.',
    'Each world has its own weather: STORM scans 1.25× slower, DUST 1.1×.',
    '',
    'SYSTEMS — cards & drafts, crew & rooms, market & Guild standing, refinery,',
    'tech tree, blueprints, anomalies, colonies, beacons, MOTH RUN, difficulty,',
    'daily contract, liveries, oxygen & heat, triangulation, shipyard, warp gates,',
    'rescues, Pip, black market, and 20 medals to earn.',
    '',
    'OXYGEN drains in flight, refills docked — at 0 the hull bleeds.',
    'HEAT rises near the sun, vents docked — past 92 the hull cooks.',
    'Three beacons triangulate the route home.',
    '',
    'Press H / Esc or click BACK below to return to the title',
  ];
  ctx.fillStyle = '#dfe8ff';
  ctx.font = '14px monospace';
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, py + 78 + i * 17));
  // BACK button (rect must match HELP_BACK in main.js): the tutorial
  // closes ONLY via this button, H, or Esc — a stray tap on the tutorial
  // no longer closes it, and the tap that opened it can never close it.
  ctx.fillStyle = 'rgba(240, 212, 122, 0.92)';
  roundRect(ctx, 440, 660, 400, 50, 10);
  ctx.fill();
  ctx.fillStyle = '#101018';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('← BACK TO TITLE  (H / Esc)', VIEW_W / 2, 686);
  ctx.textAlign = 'left';
}

function drawTechPanel(ctx, world) {
  if (!world.techOpen || world.phase !== 'playing') return;
  const px = 150;
  const py = 130;
  const pw = 980;
  const ph = 460;
  ctx.fillStyle = 'rgba(3, 5, 12, 0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const pg = ctx.createLinearGradient(px, py, px, py + ph);
  pg.addColorStop(0, 'rgba(16, 22, 40, 0.97)');
  pg.addColorStop(1, 'rgba(5, 8, 18, 0.95)');
  ctx.fillStyle = pg;
  roundRect(ctx, px, py, pw, ph, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(143, 232, 221, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('◆ TECH TREE ◆', VIEW_W / 2, py + 36);
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '14px monospace';
  ctx.fillText('Press 1-6 to research a node · I to close', VIEW_W / 2, py + 66);
  ctx.textAlign = 'left';
  TECH_NODES.forEach((node, i) => {
    const bx = px + 30;
    const by = py + 90 + i * 56;
    const owned = (world.techOwned || []).includes(node.id);
    ctx.fillStyle = owned ? 'rgba(143, 232, 221, 0.16)' : 'rgba(120, 130, 160, 0.08)';
    roundRect(ctx, bx, by, pw - 60, 48, 8);
    ctx.fill();
    ctx.strokeStyle = owned ? 'rgba(143, 232, 221, 0.7)' : 'rgba(120, 130, 160, 0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = owned ? '#8fe8dd' : '#e8eeff';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(`[${i + 1}] ${node.name} — ${node.desc}`, bx + 16, by + 24);
    const costParts = Object.entries(node.cost).map(([k, v]) => (k === 'cr' ? `${v}cr` : `${v} ${k.toUpperCase()}`));
    ctx.fillStyle = owned ? '#8fe8dd' : '#f0d47a';
    ctx.font = '13px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(owned ? 'OWNED ✓' : costParts.join(' + '), bx + pw - 76, by + 24);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#7f8fc9';
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('Each node is a real passive: scan speed, thrust, hull damage, sell prices, discoveries, crew XP.', VIEW_W / 2, py + ph - 18);
  ctx.textAlign = 'left';
}

function drawLogbookPanel(ctx, world) {
  if (!world.logbookOpen || (world.phase !== 'playing' && world.phase !== 'title')) return;
  const px = 150;
  const py = 70;
  const pw = 980;
  const ph = 580;
  ctx.fillStyle = 'rgba(3, 5, 12, 0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const pg = ctx.createLinearGradient(px, py, px, py + ph);
  pg.addColorStop(0, 'rgba(16, 22, 40, 0.97)');
  pg.addColorStop(1, 'rgba(5, 8, 18, 0.95)');
  ctx.fillStyle = pg;
  roundRect(ctx, px, py, pw, ph, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(143, 232, 221, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f0d47a';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('◆ CAPTAIN’S LOGBOOK ◆', VIEW_W / 2, py + 36);
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '14px monospace';
  ctx.fillText('Every entry is priced — the log is the record of the run · L to close', VIEW_W / 2, py + 66);
  // Left: the priced log, latest entries.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('PRICED LOG', px + 30, py + 100);
  ctx.font = '12px monospace';
  world.log.slice(-10).forEach((entry, i) => {
    const text = entry.text.length > 62 ? entry.text.slice(0, 59) + '…' : entry.text; // keep clear of the medals column at px+600
    ctx.fillStyle = '#7f8fc9';
    ctx.fillText(formatTime(entry.t), px + 30, py + 126 + i * 26);
    ctx.fillStyle = '#dfe8ff';
    ctx.fillText(text, px + 86, py + 126 + i * 26);
  });
  // Left, below the log: the CLUE WEB (Outer Wilds-style) — every Echo
  // world leaves one open thread until its clue is solved.
  const clues = world.clues || [];
  const solved = clues.filter((c) => c.solved).length;
  const open = clues.filter((c) => !c.solved);
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`CLUE WEB ${solved}/${clues.length}`, px + 30, py + 400);
  ctx.font = '12px monospace';
  ctx.fillStyle = '#c8d4ff';
  ctx.fillText(open.length === 0 ? 'Every thread is closed — the First Chart is whole.' : `Open threads: ${open.slice(0, 4).map((c) => c.world).join(' · ')}`, px + 30, py + 424);
  open.slice(0, 2).forEach((c, i) => {
    const line = `? ${c.world} — ${c.text}`;
    ctx.fillStyle = '#7f8fc9';
    ctx.fillText(line.length > 62 ? line.slice(0, 59) + '…' : line, px + 30, py + 446 + i * 22);
  });
  // Left, bottom: the crew roster — all three faces, level and need.
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('CREW', px + 30, py + 500);
  const crewColors = { ilya: '#7fd4ff', bex: '#ffb347', mara: '#b5e89a' };
  CREW.forEach((c, i) => {
    const fx = px + 46 + i * 185;
    const fy = py + 530;
    drawCrewFace(ctx, fx, fy, crewMood(world, c.key), crewColors[c.key]);
    ctx.fillStyle = '#e8eeff';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`${c.name} Lv${crewLevel(world, c.key)}`, fx + 14, fy - 4);
    ctx.fillStyle = '#7f8fc9';
    ctx.font = '11px monospace';
    const need = world.needs?.[c.key];
    ctx.fillText(`${c.role} · ${need ? `${need.label} ${Math.round(need.value)}` : ''}`, fx + 14, fy + 12);
  });
  // Right: the medals — twenty now, two name-only columns so they fit.
  const mx = px + 600;
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`MEDALS ${medalCount(world)}/20`, mx, py + 100);
  ctx.font = '12px monospace';
  computeMedals(world).forEach((m, i) => {
    const col = i >= 10 ? 1 : 0;
    const row = i % 10;
    const y = py + 124 + row * 22;
    ctx.fillStyle = m.done ? '#f0d47a' : '#5d6a8a';
    ctx.fillText(`${m.done ? '✓' : '·'} ${m.name}`, mx + col * 195, y);
  });
  // Right, below the medals: the bounty board — three standing contracts,
  // live progress, paid the moment the target is met (v9).
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('BOUNTY BOARD', mx, py + 380);
  ctx.font = '12px monospace';
  bountyBoardDefs().forEach((b, i) => {
    const entry = (world.bountyBoard || []).find((x) => x.id === b.id);
    const prog = bountyProgress(world, b);
    const done = entry?.done === true;
    const line = `${done ? '✓ PAID' : '·'} ${b.text} ${prog}/${b.need} · +${b.reward} cr`;
    ctx.fillStyle = done ? '#f0d47a' : '#dfe8ff';
    ctx.fillText(line, mx, py + 404 + i * 22);
  });
  // Right, bottom: the daily contract and the ship's livery.
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('TODAY', mx, py + 500);
  ctx.font = '12px monospace';
  ctx.fillStyle = '#dfe8ff';
  ctx.fillText(dailyLine(world), mx, py + 524);
  ctx.fillStyle = '#c8d4ff';
  ctx.fillText(`Livery: ${liveryOf(world).name} (K) · ${difficultyLine(world)}`, mx, py + 546);
}

function drawAnomalyPanel(ctx, world) {
  if (world.anomaly === null) return;
  const def = world.anomaly.def;
  const panelW = 660;
  const panelH = 200;
  const px = 60;
  const panelCx = px + panelW / 2;
  const py = 440;
  ctx.fillStyle = 'rgba(3, 5, 12, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const pg = ctx.createLinearGradient(px, py, px, py + panelH);
  pg.addColorStop(0, 'rgba(16, 22, 40, 0.95)');
  pg.addColorStop(1, 'rgba(5, 8, 18, 0.92)');
  ctx.fillStyle = pg;
  roundRect(ctx, px, py, panelW, panelH, 12);
  ctx.fill();
  ctx.strokeStyle = '#8fe8dd';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#8fe8dd';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`◆ ANOMALY — ${def.title} ◆`, panelCx, py + 34);
  ctx.fillStyle = '#dfe8ff';
  ctx.font = '15px monospace';
  const words = def.text.split(' ');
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
  def.choices.forEach((c, i) => {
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

// --- v8: eat-to-grow, warp gates, rescue pods, the trader, Pip, panels ---
function drawPrey(ctx, world, camX, camY, zoom) {
  for (const prey of world.prey || []) {
    const sx = (prey.x - camX) * zoom + VIEW_W / 2;
    const sy = (prey.y - camY) * zoom + VIEW_H / 2;
    if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) continue;
    const def = preyDef(prey.kind);
    const edible = canEat(world, prey);
    const color = def.hostile ? '#ff6b5e' : def.kind === 'freighter' ? '#e8c88a' : '#c8d4ff';
    const r = preyRadius(prey) * zoom;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(prey.angle);
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(12, 14, 24, 0.9)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(-r * 0.7, r * 0.6);
    ctx.lineTo(-r * 0.4, 0);
    ctx.lineTo(-r * 0.7, -r * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(12, 14, 24, 0.85)';
    ctx.beginPath();
    ctx.arc(r * 0.3, 0, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Marker ring: green when edible, red when it will fight back, amber when too big.
    ctx.strokeStyle = edible ? 'rgba(143, 232, 221, 0.9)' : def.hostile ? 'rgba(255, 107, 94, 0.9)' : 'rgba(240, 212, 122, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(sx, sy, r + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const label = prey.fleeing ? `${def.name} · FLEEING` // v9: shot pirates run
      : edible ? `${def.name} · EAT`
      : def.hostile && preySoftened(prey) ? `${def.name} · SOFTENED — EATABLE` // v9: the gun made it edible
      : def.hostile ? `${def.name} · TOO BIG — FIGHTS BACK` : `${def.name} · TOO BIG`;
    ctx.fillStyle = prey.fleeing ? '#8fe8dd' : edible ? '#8fe8dd' : def.hostile ? '#ff6b5e' : '#f0d47a';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, sx, sy - r - 12);
    // v9: a damaged ship shows its hull bar under the label.
    if (prey.hp !== undefined && prey.maxHp !== undefined && prey.hp < prey.maxHp) {
      const bw = Math.max(28, r * 2);
      ctx.fillStyle = 'rgba(12, 14, 24, 0.8)';
      ctx.fillRect(sx - bw / 2, sy + r + 6, bw, 5);
      ctx.fillStyle = prey.hp / prey.maxHp > 0.5 ? '#ffd34d' : '#ff6b5e';
      ctx.fillRect(sx - bw / 2, sy + r + 6, bw * Math.max(0, prey.hp / prey.maxHp), 5);
    }
  }
  // v9: the target reticle — a gold diamond on the ship the gun will hit.
  const target = nearestCombatTarget(world);
  if (target) {
    const sx = (target.x - camX) * zoom + VIEW_W / 2;
    const sy = (target.y - camY) * zoom + VIEW_H / 2;
    if (sx >= -40 && sx <= VIEW_W + 40 && sy >= -40 && sy <= VIEW_H + 40) {
      const r = preyRadius(target) * zoom + 12;
      ctx.strokeStyle = 'rgba(255, 211, 77, 0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r * 0.35, sy - r * 0.35);
      ctx.moveTo(sx + r, sy);
      ctx.lineTo(sx + r * 0.35, sy + r * 0.35);
      ctx.moveTo(sx, sy + r);
      ctx.lineTo(sx - r * 0.35, sy + r * 0.35);
      ctx.moveTo(sx - r, sy);
      ctx.lineTo(sx - r * 0.35, sy - r * 0.35);
      ctx.stroke();
    }
  }
}

// v9: bullets in flight — gold tracers from the player's gun, red ones
// from pirates. A short line along the velocity, plus a bright head.
function drawBullets(ctx, world, camX, camY, zoom) {
  for (const b of world.bullets || []) {
    const sx = (b.x - camX) * zoom + VIEW_W / 2;
    const sy = (b.y - camY) * zoom + VIEW_H / 2;
    if (sx < -30 || sx > VIEW_W + 30 || sy < -30 || sy > VIEW_H + 30) continue;
    const len = Math.hypot(b.vx, b.vy);
    const tx = (b.vx / (len || 1)) * 14 * zoom;
    const ty = (b.vy / (len || 1)) * 14 * zoom;
    ctx.strokeStyle = b.from === 'pirate' ? '#ff6b5e' : '#ffd34d';
    ctx.lineWidth = b.from === 'pirate' ? 2.5 : 3;
    ctx.beginPath();
    ctx.moveTo(sx - tx, sy - ty);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    ctx.fillStyle = b.from === 'pirate' ? '#ffb3ad' : '#fff3c4';
    ctx.beginPath();
    ctx.arc(sx, sy, 2.5 * zoom, 0, Math.PI * 2);
    ctx.fill();
  }
}

// v9: the ATTACK button — big, bottom-right, always visible in flight.
// Gold when the gun is ready, dimmed while it cools down.
function drawAttackButton(ctx, world) {
  const ready = (world.fireCooldown ?? 0) <= 0;
  const { x, y, w, h } = ATTACK_BUTTON;
  ctx.fillStyle = ready ? 'rgba(255, 211, 77, 0.92)' : 'rgba(120, 110, 70, 0.85)';
  ctx.strokeStyle = 'rgba(12, 14, 24, 0.9)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#14161f';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ATTACK', x + w / 2, y + h / 2 - 4);
  ctx.font = 'bold 13px monospace';
  ctx.fillText(ready ? 'Shift / tap to fire' : 'recharging…', x + w / 2, y + h / 2 + 22);
}

function drawWarpGates(ctx, world, camX, camY, zoom) {
  for (const gate of WARP_GATES) {
    const sx = (gate.x - camX) * zoom + VIEW_W / 2;
    const sy = (gate.y - camY) * zoom + VIEW_H / 2;
    if (sx < -120 || sx > VIEW_W + 120 || sy < -120 || sy > VIEW_H + 120) continue;
    const pulse = 0.6 + 0.4 * Math.sin(world.time * 3);
    ctx.strokeStyle = `rgba(155, 232, 255, ${0.5 + 0.4 * pulse})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 6]);
    ctx.lineDashOffset = -world.time * 30;
    ctx.beginPath();
    ctx.arc(sx, sy, 52 * zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = `rgba(155, 232, 255, ${0.12 * pulse})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 52 * zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9be8ff';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`WARP ${gate.name}`, sx, sy - 62 * zoom);
    ctx.fillStyle = 'rgba(155, 232, 255, 0.8)';
    ctx.font = '10px monospace';
    ctx.fillText('fly through to jump', sx, sy + 74 * zoom);
  }
}

function drawRescuePod(ctx, world, camX, camY, zoom) {
  const pod = world.rescuePod;
  if (!pod) return;
  const sx = (pod.x - camX) * zoom + VIEW_W / 2;
  const sy = (pod.y - camY) * zoom + VIEW_H / 2;
  const blink = 0.5 + 0.5 * Math.sin(world.time * 6);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#8fe8dd';
  ctx.strokeStyle = 'rgba(12, 14, 24, 0.9)';
  ctx.lineWidth = 1.5;
  ctx.fillRect(-8 * zoom, -8 * zoom, 16 * zoom, 16 * zoom);
  ctx.strokeRect(-8 * zoom, -8 * zoom, 16 * zoom, 16 * zoom);
  ctx.restore();
  ctx.fillStyle = `rgba(143, 232, 221, ${0.5 + 0.5 * blink})`;
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SOS · RESCUE POD', sx, sy - 20);
}

function drawTrader(ctx, world, camX, camY, zoom) {
  const t = world.trader;
  const sx = (t.x - camX) * zoom + VIEW_W / 2;
  const sy = (t.y - camY) * zoom + VIEW_H / 2;
  if (sx < -160 || sx > VIEW_W + 160 || sy < -160 || sy > VIEW_H + 160) return;
  const a = Math.atan2(world.ship.y - t.y, world.ship.x - t.x);
  // v11: halo + big gold moth wings flapping slowly around the hull.
  const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, 110 * zoom);
  halo.addColorStop(0, 'rgba(255, 217, 77, 0.28)');
  halo.addColorStop(1, 'rgba(255, 217, 77, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sx, sy, 110 * zoom, 0, Math.PI * 2);
  ctx.fill();
  const flap = Math.sin(world.time * 1.5) * 0.3;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(a);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(1, side);
    ctx.rotate(flap * side * 0.5);
    ctx.fillStyle = 'rgba(232, 200, 138, 0.55)';
    ctx.strokeStyle = 'rgba(255, 217, 77, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, -34 * zoom, 34 * zoom, 24 * zoom, side * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -58 * zoom, 20 * zoom, 13 * zoom, side * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#e8c88a';
  ctx.strokeStyle = 'rgba(12, 14, 24, 0.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(42 * zoom, 0);
  ctx.lineTo(-28 * zoom, 22 * zoom);
  ctx.lineTo(-16 * zoom, 0);
  ctx.lineTo(-28 * zoom, -22 * zoom);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(10 * zoom, 0, 6 * zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('★ THE GILDED MOTH — BLACK MARKET ★', sx, sy - 72 * zoom);
  if (world.traderNear) {
    ctx.fillStyle = '#f0d47a';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('press T to trade', sx, sy + 80 * zoom);
  }
}

function drawPet(ctx, world, camX, camY, zoom) {
  const pet = world.pet;
  if (!pet) return;
  const sx = (pet.x - camX) * zoom + VIEW_W / 2;
  const sy = (pet.y - camY) * zoom + VIEW_H / 2;
  // v11: Pip is bigger, with a glow, flapping wings, an eye and an antenna.
  const pr = 11 * zoom;
  const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, pr * 2.6);
  halo.addColorStop(0, 'rgba(155, 232, 255, 0.35)');
  halo.addColorStop(1, 'rgba(155, 232, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sx, sy, pr * 2.6, 0, Math.PI * 2);
  ctx.fill();
  const flap = Math.sin(world.time * 8) * 0.5;
  ctx.save();
  ctx.translate(sx, sy);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(1, side);
    ctx.rotate(flap * side * 0.5);
    ctx.fillStyle = 'rgba(155, 232, 255, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, -pr * 1.1, pr * 0.9, pr * 0.5, side * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#9be8ff';
  ctx.strokeStyle = 'rgba(12, 14, 24, 0.9)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, pr, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0a1220';
  ctx.beginPath();
  ctx.arc(3.5 * zoom, 0, 3 * zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#9be8ff';
  ctx.beginPath();
  ctx.moveTo(0, -pr);
  ctx.lineTo(0, -pr * 1.7);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#9be8ff';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`PIP Lv${pet.level} · PET DRONE`, sx, sy - pr * 2.2 - 6);
}

function drawCustomPanel(ctx, world) {
  if (!world.customOpen) return;
  ctx.fillStyle = 'rgba(3, 5, 12, 0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = 290, y = 60, w = 700, h = 600;
  ctx.fillStyle = 'rgba(10, 14, 28, 0.96)';
  ctx.strokeStyle = '#f0d47a';
  ctx.lineWidth = 2;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#f0d47a';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SHIPYARD — SS RUST TIDE', x + w / 2, y + 32);
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '13px monospace';
  ctx.fillText(`Credits ◆ ${world.credits} · ${customLine(world)}`, x + w / 2, y + 56);
  // Ship preview, wearing the fitted parts.
  drawDetailedShip(ctx, x + w / 2, y + 150, -0.3, 2.0, world, false);
  ctx.fillStyle = '#e8eeff';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`SIZE ${sizeTierName(world)} · EATEN ${world.eaten}${world.escapePod ? ' · ESCAPE POD FITTED' : world.escapePodUsed ? ' · ESCAPE POD USED' : ''}`, x + w / 2, y + 218);
  // Four slots, three options each; the current slot is highlighted.
  let rowY = y + 248;
  SHIP_PART_SLOTS.forEach((slot, si) => {
    const label = slot.toUpperCase();
    const cur = world.customSlot === si;
    ctx.fillStyle = cur ? '#f0d47a' : '#c8d4ff';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${cur ? '▶ ' : '  '}${label}`, x + 24, rowY);
    partOptions(slot).forEach((opt, oi) => {
      const owned = (world.customOwned[slot] || []).includes(opt.id);
      const fitted = world.custom[slot] === opt.id;
      const ox = x + 150 + oi * 180;
      ctx.fillStyle = fitted ? '#8fe8dd' : owned ? '#e8eeff' : '#9aa4bd';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`[${oi + 1}] ${opt.name}`, ox, rowY);
      ctx.fillStyle = '#9aa4bd';
      ctx.font = '11px monospace';
      ctx.fillText(fitted ? 'FITTED' : owned ? 'OWNED' : `${opt.cost} cr`, ox, rowY + 16);
      ctx.fillStyle = '#c8d4ff';
      ctx.fillText(opt.desc, ox, rowY + 32);
    });
    rowY += 52;
  });
  ctx.fillStyle = '#f0d47a';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`[5] ESCAPE POD — ${ESCAPE_POD_COST} cr · one hull save, fires automatically`, x + 24, rowY + 6);
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '12px monospace';
  ctx.fillText('1-3 choose a part in this slot · 4 next slot · 5 escape pod · S close', x + 24, rowY + 30);
  ctx.fillText('Parts are real: armored +25 hull max · sleek/plasma +thrust · fusion −15% fuel · twin +turn', x + 24, rowY + 50);
}

function drawBlackMarketPanel(ctx, world) {
  if (world.blackMarket === null) return;
  ctx.fillStyle = 'rgba(3, 5, 12, 0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = 390, y = 200, w = 500, h = 300;
  ctx.fillStyle = 'rgba(10, 14, 28, 0.96)';
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 2;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('BLACK MARKET — THE GILDED MOTH', x + w / 2, y + 36);
  ctx.fillStyle = '#c8d4ff';
  ctx.font = '13px monospace';
  ctx.fillText('No questions. No receipts. Credits ◆ ' + world.credits, x + w / 2, y + 62);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8eeff';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`[1] RARE CARD — ${BLACK_MARKET_CARD_COST} cr · a random card joins your deck`, x + 24, y + 110);
  ctx.fillText(`[2] +10 ALLOY — ${BLACK_MARKET_ALLOY_COST} cr · refinery-grade, no questions asked`, x + 24, y + 150);
  ctx.fillText('[3] Leave — the Moth sails on', x + 24, y + 190);
  ctx.fillStyle = '#9aa4bd';
  ctx.font = '12px monospace';
  ctx.fillText('The trader circles the system at radius 1500. Hail it with T when close.', x + 24, y + 240);
}

export function render(ctx, world, input) {
  // v7: the canvas backing store is 2x (2560x1440) — draw everything in
  // 1280x720 coordinates scaled 2x, so lines and text render finer.
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  // v10: flight defaults to the first-person cockpit (cockpit.js projects
  // the same world into the forward viewport); the VIEW button / radar tap
  // flips to the classic top-down chase view, which is the old path below.
  const cockpitFlight = (world.phase === 'playing' || world.phase === 'paused')
    && world.viewMode !== 'chase';
  if (cockpitFlight) {
    drawCockpit(ctx, world);
    // The cockpit frame already carries the HUD (dials, radar, figures
    // line, ticker); only the gun button + modal panels ride above it.
    if (world.phase === 'playing') drawAttackButton(ctx, world);
    if (world.anomaly !== null) drawAnomalyPanel(ctx, world);
    else if (world.draft !== null) drawDraft(ctx, world);
    else if (world.event !== null) drawEvent(ctx, world);
    drawMarket(ctx, world);
    drawTechPanel(ctx, world);
    drawLogbookPanel(ctx, world);
    drawCustomPanel(ctx, world);
    drawBlackMarketPanel(ctx, world);
    drawEncounter(ctx, world);
    drawCardsView(ctx, world);
    drawHand(ctx, world);
    if (world.phase === 'paused') {
      overlay(ctx, 'PAUSED', ['Press P to resume', 'Press R to restart the run'], '#c8d4ff');
    }
    return;
  }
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
  drawWrecks(ctx, world, camX, camY, zoom);
  drawTraffic(ctx, world, camX, camY, zoom);
  drawMeteors(ctx, world, camX, camY, zoom);
  drawWarpGates(ctx, world, camX, camY, zoom);
  drawPrey(ctx, world, camX, camY, zoom);
  drawBullets(ctx, world, camX, camY, zoom); // v9: live gunfire over the ships
  drawRescuePod(ctx, world, camX, camY, zoom);
  drawTrader(ctx, world, camX, camY, zoom);
  drawShip(ctx, world, camX, camY, zoom, input);
  drawPet(ctx, world, camX, camY, zoom);

  if (world.phase === 'map') {
    drawMap(ctx, world);
    return;
  }
  if (world.phase === 'won' || world.phase === 'lost') {
    if (world.phase === 'won') {
      overlay(ctx, 'THE FIRST CHART REPLAYED', [
        `All twenty worlds surveyed, ${world.echoShards}/9 Echoes recovered, in ${formatTime(world.time)} — welcome home, Pilot.`,
        `Ending: ${endingRank(world).rank} — ${endingRank(world).line}`,
        `The First Crew's voices are home at last. The colony can plot its way home.`,
        `SCORE ${scoreOf(world)} · ◆ ${world.credits} credits · discoveries ${world.discoveries}/40`,
        `Haul: ${RESOURCES.map((r) => `${r.label} ${world.resources[r.key]}`).join(' · ')}`,
        `Crew: ILYA Lv${crewLevel(world, 'ilya')} · BEX Lv${crewLevel(world, 'bex')} · MARA Lv${crewLevel(world, 'mara')} · drones ${world.drones || 0}`,
        `Scans ${world.stats.scans} · events ${world.stats.events} · drafts ${world.draftsDone} · asteroid hits ${world.stats.hits} · hull ${Math.round(world.ship.hull)}%`,
        `Relay: ${world.relay ? world.relay.name + ' · +15cr/Sol' : 'none planted'} · beacons ${world.beacons.length}/3 · streak ×${world.streak} · fragments ${world.fragments}/3 · MOTH RUN ${world.mothCaught ? 'CAUGHT +150cr' : '—'}`,
        `Deck: ${world.cards.deck.length + world.cards.hand.length + world.cards.discard.length + world.cards.exhaust.length} cards · played ${world.cards.played} · encounters won ${world.cards.encountersWon} · best run score ${world.bestRun ? world.bestRun.score : scoreOf(world)}`,
        `Grew to ${sizeTierName(world)} · ate ${world.eaten} · kills ${world.kills ?? 0} (streak best ×${world.killStreakBest ?? 0}) · bounties ${world.bounties} · rescues ${world.rescues} · warps ${world.gatesUsed}`,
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
  // The title screen draws its own scene (drawTitleScreen below): the
  // HUD/log/portrait/hints would show through its dim and strike across
  // the logo, so they are skipped on title.
  if (world.phase !== 'title') {
    drawHud(ctx, world);
    // v9: the ATTACK button rides bottom-right while flying.
    // v10: the VIEW button rides beside it in the chase view (the cockpit
    // frame draws its own copy) — without it there is no way back.
    if (world.phase === 'playing') { drawAttackButton(ctx, world); drawViewButton(ctx, world); }
    // Modal panels dim the whole screen: hide the log behind them (the
    // encounter already did this) so its text cannot bleed through.
    const modalOpen = world.encounter !== null || world.event !== null || world.draft !== null
      || world.anomaly !== null || world.marketOpen || world.techOpen || world.logbookOpen || world.cardsOpen
      || world.customOpen || world.blackMarket !== null;
    if (!modalOpen) drawLog(ctx, world); // the encounter panel is opaque;
    // v7: the portrait hides behind modals too — it used to peek out from
    // behind the logbook panel's left edge.
    if (!modalOpen) drawPortrait(ctx, world);
    drawHints(ctx, world);
    // One choice panel at a time, top priority first: anomaly over draft
    // over event — the panel underneath waits and appears when the top one
    // is answered, matching the key routing in main.js.
    if (world.anomaly !== null) drawAnomalyPanel(ctx, world);
    else if (world.draft !== null) drawDraft(ctx, world);
    else if (world.event !== null) drawEvent(ctx, world);
    drawMarket(ctx, world);
    drawTechPanel(ctx, world);
    drawLogbookPanel(ctx, world);
    drawCustomPanel(ctx, world);
    drawBlackMarketPanel(ctx, world);
    drawEncounter(ctx, world);
    drawCardsView(ctx, world);
    drawHand(ctx, world);
    drawFx(ctx, world, camX, camY, zoom);
  }

  if (world.phase === 'title') {
    // Title screen: a logo scene with the hero ship and a giant planet.
    // The tutorial lives on its own screen (H / HOW TO PLAY) and never
    // covers the title again.
    if (world.helpOpen) drawHelpScreen(ctx, world);
    else drawTitleScreen(ctx, world);
  } else if (world.phase === 'paused') {
    overlay(ctx, 'PAUSED', ['Press P to resume', 'Press R to restart the run'], '#c8d4ff');
  }
}
