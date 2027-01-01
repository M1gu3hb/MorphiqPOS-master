// El teléfono del comensal contra el servidor, con la red fallando en cada punto: leer el código, sumar, pedir, llamar, la cuenta y
// calificar cuentan una vez, y lo que se ve es lo que el servidor dijo. El servidor es de mentira, con las reglas del de verdad que
// aquí importan (packages/app/src/portal); contra el de verdad lo recorre el guion del navegador. Corre con `npm test`.
import assert from 'node:assert/strict'
import { readFile, rm } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const AQUI = fileURLToPath(new URL('../', import.meta.url))
const SALIDA = new URL('.portal-servidor.mjs', import.meta.url)
let m
before(async () => {
  await build({
    stdin: { contents: "export { creaServidor } from './src/portal/datos/servidor'; export { cuentaDe } from './src/portal/datos/cuenta'; export { NO, PARADAS } from './src/portal/textos'; export { sePregunta } from './src/portal/datos/carta'; export * as deAlla from './src/portal/datos/traducir'", resolveDir: AQUI, loader: 'ts' },
    bundle: true, format: 'esm', platform: 'node', outfile: fileURLToPath(SALIDA), alias: { '~': `${AQUI}src` }, define: { __MOTOR__: 'true' }, logLevel: 'silent',
  })
  m = await import(SALIDA)
})
after(() => rm(SALIDA, { force: true }))

const LLAVE = 'abcdefgh234567'
const TERMINO = { id: 'g-ter', nombre: 'Término', tipo: 'unica', obligatorio: true, minimo: null, maximo: null, opciones: [{ id: 'o-med', nombre: 'Medio', precioCentavos: 0 }, { id: 'o-bien', nombre: 'Bien cocido', precioCentavos: 0 }] }
const EXTRAS = { id: 'g-ext', nombre: 'Extras', tipo: 'multiple', obligatorio: false, minimo: null, maximo: 2, opciones: [{ id: 'o-que', nombre: 'Queso', precioCentavos: 1500 }, { id: 'o-agu', nombre: 'Aguacate', precioCentavos: 2000 }] }

