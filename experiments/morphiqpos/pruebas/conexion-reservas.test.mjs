// Las reservaciones en línea del lado del restaurante, contra el servidor (MOTOR=1): la dueña las configura y las publica, y quien atiende
// las ve llegar en Mesas, las acepta, las sienta, las mueve o las cancela. El servidor es de mentira; contra el de verdad lo recorren
// packages/app/src/reservas/*.integracion.ts y el guion del navegador.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { conMesas, mesaEn, SALA, uuid } from './conexion-mesas.mjs'
import { aparato, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'

const PINES = { '0901': { id: uuid(1001), quien: 'Dora Prueba', rol: 'dueno' }, '0902': { id: uuid(1002), quien: 'Memo Prueba', rol: 'mesero' }, '0903': { id: uuid(1003), quien: 'Gema Prueba', rol: 'gerente' } }
const [DUENA, MEMO, GEMA] = Object.keys(PINES)
const DIR = ['dueno', 'administrador']
const GERENCIA = [...DIR, 'gerente']
const DEL_PISO = [...GERENCIA, 'cajero', 'mesero']
const no = (codigo, mensaje) => {
  throw Object.assign(new Error(mensaje), { codigo })
}
const niega = (mensaje) => {
  throw Object.assign(new Error(mensaje), { regla: 'RESERVA_EN_LINEA' })
}

let pantalla, srv, t, r, a, m
before(async () => {
  pantalla = await pantallaConMotor(`
    export { traerMesas, idDeMesa } from '~/site/datos/mesas-vivas'
    export { traerEspera } from '~/site/datos/espera-viva'
    export * as config from '~/site/reservas-en-linea'
    export * as alla from '~/site/datos/reservas-del-motor'
    export * as libro from '~/site/libro-en-linea'
    export { elLibro, verDelLibro } from '~/site/datos/libro-vivo'
    export { verElLibro, mueveEnElMotor, sientaEnElMapa } from '~/site/datos/libro-del-motor'
    export { traducirSalon } from '~/site/datos/traducir'
    export { ajustesDeFabrica } from '~/reservar/datos/ajustes'`)
})
after(() => pantalla.cerrar())

const pasan = async (n = 40) => {
  for (let i = 0; i < n; i++) await new Promise((si) => setImmediate(si))
}
const seGuarda = async () => {
  await new Promise((si) => setTimeout(si, 700))
  await pasan()
}
const dos = (n) => String(n).padStart(2, '0')
const enHora = (min) => `${dos(Math.floor(min / 60) % 24)}:${dos(min % 60)}`
const HOY = '2027-03-04'
/** Aquí siempre son las ocho de la noche de ese día, y el reloj corre. Con la hora de la computadora, media hora antes o después podía caer
 *  del otro lado de las cinco de la mañana, que es cuando cambia el día. */
const DeVerdad = Date
const CORRE = new DeVerdad(2027, 2, 4, 20, 0).getTime() - DeVerdad.now()
globalThis.Date = class extends DeVerdad {
  constructor(...x) {
    super(...(x.length ? x : [DeVerdad.now() + CORRE]))
  }
  static now = () => DeVerdad.now() + CORRE
}
/** Ahora, en minutos de la noche. */
const ya = () => {
  const d = new Date()
  return d.getHours() * 60 + d.getMinutes()
}

/** Lo de reservar que aquí importa, en el servidor de mentira. */
function conReservas() {
  const s = {
    config: { ajustes: { ...m.alla.paraAlla(m.ajustesDeFabrica()), maxPersonas: 8 }, version: 0, estado: 'apagada', enlace: null },
    pagina: true, ocupados: [], reservas: [], bloqueados: [],
    pone(id, mas = {}) {
      const una = { id: uuid(6000 + id), folio: `F${id}`, estado: 'confirmada', dia: HOY, min: ya() + 30, dura: 90, personas: 2, nombre: `Persona ${id}`, telefono: '•••• 1111', respuestas: {}, zona: '', mesa: null, laEligio: false, pide: { revisa: false, cobro: 'nada', total: 0, porque: 'siempre' }, pagado: 0, garantizada: false, devuelto: 0, dinero: 'bien', revisa: null, enCorte: false, hasta: null, faltas: 0, visitas: 0, creada: 0, ...mas }
      s.reservas.push(una)
      return una
    },
  }
  const viva = (x) => ['por-contestar', 'por-pagar', 'confirmada'].includes(x.estado)
  const la = (id) => s.reservas.find((x) => x.id === id) ?? niega('Esa reserva ya no está.')
  const guardados = () => ({ ...structuredClone(s.config), direccion: s.config.enlace && s.pagina ? `https://clientes.test/r/${s.config.enlace}` : null, cobra: false, comprueba: false })
  const deUna = (nombre, desde, hace, roles = DEL_PISO) => ({ nombre, roles, hace: (cuerpo) => {
    const una = la(cuerpo.id)
    if (!desde.includes(una.estado)) niega('Esa reserva ya cambió. Mira cómo quedó.')
    return hace(una, cuerpo) ?? {}
  } })
  const mesas = srv.temas.mesas.hace
  const abrir = srv.temas['abrir-mesa'].hace
  Object.assign(srv.temas, {
    mesas: { hace: (...x) => {
      const salon = mesas(...x)
      for (const mesa of salon.mesas) mesa.enLinea = s.reservas.filter((z) => viva(z) && z.dia === HOY && z.mesa?.id === mesa.id).sort((x, y) => x.min - y.min).map((z) => ({ id: z.id, hora: enHora(z.min), nombre: z.nombre, personas: z.personas, confirmada: z.estado === 'confirmada' }))
      return salon
    } },
    'abrir-mesa': { ...srv.temas['abrir-mesa'], hace: ({ aunqueReservada, ...cuerpo }, yo) => {
      const estorba = !aunqueReservada && s.reservas.find((z) => viva(z) && z.mesa?.id === cuerpo.mesaId && z.min < ya() + 90)
      if (estorba) no('MESA_NO_DISPONIBLE', `La reservaron en línea para las ${enHora(estorba.min)}.`)
      return abrir(cuerpo, yo)
    } },
    'reservas-ajustes': { roles: GERENCIA, hace: guardados },
    'reservas-guardar-ajustes': { nombre: 'reservas.guardar_ajustes', roles: DIR, hace: ({ ajustes, version }) => {
      if (version !== s.config.version) no('CONFLICTO_ESTADO', 'Otra persona lo cambió.')
      Object.assign(s.config, { ajustes, version: version + 1 })
      return { version: version + 1 }
    } },
    'reservas-publicar': { nombre: 'reservas.publicar', roles: DIR, hace: ({ si }) => {
      if (si && !s.config.enlace) niega('Falta la dirección de la página.')
      if (si && !s.pagina) niega('Falta la dirección de internet donde se abre la página. La pone quien instala el sistema.')
      s.config.estado = si ? 'publicada' : 'apagada'
      return {}
    } },
    'reservas-pausar': { nombre: 'reservas.pausar', roles: GERENCIA, hace: ({ si }) => ((s.config.estado = si ? 'pausada' : 'publicada'), {}) },
    'poner-enlace-publico': { nombre: 'publico.poner_enlace', roles: DIR, hace: ({ enlace }) => {
      if (s.ocupados.includes(enlace)) throw Object.assign(new Error('Ese enlace ya es de otro negocio.'), { regla: 'ENLACE_OCUPADO' })
      s.config.enlace = enlace
      return { enlace }
    } },
    'reservas-libro': { roles: DEL_PISO, hace: ({ dia = HOY }) => structuredClone({ estado: s.config.estado, hoy: HOY, dia, min: ya(), tolerancia: 15, dura: { chica: 90, grande: 120, grandeDesde: 5 }, reservas: s.reservas.filter((x) => x.dia === dia), porContestar: s.reservas.filter((x) => x.estado === 'por-contestar'), porRevisar: [] }) },
    'reservas-cuenta-dias': { roles: DEL_PISO, hace: ({ dias }) => ({ dias: dias.map((dia) => ({ dia, reservas: s.reservas.filter((x) => x.dia === dia && viva(x)).length, personas: 0 })) }) },
    'reservas-aceptar': deUna('reservas.aceptar', ['por-contestar'], (una) => void (una.estado = 'confirmada')),
    'reservas-rechazar': deUna('reservas.rechazar', ['por-contestar'], (una) => void (una.estado = 'rechazada')),
    'reservas-cancelar': deUna('reservas.cancelar', ['por-contestar', 'confirmada'], (una) => void (una.estado = 'cancelada')),
    'reservas-no-llego': deUna('reservas.no_llego', ['confirmada'], (una) => (una.min + 15 > ya() ? niega('Todavía puede llegar.') : void (una.estado = 'no-llego'))),
    'reservas-si-llego': deUna('reservas.si_llego', ['no-llego'], (una) => void (una.estado = 'confirmada')),
    'reservas-levantar': deUna('reservas.levantar', ['sentada'], (una) => {
      Object.assign(t.mesas.find((x) => x.id === una.en), { estado: 'libre', cuentaId: null, personas: 0, atiende: null })
      una.estado = 'confirmada'
    }),
    'reservas-poner-mesa': deUna('reservas.poner_mesa', ['por-contestar', 'confirmada'], (una, { mesaId }) => {
      if (s.reservas.some((x) => x !== una && viva(x) && x.dia === una.dia && x.mesa?.id === mesaId)) niega('Esa mesa ya está ocupada a esa hora.')
      una.mesa = { id: mesaId, nombre: String(t.mesas.find((x) => x.id === mesaId).numero) }
    }),
    'reservas-sentar': { nombre: 'reservas.sentar', roles: DEL_PISO, hace: ({ id, mesaId, ya: estan }, yo) => {
      const una = la(id)
      if (una.estado !== 'confirmada') niega('Esa reserva ya cambió. Mira cómo quedó.')
      if (!estan) abrir({ mesaId, personas: una.personas }, yo)
      Object.assign(una, { estado: 'sentada', en: mesaId })
      return { cuentaId: t.mesas.find((x) => x.id === mesaId).cuentaId, mesaId, anticipoCentavos: 0 }
    } },
    'reservas-bloquear': deUna('reservas.bloquear', ['confirmada', 'cancelada'], (una) => (s.bloqueados.push({ bloqueo: uuid(9100), quien: una.nombre, desde: '2027-01-01T00:00:00.000Z' }), { bloqueo: uuid(9100) }), GERENCIA),
    'reservas-desbloquear': { nombre: 'reservas.desbloquear', roles: GERENCIA, hace: ({ bloqueo }) => ((s.bloqueados = s.bloqueados.filter((x) => x.bloqueo !== bloqueo)), { bloqueo }) },
    'reservas-bloqueados': { roles: GERENCIA, hace: () => structuredClone({ bloqueados: s.bloqueados }) },
  })
  return s
}

async function entra(con, pin) {
  con.entrar((await con.puerta.probarPin(pin)).persona)
  con.asentar()
  await con.traerMesas()
  await pasan()
}
beforeEach(async () => {
  srv = servidorDeMentira({ ...PINES })
  t = conMesas(srv)
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
  r = conReservas()
})
const mandado = (ruta, de = a) => de.mandadas(ruta).map((x) => x.cuerpo)
const mesa = (n, con = m) => con.sesion().mesas.find((x) => x.n === n)
const enSu = (n) => ({ mesa: { id: uuid(n), nombre: String(n) } })
const vuelta = async (con = m) => {
  await con.traerMesas()
  await con.traerEspera(true)
}
const guardado = () => [...a.local.values(), ...a.deLaPestana.values()].join()
const fallo = (p) => p.then(() => assert.fail('tenía que decir que no'), (e) => e)

// ─── La configuración ───────────────────────────────────────────────────────

test('de fábrica, apagadas; no se guarda nada mientras no llega lo del servidor', async () => {
  await entra(m, DUENA)
  assert.equal(m.config.reservasEnLinea().publicacion.estado, 'apagada')
  const { ajustes } = m.config.reservasEnLinea()
  assert.equal(m.config.guardaAjustes(ajustes, { ...ajustes, maxPersonas: 4 }), false)
  await seGuarda()
  assert.deepEqual(mandado('reservas-guardar-ajustes'), [])
})

test('lo que se toca seguido sale junto, y otra computadora lo ve', async () => {
  await entra(m, DUENA)
  await m.alla.traerReservas()
  const cambia = (que) => {
    const { ajustes } = m.config.reservasEnLinea()
    assert.equal(m.config.guardaAjustes(ajustes, { ...ajustes, ...que }), true)
  }
  cambia({ maxPersonas: 6 })
  cambia({ elige: 'zona' })
  cambia({ textos: { titulo: 'Ven <hoy>', bienvenida: '', gracias: '' } })
  assert.deepEqual([m.config.reservasEnLinea().ajustes.maxPersonas, m.alla.comoVaLoGuardado()], [6, 'guardando'])
  await seGuarda()
  assert.equal(mandado('reservas-guardar-ajustes').length, 1)
  assert.deepEqual([r.config.ajustes.maxPersonas, r.config.ajustes.elige, r.config.ajustes.textos.titulo, r.config.version], [6, 'zona', 'Ven hoy', 1])
  assert.equal(m.alla.comoVaLoGuardado(), 'guardado')
  const b = aparato('Oficina', srv)
  const mb = await pantalla.abrir(b)
  await entra(mb, DUENA)
  await mb.alla.traerReservas()
  assert.equal(mb.config.reservasEnLinea().ajustes.maxPersonas, 6)
})

test('si en otra computadora guardaron antes, cada quien conserva lo que tocó', async () => {
  await entra(m, DUENA)
  await m.alla.traerReservas()
  Object.assign(r.config, { ajustes: { ...r.config.ajustes, tolerancia: 30 }, version: 5 })
  const { ajustes } = m.config.reservasEnLinea()
  m.config.guardaAjustes(ajustes, { ...ajustes, maxPersonas: 3 })
  await seGuarda()
  assert.deepEqual([r.config.ajustes.tolerancia, r.config.ajustes.maxPersonas, r.config.version], [30, 3, 6])
  assert.equal(m.config.reservasEnLinea().ajustes.tolerancia, 30)
})

test('sin internet se queda por guardar y sale al volver', async () => {
  await entra(m, DUENA)
  await m.alla.traerReservas()
  const { ajustes } = m.config.reservasEnLinea()
  a.red = { todo: 'noLlega' }
  m.config.guardaAjustes(ajustes, { ...ajustes, maxPersonas: 5 })
  await seGuarda()
  assert.deepEqual([r.config.version, m.alla.comoVaLoGuardado(), m.alla.faltanLasReservas()], [0, 'guardando', true])
  a.red = {}
  await m.alla.traerReservas()
  assert.deepEqual([r.config.ajustes.maxPersonas, m.alla.comoVaLoGuardado()], [5, 'guardado'])
})

test('se corta a medio guardar: no se pierde lo que se tocó ni se guarda dos veces, haya pasado o no', async () => {
  await entra(m, DUENA)
  await m.alla.traerReservas()
  const cambia = (que) => {
    const { ajustes } = m.config.reservasEnLinea()
    m.config.guardaAjustes(ajustes, { ...ajustes, ...que })
  }
  // Pasó y se perdió la respuesta; mientras no hay red, se cambia algo más.
  a.red = { 'reservas-guardar-ajustes': 'pierde', intento: 'noLlega' }
  cambia({ maxPersonas: 5 })
  await seGuarda()
  assert.deepEqual([r.config.ajustes.maxPersonas, r.config.version, m.alla.comoVaLoGuardado()], [5, 1, 'guardando'])
  a.red = {}
  await m.alla.traerReservas()
  assert.deepEqual([r.config.version, m.config.reservasEnLinea().ajustes.maxPersonas, m.alla.comoVaLoGuardado()], [1, 5, 'guardado'])
  // Otra vez, y ahora ni sale: primero se quiere saber qué pasó con lo de antes.
  a.red = { 'reservas-guardar-ajustes': 'pierde', intento: 'noLlega' }
  cambia({ maxPersonas: 6 })
  await seGuarda()
  a.red = { todo: 'noLlega' }
  cambia({ tolerancia: 45 })
  await seGuarda()
  a.red = {}
  await m.alla.traerReservas()
  assert.deepEqual([r.config.ajustes.maxPersonas, r.config.ajustes.tolerancia, r.config.version, m.alla.comoVaLoGuardado()], [6, 45, 2, 'guardado'])
})

test('la gerencia la ve y la pausa, pero no la cambia: se dice y se regresa a como estaba', async () => {
  Object.assign(r.config, { estado: 'publicada', enlace: 'prueba' })
  await entra(m, GEMA)
  await m.alla.traerReservas()
  const { ajustes } = m.config.reservasEnLinea()
  m.config.guardaAjustes(ajustes, { ...ajustes, maxPersonas: 2 })
  await seGuarda()
  assert.deepEqual([r.config.version, m.config.reservasEnLinea().ajustes.maxPersonas, m.alla.comoVaLoGuardado()], [0, 8, 'no'])
  await m.config.ponPublicacion('pausada')
  assert.deepEqual([r.config.estado, m.config.reservasEnLinea().publicacion.estado], ['pausada', 'pausada'])
})

test('publicar guarda lo que falta, le pone dirección y busca otra si la suya ya es de alguien', async () => {
  r.ocupados = ['prueba']
  await entra(m, DUENA)
  await m.alla.traerReservas()
  const { ajustes } = m.config.reservasEnLinea()
  m.config.guardaAjustes(ajustes, { ...ajustes, maxPersonas: 7 })
  await m.alla.publicaEnElMotor('publicada', 'Prueba')
  assert.deepEqual([r.config.ajustes.maxPersonas, r.config.estado, r.config.enlace], [7, 'publicada', 'prueba-2'])
  assert.equal(m.config.direccionDe(m.config.reservasEnLinea().publicacion), 'https://clientes.test/r/prueba-2')
  await m.alla.publicaEnElMotor('pausada', 'Prueba')
  await m.alla.publicaEnElMotor('publicada', 'Otro nombre')
  assert.deepEqual([r.config.estado, r.config.enlace], ['publicada', 'prueba-2'], 'su dirección no cambia')
})

test('sin dónde abrirse no se publica, y se dice por qué', async () => {
  r.pagina = false
  await entra(m, DUENA)
  await m.alla.traerReservas()
  const e = await fallo(m.alla.publicaEnElMotor('publicada', 'Prueba'))
  assert.match(e.detalle, /Falta la dirección de internet/)
  assert.deepEqual([r.config.estado, m.config.reservasEnLinea().publicacion.estado], ['apagada', 'apagada'])
})

test('cobrar en línea no se ofrece: no hay con quién', async () => {
  await entra(m, DUENA)
  await m.alla.traerReservas()
  assert.equal(m.config.seCobra(), false)
})

// ─── En el mapa ─────────────────────────────────────────────────────────────

test('la que está por llegar aparta su mesa; la de más tarde y la que espera respuesta, no', () => {
  const en = (n, hora, mas = {}) => mesaEn(n, SALA, 15 * n, 15, { enLinea: [{ id: `r${n}`, hora, nombre: `P${n}`, personas: 2, confirmada: true, ...mas }] })
  const mesas = [en(1, '20:30'), en(2, '21:31'), en(3, '19:30'), en(4, '20:30', { confirmada: false }), { ...en(5, '20:30'), estado: 'ocupada', personas: 2, cuentaId: 'c' }, { ...en(6, '20:30'), reserva: { id: 'x', hora: '20:15', nombre: 'De la casa', personas: 3 } }, { ...en(7, '20:30'), estado: 'limpieza' }]
  const { mesas: v } = m.traducirSalon({ zonas: [], mesas }, { ahora: new Date(2027, 2, 4, 20, 0).getTime(), yo: 'Yo' })
  assert.deepEqual(v.map((x) => [x.estado, x.reserva?.enLinea, x.reserva?.nombre]), [['reservada', 'r1', 'P1'], ['libre', undefined, undefined], ['reservada', 'r3', 'P3'], ['libre', undefined, undefined], ['comiendo', 'r5', 'P5'], ['reservada', undefined, 'De la casa'], ['limpiar', undefined, undefined]])
})

test('pasada la medianoche sigue siendo la misma noche', () => {
  const mesas = [mesaEn(1, SALA, 15, 15, { enLinea: [{ id: 'r1', hora: '00:30', nombre: 'P', personas: 2, confirmada: true }] })]
  const a_las = (h, min) => m.traducirSalon({ zonas: [], mesas }, { ahora: new Date(2027, 2, 4, h, min).getTime(), yo: 'Yo' }).mesas[0].estado
  assert.deepEqual([a_las(22, 0), a_las(23, 30), a_las(0, 45)], ['libre', 'reservada', 'reservada'])
})

test('quien atiende la ve llegar sin recargar: en el mapa y en el libro', async () => {
  r.config.estado = 'publicada'
  await entra(m, MEMO)
  await vuelta()
  assert.deepEqual([mesa(1).estado, m.verElLibro().del(HOY)], ['libre', []])
  const una = r.pone(1, enSu(1))
  await vuelta()
  assert.deepEqual([mesa(1).estado, mesa(1).reserva.enLinea, mesa(1).reserva.nombre], ['reservada', una.id, 'Persona 1'])
  assert.deepEqual(m.verElLibro().del(HOY).map((x) => [x.folio, x.telefono]), [['F1', '•••• 1111']])
})

test('ni nombres ni teléfonos se quedan en el aparato, y al salir se olvidan', async () => {
  r.config.estado = 'publicada'
  r.pone(1, enSu(1))
  await entra(m, MEMO)
  await vuelta()
  assert.doesNotMatch(guardado(), /Persona 1|1111/)
  m.salir()
  assert.equal(m.elLibro().hoy, null)
})

test('apagada y sin nadie por atender no hay libro, y casi no se pregunta', async () => {
  await entra(m, MEMO)
  await vuelta()
  await vuelta()
  assert.equal(m.verElLibro(), null)
  assert.equal(a.mandadas('reservas-libro').length, 1)
  r.pone(1)
  await fallo(m.libro.aceptaReserva(uuid(6001)))
  await pasan()
  assert.equal(m.verElLibro().del(HOY).length, 1, 'si quedó una, se atiende aunque ya se haya apagado')
})

// ─── Lo que se hace con ellas ───────────────────────────────────────────────

test('aceptar: una vez aunque se toque dos, y su mesa queda apartada', async () => {
  r.config.estado = 'publicada'
  const una = r.pone(1, { estado: 'por-contestar', ...enSu(2) })
  await entra(m, MEMO)
  await vuelta()
  assert.deepEqual([m.verElLibro().contestar.length, mesa(2).estado], [1, 'libre'])
  assert.deepEqual(await Promise.all([m.libro.aceptaReserva(una.id), m.libro.aceptaReserva(una.id)]), [true, true])
  assert.equal(mandado('reservas-aceptar').length, 1)
  assert.deepEqual([m.verElLibro().contestar.length, mesa(2).estado], [0, 'reservada'])
})

test('si otra persona ya la contestó, se dice y se ve cómo quedó', async () => {
  r.config.estado = 'publicada'
  const una = r.pone(1, { estado: 'por-contestar' })
  await entra(m, MEMO)
  await vuelta()
  una.estado = 'rechazada'
  const e = await fallo(m.libro.aceptaReserva(una.id))
  assert.deepEqual([e.titulo, e.detalle], ['La reserva no se aceptó', 'Esa reserva ya cambió. Mira cómo quedó.'])
  await pasan()
  assert.equal(m.verElLibro().contestar.length, 0)
})

test('sentarla abre su mesa y nadie más la espera; «no eran ellos» la regresa', async () => {
  r.config.estado = 'publicada'
  const una = r.pone(1, enSu(1))
  await entra(m, MEMO)
  await vuelta()
  const [suya] = m.verElLibro().del(HOY)
  assert.equal(m.libro.comoEsta(mesa(1), suya), 'lista')
  assert.equal(await m.libro.sientaReserva(suya), true)
  assert.deepEqual(mandado('reservas-sentar'), [{ id: una.id, mesaId: uuid(1) }])
  assert.deepEqual([mesa(1).estado, mesa(1).comensales, mesa(1).reserva], ['sentada', 2, undefined])
  assert.equal(await m.libro.noEranEllos(suya), true)
  assert.deepEqual([mesa(1).estado, una.estado], ['reservada', 'confirmada'])
})

test('sentarla desde el mapa va por el libro, no abre la mesa para otros', async () => {
  r.config.estado = 'publicada'
  const una = r.pone(1, enSu(1))
  await entra(m, MEMO)
  await vuelta()
  await m.sientaEnElMapa(una.id, 1)
  assert.deepEqual([una.estado, mesa(1).estado, mandado('abrir-mesa')], ['sentada', 'sentada', []])
})

test('ya estaban sentados: se queda en su cuenta', async () => {
  r.config.estado = 'publicada'
  const una = r.pone(1, enSu(1))
  Object.assign(t.de(1), { estado: 'ocupada', personas: 2, cuentaId: uuid(5001), atiende: 'Memo Prueba' })
  await entra(m, MEMO)
  await vuelta()
  const [suya] = m.verElLibro().del(HOY)
  assert.equal(mesa(1).reserva.enLinea, una.id)
  assert.equal(m.libro.comoEsta(mesa(1), suya), 'con-gente')
  assert.equal(await m.libro.sientaReserva(suya, 1), true)
  assert.deepEqual(mandado('reservas-sentar'), [{ id: una.id, mesaId: uuid(1), ya: true }])
  assert.equal(mesa(1).reserva, undefined)
})

test('cambiarla de mesa: las que ya tienen otra a esa hora se apagan, y si se la ganaron se dice', async () => {
  r.config.estado = 'publicada'
  const una = r.pone(1, enSu(1))
  r.pone(2, { ...enSu(2), min: una.min + 45 })
  r.pone(3, { ...enSu(3), min: una.min + 300 })
  await entra(m, MEMO)
  await vuelta()
  const puede = m.libro.sePuedeDar(una.id)
  assert.deepEqual([1, 2, 3, 4].map(puede), [true, false, true, true])
  const estorba = m.libro.estorbosEnLinea(enHora(una.min), 2, una.id)
  assert.deepEqual([estorba(1), estorba(2), estorba(4)], [null, enHora(una.min + 45), null])
  assert.equal(await m.libro.poneMesaDe(una.id, 4), true)
  assert.deepEqual([mesa(1).estado, mesa(4).estado], ['libre', 'reservada'])
  r.pone(4, { ...enSu(1), min: una.min })
  assert.match((await fallo(m.mueveEnElMotor(una.id, 1))).detalle, /ya está ocupada a esa hora/)
  assert.equal(una.mesa.id, uuid(4))
})

test('cancelarla suelta su mesa; no llegó y sí llegó', async () => {
  r.config.estado = 'publicada'
  const [una, otra] = [r.pone(1, enSu(1)), r.pone(2, { ...enSu(2), min: ya() + 5 })]
  await entra(m, MEMO)
  await vuelta()
  assert.equal(await m.libro.cancelaReserva(una.id), true)
  assert.equal(mesa(1).estado, 'libre')
  assert.match((await fallo(m.libro.noLlegoReserva(otra.id))).detalle, /Todavía puede llegar/)
  otra.min = ya() - 20
  assert.equal(await m.libro.noLlegoReserva(otra.id), true)
  assert.equal(mesa(2).estado, 'libre')
  assert.equal(await m.libro.siLlegoReserva(otra.id), true)
  assert.equal(mesa(2).estado, 'reservada')
})

test('se pierde la respuesta de aceptarla: se pregunta y no se manda otra vez', async () => {
  r.config.estado = 'publicada'
  const una = r.pone(1, { estado: 'por-contestar' })
  await entra(m, MEMO)
  await vuelta()
  a.red = { 'reservas-aceptar': 'pierde' }
  assert.equal(await m.libro.aceptaReserva(una.id), true)
  assert.deepEqual([una.estado, mandado('reservas-aceptar').length], ['confirmada', 1])
})

test('con el libro abierto llegan los otros días; bloquear es de gerencia', async () => {
  r.config.estado = 'publicada'
  r.pone(1, { dia: '2027-03-06' })
  await entra(m, GEMA)
  await vuelta()
  assert.equal(m.verElLibro().falta('2027-03-06'), 'buscando')
  m.verDelLibro({ dia: '2027-03-06', dias: [HOY, '2027-03-06'], bloqueados: true })
  await pasan()
  const l = m.verElLibro()
  assert.deepEqual([l.falta('2027-03-06'), l.del('2027-03-06').length, l.cuenta([HOY, '2027-03-06']).map((x) => x.reservas)], [null, 1, [0, 1]])
  assert.equal(await m.libro.bloqueaReserva(uuid(6001)), true)
  assert.deepEqual(m.verElLibro().bloqueados().map((x) => x.quien), ['Persona 1'])
  assert.equal(await m.libro.desbloquea(uuid(9100)), true)
  assert.deepEqual(m.verElLibro().bloqueados(), [])
  a.red = { 'reservas-libro': 'noLlega' }
  m.verDelLibro({ dia: '2027-03-07', dias: [HOY], bloqueados: true })
  await pasan()
  assert.equal(m.verElLibro().falta('2027-03-07'), 'no')
})

test('abrir para otros una que reservaron para más tarde: el servidor avisa y quien atiende decide', async () => {
  r.config.estado = 'publicada'
  r.pone(1, { ...enSu(1), estado: 'por-contestar', min: ya() + 60 })
  await entra(m, MEMO)
  await vuelta()
  assert.equal(await m.abrirMesa(1, 2, 0), false, 'contesta que no se abrió')
  assert.equal(mesa(1).estado, 'libre')
  assert.deepEqual(mandado('abrir-mesa').map((x) => x.aunqueReservada), [undefined])
})
