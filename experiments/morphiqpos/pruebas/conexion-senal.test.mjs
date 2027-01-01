// La señal de que se guardó, en las pantallas que se guardan solas y contra el servidor (MOTOR=1): sale cuando contestó, dice qué cambió,
// «Deshacer» regresa también allá, y sin red o si dijo que no, lo dice. Lo de Apariencia y Cliente frecuente está en conexion-apariencia y
// conexion-frecuentes; cómo llega a los teléfonos, en conexion-portal. El servidor es de mentira. Corre con `npm test`.
import assert from 'node:assert/strict'
import { after, afterEach, before, beforeEach, test } from 'node:test'

import { conMesas, mesaEn, SALA, uuid } from './conexion-mesas.mjs'
import { aparato, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'
import { conGanchos, piezas, senalDe, texto } from './pantalla-viva.mjs'

const PINES = { '0901': { id: uuid(1001), quien: 'Dora Prueba', rol: 'dueno' }, '0902': { id: uuid(1002), quien: 'Dalia Prueba', rol: 'administrador' } }
const [DUENA, ADMIN] = Object.keys(PINES)
const DIR = ['dueno', 'administrador']
const ABRE = ['PanelDiseno', 'Colores', 'Muestras', 'PanelPedido', 'PanelCuenta', 'PanelForma', 'PanelLugares', 'PanelCara', 'Opciones', 'Grupo', 'Prende', 'CambiarCodigo']

let pantalla, srv, t, s, a, m, vivas
before(async () => {
  pantalla = await pantallaConMotor(
    `
    export { traerMesas } from '~/site/datos/mesas-vivas'
    export * as puesto from '~/site/datos/puesto-del-motor'
    export * as codigos from '~/site/datos/codigos-del-motor'
    export * as reservas from '~/site/datos/reservas-del-motor'
    export { traerNegocio } from '~/site/datos/negocio-del-motor'
    export { ajustesDeFabrica } from '~/reservar/datos/ajustes'
    export { ajustesPapel } from '~/site/papel-negocio'
    export { fraseDe } from '~/ui/senal-dice'
    import { vivir } from 'react'
    import PortalQR from '~/routes/portal-qr'
    import Codigos from '~/routes/codigos'
    import Reservas from '~/routes/reservas-en-linea'
    import Ticket from '~/routes/ticket'
    export const abre = (cual) => vivir({ portal: PortalQR, codigos: Codigos, reservas: Reservas, ticket: Ticket }[cual], ${JSON.stringify(ABRE)})`,
    { react: conGanchos({ '~/ui/aviso': 'export const avisar = (x) => void (globalThis.AVISOS ??= []).push(x)', '~/ui/impresora-3d': 'export const Impresora3D = () => null', '~/ui/acrilicos-mesas': 'export const AcrilicosDeMesas = () => null', '~/data/codigos': 'export const seLee = async () => true' }) },
  )
})
after(() => pantalla.cerrar())

const pasan = async (n = 60) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r))
}
const seGuarda = async () => {
  await new Promise((r) => setTimeout(r, 750))
  await pasan()
}
const conflicto = () => {
  throw Object.assign(new Error('Otra persona lo cambió.'), { codigo: 'CONFLICTO_ESTADO' })
}
function conLoQueSeGuardaSolo() {
  const x = {
    portal: { guardado: { diseno: 'color', cambios: {} }, colores: {}, puede: { encendido: true, pide: true, llamar: true, cuenta: true, propina: true, porcentajes: [10], confirma: 'mesero' }, secciones: [], guardaDias: 90, cambio: null, version: 4 },
    reservas: { ajustes: { ...m.reservas.paraAlla(m.ajustesDeFabrica()), maxPersonas: 8 }, version: 0, estado: 'publicada', enlace: 'prueba', direccion: null, cobra: false, comprueba: false },
    llaves: new Map(t.mesas.map((una) => [una.id, { llave: `llave-de-la-${una.numero}-abcd`, impreso: null }])),
    diseno: { color: '#15141d', punto: 'cuadro', logo: false, negocio: true, escanea: true, mide: 6 },
    version: 1,
  }
  const codigos = () => structuredClone({ mesas: t.mesas.map((una) => ({ mesaId: una.id, numero: una.numero, nombre: `Mesa ${una.numero}`, abre: true, ...x.llaves.get(una.id) })), diseno: x.diseno, disenoImpreso: null, version: x.version })
  const suLlave = (pone) => ({ mesaId }) => (x.llaves.set(mesaId, pone(x.llaves.get(mesaId))), codigos())
  Object.assign(srv.temas, {
    'portal-del-negocio': { roles: DIR, hace: () => structuredClone(x.portal) },
    'fijar-portal': { nombre: 'portal.fijar_ajustes', roles: DIR, hace: ({ version, guardado, puede = {}, colores = {} }) => {
      if (version !== x.portal.version) conflicto()
      x.portal = { ...x.portal, version: version + 1, guardado: guardado ?? x.portal.guardado, puede: { ...x.portal.puede, ...puede }, colores: { ...x.portal.colores, ...colores } }
      return structuredClone(x.portal)
    } },
    codigos: { roles: DIR, hace: codigos },
    'fijar-diseno-de-codigos': { nombre: 'portal.fijar_diseno_de_codigos', roles: DIR, hace: ({ diseno }) => ((x.diseno = { ...x.diseno, ...diseno }), x.version++, codigos()) },
    'cambiar-codigo': { nombre: 'portal.cambiar_codigo', roles: DIR, hace: suLlave((y) => ({ ...y, antes: y.llave, llave: `${y.llave}-nueva` })) },
    'regresar-codigo': { nombre: 'portal.regresar_codigo', roles: DIR, hace: suLlave((y) => ({ ...y, llave: y.antes })) },
    'reservas-ajustes': { roles: DIR, hace: () => structuredClone(x.reservas) },
    'reservas-guardar-ajustes': { nombre: 'reservas.guardar_ajustes', roles: DIR, hace: ({ version, ajustes }) => {
      if (version !== x.reservas.version) conflicto()
      Object.assign(x.reservas, { ajustes, version: version + 1 })
      return { version: x.reservas.version }
    } },
  })
  return x
}
async function entra(con, pin) {
  con.entrar((await con.puerta.probarPin(pin)).persona)
  con.asentar()
  await con.traerMesas()
  await con.traerNegocio()
  await Promise.all([con.puesto.traerPuesto(), con.codigos.traerCodigos(), con.reservas.traerReservas()])
  await pasan()
  return con
}
beforeEach(async () => {
  globalThis.AVISOS = []
  vivas = []
  globalThis.location = { origin: 'https://prueba.test', search: '', hash: '', pathname: '/' }
  globalThis.matchMedia = window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  globalThis.FontFace ??= class {
    load = async () => this
  }
  document.fonts = { add() {} }
  globalThis.innerWidth ??= 1440
  globalThis.innerHeight ??= 900
  globalThis.addEventListener ??= () => undefined
  globalThis.removeEventListener ??= () => undefined
  srv = servidorDeMentira({ ...PINES })
  t = conMesas(srv, { mesas: [mesaEn(1, SALA, 15, 15), mesaEn(2, SALA, 35, 15)] })
  t.negocio = { nombre: 'Fonda de prueba', direccion: null, telefono: null, papel: { mensaje: 'Gracias', anchoMm: 80 }, horario: null }
  a = aparato('Oficina', srv)
  m = await pantalla.abrir(a)
  s = conLoQueSeGuardaSolo()
  await entra(m, DUENA)
})
afterEach(() => vivas.forEach((v) => v.salir()))