/** Las reglas del de verdad que aquí importan. `corta`: qué le pasa a lo que sigue ('ida': no llega; 'vuelta': llega y se pierde la respuesta). */
function servidor() {
  let v = 0
  let c = 0
  const s = {
    pedidas: [], corta: [], hechas: new Map(), ajustes: { encendido: true, pide: true, llamar: true, cuenta: true, propina: true, porcentajes: [10, 15], confirma: 'mesero' },
    carta: [
      { id: 'sec-1', nombre: 'Entradas', platillos: [{ id: 'p-gua', nombre: 'Guacamole', descripcion: 'Con totopos', precio: 12000, foto: null, agotado: false, grupos: [] }] },
      { id: 'sec-2', nombre: 'De la brasa', platillos: [{ id: 'p-arr', nombre: 'Arrachera', descripcion: null, precio: 28000, foto: 'https://otro.sitio/x.jpg', agotado: false, grupos: [TERMINO, EXTRAS] }] },
    ],
    llave: LLAVE, yo: null, parada: null, abierta: false, lineas: [], rondas: [], llama: false, cuenta: null, toca: null, pagado: 0, hayLugar: true,
    platillo: (id) => s.carta.flatMap((x) => x.platillos).find((p) => p.id === id),
    mesa: () => ({
      version: v, parada: s.parada ?? (s.ajustes.encendido ? null : 'apagado'), toca: s.toca, mesa: { nombre: 'Mesa 5', sillas: 4, mesero: 'Memo', abierta: s.abierta }, yo: s.yo,
      gente: s.yo ? [{ id: s.yo, numero: 1, nombre: s.nombre ?? 'Teléfono 1', silla: 0 }] : [], miAlergia: s.alergia ?? '', sinAlergia: false,
      lineas: s.lineas.map((l) => ({ ...l, precio: l.ronda ? l.precio : s.precioDe(l), antes: !l.ronda && s.precioDe(l) !== l.precio ? l.precio : null, acabo: !l.ronda && s.platillo(l.platillo).agotado })),
      rondas: s.rondas, llama: s.llama ? { pidio: 1, llego: true } : null, cuenta: s.cuenta, delMesero: [], rebaja: 0, ivaAparte: 0, pagado: s.pagado, dejan: null, dice: null,
    }),
    precioDe: (l) => s.platillo(l.platillo).precio + s.platillo(l.platillo).grupos.flatMap((g) => g.opciones.filter((o) => l.opciones[g.id]?.includes(o.id))).reduce((t, o) => t + o.precioCentavos, 0),
    cambia: () => void v++,
    cambiaLaCarta: () => void (c++, v++),
    /** Cambió algo que no está en su cuenta: la mesa sigue igual. */
    cambiaSoloLaCarta: () => void c++,
    /** Cómo se ve: lo del negocio en la carta, sin los platillos. */
    negocio: 'Fonda de prueba', guardado: { diseno: 'color', cambios: { orden: ['sec-2', 'sec-1'] } }, colores: { 'sec-1': '#7a2233' },
    vista: () => [...JSON.stringify([s.negocio, s.guardado, s.colores, s.ajustes])].reduce((t, x) => (t * 31 + x.charCodeAt(0)) % 2_147_483_647, 7),
    /** La gerencia cambia cómo se ve. */
    viste: (con) => void (Object.assign(s, con), c++),
    /** Su reloj. El del teléfono va por su lado. */
    hora: Date.now,
  }
  let n = 0
  function gesto(g) {
    const huella = JSON.stringify({ ...g, visto: undefined })
    const ya = s.hechas.get(g.intento)
    if (ya) return ya.huella === huella ? ya.no : 'clave-usada'
    const no = hace(g)
    s.hechas.set(g.intento, { huella, no })
    if (!no) v++
    return no
  }
  function hace(g) {
    if (s.parada || !s.ajustes.encendido) return 'no-se-puede'
    const mias = s.lineas.filter((l) => l.de === s.yo && !l.ronda)
    if (g.que === 'sumar') {
      if (s.platillo(g.platillo).agotado) return 'agotado'
      const igual = mias.find((l) => l.platillo === g.platillo && JSON.stringify(l.opciones) === JSON.stringify(g.opciones) && l.nota === (g.nota ?? null))
      if (igual) igual.cantidad += g.cantidad
      else s.lineas.push({ id: `L${++n}`, de: s.yo, platillo: g.platillo, nombre: s.platillo(g.platillo).nombre, cantidad: g.cantidad, opciones: g.opciones, nota: g.nota ?? null, precio: s.precioDe({ platillo: g.platillo, opciones: g.opciones }), ronda: null, aparte: false })
      return null
    }
    if (g.que === 'quitar') {
      const l = mias.find((x) => x.id === g.linea)
      if (!l) return 'no-existe'
      if (--l.cantidad < 1) s.lineas = s.lineas.filter((x) => x !== l)
      return null
    }
    if (g.que === 'pedir') {
      const van = s.lineas.filter((l) => !l.ronda && !s.platillo(l.platillo).agotado)
      if (!van.length) return 'vacio'
      if (van.some((l) => s.precioDe(l) > (g.visto[l.id] ?? l.precio))) return van.forEach((l) => (l.precio = s.precioDe(l))), v++, 'subio'
      s.rondas.push({ id: `R${s.rondas.length + 1}`, pidio: 1, llego: true, fase: s.ajustes.confirma === 'mesa' ? 'recibido' : 'enviando', hechas: [] })
      van.forEach((l) => ((l.precio = s.precioDe(l)), (l.ronda = s.rondas.at(-1).id)))
      return null
    }
    if (g.que === 'llamar') return (s.llama = g.si), null
    if (g.que === 'cuenta') {
      if (s.rondas.some((r) => r.fase === 'enviando')) return 'sin-confirmar'
      return (s.cuenta = g.si === false ? null : { pidio: 1, llego: true, propina: g.propina ?? null }), null
    }
    if (g.que === 'nombre') return (s.nombre = g.nombre), null
    if (g.que === 'alergia') return (s.alergia = g.texto), null
    if (g.que === 'calificar') return (s.nota = g.nota), (s.toca = null), null
    return 'datos'
  }
  const RUTAS = {
    sentarse({ llave }) {
      if (llave !== s.llave) return { no: null, mesa: { ...s.mesa(), parada: 'codigo-viejo', yo: null, mesa: { nombre: '', sillas: 0, mesero: '', abierta: false }, gente: [], lineas: [] } }
      if (!s.hayLugar) return { no: 'mesa-llena', mesa: { ...s.mesa(), yo: null } }
      if (s.ajustes.encendido) s.yo ??= 'yo-1'
      return { no: null, mesa: s.mesa() }
    },
    'mesa-del-comensal': ({ version, carta, vista }) => ({
      ...(version === v ? { igual: true } : s.yo ? { ...s.mesa(), ...(!s.ajustes.encendido && { yo: null, gente: [], lineas: [] }) } : { ...s.mesa(), parada: 'cerrada', mesa: { nombre: '', sillas: 0, mesero: '', abierta: false } }),
      ahora: new Date(s.hora()).toISOString(),
      ...((carta !== undefined || (vista !== undefined && vista !== s.vista())) && s.yo && { carta: RUTAS['carta-del-comensal']({ version: carta }) }),
    }),
    'carta-del-comensal': ({ version }) => {
      if (!s.yo) throw 'NO_ENCONTRADO'
      return version === c ? { igual: true } : { version: c, vista: s.vista(), negocio: { nombre: s.negocio, lugar: 'Centro' }, guardado: s.guardado, colores: s.colores, puede: s.ajustes, secciones: s.carta }
    },
    'gesto-del-comensal': (g) => ({ no: gesto(g), mesa: s.mesa() }),
  }
  s.atiende = async (accion, cuerpo) => {
    s.pedidas.push({ accion, ...structuredClone(cuerpo), a: s.hora() })
    const pasa = accion === 'gesto-del-comensal' || s.cortaTodo ? s.corta.shift() : undefined
    if (pasa === 'ida') return { ok: false, codigo: 'SIN_RESPUESTA' }
    if (pasa === 'cruce') return { ok: false, codigo: 'CONFLICTO_ESTADO' }
    if (s.dice) return { ok: false, codigo: s.dice, ...(s.espera && { espera: s.espera }) }
    let datos
    try {
      datos = structuredClone(RUTAS[accion](structuredClone(cuerpo)))
    } catch (e) {
      if (typeof e !== 'string') throw e
      return { ok: false, codigo: e }
    }
    return pasa === 'vuelta' ? { ok: false, codigo: 'SIN_RESPUESTA' } : { ok: true, datos }
  }
  s.gestos = () => s.pedidas.filter((p) => p.accion === 'gesto-del-comensal')
  return s
}

