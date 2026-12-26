// La imagen fija de cada pieza en 3D: assets/quietas/<pieza>-{dia,noche}.webp y dónde va (src/maqueta/quietas-sitios.ts). Es su
// primer cuadro vivo, del mismo código, sin las letras del negocio. Se corre a mano cuando cambia el 3D:
//   PLAYWRIGHT=<ruta a playwright/package.json> node scripts/imagenes-quietas.mjs [cuáles…]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(raiz, 'experiments/morphiqpos/src');
const salida = path.join(raiz, 'experiments/morphiqpos/assets/quietas');
const sitios = path.join(src, 'maqueta/quietas-sitios.ts');
const { chromium } = createRequire(process.env.PLAYWRIGHT ?? import.meta.url)('playwright');

const contents = `
import { montarMostrador } from '~/maqueta/cajones-vivos'
import { montarMesa } from '~/maqueta/cuenta-viva'
import { montarBascula } from '~/maqueta/bascula-viva'
import { montarCampana } from '~/maqueta/campana-viva'
import { montarArchivo } from '~/maqueta/archivo-vivo'
import { montarFachada } from '~/maqueta/fachada-viva'
import { montarTelefono } from '~/maqueta/telefono-vivo'
import { montarPase } from '~/pase/pase-viva'
import { CAJAS_DE_FABRICA as CAJAS } from '~/data/cajas'
import { DE_FABRICA as COCINA, COLORES } from '~/data/estaciones'
import { renglonesDe } from '~/data/cuenta-de-cien'
import { VENTA_DE_FABRICA } from '~/data/ventas'
import { TONOS_MAQUETA } from '~/tokens'
import { deCajas, deFachada, dePase, deTelefono, enLaMesa, medidasDe } from '~/ui/quieta'

// Las letras y los números cambian de negocio a negocio: en la foto no van. Los de la báscula vacía, sí.
let conLetras = false
const escribe = CanvasRenderingContext2D.prototype.fillText
CanvasRenderingContext2D.prototype.fillText = function (...a) { if (conLetras) escribe.apply(this, a) }

/** Un lienzo como el de la pantalla. ancho: el de su hueco; w: el suyo, para que quepa entero lo que allá se sale. */
function pon({ w, h, ancho = w, css = '' }) {
  document.body.innerHTML = '<div style="position:relative;width:' + ancho + 'px;height:' + h + 'px"><canvas style="position:absolute;left:0;top:0;width:' + w + 'px;height:' + h + 'px;' + css + '"></canvas></div>'
  return document.querySelector('canvas')
}
const nada = () => {}
// Ocupa en el papel lo que el logo, y no se ve.
const SIN_LOGO = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200"/>')
const FORMAS = { larga: { w: 2300, h: 1130, ancho: 1253, css: '--ver:larga;--sangra:262px;--corre:36px' }, pie: { w: 1300, h: 900, ancho: 1300, css: '--ver:pie' }, cerca: { w: 1100, h: 900, ancho: 1100, css: '--ver:cerca' } }
const mesa = (pieza, monta, que) => Object.fromEntries(Object.entries(FORMAS).map(([f, m]) => [pieza + '-' + f, { m, quieta: enLaMesa(pieza), va: async (lienzo, noche) => (await monta({ lienzo, alPerder: nada })).vestir(que, noche) }]))
const paletas = (pieza, una) => Object.fromEntries(Object.keys(TONOS_MAQUETA).map((p) => [pieza + '-' + p, una(p)]))
// Con toda su mesa, para que alcance en una pantalla parada. solo: sin la mesa puesta, como en el teléfono y la tableta.
const DE_LEJOS = { alto: 16, x: 0, y: 0 }
const telefono = (solo = false) => (p) => ({ m: { w: 2800, h: 1640 }, quieta: deTelefono(p, { ...DE_LEJOS, solo }), va: (lienzo, noche) => { const t = montarTelefono({ lienzo, alPerder: nada, alAcomodar: nada, centro: () => ({ x: 0, ancho: 0 }) }); t.encuadrar({ ...DE_LEJOS, solo }); return t.vestir({ noche, tono: TONOS_MAQUETA[p], negocio: '', mesa: '5', codigo: [[]] }) } })
const cajon = ({ id, nombre, color }) => ({ id, nombre, color })
const estaciones = (n) => Array.from({ length: n }, (_, i) => ({ ...(COCINA.estaciones[i] ?? { id: 'e' + i, nombre: '', color: COLORES[i] }) }))

const FOTOS = {
  ...Object.fromEntries([1, 2, 3, 4].map((n) => ['cajas-' + n, { m: { w: 2000, h: 1130, ancho: 1255, css: '--sangra:238px;--corre:42px' }, quieta: deCajas(n), va: (lienzo, noche) => { const c = CAJAS.cajas.slice(0, n).map(cajon); return montarMostrador({ lienzo, alPerder: nada }).vestir({ aqui: c[0], fondo: 2000, pila: c.slice(1) }, noche) } }])),
  ...mesa('cuenta', (con) => montarMesa({ ...con, logo: SIN_LOGO, nombre: '' }), { renglones: renglonesDe(VENTA_DE_FABRICA, 'propina', 'mesero'), escena: { propina: 1000 } }),
  ...mesa('bascula', montarBascula, { id: 'x', cosa: 'caja', color: '#e2412e', dentro: 'bolas', lleno: 0, etiqueta: { arriba: '', grande: '' }, marca: { valor: 0, medida: 'g' } }),
  ...mesa('campana', montarCampana, { quien: null, sube: null, toque: 0 }),
  ...mesa('archivo', montarArchivo, { carpetas: [], toque: 0 }),
  ...paletas('fachada', (p) => ({ m: { w: 1500, h: 860 }, quieta: deFachada(p), va: (lienzo, noche) => montarFachada({ lienzo, alPerder: nada }).vestir({ nombre: '', logo: null, calle: '', horario: ' ', direccion: '', noche, tono: TONOS_MAQUETA[p], mesas: 0, enBlanco: true }) })),
  ...paletas('telefono', telefono()),
  ...Object.fromEntries(Object.keys(TONOS_MAQUETA).map((p) => ['telefono-' + p + '-solo', telefono(true)(p)])),
  ...Object.fromEntries([[1], [2], [3], [4], [3, true]].flatMap(([n, carta]) => [[n, carta], [n, carta, true]]).map(([n, carta, cerca]) => ['pase-' + n + (carta ? '-carta' : '') + (cerca ? '-cerca' : ''), { m: cerca ? { w: 1090, h: 955, css: '--de-cerca:1' } : { w: 1880, h: 832 }, quieta: dePase(n, !!carta), va: async (lienzo, noche) => {
    const es = estaciones(n)
    return (await montarPase({ lienzo, alPerder: nada })).vestir({ cocina: { ...COCINA, estaciones: es, de: carta ? COCINA.de : {} }, parte: 'estaciones', elegida: es[0].id }, noche)
  } }])),
}
window.cuales = Object.keys(FOTOS)

/** Hasta dónde hay algo dibujado. tope: lo que quede más lejos del centro no es de la pieza (un platillo sin carril). */
function orilla(lienzo, [de, a]) {
  const { width: w, height: h } = lienzo
  const { data } = lienzo.getContext('2d').getImageData(0, 0, w, h)
  let [x0, y0, x1, y1] = [w, h, 0, 0]
  for (let y = 0; y < h; y++) for (let x = Math.max(0, Math.round(de)); x < Math.min(w, a); x++) if (data[(y * w + x) * 4 + 3] > 3) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1) }
  return [x0, y0, x1, y1]
}
window.foto = async (cual) => {
  const { m, quieta, va } = FOTOS[cual]
  conLetras = cual.startsWith('bascula')
  await Promise.all(['300 90px Geist', '500 60px Geist'].map((l) => document.fonts.load(l)))
  const dos = []
  for (const noche of [false, true]) {
    const lienzo = pon(m)
    await va(lienzo, noche)
    // El cuadro de este instante: el siguiente ya se mueve.
    const c = Object.assign(document.createElement('canvas'), { width: lienzo.width, height: lienzo.height })
    c.getContext('2d').drawImage(lienzo, 0, 0)
    dos.push(c)
    if (noche) continue
    window.donde = quieta.donde(medidasDe(lienzo))
  }
  const { x, y, u } = window.donde
  const lejos = cual.startsWith('pase') && !cual.endsWith('cerca') ? 6.9 * u : Infinity
  const [a, b] = dos.map((l) => orilla(l, [x - lejos, x + lejos]))
  const [x0, y0, x1, y1] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]
  const [dia, noche] = dos.map((de) => {
    const c = Object.assign(document.createElement('canvas'), { width: x1 - x0, height: y1 - y0 })
    c.getContext('2d').drawImage(de, -x0, -y0)
    return c.toDataURL('image/webp', 0.84)
  })
  return { dia, noche, talla: [x1 - x0, y1 - y0], sitio: [x - x0, y - y0, u].map((n) => Number(n.toFixed(1))) }
}`;
const js = (await build({ stdin: { contents, resolveDir: src, loader: 'ts' }, bundle: true, write: false, format: 'iife', alias: { '~': src, '@': path.join(raiz, 'src') }, tsconfig: path.join(raiz, 'experiments/morphiqpos/tsconfig.json'), logLevel: 'error', loader: { '.webp': 'dataurl', '.png': 'dataurl' }, define: { __MOTOR__: 'false', __LOGOS__: '{}' }, jsx: 'automatic' })).outputFiles[0].text;
const letra = `data:font/woff2;base64,${(await readFile(path.join(raiz, 'site/fonts/geist.woff2'))).toString('base64')}`;

