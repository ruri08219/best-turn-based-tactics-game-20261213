// render.js — all canvas drawing: the busy terrain board, distinct unit silhouettes,
// translucent move/attack overlays that never hide the board, and the dense HUD
// (turn-order strip, unit card, damage preview, battle log, terrain legend).
// Buttons are drawn here and registered into ui.buttons for input.js to hit-test.

import {
  BOARD_COLS, BOARD_ROWS, TILE, CANVAS_W, CANVAS_H, BOARD_X, BOARD_Y, TERRAIN, ABILITIES, BOSS_ABILITY_TEXT,
} from './config.js';
import { terrainAt } from './maps.js';
import { computeMoveRange, computeAttackTiles, key } from './pathfind.js';
import { previewAttack, totalDefenseOf } from './combat.js';
import { currentUnit, unitById, objectiveText, foesAlive, heroesAlive } from './state.js';
import { isSoundOn } from './sound.js';

const INK = '#f5efe0';
const DIM = '#c9bfa8';
const PANEL = '#221a12';
const PANEL_EDGE = '#8a6d3b';
const GOLD = '#ffd166';

export function tileToPx(x, y) { return { px: BOARD_X + x * TILE, py: BOARD_Y + y * TILE }; }

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); ctx.stroke();
  if (title) {
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(title, x + 10, y + 6);
  }
}

