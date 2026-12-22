// Las imágenes de la maqueta de la configuración (assets/maqueta/<tono>-<dia|noche>.webp): lo que se ve mientras carga la
// maqueta viva y lo que se queda en un equipo sin tarjeta de video. Salen del mismo código que la viva
// (src/maqueta), así una releva a la otra sin brincos. Se corre a mano cuando cambia la maqueta:
//   PLAYWRIGHT=<ruta a playwright/package.json> node scripts/imagenes-maqueta.mjs [carpeta] [tono…]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(raiz, 'experiments/morphiqpos/src');
const [, , salida = path.join(raiz, 'experiments/morphiqpos/assets/maqueta'), ...pedidos] = process.argv;
const { chromium } = createRequire(process.env.PLAYWRIGHT ?? import.meta.url)('playwright');

const contents = `
import { montar } from '~/maqueta/viva'
import { TONOS_MAQUETA } from '~/tokens'
import { NEGOCIO } from '~/data/restaurante'
window.TONOS = Object.keys(TONOS_MAQUETA)
const trae = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i }
window.foto = async (tono, noche, logo, tinta) => {
  await document.fonts.load('500 40px Geist')
  const lienzo = document.querySelector('canvas')
  const viva = (window.viva ??= montar({ lienzo, alPerder() {} }))
  await viva.vestir({ noche, tono: TONOS_MAQUETA[tono], nombre: NEGOCIO.nombre, direccion: NEGOCIO.direccion + ', ' + NEGOCIO.sucursal, logo: await trae(logo), soloLogo: true, mesas: NEGOCIO.mesas, tinta: await trae(tinta) })
  return lienzo.toDataURL('image/webp', 0.86)
}`;
const js = (await build({ stdin: { contents, resolveDir: src, loader: 'ts' }, bundle: true, write: false, format: 'iife', alias: { '~': src }, logLevel: 'error' })).outputFiles[0].text;
const datos = async (tipo, f) => `data:${tipo};base64,${(await readFile(path.join(raiz, f))).toString('base64')}`;
const letra = await datos('font/woff2', 'site/fonts/geist.woff2');
const logo = await datos('image/svg+xml', 'site/brand/logo/morphiq-full-oscuro-sin-fondo.svg');
const tinta = await datos('image/svg+xml', 'site/brand/logo/morphiq-ticket-una-tinta-icon.svg');

const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1700, height: 1240 } });
p.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
await p.setContent(`<style>@font-face{font-family:Geist;src:url(${letra});font-weight:100 900}canvas{width:1640px;height:1180px}</style><canvas></canvas>`);
await p.addScriptTag({ content: js });
await mkdir(salida, { recursive: true });
for (const tono of pedidos.length ? pedidos : await p.evaluate(() => window.TONOS))
  for (const noche of [false, true]) {
    const t = Date.now();
    const img = Buffer.from((await p.evaluate((a) => window.foto(...a), [tono, noche, logo, tinta])).split(',')[1], 'base64');
    const nombre = `${tono}-${noche ? 'noche' : 'dia'}.webp`;
    await writeFile(path.join(salida, nombre), img);
    console.log(nombre, `${Math.round(img.length / 1024)} KB`, `${Date.now() - t} ms`);
  }
// Dónde queda cada objeto en la imagen, para poder tocarlo en la versión ligera.
const sitios = await p.evaluate(() => window.viva.medir());
const n = (x) => Number(x.toFixed(4));
const renglones = Object.entries(sitios).map(([id, s]) => `  ${id}: { caja: [${s.caja.map(n).join(', ')}], rotulo: { x: ${n(s.rotulo.x)}, y: ${n(s.rotulo.y)} } },`);
if (process.argv.length < 3) await writeFile(path.join(src, 'maqueta/sitios.ts'), `import type { Sitio } from './viva'\n\n// Lo escribe scripts/imagenes-maqueta.mjs: no se edita a mano.\nexport const SITIOS: Readonly<Record<string, Sitio>> = {\n${renglones.join('\n')}\n}\n`);
console.log(await p.evaluate(() => { const g = document.querySelector('canvas').getContext('webgl2'); const x = g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : '' }));
await b.close();
