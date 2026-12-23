// Las piezas del mostrador de «Abrir caja» en la versión ligera: assets/cajas/{dia,noche}.webp y dónde va cada una
// (src/maqueta/cajas-sitios.ts). Salen del mismo código que el mostrador vivo. Se corre a mano cuando cambia el 3D:
//   PLAYWRIGHT=<ruta a playwright/package.json> node scripts/imagenes-cajas.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(raiz, 'experiments/morphiqpos/src');
const salida = path.join(raiz, 'experiments/morphiqpos/assets/cajas');
const { chromium } = createRequire(process.env.PLAYWRIGHT ?? import.meta.url)('playwright');

const contents = `
import { fotografo, LIENZO, FONDOS } from '~/maqueta/cajones-fotos'
const ANCHO = 2048, AIRE = 2
window.piezas = async () => {
  await document.fonts.load('500 40px Geist')
  const luces = { dia: fotografo(false), noche: fotografo(true) }
  // Cada pieza ocupa lo mismo de día que de noche: las dos hojas se leen con las mismas medidas.
  const cajas = luces.dia.fotos.map((f, i) => {
    const [a, b] = [f.caja, luces.noche.fotos[i].caja].map(([x, y, w, h]) => [x, y, x + w, y + h])
    const [x, y] = [Math.min(a[0], b[0]), Math.min(a[1], b[1])]
    return { nombre: f.nombre, i, x, y, w: Math.max(a[2], b[2]) - x, h: Math.max(a[3], b[3]) - y }
  }).filter((c) => c.w > 0).sort((a, b) => b.h - a.h)
  let [x, y, alto] = [0, 0, 0]
  for (const c of cajas) {
    if (x + c.w > ANCHO) [x, y, alto] = [0, y + alto + AIRE, 0]
    Object.assign(c, { sx: x, sy: y })
    x += c.w + AIRE
    alto = Math.max(alto, c.h)
  }
  const hojas = Object.fromEntries(Object.entries(luces).map(([luz, { fotos }]) => {
    const hoja = Object.assign(document.createElement('canvas'), { width: ANCHO, height: y + alto })
    const g = hoja.getContext('2d')
    for (const c of cajas) g.drawImage(fotos[c.i].lienzo, c.x, c.y, c.w, c.h, c.sx, c.sy, c.w, c.h)
    return [luz, hoja.toDataURL('image/webp', 0.88)]
  }))
  return { hojas, alto: y + alto, lienzo: LIENZO, fondos: FONDOS, letras: luces.dia.letras, piezas: Object.fromEntries(cajas.map((c) => [c.nombre, [c.sx, c.sy, c.w, c.h, c.x, c.y]])) }
}`;
const js = (await build({ stdin: { contents, resolveDir: src, loader: 'ts' }, bundle: true, write: false, format: 'iife', alias: { '~': src }, logLevel: 'error' })).outputFiles[0].text;
const letra = `data:font/woff2;base64,${(await readFile(path.join(raiz, 'site/fonts/geist.woff2'))).toString('base64')}`;

const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage();
p.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
await p.setContent(`<style>@font-face{font-family:Geist;src:url(${letra});font-weight:100 900}</style>`);
await p.addScriptTag({ content: js });
const { hojas, alto, lienzo, fondos, letras, piezas } = await p.evaluate(() => window.piezas());
await b.close();

await mkdir(salida, { recursive: true });
for (const [luz, datos] of Object.entries(hojas)) {
  const img = Buffer.from(datos.split(',')[1], 'base64');
  await writeFile(path.join(salida, `${luz}.webp`), img);
  console.log(luz, `2048 × ${alto}`, `${Math.round(img.length / 1024)} KB`);
}
const n = (l) => `[${l.map((x) => Number(x.toFixed(1))).join(', ')}]`;
await writeFile(path.join(src, 'maqueta/cajas-sitios.ts'), `// Lo escribe scripts/imagenes-cajas.mjs: no se edita a mano.

export const LIENZO = ${n(lienzo)} as const
/** Las cantidades con que hay dinero dibujado. */
export const FONDOS_DIBUJADOS: readonly number[] = ${n(fondos)}
/** Cada pieza: dónde está en la hoja, su tamaño y dónde va en el lienzo. */
export type Pieza = readonly [sx: number, sy: number, ancho: number, alto: number, x: number, y: number]
export const PIEZAS: Readonly<Record<string, Pieza>> = {
${Object.entries(piezas).map(([k, r]) => `  '${k}': ${n(r)},`).join('\n')}
}
/** Dónde van las letras de cada caja en el lienzo: [x, y, ancho, alto]. */
export type Recuadro = readonly [x: number, y: number, ancho: number, alto: number]
export const LETRAS: Readonly<Record<string, Readonly<Partial<Record<'rotulo' | 'ficha' | 'fecha', Recuadro>>>>> = {
${Object.entries(letras).map(([k, l]) => `  '${k}': { ${Object.entries(l).map(([q, r]) => `${q}: ${n(r)}`).join(', ')} },`).join('\n')}
}
`);
