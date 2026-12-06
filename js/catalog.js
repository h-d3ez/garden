/* Items and layout for the wider world: orchard, flower garden, forest, shops, building and family. */
(function (LG) {
  'use strict';
  const D = LG.data;
  Object.assign(D.crops, {
    onion:    { e: '🧅', n: 'Onion',    cost: 7,  grow: 600,  sell: 15, food: 18, joy: 1,  thirst: 2 },
    herbs:    { e: '🌿', n: 'Herbs',    cost: 6,  grow: 420,  sell: 12, food: 6,  joy: 5,  thirst: 0 },
    rose:     { e: '🌹', n: 'Rose',     cost: 12, grow: 800,  sell: 28, food: 0,  joy: 18, thirst: 0, flower: true, col: 0xe0305a },
    tulip:    { e: '🌷', n: 'Tulip',    cost: 8,  grow: 480,  sell: 18, food: 0,  joy: 12, thirst: 0, flower: true, col: 0xff7fb0 },
    lavender: { e: '🪻', n: 'Lavender', cost: 9,  grow: 600,  sell: 20, food: 0,  joy: 13, thirst: 0, flower: true, col: 0x9b7bd8 },
    daisy:    { e: '🌼', n: 'Daisy',    cost: 5,  grow: 360,  sell: 11, food: 0,  joy: 9,  thirst: 0, flower: true, col: 0xffffff },
    lily:     { e: '⚜️', n: 'Lily',     cost: 15, grow: 960,  sell: 36, food: 0,  joy: 20, thirst: 0, flower: true, col: 0xffa04a }
  });
  /* fruit trees: sapling price, minutes to mature, minutes between harvests, fruit per harvest */
  const fruits = {
    apple:  { e: '🍎', n: 'Apple',  sap: 35, grow: 2880, cycle: 1200, yield: 4, sell: 9,  food: 20, joy: 5, thirst: 8,  col: 0xe0392e },
    orange: { e: '🍊', n: 'Orange', sap: 40, grow: 2880, cycle: 1320, yield: 4, sell: 11, food: 18, joy: 6, thirst: 14, col: 0xff9a1f },
    mango:  { e: '🥭', n: 'Mango',  sap: 70, grow: 4320, cycle: 1800, yield: 3, sell: 24, food: 28, joy: 12, thirst: 10, col: 0xffc12e },
    lemon:  { e: '🍋', n: 'Lemon',  sap: 30, grow: 2400, cycle: 1080, yield: 4, sell: 8,  food: 8,  joy: 3, thirst: 12, col: 0xfff04a },
    cherry: { e: '🍒', n: 'Cherry', sap: 55, grow: 3600, cycle: 1440, yield: 5, sell: 12, food: 12, joy: 12, thirst: 6, col: 0xb8143c },
    peach:  { e: '🍑', n: 'Peach',  sap: 50, grow: 3300, cycle: 1440, yield: 4, sell: 14, food: 22, joy: 9, thirst: 12, col: 0xffa68a }
  };
  for (const k in fruits) D.goods[k] = fruits[k];
  D.goods.mushroom = { e: '🍄', n: 'Mushroom', sell: 8, food: 14, joy: 2, thirst: 0 };

  const it = (e, n, cost, extra) => Object.assign({ e, n, cost, sell: Math.floor(cost / 2) }, extra);
  const materials = {
    wood:  it('🪵', 'Wood', 5, { sell: 2, d: 'Chopped in the forest. Walls, floors, roofs and furniture.' }),
    stone: it('🪨', 'Stone', 6, { sell: 2, d: 'Mined from forest rocks. Foundations, paths and bricks.' }),
    sand:  it('⏳', 'Sand', 4, { sell: 1, d: 'Dug beside the lake. Melts into glass.' }),
    brick: it('🧱', 'Brick', 10, { sell: 4, d: 'Strong wall material. Craft from stone.' }),
    glass: it('🪟', 'Glass', 13, { sell: 5, d: 'For windows. Craft from sand.' }),
    iron:  it('⛓️', 'Iron', 22, { sell: 10, d: 'Rare ore from the rocks. Tools and baths.' })
  };
  const furn = {
    bed: it('🛏️', 'Bed', 90, { d: 'A place to sleep, anywhere you like.', use: 'bunk', h: 0.5 }),
    crib: it('🚼', 'Crib', 60, { d: 'Each child needs one.', h: 0.6 }),
    chair: it('🪑', 'Chair', 20, { d: 'Somewhere to sit.', use: 'lounge', h: 0.5 }),
    sofa: it('🛋️', 'Sofa', 80, { d: 'Comfortable seating.', use: 'lounge', h: 0.6 }),
    table: it('🍽️', 'Table', 40, { d: 'Makes a room feel like home.', h: 0.7 }),
    cabinet: it('🗄️', 'Cabinet', 55, { d: 'Storage: general and materials hold 40 more.', h: 1.3 }),
    bookshelf: it('📚', 'Bookshelf', 60, { d: 'Read for creativity.', use: 'study', h: 1.4 }),
    lamp: it('💡', 'Lamp', 25, { d: 'Warm light at night.', h: 1.2 }),
    plant: it('🪴', 'Potted plant', 15, { d: 'A bit of green.', h: 0.8 }),
    rug: it('🟥', 'Rug', 20, { d: 'Soft underfoot.', h: 0.05, soft: true }),
    toybox: it('🧸', 'Toy box', 35, { d: 'Children stay happier.', h: 0.5 }),
    bathtub: it('🛁', 'Bathtub', 110, { d: 'A second bath for a big house.', use: 'soak', h: 0.55 })
  };
  const clothes = {
    coat:     it('🧥', 'Winter coat', 60, { slot: 'top', col: 0x7a4fa0, warm: true, d: 'Keeps the cold off in winter.' }),
    parka:    it('🧥', 'Red parka', 75, { slot: 'top', col: 0xc0392b, warm: true, d: 'Warm and bright.' }),
    greentop: it('👕', 'Green outfit', 35, { slot: 'top', col: 0x4fa860, d: 'Fresh as spring.' }),
    goldtop:  it('👘', 'Festive outfit', 90, { slot: 'top', col: 0xe0a82e, d: 'For special days.' }),
    nighttop: it('👚', 'Navy outfit', 45, { slot: 'top', col: 0x2f3e75, d: 'Calm and smart.' }),
    beanie:   it('🧶', 'Beanie', 25, { slot: 'hat', col: 0x3a8fb7, d: 'A woolly hat.' }),
    cap:      it('🧢', 'Cap', 20, { slot: 'hat', col: 0xd94f4f, d: 'For sunny work.' }),
    crown:    it('👑', 'Flower crown', 55, { slot: 'hat', col: 0xff8fb1, d: 'Woven blossoms.' }),
    boots:    it('🥾', 'Boots', 30, { slot: 'shoes', col: 0x4a3222, d: 'Sturdy boots.' }),
    sneakers: it('👟', 'White sneakers', 28, { slot: 'shoes', col: 0xf4f4f4, d: 'Light on the feet.' })
  };
  const supplies = {
    collar: it('🔔', 'Bell collar', 25, { d: 'Equipment: put on an animal. It stays affectionate longer.' }),
    bow:    it('🎀', 'Ribbon bow', 18, { d: 'Accessory: put on an animal.' }),
    ball:   it('⚽', 'Play ball', 30, { d: 'While owned, animals stay happy longer.' }),
    fertilizer: it('💩', 'Fertilizer', 8, { d: 'Use on a growing plant to speed it up.' })
  };
  const general = {
    axe:     it('🪓', 'Good axe', 70, { d: 'Tool: +2 wood per chop.', tool: true }),
    pickaxe: it('⛏️', 'Good pickaxe', 80, { d: 'Tool: +2 stone per dig, more iron.', tool: true }),
    rod:     it('🎣', 'Fine rod', 65, { d: 'Tool: fish bite more often.', tool: true }),
    acorn:   it('🌰', 'Golden acorn', 0, { sell: 40, d: 'Rare collectible from the forest.', rare: true }),
    pearl:   it('🦪', 'Lake pearl', 0, { sell: 60, d: 'Rare collectible from the water.', rare: true }),
    crystal: it('💎', 'Crystal', 0, { sell: 55, d: 'Rare collectible from the rocks.', rare: true }),
    feather: it('🪶', 'Blue feather', 0, { sell: 25, d: 'Rare collectible from the bushes.', rare: true }),
    relic:   it('🏺', 'Old pot', 0, { sell: 45, d: 'Rare collectible buried in sand.', rare: true })
  };

  /* building pieces. slot: ground, object, edge or roof */
  const pieces = {
    floor:      { e: '🟫', n: 'Wood floor', slot: 'ground', cost: { wood: 1 } },
    foundation: { e: '⬛', n: 'Stone foundation', slot: 'ground', cost: { stone: 2 } },
    path:       { e: '▫️', n: 'Stone path', slot: 'ground', cost: { stone: 1 } },
    soil:       { e: '🌷', n: 'Flower border', slot: 'ground', cost: { wood: 1, stone: 1 } },
    woodwall:   { e: '🪵', n: 'Wooden wall', slot: 'edge', cost: { wood: 2 }, solid: true },
    wall:       { e: '🧱', n: 'Brick wall', slot: 'edge', cost: { brick: 2 }, solid: true },
    window:     { e: '🪟', n: 'Window', slot: 'edge', cost: { wood: 1, glass: 1 }, solid: true },
    door:       { e: '🚪', n: 'Door', slot: 'edge', cost: { wood: 3 } },
    fence:      { e: '🚧', n: 'Fence', slot: 'edge', cost: { wood: 1 }, solid: true },
    roof:       { e: '🔺', n: 'Roof', slot: 'roof', cost: { wood: 2 } },
    stairs:     { e: '🪜', n: 'Stairs', slot: 'object', cost: { wood: 5 }, solid: true }
  };
  /* ready-made houses: footprint in grid cells and number of storeys */
  const blueprints = { small: { n: 'Starter house', w: 2, d: 2, levels: 1 }, medium: { n: 'Medium house', w: 3, d: 3, levels: 1 }, family: { n: 'Family house', w: 4, d: 4, levels: 1 }, tall: { n: 'Two-storey house', w: 3, d: 3, levels: 2 } };
  const grid = { x0: -24, z0: 18, cell: 2, cols: 24, rows: 7, levels: 3, storey: 1.5 };

  const recipes = {
    brick: { e: '🧱', n: '3 bricks', cost: { stone: 3 }, bag: 'materials', k: 'brick', q: 3 },
    glass: { e: '🪟', n: '2 glass', cost: { sand: 3 }, bag: 'materials', k: 'glass', q: 2 },
    chair: { e: '🪑', n: 'Chair', cost: { wood: 4 }, bag: 'furniture', k: 'chair', q: 1 },
    table: { e: '🍽️', n: 'Table', cost: { wood: 8 }, bag: 'furniture', k: 'table', q: 1 },
    crib:  { e: '🚼', n: 'Crib', cost: { wood: 12 }, bag: 'furniture', k: 'crib', q: 1 },
    bed:   { e: '🛏️', n: 'Bed', cost: { wood: 18 }, bag: 'furniture', k: 'bed', q: 1 },
    fertilizer: { e: '💩', n: '2 fertilizer', cost: { wood: 1, sand: 1 }, bag: 'supplies', k: 'fertilizer', q: 2 }
  };

  /* wild resources: type, position, where to stand */
  const nodes = [];
  const node = (type, x, z) => nodes.push({ type, x, z, sx: x + 1.15, sz: z });
  [[-35, -20], [-31, -16], [-36, -11], [-29, -7], [-35, -2], [-31, 4], [-37, 9], [-29, 13]].forEach(([x, z]) => node('wood', x, z));
  [[-27, -20], [-33, -24], [-27, -1], [-35, 16], [-28, 20]].forEach(([x, z]) => node('stone', x, z));
  [[-31, -9], [-33, 7], [-26, -13]].forEach(([x, z]) => node('mushroom', x, z));
  nodes.push({ type: 'sand', x: 20.6, z: 12.2, sx: 20.9, sz: 12.2 });
  const nodeKinds = { wood: { e: '🪓', n: 'Forest tree', verb: 'Chop wood', regrow: 900 }, stone: { e: '⛏️', n: 'Rock', verb: 'Mine stone', regrow: 1100 }, mushroom: { e: '🍄', n: 'Mushroom patch', verb: 'Gather mushrooms', regrow: 1300 }, sand: { e: '⏳', n: 'Sand bank', verb: 'Dig sand', regrow: 240 } };

  const orchardPos = i => ({ x: 25.5 + (i % 3) * 5, z: -17 + Math.floor(i / 3) * 5.5 });
  const bedPos = i => ({ x: 25 + (i % 4) * 2.4, z: 11 + Math.floor(i / 4) * 2.6 });
  const basePlot = D.plotPos;
  D.plotPos = i => i >= 100 ? bedPos(i - 100) : basePlot(i);

  const unlocks = { orchard: { e: '🌳', n: 'Orchard', cost: 150, d: 'Nine places for fruit trees, east of the garden.' }, flowers: { e: '💐', n: 'Flower garden', cost: 90, d: 'Twelve flower beds, south-east.' } };

  Object.assign(D.bounds, { x0: -40, x1: 40, z0: -28, z1: 34 });
  Object.assign(D.places, {
    all: { n: 'Whole world', x: 0, z: 2, r: 45 }, orchard: { n: 'Orchard', x: 30, z: -11, r: 19 }, flowers: { n: 'Flower garden', x: 29, z: 13, r: 17 },
    forest: { n: 'Forest', x: -31, z: -3, r: 27 }, build: { n: 'Building land', x: 0, z: 25, r: 26 }
  });
  Object.assign(D, { fruits, materials, furn, clothes, supplies, general, pieces, blueprints, grid, recipes, nodes, nodeKinds, orchardPos, bedPos, unlocks, ORCHARD: 9, BEDS: 12 });
  LG.item = k => D.crops[k] || D.goods[k] || materials[k] || furn[k] || clothes[k] || supplies[k] || general[k];
})(globalThis.LG = globalThis.LG || {});
