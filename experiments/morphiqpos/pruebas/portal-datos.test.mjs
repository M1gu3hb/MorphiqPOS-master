// El portal del comensal por dentro (src/portal/datos/): lo que se acepta del teléfono de un cliente y lo que no, el
// dinero en centavos, varias personas pidiendo a la vez en la misma mesa y lo que se guarda sin internet.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
let dir, d
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'portal-datos-'))
  const outfile = path.join(dir, 'm.mjs')
  await build({
    stdin: { contents: ['almacen', 'aparato', 'carta', 'codigos', 'cola', 'cuenta', 'ejemplo', 'esquema', 'reglas', 'solo', 'tipos'].map((m) => `export * from '~/portal/datos/${m}'`).join(';'), resolveDir: SRC, loader: 'ts' },
    bundle: true, format: 'esm', platform: 'node', outfile, alias: { '~': SRC }, logLevel: 'error',
  })
  d = await import(pathToFileURL(outfile).href)
})
after(() => rm(dir, { recursive: true, force: true }))

// ─── Un aparato de mentira, con sus pestañas ───
function telefono() {
  const guardado = new Map()
  const pestanas = new Set()
  const candados = new Set()
  const t = {
    guardado,
    red: true,
    hora: 1_000_000_000_000,
    lleno: false,
    serie: 0,
    /** Otra pestaña del mismo aparato. `propio`: lo que esa pestaña ya traía (recargarla). */
    entorno(propio = new Map()) {
      const oyen = new Set()
      const redes = new Set()
      const mios = new Set()
      const yo = { oyen, redes, mios }
      pestanas.add(yo)
      const caja = (m, avisa) => ({
        getItem: (k) => m.get(k) ?? null,
        setItem: (k, v) => {
          if (t.lleno) throw new Error('QuotaExceededError')
          m.set(k, String(v))
          if (avisa) for (const p of pestanas) if (p !== yo) for (const f of p.oyen) f(k)
        },
        removeItem: (k) => void m.delete(k),
      })
      return {
        disco: caja(guardado, true),
        propio: caja(propio, false),
        oye: (f) => (oyen.add(f), () => oyen.delete(f)),
        hayRed: () => t.red,
        oyeRed: (f) => (redes.add(f), () => redes.delete(f)),
        ahora: () => t.hora,
        candado: async (_, hacer) => hacer(),
        tomados: async () => new Set(candados),
        retiene: (n) => (candados.add(n), mios.add(n)),
        id: () => `x${++t.serie}`,
        cierra: () => (mios.forEach((n) => candados.delete(n)), pestanas.delete(yo)),
        propioCrudo: propio,
      }
    },
    vuelveLaRed() {
      t.red = true
      for (const p of pestanas) for (const f of p.redes) f()
    },
    toma: (n) => candados.add(n),
  }
  return t
}
const calma = () => new Promise((r) => setTimeout(r, 0))
async function abre(t, mesa = 7, e = t.entorno()) {
  const p = d.creaAparato({ mesa, entorno: e })
  await p.lista
  await calma()
  return Object.assign(p, { e })
}
const bien = async (x) => assert.equal(await x, null)
const nombres = (p) => p.foto().gente.map((g) => g.nombre)
/** La cuenta de la mesa 7, como quedó guardada. */
const guardada = (t) => d.leeCuenta(t.entorno(), d.leeCodigos(t.entorno()).de[7])
const lleva = (p) => p.foto().lineas.map((l) => `${l.de}:${l.platillo}x${l.cantidad}`)
const deMesa = (p, id) => p.foto().lineas.find((l) => l.platillo === id)

// ─── Lo que llega del teléfono ──────────────────────────────────────────────

test('un gesto que no se entiende no pasa', () => {
  const malos = [null, 7, 'pedir', [], {}, { que: 'pedir' }, { que: 'constructor', intento: 'a1' }, { que: '__proto__', intento: 'a1' }, { que: 'sumar', intento: 'a1' }, { que: 'sumar', intento: 'a1', platillo: 'flan', cantidad: 0, opciones: {} }, { que: 'sumar', intento: 'a1', platillo: 'flan', cantidad: 1.5, opciones: {} }, { que: 'sumar', intento: 'a1', platillo: 'flan', cantidad: '2', opciones: {} }, { que: 'sumar', intento: 'a1', platillo: 'flan', cantidad: d.TOPE.cantidad + 1, opciones: {} }, { que: 'sumar', intento: 'a1', platillo: 'flan', cantidad: 1, opciones: { termino: 'rojo' } }, { que: 'llamar', intento: 'a1', si: 'sí' }, { que: 'cuenta', intento: 'a1', propina: { modo: 'pct', valor: -5 } }, { que: 'cuenta', intento: 'a1', propina: { modo: 'pct', valor: 101 } }, { que: 'cuenta', intento: 'a1', propina: { modo: 'monto', valor: 12.5 } }, { que: 'calificar', intento: 'a1', nota: 6 }, { que: 'pedir', intento: 'x'.repeat(80) }]
  for (const x of malos) assert.equal(d.leerGesto(x), null, JSON.stringify(x))
})

