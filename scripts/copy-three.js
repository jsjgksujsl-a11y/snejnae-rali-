const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const src = path.join(root, 'node_modules', 'three');
const out = path.join(root, 'vendor');
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(src, 'build', 'three.min.js'), path.join(out, 'three.min.js'));
fs.copyFileSync(path.join(src, 'examples', 'js', 'objects', 'Reflector.js'), path.join(out, 'Reflector.js'));
console.log('Three.js files copied to vendor/.');