const caja = () => {
  const x = new Map()
  return { getItem: (k) => x.get(k) ?? null, setItem: (k, v) => void x.set(k, v), removeItem: (k) => void x.delete(k) }
}
/** Un teléfono de verdad en lo que importa: su reloj se mueve a mano. */
function telefono(s, antes = {}) {
  let ahora = 1_000_000
  let ids = antes.ids ?? 0
  const relojes = new Set()
  const [red, vista, toques] = [new Set(), new Set(), new Set()]
  s.hora = () => 1_700_000_001_234 + ahora
  const t = {
    disco: antes.disco ?? caja(), propio: antes.propio ?? caja(), hay: true, escondido: false,
    /** Lo que tarda cada respuesta (ms). `Infinity`: se pierde. */
    tarda: () => 0,
    /** Cuántas se dejaron de esperar. */
    cortadas: 0,
    /** `tope`: lo que se le espera; si no se dice, diez segundos. */
    async pide(a, c, tope = 10_000) {
      if (!t.hay) return { ok: false, codigo: 'SIN_RESPUESTA' }
      const ms = t.tarda(a)
      const r = await s.atiende(a, c)
      if (ms) await new Promise((f) => relojes.add({ f, a: ahora + Math.min(ms, tope) }))
      if (ms <= tope) return r
      t.cortadas++
      return { ok: false, codigo: 'SIN_RESPUESTA' }
    },
    hayRed: () => t.hay, oyeRed: (f) => (red.add(f), () => red.delete(f)), seVe: () => !t.escondido, oyeVista: (f) => (vista.add(f), () => vista.delete(f)),
    oyeToque: (f) => (toques.add(f), () => toques.delete(f)),
    ahora: () => ahora,
    despierta: 0,
    luego(f, ms) {
      t.despierta++
      const r = { f, a: ahora + ms }
      relojes.add(r)
      return () => relojes.delete(r)
    },
    id: () => `i-${++ids}`,
    recargada: () => !!antes.recargada,
    red(si) {
      t.hay = si
      red.forEach((f) => f())
    },
    toca: () => toques.forEach((f) => f()),
    esconde(si) {
      t.escondido = si
      vista.forEach((f) => f())
    },
    async pasan(ms) {
      const hasta = ahora + ms
      for (;;) {
        await quieto()
        const r = [...relojes].filter((x) => x.a <= hasta).sort((a, b) => a.a - b.a)[0]
        if (!r) break
        relojes.delete(r)
        ahora = Math.max(ahora, r.a)
        r.f()
      }
      ahora = hasta
      await quieto()
    },
    sigue: () => ({ disco: t.disco, propio: t.propio, ids }),
  }
  return t
}
const quieto = async () => {
  for (let k = 0; k < 40; k++) await Promise.resolve()
  await new Promise((si) => setImmediate(si))
}
async function sentado(s = servidor(), antes) {
  const t = telefono(s, antes)
  const p = m.creaServidor({ llave: LLAVE, telefono: t })
  await p.lista
  return { s, t, p, f: () => p.foto() }
}
const sumar = (platillo, mas = {}) => ({ que: 'sumar', platillo, cantidad: 1, opciones: {}, ...mas })

test('el código sienta a uno, y llega la carta de ese negocio con sus precios, sus opciones y su diseño', async () => {
  const { s, p, f } = await sentado()
  assert.deepEqual(s.pedidas.map((x) => x.accion), ['sentarse', 'carta-del-comensal'])
  assert.equal(f().parada, null)
  assert.equal(f().trayendo, false)
  assert.equal(f().negocio.nombre, 'Fonda de prueba')
  assert.deepEqual(f().carta.map((x) => [x.nombre, x.precio, x.categoria]), [['Guacamole', 12000, 'entradas'], ['Arrachera', 28000, 'brasa']])
  assert.deepEqual(f().guardado.cambios.orden, ['brasa', 'entradas'])
  assert.deepEqual(f().colores, { entradas: '#7a2233' })
  const arrachera = f().carta[1]
  assert.equal(arrachera.foto, undefined) // de otro sitio no entra
  assert.deepEqual(arrachera.grupos.map((g) => [g.nombre, g.modo, g.maximo]), [['Término', 'una', undefined], ['Extras', 'varias', 2]])
  assert.equal(m.sePregunta(arrachera), true)
  assert.equal(m.sePregunta(f().carta[0]), false)
  p.cierra()
})