function button(ctx, ui, id, x, y, w, h, label, opts = {}) {
  const enabled = opts.enabled !== false;
  ctx.fillStyle = !enabled ? '#3a332a' : opts.primary ? '#7a3b12' : '#43331d';
  ctx.strokeStyle = opts.primary ? GOLD : PANEL_EDGE;
  ctx.lineWidth = opts.primary ? 2.5 : 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = enabled ? INK : '#8d8271';
  ctx.font = `bold ${opts.font || 15}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  if (enabled) ui.buttons.push({ id, x, y, w, h });
}

function hpBar(ctx, x, y, w, hp, maxHp, h = 6) {
  ctx.fillStyle = '#14100b';
  ctx.fillRect(x, y, w, h);
  const frac = Math.max(0, hp / maxHp);
  ctx.fillStyle = frac > 0.5 ? '#7bc950' : frac > 0.25 ? '#e9c46a' : '#e4572e';
  ctx.fillRect(x + 1, y + 1, (w - 2) * frac, h - 2);
}

// ---------------------------------------------------------------- terrain art
function drawTerrainTile(ctx, ch, px, py, x, y) {
  const seed = (x * 31 + y * 17) % 5;
  if (ch === '~') {
    ctx.fillStyle = '#2e5f6e'; ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = '#7fc8bc'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 18 + seed * 3); ctx.quadraticCurveTo(px + 18, py + 12 + seed * 3, px + 30, py + 18 + seed * 3);
    ctx.moveTo(px + 20, py + 36); ctx.quadraticCurveTo(px + 32, py + 30, px + 46, py + 36);
    ctx.stroke();
    return;
  }
  if (ch === '#') {
    ctx.fillStyle = '#5b5348'; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#776c5c';
    ctx.fillRect(px + 3, py + 6, 22, 12); ctx.fillRect(px + 29, py + 6, 22, 12);
    ctx.fillRect(px + 14, py + 22, 22, 12); ctx.fillRect(px + 3, py + 38, 22, 12); ctx.fillRect(px + 29, py + 38, 22, 12);
    ctx.strokeStyle = '#3d372f'; ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
    return;
  }
  // ground base: checker of warm grass tones so the grid reads at a glance
  ctx.fillStyle = (x + y) % 2 ? '#4a5d23' : '#54682a';
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = 'rgba(255,240,190,0.10)';
  ctx.fillRect(px + 6 + seed * 8, py + 40, 3, 3); ctx.fillRect(px + 34, py + 8 + seed * 5, 3, 3);
  if (ch === 'r') {
    ctx.fillStyle = '#9a7b4f'; ctx.fillRect(px, py + 14, TILE, 28);
    ctx.fillStyle = '#b08d5a'; ctx.fillRect(px + 8, py + 20, 8, 4); ctx.fillRect(px + 30, py + 30, 9, 4);
  }
  if (ch === 'F') {
    for (const [ox, oy, s] of [[14, 30, 15], [32, 22, 18], [24, 38, 13]]) {
      ctx.fillStyle = '#5a3d1e'; ctx.fillRect(px + ox - 2, py + oy + 8, 4, 8);
      ctx.fillStyle = '#2d4a22';
      ctx.beginPath(); ctx.arc(px + ox, py + oy, s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3c6130';
      ctx.beginPath(); ctx.arc(px + ox - 4, py + oy - 4, s * 0.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e4572e'; ctx.fillRect(px + ox + 5, py + oy - 2, 3, 3); // ember fruit
    }
  }
  if (ch === 'H') {
    ctx.fillStyle = '#7a6a45';
    ctx.beginPath(); ctx.moveTo(px + 6, py + 46); ctx.lineTo(px + 28, py + 12); ctx.lineTo(px + 50, py + 46); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a68d5c';
    ctx.beginPath(); ctx.moveTo(px + 20, py + 26); ctx.lineTo(px + 28, py + 12); ctx.lineTo(px + 36, py + 26); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(px + 28, py + 12); ctx.lineTo(px + 28, py + 4); ctx.lineTo(px + 36, py + 7); ctx.lineTo(px + 28, py + 10); ctx.stroke();
  }
  if (ch === 'S') {
    ctx.fillStyle = '#d9c9a3'; ctx.fillRect(px + 10, py + 30, 36, 16);
    ctx.fillStyle = '#b39b6d'; ctx.fillRect(px + 14, py + 14, 5, 18); ctx.fillRect(px + 37, py + 14, 5, 18);
    ctx.fillStyle = '#8a6d3b'; ctx.beginPath(); ctx.moveTo(px + 8, py + 16); ctx.lineTo(px + 28, py + 5); ctx.lineTo(px + 48, py + 16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7bc950'; ctx.font = 'bold 16px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('+', px + 28, py + 34);
  }
}

// ---------------------------------------------------------------- unit art
function drawUnitSilhouette(ctx, u, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = u.color;
  ctx.strokeStyle = '#1c1408'; ctx.lineWidth = 1.6;
  const body = () => { ctx.beginPath(); ctx.roundRect(-9, -4, 18, 16, 5); ctx.fill(); ctx.stroke(); };
  const head = () => { ctx.beginPath(); ctx.arc(0, -9, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
  const keyKind = u.classKey || u.kindKey;
  if (keyKind === 'blade') {
    body(); head();
    ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(9, 2); ctx.lineTo(17, -12); ctx.stroke();
    ctx.fillStyle = '#8a6d3b'; ctx.fillRect(7, 0, 5, 3);
  } else if (keyKind === 'bow' || keyKind === 'archer') {
    body(); head();
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(11, 0, 11, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(11 + 11 * Math.cos(-1.2), 11 * Math.sin(-1.2)); ctx.lineTo(11 + 11 * Math.cos(1.2), 11 * Math.sin(1.2)); ctx.stroke();
  } else if (keyKind === 'spear' || keyKind === 'lancer') {
    body(); head();
    ctx.strokeStyle = '#a98a5f'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-6, 12); ctx.lineTo(14, -16); ctx.stroke();
    ctx.fillStyle = '#e8e8e8'; ctx.beginPath(); ctx.moveTo(14, -16); ctx.lineTo(10, -10); ctx.lineTo(17, -9); ctx.closePath(); ctx.fill();
  } else if (keyKind === 'mage' || keyKind === 'hexer' || keyKind === 'cultist') {
    body();
    ctx.fillStyle = u.color;
    ctx.beginPath(); ctx.moveTo(-9, -8); ctx.lineTo(0, -22); ctx.lineTo(9, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.arc(13, -6, 4, 0, Math.PI * 2); ctx.fill();
  } else if (keyKind === 'medic') {
    body(); head();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-2, -2, 4, 11); ctx.fillRect(-5.5, 1.5, 11, 4);
  } else if (keyKind === 'brute' || keyKind === 'golem') {
    ctx.beginPath(); ctx.roundRect(-13, -8, 26, 22, 6); ctx.fill(); ctx.stroke();
    head();
    ctx.fillStyle = '#1c1408'; ctx.fillRect(-6, -11, 3, 3); ctx.fillRect(3, -11, 3, 3);
  } else if (keyKind === 'boss') {
    body(); head();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(-8, -15); ctx.lineTo(-4, -21); ctx.lineTo(0, -15); ctx.lineTo(4, -21); ctx.lineTo(8, -15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a3b12'; ctx.fillRect(9, -4, 9, 12);
    ctx.strokeStyle = GOLD; ctx.strokeRect(9, -4, 9, 12);
  } else if (keyKind === 'hound' || keyKind === 'skitter' || keyKind === 'stinger') {
    ctx.beginPath(); ctx.ellipse(0, 4, 13, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(11, -2, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1c1408'; ctx.fillRect(-10, 10, 3, 5); ctx.fillRect(6, 10, 3, 5);
  } else if (keyKind === 'wraith') {
    ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.arc(0, -4, 10, Math.PI, 0); ctx.lineTo(10, 12); ctx.lineTo(4, 8); ctx.lineTo(0, 12); ctx.lineTo(-4, 8); ctx.lineTo(-10, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 1;
  } else {
    body(); head();
    ctx.fillStyle = '#1c1408'; ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(u.glyph, 0, 6);
  }
  ctx.restore();
}

function drawUnit(ctx, state, u, now) {
  const { px, py } = tileToPx(u.x, u.y);
  const cx = px + TILE / 2, cy = py + TILE / 2 + 2;
  const isCurrent = currentUnit(state)?.id === u.id;
  ctx.fillStyle = u.side === 'hero' ? 'rgba(38,90,160,0.85)' : 'rgba(150,40,30,0.85)';
  ctx.beginPath(); ctx.ellipse(cx, py + TILE - 9, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
  if (u.boss) { ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(cx, py + TILE - 9, 19, 7, 0, 0, Math.PI * 2); ctx.stroke(); }
  if (isCurrent) {
    const pulse = 2 + Math.sin(now / 180) * 1.2;
    ctx.strokeStyle = GOLD; ctx.lineWidth = pulse;
    ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
  }
  if (u.acted && !isCurrent) ctx.globalAlpha = 0.55;
  drawUnitSilhouette(ctx, u, cx, cy);
  ctx.globalAlpha = 1;
  hpBar(ctx, px + 6, py + 3, TILE - 12, u.hp, u.maxHp, 6);
  ctx.fillStyle = INK; ctx.font = 'bold 9px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(String(u.hp), cx, py + 11);
  if (state.auditMarkId === u.id) {
    ctx.fillStyle = '#ff4d6d'; ctx.font = 'bold 11px Georgia, serif';
    ctx.fillText('AUDIT', cx, py + TILE - 14);
  }
  if (u.burnRounds > 0) { ctx.fillStyle = '#ff9f1c'; ctx.font = 'bold 10px Georgia, serif'; ctx.fillText('BURN', cx - 14, py + 20); }
  if (u.pinned || u.slowNext > 0) { ctx.fillStyle = '#a2d2ff'; ctx.font = 'bold 10px Georgia, serif'; ctx.fillText('PIN', cx + 15, py + 20); }
}

// ---------------------------------------------------------------- board
function drawBoard(ctx, state, ui, now) {
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 3;
  ctx.strokeRect(BOARD_X - 3, BOARD_Y - 3, BOARD_COLS * TILE + 6, BOARD_ROWS * TILE + 6);
  for (let y = 0; y < BOARD_ROWS; y++) {
    for (let x = 0; x < BOARD_COLS; x++) {
      const { px, py } = tileToPx(x, y);
      drawTerrainTile(ctx, terrainAt(state.map, x, y), px, py, x, y);
      ctx.strokeStyle = 'rgba(20,14,6,0.35)'; ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }
  const cur = currentUnit(state);
  const playerTurn = cur && cur.side === 'hero' && !state.outcome && ui.screen === 'battle';
  if (playerTurn && state.phase === 'move') {
    // Blue move tiles stay up even while a strike is being previewed, so the
    // player can still see the ground they are giving up by standing here.
    const range = computeMoveRange(state, cur);
    for (const node of range.values()) {
      if (node.x === cur.x && node.y === cur.y) continue;
      const { px, py } = tileToPx(node.x, node.y);
      ctx.fillStyle = 'rgba(80,160,255,0.22)'; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(140,200,255,0.8)'; ctx.lineWidth = 1.5; ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  }
  if (playerTurn) {
    drawAttackOverlay(ctx, state, cur, cur.x, cur.y, state.phase === 'action' ? 0.30 : 0.18);
  }
  if (state.previewTargetId) {
    const target = unitById(state, state.previewTargetId);
    if (target) {
      const { px, py } = tileToPx(target.x, target.y);
      ctx.strokeStyle = '#ff4d4d'; ctx.lineWidth = 3.5;
      ctx.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
      ctx.beginPath(); ctx.moveTo(px + 4, py + 4); ctx.lineTo(px + TILE - 4, py + TILE - 4);
      ctx.moveTo(px + TILE - 4, py + 4); ctx.lineTo(px + 4, py + TILE - 4); ctx.stroke();
    }
  }
  // keyboard cursor
  if (playerTurn) {
    const { px, py } = tileToPx(state.cursor.x, state.cursor.y);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
    ctx.strokeRect(px + 6, py + 6, TILE - 12, TILE - 12);
    ctx.setLineDash([]);
  }
  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.y - b.y);
  for (const u of sorted) drawUnit(ctx, state, u, now);
  // floating combat text
  state.floaters = state.floaters.filter((f) => f.until > now);
  for (const f of state.floaters) {
    const { px, py } = tileToPx(f.x, f.y);
    const rise = (f.until - now) / 1400;
    ctx.globalAlpha = Math.min(1, rise * 1.6);
    ctx.fillStyle = f.color; ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
    ctx.strokeStyle = '#14100b'; ctx.lineWidth = 3;
    const fy = py + 6 - (1 - rise) * 22;
    ctx.strokeText(f.text, px + TILE / 2, fy);
    ctx.fillText(f.text, px + TILE / 2, fy);
    ctx.globalAlpha = 1;
  }
}

function drawAttackOverlay(ctx, state, unit, fromX, fromY, alpha) {
  for (const t of computeAttackTiles(state, unit, fromX, fromY)) {
    const { px, py } = tileToPx(t.x, t.y);
    // Light wash plus corner ticks: the range reads clearly without ever
    // painting over the terrain or the units standing in it.
    ctx.fillStyle = `rgba(255,70,60,${alpha})`;
    ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.strokeStyle = 'rgba(255,110,100,0.95)'; ctx.lineWidth = 2.2;
    const c = 9, x0 = px + 4, y0 = py + 4, x1 = px + TILE - 4, y1 = py + TILE - 4;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + c); ctx.lineTo(x0, y0); ctx.lineTo(x0 + c, y0);
    ctx.moveTo(x1 - c, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + c);
    ctx.moveTo(x1, y1 - c); ctx.lineTo(x1, y1); ctx.lineTo(x1 - c, y1);
    ctx.moveTo(x0 + c, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y1 - c);
    ctx.stroke();
  }
}

// ---------------------------------------------------------------- HUD
function drawTopBar(ctx, state, ui) {
  panel(ctx, 12, 10, CANVAS_W - 24, 68);
  ctx.fillStyle = GOLD; ctx.font = 'bold 26px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText('EMBER LEDGER', 24, 16);
  ctx.font = '13px Georgia, serif'; ctx.fillStyle = DIM;
  ctx.fillText('turn-based tactics · 5 heroes · 5 classes · 9 abilities · 3 maps · 14 enemy kinds · boss finale', 24, 48);
  ctx.textAlign = 'right';
  ctx.fillStyle = INK; ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText(state.map.name, CANVAS_W - 24, 14);
  ctx.font = 'bold 15px Georgia, serif'; ctx.fillStyle = '#ffb703';
  ctx.fillText(`Round ${state.round}   ·   ${objectiveText(state)}`, CANVAS_W - 24, 38);
  ctx.font = '12px Georgia, serif'; ctx.fillStyle = DIM;
  const cur = currentUnit(state);
  const phaseText = state.outcome ? state.outcome.toUpperCase()
    : cur ? (cur.side === 'hero' ? `${cur.name}'s turn — ${state.phase === 'move' ? 'tap a blue tile to move' : 'tap a foe in red range, or Wait'}` : `Enemy turn — ${cur.name} acts…`)
    : '';
  ctx.fillText(phaseText, CANVAS_W - 24, 58);
}

