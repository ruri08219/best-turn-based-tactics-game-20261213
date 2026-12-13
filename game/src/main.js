// main.js — boot and game loop: owns the battle state, routes input into moves,
// strikes and mends, runs enemy turns on a timer, and turns combat events into
// floating text and sound. Rendering lives in render.js; rules live elsewhere.

import { CANVAS_W, CANVAS_H, BOARD_COLS, BOARD_ROWS } from './config.js';
import { createBattle, currentUnit, advanceTurn, moveUnitTo, mendAlly, checkOutcome, unitById } from './state.js';
import { computeMoveRange, canAttackFrom, key, manhattan } from './pathfind.js';
import { resolveAttack } from './combat.js';
import { runFoeTurn } from './ai.js';
import { drawFrame } from './render.js';
import { bindInput } from './input.js';
import { buildShotScene } from './shots.js';
import * as sfx from './sound.js';

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shotParam = Number(params.get('shot') || 0);

const ui = { screen: 'title', buttons: [], helpOpen: false, preMove: null, mendArmed: false, enemyTimer: 0 };
let state = null;
let campaignSeed = seed;

function announce(text) { if (statusEl) statusEl.textContent = text; }

function startMap(mapIndex) {
  state = createBattle(mapIndex, campaignSeed + mapIndex * 101);
  ui.screen = 'battle';
  ui.preMove = null;
  ui.mendArmed = false;
  state.banner = state.map.name.toUpperCase();
  state.bannerUntil = Date.now() + 1600;
  announce(`${state.map.name}. ${state.map.briefing}`);
  sfx.playTurn();
  maybeRunEnemy();
}

function pushFloaters(events) {
  const now = Date.now();
  for (const e of events) {
    if (!e.unit) continue;
    const map = {
      hit: [`-${e.amount}`, '#ffd166'], crit: [`CRIT -${e.amount}`, '#ff9f1c'],
      counter: [`COUNTER -${e.amount}`, '#ff8fa3'], splash: [`SPLASH -${e.amount}`, '#ffb703'],
      cleave: [`CLEAVE -${e.amount}`, '#ffb703'], burn: [`BURN -${e.amount ?? ''}`, '#ff9f1c'],
      heal: [`+${e.amount} HP`, '#7bc950'], death: ['FALLEN', '#ff4d4d'],
      miss: [`MISS — ${e.text}`, '#a2d2ff'], pin: [e.text, '#a2d2ff'], audit: [e.text, '#ff4d6d'],
    };
    const entry = map[e.type];
    if (!entry) continue;
    state.floaters.push({ x: e.unit.x, y: e.unit.y, text: entry[0], color: entry[1], until: now + 1400 });
    if (e.type === 'hit') sfx.playHit();
    if (e.type === 'crit') sfx.playCrit();
    if (e.type === 'miss') sfx.playMiss();
    if (e.type === 'heal') sfx.playHeal();
    if (e.type === 'death') sfx.playDeath();
  }
}

function afterAction() {
  checkOutcome(state);
  if (state.outcome === 'victory') sfx.playVictory();
  if (state.outcome === 'defeat') sfx.playDefeat();
  if (state.outcome) { announce(state.outcome === 'victory' ? 'Victory.' : 'Defeat.'); return; }
  const events = advanceTurn(state);
  pushFloaters(events);
  ui.preMove = null;
  ui.mendArmed = false;
  sfx.playTurn();
  maybeRunEnemy();
}

function maybeRunEnemy() {
  if (!state || state.outcome || ui.screen !== 'battle' || shotParam) return;
  const cur = currentUnit(state);
  if (cur && cur.side === 'foe') {
    state.banner = 'ENEMY TURN';
    state.bannerUntil = Date.now() + 900;
    ui.enemyTimer = Date.now() + 750;
  }
}

function stepEnemy() {
  const cur = currentUnit(state);
  if (!cur || cur.side !== 'foe' || state.outcome) return;
  const events = runFoeTurn(state, cur);
  pushFloaters(events);
  afterAction();
}

function playerUnit() {
  const cur = currentUnit(state);
  return cur && cur.side === 'hero' && !state.outcome ? cur : null;
}

