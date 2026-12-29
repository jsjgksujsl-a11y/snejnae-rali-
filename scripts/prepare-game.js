const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.join(__dirname, '..');
const assets = path.join(root, 'assets');
const parts = fs.readdirSync(assets)
  .filter(name => /^game\.html\.gz\.b64\.part\d+$/.test(name))
  .sort((a, b) => Number(a.match(/part(\d+)/)[1]) - Number(b.match(/part(\d+)/)[1]));

if (!parts.length) {
  if (fs.existsSync(path.join(root, 'index.html'))) process.exit(0);
  throw new Error('Не найдены части исходной игры в assets/.');
}

const encoded = parts.map(name => fs.readFileSync(path.join(assets, name), 'utf8').trim()).join('');
const html = zlib.gunzipSync(Buffer.from(encoded, 'base64')).toString('utf8');
fs.writeFileSync(path.join(root, 'index.html'), html);
require('./patch-game');
const output = path.join(root, 'index.html');
let built = fs.readFileSync(output, 'utf8');
const scripts = '\n<script src="./vendor/supabase.js"></script>\n<script src="./multiplayer.js"></script>\n';
if (!built.includes('src="./multiplayer.js"')) {
  built = built.replace('</body>', scripts + '</body>');
  fs.writeFileSync(output, built);
}
console.log('Исходная игра восстановлена, меню обновлено.');
