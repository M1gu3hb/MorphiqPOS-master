// Lo que cuesta cada cosa: la pantalla lo enseña antes de que conteste el servidor, así que tiene que dar lo mismo que él, al centavo.
// Compara la cuenta de la pantalla (data/menu.ts) con la función del motor que cobra (packages/app → orden/cotizar.ts).
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { pathToFileURL } from 'node:url'

import { build } from 'esbuild'

import { SRC } from './conexion-motor.mjs'
import { cartaDePrueba } from './conexion-orden-motor.mjs'

let m, dir
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'traduce-'))
  const outfile = path.join(dir, 'm.mjs')
  const contents = `
    export * from '~/site/datos/traducir-orden'
    export * from '~/data/menu'
    export { ponerCartaDelMotor } from '~/site/carta'
    export { cotizar } from '${path.join(SRC, '../../../packages/app/src/orden/cotizar.ts').replaceAll('\\', '/')}'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile, alias: { '~': SRC }, define: { __MOTOR__: 'true' }, jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
  m = await import(pathToFileURL(outfile).href)
})
after(() => rm(dir, { recursive: true, force: true }))

const pon = (carta) => {
  const { categorias, grupos, platillos } = m.traducirCarta(carta)
  m.ponerCategorias(categorias)
  m.ponerGrupos(grupos)
  m.ponerCartaDelMotor(platillos)
  return platillos
}
/** El mismo platillo como lo lee el motor de su base. */
const comoEnLaBase = (p) => ({ ...p, precioCentavos: BigInt(p.precioCentavos), medidas: p.medidas.map((x) => ({ recetaPb: 10_000, ...x })), peso: p.vende.tipo === 'peso' ? { unidad: p.vende.unidad, minimo: p.vende.minimo } : null, grupos: p.grupos.map((g) => ({ ...g, minimo: g.minimo ?? 0, opciones: g.opciones.map((o) => ({ ...o, precioCentavos: o.precioCentavos })) })) })

test('medida, peso y opciones cuestan lo mismo que en el motor, al centavo', () => {
  const carta = cartaDePrueba()
  const precios = [1, 99, 4200, 31_505, 68_999, 100_001]
  const pesos = [250, 251, 333, 500, 755, 999, 1001, 2350]
  let vistos = 0
  for (const precioCentavos of precios) {
    const distinta = { categorias: carta.categorias.map((c) => ({ ...c, platillos: c.platillos.map((p) => ({ ...p, precioCentavos, medidas: p.medidas.map((x, i) => ({ ...x, precioCentavos: precioCentavos + i * 6550 })) })) })) }
    const suyos = pon(distinta)
    for (const p of distinta.categorias.flatMap((c) => c.platillos)) {
      const deAqui = suyos.find((x) => x.id === p.id)
      const obligadas = p.grupos.filter((g) => g.obligatorio).map((g) => ({ [g.id]: [g.opciones[0].id] }))
      const extras = p.grupos.filter((g) => !g.obligatorio).map((g) => ({ [g.id]: g.opciones.filter((o) => o.precioCentavos >= 0).map((o) => o.id).slice(0, g.maximo ?? (g.tipo === 'unica' ? 1 : 99)) }))
      for (const opciones of [Object.assign({}, ...obligadas), Object.assign({}, ...obligadas, ...extras)])
        for (const medida of [undefined, ...p.medidas.map((x) => x.id)])
          for (const peso of p.vende.tipo === 'peso' ? pesos : [undefined]) {
            const motor = m.cotizar(comoEnLaBase(p), { medidaId: medida ?? null, peso: peso ?? null, cantidad: 1, opciones: Object.values(opciones).flat() })
            assert.equal(Math.round(m.precioDe(deAqui, opciones, { medida, peso }) * 100), Number(motor.precioCentavos), JSON.stringify([p.nombre, precioCentavos, opciones, medida, peso]))
            vistos++
          }
    }
  }
  assert.ok(vistos > 100, String(vistos))
})

test('las secciones que la pantalla no conoce no se quedan sin lugar ni se confunden', () => {
  const de = (...nombres) => m.traducirCarta({ categorias: nombres.map((nombre, i) => ({ id: `u${i}`, nombre, platillos: [] })) }).categorias
  assert.deepEqual(de('Entradas', 'Brasa', 'Del mar', 'Tacos', 'Postres', 'Bebidas').map((c) => c.id), ['entradas', 'brasa', 'mar', 'tacos', 'postres', 'bebidas'])
  const muchas = de('Desayunos', 'Sopas', 'Bebidas calientes', 'Bebidas', 'Pastas', 'Pizzas', 'Ensaladas', 'Niños')
  assert.equal(new Set(muchas.map((c) => c.id)).size, 8)
  assert.deepEqual(muchas.map((c) => c.nombre), ['Desayunos', 'Sopas', 'Bebidas calientes', 'Bebidas', 'Pastas', 'Pizzas', 'Ensaladas', 'Niños'])
})

test('cada grupo pide lo que pide el motor', () => {
  const g = (mas) => ({ id: 'g', nombre: 'Guarnición', tipo: 'multiple', obligatorio: false, minimo: null, maximo: null, opciones: ['a', 'b', 'c'].map((id) => ({ id, nombre: id, precioCentavos: 0 })), ...mas })
  const de = (mas) => (m.ponerGrupos(m.traducirCarta({ categorias: [{ id: 'c', nombre: 'X', platillos: [{ id: 'p', nombre: 'P', descripcion: null, precioCentavos: 1, vende: { tipo: 'pieza' }, medidas: [], agotado: false, grupos: [g(mas)] }] }] }).grupos), m.limitesDe('g'))
  assert.deepEqual(de({ tipo: 'unica', obligatorio: true, minimo: 1, maximo: 1 }), { minimo: 1, maximo: 1 })
  assert.deepEqual(de({ tipo: 'unica' }), { minimo: 0, maximo: 1 })
  assert.deepEqual(de({ obligatorio: true }), { minimo: 1, maximo: Infinity })
  assert.deepEqual(de({ minimo: 2, maximo: 3 }), { minimo: 2, maximo: 3 })
})

test('un renglón se lee como se pidió, aunque la carta ya haya cambiado', () => {
  pon(cartaDePrueba())
  const r = { id: 'r1', productoId: 'p-filete', nombre: 'Filete', cantidad: 1, precioCentavos: 34_050, opciones: [{ grupoId: 'g-termino', grupo: 'Término', opciones: [{ id: 'o-medio', nombre: 'Medio', precioCentavos: 0 }] }, { grupoId: 'g-extras', grupo: 'Extras', opciones: [{ id: 'ya-no', nombre: 'Trufa', precioCentavos: 2550 }] }, { grupoId: 'g-sin', grupo: 'Sin', opciones: [{ id: 'o-cebolla', nombre: 'Cebolla', precioCentavos: 0 }] }], nota: 'Rápido', vaDespues: false, enviado: true, ronda: 1, estado: 'pendiente', cancelado: null, cortesia: null }
  const l = m.lineaDe(r)
  assert.equal(l.dice, 'Medio · con trufa · sin cebolla · «Rápido»')
  assert.deepEqual(l.opciones, { 'g-termino': ['o-medio'], 'g-sin': ['o-cebolla'] })
  assert.equal(m.unitarioDe(l), 34_050)
  const ido = { ...r, productoId: null, opciones: [] }
  m.ponerCartaDelMotor([...m.cartaViva(), m.fueraDeCarta(ido)])
  assert.equal(m.platillo(m.lineaDe(ido).platillo).nombre, 'Filete')
})

test('la hora del negocio sale del servidor, aunque el aparato traiga otra', () => {
  const pedido = (hora, en) => ({ prometida: { hora, en } })
  assert.equal(m.minutoDelNegocio({ ahora: '2026-12-25T20:00:30.000Z', pedidos: [pedido('14:25', '2026-12-25T20:25:00.000Z')] }), 14 * 60)
  assert.equal(m.minutoDelNegocio({ ahora: '2026-12-26T05:50:00.000Z', pedidos: [pedido('00:15', '2026-12-26T06:15:00.000Z')] }), 23 * 60 + 50)
})

test('el descuento dice lo que el servidor descontó', () => {
  const d = (descuento, subtotalCentavos = 12_345) => m.descuentoDe({ descuento, subtotalCentavos, cortesiasCentavos: 0 })
  assert.deepEqual(d({ tipo: 'porcentaje', valor: 1000, montoCentavos: 1235, topado: false, motivo: 'Cortés', autorizo: 'Dora' }), { tipo: 'pct', valor: 10, motivo: 'Cortés', autorizo: 'Dora' })
  assert.deepEqual(d({ tipo: 'porcentaje', valor: 5000, montoCentavos: 1000, topado: true, motivo: 'Cortés', autorizo: 'Dora' }), { tipo: 'monto', valor: 10, motivo: 'Cortés', autorizo: 'Dora' })
  assert.equal(d(null), undefined)
})