function drawTurnOrder(ctx, state, x, y, w) {
  panel(ctx, x, y, w, 104, 'TURN ORDER — initiative, fastest first');
  const chipW = 62, chipH = 30;
  let cx = x + 10, cy = y + 26;
  state.order.forEach((id, i) => {
    const u = unitById(state, id);
    if (!u) return;
    if (cx + chipW > x + w - 8) { cx = x + 10; cy += chipH + 4; }
    const isCur = i === state.turnIndex;
    ctx.fillStyle = !u.alive ? '#2a241c' : isCur ? '#7a3b12' : u.side === 'hero' ? '#274b73' : '#6e2a22';
    ctx.strokeStyle = isCur ? GOLD : PANEL_EDGE; ctx.lineWidth = isCur ? 2.5 : 1;
    ctx.beginPath(); ctx.roundRect(cx, cy, chipW, chipH, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = u.alive ? INK : '#6d6353';
    ctx.font = 'bold 10px Georgia, serif'; ctx.textAlign = 'center';
    const label = u.side === 'hero' ? u.name : u.title.replace('Ledger ', '').replace(' Keeper of the Ledger', '').replace('Shieldbearer', 'Shield').replace('Debt Captain', 'Captain').replace('Vault Golem', 'Golem').replace('Cinder Brute', 'Brute').replace('Rust Archer', 'Archer').replace('Pale Lancer', 'Lancer').replace('Ink Wraith', 'Wraith').replace('Ash Husk', 'Husk');
    ctx.fillText(label.slice(0, 10), cx + chipW / 2, cy + 5);
    ctx.font = '9px Georgia, serif'; ctx.fillStyle = DIM;
    ctx.fillText(u.alive ? `${u.hp} HP` : 'FALLEN', cx + chipW / 2, cy + 17);
    if (isCur) { ctx.fillStyle = GOLD; ctx.font = 'bold 12px Georgia, serif'; ctx.fillText('▼', cx + chipW / 2, cy - 12); }
    cx += chipW + 4;
  });
}

function unitCardLines(state, u) {
  if (!u) return [];
  const rangeText = u.range[0] === u.range[1] ? `${u.range[0]}` : `${u.range[0]}-${u.range[1]}`;
  const lines = [
    u.name === u.title ? `${u.name}${u.boss ? ' · BOSS' : ''}` : `${u.name} — ${u.title}`,
    `HP ${u.hp}/${u.maxHp}   Move ${u.movePoints}/${u.move}   Range ${rangeText}   Damage ${u.damage}   Hit ${u.hit}%`,
    `Defense ${totalDefenseOf(state, u)} (armor ${u.defense} + ground ${totalDefenseOf(state, u) - u.defense})   Speed ${u.speed}`,
  ];
  if (u.abilityNames?.length) lines.push(`Abilities: ${u.abilityNames.join(' · ')}`);
  if (u.blurb) lines.push(u.blurb);
  if (u.boss) lines.push(BOSS_ABILITY_TEXT);
  return lines;
}

function drawUnitCard(ctx, state, x, y, w) {
  panel(ctx, x, y, w, 118, 'ACTIVE UNIT');
  const cur = currentUnit(state);
  const shown = cur;   // the card always describes the unit that is acting now
  if (!shown) return;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  const lines = unitCardLines(state, shown);
  let ly = y + 24;
  lines.forEach((line, i) => {
    ctx.fillStyle = i === 0 ? GOLD : INK;
    ctx.font = i === 0 ? 'bold 16px Georgia, serif' : '12.5px Georgia, serif';
    const used = wrapText(ctx, line, x + 10, ly, w - 20, 14, i === 0 ? 1 : 2);
    ly += used * 14 + 1;
  });
  const t = TERRAIN[terrainAt(state.map, state.cursor.x, state.cursor.y)];
  const inspected = state.units.find((u) => u.alive && u.x === state.cursor.x && u.y === state.cursor.y);
  ctx.fillStyle = DIM; ctx.font = '11.5px Georgia, serif';
  const inspectText = inspected && inspected.id !== shown.id ? `Cursor: ${inspected.name} (${inspected.title}) HP ${inspected.hp}/${inspected.maxHp} · ` : '';
  ctx.fillText(`${inspectText}Ground ${state.cursor.x + 1},${state.cursor.y + 1}: ${t.name} — move ${t.moveCost > 9 ? 'blocked' : t.moveCost}, defense +${t.defense}, hit ${t.hitMod >= 0 ? '+' : ''}${t.hitMod}%`, x + 10, y + 99);
  hpBar(ctx, x + 10, y + 110, w - 20, shown.hp, shown.maxHp, 6);
}

function wrapText(ctx, text, x, y, maxW, lineH, maxLines = 3) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      lines++; line = word;
      if (lines >= maxLines) return lines;
    } else line = test;
  }
  if (line && lines < maxLines) { ctx.fillText(line, x, y + lines * lineH); lines++; }
  return lines;
}

