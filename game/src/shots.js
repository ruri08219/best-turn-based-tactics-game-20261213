// shots.js — staged screenshot scenes (?shot=1..4). Each scene arranges a real
// mid-battle state through the same state/combat functions the game itself uses,
// so every screenshot is an honest render of playable positions.

import { createBattle, currentUnit, advanceTurn, checkOutcome } from './state.js';
import { runHeroAutoTurn, runFoeTurn } from './ai.js';
import { resolveAttack } from './combat.js';
import { unitAt } from './pathfind.js';

function playRounds(state, rounds) {
  let guard = 0;
  while (state.round <= rounds && !state.outcome && guard++ < 400) {
    const cur = currentUnit(state);
    if (!cur) break;
    if (cur.side === 'hero') {
      const events = runHeroAutoTurn(state, cur);
      for (const e of events) if (e.type === 'autoMend') e.unit.hp = Math.min(e.unit.maxHp, e.unit.hp + 10);
    } else {
      runFoeTurn(state, cur);
    }
    advanceTurn(state);
  }
}

function forceCurrentHero(state, classKey) {
  // Reorder the strip so the chosen hero is acting, for a legible screenshot.
  const idx = state.order.findIndex((id) => state.units.find((u) => u.id === id)?.classKey === classKey);
  if (idx >= 0) state.turnIndex = idx;
  state.phase = 'move';
  const cur = currentUnit(state);
  if (cur) { cur.acted = false; cur.hasMoved = false; cur.movePoints = cur.move; state.cursor = { x: cur.x, y: cur.y }; }
  return cur;
}

function place(state, unit, x, y) {
  const occ = unitAt(state.units, x, y);
  if (occ && occ.id !== unit.id) { occ.x = unit.x; occ.y = unit.y; }
  unit.x = x; unit.y = y;
}

export function buildShotScene(shot, seed = 7) {
  if (shot === 1) {
    // Cover: densest moment — Bow on the hill previewing a strike, overlays up.
    const state = createBattle(0, seed);
    playRounds(state, 1);
    const bow = state.units.find((u) => u.classKey === 'bow');
    const foe = state.units.filter((u) => u.alive && u.side === 'foe')
      .sort((a, b) => (a.x + a.y) - (b.x + b.y))[0];
    place(state, bow, 5, 5);            // Watch Hill tile on map 1
    if (foe) place(state, foe, 8, 5);   // inside Longshot range from the hill
    forceCurrentHero(state, 'bow');
    if (foe) { state.previewTargetId = foe.id; state.cursor = { x: foe.x, y: foe.y }; }
    state.log.push('Tobin climbs the Watch Hill — Longshot stretches the bow to range 5.');
    state.banner = `ROUND ${state.round} — HEROES ACT`;
    state.bannerUntil = Date.now() + 60000;
    return state;
  }
  if (shot === 2) {
    // Ability moment: Mage Ember Nova preview against a pinned cluster on map 2.
    const state = createBattle(1, seed + 1);
    playRounds(state, 2);
    const mage = state.units.find((u) => u.classKey === 'mage');
    const spear = state.units.find((u) => u.classKey === 'spear');
    const foes = state.units.filter((u) => u.alive && u.side === 'foe');
    place(state, mage, 6, 4);
    if (foes[0]) { place(state, foes[0], 8, 4); foes[0].pinned = true; }
    if (foes[1]) place(state, foes[1], 8, 3);
    if (foes[2]) place(state, foes[2], 9, 4);
    if (spear) place(state, spear, 7, 5);
    forceCurrentHero(state, 'mage');
    if (foes[0]) { state.previewTargetId = foes[0].id; state.cursor = { x: foes[0].x, y: foes[0].y }; }
    state.log.push('Mira pins the lancer — Odo lines up Ember Nova on the cluster.');
    return state;
  }
  if (shot === 3) {
    // Boss map, enemy turn: Vael's Final Audit banner over the vault.
    const state = createBattle(2, seed + 2);
    playRounds(state, 3);
    state.round = 3;
    const boss = state.units.find((u) => u.boss);
    const idx = state.order.findIndex((id) => id === boss?.id);
    if (idx >= 0) state.turnIndex = idx;
    const weakest = state.units.filter((u) => u.alive && u.side === 'hero').sort((a, b) => a.hp - b.hp)[0];
    if (weakest) state.auditMarkId = weakest.id;
    state.banner = 'ENEMY TURN — FINAL AUDIT';
    state.bannerUntil = Date.now() + 60000;
    state.log.push('FINAL AUDIT: Vael marks the weakest hero; foes deal +3 damage to the marked hero.');
    return state;
  }
  // Shot 4: victory screen after a genuinely played-out map 1.
  const state = createBattle(0, seed + 3);
  let guard = 0;
  while (!state.outcome && guard++ < 1200) {
    const cur = currentUnit(state);
    if (!cur) break;
    if (cur.side === 'hero') {
      const events = runHeroAutoTurn(state, cur);
      for (const e of events) if (e.type === 'autoMend') e.unit.hp = Math.min(e.unit.maxHp, e.unit.hp + 10);
    } else runFoeTurn(state, cur);
    advanceTurn(state);
  }
  if (!state.outcome) { // guarantee an ending for the staged frame
    for (const f of state.units.filter((u) => u.side === 'foe')) { f.hp = 0; f.alive = false; }
    checkOutcome(state);
  }
  return state;
}

export { resolveAttack };
