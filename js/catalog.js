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
    stairs:     { e: '🪜', n: 'Stairs', slot: 'object', cost: { wood: 5 }, solid: true },
    glasswall:  { e: '🔲', n: 'Glass wall', slot: 'edge', cost: { wood: 1, glass: 2 }, solid: true, glass: true },
    glassroof:  { e: '🏛️', n: 'Glass roof', slot: 'roof', cost: { wood: 1, glass: 2 }, glass: true },
    planter:    { e: '🪴', n: 'Planter bed', slot: 'object', cost: { wood: 3, stone: 1 }, plant: true }
  };
  /* ready-made houses: footprint in grid cells and number of storeys */
  const blueprints = { small: { n: 'Starter house', w: 2, d: 2, levels: 1 }, medium: { n: 'Medium house', w: 3, d: 3, levels: 1 }, family: { n: 'Family house', w: 4, d: 4, levels: 1 }, tall: { n: 'Two-storey house', w: 3, d: 3, levels: 2 },
    greenhouse: { n: 'Greenhouse', w: 3, d: 2, levels: 1, glass: true } };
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

  /* ---------- soil and plant disease ---------- */
  /* drain: how fast it dries; sick: how easily disease starts there */
  const soils = {
    loam:  { e: '🟤', n: 'Loam',       drain: 1,    sick: 1,    col: 0xb98d5c, cost: { wood: 2 },  d: 'Balanced soil.' },
    sandy: { e: '🟡', n: 'Sandy soil', drain: 1.45, sick: 0.75, col: 0xe2c98a, cost: { sand: 2 },  d: 'Drains fast and stays healthier.' },
    clay:  { e: '🟠', n: 'Clay soil',  drain: 0.65, sick: 1.4,  col: 0xb8694a, cost: { stone: 2 }, d: 'Holds water, but disease likes it.' }
  };
  const likes = { loam: ['tomato', 'strawberry', 'herbs', 'rose', 'tulip', 'daisy'], sandy: ['carrot', 'potato', 'onion', 'lavender'], clay: ['corn', 'pumpkin', 'sunflower', 'lily'] };
  for (const k in likes) likes[k].forEach(id => { D.crops[id].soil = k; });
  const naturalSoil = i => i >= 200 ? 'loam' : i >= 100 ? ['loam', 'loam', 'sandy', 'clay'][(i - 100) % 4] : ['sandy', 'sandy', 'loam', 'loam', 'clay', 'clay'][i % 6];
  const diseases = { mildew: { e: '🌫️', n: 'Mildew', col: 0xd9dde2 }, blight: { e: '🍂', n: 'Blight', col: 0x4a3626 }, pests: { e: '🐛', n: 'Pests', col: 0x2f6b1f } };
  Object.assign(supplies, {
    remedy:  it('🧴', 'Plant remedy', 9, { d: 'Cures a sick plant and protects it for a day.' }),
    compost: it('🍂', 'Compost', 7, { d: 'Dig into empty soil: faster growth and less disease for three crops.' }),
    animalmed: it('💊', 'Animal medicine', 12, { d: 'Cures a sick animal. Keep some for the caretaker.' })
  });
  recipes.compost = { e: '🍂', n: '2 compost', cost: { wood: 3 }, bag: 'supplies', k: 'compost', q: 2 };

  /* ---------- storage buildings: one square of building land each ---------- */
  Object.assign(pieces, {
    pantry: { e: '🥫', n: 'Pantry', slot: 'object', cost: { wood: 16, brick: 8 }, solid: true, store: { food: 100, seeds: 80 }, d: 'A separate building: food +100, seeds +80.' },
    shed:   { e: '🛖', n: 'Materials shed', slot: 'object', cost: { wood: 20, stone: 10 }, solid: true, store: { materials: 250, general: 40 }, d: 'A separate building: materials +250, general +40.' },
    barn:   { e: '🏚️', n: 'Barn', slot: 'object', cost: { wood: 30, stone: 6 }, solid: true, store: { supplies: 80, furniture: 40, wardrobe: 30 }, d: 'A separate building: animal supplies +80, furniture +40, wardrobe +30.' }
  });

  /* ---------- the stream and its bridge sites ---------- */
  const river = { z0: -23.6, z1: -21.4 };
  const bridges = [{ x: -30, n: 'Forest bridge' }, { x: 8, n: 'Garden bridge' }];
  const BRIDGE_COST = { wood: 20, stone: 12 };

  /* ---------- redecorating the first house ---------- */
  const paints = {
    wall: [['Cream', 0xfff0dc, 0xc97b63], ['Rose', 0xf6cdd6, 0xb8607a], ['Sage', 0xcfe3c8, 0x6f9469], ['Sky', 0xcbe3f2, 0x5e86a8], ['Butter', 0xffe9a8, 0xc9953f], ['Lilac', 0xded0f0, 0x7d64a6]],
    floor: [['Original', null], ['Oak', 0xc99a62], ['Walnut', 0x8a6446], ['White tile', 0xeef1f2], ['Blue carpet', 0x8fb3d9], ['Rose carpet', 0xe3a3b6], ['Green carpet', 0x9cc79a]],
    furn: [['Original', null], ['Berry', 0xb8476a], ['Ocean', 0x3f7fa6], ['Forest', 0x4f8a5c], ['Sunshine', 0xe8b33a], ['Plum', 0x6f4f8f], ['Snow', 0xf2f2f2]]
  };
  const PAINT_COST = { wall: 20, floor: 8, furn: 10 };
  const tintable = ['bed', 'bath', 'sofa', 'table', 'counter', 'fridge'];
  /* footprints (x by z at rotation 0) of everything that can stand indoors, and the doorway zones kept clear in the first house */
  const indoor = { bed: { w: 1.3, d: 1.85 }, crib: { w: 1.0, d: 0.8 }, chair: { w: 0.6, d: 0.6 }, sofa: { w: 1.5, d: 0.8 }, table: { w: 1.3, d: 1.3 }, cabinet: { w: 1.15, d: 0.6 },
    bookshelf: { w: 1.2, d: 0.4 }, lamp: { w: 0.5, d: 0.5 }, plant: { w: 0.55, d: 0.55 }, rug: { w: 1.7, d: 1.3 }, toybox: { w: 0.9, d: 0.6 }, bathtub: { w: 1.55, d: 0.9 } };
  const doorways = [[-6.9, -5.0, -5.1, -3.9], [-0.9, -7.5, 0.1, -5.5]];
  [-12, -8, -4].forEach(x => doorways.push([x + 1.2, -9.7, x + 2.8, -8.3]));
  [-8, -4].forEach(x => { doorways.push([x - 0.7, -12.4, x + 0.7, -10.6]); doorways.push([x - 0.7, -7.4, x + 0.7, -5.6]); });

  /* ---------- animals growing up ---------- */
  const petGrow = { baby: 2880, adult: 7200 };
  const petStages = { cat: ['Kitten', 'Young cat', 'Cat'], bunny: ['Baby bunny', 'Young rabbit', 'Rabbit'], duck: ['Duckling', 'Young duck', 'Duck'], dog: ['Puppy', 'Young dog', 'Dog'], chicken: ['Chick', 'Pullet', 'Hen'] };

  /* wild resources: type, position, where to stand */
  const nodes = [];
  const node = (type, x, z) => nodes.push({ type, x, z, sx: x + 1.15, sz: z });
  [[-35, -20], [-31, -16], [-36, -11], [-29, -7], [-35, -2], [-31, 4], [-37, 9], [-29, 13]].forEach(([x, z]) => node('wood', x, z));
  [[-27, -20], [-33, -18.5], [-27, -1], [-35, 16], [-28, 20]].forEach(([x, z]) => node('stone', x, z));
  [[-31, -9], [-33, 7], [-26, -13]].forEach(([x, z]) => node('mushroom', x, z));
  nodes.push({ type: 'sand', x: 20.6, z: 12.2, sx: 20.9, sz: 12.2 });
  /* across the stream: only reachable once a bridge is built */
  [[-24, -29], [15, -31]].forEach(([x, z]) => node('ore', x, z));
  [[-34, -30], [23, -28]].forEach(([x, z]) => node('oldwood', x, z));
  [[2, -28], [-11, -31]].forEach(([x, z]) => node('bloom', x, z));
  const nodeKinds = { ore: { e: '⛓️', n: 'Iron seam', verb: 'Mine iron', regrow: 2000 }, oldwood: { e: '🌲', n: 'Old-growth tree', verb: 'Fell timber', regrow: 2000 }, bloom: { e: '🌸', n: 'Wildflower patch', verb: 'Collect flower seeds', regrow: 1440 }, wood: { e: '🪓', n: 'Forest tree', verb: 'Chop wood', regrow: 900 }, stone: { e: '⛏️', n: 'Rock', verb: 'Mine stone', regrow: 1100 }, mushroom: { e: '🍄', n: 'Mushroom patch', verb: 'Gather mushrooms', regrow: 1300 }, sand: { e: '⏳', n: 'Sand bank', verb: 'Dig sand', regrow: 240 } };

  const orchardPos = i => ({ x: 25.5 + (i % 3) * 5, z: -17 + Math.floor(i / 3) * 5.5 });
  const bedPos = i => ({ x: 25 + (i % 4) * 2.4, z: 11 + Math.floor(i / 4) * 2.6 });
  const basePlot = D.plotPos;
  /* greenhouse planters stand wherever the player built them: homestead.sync keeps this table of positions up to date */
  D.gpos = {}; D.GH_MAX = 8;
  D.plotPos = i => i >= 200 ? (D.gpos[i - 200] || { x: 0, z: 0 }) : i >= 100 ? bedPos(i - 100) : basePlot(i);

  const unlocks = { orchard: { e: '🌳', n: 'Orchard', cost: 150, d: 'Nine places for fruit trees, east of the garden.' }, flowers: { e: '💐', n: 'Flower garden', cost: 90, d: 'Twelve flower beds, south-east.' } };

  Object.assign(D.bounds, { x0: -40, x1: 40, z0: -36, z1: 34 });
  Object.assign(D.places, {
    all: { n: 'Whole world', x: 0, z: 2, r: 45 }, orchard: { n: 'Orchard', x: 30, z: -11, r: 19 }, flowers: { n: 'Flower garden', x: 29, z: 13, r: 17 },
    meadow: { n: 'North meadow', x: 0, z: -27, r: 30 }, forest: { n: 'Forest', x: -31, z: -3, r: 27 }, build: { n: 'Building land', x: 0, z: 25, r: 26 }
  });
  Object.assign(D, { fruits, materials, furn, clothes, supplies, general, pieces, blueprints, grid, recipes, nodes, nodeKinds, orchardPos, bedPos, unlocks, ORCHARD: 9, BEDS: 12,
    soils, naturalSoil, diseases, river, bridges, BRIDGE_COST, paints, PAINT_COST, tintable, indoor, doorways, petGrow, petStages });

  /* ---------- phase 2: the larder, recipes and meal buffs ---------- */
  Object.assign(D.goods, {
    milk:  { e: '🥛', n: 'Milk',  cost: 6,  sell: 3,  food: 8,  joy: 2, thirst: 14 },
    honey: { e: '🍯', n: 'Honey', cost: 14, sell: 8,  food: 8,  joy: 6, thirst: 0 }
  });
  /* raw meat comes from butchering your own birds. It cannot be eaten raw, only cooked. */
  Object.assign(D.goods, {
    chickenmeat: { e: '🍗', n: 'Chicken meat', sell: 10, food: 0, joy: 0, thirst: 0, raw: true, d: 'Raw. Cook it first.' },
    duckmeat:    { e: '🦃', n: 'Duck meat',    sell: 13, food: 0, joy: 0, thirst: 0, raw: true, d: 'Raw. Cook it first.' }
  });
  D.pets.chicken.meat = { k: 'chickenmeat', n: 2 }; D.pets.duck.meat = { k: 'duckmeat', n: 2 };
  /* meal buffs last this many game minutes; they run down in sim, and ignore sleep time */
  const buffs = {
    swift:     { e: '👟', n: 'Swift Steps',    d: 'Walk 20% faster.',                          min: 300 },
    energized: { e: '⚡', n: 'Energized',      d: 'Energy drains 30% more slowly.',            min: 360 },
    warm:      { e: '🧣', n: 'Warmth',         d: 'Immune to winter cold, like a warm coat.',  min: 420 },
    romantic:  { e: '💞', n: 'Romantic Spark', d: '25% more closeness from time together.',    min: 300 }
  };
  /* need: ingredient -> count. where: 'any' (stove or campfire) or 'camp' (campfire only). Every dish beats its raw parts. */
  const dish = (id, e, n, need, food, thirst, joy, buff, where) => ({ id, e, n, need, food, thirst, joy, buff, where: where || 'any', sell: 12 + Object.values(need).reduce((a, b) => a + b, 0) * 8 });
  const dishes = Object.fromEntries([
    dish('omelette',    '🍳', 'Herb Omelette',      { egg: 2, herbs: 1 },                        48, 4, 8,  'energized'),
    dish('berrypie',    '🥧', 'Berry Pie',          { berries: 2, egg: 1, honey: 1 },            52, 6, 16, 'romantic'),
    dish('stew',        '🍲', 'Hearty Stew',        { potato: 1, carrot: 1, onion: 1, mushroom: 1 }, 72, 12, 8, 'warm'),
    dish('honeytea',    '🍵', 'Honey Tea',          { herbs: 1, honey: 1 },                       6, 55, 10, 'warm'),
    dish('chowder',     '🥣', 'Fish Chowder',       { fish: 1, milk: 1, potato: 1 },              68, 14, 8, 'warm'),
    dish('picnic',      '🧺', 'Picnic Basket',      { bread: 1, egg: 1, apple: 1, tomato: 1 },    62, 12, 18, 'romantic'),
    dish('tomatosoup',  '🍅', 'Tomato Soup',        { tomato: 2, herbs: 1 },                      44, 22, 4, 'warm'),
    dish('friedfish',   '🐟', 'Pan-fried Fish',     { fish: 1, herbs: 1 },                        52, 2, 6,  'energized'),
    dish('roastfish',   '🔥', 'Campfire Roast Fish',{ fish: 2 },                                  58, 2, 10, 'swift', 'camp'),
    dish('roastcorn',   '🌽', 'Roast Corn',         { corn: 2 },                                  52, 4, 10, 'swift', 'camp'),
    dish('bakedpotato', '🥔', 'Embers Baked Potato',{ potato: 2 },                                50, 0, 6,  'warm', 'camp'),
    dish('skewers',     '🍢', 'Mushroom Skewers',   { mushroom: 2, onion: 1 },                    42, 2, 8,  'swift', 'camp'),
    dish('fruitsalad',  '🥗', 'Fruit Salad',        { apple: 1, orange: 1, strawberry: 1 },       38, 24, 16, 'swift'),
    dish('lassi',       '🥤', 'Mango Lassi',        { mango: 1, milk: 1, honey: 1 },              26, 42, 18, 'romantic'),
    dish('cherrytart',  '🥮', 'Cherry Tart',        { cherry: 2, egg: 1, milk: 1 },               54, 6, 18, 'romantic'),
    dish('cobbler',     '🍑', 'Peach Cobbler',      { peach: 2, honey: 1, milk: 1 },              56, 8, 16, 'romantic'),
    dish('lemonade',    '🍋', 'Honey Lemonade',     { lemon: 2, honey: 1 },                        8, 62, 8, 'swift'),
    dish('pumpkinsoup', '🎃', 'Pumpkin Soup',       { pumpkin: 1, milk: 1, onion: 1 },            74, 16, 8, 'warm'),
    dish('cornchowder', '🌽', 'Corn Chowder',       { corn: 1, milk: 1, potato: 1 },              66, 14, 8, 'warm'),
    dish('stirfry',     '🥘', 'Garden Stir-fry',    { carrot: 1, onion: 1, tomato: 1, mushroom: 1 }, 58, 8, 8, 'energized'),
    dish('smoothie',    '🍓', 'Strawberry Smoothie',{ strawberry: 2, milk: 1 },                   28, 38, 14, 'energized'),
    dish('sandwich',    '🥪', 'Egg Sandwich',       { bread: 1, egg: 1, tomato: 1 },              52, 4, 6,  'energized'),
    dish('orangejuice', '🧃', 'Fresh Orange Juice', { orange: 2 },                                10, 52, 8, 'swift'),
    dish('honeycake',   '🍰', 'Honey Cake',         { egg: 1, milk: 1, honey: 2 },                48, 6, 22, 'romantic'),
    dish('roastchicken','🍗', 'Roast Chicken',      { chickenmeat: 1, herbs: 1, potato: 1 },      80, 4, 14, 'energized'),
    dish('drumsticks',  '🍖', 'Campfire Drumsticks',{ chickenmeat: 1 },                           56, 2, 10, 'swift', 'camp'),
    dish('chickensoup', '🍲', 'Chicken Soup',       { chickenmeat: 1, carrot: 1, onion: 1 },      66, 26, 8, 'warm'),
    dish('chickenpie',  '🥧', 'Chicken Pie',        { chickenmeat: 1, egg: 1, potato: 1, milk: 1 }, 84, 6, 16, 'romantic'),
    dish('chickenfry',  '🥘', 'Chicken Stir-fry',   { chickenmeat: 1, onion: 1, tomato: 1, mushroom: 1 }, 76, 8, 10, 'energized'),
    dish('chickensand', '🥪', 'Chicken Sandwich',   { bread: 1, chickenmeat: 1, tomato: 1 },      64, 4, 8, 'energized'),
    dish('roastduck',   '🦆', 'Roast Duck',         { duckmeat: 1, apple: 1, herbs: 1 },          84, 4, 18, 'romantic'),
    dish('duckstew',    '🍲', 'Duck and Root Stew', { duckmeat: 1, potato: 1, carrot: 1, onion: 1 }, 88, 14, 10, 'warm'),
    dish('platter',     '🍽️', 'Harvest Platter',    { pumpkin: 1, corn: 1, potato: 1, apple: 1, carrot: 1 }, 92, 10, 20, 'warm')
  ].map(d => [d.id, d]));
  for (const k in dishes) D.goods[k] = dishes[k];
  D.dishes = dishes; D.buffs = buffs;
  D.camp = { x: 3.5, z: 10.4 }; D.spots.camp = { x: 3.5, z: 9.2, face: 0 };

  /* ---------- phase 2: machines, fish, festivals, companions ---------- */
  Object.assign(D.goods, {
    cheese: { e: '🧀', n: 'Aged cheese', sell: 30, food: 26, joy: 6, thirst: 0 },
    jam:    { e: '🍯', n: 'Fruit jam',   sell: 22, food: 16, joy: 8, thirst: 0 }
  });
  Object.assign(materials, {
    wool:   it('🧶', 'Wool',   12, { sell: 5, d: 'Soft wool, bought at the market. Spin it on a loom.' }),
    cotton: it('☁️', 'Cotton', 10, { sell: 4, d: 'Raw cotton, bought at the market. Spin it on a loom.' }),
    cloth:  it('🧵', 'Cloth',   0, { sell: 16, d: 'Woven on a loom. Sewn into outfits.' })
  });
  materials.cloth.cost = 0;
  const art = (e, n, cost, machine, d, extra) => it(e, n, cost, Object.assign({ machine, d, h: 0.9 }, extra));
  Object.assign(furn, {
    hive:        art('🐝', 'Beehive', 80, 'hive', 'Makes honey. Twice as fast with a blooming flower bed within ten paces.'),
    cheesepress: art('🧀', 'Cheese press', 110, 'cheese', 'Two milk become one aged cheese in eight hours.'),
    jar:         art('🫙', 'Preserve jars', 70, 'jam', 'Two pieces of fruit become jam in six hours.'),
    loom:        art('🧵', 'Loom', 120, 'loom', 'Two wool or cotton become cloth in eight hours.', { h: 1.3 }),
    pond:        art('🪷', 'Garden pond', 150, 'pond', 'Shows up to four of your caught fish. Fish in it never spoil.', { slots: 4, h: 0.3 }),
    aquarium:    art('🐠', 'Aquarium', 200, 'pond', 'Shows up to three caught fish indoors.', { slots: 3, h: 1.0 }),
    petbowl:     art('🥣', 'Pet bowl', 18, 'bowl', 'Fill it with pet food. Dogs and cats eat from it.', { h: 0.2 }),
    trophy_spring: it('🏆', 'Bloom Show trophy', 0, { sell: 0, noShop: true, trophy: 0, h: 0.8, d: 'Won at the Spring Flower Bloom Show.' }),
    trophy_summer: it('🏆', 'Harvest Fair trophy', 0, { sell: 0, noShop: true, trophy: 1, h: 0.8, d: 'Won at the Summer Harvest and Fishing Fair.' }),
    trophy_autumn: it('🏆', 'Cook-Off trophy', 0, { sell: 0, noShop: true, trophy: 2, h: 0.8, d: 'Won at the Autumn Grand Cook-Off.' }),
    trophy_winter: it('🏆', 'Lantern trophy', 0, { sell: 0, noShop: true, trophy: 3, h: 0.8, d: 'Won at the Winter Lantern Festival.' })
  });
  for (const k in furn) if (furn[k].noShop) furn[k].cost = 0;
  Object.assign(clothes, {
    tunic:   it('👘', 'Woven tunic', 0, { slot: 'top', col: 0xd9a05b, noShop: true, d: 'Sewn from loom cloth.' }),
    knit:    it('🧥', 'Cosy knit', 0, { slot: 'top', col: 0x5f8f7a, warm: true, noShop: true, d: 'Sewn from loom cloth. Keeps the cold off.' }),
    chef:    it('🥼', 'Chef jacket', 0, { slot: 'top', col: 0xf3efe6, noShop: true, d: 'Prize of the Autumn Grand Cook-Off.' }),
    lantern_cape: it('🧥', 'Lantern cape', 0, { slot: 'top', col: 0xc0392b, warm: true, noShop: true, d: 'Prize of the Winter Lantern Festival.' })
  });
  for (const k in clothes) if (clothes[k].noShop) clothes[k].cost = 0;
  general.lantern = it('🏮', 'Paper lantern', 30, { d: 'Handmade. Enter it in the Winter Lantern Festival.' });
  Object.assign(recipes, {
    tunic:   { e: '👘', n: 'Woven tunic', cost: { cloth: 3 }, bag: 'wardrobe', k: 'tunic', q: 1 },
    knit:    { e: '🧥', n: 'Cosy knit', cost: { cloth: 5 }, bag: 'wardrobe', k: 'knit', q: 1 },
    lantern: { e: '🏮', n: 'Paper lantern', cost: { wood: 2, glass: 1 }, bag: 'general', k: 'lantern', q: 1 }
  });
  /* where: 'lake' (south) or 'stream' (north meadow, across a bridge). seasons 0..3, hours [from, to) or null, rain: only while it rains */
  const fish = (id, e, n, where, sell, seasons, hours, rare, rain) => ({ id, e, n, where, sell, seasons, hours, rare: !!rare, rain: !!rain, food: Math.round(20 + sell / 3), joy: rare ? 8 : 3, thirst: 0 });
  const ALL = [0, 1, 2, 3];
  const fishes = Object.fromEntries([
    fish('fish',      '🐟', 'Fresh fish',    'lake',   14, ALL, null),
    fish('perch',     '🐠', 'Perch',         'lake',   16, [0, 1], [6, 18]),
    fish('carp',      '🐡', 'Carp',          'lake',   18, [1, 2], null),
    fish('tench',     '🐟', 'Tench',         'lake',   20, [0], [5, 9]),
    fish('catfish',   '🐟', 'Catfish',       'lake',   32, [1, 2], [21, 29], true),
    fish('eel',       '🐍', 'Silver eel',    'lake',   48, ALL, null, true, true),
    fish('koi',       '🎏', 'Golden koi',    'lake',   64, [1], [11, 17], true),
    fish('pike',      '🐟', 'Winter pike',   'lake',   26, [3], null),
    fish('moonfish',  '🌙', 'Moonfish',      'lake',   75, [3], [20, 28], true),
    fish('minnow',    '🐟', 'Minnow',        'stream',  8, ALL, null),
    fish('trout',     '🐟', 'Brook trout',   'stream', 24, [0, 2], [7, 16]),
    fish('grayling',  '🐟', 'Grayling',      'stream', 28, [2], [5, 9]),
    fish('salmon',    '🍣', 'Wild salmon',   'stream', 40, [2], null, true),
    fish('crayfish',  '🦞', 'Crayfish',      'stream', 22, [1], [20, 28]),
    fish('rainbow',   '🌈', 'Rainbow trout', 'stream', 58, ALL, null, true, true)
  ].map(f => [f.id, f]));
  for (const k in fishes) if (k !== 'fish') D.goods[k] = fishes[k];
  Object.assign(D.goods.fish, { rare: false });
  D.fishes = fishes;
  D.streamSpots = { p1: { x: 7.2, z: -25.4, face: 0 }, p2: { x: 8.8, z: -25.4, face: 0 } };
  D.fishPrices = { rareBonus: 1.8, wantBonus: 2.6 };
  /* seasonal festivals on the last day of each season */
  D.festivals = [
    { n: 'Spring Flower Bloom Show', e: '🌸', cat: 'flower', ask: 'Enter your best flower', coins: [120, 60, 30], prize: { seeds: { lily: 3 } }, trophy: 'trophy_spring' },
    { n: 'Summer Harvest and Fishing Fair', e: '🧺', cat: 'harvest', ask: 'Enter your best crop or fish', coins: [120, 60, 30], prize: { seeds: { pumpkin: 3 } }, trophy: 'trophy_summer' },
    { n: 'Autumn Grand Cook-Off', e: '🥘', cat: 'dish', ask: 'Enter your best dish', coins: [140, 70, 35], prize: { wardrobe: 'chef' }, trophy: 'trophy_autumn' },
    { n: 'Winter Lantern Festival', e: '🏮', cat: 'lantern', ask: 'Enter a paper lantern', coins: [100, 50, 25], prize: { wardrobe: 'lantern_cape' }, trophy: 'trophy_winter' }
  ];
  D.festivalRivals = ['Old Mabel', 'Young Teo', 'Baker Anselm', 'Widow Rue', 'Miller Ines'];
  furn.blanket = it('🧺', 'Picnic blanket', 40, { d: 'Spread it in the garden. Sit down to eat outdoors together.', h: 0.05, soft: true, use: 'picnic' });
  D.focus = { balanced: { n: 'Balanced', e: '⚖️', d: 'Does whatever is most needed.' }, farm: { n: 'Farm & Garden', e: '🌱', d: 'Crops, flower beds and orchard trees first.' },
    animals: { n: 'Animals & Foraging', e: '🐾', d: 'Animals, berries, fishing and wood first.' }, home: { n: 'Home & Family', e: '🏠', d: 'Cooking, cleaning, the children and the house first.' } };
  D.pets.dog.companion = true; D.pets.cat.companion = true;
  LG.item = k => D.crops[k] || D.goods[k] || materials[k] || furn[k] || clothes[k] || supplies[k] || general[k];
})(globalThis.LG = globalThis.LG || {});
