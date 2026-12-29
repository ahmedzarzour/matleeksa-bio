import fs from 'node:fs';
import path from 'node:path';
import './prerender-menu.mjs';

const root = process.cwd();
const outDir = path.join(root, 'dist');

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const publicEntries = [
  'index.html',
  'robots.txt',
  'sitemap.xml',
  'styles.css',
  'app.js',
  'earth.js',
  'motion.css',
  'motion.js',
  'links.config.js',
  'menu.css',
  'menu.js',
  'menu-data.js',
  'assets',
  'menu',
  'vip',
];

function copyEntry(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const child of fs.readdirSync(src)) {
      if (child === 'vendor') continue;
      copyEntry(path.join(src, child), path.join(dest, child));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

for (const entry of publicEntries) {
  const srcPath = path.join(root, entry);
  if (fs.existsSync(srcPath)) {
    copyEntry(srcPath, path.join(outDir, entry));
  }
}

// Bundle browser QR generator & scanner cleanly from npm dependencies
const vendorDir = path.join(outDir, 'vip', 'vendor');
fs.mkdirSync(vendorDir, { recursive: true });
fs.copyFileSync(
  path.join(root, 'node_modules', 'qrcode-generator', 'qrcode.js'),
  path.join(vendorDir, 'qrcode.js')
);
fs.copyFileSync(
  path.join(root, 'node_modules', 'jsqr', 'dist', 'jsQR.js'),
  path.join(vendorDir, 'jsQR.js')
);

console.log('Prepared dist/ with static web files and QR vendor bundles.');
