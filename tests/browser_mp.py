"""Two real browsers playing together through server/dev.js, with a stand-in 3D library.
   node build.js && python3 tests/browser_mp.py [screenshot-dir]"""
import pathlib, subprocess, sys, time, socket
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
stub = (root / 'tests/three-stub.js').read_text()
shots = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
import os
server = subprocess.Popen(['node', str(root / 'server/dev.js')], env={**os.environ, 'PORT': str(port)}, stdout=subprocess.PIPE)
server.stdout.readline()
base = f'http://127.0.0.1:{port}/'
errors = []
try:
  with sync_playwright() as p:
    b = p.chromium.launch(args=['--disable-background-timer-throttling'])
    def context(w=1200, h=760, **kw):
        c = b.new_context(viewport={'width': w, 'height': h}, **kw)
        c.route('**/three.min.js', lambda r: r.fulfill(body=stub, content_type='application/javascript'))
        c.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
        return c
    def page(c, url=base):
        pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(url); pg.wait_for_function('window.LG && LG.app'); pg.wait_for_timeout(400); return pg
    def click(pg, sel): pg.locator(sel).first.click(); pg.wait_for_timeout(200)
    def begin(pg, who):
        pg.locator(f'#modalbox [data-a="play|{who}"]').click(); pg.locator('#modalbox [data-c="crstart"]').click(); pg.wait_for_timeout(200)
    def wait(pg, js, t=15000): pg.wait_for_function(js, timeout=t)

    hc, gc = context(), context()
    host = page(hc); begin(host, 'p1'); host.evaluate('LG.app.state.coins = 321; LG.app.save()')
    guest = page(gc); begin(guest, 'p2'); guest.evaluate('LG.app.state.coins = 55; LG.app.save()')
    solo = lambda pg: pg.evaluate('JSON.parse(localStorage.getItem("our-garden-v3"))')
    # create and join through the invite link
    click(host, '#top [data-c="mp"]'); click(host, '[data-c="mpcreate"][data-a="copy"]')
    link = host.locator('#mplink').input_value(); code = link.split('room=')[1]; assert len(code) == 6
    if shots: host.screenshot(path=str(shots / 'mp-room.png'))
    click(host, '#modalbox [data-c="closemodal"]')
    guest.goto(link); wait(guest, 'window.LG && LG.app'); guest.wait_for_timeout(400)
    assert code in guest.locator('#modalbox').inner_text(); click(guest, '[data-c="mpjoin"]')
    wait(guest, 'LG.app.state.coop === true && LG.app.state.player === "p2"'); wait(host, 'LG.app.state.coop === true')
    host_solo, guest_solo = solo(host), solo(guest)
    assert host_solo['coins'] == 321 and guest_solo['coins'] == 55
    assert guest.evaluate('LG.app.state.coins') == 321 and host.evaluate('LG.app.state.player') == 'p1'
    assert guest.locator('#modal').is_hidden()
    # keyboard movement both ways
    for mover, watcher, who in [(guest, host, 'p2'), (host, guest, 'p1')]:
        a = watcher.evaluate(f'LG.app.state.chars.{who}.x'); mover.bring_to_front(); mover.keyboard.down('d'); mover.wait_for_timeout(700); mover.keyboard.up('d'); mover.wait_for_timeout(800)
        x = mover.evaluate(f'LG.app.state.chars.{who}.x'); y = watcher.evaluate(f'LG.app.state.chars.{who}.x')
        assert y > a + 0.5 and abs(x - y) < 0.4, (who, a, x, y)
    # guest plants, host sees it; host buys, guest sees it
    guest.evaluate('window.__pickFind = o => o.userData.kind === "plot" && o.userData.i === 1; 0'); guest.mouse.click(600, 330); guest.wait_for_timeout(400); click(guest, '#popup [data-c="do"]')
    wait(host, 'LG.app.state.plots[1].crop !== null', 40000); wait(guest, 'LG.app.state.plots[1].crop !== null')
    click(host, '#nav [data-a="shop"]'); click(host, '[data-c="shoptab"][data-a="pet"]'); click(host, '[data-c="buy"][data-a="pet:duck"]'); wait(guest, 'LG.app.state.pets.length === 1'); click(host, '#panel .x')
    click(guest, '#nav [data-a="shop"]'); click(guest, '[data-c="shoptab"][data-a="general"]'); n = host.evaluate('LG.app.state.food.bread'); click(guest, '[data-c="buy"][data-a="good:bread"]'); wait(host, f'LG.app.state.food.bread === {n + 1}'); click(guest, '#panel .x')
    # the newer things work for the second player too: stairs, soil, paint, bridges
    host.evaluate('(() => { const s = LG.app.state; s.coins = 2000; Object.assign(s.materials, {wood: 200, stone: 60, brick: 20, glass: 30}); Object.assign(s.chars.p2, {x: -6, z: -2.5, act: null, energy: 90, hunger: 90, thirst: 90}); LG.homestead.command(s, "p1", {op: "blueprint", name: "tall", i: 15, j: 1}); LG.economy.buy(s, "pet", "dog"); })()')
    wait(guest, 'LG.app.state.build.some(b => b.p === "stairs") && LG.app.state.pets.some(p => p.type === "dog")')
    guest.bring_to_front(); stairs = guest.evaluate('LG.app.state.build.find(b => b.p === "stairs").id')
    guest.evaluate(f'window.__pickPoint = null; window.__pickFind = o => o.userData.kind === "built" && o.userData.id === {stairs}; 0'); guest.mouse.click(600, 330); guest.wait_for_timeout(400); guest.locator('#popup [data-c="do"]', has_text='Go upstairs').click(); guest.evaluate('window.__pickFind = null; 0')
    host.evaluate('LG.app.speed = 3'); wait(host, 'LG.app.state.chars.p2.y === 1.5 && !LG.app.state.chars.p2.act', 60000); wait(guest, 'LG.app.state.chars.p2.y === 1.5'); host.evaluate('LG.app.speed = 1')
    x = guest.evaluate('LG.app.state.chars.p2.x'); guest.keyboard.down('a'); guest.wait_for_timeout(500); guest.keyboard.up('a'); guest.wait_for_timeout(800)
    gx = guest.evaluate('LG.app.state.chars.p2.x'); hx = host.evaluate('LG.app.state.chars.p2.x'); assert gx < x - 0.3 and abs(gx - hx) < 0.4 and host.evaluate('LG.app.state.chars.p2.y') == 1.5, (x, gx, hx)
    click(guest, '#quick [data-c="downstairs"]'); host.evaluate('LG.app.speed = 3'); wait(host, 'LG.app.state.chars.p2.y === 0 && !LG.app.state.chars.p2.act', 60000); host.evaluate('LG.app.speed = 1')
    click(guest, '#nav [data-a="build"]'); click(guest, '#panel [data-c="tab"][data-a="decor"]'); click(guest, '#panel [data-c="paint"][data-a="wall::1"]'); wait(host, 'LG.app.state.house.wall === 1'); wait(guest, 'LG.app.state.house.wall === 1'); click(guest, '#panel .x')
    guest.evaluate('LG.app.command("action", {type: "amend", target: 6, extra: "compost"})'); host.evaluate('LG.app.speed = 3'); wait(host, 'LG.app.state.plots[6].compost === 3', 60000); wait(guest, 'LG.app.state.plots[6].compost === 3')
    guest.evaluate('LG.app.command("action", {type: "bridge", target: 1})'); wait(host, 'LG.app.state.bridges[1]', 90000); wait(guest, 'LG.app.state.bridges[1]'); host.evaluate('LG.app.speed = 1')
    # each player edits only themselves; names reach the other screen
    click(guest, '#nav [data-a="menu"]'); click(guest, '#panel [data-c="credit"]'); assert guest.locator('#cr-garden').count() == 0; guest.locator('#cr-p2-name').fill('Mina'); click(guest, '[data-a="p2|hairStyle|curly"]'); click(guest, '#modalbox [data-c="crsave"]')
    wait(host, 'LG.app.state.chars.p2.name === "Mina" && LG.app.state.chars.p2.appearance.hairStyle === "curly"'); wait(guest, 'LG.app.state.chars.p2.name === "Mina"'); wait(host, 'document.getElementById("tagp2").textContent.startsWith("Mina")')
    click(guest, '#nav [data-a="people"]'); assert guest.locator('#panel [data-c="credit"]').count() == 1; click(guest, '#panel .x')
    # chat
    click(guest, '#quick [data-c="chat"]'); guest.keyboard.type('wasd <b>hi</b>'); guest.keyboard.press('Enter')
    wait(host, 'document.getElementById("tagp2").textContent.includes("wasd <b>hi</b>")'); assert host.locator('#tagp2 b').count() == 0
    click(host, '#quick [data-c="chat"]'); host.keyboard.type('hello'); host.keyboard.press('Enter'); wait(guest, 'document.getElementById("say").textContent.includes("hello")')
    # guest cannot control time or reset
    click(guest, '#top [data-c="speed"][data-a="0"]'); assert host.evaluate('LG.app.speed') == 1
    click(host, '#top [data-c="speed"][data-a="0"]'); wait(guest, 'LG.app.speed === 0'); click(host, '#top [data-c="speed"][data-a="1"]'); wait(guest, 'LG.app.speed === 1')
    if shots: host.screenshot(path=str(shots / 'mp-host.png')); guest.screenshot(path=str(shots / 'mp-guest.png'))
    # solo saves untouched while in the room
    host.evaluate('LG.app.save()'); guest.evaluate('LG.app.save()')
    assert solo(host) == host_solo and solo(guest) == guest_solo
    # guest reload resumes the room
    guest.reload(); wait(guest, 'window.LG && LG.app && LG.app.state.coop === true && LG.app.state.plots[1].crop !== null'); assert solo(guest) == guest_solo
    # host reload resumes hosting, guest reconnects
    host.evaluate('LG.app.state.coins = 888'); host.reload(); wait(host, 'window.LG && LG.app && LG.app.state.coop === true'); wait(guest, 'LG.app.state.coins >= 888 && LG.app.mp.label().startsWith("🟢")', 25000)
    assert solo(host) == host_solo
    # guest copies the garden into solo, then undoes it
    click(guest, '#top [data-c="mp"]'); click(guest, '[data-c="mpkeep"]'); click(guest, '[data-c="mpkeepyes"]'); assert solo(guest)['coins'] >= 888
    # guest leaves: AI takes over on the host, guest is back in solo
    click(guest, '[data-c="mpleave"]'); assert guest.evaluate('LG.app.state.coins') >= 888 and not guest.evaluate('LG.app.mp.active()')
    click(guest, '#top [data-c="mp"]'); click(guest, '[data-c="mpundo"]'); assert guest.evaluate('LG.app.state.coins') == guest_solo['coins']
    wait(host, 'LG.app.state.coop === false'); host.evaluate('LG.app.state.chars.p2.act = null; LG.app.state.chars.p2.thirst = 4'); wait(host, 'LG.app.state.chars.p2.act && LG.app.state.chars.p2.act.type === "drink"')
    # server goes away: no crash, status shows it
    # host leaves and gets the untouched solo garden back
    click(host, '#top [data-c="mp"]'); click(host, '[data-c="mpleave"]'); assert host.evaluate('LG.app.state.coins') == 321 and '?room' not in host.url
    # joining a room nobody hosts keeps working and can be left
    click(guest, '#top [data-c="mp"]'); guest.fill('#mpcode', 'zzzz22'); click(guest, '[data-c="mpjoin"]'); guest.wait_for_timeout(2500); assert 'Waiting for the host' in guest.locator('#mpstatus').inner_text()
    click(guest, '[data-c="mpleave"]')
    # two tabs of one browser, no server
    tc = context(); t1 = page(tc, base); begin(t1, 'p1')
    t1.evaluate('LG.app.state.coins = 42; LG.app.save()'); click(t1, '#top [data-c="mp"]'); click(t1, '[data-c="mptabs"]'); click(t1, '[data-c="mpcreate"][data-a="new"]'); l2 = t1.locator('#mplink').input_value(); assert 'via=tabs' in l2; click(t1, '#modalbox [data-c="closemodal"]')
    t2 = page(tc, l2); click(t2, '[data-c="mpjoin"]'); wait(t2, 'LG.app.state.coop === true')
    t = t2.evaluate('LG.app.state.time'); t2.wait_for_timeout(1500); assert t2.evaluate('LG.app.state.time') > t, 'hidden host stopped'
    # kill the server mid-session
    h2 = page(context()); begin(h2, 'p1'); click(h2, '#top [data-c="mp"]'); click(h2, '[data-c="mpcreate"][data-a="new"]')
    server.terminate(); wait(h2, 'LG.app.mp.label().startsWith("🟡")'); f = h2.evaluate('window.__frames'); h2.wait_for_timeout(800); assert h2.evaluate('window.__frames') > f
    m = page(context(375, 740, has_touch=True, is_mobile=True), 'file://' + str(root / 'dist/index.html') + '?room=ABC234')
    if shots: m.screenshot(path=str(shots / 'mp-phone.png'))
    assert m.evaluate('document.documentElement.scrollWidth') <= 375
    b.close()
finally:
    server.terminate()
assert not errors, errors
print('MULTIPLAYER BROWSER TESTS PASSED')
