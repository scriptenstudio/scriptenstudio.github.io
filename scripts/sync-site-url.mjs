import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_ORIGIN = 'https://scripten.pages.dev';
const rawTarget = (process.env.VITE_SITE_URL || DEFAULT_ORIGIN).trim();
const targetOrigin = rawTarget.replace(/\/+$/, '');

const distDir = path.resolve('dist');
if (!fs.existsSync(distDir)) {
  console.warn('[sync-site-url] dist/ not found — skipping.');
  process.exit(0);
}

const TARGET_EXTENSIONS = new Set(['.html', '.xml', '.txt']);
const PATTERNS = [
  /https:\/\/scripten\.agency/g,
  /https:\/\/scriptenstudio\.pages\.dev/g,
  /https:\/\/scriptenagency\.pages\.dev/g,
  /https:\/\/scripten\.pages\.dev/g,
];

function walkAndRewrite(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkAndRewrite(fullPath);
    } else if (TARGET_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      let content = fs.readFileSync(fullPath, 'utf8');
      let updated = content;
      for (const re of PATTERNS) {
        updated = updated.replace(re, targetOrigin);
      }
      if (updated !== content) {
        fs.writeFileSync(fullPath, updated, 'utf8');
      }
    }
  }
}

walkAndRewrite(distDir);
console.log(`[sync-site-url] Canonical & GEO origin stamped cleanly -> ${targetOrigin}`);
