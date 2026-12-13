// combat.js — hit chances, damage, counters and the pre-attack preview. Every number
// the player sees before confirming an attack is computed here, and every miss
// carries a written reason ("forest cover") the log can quote.

import {
  TERRAIN, HILL_HIT_BONUS, CHARGE_MOVE_THRESHOLD, BRACE_BONUS, BOSS_AUDIT_BONUS,
  CLEAVE_DAMAGE, SPLASH_DAMAGE, BURN_ROUNDS, PIN_SLOW, CRIT_CHANCE, HIT_MIN, HIT_MAX,
} from './config.js';
import { terrainAt } from './maps.js';
import { canAttackFrom, manhattan, unitAt } from './pathfind.js';

export function terrainDefenseOf(state, unit) {
  return TERRAIN[terrainAt(state.map, unit.x, unit.y)].defense;
}

// Ward: a hero standing beside Lina the Medic soaks one extra point.
export function wardBonusOf(state, unit) {
  if (unit.side !== 'hero') return 0;
  const medic = state.units.find((u) => u.alive && u.classKey === 'medic');
  if (!medic || medic.id === unit.id) return 0;
  return manhattan(medic.x, medic.y, unit.x, unit.y) === 1 ? 1 : 0;
}

export function totalDefenseOf(state, unit) {
  return unit.defense + terrainDefenseOf(state, unit) + wardBonusOf(state, unit);
}

function isCharger(unit) {
  return unit.charger === true || unit.movedThisRound >= CHARGE_MOVE_THRESHOLD;
}

// Why a shot is hard, in words — shown in the preview and repeated on a miss.
export function hitReasonText(state, attacker, defender) {
  const parts = [];
  const defTerrain = TERRAIN[terrainAt(state.map, defender.x, defender.y)];
  if (defTerrain.hitMod < 0) parts.push(`${defTerrain.name} cover ${defTerrain.hitMod}%`);
  if (defTerrain.hitMod > 0) parts.push(`${defTerrain.name} exposure +${defTerrain.hitMod}%`);
  if (terrainAt(state.map, attacker.x, attacker.y) === 'H') parts.push(`hill aim +${HILL_HIT_BONUS}%`);
  if (totalDefenseOf(state, defender) > 0) parts.push(`defense soaks ${totalDefenseOf(state, defender)}`);
  return parts.length ? parts.join(' · ') : 'open ground';
}

export function hitChanceOf(state, attacker, defender) {
  let chance = attacker.hit;
  chance += TERRAIN[terrainAt(state.map, defender.x, defender.y)].hitMod;
  if (terrainAt(state.map, attacker.x, attacker.y) === 'H') chance += HILL_HIT_BONUS;
  return Math.max(HIT_MIN, Math.min(HIT_MAX, chance));
}

export function damageOf(state, attacker, defender) {
  let dmg = attacker.damage;
  if (attacker.classKey === 'spear' && isCharger(defender)) dmg += BRACE_BONUS;      // Brace
  if (attacker.side === 'foe' && state.auditMarkId === defender.id) dmg += BOSS_AUDIT_BONUS; // Final Audit
  dmg -= totalDefenseOf(state, defender);
  return Math.max(1, dmg);
}

function counterPreview(state, attacker, defender) {
  if (!defender.canCounter) return null;
  if (!canAttackFrom(state, defender, defender.x, defender.y, attacker)) return null;
  return { hit: hitChanceOf(state, defender, attacker), damage: damageOf(state, defender, attacker) };
}

function splashTargetsOf(state, attacker, defender) {
  const splashes = attacker.classKey === 'mage' || attacker.splash === true;
  if (!splashes) return [];
  const out = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const u = unitAt(state.units, defender.x + dx, defender.y + dy);
    if (u && u.side !== attacker.side) out.push(u);
  }
  return out;
}

// The full preview panel: hit%, damage, counter, terrain defense, kill flag,
// splash victims and the written reason the shot might miss.
export function previewAttack(state, attacker, defender) {
  const hit = hitChanceOf(state, attacker, defender);
  const damage = damageOf(state, attacker, defender);
  const counter = counterPreview(state, attacker, defender);
  const splash = splashTargetsOf(state, attacker, defender).map((u) => ({
    unit: u, damage: Math.max(1, SPLASH_DAMAGE - totalDefenseOf(state, u)),
  }));
  const cleave = attacker.classKey === 'blade'
    ? state.units.filter((u) => u.alive && u.side === 'foe' && u.id !== defender.id &&
        manhattan(attacker.x, attacker.y, u.x, u.y) === 1)
        .map((u) => ({ unit: u, damage: Math.max(1, CLEAVE_DAMAGE - totalDefenseOf(state, u)) }))
    : [];
  return {
    attacker, defender, hit, damage, counter, splash, cleave,
    defense: totalDefenseOf(state, defender),
    kills: damage >= defender.hp,
    reason: hitReasonText(state, attacker, defender),
    expected: Math.round((hit / 100) * damage * 10) / 10,
  };
}

