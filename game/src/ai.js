// ai.js — enemy decisions. A foe scores every tile it can reach: expected damage,
// kill bonuses, a taste for wounded and valuable heroes (Medic first), and the
// safety of forest and hill ground. With no shot available it walks the distance
// field toward the nearest hero, so water and walls bend its route, not break it.

import { TERRAIN } from './config.js';
import { terrainAt } from './maps.js';
import { computeMoveRange, canAttackFrom, distanceField, key, manhattan } from './pathfind.js';
import { previewAttack, resolveAttack, totalDefenseOf } from './combat.js';
import { heroesAlive, moveUnitTo } from './state.js';

const CLASS_VALUE = { medic: 14, mage: 10, bow: 8, spear: 6, blade: 5 };

function targetScore(state, foe, hero, fromX, fromY) {
  const ghost = { ...foe, x: fromX, y: fromY };
  const p = previewAttack(state, ghost, hero);
  let score = p.expected * 10;
  if (p.kills) score += 120;
  score += (1 - hero.hp / hero.maxHp) * 40;              // finish the wounded
  score += CLASS_VALUE[hero.classKey] || 0;              // hunt the Medic
  if (state.auditMarkId === hero.id) score += 35;        // obey the Final Audit
  if (p.counter) score -= p.counter.damage * (p.counter.hit / 100) * 6;
  for (const s of p.splash) score += s.damage * 4;
  return score;
}

function tileSafety(state, x, y) {
  const t = TERRAIN[terrainAt(state.map, x, y)];
  return t.defense * 5 - t.hitMod * 0.4;                 // forest and hills are safer
}

export function planFoeTurn(state, foe) {
  const heroes = heroesAlive(state);
  if (!heroes.length) return { moveTo: null, target: null };
  const range = computeMoveRange(state, foe);
  let best = null;
  for (const node of range.values()) {
    for (const hero of heroes) {
      if (!canAttackFrom(state, foe, node.x, node.y, hero)) continue;
      const score = targetScore(state, foe, hero, node.x, node.y) + tileSafety(state, node.x, node.y) - node.cost;
      if (!best || score > best.score) best = { score, moveTo: { x: node.x, y: node.y, cost: node.cost }, target: hero };
    }
  }
  if (best) return best;
  // No shot this turn: close the distance to the nearest hero.
  let walk = null;
  for (const hero of heroes) {
    const field = distanceField(state, hero.x, hero.y);
    for (const node of range.values()) {
      const d = field.get(key(node.x, node.y));
      if (d === undefined) continue;
      const score = -d * 10 + tileSafety(state, node.x, node.y);
      if (!walk || score > walk.score) walk = { score, moveTo: { x: node.x, y: node.y, cost: node.cost }, target: null };
    }
  }
  return walk || { moveTo: null, target: null };
}

// Runs one foe activation end to end and returns its combat events.
export function runFoeTurn(state, foe) {
  const plan = planFoeTurn(state, foe);
  if (plan.moveTo && (plan.moveTo.x !== foe.x || plan.moveTo.y !== foe.y)) {
    moveUnitTo(state, foe, plan.moveTo.x, plan.moveTo.y, plan.moveTo.cost);
    state.log.push(`${foe.name} advances to ${plan.moveTo.x + 1},${plan.moveTo.y + 1}.`);
  }
  if (plan.target && plan.target.alive && canAttackFrom(state, foe, foe.x, foe.y, plan.target)) {
    return resolveAttack(state, foe, plan.target);
  }
  state.log.push(`${foe.name} holds its ground.`);
  return [];
}

// A simple scripted hero brain used by the Node playtest (and the ?shot= scenes)
// to prove every map can be won or lost without errors.
export function runHeroAutoTurn(state, hero) {
  const foes = state.units.filter((u) => u.alive && u.side === 'foe');
  if (!foes.length) return [];
  if (hero.classKey === 'medic') {
    const wounded = heroesAlive(state).filter((h) => h.hp < h.maxHp * 0.7).sort((a, b) => a.hp - b.hp)[0];
    const range = computeMoveRange(state, hero);
    if (wounded) {
      for (const node of range.values()) {
        if (manhattan(node.x, node.y, wounded.x, wounded.y) <= 2 && manhattan(node.x, node.y, wounded.x, wounded.y) >= 1) {
          moveUnitTo(state, hero, node.x, node.y, node.cost);
          return [{ type: 'autoMend', unit: wounded }];
        }
      }
    }
  }
  const range = computeMoveRange(state, hero);
  let best = null;
  for (const node of range.values()) {
    for (const foe of foes) {
      if (!canAttackFrom(state, hero, node.x, node.y, foe)) continue;
      const ghost = { ...hero, x: node.x, y: node.y };
      const p = previewAttack(state, ghost, foe);
      // Threat: foes that could reach this tile next turn make it costly ground.
      let threat = 0;
      for (const f of foes) {
        if (manhattan(node.x, node.y, f.x, f.y) <= f.move + f.range[1]) threat += f.damage * 0.55;
      }
      const score = p.expected * 10 + (p.kills ? 100 : 0) + (foe.boss ? 45 : 0) + tileSafety(state, node.x, node.y) * 2 - threat * 4;
      if (!best || score > best.score) best = { score, node, foe };
    }
  }
  if (best) {
    moveUnitTo(state, hero, best.node.x, best.node.y, best.node.cost);
    return resolveAttack(state, hero, best.foe);
  }
  let walk = null;
  for (const foe of foes) {
    const field = distanceField(state, foe.x, foe.y);
    for (const node of range.values()) {
      const d = field.get(key(node.x, node.y));
      if (d !== undefined && (!walk || d < walk.d)) walk = { d, node };
    }
  }
  if (walk) moveUnitTo(state, hero, walk.node.x, walk.node.y, walk.node.cost);
  return [];
}

export { totalDefenseOf };
