// El portal del lado del restaurante, contra el servidor (MOTOR=1): lo que piden desde sus teléfonos se confirma en su mesa y sale una
// vez; «Portal QR» y los códigos se guardan en el servidor, y ninguna llave se inventa aquí. Corre con `npm test`.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { conMesas, mesaEn, SALA, uuid } from './conexion-mesas.mjs'
import { aparato, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'

const PINES = { '0901': { id: uuid(1001), quien: 'Dora Prueba', rol: 'dueno' }, '0902': { id: uuid(1002), quien: 'Memo Prueba', rol: 'mesero' }, '0903': { id: uuid(1003), quien: 'Caro Prueba', rol: 'cajero' } }
const [DUENA, MEMO, CARO] = Object.keys(PINES)
const HACE = '2026-12-25T20:00:00.000Z'
const conflicto = (mensaje) => {
  throw Object.assign(new Error(mensaje), { codigo: 'CONFLICTO_ESTADO' })
}

let pantalla, srv, t, a, m, s
before(async () => {
  pantalla = await pantallaConMotor(`
    export { traerMesas } from '~/site/datos/mesas-vivas'
    export * as pedido from '~/portal/pedido'
    export { sobreDelPedido } from '~/site/datos/pedido-del-motor'
    export * as puesto from '~/site/datos/puesto-del-motor'
    export { guardaPuesto } from '~/site/portal-qr'
    export * as losCodigos from '~/site/datos/codigos-del-motor'
    export * as codigos from '~/site/codigos-mesas'
    export { mesaDelCodigo } from '~/site/qr'
    export { direccionDeLlave } from '~/data/llaves'
    export { puertaDeMuestra } from '~/portal/datos/puerta-de-muestra'
    export { ponerCarta } from '~/data/menu'
    export { avisarSiSeQuedo } from '~/ui/mesas/quien-quedo'
    import { createElement as crea } from 'react'
    import { renderToStaticMarkup as pinta } from 'react-dom/server'
    import { PideLaMesa } from '~/ui/mesas/pide-la-mesa'
    import { Avisos } from '~/ui/aviso'
    export const pintaAvisos = () => pinta(crea(Avisos))
    export const ficha = (mesa, pedido) => pinta(crea(PideLaMesa, { mesa, pedido, alMandar() {}, alOtra() {} }))`)
})
after(() => pantalla.cerrar())

const seGuarda = () => pantalla.quieta()
async function entra(con, pin) {
  con.entrar((await con.puerta.probarPin(pin)).persona)
  con.asentar()
  await con.traerMesas()
  await seGuarda()
}

const ANA = { id: 'q1', numero: 1, nombre: 'Ana', silla: 0, alergia: 'nuez' }
const LUIS = { id: 'q2', numero: 2, nombre: 'Teléfono 2', silla: 1, alergia: null }
const renglon = (id, de, nombre, mas = {}) => ({ renglonId: uuid(7000 + id), ronda: 'r1', de, agotado: false, nombre, cantidad: 1, opciones: [], nota: null, aparte: false, ...mas })
const TACOS = renglon(1, 'q1', 'Tacos de lengua', { cantidad: 2, opciones: [{ grupoId: 'g', grupo: 'Sin', opciones: [{ id: 'o', nombre: 'Cebolla', precioCentavos: 0 }] }], nota: 'Alergia: nuez. Doraditos' })
const AGUA = renglon(2, 'q2', 'Agua de jamaica')
const llamada = (renglones, mas = {}) => ({ motivo: renglones.length ? 'pedido' : 'mesero', desde: HACE, hasta: HACE, meseroId: null, sinAbrir: true, comensales: [ANA, LUIS], renglones, ...mas })

/** La que no es de nadie se queda con el mesero que fue; con la caja o la gerencia, sigue sin nadie. */
const seLaQueda = (mesa, { quien, rol }) => rol === 'mesero' && (mesa.atiende ??= quien)
/** Lo del portal que aquí importa: `mandar-lo-que-pidieron`, atender, la cuenta, los ajustes y los códigos. */
function conPortal() {
  const DIR = ['dueno', 'administrador']
  const p = {
    cuentas: new Map(), salieron: [],
    ajustes: { guardado: { diseno: 'color', cambios: {} }, colores: {}, puede: { encendido: false, pide: true, llamar: true, cuenta: true, propina: true, porcentajes: [10], confirma: 'mesero' }, secciones: [{ id: 'sec-1', nombre: 'Entradas', platillos: 3 }, { id: 'sec-2', nombre: 'De la brasa', platillos: 2 }], guardaDias: 90, cambio: null, version: 4 },
    llaves: new Map(t.mesas.map((x) => [x.id, { llave: `llave-de-la-${x.numero}-abcd`, impreso: null }])),
    diseno: { color: '#15141d', punto: 'cuadro', logo: false, negocio: true, escanea: true, mide: 6 }, salio: null, version: 1, tandas: new Map(),
  }
  const codigos = () => structuredClone({ mesas: t.mesas.map((x) => ({ mesaId: x.id, numero: x.numero, nombre: `Mesa ${x.numero}`, abre: true, ...p.llaves.get(x.id) })), diseno: p.diseno, disenoImpreso: p.salio, version: p.version })
  const cuentaDe = (mesa) => p.cuentas.get(mesa.cuentaId)
  const pone = (mesa) => {
    const c = cuentaDe(mesa)
    const quedan = c.renglones.filter((r) => !r.enviado && !r.cancelado && !r.visto).map((r) => mesa.llamada.renglones.find((x) => x.renglonId === r.portal.renglonId)).filter(Boolean)
    mesa.llamada = quedan.length ? llamada(quedan, { sinAbrir: false }) : null
  }
  Object.assign(srv.temas, {
    'mandar-lo-que-pidieron': { nombre: 'portal.mandar', hace: ({ mesaId, renglones, abrirPara }, yo) => {
      const mesa = t.mesas.find((x) => x.id === mesaId)
      if (!mesa.cuentaId) {
        assert.ok(abrirPara >= 1)
        Object.assign(mesa, { estado: 'esperando_orden', personas: abrirPara, ocupadaDesde: HACE, cuentaId: uuid(5900) })
        p.cuentas.set(mesa.cuentaId, { id: mesa.cuentaId, renglones: mesa.llamada.renglones.map((r, i) => ({ id: uuid(8000 + i), enviado: false, cancelado: null, portal: r })) })
      }
      const c = cuentaDe(mesa)
      for (const { renglonId, cantidad } of renglones) {
        const r = c.renglones.find((x) => x.portal.renglonId === renglonId)
        if (!r || r.portal.cantidad !== cantidad) conflicto('Lo que pidieron cambió mientras lo veías. Revísalo otra vez.')
        r.enviado = true
        p.salieron.push(renglonId)
      }
      seLaQueda(mesa, yo)
      pone(mesa)
      return { ronda: 1, piezas: renglones.length, cuenta: structuredClone(c) }
    } },
    'atender-mesa': { nombre: 'mesa.atender', hace: ({ mesaId, hasta }, yo) => {
      const mesa = t.mesas.find((x) => x.id === mesaId)
      p.atendio = hasta
      cuentaDe(mesa)?.renglones.forEach((r) => (r.visto = true))
      mesa.llamada = null
      if (mesa.cuentaId) seLaQueda(mesa, yo)
      return { mesaId }
    } },
    'guardar-renglones': { nombre: 'orden.guardar', hace: ({ cuentaId, cambiar, quitar }) => {
      const c = p.cuentas.get(cuentaId)
      cambiar.forEach((x) => Object.assign(c.renglones.find((r) => r.id === x.lineaId), { vaDespues: x.vaDespues }))
      c.renglones = c.renglones.filter((r) => !quitar.includes(r.id))
      return {}
    } },
    cuenta: { hace: ({ cuentaId }) => structuredClone(p.cuentas.get(cuentaId)) },
    'portal-del-negocio': { roles: DIR, hace: () => structuredClone(p.ajustes) },
    'fijar-portal': { nombre: 'portal.fijar_ajustes', roles: DIR, hace: ({ version, guardado, puede = {}, colores = {} }) => {
      if (version !== p.ajustes.version) conflicto('Otra persona lo cambió.')
      p.ajustes = { ...p.ajustes, version: version + 1, guardado: guardado ?? p.ajustes.guardado, puede: { ...p.ajustes.puede, ...puede }, colores: Object.fromEntries(Object.entries({ ...p.ajustes.colores, ...colores }).filter(([, v]) => v)) }
      return structuredClone(p.ajustes)
    } },
    codigos: { roles: DIR, hace: codigos },
    'fijar-diseno-de-codigos': { nombre: 'portal.fijar_diseno_de_codigos', roles: DIR, hace: ({ diseno }) => ((p.diseno = { ...p.diseno, ...diseno }), p.version++, codigos()) },
    'cambiar-codigo': { nombre: 'portal.cambiar_codigo', roles: DIR, hace: ({ mesaId, llave }) => {
      const suyo = p.llaves.get(mesaId)
      if (suyo.llave !== llave) conflicto('El código de esa mesa ya cambió. Míralo como quedó.')
      p.llaves.set(mesaId, { ...suyo, antes: suyo.llave, llave: `${llave}-nueva` })
      return codigos()
    } },
    'regresar-codigo': { nombre: 'portal.regresar_codigo', roles: DIR, hace: ({ mesaId }) => {
      const suyo = p.llaves.get(mesaId)
      p.llaves.set(mesaId, { ...suyo, llave: suyo.antes })
      return codigos()
    } },
    'codigos-impresos': { nombre: 'portal.anotar_impresos', roles: DIR, hace: ({ papeles, diseno }) => {
      p.tandas.set('t1', { mesas: papeles.map((x) => [x.mesaId, p.llaves.get(x.mesaId).impreso]), salio: p.salio })
      papeles.forEach(({ mesaId, llave, nombre }) => p.llaves.set(mesaId, { ...p.llaves.get(mesaId), impreso: { llave, nombre, cuando: HACE } }))
      p.salio = diseno
      return { tanda: 't1', codigos: codigos() }
    } },
    'codigos-no-salieron': { nombre: 'portal.no_salieron', roles: DIR, hace: ({ tanda }) => {
      p.tandas.get(tanda).mesas.forEach(([id, impreso]) => p.llaves.set(id, { ...p.llaves.get(id), impreso }))
      p.salio = p.tandas.get(tanda).salio
      return codigos()
    } },
  })
  return p
}

beforeEach(async () => {
  srv = servidorDeMentira({ ...PINES })
  t = conMesas(srv, { mesas: [mesaEn(1, SALA, 15, 15), mesaEn(2, SALA, 35, 15)] })
  s = conPortal()
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
})
const mesa = (n) => m.sesion().mesas.find((x) => x.n === n)
const mandado = (ruta) => a.mandadas(ruta).map((x) => x.cuerpo)

// ─── Lo que piden ───────────────────────────────────────────────────────────

test('piden en una mesa sin abrir: se ve quién y qué, y un toque la abre y lo manda', async () => {
  t.de(1).llamada = llamada([TACOS, AGUA])
  await entra(m, MEMO)
  assert.equal(mesa(1).estado, 'llamando')
  assert.ok(m.pedido.quierenPedir(mesa(1)))
  const p = m.pedido.pedidoDe(mesa(1))
  const dice = texto(m.ficha(mesa(1), p))
  for (const x of [/Ana: alergia a nuez/, /Tacos de lengua/, /Sin cebolla · «Doraditos»/, /Agua de jamaica/, /Abrir para 2 y mandar/]) assert.match(dice, x)
  await m.pedido.abreYManda(1, p.gente.length, 0, p.renglones.map((r) => r.linea.id))
  assert.deepEqual(mandado('mandar-lo-que-pidieron'), [{ mesaId: uuid(1), renglones: [{ renglonId: TACOS.renglonId, cantidad: 2 }, { renglonId: AGUA.renglonId, cantidad: 1 }], abrirPara: 2 }])
  assert.equal(mesa(1).estado === 'llamando', false)
})

test('dos toques, o la respuesta perdida, mandan el pedido una vez; el que sigue lleva otra clave', async () => {
  t.de(1).llamada = llamada([TACOS])
  await entra(m, MEMO)
  const va = () => m.pedido.abreYManda(1, 1, 0, [TACOS.renglonId])
  a.red['mandar-lo-que-pidieron'] = 'pierde'
  await va() // se pierde la respuesta: pregunta si pasó, y sí
  a.red = {}
  await va().catch(() => undefined)
  await m.traerMesas()
  assert.deepEqual(s.salieron, [TACOS.renglonId])
  t.de(1).llamada = llamada([AGUA], { sinAbrir: false })
  s.cuentas.get(uuid(5900)).renglones.push({ id: uuid(8100), enviado: false, cancelado: null, portal: AGUA })
  await m.traerMesas()
  await Promise.all([m.pedido.confirma(1, [AGUA.renglonId]), m.pedido.confirma(1, [AGUA.renglonId])])
  assert.deepEqual(s.salieron, [TACOS.renglonId, AGUA.renglonId])
  const claves = a.mandadas('mandar-lo-que-pidieron').map((x) => x.clave)
  assert.notEqual(claves[0], claves.at(-1))
})

test('lo que se deja sin palomear se queda para después, y la mesa se calma', async () => {
  t.de(1).llamada = llamada([TACOS, AGUA])
  await entra(m, MEMO)
  await m.pedido.abreYManda(1, 2, 0, [AGUA.renglonId])
  assert.deepEqual(s.salieron, [AGUA.renglonId])
  assert.deepEqual(mandado('guardar-renglones').map((x) => x.cambiar), [[{ lineaId: uuid(8000), vaDespues: true }]])
  assert.equal(s.atendio, HACE)
  assert.equal(m.pedido.quierenPedir(mesa(1)), false)
})

test('se agotó: no sale, se dice, y «Ya les avisé» lo quita de su comanda', async () => {
  const sinTacos = { ...TACOS, agotado: true }
  Object.assign(t.de(1), { estado: 'esperando_orden', personas: 2, atiende: 'Memo Prueba', ocupadaDesde: HACE, cuentaId: uuid(5900), llamada: llamada([sinTacos], { sinAbrir: false }) })
  s.cuentas.set(uuid(5900), { id: uuid(5900), renglones: [{ id: uuid(8000), enviado: false, cancelado: null, portal: sinTacos }] })
  await entra(m, MEMO)
  assert.match(texto(m.ficha(mesa(1), m.pedido.pedidoDe(mesa(1)))), /Se agotó\. Avísale a la mesa\..*Ya les avisé/)
  await m.pedido.confirma(1, [])
  assert.deepEqual(mandado('guardar-renglones').map((x) => x.quitar), [[uuid(8000)]])
  assert.equal(m.pedido.quierenPedir(mesa(1)), false)
  assert.equal(s.salieron.length, 0)
})

/** Abierta y sin nadie a cargo, con algo que espera a que lo confirmen. */
function sinNadie(...piden) {
  Object.assign(t.de(1), { estado: 'esperando_orden', personas: 2, atiende: null, ocupadaDesde: HACE, cuentaId: uuid(5900), llamada: llamada(piden, { sinAbrir: false }) })
  s.cuentas.set(uuid(5900), { id: uuid(5900), renglones: piden.map((portal, i) => ({ id: uuid(8000 + i), enviado: false, cancelado: null, portal })) })
}
const avisos = () => texto(m.pintaAvisos())

test('confirmar lo de una que no es de nadie: se queda contigo, y se dice con el aviso de «Atender»', async () => {
  sinNadie(TACOS)
  await entra(m, MEMO)
  const antes = mesa(1)
  await m.pedido.confirma(1, [TACOS.renglonId])
  assert.equal(t.de(1).atiende, 'Memo Prueba')
  m.avisarSiSeQuedo(antes)
  assert.match(avisos(), /Mesa 1 atendida\s*Ahora la atiendes tú/)
})

test('«Ya les avisé» en una que no es de nadie: lo mismo', async () => {
  sinNadie({ ...TACOS, agotado: true })
  await entra(m, MEMO)
  const antes = mesa(1)
  await m.pedido.confirma(1, [])
  assert.equal(t.de(1).atiende, 'Memo Prueba')
  m.avisarSiSeQuedo(antes)
  assert.match(avisos(), /Mesa 1 atendida\s*Ahora la atiendes tú/)
})

test('si ya era de alguien, o la confirma la caja, no cambia de manos y no sale ningún aviso', async () => {
  for (const [pin, atiende] of [[MEMO, 'Otra Prueba'], [CARO, 'Otra Prueba'], [CARO, null]]) {
    for (const [pide, van] of [[TACOS, [TACOS.renglonId]], [{ ...TACOS, agotado: true }, []]]) {
      sinNadie(pide)
      t.de(1).atiende = atiende
      await entra(m, pin)
      const antes = mesa(1)
      await m.pedido.confirma(1, van)
      assert.equal(m.pedido.quierenPedir(mesa(1)), false)
      assert.equal(t.de(1).atiende, atiende)
      m.avisarSiSeQuedo(antes)
      assert.doesNotMatch(avisos(), /atendida|atiende/)
    }
  }
})

test('la caja la abre y lo manda: sale, y la mesa no es de nadie', async () => {
  t.de(1).llamada = llamada([TACOS])
  await entra(m, CARO)
  const antes = mesa(1)
  await m.pedido.abreYManda(1, 2, 0, [TACOS.renglonId])
  assert.deepEqual(s.salieron, [TACOS.renglonId])
  assert.equal(t.de(1).atiende, null)
  m.avisarSiSeQuedo(antes)
  assert.doesNotMatch(avisos(), /atendida|atiende/)
})

test('cambió mientras se veía: no se manda, y se vuelve a ver como quedó', async () => {
  t.de(1).llamada = llamada([TACOS])
  await entra(m, MEMO)
  t.de(1).llamada = llamada([{ ...TACOS, cantidad: 3 }])
  await assert.rejects(m.pedido.abreYManda(1, 1, 0, [TACOS.renglonId]), /cambió mientras lo veías/i)
  await seGuarda()
  assert.equal(m.pedido.pedidoDe(mesa(1)).renglones[0].linea.cantidad, 3)
  assert.equal(s.salieron.length, 0)
})

test('sólo llaman: no hay pedido que confirmar; y quién está en la mesa no se queda en el aparato', async () => {
  t.de(1).llamada = llamada([TACOS])
  t.de(2).llamada = llamada([])
  await entra(m, MEMO)
  assert.equal(mesa(2).estado, 'llamando')
  assert.equal(m.pedido.pedidoDe(mesa(2)), null)
  const guardado = [...a.local.values(), ...a.deLaPestana.values()].join()
  for (const x of ['Ana', 'nuez', 'lengua']) assert.ok(!guardado.includes(x), x)
})

// ─── Portal QR ──────────────────────────────────────────────────────────────

test('Portal QR: se lee del servidor y se manda sólo lo que cambió, junto', async () => {
  await entra(m, DUENA)
  await m.puesto.traerPuesto()
  const antes = m.puesto.puestoDelMotor()
  assert.equal(antes.puede.encendido, false)
  m.guardaPuesto(antes, { ...antes, puede: { ...antes.puede, encendido: true } })
  const otra = m.puesto.puestoDelMotor()
  m.guardaPuesto(otra, { ...otra, guardado: { diseno: 'color', cambios: { orden: ['brasa', 'entradas'] } }, colores: { brasa: '#7a2233' } })
  assert.equal(m.puesto.puestoDelMotor().puede.encendido, true) // se ve al instante
  await seGuarda()
  assert.deepEqual(mandado('fijar-portal'), [{ version: 4, guardado: { diseno: 'color', cambios: { orden: ['sec-2', 'sec-1'] } }, puede: { encendido: true }, colores: { 'sec-2': '#7a2233' } }])
  assert.equal(m.puesto.faltaElPuesto(), false)
  const ya = m.puesto.puestoDelMotor()
  m.guardaPuesto(ya, { ...ya, colores: {} })
  await seGuarda()
  assert.deepEqual(mandado('fijar-portal').at(-1), { version: 5, colores: { 'sec-2': null } })
})

test('Portal QR: la muestra pide de la carta de ese negocio, y sin platillos no truena', async () => {
  const viste = { guardado: { diseno: 'color', cambios: {} }, colores: {}, puede: { ...s.ajustes.puede, encendido: true }, negocio: { nombre: 'Fonda', lugar: '' } }
  const piden = async (carta) => {
    m.ponerCarta(carta)
    const puerta = m.puertaDeMuestra(viste)
    puerta.foto()
    await seGuarda()
    return [...new Set(puerta.foto().lineas.map((l) => l.nombre))]
  }
  assert.deepEqual(await piden([{ id: 'x1', nombre: 'Mole', categoria: 'brasa', precio: 90, nota: '' }, { id: 'x2', nombre: 'Atole', categoria: 'bebidas', precio: 30, nota: '', agotado: true }]), ['Mole'])
  assert.deepEqual(await piden([]), [])
})

test('Portal QR sin red: se queda como se dejó y sale cuando vuelve; si dijo que no, se ve lo que hay', async () => {
  await entra(m, DUENA)
  await m.puesto.traerPuesto()
  const antes = m.puesto.puestoDelMotor()
  a.red['fijar-portal'] = 'noLlega'
  m.guardaPuesto(antes, { ...antes, puede: { ...antes.puede, encendido: true } })
  await seGuarda()
  assert.equal(m.puesto.faltaElPuesto(), true)
  a.red = {}
  await m.puesto.traerPuesto()
  assert.equal(s.ajustes.puede.encendido, true)
  assert.equal(m.puesto.faltaElPuesto(), false)
  s.ajustes = { ...s.ajustes, version: 90 }
  const ya = m.puesto.puestoDelMotor()
  m.guardaPuesto(ya, { ...ya, puede: { ...ya.puede, encendido: false } })
  await seGuarda()
  assert.equal(m.puesto.puestoDelMotor().puede.encendido, true)
})

test('lo que dejó a medias una persona no sale con la sesión de otra', async () => {
  await entra(m, DUENA)
  await m.puesto.traerPuesto()
  const antes = m.puesto.puestoDelMotor()
  a.red['fijar-portal'] = 'noLlega'
  m.guardaPuesto(antes, { ...antes, puede: { ...antes.puede, encendido: true } })
  await seGuarda()
  a.red = {}
  m.salir()
  await seGuarda()
  await entra(m, MEMO)
  assert.equal(m.puesto.faltaElPuesto(), false)
  await m.puesto.traerPuesto().catch(() => undefined)
  assert.equal(s.ajustes.puede.encendido, false)
})

// ─── Los códigos ────────────────────────────────────────────────────────────

test('los códigos son los del servidor y abren en este mismo sitio', async () => {
  await entra(m, DUENA)
  await m.losCodigos.traerCodigos()
  const v = m.losCodigos.codigosDelMotor()
  assert.equal(v.de.get(uuid(1)).llave, 'llave-de-la-1-abcd')
  assert.equal(v.espera, undefined)
  assert.match(m.direccionDeLlave('llave-de-la-1-abcd'), /\/m\/llave-de-la-1-abcd$/)
  assert.equal(m.mesaDelCodigo('https://otro.sitio/m/llave-de-la-1-abcd'), 1)
  assert.equal(m.mesaDelCodigo('https://otro.sitio/m/no-es-de-ninguna'), null)
  assert.equal(a.local.get('morphiqpos-codigos'), undefined)
})

test('otra llave: la hace el servidor, dice si quedó y se puede deshacer', async () => {
  await entra(m, DUENA)
  await m.losCodigos.traerCodigos()
  assert.deepEqual(await m.codigos.cambiaLlave(1), { como: 'si' })
  assert.equal(m.losCodigos.codigosDelMotor().de.get(uuid(1)).llave, 'llave-de-la-1-abcd-nueva')
  assert.deepEqual(await m.codigos.regresa([{ n: 1, llave: 'llave-de-la-1-abcd' }]), { como: 'si' })
  assert.equal(m.losCodigos.codigosDelMotor().de.get(uuid(1)).llave, 'llave-de-la-1-abcd')
  s.llaves.set(uuid(1), { llave: 'la-cambio-otra-persona', impreso: null })
  const { como, titulo, detalle } = await m.codigos.cambiaLlave(1)
  assert.equal(como, 'no')
  assert.ok(titulo && detalle, 'dice por qué')
})

test('lo impreso queda anotado con lo que decía el papel, y si no salió se deshace', async () => {
  await entra(m, DUENA)
  await m.losCodigos.traerCodigos()
  const { diseno } = m.losCodigos.codigosDelMotor()
  assert.equal(await m.codigos.quedanImpresos([{ n: 2, llave: 'llave-de-la-2-abcd', nombre: 'Terraza' }], diseno, diseno), true)
  assert.deepEqual(mandado('codigos-impresos')[0].papeles, [{ mesaId: uuid(2), llave: 'llave-de-la-2-abcd', nombre: 'Terraza' }])
  assert.equal(m.losCodigos.codigosDelMotor().de.get(uuid(2)).impreso.nombre, 'Terraza')
  assert.equal(await m.codigos.regresa([{ n: 2, llave: 'llave-de-la-2-abcd' }], null), true)
  assert.equal(m.losCodigos.codigosDelMotor().de.get(uuid(2)).impreso, undefined)
})

test('el diseño se junta en un envío; a quien no le toca se le dice por qué', async () => {
  await entra(m, DUENA)
  await m.losCodigos.traerCodigos()
  m.codigos.ponDiseno({ color: '#1f4fb8' })
  m.codigos.ponDiseno({ mide: 8 })
  assert.equal(m.losCodigos.codigosDelMotor().diseno.mide, 8)
  await seGuarda()
  assert.deepEqual(mandado('fijar-diseno-de-codigos'), [{ version: 1, diseno: { color: '#1f4fb8', mide: 8 } }])
  const b = aparato('Tableta', srv)
  const mb = await pantalla.abrir(b)
  await entra(mb, MEMO)
  await mb.losCodigos.traerCodigos()
  assert.match(mb.losCodigos.codigosDelMotor().espera, /no tiene permiso/)
})
