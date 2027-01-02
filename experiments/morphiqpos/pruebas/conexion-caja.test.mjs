// Entrar con PIN y abrir la caja contra el servidor, con la red fallando en cada punto: nunca se abren dos, nunca se da por
// hecho lo que no se sabe, y recargar no pierde nada. El servidor es de mentira (conexion-motor.mjs); contra el de verdad lo
// recorren packages/app/src/intento.integracion.ts y el guion del navegador. Corre con `npm test`.
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor, servidorDeMentira, SRC, texto } from './conexion-motor.mjs'

const PINES = {
  '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' },
  '0902': { id: 'c', quien: 'Caro Prueba', rol: 'cajero' },
  '0903': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' },
  '0904': { id: 'k', quien: 'Kike Prueba', rol: 'cocina' },
}
const [DUENA, CAJERA, MESERO, COCINA] = Object.keys(PINES)
let pantalla, srv, a, m
before(async () => void (pantalla = await pantallaConMotor()))
after(() => pantalla.cerrar())

async function entra(con, pin) {
  const r = await con.puerta.probarPin(pin)
  if (r.persona) {
    con.entrar(r.persona)
    con.asentar()
  }
  return r
}
beforeEach(async () => {
  srv = servidorDeMentira({ ...PINES })
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
  await entra(m, CAJERA)
})

/** Lo que hace la pantalla al tocar «Abrir»: escoge esa caja y la abre. */
const abre = (con = m, pesos = 1500, id = 'caja-1') => (con.usarCaja(id), con.abrirTurno(pesos, ''))
const fallo = async (p) => {
  try {
    await p
  } catch (e) {
    return e
  }
  assert.fail('tenía que decir que no')
}
const dice = (con = m) => texto(con.abrirCaja())
const guardadas = () => JSON.parse(a.local.get('morphiqpos-intentos') ?? '[]')
const recarga = async () => (m = await pantalla.abrir(a))

test('abre con el monto fijo de su caja, en centavos, y no manda ni quién ni dónde', async () => {
  assert.match(dice(), /Barra abre con \$1,500 /)
  await abre()
  const [{ cuerpo, clave, cabeceras }] = a.mandadas('abrir-caja')
  assert.deepEqual(cuerpo, { lugar: 1, fondoCentavos: 150_000 })
  assert.ok(clave.length >= 8)
  assert.equal(cabeceras['x-morphiqpos-request'], '1')
  assert.equal(m.cajaQueCobra(m.sesion()), 'caja-1')
  assert.equal(m.sesion().turno.fondo, 1500)
  assert.match(dice(), /Barra abrió con \$1,500 .*Caro Prueba/)
  assert.deepEqual(guardadas(), [])
})

test('con centavos no se pierde ni uno', async () => {
  await abre(m, 1500.1)
  assert.equal(srv.abiertas[0].fondo, 150_010)
  assert.equal(m.sesion().turno.fondo, 1500.1)
})

test('sin monto fijo no propone ninguno', () => {
  m.usarCaja('caja-2')
  assert.match(m.abrirCaja(), /<button[^>]*disabled=""[^>]*>[^<]*(<[^>]+>[^<]*)*Abrir Salón/)
})

test('doble toque: sale una sola vez y abre una sola caja', async () => {
  const [uno, dos] = [abre(), abre()]
  assert.equal(m.gestoDe('abrirTurno', 'caja-1').fase, 'enviando')
  assert.match(m.abrirCaja(), /aria-busy="true"/)
  await Promise.all([uno, dos])
  assert.equal(a.mandadas('abrir-caja').length, 1)
  assert.equal(a.mandadas('intento').length, 0, 'el segundo toque espera al primero, no pregunta')
  assert.equal(srv.abiertas.length, 1)
  assert.equal(m.gestoDe('abrirTurno', 'caja-1'), undefined)
})

test('sin red: ni sale, lo dice, y el reintento va con la misma clave', async () => {
  a.hayRed = false
  const e = await fallo(abre())
  assert.ok(e instanceof m.NoSePudo)
  assert.equal(e.titulo, 'Barra no se abrió')
  assert.equal(a.mandadas('abrir-caja').length, 0)
  assert.match(dice(), /Reintentar.*No se abrió\. No hay conexión\./)
  const [{ clave }] = guardadas()
  a.hayRed = true
  await abre()
  assert.deepEqual(a.mandadas('abrir-caja').map((x) => x.clave), [clave])
  assert.equal(srv.abiertas.length, 1)
})

