// DATOS CONTRA EL SERVIDOR (P12): sacar las tablas aunque se pierda la respuesta, traer una carta comparada con la de ese momento, deshacerla,
// y dejar en ceros con el nombre y el PIN. Ni una tabla ni un PIN se quedan en el aparato. El servidor es de mentira.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'

const PINES = { '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' }, '0903': { id: 'o', quien: 'Olga Prueba', rol: 'administrador' }, '0904': { id: 'g', quien: 'Gil Prueba', rol: 'gerente' } }
const [DUENA, ADMINISTRA, GERENTE] = Object.keys(PINES)
const roles = ['dueno', 'administrador']
const NEGOCIO = 'Fonda Doña Inés'
let pantalla, srv, a, b, m, hay, desde, traida, carta
before(
  async () =>
    void (pantalla = await pantallaConMotor(`
      export * as datos from '~/site/datos/datos'
      export { traerDatos } from '~/site/datos/datos-vivos'
      export { seOfrece, SECCIONES } from '~/site/configuracion'
      export { pedirLugar } from '~/site/lugar'
      export { ponerRuta } from '~/site/router'
      import { useDatosDelNegocio, usePorQueFaltan } from '~/site/datos/datos'
      export function vivos() { let v; renderToStaticMarkup(createElement(() => ((v = { datos: useDatosDelNegocio(), porque: usePorQueFaltan() }), null))); return v }
      import Datos from '~/routes/datos'
      export const pintaDatos = () => renderToStaticMarkup(createElement(Datos))
    `)),
)
after(() => pantalla.cerrar())
const negar = (regla, mensaje) => Object.assign(new Error(mensaje), { regla })
const conflicto = (mensaje) => Object.assign(new Error(mensaje), { codigo: 'CONFLICTO_ESTADO' })
const TABLAS = {
  carta: () => [['Nombre', 'Sección', 'Precio', 'Descripción'], ...carta.map((p) => [p.nombre, p.seccion, (p.precioCentavos / 100).toFixed(2), ''])],
  clientes: () => [['Nombre', 'Teléfono', 'Correo', 'Visitas', 'Ha gastado'], ['Lola Clienta', '5550001122', '', 3, '910.00']],
  ventas: () => [['Ticket', 'Día', 'Total'], ['A-1', '2026-03-11', '120.00']],
}
beforeEach(async () => {
  hay = { ventas: 7, abiertas: 1, cortes: 2, carta: 2, mesas: 12, equipo: 4, clientes: 1 }
  desde = traida = null
  carta = [{ id: 'p-sopa', nombre: 'Sopa de lima', seccion: 'Entradas de la casa', precioCentavos: 8_550 }, { id: 'p-agua', nombre: 'Agua', seccion: 'De tomar', precioCentavos: 4_500 }]
  srv = servidorDeMentira(structuredClone(PINES))
  srv.sacaron = []
  srv.temas = {
    datos: { roles, hace: () => ({ nombre: NEGOCIO, hay, enCeros: hay.ventas + hay.abiertas === 0, siguiente: 41, desde, traida }) },
    'carta-para-editar': {
      hace: () => ({ secciones: ['Entradas de la casa', 'De tomar'].map((nombre, i) => ({ id: `s-${i}`, nombre, estacionId: 'e', platillos: carta.filter((p) => p.seccion === nombre).map((p) => ({ ...p, costoCentavos: null, agotado: false, seVe: {}, falta: [], alcanzaPara: null })) })), grupos: [], estaciones: [], archivados: [], seccionesQuitadas: [], gruposQuitados: [], fotos: {} }),
    },
    'sacar-datos': {
      nombre: 'datos.sacar',
      roles,
      hace: ({ que }) => (srv.sacaron.push(que), Object.fromEntries(que.map((una) => [una, TABLAS[una]()]))),
      // El de verdad no guarda las tablas: un reintento contesta sin ellas.
      seGuarda: () => ({}),
    },
    'traer-carta': {
      nombre: 'carta.traer',
      roles,
      hace({ nuevos, cambian }) {
        if (cambian.some((c) => carta.find((p) => p.id === c.id)?.precioCentavos !== c.antesCentavos)) throw conflicto('Alguien cambió la carta. Revísala otra vez.')
        const antes = carta
        carta = [...carta.map((p) => ({ ...p, precioCentavos: cambian.find((c) => c.id === p.id)?.precioCentavos ?? p.precioCentavos })), ...nuevos.map((n, i) => ({ id: `n-${i}`, nombre: n.nombre, precioCentavos: n.precioCentavos, seccion: ['Entradas de la casa', 'De tomar'][Number(n.seccionId.slice(2))] }))]
        traida = { operacionId: 'op-1', deshacer: { sinPinHasta: new Date(Date.now() + 600_000).toISOString() } }
        srv.regresa = () => void (carta = antes)
        return { nuevos: nuevos.length, cambiaron: cambian.length, hecho: traida }
      },
    },
    'deshacer-operacion': { nombre: 'inventario.deshacer', roles, hace: () => (srv.regresa(), (traida = null), {}) },
    'dejar-en-ceros': {
      nombre: 'datos.dejar_en_ceros',
      roles,
      hace({ nombre, pinDeGerencia }) {
        if (!roles.includes(srv.pines[pinDeGerencia]?.rol)) throw negar('PIN_DE_GERENCIA_INVALIDO', 'Ese PIN no es de administración.')
        if (nombre.toLowerCase() !== NEGOCIO.toLowerCase()) throw negar('MANTENIMIENTO_NO_CONFIRMADO', 'Escribe el nombre del negocio, completo.')
        if (desde) throw negar('MANTENIMIENTO_NO_CONFIRMADO', 'Este negocio ya vende. Lo vendido ya no se borra.')
        hay = { ...hay, ventas: 0, abiertas: 0, cortes: 0 }
        return { autorizo: srv.pines[pinDeGerencia].quien, habia: { ventas: 7, abiertas: 1, cortes: 2 } }
      },
    },
  }
  a = aparato('Oficina', srv)
  b = aparato('Casa', srv)
  m = await pantalla.abrir(a)
  await entra(DUENA)
  await m.traerDatos()
})
async function entra(pin) {
  const { persona } = await m.puerta.probarPin(pin)
  m.entrar(persona)
  m.asentar()
}
const escrito = () => JSON.stringify([...a.local, ...a.deLaPestana])
const mandado = (ruta, x = a) => x.mandadas(ruta).map(({ cuerpo }) => cuerpo)
const ARCHIVO = 'Nombre,Sección,Precio\nSopa de lima,Entradas de la casa,90\nAgua,De tomar,45\nHorchata,de  TOMAR,38.50\nPulpo,Mariscos,250'

