/* The New Game creator and the in-game mirror: names, pronouns, looks and voices.
   Edits a draft; the game only changes when it is confirmed, and only through app commands. */
(function (LG) {
  'use strict';
  function create(app, ui) {
    const D = LG.data, ID = D.identity, $ = id => document.getElementById(id), { esc, btn } = ui;
    const SLOTS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'], COUPLE = ['p1', 'p2'];
    let draft = null, mode = 'new';
    const copy = w => { const p = app.state.chars[w]; return { name: p.name, pronouns: p.pronouns, appearance: { ...p.appearance }, voice: { ...p.voice } }; };
    const label = w => LG.state.cleanName(draft[w] ? draft[w].name : '') || 'Player ' + w.slice(1);
    const pickOne = list => list[Math.floor(Math.random() * list.length)];

    const swatches = (w, key, list, what) => `<div class="field">${what}<div class="row wrap">${list.map((c, i) => `<button type="button" class="sw ${draft[w].appearance[key] === c ? 'on' : ''}" style="background:${c}" data-c="cr" data-a="${w}|${key}|${c}" aria-label="${what} ${i + 1}" aria-pressed="${draft[w].appearance[key] === c}"></button>`).join('')}</div></div>`;
    function card(w) {
      const d = draft[w], v = d.voice, n = w.slice(1);
      return `<section class="who" data-slot="${w}"><h3>Character ${n}</h3>
        <div class="field"><label for="cr-${w}-name">Name</label><div class="row"><input id="cr-${w}-name" data-f="${w}.name" maxlength="${ID.NAME_MAX}" autocomplete="off" placeholder="Enter name..." value="${esc(d.name)}">${btn('🎲 Randomize', 'cr', w + '|dice', 'mini')}</div></div>
        <div class="field">Pronouns<div class="row wrap">${Object.entries(ID.pronouns).map(([k, p]) => btn(p.n, 'cr', w + '|pronouns|' + k, 'mini ' + (d.pronouns === k ? 'on' : ''))).join('')}</div></div>
        ${swatches(w, 'skinTone', ID.skinTones, 'Skin tone')}
        <div class="field">Hair style<div class="row wrap">${Object.entries(ID.hairStyles).map(([k, name]) => btn(name, 'cr', w + '|hairStyle|' + k, 'mini ' + (d.appearance.hairStyle === k ? 'on' : ''))).join('')}</div></div>
        ${swatches(w, 'hairColor', ID.hairColors, 'Hair colour')}
        ${swatches(w, 'outfitColor', ID.outfitColors, 'Outfit colour')}
        <div class="field">Voice<div class="row wrap">${btn('🗣️ On', 'cr', w + '|voice|on', 'mini ' + (v.enabled ? 'on' : ''))}${btn('Off', 'cr', w + '|voice|off', 'mini ' + (v.enabled ? '' : 'on'))}${btn('▶ Try', 'cr', w + '|try', 'mini')}</div>
          <label class="slider">Pitch <input type="range" data-f="${w}.pitch" min="0.5" max="1.9" step="0.05" value="${v.pitch}"></label></div></section>`;
    }
    function show() {
      const box = $('modalbox'), at = $('modal').hidden ? 0 : box.scrollTop;
      const garden = mode === 'new' || !app.mp.isGuest() ? `<div class="field"><label for="cr-garden">Garden / farm name</label><input id="cr-garden" data-f="garden" maxlength="${ID.GARDEN_MAX}" autocomplete="off" placeholder="${ID.TITLE}" value="${esc(draft.garden)}"></div>` : '';
      const play = mode === 'new' ? `<div class="field">Play as<div class="row wrap">${COUPLE.map(w => btn(`<span data-label="${w}">${esc(label(w))}</span>`, 'cr', 'play|' + w, draft.playAs === w ? 'on' : '')).join('')}</div><small>The other one lives their own day until somebody joins you.</small></div>` : '';
      const buttons = mode === 'new' ? btn('🌱 Start', 'crstart', '', 'on') + btn(app.mp.label(), 'mp', '') : btn('Save', 'crsave', '', 'on') + btn('Cancel', 'closemodal', '');
      ui.modal(mode === 'new' ? 'New game' : '🪞 Mirror', `${garden}<div class="creator">${SLOTS.filter(w => draft[w]).map(card).join('')}</div>${play}`, buttons, 'wide');
      box.scrollTop = at;
    }
    function openNew() {
      mode = 'new';
      draft = { garden: app.state.garden, playAs: app.state.player, p1: copy('p1'), p2: copy('p2') };
      show();
    }
    /* edit one character; in solo play and for the host, both can be reached from the People panel */
    function openEdit(w) {
      mode = 'edit';
      draft = { garden: app.state.garden, [w]: copy(w) };
      show(); $('modalbox').scrollTop = 0;
    }
    function change(arg) {
      const [w, key, value] = arg.split('|'); if (!draft) return;
      if (w === 'play') draft.playAs = key;
      else {
        const d = draft[w]; if (!d) return;
        if (key === 'dice') { const taken = SLOTS.filter(o => o !== w && (draft[o] || app.state.chars[o])).map(o => draft[o] ? draft[o].name : app.state.chars[o].name); d.name = pickOne(ID.names.filter(n => n !== d.name && !taken.includes(n))); }
        else if (key === 'pronouns') d.pronouns = value;
        else if (key === 'voice') d.voice.enabled = value === 'on';
        else if (key === 'try') { app.audio.unlock(); app.voice.sample(w, 'Hello! I’m ' + label(w) + '.', d); return; }
        else d.appearance[key] = value;
      }
      show();
    }
    function start() {
      if (!draft || mode !== 'new') return;
      const d = draft; draft = null; app.begin(d);
    }
    function confirm() {
      if (!draft || mode !== 'edit') return;
      const d = draft; draft = null; ui.closeModal();
      for (const w of SLOTS) if (d[w]) { const r = app.command('identity', { who: w, data: d[w] }); if (r.msg) ui.toast(r.msg); }
      if (!app.mp.isGuest() && d.garden !== app.state.garden) app.command('garden', { name: d.garden });
      app.save();
    }
    document.addEventListener('input', e => {
      const f = e.target.dataset && e.target.dataset.f; if (!f || !draft) return;
      if (f === 'garden') { draft.garden = e.target.value; return; }
      const [w, key] = f.split('.'); if (!draft[w]) return;
      if (key === 'pitch') draft[w].voice.pitch = +e.target.value;
      else { draft[w].name = e.target.value; const el = document.querySelector(`[data-label="${w}"]`); if (el) el.textContent = label(w); }
    });
    ui.register({ cr: change, crstart: start, crsave: confirm, credit: openEdit });
    return { openNew, openEdit };
  }
  LG.creator = { create };
})(globalThis.LG = globalThis.LG || {});