test('se pierde la respuesta y no hay a quién preguntar: no se sabe, y no se ofrece abrirla otra vez', async () => {
  a.red = { 'abrir-caja': 'pierde', intento: 'noLlega' }
  assert.ok((await fallo(abre())) instanceof m.NoSeSabe)
  assert.equal(srv.abiertas.length, 1)
  assert.match(dice(), /Revisar.*No sabemos si se abrió/)
  assert.doesNotMatch(dice(), /Abrir Barra|Reintentar/)
  // Vuelve la red: pregunta con la misma clave, y no vuelve a mandar nada.
  a.red = {}
  const [{ clave }] = a.mandadas('abrir-caja')
  await m.revisar()
  assert.deepEqual(a.mandadas('intento').map((x) => x.cuerpo), [{ comando: 'caja.abrir', clave }])
  assert.equal(a.mandadas('abrir-caja').length, 1)
  assert.equal(m.sesion().turno.fondo, 1500)
  assert.equal(m.hayDudas(), false)
})

test('se pierde la respuesta pero el servidor sigue ahí: se sabe en el mismo toque', async () => {
  a.red = { 'abrir-caja': 'pierde' }
  await abre()
  assert.equal(m.sesion().turno.fondo, 1500)
  assert.deepEqual([a.mandadas('abrir-caja').length, a.mandadas('intento').length, srv.abiertas.length], [1, 1, 1])
})

test('nunca llegó: al volver la red dice que no se abrió, y entonces sí se repite, con la misma clave', async () => {
  a.red = { todo: 'noLlega' }
  assert.ok((await fallo(abre())) instanceof m.NoSeSabe)
  const [{ clave }] = guardadas()
  a.red = {}
  await m.revisar()
  assert.match(dice(), /Reintentar.*No se abrió\. Se perdió la conexión/)
  assert.equal(srv.abiertas.length, 0)
  await abre()
  assert.deepEqual(a.mandadas('abrir-caja').map((x) => x.clave), [clave])
  assert.equal(srv.abiertas.length, 1)
})

test('el servidor se cae por dentro: pregunta, y si no pasó lo dice', async () => {
  a.red = { 'abrir-caja': 'cae' }
  const e = await fallo(abre())
  assert.ok(e instanceof m.NoSePudo)
  assert.match(e.detalle, /no se guardó nada/)
  assert.equal(a.mandadas('intento').length, 1)
})

test('recargar a la mitad: el gesto sigue en duda desde el primer cuadro, y al saberse no se abre otra', async () => {
  a.red = { 'abrir-caja': 'pierde', intento: 'noLlega', caja: 'noLlega' }
  await fallo(abre())
  await recarga()
  assert.equal(m.hayDudas(), true)
  assert.match(dice(), /No sabemos si se abrió/)
  // Aunque lo primero que haga sea volver a tocar, antes se pregunta.
  a.red = {}
  await abre()
  assert.equal(a.mandadas('abrir-caja').length, 1)
  assert.equal(srv.abiertas.length, 1)
  assert.equal(m.sesion().turno.fondo, 1500)
})

test('recargar a la mitad de uno que no llegó: se repite con la clave de antes de recargar', async () => {
  a.red = { todo: 'noLlega' }
  await fallo(abre())
  const [{ clave }] = guardadas()
  await recarga()
  a.red = {}
  await abre()
  assert.deepEqual(a.mandadas('abrir-caja').map((x) => x.clave), [clave])
})

test('cambió la cantidad: sigue siendo la misma clave, y si el primero sí pasó, se dice y no se abre dos veces', async () => {
  a.hayRed = false
  await fallo(abre())
  const [{ clave }] = guardadas()
  a.hayRed = true
  await abre(m, 2000)
  assert.equal(a.mandadas('abrir-caja')[0].clave, clave)
  assert.equal(srv.abiertas[0].fondo, 200_000)

  srv.abiertas = []
  await m.traerCajas()
  a.red = { 'abrir-caja': 'pierde', intento: 'noLlega' }
  await fallo(abre(m, 2000))
  a.red = {}
  assert.equal((await fallo(abre(m, 3000))).codigo, 'YA_HABIA_PASADO')
  assert.equal(srv.abiertas.length, 1)
  assert.equal(m.sesion().turno.fondo, 2000, 'enseña con lo que de verdad abrió')
})

test('con dudas, la que ya se cerró y se vuelve a abrir es otro gesto', async () => {
  await abre()
  srv.abiertas = []
  await m.traerCajas()
  await abre()
  const claves = a.mandadas('abrir-caja').map((x) => x.clave)
  assert.equal(new Set(claves).size, 2)
})

test('recargar no pierde nada: la caja abierta se ve antes de que conteste el servidor', async () => {
  await abre()
  a.red = { todo: 'noLlega' }
  await recarga()
  assert.equal(m.cajaQueCobra(m.sesion()), 'caja-1')
  assert.deepEqual([m.sesion().turno.fondo, m.sesion().turno.quien], [1500, 'Caro Prueba'])
})

