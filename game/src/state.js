// state.js — battle state and turn flow: initiative order, unit activation,
// round-start effects (shrine rest, burn, Final Audit) and victory checks.

import {
  HERO_CLASSES, HERO_ROSTER, ENEMY_KINDS, SHRINE_HEAL, BURN_DAMAGE, MEND_AMOUNT,
} from './config.js';
import { MAPS, terrainAt } from './maps.js';
import { makeRng } from './rng.js';
import { settleDeaths } from './combat.js';

let nextUnitId = 1;

function makeHero(spec, x, y) {
  const cls = HERO_CLASSES[spec.classKey];
  return {
    id: nextUnitId++, side: 'hero', name: spec.name, title: cls.title, classKey: spec.classKey,
    glyph: cls.glyph, color: cls.color, x, y, hp: cls.hp, maxHp: cls.hp,
    move: cls.move, movePoints: cls.move, speed: cls.speed, range: cls.range,
    damage: cls.damage, hit: cls.hit, defense: cls.defense, canCounter: cls.canCounter,
    abilityNames: cls.abilityNames, blurb: cls.blurb,
    alive: true, acted: false, hasMoved: false, movedThisRound: 0,
    pinned: false, slowNext: 0, burnRounds: 0,
  };
}

function makeFoe(spec, x, y) {
  const kind = ENEMY_KINDS[spec.kind];
  return {
    id: nextUnitId++, side: 'foe', name: kind.title, title: kind.title, kindKey: spec.kind,
    glyph: kind.glyph, color: kind.color, x, y, hp: kind.hp, maxHp: kind.hp,
    move: kind.move, movePoints: kind.move, speed: kind.speed, range: kind.range,
    damage: kind.damage, hit: kind.hit, defense: kind.defense, canCounter: kind.canCounter,
    charger: kind.charger === true, splash: kind.splash === true, boss: kind.boss === true,
    abilityNames: kind.abilityNames || [],
    alive: true, acted: false, hasMoved: false, movedThisRound: 0,
    pinned: false, slowNext: 0, burnRounds: 0,
  };
}

export function createBattle(mapIndex, seed) {
  nextUnitId = 1;
  const map = MAPS[mapIndex];
  const units = [];
  HERO_ROSTER.forEach((spec, i) => units.push(makeHero(spec, map.heroStarts[i][0], map.heroStarts[i][1])));
  map.foes.forEach((spec) => units.push(makeFoe(spec, spec.x, spec.y)));
  const state = {
    mapIndex, map, units, rng: makeRng(seed), seed,
    round: 1, order: [], turnIndex: 0, phase: 'move',   // move -> action -> next unit
    selectedId: null, previewTargetId: null, cursor: { x: 0, y: 0 },
    auditMarkId: null, log: [], floaters: [], banner: null, bannerUntil: 0,
    outcome: null, startedAt: Date.now(),
  };
  state.log.push(`${map.name}: defeat ${foesAlive(state).length} foes.`);
  beginRound(state, true);
  return state;
}

export const heroesAlive = (state) => state.units.filter((u) => u.alive && u.side === 'hero');
export const foesAlive = (state) => state.units.filter((u) => u.alive && u.side === 'foe');
export const unitById = (state, id) => state.units.find((u) => u.id === id) || null;
export const currentUnit = (state) => unitById(state, state.order[state.turnIndex]);

// Initiative: fastest first; heroes win ties so the player opens most rounds.
export function computeTurnOrder(state) {
  return state.units
    .filter((u) => u.alive)
    .sort((a, b) => (b.speed - a.speed) || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1))
    .map((u) => u.id);
}

