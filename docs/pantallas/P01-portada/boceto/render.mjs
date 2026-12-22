import { createRequire } from 'node:module'; import fs from 'node:fs'
const { chromium } = createRequire(process.env.PLAYWRIGHT)('playwright')
const N = decodeURI(new URL('../../../../', import.meta.url).pathname).replace(/^\/(\w:)/, '$1'); const es = createRequire(N + 'package.json')('esbuild'); const tomas = JSON.parse(process.argv[2])
const js = (await es.build({ entryPoints: ['restaurante.js'], bundle: true, write: false, format: 'iife', nodePaths: [N + 'node_modules'], logLevel: 'error' })).outputFiles[0].text
const L = N + 'site/brand/logo/morphiq-'; const svg = (s) => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64'); const archivo = (f) => svg(fs.readFileSync(L + f + '.svg', 'utf8'))
const hoja = (c) => `<path d="M100 188C52 160 40 96 100 14c60 82 48 146 0 174z" fill="${c}"/><path d="M92 190C40 196 8 158 14 92c50 8 80 46 78 98zM108 190c52 6 84-32 78-98-50 8-80 46-78 98z" fill="${c}" opacity=".62"/>`
const flama = (c) => `<path d="M104 10c10 44 62 62 62 118 0 38-30 62-66 62s-66-24-66-60c0-34 26-46 32-78 14 8 22 20 24 36 12-20 18-44 14-78z" fill="${c}"/><circle cx="100" cy="142" r="22" fill="#2a0c14"/>`
const dibujo = (d) => svg(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 200 200">${d}</svg>`)
const MARCAS = {
  morphiq: { marca: { logo: archivo('full-oscuro-sin-fondo'), tinta: archivo('ticket-una-tinta-icon'), direccion: 'Orizaba 118, Roma Norte' } },
  maiz: { marca: { logo: dibujo(hoja('#ffd451')), tinta: dibujo(hoja('#17131f')), nombre: 'Fonda Maíz', direccion: 'Reforma 24, Puebla', letrero: '#1f4a2e', letras: '#fff3c9' }, tono: { zoclo: '#8fb52a', silla: '#f3c231', pintura: '#cdf24b', mandiles: ['#1f4a2e', '#f3c231', '#b79bff'], cocina: '#5f8a3a' } },
  lumbre: { marca: { logo: dibujo(flama('#ff8f45')), tinta: dibujo(flama('#17131f').replace('#2a0c14', '#fffefa')), nombre: 'La Lumbre', direccion: 'Morelos 310, Oaxaca', letrero: '#2a0c14', letras: '#ffe4cf' }, tono: { zoclo: '#c22a63', silla: '#ff7a2f', pintura: '#ff4d92', mandiles: ['#2a0c14', '#ff7a2f', '#c22a63'], cocina: '#a3283c' } },
}
const letra = fs.readFileSync(N + 'site/fonts/geist.woff2').toString('base64')
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('consola', m.text().slice(0, 200)))
await p.setContent(`<style>@font-face{font-family:Geist;src:url(data:font/woff2;base64,${letra});font-weight:100 900}</style><body style="font-family:Geist">a</body>`); await p.addScriptTag({ content: js })
for (const { nombre, de = 'morphiq', ...o } of tomas) { const t = Date.now(); const r = await p.evaluate((k) => window.foto(k), { ...MARCAS[de], ...o }); fs.writeFileSync(`${nombre}.png`, Buffer.from(r.img.split(',')[1], 'base64')); fs.writeFileSync(`${nombre}.json`, JSON.stringify(r.anclas)); console.log(nombre, Date.now() - t, 'ms') }
await b.close()