test('dos aparatos: el segundo la ve abierta, de quién y dónde, y no puede abrirla', async () => {
  const b = aparato('Tableta', srv)
  const otra = await pantalla.abrir(b)
  await entra(otra, DUENA)
  assert.match(dice(otra), /Barra abre con/)
  pantalla.usar(a)
  await abre()
  // La tableta todavía no se entera y lo intenta.
  pantalla.usar(b)
  const e = await fallo(abre(otra))
  assert.equal(e.regla, 'CAJA_YA_ABIERTA')
  await new Promise((listo) => setTimeout(listo, 20))
  assert.equal(srv.abiertas.length, 1)
  const { turno, donde } = otra.cajaDe(otra.sesion(), 'caja-1')
  assert.deepEqual([turno.quien, donde, turno.fondo], ['Caro Prueba', 'Mostrador', 1500])
  assert.equal(otra.cajaQueCobra(otra.sesion()), null)
  otra.usarCaja('caja-2')
  await otra.abrirTurno(500, '')
  assert.deepEqual(srv.abiertas.map((x) => [x.lugar, x.aparato]), [[1, 'Mostrador'], [2, 'Tableta']])
})

test('en la entrada: PIN equivocado no dice de quién, y pasado el tope dice cuánto esperar', async () => {
  const b = await pantalla.abrir(aparato('Nuevo', srv))
  for (let i = 0; i < 3; i++) assert.deepEqual(await entra(b, '0000'), { persona: null, aviso: undefined })
  assert.deepEqual(await entra(b, '0000'), { persona: null, aviso: 'Demasiados intentos. Espera 5 min' })
  assert.equal(b.personaActual(), null)
})

test('quien atiende mesas: sin PIN el servidor lo pide, con uno que no es dice cuál, y el PIN no se guarda', async () => {
  m.salir()
  m.cerrar()
  await entra(m, MESERO)
  assert.equal((await fallo(abre())).regla, 'PIN_DE_GERENCIA_REQUERIDO')
  assert.equal((await fallo(m.conPin('0902', () => abre()))).regla, 'PIN_DE_GERENCIA_INVALIDO')
  assert.equal(JSON.stringify([...a.local, ...a.deLaPestana]).includes('0902'), false)
  await m.conPin(DUENA, () => abre())
  assert.equal(JSON.stringify([...a.local, ...a.deLaPestana]).includes(DUENA), false)
  assert.equal(a.mandadas('abrir-caja').at(-1).cuerpo.pinDeGerencia, DUENA)
  assert.equal(new Set(a.mandadas('abrir-caja').map((x) => x.clave)).size, 1, 'es un solo gesto')
  // Y no se le enseña con cuánto abrió: no se inventa una cantidad.
  assert.match(dice(), /Barra ya está Abierta/)
  assert.doesNotMatch(dice(), /\$0/)
})

test('pasado el tope del PIN de gerencia, dice cuánto falta', async () => {
  m.salir()
  m.cerrar()
  await entra(m, MESERO)
  let e
  for (let i = 0; i < 4; i++) e = await fallo(m.conPin('0000', () => abre()))
  assert.equal(e.detalle, 'Demasiados intentos. Espera 5 min.')
  assert.equal(srv.abiertas.length, 0)
})

test('un puesto sin permiso recibe el no del servidor, aunque la pantalla se equivoque', async () => {
  a.sesion = PINES[COCINA]
  const e = await fallo(abre())
  assert.equal(e.codigo, 'SIN_PERMISO')
  assert.match(e.detalle, /no tiene permiso/)
  assert.equal(srv.abiertas.length, 0)
})

test('la sesión vence a medio gesto: vuelve la entrada, y al entrar otra vez se abre una sola', async () => {
  a.sesion = null
  assert.equal((await fallo(abre())).codigo, 'NO_AUTENTICADO')
  assert.equal(m.dondeVa().fase, 'saliendo')
  m.cerrar()
  await entra(m, CAJERA)
  assert.equal(m.hayDudas(), false)
  assert.match(dice(), /Reintentar.*No se abrió\. La sesión terminó/)
  await abre()
  assert.equal(srv.abiertas.length, 1)
})

test('se pierde la respuesta y además vence la sesión: al volver a entrar se pregunta y no se repite', async () => {
  a.red = { 'abrir-caja': 'pierde', intento: 'noLlega' }
  await fallo(abre())
  a.red = {}
  a.sesion = null
  await fallo(m.revisar())
  m.cerrar()
  await entra(m, CAJERA)
  assert.equal(m.hayDudas(), true)
  await m.revisar()
  assert.equal(m.hayDudas(), false)
  assert.deepEqual([a.mandadas('abrir-caja').length, srv.abiertas.length], [1, 1])
})

