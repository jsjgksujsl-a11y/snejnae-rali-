const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const pngToIco = require('png-to-ico');

(async () => {
  const root = path.join(__dirname, '..');
  const svg = path.join(root, 'assets', 'icon.svg');
  const png = path.join(root, 'assets', 'icon.png');
  const ico = path.join(root, 'assets', 'icon.ico');
  const source = fs.readFileSync(svg);
  await sharp(source).resize(512, 512).png().toFile(png);
  fs.writeFileSync(ico, await pngToIco(png));
  console.log('Windows icon generated.');
})().catch(error => { console.error(error); process.exit(1); });
