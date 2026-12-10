"""Four real browsers in one room through server/dev.js.  python3 tests/browser_mp4.py [screenshot-dir]"""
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

    def room(pg):
        if not pg.locator('#mpplayers').is_visible(): click(pg, '#top [data-c="mp"]')
    host = page(context()); begin(host, 'p1')
    click(host, '#top [data-c="mp"]'); host.fill('#mpmaxin', '4'); click(host, '[data-c="mpcreate"][data-a="new"]')
    link = host.locator('#mplink').input_value(); code = link.split('room=')[1]
    assert 'Players allowed' in host.locator('#modalbox').inner_text()
    click(host, '#modalbox [data-c="closemodal"]')
    guests = []
    for i in range(3):
        g = page(context()); begin(g, 'p2'); g.goto(link); wait(g, 'window.LG && LG.app'); g.wait_for_timeout(300); click(g, '[data-c="mpjoin"]')
        wait(g, 'LG.app.state.coop === true && LG.app.mp.label().startsWith("\U0001F7E2")'); guests.append(g)
    chars = [g.evaluate('LG.app.state.player') for g in guests]; assert chars == ['p2', 'p3', 'p4'], chars
    wait(host, 'LG.members(LG.app.state).length === 4')
    for g in guests + [host]: wait(g, 'LG.app.mp.roster().length === 4')
    assert host.evaluate('LG.app.mp.roster().map(r => r.name).length') == 4
    # everybody sees everybody and each plays their own character
    guests[1].evaluate('LG.app.command("action", {type: "plant", target: 7, extra: "carrot"})')
    wait(host, 'LG.app.state.chars.p3.act && LG.app.state.chars.p3.act.target === 7'); assert host.evaluate('LG.app.state.chars.p1.act === null && LG.app.state.chars.p4.act === null')
    wait(guests[0], 'LG.app.state.chars.p3.act !== null || LG.app.state.plots[7].crop === "carrot"')
    wait(guests[2], 'LG.app.state.plots[7].crop === "carrot"', 40000)
    assert guests[2].evaluate('Object.keys(LG.app.world.people).sort().join()') == 'p1,p2,p3,p4'
    if shots: host.screenshot(path=str(shots / 'mp4-host.png')); guests[1].screenshot(path=str(shots / 'mp4-guest3.png'))
    # a fifth player is refused
    extra = page(context()); begin(extra, 'p2'); extra.goto(link); wait(extra, 'window.LG && LG.app'); click(extra, '[data-c="mpjoin"]'); wait(extra, 'LG.app.mp.label().startsWith("\U0001F534")'); assert 'full' in extra.locator('#mpstatus').inner_text()
    # the host raises the limit and the fifth gets in
    room(host); click(host, '[data-c="mpmax"][data-a="1"]'); assert host.evaluate('LG.app.state.maxPlayers') == 5
    wait(extra, 'LG.app.state.coop === true && LG.app.state.player === "p5"', 20000)
    # a guest reloads and gets the same character back, with no duplicates
    guests[1].reload(); wait(guests[1], 'window.LG && LG.app && LG.app.state.player === "p3" && LG.app.state.coop === true', 20000)
    assert host.evaluate('LG.members(LG.app.state).join()') == 'p1,p2,p3,p4,p5'
    # the host removes a player
    room(host); click(host, '[data-c="mpkick"][data-a="p5"]'); wait(extra, 'LG.app.mp.label().startsWith("\U0001F534")', 20000)
    assert host.evaluate('LG.app.state.chars.p5 === undefined')
    # a guest leaves: the seat is kept and the character put away
    if guests[2].locator('#modalbox [data-c="closemodal"]').first.is_visible(): click(guests[2], '#modalbox [data-c="closemodal"]')
    click(guests[2], '#top [data-c="mp"]'); click(guests[2], '[data-c="mpleave"]'); wait(host, 'LG.app.state.chars.p4 && LG.app.state.chars.p4.away === true', 20000)
    b.close()
finally:
    server.terminate()
assert not errors, errors
print('FOUR PLAYER BROWSER TESTS PASSED')
