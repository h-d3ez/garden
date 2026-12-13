/* Inventory and trading rules. Every change goes through here; counts can never go negative. */
(function (LG) {
  'use strict';
  const D = LG.data;
  const CAP = { food: 100, seeds: 80, supplies: 60, materials: 300, furniture: 40, wardrobe: 30, general: 60 };
  const total = (S, bag) => Object.values(S[bag]).reduce((a, b) => a + b, 0);
  /* cabinets and the separate storage buildings add room */
  const bonus = (b, bag) => b.p === 'cabinet' ? bag === 'materials' || bag === 'general' ? 40 : 0 : D.pieces && D.pieces[b.p] && D.pieces[b.p].store && D.pieces[b.p].store[bag] || 0;
  const cap = (S, bag) => CAP[bag] + (S.build || []).reduce((n, b) => n + bonus(b, bag), 0);
  const room = (S, bag) => Math.max(0, cap(S, bag) - total(S, bag));
  const has = (S, bag, k, n = 1) => (S[bag][k] || 0) >= n;
  function add(S, bag, k, n = 1) {
    if (!(k in S[bag]) || !Number.isInteger(n) || n < 0) return 0;
    const got = Math.min(n, room(S, bag)); S[bag][k] += got; return got;
  }
  function take(S, bag, k, n = 1) {
    if (!Number.isInteger(n) || n <= 0 || !has(S, bag, k, n)) return false;
    S[bag][k] -= n; return true;
  }
  const ok = msg => ({ ok: true, msg }), no = msg => ({ ok: false, msg });
  function spend(S, cost) { if (S.coins < cost) return false; S.coins -= cost; return true; }

  function buy(S, kind, k) {
    if (kind === 'seed') {
      const c = D.crops[k]; if (!c) return no('Unknown seed');
      if (!room(S, 'seeds')) return no('Seed storage is full');
      if (!spend(S, c.cost)) return no('Not enough coins');
      add(S, 'seeds', k); return ok('Bought ' + c.n + ' seed');
    }
    if (kind === 'good') {
      const g = D.goods[k]; if (!g || !g.cost) return no('Not for sale');
      const bag = k === 'petfood' ? 'supplies' : 'food';
      if (!room(S, bag)) return no('Storage is full');
      if (!spend(S, g.cost)) return no('Not enough coins');
      add(S, bag, k); return ok('Bought ' + g.n);
    }
    if (kind === 'pet') {
      const p = D.pets[k]; if (!p) return no('Unknown animal');
      if (S.pets.length >= D.MAX_PETS) return no('The pet yard is full');
      if (!spend(S, p.cost)) return no('Not enough coins');
      S.pets.push(LG.state.newPet(S, k)); return ok('Welcome home, ' + p.n + '!');
    }
    if (kind === 'plot') {
      if (S.plots.length >= D.MAX_PLOTS) return no('The garden is fully expanded');
      const cost = plotCost(S);
      if (!spend(S, cost)) return no('Not enough coins');
      for (let i = 0; i < 6 && S.plots.length < D.MAX_PLOTS; i++) S.plots.push(LG.state.emptyPlot());
      return ok('The garden grew by six plots');
    }
    return no('Unknown purchase');
  }
  const plotCost = S => S.plots.length >= 18 ? 220 : 120;
  function sell(S, bag, k) {
    const it = LG.item(k);
    if (!it || !['food', 'supplies', 'materials', 'furniture', 'wardrobe', 'general'].includes(bag) || !(it && it.sell) || !take(S, bag, k)) return no('Nothing to sell');
    S.coins += it.sell; return ok('Sold ' + it.e + ' for 🪙' + it.sell);
  }
  /* Sell everything above a sensible reserve of each food, so a full basket never stalls the garden. */
  function sellExtras(S, keep = 6) {
    let coins = 0, items = 0;
    for (const k in S.food) { const n = S.food[k] - keep; if (n > 0 && take(S, 'food', k, n)) { coins += n * LG.item(k).sell; items += n; } }
    if (!items) return no('Nothing spare to sell (' + keep + ' of each is kept)');
    S.coins += coins; return ok('Sold ' + items + ' spare items for 🪙' + coins);
  }
  /* Safety net so a broke player is never permanently stuck. Once per day. */
  function aid(S) {
    const day = LG.clock(S).day;
    const edible = Object.keys(S.food).some(k => S.food[k] > 0 && !LG.item(k).flower && !LG.item(k).raw);
    if (edible || S.coins >= D.goods.bread.cost || S.aidDay === day) return false;
    S.aidDay = day; add(S, 'food', 'bread', 3);
    const noSeeds = total(S, 'seeds') === 0 && !S.plots.some(p => p.crop && !p.dead);
    if (noSeeds) add(S, 'seeds', 'carrot', 3);
    LG.emit(S, 'toast', noSeeds ? 'A neighbour left bread and carrot seeds at the door.' : 'A neighbour left some bread at the door.');
    return true;
  }
  LG.economy = { cap, CAP, bonus, total, room, has, add, take, buy, sell, sellExtras, plotCost, aid };
})(globalThis.LG = globalThis.LG || {});
