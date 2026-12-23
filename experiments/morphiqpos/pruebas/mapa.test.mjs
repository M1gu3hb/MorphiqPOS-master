// El mapa de mesas (P06): cómo caen y se acomodan las mesas, lo que se les puede hacer, que se guarde y se deshaga sin
// tocar una cuenta, y que una mesa nueva sirva en todo el recorrido. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.join(AQUI, '..', 'src')
const MOTOR = path.join(AQUI, '..', '..', '..', 'packages', 'app', 'src', 'mapa', 'entrada.ts')
const CLAVE = 'morphiqpos-mapa'

// ─── Un aparato de mentira: lo que guarda, y sus ventanas ───
const aparato = () => {
  const guardado = new Map()
  return { guardado, lleno: false, getItem: (k) => guardado.get(k) ?? null, removeItem: (k) => void guardado.delete(k), setItem(k, v) { if (this.lleno) throw new Error('QuotaExceededError'); guardado.set(k, String(v)) } }
}
// Lo poco de la página que se lee al cargar. Escondida: nada se mueve.
const nada = new Proxy(() => nada, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator] : k === 'visibilityState' ? 'hidden' : nada) })
let dir, r, serie = 0
/** Una ventana nueva: el código entero cargado otra vez, con su propia sesión. */
async function ventana(disco = aparato()) {
  const oyen = []
  globalThis.localStorage = disco
  globalThis.window = { addEventListener: (que, f) => que === 'storage' && oyen.push(f) }
  try {
    const v = await import(`${pathToFileURL(path.join(dir, 'vivo.mjs')).href}?v=${++serie}`)
    return { ...v, disco, mesa: (n) => v.sesion().mesas.find((m) => m.n === n), avisar: (key = CLAVE) => oyen.forEach((f) => f({ key })) }
  } finally {
    delete globalThis.window
  }
}
before(async () => {
  globalThis.document = nada
  dir = await mkdtemp(path.join(os.tmpdir(), 'mapa-'))
  const junta = (contents, salida) => build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, salida), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'error' })
  await junta(`export * as acomodo from '~/data/acomodo'; export * as mapa from '~/data/mapa'; export { SALON_INICIAL, ZONAS } from '~/data/salon'; export { entradaDelMapa } from ${JSON.stringify(MOTOR)}`, 'reglas.mjs')
  await junta(`export * from '~/site/sesion'; export * as editor from '~/site/mapa'; export { estado } from '~/site/datos/estado'; export { EJEMPLO } from '~/site/datos/ejemplo'; export * as nombres from '~/site/nombres'; export { mesaDelCodigo } from '~/site/qr'`, 'vivo.mjs')
  r = await import(pathToFileURL(path.join(dir, 'reglas.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))

const REG = { salon: { x0: 1, y0: 1, x1: 60, y1: 62 }, terraza: { x0: 62, y0: 1, x1: 100, y1: 50 }, barra: { x0: 64, y0: 50, x1: 100, y1: 59 } }
const de = (mesas, zona) => mesas.filter((m) => m.zona === zona)
const seSale = (m, g) => m.x - m.w / 2 < g.x0 - 0.01 || m.x + m.w / 2 > g.x1 + 0.01 || m.y - m.h / 2 < g.y0 - 0.01 || m.y + m.h / 2 > g.y1 + 0.01
/** Cuatro en `npm test`. Para buscar más a fondo, por partes (desde:cuántas): MAPA_SEMILLAS=100:200 node --test … */
const [DESDE, CUANTAS] = (process.env.MAPA_SEMILLAS ?? '0:4').split(':').map(Number)
const SEMILLAS = Array.from({ length: CUANTAS }, (_, k) => 3 + (DESDE + k) * 17)
/** Azar con semilla: si algo falla, se repite igual. */
const azar = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
const bien = (h, que = '') => (assert.equal(h.ok, true, `${que} ${h.porque ?? ''}`), h)
const mal = (h, dice) => (assert.equal(h.ok, false, 'no debía poderse'), assert.match(h.porque, dice), h)
const copia = (x) => JSON.parse(JSON.stringify(x))

// ─── La regla con que se acomodan ───────────────────────────────────────────

test('añadir siete seguidas en cada sección no encima ninguna', () => {
  const { anadir, sinPasillo } = r.acomodo
  for (const z of Object.keys(REG)) {
    const hoy = sinPasillo(de(r.SALON_INICIAL, z))
    let [mesas, g] = [r.SALON_INICIAL, REG[z]]
    for (let n = 23; n < 30; n++) {
      const s = anadir(mesas, z, n, g)
      g = { ...g, y1: g.y1 + s.crece }
      mesas = s.mesas
      assert.deepEqual(sinPasillo(de(mesas, z)).filter((p) => !hoy.includes(p)), [], `${z}: la ${n}`)
    }
  }
})

test('acomodar deja pasillo, nadie se sale y dos veces da lo mismo', () => {
  const { acomodar, sinPasillo } = r.acomodo
  for (const [z, g] of Object.entries(REG)) {
    const una = acomodar(r.SALON_INICIAL, z, g)
    assert.deepEqual(sinPasillo(de(una, z)), [])
    assert.ok(!de(una, z).some((m) => seSale(m, g)), z)
    assert.deepEqual(acomodar(una, z, g), una)
  }
})

test('soltar en miles de lugares nunca encima, y lo desacomodado vuelve a sus filas', () => {
  const { acomodar, filasDe, sinPasillo, soltar } = r.acomodo
  const base = Object.entries(REG).reduce((m, [z, g]) => acomodar(m, z, g), r.SALON_INICIAL)
  let casos = 0
  for (const z of ['salon', 'terraza'])
    for (const m of de(base, z))
      for (let x = REG[z].x0; x < REG[z].x1; x += 3.7)
        for (let y = REG[z].y0; y < REG[z].y1; y += 3.1) {
          const s = de(soltar(base, m.n, x, y, REG[z]).mesas, z)
          casos++
          assert.ok(!sinPasillo(s).length && !s.some((a) => seSale(a, REG[z])), `la ${m.n} en ${x}, ${y}`)
        }
  assert.ok(casos > 4500, `${casos} lugares`)
  const dado = azar(7)
  const filas = (q, z) => JSON.stringify(filasDe(de(q, z)).map((f) => f.mesas.map((m) => m.n)))
  for (const [d, minimo] of [[2, 200], [3, 200], [4, 150]]) {
    let iguales = 0
    for (let k = 0; k < 100; k++)
      for (const z of ['salon', 'terraza']) {
        const s = acomodar(base.map((m) => ({ ...m, x: m.x + (dado() - 0.5) * 2 * d, y: m.y + (dado() - 0.5) * 2 * d })), z, REG[z])
        // Con una fila de más pueden pasarse por abajo: la sección crece (`acomodarSecciones`, más adelante).
        assert.ok(!sinPasillo(de(s, z)).length && !de(s, z).some((m) => seSale(m, { ...REG[z], y1: Infinity })), `hasta ${d}`)
        if (filas(s, z) === filas(base, z)) iguales++
      }
    assert.ok(iguales >= minimo - (d === 3 ? 6 : 0), `hasta ${d}: ${iguales} de 200`)
  }
})

// ─── El mapa ────────────────────────────────────────────────────────────────

const salon = () => r.mapa.salonDe(r.mapa.MAPA_DE_SIEMPRE, r.SALON_INICIAL)
/** Todas libres, para mover lo que sea. */
const vacio = () => r.mapa.salonDe(r.mapa.MAPA_DE_SIEMPRE, [])

/** Lo que nunca debe romperse, pase lo que pase. */
function revisa(s, que, { viejos = [] } = {}) {
  const m = r.mapa.mapaDe(s)
  assert.equal(r.mapa.loQueNoCuadra(m), null, que)
  assert.deepEqual(r.mapa.leerMapa(copia(m)), copia(m), `${que}: se guarda y se lee igual`)
  for (const p of s.pestanas) {
    const { secciones, lugar, mesas } = r.mapa.deLaPestana(s, p.id)
    for (const x of secciones) for (const a of de(mesas, x.id)) assert.ok(!seSale(a, lugar[x.id]), `${que}: la ${a.n} se sale de ${x.nombre} ${JSON.stringify([a.x, a.y, a.w, a.h, lugar[x.id]])}`)
  }
  assert.deepEqual(r.acomodo.sinPasillo(s.mesas).filter((p) => !viejos.includes(p)), [], `${que}: encimadas`)
}

test('el de siempre es el plano de hoy: sus lugares, sus nombres y sus mesas', () => {
  assert.deepEqual(r.mapa.deLaPestana(salon(), 'p1').lugar, REG)
  assert.deepEqual(r.mapa.zonasDe(r.mapa.MAPA_DE_SIEMPRE), r.ZONAS)
  salon().mesas.forEach(({ id, nombre, lados, ...m }, i) => assert.deepEqual([m, nombre, lados], [r.SALON_INICIAL[i], undefined, undefined]))
})

test('lo guardado que no sirve se queda en el de siempre', () => {
  const { leerMapa, MAPA_DE_SIEMPRE } = r.mapa
  const con = (f) => { const m = copia(MAPA_DE_SIEMPRE); f(m); return m }
  assert.deepEqual(leerMapa(copia(MAPA_DE_SIEMPRE)), MAPA_DE_SIEMPRE)
  const malos = {
    nada: null, texto: 'hola', lista: [], vacio: {},
    'sin secciones': con((m) => { m.secciones = [] ; m.mesas = [] }),
    'piso sin secciones': con((m) => m.pestanas.push({ id: 'p2', nombre: 'Piso 2', alto: 62 })),
    'número repetido': con((m) => { m.mesas[1].n = 1 }),
    'número en letras': con((m) => { m.mesas[1].n = '2' }),
    'número de sobra': con((m) => { m.mesas[1].n = 10_000 }),
    'id repetido': con((m) => { m.mesas[1].id = 'm1' }),
    'nombre repetido': con((m) => { m.mesas[0].nombre = 'Privado'; m.mesas[1].nombre = 'privado' }),
    'forma rara': con((m) => { m.mesas[0].forma = 'estrella' }),
    'sin lugar': con((m) => { m.mesas[0].x = null }),
    'sección perdida': con((m) => { m.mesas[0].zona = 'jardín' }),
    'dos barras': con((m) => { m.secciones[1].barra = true }),
    'sillas que no suman': con((m) => { m.mesas[0].lados = [4, 4, 0, 0] }),
    'mesa nula': con((m) => { m.mesas[3] = null }),
  }
  for (const [que, m] of Object.entries(malos)) assert.equal(leerMapa(m), null, que)
  assert.equal(leerMapa(con((m) => { m.mesas[0].mesero = 99 })).mesas[0].mesero, 0, 'quien ya no está en el equipo no lo tira')
})

test('número y nombre: únicos, y dice dónde está el repetido', () => {
  const s = salon()
  const x = mal(r.mapa.nombrarMesa(s, 9, '13'), /^La 13 ya está en Terraza\.$/)
  assert.equal(x.mesa, 13)
  assert.equal(bien(r.mapa.nombrarMesa(s, 9, ' Mesa 40 ')).n, 40)
  const con = bien(r.mapa.nombrarMesa(s, 9, '  La del   rincón ')).salon
  assert.equal(con.mesas.find((m) => m.n === 9).nombre, 'La del rincón')
  mal(r.mapa.nombrarMesa(con, 13, 'la del rincon'), /La del rincón ya está en Salón/)
  assert.equal(bien(r.mapa.nombrarMesa(con, 9, '')).salon.mesas.find((m) => m.n === 9).nombre, undefined)
  // La que ya tiene ese número se llama de otra forma: nadie ve un 9 en el plano, así que se dice de quién es.
  mal(r.mapa.nombrarMesa(con, 13, '9'), /^Es el número de La del rincón, en Salón\.$/)
  for (const malo of ['0', '10000']) mal(r.mapa.nombrarMesa(s, 9, malo), /del 1 al 9999/)
  mal(r.mapa.nombrarMesa(s, 9, 'x'.repeat(25)), /24 letras/)
  assert.equal(bien(r.mapa.nombrarMesa(s, 1, '30')).salon.mesas.find((m) => m.n === 2).unidaCon, 30, 'su pareja la sigue')
})

test('quitar: con cuenta, unida, en uso o reservada, no', () => {
  const s = salon()
  mal(r.mapa.quitarMesa(s, 5), /^La 5 tiene la cuenta abierta/)
  mal(r.mapa.quitarMesa(s, 1), /unida a la 2/)
  mal(r.mapa.quitarMesa(s, 2), /unida a la 1/)
  // Con nombre propio, por su nombre: en su ficha, al quitarla y al cerrar su sección.
  const con = bien(r.mapa.nombrarMesa(s, 2, 'Privado')).salon
  mal(r.mapa.quitarMesa(con, 1), /^La 1 está unida a Privado\. Sepárala primero\.$/)
  mal(r.mapa.quitarMesa(con, 2), /^Privado está unida a la 1\./)
  assert.equal(r.mapa.porQueNoSeQuita(con.mesas.find((m) => m.n === 1), con.mesas), 'Está unida a Privado. Sepárala primero.')
  mal(r.mapa.quitarMesa(s, 7), /reserva a las 20:30/)
  mal(r.mapa.quitarMesa(s, 16), /en uso/)
  mal(r.mapa.quitarMesa(s, 99), /ya no está/)
  for (const n of [4, 20]) assert.ok(!bien(r.mapa.quitarMesa(s, n)).salon.mesas.some((m) => m.n === n))
})

test('tamaño, sillas, forma y giro', () => {
  const s = vacio()
  const m = (h, n) => bien(h).salon.mesas.find((x) => x.n === n)
  const grande = m(r.mapa.jalarMesa(s, 9, 13.2, 13.4), 9)
  assert.deepEqual([grande.sillas, grande.w], [6, 13.5])
  const larga = m(r.mapa.ponerSillas(s, 15, 8), 15)
  assert.deepEqual([larga.sillas, larga.w, larga.h], [8, 20, 10.5])
  mal(r.mapa.ponerSillas(s, 19, 2), /banco/)
  for (const k of [0, 13, 2.5]) mal(r.mapa.ponerSillas(s, 9, k), /de 1 a 12/)
  mal(r.mapa.girarMesa(s, 1), /larga/)
  mal(r.mapa.ponerForma(s, 19, 'redonda'), /banco/)
  const girada = bien(r.mapa.girarMesa(s, 5)).salon
  const g = girada.mesas.find((x) => x.n === 5)
  assert.deepEqual([g.w, g.h, g.lados], [10.5, 16, [0, 3, 0, 3]])
  revisa(girada, 'girada', { viejos: r.acomodo.sinPasillo(r.SALON_INICIAL) })
  const otraVez = bien(r.mapa.girarMesa(girada, 5)).salon.mesas.find((x) => x.n === 5)
  assert.deepEqual([otraVez.w, otraVez.h, otraVez.lados], [16, 10.5, undefined], 'dos giros la dejan como estaba')
  const crecio = m(r.mapa.jalarMesa(girada, 5, 10.5, 20.2), 5)
  assert.deepEqual([crecio.forma, crecio.sillas, crecio.w, crecio.h], ['larga', 8, 10.5, 20], 'jalar una parada la deja parada')
  assert.equal(m(r.mapa.ponerForma(s, 1, 'larga'), 1).sillas, 6)
})

test('no se le quitan sillas a la gente que está sentada', () => {
  const s = salon()
  const cinco = s.mesas.find((m) => m.n === 5)
  assert.deepEqual([cinco.sillas, cinco.comensales], [6, 6])
  mal(r.mapa.ponerSillas(s, 5, 5), /^Hay 6 personas sentadas\.$/)
  mal(r.mapa.jalarMesa(s, 5, 9, 9), /^Hay 6 personas sentadas\.$/)
  bien(r.mapa.ponerSillas(s, 5, 8))
  const una = { ...s, mesas: s.mesas.map((m) => (m.n === 5 ? { ...m, comensales: 1 } : m)) }
  bien(r.mapa.ponerSillas(una, 5, 2))
  // Sobraba una silla: se quita. Ya eran más que las sillas: no se quitan más, pero sí se ponen.
  const [van4, van8] = [4, 8].map((comensales) => ({ ...s, mesas: s.mesas.map((m) => (m.n === 5 ? { ...m, comensales } : m)) }))
  bien(r.mapa.ponerSillas(van4, 5, 4))
  mal(r.mapa.ponerSillas(van4, 5, 3), /^Hay 4 personas sentadas\.$/)
  mal(r.mapa.ponerSillas(van8, 5, 4), /^Hay 8 personas sentadas\.$/)
  bien(r.mapa.ponerSillas(van8, 5, 7))
  // Vacía, reservada o por limpiar: las que se quiera.
  for (const n of [4, 7]) bien(r.mapa.ponerSillas(s, n, 1))
})

test('con las flechas: medio punto a la vez, sin imán, hasta la orilla o el pasillo', () => {
  let s = bien(r.mapa.acomodarSecciones(vacio(), ['salon', 'terraza', 'barra'])).salon
  const la = (n) => s.mesas.find((m) => m.n === n)
  const { x, y } = la(9)
  const otras = JSON.stringify(s.mesas.filter((m) => m.n !== 9))
  for (let k = 1; k <= 3; k++) {
    s = bien(r.mapa.correrMesa(s, 9, 0.5, 0)).salon
    assert.deepEqual([la(9).x, la(9).y], [x + k * 0.5, y])
  }
  assert.equal(JSON.stringify(s.mesas.filter((m) => m.n !== 9)), otras, 'no recorre a nadie')
  // Hacia cada lado, hasta que ya no: siempre dice por qué, y nunca queda encimada ni fuera.
  for (const n of [1, 9, 15, 20])
    for (const [dx, dy] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
      let h
      for (let k = 0; k < 300 && (h = r.mapa.correrMesa(s, n, dx, dy)).ok; k++) s = h.salon
      mal(h, /^Hasta ahí llega (Salón|Terraza|Barra)\.$|^Ahí queda muy junto a la \d+\.$/)
      revisa(s, `la ${n} hacia ${dx}, ${dy}`)
    }
  mal(r.mapa.correrMesa(s, 99, 1, 0), /ya no está/)
  mal(r.mapa.correrMesa(s, 9, NaN, 0), /hacia dónde/)
  // En el plano de siempre hay mesas más juntas que el pasillo: ésas se pueden separar, no juntar más.
  for (const p of r.acomodo.sinPasillo(r.SALON_INICIAL)) {
    const [a, b] = p.split('-').map((n) => vacio().mesas.find((m) => m.n === Number(n)))
    const [dx, dy] = Math.abs(a.x - b.x) - (a.w + b.w) / 2 > Math.abs(a.y - b.y) - (a.h + b.h) / 2 ? [Math.sign(b.x - a.x) * 0.5, 0] : [0, Math.sign(b.y - a.y) * 0.5]
    assert.equal(r.mapa.correrMesa(vacio(), a.n, dx, dy).ok, false, `${p}: no se juntan más`)
  }
})

test('una silla cambia de lado, si la hay y si cabe', () => {
  const s = vacio()
  const una = bien(r.mapa.moverSillaDe(s, 7, 0, 1)).salon
  assert.deepEqual(una.mesas.find((m) => m.n === 7).lados, [3, 1, 4, 0])
  assert.equal(bien(r.mapa.moverSillaDe(una, 7, 1, 0)).salon.mesas.find((m) => m.n === 7).lados, undefined, 'de regreso, como siempre')
  mal(r.mapa.moverSillaDe(s, 7, 1, 0), /no hay silla/)
  mal(r.mapa.moverSillaDe(s, 7, 0, 2), /no cabe otra/)
  mal(r.mapa.moverSillaDe(s, 19, 0, 1), /no hay silla/)
})

test('la sección llena crece: la terraza, y la barra con otra fila', () => {
  for (const z of ['salon', 'terraza', 'barra']) {
    let s = vacio()
    for (let k = 0; k < 14; k++) s = bien(r.mapa.anadirMesa(s, z)).salon
    revisa(s, `14 más en ${z}`, { viejos: r.acomodo.sinPasillo(r.SALON_INICIAL) })
    assert.ok(s.pestanas[0].alto > 62)
    for (let n = 23; n < 37; n++) s = bien(r.mapa.quitarMesa(s, n)).salon
    assert.equal(s.pestanas[0].alto, 62, `${z}: al quitarlas, el plano vuelve a su alto`)
    // Sus filas pudieron quedar medio punto más abiertas; de ahí no pasa.
    assert.ok(s.secciones.every((x) => (x.fondo ?? 9) <= 9.5), `${z}: la barra también`)
  }
})

test('sacar una sección y juntarla otra vez la deja donde estaba', () => {
  const s = vacio()
  const fuera = bien(r.mapa.sacarSeccion(s, 'terraza'))
  assert.equal(fuera.salon.pestanas.length, 2)
  revisa(fuera.salon, 'sacada', { viejos: r.acomodo.sinPasillo(r.SALON_INICIAL) })
  mal(r.mapa.sacarSeccion(fuera.salon, 'terraza'), /propia pestaña/)
  const junta = bien(r.mapa.juntarSeccion(fuera.salon, 'terraza', 'p1')).salon
  assert.deepEqual(copia(r.mapa.mapaDe(junta)), copia(r.mapa.mapaDe(s)))
})

test('siempre queda un piso con una sección; sin mesas sí se puede', () => {
  let s = vacio()
  s = bien(r.mapa.quitarSeccion(s, 'barra')).salon
  s = bien(r.mapa.quitarSeccion(s, 'salon')).salon
  revisa(s, 'sólo terraza', { viejos: r.acomodo.sinPasillo(r.SALON_INICIAL) })
  mal(r.mapa.quitarSeccion(s, 'terraza'), /única sección/)
  for (const { n } of s.mesas) s = bien(r.mapa.quitarMesa(s, n)).salon
  assert.equal(s.mesas.length, 0)
  assert.deepEqual([s.pestanas.length, s.secciones.length], [1, 1])
  revisa(s, 'sin mesas')
  const una = bien(r.mapa.anadirMesa(s, 'terraza'))
  assert.equal(una.n, 1)
  revisa(una.salon, 'la primera')
})

test('nombres de pisos y secciones, y dos barras', () => {
  const piso = bien(r.mapa.pisoNuevo(vacio()))
  const { pestana, seccion } = piso
  const azotea = bien(r.mapa.nombrarPiso(piso.salon, pestana, 'Azotea')).salon
  assert.equal(azotea.secciones.find((x) => x.id === seccion).nombre, 'Azotea', 'su única sección se llama igual')
  mal(r.mapa.nombrarPiso(azotea, pestana, 'piso 1'), /Ya hay un piso/)
  mal(r.mapa.nombrarPiso(azotea, pestana, '  '), /Escribe un nombre/)
  mal(r.mapa.nombrarSeccion(azotea, 'terraza', 'SALON'), /Ya hay una sección/)
  const barra = bien(r.mapa.nombrarSeccion(azotea, seccion, 'Barra')).salon
  assert.deepEqual(Object.values(r.mapa.zonasDe(barra)).map((z) => z.nombre), ['Salón', 'Terraza', 'Barra, Piso 1', 'Barra'])
  mal(r.mapa.juntarSeccion(barra, 'barra', pestana), /ya hay una sección que se llama Barra/)
})

test('cambios al azar: nada se encima, nada se sale y todo se puede guardar', () => {
  for (const semilla of SEMILLAS) {
    const dado = azar(semilla)
    const uno = (lista) => lista[Math.floor(dado() * lista.length)]
    // Desde un plano ya acomodado: el de siempre trae mesas más juntas que el pasillo, y ésas se respetan.
    let s = bien(r.mapa.acomodarSecciones(vacio(), ['salon', 'terraza', 'barra'])).salon
    for (let k = 0; k < 150; k++) {
      const m = uno(s.mesas)
      const sec = uno(s.secciones)
      const p = uno(s.pestanas)
      const acciones = {
        anadir: () => r.mapa.anadirMesa(s, sec.id, dado() < 0.5 ? undefined : { forma: uno(['redonda', 'cuadrada', 'larga', 'banco']), sillas: 1 }),
        soltar: () => r.mapa.soltarMesa(s, m.n, p.id, dado() * 100, dado() * p.alto),
        charola: () => r.mapa.soltarMesa(s, { forma: 'larga', sillas: 6 }, p.id, dado() * 100, dado() * p.alto),
        jalar: () => r.mapa.jalarMesa(s, m.n, m.w + (dado() - 0.3) * 14, m.h + (dado() - 0.3) * 14),
        sillas: () => r.mapa.ponerSillas(s, m.n, 1 + Math.floor(dado() * 12)),
        silla: () => r.mapa.moverSillaDe(s, m.n, Math.floor(dado() * 4), Math.floor(dado() * 4)),
        forma: () => r.mapa.ponerForma(s, m.n, uno(['redonda', 'cuadrada', 'larga'])),
        girar: () => r.mapa.girarMesa(s, m.n),
        pasar: () => r.mapa.pasarASeccion(s, m.n, sec.id),
        duplicar: () => r.mapa.duplicarMesa(s, m.n),
        quitar: () => r.mapa.quitarMesa(s, m.n),
        numero: () => r.mapa.nombrarMesa(s, m.n, String(1 + Math.floor(dado() * 60))),
        acomodar: () => r.mapa.acomodarSecciones(s, [sec.id]),
        seccion: () => (s.secciones.length < 6 ? r.mapa.seccionNueva(s, p.id) : r.mapa.quitarSeccion(s, sec.id)),
        sacar: () => r.mapa.sacarSeccion(s, sec.id),
        juntar: () => r.mapa.juntarSeccion(s, sec.id, p.id),
        piso: () => (s.pestanas.length < 4 ? r.mapa.pisoNuevo(s) : r.mapa.quitarSeccion(s, sec.id)),
      }
      const cual = uno(Object.keys(acciones))
      if (!m && !['anadir', 'charola', 'seccion', 'sacar', 'juntar', 'piso', 'acomodar'].includes(cual)) continue
      const h = acciones[cual]()
      if (!h.ok) {
        assert.ok(h.porque.length > 10, `${cual} dice por qué`)
        continue
      }
      if (cual === 'acomodar') assert.deepEqual(copia(bien(r.mapa.acomodarSecciones(h.salon, [sec.id])).salon.mesas), copia(h.salon.mesas), `semilla ${semilla}, paso ${k}: acomodar dos veces da lo mismo`)
      s = h.salon
      revisa(s, `semilla ${semilla}, paso ${k}: ${cual} ${m?.n ?? ''}`)
    }
  }
})

test('acomodar todo dos veces da lo mismo, también en un plano que creció', () => {
  let s = vacio()
  for (let k = 0; k < 9; k++) s = bien(r.mapa.anadirMesa(s, k % 2 ? 'salon' : 'terraza')).salon
  const ids = ['salon', 'terraza', 'barra']
  const una = bien(r.mapa.acomodarSecciones(s, ids)).salon
  revisa(una, 'acomodado')
  assert.deepEqual(copia(r.mapa.mapaDe(bien(r.mapa.acomodarSecciones(una, ids)).salon)), copia(r.mapa.mapaDe(una)))
})

test('va y vuelve por `guardar-mapa` sin perder medios puntos, sillas ni nombres', () => {
  let s = vacio()
  s = bien(r.mapa.jalarMesa(s, 9, 13.2, 13.4)).salon
  s = bien(r.mapa.moverSillaDe(s, 7, 0, 1)).salon
  s = bien(r.mapa.girarMesa(s, 15)).salon
  s = bien(r.mapa.nombrarMesa(s, 4, 'Privado')).salon
  s = bien(r.mapa.anadirMesa(s, 'terraza', { forma: 'larga', sillas: 12 })).salon
  s = bien(r.mapa.soltarMesa(s, 17, 'p1', 71.5, 40.5)).salon
  // El servidor sólo acepta ids de verdad.
  const ids = new Map()
  const real = (id) => ids.get(id) ?? ids.set(id, crypto.randomUUID()).get(id)
  const m = r.mapa.mapaDe(s)
  const mapa = { pestanas: m.pestanas.map((p) => ({ ...p, id: real(p.id) })), secciones: m.secciones.map((x) => ({ ...x, id: real(x.id), pestana: real(x.pestana) })), mesas: m.mesas.map((x) => ({ ...x, id: real(x.id), zona: real(x.zona) })) }
  const llega = r.entradaDelMapa.parse(copia({ version: 'v1', ...r.mapa.paraElServidor(mapa) }))
  assert.deepEqual(llega.mesas.map((x, i) => r.mapa.delServidor(x, mapa.mesas[i].mesero)), copia(mapa.mesas))
  assert.ok(mapa.mesas.some((x) => x.x % 1 !== 0) && mapa.mesas.some((x) => x.lados), 'la prueba lleva medios puntos y sillas movidas')
})

// ─── En vivo ────────────────────────────────────────────────────────────────

test('sin nada guardado, la sesión es la de hoy', async () => {
  const v = await ventana()
  const { mapa, ...s } = v.sesion()
  assert.deepEqual(s.mesas.map(({ cocina, espera, ...m }) => m), v.EJEMPLO.mesas.map(({ espera, ...m }) => m))
  // Más el IVA con que se abrió cada cuenta: el de fábrica.
  assert.deepEqual(Object.keys(s).sort(), [...Object.keys(v.EJEMPLO), 'ivas'].sort())
  assert.ok(Object.values(s.ivas).every((iva) => iva.puntosBase === 0))
  assert.deepEqual(v.zonas(), r.ZONAS)
  assert.equal(v.disco.guardado.size, 0)
  assert.equal(v.nombreDeMesa(5), 'Mesa 5')
})

test('mover una mesa con cuenta no toca su cuenta, y se queda guardado', async () => {
  const v = await ventana()
  const antes = v.mesa(5)
  const { comandas, cocina, pagos } = v.sesion()
  bien(v.editor.pasarASeccion(5, 'terraza'))
  const { zona, x, y, id, nombre, lados, ...queda } = v.mesa(5)
  assert.equal(zona, 'terraza')
  assert.deepEqual({ ...queda, zona: 'salon', x: antes.x, y: antes.y }, antes)
  assert.deepEqual([v.sesion().comandas, v.sesion().cocina, v.sesion().pagos], [comandas, cocina, pagos])
  const otra = await ventana(v.disco)
  assert.deepEqual([otra.mesa(5).zona, otra.mesa(5).x, otra.mesa(5).y], ['terraza', x, y])
  assert.equal(otra.consumoDe(otra.sesion(), 5), v.consumoDe(v.sesion(), 5))
})

test('cambiar el número se lleva cuenta, comanda, cocina, descuento y cliente', async () => {
  const v = await ventana()
  v.ponerDescuento(5, { tipo: 'pct', valor: 10, motivo: 'Cortesía' }, 'Ana')
  v.ponerCliente(5, 'luna')
  v.elegirMesa(5)
  const [debe, lineas] = [v.consumoDe(v.sesion(), 5), v.lineasDe(v.sesion(), 5)]
  const enCocina = v.rondasDe(v.sesion(), 5).map((c) => c.id)
  assert.ok(enCocina.length)
  assert.equal(bien(v.editor.nombrarMesa(5, '50')).n, 50)
  const s = v.sesion()
  assert.equal(v.mesa(5), undefined)
  assert.deepEqual([v.consumoDe(s, 50), v.lineasDe(s, 50), s.clienteDe[50], s.mesa], [debe, lineas, 'luna', 50])
  assert.deepEqual(v.rondasDe(s, 50).map((c) => c.id), enCocina)
  assert.ok(s.rebajas.every((x) => x.mesa === 50) && s.rebajas.length === 1)
  assert.equal(v.consumoDe(s, 5), 0)
  // Otra toma el 5: empieza limpia, y su primera comanda no repite el id de la que se fue.
  bien(v.editor.nombrarMesa(4, '5'))
  v.abrirMesa(5, 2, 0)
  v.agregar(5, lineas[0].platillo, lineas[0].opciones)
  const { id } = v.enviarACocina(5)
  assert.equal(v.sesion().cocina.filter((c) => c.id === id).length, 1)
  // Deshacer dos veces: cada quien con su número y con lo suyo.
  bien(v.editor.deshacer())
  bien(v.editor.deshacer())
  assert.equal(v.consumoDe(v.sesion(), 5), debe)
  assert.equal(v.mesa(4).estado, 'esperando')
  assert.equal(v.rondasDe(v.sesion(), 4)[0].id, id)
})

test('una mesa nueva sirve en todo el recorrido', async () => {
  const v = await ventana()
  const { n } = bien(v.editor.anadirMesa('terraza'))
  assert.equal(n, 23)
  assert.equal(v.reservarMesa(n, { hora: '21:00', nombre: 'Prueba', personas: 2 }), true)
  assert.equal(v.moverReserva(n, 4), true)
  v.abrirMesa(n, 4, 1)
  const [linea] = v.lineasDe(v.sesion(), 5)
  v.agregar(n, linea.platillo, linea.opciones, 2)
  const { id } = v.enviarACocina(n)
  v.llegoComanda(id)
  v.tomarComanda(id)
  assert.equal(v.mesa(n).cocina.fase, 'encurso')
  v.sacarComanda(id)
  v.servirComanda(id)
  assert.equal(v.mesa(n).estado, 'comiendo')
  // Mover la cuenta a otra nueva, unirla, separarla y cobrarla.
  const otra = bien(v.editor.anadirMesa('salon')).n
  const debe = v.consumoDe(v.sesion(), n)
  assert.ok(debe > 0)
  assert.equal(v.moverCuenta(n, otra), true)
  v.limpiarMesa(n)
  v.unirMesas(otra, n)
  mal(v.editor.quitarMesa(n), /unida/)
  v.separarMesas(otra)
  v.pedirCuenta(otra)
  v.registrarPago({ folio: v.folioNuevo(v.sesion()), mesa: otra, metodo: 'efectivo', total: debe, propina: 0 })
  v.cobrarMesa(otra)
  assert.equal(v.mesa(otra).cobrado, debe)
  mal(v.editor.quitarMesa(otra), /en uso/)
  v.limpiarMesa(otra)
  const pagos = v.sesion().pagos
  bien(v.editor.quitarMesa(otra))
  assert.deepEqual(v.sesion().pagos, pagos)
})

test('deshacer sólo mueve el mapa: la cuenta y el cobro de entre medias se quedan', async () => {
  const v = await ventana()
  const { x, y } = v.mesa(4)
  bien(v.editor.soltarMesa(4, 'p1', 40, 38))
  v.abrirMesa(4, 2, 1)
  const cuantos = v.sesion().pagos.length
  v.registrarPago({ folio: 'MP-1', mesa: 3, metodo: 'efectivo', total: 100, propina: 0 })
  v.cobrarMesa(3)
  bien(v.editor.deshacer())
  assert.deepEqual([v.mesa(4).x, v.mesa(4).y, v.mesa(4).estado, v.mesa(4).comensales], [x, y, 'sentada', 2])
  assert.deepEqual([v.sesion().pagos.length, v.mesa(3).estado], [cuantos + 1, 'limpiar'])
  assert.equal(v.disco.guardado.size, 0, 'como al principio: no queda nada guardado')
  // Y al revés: el «Deshacer» de una mesa no le regresa su lugar de antes.
  const antes = v.mesa(6)
  v.pedirCuenta(6)
  bien(v.editor.nombrarMesa(6, 'Ventana'))
  assert.equal(v.restaurarMesa(antes, 'cuenta'), true)
  assert.deepEqual([v.mesa(6).estado, v.mesa(6).nombre], [antes.estado, 'Ventana'])
})

test('deshacer la mesa que ya tiene gente dice por qué, y no la toca', async () => {
  const v = await ventana()
  const { n } = bien(v.editor.anadirMesa('salon'))
  v.abrirMesa(n, 2, 0)
  const x = mal(v.editor.deshacer(), /La 23 tiene la cuenta abierta/)
  assert.equal(x.mesa, n)
  assert.equal(v.mesa(n).comensales, 2)
  assert.equal(v.editor.mapa().puedeDeshacer, true)
  v.liberarMesa(n)
  bien(v.editor.deshacer())
  assert.equal(v.mesa(n), undefined)
  bien(v.editor.rehacer())
  assert.equal(v.mesa(n).estado, 'libre')
})

test('ni deshacer ni el mapa de siempre dejan sin silla a quien ya se sentó', async () => {
  const v = await ventana()
  const { sillas } = v.mesa(4)
  bien(v.editor.ponerSillas(4, sillas + 2))
  v.abrirMesa(4, sillas + 1, 0)
  mal(v.editor.deshacer(), new RegExp(`^La 4 tiene ${sillas + 1} personas sentadas: le faltarían sillas\\.$`))
  mal(v.editor.restablecerMapa(), /^La 4 tiene \d+ personas sentadas/)
  assert.equal(v.mesa(4).sillas, sillas + 2)
  v.liberarMesa(4)
  bien(v.editor.deshacer())
  assert.equal(v.mesa(4).sillas, sillas)
})

test('deshacer un «quitar» devuelve la misma mesa, como estaba', async () => {
  const v = await ventana()
  const antes = v.mesa(20)
  assert.equal(antes.estado, 'fuera')
  bien(v.editor.quitarMesa(20))
  bien(v.editor.deshacer())
  const { id, ...queda } = v.mesa(20)
  assert.deepEqual(copia(queda), copia(antes))
})

test('si otra ventana le dio su número a otra, deshacer dice por qué y no la duplica', async () => {
  const a = await ventana()
  bien(a.editor.quitarMesa(9))
  const b = await ventana(a.disco)
  globalThis.localStorage = a.disco
  bien(b.editor.nombrarMesa(4, '9'))
  a.avisar()
  assert.equal(a.mesa(9).id, 'm4')
  const x = mal(a.editor.deshacer(), /El número 9 ya lo tiene otra mesa, en Salón/)
  assert.equal(x.mesa, 9)
  assert.equal(a.sesion().mesas.filter((m) => m.n === 9).length, 1)
})

test('rehacer se vacía con un cambio nuevo, el historial llega a 50 y no se guarda', async () => {
  const v = await ventana()
  bien(v.editor.anadirMesa('salon'))
  bien(v.editor.deshacer())
  assert.equal(v.editor.mapa().puedeRehacer, true)
  bien(v.editor.nombrarMesa(4, 'Privado'))
  assert.equal(v.editor.mapa().puedeRehacer, false)
  mal(v.editor.rehacer(), /nada que rehacer/)
  for (let k = 0; k < 60; k++) bien(v.editor.nombrarMesa(4, `Privado ${k}`))
  let pasos = 0
  while (v.editor.deshacer().ok) pasos++
  assert.equal(pasos, 50)
  assert.equal(v.mesa(4).nombre, 'Privado 9')
  assert.deepEqual([...v.disco.guardado.keys()], [CLAVE])
  const otra = await ventana(v.disco)
  assert.equal(otra.editor.mapa().puedeDeshacer, false)
  // Lo que no cambia nada no es un paso.
  bien(otra.editor.ponerSillas(1, 4))
  assert.equal(otra.editor.mapa().puedeDeshacer, false)
})

test('varias flechas seguidas se deshacen de una vez; con una pausa, u otra mesa, no', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-22T20:00:00Z') })
  const v = await ventana()
  const { mapa, correrMesa, deshacer, rehacer, acomodar } = v.editor
  bien(acomodar(['salon', 'terraza', 'barra']))
  const x = v.mesa(9).x
  for (let k = 0; k < 4; k++) { bien(correrMesa(9, 0.5, 0)); t.mock.timers.tick(700) }
  assert.equal(v.mesa(9).x, x + 2)
  bien(deshacer())
  assert.equal(v.mesa(9).x, x)
  bien(rehacer())
  assert.equal(v.mesa(9).x, x + 2)
  t.mock.timers.tick(900)
  bien(correrMesa(9, 0.5, 0))
  bien(deshacer())
  assert.equal(v.mesa(9).x, x + 2, 'después de una pausa es otro paso')
  // Otra mesa de por medio también corta.
  const x4 = v.mesa(4).x
  bien(correrMesa(9, -0.5, 0)); bien(correrMesa(4, 0, 0.5)); bien(correrMesa(9, -0.5, 0))
  bien(deshacer())
  assert.equal(v.mesa(9).x, x + 1.5)
  bien(deshacer())
  assert.equal(v.mesa(4).x, x4)
  // De ida y vuelta: no queda paso.
  bien(deshacer())
  bien(deshacer())
  bien(correrMesa(9, 0.5, 0)); bien(correrMesa(9, -0.5, 0))
  bien(deshacer())
  assert.equal(mapa().puedeDeshacer, false)
  assert.equal(v.disco.guardado.size, 0)
})

test('quién atiende: cambia mesa y comandas, y deshacer se la regresa a quien la tenía', async () => {
  const v = await ventana()
  v.pasarMesa(5, 2)
  bien(v.editor.ponerQuienAtiende(5, 1))
  assert.equal(v.mesa(5).mesero, 1)
  assert.ok(v.rondasDe(v.sesion(), 5).every((c) => c.mesero === 1))
  bien(v.editor.deshacer())
  assert.equal(v.mesa(5).mesero, 2)
  bien(v.editor.ponerQuienAtiende(1, 3))
  assert.equal(v.mesa(2).mesero, 3, 'la unida va con ella')
  // Otra persona la tomó entretanto: deshacer no se la quita.
  bien(v.editor.ponerQuienAtiende(5, 1))
  v.pasarMesa(5, 0)
  bien(v.editor.deshacer())
  assert.equal(v.mesa(5).mesero, 0)
  mal(v.editor.ponerQuienAtiende(5, 99), /equipo/)
})

test('cerrar una sección: con mesas ocupadas o reservadas no; cerrada no se ve y al abrirla vuelve igual', async () => {
  const v = await ventana()
  mal(v.editor.abrirSeccion('terraza', false), /En Terraza hay \d+ mesas ocupadas/)
  for (const n of [19, 21]) { v.cobrarMesa(n); v.limpiarMesa(n) }
  const antes = v.sesion().mesas.filter((m) => m.zona === 'barra')
  bien(v.editor.abrirSeccion('barra', false))
  assert.equal(v.sesion().mesas.some((m) => m.zona === 'barra'), false)
  assert.equal('barra' in v.zonas(), false)
  assert.equal(v.editor.mapa().mesas.filter((m) => m.zona === 'barra').length, 4, 'el editor sí las ve')
  // Con la terraza todavía cerrada, no se le puede meter una mesa con cuenta.
  mal(v.editor.pasarASeccion(5, 'barra'), /La 5 tiene la cuenta abierta/)
  bien(v.editor.abrirSeccion('barra', true))
  assert.deepEqual(v.sesion().mesas.filter((m) => m.zona === 'barra').map(({ id, ...m }) => copia(m)), antes.map(copia))
})

test('dos ventanas: la otra toma el mapa nuevo sin perder su cuenta', async () => {
  const a = await ventana()
  const b = await ventana(a.disco)
  b.abrirMesa(4, 2, 1)
  const [linea] = b.lineasDe(b.sesion(), 5)
  b.agregar(4, linea.platillo, linea.opciones)
  bien(a.editor.nombrarMesa(4, 'Privado'))
  bien(a.editor.soltarMesa(4, 'p1', 40, 38))
  b.avisar()
  assert.deepEqual([b.mesa(4).nombre, b.mesa(4).x, b.mesa(4).estado, b.lineasDe(b.sesion(), 4).length], ['Privado', a.mesa(4).x, 'sentada', 1])
  b.avisar('otra-cosa')
  // Allá la quitan mientras aquí tiene cuenta: espera, lo dice, y se pone al quedar libre.
  bien(a.editor.quitarMesa(4))
  b.avisar()
  assert.equal(b.mesa(4).estado, 'sentada')
  mal(b.editor.anadirMesa('salon'), /cambió en otra ventana.*Privado/)
  b.liberarMesa(4)
  assert.equal(b.mesa(4), undefined)
  assert.equal(bien(b.editor.anadirMesa('salon')).n, 23)
})

test('si el aparato no deja guardar, lo dice y se puede reintentar', async () => {
  const v = await ventana()
  v.disco.lleno = true
  bien(v.editor.anadirMesa('salon'))
  assert.equal(v.editor.mapa().guardado, false)
  assert.equal(v.mesa(23).estado, 'libre')
  mal(v.editor.reintentarGuardar(), /no dejó guardar/)
  v.disco.lleno = false
  bien(v.editor.reintentarGuardar())
  assert.equal(v.editor.mapa().guardado, true)
  assert.ok(v.disco.guardado.has(CLAVE))
})

test('restablecer regresa el mapa de siempre, y se puede deshacer', async () => {
  const v = await ventana()
  bien(v.editor.pisoNuevo())
  bien(v.editor.nombrarMesa(5, '77'))
  const debe = v.consumoDe(v.sesion(), 77)
  bien(v.editor.restablecerMapa())
  assert.equal(v.disco.guardado.size, 0)
  assert.deepEqual([v.editor.mapa().pestanas.length, v.consumoDe(v.sesion(), 5)], [1, debe])
  bien(v.editor.deshacer())
  assert.equal(v.consumoDe(v.sesion(), 77), debe)
})

test('al azar, con gente en las mesas: ninguna acción, ni deshacer, pierde o inventa una cuenta', async () => {
  for (const semilla of SEMILLAS) {
    const v = await ventana()
    const dado = azar(semilla)
    const uno = (lista) => lista[Math.floor(dado() * lista.length)]
    const total = () => Math.round(v.sesion().mesas.reduce((t, m) => t + v.consumoDe(v.sesion(), m.n), 0) * 100)
    const pendientes = () => v.sesion().cocina.filter((c) => !c.servida).map((c) => c.id).sort()
    /** Lo que le importa a la gente que está sentada, sin el número ni el lugar de su mesa. */
    const gente = () => v.sesion().mesas.filter((m) => m.comensales > 0 || m.reserva).map((m) => [m.id, m.estado, m.comensales, m.consumo, m.reserva?.nombre, v.lineasDe(v.sesion(), m.n).length].join()).sort()
    bien(v.editor.nombrarMesa(4, 'Privado'))
    const antes = [total(), pendientes(), gente()]
    for (let k = 0; k < 120; k++) {
      const e = v.editor
      const { mesas, secciones, pestanas } = e.mapa()
      const [m, x, p] = [uno(mesas), uno(secciones), uno(pestanas)]
      const cual = uno([
        () => e.anadirMesa(x.id), () => e.soltarMesa(m.n, p.id, dado() * 100, dado() * 62), () => e.quitarMesa(m.n), () => e.nombrarMesa(m.n, String(1 + Math.floor(dado() * 40))),
        () => e.pasarASeccion(m.n, x.id), () => e.abrirSeccion(x.id, dado() < 0.6), () => e.quitarSeccion(x.id), () => e.sacarSeccion(x.id), () => e.juntarSeccion(x.id, p.id), () => e.seccionNueva(p.id),
        () => e.acomodar(secciones.map((s) => s.id)), () => e.ponerQuienAtiende(m.n, Math.floor(dado() * 5)), () => e.restablecerMapa(), e.deshacer, e.deshacer, e.deshacer, e.rehacer, e.rehacer,
      ])
      const h = cual()
      const que = `semilla ${semilla}, paso ${k}: ${cual}`
      if (!h.ok) assert.ok(h.porque.length > 10, que)
      assert.deepEqual([total(), pendientes(), gente()], antes, que)
      const s = v.sesion()
      assert.equal(new Set(s.mesas.map((a) => a.n)).size, s.mesas.length, `${que}: números repetidos`)
      assert.ok(s.mesas.every((a) => a.unidaCon === undefined || s.mesas.some((b) => b.n === a.unidaCon)), `${que}: una se quedó sin su pareja`)
      assert.ok(!s.mesas.length || s.mesas.some((a) => a.n === s.mesa), `${que}: la que se atiende existe`)
      assert.deepEqual(r.mapa.leerMapa(copia(s.mapa)), copia(s.mapa), `${que}: lo guardado se puede leer`)
    }
  }
})

test('un mapa guardado que ya no trae una mesa del ejemplo abre bien', async () => {
  const disco = aparato()
  const m = copia(r.mapa.MAPA_DE_SIEMPRE)
  m.mesas = m.mesas.filter((x) => x.n !== 5 && x.n !== 2)
  m.secciones[1].apagada = true
  disco.setItem(CLAVE, JSON.stringify(m))
  const v = await ventana(disco)
  const s = v.sesion()
  assert.equal(v.mesa(5), undefined)
  assert.deepEqual([v.mesa(1).estado, v.mesa(1).unidaCon], ['comiendo', undefined], 'la 1 ya no tiene con quién estar unida')
  assert.ok(s.mesas.some((x) => x.n === s.mesa))
  // Las bolsas para llevar (arriba de 1000) no son de ninguna mesa.
  assert.ok(s.cocina.every((c) => c.servida || c.mesa > 1000 || s.mesas.some((x) => x.n === c.mesa)))
  bien(v.editor.abrirSeccion('terraza', true))
  assert.equal(v.mesa(12).estado, 'libre')
  // Una comanda de ejemplo para una mesa que no está, no entra.
  v.entraComanda({ ...v.EJEMPLO.cocina[0], id: 'x', mesa: 5 })
  assert.ok(!v.sesion().cocina.some((c) => c.id === 'x'))
})

test('una mesa con nombre propio se dice así, sin artículo, y su QR abre sólo si está en el mapa', async () => {
  const v = await ventana()
  assert.equal(v.mesaDelCodigo('Mesa 23'), null, 'todavía no existe')
  const { n } = v.editor.anadirMesa('salon')
  assert.equal(n, 23)
  assert.deepEqual([v.nombres.laMesa(n), v.nombres.mesaEnFrase(n), v.nombres.LaMesa(n), v.nombres.lugarDe(n)], ['la mesa 23', 'mesa 23', 'La mesa 23', {}])
  v.editor.nombrarMesa(n, 'Privado')
  assert.deepEqual([v.nombres.laMesa(n), v.nombres.mesaEnFrase(n), v.nombres.LaMesa(n), v.nombres.lugarDe(n)], ['Privado', 'Privado', 'Privado', { lugar: 'Privado' }])
  assert.equal(v.mesaDelCodigo('Mesa 23'), 23)
  assert.equal(v.mesaDelCodigo('https://ejemplo.test/morphiqpos/mesas?mesa=23'), 23)
  v.editor.quitarMesa(n)
  assert.equal(v.mesaDelCodigo('Mesa 23'), null, 'quitada, su etiqueta ya no abre nada')
})
