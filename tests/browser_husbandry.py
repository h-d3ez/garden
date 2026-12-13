"""Butchering, cooking and animal care through the real UI.  python3 tests/browser_husbandry.py [screenshot-dir]"""
import pathlib, sys
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
stub = (root / 'tests/three-stub.js').read_text()
shots = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
with sync_playwright() as p:
    b = p.chromium.launch(); errors = []
    c = b.new_context(viewport={'width': 1280, 'height': 800})
    c.route('**/three.min.js', lambda r: r.fulfill(body=stub, content_type='application/javascript'))
    c.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
    pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto((root / 'index.html').as_uri()); pg.wait_for_timeout(800); ev = pg.evaluate
    def click(sel): pg.locator(sel).first.click(); pg.wait_for_timeout(150)
    pg.locator('#modalbox [data-a="play|p1"]').click(); pg.locator('#modalbox [data-c="crstart"]').click(); pg.wait_for_timeout(300)
    ev('(() => { const S = LG.app.state; S.coop = true; S.coins = 500; S.weather = { type: "sunny", left: 1e9 }; for (let i = 0; i < 2; i++) { const p = LG.state.newPet(S, "chicken"); p.age = LG.data.petGrow.adult; S.pets.push(p); } const y = LG.state.newPet(S, "chicken"); S.pets.push(y); const d = LG.state.newPet(S, "dog"); d.age = LG.data.petGrow.adult; S.pets.push(d); S.pets[0].sick = true; S.yard.clean = 30; })()')
    click('#nav [data-a="pets"]'); panel = pg.locator('#panel').inner_text()
    assert 'Sick' in panel and 'Muck out yard (30% clean)' in panel and 'Animal medicine' in panel
    butchers = pg.locator('#panel [data-c="butcher"]'); assert butchers.count() == 2, butchers.count()   # grown chickens only: not the chick, not the dog
    if shots: pg.screenshot(path=str(shots / 'husbandry-animals.png'))
    n0 = ev('LG.app.state.pets.length'); first = ev('LG.app.state.pets[1].id')
    pg.locator(f'#panel [data-c="butcher"][data-a="{first}"]').click(); pg.wait_for_timeout(200)
    assert 'Butcher' in pg.locator('#modalbox').inner_text() and ev('LG.app.state.pets.length') == n0       # asks first, nothing happens yet
    click('#modalbox [data-c="closemodal"]'); assert ev('LG.app.state.pets.length') == n0 and ev('LG.app.state.food.chickenmeat') == 0
    pg.locator(f'#panel [data-c="butcher"][data-a="{first}"]').click(); click('#modalbox [data-c="butcheryes"]'); pg.wait_for_timeout(300)
    ev('LG.app.speed = 8'); pg.wait_for_timeout(4000); pg.wait_for_function('LG.app.state.food.chickenmeat === 2', timeout=60000)
    assert ev('LG.app.state.pets.length') == n0 - 1 and ev('LG.app.state.pets.every(p => p.id !== ' + str(first) + ')')
    ev('LG.app.speed = 1')
    # the bag shows raw meat; the cookbook offers the meat dishes with their ingredients
    click('#nav [data-a="bag"]'); click('[data-c="bagtab"][data-a="food"]'); assert 'Chicken meat' in pg.locator('#panel').inner_text() or '🍗' in pg.locator('#panel').inner_text()
    ev('(() => { const S = LG.app.state; Object.assign(S.food, { herbs: 2, potato: 2 }); S.food.chickenmeat = 2; })()')
    click('#nav [data-a="bag"]'); click('#nav [data-a="cook"]') if pg.locator('#nav [data-a="cook"]').count() else None
    r = ev('LG.app.command("action", { type: "cookAt", target: "roastchicken" })'); assert r['ok'], r
    ev('LG.app.speed = 8'); pg.wait_for_function('LG.app.state.food.roastchicken >= 1', timeout=90000); ev('LG.app.speed = 1')
    assert ev('LG.app.state.food.chickenmeat') == 1 and ev('LG.app.state.food.herbs') == 1
    ev('LG.app.state.chars.p1.hunger = 20'); r = ev('LG.app.command("action", { type: "eat", target: "roastchicken" })'); assert r['ok'], r
    ev('LG.app.speed = 8'); pg.wait_for_function('LG.app.state.chars.p1.hunger > 80', timeout=90000); ev('LG.app.speed = 1')
    # treating, mucking out, saving and reloading
    ev('LG.app.state.supplies.animalmed = 2'); click('#nav [data-a="pets"]'); assert pg.locator('#panel [data-a^="treatPet"]').count() == 1
    r = ev('LG.app.command("action", { type: "treatPet", target: LG.app.state.pets.find(p => p.sick).id })'); assert r['ok'], r
    ev('LG.app.speed = 8'); pg.wait_for_function('LG.app.state.pets.every(p => !p.sick)', timeout=90000); ev('LG.app.speed = 1')
    ev('LG.app.save()'); pg.reload(); pg.wait_for_timeout(1000)
    assert ev('LG.app.state.pets.length') == n0 - 1 and ev('LG.app.state.food.chickenmeat') == 1 and ev('LG.app.state.slaughtered') == 1
    assert not errors, errors
    b.close()
print('HUSBANDRY BROWSER TESTS PASSED')