test('de un gesto sólo pasa lo que se conoce, y los textos llegan limpios y con tope', () => {
  const g = d.leerGesto({ que: 'sumar', intento: 'a1', platillo: 'flan', cantidad: 2, opciones: { sin: ['cebolla'], otra: ['x'] }, nota: `  dos\u0000\n\ncucharas ${'y'.repeat(300)}`, precio: 1, de: 'otro' })
  assert.deepEqual(Object.keys(g).sort(), ['cantidad', 'intento', 'nota', 'opciones', 'platillo', 'que'])
  assert.deepEqual(g.opciones, { sin: ['cebolla'] })
  assert.equal(g.nota.length, d.TOPE.nota)
  assert.ok(g.nota.startsWith('dos cucharas y'))
  assert.equal(d.leerGesto({ que: 'nombre', intento: 'a1', nombre: `  <b>Ana\u202e</b> ${'z'.repeat(90)}` }).nombre.length, d.TOPE.nombre)
  assert.equal(d.leerGesto({ que: 'nombre', intento: 'a1', nombre: '   ' }), null, 'un nombre vacío no es un nombre')
  assert.equal(d.leerGesto({ que: 'alergia', intento: 'a1', texto: '  ' }).texto, '', 'una alergia sí se puede borrar')
})

test('lo guardado de una mesa se lee completo o no se lee, y lo que no cuadra se queda fuera', async () => {
  for (const x of [null, 4, [], {}, { v: 1 }, { v: 2 }]) assert.equal(d.leerEstado(x), null)
  const e = d.mesaNueva({ n: 7, ahora: 5, visita: 'v1' })
  assert.deepEqual(d.leerEstado(JSON.parse(JSON.stringify(e))), e)
  const buena = { id: 'l1', de: 'p1', platillo: 'flan', cantidad: 1, opciones: {}, precio: 11200 }
  // De lo guardado antes de que se anotara cuándo tocó cada quien, vale lo último que pasó en la mesa.
  const gente = [{ id: 'p1', nombre: 'Ana', inicial: 'A', cat: 'mar', silla: 0, toco: 3 }, { id: 'p0', nombre: 'Leo', inicial: 'L', cat: 'mar', silla: 1 }]
  const leido = d.leerEstado({ ...e, personas: [...gente, { id: 'p2' }], lineas: [buena, { ...buena, id: 'l2', precio: 1.5 }, { ...buena, id: 'l3', cantidad: 9999 }, { ...buena, id: 'l4', de: 'nadie' }] })
  assert.deepEqual(leido.personas, [gente[0], { ...gente[1], toco: 5 }])
  assert.deepEqual(leido.lineas, [buena])
})

// ─── La carta y el dinero ───────────────────────────────────────────────────

test('la carta llega en centavos y con sus extras', () => {
  const c = d.cartaDelMenu()
  assert.ok(c.every((p) => Number.isInteger(p.precio)))
  const p = c.find((x) => x.id === 'ribeye')
  assert.equal(p.precio, 62000)
  assert.equal(d.precioDe(p, { termino: ['tres'], extras: ['aguacate', 'queso'] }), 68500)
  assert.equal(d.resumenDe(p, { termino: ['tres'], extras: ['aguacate'] }), 'Tres cuartos · con aguacate')
  assert.equal(d.pesos(160100), '$1,601')
  assert.equal(d.pesos(184115), '$1,841.15')
  assert.equal(d.pesos(128450000), '$1,284,500')
})

test('las opciones que no son de ese platillo no pasan, y la que es obligatoria siempre va', () => {
  const c = d.cartaDelMenu()
  const p = c.find((x) => x.id === 'ribeye')
  assert.deepEqual(d.opcionesLimpias(p, { termino: ['rojo', 'bien'], extras: ['oro', 'aguacate', 'aguacate'], sin: ['cebolla'] }), { termino: ['rojo'], extras: ['aguacate'] })
  assert.deepEqual(d.opcionesLimpias(p, { termino: ['crudo'] }), { termino: ['medio'] })
})

