// La prueba de la regla con que se acomodan las mesas (acomodo.ts). Uso, desde la raíz del repo:
//   node docs/pantallas/P06-salon/boceto/prueba-acomodo.mjs
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const aqui = fileURLToPath(new URL('.', import.meta.url))
const src = fileURLToPath(new URL('../../../../experiments/morphiqpos/src', import.meta.url))
const { outputFiles } = await build({
  stdin: { contents: `export * from './acomodo'; export { SALON_INICIAL } from '~/data/salon'`, resolveDir: aqui, loader: 'ts' },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  alias: { '~': src },
  logLevel: 'error',
})
const r = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
const REG = { salon: { x0: 1, y0: 1, x1: 60, y1: 62 }, terraza: { x0: 62, y0: 1, x1: 100, y1: 50 }, barra: { x0: 64, y0: 51, x1: 100, y1: 59 } }
const pinta = (ms, z) => r.filasDe(ms.filter((m) => m.zona === z)).map((f) => '   ' + f.y + ': ' + f.mesas.map((m) => `${m.n}@${m.x}(${m.w})`).join('  ')).join('\n')
let mal = 0; const ok = (t, c) => { if (!c) mal++; console.log(c ? 'bien ' : 'MAL  ', t) }
const sale = (ms, z) => ms.filter((m) => m.zona === z && (m.x - m.w / 2 < REG[z].x0 || m.x + m.w / 2 > REG[z].x1 || m.y - m.h / 2 < REG[z].y0 - .01)).map((m) => m.n)
for (const z of ['salon', 'terraza', 'barra']) {
  let ms = r.SALON_INICIAL; const hoy = r.sinPasillo(ms.filter((m) => m.zona === z)); console.log('\n==', z, r.laMasUsada(ms.filter((m) => m.zona === z)), 'hoy sin pasillo:', hoy.join(' ') || 'ninguna'); console.log(pinta(ms, z))
  let reg = REG[z]
  for (let n = 23; n < 30; n++) { const s = r.anadir(ms, z, n, reg); const movidas = s.mesas.filter((m) => { const a = ms.find((x) => x.n === m.n); return a && (a.x !== m.x || a.y !== m.y) }).map((m) => m.n); const q = s.mesas.at(-1); reg = { ...reg, y1: reg.y1 + s.crece }; const nuevos = r.sinPasillo(s.mesas.filter((m) => m.zona === z)).filter((p) => !hoy.includes(p)); ok(`+${n} en ${q.x},${q.y}  se recorren [${movidas}]  crece ${s.crece}  nuevos sin pasillo [${nuevos}]`, !nuevos.length); ms = s.mesas }
  const ac = r.acomodar(r.SALON_INICIAL, z, REG[z]); console.log(pinta(ac, z)); ok('acomodar deja pasillo', !r.sinPasillo(ac.filter((m) => m.zona === z)).length); ok('acomodar dos veces da lo mismo', JSON.stringify(r.acomodar(ac, z, REG[z])) === JSON.stringify(ac)); ok('no se salen ' + sale(ac, z), !sale(ac, z).length)
}
// Soltar en mil lugares: nunca encima.
let casos = 0, peor = 0
const base = r.acomodar(r.acomodar(r.acomodar(r.SALON_INICIAL, 'salon', REG.salon), 'terraza', REG.terraza), 'barra', REG.barra)
for (const z of ['salon', 'terraza']) for (const m of base.filter((a) => a.zona === z)) for (let x = REG[z].x0; x < REG[z].x1; x += 3.7) for (let y = REG[z].y0; y < REG[z].y1; y += 3.1) { const s = r.soltar(base, m.n, x, y, REG[z]).mesas.filter((a) => a.zona === z); casos++; if (r.sinPasillo(s).length || sale(s, z).length) peor++ }
ok(`soltar en ${casos} lugares: ${peor} quedan mal`, !peor)
// Desacomodar al azar y acomodar: vuelven las mismas filas, sin encimarse.
let semilla = 7; const azar = (d) => ((semilla = (semilla * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * d
for (const d of [2, 3, 4]) { let iguales = 0, feas = 0; for (let k = 0; k < 400; k++) for (const z of ['salon', 'terraza']) { const mov = base.map((m) => ({ ...m, x: m.x + azar(d), y: m.y + azar(d) })); const s = r.acomodar(mov, z, REG[z]); const f = (q) => JSON.stringify(r.filasDe(q.filter((m) => m.zona === z)).map((x) => x.mesas.map((m) => m.n))); if (f(s) === f(base)) iguales++; if (r.sinPasillo(s.filter((m) => m.zona === z)).length || sale(s, z).length) feas++ } ok(`desacomodadas hasta ${d} puntos: ${iguales} de 800 vuelven a sus filas, ${feas} quedan mal`, !feas && iguales > (d < 4 ? 780 : 600)) }
console.log(mal ? mal + ' mal' : 'todo bien')
