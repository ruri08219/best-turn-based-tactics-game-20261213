// config.js — every tuning number for Ember Ledger lives here: terrain, hero classes,
// enemy kinds, abilities and combat constants. No logic, only data the other files read.

export const BOARD_COLS = 12;
export const BOARD_ROWS = 9;
export const TILE = 56;                 // board pixels per tile (12x9 board = 672x504)
export const CANVAS_W = 1280;
export const CANVAS_H = 720;
export const BOARD_X = 16;
export const BOARD_Y = 92;

// Terrain: moveCost = movement points to enter; defense = flat damage soaked;
// hitMod = added to an attacker's hit chance against a unit standing here.
export const TERRAIN = {
  '.': { name: 'Embergrass', moveCost: 1, defense: 0, hitMod: 0,  blocksMove: false, blocksShot: false },
  'F': { name: 'Cinderwood', moveCost: 2, defense: 2, hitMod: -15, blocksMove: false, blocksShot: false },
  'H': { name: 'Watch Hill', moveCost: 2, defense: 1, hitMod: -5,  blocksMove: false, blocksShot: false },
  '~': { name: 'Ashwater',   moveCost: 99, defense: 0, hitMod: 0,  blocksMove: true,  blocksShot: false },
  '#': { name: 'Ledger Wall', moveCost: 99, defense: 0, hitMod: 0, blocksMove: true,  blocksShot: true },
  'S': { name: 'Shrine of Rest', moveCost: 1, defense: 1, hitMod: 0, blocksMove: false, blocksShot: false },
  'r': { name: 'Old Road',   moveCost: 1, defense: 0, hitMod: 5,   blocksMove: false, blocksShot: false },
};

export const SHRINE_HEAL = 6;           // HP restored at round start on a shrine
export const HILL_RANGE_BONUS = 1;      // extra max range for ranged units on a hill
export const HILL_HIT_BONUS = 10;       // extra hit chance when attacking from a hill
export const CHARGE_MOVE_THRESHOLD = 3; // moved at least this far = "charging"

// The five hero classes. range is [min, max] in Manhattan tiles.
export const HERO_CLASSES = {
  blade: {
    title: 'Blade', glyph: 'B', color: '#ffd166', hp: 29, move: 4, speed: 7,
    range: [1, 1], damage: 10, hit: 86, defense: 2, canCounter: true,
    abilityNames: ['Riposte', 'Cleave'],
    blurb: 'Front-line duelist. Counters every melee blow and cleaves packed foes.',
  },
  bow: {
    title: 'Bow', glyph: 'W', color: '#8ecae6', hp: 20, move: 4, speed: 9,
    range: [2, 3], damage: 8, hit: 82, defense: 0, canCounter: false,
    abilityNames: ['Longshot', 'Pinning Arrow'],
    blurb: 'Range 2-3 archer. Standing still stretches the bow to range 4.',
  },
  spear: {
    title: 'Spear', glyph: 'P', color: '#a7c957', hp: 27, move: 4, speed: 6,
    range: [1, 2], damage: 9, hit: 85, defense: 1, canCounter: true,
    abilityNames: ['Brace', 'Pin'],
    blurb: 'Reach 2 pikeman. Braced spears punish chargers; Pin nails a foe in place.',
  },
  mage: {
    title: 'Mage', glyph: 'M', color: '#f28482', hp: 18, move: 3, speed: 5,
    range: [1, 3], damage: 8, hit: 80, defense: 0, canCounter: false,
    abilityNames: ['Ember Nova', 'Slow Burn'],
    blurb: 'Splashes ember fire onto the target and every foe beside it.',
  },
  medic: {
    title: 'Medic', glyph: 'D', color: '#f1fa8c', hp: 19, move: 4, speed: 8,
    range: [1, 2], damage: 4, hit: 78, defense: 0, canCounter: false,
    abilityNames: ['Mend', 'Ward'],
    blurb: 'Mends 12 HP at range 2. Allies beside the Medic gain +1 defense (Ward).',
  },
};

export const HERO_ROSTER = [
  { name: 'Sera',  classKey: 'blade' },
  { name: 'Tobin', classKey: 'bow' },
  { name: 'Mira',  classKey: 'spear' },
  { name: 'Odo',   classKey: 'mage' },
  { name: 'Lina',  classKey: 'medic' },
];