test('buscar encuentra sin acentos, por nombre, por lo que lleva y por su marca', () => {
  const c = d.cartaDelMenu()
  const ids = (t) => d.busca(t, c).map((p) => p.id)
  assert.equal(ids('tuetano')[0], 'tuetano')
  assert.equal(ids('TUÉTANO')[0], 'tuetano')
  assert.ok(ids('pistache').includes('betabel'))
  assert.ok(ids('vegetariano').includes('nieve'))
  assert.ok(ids('rib brasa').includes('taco-ribeye'), 'las palabras en cualquier orden')
  assert.equal(ids('camaron')[0].includes('aguachile') || ids('camaron')[0].includes('camaron'), true)
  assert.deepEqual(ids('zzz'), [])
  assert.deepEqual(ids('  '), [])
})

test('la cuenta: lo pedido, la propina y lo de cada quien, en centavos exactos', () => {
  const e = d.mesaDeLaLamina({ ahora: 5, visita: 'v' })
  const sinPedir = d.cuentaDe(e, 'yo', null)
  assert.equal(sinPedir.total, 0, 'lo que se está juntando todavía no se debe')
  const pedido = d.aplica(e, 'yo', { que: 'pedir', intento: 'a1' }, { ahora: 6, carta: d.cartaDelMenu(), puede: d.DE_FABRICA }).estado
  const comoVa = { ...pedido, mesa: { abierta: true } }
  assert.equal(d.cuentaDe(comoVa, 'yo', null).total, 0, 'lo que el punto de venta no ha recibido no está en la cuenta')
  const llego = { ...comoVa, rondas: pedido.rondas.map((r) => ({ ...r, llego: true })) }
  const c = d.cuentaDe(llego, 'yo', { modo: 'pct', valor: 15 })
  assert.deepEqual([c.consumo, c.propina, c.total, c.mio], [160100, 24015, 184115, 32600])
  assert.equal(c.renglones.find((r) => r.nombre === 'Cerveza artesanal').cantidad, 2)
  const otra = d.cuentaDe(llego, 'yo', { modo: 'monto', valor: 5000 })
  assert.equal(otra.total, 165100)
  assert.equal(d.cuentaDe(llego, 'yo', { modo: 'pct', valor: 12.5 }).propina, 20013, 'medio centavo se redondea, nunca queda suelto')
  const aMedias = d.cuentaDe({ ...llego, pagado: 80000, dejan: 7905 }, 'yo', { modo: 'pct', valor: 10 })
  assert.deepEqual([aMedias.consumo, aMedias.pagado, aMedias.falta, aMedias.propina, aMedias.total], [160100, 80000, 80100, 7905, 88005], 'con una parte pagada, la propina que falta la dice la caja')
})

test('«Otra» propina se escribe en pesos y se guarda en centavos', () => {
  assert.equal(d.leePesos('120'), 12000)
  assert.equal(d.leePesos('$1,200.50'), 120050)
  assert.equal(d.leePesos('0.07'), 7)
  assert.equal(d.leePesos('19.99'), 1999)
  for (const x of ['', 'abc', '-4', '1.234', '1e5', '999999999999']) assert.equal(d.leePesos(x), null, x)
})

// ─── Varias personas en la misma mesa ───────────────────────────────────────

test('la mesa 5 abre como en la lámina: la primera pestaña es Vale', async () => {
  const p = await abre(telefono(), 5)
  const f = p.foto()
  assert.deepEqual(nombres(p), ['Vale', 'Santi', 'Rocío', 'Teléfono 4'])
  assert.equal(f.gente.find((g) => g.id === f.yo).nombre, 'Vale')
  assert.equal(f.lineas.reduce((n, l) => n + l.cantidad, 0), 8)
  assert.equal(f.lineas.reduce((n, l) => n + l.precio * l.cantidad, 0), 160100)
})