test('cuenta lo que dice el servidor, y dice por qué si no llega', async () => {
  assert.deepEqual(m.vivos().datos.hay, hay)
  assert.match(texto(m.pintaDatos()), /2 platillos.*1 cliente.*7 ventas/)
  a.red.datos = 'noLlega'
  m.salir()
  m.cerrar()
  await entra(ADMINISTRA)
  assert.equal(m.vivos().datos, null, 'lo de la persona de antes no se enseña')
  await assert.rejects(m.traerDatos())
  assert.match(texto(m.pintaDatos()), /No hay conexión\./)
  a.red.datos = 'bien'
  await m.traerDatos()
  assert.equal(m.vivos().datos.siguiente, 41)
})

test('a gerencia no se le ofrece, y si llega se le dice de quién es', async () => {
  const enLaPortada = () => m.SECCIONES.filter(m.seOfrece).map((s) => s.id)
  assert.ok(enLaPortada().includes('datos'))
  m.salir()
  m.cerrar()
  await entra(GERENTE)
  assert.ok(!enLaPortada().includes('datos'))
  await m.traerDatos()
  assert.equal(mandado('datos').length, 1, 'no se le pide al servidor lo que no le toca')
  assert.match(texto(m.pintaDatos()), /Los datos los saca y los cambia la dueña o la administración/)
})

test('se descarga una tabla para Excel, o el respaldo con las tres; nada se queda en el aparato', async () => {
  const una = await m.datos.archivoDe('clientes')
  assert.match(una.nombre, /^clientes-\d{4}-\d\d-\d\d\.csv$/)
  assert.match(una.texto, /Lola Clienta,5550001122/)
  const todo = await m.datos.archivoDe('todo')
  const r = JSON.parse(todo.texto)
  assert.deepEqual([r.hecho, r.version, Object.keys(r)], ['morphiqpos', 1, ['hecho', 'version', 'carta', 'clientes', 'ventas']])
  assert.deepEqual(srv.sacaron, [['clientes'], ['carta', 'clientes', 'ventas']])
  for (const algo of ['Lola', '5550001122']) assert.ok(!escrito().includes(algo), algo)
})

test('dos toques sacan una vez; sin red lo dice; si se perdió la respuesta, se vuelve a pedir y llega', async () => {
  const [x, y] = await Promise.all([m.datos.archivoDe('ventas'), m.datos.archivoDe('ventas')])
  assert.ok(x.ok && y.ok)
  assert.equal(srv.sacaron.length, 1)
  a.red['sacar-datos'] = 'noLlega'
  assert.equal((await m.datos.archivoDe('ventas')).ok, false)
  a.red['sacar-datos'] = 'pierde'
  assert.equal((await m.datos.archivoDe('ventas')).ok, false)
  a.red['sacar-datos'] = 'bien'
  const ya = await m.datos.archivoDe('ventas')
  assert.ok(ya.ok)
  assert.match(ya.texto, /A-1/)
})