function onTile(x, y) {
  if (ui.screen !== 'battle' || ui.helpOpen) return;
  state.cursor = { x, y };
  const cur = playerUnit();
  if (!cur) return;
  sfx.playSelect();
  const tapped = state.units.find((u) => u.alive && u.x === x && u.y === y);
  // Mend mode: tap an ally within range 1-2.
  if (ui.mendArmed && cur.classKey === 'medic' && tapped && tapped.side === 'hero' && tapped.id !== cur.id) {
    const d = manhattan(cur.x, cur.y, tapped.x, tapped.y);
    if (d >= 1 && d <= 2 && tapped.hp < tapped.maxHp) {
      pushFloaters(mendAlly(state, cur, tapped));
      afterAction();
      return;
    }
    state.log.push('Mend needs a wounded ally within 2 tiles.');
    return;
  }
  // Tap a foe: preview if in range (after moving, or from here).
  if (tapped && tapped.side === 'foe') {
    if (canAttackFrom(state, cur, cur.x, cur.y, tapped)) {
      state.previewTargetId = tapped.id;
      state.phase = 'action';
      announce(`Preview: ${cur.name} strikes ${tapped.name}.`);
    } else {
      state.log.push(`${tapped.name} is out of ${cur.name}'s range or behind a wall — move into the red ring first.`);
    }
    return;
  }
  // Tap a blue tile: move.
  if (state.phase === 'move' && !state.previewTargetId) {
    const range = computeMoveRange(state, cur);
    const node = range.get(key(x, y));
    if (node && (x !== cur.x || y !== cur.y)) {
      ui.preMove = { x: cur.x, y: cur.y, movePoints: cur.movePoints, hasMoved: cur.hasMoved, movedThisRound: cur.movedThisRound };
      moveUnitTo(state, cur, x, y, node.cost);
      sfx.playMoveStep();
      announce(`${cur.name} moves. Tap a foe in red range, Mend, or Wait.`);
      return;
    }
    if (x === cur.x && y === cur.y) { state.phase = 'action'; return; }  // stay put, act from here
  }
}

function onButton(id) {
  sfx.playSelect();
  if (id === 'help') { ui.helpOpen = true; return; }
  if (id === 'closeHelp') { ui.helpOpen = false; return; }
  if (id.startsWith('map')) { startMap(Number(id.slice(3))); return; }
  if (id === 'toTitle') { ui.screen = 'title'; ui.helpOpen = false; return; }
  if (id === 'sound') { sfx.setSoundOn(!sfx.isSoundOn()); return; }
  if (!state) return;
  if (id === 'restartMap') { startMap(state.mapIndex); return; }
  if (id === 'nextMap') { startMap(state.mapIndex + 1); return; }
  const cur = playerUnit();
  if (!cur) return;
  if (id === 'wait') { state.log.push(`${cur.name} waits.`); afterAction(); return; }
  if (id === 'mendMode') {
    ui.mendArmed = !ui.mendArmed;
    state.log.push(ui.mendArmed ? 'Mend armed — tap a wounded ally within 2 tiles.' : 'Mend cancelled.');
    return;
  }
  if (id === 'undoMove' && ui.preMove) {
    cur.x = ui.preMove.x; cur.y = ui.preMove.y;
    cur.movePoints = ui.preMove.movePoints; cur.hasMoved = ui.preMove.hasMoved;
    cur.movedThisRound = ui.preMove.movedThisRound;
    state.phase = 'move'; state.previewTargetId = null; ui.preMove = null;
    state.cursor = { x: cur.x, y: cur.y };
    return;
  }
  if (id === 'cancelPreview') { state.previewTargetId = null; return; }
  if (id === 'confirmAttack') {
    const target = unitById(state, state.previewTargetId);
    if (target && target.alive) {
      const events = resolveAttack(state, cur, target);
      pushFloaters(events);
      state.previewTargetId = null;
      afterAction();
    }
    return;
  }
}

function onKey(k) {
  if (ui.helpOpen) { if (k === 'Escape' || k === 'Enter') { ui.helpOpen = false; return true; } return false; }
  if (ui.screen === 'title') {
    if (k === '1') startMap(0); else if (k === '2') startMap(1); else if (k === '3') startMap(2); else return false;
    return true;
  }
  if (!state) return false;
  const cur = playerUnit();
  if (k.startsWith('Arrow')) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    state.cursor.x = Math.max(0, Math.min(BOARD_COLS - 1, state.cursor.x + d[0]));
    state.cursor.y = Math.max(0, Math.min(BOARD_ROWS - 1, state.cursor.y + d[1]));
    return true;
  }
  if (k === 'Enter') { onTile(state.cursor.x, state.cursor.y); return true; }
  if (k === 'Escape') {
    if (state.previewTargetId) { state.previewTargetId = null; return true; }
    if (ui.mendArmed) { ui.mendArmed = false; return true; }
    return false;
  }
  if (k === ' ' && cur) { onButton('wait'); return true; }
  if ((k === 'm' || k === 'M') && cur) { onButton('mendMode'); return true; }
  if ((k === 'u' || k === 'U') && cur) { onButton('undoMove'); return true; }
  return false;
}

bindInput(canvas, ui, { onTile, onButton, onKey });

if (shotParam >= 1 && shotParam <= 4) {
  state = buildShotScene(shotParam, seed);
  ui.screen = 'battle';
} else {
  state = createBattle(0, seed);   // backdrop state for the title screen's first frame
  ui.screen = 'title';
}

function frame(now) {
  if (ui.enemyTimer && now >= ui.enemyTimer) { ui.enemyTimer = 0; stepEnemy(); }
  drawFrame(ctx, state, ui, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