const abre = (cual, con = m) => {
  const v = con.abre(cual)
  vivas.push(v)
  return v
}
const dice = (v) => {
  const d = senalDe(v).dicha()
  return d && `${d.como}: ${m.fraseDe(d)}`
}
const busca = (v, cual) => piezas(v.arbol()).find(cual) ?? assert.fail(`no está en: ${texto(v.arbol()).slice(0, 400)}`)
const radio = (v, que) => busca(v, (e) => e.props.role === 'radio' && (e.props['aria-label'] === que || texto(e.props.children).trim() === que)).props.onClick()
const mandado = (ruta) => a.mandadas(ruta).map((x) => x.cuerpo)
const elige = (v, etiqueta, valor) => busca(v, (e) => e.props.etiqueta === etiqueta && e.props.alCambiar).props.alCambiar(valor)

/** Cada pantalla con un ajuste suyo: cómo se toca, qué dice, por dónde sale y cómo está allá. */
const PANTALLAS = {
  portal: { toca: (v, n) => radio(v, ['Vino', 'Mostaza', 'Azul'][n]), dice: 'Color azul, guardado', ruta: 'fijar-portal', alla: () => s.portal.guardado.cambios.color?.hex ?? null, queda: '#1f5fd0', antes: null, otro: (con) => con.puesto.traerPuesto().then(() => con.puesto.puestoDelMotor().guardado.cambios.color?.hex) },
  codigos: { toca: (v, n) => elige(v, 'Lo que mide el código', ['4', '6', '8'][n]), dice: 'Código de 8 cm, guardado', ruta: 'fijar-diseno-de-codigos', alla: () => s.diseno.mide, queda: 8, antes: 6, otro: (con) => con.codigos.traerCodigos().then(() => con.codigos.codigosDelMotor().diseno.mide) },
  ticket: { toca: (v, n) => elige(v, 'Ancho del rollo', ['58', '80', '58'][n]), dice: 'Rollo de 58 mm, guardado', ruta: 'guardar-negocio', alla: () => t.negocio.papel.anchoMm, queda: 58, antes: 80, otro: (con) => con.traerNegocio().then(() => Number(con.ajustesPapel && t.negocio.papel.anchoMm)) },
}
for (const [cual, p] of Object.entries(PANTALLAS)) {
  test(`${cual}: muchos toques son un envío y una señal; otro aparato lo ve, y «Deshacer» regresa a antes del primero`, async () => {
    const v = abre(cual)
    for (const n of [0, 1, 2]) p.toca(v, n)
    assert.equal(dice(v), null, 'todavía no contestan')
    await seGuarda()
    assert.equal(dice(v), `si: ${p.dice}`)
    assert.deepEqual([mandado(p.ruta).length, p.alla()], [1, p.queda])
    const b = aparato('Tableta', srv)
    const mb = await entra(await pantalla.abrir(b), ADMIN)
    assert.equal(await p.otro(mb), p.queda)
    pantalla.usar(a)
    senalDe(v).deshace()
    await seGuarda()
    assert.equal(dice(v), 'si: Quedó como estaba')
    assert.equal(p.alla(), p.antes)
    assert.deepEqual(globalThis.AVISOS, [])
  })
  test(`${cual}: sin red lo dice, y al volver lo guarda y lo dice`, async () => {
    const v = abre(cual)
    a.hayRed = false
    p.toca(v, 2)
    await seGuarda()
    assert.equal(dice(v), 'espera: Todavía no se guarda')
    assert.equal(p.alla(), p.antes)
    a.hayRed = true
    await Promise.all([m.puesto.traerPuesto(), m.codigos.traerCodigos(), m.traerNegocio()])
    await seGuarda()
    assert.equal(dice(v), `si: ${p.dice}`)
    assert.equal(p.alla(), p.queda)
    assert.deepEqual(globalThis.AVISOS, [])
  })
  test(`${cual}: si el servidor dice que no, lo dice la señal con su porqué; si ya se fue de ahí, un aviso`, async () => {
    const v = abre(cual)
    srv.temas[p.ruta].roles = []
    p.toca(v, 2)
    await seGuarda()
    assert.match(dice(v), /^no: .*no se guard/)
    assert.match(senalDe(v).dicha().detalle, /permiso/)
    assert.deepEqual([p.alla(), globalThis.AVISOS], [p.antes, []])
    p.toca(v, 2)
    v.salir()
    vivas = []
    await seGuarda()
    assert.equal(globalThis.AVISOS.length, 1)
    assert.match(globalThis.AVISOS[0].titulo, /no se guard/)
  })
}

