// Gera os ícones PNG (16/32/48/128) e as imagens promocionais a partir de assets/icon.svg.
import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(join(root, 'assets/icon.svg'), 'utf8');

const render = (src, width) => new Resvg(src, { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: true } }).render().asPng();

mkdirSync(join(root, 'static/icons'), { recursive: true });
for (const size of [16, 32, 48, 128]) {
  writeFileSync(join(root, `static/icons/icon${size}.png`), render(svg, size));
}

// Imagens da loja (Chrome Web Store): tile pequeno 440x280 e marquee 1400x560.
const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const promo = (w, hgt, iconSize, title, sub) => {
  const x = hgt * 0.14 + iconSize + hgt * 0.09;
  const titleSize = Math.min(hgt * 0.16, (w - x - 16) / (title.length * 0.62));
  const subSize = Math.min(hgt * 0.075, (w - x - 16) / (sub.length * 0.52));
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${hgt}" viewBox="0 0 ${w} ${hgt}">
  <defs><radialGradient id="g" cx="0.15" cy="0" r="1.1"><stop offset="0" stop-color="#17386b"/><stop offset="1" stop-color="#0a1426"/></radialGradient></defs>
  <rect width="${w}" height="${hgt}" fill="url(#g)"/>
  <svg x="${hgt * 0.14}" y="${(hgt - iconSize) / 2}" width="${iconSize}" height="${iconSize}" viewBox="0 0 128 128">${inner}</svg>
  <text x="${x}" y="${hgt * 0.5}" font-family="Segoe UI, Arial, sans-serif" font-weight="800" font-size="${titleSize}" fill="#e8f1ff">${title}</text>
  <text x="${x}" y="${hgt * 0.5 + titleSize * 0.85}" font-family="Segoe UI, Arial, sans-serif" font-size="${subSize}" fill="#5cc8ff">${sub}</text>
</svg>`;
};
mkdirSync(join(root, 'store'), { recursive: true });
writeFileSync(join(root, 'store/promo-small-440x280.png'), render(promo(440, 280, 120, 'Shark Trader', 'RAP · Values · Notificações'), 440));
writeFileSync(join(root, 'store/promo-marquee-1400x560.png'), render(promo(1400, 560, 300, 'Shark Trader', 'Analise suas trades do Roblox'), 1400));
writeFileSync(join(root, 'store/icon-store-128.png'), render(svg, 128));
console.log('Ícones gerados em static/icons e store/');