const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
p.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
await p.setContent(`<style>@font-face{font-family:Geist;src:url(${letra});font-weight:100 900}body{margin:0}</style>`);
await p.addScriptTag({ content: js });
const pedidas = process.argv.slice(2);
const cuales = (await p.evaluate(() => window.cuales)).filter((c) => !pedidas.length || pedidas.some((x) => c.startsWith(x)));

await mkdir(salida, { recursive: true });
const antes = pedidas.length ? Object.fromEntries([...(await readFile(sitios, 'utf8')).matchAll(/^ {2}'([^']+)': \[(.+)\],$/gm)].map(([, k, v]) => [k, v.split(', ').map(Number)])) : {};
let peso = 0;
for (const cual of cuales) {
  const { dia, noche, talla, sitio } = await p.evaluate((c) => window.foto(c), cual);
  antes[cual] = sitio;
  const suyos = await Promise.all(Object.entries({ dia, noche }).map(async ([luz, url]) => {
    const img = Buffer.from(url.split(',')[1], 'base64');
    peso += img.length;
    await writeFile(path.join(salida, `${cual}-${luz}.webp`), img);
    return Math.round(img.length / 1024);
  }));
  console.log(cual, talla.join(' × '), `${suyos.join(' y ')} KB`);
}
await b.close();
console.log(`${cuales.length * 2} fotos, ${Math.round(peso / 1024)} KB`);
await writeFile(sitios, `// Lo escribe scripts/imagenes-quietas.mjs: no se edita a mano.

/** Dónde queda en la foto el centro de lo que mira la cámara, en px, y cuántos mide su unidad (ui/quieta.ts). */
export const QUIETAS: Readonly<Record<string, readonly [x: number, y: number, unidad: number]>> = {
${Object.entries(antes).map(([k, v]) => `  '${k}': [${v.join(', ')}],`).join('\n')}
}
`);