test('reservas: dice lo que quedó y «Deshacer» deja lo que mientras cambió otra persona', async () => {
  const v = abre('reservas')
  busca(v, (e) => e.props.etiqueta === 'Qué se cambia').props.alCambiar('lugares')
  const personas = () => busca(v, (e) => /personas/i.test(e.props.etiqueta ?? '') && typeof e.props.valor === 'number')
  for (const n of [7, 6, 5]) personas().props.alCambiar(n)
  await seGuarda()
  assert.equal(dice(v), 'si: Hasta 5 personas por reserva, guardado')
  assert.deepEqual([mandado('reservas-guardar-ajustes').length, s.reservas.ajustes.maxPersonas], [1, 5])
  Object.assign(s.reservas, { ajustes: { ...s.reservas.ajustes, tolerancia: 45 }, version: 9 })
  await m.reservas.traerReservas()
  senalDe(v).deshace()
  await seGuarda()
  assert.equal(dice(v), 'si: Quedó como estaba')
  assert.deepEqual([s.reservas.ajustes.maxPersonas, s.reservas.ajustes.tolerancia], [8, 45])
})

test('códigos: cambiar el de una mesa dice cuál, y «Deshacer» le regresa el suyo', async () => {
  const v = abre('codigos')
  busca(v, (e) => e.props.className === 'a-boton cm-confirma').props.onClick()
  await seGuarda()
  assert.equal(dice(v), 'si: Mesa 1 ya tiene otro código')
  assert.equal(s.llaves.get(uuid(1)).llave, 'llave-de-la-1-abcd-nueva')
  senalDe(v).deshace()
  await seGuarda()
  assert.equal(dice(v), 'si: Quedó como estaba')
  assert.equal(s.llaves.get(uuid(1)).llave, 'llave-de-la-1-abcd')
})

test('ticket: las copias son de este aparato y se dicen igual, sin llamar al servidor', async () => {
  const v = abre('ticket')
  const copias = () => busca(v, (e) => /copias/i.test(e.props.etiqueta ?? '') && e.props.alCambiar)
  copias().props.alCambiar(2)
  await seGuarda()
  assert.equal(dice(v), 'si: 2 copias del ticket, guardadas')
  assert.equal(m.ajustesPapel().copias.ticket, 2)
  senalDe(v).deshace()
  await seGuarda()
  assert.equal(m.ajustesPapel().copias.ticket, 1)
  assert.deepEqual(mandado('guardar-negocio'), [])
})
