const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.join(__dirname, '..');
const output = path.join(root, 'index.html');

// A supplied root index.html is the actual game. Never replace it with
// the legacy compressed prototype or inject the previous multiplayer layer.
if (fs.existsSync(output)) {
  const html = fs.readFileSync(output, 'utf8');
  if (!html.includes('</html>')) {
    throw new Error('index.html неполный: не найден закрывающий тег </html>.');
  }
  console.log('Используется index.html из корня репозитория без изменений.');
  process.exit(0);
}

// Legacy fallback is kept only for repositories that still store the
// original game as split gzip/base64 parts.
const assets = path.join(root, 'assets');
const parts = fs.readdirSync(assets)
  .filter(name => /^game\.html\.gz\.b64\.part\d+$/.test(name))
  .sort((a, b) => Number(a.match(/part(\d+)/)[1]) - Number(b.match(/part(\d+)/)[1]));

if (!parts.length) {
  throw new Error('Не найден index.html и нет частей исходной игры в assets/.');
}

const encoded = parts.map(name => fs.readFileSync(path.join(assets, name), 'utf8').trim()).join('');
const html = zlib.gunzipSync(Buffer.from(encoded, 'base64')).toString('utf8');
fs.writeFileSync(output, html);
require('./patch-game');
console.log('Старая версия игры восстановлена из assets/.');
