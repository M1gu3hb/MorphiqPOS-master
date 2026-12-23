// Las cajas del negocio y sus turnos: cuáles hay, con cuánto abren, en cuál cobra este aparato, qué pasa al traer una de
// otro aparato (y al deshacerlo), y que lo cobrado en una nunca se cuente en otra. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
let dir, m
/** Lo poco del navegador que se lee al abrir la página: sin nada guardado. */
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
globalThis.document ??= nada
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} }
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'cajas-'))
  const contents = `export * from '~/data/cajas'; export * from '~/data/caja'; export * from '~/site/datos/estado'; export * from '~/site/datos/memoria'; export { poses, apiladas, ALTO } from '~/maqueta/cajones-lugares'; export { cuantosDe, MAX_BILLETES, MAX_MONEDAS } from '~/maqueta/cajones-pintado'; export { FONDOS_DIBUJADOS, LETRAS, LIENZO, PIEZAS } from '~/maqueta/cajas-sitios'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'error' })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(() => void m.ponerCajaDeEjemplo('cerrada'))

const HOY = new Date(2026, 11, 22, 19, 40)
const cobra = (total, metodo = 'efectivo', folio = m.folioNuevo(m.sesion())) => {
  m.registrarPago({ folio, mesa: 1, metodo, total, propina: 0 })
  return folio
}
const efectivo = () => m.cobradoCon(m.sesion(), 'efectivo')
/** Lo que no debe cambiar cuando algo se deshace. */
const loDeCaja = ({ turno, turnoPrevio, fondoDejado, movimientos, aqui, otras } = m.sesion()) => structuredClone({ turno, turnoPrevio, fondoDejado, movimientos, aqui, otras })

test('lo guardado se lee sólo si sirve, y siempre queda al menos una caja', () => {
  const fabrica = m.CAJAS_DE_FABRICA
  for (const mal of [null, 3, 'x', [], {}, { cajas: [] }, { cajas: [{ id: '', nombre: 'A', color: '#112233' }, { id: 'b', nombre: '  ', color: '#112233' }, { id: 'c', nombre: 'C', color: 'red' }, null] }]) assert.deepEqual(m.leerCajas(mal), fabrica)
  const una = { id: 'x', nombre: 'Única', color: '#112233' }
  // Así se guardaban antes de P05: el monto en pesos y sin reglas.
  assert.deepEqual(m.leerCajas({ cajas: [una, { ...una, nombre: 'Repetida' }], monto: 1500 }), { ...fabrica, cajas: [una], montoCentavos: 150_000 })
  for (const monto of [0, -5, NaN, Infinity, '2000', m.TOPE_FONDO + 1]) assert.equal(m.leerCajas({ monto }).montoCentavos, fabrica.montoCentavos, String(monto))
})

test('las cantidades a un toque siempre traen la del negocio, en orden y sin repetir', () => {
  for (const monto of [1, 500, 1000, 1500, 2000, 2500, 3000, 8000, m.TOPE_FONDO]) {
    const tres = m.montosDe(monto)
    assert.equal(tres.length, 3)
    assert.ok(tres.includes(monto), `falta ${monto}`)
    assert.deepEqual([...tres], [...new Set(tres)].sort((a, b) => a - b))
  }
})

test('el día que se quedó abierta se dice como lo diría la gente', () => {
  const de = (dia) => m.otroDia(dia, HOY)
  assert.deepEqual([de('2026-12-21').grande, de('2026-12-21').corto, de('2026-12-21').completo], ['Ayer', 'ayer', 'el lunes 21-12'])
  assert.deepEqual([de('2026-12-18').grande, de('2026-12-18').corto], ['Viernes', 'el viernes'])
  // Hace una semana exacta ya no se dice por su nombre: se confundiría con hoy.
  assert.deepEqual([de('2026-12-15').grande, de('2026-12-15').corto], ['15 dic', 'el 15 dic'])
  assert.deepEqual([...m.otroDia('2025-12-31', new Date(2026, 0, 1, 0, 5)).papel], ['31', 'DIC'])
  assert.equal(m.otroDia('2025-12-31', new Date(2026, 0, 1, 0, 5)).grande, 'Ayer')
  assert.equal(m.diaDe(new Date(2026, 0, 3)), '2026-01-03')
})

test('las iniciales salen del nombre, traiga lo que traiga', () => {
  assert.deepEqual(['Itzel Ramírez', ' ana ', 'José  de la Luz', ''].map(m.inicialesDe), ['IR', 'A', 'JD', ''])
})

test('cerrada no cobra; al abrir, cobra en la de este aparato', () => {
  assert.equal(m.sesion().turno, null)
  assert.equal(m.cajaQueCobra(m.sesion()), null)
  m.abrirTurno(2000, 'Ana Prueba')
  assert.equal(m.cajaQueCobra(m.sesion()), m.sesion().aqui)
  assert.equal(m.sesion().turno.fondo, 2000)
  assert.equal(efectivo(), 0)
})

test('las que tienen otros aparatos no cobran aquí', () => {
  const s = m.sesion()
  const ajenas = Object.entries(s.otras).filter(([, c]) => c.donde)
  assert.ok(ajenas.length > 0)
  assert.equal(m.cajaQueCobra(s), null)
})

test('la que se quedó abierta de otro día no cobra hasta su corte; otra caja sí', () => {
  m.ponerCajaDeEjemplo('ayer')
  assert.ok(m.sesion().turno.dia)
  assert.equal(m.cajaQueCobra(m.sesion()), null)
  const vieja = m.sesion().aqui
  const otra = m.CAJAS_DE_FABRICA.cajas.find((c) => c.id !== vieja).id
  m.usarCaja(otra)
  m.abrirTurno(500, 'Ana Prueba')
  assert.equal(m.cajaQueCobra(m.sesion()), otra)
  // La de ayer sigue como estaba, esperando su corte, y volver a ella no la deja cobrar.
  assert.ok(m.cajaDe(m.sesion(), vieja).turno.dia)
  m.usarCaja(vieja)
  assert.ok(m.sesion().turno.dia)
  assert.equal(m.cajaQueCobra(m.sesion()), otra)
})

test('cada caja guarda lo suyo: lo cobrado en una no se ve en la otra', () => {
  const [a, b] = m.CAJAS_DE_FABRICA.cajas.map((c) => c.id).filter((id) => !m.cajaDe(m.sesion(), id).donde)
  m.usarCaja(a)
  m.abrirTurno(1000, 'Ana Prueba')
  cobra(350)
  m.registrarMovimiento('Hielo', -80)
  m.usarCaja(b)
  assert.equal(m.sesion().movimientos.length, 0)
  m.abrirTurno(2000, 'Beto Prueba')
  cobra(99.5)
  assert.equal(efectivo(), 99.5)
  m.usarCaja(a)
  assert.equal(efectivo(), 350)
  assert.equal(m.sesion().turno.fondo, 1000)
  assert.equal(m.sesion().movimientos[0].monto, -80)
  assert.notEqual(m.cajaDe(m.sesion(), a).turno.folio, m.cajaDe(m.sesion(), b).turno.folio)
})

test('un turno nuevo empieza en cero: no arrastra lo del anterior', () => {
  m.abrirTurno(1000, 'Ana Prueba')
  cobra(700)
  const folio = m.sesion().turno.folio
  m.cerrarTurno(1500)
  // Recién cerrado, el corte todavía muestra lo suyo.
  assert.equal(efectivo(), 700)
  assert.equal(m.sesion().fondoDejado, 1500)
  m.abrirTurno(1500, 'Beto Prueba')
  assert.notEqual(m.sesion().turno.folio, folio)
  assert.equal(efectivo(), 0)
  assert.equal(m.sesion().movimientos.length, 0)
})

test('al reiniciar la caja de la demostración, el turno nuevo no hereda lo que se cobró antes', () => {
  m.abrirTurno(1000, 'Ana Prueba')
  cobra(410)
  m.ponerCajaDeEjemplo('cerrada')
  m.abrirTurno(1000, 'Ana Prueba')
  assert.equal(efectivo(), 0)
})

test('reabrir regresa el mismo turno con lo que llevaba', () => {
  m.abrirTurno(1000, 'Ana Prueba')
  cobra(120)
  const antes = structuredClone(m.sesion().turno)
  m.cerrarTurno(1000)
  m.reabrirTurno()
  assert.deepEqual(m.sesion().turno, antes)
  assert.equal(efectivo(), 120)
})

test('ningún folio de corte se repite, se abra en la caja que se abra', () => {
  const abiertos = () => m.CAJAS_DE_FABRICA.cajas.map((c) => m.cajaDe(m.sesion(), c.id).turno?.folio).filter(Boolean)
  for (const c of m.CAJAS_DE_FABRICA.cajas) {
    if (m.cajaDe(m.sesion(), c.id).turno) continue
    m.usarCaja(c.id)
    m.abrirTurno(1000, 'Ana Prueba')
  }
  assert.equal(abiertos().length, m.CAJAS_DE_FABRICA.cajas.length)
  assert.equal(new Set(abiertos()).size, abiertos().length)
})

test('traer una caja la trae con su dueño, su fondo y su hora; deshacer deja todo igual', () => {
  const antes = loDeCaja()
  const [id, ajena] = Object.entries(m.sesion().otras).find(([, c]) => c.donde)
  const deshacer = m.traerCaja(id)
  assert.equal(typeof deshacer, 'function')
  assert.equal(m.sesion().aqui, id)
  assert.deepEqual(m.sesion().turno, ajena.turno)
  assert.equal(m.cajaQueCobra(m.sesion()), id)
  assert.equal('donde' in m.sesion(), false)
  deshacer()
  const { otras, ...resto } = loDeCaja()
  assert.deepEqual(otras[id], antes.otras[id])
  assert.deepEqual(resto, (({ otras: _, ...r }) => r)(antes))
  assert.equal(m.cajaQueCobra(m.sesion()), null)
})

test('traer también se puede cuando todas están en otros aparatos, y deshacerlo', () => {
  m.ponerCajaDeEjemplo('ocupadas')
  assert.equal(m.sesion().aqui, null)
  const antes = loDeCaja()
  const id = Object.keys(m.sesion().otras)[1]
  const deshacer = m.traerCaja(id)
  assert.equal(m.cajaQueCobra(m.sesion()), id)
  deshacer()
  assert.deepEqual({ ...loDeCaja(), fondoDejado: null }, { ...antes, fondoDejado: null })
})

test('con una caja ya abierta aquí no se trae otra: serían dos en un mismo cajón', () => {
  m.abrirTurno(1000, 'Ana Prueba')
  const antes = loDeCaja()
  const [id] = Object.entries(m.sesion().otras).find(([, c]) => c.donde)
  assert.equal(m.traerCaja(id), null)
  assert.deepEqual(loDeCaja(), antes)
})

test('no se trae una que ya está aquí, ni una libre, ni una que no existe', () => {
  const libre = m.CAJAS_DE_FABRICA.cajas.find((c) => c.id !== m.sesion().aqui && !m.sesion().otras[c.id]?.turno).id
  const antes = loDeCaja()
  for (const id of [m.sesion().aqui, libre, 'no-existe']) assert.equal(m.traerCaja(id), null, id)
  assert.deepEqual(loDeCaja(), antes)
})

test('deshacer ya no hace nada si en este aparato ya se puso otra caja', () => {
  const [id] = Object.entries(m.sesion().otras).find(([, c]) => c.donde)
  const deshacer = m.traerCaja(id)
  const otra = m.CAJAS_DE_FABRICA.cajas.find((c) => c.id !== id && !m.sesion().otras[c.id]?.donde).id
  m.usarCaja(otra)
  const antes = loDeCaja()
  deshacer()
  assert.deepEqual(loDeCaja(), antes)
})

test('en el mostrador, la pila nunca pasa del alto de cuatro y ninguna caja se encima con otra', () => {
  for (let n = 1; n <= 12; n++) {
    const pila = Array.from({ length: n }, (_, i) => ({ id: `c${i}`, nombre: `${i}`, color: '#112233' }))
    const { cajas } = m.poses({ aqui: null, pila })
    assert.equal(cajas.size, n)
    const suyas = pila.map((c) => cajas.get(c.id))
    assert.ok(suyas[0].y + m.ALTO * suyas[0].k <= m.poses({ aqui: null, pila: pila.slice(0, 1) }).cajas.get('c0').k * (m.ALTO + 0.03) * 4 + 1e-9, `${n} cajas`)
    suyas.slice(1).forEach((abajo, i) => assert.ok(suyas[i].y >= abajo.y + m.ALTO * abajo.k - 1e-9, `${n} cajas: la ${i} se encima`))
  }
})

test('el dinero del cajón crece con el fondo y nunca se sale', () => {
  for (let i = 0; i < 5; i++) {
    let antes = { billetes: 0, monedas: 0 }
    for (const fondo of [0, 1, 250, 1000, 2000, 5000, 20_000, m.TOPE_FONDO]) {
      const { billetes, monedas } = m.cuantosDe(fondo, i)
      assert.ok(billetes >= antes.billetes && billetes <= m.MAX_BILLETES && monedas >= antes.monedas && monedas <= m.MAX_MONEDAS, `${fondo} en el ${i}`)
      antes = { billetes, monedas }
    }
  }
})

test('la versión ligera tiene todas sus piezas, y caben en su lienzo', () => {
  const [W, H] = m.LIENZO
  const cajones = ['p0', 'p1', 'p2', 'p3', 'cerrada', 'abierta', 'ayer']
  const piden = [...cajones.flatMap((c) => [`${c}-traje`, `${c}-detalle`, `${c}-llave`]), ...m.FONDOS_DIBUJADOS.map((f) => `dinero-${f}`), 'mesa', 'rollo', 'viva', 'apagada', ...['sin', 'cerrada', 'abierta', 'ayer', 1, 2, 3, 4].map((s) => `sombra-${s}`)]
  for (const nombre of piden) {
    const p = m.PIEZAS[nombre]
    assert.ok(p, `falta ${nombre}`)
    const [, , w, h, x, y] = p
    assert.ok(w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= W && y + h <= H, nombre)
  }
  for (const c of cajones) assert.ok(m.LETRAS[c].rotulo && m.LETRAS[c].ficha, c)
  assert.ok(m.LETRAS.ayer.fecha)
})

test('deshacer un movimiento anota el contrario en su caja, aunque ya se esté en otra', () => {
  m.usarCaja('barra')
  m.abrirTurno(1000, 'Maydana')
  const id = m.registrarMovimiento('Hielo', -200)
  m.registrarMovimiento('Cambio', 50)
  m.usarCaja('llevar')
  assert.equal(m.deshacerMovimiento(id), true)
  assert.deepEqual(m.cajaDe(m.sesion(), 'barra').movimientos.map((x) => [x.concepto, x.monto]), [['Hielo', -200], ['Cambio', 50], ['Se deshizo: Hielo', 200]])
  assert.equal(m.deshacerMovimiento(id), false)
})

test('un movimiento de un turno ya cerrado no se deshace: ya salió en su corte', () => {
  m.usarCaja('barra')
  m.abrirTurno(1000, 'Maydana')
  const id = m.registrarMovimiento('Hielo', -200)
  m.cerrarTurno(1000)
  const antes = m.sesion()
  assert.equal(m.deshacerMovimiento(id), false)
  assert.equal(m.sesion(), antes)
})
