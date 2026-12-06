/* Panels and popups for storage, shops, building, family and the wider world. */
(function (LG) {
  'use strict';
  function create(app, ui, k) {
    const D = LG.data, A = LG.actions, E = LG.economy, H = LG.homestead, { esc, btn, bar } = Object.assign({ bar: k.bar }, ui);
    let bagTab = 'food', shopTab = 'seed', sort = 'name', who = 'h', remove = null;
    const build = { open: false, tool: 'place', piece: 'floor', plan: 'small', level: 0 };

    const BAGS = { food: '🧺 Food basket', seeds: '🌱 Seed storage', supplies: '🐾 Animal supplies', materials: '🧱 Materials', furniture: '🛋️ Furniture', wardrobe: '👗 Wardrobe', general: '📦 General' };
    const info = (bag, id) => bag === 'seeds' ? D.crops[id] || D.fruits[id] : LG.item(id);
    const describe = (S, bag, id) => {
      const it = info(bag, id);
      if (bag === 'seeds') return D.fruits[id] ? 'Sapling. Plant it in the orchard.' : `Grows in about ${Math.round(it.grow / 60)} game hours. Harvest sells for 🪙${it.sell}.` + (it.flower ? ' Fits plots and flower beds.' : '');
      if (id === 'petfood') return 'Fills the animal feeder.';
      if (bag === 'food') return it.flower ? 'A flower. A treasured gift.' : `Hunger +${it.food}. Sells for 🪙${it.sell}.`;
      return (it.d || '') + (it.sell ? ` Sells for 🪙${it.sell}.` : '');
    };
    const item = (e, name, desc, buttons) => `<div class="item"><span class="ico">${e}</span><div><b>${name}</b><small>${desc}</small></div><div class="row wrap end">${buttons}</div></div>`;
    const tabs = (map, cur, cmd) => `<div class="row wrap">${Object.entries(map).map(([id, n]) => btn(n, cmd, id, cur === id ? 'on' : '')).join('')}</div>`;
    const costText = cost => Object.entries(cost).map(([id, n]) => n + ' ' + LG.item(id).e).join(' ');

    function bag(S) {
      const rows = Object.keys(S[bagTab]).filter(id => S[bagTab][id] > 0).map(id => ({ id, it: info(bagTab, id), n: S[bagTab][id] }))
        .sort((a, b) => sort === 'qty' ? b.n - a.n : sort === 'value' ? (b.it.sell || 0) - (a.it.sell || 0) : a.it.n.localeCompare(b.it.n));
      const sell = r => r.it.sell && bagTab !== 'seeds' ? btn('Sell 🪙' + r.it.sell, 'sell', bagTab + ':' + r.id) : '';
      const acts = r => {
        if (bagTab === 'food') return (r.it.flower ? '' : btn('Eat', 'eat', r.id)) + btn('Gift', 'gift', r.id) + Object.entries(H.transfers).filter(([, t]) => t.ok('food', r.id)).map(([how, t]) => btn(t.label, 'transfer', how + ':' + r.id)).join('') + sell(r);
        if (bagTab === 'seeds') return (D.crops[r.id] ? btn(S.selectedSeed === r.id ? 'Selected' : 'Select', 'seed', r.id, S.selectedSeed === r.id ? 'on' : '') : btn('Go to orchard', 'focus', 'orchard')) + btn('Discard 1', 'discard', 'seeds:' + r.id);
        if (bagTab === 'furniture') return btn('Place', 'pick', r.id) + sell(r);
        if (bagTab === 'wardrobe') return btn('Hamdhan', 'wear', 'h:' + r.id) + btn('Liqah', 'wear', 'l:' + r.id) + sell(r);
        return sell(r) || btn('Discard 1', 'discard', bagTab + ':' + r.id);
      };
      let extra = '';
      if (bagTab === 'wardrobe') extra = ['h', 'l'].map(w => `<p><b>${A.NAME[w]} is wearing:</b> ${Object.entries(S.wear[w]).filter(([, id]) => id).map(([slot, id]) => btn(D.clothes[id].e + ' ' + D.clothes[id].n + ' ✕', 'undress', w + ':' + slot, 'mini')).join(' ') || 'everyday clothes'}</p>`).join('') + (LG.clock(S).season === 3 ? '<p>❄️ It is winter. A coat or parka keeps them happy outdoors.</p>' : '');
      if (bagTab !== 'food') extra += '<p><small>Need more room? Build a pantry, materials shed or barn from the Build menu.</small></p>';
      if (bagTab === 'food') extra = `<div class="row wrap">${btn('💰 Sell spares (keeps 6 of each)', 'extras')}</div>`;
      return ['Storage', tabs(BAGS, bagTab, 'bagtab') + `<p>${E.total(S, bagTab)} / ${E.cap(S, bagTab)} used · Sort: ${['name', 'qty', 'value'].map(s => btn(s, 'sort', s, 'mini ' + (sort === s ? 'on' : ''))).join('')}</p>${extra}` + (rows.map(r => item(r.it.e, r.it.n + ' × ' + r.n, describe(S, bagTab, r.id), acts(r))).join('') || '<p>Empty.</p>')];
    }

    const SHOPS = { seed: '🌱 Seeds', pet: '🐾 Pets', furniture: '🛋️ Furniture', materials: '🧱 Building', clothes: '👗 Clothing', general: '🧺 General', trade: '🤝 Trader' };
    function shop(S) {
      const buy = (cost, cmd, arg, off) => btn('Buy 🪙' + cost, cmd, arg, '', off || (S.coins < cost ? 'Not enough coins' : ''));
      const goods = (table, kind, bagName) => Object.entries(table).filter(([, it]) => it.cost).map(([id, it]) => item(it.e, it.n, `${it.d || ''} You have ${S[bagName][id]}.`, buy(it.cost, 'shopbuy', kind + ':' + id + ':1') + (kind === 'materials' || kind === 'supplies' ? buy(it.cost * 10, 'shopbuy', kind + ':' + id + ':10').replace('Buy ', '×10 ') : ''))).join('');
      let body = '';
      if (shopTab === 'seed') body = Object.entries(D.crops).map(([id, c]) => item(c.e, c.n + ' seed', `${Math.round(c.grow / 60)} h to grow · sells 🪙${c.sell} · you have ${S.seeds[id]}`, buy(c.cost, 'buy', 'seed:' + id))).join('') +
        '<h4>Soil and plant care</h4>' + ['remedy', 'compost'].map(id => { const q = D.supplies[id]; return item(q.e, q.n, q.d + ' You have ' + S.supplies[id] + '.', buy(q.cost, 'shopbuy', 'supplies:' + id + ':1')); }).join('') +
        '<h4>Fruit tree saplings</h4>' + Object.entries(D.fruits).map(([id, f]) => item(f.e, f.n + ' sapling', `Grows in ${Math.round(f.grow / 1440)} days, then ${f.yield} fruit at a time (🪙${f.sell} each). You have ${S.seeds[id]}.`, buy(f.sap, 'sapling', id))).join('') +
        (S.plots.length < D.MAX_PLOTS ? '<h4>Land</h4>' + item('🟫', 'Six more plots', `Garden has ${S.plots.length} of ${D.MAX_PLOTS}`, buy(E.plotCost(S), 'buy', 'plot:')) : '');
      if (shopTab === 'pet') body = Object.entries(D.pets).map(([id, p]) => item(p.e, p.n, p.eggs ? 'Lays eggs when well fed.' : 'Needs food, water, play and washing.', buy(p.cost, 'buy', 'pet:' + id))).join('') + '<h4>Equipment and accessories</h4>' + goods(D.supplies, 'supplies', 'supplies') + item('🦴', 'Pet food', `For the feeder · you have ${S.supplies.petfood}`, buy(D.goods.petfood.cost, 'buy', 'good:petfood'));
      if (shopTab === 'furniture') body = goods(D.furn, 'furniture', 'furniture');
      if (shopTab === 'materials') body = goods(D.materials, 'materials', 'materials');
      if (shopTab === 'clothes') body = goods(D.clothes, 'clothes', 'wardrobe');
      if (shopTab === 'general') body = item('🍞', 'Bread', `Hunger +25 · you have ${S.food.bread}`, buy(D.goods.bread.cost, 'buy', 'good:bread')) + goods(D.general, 'general', 'general');
      if (shopTab === 'trade') body = '<p>A travelling trader. New offers every day.</p>' + H.offers(S).map(o => { const g = LG.item(o.get[1]) || D.fruits[o.get[1]]; const give = LG.item(o.give[1]); return item('🤝', `${o.give[2]} ${give.e} for ${o.get[2]} ${g.e}`, `${give.n} for ${g.n.toLowerCase()}${o.get[0] === 'seeds' ? ' seeds' : ''}. You have ${S[o.give[0]][o.give[1]]}.`, btn(o.used ? 'Done today' : 'Trade', 'trade', o.n, '', o.used ? 'Already traded today' : '')); }).join('');
      return ['Shops', tabs(SHOPS, shopTab, 'shoptab') + `<p>🪙 ${S.coins}</p>` + body];
    }

    function buildPanel(S) {
      const home = H.home(S), have = S.materials;
      const row = (id, p) => item(p.e, p.n, (p.d ? p.d + ' ' : '') + 'Costs ' + costText(p.cost), btn(build.tool === 'place' && build.piece === id ? 'Chosen' : 'Place', 'pick', id));
      const owned = Object.keys(D.furn).filter(id => S.furniture[id] > 0);
      return ['Building', `<p><b>${home.name}</b> · comfort ${H.comfort(S)} · room for ${H.maxKids(S)} child${H.maxKids(S) > 1 ? 'ren' : ''}</p><p>${Object.entries(have).map(([id, n]) => D.materials[id].e + ' ' + n).join('  ')}</p>
        <div class="row wrap">${btn('🔨 Build mode', 'pick', build.piece, 'on')}${btn('🧽 Remove pieces', 'removemode')}${btn('Show or hide roofs', 'roofs')}${btn('🎨 Redecorate the house', 'tab', 'decor')}</div><p><small>To use an upper floor: put stairs inside a house with a floor above, then tap the stairs.</small></p>
        <h4>Ready-made houses (tap the land to place)</h4>${Object.entries(D.blueprints).map(([id, b]) => item('🏠', b.n, 'Costs ' + costText(H.planCost(id)), btn('Choose', 'plan', id))).join('')}
        <h4>Walls, floors and roofs</h4>${Object.entries(D.pieces).map(([id, p]) => row(id, p)).join('')}
        <h4>Your furniture</h4>${owned.length ? owned.map(id => item(D.furn[id].e, D.furn[id].n + ' × ' + S.furniture[id], D.furn[id].d, btn('Place', 'pick', id))).join('') : '<p>None yet. Buy or craft some.</p>'}
        <div class="row wrap">${btn('🛒 Furniture shop', 'gotoshop', 'furniture')}${btn('🛒 Building shop', 'gotoshop', 'materials')}</div>
        <h4>Craft</h4>${Object.entries(D.recipes).map(([id, r]) => item(r.e, r.n, 'Uses ' + costText(r.cost), btn('Make', 'make', id))).join('')}`];
    }

    function family(S) {
      const why = H.familyBlock(S), hm = H.home(S);
      const preg = S.preg > 0 ? `<section><h3>🤰 A baby is on the way</h3><div class="bars">${k.bar('Progress', 100 - S.preg / H.PREGNANCY * 100)}</div><p>About ${Math.ceil(S.preg / 60)} game hours to go. Keep Liqah fed and rested.</p></section>` : '';
      const kids = S.kids.map(q => { const st = H.stage(q); return `<section><h3>${st === 'baby' ? '👶' : q.girl ? '👧' : '👦'} ${esc(q.name)} <mark class="calm">${st}${q.mode === 'sleep' ? ' · asleep' : ''}</mark></h3><p><small>${Math.floor(q.age / 1440)} days old${st === 'child' ? ' · lesson level ' + Math.floor(q.learning / 25) : ''}</small></p><div class="bars">${[['Health', q.health], ['Hunger', q.hunger], ['Energy', q.energy], ['Cleanliness', q.hygiene], ['Happiness', q.happiness], ['Bond: Hamdhan', q.bondH], ['Bond: Liqah', q.bondL]].map(([n, v]) => k.bar(n, v)).join('')}</div>
        <div class="row wrap">${btn('🍼 Feed', 'kid', 'feedKid:' + q.id)}${btn('🛁 Bathe', 'kid', 'washKid:' + q.id)}${btn('🧸 Play', 'kid', 'playKid:' + q.id)}${st === 'child' ? btn('📘 Teach', 'kid', 'teachKid:' + q.id) : ''}${btn('🌙 Tuck in', 'kid', 'tuckKid:' + q.id)}${btn('✏️ Rename', 'askname', q.id)}</div></section>`; }).join('');
      return ['Family', `<section><h3>Hamdhan and Liqah</h3><p>${LG.rel.status(S)} · relationship ${LG.rel.score(S)}</p><p>Home: ${hm.name.toLowerCase()}. Cribs: ${H.cribs(S)}. Children: ${S.kids.length} of ${H.maxKids(S)}.</p><div class="row wrap">${btn('👶 Plan a baby', 'act', 'family', '', why || '')}</div>${why ? '<p><small>' + why + '</small></p>' : ''}</section>${preg}${kids}`];
    }

    function map(S) {
      const b = D.bounds, X = x => ((x - b.x0) / (b.x1 - b.x0) * 320).toFixed(1), Z = z => ((z - b.z0) / (b.z1 - b.z0) * 248).toFixed(1);
      const area = (x0, z0, x1, z1, fill, name, key) => `<g data-c="focus" data-a="${key}" style="cursor:pointer"><rect x="${X(x0)}" y="${Z(z0)}" width="${(X(x1) - X(x0)).toFixed(1)}" height="${(Z(z1) - Z(z0)).toFixed(1)}" rx="5" fill="${fill}"/><text x="${X((x0 + x1) / 2)}" y="${Z((z0 + z1) / 2)}" text-anchor="middle" font-size="10" fill="#2d2440">${name}</text></g>`;
      const stream = `<rect x="0" y="${Z(D.river.z0)}" width="320" height="${(Z(D.river.z1) - Z(D.river.z0)).toFixed(1)}" fill="#6fc3e0"/>` + D.bridges.map((q, i) => `<rect x="${X(q.x - 1.2)}" y="${Z(D.river.z0 - 0.4)}" width="${(X(q.x + 1.2) - X(q.x - 1.2)).toFixed(1)}" height="${(Z(D.river.z1 + 0.4) - Z(D.river.z0 - 0.4)).toFixed(1)}" fill="${S.bridges[i] ? '#b9824f' : '#ffffff'}" opacity="${S.bridges[i] ? 1 : 0.5}"/>`).join('') + `<text x="160" y="${Z((D.bounds.z0 + D.river.z0) / 2)}" text-anchor="middle" font-size="10">North meadow</text>`;
      const dot = (p, col) => `<circle cx="${X(p.x)}" cy="${Z(p.z)}" r="4" fill="${col}" stroke="#fff"/>`;
      return `<svg class="map" viewBox="0 0 320 248" role="img" aria-label="World map"><rect width="320" height="248" rx="10" fill="#a9d79a"/>${stream}${area(-39, -27, -23, 22, '#6fae77', 'Forest', 'forest')}${area(-12, -14, 0, -4, '#f2d6c0', 'House', 'house')}${area(2, -9, 14, 1, '#d9b98c', 'Garden', 'garden')}${area(-17, 3, -4, 13, '#e9d9b0', 'Pets', 'pets')}<ellipse cx="${X(15)}" cy="${Z(10)}" rx="18" ry="17" fill="#7cc7e0" data-c="focus" data-a="picnic"/>${area(22, -20, 39, -3, S.unlocks.orchard ? '#8fcf80' : '#b9b3c4', S.unlocks.orchard ? 'Orchard' : '🔒 Orchard', 'orchard')}${area(23, 8, 35, 18, S.unlocks.flowers ? '#f6c0d6' : '#b9b3c4', S.unlocks.flowers ? 'Flowers' : '🔒 Flowers', 'flowers')}${area(-24, 18, 24, 32, '#cfe3ae', 'Building land', 'build')}${dot(S.chars.h, '#4a90d9')}${dot(S.chars.l, '#ec6a8f')}${S.kids.map(q => dot(q, '#ffd666')).join('')}</svg>`;
    }
    function world(S) {
      return ['World', map(S) + `<h4>Open new areas</h4>${Object.entries(D.unlocks).map(([id, u]) => item(u.e, u.n, u.d, S.unlocks[id] ? btn('Open ✓', 'focus', id) : btn('Open 🪙' + u.cost, 'unlock', id, '', S.coins < u.cost ? 'Not enough coins' : ''))).join('')}
        <h4>Bridges</h4>${D.bridges.map((b, i) => item('🌉', b.n, S.bridges[i] ? 'Built' : 'Costs ' + costText(D.BRIDGE_COST), S.bridges[i] ? btn('Look', 'focus', 'meadow') : btn('Build', 'act2', 'bridge:' + i))).join('')}<h4>Jobs</h4><div class="row wrap">${btn('💧 Water all dry', 'job', 'water')}${btn('🧺 Harvest all', 'job', 'harvest')}${btn('🎣 Go fishing', 'act', 'fish')}${btn('🫐 Pick berries', 'berries')}${btn('🪵 Chop wood', 'collect', 'wood')}${btn('🪨 Mine stone', 'collect', 'stone')}${S.bridges.some(Boolean) ? btn('⛓️ Mine iron', 'collect', 'ore') + btn('🌲 Fell old timber', 'collect', 'oldwood') + btn('🌸 Wild seeds', 'collect', 'bloom') : ''}${btn('⏳ Dig sand', 'collect', 'sand')}${btn('🍄 Mushrooms', 'collect', 'mushroom')}</div>
        <h4>Look at</h4><div class="row wrap">${Object.entries(D.places).map(([id, p]) => btn(p.n, 'focus', id)).join('')}</div><h4>Follow</h4><div class="row wrap">${btn('Hamdhan', 'follow', 'h', app.world.view.follow === 'h' ? 'on' : '')}${btn('Liqah', 'follow', 'l', app.world.view.follow === 'l' ? 'on' : '')}</div>
        <h4>Walk ${A.NAME[S.player]} to</h4><div class="row wrap">${[['house', 'Home'], ['garden', 'Garden'], ['pets', 'Pet yard'], ['picnic', 'Lake'], ['forest', 'Forest'], ['meadow', 'North meadow'], ['orchard', 'Orchard'], ['flowers', 'Flowers'], ['build', 'Building land']].map(([id, n]) => btn(n, 'go', id)).join('')}</div>`];
    }

    const swatch = (hex, name, cmd, arg, on) => btn(`<i style="display:inline-block;width:.8em;height:.8em;border-radius:50%;margin-right:.35em;border:1px solid #0003;background:${hex === null ? 'transparent' : '#' + hex.toString(16).padStart(6, '0')}"></i>${name}`, cmd, arg, 'mini ' + (on ? 'on' : ''));
    function decor(S) {
      const h = S.house, P = D.paints;
      return ['Redecorate', `<p>🪙 ${S.coins} · walls 🪙${D.PAINT_COST.wall}, a room’s floor 🪙${D.PAINT_COST.floor}, a piece of furniture 🪙${D.PAINT_COST.furn}.</p>
        <h4>Walls</h4><div class="row wrap">${P.wall.map(([n, col], i) => swatch(col, n, 'paint', 'wall::' + i, h.wall === i)).join('')}</div>
        <h4>Floors</h4>${D.rooms.map((r, k) => `<p><b>${r.n}</b></p><div class="row wrap">${P.floor.map(([n, col], i) => swatch(col === null ? r.floor : col, n, 'paint', 'floor:' + k + ':' + i, h.floors[k] === i)).join('')}</div>`).join('')}
        <h4>Furniture colours</h4>${D.tintable.map(id => { const f = D.furniture.find(q => q.id === id); return `<p><b>${f.n}</b></p><div class="row wrap">${P.furn.map(([n, col], i) => swatch(col === null ? f.col : col, n, 'paint', 'furn:' + id + ':' + i, h.tint[id] === i)).join('')}</div>`; }).join('')}
        <h4>Extra things indoors</h4><p><small>Use furniture you own. The built-in furniture stays where it is.</small></p>
        ${D.decorSpots.map((s, i) => `<p><b>${s.n}</b>${h.decor[i] ? ' · ' + D.furn[h.decor[i]].e + ' ' + D.furn[h.decor[i]].n : ''}</p><div class="row wrap">${D.decorKinds.filter(k => S.furniture[k] > 0 && h.decor[i] !== k).map(k => btn(D.furn[k].e + ' ' + D.furn[k].n, 'decor', i + ':' + k, 'mini')).join('')}${h.decor[i] ? btn('✕ Put away', 'decor', i + ':', 'mini') : ''}${!h.decor[i] && !D.decorKinds.some(k => S.furniture[k] > 0) ? '<small>Buy a plant, lamp, rug, toy box or crib first.</small>' : ''}</div>`).join('')}
        <div class="row wrap">${btn('🛒 Furniture shop', 'gotoshop', 'furniture')}${btn('👀 Look at the house', 'focus', 'house')}</div>`];
    }

    /* popups for tapped things in the new areas */
    function options(S, t, act) {
      if (t.kind === 'bridge') { const b = D.bridges[t.i], me = S.chars[S.player], north = me.z < D.river.z0;
        if (!S.bridges[t.i]) return { title: '🌉 ' + b.n + ' site', note: 'Costs ' + costText(D.BRIDGE_COST) + '. Across the stream: iron, old-growth timber, wild flowers.', list: [act('🔨 Build the bridge', 'bridge', t.i)] };
        return { title: '🌉 ' + b.n, note: 'The way to the north meadow is open', list: [act(north ? '🚶 Cross back' : '🚶 Cross over', 'walk', { x: b.x, z: north ? D.river.z1 + 1.5 : D.river.z0 - 1.5 })] }; }
      if (t.kind === 'node') { const n = D.nodes[t.i], kd = D.nodeKinds[n.type]; return { title: kd.e + ' ' + kd.n, note: n.z < D.river.z0 && !S.bridges.some(Boolean) ? 'Across the stream: build a bridge first' : S.time >= S.nodes[t.i] ? 'Ready' : 'Recovering: ' + Math.ceil((S.nodes[t.i] - S.time) / 60) + ' game hours', list: [act(kd.verb, 'gather', t.i)] }; }
      if (t.kind === 'locked') { const u = D.unlocks[t.k]; return { title: '🔒 ' + u.n, note: u.d, list: [{ label: 'Open for 🪙' + u.cost, cmd: ['unlock', t.k], why: S.coins < u.cost ? 'Not enough coins' : null }] }; }
      if (t.kind === 'orchard') { const tr = S.orchard[t.i];
        if (!tr.kind) return { title: 'Empty tree place', note: 'Plant a sapling', list: Object.entries(D.fruits).filter(([id]) => S.seeds[id]).map(([id, f]) => act(`${f.e} ${f.n} (${S.seeds[id]})`, 'plantTree', t.i, id)), empty: 'No saplings. Visit the seed shop.' };
        const f = D.fruits[tr.kind]; return { title: f.e + ' ' + f.n + ' tree', note: tr.age < f.grow ? `Growing ${Math.floor(tr.age / f.grow * 100)}% · Water ${Math.round(tr.water)}%` : LG.clock(S).season === 3 ? 'Resting for winter' : `Fruit ${Math.floor(tr.fruit / f.cycle * 100)}% · Water ${Math.round(tr.water)}%`, list: [act('🧺 Pick fruit', 'pickTree', t.i), act('💧 Water', 'waterTree', t.i), act('🪓 Remove tree', 'felltree', t.i)] }; }
      if (t.kind === 'built') { const b = S.build.find(q => q.id === t.id); if (!b) return null; const it = D.furn[b.p] || D.pieces[b.p];
        const list = [];
        if (b.p === 'stairs') { const lv = LG.nav.level(S.chars[S.player].y); if (lv !== b.lv + 1) list.push(act('⬆️ Go upstairs', 'walk', LG.estate.climbTarget(S, b, true))); if (lv !== b.lv) list.push(act('⬇️ Go downstairs', 'walk', LG.estate.climbTarget(S, b, false))); }
        if (it.store) list.push({ label: '🎒 Open storage', tab: 'bag', bag: Object.keys(it.store)[0] });
        if (it.use) list.push(act({ bunk: '😴 Sleep', lounge: '🛋️ Sit', study: '📚 Read', soak: '🛁 Bathe' }[it.use], it.use, b.id)); list.push({ label: '🧽 Put away', cmd: ['unplace', b.id] }); return { title: it.e + ' ' + it.n, note: it.d || '', list }; }
      if (t.kind === 'kid') { const q = S.kids.find(c => c.id === t.id); if (!q) return null; const st = H.stage(q); return { title: (st === 'baby' ? '👶 ' : '🧒 ') + q.name, note: `Hunger ${Math.round(q.hunger)} · Energy ${Math.round(q.energy)} · Happy ${Math.round(q.happiness)} · Clean ${Math.round(q.hygiene)}`, list: [act('🍼 Feed', 'feedKid', q.id), act('🛁 Bathe', 'washKid', q.id), act('🧸 Play', 'playKid', q.id), ...(st === 'child' ? [act('📘 Teach', 'teachKid', q.id)] : []), act('🌙 Tuck in', 'tuckKid', q.id)] }; }
      return null;
    }

    function home(a, quiet) { const r = app.command('home', a); if (r.msg && (!r.ok || !quiet)) ui.toast(r.msg); if (r.ok) { app.save(); if (!r.pending && !quiet) app.audio.play(a.op === 'shop' || a.op === 'sapling' || a.op === 'trade' ? 'coin' : 'good'); } return r; }
    function endBuild() { build.open = false; app.world.view.build = false; app.world.preview(null); renderBar(app.state); }
    function startBuild() { build.open = true; app.world.view.build = true; k.closePanel(); if (app.world.view.rad < 14 || app.world.view.follow) app.world.focus('build'); renderBar(app.state); }
    function renderBar(S) {
      const el = document.getElementById('buildbar'); el.hidden = !build.open; document.body.classList.toggle('building', build.open);
      if (!build.open) return;
      const p = D.pieces[build.piece] || D.furn[build.piece];
      const what = build.tool === 'remove' ? '🧽 Tap a piece to remove it' : build.tool === 'plan' ? '🏠 Tap the land to place the ' + D.blueprints[build.plan].n.toLowerCase() : p.e + ' ' + p.n + (D.pieces[build.piece] ? ' (' + costText(p.cost) + ')' : ' × ' + S.furniture[build.piece]);
      k.html('buildbar', `<b>${what}</b><div class="row wrap">${[0, 1, 2].map(l => btn(['Ground', 'Floor 2', 'Floor 3'][l], 'level', l, 'mini ' + (build.level === l ? 'on' : ''))).join('')}${btn('📋 Pieces', 'tab', 'build', 'mini')}${btn('🧽 Remove', 'removemode', '', 'mini ' + (build.tool === 'remove' ? 'on' : ''))}${btn('✓ Done', 'endbuild', '', 'mini on')}</div>`);
    }
    /* a tap on the ground while building */
    function tap(pt) {
      const S = app.state, at = H.cellAt(pt.x, pt.z); if (!at) return ui.toast('Tap inside the white grid');
      if (build.tool === 'plan') { const r = home({ op: 'blueprint', name: build.plan, i: at.i, j: at.j }); if (r.ok) build.tool = 'place'; }
      else if (build.tool === 'remove') {
        const e = H.edgeOf(at.i, at.j, at.side), here = S.build.filter(b => b.lv === build.level);
        const inCell = slot => here.find(b => b.i === at.i && b.j === at.j && H.slotOf(b.p) === slot), edge = here.find(b => H.slotOf(b.p) === 'edge' && b.i === e.i && b.j === e.j && b.e === e.e);
        const nearEdge = Math.max(Math.abs((pt.x - D.grid.x0) / 2 - at.i - 0.5), Math.abs((pt.z - D.grid.z0) / 2 - at.j - 0.5)) > 0.28;
        const hit = (nearEdge && edge) || inCell('roof') || inCell('object') || edge || inCell('rug') || inCell('ground');
        if (!hit) return ui.toast('Nothing there on this floor'); home({ op: 'unplace', id: hit.id }, true);
      } else home({ op: 'place', p: build.piece, i: at.i, j: at.j, lv: build.level, side: at.side }, true);
      renderBar(app.state);
    }

    ui.register({
      bagtab: id => { bagTab = id; }, shoptab: id => { shopTab = id; }, sort: id => { sort = id; },
      gotoshop: id => { shopTab = id; k.openTab('shop'); },
      shopbuy: a => { const [kind, id, n] = a.split(':'); home({ op: 'shop', kind, k: id, n: +n }); }, sapling: id => home({ op: 'sapling', k: id }), trade: n => home({ op: 'trade', n: +n }),
      transfer: a => { const [how, id] = a.split(':'); home({ op: 'transfer', how, bag: 'food', k: id }); },
      discard: a => { const [bagName, id] = a.split(':'); ui.modal('Throw one away?', 'This cannot be undone.', btn('Discard', 'discardyes', a, 'danger') + btn('Cancel', 'closemodal')); },
      discardyes: a => { const [bagName, id] = a.split(':'); ui.closeModal(); const r = app.command('discard', { bag: bagName, k: id }); if (r.msg) ui.toast(r.msg); if (r.ok) app.save(); },
      wear: a => { const [w, id] = a.split(':'); home({ op: 'wear', who: w, k: id }); }, undress: a => { const [w, slot] = a.split(':'); home({ op: 'undress', who: w, slot }); },
      petwear: a => { const [id, acc] = a.split(':'); home({ op: 'dressPet', id: +id, k: acc }, true); },
      make: id => home({ op: 'make', k: id }), unlock: id => { home({ op: 'unlock', k: id }); },
      pick: id => { build.piece = id; build.tool = 'place'; startBuild(); }, plan: id => { build.plan = id; build.tool = 'plan'; build.level = 0; startBuild(); },
      removemode: () => { build.tool = build.tool === 'remove' && build.open ? 'place' : 'remove'; startBuild(); }, level: l => { build.level = +l; renderBar(app.state); }, endbuild: endBuild,
      roofs: () => { app.world.view.roofs = app.world.view.roofs === false; ui.toast(app.world.view.roofs ? 'Roofs shown' : 'Roofs hidden'); },
      collect: type => { const S = app.state; let best = -1, bd = 1e9; D.nodes.forEach((n, i) => { if (n.type === type && S.time >= S.nodes[i]) { const d = LG.dist(S.chars[S.player], n); if (d < bd) { bd = d; best = i; } } }); if (best < 0) return ui.toast('Nothing ready yet'); if (ui.run('gather', best)) { app.world.view.follow = S.player; k.closePanel(); } },
      act2: a => { const [type, n] = a.split(':'); if (ui.run(type, +n)) { app.world.view.follow = app.state.player; k.closePanel(); } },
      paint: a => { const [what, id, n] = a.split(':'); home({ op: 'paint', what, id: what === 'floor' ? +id : id, c: +n }); },
      decor: a => { const [slot, item] = a.split(':'); home({ op: 'decor', slot: +slot, k: item }); },
      kid: a => { const [type, id] = a.split(':'); if (ui.run(type, +id)) k.closePanel(); },
      askname: id => { const q = app.state.kids.find(c => c.id === +id); if (q) ui.modal('Rename ' + esc(q.name), `<label class="field">New name<input id="kidname" maxlength="16" value="${esc(q.name)}"></label>`, btn('Save', 'rename', id, 'on') + btn('Cancel', 'closemodal')); },
      rename: id => { const v = document.getElementById('kidname').value; ui.closeModal(); home({ op: 'rename', id: +id, name: v }); }
    });
    return { panels: { bag, shop, build: buildPanel, family, world, decor }, showBag: id => { bagTab = id; }, options, home, tap, renderBar, endBuild, building: () => build.open, mode: () => build.open ? build : null };
  }
  LG.ui2 = { create };
})(globalThis.LG = globalThis.LG || {});
