// Las piezas del mostrador en la versión ligera: assets/cajas/{dia,noche}.webp, lo que se suma en «Retiros y corte»
// (assets/cajas/reglas-{dia,noche}.webp, que sólo se baja ahí) y dónde va cada una (src/maqueta/cajas-sitios.ts). Salen del mismo código que el mostrador vivo. Se corre a mano cuando cambia el 3D:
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
import { fotografo, LIENZO, FONDOS, FAJOS } from '~/maqueta/cajones-fotos'
const ANCHO = 2048, AIRE = 2
// Cada pieza ocupa lo mismo de día que de noche: las dos hojas se leen con las mismas medidas.
function hoja(dia, noche) {
  const cajas = dia.map((f, i) => {
    const [a, b] = [f.caja, noche[i].caja].map(([x, y, w, h]) => [x, y, x + w, y + h])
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
  const [de, una] = [(fotos) => {
    const lienzo = Object.assign(document.createElement('canvas'), { width: ANCHO, height: y + alto })
    const g = lienzo.getContext('2d')
    for (const c of cajas) g.drawImage(fotos[c.i].lienzo, c.x, c.y, c.w, c.h, c.sx, c.sy, c.w, c.h)
    return lienzo.toDataURL('image/webp', 0.88)
  }, (c) => [c.nombre, [c.sx, c.sy, c.w, c.h, c.x, c.y]]]
  return { dia: de(dia), noche: de(noche), alto: y + alto, piezas: Object.fromEntries(cajas.map(una)) }
}
window.piezas = async () => {
  await document.fonts.load('500 40px Geist')
  const [dia, noche] = [fotografo(false), fotografo(true)]
  return { hojas: { '': hoja(dia.fotos, noche.fotos), 'reglas-': hoja(dia.reglas, noche.reglas) }, lienzo: LIENZO, fondos: FONDOS, fajos: FAJOS, letras: dia.letras }
}`;
const js = (await build({ stdin: { contents, resolveDir: src, loader: 'ts' }, bundle: true, write: false, format: 'iife', alias: { '~': src }, logLevel: 'error' })).outputFiles[0].text;
const letra = `data:font/woff2;base64,${(await readFile(path.join(raiz, 'site/fonts/geist.woff2'))).toString('base64')}`;

const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage();
p.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
await p.setContent(`<style>@font-face{font-family:Geist;src:url(${letra});font-weight:100 900}</style>`);
await p.addScriptTag({ content: js });
const { hojas, lienzo, fondos, fajos, letras } = await p.evaluate(() => window.piezas());
await b.close();

await mkdir(salida, { recursive: true });
for (const [cual, hoja] of Object.entries(hojas)) {
  for (const luz of ['dia', 'noche']) {
    const img = Buffer.from(hoja[luz].split(',')[1], 'base64');
    await writeFile(path.join(salida, `${cual}${luz}.webp`), img);
    console.log(`${cual}${luz}`, `2048 × ${hoja.alto}`, `${Math.round(img.length / 1024)} KB`);
  }
}
const n = (l) => `[${l.map((x) => Number(x.toFixed(1))).join(', ')}]`;
const lista = (piezas) => Object.entries(piezas).map(([k, r]) => `  '${k}': ${n(r)},`).join('\n');
await writeFile(path.join(src, 'maqueta/cajas-sitios.ts'), `// Lo escribe scripts/imagenes-cajas.mjs: no se edita a mano.

export const LIENZO = ${n(lienzo)} as const
/** Las cantidades con que hay dinero dibujado. */
export const FONDOS_DIBUJADOS: readonly number[] = ${n(fondos)}
/** Con cuántos billetes está dibujada la sombra del fajo. */
export const FAJOS_DIBUJADOS: readonly number[] = ${n(fajos)}
/** Cada pieza: dónde está en la hoja, su tamaño y dónde va en el lienzo. */
export type Pieza = readonly [sx: number, sy: number, ancho: number, alto: number, x: number, y: number]
export const PIEZAS: Readonly<Record<string, Pieza>> = {
${lista(hojas[''].piezas)}
}
/** Lo de «Retiros y corte», en su propia hoja. */
export const PIEZAS_DE_REGLAS: Readonly<Record<string, Pieza>> = {
${lista(hojas['reglas-'].piezas)}
}
/** Dónde van las letras de cada caja en el lienzo: [x, y, ancho, alto]. */
export type Recuadro = readonly [x: number, y: number, ancho: number, alto: number]
export const LETRAS: Readonly<Record<string, Readonly<Partial<Record<'rotulo' | 'ficha' | 'fecha', Recuadro>>>>> = {
${Object.entries(letras).map(([k, l]) => `  '${k}': { ${Object.entries(l).map(([q, r]) => `${q}: ${n(r)}`).join(', ')} },`).join('\n')}
}
`);