function drawPreview(ctx, state, ui, x, y, w) {
  const attacker = currentUnit(state);
  const target = unitById(state, state.previewTargetId);
  if (!attacker || !target) {
    panel(ctx, x, y, w, 140, 'DAMAGE PREVIEW');
    ctx.fillStyle = DIM; ctx.font = '13px Georgia, serif'; ctx.textAlign = 'left';
    wrapText(ctx, 'Tap a foe inside the red range to preview the strike: hit chance, damage, counterattack, terrain defense and whether it kills — before you commit.', x + 10, y + 28, w - 20, 16, 4);
    return;
  }
  panel(ctx, x, y, w, 140, 'DAMAGE PREVIEW — confirm the strike');
  const p = previewAttack(state, attacker, target);
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillStyle = GOLD; ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText(`${attacker.name}  →  ${target.name} (${target.title})`, x + 10, y + 22);
  ctx.fillStyle = INK; ctx.font = '14px Georgia, serif';
  ctx.fillText(`Hit ${p.hit}%    Damage ${p.damage}    Expected ${p.expected}`, x + 10, y + 42);
  ctx.fillText(`Target defense ${p.defense} (soaks damage)    ${p.reason}`, x + 10, y + 58);
  ctx.fillText(p.counter ? `Counter: ${p.counter.hit}% for ${p.counter.damage} damage` : 'Counter: none (out of its range)', x + 10, y + 74);
  let extraY = y + 90;
  if (p.splash.length) { ctx.fillStyle = '#ffb703'; ctx.fillText(`Ember Nova splash: ${p.splash.map((s) => `${s.unit.name} −${s.damage}`).join(', ')}`, x + 10, extraY); extraY += 15; }
  if (p.cleave.length) { ctx.fillStyle = '#ffb703'; ctx.fillText(`Cleave: ${p.cleave.map((s) => `${s.unit.name} −${s.damage}`).join(', ')}`, x + 10, extraY); extraY += 15; }
  if (p.kills) {
    ctx.fillStyle = '#ff4d4d'; ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText('LETHAL — this strike kills', x + w - 190, y + 24);
  }
  button(ctx, ui, 'confirmAttack', x + w - 270, y + 104, 150, 32, 'STRIKE', { primary: true });
  button(ctx, ui, 'cancelPreview', x + w - 110, y + 104, 100, 32, 'Back');
}

