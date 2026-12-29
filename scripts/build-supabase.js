const path = require('path');
const fs = require('fs');
const esbuild = require('esbuild');
const root = path.join(__dirname, '..');
fs.mkdirSync(path.join(root, 'vendor'), { recursive: true });
esbuild.buildSync({
  entryPoints: [path.join(__dirname, 'supabase-entry.js')],
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: ['es2020'],
  minify: true,
  outfile: path.join(root, 'vendor', 'supabase.js')
});
console.log('Supabase browser client bundled.');
