/* Static game data and world layout. No state, no DOM, no rendering. */
(function (LG) {
  'use strict';
  const crops = {
    carrot:     { e: '🥕', n: 'Carrot',     cost: 5,  grow: 360,  hardy: true, sell: 10, food: 20, joy: 3,  thirst: 4 },
    tomato:     { e: '🍅', n: 'Tomato',     cost: 8,  grow: 540,  sell: 18, food: 22, joy: 3,  thirst: 10 },
    strawberry: { e: '🍓', n: 'Strawberry', cost: 12, grow: 720,  sell: 28, food: 16, joy: 12, thirst: 8 },
    sunflower:  { e: '🌻', n: 'Sunflower',  cost: 10, grow: 660,  sell: 22, food: 4,  joy: 14, thirst: 0, flower: true },
    potato:     { e: '🥔', n: 'Potato',     cost: 9,  grow: 840, hardy: true, sell: 24, food: 34, joy: 2,  thirst: 0 },
    corn:       { e: '🌽', n: 'Corn',       cost: 14, grow: 1100, sell: 38, food: 32, joy: 4,  thirst: 3 },
    pumpkin:    { e: '🎃', n: 'Pumpkin',    cost: 22, grow: 1900, sell: 70, food: 45, joy: 8,  thirst: 5 }
  };
  const goods = {
    meal:    { e: '🍲', n: 'Home-cooked meal', sell: 30, food: 55, joy: 12, thirst: 8 },
    bread:   { e: '🍞', n: 'Bread',            sell: 3,  food: 25, joy: 1,  thirst: -3, cost: 8 },
    egg:     { e: '🥚', n: 'Egg',              sell: 9,  food: 18, joy: 2,  thirst: 0 },
    petfood: { e: '🦴', n: 'Pet food',         sell: 2,  cost: 4 },
    fish:    { e: '🐟', n: 'Fresh fish',       sell: 14, food: 28, joy: 4,  thirst: 0 },
    berries: { e: '🫐', n: 'Wild berries',     sell: 5,  food: 12, joy: 6,  thirst: 6 }
  };
  const pets = {
    cat:     { e: '🐱', n: 'Kitty',   cost: 40, col: 0xf0a050 },
    bunny:   { e: '🐰', n: 'Bunny',   cost: 50, col: 0xf4f0ee },
    duck:    { e: '🦆', n: 'Ducky',   cost: 35, col: 0xffe14d, eggs: true },
    dog:     { e: '🐶', n: 'Puppy',   cost: 80, col: 0xc99a62 },
    chicken: { e: '🐔', n: 'Chicken', cost: 45, col: 0xfffdf5, eggs: true }
  };
  const difficulty = {
    relaxed:  { n: 'Relaxed',  decay: 0.55, harm: 0.4, deaths: false, healthFloor: 20, depressAfter: 2880 },
    normal:   { n: 'Normal',   decay: 1,    harm: 1,   deaths: true,  healthFloor: 0,  depressAfter: 1440 },
    survival: { n: 'Survival', decay: 1.45, harm: 1.8, deaths: true,  healthFloor: 0,  depressAfter: 720 }
  };
  const seasons = [
    { n: 'Spring', e: '🌸', grow: 1.1,  dry: 1,    ground: 0x8fd18a },
    { n: 'Summer', e: '☀️', grow: 1.2,  dry: 1.35, ground: 0xa6cf6e },
    { n: 'Autumn', e: '🍂', grow: 0.9,  dry: 0.85, ground: 0xc4b865 },
    { n: 'Winter', e: '❄️', grow: 0.55, dry: 0.65, ground: 0xdfeae6 }
  ];
  const weather = {
    sunny:  { n: 'Sunny',  e: '☀️', dry: 1.15, rain: 0 },
    cloudy: { n: 'Cloudy', e: '☁️', dry: 0.8,  rain: 0 },
    windy:  { n: 'Windy',  e: '🌬️', dry: 1.35, rain: 0 },
    rain:   { n: 'Rain',   e: '🌧️', dry: 0,    rain: 0.45 },
    storm:  { n: 'Storm',  e: '⛈️', dry: 0,    rain: 0.7 }
  };

  /* ---- World layout. Collision (nav.js) and visuals (world.js) both read this. ---- */
  const bounds = { x0: -22, x1: 22, z0: -18, z1: 18 };
  const rooms = [
    { n: 'Bedroom',     x: -10, z: -11.5, floor: 0xe7c9d8 },
    { n: 'Bathroom',    x: -6,  z: -11.5, floor: 0xbfe0ea },
    { n: 'Storage',     x: -2,  z: -11.5, floor: 0xc9b193 },
    { n: 'Living room', x: -10, z: -6.5,  floor: 0xd9b98c },
    { n: 'Dining room', x: -6,  z: -6.5,  floor: 0xe2c79c },
    { n: 'Kitchen',     x: -2,  z: -6.5,  floor: 0xe9e1cc }
  ];
  const walls = []; // [x0,z0,x1,z1]
  const W = (x0, z0, x1, z1) => walls.push([x0, z0, x1, z1]);
  W(-12, -14, 0, -14);                                   // back
  W(-12, -14, -12, -4);                                  // west
  W(0, -14, 0, -7.5); W(0, -5.5, 0, -4);                 // east, with side door to garden
  W(-12, -4, -6.9, -4); W(-5.1, -4, 0, -4);              // front, with garden entrance
  [-12, -8, -4].forEach(x => { W(x, -9, x + 1.2, -9); W(x + 2.8, -9, x + 4, -9); });
  [-8, -4].forEach(x => { W(x, -14, x, -12.4); W(x, -10.6, x, -9); W(x, -9, x, -7.4); W(x, -5.6, x, -4); });

  /* furniture: solid boxes. spot = where a character stands/lies while using it. */
  const furniture = [
    { id: 'bed',     n: 'Double bed',   x: -10.4, z: -12.7, w: 2.4, d: 1.9, h: 0.45, col: 0xf19bb4 },
    { id: 'bath',    n: 'Bathtub',      x: -6,    z: -13.1, w: 2,   d: 1,   h: 0.55, col: 0xffffff },
    { id: 'bench',   n: 'Workbench',    x: -2,    z: -13.2, w: 2.2, d: 0.8, h: 0.8,  col: 0x9a6a41 },
    { id: 'shelf',   n: 'Shelves',      x: -0.6,  z: -10.8, w: 0.6, d: 1.8, h: 1.4,  col: 0x8a5a36 },
    { id: 'sofa',    n: 'Sofa',         x: -10.9, z: -6.6,  w: 1,   d: 2.2, h: 0.55, col: 0x6fa8c9 },
    { id: 'table',   n: 'Dining table', x: -6,    z: -7,    w: 1.6, d: 1,   h: 0.7,  col: 0xb9824f },
    { id: 'counter', n: 'Kitchen',      x: -1.7,  z: -8.4,  w: 2.6, d: 0.7, h: 0.85, col: 0xd7d2c4 },
    { id: 'fridge',  n: 'Fridge',       x: -0.6,  z: -4.8,  w: 0.8, d: 0.8, h: 1.6,  col: 0xdfeaf2 }
  ];
  const spots = {
    bed:     { p1: { x: -10.8, z: -11.2 }, p2: { x: -9.8, z: -11.2 }, lie: { p1: { x: -10.95, z: -12.7 }, p2: { x: -9.85, z: -12.7 } } },
    bath:    { x: -6,    z: -12.1, face: Math.PI },
    bench:   { x: -2,    z: -12.2, face: Math.PI },
    sofa:    { p1: { x: -10.1, z: -6.2 }, p2: { x: -10.1, z: -7.1 }, face: Math.PI / 2 },
    table:   { p1: { x: -7.3, z: -7 }, p2: { x: -4.7, z: -7 } },
    counter: { x: -2,    z: -7.5,  face: Math.PI },
    sink:    { x: -1,    z: -7.5,  face: Math.PI },
    tidy:    { x: -6,    z: -5.2,  face: 0 },
    trough:  { x: -12,   z: 6.2,   face: Math.PI },
    water:   { x: -8,    z: 6.2,   face: Math.PI },
    picnic:  { p1: { x: 6.6, z: 9 }, p2: { x: 8.2, z: 9 } },
    fishing: { p1: { x: 11.6, z: 6.2 }, p2: { x: 10.2, z: 8 } }
  };
  /* housemates (the third to sixth player) use their own spots next to the couple's, found free in the starting house */
  const extra = (k, pts) => pts.forEach((q, i) => { Sp_[k]['p' + (i + 3)] = q; });
  const Sp_ = spots;
  extra('bed', [{ x: -11.7, z: -11.2 }, { x: -8.9, z: -11.2 }, { x: -10.8, z: -10.3 }, { x: -9.8, z: -10.3 }]);
  extra('table', [{ x: -8.2, z: -7 }, { x: -3.8, z: -7 }, { x: -7.3, z: -6.1 }, { x: -4.7, z: -6.1 }]);
  extra('sofa', [{ x: -9.2, z: -6.2 }, { x: -9.2, z: -7.1 }, { x: -10.1, z: -5.3 }, { x: -10.1, z: -8 }]);
  extra('picnic', [{ x: 5.7, z: 9 }, { x: 9.1, z: 9 }, { x: 6.6, z: 9.9 }, { x: 8.2, z: 9.9 }]);
  extra('fishing', [{ x: 10.7, z: 6.2 }, { x: 9.3, z: 8 }, { x: 11.6, z: 5.3 }, { x: 10.2, z: 7.1 }]);
  ['p3', 'p4', 'p5', 'p6'].forEach((w, i) => { spots.bed.lie[w] = spots.bed.lie[i % 2 ? 'p2' : 'p1']; });
  const petYard = { x0: -17, x1: -4, z0: 3, z1: 13, gate: [-11.5, -9.5] };
  const lake = { x: 15, z: 10, r: 4.5 };
  const trees = [[-19,-15],[-16,-12],[-19,-6],[-18,0],[-20,9],[-17,16],[-9,16],[-1,16],[5,15],[19,-15],[15,-13],[19,-6],[18,0],[9,-15],[3,-16],[20,17]];
  /* wild berry bushes at the edge of the woods: where they grow and where a picker stands */
  const bushes = [{ x: -15.2, z: -1.3, sx: -14.3, sz: -1.3 }, { x: -16.8, z: -3.8, sx: -15.9, sz: -3.8 }, { x: -3.2, z: 14.9, sx: -3.2, sz: 14 }, { x: 1.6, z: 14.6, sx: 1.6, sz: 13.7 }];
  const fences = []; // [x0,z0,x1,z1]
  const P = petYard;
  fences.push([P.x0, P.z0, P.gate[0], P.z0], [P.gate[1], P.z0, P.x1, P.z0], [P.x0, P.z1, P.x1, P.z1], [P.x0, P.z0, P.x0, P.z1], [P.x1, P.z0, P.x1, P.z1]);
  const MAX_PLOTS = 24, START_PLOTS = 12;
  const plotPos = i => ({ x: 3.4 + (i % 6) * 1.8, z: -7.5 + Math.floor(i / 6) * 2.2 });
  const places = {
    all:    { n: 'Whole world', x: -1,  z: -1,   r: 30 },
    house:  { n: 'House',       x: -6,  z: -9,   r: 15 },
    garden: { n: 'Food garden', x: 8,   z: -4,   r: 14 },
    pets:   { n: 'Pet yard',    x: -10, z: 8,    r: 15 },
    picnic: { n: 'Lakeside',    x: 10,  z: 9,    r: 14 }
  };

  /* who the two adults can be: nothing here names anybody */
  const identity = {
    skinTones: ['#f6d7c0', '#eec1a0', '#e0ac69', '#c68642', '#b07a55', '#8d5524', '#6b3f24', '#4a2a18'],
    hairStyles: { short: 'Short', long: 'Long', bun: 'Bun', curly: 'Curly', ponytail: 'Ponytail', headscarf: 'Headscarf' },
    hairColors: ['#17120f', '#2c1e16', '#5a3a22', '#8d5b32', '#c9974f', '#e8cf8f', '#a33f2a', '#9aa0a8', '#5b4b9a'],
    outfitColors: ['#3b82f6', '#ec6a8f', '#67c18c', '#ffb347', '#9b7ad6', '#e8605a', '#2d9c95', '#f2d15c', '#4a5568', '#f4f1e8'],
    pronouns: {
      they: { n: 'They/Them', subj: 'they', obj: 'them', poss: 'their', be: 'are', has: 'have' },
      she: { n: 'She/Her', subj: 'she', obj: 'her', poss: 'her', be: 'is', has: 'has' },
      he: { n: 'He/Him', subj: 'he', obj: 'him', poss: 'his', be: 'is', has: 'has' }
    },
    names: ('Alex Amara Andre Anika Arjun Ava Bianca Bruno Camila Carlos Chen Chloe Dana Daniel Deniz Elena Elif Emeka Emma Farah Felix Gabriel Grace Hana Hugo Ines Isaac Ivy Jamal Jin ' +
      'Jonas Julia Kai Kamala Kenji Lara Leo Lina Luca Lucia Maya Mateo Mei Milo Mina Nadia Nia Nico Nora Omar Oscar Priya Quinn Rafael Rin Rosa Sam Sana Sofia Tariq Tessa Theo Uma Vera Wren Yara Yusuf Zoe').split(' '),
    looks: {
      p1: { skinTone: '#e0ac69', hairStyle: 'short', hairColor: '#2c1e16', outfitColor: '#3b82f6' },
      p2: { skinTone: '#c68642', hairStyle: 'long', hairColor: '#17120f', outfitColor: '#ec6a8f' },
      p3: { skinTone: '#f1c27d', hairStyle: 'short', hairColor: '#8d5524', outfitColor: '#22a699' },
      p4: { skinTone: '#8d5524', hairStyle: 'long', hairColor: '#1b1b1b', outfitColor: '#f2a900' },
      p5: { skinTone: '#ffdbac', hairStyle: 'short', hairColor: '#c9a227', outfitColor: '#8e5cd9' },
      p6: { skinTone: '#a0643a', hairStyle: 'long', hairColor: '#3b2a1e', outfitColor: '#e0533d' }
    },
    TITLE: 'Our Garden', NAME_MAX: 16, GARDEN_MAX: 24
  };

  LG.data = { identity, crops, goods, pets, difficulty, seasons, weather, bounds, rooms, walls, furniture, spots, petYard, lake, trees, bushes, fences, plotPos, places, MAX_PLOTS, START_PLOTS,
    DAYS_PER_SEASON: 7, MIN_PER_SEC: 0.6, PACE: 2.5, ENERGY: { awake: 2.4, cost: 0.5, walk: 0.002, food: 0.15 }, SLEEP_MIN: 480, MAX_PETS: 10 };
  LG.item = k => crops[k] || goods[k];
})(globalThis.LG = globalThis.LG || {});