test('cada pestaña es otra persona, en su silla y con su color, y todas ven lo mismo', async () => {
  const t = telefono()
  const a = await abre(t)
  const b = await abre(t)
  const c = await abre(t)
  assert.deepEqual(nombres(a), ['Teléfono 1', 'Teléfono 2', 'Teléfono 3'])
  assert.deepEqual(a.foto().gente, c.foto().gente)
  assert.equal(new Set(a.foto().gente.map((g) => g.silla)).size, 3)
  assert.equal(new Set(a.foto().gente.map((g) => g.cat)).size, 3)
  await bien(b.hacer({ que: 'sumar', platillo: 'flan', cantidad: 2, opciones: {} }))
  assert.deepEqual(lleva(a), lleva(b))
  assert.equal(deMesa(a, 'flan').de, b.foto().yo)
  assert.equal(deMesa(a, 'flan').precio, 11200, 'el precio lo pone la carta, no el teléfono')
})

test('sumar lo mismo junta el renglón; con otra nota, no', async () => {
  const p = await abre(telefono())
  const flan = { que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }
  await bien(p.hacer(flan))
  await bien(p.hacer(flan))
  await bien(p.hacer({ ...flan, nota: 'sin nuez' }))
  assert.deepEqual(p.foto().lineas.map((l) => l.cantidad), [2, 1])
})

test('cada quien quita sólo lo suyo, y sólo mientras no ha salido', async () => {
  const t = telefono()
  const [a, b] = [await abre(t), await abre(t)]
  await bien(a.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }))
  const l = deMesa(b, 'flan').id
  assert.equal(await b.hacer({ que: 'quitar', linea: l }), 'no-es-tuyo')
  assert.equal(lleva(b).length, 1)
  await bien(a.hacer({ que: 'quitar', linea: l }))
  assert.deepEqual(lleva(b), [])
  await bien(a.hacer({ que: 'sumar', platillo: 'cafe', cantidad: 1, opciones: {} }))
  await bien(b.hacer({ que: 'pedir' }))
  assert.equal(await a.hacer({ que: 'quitar', linea: deMesa(a, 'cafe').id }), 'ya-salio')
})

test('nadie puede hacerse pasar por otro: quién es lo sabe la puerta', async () => {
  const t = telefono()
  const [a, b] = [await abre(t), await abre(t)]
  await bien(a.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {}, de: b.foto().yo, precio: 1 }))
  assert.equal(deMesa(b, 'flan').de, a.foto().yo)
  assert.equal(deMesa(b, 'flan').precio, 11200)
})

test('la carta cambió con la canasta llena: lo que ahora hay que elegir no sale, se dice, y no se elige por nadie', async () => {
  const t = telefono()
  const antes = await abre(t)
  for (const platillo of ['flan', 'cafe', 'sopa']) await bien(antes.hacer({ que: 'sumar', platillo, cantidad: 1, opciones: {} }))
  antes.cierra()
  const grupo = { id: 'guarnicion', nombre: 'Guarnición', modo: 'varias', minimo: 1, opciones: [{ id: 'papas', nombre: 'Papas' }] }
  const suyo = { flan: { grupos: [grupo] }, cafe: { peso: 'g' } }
  const otra = async (carta) => {
    const p = d.creaAparato({ mesa: 7, entorno: t.entorno(), carta })
    await p.lista
    await calma()
    return p
  }
  const p = await otra(d.cartaDelMenu().map((x) => ({ ...x, ...suyo[x.id] })))
  const dice = () => p.foto().lineas.map((l) => [l.platillo, !!l.cambio, !!l.ronda])
  assert.deepEqual(dice(), [['flan', true, false], ['cafe', true, false], ['sopa', false, false]])
  assert.deepEqual(d.porPedir(p.foto().lineas).map((l) => l.platillo), ['sopa'])
  await bien(p.hacer({ que: 'pedir' }))
  assert.deepEqual(dice(), [['flan', true, false], ['cafe', true, false], ['sopa', false, true]])
  assert.equal(await p.hacer({ que: 'pedir' }), 'cambio')
  await bien(p.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: { guarnicion: ['papas'] } }))
  await bien(p.hacer({ que: 'pedir' }))
  assert.deepEqual(p.foto().lineas.filter((l) => l.ronda).map((l) => l.platillo), ['sopa', 'flan'])
})

test('topes: renglones por pedido, teléfonos por mesa, y lo que no hay', async () => {
  const t = telefono()
  const p = await abre(t)
  assert.equal(await p.hacer({ que: 'sumar', platillo: 'costilla', cantidad: 1, opciones: {} }), 'agotado')
  assert.equal(await p.hacer({ que: 'sumar', platillo: 'no-hay', cantidad: 1, opciones: {} }), 'no-existe')
  for (let i = 0; i < d.TOPE.renglones; i++) await bien(p.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {}, nota: `n${i}` }))
  assert.equal(await p.hacer({ que: 'sumar', platillo: 'cafe', cantidad: 1, opciones: {} }), 'lleno')
  const u = telefono()
  await abre(u)
  for (let i = 1; i < d.TOPE.telefonos; i++) await abre(u)
  const demas = await abre(u)
  assert.equal(demas.foto().yo, null, 'el que ya no cabe ve la carta')
  assert.equal(await demas.hacer({ que: 'sumar', platillo: 'cafe', cantidad: 1, opciones: {} }), 'mesa-llena')
})

