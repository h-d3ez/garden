/* HUD, menus and context popups. Reads state; changes it only through actions / economy / app. */
(function (LG) {
  'use strict';
  function create(app) {
    const D = LG.data, A = LG.actions, E = LG.economy, R = LG.rel;
    const $ = id => document.getElementById(id);
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const btn = (label, cmd, arg, cls = '', off = '') => `<button class="chip ${cls}" data-c="${cmd}" data-a="${esc(arg === undefined ? '' : arg)}" ${off ? 'aria-disabled="true" title="' + esc(off) + '"' : ''}>${label}</button>`;
    const bar = (label, v) => `<div class="bar ${v < 25 ? 'low' : v < 50 ? 'mid' : ''}"><b>${label}</b><span role="meter" aria-label="${label}" aria-valuenow="${Math.round(v)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${v.toFixed(0)}%"></i></span><em>${Math.round(v)}</em></div>`;
    let tab = null, menu = null, toastT, sayT, bagTab = 'food', shopTab = 'seed', sort = 'name', holding = false;
    const cache = new Map();
    function html(id, h) { if (cache.get(id) !== h) { const el = $(id), y = el.scrollTop; el.innerHTML = h; el.scrollTop = y; cache.set(id, h); } }

    function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
    function say(m) { const t = $('say'); t.textContent = m; t.hidden = false; clearTimeout(sayT); sayT = setTimeout(() => t.hidden = true, 6000); }
    function modal(title, body, buttons) { $('modal').hidden = false; cache.delete('modalbox'); $('modalbox').innerHTML = `<h2>${title}</h2><div class="mbody">${body}</div><div class="row">${buttons}</div>`; }
    const closeModal = () => { $('modal').hidden = true; };

    const doing = (S, w) => { const p = S.chars[w], a = p.act; if (!p.alive) return 'Gone'; if (!a) return 'Idle'; const d = A.defs[a.type]; if (a.type === 'walk') return 'Walking'; return a.stage === 'walk' && a.type !== 'engaged' ? 'Going: ' + d.label.toLowerCase() : d.label; };
    const flags = p => [p.depressed && 'Depressed', p.hunger < 15 && 'Weak', p.energy < 20 && 'Exhausted', p.thirst < 15 && 'Parched', p.health < 35 && 'Unwell', p.temper >= 70 ? 'Furious 💢' : p.temper >= 40 && 'Annoyed 😠'].filter(Boolean).map(f => `<mark>${f}</mark>`).join('');
    const needs = p => [['Health', p.health], ['Hunger', p.hunger], ['Thirst', p.thirst], ['Energy', p.energy], ['Happiness', p.happiness], ['Hygiene', p.hygiene], ['Social', p.social], ['Creativity', p.creativity]].map(([n, v]) => bar(n, v)).join('') + `<div class="bar anger"><b>Anger</b><span role="meter" aria-label="Anger" aria-valuenow="${Math.round(p.temper)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${p.temper.toFixed(0)}%"></i></span><em>${Math.round(p.temper)}</em></div>`;

    const panels = {
      people: S => ['People', [S.player, A.other(S.player)].map(w => { const p = S.chars[w]; return `<section><h3>${A.NAME[w]} ${w === S.player ? '(you)' : ''} ${flags(p)}</h3><p>${esc(doing(S, w))}${w !== S.player && p.thought ? ' — “' + esc(p.thought) + '”' : ''}</p><div class="bars">${needs(p)}</div></section>`; }).join('') +
        `<section><h3>Home</h3><div class="bars">${bar('House cleanliness', S.house.clean)}</div><p>Today: ${[['water', 'Garden watered'], ['pets', 'Animals fed'], ['cook', 'Meal cooked'], ['clean', 'House cleaned']].map(([k, n]) => (S.chores.done[k] ? '✅ ' : '⬜ ') + n).join(' · ')}</p></section>`],
      love: S => { const l = S.rel; return ['Us', `<section><h3>${R.status(S)}</h3><div class="bars">${bar('Love', l.love)}${bar('Affection', l.affection)}${bar('Trust', l.trust)}${bar('Relationship happiness', l.harmony)}</div>
        <div class="row wrap">${btn('💬 Talk', 'act', 'talk')}${btn('🤗 Hug', 'act', 'hug')}${btn('💋 Kiss', 'act', 'kiss')}${btn('🧺 Picnic date', 'act', 'date')}${l.argument ? btn('🕊️ Apologise', 'act', 'apologise', 'on') : ''}</div>
        <h4>Anger</h4><div class="row wrap">${btn('🗯️ Shout', 'act', 'yell')}${btn('🦶 Stomp', 'act', 'stomp')}${btn('🚶 Storm off', 'act', 'storm')}${btn('🌬️ Take a breath', 'act', 'calm')}</div>
        <h4>Give a gift</h4><div class="row wrap">${Object.keys(S.food).filter(k => S.food[k]).map(k => btn(LG.item(k).e + ' ' + S.food[k], 'gift', k)).join('') || '<p>Harvest something to give. Sunflowers mean the most.</p>'}</div></section>
        <section><h4>Recent</h4>${l.log.slice(-6).reverse().map(m => `<p><small>${esc(m.at)}</small> ${esc(m.t)}</p>`).join('') || '<p>Nothing yet.</p>'}</section>
        <section><h4>Shared memories</h4>${l.memories.slice(-8).reverse().map(m => `<p><small>${esc(m.at)}</small> ${esc(m.t)}</p>`).join('') || '<p>Go on a picnic or give flowers to make one.</p>'}</section>`]; },
      bag: S => {
        const names = { food: 'Food basket', seeds: 'Seed storage', supplies: 'Pet supplies' };
        const rows = Object.keys(S[bagTab]).filter(k => S[bagTab][k] > 0).map(k => { const it = bagTab === 'seeds' ? D.crops[k] : LG.item(k); return { k, it, n: S[bagTab][k] }; })
          .sort((a, b) => sort === 'qty' ? b.n - a.n : sort === 'value' ? (b.it.sell || 0) - (a.it.sell || 0) : a.it.n.localeCompare(b.it.n));
        const desc = r => bagTab === 'seeds' ? `Grows in about ${Math.round(r.it.grow / 60)} game hours. Harvest sells for 🪙${r.it.sell} each.` : r.k === 'petfood' ? 'Fills the animal feeder.' : r.it.flower ? 'A flower. A treasured gift.' : `Hunger +${r.it.food}. Sells for 🪙${r.it.sell}.`;
        return ['Storage', `<div class="row wrap">${Object.keys(names).map(k => btn(names[k], 'bagtab', k, bagTab === k ? 'on' : '')).join('')}${bagTab === 'food' ? btn('💰 Sell spares (keeps 6 of each)', 'extras') : ''}</div><p>${E.total(S, bagTab)} / ${E.CAP[bagTab]} used · Sort: ${['name', 'qty', 'value'].map(k => btn(k, 'sort', k, 'mini ' + (sort === k ? 'on' : ''))).join('')}</p>` +
          (rows.map(r => `<div class="item"><span class="ico">${r.it.e}</span><div><b>${r.it.n} × ${r.n}</b><small>${desc(r)}</small></div><div class="row">${bagTab === 'food' && !r.it.flower ? btn('Eat', 'eat', r.k) : ''}${bagTab === 'food' ? btn('Gift', 'gift', r.k) : ''}${bagTab !== 'seeds' ? btn('Sell 🪙' + r.it.sell, 'sell', bagTab + ':' + r.k) : btn(S.selectedSeed === r.k ? 'Selected' : 'Select', 'seed', r.k, S.selectedSeed === r.k ? 'on' : '')}</div></div>`).join('') || '<p>Empty.</p>')];
      },
      shop: S => {
        const row = (e, n, d, cost, kind, k, off) => `<div class="item"><span class="ico">${e}</span><div><b>${n}</b><small>${d}</small></div><div class="row">${btn('Buy 🪙' + cost, 'buy', kind + ':' + k, '', off || (S.coins < cost ? 'Not enough coins' : ''))}</div></div>`;
        let body = '';
        if (shopTab === 'seed') body = Object.entries(D.crops).map(([k, c]) => row(c.e, c.n + ' seed', `${Math.round(c.grow / 60)} h to grow · sells 🪙${c.sell} · you have ${S.seeds[k]}`, c.cost, 'seed', k)).join('') + (S.plots.length < D.MAX_PLOTS ? row('🟫', 'Six more plots', `Garden has ${S.plots.length} of ${D.MAX_PLOTS}`, E.plotCost(S), 'plot', '') : '');
        if (shopTab === 'pet') body = Object.entries(D.pets).map(([k, p]) => row(p.e, p.n, p.eggs ? 'Lays eggs when well fed. Needs food, water, play and washing.' : 'Needs food, water, play and washing. Happy pets find coins.', p.cost, 'pet', k)).join('');
        if (shopTab === 'good') body = row('🍞', 'Bread', `Hunger +25 · you have ${S.food.bread}`, D.goods.bread.cost, 'good', 'bread') + row('🦴', 'Pet food', `For the feeder · you have ${S.supplies.petfood}`, D.goods.petfood.cost, 'good', 'petfood');
        return ['Shops', `<div class="row wrap">${[['seed', '🌱 Seed shop'], ['pet', '🐾 Pet shop'], ['good', '🧺 General store']].map(([k, n]) => btn(n, 'shoptab', k, shopTab === k ? 'on' : '')).join('')}</div>${body}`];
      },
      pets: S => ['Animals', `<div class="row wrap">${btn('🥣 Fill feeder (' + Math.floor(S.yard.feed) + ' portions)', 'act', 'fillFeed')}${btn('💧 Fill water (' + Math.round(S.yard.water) + '%)', 'act', 'fillWater')}</div>` +
        (S.pets.map(p => `<section><h3>${D.pets[p.type].e} ${esc(p.name)} <mark class="calm">${p.mode === 'idle' ? 'Wandering' : p.mode === 'sleep' ? 'Sleeping' : p.mode === 'play' ? 'Playing' : p.mode === 'eat' ? 'Eating' : 'Unhappy'}</mark></h3><div class="bars">${[['Health', p.health], ['Hunger', p.hunger], ['Thirst', p.thirst], ['Happiness', p.happiness], ['Energy', p.energy], ['Affection', p.affection], ['Cleanliness', p.clean]].map(([n, v]) => bar(n, v)).join('')}</div><div class="row wrap">${btn('🎾 Play', 'petact', 'playPet:' + p.id)}${btn('🧽 Wash', 'petact', 'washPet:' + p.id)}${p.hasEgg ? btn('🥚 Collect egg', 'petact', 'collect:' + p.id, 'on') : ''}</div></section>`).join('') || '<p>No animals yet. Visit the pet shop.</p>')],
      world: S => ['World', `<h4>Jobs</h4><div class="row wrap">${btn('💧 Water all dry', 'job', 'water')}${btn('🧺 Harvest all', 'job', 'harvest')}${btn('🎣 Go fishing', 'act', 'fish')}${btn('🫐 Pick berries', 'berries')}</div><h4>Look at</h4><div class="row wrap">${Object.entries(D.places).map(([k, p]) => btn(p.n, 'focus', k)).join('')}</div><h4>Follow</h4><div class="row wrap">${btn('Hamdhan', 'follow', 'h', app.world.view.follow === 'h' ? 'on' : '')}${btn('Liqah', 'follow', 'l', app.world.view.follow === 'l' ? 'on' : '')}</div><h4>Walk ${A.NAME[S.player]} to</h4><div class="row wrap">${Object.entries(D.places).filter(([k]) => k !== 'all').map(([k, p]) => btn(p.n, 'go', k)).join('')}</div>`],
      menu: S => ['Game', `${app.mp && app.mp.active() ? '<p><small>You are in a shared room. Saving, loading and reset apply to the room only, never to your solo garden.' + (app.mp.isGuest() ? ' Only the host can use them.' : '') + '</small></p>' : ''}<h4>Play as</h4><div class="row wrap">${btn('👒 Hamdhan', 'choose', 'h', S.player === 'h' ? 'on' : '')}${btn('🌸 Liqah', 'choose', 'l', S.player === 'l' ? 'on' : '')}</div>
        <h4>Difficulty</h4><div class="row wrap">${Object.entries(D.difficulty).map(([k, d]) => btn(d.n, 'difficulty', k, S.difficulty === k ? 'on' : '')).join('')}</div><p><small>Relaxed: slow needs, nobody dies. Normal: neglect can be fatal. Survival: faster needs, harsher harm.</small></p>
        <h4>Liqah’s look</h4><div class="row wrap">${btn('Hair', 'look', 'hair', S.look.scarf ? '' : 'on')}${btn('Headscarf', 'look', 'scarf', S.look.scarf ? 'on' : '')}</div>
        <h4>Sound</h4><div class="row wrap">${btn('🔊 On', 'sound', 'on', app.audio.enabled() ? 'on' : '')}${btn('🔇 Off', 'sound', 'off', app.audio.enabled() ? '' : 'on')}</div>
        <h4>Save</h4><div class="row wrap">${btn('💾 Save game', 'save')}${btn('📂 Load saved game', 'askload')}${btn('⬇️ Export file', 'export')}${btn('⬆️ Import file', 'import')}${btn('🗑️ Reset', 'askreset')}</div><p><small>The game also saves itself every few seconds.</small></p>
        <h4>Controls</h4><p><small>Tap ground to walk · tap people, animals, plots or furniture for actions · drag to rotate · pinch or scroll to zoom · W A S D or arrows to move · E eat · F drink · Space pause.</small></p>`]
    };

    /* context popup for a tapped object */
    function options(S, t) {
      const me = S.player, bot = A.other(me);
      const act = (label, type, target, extra) => { const d = A.defs[type], why = d.check ? d.check(S, me, target, extra) : null; return { label, type, target, extra, why }; };
      if (t.kind === 'plot') {
        const p = S.plots[t.i]; if (!p) return null;
        if (!p.crop) return { title: 'Empty plot', note: 'Choose what to plant', list: Object.entries(D.crops).filter(([k]) => S.seeds[k]).map(([k, c]) => act(`${c.e} ${c.n} (${S.seeds[k]})`, 'plant', t.i, k)), empty: 'No seeds. Visit the seed shop.' };
        const c = D.crops[p.crop];
        if (p.dead) return { title: c.n + ' (dead)', list: [act('🧹 Clear', 'clear', t.i)] };
        return { title: c.e + ' ' + c.n, note: `Growth ${Math.floor(Math.min(1, p.growth / c.grow) * 100)}% · Water ${Math.round(p.water)}% · Health ${Math.round(p.health)}%`, list: p.growth >= c.grow ? [act('🧺 Harvest', 'harvest', t.i), act('🧺 Harvest all ripe', 'harvest', t.i, 'all')] : [act('💧 Water', 'water', t.i), act('💧 Water all dry plots', 'water', t.i, 'all')] };
      }
      if (t.kind === 'person' && t.who === bot) return { title: A.NAME[bot], note: doing(S, bot) + (S.chars[bot].thought ? ' — “' + S.chars[bot].thought + '”' : ''), list: [act('💬 Talk', 'talk'), act('🤗 Hug', 'hug'), act('💋 Kiss', 'kiss'), act('🧺 Picnic', 'date'), act('🗯️ Shout', 'yell'), ...(S.rel.argument ? [act('🕊️ Apologise', 'apologise')] : []), ...Object.keys(S.food).filter(k => S.food[k]).map(k => act('🎁 ' + LG.item(k).e, 'gift', k))] };
      if (t.kind === 'person') return { title: A.NAME[me] + ' (you)', note: doing(S, me), list: [act('🍽️ Eat', 'eat'), act('🥤 Drink', 'drink'), act('😴 Sleep', 'sleep'), act('🦶 Stomp', 'stomp'), act('🚶 Storm off', 'storm'), act('🌬️ Take a breath', 'calm')] };
      if (t.kind === 'pet') { const p = S.pets.find(q => q.id === t.id); if (!p) return null; return { title: D.pets[p.type].e + ' ' + p.name, note: `Happy ${Math.round(p.happiness)} · Food ${Math.round(p.hunger)} · Clean ${Math.round(p.clean)}`, list: [act('🎾 Play', 'playPet', p.id), act('🧽 Wash', 'washPet', p.id), ...(p.hasEgg ? [act('🥚 Collect egg', 'collect', p.id)] : [])] }; }
      if (t.kind === 'trough') return { title: 'Feeder', note: Math.floor(S.yard.feed) + ' portions', list: [act('🥣 Fill', 'fillFeed')] };
      if (t.kind === 'bowl') return { title: 'Water bowl', note: Math.round(S.yard.water) + '% full', list: [act('💧 Fill', 'fillWater')] };
      if (t.kind === 'lake') return { title: 'Lake', note: 'Chance of a bite right now: ' + Math.round(A.fishOdds(S) * 100) + '%', list: [act('🎣 Fish', 'fish'), act('🧺 Picnic', 'date')] };
      if (t.kind === 'bush') return { title: 'Berry bush', note: S.time >= S.bushes[t.i] && LG.clock(S).season !== 3 ? 'Ripe' : 'Bare for now', list: [act('🫐 Pick berries', 'forage', t.i)] };
      if (t.kind === 'furn') {
        const map = { bed: [['😴 Sleep', 'sleep']], bath: [['🛁 Bathe', 'bathe']], sofa: [['🛋️ Relax', 'relax']], table: [['🍽️ Eat', 'eat'], ['🧹 Tidy the house', 'clean']], counter: [['🍲 Cook', 'cook'], ['🥤 Drink water', 'drink']], fridge: [['🍽️ Eat', 'eat']], bench: [['🔨 Craft', 'craft']], shelf: [['🧹 Tidy the house', 'clean']] };
        return { title: D.furniture.find(f => f.id === t.id).n, list: (map[t.id] || []).map(([n, k]) => act(n, k)) };
      }
      return null;
    }
    function openMenu(target) { menu = target; render(); }
    function renderMenu(S) {
      const m = menu && options(S, menu);
      $('popup').hidden = !m; if (!m) { menu = null; return; }
      html('popup', `<div class="phead"><h3>${esc(m.title)}</h3><button class="x" data-c="closemenu" aria-label="Close">✕</button></div>${m.note ? '<p>' + esc(m.note) + '</p>' : ''}<div class="row wrap">${m.list.map((o, i) => btn(o.label, 'do', i, '', o.why)).join('') || '<p>' + esc(m.empty || '') + '</p>'}</div>`);
    }

    function render() {
      const S = app.state, c = LG.clock(S), se = D.seasons[c.season], w = D.weather[S.weather.type], me = S.player, bot = A.other(me), p = S.chars[me], q = S.chars[bot];
      html('top', `${app.mp ? btn(app.mp.label(), 'mp', '', 'mppill ' + (app.mp.active() ? 'on' : '')) : ''}<div class="pill coins">🪙 ${S.coins}</div><div class="pill">Day ${c.day} · ${c.text} ${c.part}</div><div class="pill">${w.e} ${w.n}</div><div class="pill">${se.e} ${se.n}</div><div class="pill speed">${[[0, '⏸'], [1, '▶'], [3, '⏩']].map(([v, n]) => btn(n, 'speed', v, 'mini ' + (app.speed === v ? 'on' : ''))).join('')}</div>`);
      const card = (who, tabName, items) => `<button class="card" data-c="tab" data-a="${tabName}"><h3>${A.NAME[who]}${who === me ? ' <small class="you">you</small>' : S.coop ? ' <small class="you">player</small>' : ''} ${flags(S.chars[who])}</h3>${items.map(([n, v]) => bar(n, v)).join('')}<small>${esc(doing(S, who))}</small></button>`;
      html('hud', card(me, 'people', [['❤️', p.health], ['🍽️', p.hunger], ['💧', p.thirst], ['⚡', p.energy], ['😊', p.happiness]]) + card(bot, 'love', [['❤️', q.health], ['🍽️', q.hunger], ['😊', q.happiness], ['💞', LG.rel.score(S)]]));
      const tip = LG.ai.suggest(S);
      html('quick', `${tip ? btn('💡 ' + esc(tip.why), 'suggest', '', 'tip') : ''}${app.mp && app.mp.active() ? btn('💬 Chat', 'chat', '', 'on') : ''}${p.act && p.act.type !== 'nap' ? btn('✋ Stop', 'stop', '', 'on') : ''}${btn('🍽️ Eat', 'act', 'eat')}${btn('🥤 Drink', 'act', 'drink')}${btn('😴 Sleep', 'act', 'sleep')}${btn('🛁 Bathe', 'act', 'bathe')}${btn('🍲 Cook', 'act', 'cook')}${btn('🛋️ Relax', 'act', 'relax')}${btn('🧹 Clean', 'act', 'clean')}`);
      html('nav', [['people', '🧑‍🤝‍🧑', 'People'], ['love', '💞', 'Us'], ['bag', '🎒', 'Storage'], ['shop', '🛒', 'Shops'], ['pets', '🐾', 'Animals'], ['world', '🗺️', 'World'], ['menu', '⚙️', 'Game']].map(([k, e, n]) => `<button data-c="tab" data-a="${k}" class="${tab === k ? 'on' : ''}"><span>${e}</span>${n}</button>`).join(''));
      $('panel').hidden = !tab;
      if (tab) { const [title, body] = panels[tab](S); html('panel', `<div class="phead"><h2>${title}</h2><button class="x" data-c="tab" data-a="" aria-label="Close">✕</button></div>${body}`); }
      renderMenu(S);
    }

    function run(type, target, extra) { const r = app.command('action', { type, target, extra }); if (!r.ok) toast(r.msg); else app.save(); return r.ok; }
    const result = r => { if (r.msg) toast(r.msg); if (r.ok) { app.save(); if (/^(Bought|Sold|Welcome|The garden)/.test(r.msg)) app.audio.play('coin'); } };
    function job(type) { const i = A.nextJob(app.state, app.state.player, type); if (i < 0) { toast(type === 'water' ? 'No plot needs water' : 'Nothing is ready to harvest'); return false; } return run(type, i, 'all'); }
    const ripeBush = S => S.bushes.findIndex((_, i) => !A.defs.forage.check(S, S.player, i));
    const cmds = {
      suggest: () => { const o = LG.ai.suggest(app.state); if (!o) return; if ((o.type === 'water' || o.type === 'harvest') && job(o.type)) return; run(o.type, o.target, o.extra); },
      job: a => { if (job(a)) tab = null; }, extras: () => result(app.command('sellExtras')), sound: v => { app.audio.set(v === 'on'); app.audio.play('good'); },
      berries: () => { const i = ripeBush(app.state); if (i < 0) toast(A.defs.forage.check(app.state, app.state.player, 0) || 'No ripe bushes'); else if (run('forage', i)) tab = null; },
      tab: a => { tab = tab === a ? null : a || null; menu = null; }, closemenu: () => { menu = null; },
      do: i => { const m = options(app.state, menu), o = m && m.list[+i]; if (!o) return; if (run(o.type, o.target, o.extra)) { if (o.type === 'plant') app.state.selectedSeed = o.extra; menu = null; } },
      act: a => { if (run(a)) tab = null; }, stop: () => { const r = app.command('stop'); if (!r.ok) toast(r.msg); },
      eat: k => { if (run('eat', k)) tab = null; }, gift: k => { if (run('gift', k)) tab = null; },
      petact: a => { const [t, id] = a.split(':'); if (run(t, +id)) tab = null; },
      sell: a => { const [bag, k] = a.split(':'); result(app.command('sell', { bag, k })); }, buy: a => { const [kind, k] = a.split(':'); result(app.command('buy', { kind, k })); },
      seed: k => { app.state.selectedSeed = k; }, bagtab: k => { bagTab = k; }, shoptab: k => { shopTab = k; }, sort: k => { sort = k; },
      speed: v => { app.speed = +v; }, focus: k => { app.world.focus(k); tab = null; }, follow: k => { app.world.view.follow = k; app.world.view.rad = 14; tab = null; },
      go: k => { const p = D.places[k], t = { house: { x: -6, z: -5.5 }, garden: { x: 8, z: 1 }, pets: { x: -10, z: 5.5 }, picnic: { x: 7.4, z: 7 } }[k]; if (p && run('walk', t)) { app.world.view.follow = app.state.player; tab = null; } },
      choose: w => { closeModal(); menu = null; tab = null; app.choose(w); },
      difficulty: k => { app.state.difficulty = k; app.save(); toast('Difficulty: ' + D.difficulty[k].n); }, look: k => { result(app.command('look', { scarf: k === 'scarf' })); },
      save: () => toast(app.manualSave() ? 'Game saved' : 'Could not save in this browser'),
      askload: () => modal('Load saved game?', 'Progress since that save will be replaced.', btn('Load', 'load', '', 'on') + btn('Cancel', 'closemodal')),
      load: () => { closeModal(); toast(app.manualLoad() ? 'Loaded' : 'No readable saved game yet'); },
      askreset: () => modal('Reset the garden?', 'This erases the automatic and manual saves and starts again. It cannot be undone.', btn('Erase and restart', 'reset', '', 'danger') + btn('Cancel', 'closemodal')),
      reset: () => { closeModal(); tab = null; app.reset(); toast('A new beginning'); },
      restart: () => { closeModal(); tab = null; app.restart(); }, export: () => app.export(), import: () => $('file').click(), closemodal: closeModal
    };
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      if (b.getAttribute('aria-disabled') === 'true') { toast(b.title); return; }
      if (app.mp && !app.mp.allowed(b.dataset.c)) toast('Only the room host can do that');
      else { const f = cmds[b.dataset.c]; if (f) f(b.dataset.a); }
      holding = false; render();
    });
    document.addEventListener('pointerdown', e => { if (e.target.closest('[data-c]')) holding = true; });
    ['pointerup', 'pointercancel'].forEach(n => document.addEventListener(n, () => setTimeout(() => holding = false, 60)));
    $('file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) f.text().then(t => { toast(app.import(t) ? 'Save imported' : 'That file is not a valid save'); render(); }); });

    return { register: more => Object.assign(cmds, more), render: () => { if (!holding) render(); }, toast, say, modal, closeModal, openMenu, run, btn, esc, close: () => { tab = null; menu = null; render(); } };
  }
  LG.ui = { create };
})(globalThis.LG = globalThis.LG || {});
