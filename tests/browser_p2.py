"""Phase 2 UI test: cookbook, machines, fish, festival, companions.  python3 tests/browser_p2.py [shotdir]"""
import pathlib, sys
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
stub = (root / 'tests/three-stub.js').read_text()
shots = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
with sync_playwright() as p:
    b = p.chromium.launch(); errors = []
    c = b.new_context(viewport={'width': 390, 'height': 800})
    c.route('**/three.min.js', lambda r: r.fulfill(body=stub, content_type='application/javascript'))
    c.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
    pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto((root / 'index.html').as_uri()); pg.wait_for_timeout(800); ev = pg.evaluate
    pg.locator('#modalbox [data-a="play|p1"]').click(); pg.locator('#modalbox [data-c="crstart"]').click(); pg.wait_for_timeout(300)
    ev('(() => { const S = LG.app.state; S.weather = { type: "cloudy", left: 1e9 }; Object.assign(S.food, { egg: 4, herbs: 2, fish: 3, corn: 2, milk: 2, honey: 2, rose: 1 }); S.coins = 900; S.furniture.hive = 1; S.furniture.pond = 1; S.furniture.cheesepress = 1; S.furniture.petbowl = 1; S.revision++; })()')
    def click(sel): pg.locator(sel).first.click(); pg.wait_for_timeout(150)
    def panel(): return pg.locator('#panel').inner_text()
    # cookbook
    click('#nav [data-a="cook"]'); t = panel(); assert 'Herb Omelette' in t and 'Campfire Roast Fish' in t and 'Mango Lassi' in t, t[:300]
    assert pg.locator('#panel [data-c="cookdo"]').count() >= 40
    if shots: pg.screenshot(path=str(shots / 'p2-cookbook.png'))
    click('#panel [data-a="cookAt:omelette"]'); pg.wait_for_timeout(300)
    assert ev('LG.app.state.chars.p1.act && LG.app.state.chars.p1.act.type') == 'cookAt'
    ev('(() => { const S = LG.app.state; for (let i = 0; i < 400 && S.chars.p1.act; i++) { LG.actions.update(S, "p1", 0.5); S.time += 0.5; } })()')
    assert ev('LG.app.state.food.omelette') == 1
    # eating gives a buff
    ev('(() => { const S = LG.app.state; S.chars.p1.hunger = 20; })()'); ev('LG.app.command("action", { type: "eat", target: "omelette" })')
    ev('(() => { const S = LG.app.state; for (let i = 0; i < 400 && S.chars.p1.act; i++) { LG.actions.update(S, "p1", 0.5); S.time += 0.5; } })()')
    assert ev('LG.app.state.chars.p1.buffs.energized') > 100, ev('JSON.stringify(LG.app.state.chars.p1.buffs)')
    # fish tab, fest tab
    click('#nav [data-a="cook"]'); click('#panel [data-a="fish"]'); t = panel(); assert 'Fish book' in t and "Today's fish trader" in t
    if shots: pg.screenshot(path=str(shots / 'p2-fish.png'))
    click('#panel [data-a="fair"]'); assert 'next festival' in panel()
    ev('(() => { const S = LG.app.state; S.time = (LG.data.DAYS_PER_SEASON - 1) * 1440 + 600; })()'); pg.wait_for_timeout(500)
    click('#panel [data-a="book"]'); click('#panel [data-a="fair"]'); assert 'is on today' in panel(), panel()[:200]
    click('#panel [data-a="festival:rose"]'); assert 'placed' in panel() or ev('LG.app.state.fest.place') >= 1
    # machines placed through the same command the build mode uses
    ev('(() => { const r = LG.app.command("home", { op: "place", p: "hive", i: 12, j: 3, lv: 0, side: 0 }); if (!r.ok) throw new Error(r.msg); })()'); pg.wait_for_timeout(300)
    ev('(() => { const r = LG.app.command("home", { op: "place", p: "pond", i: 15, j: 3, lv: 0, side: 0 }); if (!r.ok) throw new Error(r.msg); })()')
    ev('LG.kitchen.command(LG.app.state, "p1", { op: "stock", id: LG.app.state.build.find(b => b.p === "pond").id, k: "fish" })')
    pg.wait_for_timeout(400); click('#panel [data-a="book"]'); click('#panel [data-a="fish"]'); assert 'Garden pond' in panel() or 'Garden pond' in pg.locator('#panel').inner_html()
    assert not errors, errors
print('PHASE 2 BROWSER TESTS PASSED')