function drawLog(ctx, state, x, y, w, h) {
  panel(ctx, x, y, w, h, 'BATTLE LOG');
  ctx.font = '12px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  const lines = state.log.slice(-3);
  lines.forEach((line, i) => {
    ctx.fillStyle = i === lines.length - 1 ? INK : DIM;
    wrapText(ctx, '· ' + line, x + 10, y + 24 + i * 14, w - 20, 13, 1);
  });
}

function drawLegend(ctx, x, y, w) {
  panel(ctx, x, y, w, 74, 'LEGEND — ground changes the plan');
  const items = [
    ['F', 'Cinderwood: +2 def, −15% hit, slow'], ['H', 'Watch Hill: +range, +10% aim'],
    ['~', 'Ashwater: impassable'], ['#', 'Ledger Wall: blocks shots'],
    ['S', 'Shrine: +6 HP each round'], ['r', 'Old Road: exposed +5%'],
  ];
  ctx.font = '11.5px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  items.forEach(([ch, label], i) => {
    const ix = x + 10 + (i % 2) * (w / 2), iy = y + 26 + Math.floor(i / 2) * 16;
    ctx.save();
    ctx.translate(ix, iy - 2);
    ctx.scale(14 / TILE, 14 / TILE);
    drawTerrainTile(ctx, ch, 0, 0, 0, 0);
    ctx.restore();
    ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1;
    ctx.strokeRect(ix, iy - 2, 14, 14);
    ctx.fillStyle = INK;
    ctx.fillText(label, ix + 18, iy);
  });
}

