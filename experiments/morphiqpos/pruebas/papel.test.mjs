// El papel: con los ajustes de fábrica sale igual que siempre; lo que se quita deja de salir en las cuatro versiones
// (pantalla, térmica, HTML y texto), y el folio nunca baja. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.join(AQUI, '..', 'src')
let dir, m, guardado
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'papel-'))
  const contents = `export * from '~/data/papel'; export { SIN_IVA } from '~/data/iva'; import { guardarVenta, ventaGuardada } from '~/site/venta-guardada'; export const ponerIva = (iva) => guardarVenta({ ...ventaGuardada(), iva }); export * from '~/ui/papeles'; export { Hoja } from '~/ui/escpos'; export { textoDeTicket } from '~/site/compartir'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, define: { 'process.env.NODE_ENV': '"test"' }, logLevel: 'error', plugins: [{ name: 'crudo', setup(b) { b.onResolve({ filter: /^raw:|\?raw$/ }, (a) => ({ path: a.path, namespace: 'crudo' })); b.onLoad({ filter: /.*/, namespace: 'crudo' }, () => ({ contents: 'export default ""' })) } }] })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
  guardado = JSON.parse(await readFile(path.join(AQUI, 'papel-de-siempre.json'), 'utf8'))
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(() => (m.ponerAjustesPapel(m.DE_FABRICA), m.ponerIva(m.SIN_IVA)))

const LLENO = { folio: 'MP-4181', mesa: 7, mesero: 'Itzel', fecha: '22/12/2026 19:40', lineas: [{ cant: 12, nombre: 'Tacos al pastor con piña y cebolla morada', total: 936 }, { cant: 1, nombre: 'Agua de jamaica', total: 42 }], subtotal: 758.45, iva: 121.35, ivaPuntos: 1600, propina: 88, propinaPct: 0.1, total: 968, pago: { metodo: 'Tarjeta' }, cambio: 32, descuento: { nombre: 'cortesía', monto: 98 }, cliente: 'Renata' }
const CORTE = { caja: 'Caja 1', cajera: 'Miguel Solís', entrega: 'Maydana Herrera', fecha: '22/12/2026', desde: '13:00', hasta: '19:40', tickets: 41, contado: 6240, diferencia: -20, deposito: 5240, fondo: 1000, venta: 21860, folio: 'MP-C-0213' }
const sinClave = (p) => p.map(({ clave, ...x }) => x)
const bytes = (p, columnas) => Buffer.from(new m.Hoja(p, { columnas }).bytes()).toString('base64')
const deHoy = () => ({ ticket: sinClave(m.partesDeTicket(LLENO)), copia: sinClave(m.partesDeTicket(LLENO, { copia: true })), muestra: sinClave(m.partesDeTicket(m.ticketDeMuestra())), corte: sinClave(m.partesDeCorte(CORTE)), b48: bytes(m.partesDeTicket(LLENO), 48), b32: bytes(m.partesDeTicket(LLENO), 32), corte48: bytes(m.partesDeCorte(CORTE), 48), texto: m.textoDeTicket(LLENO) })

test('con el IVA encendido, el papel sale igual que siempre', () => {
  m.ponerIva({ puntosBase: 1600, incluido: true })
  assert.deepEqual(deHoy(), guardado)
  assert.ok(m.partesDeTicket({ ...LLENO, ivaPuntos: undefined }).some((p) => p.nombre === 'IVA'), 'sin saber de cuánto fue, sólo «IVA»')
})

test('de fábrica sale lo mismo, sin los dos renglones del IVA', () => {
  const muestra = guardado.muestra.filter((p) => p.nombre !== 'Subtotal' && !p.nombre?.startsWith('IVA'))
  assert.equal(guardado.muestra.length - muestra.length, 2)
  assert.deepEqual(deHoy(), { ...guardado, muestra })
})

test('un renglón que se quita deja de salir en todas las versiones', () => {
  m.ponerAjustesPapel({ ...m.DE_FABRICA, fuera: { ...m.DE_FABRICA.fuera, ticket: ['atendio', 'qr', 'desglose'] } })
  const p = m.partesDeTicket(LLENO)
  assert.ok(!p.some((x) => x.tipo === 'qr' || x.nombre === 'Subtotal' || x.nombre?.startsWith('IVA') || x.texto?.includes('Itzel')))
  assert.ok(!m.textoDeTicket(LLENO).includes('Itzel'))
  assert.ok(!Buffer.from(new m.Hoja(p, { columnas: 48 }).bytes()).toString('latin1').includes('Itzel'))
  assert.ok(p.some((x) => x.texto === 'Orizaba 118'), 'lo que se pone sí sale')
})

test('mesa, fecha, platillos y total no se pueden quitar', () => {
  m.ponerAjustesPapel({ ...m.DE_FABRICA, fuera: { ...m.DE_FABRICA.fuera, ticket: Object.keys(m.RENGLONES) } })
  const p = m.partesDeTicket(LLENO)
  assert.ok(p.some((x) => x.texto?.includes('Mesa 7')) && p.some((x) => x.texto === LLENO.fecha) && p.some((x) => x.tipo === 'total'))
  assert.equal(p.filter((x) => x.tipo === 'platillo').length, 2)
})

test('el papel dice cómo se llamaba la mesa al cobrarla', () => {
  const p = m.partesDeTicket({ ...LLENO, lugar: 'Privado' })
  assert.ok(p.some((x) => x.texto === 'Privado · Orden MP-4181') && !p.some((x) => x.texto?.includes('Mesa 7')))
  assert.equal(m.partesDeComanda({ mesa: 7, lugar: 'Privado', orden: '1', hora: '19:40', lineas: [] })[0].texto, 'Privado')
})

test('quitar algo del ticket no toca la precuenta ni el corte', () => {
  const antes = m.partesDeCorte(CORTE)
  m.ponerAjustesPapel({ ...m.DE_FABRICA, fuera: { ...m.DE_FABRICA.fuera, ticket: ['logo'] } })
  assert.deepEqual(m.partesDeCorte(CORTE), antes)
  assert.ok(m.partesDePrecuenta(LLENO).some((x) => x.tipo === 'logo'))
})

test('la precuenta lo dice y no trae pago ni cambio', () => {
  const p = m.partesDePrecuenta(LLENO)
  assert.ok(p.some((x) => x.texto === 'PRECUENTA' && x.fuerte))
  assert.ok(!p.some((x) => x.nombre === 'Pago' || x.nombre === 'Cambio'))
})

test('la comanda no trae precios y su letra cabe en los dos rollos', () => {
  const p = m.partesDeComanda({ mesa: 7, orden: '0142', hora: '19:40', mesero: 'Itzel', lineas: [{ cant: 2, nombre: 'Tacos al pastor con piña y cebolla morada', nota: 'Sin cilantro' }] })
  assert.ok(!JSON.stringify(p).includes('$'))
  for (const columnas of [32, 48]) for (const r of new m.Hoja(p, { columnas }).lineas()) if (r.tipo === 'letras') assert.ok(r.izq.length <= (r.grande ? columnas / 2 : columnas), r.izq)
})

test('el día impreso dice aparte lo que se pagó al reservar; sin anticipos, ni lo menciona', () => {
  const cortes = [1, 2].map((n) => ({ caja: `Caja ${n}`, folio: `C-${n}`, venta: 100, propina: 0, diferencia: 0, debe: 0, tickets: 1 }))
  const dice = (anticipo) => m.partesDelDia(cortes, '25/12/2026', 3, anticipo).filter((p) => /Anticipos|^Venta$/.test(p.nombre)).map((p) => `${p.nombre} ${p.valor}`)
  assert.deepEqual(dice(50), ['Anticipos, fuera de caja 50.00', 'Venta $200.00'])
  assert.deepEqual(dice(), ['Venta $200.00'])
})

test('lo guardado que no sirve vuelve a lo de fábrica, y el folio nunca baja', () => {
  assert.deepEqual(m.leerAjustesPapel(null), m.DE_FABRICA)
  const r = m.leerAjustesPapel({ fuera: { ticket: ['logo', 'total', 5] }, copias: { ticket: 9, corte: 'x' }, mensaje: 'a'.repeat(200), folioDesde: -40, corteDesde: 1.5 })
  assert.deepEqual(r.fuera.ticket, ['logo'])
  assert.equal(r.copias.ticket, 3)
  assert.equal(r.copias.corte, 1)
  assert.equal(r.mensaje.length, m.LARGO_MENSAJE)
  assert.equal(r.folioDesde, 0)
  assert.equal(r.corteDesde, 0)
})

test('el número sigue del último que salió, y adelantarlo no lo repite', () => {
  assert.equal(m.siguienteNumero(['MP-4176', 'MP-4180', 'MP-4180'], 4176, 0), 4181)
  assert.equal(m.siguienteNumero([], 4176, 0), 4176)
  assert.equal(m.siguienteNumero(['MP-4180'], 4176, 5000), 5000)
  assert.equal(m.siguienteNumero(['MP-4180', 'MP-5000'], 4176, 5000), 5001)
  assert.equal(m.siguienteNumero(['MP-C-0214'], 214, 0), 215)
})