test('se suma, se pide y se ve cómo va; el precio es el del servidor y va lo que se vio', async () => {
  const { s, t, p, f } = await sentado()
  assert.equal(await p.hacer(sumar('p-arr', { opciones: { 'g-ter': ['o-med'], 'g-ext': ['o-que'] }, nota: 'Sin sal' })), null)
  assert.equal(await p.hacer(sumar('p-gua')), null)
  assert.deepEqual(f().lineas.map((l) => [l.nombre, l.precio, l.resumen]), [['Arrachera', 29500, 'Medio · con queso · «Sin sal»'], ['Guacamole', 12000, '']])
  assert.equal(await p.hacer({ que: 'pedir', intento: 'pide-1' }), null)
  assert.deepEqual(s.gestos().at(-1).visto, { L1: 29500, L2: 12000 })
  assert.equal(f().fase, 'enviando')
  assert.equal(f().recibido, true)
  assert.equal(f().porSalir, false)
  s.rondas[0].fase = 'encurso'
  s.cambia()
  await t.pasan(4_600)
  assert.equal(f().fase, 'encurso')
  p.cierra()
})

test('el doble toque en pedir manda uno', async () => {
  const { s, p } = await sentado()
  await p.hacer(sumar('p-gua'))
  const van = await Promise.all([p.hacer({ que: 'pedir', intento: 'uno' }), p.hacer({ que: 'pedir', intento: 'uno' })])
  assert.deepEqual(van, [null, null])
  assert.equal(s.rondas.length, 1)
  p.cierra()
})

test('se pierde la respuesta: queda guardado, sale con la misma clave y cuenta una', async () => {
  const { s, t, p, f } = await sentado()
  s.corta = ['vuelta']
  assert.equal(await p.hacer(sumar('p-gua')), null)
  assert.equal(f().lineas.length, 1)
  await t.pasan(30_000)
  const [a, b] = s.gestos()
  assert.equal(a.intento, b.intento)
  assert.deepEqual(s.lineas.map((l) => l.cantidad), [1])
  assert.equal(f().lineas[0].id, 'L1')
  p.cierra()
})

test('sin internet se junta y se pide; al volver sale todo en orden, y recargar en medio no lo repite', async () => {
  const { s, t, p, f } = await sentado()
  t.red(false)
  await p.hacer(sumar('p-gua'))
  await p.hacer(sumar('p-gua'))
  assert.deepEqual(f().lineas.map((l) => [l.nombre, l.cantidad]), [['Guacamole', 2]])
  assert.equal(f().sinRed, true)
  await p.hacer({ que: 'quitar', linea: f().lineas[0].id })
  assert.equal(await p.hacer({ que: 'pedir', intento: 'sin-red' }), null)
  assert.equal(f().porSalir, true)
  assert.equal(f().recibido, false) // nadie lo tiene todavía, y no se dice que sí
  assert.equal(await p.hacer({ que: 'llamar', si: true }), 'sin-red')
  assert.equal(s.gestos().length, 0)
  p.cierra()
  // Se recarga la página, ya con internet.
  const otro = await sentado(s, { ...t.sigue(), recargada: true })
  await otro.t.pasan(1_000)
  assert.equal(s.pedidas.filter((x) => x.accion === 'sentarse').length, 1)
  assert.deepEqual(s.gestos().map((g) => g.que), ['sumar', 'sumar', 'quitar', 'pedir'])
  assert.deepEqual(s.lineas.map((l) => [l.cantidad, l.ronda]), [[1, 'R1']])
  assert.equal(otro.f().porSalir, false)
  assert.equal(otro.f().recibido, true)
  otro.p.cierra()
})

test('algo subió de precio: no sale nada, se ve el de ahora y al pedir otra vez sí sale', async () => {
  const { s, p, f } = await sentado()
  await p.hacer(sumar('p-gua'))
  s.platillo('p-gua').precio = 13000
  s.cambiaLaCarta()
  assert.equal(await p.hacer({ que: 'pedir' }), 'subio')
  await quieto()
  assert.equal(s.rondas.length, 0)
  assert.equal(f().lineas[0].precio, 13000)
  assert.equal(f().carta[0].precio, 13000)
  assert.ok(m.NO.subio)
  assert.equal(await p.hacer({ que: 'pedir' }), null)
  assert.equal(s.rondas.length, 1)
  p.cierra()
})

