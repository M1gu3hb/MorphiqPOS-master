// «El día» con el motor: las cifras son las del reporte, las horas van en el reloj del negocio, y lo que no se sabe no se
// inventa ni sale en ceros. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { pathToFileURL } from 'node:url'

import { build } from 'esbuild'

import { conGanchos, piezas, SRC, texto } from './pantalla-viva.mjs'

const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, construct: () => nada, set: () => true })
const TODAS = ['Venta', 'Fichas', 'TicketPromedio', 'MesasAhora', 'ComandaAMesa', 'Meta', 'ContraAyer', 'Platillos', 'Propinas', 'Semana', 'Turno', 'MapaSalon', 'Titular', 'Contra', 'SinElDia', 'Espera']
let dir, m
before(async () => {
  Object.assign(globalThis, { VISTA: null, META: 0, MESAS: [], SOLO_VE: false, document: nada, window: globalThis, innerWidth: 1280, innerHeight: 860, location: { pathname: '/morphiqpos', search: '', hash: '' }, history: nada, matchMedia: () => nada, removeEventListener() {}, addEventListener() {} })
  globalThis.localStorage = globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  dir = await mkdtemp(path.join(os.tmpdir(), 'el-dia-'))
  const contents = `import { vivir } from 'react'; import Dia from '~/routes/dashboard'; export { traducirDia, enSuReloj } from '~/site/datos/traducir-dia'; export { rayasDeHoras, rayasDeVenta } from '~/data/dia'; export const abrir = () => vivir(Dia, ${JSON.stringify(TODAS)})`
  const cambia = {
    '~/site/negocio-vivo': "import { useNegocio as suyo } from 'de-verdad'; export const useNegocio = () => ({ ...suyo(), metaDia: globalThis.META })",
    '~/site/datos/dia-vivo': 'export const diaDelMotor = { useElDia: () => globalThis.VISTA }',
    '~/site/datos/puestos': 'export const useSoloLaVe = () => globalThis.SOLO_VE',
    '~/site/sesion': 'export const useSesion = () => ({ mesas: globalThis.MESAS })',
  }
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', keepNames: true, outfile: path.join(dir, 'm.mjs'), define: { __MOTOR__: 'true' }, alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [conGanchos(cambia)], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as __c } from 'node:module'; const require = __c(import.meta.url)" } })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))

// ─── Tres reportes como los contesta el servidor. Es jueves 4 de marzo de 2027, 19:40 ────────────────────────────────────

const HOY = '2027-03-04'
const dias = (cuantos, hasta = HOY) => Array.from({ length: cuantos }, (_, j) => new Date(Date.parse(hasta) - (cuantos - 1 - j) * 86_400_000).toISOString().slice(0, 10))
const reporte = ({ desde = HOY, hasta = HOY, ventas = [0], antes = ventas.map(() => 0), meseros = [], platillos = [], formas = [], ...mas } = {}) => ({
  desde, hasta, noSeCobro: [], meseros, platillos, formas,
  dias: dias(ventas.length, hasta).map((dia, j) => ({ dia, ventaCentavos: ventas[j], antesCentavos: antes[j] })), ...mas,
})
const horas = (suyas = {}, mas = {}) => ({
  zona: 'America/Mexico_City', cambiaALas: 5, antesAEstaHoraCentavos: 0, enMesa: { cuentas: 0, personas: 0 }, estanciaMinutos: null, comanda: null, tardeMinutos: 15,
  horas: Object.entries(suyas).map(([hora, ventaCentavos]) => ({ hora: Number(hora), ventaCentavos })).sort((a, b) => ((a.hora + 19) % 24) - ((b.hora + 19) % 24)), ...mas,
})
const mesero = (nombre, mesas, ventaCentavos, propinaCentavos) => ({ nombre, mesas, ventaCentavos, propinaCentavos })
const platillo = (nombre, vendidos, ventaCentavos) => ({ nombre, seccion: 'Brasa', vendidos, ventaCentavos, insumosCentavos: null })
const SIN_COSTUMBRE = { cuentas: Array.from({ length: 7 }, () => ({ cobradas: 0, antes: 0 })), unDiaComoHoy: null, salon: null }
const ahora = '2027-03-05T01:40:00.000Z'
const vacios = (a = ahora) => ({
  hoy: reporte({ ahora: a, horas: horas() }),
  ayer: reporte({ desde: '2027-03-03', hasta: '2027-03-03', ahora: a, horas: horas({}, { antesAEstaHoraCentavos: null }) }),
  semana: reporte({ ventas: [0, 0, 0, 0, 0, 0, 0], costumbre: SIN_COSTUMBRE }),
})
const conVentas = () => ({
  hoy: reporte({
    ahora, ventas: [100_050], antes: [80_000],
    meseros: [mesero('Itzel Ramírez', 2, 60_050, 5_000), mesero('Ramiro Cárdenas', 1, 40_000, 7_525)],
    platillos: [platillo('Tuétano asado', 2, 90_000), platillo('Agua de jamaica', 5, 10_050)],
    horas: horas({ 13: 60_050, 19: 40_000 }, { antesAEstaHoraCentavos: 50_000, enMesa: { cuentas: 2, personas: 5 }, estanciaMinutos: 47.6, comanda: { segundos: 719.6 } }),
  }),
  ayer: reporte({
    desde: '2027-03-03', hasta: '2027-03-03', ahora, ventas: [90_000], antes: [100_000], meseros: [mesero('Itzel Ramírez', 3, 90_000, 0)],
    horas: horas({ 14: 50_000, 21: 30_000, 1: 10_000 }, { antesAEstaHoraCentavos: null }),
  }),
  semana: reporte({
    ventas: [0, 30_000, 0, 0, 20_000, 90_000, 99_000], antes: [0, 0, 0, 0, 0, 0, 80_000], formas: [{ forma: 'efectivo', montoCentavos: 75_000 }, { forma: 'tarjeta', montoCentavos: 25_000 }],
    costumbre: {
      cuentas: [0, 3, 0, 0, 1, 3, 2].map((cobradas, j) => ({ cobradas, antes: j === 6 ? 4 : 0 })),
      unDiaComoHoy: { veces: 2, horas: [{ hora: 14, ventaCentavos: 9_999_999 }, { hora: 19, ventaCentavos: 30_000 }, { hora: 20, ventaCentavos: 12_000 }] },
      salon: { semanas: 3, horas: [{ dia: 4, hora: 19, lleno: 80 }, { dia: 5, hora: 0, lleno: 20 }] },
    },
  }),
})
const traduce = (r, horario = null) => m.traducirDia(r, horario)

test('las cifras de hoy son las del reporte, al centavo', () => {
  const { hoy, hora } = traduce(conVentas())
  assert.equal(hora, '19:40')
  assert.deepEqual([hoy.venta, hoy.tickets, hoy.propinas, hoy.comensales, hoy.referencia.venta], [1000.5, 3, 125.25, 5, 500])
  assert.equal(hoy.horas.filter((h) => !h.pronostico).reduce((t, h) => t + Math.round(h.venta * 100), 0), 100_050, 'las horas suman la venta')
  assert.deepEqual(hoy.gente, { por: 2.5, de: 'mesa' })
  assert.deepEqual(hoy.comanda, { minutos: 12, segundos: 0 }, '719.6 segundos no son 11:60')
  assert.equal(hoy.estancia, 48)
  assert.deepEqual(hoy.platillos.map((p) => [p.nombre, p.vendidos]), [['Agua de jamaica', 5], ['Tuétano asado', 2]], 'lo más pedido, no lo que más dejó')
  assert.deepEqual(hoy.deQuien.map((x) => [x.nombre, x.iniciales, x.propina, x.mesas]), [['Ramiro Cárdenas', 'RC', 75.25, 1], ['Itzel Ramírez', 'IR', 50, 2]])
})

test('el cierre estimado es lo que lleva y lo que falta de un día como hoy; lo que ya pasó no cuenta', () => {
  // De las 19 le queda un tercio, y toda la de las 20.
  assert.equal(traduce(conVentas()).hoy.cierreEstimado, 1000.5 + 100 + 120)
  const sinCostumbre = conVentas()
  sinCostumbre.semana.costumbre = { ...sinCostumbre.semana.costumbre, unDiaComoHoy: null }
  assert.equal(traduce(sinCostumbre).hoy.cierreEstimado, undefined)
})

test('las horas: de 9 a 22 si no hay horario, y las demás en que vendió; la madrugada va al final', () => {
  const { hoy, ayer, acumulado } = traduce(conVentas())
  assert.deepEqual(hoy.horas.map((h) => h.hora), [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1])
  assert.deepEqual(ayer.horas.map((h) => h.hora), hoy.horas.map((h) => h.hora), 'las mismas en los dos días')
  assert.deepEqual(hoy.horas.filter((h) => h.parcial).map((h) => h.hora), [19])
  assert.deepEqual(hoy.horas.filter((h) => h.pronostico).map((h) => h.venta), [120, 0, 0, 0, 0, 0])
  assert.deepEqual(acumulado.ayer.at(-1), { x: 26, y: 900, hora: '2:00' })
  assert.deepEqual(acumulado.hoy.at(-1), { x: 19 + 40 / 60, y: 1000.5, hora: '19:40' })
  assert.ok(acumulado.ayer.some((p) => p.x === 19 + 40 / 60 && p.y === 500), 'ayer a esta hora cae sobre su línea')
  assert.ok(acumulado.ayer.every((p, j, l) => !j || p.x > l[j - 1].x))
})

test('con horario, las suyas; y a la 1 de la mañana sigue siendo la noche de hoy', () => {
  const semana = Array.from({ length: 7 }, () => [{ desde: 18 * 60, hasta: 26 * 60 }])
  const r = vacios('2027-03-05T07:20:00.000Z')
  r.hoy.horas = horas({ 0: 5_000 })
  r.hoy.dias[0].ventaCentavos = 5_000
  const { hoy, hora } = traduce(r, { semana, cerrados: [], version: 1 })
  assert.equal(hora, '01:20')
  assert.deepEqual(hoy.horas.map((h) => h.hora), [18, 19, 20, 21, 22, 23, 0, 1])
  assert.equal(hoy.horas.find((h) => h.parcial).hora, 1)
  assert.equal(hoy.fecha, 'jueves 4 de marzo')
})

test('el reloj es el del negocio, no el de este aparato', () => {
  assert.deepEqual(m.enSuReloj(ahora, 'America/Tijuana'), { hora: 17, minuto: 40, texto: '17:40' })
  assert.equal(m.enSuReloj('2027-03-05T06:05:00.000Z', 'America/Mexico_City').texto, '00:05')
})

test('la semana termina en lo que hoy lleva, y el ticket promedio de cada día es el suyo', () => {
  const { semana, hoy, ayer, pagos } = traduce(conVentas())
  assert.deepEqual(semana.map((x) => x.dia), ['V', 'S', 'D', 'L', 'M', 'X', 'J'])
  assert.equal(semana.at(-1).venta, 1000.5, 'no los $990 de cuando se pidió la semana')
  assert.deepEqual(hoy.sieteTickets, [0, 100, 0, 0, 200, 300, 333.5])
  assert.deepEqual(ayer.sieteTickets, [200, 0, 100, 0, 0, 200, 300], 'el de hace siete, al principio')
  assert.deepEqual([hoy.ticketPromedioAntes, ayer.ticketPromedioAntes], [300, 200])
  assert.deepEqual(pagos, [{ metodo: 'Efectivo', parte: 0.75 }, { metodo: 'Tarjeta', parte: 0.25 }])
})

test('el salón: de lunes a domingo, y la medianoche después de las 23', () => {
  const { salon } = traduce(conVentas())
  assert.deepEqual(salon.horas, [19, 20, 21, 22, 23, 0])
  assert.deepEqual([salon.valores[3], salon.valores[4]], [[80, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 20]])
  assert.deepEqual([salon.semanas, salon.ahora], [3, { fila: 3, col: 0 }])
})

test('más de seis con propina: los demás se dicen juntos y no falta ni un centavo', () => {
  const r = conVentas()
  r.hoy.meseros = Array.from({ length: 9 }, (_, j) => mesero(`Persona ${j}`, 1, 1_000, 1_000 + j))
  const { hoy } = traduce(r)
  assert.deepEqual([hoy.deQuien.length, hoy.losDemas.cuantos], [6, 3])
  assert.equal(Math.round((hoy.deQuien.reduce((t, x) => t + x.propina, 0) + hoy.losDemas.propina) * 100), Math.round(hoy.propinas * 100))
})

test('las rayas de las gráficas caen en números redondos', () => {
  assert.deepEqual(m.rayasDeVenta(62_140), [0, 20_000, 40_000, 60_000])
  assert.deepEqual(m.rayasDeVenta(1_000.5), [0, 250, 500, 750])
  assert.deepEqual(m.rayasDeVenta(0), [0])
  assert.deepEqual(m.rayasDeHoras([{ x: 9 }, { x: 23 }]), [9, 12, 15, 18, 21])
})

// ─── Lo que dice la pantalla ────────────────────────────────────────────────

function dice(reportes, { meta = 0, mesas = [], soloVe = false, porque, abierto = null } = {}) {
  Object.assign(globalThis, { META: meta * 100, MESAS: mesas, SOLO_VE: soloVe, VISTA: { dia: reportes && traduce(reportes), porque, abierto, reintentar: () => globalThis.TOCO++ } })
  const arbol = m.abrir().arbol()
  const suyas = piezas(arbol).filter((e) => typeof e.type === 'function' || typeof e.type === 'string')
  return { arbol, suyas, todo: suyas.map((e) => [texto(e.props.children), e.props.etiqueta, e.props.vacia].filter((x) => typeof x === 'string').join(' ')).join(' ').replace(/\s+/g, ' ') }
}
const DE_MUESTRA = /MorphiqPOS|Roma Norte|47,386|62,140|65,000|rib eye|Emiliano|Paola|NaN|Infinity|undefined|null/

test('un día con ventas: el titular, la venta y de quién son las propinas; nada del ejemplo', () => {
  const { todo } = dice(conVentas(), { meta: 1_100 })
  assert.match(todo, /Vas 100\.1\s% arriba de ayer/)
  assert.match(todo, /Cierre estimado \$1,221/)
  assert.match(todo, /Va a llegar con un cierre de/)
  assert.match(todo, /A las 19:40 llevas \$1,001; ayer a esta hora, \$500/)
  assert.match(todo, /promedio de las últimas 3 semanas/)
  assert.doesNotMatch(todo, /Metas del turno/, 'nadie las guarda')
  assert.doesNotMatch(todo, DE_MUESTRA)
})

test('un negocio que apenas abre: lo dice con palabras, sin ceros ni las tarjetas de más', () => {
  const { todo, suyas } = dice(vacios(), { mesas: [{ n: 1, estado: 'libre' }] })
  assert.match(todo, /Todavía no hay ventas hoy/)
  assert.match(todo, /Con la primera cuenta que cobres/)
  assert.match(todo, /1 libre/)
  assert.match(todo, /Dile cuánto quieres vender al día/)
  assert.doesNotMatch(todo, /\$0|Ticket promedio|Últimos 7 días|por cobrar/)
  // «Mesas ahora» y la meta van una sobre otra: si la meta pidiera sus columnas, las mesas quedarían en una rendija.
  assert.ok(!suyas.some((e) => e.props.hueco === 'lg:col-span-4'))
  assert.doesNotMatch(todo, DE_MUESTRA)
})

test('la mañana de un día cualquiera: hoy sin ventas y ayer con ellas', () => {
  const r = conVentas()
  r.hoy = vacios('2027-03-04T14:00:00.000Z').hoy
  const { todo } = dice(r, { meta: 1_100 })
  assert.match(todo, /Todavía no hay ventas hoy/)
  assert.match(todo, /Sale con la primera cuenta que cobres/)
  assert.doesNotMatch(todo, /100\.0\s% abajo/)
  assert.doesNotMatch(todo, DE_MUESTRA)
})

test('si se devolvió más de lo que se vendió, tampoco truena', () => {
  const r = conVentas()
  r.hoy = reporte({ ahora, ventas: [-5_000], horas: horas({ 13: -5_000 }) })
  assert.doesNotMatch(dice(r, { meta: 1_100 }).todo, DE_MUESTRA)
})

test('sin meta, a quien la puede poner se le lleva; al gerente de turno se le dice quién', () => {
  assert.match(dice(conVentas()).todo, /Poner la meta/)
  const { todo } = dice(conVentas(), { soloVe: true })
  assert.match(todo, /La pone la dueña o la administración/)
  assert.doesNotMatch(todo, /Poner la meta/)
})

test('quien cuenta su caja a ciegas no ve cómo se pagó la semana hasta contarla', () => {
  const r = conVentas()
  r.semana.formas = []
  assert.match(dice(r).todo, /Se ve al contar la caja/)
})

test('mientras llega lo dice; si no llega, por qué, y se vuelve a pedir', () => {
  assert.match(dice(null).todo, /Trayendo el día…/)
  globalThis.TOCO = 0
  const { todo, suyas } = dice(null, { porque: 'No hay conexión.' })
  assert.match(todo, /No hay conexión\..*Reintentar/)
  suyas.find((e) => e.props.onClick && texto(e.props.children).includes('Reintentar')).props.onClick()
  assert.equal(globalThis.TOCO, 1)
})

test('abierto o cerrado sólo si el negocio puso sus horas', () => {
  assert.match(dice(conVentas(), { abierto: true }).todo, /Abierto/)
  assert.match(dice(conVentas(), { abierto: false }).todo, /Cerrado/)
  assert.doesNotMatch(dice(conVentas()).todo, /Abierto|Cerrado/)
})