function drawSquadStrip(ctx, state) {
  const y = BOARD_Y + BOARD_ROWS * TILE + 12;
  panel(ctx, 12, y, BOARD_COLS * TILE + 8, 104, 'SQUAD — the five heroes of the Ember Ledger');
  const heroes = state.units.filter((u) => u.side === 'hero');
  heroes.forEach((u, i) => {
    const x = 22 + i * 134;
    ctx.fillStyle = u.alive ? '#2c2114' : '#241d16';
    ctx.strokeStyle = currentUnit(state)?.id === u.id ? GOLD : PANEL_EDGE; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(x, y + 24, 126, 72, 6); ctx.fill(); ctx.stroke();
    drawUnitSilhouette(ctx, u, x + 22, y + 52);
    ctx.fillStyle = u.alive ? GOLD : '#6d6353'; ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'left';
    ctx.fillText(`${u.name} · ${u.title}`, x + 40, y + 28);
    ctx.fillStyle = DIM; ctx.font = '11px Georgia, serif';
    ctx.fillText(u.alive ? `HP ${u.hp}/${u.maxHp} · MV ${u.move}` : 'FALLEN', x + 40, y + 44);
    ctx.fillText(u.abilityNames.join(' + '), x + 8, y + 66);
    hpBar(ctx, x + 8, y + 84, 110, u.hp, u.maxHp, 7);
  });
}

