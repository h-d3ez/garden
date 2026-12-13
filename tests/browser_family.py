"""Pregnancy, birth, carrying and growing up through the real UI.  python3 tests/browser_family.py [screenshot-dir]"""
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
    ev('(() => { const S = LG.app.state; S.coop = true; S.coins = 5000; S.weather = { type: "sunny", left: 1e9 }; const r = S.rel; r.love = r.affection = r.trust = r.harmony = 95; S.furniture.crib = 1; LG.homestead.sync(S); })()')
    # choosing who carries, through the Family tab
    click('#nav [data-a="family"]'); t = pg.locator('#panel').inner_text()
    assert 'Who will carry the baby?' in t and pg.locator('#panel [data-c="fam"]').count() == 2, t
    if shots: pg.screenshot(path=str(shots / 'family-plan.png'))
    pg.locator('#panel [data-c="fam"]').nth(1).click(); pg.wait_for_timeout(300)
    ev('LG.app.speed = 8'); pg.wait_for_function('LG.app.state.preg > 0', timeout=90000); ev('LG.app.speed = 1')
    assert ev('LG.app.state.carrier') == 'p2' and ev('LG.app.state.preg') > 30000
    # the panel shows progress, stage, craving line and support buttons
    click('#nav [data-a="family"]'); t = pg.locator('#panel').inner_text()
    assert 'is expecting' in t and 'First trimester' in t and 'Month 1 of 9' in t and 'Back rub' in t and 'Talk to the baby' in t and 'Bring a snack' in t, t
    if shots: pg.screenshot(path=str(shots / 'family-pregnant.png'))
    # support through the real button; the carrier's own side is refused by the game
    ev('LG.app.state.pn.care = 10'); ev('LG.app.state.chars.p2.act = null')
    r = ev('LG.app.command("action", { type: "rubBack" })'); assert r['ok'] or 'busy' in r.get('msg', ''), r
    # months and the third trimester, shown in the panel
    ev('(() => { const S = LG.app.state; S.preg = 2 * 3360; S.chars.p1.act = null; })()'); pg.wait_for_timeout(300)
    click('#nav [data-a="family"]'); t = pg.locator('#panel').inner_text(); assert 'Third trimester' in t and 'Heavy work is off the list' in t, t
    # labour and birth
    ev('LG.app.state.preg = 1'); ev('LG.app.speed = 8'); pg.wait_for_function('LG.app.state.kids.length === 1', timeout=240000); ev('LG.app.speed = 1')
    assert ev('LG.app.state.carrier') is None and ev('LG.app.state.preg') == 0 and ev('LG.app.state.labor') == 0
    click('#nav [data-a="family"]'); t = pg.locator('#panel').inner_text()
    assert 'baby' in t and 'Growing up to toddler' in t and 'Recovering' in t and 'Carry' in t, t
    if shots: pg.screenshot(path=str(shots / 'family-newborn.png'))
    # carry the baby through the UI button and put it down again
    ev('(() => { const q = LG.app.state.kids[0]; q.mode = "idle"; q.timer = 9999; q.hunger = q.energy = q.happiness = 90; LG.app.state.chars.p1.act = null; LG.app.state.time = 11 * 60 + 1440 * 5; })()')
    pg.locator('#panel [data-c="kid"][data-a^="carryKid"]').first.click(); pg.wait_for_timeout(300)
    ev('LG.app.speed = 8'); pg.wait_for_function('LG.app.state.kids[0].carry === "p1"', timeout=60000); ev('LG.app.speed = 1')
    click('#nav [data-a="family"]'); t = pg.locator('#panel').inner_text(); assert 'arms' in t and 'Put down' in t, t
    r = ev('LG.app.command("action", { type: "gather", target: 0 })'); assert not r['ok'] and 'down first' in r['msg'], r
    pg.locator('#panel [data-c="kid"][data-a^="putDownKid"]').first.click(); pg.wait_for_timeout(300)
    ev('LG.app.speed = 8'); pg.wait_for_function('LG.app.state.kids[0].carry === ""', timeout=60000); ev('LG.app.speed = 1')
    # growing up to an adult
    ev('(() => { const q = LG.app.state.kids[0]; q.age = 28 * 1440 - 5; q.mode = "idle"; })()'); ev('LG.app.speed = 8'); pg.wait_for_function('LG.homestead.stage(LG.app.state.kids[0]) === "adult"', timeout=60000); ev('LG.app.speed = 1')
    click('#nav [data-a="family"]'); t = pg.locator('#panel').inner_text(); assert 'adult' in t and 'is grown up' in t, t
    if shots: pg.screenshot(path=str(shots / 'family-adult.png'))
    # a save in the middle of a pregnancy comes back the same
    ev('(() => { const S = LG.app.state; S.kids = []; S.carrier = "p1"; S.preg = 5 * 3360; S.pregLen = 9 * 3360; S.pn.care = 66; S.pn.month = 5; LG.app.save(); })()'); pg.reload(); pg.wait_for_timeout(1000)
    assert ev('LG.app.state.preg') > 0 and ev('LG.app.state.carrier') == 'p1' and ev('LG.app.state.pn.care') > 60
    assert not errors, errors
    b.close()
print('FAMILY BROWSER TESTS PASSED')
