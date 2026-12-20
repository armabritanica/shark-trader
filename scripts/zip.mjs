// Empacota dist/ em release/shark-trader-vX.Y.Z.zip (manifest.json na raiz do ZIP, como a Chrome Web Store exige).
import { zipSync } from 'fflate';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
if (!existsSync(join(dist, 'manifest.json'))) {
  console.error('dist/ não encontrado. Rode "npm run build:prod" antes.');
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'));
const files = {};
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (!name.endsWith('.map')) files[relative(dist, p).split(sep).join('/')] = readFileSync(p);
  }
};
walk(dist);
const js = Object.keys(files).filter((f) => f.endsWith('.js')).map((f) => files[f].toString('utf8'));
if (js.some((src) => src.includes('sourceMappingURL=data:'))) {
  console.error('A build contém sourcemaps inline: use "npm run build:prod".');
  process.exit(1);
}
mkdirSync(join(root, 'release'), { recursive: true });
const outFile = join(root, 'release', `shark-trader-v${manifest.version}.zip`);
writeFileSync(outFile, zipSync(files, { level: 9 }));
console.log(`ZIP criado: ${relative(root, outFile)} (${Object.keys(files).length} arquivos)`);
