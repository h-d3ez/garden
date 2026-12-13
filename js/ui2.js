/* Panels and popups for storage, shops, building, family and the wider world. */
(function (LG) {
  'use strict';
  function create(app, ui, k) {
    const D = LG.data, A = LG.actions, E = LG.economy, H = LG.homestead, { esc, btn, bar } = Object.assign({ bar: k.bar }, ui);
    let bagTab = 'food', shopTab = 'seed', sort = 'name', who = 'p1', remove = null;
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
        if (bagTab === 'wardrobe') return btn(esc(LG.name(S, 'p1')), 'wear', 'p1:' + r.id) + btn(esc(LG.name(S, 'p2')), 'wear', 'p2:' + r.id) + sell(r);
        return sell(r) || btn('Discard 1', 'discard', bagTab + ':' + r.id);
      };
      let extra = '';
      if (bagTab === 'wardrobe') extra = LG.members(S).map(w => `<p><b>${esc(LG.name(S, w))} is wearing:</b> ${Object.entries(S.wear[w]).filter(([, id]) => id).map(([slot, id]) => btn(D.clothes[id].e + ' ' + D.clothes[id].n + ' ✕', 'undress', w + ':' + slot, 'mini')).join(' ') || 'everyday clothes'}</p>`).join('') + (LG.clock(S).season === 3 ? '<p>❄️ It is winter. A coat or parka keeps them happy outdoors.</p>' : '');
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
      if (shopTab === 'general') body = item('🍞', 'Bread', `Hunger +25 · you have ${S.food.bread}`, buy(D.goods.bread.cost, 'buy', 'good:bread')) + ['milk', 'honey'].map(g => item(D.goods[g].e, D.goods[g].n, `A cooking ingredient · you have ${S.food[g]}`, buy(D.goods[g].cost, 'buy', 'good:' + g))).join('') + goods(D.general, 'general', 'general');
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

    function staff(S) {
      const St = LG.staff, J = LG.chores.JOBS, fmt = h => Math.floor(h) + ':00';
      const crew = S.staff.map(w => { const j = J[w.job], sh = St.SHIFTS[w.shift];
        return item(j.e, esc(w.name) + ' · ' + j.n, esc(w.mode === 'off' ? 'Off duty' : w.doing || 'Working') + ` · ${sh.n} · 🪙${w.wage}/day · skill ${w.skill} · mood ${Math.round(w.mood)}${w.unpaid ? ' · ⚠ unpaid ' + w.unpaid + ' day(s)' : ''}`,
          btn('⏰ Hours', 'scmd', 'shift:' + w.id + ':' + ((w.shift + 1) % St.SHIFTS.length)) + btn('Let go', 'scmd', 'fire:' + w.id)); }).join('') || '<p>Nobody works for you yet.</p>';
      const hire = Object.entries(J).map(([k, j]) => { const n = S.staff.filter(w => w.job === k).length, full = S.staff.length >= St.MAX_STAFF || n >= St.MAX_PER_JOB;
        return item(j.e, j.n, esc(j.d) + ` Fee and daily wage: 🪙${j.wage}.`, btn('Hire', 'scmd', 'hire:' + k, '', full ? 'No room for more' : S.coins < j.wage ? 'Not enough coins' : '')); }).join('');
      return ['Staff', `<p>🪙 ${S.coins} · ${S.staff.length}/${St.MAX_STAFF} hired. Workers arrive at the gate for their shift, do real jobs around the property, and are paid every evening. Unpaid workers lose heart and quit after three days.</p><h3>Your team</h3>${crew}<h3>Hire</h3>${hire}`];
    }
    function family(S) {
      const why = H.familyBlock(S), hm = H.home(S), me = S.player, A = LG.actions, nm = w => esc(LG.name(S, w));
      const sup = t => { const r = A.defs[t].check(S, me); return r || ''; };
      const left = Math.ceil(S.preg / 1440);
      const info = H.pregInfo(S), pn = S.pn;
      const preg = info ? `<section><h3>🤰 ${nm(info.carrier)} is expecting <mark class="calm">${info.name}</mark></h3><div class="bars">${k.bar('Month ' + info.month + ' of 9', info.prog * 100)}${k.bar('Care and support', pn.care)}</div>
        <p>About ${left} day${left === 1 ? '' : 's'} to go (${Math.ceil(S.preg / 60)} game hours).${info.tri === 1 ? ' Mornings can be queasy; eat little and often.' : info.tri === 2 ? ' Energy is back; cravings come and go.' : ' Heavy work is off the list and walking is slower: rest often.'}</p>
        <p>${info.month >= 2 ? (pn.craving ? '🍓 Craving: ' + esc(LG.item(pn.craving).n.toLowerCase()) + ' ' + LG.item(pn.craving).e + ' (eat it, or have it brought)' : 'No craving right now') : 'No cravings yet'} · cravings met ${pn.met}</p>
        <div class="row wrap">${btn('💆 Back rub', 'act', 'rubBack', '', sup('rubBack'))}${btn('💬 Talk to the baby', 'act', 'talkBump', '', sup('talkBump'))}${btn('🍽️ Bring a snack', 'act', 'bringSnack', '', sup('bringSnack'))}</div><p><small>Only the other parent can offer these. Support keeps ${nm(info.carrier)} happy and makes the birth easier.</small></p></section>` : '';
      const labour = S.labor > 0 ? `<section><h3>🍼 The baby is coming!</h3><p>${nm(S.carrier || 'p2')} is in labour. Stay close.</p></section>` : '';
      const post = pn && pn.post > 0 && pn.who ? `<section><h3>🩹 Recovering</h3><p>${nm(pn.who)} is recovering from the birth and tires more easily for about ${Math.ceil(pn.post / 60)} more hours.</p></section>` : '';
      const bedLine = (S, q, st) => { const b = LG.family.bedOf(S, q), h = n => { const x = Math.floor(n), m = Math.round((n - x) * 60); return x + ':' + String(m).padStart(2, '0'); }; return (b ? '🛏️ own ' + (b.kind === 'crib' ? 'crib' : 'bed') + (b.lv ? ' upstairs' : '') : '🛏️ shares the big bed') + ' · bed ' + h(LG.family.bedHour(q, st)) + ', up ' + h(LG.family.wakeHour(q, st)); };
      const RANGE = { baby: [0, 4320, 'toddler'], toddler: [4320, 11520, 'child'], child: [11520, 23040, 'teenager'], teen: [23040, 40320, 'adult'] };
      const kids = S.kids.map(q => {
        const st = H.stage(q), rg = RANGE[st], grown = st === 'adult', holder = q.carry ? nm(q.carry) : '';
        const sibs = S.kids.filter(o => o.id !== q.id).map(o => esc(o.name) + ' ' + Math.round(H.sibOf(q, o))).join(' · ');
        const bars = [['Health', q.health], ['Hunger', q.hunger], ['Energy', q.energy], ['Cleanliness', q.hygiene], ['Happiness', q.happiness], ['Bond: ' + LG.name(S, 'p1'), q.bond1], ['Bond: ' + LG.name(S, 'p2'), q.bond2]].map(([n, v]) => k.bar(esc(n), v)).join('');
        const grow = rg ? k.bar('Growing up to ' + rg[2], (q.age - rg[0]) / (rg[1] - rg[0]) * 100) : '';
        const btns = grown ? `<p><small>${esc(q.name)} is grown up: helps around the house and looks after themselves.</small></p>` : `<div class="row wrap">${btn('🍼 Feed', 'kid', 'feedKid:' + q.id)}${btn('🛁 Bathe', 'kid', 'washKid:' + q.id)}${btn('🧸 Play', 'kid', 'playKid:' + q.id)}${H.carryable(q) ? (q.carry === me ? btn('🤲 Put down', 'kid', 'putDownKid:' + q.id) : btn('🤱 Carry', 'kid', 'carryKid:' + q.id, '', q.carry ? 'Already in someone’s arms' : '')) : ''}${!H.big(q) ? btn('📖 Story', 'kid', 'storyKid:' + q.id) : ''}${st !== 'baby' ? btn('🌳 Yard', 'kid', 'yardKid:' + q.id) : ''}${H.big(q) ? btn('📘 Teach', 'kid', 'teachKid:' + q.id) : ''}${q.mode === 'sleep' ? btn('☀️ Wake', 'kid', 'wakeKid:' + q.id) : btn('🌙 Tuck in', 'kid', 'tuckKid:' + q.id)}${btn('🛏️ Bed', 'kbed', q.id)}${btn('✏️ Rename', 'askname', q.id)}</div>`;
        return `<section><h3>${st === 'baby' ? '👶' : grown ? '🧑' : q.girl ? '👧' : '👦'} ${esc(q.name)} <mark class="calm">${st}${q.mode === 'sleep' ? ' · asleep' : q.mode === 'tobed' ? ' · heading to bed' : q.mode === 'carried' ? ' · in ' + holder + '’s arms' : ''}</mark></h3><p><small>${Math.floor(q.age / 1440)} days old${H.big(q) && !grown ? ' · lesson level ' + Math.floor(q.learning / 25) : ''} · ${bedLine(S, q, st)}</small></p>${sibs ? '<p><small>Siblings: ' + sibs + '</small></p>' : ''}<div class="bars">${grow}${bars}</div>${btns}</section>`;
      }).join('');
      const plan = S.preg > 0 || S.labor > 0 ? '' : `<p><small>Who will carry the baby?</small></p><div class="row wrap">${btn('🤰 ' + nm('p1') + ' carries', 'fam', 'p1', '', why || '')}${btn('🤰 ' + nm('p2') + ' carries', 'fam', 'p2', '', why || '')}</div>`;
      return ['Family', `<section><h3>${nm('p1')} and ${nm('p2')}</h3><p>${LG.rel.status(S)} · relationship ${LG.rel.score(S)}</p><p>Home: ${hm.name.toLowerCase()}. Cribs: ${H.cribs(S)}. Children at home: ${H.minors(S).length} of ${H.maxKids(S)}${S.kids.length > H.minors(S).length ? ' · ' + (S.kids.length - H.minors(S).length) + ' grown up' : ''}.</p>${plan}${why ? '<p><small>' + why + '</small></p>' : ''}</section>${labour}${preg}${post}${kids}`];
    }

    function map(S) {
      const b = D.bounds, X = x => ((x - b.x0) / (b.x1 - b.x0) * 320).toFixed(1), Z = z => ((z - b.z0) / (b.z1 - b.z0) * 248).toFixed(1);
      const area = (x0, z0, x1, z1, fill, name, key) => `<g data-c="focus" data-a="${key}" style="cursor:pointer"><rect x="${X(x0)}" y="${Z(z0)}" width="${(X(x1) - X(x0)).toFixed(1)}" height="${(Z(z1) - Z(z0)).toFixed(1)}" rx="5" fill="${fill}"/><text x="${X((x0 + x1) / 2)}" y="${Z((z0 + z1) / 2)}" text-anchor="middle" font-size="10" fill="#2d2440">${name}</text></g>`;
      const stream = `<rect x="0" y="${Z(D.river.z0)}" width="320" height="${(Z(D.river.z1) - Z(D.river.z0)).toFixed(1)}" fill="#6fc3e0"/>` + D.bridges.map((q, i) => `<rect x="${X(q.x - 1.2)}" y="${Z(D.river.z0 - 0.4)}" width="${(X(q.x + 1.2) - X(q.x - 1.2)).toFixed(1)}" height="${(Z(D.river.z1 + 0.4) - Z(D.river.z0 - 0.4)).toFixed(1)}" fill="${S.bridges[i] ? '#b9824f' : '#ffffff'}" opacity="${S.bridges[i] ? 1 : 0.5}"/>`).join('') + `<text x="160" y="${Z((D.bounds.z0 + D.river.z0) / 2)}" text-anchor="middle" font-size="10">North meadow</text>`;
      const dot = (p, col) => `<circle cx="${X(p.x)}" cy="${Z(p.z)}" r="4" fill="${col}" stroke="#fff"/>`;
      return `<svg class="map" viewBox="0 0 320 248" role="img" aria-label="World map"><rect width="320" height="248" rx="10" fill="#a9d79a"/>${stream}${area(-39, -27, -23, 22, '#6fae77', 'Forest', 'forest')}${area(-12, -14, 0, -4, '#f2d6c0', 'House', 'house')}${area(2, -9, 14, 1, '#d9b98c', 'Garden', 'garden')}${area(-17, 3, -4, 13, '#e9d9b0', 'Pets', 'pets')}<ellipse cx="${X(15)}" cy="${Z(10)}" rx="18" ry="17" fill="#7cc7e0" data-c="focus" data-a="picnic"/>${area(22, -20, 39, -3, S.unlocks.orchard ? '#8fcf80' : '#b9b3c4', S.unlocks.orchard ? 'Orchard' : '🔒 Orchard', 'orchard')}${area(23, 8, 35, 18, S.unlocks.flowers ? '#f6c0d6' : '#b9b3c4', S.unlocks.flowers ? 'Flowers' : '🔒 Flowers', 'flowers')}${area(-24, 18, 24, 32, '#cfe3ae', 'Building land', 'build')}${dot(S.chars.p1, '#4a90d9')}${dot(S.chars.p2, '#ec6a8f')}${S.kids.map(q => dot(q, '#ffd666')).join('')}</svg>`;
    }
    function world(S) {
      return ['World', map(S) + `<h4>Open new areas</h4>${Object.entries(D.unlocks).map(([id, u]) => item(u.e, u.n, u.d, S.unlocks[id] ? btn('Open ✓', 'focus', id) : btn('Open 🪙' + u.cost, 'unlock', id, '', S.coins < u.cost ? 'Not enough coins' : ''))).join('')}
        <h4>Bridges</h4>${D.bridges.map((b, i) => item('🌉', b.n, S.bridges[i] ? 'Built' : 'Costs ' + costText(D.BRIDGE_COST), S.bridges[i] ? btn('Look', 'focus', 'meadow') : btn('Build', 'act2', 'bridge:' + i))).join('')}<h4>Jobs</h4><div class="row wrap">${btn('💧 Water all dry', 'job', 'water')}${btn('🧺 Harvest all', 'job', 'harvest')}${btn('🎣 Go fishing', 'act', 'fish')}${btn('🫐 Pick berries', 'berries')}${btn('🪵 Chop wood', 'collect', 'wood')}${btn('🪨 Mine stone', 'collect', 'stone')}${S.bridges.some(Boolean) ? btn('⛓️ Mine iron', 'collect', 'ore') + btn('🌲 Fell old timber', 'collect', 'oldwood') + btn('🌸 Wild seeds', 'collect', 'bloom') : ''}${btn('⏳ Dig sand', 'collect', 'sand')}${btn('🍄 Mushrooms', 'collect', 'mushroom')}</div>
        <h4>Look at</h4><div class="row wrap">${Object.entries(D.places).map(([id, p]) => btn(p.n, 'focus', id)).join('')}</div><h4>Follow</h4><div class="row wrap">${btn(esc(LG.name(S, 'p1')), 'follow', 'p1', app.world.view.follow === 'p1' ? 'on' : '')}${btn(esc(LG.name(S, 'p2')), 'follow', 'p2', app.world.view.follow === 'p2' ? 'on' : '')}</div>
        <h4>Walk ${esc(LG.name(S, S.player))} to</h4><div class="row wrap">${[['house', 'Home'], ['garden', 'Garden'], ['pets', 'Pet yard'], ['picnic', 'Lake'], ['forest', 'Forest'], ['meadow', 'North meadow'], ['orchard', 'Orchard'], ['flowers', 'Flowers'], ['build', 'Building land']].map(([id, n]) => btn(n, 'go', id)).join('')}</div>`];
    }

    const swatch = (hex, name, cmd, arg, on) => btn(`<i style="display:inline-block;width:.8em;height:.8em;border-radius:50%;margin-right:.35em;border:1px solid #0003;background:${hex === null ? 'transparent' : '#' + hex.toString(16).padStart(6, '0')}"></i>${name}`, cmd, arg, 'mini ' + (on ? 'on' : ''));
    const fur = { place: null, move: null };
    function decor(S) {
      const h = S.house, P = D.paints;
      return ['Redecorate', `<p>🪙 ${S.coins} · walls 🪙${D.PAINT_COST.wall}, a room’s floor 🪙${D.PAINT_COST.floor}, a piece of furniture 🪙${D.PAINT_COST.furn}.</p>
        <h4>Walls</h4><div class="row wrap">${P.wall.map(([n, col], i) => swatch(col, n, 'paint', 'wall::' + i, h.wall === i)).join('')}</div>
        <h4>Floors</h4>${D.rooms.map((r, k) => `<p><b>${r.n}</b></p><div class="row wrap">${P.floor.map(([n, col], i) => swatch(col === null ? r.floor : col, n, 'paint', 'floor:' + k + ':' + i, h.floors[k] === i)).join('')}</div>`).join('')}
        <h4>Furniture colours</h4>${D.tintable.map(id => { const f = D.furniture.find(q => q.id === id); return `<p><b>${f.n}</b></p><div class="row wrap">${P.furn.map(([n, col], i) => swatch(col === null ? f.col : col, n, 'paint', 'furn:' + id + ':' + i, h.tint[id] === i)).join('')}</div>`; }).join('')}
        <h4>Furniture layout</h4><p><small>Furniture goes anywhere on the floor of the house, or on any floor you build, on a quarter-step grid. Choose a piece, then tap an empty bit of floor. Tap a piece you placed to turn it, move it or put it away. Walls, doorways, stairs and people stay clear.</small></p>
        <div class="row wrap">${Object.keys(D.indoor).filter(k => S.furniture[k] > 0).map(k => btn(D.furn[k].e + ' ' + D.furn[k].n + ' ×' + S.furniture[k], 'fplace', k, 'mini ' + (fur.place === k ? 'on' : ''))).join('') || '<small>You own no loose furniture. The Furniture shop has some.</small>'}</div>
        <p><small>${S.items.length} piece${S.items.length === 1 ? '' : 's'} placed.</small></p>
        <div class="row wrap">${btn('🛒 Furniture shop', 'gotoshop', 'furniture')}${btn('🛒 Building shop', 'gotoshop', 'materials')}</div>
        <h4>Craft</h4>${Object.entries(D.recipes).map(([id, r]) => item(r.e, r.n, 'Uses ' + costText(r.cost), btn('Make', 'make', id))).join('')}`];
    }

    let kTab = 'book';
    const KTABS = { book: '📖 Cookbook', fish: '🐟 Fish', fair: '🎪 Festival' };
    function kitchen(S) {
      const K = LG.kitchen; let body = '';
      const have = (k, n) => (S.food[k] || 0) >= n;
      if (kTab === 'book') {
        const list = Object.values(D.dishes).sort((a, b) => K.canCook(S, b.id) - K.canCook(S, a.id) || a.n.localeCompare(b.n));
        body = '<p><small>Cook at the stove in the house or over the campfire in the garden. Meals fill you up far more than raw food, and give a buff for a few hours.</small></p>' + list.map(d => {
          const need = Object.entries(d.need).map(([k, n]) => `${have(k, n) ? '' : '<s>'}${n} ${LG.item(k).e}${have(k, n) ? '' : '</s>'}`).join(' ');
          const b = D.buffs[d.buff], can = K.canCook(S, d.id);
          return item(d.e, d.n + (d.where === 'camp' ? ' 🔥' : ''), `${need} · hunger +${d.food}${d.thirst > 4 ? ' · thirst +' + d.thirst : ''} · ${b.e} ${b.n}: ${b.d} · you have ${S.food[d.id] || 0}`,
            (d.where === 'camp' ? '' : btn('Stove', 'cookdo', 'cookAt:' + d.id, '', can ? '' : 'Missing ingredients')) + btn('Campfire', 'cookdo', 'campCook:' + d.id, '', can ? (K.fireOut(S) ? 'Too wet' : '') : 'Missing ingredients'));
        }).join('') + '<p><small>Milk and honey are sold in the General shop. Hives make honey too. Chicken and duck meat come from butchering grown birds in the Animals panel, and must be cooked. 🔥 means campfire only.</small></p>';
      } else if (kTab === 'fish') {
        const t = K.trader(S), w = D.fishes[t.want], mine = Object.keys(D.fishes).filter(k => S.food[k] > 0);
        body = `<p><b>🧑‍🌾 Today's fish trader</b> wants <b>${w.e} ${w.n}</b> at 🪙${K.fishPrice(S, t.want)}. Rare fish pay ${D.fishPrices.rareBonus}× the usual price.</p>`
          + (mine.length ? mine.map(k => item(D.fishes[k].e, D.fishes[k].n + ' × ' + S.food[k], D.fishes[k].where === 'lake' ? 'Lake' : 'North stream', btn('Sell 🪙' + K.fishPrice(S, k), 'kcmd', 'sellfish:' + k))).join('') : '<p>No fish in the basket.</p>');
        const ponds = S.build.filter(b => K.kindOf(b) === 'pond');
        body += '<h4>Ponds and aquariums</h4>' + (ponds.length ? ponds.map(b => { const q = K.mach(S, b), slots = D.furn[b.p].slots;
          return `<p><b>${D.furn[b.p].e} ${D.furn[b.p].n}</b> (${q.fish.length}/${slots})</p><div class="row wrap">${q.fish.map(k => btn(D.fishes[k].e + ' ' + D.fishes[k].n + ' ✕', 'kcmd', 'unstock:' + k + ':' + b.id)).join('')}${mine.map(k => btn('+ ' + D.fishes[k].e, 'kcmd', 'stock:' + k + ':' + b.id, '', q.fish.length >= slots ? 'Full' : '')).join('')}</div>`; }).join('') : '<p><small>Build a garden pond or an aquarium (Furniture shop) to show off your catch.</small></p>');
        body += '<h4>Fish book</h4>' + Object.values(D.fishes).map(f => { const n = S.fishdex[f.id] || 0; const when = (f.rain ? 'rain only · ' : '') + (f.seasons.length === 4 ? 'all year' : f.seasons.map(s => D.seasons[s].n || D.seasons[s]).join(', ')) + (f.hours ? ' · ' + f.hours[0] % 24 + ':00–' + f.hours[1] % 24 + ':00' : '');
          return item(n ? f.e : '❔', n ? f.n + ' × ' + n : 'Not caught yet', (f.where === 'lake' ? 'Lake' : 'North stream') + ' · ' + when + (f.rare ? ' · rare' : ''), ''); }).join('');
      } else {
        const f = K.festival(S), k = LG.clock(S), days = D.DAYS_PER_SEASON, inSeason = ((k.day - 1) % days) + 1, next = D.festivals[k.season];
        body = f ? `<p><b>${f.e} ${f.n}</b> is on today! ${f.ask}.</p>` + (f.entered ? `<p>You entered ${LG.item(S.fest.item).e} ${LG.item(S.fest.item).n} and placed ${['', '1st', '2nd', '3rd', 'outside the ribbons'][f.place]}.</p>`
          : K.entries(S, f).length ? K.entries(S, f).map(id => item(LG.item(id).e, LG.item(id).n + ' × ' + (f.cat === 'lantern' ? S.general.lantern : S.food[id]), 'Judged on quality and worth', btn('Enter', 'kcmd', 'festival:' + id))).join('') : '<p>You have nothing to enter. ' + ({ flower: 'Grow flowers.', harvest: 'Bring a crop or a fish.', dish: 'Cook a dish.', lantern: 'Make a paper lantern at the craft bench (Build panel).' })[f.cat] + '</p>')
          : `<p>The next festival is the <b>${next.e} ${next.n}</b> on the last day of the season, in ${days - inSeason} day${days - inSeason === 1 ? '' : 's'}.</p><p><small>${next.ask}. First place wins coins, a trophy for the garden and a prize; second and third win coins.</small></p>`;
        body += '<h4>Trophies</h4><p>' + D.festivals.map(q => { const n = S.furniture[q.trophy] + S.build.filter(b => b.p === q.trophy).length; return n ? '🏆 ' + LG.item(q.trophy).n + ' × ' + n : ''; }).filter(Boolean).join(' · ') + '</p><small>Place trophies from the Build panel.</small>';
      }
      return ['Kitchen', tabs(KTABS, kTab, 'ktab') + body];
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
      if (t.kind === 'item') { const o = S.items.find(q => q.id === t.id); if (!o) return null; const it = D.furn[o.p], list = [];
        if (it.use) list.push(act({ bunk: '😴 Sleep', lounge: '🛋️ Sit', study: '📚 Read', soak: '🛁 Bathe', picnic: '🧺 Have a picnic' }[it.use], it.use, o.id));
        list.push({ label: '🔄 Turn', home: { op: 'frotate', id: o.id } }, { label: '✋ Move', run: () => { fur.move = o.id; fur.place = null; ui.toast('Tap where the ' + it.n.toLowerCase() + ' should go'); } }, { label: '🧽 Put away', home: { op: 'fstow', id: o.id } });
        return { title: it.e + ' ' + it.n, note: it.d || '', list }; }
      if (t.kind === 'built') { const b = S.build.find(q => q.id === t.id); if (!b) return null; const it = D.furn[b.p] || D.pieces[b.p];
        const list = [];
        if (b.p === 'stairs') { const lv = LG.nav.level(S.chars[S.player].y); if (lv !== b.lv + 1) list.push(act('⬆️ Go upstairs', 'walk', LG.estate.climbTarget(S, b, true))); if (lv !== b.lv) list.push(act('⬇️ Go downstairs', 'walk', LG.estate.climbTarget(S, b, false))); }
        if (it.store) list.push({ label: '🎒 Open storage', tab: 'bag', bag: Object.keys(it.store)[0] });
        if (it.machine === 'pond') list.push({ label: '🐟 Fish display', tab: 'cook', ktab: 'fish' });
        else if (it.machine) { const K = LG.kitchen, q = S.machines[b.id] || {}, job = K.JOBS[it.machine];
          const label = it.machine === 'hive' ? '🍯 Collect honey (' + (q.out || 0) + ')' : it.machine === 'bowl' ? '🥣 Fill with pet food' + (q.food ? ' (' + q.food + ' portions)' : '') : q.done ? '📦 Collect ' + LG.item(job.out[1]).n.toLowerCase() : q.job ? '⏳ Working, about ' + Math.ceil(q.left / 60) + ' h left' : '▶ ' + job.label;
          list.push(act(label, 'tend', b.id)); }
        if (it.use) list.push(act({ bunk: '😴 Sleep', lounge: '🛋️ Sit', study: '📚 Read', soak: '🛁 Bathe', picnic: '🧺 Have a picnic' }[it.use], it.use, b.id)); list.push({ label: '🧽 Put away', cmd: ['unplace', b.id] }); return { title: it.e + ' ' + it.n, note: it.d || '', list }; }
      if (t.kind === 'staff') { const w = S.staff.find(c => c.id === t.id); if (!w) return null; const j = LG.chores.JOBS[w.job], sh = LG.staff.SHIFTS[w.shift];
        return { title: j.e + ' ' + w.name + ' · ' + j.n, note: `${w.doing || 'Off duty'} · ${sh.n} · 🪙${w.wage}/day · mood ${Math.round(w.mood)}`, list: [{ label: '⏰ Change hours', run: () => app.command('staff', { op: 'shift', id: w.id, k: (w.shift + 1) % LG.staff.SHIFTS.length }) }, { label: '👥 Staff panel', tab: 'staff' }] }; }
      if (t.kind === 'kid') { const q = S.kids.find(c => c.id === t.id); if (!q) return null; const st = H.stage(q); return { title: (st === 'baby' ? '👶 ' : st === 'adult' ? '🧑 ' : '🧒 ') + q.name, note: `Hunger ${Math.round(q.hunger)} · Energy ${Math.round(q.energy)} · Happy ${Math.round(q.happiness)} · Clean ${Math.round(q.hygiene)}`, list: st === 'adult' ? [] : [act('🍼 Feed', 'feedKid', q.id), act('🛁 Bathe', 'washKid', q.id), act('🧸 Play', 'playKid', q.id), ...(H.carryable(q) ? [q.carry === S.player ? act('🤲 Put down', 'putDownKid', q.id) : act('🤱 Carry', 'carryKid', q.id)] : []), ...(!H.big(q) ? [act('📖 Story', 'storyKid', q.id)] : []), ...(st !== 'baby' ? [act('🌳 Yard play', 'yardKid', q.id)] : []), ...(H.big(q) ? [act('📘 Teach', 'teachKid', q.id)] : []), q.mode === 'sleep' ? act('☀️ Wake', 'wakeKid', q.id) : act('🌙 Tuck in', 'tuckKid', q.id)] }; }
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
      ktab: id => { kTab = id; }, cookdo: a => { const [type, id] = a.split(':'); if (ui.run(type, id)) { app.world.view.follow = app.state.player; k.closePanel(); } },
      scmd: a => { const [op, id, k] = a.split(':'); const r = app.command('staff', op === 'hire' ? { op, job: id } : op === 'shift' ? { op, id: +id, k: +k } : { op, id: +id }); if (r.msg) ui.toast(r.msg); if (r.ok) { app.save(); app.audio.play(op === 'hire' ? 'coin' : 'good'); } },
      kcmd: a => { const [op, id, piece] = a.split(':'); const r = app.command('kitchen', { op, k: id, id: piece === undefined ? undefined : +piece }); if (r.msg) ui.toast(r.msg); if (r.ok) { app.save(); app.audio.play(op === 'festival' || op === 'sellfish' ? 'coin' : 'good'); } },
      bagtab: id => { bagTab = id; }, shoptab: id => { shopTab = id; }, sort: id => { sort = id; },
      gotoshop: id => { shopTab = id; k.openTab('shop'); },
      shopbuy: a => { const [kind, id, n] = a.split(':'); home({ op: 'shop', kind, k: id, n: +n }); }, sapling: id => home({ op: 'sapling', k: id }), trade: n => home({ op: 'trade', n: +n }),
      transfer: a => { const [how, id] = a.split(':'); home({ op: 'transfer', how, bag: 'food', k: id }); },
      discard: a => { const [bagName, id] = a.split(':'); ui.modal('Throw one away?', 'This cannot be undone.', btn('Discard', 'discardyes', a, 'danger') + btn('Cancel', 'closemodal')); },
      discardyes: a => { const [bagName, id] = a.split(':'); ui.closeModal(); const r = app.command('discard', { bag: bagName, k: id }); if (r.msg) ui.toast(r.msg); if (r.ok) app.save(); },
      wear: a => { const [w, id] = a.split(':'); home({ op: 'wear', who: w, k: id }); }, undress: a => { const [w, slot] = a.split(':'); home({ op: 'undress', who: w, slot }); },
      butcher: a => { const p = app.state.pets.find(q => q.id === +a); if (!p) return; ui.modal('Butcher ' + p.name + '?', 'This removes the ' + D.pets[p.type].n.toLowerCase() + ' from your farm for good and gives ' + D.pets[p.type].meat.n + ' raw ' + LG.item(D.pets[p.type].meat.k).n.toLowerCase() + '. The other animals will be a little upset.', btn('Yes, butcher', 'butcheryes', a, 'danger') + btn('Keep it', 'closemodal')); },
      butcheryes: a => { ui.closeModal(); const r = app.command('action', { type: 'slaughter', target: +a, extra: 'confirm' }); if (r.msg) ui.toast(r.msg); if (r.ok) app.save(); },
      petwear: a => { const [id, acc] = a.split(':'); home({ op: 'dressPet', id: +id, k: acc }, true); },
      make: id => home({ op: 'make', k: id }), unlock: id => { home({ op: 'unlock', k: id }); },
      pick: id => { build.piece = id; build.tool = 'place'; startBuild(); }, plan: id => { build.plan = id; build.tool = 'plan'; build.level = 0; startBuild(); },
      removemode: () => { build.tool = build.tool === 'remove' && build.open ? 'place' : 'remove'; startBuild(); }, level: l => { build.level = +l; renderBar(app.state); }, endbuild: endBuild,
      roofs: () => { app.world.view.roofs = app.world.view.roofs === false; ui.toast(app.world.view.roofs ? 'Roofs shown' : 'Roofs hidden'); },
      collect: type => { const S = app.state; let best = -1, bd = 1e9; D.nodes.forEach((n, i) => { if (n.type === type && S.time >= S.nodes[i]) { const d = LG.dist(S.chars[S.player], n); if (d < bd) { bd = d; best = i; } } }); if (best < 0) return ui.toast('Nothing ready yet'); if (ui.run('gather', best)) { app.world.view.follow = S.player; k.closePanel(); } },
      act2: a => { const [type, n] = a.split(':'); if (ui.run(type, +n)) { app.world.view.follow = app.state.player; k.closePanel(); } },
      paint: a => { const [what, id, n] = a.split(':'); home({ op: 'paint', what, id: what === 'floor' ? +id : id, c: +n }); },
      fplace: kind => { fur.place = kind; fur.move = null; ui.toast('Tap an empty bit of floor for the ' + D.furn[kind].n.toLowerCase()); k.closePanel(); },
      kid: a => { const [type, id] = a.split(':'); if (ui.run(type, +id)) k.closePanel(); },
      fam: a => { if (ui.run('family', undefined, a)) k.closePanel(); },
      kbed: id => { const S = app.state, q = S.kids.find(c => c.id === +id); if (!q) return; const list = LG.family.beds(S).filter(b => LG.family.fits(b, H.stage(q))); if (!list.length) return ui.toast('No bed to choose: place a Bed or Crib from the Furniture shop'); const i = list.findIndex(b => b.id === q.bed), next = list[i + 1] ? list[i + 1].id : 0; const r = app.command('home', { op: 'kidbed', id: q.id, bed: next }); if (r.msg) ui.toast(r.msg); app.save(); },
      askname: id => { const q = app.state.kids.find(c => c.id === +id); if (q) ui.modal('Rename ' + esc(q.name), `<label class="field">New name<input id="kidname" maxlength="16" value="${esc(q.name)}"></label>`, btn('Save', 'rename', id, 'on') + btn('Cancel', 'closemodal')); },
      rename: id => { const v = document.getElementById('kidname').value; ui.closeModal(); home({ op: 'rename', id: +id, name: v }); }
    });
    ui.furnish = fur;
    return { panels: { bag, shop, build: buildPanel, family, staff, world, decor, cook: kitchen }, showBag: id => { bagTab = id; }, showK: id => { kTab = id; }, options, home, tap, renderBar, endBuild, building: () => build.open, mode: () => build.open ? build : null };
  }
  LG.ui2 = { create };
})(globalThis.LG = globalThis.LG || {});
