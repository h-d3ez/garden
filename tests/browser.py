"""UI test in Chromium with a stand-in 3D library:  python3 tests/browser.py"""
import pathlib, sys
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
stub = (root / 'tests/three-stub.js').read_text()
shots = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
with sync_playwright() as p:
    b = p.chromium.launch(); errors = []
    def new_page(w, h, **kw):
        c = b.new_context(viewport={'width': w, 'height': h}, **kw)
        c.route('**/three.min.js', lambda r: r.fulfill(body=stub, content_type='application/javascript'))
        c.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
        pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text)); return pg
    pg = new_page(1280, 800); pg.goto((root / 'index.html').as_uri()); pg.wait_for_timeout(800)
    ev = pg.evaluate
    def begin(pg, who):
        pg.locator(f'#modalbox [data-a="play|{who}"]').click(); pg.locator('#modalbox [data-c="crstart"]').click(); pg.wait_for_timeout(200)
    def click(sel): pg.locator(sel).first.click(); pg.wait_for_timeout(150)
    assert ev('window.__frames') > 5
    # the creator: nothing is pre-filled, names are dynamic, and the garden's name reaches the header
    assert 'New game' in pg.locator('#modalbox').inner_text() and 'Our Garden' == pg.locator('#cr-garden').get_attribute('placeholder')
    assert [pg.locator(q).input_value() for q in ['#cr-garden', '#cr-p1-name', '#cr-p2-name']] == ['', '', ''] and pg.locator('#cr-p1-name').get_attribute('placeholder') == 'Enter name...'
    assert 'Player 1' in pg.locator('[data-label="p1"]').inner_text()
    pg.locator('#cr-garden').fill('Willow Acre'); pg.locator('#cr-p1-name').fill('Rin'); click('#modalbox [data-a="p2|dice"]'); dice = pg.locator('#cr-p2-name').input_value()
    assert dice and ev('LG.data.identity.names').count(dice) == 1 and pg.locator('[data-label="p1"]').inner_text() == 'Rin' and pg.locator('[data-label="p2"]').inner_text() == dice
    pg.locator('#cr-p2-name').fill('Noor'); click('#modalbox [data-a="p2|pronouns|she"]'); click('#modalbox [data-a="p2|hairStyle|bun"]'); click('#modalbox [data-a="p2|outfitColor|#67c18c"]'); click('#modalbox [data-a="p1|voice|off"]')
    pg.locator('[data-f="p2.pitch"]').fill('1.4'); click('#modalbox [data-a="p2|try"]'); assert pg.locator('#cr-p1-name').input_value() == 'Rin'
    if shots: pg.screenshot(path=str(shots / 'desktop-creator.png'))
    click('#modalbox [data-a="play|p2"]'); click('#modalbox [data-c="crstart"]'); pg.wait_for_timeout(500)
    assert pg.locator('#gtitle').inner_text() == '🌱 Willow Acre' and pg.title() == 'Willow Acre' and pg.locator('#tagp1').inner_text().startswith('Rin')
    assert ev('(() => { const c = LG.app.state.chars; return [c.p2.name, c.p2.pronouns, c.p2.appearance.hairStyle, c.p2.appearance.outfitColor, c.p2.voice.pitch, c.p1.voice.enabled] })()') == ['Noor', 'she', 'bun', '#67c18c', 1.4, False]
    assert ev('LG.app.state.player') == 'p2' and ev('LG.app.world.view.follow') == 'p2'
    click('#quick [data-a="drink"]'); assert ev('LG.app.state.chars.p2.act.type') == 'drink'
    click('#nav [data-a="menu"]'); click('#panel [data-c="choose"][data-a="p1"]'); assert ev('LG.app.state.player') == 'p1'
    for tab in ['people', 'love', 'bag', 'shop', 'build', 'family', 'pets', 'world', 'menu']:
        click(f'#nav [data-a="{tab}"]'); assert pg.locator('#panel').is_visible(), tab; click(f'#nav [data-a="{tab}"]'); assert not pg.locator('#panel').is_visible()
    # separate inventories
    click('#nav [data-a="bag"]')
    for k in ['seeds', 'supplies', 'food']: click(f'[data-c="bagtab"][data-a="{k}"]')
    for k in ['qty', 'value', 'name']: click(f'[data-c="sort"][data-a="{k}"]')
    coins = ev('LG.app.state.coins'); click('[data-c="sell"][data-a="food:bread"]'); assert ev('LG.app.state.coins') == coins + 3
    # shops
    click('#nav [data-a="shop"]'); ev('LG.app.state.coins = 500'); pg.wait_for_timeout(500)
    click('[data-c="buy"][data-a="seed:carrot"]'); click('[data-c="shoptab"][data-a="pet"]'); click('[data-c="buy"][data-a="pet:chicken"]'); click('[data-c="buy"][data-a="good:petfood"]'); click('[data-c="shoptab"][data-a="general"]')
    click('[data-c="shoptab"][data-a="seed"]'); click('[data-c="buy"][data-a="plot:"]'); assert ev('LG.app.state.plots.length') == 18 and ev('LG.app.state.pets.length') == 1
    click('#panel .x')
    # tap a plot, choose seed, character walks and plants
    ev('LG.app.speed = 3; window.__pickFind = o => o.userData.kind === "plot" && o.userData.i === 0; 0'); pg.mouse.click(640, 400); pg.wait_for_timeout(300)
    assert pg.locator('#popup').is_visible(); click('#popup [data-c="do"]'); start = ev('[LG.app.state.chars.p1.x, LG.app.state.chars.p1.z]')
    pg.wait_for_function('LG.app.state.plots[0].crop !== null', timeout=30000); assert ev('[LG.app.state.chars.p1.x, LG.app.state.chars.p1.z]') != start
    for kind in ['person', 'pet', 'trough', 'bowl', 'furn']:
        ev(f'window.__pickFind = o => o.userData.kind === "{kind}" && o.userData.who !== "p1"; 0'); pg.mouse.click(640, 400); pg.wait_for_timeout(250); assert pg.locator('#popup').is_visible(), kind; click('#popup .x')
    # ground walk and keyboard
    ev('window.__pickFind = null; window.__pickPoint = {x: 5, z: 2}; LG.app.state.chars.p1.act = null'); pg.mouse.click(640, 400); assert ev('LG.app.state.chars.p1.act.type') == 'walk'
    before = ev('LG.app.state.chars.p1.x'); pg.keyboard.down('d'); pg.wait_for_timeout(500); pg.keyboard.up('d'); assert ev('LG.app.state.chars.p1.x') > before
    # quick actions all respond
    for a in ['eat', 'drink', 'sleep', 'bathe', 'cook', 'relax', 'clean']: click(f'#quick [data-a="{a}"]')
    # difficulty, look, speed
    click('#nav [data-a="menu"]'); click('[data-c="difficulty"][data-a="survival"]'); assert ev('LG.app.state.difficulty') == 'survival'
    # the mirror changes name, look and garden name at any time
    click('#panel [data-c="credit"]'); me = ev('LG.app.state.player'); pg.locator(f'#cr-{me}-name').fill('Ada'); click(f'#modalbox [data-a="{me}|hairStyle|headscarf"]'); pg.locator('#cr-garden').fill('Fern Hill'); click('#modalbox [data-c="crsave"]'); pg.wait_for_timeout(500)
    assert ev('LG.name(LG.app.state, LG.app.state.player)') == 'Ada' and ev('LG.app.state.chars[LG.app.state.player].appearance.hairStyle') == 'headscarf' and pg.locator('#gtitle').inner_text() == '🌱 Fern Hill'
    assert ev('LG.app.world.people[LG.app.state.player].sig').find('headscarf') > 0
    click('#nav [data-a="people"]'); assert pg.locator('#panel [data-c="credit"]').count() == 2; click('#panel .x')
    click('#nav [data-a="menu"]')
    click('[data-c="speed"][data-a="0"]'); t = ev('LG.app.state.time'); pg.wait_for_timeout(500); assert ev('LG.app.state.time') == t
    # fishing, berries, jobs, tips, spares and sound
    ev('Object.assign(LG.app.state.chars.p1, {act: null, energy: 80, thirst: 10}); LG.app.state.weather = {type: "sunny", left: 1e9}; LG.app.state.bushes.fill(0); LG.app.speed = 0; 0'); pg.wait_for_timeout(500)
    assert pg.locator('#quick .tip').is_visible(); click('#quick .tip'); assert ev('LG.app.state.chars.p1.act.type') == 'drink'
    for kind, want in [('lake', 'fish'), ('bush', 'forage')]:
        ev(f'window.__pickFind = o => o.userData.kind === "{kind}"; 0'); pg.mouse.click(640, 400); pg.wait_for_timeout(250); click('#popup [data-c="do"]'); assert ev('LG.app.state.chars.p1.act.type') == want, kind
    ev('window.__pickFind = null; LG.app.state.plots[0] = {crop: "carrot", growth: 0, water: 5, health: 100, dead: false}; for (const i of [0, 1, 2]) LG.app.state.plots[i] = {crop: "carrot", growth: 0, water: 5, health: 100, dead: false}; LG.app.state.chars.p1.act = null; LG.app.state.weather = {type: "sunny", left: 1e9}; 0')
    click('#nav [data-a="world"]'); click('#panel [data-c="job"][data-a="water"]'); assert ev('LG.app.state.chars.p1.act.extra') == 'all'
    ev('LG.app.state.food.carrot = 20; 0'); click('#nav [data-a="bag"]'); click('[data-c="extras"]'); assert ev('LG.app.state.food.carrot') == 6; click('#panel .x')
    click('#nav [data-a="menu"]'); click('[data-c="sound"][data-a="off"]'); assert ev('!LG.app.audio.enabled() && localStorage.getItem("lg-sound") === "0"')
    click('[data-c="sound"][data-a="on"]'); ev('["good", "coin", "talk", "sad", "pop"].forEach(n => LG.app.audio.play(n)); for (const w of ["rain", "sunny"]) { LG.app.state.weather.type = w; LG.app.audio.ambient(LG.app.state); } 0'); assert ev('LG.app.audio.enabled()')
    if shots: pg.screenshot(path=str(shots / 'polish.png'))
    ev('LG.app.speed = 1; 0')
    # manual save, change, load
    ev('LG.app.state.coins = 111'); click('[data-c="save"]'); ev('LG.app.state.coins = 5'); click('[data-c="askload"]'); click('[data-c="load"]'); assert ev('LG.app.state.coins') == 111
    # persistence across reload
    ev('LG.app.state.coins = 222; LG.app.save()'); pg.reload(); pg.wait_for_timeout(800); assert ev('LG.app.state.coins') == 222 and ev('LG.app.state.pets.length') == 1
    # offline catch-up: date the save an hour back, then stop the closing page from saving over it
    ev("(() => { const k = 'our-garden-v3', s = JSON.parse(localStorage.getItem(k)); s.savedAt -= 36e5; localStorage.setItem(k, JSON.stringify(s)); Storage.prototype.setItem = () => {}; })()")
    pg.reload(); pg.wait_for_timeout(800)
    shown = pg.locator('#modalbox').inner_text()
    assert 'Welcome back' in shown, shown
    click('#modalbox [data-c="closemodal"]')
    # wider world: shops, wardrobe, unlocking, gathering
    ev('window.__pickFind = null; LG.app.state.coins = 2000; LG.app.speed = 0; for (const w of ["p1","p2"]) Object.assign(LG.app.state.chars[w], {act: null, energy: 90}); 0')
    click('#nav [data-a="shop"]'); click('[data-c="shoptab"][data-a="furniture"]'); click('[data-c="shopbuy"][data-a="furniture:crib:1"]'); click('[data-c="shopbuy"][data-a="furniture:chair:1"]')
    click('[data-c="shoptab"][data-a="clothes"]'); click('[data-c="shopbuy"][data-a="clothes:crown:1"]'); click('[data-c="shoptab"][data-a="materials"]'); click('[data-c="shopbuy"][data-a="materials:wood:10"]')
    click('[data-c="shoptab"][data-a="trade"]'); assert pg.locator('#panel [data-c="trade"]').count() == 3
    click('#nav [data-a="bag"]'); click('[data-c="bagtab"][data-a="wardrobe"]'); click('[data-c="wear"][data-a="p2:crown"]'); assert ev('LG.app.state.wear.p2.hat') == 'crown'
    for k in ['materials', 'furniture', 'general']: click(f'[data-c="bagtab"][data-a="{k}"]')
    click('#nav [data-a="world"]'); click('[data-c="unlock"][data-a="orchard"]'); click('[data-c="unlock"][data-a="flowers"]'); assert ev('LG.app.state.unlocks.orchard && LG.app.state.unlocks.flowers'); click('[data-c="collect"][data-a="wood"]'); assert ev('LG.app.state.chars.p1.act.type') == 'gather'
    for kind in ['node', 'orchard']:
        ev(f'LG.app.state.chars.p1.act = null; window.__pickFind = o => o.userData.kind === "{kind}"; 0'); pg.mouse.click(640, 400); pg.wait_for_timeout(300); assert pg.locator('#popup').is_visible(), kind; click('#popup .x')
    ev('window.__pickFind = null; 0')
    # build mode: single pieces, remove, ready-made house, furniture
    def tap(x, z): ev(f'window.__pickPoint = {{x: {x}, z: {z}}}; 0'); pg.mouse.click(640, 330); pg.wait_for_timeout(250)
    click('#nav [data-a="build"]'); click('#panel [data-c="pick"][data-a="floor"]'); assert pg.locator('#buildbar').is_visible() and not pg.locator('#panel').is_visible()
    tap(13, 19); assert ev('LG.app.state.build.length') == 1
    click('#buildbar [data-c="removemode"]'); tap(13, 19); assert ev('LG.app.state.build.length') == 0
    click('#buildbar [data-c="endbuild"]'); assert not pg.locator('#buildbar').is_visible()
    ev('Object.assign(LG.app.state.materials, {wood: 200, stone: 100, brick: 50, glass: 50}); for (const w of ["p1","p2"]) Object.assign(LG.app.state.chars[w], {x: -6, z: -2.5, act: null}); 0')
    click('#nav [data-a="build"]'); click('#panel [data-c="plan"][data-a="medium"]'); tap(-15, 23); assert ev('LG.app.state.build.length') > 20
    if shots: pg.screenshot(path=str(shots / 'build.png'))
    click('#buildbar [data-c="tab"][data-a="build"]'); click('#panel [data-c="pick"][data-a="crib"]'); tap(-13, 23); assert ev('LG.app.state.build.some(b => b.p === "crib")')
    pg.keyboard.press('Escape'); assert not pg.locator('#buildbar').is_visible()
    ev('window.__pickPoint = null; window.__pickFind = o => o.userData.kind === "built"; 0'); pg.mouse.click(640, 400); pg.wait_for_timeout(300); assert pg.locator('#popup').is_visible(); click('#popup .x'); ev('window.__pickFind = null; 0')
    # family
    ev('const s = LG.app.state; s.rel.love = s.rel.affection = s.rel.trust = s.rel.harmony = 95; s.rel.argument = false; s.preg = 1; for (let i = 0; i < 600 && (s.preg > 0 || s.labor > 0); i++) LG.sim.advance(s, 1); 0'); assert ev('LG.app.state.kids.length') == 1
    click('#nav [data-a="family"]'); assert 'baby' in pg.locator('#panel').inner_text()
    if shots: pg.screenshot(path=str(shots / 'family.png'))
    click('#panel [data-c="askname"]'); pg.locator('#kidname').fill('Sami'); click('#modalbox [data-c="rename"]'); assert ev('LG.app.state.kids[0].name') == 'Sami'
    ev('LG.app.state.kids[0].hunger = 20; 0'); pg.wait_for_timeout(500); click('#panel [data-c="kid"][data-a^="feedKid"]'); assert ev('LG.app.state.chars.p1.act.type') == 'feedKid'
    ev('window.__pickFind = o => o.userData.kind === "kid"; 0'); pg.mouse.click(640, 400); pg.wait_for_timeout(300); assert 'Sami' in pg.locator('#popup').inner_text(); click('#popup .x'); ev('window.__pickFind = null; 0')
    click('#nav [data-a="menu"]'); click('[data-c="music"][data-a="off"]'); assert ev('!LG.app.audio.musicOn()'); click('[data-c="music"][data-a="on"]'); click('[data-c="gfx"][data-a="low"]'); assert ev('LG.app.gfx.choice()') == 'low'; click('[data-c="gfx"][data-a="auto"]'); click('#panel .x')
    ev('LG.app.speed = 3; 0'); pg.wait_for_timeout(1200); assert pg.locator('#fatal').is_hidden()
    ev('LG.app.speed = 1; LG.app.save()'); pg.reload(); pg.wait_for_timeout(800); assert ev('LG.app.state.kids[0].name') == 'Sami' and ev('LG.app.state.build.length') > 20
    # soil and plant disease
    def popup(text): pg.locator('#popup [data-c="do"]', has_text=text).first.click(); pg.wait_for_timeout(200)
    def open_on(js): ev(f'window.__pickPoint = null; window.__pickFind = o => {js}; 0'); pg.mouse.click(640, 400); pg.wait_for_timeout(300); ev('window.__pickFind = null; 0')
    def run(minutes=200): ev(f'(() => {{ const s = LG.app.state; for (let i = 0; i < {minutes} && s.chars.p1.act; i++) {{ LG.actions.update(s, "p1", 0.5); LG.actions.update(s, "p2", 0.5); LG.homestead.sync(s); LG.estate.settle(s); s.time += 0.5; }} }})()'); pg.wait_for_timeout(450)
    ev('LG.app.speed = 0; (() => { const s = LG.app.state; s.coins = 3000; s.kids = []; for (const w of ["p1","p2"]) Object.assign(s.chars[w], {act: null, energy: 90, hunger: 90, thirst: 90, temper: 0}); s.chars.p2.x = -6; s.chars.p2.z = -2.5; s.supplies.remedy = 0; Object.assign(s.plots[0], {crop: "tomato", growth: 100, water: 70, health: 80, sick: "blight", dead: false}); Object.assign(s.plots[1], LG.state.emptyPlot()); })()')
    click('#nav [data-a="shop"]'); click('[data-c="shoptab"][data-a="seed"]'); click('[data-c="shopbuy"][data-a="supplies:remedy:1"]'); click('[data-c="shopbuy"][data-a="supplies:compost:1"]'); click('#panel .x')
    open_on('o.userData.kind === "plot" && o.userData.i === 0'); assert 'Sick with blight' in pg.locator('#popup').inner_text()
    if shots: pg.screenshot(path=str(shots / 'sick.png'))
    popup('Treat'); run(); assert ev('LG.app.state.plots[0].sick') == ''
    open_on('o.userData.kind === "plot" && o.userData.i === 1'); popup('Prepare soil'); assert 'Prepare the soil' in pg.locator('#popup').inner_text()
    popup('compost'); run(); assert ev('LG.app.state.plots[1].compost') == 3
    # bridge to the north meadow
    ev('Object.assign(LG.app.state.materials, {wood: 150, stone: 80, brick: 30, glass: 30, sand: 0, iron: 0}); 0')
    open_on('o.userData.kind === "bridge" && o.userData.i === 1'); popup('Build the bridge'); run(600); assert ev('LG.app.state.bridges[1]')
    open_on('o.userData.kind === "bridge" && o.userData.i === 1'); popup('Cross over'); run(600); assert ev('LG.app.state.chars.p1.z < LG.data.river.z0'), ev('LG.app.state.chars.p1.z')
    click('#nav [data-a="world"]'); assert 'North meadow' in pg.locator('#panel').inner_text(); click('#panel [data-c="collect"][data-a="ore"]'); run(600); assert ev('LG.app.state.materials.iron') >= 3
    # separate storage building
    cap = ev('LG.economy.cap(LG.app.state, "materials")'); ev('LG.homestead.command(LG.app.state, "p1", {op: "place", p: "shed", i: 21, j: 5, lv: 0, side: 0}); 0'); pg.wait_for_timeout(300)
    assert ev('LG.economy.cap(LG.app.state, "materials")') == cap + 250
    shed = ev('LG.app.state.build.find(b => b.p === "shed").id'); open_on(f'o.userData.kind === "built" && o.userData.id === {shed}'); popup('Open storage'); assert 'Materials' in pg.locator('#panel').inner_text(); click('#panel .x')
    # climbing to an upper floor and back
    ev('Object.assign(LG.app.state.materials, {wood: 200, stone: 60, brick: 20, glass: 30}); Object.assign(LG.app.state.chars.p1, {x: -6, z: -2.5, y: 0, act: null}); 0')
    assert ev('LG.homestead.command(LG.app.state, "p1", {op: "blueprint", name: "tall", i: 15, j: 1}).ok'); pg.wait_for_timeout(400)
    stairs = ev('LG.app.state.build.filter(b => b.p === "stairs").pop().id'); open_on(f'o.userData.kind === "built" && o.userData.id === {stairs}'); popup('Go upstairs'); run(900)
    assert ev('LG.app.state.chars.p1.y') == 1.5
    if shots: pg.screenshot(path=str(shots / 'upstairs.png'))
    before = ev('LG.app.state.chars.p1.x'); ev('LG.app.speed = 1; 0'); pg.keyboard.down('a'); pg.wait_for_timeout(400); pg.keyboard.up('a'); ev('LG.app.speed = 0; 0')
    assert ev('LG.app.state.chars.p1.x') < before and ev('LG.app.state.chars.p1.y') == 1.5
    ev('window.__pickPoint = {x: 9, z: 23}; 0'); pg.mouse.click(640, 400); pg.wait_for_timeout(200); assert ev('LG.app.state.chars.p1.act.type === "walk" && LG.app.state.chars.p1.act.path.every(q => q.y === 1.5)'); run()
    pg.wait_for_timeout(400); click('#quick [data-c="downstairs"]'); run(900); assert ev('LG.app.state.chars.p1.y') == 0
    # redecorating the first house
    open_on('o.userData.kind === "furn" && o.userData.id === "sofa"'); popup('Redecorate')
    click('#panel [data-c="paint"][data-a="wall::3"]'); click('#panel [data-c="paint"][data-a="floor:0:4"]'); click('#panel [data-c="paint"][data-a="furn:sofa:2"]')
    assert ev('JSON.stringify([LG.app.state.house.wall, LG.app.state.house.floors[0], LG.app.state.house.tint.sofa])') == '[3,4,2]'
    ev('LG.app.state.furniture.plant = 1; 0'); pg.wait_for_timeout(500); click('#panel [data-c="fplace"][data-a="plant"]'); assert ev('LG.app.command("home", { op: "fput", p: "plant", x: -6, z: -11, lv: 0, r: 0 }).ok'); assert ev('LG.app.state.items.length') == 1
    if shots: pg.screenshot(path=str(shots / 'decor.png'))
    if pg.locator('#panel .x').first.is_visible(): click('#panel .x')
    # animals grow up, and voices can be switched
    ev('LG.economy.buy(LG.app.state, "pet", "dog"); 0'); click('#nav [data-a="pets"]'); assert 'Puppy' in pg.locator('#panel').inner_text() and 'Growing' in pg.locator('#panel').inner_text()
    ev('LG.app.state.pets.forEach(p => p.age = LG.data.petGrow.adult); 0'); pg.wait_for_timeout(500); assert 'Growing' not in pg.locator('#panel').inner_text(); click('#panel .x')
    click('#nav [data-a="menu"]'); click('[data-c="voice"][data-a="off"]'); assert ev('!LG.app.voice.enabled() && localStorage.getItem("lg-voice") === "0"'); click('[data-c="voice"][data-a="on"]'); click('#panel .x')
    ev('for (const t of ["Noor: “Aww, I needed that hug 🤗”", "Player 1: “Hi”", "Narration only"]) LG.app.voice.line(t, LG.app.state); ["cat","dog","duck","chicken","bunny"].forEach(k => LG.app.audio.animal(k, 0.5)); LG.app.audio.cry(); LG.app.voice.watch(LG.app.state, m => m); 0')
    ev('LG.app.speed = 3; 0'); pg.wait_for_timeout(900); assert pg.locator('#fatal').is_hidden()
    ev('LG.app.speed = 1; LG.app.save()'); pg.reload(); pg.wait_for_timeout(800); assert ev('LG.app.state.bridges[1] && LG.app.state.house.wall === 3 && LG.app.state.items.length === 1 && LG.app.state.items[0].p === "plant"')
    # every mood label at once must stay inside its box
    ev('LG.app.speed = 0; for (const w of ["p1","p2"]) Object.assign(LG.app.state.chars[w], {depressed: true, hunger: 5, energy: 5, thirst: 5, health: 20, temper: 90}); 0')
    for w, h in [(1280, 800), (320, 568), (740, 360)]:
        pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(600)
        spill = ev("[...document.querySelectorAll('.card')].flatMap(c => { const r = c.getBoundingClientRect(); return [...c.querySelectorAll('mark')].filter(m => { const q = m.getBoundingClientRect(); return q.right > r.right + .5 || q.bottom > r.bottom + .5 }).map(m => m.textContent) })")
        assert ev("document.querySelectorAll('.card mark').length") >= 12 and not spill, (w, h, spill)
        assert ev("document.getElementById('hud').getBoundingClientRect().top >= document.querySelector('header').getBoundingClientRect().bottom - 1") or w <= 640, (w, h)
    pg.set_viewport_size({'width': 1280, 'height': 800}); ev('for (const w of ["p1","p2"]) Object.assign(LG.app.state.chars[w], {depressed: false, hunger: 80, energy: 80, thirst: 80, health: 100, temper: 0}); LG.app.speed = 1; 0')
    # death and restart
    ev('LG.app.speed = 3; const s = LG.app.state; s.difficulty = "survival"; s.chars.p1.health = 0.01; s.chars.p1.thirst = 0; s.chars.p1.act = null'); pg.wait_for_timeout(900)
    assert 'died' in pg.locator('#modalbox').inner_text(); click('#modalbox [data-c="restart"]'); begin(pg, 'p1'); assert ev('LG.app.state.chars.p1.alive') and ev('!!localStorage.getItem(LG.state.MANUAL)')
    # reset with confirmation
    click('#nav [data-a="menu"]'); click('[data-c="askreset"]'); click('[data-c="reset"]'); begin(pg, 'p1'); assert ev('!localStorage.getItem(LG.state.MANUAL)')
    # long run in the live page
    ev('for (let i = 0; i < 40; i++) { LG.sim.advance(LG.app.state, 100); LG.app.world.update(LG.app.state, i, 0.1); LG.app.state.chars.p1.hunger = LG.app.state.chars.p1.thirst = 90; }'); pg.wait_for_timeout(500)
    if shots: pg.screenshot(path=str(shots / 'desktop.png'))
    click('#nav [data-a="people"]');  shots and pg.screenshot(path=str(shots / 'desktop-people.png'))
    m = new_page(375, 740, has_touch=True, is_mobile=True, device_scale_factor=1); m.goto((root / 'index.html').as_uri()); m.wait_for_timeout(900)
    if shots: m.screenshot(path=str(shots / 'phone-creator.png'))
    assert m.evaluate("(() => { const b = document.getElementById('modalbox'); return b.scrollWidth <= b.clientWidth + 1 })()"), 'creator spills sideways on a phone'
    m.locator('#modalbox [data-a="play|p2"]').tap(); m.locator('#modalbox [data-c="crstart"]').tap(); m.wait_for_timeout(500)
    if shots: m.screenshot(path=str(shots / 'phone.png'))
    m.locator('#nav [data-a="build"]').tap(); m.wait_for_timeout(300); m.locator('#panel [data-c="pick"][data-a="floor"]').first.tap(); m.wait_for_timeout(400)
    if shots: m.screenshot(path=str(shots / 'phone-build.png'))
    m.locator('#buildbar [data-c="endbuild"]').tap(); m.wait_for_timeout(200)
    for tab in ['bag', 'shop', 'family', 'world', 'menu']:
        m.locator(f'#nav [data-a="{tab}"]').tap(); m.wait_for_timeout(300)
        if shots: m.screenshot(path=str(shots / f'phone-{tab}.png'))
        m.locator('#panel .x').tap(); m.wait_for_timeout(200)
    assert m.evaluate('document.documentElement.scrollWidth') <= 375
    b.close()
    assert not errors, errors
    print('BROWSER TESTS PASSED')
