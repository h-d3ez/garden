/* node build.js  ->  dist/index.html and dist/liqahs-garden.html (the whole game in one file)
   and dist/page.html (same, without the outer document tags).
   Optional: LG_RELAY_URL=wss://host/path node build.js  to use a relay on another server. */
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
let html = read('index.html');
html = html.replace('<link rel="stylesheet" href="styles.css">', () => '<style>\n' + read('styles.css') + '</style>')
  .replace(/<script src="(js\/[^"]+)"><\/script>/g, (_, f) => '<script>\n' + read(f) + '</script>');
const relay = process.env.LG_RELAY_URL || '';
if (relay) {
  if (!/^wss?:\/\/[^'"\\<>\s]+$/.test(relay)) throw new Error('LG_RELAY_URL must be a ws:// or wss:// address');
  html = html.replace("'__LG_RELAY_URL__'", () => "'" + relay + "'");
}
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
for (const f of ['index.html', 'liqahs-garden.html']) fs.writeFileSync(path.join(__dirname, 'dist', f), html);
const head = html.match(/<title>[\s\S]*?<\/style>/)[0], body = html.match(/<body>([\s\S]*)<\/body>/)[1];
// page.html is for sandboxed previews that block WebSockets, so it offers two-tab rooms only
fs.writeFileSync(path.join(__dirname, 'dist/page.html'), (head + body).replace("'__LG_RELAY_URL__'", "'none'"));
