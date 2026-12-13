// pathfind.js — grid maths: movement ranges (Dijkstra over terrain costs), attack
// ranges (Manhattan rings with wall line-of-sight), and distance fields the AI walks.

import { BOARD_COLS, BOARD_ROWS, TERRAIN, HILL_RANGE_BONUS } from './config.js';
import { terrainAt } from './maps.js';

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD_COLS && y < BOARD_ROWS;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

function passableFor(state, unit, x, y) {
  if (!inBoard(x, y)) return false;
  const t = TERRAIN[terrainAt(state.map, x, y)];
  if (t.blocksMove) return false;
  const occ = unitAt(state.units, x, y);
  if (occ && occ.id !== unit.id) return false;   // no stacking, friend or foe
  return true;
}

// Dijkstra from the unit's tile. Returns Map key -> {x, y, cost, prevKey} for every
// reachable tile within the unit's movement points (forest and hills cost 2).
export function computeMoveRange(state, unit) {
  const budget = Math.max(0, unit.movePoints);
  const best = new Map();
  const startKey = key(unit.x, unit.y);
  best.set(startKey, { x: unit.x, y: unit.y, cost: 0, prevKey: null });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!passableFor(state, unit, nx, ny)) continue;
      const step = TERRAIN[terrainAt(state.map, nx, ny)].moveCost;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x: nx, y: ny, cost, prevKey: key(cur.x, cur.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  return best;
}

export function pathTo(moveRange, x, y) {
  const path = [];
  let k = key(x, y);
  while (k && moveRange.has(k)) {
    const node = moveRange.get(k);
    path.unshift({ x: node.x, y: node.y });
    k = node.prevKey;
  }
  return path;
}

// A shot is blocked when any Ledger Wall tile sits on the straight grid line
// between shooter and target (Bresenham walk, endpoints excluded).
export function hasLineOfSight(state, ax, ay, bx, by) {
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x === bx && y === by) return true;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === bx && y === by) return true;
    if (TERRAIN[terrainAt(state.map, x, y)].blocksShot) return false;
  }
  return true;
}

// Effective [min, max] attack range from a tile: hills stretch ranged weapons,
// and a Bow that has not moved yet fires one tile farther (Longshot).
export function effectiveRange(state, unit, fromX, fromY) {
  let [minR, maxR] = unit.range;
  const onHill = terrainAt(state.map, fromX, fromY) === 'H';
  if (onHill && maxR >= 2) maxR += HILL_RANGE_BONUS;
  if (unit.classKey === 'bow' && !unit.hasMoved) maxR += 1;
  return [minR, maxR];
}

export function canAttackFrom(state, unit, fromX, fromY, target) {
  const d = manhattan(fromX, fromY, target.x, target.y);
  const [minR, maxR] = effectiveRange(state, unit, fromX, fromY);
  if (d < minR || d > maxR) return false;
  if (d > 1 && !hasLineOfSight(state, fromX, fromY, target.x, target.y)) return false;
  return true;
}

// Every tile the unit could strike from its current position (for the red overlay).
export function computeAttackTiles(state, unit, fromX, fromY) {
  const tiles = [];
  const [minR, maxR] = effectiveRange(state, unit, fromX, fromY);
  for (let y = 0; y < BOARD_ROWS; y++) {
    for (let x = 0; x < BOARD_COLS; x++) {
      const d = manhattan(fromX, fromY, x, y);
      if (d < minR || d > maxR) continue;
      if (TERRAIN[terrainAt(state.map, x, y)].blocksMove) continue;   // no unit can stand there
      if (d > 1 && !hasLineOfSight(state, fromX, fromY, x, y)) continue;
      tiles.push({ x, y });
    }
  }
  return tiles;
}

// BFS distance (in steps, terrain passable) from a tile to every tile — the AI
// uses it to walk toward heroes even when walls and water bend the route.
export function distanceField(state, fromX, fromY) {
  const dist = new Map();
  const queue = [{ x: fromX, y: fromY, d: 0 }];
  dist.set(key(fromX, fromY), 0);
  while (queue.length) {
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      if (TERRAIN[terrainAt(state.map, nx, ny)].blocksMove) continue;
      const k = key(nx, ny);
      if (dist.has(k)) continue;
      dist.set(k, cur.d + 1);
      queue.push({ x: nx, y: ny, d: cur.d + 1 });
    }
  }
  return dist;
}