test('se agotó: se dice, y la carta se vuelve a traer', async () => {
  const { s, p, f } = await sentado()
  s.platillo('p-gua').agotado = true
  s.cambiaLaCarta()
  assert.equal(await p.hacer(sumar('p-gua')), 'agotado')
  await quieto()
  assert.equal(f().carta[0].agotado, true)
  p.cierra()
})

test('una clave que ya era de otra cosa se cambia sola: el pedido no se pierde ni se da por hecho', async () => {
  const { s, p } = await sentado()
  await p.hacer({ ...sumar('p-gua'), intento: 'misma' })
  assert.equal(await p.hacer({ que: 'pedir', intento: 'misma' }), null)
  assert.equal(s.rondas.length, 1)
  assert.notEqual(s.gestos().at(-1).intento, 'misma')
  p.cierra()
})

test('la cuenta espera a que el mesero confirme; después sale con su propina, una sola vez', async () => {
  const { s, p, f } = await sentado()
  await p.hacer(sumar('p-gua'))
  await p.hacer({ que: 'pedir' })
  assert.equal(await p.hacer({ que: 'cuenta', propina: { modo: 'pct', valor: 10 } }), 'sin-confirmar')
  assert.match(m.NO['sin-confirmar'], /mesero/)
  s.rondas[0].fase = 'recibido'
  s.abierta = true
  s.cambia()
  assert.equal(await p.hacer({ que: 'cuenta', propina: { modo: 'pct', valor: 10 } }), null)
  assert.deepEqual(f().cuenta, { propina: { modo: 'pct', valor: 10 } })
  const cuenta = m.cuentaDe(f(), f().yo, f().cuenta.propina, f().carta)
  assert.deepEqual([cuenta.consumo, cuenta.propina, cuenta.total], [12000, 1200, 13200])
  p.cierra()
})

test('llamar no se guarda para después: si se pierde, se dice', async () => {
  const { s, p, f } = await sentado()
  s.corta = ['ida']
  assert.equal(await p.hacer({ que: 'llamar', si: true }), 'fallo')
  assert.equal(f().llama, false)
  assert.equal(await p.hacer({ que: 'llamar', si: true }), null)
  assert.equal(f().llama, true)
  assert.equal(s.gestos().length, 2)
  p.cierra()
})

test('se cruza con otro de la mesa: se repite con la misma clave', async () => {
  const { s, p } = await sentado()
  s.corta = ['cruce', 'cruce']
  assert.equal(await p.hacer(sumar('p-gua')), null)
  assert.equal(new Set(s.gestos().map((g) => g.intento)).size, 1)
  assert.deepEqual(s.lineas.map((l) => l.cantidad), [1])
  p.cierra()
})

test('código viejo, portal apagado, mesa llena y sin código: se dice cada uno, y no se pide nada más', async () => {
  const paradas = async (prepara, llave = LLAVE) => {
    const s = servidor()
    prepara(s)
    const t = telefono(s)
    const p = m.creaServidor({ llave, telefono: t })
    await p.lista
    const antes = s.pedidas.length
    await t.pasan(60_000)
    assert.equal(s.pedidas.length, antes)
    assert.equal(await p.hacer(sumar('p-gua')), 'no-se-puede')
    const { parada } = p.foto()
    p.cierra()
    assert.ok(m.PARADAS[parada], parada)
    return parada
  }
  assert.equal(await paradas((s) => (s.llave = 'otra-llave-nueva')), 'codigo-viejo')
  assert.equal(await paradas((s) => (s.ajustes.encendido = false)), 'apagado')
  assert.equal(await paradas((s) => (s.hayLugar = false)), 'llena')
  assert.equal(await paradas(() => {}, null), 'codigo-viejo')
})

test('se cierra la mesa: lo que no salió no se le carga a la que sigue', async () => {
  const { s, t, p, f } = await sentado()
  t.red(false)
  await p.hacer(sumar('p-gua'))
  s.parada = 'cerrada'
  s.cambia()
  t.red(true)
  await t.pasan(5_000)
  assert.equal(f().parada, 'cerrada')
  assert.equal(s.lineas.length, 0)
  assert.equal(t.disco.getItem('morphiqpos-portal-espera'), null)
  p.cierra()
})

test('apagan el portal con el teléfono abierto y lo vuelven a encender: se entera solo', async () => {
  const { s, t, p, f } = await sentado()
  s.ajustes = { ...s.ajustes, encendido: false }
  s.cambiaLaCarta()
  await t.pasan(4_600)
  assert.equal(f().parada, 'apagado')
  await t.pasan(60_000)
  s.ajustes = { ...s.ajustes, encendido: true }
  s.cambiaLaCarta()
  await t.pasan(4_600)
  assert.equal(f().parada, null)
  assert.ok(f().yo, 'sigue en su lugar')
  p.cierra()
})

/** Sentado, y luego se apaga el portal. `mas`: el tiempo que lleva apagado (ms). */
async function apagado(mas) {
  const x = await sentado()
  x.s.ajustes = { ...x.s.ajustes, encendido: false }
  x.s.cambiaLaCarta()
  await x.t.pasan(4_600)
  assert.equal(x.f().parada, 'apagado')
  await x.t.pasan(mas)
  x.s.pedidas.length = 0
  return x
}
const MEDIA_HORA = 30 * 60_000

