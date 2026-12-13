// maps.js — the three campaign maps. Rows use config TERRAIN letters; heroes start on
// the left, foes on the right. Each map ends in victory or defeat, then the next opens.

export const MAPS = [
  {
    id: 'emberford',
    name: 'Map 1 — Emberford Fields',
    briefing: 'Burned fields, one shrine, seven raiders. Learn the ground: Cinderwood soaks arrows, the Watch Hill stretches them.',
    rows: [
      '....F...F...',
      '.FF.....H...',
      '....##......',
      '..r..S..FF..',
      '.rr....F....',
      '..r..H..##..',
      '....F.......',
      '.F......F.H.',
      '.....FF.....',
    ],
    heroStarts: [[0, 3], [0, 5], [1, 4], [0, 4], [1, 3]],
    foes: [
      { kind: 'husk', x: 9, y: 2 }, { kind: 'husk', x: 10, y: 4 }, { kind: 'stinger', x: 9, y: 6 },
      { kind: 'archer', x: 11, y: 1 }, { kind: 'brute', x: 10, y: 7 }, { kind: 'cultist', x: 8, y: 4 },
      { kind: 'hound', x: 11, y: 5 },
    ],
  },
  {
    id: 'causeway',
    name: 'Map 2 — The Sunken Causeway',
    briefing: 'Ashwater splits the road. Cross at the bridge or wade the shallows of the north ford — the far bank is held by lancers.',
    rows: [
      '....~~..FF..',
      '.FF.~~.H....',
      '....~~...##.',
      '..H.~~.F....',
      '.rrrrr....F.',
      '....~~.S....',
      '.F..~~..H...',
      '....~~..FF..',
      '..F.~~......',
    ],
    heroStarts: [[0, 3], [0, 5], [1, 4], [0, 4], [1, 6]],
    foes: [
      { kind: 'lancer', x: 8, y: 4 }, { kind: 'lancer', x: 9, y: 5 }, { kind: 'archer', x: 11, y: 2 },
      { kind: 'hexer', x: 10, y: 6 }, { kind: 'shield', x: 8, y: 3 }, { kind: 'skitter', x: 11, y: 7 },
      { kind: 'wraith', x: 9, y: 1 }, { kind: 'husk', x: 10, y: 4 }, { kind: 'captain', x: 11, y: 4 },
    ],
  },
  {
    id: 'vault',
    name: 'Map 3 — The Ledger Vault',
    briefing: 'Vael keeps the last page behind ledger walls and a vault golem. Every third round the Final Audit marks your weakest hero.',
    rows: [
      '..F..##..F..',
      '.H...#...H..',
      '....F#..FF..',
      '.##....S....',
      '....HH..##..',
      '..F....#....',
      '.S..F..#..F.',
      '....##......',
      '..F....H.F..',
    ],
    heroStarts: [[0, 4], [0, 6], [1, 5], [0, 5], [1, 3]],
    foes: [
      { kind: 'golem', x: 8, y: 4 }, { kind: 'captain', x: 9, y: 3 }, { kind: 'hexer', x: 10, y: 5 },
      { kind: 'archer', x: 11, y: 1 }, { kind: 'wraith', x: 9, y: 6 },
      { kind: 'cultist', x: 8, y: 2 }, { kind: 'stinger', x: 11, y: 6 }, { kind: 'shield', x: 9, y: 4 },
      { kind: 'boss', x: 11, y: 4 },
    ],
  },
];

export function terrainAt(map, x, y) {
  if (y < 0 || y >= map.rows.length || x < 0 || x >= map.rows[0].length) return '#';
  return map.rows[y][x];
}