export function beginRound(state, first = false) {
  if (!first) state.round += 1;
  const events = [];
  for (const u of state.units) {
    if (!u.alive) continue;
    u.acted = false; u.hasMoved = false; u.movedThisRound = 0;
    u.movePoints = u.pinned ? 0 : Math.max(0, u.move - u.slowNext);
    if (u.pinned) state.log.push(`${u.name} is pinned and cannot move this round.`);
    u.pinned = false; u.slowNext = 0;
    if (terrainAt(state.map, u.x, u.y) === 'S' && u.hp < u.maxHp) {
      const healed = Math.min(SHRINE_HEAL, u.maxHp - u.hp);
      u.hp += healed;
      events.push({ type: 'heal', unit: u, amount: healed, text: 'SHRINE REST' });
      state.log.push(`${u.name} rests at the shrine (+${healed} HP).`);
    }
    if (u.burnRounds > 0) {
      u.hp -= BURN_DAMAGE;
      u.burnRounds -= 1;
      events.push({ type: 'burn', unit: u, amount: BURN_DAMAGE, text: 'BURNING' });
      state.log.push(`Slow Burn scorches ${u.name} for ${BURN_DAMAGE}.`);
    }
  }
  settleDeaths(state, events);
  maybeFinalAudit(state, events);
  state.order = computeTurnOrder(state);
  state.turnIndex = 0;
  state.phase = 'move';
  state.selectedId = state.order[0] ?? null;
  state.previewTargetId = null;
  const cur = currentUnit(state);
  if (cur) state.cursor = { x: cur.x, y: cur.y };
  return events;
}

// Vael's Final Audit: at rounds 3, 6, 9... the weakest living hero is marked.
function maybeFinalAudit(state, events) {
  const boss = state.units.find((u) => u.alive && u.boss);
  if (!boss || state.round % 3 !== 0) return;
  const weakest = heroesAlive(state).sort((a, b) => a.hp - b.hp)[0];
  if (!weakest) return;
  state.auditMarkId = weakest.id;
  events.push({ type: 'audit', unit: weakest, text: 'FINAL AUDIT — MARKED' });
  state.log.push(`FINAL AUDIT: Vael marks ${weakest.name}; foes deal +3 damage to the marked hero.`);
}

export function moveUnitTo(state, unit, x, y, cost) {
  unit.x = x; unit.y = y;
  unit.hasMoved = true;
  unit.movedThisRound = Math.max(unit.movedThisRound, cost);
  unit.movePoints = Math.max(0, unit.movePoints - cost);
  state.phase = 'action';
  state.cursor = { x, y };
}

export function mendAlly(state, medic, ally) {
  const healed = Math.min(MEND_AMOUNT, ally.maxHp - ally.hp);
  ally.hp += healed;
  state.log.push(`${medic.name} mends ${ally.name} for ${healed} HP (Mend).`);
  return [{ type: 'heal', unit: ally, amount: healed, text: 'MEND' }];
}

// Ends the current unit's activation and advances the initiative strip.
export function advanceTurn(state) {
  const cur = currentUnit(state);
  if (cur) cur.acted = true;
  state.previewTargetId = null;
  checkOutcome(state);
  if (state.outcome) return [];
  let events = [];
  state.turnIndex += 1;
  while (state.turnIndex < state.order.length) {
    const next = currentUnit(state);
    if (next && next.alive) break;
    state.turnIndex += 1;
  }
  if (state.turnIndex >= state.order.length) {
    events = beginRound(state);
    checkOutcome(state);
    return events;
  }
  state.phase = 'move';
  state.selectedId = state.order[state.turnIndex];
  const next = currentUnit(state);
  if (next) state.cursor = { x: next.x, y: next.y };
  return events;
}

export function checkOutcome(state) {
  if (state.outcome) return state.outcome;
  if (foesAlive(state).length === 0) state.outcome = 'victory';
  else if (heroesAlive(state).length === 0) state.outcome = 'defeat';
  if (state.outcome === 'victory') state.log.push(`Victory on ${state.map.name} in round ${state.round}.`);
  if (state.outcome === 'defeat') state.log.push(`The squad falls on ${state.map.name}.`);
  return state.outcome;
}

export function objectiveText(state) {
  const total = state.map.foes.length;
  const left = foesAlive(state).length;
  return `Defeat ${total} foes — ${left} left`;
}
