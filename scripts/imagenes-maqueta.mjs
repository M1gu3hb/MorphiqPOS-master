// Las imágenes de la maqueta y de la fachada: lo que se ve mientras carga el 3D y lo que se queda en la versión ligera o
// en un equipo sin tarjeta de video. Salen del mismo código que las vivas (src/maqueta), así una releva a la otra sin
// brincos. Tres juegos, de cada color, de día y de noche:
//   maqueta   assets/maqueta/<tono>-<luz>.webp          con el restaurante de muestra
//   blanco    assets/maqueta/blanco/<tono>-<luz>.webp   sin nada escrito: encima se pinta el negocio que sea
//   fachada   assets/fachada/<tono>-<luz>.webp          de frente y sin letras, para «El negocio»
// Se corre a mano cuando cambia el 3D:
//   PLAYWRIGHT=<ruta a playwright/package.json> node scripts/imagenes-maqueta.mjs [maqueta] [blanco] [fachada] [--tonos=lima,uva]
//   … siluetas   assets/maqueta/silueta/<objeto>.webp: lo que se ve de cada objeto, para dejarlo sin luz sobre su imagen
//   … medir   no hace imágenes: sólo vuelve a medir dónde quedan las letras (src/maqueta/sitios.ts)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(raiz, 'experiments/morphiqpos/src');
const assets = path.join(raiz, 'experiments/morphiqpos/assets');
const args = process.argv.slice(2);
const tonosPedidos = args.find((a) => a.startsWith('--tonos='))?.slice(8).split(',');
const JUEGOS = { maqueta: 'maqueta', blanco: 'maqueta/blanco', fachada: 'fachada' };
const pedidos = args.filter((a) => a in JUEGOS);
const soloMedir = args.includes('medir');
const siluetas = args.includes('siluetas');
const juegos = soloMedir || siluetas ? [] : pedidos.length ? pedidos : Object.keys(JUEGOS);
const { chromium } = createRequire(process.env.PLAYWRIGHT ?? import.meta.url)('playwright');

const contents = `
import * as T from 'three'
import { armar } from '~/maqueta/escena'
import { CENTRO, DESDE, LENTE, montar } from '~/maqueta/viva'
import { montarFachada } from '~/maqueta/fachada-viva'
import { TONOS_MAQUETA } from '~/tokens'
import { NEGOCIO } from '~/data/restaurante'
window.TONOS = Object.keys(TONOS_MAQUETA)
const trae = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i }
const lienzo = (id) => document.getElementById(id)
const alPerder = () => { throw new Error('se perdió la tarjeta') }
window.foto = async (juego, tono, noche, logo, tinta) => {
  await document.fonts.load('500 40px Geist')
  const v = { noche, tono: TONOS_MAQUETA[tono], nombre: NEGOCIO.nombre, direccion: NEGOCIO.direccion + ', ' + NEGOCIO.sucursal, calle: NEGOCIO.direccion, horario: '', logo: await trae(logo), soloLogo: true, mesas: NEGOCIO.mesas, tinta: await trae(tinta), enBlanco: juego !== 'maqueta' }
  const id = juego === 'fachada' ? 'fachada' : 'maqueta'
  const viva = (window[id + 'Viva'] ??= id === 'fachada' ? montarFachada({ lienzo: lienzo(id), alPerder, frente: true }) : montar({ lienzo: lienzo(id), alPerder }))
  await viva.vestir(v)
  return lienzo(id).toDataURL('image/webp', 0.86)
}
// Lo que se ve de cada objeto: él en blanco, y lo demás sólo tapa.
window.siluetas = () => {
  const { escena, grupos } = armar({ noche: false, tono: TONOS_MAQUETA.morphiq, nombre: '', direccion: '', logo: null, soloLogo: false, tinta: null, mesas: 0, enBlanco: true })
  const d = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  d.setSize(1640, 1180)
  const c = new T.PerspectiveCamera(LENTE, 1640 / 1180, 1, 120)
  c.position.copy(DESDE).add(CENTRO)
  c.lookAt(CENTRO)
  const [ve, tapa] = [new T.MeshBasicMaterial({ color: '#fff', toneMapped: false }), new T.MeshBasicMaterial({ colorWrite: false })]
  const chico = Object.assign(document.createElement('canvas'), { width: 820, height: 590 })
  const sale = {}
  for (const id of grupos.keys()) {
    escena.traverse((o) => {
      if (!o.isMesh) return
      if (o.renderOrder !== 0) return void (o.visible = false)
      let g = o
      while (g && !g.userData.id) g = g.parent
      o.material = g?.userData.id === id ? ve : tapa
    })
    d.render(escena, c)
    const x = chico.getContext('2d')
    x.clearRect(0, 0, 820, 590)
    x.drawImage(d.domElement, 0, 0, 820, 590)
    sale[id] = chico.toDataURL('image/webp', 0.8)
  }
  return sale
}`;
const js = (await build({ stdin: { contents, resolveDir: src, loader: 'ts' }, bundle: true, write: false, format: 'iife', alias: { '~': src }, logLevel: 'error' })).outputFiles[0].text;
const datos = async (tipo, f) => `data:${tipo};base64,${(await readFile(path.join(raiz, f))).toString('base64')}`;
const letra = await datos('font/woff2', 'site/fonts/geist.woff2');
const logo = await datos('image/svg+xml', 'site/brand/logo/morphiq-full-oscuro-sin-fondo.svg');
const tinta = await datos('image/svg+xml', 'site/brand/logo/morphiq-ticket-una-tinta-icon.svg');