// Resolves one attack (and its counter). Returns event objects the renderer turns
// into floating text; every event also lands in the battle log via state.log.
export function resolveAttack(state, attacker, defender) {
  const events = [];
  const preview = previewAttack(state, attacker, defender);
  const roll = state.rng.rollPercent();
  if (roll < preview.hit) {
    const crit = state.rng.rollPercent() < CRIT_CHANCE;
    const dealt = crit ? preview.damage + Math.floor(preview.damage / 2) : preview.damage;
    defender.hp -= dealt;
    events.push({ type: crit ? 'crit' : 'hit', unit: defender, amount: dealt });
    state.log.push(`${attacker.name} ${crit ? 'CRITS' : 'hits'} ${defender.name} for ${dealt} (${preview.reason}).`);
    applyOnHitEffects(state, attacker, defender, events);
    for (const s of preview.splash) {
      s.unit.hp -= s.damage;
      events.push({ type: 'splash', unit: s.unit, amount: s.damage });
      state.log.push(`Ember Nova splashes ${s.unit.name} for ${s.damage}.`);
    }
    for (const c of preview.cleave) {
      c.unit.hp -= c.damage;
      events.push({ type: 'cleave', unit: c.unit, amount: c.damage });
      state.log.push(`Cleave catches ${c.unit.name} for ${c.damage}.`);
    }
  } else {
    const missText = missReasonText(state, attacker, defender);
    events.push({ type: 'miss', unit: defender, text: missText });
    state.log.push(`${attacker.name} misses ${defender.name} — ${missText} (rolled ${roll} vs ${preview.hit}%).`);
  }
  settleDeaths(state, events);
  // Counterattack: only if the defender survived and can strike back.
  if (defender.alive && preview.counter) {
    const cRoll = state.rng.rollPercent();
    if (cRoll < preview.counter.hit) {
      attacker.hp -= preview.counter.damage;
      events.push({ type: 'counter', unit: attacker, amount: preview.counter.damage });
      state.log.push(`${defender.name} counters ${attacker.name} for ${preview.counter.damage}.`);
    } else {
      events.push({ type: 'miss', unit: attacker, text: missReasonText(state, defender, attacker) });
      state.log.push(`${defender.name}'s counter misses — ${missReasonText(state, defender, attacker)}.`);
    }
    settleDeaths(state, events);
  }
  return events;
}

function applyOnHitEffects(state, attacker, defender, events) {
  if (attacker.classKey === 'mage' && defender.alive) {
    defender.burnRounds = BURN_ROUNDS;   // Slow Burn
    events.push({ type: 'burn', unit: defender, text: 'IGNITED' });
  }
  if (attacker.classKey === 'spear' && defender.alive) {
    defender.pinned = true;               // Pin
    events.push({ type: 'pin', unit: defender, text: 'PINNED' });
  }
  if (attacker.classKey === 'bow' && defender.alive) {
    defender.slowNext = PIN_SLOW;         // Pinning Arrow
    events.push({ type: 'pin', unit: defender, text: 'SLOWED' });
  }
}

export function missReasonText(state, attacker, defender) {
  const t = TERRAIN[terrainAt(state.map, defender.x, defender.y)];
  if (t.hitMod <= -15) return `${t.name} cover`;
  if (t.hitMod < 0) return `${t.name} slope`;
  if (defender.speed >= 9) return 'too fast — dodged';
  if (manhattan(attacker.x, attacker.y, defender.x, defender.y) >= 3) return 'long shot drifted';
  return 'glancing blow';
}

export function settleDeaths(state, events) {
  for (const u of state.units) {
    if (u.alive && u.hp <= 0) {
      u.alive = false;
      u.hp = 0;
      events.push({ type: 'death', unit: u, text: 'FALLEN' });
      state.log.push(`${u.name} (${u.title}) falls.`);
      if (state.auditMarkId === u.id) state.auditMarkId = null;
    }
  }
}