test('un renglón nunca pasa del tope aunque se junte', async () => {
  const p = await abre(telefono())
  await bien(p.hacer({ que: 'sumar', platillo: 'flan', cantidad: d.TOPE.cantidad, opciones: {} }))
  assert.equal(await p.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }), 'lleno')
  assert.equal(deMesa(p, 'flan').cantidad, d.TOPE.cantidad)
})

test('el mismo intento dos veces cuenta una', async () => {
  const p = await abre(telefono())
  const g = { que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {}, intento: 'repetido' }
  await bien(p.hacer(g))
  await bien(p.hacer(g))
  assert.equal(deMesa(p, 'flan').cantidad, 1)
  await bien(p.hacer({ que: 'pedir', intento: 'uno' }))
  await bien(p.hacer({ que: 'pedir', intento: 'uno' }))
  assert.equal(p.foto().rondas.length, 1)
})

test('llamar avisa, llamar otra vez no se amontona, y se puede cancelar', async () => {
  const t = telefono()
  const [a, b] = [await abre(t), await abre(t)]
  await bien(a.hacer({ que: 'llamar', si: true }))
  assert.equal(b.foto().llama, true)
  await bien(b.hacer({ que: 'llamar', si: true }))
  await bien(b.hacer({ que: 'llamar', si: false }))
  assert.equal(a.foto().llama, false)
})

test('el nombre se cambia y su inicial también; el de otro no', async () => {
  const t = telefono()
  const [a, b] = [await abre(t), await abre(t)]
  await bien(a.hacer({ que: 'nombre', nombre: 'álvaro' }))
  const yo = b.foto().gente.find((g) => g.id === a.foto().yo)
  assert.deepEqual([yo.nombre, yo.inicial], ['álvaro', 'Á'])
  assert.equal(b.foto().gente.find((g) => g.id === b.foto().yo).inicial, '2')
})

test('la alergia se dice una vez, va en todo lo suyo y los demás no la ven', async () => {
  const t = telefono()
  const [a, b] = [await abre(t), await abre(t)]
  await bien(a.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }))
  await bien(a.hacer({ que: 'alergia', texto: 'Cacahuate' }))
  await bien(b.hacer({ que: 'sumar', platillo: 'cafe', cantidad: 1, opciones: {} }))
  assert.equal(a.foto().miAlergia, 'Cacahuate')
  assert.equal(b.foto().miAlergia, '')
  assert.ok(!JSON.stringify(b.foto()).includes('Cacahuate'))
  await bien(b.hacer({ que: 'pedir' }))
  assert.ok(!JSON.stringify(b.foto()).includes('Cacahuate'), 'tampoco después de pedir')
  const e = guardada(t)
  assert.equal(e.lineas.find((l) => l.platillo === 'flan').alergia, 'Cacahuate')
  assert.equal(e.lineas.find((l) => l.platillo === 'cafe').alergia, undefined)
})

test('recargar o volver a abrir es la misma persona; con la otra pestaña abierta, es alguien más', async () => {
  const t = telefono()
  const a = await abre(t)
  const yo = a.foto().yo
  const recargada = await abre(t, 7, t.entorno(a.e.propioCrudo))
  assert.equal(recargada.foto().yo, yo)
  a.e.cierra()
  recargada.e.cierra()
  const otraVez = await abre(t)
  assert.equal(otraVez.foto().yo, yo, 'cerró el teléfono y volvió a leer el código')
  assert.equal(nombres(otraVez).length, 1)
  assert.notEqual((await abre(t)).foto().yo, yo)
})

// ─── Pedir y sus paradas ────────────────────────────────────────────────────