const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1700, height: 2300 } });
p.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
await p.setContent(`<style>@font-face{font-family:Geist;src:url(${letra});font-weight:100 900}canvas{display:block}#maqueta{width:1640px;height:1180px}#fachada{width:1400px;height:930px}</style><canvas id="maqueta"></canvas><canvas id="fachada"></canvas>`);
await p.addScriptTag({ content: js });
for (const juego of juegos) {
  const salida = path.join(assets, JUEGOS[juego]);
  await mkdir(salida, { recursive: true });
  for (const tono of tonosPedidos ?? (await p.evaluate(() => window.TONOS)))
    for (const noche of [false, true]) {
      const t = Date.now();
      const img = Buffer.from((await p.evaluate((a) => window.foto(...a), [juego, tono, noche, logo, tinta])).split(',')[1], 'base64');
      const nombre = `${tono}-${noche ? 'noche' : 'dia'}.webp`;
      await writeFile(path.join(salida, nombre), img);
      console.log(juego, nombre, `${Math.round(img.length / 1024)} KB`, `${Date.now() - t} ms`);
    }
}

if (siluetas) {
  const salida = path.join(assets, 'maqueta/silueta');
  await mkdir(salida, { recursive: true });
  for (const [id, url] of Object.entries(await p.evaluate(() => window.siluetas()))) {
    const img = Buffer.from(url.split(',')[1], 'base64');
    await writeFile(path.join(salida, `${id}.webp`), img);
    console.log('silueta', id, `${(img.length / 1024).toFixed(1)} KB`);
  }
}

// Dónde queda cada cosa en la imagen: para tocar los objetos y para pintar las letras encima. Sólo con todo completo.
const n = (x) => Number(x.toFixed(4));
const lista = (l) => `[${l.map((x) => (Array.isArray(x) ? lista(x) : n(x))).join(', ')}]`;
if (soloMedir) for (const juego of ['maqueta', 'fachada']) await p.evaluate((a) => window.foto(...a), [juego, 'morphiq', false, logo, tinta]);
if (soloMedir || (juegos.length === 3 && !tonosPedidos)) {
  const { sitios, esquinas, frente } = await p.evaluate(() => ({ sitios: window.maquetaViva.medir(), esquinas: window.maquetaViva.esquinas(), frente: window.fachadaViva.esquinas() }));
  const renglones = Object.entries(sitios).map(([id, s]) => `  ${id}: { caja: ${lista(s.caja)}, rotulo: { x: ${n(s.rotulo.x)}, y: ${n(s.rotulo.y)} } },`);
  const cajaDe = (e) => { const xs = e.map((q) => q[0]); const ys = e.map((q) => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  await writeFile(path.join(src, 'maqueta/sitios.ts'), `import type { Esquinas, Sitio } from './viva'

// Lo escribe scripts/imagenes-maqueta.mjs: no se edita a mano.
export const SITIOS: Readonly<Record<string, Sitio>> = {
${renglones.join('\n')}
}

/** En la maqueta, las cuatro esquinas de lo que lleva letras. */
export const ESQUINAS: Readonly<Record<'letrero' | 'canto' | 'papel', Esquinas>> = {
${Object.entries(esquinas).map(([k, e]) => `  ${k}: ${lista(e)},`).join('\n')}
}

/** En la fachada de frente, su recuadro: [izquierda, arriba, derecha, abajo]. */
export const FRENTE: Readonly<Record<'letrero' | 'canto' | 'placa' | 'cartel', readonly [number, number, number, number]>> = {
${Object.entries(frente).map(([k, e]) => `  ${k}: ${lista(cajaDe(e))},`).join('\n')}
}
`);
}
console.log(await p.evaluate(() => { const g = document.querySelector('canvas').getContext('webgl2'); const x = g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : '' }));
await b.close();
