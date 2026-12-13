"""Hired help UI test:  python3 tests/browser_staff.py [shotsdir]"""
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
    begin(pg, 'p1'); pg.wait_for_timeout(500)
    ev('LG.app.state.coins = 500')
    click('nav [data-a="staff"]'); assert 'Hire' in pg.locator('#panel').inner_text() and 'Cook' in pg.locator('#panel').inner_text()
    click('#panel [data-a="hire:farm"]'); assert ev('LG.app.state.staff.length') == 1, 'hired'
    assert 'Hours' in pg.locator('#panel').inner_text()
    click('#panel [data-a^="shift:"]'); assert ev('LG.app.state.staff[0].shift') == 2
    ev('LG.app.state.time = 5*1440 + 15*60; LG.app.state.staff[0].shift = 2; LG.app.state.plots[0].crop="carrot"; LG.app.state.plots[0].water = 3')
    pg.wait_for_function('LG.app.state.staff[0].mode !== "off"', timeout=20000)
    pg.wait_for_function('LG.app.state.plots[0].water > 40', timeout=60000)
    if shots: pg.screenshot(path=str(shots / 'staff.png'))
    click('#panel [data-a^="fire:"]'); assert ev('LG.app.state.staff.length') == 0
    assert not errors, errors
    print('staff ui ok'); b.close()