test('la carta que se trae se compara con la del servidor, con sus secciones, y entra en centavos', async () => {
  const r = await m.datos.revisarCarta(ARCHIVO)
  assert.deepEqual([r.nuevos.length, r.cambian.length, r.iguales.length], [1, 1, 1])
  assert.deepEqual(r.noEntran.map((n) => n.porque), ['no hay sección Mariscos'])
  assert.deepEqual(await m.datos.traerCarta(r), { ok: true })
  assert.deepEqual(mandado('traer-carta'), [{ nuevos: [{ nombre: 'Horchata', precioCentavos: 3_850, seccionId: 's-1' }], cambian: [{ id: 'p-sopa', antesCentavos: 8_550, precioCentavos: 9_000 }] }])
  assert.equal(m.vivos().datos.puedeDeshacer, true)
  for (const algo of ['Horchata', 'Sopa']) assert.ok(!JSON.stringify([...a.local]).includes(algo), algo)
  assert.deepEqual(await m.datos.deshacerTraida(), { ok: true })
  assert.equal(carta.length, 2)
  assert.equal(m.vivos().datos.puedeDeshacer, false)
  assert.deepEqual(await m.datos.deshacerTraida(), { ok: false, porque: 'No hay nada que deshacer.' })
})

test('dos toques la traen una vez, y una respuesta perdida no la mete dos veces', async () => {
  const r = await m.datos.revisarCarta(ARCHIVO)
  a.red = { 'traer-carta': 'pierde', intento: 'noLlega' }
  const [x, y] = await Promise.all([m.datos.traerCarta(r), m.datos.traerCarta(r)])
  assert.deepEqual([x.ok, y.ok], [false, false])
  assert.equal(carta.length, 3)
  a.red = {}
  assert.deepEqual(await m.datos.traerCarta(r), { ok: true })
  assert.equal(carta.length, 3)
  assert.equal(carta.filter((p) => p.nombre === 'Horchata').length, 1)
})

test('si alguien cambió un precio mientras se revisaba, no entra nada y se dice', async () => {
  const r = await m.datos.revisarCarta(ARCHIVO)
  carta = carta.map((p) => (p.id === 'p-sopa' ? { ...p, precioCentavos: 9_900 } : p))
  assert.deepEqual(await m.datos.traerCarta(r), { ok: false, porque: 'Alguien cambió la carta. Revísala otra vez.' })
  assert.equal(carta.length, 2)
  a.red['carta-para-editar'] = 'noLlega'
  assert.deepEqual(await m.datos.revisarCarta(ARCHIVO), { ok: false, porque: 'No hay conexión.' })
})

test('dejar en ceros: el nombre lo dice el servidor, el PIN viaja y no se queda, y se ve en el otro aparato', async () => {
  assert.equal(m.datos.elNombre(), NEGOCIO)
  assert.ok(m.datos.esElNombre('fonda  dona ines'))
  assert.ok(!m.datos.esElNombre(''))
  const mal = await m.datos.dejarEnCeros({ nombre: NEGOCIO, pin: GERENTE })
  assert.deepEqual(mal, { ok: false, porque: 'Ese PIN no es de administración.' })
  assert.equal(hay.ventas, 7)
  const bien = await m.datos.dejarEnCeros({ nombre: NEGOCIO, pin: ADMINISTRA })
  assert.deepEqual(bien, { ok: true, autorizo: 'Olga Prueba' })
  assert.equal(m.vivos().datos.enCeros, true)
  assert.ok(!escrito().includes(ADMINISTRA))
  const otro = await pantalla.abrir(b)
  const { persona } = await otro.puerta.probarPin(DUENA)
  otro.entrar(persona)
  otro.asentar()
  await otro.traerDatos()
  assert.equal(otro.vivos().datos.hay.ventas, 0)
})

test('cuando ya vende de verdad no se ofrece: se dice desde qué día', async () => {
  desde = '2026-01-03T18:00:00.000Z'
  await m.traerDatos()
  assert.equal(m.vivos().datos.desde, '3 ene 2026')
  assert.equal((await m.datos.dejarEnCeros({ nombre: NEGOCIO, pin: DUENA })).ok, false)
})

test('si contesta cuando ya está otra persona, lo que se saca no es suyo', async () => {
  let abre
  a.red['sacar-datos'] = { espera: new Promise((listo) => (abre = listo)) }
  const va = m.datos.archivoDe('clientes')
  await new Promise((listo) => setTimeout(listo, 10))
  m.salir()
  m.cerrar()
  await entra(ADMINISTRA)
  abre()
  assert.deepEqual(await va, { ok: false, porque: 'Cambió la persona.' })
})