test('pedir manda lo de todos, y lo que se suma después va en otra ronda', async () => {
  const t = telefono()
  const [a, b] = [await abre(t), await abre(t)]
  assert.equal(await a.hacer({ que: 'pedir' }), 'vacio')
  await bien(a.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }))
  await bien(b.hacer({ que: 'sumar', platillo: 'cafe', cantidad: 1, opciones: {} }))
  await bien(b.hacer({ que: 'pedir' }))
  assert.equal(a.foto().fase, 'enviando')
  assert.ok(a.foto().lineas.every((l) => l.ronda))
  await bien(a.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }))
  assert.equal(a.foto().lineas.length, 3, 'lo que ya salió no se toca')
  await bien(a.hacer({ que: 'pedir' }))
  assert.equal(new Set(a.foto().lineas.map((l) => l.ronda)).size, 2)
})

test('sin el punto de venta abierto, la demostración avanza sola: confirma, cocina y sale', async () => {
  const t = telefono()
  const p = await abre(t)
  await bien(p.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }))
  await bien(p.hacer({ que: 'sumar', platillo: 'cafe', cantidad: 1, opciones: {} }))
  await bien(p.hacer({ que: 'pedir' }))
  const pasa = []
  for (let s = 0; s < 40; s++) {
    t.hora += 1000
    await p.late()
    const f = p.foto()
    const dice = `${f.fase} ${f.lineas.filter((l) => l.lista).length}`
    if (pasa.at(-1) !== dice) pasa.push(dice)
  }
  assert.deepEqual(pasa, ['enviando 0', 'recibido 0', 'encurso 0', 'encurso 1', 'listo 2'])
})

test('con el punto de venta abierto no avanza sola', async () => {
  const t = telefono()
  t.toma(d.CANDADO_POS)
  const p = await abre(t)
  await bien(p.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }))
  await bien(p.hacer({ que: 'pedir' }))
  t.hora += 60_000
  await p.late()
  assert.equal(p.foto().fase, 'enviando')
})

test('lo que dice el punto de venta nunca regresa una parada ni inventa platillos', () => {
  const ctx = { ahora: 6, carta: d.cartaDelMenu(), puede: d.DE_FABRICA }
  let e = d.aplica(d.mesaDeLaLamina({ ahora: 5, visita: 'v' }), 'yo', { que: 'pedir', intento: 'a1' }, ctx).estado
  const r = e.rondas[0].id
  e = d.avisa(e, { que: 'parada', ronda: r, fase: 'encurso', hechas: [e.lineas[0].id, 'inventada'] }, 7)
  assert.equal(e.rondas[0].fase, 'encurso')
  assert.deepEqual(e.rondas[0].hechas, [e.lineas[0].id])
  assert.equal(d.avisa(e, { que: 'parada', ronda: r, fase: 'recibido', hechas: [] }, 8), e, 'otra ventana atrasada no lo regresa')
  assert.equal(d.avisa(e, { que: 'parada', ronda: 'no-hay', fase: 'listo', hechas: [] }, 8), e)
})

test('si el mesero quita algo antes de mandarlo, se quita aquí; si quita todo, se dice', () => {
  const ctx = { ahora: 6, carta: d.cartaDelMenu(), puede: d.DE_FABRICA }
  let e = d.aplica(d.mesaDeLaLamina({ ahora: 5, visita: 'v' }), 'yo', { que: 'pedir', intento: 'a1' }, ctx).estado
  const r = e.rondas[0].id
  const cerveza = e.lineas.find((l) => l.platillo === 'cerveza')
  e = d.avisa(e, { que: 'quedan', ronda: r, lineas: { [cerveza.id]: { cantidad: 1, opciones: {}, precio: cerveza.precio } } }, 7)
  assert.deepEqual(e.lineas.map((l) => [l.platillo, l.cantidad]), [['cerveza', 1]])
  e = d.avisa(e, { que: 'quedan', ronda: r, lineas: {} }, 8)
  assert.deepEqual([e.lineas.length, e.rondas.length, e.dice], [0, 0, { que: 'vacio', cuando: 8 }])
})

// ─── La cuenta, pagar y calificar ───────────────────────────────────────────

