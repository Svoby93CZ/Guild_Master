/**
 * Vyrenderuje ikony aplikace (PWA, plocha telefonu, iOS) do složky public/.
 *
 *   node scripts/generate-icons.mjs
 *
 * Potřebuje Playwright s Chromiem. Vygenerované PNG jsou v repozitáři,
 * takže skript stačí pustit jen při změně vzhledu ikony.
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public');

// Štít s křížem z favicon.svg (souřadnice 0–32), střed tvaru je v (16, 16.25).
// Plochy jsou jednobarevné: přechody přes celou ikonu by PNG nafoukly na stovky kB.
const SHIELD = `
  <path d="M16 5 L26 9 v7c0 6-4.3 10-10 11.5C10.3 26 6 22 6 16V9z" fill="#2a2a2c" stroke="url(#gold)" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M16 11.5v9M12 15h8" stroke="url(#gold)" stroke-width="2.4" stroke-linecap="round"/>`;

/**
 * @param {object} o
 * @param {number} o.radius zaoblení rohů pozadí (0 = celá plocha, pro maskable a iOS)
 * @param {number} o.scale zvětšení štítu v souřadnicích 512×512
 */
const iconSvg = ({ radius, scale }) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
  <defs>
    <linearGradient id="gold" gradientUnits="userSpaceOnUse" x1="0" y1="5" x2="0" y2="28">
      <stop offset="0" stop-color="#fcd34d"/>
      <stop offset="1" stop-color="#d97706"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="${radius}" fill="#0f172a"/>
  <g transform="translate(256 256) scale(${scale}) translate(-16 -16.25)">${SHIELD}</g>
</svg>`;

const ICONS = [
  // Běžná ikona: zaoblený čtverec s průhlednými rohy.
  { file: 'icon-192.png', size: 192, radius: 112, scale: 15 },
  { file: 'icon-512.png', size: 512, radius: 112, scale: 15 },
  // Maskable: Android ikonu ořízne do kruhu či kapky, tvar musí zůstat
  // v bezpečné zóně (kruh o průměru 80 % plochy).
  { file: 'icon-maskable-512.png', size: 512, radius: 0, scale: 12 },
  // iOS si rohy zaobluje sám a průhlednost nesnáší.
  { file: 'apple-touch-icon.png', size: 180, radius: 0, scale: 13.5 }
];

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
try {
  for (const icon of ICONS) {
    const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size }, deviceScaleFactor: 1 });
    await page.setContent(
      `<html><body style="margin:0;background:transparent;width:${icon.size}px;height:${icon.size}px">${iconSvg(icon)}</body></html>`
    );
    await page.screenshot({ path: join(out, icon.file), omitBackground: true });
    await page.close();
    console.log(`public/${icon.file} (${icon.size}×${icon.size})`);
  }
} finally {
  await browser.close();
}