// The nine hero abilities, named so the HUD and log can explain every effect.
export const ABILITIES = {
  'Riposte':       'Blade counters melee attacks at full damage.',
  'Cleave':        'Blade hits deal 3 extra damage to other foes beside the Blade.',
  'Longshot':      'Bow gains +1 range when it has not moved this turn.',
  'Pinning Arrow': 'Bow hits slow the target: -2 move next turn.',
  'Brace':         'Spear deals +4 damage to a foe that charged 3+ tiles.',
  'Pin':           'Spear hits stop the target moving next turn.',
  'Ember Nova':    'Mage hits splash 3 damage to foes beside the target.',
  'Slow Burn':     'Mage hits ignite: 2 damage at each of the next 2 round starts.',
  'Mend':          'Medic restores 12 HP to an ally at range 1-2.',
  'Ward':          'Allies beside the Medic gain +1 defense.',
};

// Fourteen enemy kinds. `charger` marks kinds Brace punishes; `splash` mirrors Ember Nova.
export const ENEMY_KINDS = {
  husk:    { title: 'Ash Husk',     glyph: 'h', color: '#b08968', hp: 14, move: 3, speed: 4, range: [1, 1], damage: 6,  hit: 76, defense: 0, canCounter: false },
  brute:   { title: 'Cinder Brute', glyph: 'U', color: '#9d4edd', hp: 22, move: 3, speed: 3, range: [1, 1], damage: 9, hit: 74, defense: 2, canCounter: true },
  stinger: { title: 'Stinger',      glyph: 's', color: '#e9c46a', hp: 12, move: 5, speed: 10, range: [1, 1], damage: 6,  hit: 84, defense: 0, canCounter: false, charger: true },
  archer:  { title: 'Rust Archer',  glyph: 'a', color: '#f4a261', hp: 13, move: 3, speed: 7, range: [2, 3], damage: 7,  hit: 78, defense: 0, canCounter: false },
  hexer:   { title: 'Hexer',        glyph: 'x', color: '#e76f51', hp: 12, move: 3, speed: 6, range: [1, 3], damage: 6,  hit: 76, defense: 0, canCounter: false, splash: true },
  lancer:  { title: 'Pale Lancer',  glyph: 'l', color: '#ced4da', hp: 18, move: 5, speed: 8, range: [1, 2], damage: 8,  hit: 80, defense: 1, canCounter: true, charger: true },
  shield:  { title: 'Shieldbearer', glyph: 'k', color: '#6c757d', hp: 19, move: 3, speed: 4, range: [1, 1], damage: 6,  hit: 76, defense: 3, canCounter: true },
  skitter: { title: 'Skitter',      glyph: 't', color: '#90e0a8', hp: 10, move: 6, speed: 11, range: [1, 1], damage: 5,  hit: 86, defense: 0, canCounter: false, charger: true },
  cultist: { title: 'Ledger Cultist', glyph: 'c', color: '#c77dff', hp: 14, move: 3, speed: 5, range: [1, 2], damage: 7, hit: 78, defense: 0, canCounter: false },
  hound:   { title: 'Warhound',     glyph: 'w', color: '#dda15e', hp: 15, move: 6, speed: 9, range: [1, 1], damage: 7,  hit: 82, defense: 0, canCounter: false, charger: true },
  golem:   { title: 'Vault Golem',  glyph: 'G', color: '#adb5bd', hp: 20, move: 2, speed: 2, range: [1, 1], damage: 9, hit: 72, defense: 3, canCounter: true },
  wraith:  { title: 'Ink Wraith',   glyph: 'i', color: '#a2d2ff', hp: 13, move: 4, speed: 9, range: [1, 2], damage: 7,  hit: 84, defense: 0, canCounter: false },
  captain: { title: 'Debt Captain', glyph: 'C', color: '#ff9770', hp: 22, move: 4, speed: 7, range: [1, 2], damage: 8,  hit: 82, defense: 1, canCounter: true },
  boss:    { title: 'Vael, Keeper of the Ledger', glyph: 'V', color: '#ffd700', hp: 30, move: 3, speed: 6, range: [1, 3], damage: 9, hit: 82, defense: 1, canCounter: true, splash: true, boss: true,
             abilityNames: ['Final Audit'] },
};

export const BOSS_ABILITY_TEXT = 'Final Audit: every 3rd round Vael marks the weakest hero; all foes deal +3 damage to the marked hero.';
export const BOSS_AUDIT_BONUS = 3;
export const MEND_AMOUNT = 12;
export const CLEAVE_DAMAGE = 3;
export const SPLASH_DAMAGE = 3;
export const BURN_DAMAGE = 2;
export const BURN_ROUNDS = 2;
export const PIN_SLOW = 2;              // move lost by Pinning Arrow
export const BRACE_BONUS = 4;           // extra Spear damage vs a charger
export const CRIT_CHANCE = 8;           // percent; crits add half damage again
export const HIT_MIN = 25;
export const HIT_MAX = 97;
