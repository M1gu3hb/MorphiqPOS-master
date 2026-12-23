// Lo que debe haber en el cajón: el fondo, las ventas y las propinas en efectivo, y lo que entró o salió. La pantalla tiene que
// decir lo mismo que el corte del servidor (packages/domain/src/caja/corte.ts), al centavo, y decirlo igual en Corte, en
// Inicio y en el papel. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const REACT = createRequire(import.meta.url).resolve('react')
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
// Dibujar en texto, sin navegador: lo que se suscribe a la sesión la lee como está en ese momento, y lo que se teclea empieza
// en lo que diga `alEmpezar`.
const enTexto = {
  name: 'en-texto',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: `import R from ${JSON.stringify(REACT)}; export * from ${JSON.stringify(REACT)}; export default R; export const useSyncExternalStore = (s, f) => R.useSyncExternalStore(s, f, f); export const useState = (i) => R.useState(i === '' ? (globalThis.alEmpezar ?? i) : i)`, resolveDir: SRC }))
  },
}
let dir, serie = 0
before(async () => {
  globalThis.document = globalThis.window = nada
  dir = await mkdtemp(path.join(os.tmpdir(), 'cajon-corte-'))
  const contents = `export * from '~/site/sesion'; export * from '~/site/cobro'; export { ponerRegla } from '~/site/reglas-caja'
    export { CIFRAS_EJEMPLO, CONTEO_INICIAL, cuadra, TICKETS_EJEMPLO } from '~/data/caja'; export { DIAS } from '~/data/restaurante'; export { partesDeCorte } from '~/ui/papeles'
    export { calcularCorte } from '@morphiqpos/domain/caja'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'
    import Corte from '~/routes/corte'; import Inicio from '~/routes/inicio'
    export const corte = () => renderToStaticMarkup(createElement(Corte))
    export const inicio = () => renderToStaticMarkup(createElement(Inicio))`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))

const METODOS = ['efectivo', 'tarjeta', 'transferencia']
const CAJAS = ['barra', 'llevar']
const centavos = (x) => Math.round(x * 100) / 100
const dinero = (n) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const texto = (html) => html.replace(/<style.*?<\/style>/gs, ' ').replace(/<[^>]*role="img"[^>]*aria-label="([^"]*)"[^>]*>/g, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0|\u2060/g, ' ').replace(/\s+/g, ' ')

