"""Pictures of the scene through a software renderer:  python3 tests/preview.py outdir"""
import pathlib, sys
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
lib = (root / 'tests/preview-three.js').read_text()
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
SETUP = """(() => { const S = LG.app.state; LG.app.speed = 0; S.time = 1440 * 1 + 660; S.coins = 999; S.weather = {type:'sunny', left:1e9};
 S.unlocks = {orchard:true, flowers:true};
 ['apple','orange','mango','lemon','cherry','peach'].forEach((k,i) => S.orchard[i] = {kind:k, age: i < 5 ? 99999 : 900, water:80, fruit:99999});
 ['rose','tulip','lavender','daisy','lily','sunflower','rose','tulip'].forEach((k,i) => S.beds[i] = {crop:k, growth:99999, water:70, health:100, dead:false, fert:false});
 ['carrot','onion','herbs','corn','pumpkin','tomato'].forEach((k,i) => S.plots[i] = {crop:k, growth:99999, water:70, health:100, dead:false, fert:false});
 Object.assign(S.materials, {wood:200, stone:100, brick:50, glass:50}); S.chars.p1.x = -2; S.chars.p1.z = 16.8; S.chars.p2.x = 0; S.chars.p2.z = 16.8;
 LG.homestead.command(S,'p1',{op:'blueprint',name:'tall',i:5,j:1}); LG.homestead.command(S,'p1',{op:'blueprint',name:'small',i:11,j:2});
 ['bed','crib','chair','sofa','table','cabinet','bookshelf','lamp','plant','rug','toybox','bathtub'].forEach((k,n) => { S.furniture[k] = 1; LG.homestead.command(S,'p1',{op:'place',p:k,i:15 + (n % 6),j:1 + Math.floor(n/6)*2,lv:0,side:0}); });
 S.preg = 1; LG.sim.advance(S, 2); S.preg = 1; LG.sim.advance(S, 2);
 Object.assign(S.kids[0], {age: 12000, x: 2, z: 16.5, mode:'idle'}); Object.assign(S.kids[1], {age: 5000, x: 3.2, z: 16.5, mode:'idle'});
 Object.assign(S.chars.p1, {x:-2, z:16.8, act:null, rot:0}); Object.assign(S.chars.p2, {x:0, z:16.8, act:null, rot:0}); S.wear.p2.hat = 'crown'; S.wear.p1.top = 'parka'; S.wear.p1.hat = 'cap';
 S.furniture.bed = 0;
 S.bridges[1] = true; ['pantry','shed','barn'].forEach((k,n) => LG.homestead.command(S,'p1',{op:'place',p:k,i:15 + n*2,j:5,lv:0,side:0}));
 Object.assign(S.plots[6], {crop:'tomato', growth:400, water:70, sick:'blight'}); Object.assign(S.plots[7], {crop:'corn', growth:900, water:70, sick:'mildew'}); S.plots[8].compost = 3; S.plots[9].soil = 'clay'; S.plots[10].soil = 'sandy';
 S.house.wall = 3; S.house.floors = [4,0,1,2,0,3]; S.house.tint.sofa = 3; S.house.tint.table = 1; ['plant','lamp','rug','toybox','crib','chair','sofa','bookshelf'].forEach((k,n) => { S.furniture[k] = 1; LG.furnish.put(S,k,-11.2 + (n % 4) * 1.5, -8.6 + Math.floor(n / 4) * 2.2, 0, n % 4); });
 ['dog','dog','dog','chicken','chicken'].forEach(k => LG.economy.buy(S,'pet',k)); S.pets.forEach((q,n) => Object.assign(q, {age: [0, 3000, 99999, 0, 99999][n], x: -12 + n*1.3, z: 8.5, tx: -12 + n*1.3, tz: 8.5, rot: 0, mode:'idle'}));
 ['hive','cheesepress','jar','loom','pond','aquarium','petbowl','trophy_spring'].forEach((k,n) => { S.furniture[k] = 1; LG.homestead.command(S,'p1',{op:'place',p:k,i:15 + n,j:6,lv:0,side:0}); }); { const pd = S.build.find(b => b.p === 'pond'), aq = S.build.find(b => b.p === 'aquarium'); S.food.koi = 2; S.food.trout = 1; S.food.eel = 1; S.food.fish = 1; ['koi','trout','eel','fish'].forEach(k => LG.kitchen.command(S,'p1',{op:'stock',id:pd.id,k})); S.food.carp = 2; LG.kitchen.command(S,'p1',{op:'stock',id:aq.id,k:'carp'}); }
 LG.homestead.command(S,'p1',{op:'place',p:'bed',i:5,j:3,lv:1,side:0}); LG.homestead.command(S,'p1',{op:'blueprint',name:'greenhouse',i:1,j:4}); Object.keys(S.gplots).forEach((k,n) => Object.assign(S.gplots[k], {crop:['tomato','sunflower','herbs'][n%3], growth: n ? 99999 : 200, water:70}));
 LG.homestead.sync(S); window.__up = () => { Object.assign(S.chars.p1, {x: 9 - 12 - 5 + 2, z: 22, y: 0}); } })()"""
