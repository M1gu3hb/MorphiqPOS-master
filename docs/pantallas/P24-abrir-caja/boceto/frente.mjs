// Dibuja el mostrador de frente y sin letras para la versión ligera, y apunta dónde va cada nombre.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
const B = 'D:/mpos-tmp/equipo/diseno/boceto'
const { build } = createRequire(B + '/package.json')('esbuild')
const { chromium } = createRequire('D:/MIS PROYECTOS/MORPHIQ POS/.work/par2/m/node_modules/.pnpm/playwright@1.63.0/node_modules/playwright/package.json')('playwright')
const src = B + '/experiments/morphiqpos/src', casos = process.argv.slice(2)
const contents = `import { montarMostrador } from '~/p24/cajones-vivos'; import { ESCENAS, DE_FRENTE } from '~/p24/casos'
let f; window.va = (caso, noche) => { f ??= montarMostrador(document.querySelector('canvas'), DE_FRENTE); f.vestir({ noche, ...ESCENAS[caso], enBlanco: true }); return { r: f.recuadros(), img: document.querySelector('canvas').toDataURL('image/webp', 0.86) } }`
const js = (await build({ stdin: { contents, resolveDir: src, loader: 'ts' }, bundle: true, write: false, format: 'iife', alias: { '~': src }, jsx: 'automatic', logLevel: 'error' })).outputFiles[0].text
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 900, height: 860 }, deviceScaleFactor: 1.5 }); p.on('pageerror', (e) => console.error('ERROR', e.message))
await p.setContent('<body style="margin:0"><canvas style="width:900px;height:860px"></canvas>'); await p.addScriptTag({ content: js })
const J = src + '/p24/recuadros.json', todo = JSON.parse(await readFile(J, 'utf8')), A = B + '/experiments/morphiqpos/assets/cajas'
await mkdir(A, { recursive: true })
for (const c of casos) for (const luz of ['dia', 'noche']) { const { r, img } = await p.evaluate((a) => window.va(...a), [c, luz === 'noche']); todo[c] = r; const buf = Buffer.from(img.split(',')[1], 'base64'); await writeFile(`${A}/${c}-${luz}.webp`, buf); console.log(c, luz, Math.round(buf.length / 1024) + ' KB') }
await writeFile(J, JSON.stringify(todo)); await b.close()
