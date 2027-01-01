// La costura con el motor, por su lado de cuentas: los puestos, los estados, las zonas y el acomodo de las mesas en el
// plano (ninguna encimada ni fuera, y cada una donde estaba respecto a las demás). Y que, sin decir nada, el motor está
// apagado. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { ESTADOS_DE_MESA, ROLES } from '@morphiqpos/contracts'
import { build } from 'esbuild'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.join(AQUI, '..', 'src')
let dir, m
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'datos-motor-'))
  const contents = `export * from '~/site/datos/traducir'; export * from '~/site/datos/acomodo'; export * from '~/site/datos/puestos'; export * from '~/site/datos/encendido'; export { ESTADOS } from '~/data/salon'; export { ROLES as DE_PANTALLA } from '~/data/personal'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'error' })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))

const AHORA = Date.parse('2026-12-22T20:00:00Z')
const Z = (id, nombre) => ({ id, nombre })
const mesa = (numero, extra = {}) => ({ id: `id-${numero}`, numero, nombre: null, zonaId: null, capacidad: 4, forma: 'cuadrada', tamano: 'mediana', x: numero * 120, y: 100, estado: 'libre', personas: 0, ocupadaDesde: null, atiende: null, unidaA: null, cuentaId: null, consumoCentavos: 0, cuentaEnMesa: false, reserva: null, fuera: null, ...extra })
const traduce = (mesas, zonas = [], extra = {}) => m.traducirSalon({ zonas, mesas }, { ahora: AHORA, yo: 'Ana Prueba', ...extra })
/** Azar con semilla: si algo falla, se repite igual. */
const azar = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646

function revisa(mesas, zonas, que) {
  const t = traduce(mesas, zonas)
  assert.equal(t.mesas.length, mesas.length, que)
  t.mesas.forEach((a, i) => {
    for (const v of [a.x, a.y, a.w, a.h]) assert.ok(Number.isFinite(v), `${que}: la ${a.n} tiene lugar`)
    assert.ok(m.dentro(a), `${que}: la ${a.n} se sale ${JSON.stringify([a.x, a.y, a.w, a.h])}`)
    for (const b of t.mesas.slice(i + 1)) assert.ok(!m.encimadas(a, b), `${que}: ${a.n} y ${b.n} encimadas`)
  })
  return t
}
const centro = (x) => ({ redonda: { chica: [60, 60], mediana: [80, 80], grande: [110, 110] }, cuadrada: { chica: [60, 60], mediana: [80, 80], grande: [110, 110] }, rectangular: { chica: [90, 55], mediana: [120, 70], grande: [160, 90] } })[x.forma][x.tamano].map((d, i) => (i ? x.y : x.x) + d / 2)
/** Dos mesas de la misma zona conservan quién va a la izquierda y quién arriba (menos las apiladas: ésas se reparten). */
function conservaElOrden(mesas, t, que) {
  const de = new Map(t.mesas.map((x) => [x.n, x]))
  const monton = (x) => [x.zonaId, ...centro(x).map((c) => Math.round(c / 8))].join()
  const apilada = (a) => mesas.some((b) => a !== b && monton(a) === monton(b))
  for (const a of mesas)
    for (const b of mesas) {
      if (a.zonaId !== b.zonaId || apilada(a) || apilada(b)) continue
      const [ax, ay] = centro(a)
      const [bx, by] = centro(b)
      if (ax < bx) assert.ok(de.get(a.numero).x <= de.get(b.numero).x + 0.02, `${que}: la ${a.numero} iba a la izquierda de la ${b.numero}`)
      if (ay < by) assert.ok(de.get(a.numero).y <= de.get(b.numero).y + 0.02, `${que}: la ${a.numero} iba arriba de la ${b.numero}`)
    }
}

test('el motor está apagado mientras nadie lo encienda al construir', () => {
  assert.equal(m.MOTOR, false)
  assert.equal(m.conectada('cobrar'), true)
})

test('lo que lleva la cuenta, la reserva y lo que está fuera de servicio llegan como la pantalla los conoce', () => {
  const reserva = { id: 'r1', hora: '20:30', nombre: 'Ana Prueba', personas: 4 }
  const una = (extra) => traduce([mesa(1, extra)]).mesas[0]
  assert.equal(una({ estado: 'ocupada', personas: 2, consumoCentavos: 123450 }).consumo, 1234.5)
  assert.equal(una({ estado: 'cuenta_solicitada', personas: 2 }).estado, 'cuenta')
  assert.equal(una({ estado: 'cuenta_solicitada', personas: 2, cuentaEnMesa: true }).estado, 'cobrar')
  const apartada = una({ reserva })
  assert.equal(apartada.estado, 'reservada')
  assert.deepEqual(apartada.reserva, { hora: '20:30', nombre: 'Ana Prueba', personas: 4 })
  const fuera = una({ fuera: 'Mesa coja', reserva })
  assert.equal(fuera.estado, 'fuera')
  assert.equal(fuera.motivo, 'Mesa coja')
  // Con gente manda la gente; por limpiar, primero se limpia.
  assert.equal(una({ estado: 'ocupada', personas: 2, fuera: 'Mesa coja', reserva }).estado, 'comiendo')
  assert.equal(una({ estado: 'limpieza', reserva }).estado, 'limpiar')
  assert.equal(una({ estado: 'limpieza', consumoCentavos: 5000 }).consumo, 0)
})

test('el mueble de la barra sólo si la zona es una barra', () => {
  const zonas = (nombre) => traduce([mesa(1, { zonaId: 'a' }), mesa(2, { zonaId: 'b' }), mesa(3, { zonaId: 'c' })], [Z('a', 'Salón'), Z('b', 'Terraza'), Z('c', nombre)]).zonas
  assert.equal(zonas('Barra').barra.mueble, true)
  assert.equal(zonas('Privado').barra.mueble, false)
})

test('con el motor encendido sólo se abren las pantallas que ya leen de él; apagado, todas', async () => {
  const con = async (motor) => {
    const r = await build({ stdin: { contents: `export { conectada } from '~/site/datos/encendido'`, resolveDir: SRC, loader: 'ts' }, bundle: true, write: false, format: 'esm', alias: { '~': SRC }, logLevel: 'silent', define: { __MOTOR__: String(motor) } })
    const { conectada } = await import(`data:text/javascript,${encodeURIComponent(r.outputFiles[0].text)}`)
    return ['mesas', 'cocina', 'el-negocio', 'configuracion', 'dashboard', 'catalogo', 'apariencia', 'cobrar', 'ticket', 'arranque', 'componentes'].filter(conectada)
  }
  assert.deepEqual(await con(true), ['mesas', 'cocina', 'el-negocio', 'configuracion', 'dashboard', 'catalogo', 'apariencia', 'cobrar', 'ticket'])
  assert.equal((await con(false)).length, 11)
})

test('construido apagado, en el JavaScript no queda nada que le hable al servidor; encendido, sí', async () => {
  const con = async (motor) => {
    const contents = `import '~/site/sesion'; import '~/site/entrada'; import '~/site/marco'; import '~/pages/app'`
    const r = await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, minify: true, write: false, format: 'esm', splitting: false, outfile: 'x.js', alias: { '~': SRC, '@': path.join(SRC, '../../liquid/src') }, loader: { '.png': 'empty', '.webp': 'empty' }, jsx: 'automatic', logLevel: 'silent', define: { __LOGOS__: '{}', __MOTOR__: String(motor) }, external: ['*?raw', '*.glsl', '*.svg'] })
    return r.outputFiles[0].text
  }
  assert.equal((await con(false)).includes('/api/motor'), false)
  assert.equal((await con(true)).includes('/api/motor'), true)
})

test('los siete puestos llegan a uno de los cuatro de la pantalla, y almacén a ninguno', () => {
  const va = Object.fromEntries(ROLES.map((r) => [r, m.rolDe(r)]))
  assert.deepEqual(va, { dueno: 'duena', administrador: 'duena', gerente: 'duena', cajero: 'caja', mesero: 'mesero', cocina: 'cocina', almacen: null })
  for (const r of Object.values(va)) assert.ok(r === null || r in m.DE_PANTALLA)
  assert.equal(m.rolDe('inventado'), null)
})

test('la persona llega sin PIN, con su nombre corto y sus iniciales; quien no tiene pantalla no entra', () => {
  const p = m.personaDeSesion({ nombre: '  Ana   Prueba ', rol: 'mesero', negocio: 'N', sucursal: null })
  assert.deepEqual([p.nombre, p.corto, p.iniciales, p.rol, p.pin, p.mesero], ['Ana Prueba', 'Ana', 'AP', 'mesero', '', 0])
  assert.equal(m.personaDeSesion({ nombre: 'Luz', rol: 'cocina', negocio: 'N', sucursal: null }).mesero, undefined)
  assert.equal(m.personaDeSesion({ nombre: 'Luz', rol: 'almacen', negocio: 'N', sucursal: null }), null)
  assert.ok(m.personaDeSesion({ nombre: ' ', rol: 'cajero', negocio: 'N', sucursal: null }).corto)
})

test('los diez estados del motor tienen el suyo, y uno desconocido no pasa por libre', () => {
  const va = Object.fromEntries(ESTADOS_DE_MESA.map((e) => [e, m.estadoDe(e)]))
  assert.deepEqual(va, { libre: 'libre', esperando_orden: 'sentada', pedido_enviado: 'esperando', en_preparacion: 'esperando', en_espera_entrega: 'esperando', ocupada: 'comiendo', cuenta_solicitada: 'cuenta', limpieza: 'limpiar', pagada: 'limpiar', cancelada: 'limpiar' })
  for (const e of Object.values(va)) assert.ok(e in m.ESTADOS)
  assert.equal(m.estadoDe('otro_nuevo'), 'comiendo')
})

test('el número lleva a su id, los minutos salen del reloj del servidor y lo que no se sabe va marcado', () => {
  const t = traduce([mesa(7, { estado: 'ocupada', personas: 3, ocupadaDesde: '2026-12-22T19:18:30Z', atiende: 'Beto Prueba' }), mesa(2, { estado: 'limpieza', personas: 4, ocupadaDesde: '2026-12-22T18:00:00Z' })])
  assert.deepEqual(t.mesas.map((x) => x.n), [2, 7])
  assert.equal(t.ids.get(7), 'id-7')
  const [limpia, siete] = t.mesas
  assert.deepEqual([siete.minutos, siete.comensales, siete.parcial], [41, 3, true])
  assert.deepEqual([limpia.minutos, limpia.comensales, limpia.cobrado], [0, 0, undefined])
  assert.equal(t.meseros[siete.mesero].nombre, 'Beto Prueba')
  assert.equal(t.meseros[limpia.mesero].nadie, true)
  // Un reloj atrasado no da minutos negativos.
  assert.equal(traduce([mesa(1, { estado: 'ocupada', ocupadaDesde: '2026-12-22T21:00:00Z' })]).mesas[0].minutos, 0)
})

test('quien entró va primero y nadie cambia de lugar en la lista mientras dure la sesión', () => {
  const uno = traduce([mesa(1, { atiende: 'Beto Prueba' })])
  assert.deepEqual(uno.meseros.map((x) => x.nombre), ['Ana Prueba', 'Nadie todavía', 'Beto Prueba'])
  const dos = traduce([mesa(1, { atiende: 'Ana Prueba' }), mesa(2, { atiende: 'Caro Prueba' })], [], { meseros: uno.meseros })
  assert.deepEqual(dos.meseros.map((x) => x.nombre), ['Ana Prueba', 'Nadie todavía', 'Beto Prueba', 'Caro Prueba'])
  assert.equal(dos.mesas[0].mesero, 0)
  assert.equal(traduce([mesa(1)], [], { meseros: dos.meseros, yo: 'Caro Prueba' }).meseros[0].nombre, 'Caro Prueba')
})

test('un grupo: la principal y las sumadas se señalan, y la que apunta a una que ya no está va suelta', () => {
  const t = traduce([mesa(1, { estado: 'ocupada' }), mesa(2, { unidaA: 'id-1' }), mesa(3, { unidaA: 'id-1' }), mesa(4, { unidaA: 'no-está' })])
  const [a, b, c, d] = t.mesas
  assert.deepEqual([a.estado, a.antes, a.unidaCon], ['unida', 'comiendo', 2])
  assert.deepEqual([b.estado, b.antes, b.unidaCon], ['unida', 'libre', 1])
  assert.deepEqual([c.estado, c.unidaCon], ['unida', 1])
  assert.deepEqual([d.estado, d.unidaCon], ['libre', undefined])
})

test('las zonas del negocio en los tres lugares: con su nombre, y ninguna mesa se queda sin zona', () => {
  const con = (...nombres) => {
    const zonas = nombres.map((n, i) => Z(`z${i}`, n))
    const t = traduce(nombres.flatMap((_, i) => [mesa(i * 2 + 1, { zonaId: `z${i}` }), mesa(i * 2 + 2, { zonaId: `z${i}` })]), zonas)
    for (const x of t.mesas) assert.ok(x.zona in t.zonas)
    return Object.fromEntries(Object.entries(t.zonas).map(([k, v]) => [k, v.nombre]))
  }
  assert.deepEqual(con('Barra', 'Terraza', 'Salón'), { salon: 'Salón', terraza: 'Terraza', barra: 'Barra' })
  assert.deepEqual(con('Planta alta'), { salon: 'Planta alta' })
  assert.deepEqual(con('Terraza'), { salon: 'Terraza' })
  assert.deepEqual(con('Comedor', 'Jardín'), { salon: 'Comedor', terraza: 'Jardín' })
  assert.deepEqual(con('Terraza', 'Barra'), { salon: 'Terraza', barra: 'Barra' })
  assert.deepEqual(con('A', 'B', 'C'), { salon: 'A', terraza: 'B', barra: 'C' })
  assert.deepEqual(con('Salón', 'Terraza', 'Barra', 'Privado'), { salon: 'Salón y Privado', terraza: 'Terraza', barra: 'Barra' })
  assert.deepEqual(con('Salón', 'Terraza', 'Barra', 'Privado', 'Cava'), { salon: 'Salón y otras', terraza: 'Terraza', barra: 'Barra' })
  // Una zona vacía no ocupa lugar; las mesas sin zona hacen la suya.
  assert.deepEqual(Object.keys(traduce([mesa(1, { zonaId: 'a' })], [Z('a', 'Patio'), Z('b', 'Salón')]).zonas), ['salon'])
  assert.equal(traduce([mesa(1)]).zonas.salon.nombre, 'Salón')
  assert.equal(m.esBarra('Barra fría'), true)
  assert.equal(m.esBarra('Barranca'), false)
})

test('sin mesas no truena', () => assert.deepEqual(traduce([]).mesas, []))

test('el restaurante de demostración cabe en orden', () => {
  const zonas = [Z('s', 'Salón'), Z('t', 'Terraza'), Z('b', 'Barra')]
  const mesas = [
    ...[120, 240, 360, 480, 600].map((x, i) => mesa(i + 1, { zonaId: 's', x, y: 120 })),
    mesa(6, { zonaId: 's', x: 120, y: 290, forma: 'rectangular', capacidad: 6 }),
    mesa(7, { zonaId: 's', x: 290, y: 290, forma: 'redonda', tamano: 'grande', capacidad: 8 }),
    ...[120, 260, 400].map((x, i) => mesa(i + 8, { zonaId: 't', x, y: 120, forma: 'redonda' })),
    ...[120, 200, 280, 360].map((x, i) => mesa(i + 11, { zonaId: 'b', x, y: 120, tamano: 'chica', capacidad: 1 })),
  ]
  const t = revisa(mesas, zonas, 'demostración')
  conservaElOrden(mesas, t, 'demostración')
  // La fila de arriba sigue en línea, y los bancos de la barra son bancos.
  assert.equal(new Set(t.mesas.slice(0, 5).map((x) => x.y)).size, 1)
  assert.ok(t.mesas.slice(10).every((x) => x.forma === 'banco'))
  assert.ok(t.mesas[0].w > 9, `se achicaron de más: ${t.mesas[0].w}`)
})

test('todas en el mismo punto (nadie las ha acomodado): se reparten', () => {
  for (const cuantas of [2, 9, 23, 40]) revisa(Array.from({ length: cuantas }, (_, i) => mesa(i + 1, { x: 0, y: 0 })), [], `${cuantas} apiladas`)
})

test('300 acomodos al azar, de 1 a 45 mesas: ninguna encimada, ninguna fuera, y el orden se conserva', () => {
  const r = azar(20261222)
  const de = (l) => l[Math.floor(r() * l.length)]
  for (let k = 0; k < 300; k++) {
    const zonas = Array.from({ length: 1 + Math.floor(r() * 3) }, (_, i) => Z(`z${i}`, de(['Salón', 'Terraza', 'Barra', 'Privado', 'Cava']) + i))
    const ancho = de([300, 900, 2400])
    const mesas = Array.from({ length: 1 + Math.floor(r() * 45) }, (_, i) => mesa(i + 1, { zonaId: de(zonas).id, x: Math.round(r() * ancho), y: Math.round(r() * de([200, 900])), forma: de(['redonda', 'cuadrada', 'rectangular']), tamano: de(['chica', 'mediana', 'grande']), capacidad: de([1, 2, 4, 6, 8, 12]) }))
    const t = revisa(mesas, zonas, `acomodo ${k}`)
    conservaElOrden(mesas, t, `acomodo ${k}`)
  }
})

test('posiciones raras (negativas, enormes o que no son números) también caen dentro', () => {
  revisa([mesa(1, { x: -500, y: -20 }), mesa(2, { x: 1e6, y: 3 }), mesa(3, { x: NaN, y: undefined }), mesa(4, { x: 5, y: 9e5 })], [], 'raras')
})