test('se pide la cuenta con su propina; quien ya estaba califica y quien llega después ve que ya pagó', async () => {
  const t = telefono()
  t.toma(d.CANDADO_POS)
  const a = await abre(t)
  assert.equal(await a.hacer({ que: 'cuenta', propina: null }), 'vacio')
  await bien(a.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }))
  await bien(a.hacer({ que: 'pedir' }))
  assert.equal(await a.hacer({ que: 'cuenta', propina: null }), 'vacio', 'todavía no hay nada que pagar')
  await a.recibe({ que: 'mesa', estado: 'abierta' })
  await a.recibe({ que: 'llego', rondas: a.foto().rondas.map((r) => r.id), llama: false, cuenta: false })
  await bien(a.hacer({ que: 'cuenta', propina: { modo: 'pct', valor: 10 } }))
  assert.deepEqual(a.foto().cuenta, { propina: { modo: 'pct', valor: 10 } })
  assert.equal(await a.hacer({ que: 'calificar', nota: 4, comentario: '' }), 'no-se-puede', 'todavía no pagan')
  await a.recibe({ que: 'mesa', estado: 'pagada' })
  assert.equal(a.foto().parada, null)
  assert.equal(a.foto().toca, 'calificar')
  const b = await abre(t)
  assert.equal(b.foto().parada, 'pagada')
  assert.equal(await b.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }), 'pagada')
  await bien(a.hacer({ que: 'calificar', nota: 2, comentario: 'Tardó' }))
  assert.equal(a.foto().toca, 'gracias')
  assert.equal(await a.hacer({ que: 'calificar', nota: 5, comentario: '' }), 'no-se-puede', 'una vez por persona')
})

test('al abrirse otra vez, la mesa empieza limpia y el de antes no se mete', async () => {
  const t = telefono()
  t.toma(d.CANDADO_POS)
  const a = await abre(t)
  await bien(a.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }))
  await a.recibe({ que: 'mesa', estado: 'pagada' })
  const b = await abre(t)
  assert.equal(b.foto().parada, 'pagada')
  const pos = t.entorno()
  await d.cambiaCodigos(pos, (c) => d.suelta(c, 7, t.hora))
  await calma()
  await calma()
  assert.equal(b.foto().parada, 'cerrada', 'el que esperaba tiene que leer el código otra vez')
  const c = await abre(t)
  assert.deepEqual([c.foto().parada, lleva(c), nombres(c), c.foto().mesa.abierta], [null, [], ['Teléfono 1'], false])
  assert.equal(a.foto().toca, 'calificar', 'el de antes se queda con lo suyo')
})

test('la gente de ejemplo de la mesa 5 sale una vez: a los que siguen no les toca lo de otros', async () => {
  const t = telefono()
  t.toma(d.CANDADO_POS)
  const a = await abre(t, 5)
  assert.ok(lleva(a).length > 3)
  await a.recibe({ que: 'mesa', estado: 'pagada' })
  await d.cambiaCodigos(t.entorno(), (c) => d.suelta(c, 5, t.hora))
  const b = await abre(t, 5)
  assert.deepEqual([nombres(b), lleva(b)], [['Teléfono 1'], []])
})

test('a las tres horas sin moverse, la mesa empieza de nuevo', async () => {
  const t = telefono()
  const a = await abre(t)
  await bien(a.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }))
  a.e.cierra()
  t.hora += d.TOPE.caduca + 1
  const b = await abre(t)
  assert.deepEqual(lleva(b), [])
})

// ─── Lo que el negocio apaga ────────────────────────────────────────────────

test('sólo ver: lo apagado no se puede ni forzándolo', async () => {
  const t = telefono()
  t.guardado.set(d.CLAVE_CONFIG, JSON.stringify({ puede: { pide: false, llamar: false, cuenta: false, porcentajes: [500, 'x'], confirma: 'nadie' }, guardado: { diseno: 'grande' } }))
  const p = await abre(t)
  const f = p.foto()
  assert.deepEqual([f.puede.pide, f.puede.llamar, f.puede.cuenta, f.puede.confirma], [false, false, false, 'mesero'])
  assert.deepEqual(f.puede.porcentajes, d.DE_FABRICA.porcentajes)
  assert.equal(await p.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }), 'no-se-puede')
  assert.equal(await p.hacer({ que: 'llamar', si: true }), 'no-se-puede')
  assert.equal(await p.hacer({ que: 'cuenta', propina: null }), 'no-se-puede')
})

test('apagado, la carta es de papel; un código que no es de una mesa, también lo dice', async () => {
  const t = telefono()
  t.guardado.set(d.CLAVE_CONFIG, JSON.stringify({ puede: { encendido: false } }))
  assert.equal((await abre(t)).foto().parada, 'apagado')
  for (const m of [null, 0, 1.5, 1000]) assert.equal((await abre(telefono(), m)).foto().parada, 'codigo-viejo', String(m))
})

// ─── Sin internet y con el teléfono lleno ───────────────────────────────────