function drawActionBar(ctx, state, ui, x, y, w) {
  const cur = currentUnit(state);
  const playerTurn = cur && cur.side === 'hero' && !state.outcome;
  const bw = (w - 24) / 4;
  button(ctx, ui, 'wait', x, y, bw, 40, 'WAIT / END TURN', { primary: !!playerTurn, enabled: !!playerTurn, font: 13 });
  button(ctx, ui, 'mendMode', x + bw + 8, y, bw, 40, cur?.classKey === 'medic' ? 'MEND: tap ally' : 'MEND (Medic)', { enabled: !!playerTurn && cur?.classKey === 'medic', font: 13 });
  button(ctx, ui, 'undoMove', x + (bw + 8) * 2, y, bw, 40, 'UNDO MOVE', { enabled: !!playerTurn && state.phase === 'action' && !!ui.preMove, font: 13 });
  button(ctx, ui, 'help', x + (bw + 8) * 3, y, bw, 40, 'HOW TO PLAY', { font: 13 });
  const y2 = y + 48;
  button(ctx, ui, 'sound', x, y2, bw, 32, isSoundOn() ? 'SOUND: ON' : 'SOUND: OFF', { font: 12 });
  button(ctx, ui, 'restartMap', x + bw + 8, y2, bw, 32, 'RESTART MAP', { font: 12 });
  button(ctx, ui, 'toTitle', x + (bw + 8) * 2, y2, bw, 32, 'CAMPAIGN MAPS', { font: 12 });
  button(ctx, ui, 'nextHint', x + (bw + 8) * 3, y2, bw, 32, 'Keys: ←→↑↓ Enter Esc', { enabled: false, font: 11 });
}

// ---------------------------------------------------------------- screens
function drawTitle(ctx, ui) {
  ctx.fillStyle = '#171008'; ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = GOLD; ctx.font = 'bold 64px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillText('EMBER LEDGER', CANVAS_W / 2, 60);
  ctx.fillStyle = INK; ctx.font = '20px Georgia, serif';
  ctx.fillText('Turn-based tactics: 5 heroes · 5 classes · 9 abilities · 3 campaign maps · 14 enemy kinds · boss finale', CANVAS_W / 2, 140);
  ctx.fillStyle = DIM; ctx.font = '15px Georgia, serif';
  ctx.fillText('Every debt in the Ember Ledger is paid in position. Read the ground, preview the strike, then commit.', CANVAS_W / 2, 170);
  const maps = [
    ['map0', 'MAP 1 — Emberford Fields', '7 foes · learn forest, hill and shrine'],
    ['map1', 'MAP 2 — The Sunken Causeway', '9 foes · cross Ashwater under lancer fire'],
    ['map2', 'MAP 3 — The Ledger Vault', '8 foes + Vael, Keeper of the Ledger (boss)'],
  ];
  maps.forEach(([id, title, sub], i) => {
    const y = 220 + i * 92;
    // Button first (it paints its own face), then the words on top of it.
    button(ctx, ui, id, 340, y, 600, 80, '', { font: 1 });
    ctx.fillStyle = GOLD; ctx.font = 'bold 22px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(title, CANVAS_W / 2, y + 14);
    ctx.fillStyle = DIM; ctx.font = '14px Georgia, serif';
    ctx.fillText(sub, CANVAS_W / 2, y + 44);
    ctx.fillStyle = '#ffb703'; ctx.font = 'bold 12px Georgia, serif';
    ctx.fillText('▶  PLAY', CANVAS_W / 2, y + 62);
  });
  ctx.fillStyle = DIM; ctx.font = '14px Georgia, serif';
  ctx.fillText('Tap / click a map to begin. Touch, mouse and keyboard all play: tap hero tile → tap blue tile → tap foe → STRIKE.', CANVAS_W / 2, 520);
  ctx.fillText('Combos: Spear Pins a foe, Mage Ember Nova splashes the cluster. Bow Longshot from a hill reaches range 5. Medic + Shrine keeps the line alive.', CANVAS_W / 2, 544);
  ctx.fillText('Sera the Blade counters · Tobin the Bow pins · Mira the Spear braces · Odo the Mage burns · Lina the Medic mends and wards.', CANVAS_W / 2, 568);
  button(ctx, ui, 'help', 540, 600, 200, 44, 'HOW TO PLAY', { primary: true });
}