/** Una ventana nueva con la caja del ejemplo (la de hoy, ya con ventas) o con Barra recién abierta y en ceros. */
async function ventana(como) {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  const v = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`)
  if (como) v.ponerCajaDeEjemplo(como)
  if (como === 'cerrada') v.abrirTurno(2000, 'Ana Prueba')
  return v
}
const cuenta = (propina, partes = 1) => ({ propina, partes, modo: 'iguales', reparto: {} })
/** Cobra la parte que sigue de una mesa, como el botón de la pantalla. */
function cobra(v, mesa, metodo, como) {
  const c = v.cobroDe(v.sesion(), mesa, como)
  v.cobrarParte(mesa, c, metodo)
  if (c.ultima) v.cobrarMesa(mesa)
}
const cancela = (v, folio) => v.cancelarTicket(folio, { motivo: 'Cobro duplicado', quien: 'Ana', autorizo: 'Maydana' })
const porCobrar = (v) => v.sesion().mesas.filter((x) => x.estado !== 'limpiar' && v.consumoDe(v.sesion(), x.n) > 0).map((x) => x.n)

/** Lo mismo, como se lo daría el servidor a su corte: pagos, devoluciones y movimientos en centavos. */
const TIPO = { 'Pago a proveedor': 'gasto', 'Compra de emergencia': 'gasto', 'Retiro a la caja fuerte': 'retiro', 'Propinas pagadas': 'propina_entregada', 'Cambio en monedas': 'entrada_cambio', 'Reposición de fondo': 'deposito', 'Pago a proveedor (hielo)': 'gasto', 'Retiro parcial a la caja fuerte': 'retiro' }
const enCentavos = (n) => BigInt(Math.round(n * 100))
/** `guardada`: las propinas del equipo que dejó el corte anterior. Abren en el cajón, aparte del fondo. */
function delServidor(v, id, guardada = 0) {
  const s = v.sesion()
  const caja = v.cajaDe(s, id)
  const turno = caja.turno ?? caja.turnoPrevio
  const pago = (p) => ({ ordenId: p.folio, metodo: p.metodo, montoCentavos: enCentavos(p.total), propinaCentavos: enCentavos(p.propina) })
  const suyos = s.pagos.filter((p) => p.turno === turno.folio)
  // Lo que el turno del ejemplo ya traía cobrado: sus últimos tickets van dentro.
  const traia = turno.ejemplo ? METODOS.map((m) => pago({ folio: `ejemplo ${m}`, metodo: m, total: v.CIFRAS_EJEMPLO[turno.ejemplo].venta[m], propina: v.CIFRAS_EJEMPLO[turno.ejemplo].propinas[m] })) : []
  return v.calcularCorte({
    fondoCentavos: enCentavos(turno.fondo) + enCentavos(guardada),
    cobros: [...traia, ...suyos.filter((p) => !p.ejemplo).map(pago)],
    devoluciones: suyos.filter((p) => p.cancelado).map(pago),
    movimientos: caja.movimientos.map((x) => ({ tipo: TIPO[x.concepto], montoCentavos: enCentavos(x.monto), motivo: x.concepto })),
  })
}
const enPesos = (n) => Number(n) / 100
function comparar(v, id, paso, guardada = 0) {
  const s = v.sesion()
  const dice = v.cifrasDelTurno({ ...s, ...v.cajaDe(s, id), aqui: id })
  const suyo = delServidor(v, id, guardada)
  assert.deepEqual(
    { venta: dice.venta, propinas: dice.propinas, debeHaber: dice.debeHaber },
    {
      venta: Object.fromEntries(suyo.formasDePago.map((f) => [f.metodo, enPesos(f.ventaCentavos)])),
      propinas: Object.fromEntries(suyo.formasDePago.map((f) => [f.metodo, enPesos(f.propinaCentavos)])),
      debeHaber: enPesos(suyo.esperadoCentavos),
    },
    `${id}, ${paso}`,
  )
}
/** Lo que un corte deja apartado para el equipo: la propina en efectivo que sigue en ese cajón y se debe, hasta donde alcance lo contado. */
function seGuarda(v, id, contado, guardada = 0) {
  const efectivo = delServidor(v, id, guardada).formasDePago.find((f) => f.metodo === 'efectivo').propinaCentavos
  const entregada = v.cajaDe(v.sesion(), id).movimientos.reduce((t, x) => (x.concepto === 'Propinas pagadas' ? t - enCentavos(x.monto) : t), 0n)
  const menor = (a, b) => (a < b ? a : b)
  const enElCajon = menor(menor(enCentavos(guardada) + efectivo - entregada, enCentavos(v.propinaPorEntregar(v.sesion()))), enCentavos(contado))
  return enElCajon > 0n ? enPesos(enElCajon) : 0
}
/** Lo que dicen las pantallas de esta caja, letra por letra. */
function enPantalla(v, id, paso, guardada = 0) {
  const s = v.sesion()
  const { turno } = v.cajaDe(s, id)
  if (!turno || s.aqui !== id) return
  const suyo = delServidor(v, id, guardada)
  const renglon = (concepto) => enPesos(suyo.cajon.find((r) => r.concepto === concepto)?.montoCentavos ?? 0n)
  const corte = texto(v.corte())
  const debe = enPesos(suyo.esperadoCentavos)
  assert.ok(corte.includes(`Debe haber ${dinero(debe)}`), `${paso}: Corte no dice ${dinero(debe)}`)
  const { ventaCentavos, propinaCentavos } = suyo.formasDePago.find((f) => f.metodo === 'efectivo')
  assert.ok(corte.includes(`Ventas en efectivo + ${dinero(enPesos(ventaCentavos))}`) || ventaCentavos < 0n, `${paso}: las ventas en efectivo`)
  assert.equal(corte.includes(`Propinas en efectivo + ${dinero(enPesos(propinaCentavos))}`), propinaCentavos > 0n, `${paso}: el renglón de propinas`)
  assert.ok(texto(v.inicio()).includes(dinero(debe)), `${paso}: Inicio no dice ${dinero(debe)}`)
  assert.equal(renglon('fondo'), centavos(turno.fondo + guardada))
  assert.equal(corte.includes('Propinas de antes'), guardada > 0, `${paso}: el renglón de las propinas de antes`)
  assert.ok(!guardada || corte.includes(`Propinas de antes + ${dinero(guardada)}`), `${paso}: las propinas de antes`)
}

test('las cifras del ejemplo cuadran: las propinas por método suman las del día y al primer conteo le faltan cuatro pesos', async () => {
  const v = await ventana()
  const suma = (o) => centavos(Object.values(o).reduce((t, x) => t + x, 0))
  for (const dia of ['hoy', 'ayer']) {
    assert.equal(suma(v.CIFRAS_EJEMPLO[dia].propinas), v.DIAS[dia].propinas)
    assert.equal((v.CIFRAS_EJEMPLO[dia].propinas.efectivo * 2) % 1, 0, 'la moneda más chica es de cincuenta centavos')
    for (const m of METODOS) assert.ok(v.CIFRAS_EJEMPLO[dia].propinas[m] >= v.TICKETS_EJEMPLO.filter((t) => t.metodo === m).reduce((t, x) => t + x.propina, 0), 'las de sus tickets van dentro')
  }
  const contado = Object.entries(v.CONTEO_INICIAL).reduce((t, [valor, n]) => t + Number(valor) * n, 0)
  assert.equal(centavos(v.cifrasDelTurno(v.sesion()).debeHaber - contado), 4)
  comparar(v, 'barra', 'al abrir')
  enPantalla(v, 'barra', 'al abrir')
})

test('una propina en efectivo entra al cajón; con tarjeta o transferencia, no', async () => {
  const v = await ventana('cerrada')
  const [a, b, c] = porCobrar(v)
  cobra(v, a, 'tarjeta', cuenta({ modo: 'pct', valor: 15 }))
  cobra(v, b, 'transferencia', cuenta({ modo: 'pct', valor: 15 }))
  assert.equal(v.cifrasDelTurno(v.sesion()).debeHaber, 2000)
  assert.doesNotMatch(texto(v.corte()), /Propinas en efectivo/)
  cobra(v, c, 'efectivo', cuenta({ modo: 'pct', valor: 10 }))
  const { total, propina } = v.sesion().pagos.at(-1)
  assert.ok(propina > 0)
  assert.equal(v.cifrasDelTurno(v.sesion()).debeHaber, centavos(2000 + total + propina))
  enPantalla(v, 'barra', 'con propina')
  // Se le entrega al equipo: el cajón se queda con la venta.
  v.registrarMovimiento('Propinas pagadas', -propina)
  assert.equal(v.cifrasDelTurno(v.sesion()).debeHaber, centavos(2000 + total))
  // Y si se cancela, sale también su propina.
  cancela(v, v.sesion().pagos.at(-1).folio)
  assert.equal(v.cifrasDelTurno(v.sesion()).debeHaber, centavos(2000 - propina))
  comparar(v, 'barra', 'cancelada')
})

test('Inicio dice lo de la caja que cobra, aunque en Corte se vea otra', async () => {
  const v = await ventana('cerrada')
  cobra(v, porCobrar(v)[0], 'efectivo', cuenta({ modo: 'pct', valor: 10 }))
  const { debeHaber } = v.cifrasDelTurno(v.sesion())
  v.usarCaja('llevar')
  assert.equal(v.cajaQueCobra(v.sesion()), 'barra')
  assert.ok(texto(v.inicio()).includes(dinero(debeHaber)))
})

test('cancelar un ticket en efectivo del ejemplo devuelve también su propina', async () => {
  const v = await ventana()
  const antes = v.cifrasDelTurno(v.sesion()).debeHaber
  const t = v.TICKETS_EJEMPLO.find((x) => x.metodo === 'efectivo')
  cancela(v, t.folio)
  assert.equal(v.cifrasDelTurno(v.sesion()).debeHaber, centavos(antes - t.total - t.propina))
  enPantalla(v, 'barra', 'cancelado')
})

test('la comisión sale de todo lo que pasó por la terminal, con propina, y lo dice', async () => {
  const v = await ventana('cerrada')
  v.ponerRegla('comision', 350)
  const [a, b, c] = porCobrar(v)
  cobra(v, a, 'efectivo', cuenta({ modo: 'pct', valor: 10 }))
  assert.doesNotMatch(texto(v.corte()), /Comisión/)
  // Sin propina, lo que pasó por la terminal es lo mismo que ya dice arriba.
  cobra(v, b, 'tarjeta', cuenta({ modo: 'pct', valor: 0 }))
  const sola = v.sesion().pagos.at(-1).total
  assert.ok(texto(v.corte()).includes(`Comisión ${dinero(Math.round(sola * 3.5) / 100)} Efectivo`))
  cobra(v, c, 'tarjeta', cuenta({ modo: 'pct', valor: 15 }))
  const otra = v.sesion().pagos.at(-1)
  const todo = centavos(sola + otra.total + otra.propina)
  assert.ok(texto(v.corte()).includes(`Comisión ${dinero(Math.round(todo * 3.5) / 100)}, sobre ${dinero(todo)} con propina Efectivo`), texto(v.corte()).match(/Comisión.{60}/)?.[0])
})

test('en el papel, las propinas en efectivo llevan su renglón sólo si hay', async () => {
  const v = await ventana()
  const corte = { caja: 'Barra', cajera: 'Ana', entrega: 'Ana', fecha: '22/12/2026 19:40', desde: '13:00', hasta: '19:40', tickets: 2, contado: 3400, diferencia: 0, deposito: 1400, fondo: 2000, venta: 1200, folio: 'MP-C-0214' }
  const sumas = (c) => v.partesDeCorte(c).filter((p) => p.tipo === 'suma').map((p) => `${p.nombre} ${p.valor}`.replace(/[\u00a0\u2060]/g, ' '))
  const cajon = { fondo: 2000, ventas: 1200, propinas: 0, movimientos: [], debeHaber: 3400 }
  const sin = sumas({ ...corte, cajon })
  const con = sumas({ ...corte, cajon: { ...cajon, propinas: 200.5 } })
  assert.deepEqual(con.filter((r) => !sin.includes(r)).length, 1)
  assert.match(con[2], /^Propinas en efectivo \$?200\.50$/)
})

test('lo que nadie puede contar cuadra: con 49 centavos de más o de menos, sí; con 50, no', async () => {
  const v = await ventana('cerrada')
  assert.deepEqual([0, 0.49, -0.49, 0.5, -0.5, 80].map((n) => v.cuadra(n)), [true, true, true, false, false, false])
  assert.equal(v.cuadra(2000.49 - 2000), true, 'la resta trae ruido y no cambia nada')
  assert.equal(v.cuadra(2000.5 - 2000), false)
  const dice = (contado) => {
    globalThis.alEmpezar = contado
    try {
      return texto(v.corte()).match(/Cuadra al centavo|Cuadra|(Faltan|Sobran) \$[\d.,]+/)?.[0]
    } finally {
      delete globalThis.alEmpezar
    }
  }
  assert.deepEqual(['2000', '2000.49', '1999.51', '2000.50', '1999.50'].map(dice), ['Cuadra al centavo', 'Cuadra', 'Cuadra', 'Sobran $0.50', 'Faltan $0.50'])
})

test('el papel dice la diferencia exacta, aunque cuadre', async () => {
  const v = await ventana()
  const dice = (diferencia) => v.partesDeCorte({ caja: 'Barra', cajera: 'Ana', entrega: 'Ana', fecha: '', desde: '', hasta: '', tickets: 1, contado: 1, diferencia, deposito: 0, fondo: 1, venta: 1, folio: 'MP-C-0214' }).find((p) => p.nombre === 'Diferencia').valor
  assert.deepEqual([0, -0.25, 0.49].map(dice), ['Cuadra', '−0.25', '+0.49'])
})

test('al azar, con dos cajas, partes, cancelaciones y propinas pagadas: lo mismo que el corte del servidor, al centavo', async () => {
  let semilla = Number(process.env.CAJON_SEMILLA ?? 7)
  const azar = (n) => (semilla = (semilla * 48271) % 2147483647) % n
  let [comparados, conPropina, canceladas, guardadas] = [0, 0, 0, 0]
  for (let k = 0; k < Number(process.env.CAJON_CUANTAS ?? 10); k++) {
    const v = await ventana(k % 2 ? undefined : 'cerrada')
    const como = {}
    // Con cuánto del equipo abrió cada cajón, y cuánto dejó su último corte.
    const [abrio, dejo] = [{}, {}]
    for (let i = 0; i < 40; i++) {
      const s = v.sesion()
      const debe = porCobrar(v)
      const cobrar = () => {
        const mesa = debe[azar(debe.length)]
        como[mesa] ??= cuenta(azar(4) ? { modo: 'pct', valor: azar(26) } : { modo: 'monto', valor: azar(9000) / 100 }, 1 + azar(4))
        cobra(v, mesa, METODOS[azar(3)], como[mesa])
      }
      const pasos = [
        () => s.turno && debe.length && cobrar(),
        () => s.turno && s.pagos.length && cancela(v, s.pagos[azar(s.pagos.length)].folio),
        () => s.turno && v.registrarMovimiento('Propinas pagadas', -(1 + azar(20000)) / 100),
        () => s.turno && v.registrarMovimiento(['Pago a proveedor', 'Retiro a la caja fuerte', 'Compra de emergencia'][azar(3)], -(1 + azar(60000)) / 100),
        () => s.turno && v.registrarMovimiento(['Cambio en monedas', 'Reposición de fondo'][azar(2)], (1 + azar(60000)) / 100),
        () => {
          if (!s.turno) {
            abrio[s.aqui] = dejo[s.aqui] ?? 0
            guardadas += abrio[s.aqui] > 0
            return v.abrirTurno(azar(6000) / 2, 'Ana Prueba')
          }
          const contado = azar(5000) / 2
          const queda = seGuarda(v, s.aqui, contado, abrio[s.aqui])
          if (v.cerrarTurno(contado)) dejo[s.aqui] = queda
        },
        () => v.usarCaja(CAJAS[azar(2)]),
      ]
      pasos[azar(3) ? 0 : azar(pasos.length)]()
      for (const id of CAJAS) {
        const caja = v.cajaDe(v.sesion(), id)
        if (!(caja.turno ?? caja.turnoPrevio)) continue
        comparar(v, id, `historia ${k}, paso ${i}`, abrio[id])
        assert.ok(v.cifrasDelTurno({ ...v.sesion(), ...caja, aqui: id }).debeHaber >= 0, `historia ${k}, paso ${i}: ${id} en negativo`)
        comparados++
      }
      if (i % 10 === 9) for (const id of CAJAS) enPantalla(v, id, `historia ${k}, paso ${i}`, abrio[id])
    }
    conPropina += v.sesion().pagos.filter((p) => !p.ejemplo && p.metodo === 'efectivo' && p.propina > 0).length
    canceladas += v.sesion().pagos.filter((p) => p.cancelado).length
  }
  assert.ok(comparados > 100 && conPropina > 5 && canceladas > 3 && guardadas > 3, `muy poco: ${comparados} comparaciones, ${conPropina} propinas en efectivo, ${canceladas} canceladas, ${guardadas} cajones con propina de antes`)
})
