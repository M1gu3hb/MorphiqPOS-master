// El pase y los platillos en la versión ligera: assets/cocina/{dia,noche}/*.webp y dónde va cada uno (src/pase/sitios.json).
// Salen del mismo código que el pase vivo. Se corre a mano cuando cambia el 3D:
//   PLAYWRIGHT=<ruta a playwright/package.json> node scripts/imagenes-cocina.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(raiz, 'experiments/morphiqpos/src');
const salida = path.join(raiz, 'experiments/morphiqpos/assets/cocina');
const { chromium } = createRequire(process.env.PLAYWRIGHT ?? import.meta.url)('playwright');

const contents = `import { capturar } from '~/pase/pase-fotos'
window.fotos = async (noche) => { await document.fonts.load('500 40px Geist'); return capturar(noche) }`;
const js = (await build({ stdin: { contents, resolveDir: src, loader: 'ts' }, bundle: true, write: false, format: 'iife', alias: { '~': src }, logLevel: 'error' })).outputFiles[0].text;
const letra = `data:font/woff2;base64,${(await readFile(path.join(raiz, 'site/fonts/geist.woff2'))).toString('base64')}`;

const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage();
  p.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
  await p.setContent(`<style>@font-face{font-family:Geist;src:url(${letra});font-weight:100 900}</style>`);
  await p.addScriptTag({ content: js });
  for (const luz of ['dia', 'noche']) {
    const fotos = await p.evaluate((n) => window.fotos(n), luz === 'noche');
    await mkdir(path.join(salida, luz), { recursive: true });
    for (const f of fotos) await writeFile(path.join(salida, luz, `${f.nombre}.webp`), Buffer.from(f.src.split(',')[1], 'base64'));
    if (luz === 'dia') await writeFile(path.join(src, 'pase/sitios.json'), JSON.stringify(Object.fromEntries(fotos.map(({ nombre, en, pisa, k }) => [nombre, { en, pisa, k }]))) + '\n');
    console.log(luz, fotos.length, 'piezas');
  }
} finally {
  await b.close();
}
