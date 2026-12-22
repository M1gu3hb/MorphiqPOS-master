// Dibuja la fachada suelta para afinarla. Uso: node escena.mjs <salida.png> [negocio] [dia|noche|prendida] [frente] [tono]
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
const B = 'D:/mpos-tmp/equipo/diseno/boceto'
const { build } = createRequire(B + '/package.json')('esbuild')
const { chromium } = createRequire('D:/MIS PROYECTOS/MORPHIQ POS/.work/par2/m/node_modules/.pnpm/playwright@1.63.0/node_modules/playwright/package.json')('playwright')
const src = B + '/experiments/morphiqpos/src'
const [, , salida, neg = 'morphiq', luz = 'dia', frente = 'blanco', tono = 'morphiq'] = process.argv
const contents = `import { montarFachada } from '~/p02/fachada-viva'; import { NEGOCIOS } from '~/p02/logos'; import { TONOS_MAQUETA } from '~/tokens'
const trae = async (s) => { if (!s) return null; const i = new Image(); i.src = s.startsWith('data:') ? s : window.LOGOS[s]; await i.decode(); return i }
window.va = async (neg, luz, frente, tono) => { await document.fonts.load('500 40px Geist'); await document.fonts.load('600 40px Geist'); const n = NEGOCIOS[neg]; const f = montarFachada(document.querySelector('canvas'), !!frente)
 const t0 = performance.now(); f.vestir({ noche: luz === 'noche', prendida: luz === 'prendida', enBlanco: frente === 'blanco', tono: TONOS_MAQUETA[tono], nombre: n.nombre, direccion: n.calle + ', ' + n.colonia, mesas: 22, logo: await trae(n.logo?.oscuro), soloLogo: !!n.logo?.conNombre, tinta: null }); return { ms: performance.now() - t0, letrero: f.letrero(), url: document.querySelector('canvas').toDataURL('image/webp', 0.9) } }`
const js = (await build({ stdin: { contents, resolveDir: src, loader: 'ts' }, bundle: true, write: false, format: 'iife', alias: { '~': src }, jsx: 'automatic', loader: { '.webp': 'dataurl', '.png': 'dataurl' }, logLevel: 'error' })).outputFiles[0].text
const datos = async (t, f) => `data:${t};base64,${(await readFile(B + '/' + f)).toString('base64')}`
const logos = {}; for (const f of ['morphiq-full-sin-fondo', 'morphiq-full-oscuro-sin-fondo', 'morphiq-ticket-una-tinta-full']) logos['/brand/logo/' + f + '.svg'] = await datos('image/svg+xml', 'site/brand/logo/' + f + '.svg')
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1500, height: 1200 } }); p.on('pageerror', (e) => console.error('ERROR', e.message)); p.on('console', (m) => m.type() === 'error' && console.error(m.text()))
await p.setContent(`<style>@font-face{font-family:Geist;src:url(${await datos('font/woff2', 'site/fonts/geist.woff2')});font-weight:100 900}canvas{width:1400px;height:930px}</style><canvas></canvas>`)
await p.evaluate((l) => { window.LOGOS = l }, logos)
await p.addScriptTag({ content: js })
const r = await p.evaluate((a) => window.va(...a), [neg, luz, frente, tono])
await writeFile(salida, Buffer.from(r.url.split(',')[1], 'base64')); console.log(salida, JSON.stringify(r.letrero)); await b.close()