test('con el portal apagado deja de preguntar a la media hora', async () => {
  const { s, t, p } = await apagado(MEDIA_HORA - 60_000)
  await t.pasan(50_000)
  assert.ok(s.pedidas.length > 5, 'todavía pregunta')
  await t.pasan(20_000)
  s.pedidas.length = 0
  await t.pasan(3 * 3_600_000)
  assert.equal(s.pedidas.length, 0)
  p.cierra()
})

test('callado por apagado: al tocar la pantalla o volver a ella pregunta una vez, y si sigue apagado se vuelve a callar', async () => {
  const { s, t, p } = await apagado(MEDIA_HORA + 60_000)
  // Muchos toques seguidos son una pregunta.
  for (let i = 0; i < 5; i++) t.toca()
  await t.pasan(600_000)
  assert.equal(s.pedidas.length, 1)
  t.esconde(true)
  await t.pasan(600_000)
  assert.equal(s.pedidas.length, 1, 'al irse no pregunta')
  t.esconde(false)
  await t.pasan(600_000)
  assert.equal(s.pedidas.length, 2)
  p.cierra()
  t.toca()
  await t.pasan(60_000)
  assert.equal(s.pedidas.length, 2, 'ya se fue de la página')
})

test('callado por apagado: si ya lo encendieron, al tocarla vuelve la carta y sigue como siempre', async () => {
  const { s, t, p, f } = await apagado(MEDIA_HORA + 60_000)
  s.ajustes = { ...s.ajustes, encendido: true }
  s.cambiaLaCarta()
  await t.pasan(60_000)
  assert.equal(f().parada, 'apagado')
  t.toca()
  await t.pasan(1_000)
  assert.equal(f().parada, null)
  s.pedidas.length = 0
  await t.pasan(60_000)
  assert.ok(s.pedidas.length > 10)
  // Otra vez apagado: la media hora cuenta desde ahora.
  s.ajustes = { ...s.ajustes, encendido: false }
  s.cambiaLaCarta()
  await t.pasan(10 * 60_000)
  s.pedidas.length = 0
  await t.pasan(60_000)
  assert.ok(s.pedidas.length > 10)
  p.cierra()
})

test('con la mesa andando, tocar la pantalla no pregunta de más', async () => {
  const { s, t, p } = await sentado()
  await t.pasan(60_000)
  const antes = s.pedidas.length
  for (let i = 0; i < 20; i++) t.toca()
  await quieto()
  assert.equal(s.pedidas.length, antes)
  p.cierra()
})

test('quieto, una llamada por vuelta y a la hora en punto del servidor; la carta va en la misma', async () => {
  const { s, t, p, f } = await sentado()
  const antes = s.pedidas.length
  await t.pasan(120_000)
  const van = s.pedidas.slice(antes)
  assert.deepEqual([...new Set(van.map((x) => x.accion))], ['mesa-del-comensal'])
  assert.ok(van.length <= 27, `${van.length} en dos minutos`)
  // La primera todavía no sabe qué hora es allá.
  assert.ok(van.slice(1).every((x) => x.a % 4_500 === 0), van.map((x) => x.a % 4_500).join())
  assert.equal(van.filter((x) => 'carta' in x).length, 2)
  s.platillo('p-arr').precio = 29000
  s.cambiaSoloLaCarta()
  await t.pasan(50_000)
  assert.equal(f().carta[1].precio, 29000)
  assert.ok(s.pedidas.slice(antes).every((x) => x.accion === 'mesa-del-comensal'))
  p.cierra()
})

test('lo que el negocio cambia de su portal se ve en la siguiente vuelta, sin una llamada de más', async () => {
  const { s, t, p, f } = await sentado()
  await t.pasan(20_000)
  const antes = s.pedidas.length
  const enCinco = async (con, que, queda) => {
    s.viste(con)
    await t.pasan(5_000)
    assert.deepEqual(que(), queda)
  }
  await enCinco({ guardado: { diseno: 'color', cambios: { letra: 'revista' } } }, () => f().guardado.cambios.letra, 'revista')
  await enCinco({ colores: { 'sec-1': '#123456' } }, () => f().colores, { entradas: '#123456' })
  await enCinco({ negocio: 'La Casa Nueva' }, () => f().negocio.nombre, 'La Casa Nueva')
  await enCinco({ ajustes: { ...s.ajustes, llamar: false } }, () => f().puede.llamar, false)
  await t.pasan(20_000)
  const van = s.pedidas.slice(antes)
  assert.deepEqual([...new Set(van.map((x) => x.accion))], ['mesa-del-comensal'])
  assert.ok(van.length <= 9, `${van.length} en 40 segundos`)
  p.cierra()
})

