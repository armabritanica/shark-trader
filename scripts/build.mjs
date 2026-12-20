// Build da extensão com esbuild: cada entrada vira um script IIFE (compatível com content scripts MV3).
import * as esbuild from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const prod = args.has('--prod');
const watch = args.has('--watch');
const out = join(root, 'dist');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

function copyStatic() {
  if (!existsSync(join(root, 'static/icons/icon128.png'))) {
    console.error('Ícones ausentes: rode "npm run icons" primeiro.');
    process.exit(1);
  }
  mkdirSync(out, { recursive: true });
  cpSync(join(root, 'static'), out, { recursive: true });
  cpSync(join(root, 'docs/privacy.html'), join(out, 'privacy.html'));
  const manifest = JSON.parse(readFileSync(join(root, 'static/manifest.json'), 'utf8'));
  manifest.version = pkg.version;
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
}

rmSync(out, { recursive: true, force: true });
copyStatic();

const options = {
  entryPoints: {
    background: join(root, 'src/background/index.ts'),
    content: join(root, 'src/content/index.ts'),
    popup: join(root, 'src/popup/index.ts'),
    trades: join(root, 'src/pages/trades.ts'),
    offscreen: join(root, 'src/offscreen/index.ts'),
  },
  outdir: out,
  bundle: true,
  format: 'iife',
  target: ['chrome116'],
  loader: { '.css': 'text' },
  minify: prod,
  sourcemap: prod ? false : 'inline',
  legalComments: 'none',
  define: { 'process.env.NODE_ENV': JSON.stringify(prod ? 'production' : 'development') },
  logLevel: 'info',
};

if (watch) {
  const ctx = await esbuild.context({
    ...options,
    plugins: [{ name: 'static', setup: (b) => b.onEnd(() => copyStatic()) }],
  });
  await ctx.watch();
  console.log('Observando alterações… (Ctrl+C para sair)');
} else {
  await esbuild.build(options);
  console.log(`Build ${prod ? 'de produção' : 'de desenvolvimento'} v${pkg.version} em dist/`);
}