VIEWS = {'night': (6, -2, 11, 0, 0.7), 'greenhouse': (-19, 28, 9, 0, 0.8), 'artisan': (13, 30.5, 9, 0, 0.7), 'camp': (3.5, 10.4, 6, 0, 0.8), 'house': (-6, -8, 15, 0, 0.75), 'garden': (8, -3, 13, 0, 0.75), 'pets': (-10, 8, 15, 0, 0.8), 'orchard': (30, -11, 19, 0, 0.8), 'flowers': (29, 13, 15, 0, 0.75),
         'forest': (-31, -3, 24, 0, 0.75), 'build': (0, 25, 26, 0, 0.72), 'furniture': (11, 23, 13, 0, 0.65), 'people': (0.5, 16.6, 6, 0, 1.15), 'all': (0, 2, 68, 0, 0.6), 'meadow': (4, -25, 20, 0, 0.75), 'yard': (-9.5, 8.5, 7, 0, 0.9), 'plots': (6, -5, 7, 0, 0.7), 'upstairs': (-11, 23, 11, 0.3, 0.6), 'storage': (11, 29, 9, 0.2, 0.95), 'staff': (-2, -5, 20, 0, 0.75), 'staffhouse': (-5, -8, 9, 0, 0.8)}
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 960, 'height': 600}); errors = []
    c.route('**/three.min.js', lambda r: r.fulfill(body=lib, content_type='application/javascript'))
    c.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
    pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: m.type in ('error', 'warning') and errors.append(m.text))
    pg.goto((root / 'index.html').as_uri()); pg.wait_for_timeout(600); pg.locator('#modalbox [data-c="crstart"]').click(); pg.evaluate(SETUP); pg.wait_for_timeout(400)
    pg.add_style_tag(content='header,#hud,footer,#say,#toast,.tag{display:none!important}')
    for name, (x, z, rad, th, ph) in VIEWS.items():
        if len(sys.argv) > 2 and name not in sys.argv[2:]: continue
        if name == 'night':
            pg.evaluate('(() => { const S = LG.app.state; S.time = 1440 + 22 * 60; S.chars.p1.act = null; })()')
        if name in ('staff', 'staffhouse'):
            pg.evaluate('(() => { const S = LG.app.state; S.time = 5 * 1440 + 9 * 60; S.coins = 5000; S.weather = {type: "sunny", left: 1e9}; S.house.clean = 30; for (const j of ["farm", "clean", "cook", "animal", "nanny"]) { LG.staff.hire(S, j); } S.staff.forEach(w => w.shift = 1); S.food.carrot = 5; S.food.bread = 5; S.food.tomato = 5; for (let i = 0; i < 40; i++) LG.sim.tick(S, 1); })()'); pg.wait_for_timeout(400)
        if name == 'upstairs':
            pg.evaluate('(() => { const S = LG.app.state, G = LG.data.grid; Object.assign(S.chars.p1, {x: G.x0 + 13, z: G.z0 + 5, y: 1.5, rot: 0, act: null}); })()')
        pg.evaluate(f'Object.assign(LG.app.world.view, {{follow: null, tx: {x}, tz: {z}, rad: {rad}, th: {th}, ph: {ph}}}); window.__shot = false; window.__shoot = true; 0')
        pg.wait_for_function('window.__shot', timeout=60000); pg.screenshot(path=str(out / (name + '.png')))
    b.close(); print('errors:', errors[:5])