test('muchos cambios seguidos: se queda con el último, y sin red lo ve al volver', async () => {
  const { s, t, p, f } = await sentado()
  await t.pasan(10_000)
  for (const letra of ['clasica', 'revista', 'rotulo', 'cercana']) {
    s.viste({ guardado: { diseno: 'color', cambios: { letra } } })
    await t.pasan(700)
  }
  await t.pasan(5_000)
  assert.equal(f().guardado.cambios.letra, 'cercana')
  t.red(false)
  s.viste({ guardado: { diseno: 'color', cambios: { letra: 'limpia' } } })
  await t.pasan(60_000)
  assert.equal(f().guardado.cambios.letra, 'cercana')
  t.red(true)
  await t.pasan(0)
  assert.equal(f().guardado.cambios.letra, 'limpia')
  p.cierra()
})

test('si el servidor le dice que espere, espera lo que le dijo; si sólo dice que no, veinte segundos', async () => {
  const { s, t, p } = await sentado()
  const cuantas = async (ms) => {
    const van = s.pedidas.length
    await t.pasan(ms)
    return s.pedidas.length - van
  }
  await cuantas(10_000)
  Object.assign(s, { dice: 'DEMASIADOS_INTENTOS', espera: 60 })
  assert.equal(await cuantas(4_600), 1)
  assert.equal(await cuantas(55_000), 0)
  assert.equal(await cuantas(5_000), 1)
  Object.assign(s, { dice: 'NO_ENCONTRADO', espera: undefined })
  await cuantas(60_000)
  assert.equal(await cuantas(60_000), 3)
  // Ya lo atiende: otra vez a su paso.
  s.dice = undefined
  await cuantas(20_000)
  assert.ok((await cuantas(45_000)) >= 10)
  p.cierra()
})

test('escondido no pregunta nada, y al volver a verlo se pone al día sin esperar su vuelta', async () => {
  const { s, t, p, f } = await sentado()
  await t.pasan(10_000)
  t.esconde(true)
  const van = s.pedidas.length
  const desde = t.despierta
  await t.pasan(600_000)
  assert.equal(s.pedidas.length, van)
  assert.ok(t.despierta - desde <= 600 / 4.5 + 1, `su reloj despertó ${t.despierta - desde} veces en diez minutos`)
  s.parada = 'cerrada'
  s.cambia()
  t.esconde(false)
  await t.pasan(0)
  assert.equal(s.pedidas.length, van + 1)
  assert.equal(f().parada, 'cerrada')
  p.cierra()
})

test('la alergia se escribe letra por letra y sale una vez, cuando se deja de teclear', async () => {
  const { s, t, p, f } = await sentado()
  for (const texto of ['N', 'Nu', 'Nue', 'Nuez']) await p.hacer({ que: 'alergia', texto })
  assert.equal(f().miAlergia, 'Nuez')
  assert.equal(s.gestos().length, 0)
  await t.pasan(1_000)
  assert.deepEqual(s.gestos().map((g) => g.texto), ['Nuez'])
  p.cierra()
})

test('sin red al llegar: espera, y entra en cuanto vuelve', async () => {
  const s = servidor()
  const t = telefono(s)
  t.hay = false
  const p = m.creaServidor({ llave: LLAVE, telefono: t })
  await t.pasan(3_000)
  assert.equal(p.foto().trayendo, true)
  t.red(true)
  await t.pasan(30_000)
  assert.equal(p.foto().trayendo, false)
  assert.equal(p.foto().carta.length, 2)
  p.cierra()
})

/** Avanza de a poquito hasta que pase, y dice cuánto tardó (ms). */
async function cuanto(t, ya, tope = 120_000) {
  let van = 0
  for (; !ya() && van < tope; van += 100) await t.pasan(100)
  return van
}
/** La pregunta que sigue se pierde, y justo antes el negocio cambió de nombre: cuánto tarda en verse desde que salió la perdida (ms). */
async function seVePerdiendoUna({ s, t, f }, nombre) {
  let salieron = 0
  t.tarda = () => (salieron++ ? 500 : Infinity)
  s.viste({ negocio: nombre })
  await cuanto(t, () => salieron)
  return cuanto(t, () => f().negocio.nombre === nombre)
}

test('se pierde una pregunta: se repite pronto, y lo que cambió se ve en menos de nueve segundos', async () => {
  const x = await sentado()
  await x.t.pasan(20_000)
  for (const nombre of ['La Casa Nueva', 'La de Siempre', 'Otra Vez']) {
    const ms = await seVePerdiendoUna(x, nombre)
    assert.ok(ms <= 9_000, `${nombre}: ${ms} ms`)
    assert.equal(x.f().sinRed, false, 'una sola es un tropiezo')
    await x.t.pasan(20_000)
  }
  x.p.cierra()
})