function drawHelp(ctx, ui) {
  ctx.fillStyle = 'rgba(10,7,3,0.88)'; ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  panel(ctx, 240, 70, 800, 580, 'HOW TO PLAY — Ember Ledger');
  const lines = [
    'GOAL: defeat every foe on the map. Lose all five heroes and the map is lost. Win all 3 maps to close the Ledger.',
    'TURN ORDER: the strip at top-right shows initiative (fastest first). The highlighted unit acts now: move, then strike, mend, or Wait.',
    'MOVE: blue tiles are reachable (Cinderwood and hills cost 2). Tap one, or move the dashed cursor with arrow keys and press Enter.',
    'STRIKE: red tiles are in weapon range. Tap a foe to open the DAMAGE PREVIEW — hit %, damage, counterattack, terrain defense, kill flag — then STRIKE or Back.',
    'MISSES EXPLAIN THEMSELVES: floating text and the log name the cause — "Cinderwood cover", "too fast — dodged", "long shot drifted".',
    'GROUND: Cinderwood +2 defense / −15% enemy hit. Watch Hill +1 range and +10% aim. Ashwater impassable. Ledger Walls block movement and shots. Shrines heal 6 HP each round.',
    'COMBOS: Spear Pin stops a foe moving; Mage Ember Nova splashes its neighbours; Bow Pinning Arrow slows; Medic Ward gives adjacent allies +1 defense; Blade Cleave chips packed foes.',
    'BOSS: Vael\'s Final Audit marks your weakest hero every 3rd round — foes deal +3 damage to the marked hero. Keep Lina close.',
    'TOUCH: every button is a big tap target; the board scales to your phone. Keyboard: arrows + Enter, Esc = back, Space = Wait.',
  ];
  ctx.font = '14.5px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  let y = 104;
  for (const line of lines) {
    ctx.fillStyle = INK;
    y += wrapText(ctx, line, 264, y, 752, 18, 3) * 18 + 8;
  }
  button(ctx, ui, 'closeHelp', 540, 600, 200, 40, 'CLOSE', { primary: true });
}

function drawOutcome(ctx, state, ui) {
  ctx.fillStyle = 'rgba(10,7,3,0.72)'; ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const won = state.outcome === 'victory';
  const campaignDone = won && state.mapIndex === 2;
  panel(ctx, 340, 190, 600, 300);
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = won ? GOLD : '#ff6b6b'; ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(campaignDone ? 'THE LEDGER IS CLOSED' : won ? 'VICTORY' : 'DEFEAT', CANVAS_W / 2, 216);
  ctx.fillStyle = INK; ctx.font = '17px Georgia, serif';
  const survivors = heroesAlive(state).map((u) => `${u.name} ${u.hp}HP`).join(' · ') || 'no survivors';
  ctx.fillText(`${state.map.name} — settled in round ${state.round}`, CANVAS_W / 2, 276);
  ctx.fillStyle = DIM; ctx.font = '14px Georgia, serif'; ctx.textAlign = 'left';
  wrapText(ctx, won ? `Standing: ${survivors}. Foes defeated: ${state.map.foes.length}/${state.map.foes.length}.` : `Foes remaining: ${foesAlive(state).length}. Try the Cinderwood line — cover turns lethal strikes into misses.`, 400, 306, 480, 18, 3);
  if (won && !campaignDone) button(ctx, ui, 'nextMap', 470, 380, 340, 48, `NEXT: MAP ${state.mapIndex + 2}`, { primary: true });
  if (campaignDone) button(ctx, ui, 'toTitle', 470, 380, 340, 48, 'BACK TO CAMPAIGN', { primary: true });
  if (!won) button(ctx, ui, 'restartMap', 470, 380, 340, 48, 'RETRY THIS MAP', { primary: true });
  button(ctx, ui, 'toTitle', 520, 438, 240, 36, 'CAMPAIGN MAPS', { font: 13 });
}

export function drawFrame(ctx, state, ui, now) {
  ui.buttons = [];
  ctx.fillStyle = '#171008';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  if (ui.screen === 'title') { drawTitle(ctx, ui); if (ui.helpOpen) drawHelp(ctx, ui); return; }
  drawTopBar(ctx, state, ui);
  drawBoard(ctx, state, ui, now);
  drawSquadStrip(ctx, state);
  const rx = 700, rw = CANVAS_W - rx - 12;
  drawTurnOrder(ctx, state, rx, 92, rw);
  drawUnitCard(ctx, state, rx, 204, rw);
  drawPreview(ctx, state, ui, rx, 330, rw);
  drawActionBar(ctx, state, ui, rx, 478, rw);
  drawLog(ctx, state, rx, 566, rw, 68);
  drawLegend(ctx, rx, 642, rw);
  if (state.banner && state.bannerUntil > now) {
    // Slim banner along the board's top edge — it must never cover the units.
    ctx.fillStyle = 'rgba(122,59,18,0.92)';
    ctx.beginPath(); ctx.roundRect(BOARD_X + 110, BOARD_Y + 6, 452, 34, 8); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = INK; ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(state.banner, BOARD_X + 336, BOARD_Y + 24);
    ctx.textBaseline = 'top';
  }
  if (ui.helpOpen) drawHelp(ctx, ui);
  if (state.outcome) drawOutcome(ctx, state, ui);
}
