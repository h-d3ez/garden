/* HUD, menus and context popups. Reads state; changes it only through actions / economy / app. */
(function (LG) {
  'use strict';
  function create(app) {
    const D = LG.data, A = LG.actions, E = LG.economy, R = LG.rel;
    const $ = id => document.getElementById(id);
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const btn = (label, cmd, arg, cls = '', off = '') => `<button class="chip ${cls}" data-c="${cmd}" data-a="${esc(arg === undefined ? '' : arg)}" ${off ? 'aria-disabled="true" title="' + esc(off) + '"' : ''}>${label}</button>`;
    const bar = (label, v) => `<div class="bar ${v < 25 ? 'low' : v < 50 ? 'mid' : ''}"><b>${label}</b><span role="meter" aria-label="${label}" aria-valuenow="${Math.round(v)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${v.toFixed(0)}%"></i></span><em>${Math.round(v)}</em></div>`;
    let tab = null, menu = null, toastT, sayT, holding = false, more = null;
    const cache = new Map();
    let headH = 0, title = '';
    function html(id, h) { if (cache.get(id) !== h) { const el = $(id), y = el.scrollTop; el.innerHTML = h; el.scrollTop = y; cache.set(id, h); } }

    function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
    function say(m) { if (app.voice) app.voice.line(m, app.state); const t = $('say'); t.textContent = m; t.hidden = false; clearTimeout(sayT); sayT = setTimeout(() => t.hidden = true, 6000); }
    function modal(title, body, buttons, cls = '') { $('modal').hidden = false; cache.delete('modalbox'); $('modalbox').className = 'sheet ' + cls; $('modalbox').innerHTML = `<h2>${title}</h2><div class="mbody">${body}</div><div class="row">${buttons}</div>`; }
    const closeModal = () => { $('modal').hidden = true; };

    const doing = (S, w) => { const p = S.chars[w], a = p.act; if (!p.alive) return 'Gone'; if (!a) return 'Idle'; const d = A.defs[a.type]; if (a.type === 'walk') return 'Walking'; return a.stage === 'walk' && a.type !== 'engaged' ? 'Going: ' + d.label.toLowerCase() : d.label; };
    const flags = p => [p.depressed && 'Depressed', p.hunger < 15 && 'Weak', p.energy < 20 && 'Exhausted', p.thirst < 15 && 'Parched', p.health < 35 && 'Unwell', p.temper >= 70 ? 'Furious' : p.temper >= 40 && 'Annoyed'].filter(Boolean).map(f => `<mark>${f}</mark>`).join(' ');
    const needs = p => [['Health', p.health], ['Hunger', p.hunger], ['Thirst', p.thirst], ['Energy', p.energy], ['Happiness', p.happiness], ['Hygiene', p.hygiene], ['Social', p.social], ['Creativity', p.creativity]].map(([n, v]) => bar(n, v)).join('') + `<div class="bar anger"><b>Anger</b><span role="meter" aria-label="Anger" aria-valuenow="${Math.round(p.temper)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${p.temper.toFixed(0)}%"></i></span><em>${Math.round(p.temper)}</em></div>`;

    const panels = {
      people: S => ['People', '<section><h3>🧭 Partner focus</h3><p><small>' + esc(LG.name(S, A.other(S.player))) + ' leans towards this when nothing is urgent. Hunger, sleep, the children and emergencies still come first.</small></p><div class="row wrap">' + Object.keys(D.focus).map(k => btn(D.focus[k].e + ' ' + D.focus[k].n, 'focus', k, S.focus === k ? 'on' : '')).join('') + '</div><p><small>' + esc(D.focus[S.focus].d) + '</small></p></section>' + [S.player, ...LG.members(S).filter(w => w !== S.player && !S.chars[w].away)].map(w => { const p = S.chars[w]; return `<section><h3>${esc(LG.name(S, w))} ${w === S.player ? '(you)' : ''} <small>${LG.pron(S, w).n}</small></h3><div class="moods">${flags(p)}</div><p>${esc(doing(S, w))}${w !== S.player && p.thought ? ' — “' + esc(p.thought) + '”' : ''}</p><div class="bars">${needs(p)}</div>${app.mp && app.mp.isGuest() && w !== S.player ? '' : '<div class="row wrap">' + btn('🪞 Edit name, look and voice', 'credit', w, 'mini') + '</div>'}</section>`; }).join('') +
        `<section><h3>Home</h3><div class="bars">${bar('House cleanliness', S.house.clean)}</div><p>Today: ${[['water', 'Garden watered'], ['pets', 'Animals fed'], ['cook', 'Meal cooked'], ['clean', 'House cleaned']].map(([k, n]) => (S.chores.done[k] ? '✅ ' : '⬜ ') + n).join(' · ')}</p></section>`],
      love: S => { const l = S.rel; return ['Us', `<section><h3>${R.status(S)}</h3><div class="bars">${bar('Love', l.love)}${bar('Affection', l.affection)}${bar('Trust', l.trust)}${bar('Relationship happiness', l.harmony)}</div>
        <div class="row wrap">${btn('💬 Talk', 'act', 'talk')}${btn('🤗 Hug', 'act', 'hug')}${btn('💋 Kiss', 'act', 'kiss')}${btn('🧺 Picnic date', 'act', 'date')}${l.argument ? btn('🕊️ Apologise', 'act', 'apologise', 'on') : ''}</div>
        <h4>Anger</h4><div class="row wrap">${btn('🗯️ Shout', 'act', 'yell')}${btn('🦶 Stomp', 'act', 'stomp')}${btn('🚶 Storm off', 'act', 'storm')}${btn('🌬️ Take a breath', 'act', 'calm')}</div>
        <h4>Give a gift</h4><div class="row wrap">${Object.keys(S.food).filter(k => S.food[k]).map(k => btn(LG.item(k).e + ' ' + S.food[k], 'gift', k)).join('') || '<p>Harvest something to give. Sunflowers mean the most.</p>'}</div></section>
        <section><h4>Recent</h4>${l.log.slice(-6).reverse().map(m => `<p><small>${esc(m.at)}</small> ${esc(m.t)}</p>`).join('') || '<p>Nothing yet.</p>'}</section>
        <section><h4>Shared memories</h4>${l.memories.slice(-8).reverse().map(m => `<p><small>${esc(m.at)}</small> ${esc(m.t)}</p>`).join('') || '<p>Go on a picnic or give flowers to make one.</p>'}</section>`]; },
      pets: S => ['Animals', `<div class="row wrap">${btn('🥣 Fill feeder (' + Math.floor(S.yard.feed) + ' portions)', 'act', 'fillFeed')}${btn('💧 Fill water (' + Math.round(S.yard.water) + '%)', 'act', 'fillWater')}${btn('🧹 Muck out yard (' + Math.round(S.yard.clean) + '% clean)', 'act', 'cleanYard')}</div><p><small>Animal medicine: ${S.supplies.animalmed}. A dirty yard, hunger or thirst makes animals ill. Sick animals are weak and stop laying.</small></p>` +
        (S.pets.map(p => `<section><h3>${D.pets[p.type].e} ${esc(p.name)} <mark class="calm">${LG.estate.stageName(p)}</mark> <mark class="calm">${p.mode === 'idle' ? 'Wandering' : p.mode === 'sleep' ? 'Sleeping' : p.mode === 'play' ? 'Playing' : p.mode === 'eat' ? 'Eating' : 'Unhappy'}</mark>${p.sick ? ' <mark class="bad">🤒 Sick</mark>' : ''}</h3><div class="bars">${[...(LG.estate.petStage(p) < 2 ? [['Growing', p.age / D.petGrow.adult * 100]] : []), ['Health', p.health], ['Hunger', p.hunger], ['Thirst', p.thirst], ['Happiness', p.happiness], ['Energy', p.energy], ['Affection', p.affection], ['Cleanliness', p.clean]].map(([n, v]) => bar(n, v)).join('')}</div><div class="row wrap">${btn('🎾 Play', 'petact', 'playPet:' + p.id)}${btn('🔔 Collar', 'petwear', p.id + ':collar', p.acc === 'collar' ? 'on' : '')}${btn('🎀 Bow', 'petwear', p.id + ':bow', p.acc === 'bow' ? 'on' : '')}${btn('🧽 Wash', 'petact', 'washPet:' + p.id)}${p.hasEgg ? btn('🥚 Collect egg', 'petact', 'collect:' + p.id, 'on') : ''}${p.sick ? btn('💊 Treat', 'petact', 'treatPet:' + p.id, 'on') : ''}${D.pets[p.type].meat && LG.estate.petStage(p) >= 2 ? btn('🔪 Butcher…', 'butcher', p.id) : ''}</div></section>`).join('') || '<p>No animals yet. Visit the pet shop.</p>')],
      menu: S => ['Game', `${app.mp && app.mp.active() ? '<p><small>You are in a shared room. Saving, loading and reset apply to the room only, never to your solo garden.' + (app.mp.isGuest() ? ' Only the host can use them.' : '') + '</small></p>' : ''}<h4>Play as</h4><div class="row wrap">${['p1', 'p2'].map(w => btn(esc(LG.name(S, w)), 'choose', w, S.player === w ? 'on' : '')).join('')}</div>
        <h4>Difficulty</h4><div class="row wrap">${Object.entries(D.difficulty).map(([k, d]) => btn(d.n, 'difficulty', k, S.difficulty === k ? 'on' : '')).join('')}</div><p><small>Relaxed: slow needs, nobody dies. Normal: neglect can be fatal. Survival: faster needs, harsher harm.</small></p>
        <h4>Characters and garden</h4><div class="row wrap">${btn('🪞 Mirror: ' + esc(LG.name(S, S.player)), 'credit', S.player)}</div><p><small>${app.mp && app.mp.isGuest() ? 'Only the host can rename the garden.' : 'The garden’s name can be changed in the mirror too.'}</small></p>
        <h4>Sound effects</h4><div class="row wrap">${btn('🔊 On', 'sound', 'on', app.audio.enabled() ? 'on' : '')}${btn('🔇 Off', 'sound', 'off', app.audio.enabled() ? '' : 'on')}</div>
        <h4>Voices</h4><div class="row wrap">${btn('🗣️ On', 'voice', 'on', app.voice.enabled() ? 'on' : '')}${btn('Off', 'voice', 'off', app.voice.enabled() ? '' : 'on')}</div><p><small>${app.voice.spoken() ? 'Spoken with this device’s own voices.' : 'This browser offers no spoken voices, so characters murmur instead.'}</small></p>
        <h4>Music</h4><div class="row wrap">${btn('🎵 On', 'music', 'on', app.audio.musicOn() ? 'on' : '')}${btn('Off', 'music', 'off', app.audio.musicOn() ? '' : 'on')}</div>
        <h4>Graphics</h4><div class="row wrap">${[['auto', 'Automatic'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Fast']].map(([v, n]) => btn(n, 'gfx', v, app.gfx.choice() === v ? 'on' : '')).join('')}</div><p><small>${app.gfx.fps()} frames per second now. Choose Fast if the game stutters.${app.mp && app.mp.lag() ? ' Connection delay: about ' + app.mp.lag() + ' ms.' : ''}</small></p>
        <h4>Save</h4><div class="row wrap">${btn('💾 Save game', 'save')}${btn('📂 Load saved game', 'askload')}${btn('⬇️ Export file', 'export')}${btn('⬆️ Import file', 'import')}${btn('🗑️ Reset', 'askreset')}</div><p><small>The game also saves itself every few seconds.</small></p>
        <h4>Controls</h4><p><small>Tap ground to walk · tap people, animals, plots or furniture for actions · drag to rotate · pinch or scroll to zoom · W A S D or arrows to move · E eat · F drink · Space pause.</small></p>`]
    };

    /* context popup for a tapped object */
    function options(S, t) {
      const me = S.player, bot = A.other(me);
      const wide = more.options(S, t, (label, type, target, extra) => { const d = A.defs[type], why = d.check ? d.check(S, me, target, extra) : null; return { label, type, target, extra, why }; });
      if (wide) return wide;
      const act = (label, type, target, extra) => { const d = A.defs[type], why = d.check ? d.check(S, me, target, extra) : null; return { label, type, target, extra, why }; };
      if (t.kind === 'plot') {
        const p = LG.plotAt(S, t.i); if (!p) return null;
        const soil = D.soils[LG.estate.soilOf(t.i, p)], ground = soil.e + ' ' + soil.n + (p.compost ? ' with compost (' + p.compost + ')' : '');
        if (t.soil && !p.crop) return { title: 'Prepare the soil', note: 'Now: ' + ground + '. ' + soil.d, list: [act('🍂 Dig in compost (' + S.supplies.compost + ')', 'amend', t.i, 'compost'),
          ...Object.entries(D.soils).map(([k, q]) => act(q.e + ' ' + q.n + ' (' + Object.entries(q.cost).map(([m, n]) => n + ' ' + D.materials[m].e).join(' ') + ')', 'amend', t.i, k)), { label: '↩ Back', open: { kind: 'plot', i: t.i } }] };
        if (!p.crop) return { title: 'Empty plot', note: ground + '. ★ marks crops that like it.', list: [...Object.entries(D.crops).filter(([k, c]) => S.seeds[k] && (t.i < 100 || t.i >= 200 || c.flower)).map(([k, c]) => act(`${c.e} ${c.n} (${S.seeds[k]})${c.soil === LG.estate.soilOf(t.i, p) ? ' ★' : ''}`, 'plant', t.i, k)), { label: '🪴 Prepare soil', open: { kind: 'plot', i: t.i, soil: true } }], empty: 'No seeds. Visit the seed shop.' };
        const c = D.crops[p.crop];
        if (p.dead) return { title: c.n + ' (dead)', note: ground, list: [act('🧹 Clear', 'clear', t.i)] };
        const ill = p.sick && D.diseases[p.sick], note = `${ill ? ill.e + ' Sick with ' + ill.n.toLowerCase() + '! ' : ''}Growth ${Math.floor(Math.min(1, p.growth / c.grow) * 100)}% · Water ${Math.round(p.water)}% · Health ${Math.round(p.health)}% · ${ground}${LG.estate.suits(t.i, p) ? ', which it likes' : ', it prefers ' + D.soils[c.soil].n.toLowerCase()}${p.immune ? ' · protected' : ''}${t.i >= 200 ? (LG.estate.sheltered(S, t.i) ? ' · 🏡 sheltered from frost' : ' · open to the frost: this bed needs a sealed glass roof') : LG.clock(S).season === 3 && !c.hardy ? ' · ❄️ frost at night' : ''}`;
        const care = ill ? [act('🧴 Treat (' + S.supplies.remedy + ' remedy)', 'treat', t.i), act('🧹 Pull it up', 'clear', t.i)] : [];
        return { title: c.e + ' ' + c.n, note, list: [...care, ...(p.growth >= c.grow ? [act('🧺 Harvest', 'harvest', t.i), act('🧺 Harvest all ripe', 'harvest', t.i, 'all')] : [act('💧 Water', 'water', t.i), act('💧 Water all dry plots', 'water', t.i, 'all'), act('💩 Fertilize', 'fertilize', t.i)])] };
      }
      if (t.kind === 'person' && t.who === bot) return { title: LG.name(S, bot), note: doing(S, bot) + (S.chars[bot].thought ? ' — “' + S.chars[bot].thought + '”' : ''), list: [act('💬 Talk', 'talk'), act('🤗 Hug', 'hug'), act('💋 Kiss', 'kiss'), act('🧺 Picnic', 'date'), act('🗯️ Shout', 'yell'), ...(S.rel.argument ? [act('🕊️ Apologise', 'apologise')] : []), ...Object.keys(S.food).filter(k => S.food[k]).map(k => act('🎁 ' + LG.item(k).e, 'gift', k))] };
      if (t.kind === 'person') return { title: LG.name(S, me) + ' (you)', note: doing(S, me), list: [act('🍽️ Eat', 'eat'), act('🥤 Drink', 'drink'), act('😴 Sleep', 'sleep'), act('🦶 Stomp', 'stomp'), act('🚶 Storm off', 'storm'), act('🌬️ Take a breath', 'calm')] };
      if (t.kind === 'pet') { const p = S.pets.find(q => q.id === t.id); if (!p) return null; return { title: D.pets[p.type].e + ' ' + p.name, note: `${LG.estate.stageName(p)}${LG.estate.petStage(p) < 2 ? ' (' + Math.floor(p.age / D.petGrow.adult * 100) + '% grown)' : ''} · Happy ${Math.round(p.happiness)} · Food ${Math.round(p.hunger)} · Clean ${Math.round(p.clean)}`, list: [act('🎾 Play', 'playPet', p.id), act('🧽 Wash', 'washPet', p.id), ...(p.hasEgg ? [act('🥚 Collect egg', 'collect', p.id)] : []), ...(p.sick ? [act('💊 Treat', 'treatPet', p.id)] : []), ...(D.pets[p.type].meat && LG.estate.petStage(p) >= 2 ? [{ label: '🔪 Butcher… (asks first)', tab: 'pets' }] : [])] }; }
      if (t.kind === 'trough') return { title: 'Feeder', note: Math.floor(S.yard.feed) + ' portions', list: [act('🥣 Fill', 'fillFeed')] };
      if (t.kind === 'bowl') return { title: 'Water bowl', note: Math.round(S.yard.water) + '% full', list: [act('💧 Fill', 'fillWater')] };
      if (t.kind === 'lake') return { title: 'Lake', note: 'Chance of a bite right now: ' + Math.round(A.fishOdds(S) * 100) + '%', list: [act('🎣 Fish in the lake', 'fish'), act('🎣 Fish in the north stream', 'fishAt', 'stream'), { label: '🐟 Fish book and trader', tab: 'cook', ktab: 'fish' }, act('🧺 Picnic', 'date')] };
      if (t.kind === 'camp') return { title: '🔥 Campfire', note: LG.kitchen.fireOut(S) ? 'Too wet to light today' : 'Cook outdoors. Some dishes can only be made here.', list: [{ label: '📖 Cookbook', tab: 'cook', ktab: 'book' }] };
      if (t.kind === 'bush') return { title: 'Berry bush', note: S.time >= S.bushes[t.i] && LG.clock(S).season !== 3 ? 'Ripe' : 'Bare for now', list: [act('🫐 Pick berries', 'forage', t.i)] };
      if (t.kind === 'furn') {
        const map = { bed: [['😴 Sleep', 'sleep']], bath: [['🛁 Bathe', 'bathe']], sofa: [['🛋️ Relax', 'relax']], table: [['🍽️ Eat', 'eat'], ['🧹 Tidy the house', 'clean']], counter: [['🍲 Quick meal', 'cook'], ['🥤 Drink water', 'drink']], fridge: [['🍽️ Eat', 'eat']], bench: [['🔨 Craft', 'craft']], shelf: [['🧹 Tidy the house', 'clean']] };
        return { title: D.furniture.find(f => f.id === t.id).n, list: [...(map[t.id] || []).map(([n, k]) => act(n, k)), ...(t.id === 'counter' ? [{ label: '📖 Cookbook', tab: 'cook', ktab: 'book' }] : []), { label: '🎨 Redecorate', tab: 'decor' }] };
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
      if (title !== LG.title(S)) { title = LG.title(S); $('gtitle').textContent = '🌱 ' + title; document.title = title; $('c').setAttribute('aria-label', title + ' 3D world'); }
      html('top', `${app.mp ? btn(app.mp.label(), 'mp', '', 'mppill ' + (app.mp.active() ? 'on' : '')) : ''}${app.mp && app.mp.active() && app.mp.roster().length > 1 ? '<div class="pill roster">' + app.mp.roster().map(r => `<span><i class="dot" style="background:${esc(r.color)}"></i>${esc(r.name)}${r.you ? ' (you)' : ''}${r.live ? '' : ' 💤'}</span>`).join(' ') + '</div>' : ''}<div class="pill coins">🪙 ${S.coins}</div><div class="pill">Day ${c.day} · ${c.text} ${c.part}</div><div class="pill">${w.e} ${w.n}</div><div class="pill">${se.e} ${se.n}</div><div class="pill speed">${[[0, '⏸'], [1, '▶'], [3, '⏩'], [8, '⏭']].map(([v, n]) => btn(n, 'speed', v, 'mini ' + (app.speed === v ? 'on' : ''))).join('')}</div>`);
      const card = (who, tabName, items) => `<button class="card" data-c="tab" data-a="${tabName}"><h3>${esc(LG.name(S, who))}${who === me ? ' <small class="you">you</small>' : S.coop ? ' <small class="you">player</small>' : ''} </h3><span class="moods">${flags(S.chars[who])}</span>${items.map(([n, v]) => bar(n, v)).join('')}<small>${esc(doing(S, who))}</small></button>`;
      html('hud', card(me, 'people', [['❤️', p.health], ['🍽️', p.hunger], ['💧', p.thirst], ['⚡', p.energy], ['😊', p.happiness]]) + card(bot, 'love', [['❤️', q.health], ['🍽️', q.hunger], ['😊', q.happiness], ['💞', LG.rel.score(S)]]));
      const tip = LG.ai.suggest(S);
      html('quick', `${tip ? btn('💡 ' + esc(tip.why), 'suggest', '', 'tip') : ''}${app.mp && app.mp.active() ? btn('💬 Chat', 'chat', '', 'on') : ''}${p.act && p.act.type !== 'nap' ? btn('✋ Stop', 'stop', '', 'on') : ''}${p.y > 0.1 ? btn('⬇️ Go downstairs', 'downstairs', '', 'on') : ''}${btn('🍽️ Eat', 'act', 'eat')}${btn('🥤 Drink', 'act', 'drink')}${btn('😴 Sleep', 'act', 'sleep')}${btn('🛁 Bathe', 'act', 'bathe')}${btn('🍲 Cook', 'act', 'cook')}${btn('🛋️ Relax', 'act', 'relax')}${btn('🧹 Clean', 'act', 'clean')}`);
      html('nav', [['people', '🧑‍🤝‍🧑', 'People'], ['love', '💞', 'Us'], ['bag', '🎒', 'Storage'], ['shop', '🛒', 'Shops'], ['build', '🔨', 'Build'], ['cook', '🍳', 'Kitchen'], ['family', '👪', 'Family'], ['staff', '🧑‍🌾', 'Staff'], ['pets', '🐾', 'Animals'], ['world', '🗺️', 'World'], ['menu', '⚙️', 'Game']].map(([k, e, n]) => `<button data-c="tab" data-a="${k}" class="${tab === k ? 'on' : ''}"><span>${e}</span>${n}</button>`).join(''));
      // the top bar wraps on narrow screens, so everything under it follows its real height
      const head = document.querySelector('header').offsetHeight; if (head && head !== headH) { headH = head; document.documentElement.style.setProperty('--head', head + 'px'); }
      $('panel').hidden = !tab;
      more.renderBar(S);
      if (tab) { const [title, body] = (more.panels[tab] || panels[tab])(S); html('panel', `<div class="phead"><h2>${title}</h2><button class="x" data-c="tab" data-a="" aria-label="Close">✕</button></div>${body}`); }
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
      do: i => { const m = options(app.state, menu), o = m && m.list[+i]; if (!o) return; if (o.open) { menu = o.open; return; } if (o.home) { more.home(o.home); menu = null; return; } if (o.run) { o.run(); menu = null; return; } if (o.tab) { if (o.bag) more.showBag(o.bag); if (o.ktab) more.showK(o.ktab); tab = o.tab; menu = null; return; } if (o.cmd) { const [what, v] = o.cmd; more.home(what === 'unlock' ? { op: 'unlock', k: v } : { op: 'unplace', id: v }); menu = null; return; } if (run(o.type, o.target, o.extra)) { if (o.type === 'plant') app.state.selectedSeed = o.extra; menu = null; } },
      focus: k => { const r = app.command('home', { op: 'focus', k }); if (r.ok) { app.save(); toast('Focus: ' + r.msg); } else toast(r.msg); }, act: a => { if (run(a)) tab = null; }, stop: () => { const r = app.command('stop'); if (!r.ok) toast(r.msg); },
      eat: k => { if (run('eat', k)) tab = null; }, gift: k => { if (run('gift', k)) tab = null; },
      petact: a => { const [t, id] = a.split(':'); if (run(t, +id)) tab = null; },
      sell: a => { const [bag, k] = a.split(':'); result(app.command('sell', { bag, k })); }, buy: a => { const [kind, k] = a.split(':'); result(app.command('buy', { kind, k })); },
      seed: k => { app.state.selectedSeed = k; }, music: v => app.audio.setMusic(v === 'on'), gfx: v => app.gfx.set(v),
      speed: v => { app.speed = +v; }, focus: k => { app.world.focus(k); tab = null; }, follow: k => { app.world.view.follow = k; app.world.view.rad = 14; tab = null; },
      downstairs: () => { const t = LG.estate.groundTarget(app.state, app.state.player); if (t) run('walk', t); else toast('There are no stairs down'); },
      voice: v => { app.voice.set(v === 'on'); app.voice.sample(app.state.player, 'Hello!', app.state.chars[app.state.player]); },
      go: k => { const p = D.places[k], t = { meadow: { x: 8, z: -26 }, house: { x: -6, z: -5.5 }, garden: { x: 8, z: 1 }, pets: { x: -10, z: 5.5 }, picnic: { x: 7.4, z: 7 }, forest: { x: -25, z: 1 }, orchard: { x: 22.5, z: -3 }, flowers: { x: 23, z: 9 }, build: { x: 0, z: 16.8 } }[k]; if (p && run('walk', t)) { app.world.view.follow = app.state.player; tab = null; } },
      choose: w => { closeModal(); menu = null; tab = null; app.choose(w); },
      difficulty: k => { app.state.difficulty = k; app.save(); toast('Difficulty: ' + D.difficulty[k].n); },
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

    say.quiet = m => { const t = $('say'); t.textContent = m; t.hidden = false; clearTimeout(sayT); sayT = setTimeout(() => t.hidden = true, 4000); };
    const api = { register: add => Object.assign(cmds, add), render: () => { if (!holding) render(); }, toast, say, modal, closeModal, openMenu, run, btn, esc, close: () => { tab = null; menu = null; render(); } };
    more = LG.ui2.create(app, api, { bar, html, closePanel: () => { tab = null; menu = null; }, openTab: t => { tab = t; menu = null; } });
    api.build = more;
    api.creator = LG.creator.create(app, api);
    return api;
  }
  LG.ui = { create };
})(globalThis.LG = globalThis.LG || {});