test('se pierde una y se esconde la página: su reloj no despierta más seguido', async () => {
  const { t, p } = await sentado()
  await t.pasan(20_000)
  t.tarda = () => Infinity
  await cuanto(t, () => t.cortadas)
  t.esconde(true)
  const desde = t.despierta
  await t.pasan(600_000)
  assert.ok(t.despierta - desde <= 600 / 4.5 + 1, `despertó ${t.despierta - desde} veces en diez minutos`)
  p.cierra()
})

test('si falla al instante, espera como siempre: repetirla enseguida caería en el mismo tropiezo', async () => {
  const { s, t, p } = await sentado()
  await t.pasan(20_000)
  const antes = s.pedidas.length
  Object.assign(s, { cortaTodo: true, corta: Array(4).fill('ida') })
  await t.pasan(45_000)
  const van = s.pedidas.slice(antes).map((x) => x.a)
  assert.deepEqual(van.slice(1, 4).map((a, i) => a - van[i]), [6_500, 8_500, 12_500])
  p.cierra()
})

test('se pierden todas: desde la segunda la espera crece como siempre, y no martilla', async () => {
  const { s, t, p, f } = await sentado()
  t.tarda = () => 500
  await t.pasan(20_000)
  t.tarda = () => Infinity
  const antes = s.pedidas.length
  await t.pasan(200_000)
  const van = s.pedidas.slice(antes).map((x) => x.a)
  // Lo que se le espera a cada una, y lo que se deja pasar después.
  assert.deepEqual(van.slice(1, 7).map((a, i) => a - van[i]), [6_000 + 1_000, 10_000 + 8_500, 10_000 + 12_500, 10_000 + 20_500, 10_000 + 24_500, 10_000 + 24_500])
  assert.equal(f().sinRed, true)
  p.cierra()
})

test('el servidor está lento para todos: no lo deja hablando solo, se entera y no pregunta dos veces por cada una', async () => {
  for (const lento of [6_500, 7_000, 9_500]) {
    const x = await sentado()
    const { s, t, p, f } = x
    t.tarda = () => 500
    await t.pasan(20_000)
    t.tarda = () => lento
    const antes = s.pedidas.length
    for (const nombre of ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco']) {
      s.viste({ negocio: nombre })
      // Lo peor: cambió cuando ya iba una, ésa se corta, y lo dice la que sigue.
      const ms = await cuanto(t, () => f().negocio.nombre === nombre)
      assert.ok(ms <= 2 * lento + 8_000, `a los ${lento}, «${nombre}» tardó ${ms}`)
      assert.equal(f().sinRed, false)
    }
    await t.pasan(600_000)
    assert.ok(t.cortadas <= 1, `a los ${lento} dejó de esperar ${t.cortadas} de ${s.pedidas.length - antes}`)
    // En cuanto se le pasa, otra vez una perdida cuesta poco.
    t.tarda = () => 500
    await t.pasan(30_000)
    const ms = await seVePerdiendoUna(x, 'Ya rápido')
    assert.ok(ms <= 9_000, `${ms} ms`)
    p.cierra()
  }
})

test('un gesto se espera sus diez segundos y repite su clave; que se pierda no hace preguntar más seguido', async () => {
  const { s, t, p } = await sentado()
  await t.pasan(20_000)
  const gesto = (ms) => (a) => (a === 'gesto-del-comensal' ? ms : 500)
  t.tarda = gesto(9_500)
  const uno = p.hacer(sumar('p-gua'))
  await t.pasan(30_000)
  assert.equal(await uno, null)
  assert.deepEqual([s.gestos().length, t.cortadas], [1, 0])
  t.tarda = gesto(Infinity)
  const antes = s.pedidas.length
  const dos = p.hacer(sumar('p-gua'))
  await t.pasan(60_000)
  assert.equal(await dos, null)
  const [a, b] = s.gestos().slice(1)
  assert.equal(a.intento, b.intento)
  assert.equal(b.a - a.a, 12_000)
  const preguntas = s.pedidas.slice(antes).filter((x) => x.accion === 'mesa-del-comensal').length
  assert.ok(preguntas <= 14, `${preguntas} en un minuto`)
  p.cierra()
})

test('sin fallas, las mismas llamadas por hora', async () => {
  const { s, t, p } = await sentado()
  t.tarda = () => 500
  await t.pasan(20_000)
  const antes = s.pedidas.length
  await t.pasan(3_600_000)
  assert.equal(s.pedidas.length - antes, 800)
  p.cierra()
})

test('al construir apagado no queda nada del servidor en la página del portal', async () => {
  const { outputFiles } = await build({ entryPoints: [`${AQUI}src/portal/datos/index.ts`], bundle: true, write: false, format: 'esm', minifySyntax: true, treeShaking: true, alias: { '~': `${AQUI}src` }, define: { __MOTOR__: 'false' }, logLevel: 'silent' })
  assert.ok(!/api\/motor|gesto-del-comensal/.test(outputFiles[0].text))
  assert.match(await readFile(`${AQUI}src/portal/datos/index.ts`, 'utf8'), /typeof __MOTOR__ !== 'undefined' && __MOTOR__/)
})
