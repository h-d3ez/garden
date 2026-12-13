"""Six real browsers in one room through server/dev.js.  python3 tests/browser_mp6.py [screenshot-dir]"""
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
    host = page(context()); begin(host, 'p1')
    click(host, '#top [data-c="mp"]'); host.fill('#mpmaxin', '6'); click(host, '[data-c="mpcreate"][data-a="new"]')
    link = host.locator('#mplink').input_value(); click(host, '#modalbox [data-c="closemodal"]')
    guests = []
    for i in range(5):
        g = page(context()); begin(g, 'p2'); g.goto(link); wait(g, 'window.LG && LG.app'); g.wait_for_timeout(300); click(g, '[data-c="mpjoin"]')
        wait(g, 'LG.app.state.coop === true && LG.app.mp.label().startsWith("\U0001F7E2")', 25000); guests.append(g)
    chars = [g.evaluate('LG.app.state.player') for g in guests]; assert chars == ['p2', 'p3', 'p4', 'p5', 'p6'], chars
    for g in guests + [host]: wait(g, 'LG.members(LG.app.state).length === 6 && LG.app.mp.roster().length === 6', 25000)
    # every player plants on a different plot at the same time; nobody else moves
    host.evaluate('LG.app.state.seeds.carrot = 9')
    for i, g in enumerate(guests): g.evaluate(f'LG.app.command("action", {{type: "plant", target: {i + 1}, extra: "carrot"}})')
    for i, g in enumerate(guests): wait(host, f'LG.app.state.chars.p{i + 2}.act !== null || LG.app.state.plots[{i + 1}].crop === "carrot"', 30000)
    assert host.evaluate('LG.app.state.chars.p1.act === null')
    for g in guests + [host]: wait(g, '[1,2,3,4,5].every(i => LG.app.state.plots[i].crop === "carrot")', 90000)
    for g in guests + [host]: assert g.evaluate('Object.keys(LG.app.world.people).sort().join()') == 'p1,p2,p3,p4,p5,p6'
    # timing: frame time with six people on screen
    ms = host.evaluate('new Promise(r => { let n = 0, t0 = performance.now(); const f = () => { if (++n === 60) r((performance.now() - t0) / 60); else requestAnimationFrame(f); }; requestAnimationFrame(f); })'); print('host frame time with six players: %.1f ms' % ms)
    if shots: host.screenshot(path=str(shots / 'mp6-host.png'))
    # a seventh browser cannot get in and is told so
    extra = page(context()); begin(extra, 'p2'); extra.goto(link); wait(extra, 'window.LG && LG.app'); click(extra, '[data-c="mpjoin"]'); wait(extra, 'LG.app.mp.label().startsWith("\U0001F534")', 25000)
    assert 'full' in extra.locator('#mpstatus').inner_text(); assert host.evaluate('LG.members(LG.app.state).length') == 6
    # one reloads, comes back as the same character; no duplicates
    guests[3].reload(); wait(guests[3], 'window.LG && LG.app && LG.app.state.player === "p5" && LG.app.state.coop === true', 25000)
    assert host.evaluate('LG.members(LG.app.state).join()') == 'p1,p2,p3,p4,p5,p6'
    b.close()
finally:
    server.terminate()
assert not errors, errors
print('SIX PLAYER BROWSER TESTS PASSED')