test('lo que se le quedó a medias a una persona no se le pregunta ni se le enseña a otra', async () => {
  a.red = { 'abrir-caja': 'pierde', intento: 'noLlega' }
  await fallo(abre())
  a.red = {}
  m.salir()
  m.cerrar()
  await entra(m, DUENA)
  assert.equal(m.hayDudas(), false)
  assert.equal(m.gestoDe('abrirTurno', 'caja-1'), undefined)
})

// ─── La costura ─────────────────────────────────────────────────────────────

const deLaPantalla = async () => {
  const codigo = await readFile(path.join(SRC, 'site/sesion.ts'), 'utf8')
  const lista = codigo.slice(codigo.indexOf('export const {'), codigo.indexOf('} = puerto'))
  return [...lista.replace(/\/\/.*/g, '').matchAll(/^\s+(\w+),/gm)].map((x) => x[1])
}

test('cada acción de la pantalla está declarada en su tema, una sola vez; las que faltan lo dicen y no cambian nada', async () => {
  const son = await deLaPantalla()
  assert.ok(son.length > 60, `sólo encontré ${son.length}`)
  const declaradas = Object.values(m.comandos).flatMap((tema) => Object.keys(tema()))
  assert.deepEqual([...declaradas].sort(), [...son].sort())
  const antes = JSON.stringify(m.sesion())
  const pedidas = srv.llego.length
  const faltan = son.filter((x) => !m.estaConectada(m.sesionEntera[x]))
  assert.ok(!faltan.includes('abrirTurno') && faltan.length > 0)
  for (const accion of faltan) assert.throws(() => m.sesionEntera[accion](1, 1), m.Todavia, accion)
  assert.equal(JSON.stringify(m.sesion()), antes)
  assert.equal(srv.llego.length, pedidas)
})

test('cada comando apunta a la ruta y al nombre que de verdad tiene en el motor', async () => {
  const app = path.join(SRC, '../../../packages/app/src')
  const rutas = await readFile(path.join(app, 'rutas.ts'), 'utf8')
  const nombreDe = new Map()
  for (const f of (await readdir(app, { recursive: true })).filter((x) => x.endsWith('.ts') && !/(test|integracion)\.ts$/.test(x))) {
    const codigo = await readFile(path.join(app, f), 'utf8')
    for (const [, variable, nombre] of codigo.matchAll(/export const (\w+) = (?:\([^()]*\) => )?definirComando\(\{\s*(?:\.\.\.\w+,\s*)?nombre: '([^']+)'/g)) nombreDe.set(variable, nombre)
    // El que se arma con una función («entregarPropinas = entregarPropinasDe()») se llama como lo que ella define.
    for (const [, variable, hace] of codigo.matchAll(/export const (\w+) = (\w+)\(\);?$/gm)) if (nombreDe.has(hace)) nombreDe.set(variable, nombreDe.get(hace))
  }
  const temas = path.join(SRC, 'site/datos/comandos')
  let cuantos = 0
  for (const f of (await readdir(temas)).filter((x) => x !== 'comando.ts'))
    for (const [, ruta, nombre] of (await readFile(path.join(temas, f), 'utf8')).matchAll(/ruta: '([^']+)',\s*nombre: '([^']+)'/g)) {
      const variable = new RegExp(`(?:'${ruta}'|\\b${ruta}): rutaDeComando\\((\\w+)\\)`).exec(rutas)?.[1]
      assert.equal(nombreDe.get(variable), nombre, `${f}: ${ruta}`)
      cuantos++
    }
  assert.ok(cuantos >= 1)
})

// Con una sola caja no sale la lista: sin este botón, quien llega a otro aparato no halla qué tocar.
test('la única caja está abierta en otro aparato: hay un botón para traerla, con varias se escoge en la lista', async () => {
  srv.nombres = ['Barra']
  await recarga()
  await abre()
  const b = aparato('Barra 2', srv)
  const n = await pantalla.abrir(b)
  await entra(n, CAJERA)
  await n.traerCajas()
  assert.match(dice(n), /1 de 1.*Trae una a este aparato/)
  assert.match(n.abrirCaja(), /<button[^>]*>([^<]*<(?!\/button)[^>]+>)*[^<]*Traer Barra/)
  srv.nombres = ['Barra', 'Salón']
  srv.abiertas.push({ ...srv.abiertas[0], id: 'u-2', lugar: 2, aparato: 'Mostrador 2' })
  const otra = await pantalla.abrir(b)
  await entra(otra, CAJERA)
  await otra.traerCajas()
  assert.match(dice(otra), /2 de 2/)
  assert.doesNotMatch(dice(otra), /Traer Barra|Traer Salón/)
})