test('sin internet lo que se suma se guarda y sale solo, en orden y una vez', async () => {
  const t = telefono()
  const [a, b] = [await abre(t), await abre(t)]
  t.red = false
  await bien(a.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }))
  await bien(a.hacer({ que: 'sumar', platillo: 'cafe', cantidad: 1, opciones: {} }))
  await bien(a.hacer({ que: 'quitar', linea: deMesa(a, 'cafe').id }))
  await bien(a.hacer({ que: 'pedir' }))
  assert.equal(a.foto().sinRed, true)
  assert.equal(a.foto().porSalir, true, 'no dice que el mesero ya lo tiene')
  assert.deepEqual(lleva(a).length, 1)
  assert.deepEqual(lleva(b), [], 'los demás todavía no lo ven')
  t.vuelveLaRed()
  await calma()
  await calma()
  assert.deepEqual(lleva(b), [`${a.foto().yo}:flanx1`])
  assert.equal(b.foto().fase, 'enviando')
  assert.equal(a.foto().porSalir, false)
  assert.equal(a.foto().sinRed, false)
})

test('sin internet no se finge que alguien ya sabe: llamar y la cuenta lo dicen', async () => {
  const t = telefono()
  const p = await abre(t)
  t.red = false
  assert.equal(await p.hacer({ que: 'llamar', si: true }), 'sin-red')
  assert.equal(await p.hacer({ que: 'cuenta', propina: null }), 'sin-red')
  assert.equal(p.foto().llama, false)
})

test('lo guardado sin internet aguanta que recarguen la página', async () => {
  const t = telefono()
  const a = await abre(t)
  t.red = false
  await bien(a.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }))
  const b = await abre(t, 7, t.entorno(a.e.propioCrudo))
  assert.equal(lleva(b).length, 1)
  t.vuelveLaRed()
  await calma()
  await calma()
  assert.equal(d.leerEstado(JSON.parse(JSON.stringify(guardada(t)))).lineas[0].cantidad, 1, 'una sola vez aunque haya dos')
})

test('si el teléfono no deja guardar, se dice y no se pierde lo que estaba', async () => {
  const t = telefono()
  const p = await abre(t)
  await bien(p.hacer({ que: 'sumar', platillo: 'flan', cantidad: 1, opciones: {} }))
  t.lleno = true
  assert.equal(await p.hacer({ que: 'sumar', platillo: 'cafe', cantidad: 1, opciones: {} }), 'fallo')
  assert.equal(lleva(p).length, 1)
})

test('lo que alguien rompió a mano no tumba la página', async () => {
  const t = telefono()
  t.guardado.set(d.CLAVE_CODIGOS, JSON.stringify({ hay: 'x', de: { 7: 'v-roto', x: 4 }, con: [], carta: 3 }))
  t.guardado.set(d.claveDeCuenta('v-roto'), '{"v":1,"personas":')
  t.guardado.set(d.CLAVE_CONFIG, 'hola')
  const p = await abre(t)
  assert.deepEqual(nombres(p), ['Teléfono 1'])
})

test('el portal dice el nombre que se puso en «El negocio», y el de la muestra mientras no haya', async () => {
  const t = telefono()
  assert.deepEqual((await abre(t)).foto().negocio, { nombre: 'Tizne', lugar: 'Roma Norte' })
  const p = await abre(t)
  t.entorno().disco.setItem('morphiqpos-negocio', JSON.stringify({ propio: true, nombre: 'La Prueba', domicilio: 'Calle 1, Centro' }))
  assert.deepEqual(p.foto().negocio, { nombre: 'La Prueba', lugar: 'Centro' })
})

test('quitar baja de uno en uno', async () => {
  const p = await abre(telefono())
  await bien(p.hacer({ que: 'sumar', platillo: 'cerveza', cantidad: 2, opciones: {} }))
  await bien(p.hacer({ que: 'quitar', linea: deMesa(p, 'cerveza').id }))
  assert.equal(deMesa(p, 'cerveza').cantidad, 1)
  await bien(p.hacer({ que: 'quitar', linea: deMesa(p, 'cerveza').id }))
  assert.deepEqual(lleva(p), [])
})

test('los colores que el negocio pone a sus secciones: sólo secciones que hay y colores de verdad', async () => {
  const t = telefono()
  t.guardado.set(d.CLAVE_CONFIG, JSON.stringify({ colores: { mar: '#ffd400', brasa: 'red;}', otra: '#000000' } }))
  assert.deepEqual((await abre(t)).foto().colores, { mar: '#ffd400' })
})
