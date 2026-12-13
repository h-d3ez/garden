/* The brain of whichever character you are not playing: a priority-scored decision system. Each option states a score, a reason and an activity.
   The highest-scoring option that is actually possible wins. */
(function (LG) {
  'use strict';
  const D = LG.data, A = LG.actions, E = LG.economy;

  const FOCUS = { balanced: null, farm: 'farm', animals: 'animals', home: 'home' };
  const CAT = { plant: 'farm', water: 'farm', harvest: 'farm', treat: 'farm', clear: 'farm', amend: 'farm', pickTree: 'farm', waterTree: 'farm', tend: 'farm',
    fillFeed: 'animals', fillWater: 'animals', cleanYard: 'animals', treatPet: 'animals', collect: 'animals', washPet: 'animals', playPet: 'animals', forage: 'animals', fish: 'animals', fishAt: 'animals', gather: 'animals',
    clean: 'home', cook: 'home', cookAt: 'home', feedKid: 'home', washKid: 'home', playKid: 'home', teachKid: 'home', tuckKid: 'home', storyKid: 'home', yardKid: 'home', picnic: 'home', study: 'home', lounge: 'home', craft: 'home', carryKid: 'home', putDownKid: 'home', rubBack: 'home', talkBump: 'home', bringSnack: 'home' };
  const OUTBURSTS = ['yell', 'stomp', 'storm'];
  const urgency = (v, from) => v >= from ? 0 : (from - v) / from;

  function options(S, who, selfCareOnly) {
    const p = S.chars[who], c = LG.clock(S), out = [];
    const add = (score, why, type, target, extra) => out.push({ score, why, type, target, extra });
    /* a real recipe beats the plain two-ingredient meal when the basket allows one */
    const dish = LG.kitchen.cookable(S).filter(d => d.where === 'any' && !(S.food[d.id] > 1))[0];
    const night = c.hour >= 22 || c.hour < 6, wet = S.weather.type === 'rain' || S.weather.type === 'storm';

    /* survival needs */
    if (p.thirst < 55) add(40 + urgency(p.thirst, 55) * 80, 'I’m thirsty', 'drink');
    if (p.hunger < 55) {
      const s = 40 + urgency(p.hunger, 55) * 80;
      if (A.bestFood(S, who)) add(s, 'I’m hungry', 'eat');
      if (p.hunger > 25 && dish) add(s + 5, 'I’ll cook ' + dish.n.toLowerCase() + ' for us', 'cookAt', dish.id);
      else if (p.hunger > 25 && A.ingredients(S).length === 2 && S.food.meal < 1) add(s + 4, 'I’ll cook us something proper', 'cook');
    }
    if (p.energy < 25) add(45 + urgency(p.energy, 25) * 70, 'I’m exhausted', 'sleep');
    if ((night || c.hour + c.min / 60 >= 21.5) && p.energy < 88) add(66, 'It’s bedtime', 'sleep'); // half past nine: in bed by ten, up at six
    if (p.hygiene < 40) add(35 + urgency(p.hygiene, 40) * 40, 'I need a bath', 'bathe');
    if (selfCareOnly) return out;
    const base = out.length;

    /* anger */
    const since0 = S.rel.cool['rage' + who];
    if (p.temper >= 45 && (since0 === undefined || S.time - since0 > 150)) {
      if (p.temper >= 75 && S.rel.argument) add(58 + LG.rand(S) * 16, 'I need to get away', 'storm');
      if (p.temper >= 85 || p.temper >= 55 && S.rel.argument) add(58 + LG.rand(S) * 16, 'I’m so angry', 'yell');
      add(54 + LG.rand(S) * 8, 'I need to let this out', 'stomp');
      add(42 + LG.rand(S) * 18, 'Deep breaths', 'calm');
    }

    /* responsibilities */
    if (!night && p.energy > 20) {
      LG.allPlots(S).forEach(([i, q]) => {
        if (!q.crop) return;
        const near = -LG.dist(p, D.plotPos(i)) * 0.15;
        if (q.dead) add(24 + near, 'That plant didn’t make it', 'clear', i);
        else if (q.sick && E.has(S, 'supplies', 'remedy')) add(52 + near, 'The ' + D.crops[q.crop].n.toLowerCase() + ' looks ill', 'treat', i);
        else if (q.growth >= D.crops[q.crop].grow) add(44 + near, 'The ' + D.crops[q.crop].n.toLowerCase() + ' is ready', 'harvest', i);
        else if (q.water < 40 && !wet) add(38 + (40 - q.water) * 0.8 + near, 'The ' + D.crops[q.crop].n.toLowerCase() + ' is thirsty', 'water', i);
      });
      if (S.unlocks.flowers && c.hour < 18) {
        const bed = S.beds.findIndex(q => !q.crop), fk = Object.keys(S.seeds).filter(s => S.seeds[s] > 0 && D.crops[s] && D.crops[s].flower)[0];
        if (bed >= 0 && fk) add(26, 'The flower bed is empty', 'plant', bed + 100, fk);
      }
      { const gk = Object.keys(S.gplots || {}).find(k => !S.gplots[k].crop && LG.estate.sheltered(S, +k + 200)), sk = Object.keys(S.seeds).filter(s => S.seeds[s] > 0 && D.crops[s])[0];
        if (gk !== undefined && sk) add(LG.clock(S).season === 3 ? 42 : 30, 'The greenhouse bed is empty', 'plant', +gk + 200, sk); }
      const empty = S.plots.findIndex(q => !q.crop);
      if (empty >= 0 && c.hour < 18) {
        const k = Object.keys(S.seeds).filter(s => S.seeds[s] > 0 && D.crops[s]).sort((a, b) => S.seeds[b] - S.seeds[a])[0];
        if (k) add(27, 'There’s room to plant', 'plant', empty, k);
      }
      if (S.pets.length) {
        if (S.yard.feed < 4) add(64, 'The animals need food', 'fillFeed');
        if (S.yard.water < 35) add(63, 'The water bowl is low', 'fillWater');
        if (S.yard.clean < 35) add(48, 'The animal yard is filthy', 'cleanYard');
        S.pets.forEach(q => {
          if (q.hasEgg) add(33, 'There’s an egg to collect', 'collect', q.id);
          if (q.sick && S.supplies.animalmed > 0) add(70, q.name + ' is unwell', 'treatPet', q.id);
          if (q.clean < 35) add(30, q.name + ' is grubby', 'washPet', q.id);
          if (q.happiness < 50) add(26 + (50 - q.happiness) * 0.4, q.name + ' wants to play', 'playPet', q.id);
        });
      }
      if (Object.keys(S.food).reduce((n, k) => n + (LG.item(k).flower ? 0 : S.food[k]), 0) < 8) {
        const i = S.bushes.findIndex((t, n) => !A.defs.forage.check(S, who, n));
        if (i >= 0) add(31, 'I’ll pick some berries', 'forage', i);
        if (c.hour >= 6 && c.hour < 20) add(28, 'Maybe the fish are biting', 'fish');
      }
      if (S.house.clean < 65) add(25 + (65 - S.house.clean) * 0.7, 'The house is getting messy', 'clean');
      if (c.hour >= 17 && c.hour < 20 && dish) add(31, 'Time to make ' + dish.n.toLowerCase(), 'cookAt', dish.id);
    else if (c.hour >= 17 && c.hour < 20 && S.food.meal < 2 && A.ingredients(S).length === 2) add(30, 'Time to make dinner', 'cook');
    }
    LG.homestead.aiOptions(S, who, add);
    LG.estate.aiOptions(S, who, add);
    /* the player: approach only when they are free */
    const h = S.chars[A.other(who)], them = LG.name(S, A.other(who));
    if (h.alive && !h.act && !night) {
      const since = S.time - (S.rel.cool.approach === undefined ? -9999 : S.rel.cool.approach);
      if (since > 240) {
        if (!S.rel.argument && (p.social < 55 || h.happiness < 35)) add(36 + urgency(p.social, 55) * 30, h.happiness < 35 ? them + ' looks low' : 'I want to be near ' + them, S.rel.affection > 50 ? 'hug' : 'talk');
        else if (!S.rel.argument && since > 420) add(22, 'I want to hear about ' + them + '’s day', 'talk');
        /* a busy garden must not crowd out the relationship: after hours apart it comes before ordinary chores */
        if (!S.rel.argument && S.rel.apartFor > 360) add(Math.min(68, 46 + (S.rel.apartFor - 360) / 30), 'We haven’t talked in hours', 'talk');
      }
    }
    /* enjoyment */
    if (!night) {
      if (p.creativity < 75) add(14 + (75 - p.creativity) * 0.35, 'I feel like making something', 'craft');
      if (p.happiness < 70 || p.energy < 50) add(13 + (70 - p.happiness) * 0.3, 'I’ll rest a while', 'relax');
      if (S.pets.length) { const q = S.pets[Math.floor(LG.rand(S) * S.pets.length)]; add(13 + LG.rand(S) * 6, 'Visiting ' + q.name, 'playPet', q.id); }
    }
    /* Partner Focus: what the partner leans towards when nothing is urgent. Needs and emergencies (scores of 60 and up) never yield. */
    const lean = FOCUS[S.focus];
    if (lean) for (const o of out) { const cat = CAT[o.type]; if (cat && o.score < 60) o.score += cat === lean ? 12 : -3; }
    return out;
  }

  function stroll(S, who) {
    const wet = S.weather.type === 'rain' || S.weather.type === 'storm', night = LG.clock(S).hour >= 21;
    const areas = wet || night ? [D.rooms[3], D.rooms[4], D.rooms[5]] : [{ x: 6, z: 1 }, { x: -10, z: 1 }, { x: 8, z: 9 }, { x: -3, z: -2 }];
    const a = areas[Math.floor(LG.rand(S) * areas.length)];
    A.start(S, who, 'walk', { x: a.x + LG.rand(S) * 2 - 1, z: a.z + LG.rand(S) * 2 - 1 });
  }

  function decide(S, who, selfCareOnly) {
    const p = S.chars[who];
    const list = options(S, who, selfCareOnly).sort((a, b) => b.score - a.score);
    for (const o of list) {
      if (LG.homestead.carried(S, who) && !LG.homestead.light(o.type)) LG.homestead.putDown(S, who); /* hands full: set the child down before heavier work */
      const r = A.start(S, who, o.type, o.target, o.extra, o.score > 80);
      if (r.ok) { p.thought = o.why; if (OUTBURSTS.includes(o.type) || o.type === 'calm') S.rel.cool['rage' + who] = S.time; if (A.defs[o.type].social) S.rel.cool.approach = S.time; return o; }
    }
    if (!selfCareOnly) { p.thought = 'Taking a stroll'; stroll(S, who); }
    return null;
  }

  /* Critical needs interrupt ordinary tasks. */
  function interrupt(S, who) {
    const p = S.chars[who], a = p.act;
    if (!a || a.type === 'nap' || a.type === 'engaged' || a.social) return;
    if (['eat', 'drink', 'cook', 'cookAt'].includes(a.type)) return;
    if (a.type === 'sleep' && a.stage === 'do' && who !== S.player && LG.homestead.babyCalls(S, who)) { A.stop(S, who); return; }
    if (p.thirst < 15) A.stop(S, who);
    else if (p.hunger < 15 && A.bestFood(S, who)) A.stop(S, who);
  }

  /* The AI character buys bread from the shared purse rather than starve. */
  function provisions(S, who) {
    const p = S.chars[who];
    if (p.hunger < 30 && !A.bestFood(S, who) && E.buy(S, 'good', 'bread').ok) { p.thought = 'I bought some bread'; LG.emit(S, 'toast', LG.name(S, who) + ' bought bread 🍞'); }
    if (E.room(S, 'food') < 6) { const r = E.sellExtras(S, 8); if (r.ok) LG.emit(S, 'toast', LG.name(S, who) + ': ' + r.msg.toLowerCase()); }
    if (!E.has(S, 'supplies', 'remedy') && S.coins >= 40 && LG.allPlots(S).some(([, q]) => q.sick) && LG.homestead.command(S, who, { op: 'shop', kind: 'supplies', k: 'remedy', n: 1 }).ok) LG.emit(S, 'toast', LG.name(S, who) + ' bought plant remedy 🧴');
    if (!E.total(S, 'seeds') && S.coins >= 40 && S.plots.some(q => !q.crop)) { for (let i = 0; i < 4; i++) E.buy(S, 'seed', 'carrot'); LG.emit(S, 'toast', LG.name(S, who) + ' bought carrot seeds 🥕'); }
    if (S.pets.length && S.yard.feed < 2 && !E.has(S, 'supplies', 'petfood') && !E.has(S, 'food', 'carrot') && S.coins >= 40) E.buy(S, 'good', 'petfood');
  }

  function think(S, who, selfCareOnly) {
    const p = S.chars[who];
    if (!p.alive) return;
    interrupt(S, who);
    if (who !== S.player) provisions(S, who);
    if (!p.act) decide(S, who, selfCareOnly);
  }
  /* The most useful thing the player could do now. Reading it never changes the game. */
  function suggest(S) {
    const who = S.player, p = S.chars[who];
    if (!p || !p.alive || p.act || S.gameOver) return null;
    const seed = S.seed, list = options(S, who, false).sort((a, b) => b.score - a.score);
    S.seed = seed;
    return list.find(o => o.score >= 24 && !OUTBURSTS.includes(o.type) && !(A.defs[o.type].check && A.defs[o.type].check(S, who, o.target, o.extra))) || null;
  }
  LG.ai = { think, options, decide, suggest };
})(globalThis.LG = globalThis.LG || {});
