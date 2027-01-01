// CLIENTES CONTRA EL SERVIDOR: la lista, la ficha, el alta con un teléfono que ya es de otro, corregir, unir, borrar y ponerlo en una
// cuenta. Se pide al abrir, al volver y después de cada cambio, nunca por reloj, y ni un nombre ni un teléfono quedan en el aparato.
// El servidor es de mentira; contra el de verdad lo recorren las pruebas del motor y el guion de la entrega.
import assert from 'node:assert/strict'
import { after, afterEach, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor } from './conexion-motor.mjs'
import { cuando, DE_LA_ORDEN, servidorConCuentas } from './conexion-orden-motor.mjs'
import { conGanchos, piezas, texto } from './pantalla-viva.mjs'

const PINES = {
  '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' },
  '0904': { id: 'g', quien: 'Gil Prueba', rol: 'gerente' },
  '0903': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' },
}
const [DUENA, GERENTE, MESERO] = Object.keys(PINES)
const GERENCIA = ['dueno', 'administrador', 'gerente']
const PISO = [...GERENCIA, 'cajero', 'mesero']
const regla = (codigo, mensaje) => Object.assign(new Error(mensaje), { regla: codigo })
const HACE = (dias) => new Date(Date.now() - dias * 86_400_000).toISOString()

let pantalla, srv, gente, a, m, puestas, oyen, cuenta
before(async () => {
  pantalla = await pantallaConMotor(
    `${DE_LA_ORDEN}
    export { conElMotor, useClienteDeMesa } from '~/site/datos/clientes'
    export { ponerCliente, altaCliente } from '~/site/sesion'
    export { Clientes } from '~/ui/negocio/clientes'
    export { HojaCliente } from '~/ui/cuenta/cliente'
    import { HojaCliente as LaHoja } from '~/ui/cuenta/cliente'
    export const deLaMesa = (mesa, alCerrar = () => {}) => function Prueba() { return createElement(LaHoja, { abierta: true, alCerrar, mesa }) }
    import { useClienteDeMesa as deQuien } from '~/site/datos/clientes'
    export const quienEn = (mesa, s) => function Quien() { return createElement('p', null, deQuien(mesa, s)?.nombre ?? 'nadie') }
    export { comoTelefono, telefonoDe, vinoHace } from '~/data/clientes'
    export { relevar } from '~/site/persona'
    export { vivir } from 'react'`,
    { react: conGanchos() },
  )
})
after(() => pantalla.cerrar())

const suyo = (c, rol) => {
  const { alta, pide, ultimasVisitas, ...enLista } = c
  const deGerencia = GERENCIA.includes(rol)
  return { ...enLista, telefono: deGerencia ? c.telefono : null, termina: c.telefono?.slice(-4) ?? null, gastadoCentavos: deGerencia ? c.gastadoCentavos : null }
}
/** Lo que el servidor contesta de clientes, con sus reglas: el teléfono es de uno solo salvo que se pida, y completo sólo lo ve gerencia. */
function conClientes(s) {
  let serie = 0
  const nuevo = ({ nombre, telefono = null, nota = null, visitas = 0, gastadoCentavos = 0, ultima = null, ultimoPedido = '' }) => {
    const c = { id: `cli-${++serie}`, nombre, telefono, nota, visitas, gastadoCentavos, ultima, ultimoPedido, mesa: null, pide: [], ultimasVisitas: [], alta: HACE(90) }
    gente.push(c)
    return c
  }
  const uno = (id) => {
    const c = gente.find((x) => x.id === id)
    if (!c) throw regla('CLIENTE_NO_ENCONTRADO', 'Ese cliente ya no está en la lista.')
    return c
  }
  const cifras = (t) => t?.replace(/\D/g, '') || null
  const libre = (telefono, aunqueYaEste, menos) => {
    if (telefono && !aunqueYaEste && gente.some((c) => c.telefono === telefono && c.id !== menos)) throw regla('CLIENTE_YA_ESTA', 'Ese teléfono ya es de otro cliente.')
  }
  const alta = ({ nombre, telefono, nota, aunqueYaEste }) => {
    libre(cifras(telefono), aunqueYaEste)
    return nuevo({ nombre, telefono: cifras(telefono), nota: nota || null })
  }
  const porCobrar = (cuentaId) => {
    if (s.cuentas.get(cuentaId).estado !== 'confirmada') throw regla('ORDEN_NO_EDITABLE', 'Esa cuenta ya se cobró o se canceló.')
    return s.cuentas.get(cuentaId)
  }
  const enCuenta = (cuentaId, clienteId) => {
    Object.assign(porCobrar(cuentaId), { clienteId })
    return { ...s.ver(cuentaId), clienteId }
  }
  s.temas = {
    intento: { hace: ({ clave }) => ({ paso: s.hechas.has(clave) }) },
    clientes: {
      roles: PISO,
      hace: ({ busca = '', cliente, despuesDe }, { rol }) => {
        const deGerencia = GERENCIA.includes(rol)
        const c = /\p{L}/u.test(busca) ? '' : busca.replace(/\D/g, '')
        if (c && !deGerencia && ![4, 10].includes(c.length)) return { clientes: [], siguiente: null, faltanCifras: true, suman: null }
        const son = gente.filter((x) => (cliente ? x.id === cliente : c ? x.telefono?.endsWith(c) : x.nombre.toLowerCase().includes(busca.toLowerCase())))
        const desde = despuesDe ? son.findIndex((x) => x.id === despuesDe) + 1 : 0
        const pagina = son.slice(desde, desde + 30)
        const suman = deGerencia && !busca && !cliente && !despuesDe ? { clientes: gente.length, visitas: gente.reduce((t, x) => t + x.visitas, 0), gastadoCentavos: gente.reduce((t, x) => t + x.gastadoCentavos, 0), mejores: [...gente].sort((x, y) => y.gastadoCentavos - x.gastadoCentavos).slice(0, 4).map((x) => suyo(x, rol)) } : null
        return { clientes: pagina.map((x) => suyo(x, rol)), siguiente: son.length > desde + 30 ? pagina.at(-1).id : null, faltanCifras: false, suman }
      },
    },
    cliente: { roles: GERENCIA, hace: ({ cliente }) => structuredClone({ ...uno(cliente), termina: uno(cliente).telefono?.slice(-4) ?? null, mismoTelefono: gente.filter((x) => x.id !== cliente && x.telefono && x.telefono === uno(cliente).telefono).map(({ id, nombre, visitas }) => ({ id, nombre, visitas })) }) },
    'anadir-cliente': { nombre: 'cliente.anadir', roles: GERENCIA, hace: (de) => ({ cliente: alta(de).id }) },
    'corregir-cliente': {
      nombre: 'cliente.corregir',
      roles: GERENCIA,
      hace: ({ cliente, telefono, aunqueYaEste, ...cambio }) => {
        libre(cifras(telefono), aunqueYaEste, cliente)
        Object.assign(uno(cliente), cambio, telefono !== undefined && { telefono: cifras(telefono) })
        return { cliente }
      },
    },
    'unir-clientes': {
      nombre: 'cliente.unir',
      roles: GERENCIA,
      hace: ({ queda, seVa }) => {
        const [q, v] = [uno(queda), uno(seVa)]
        Object.assign(q, { visitas: q.visitas + v.visitas, gastadoCentavos: q.gastadoCentavos + v.gastadoCentavos })
        gente = gente.filter((x) => x !== v)
        return { cliente: queda }
      },
    },
    'borrar-cliente': { nombre: 'cliente.borrar', roles: ['dueno', 'administrador'], hace: ({ cliente }) => ((gente = gente.filter((x) => x !== uno(cliente))), { cliente }) },
    'cliente-de-la-cuenta': { nombre: 'cuenta.poner_cliente', roles: PISO, hace: ({ cuentaId, clienteId }) => enCuenta(cuentaId, clienteId && uno(clienteId).id) },
    'cliente-nuevo-en-la-cuenta': { nombre: 'cuenta.cliente_nuevo', roles: PISO, hace: ({ cuentaId, ...de }) => enCuenta(cuentaId, (porCobrar(cuentaId), alta(de)).id) },
  }
  const { cuenta: leer } = s.leen
  s.leen.cuenta = (que, quien) => ({ ...leer(que, quien), clienteId: s.cuentas.get(que.cuentaId).clienteId ?? null })
  return nuevo
}

let vivas = []
beforeEach(async () => {
  gente = []
  srv = servidorConCuentas({ ...PINES })
  puestas = conClientes(srv)
  puestas({ nombre: 'Lola Prueba', telefono: '5550001122', nota: 'Alergia a la nuez', visitas: 3, gastadoCentavos: 91_050, ultima: HACE(8), ultimoPedido: '2 Sopa de fideo, Refresco' })
  puestas({ nombre: 'Beto Prueba', telefono: '5550003344', visitas: 1, gastadoCentavos: 12_000, ultima: HACE(1) })
  Object.assign(gente[0], { pide: [{ nombre: 'Sopa de fideo', piezas: 4 }], ultimasVisitas: [{ cuentaId: 'x1', cuando: HACE(8), folio: 'A-0012', gastadoCentavos: 30_350, dice: '2 Sopa de fideo, Refresco' }] })
  cuenta = srv.mesas[0].cuentaId
  oyen = []
  document.addEventListener = (que, f) => oyen.push([que, f])
  document.removeEventListener = (que, f) => (oyen = oyen.filter(([q, g]) => q !== que || g !== f))
  a = aparato('Oficina', srv)
  m = await pantalla.abrir(a)
})
afterEach(() => {
  vivas.forEach((v) => v.salir())
  vivas = []
})
async function entra(pin) {
  const { persona } = await m.puerta.probarPin(pin)
  m.entrar(persona)
  m.asentar()
  m.ponerRuta('cobrar')
  await m.traerMesas()
  await m.traerOrdenes()
}
const pon = (pieza, abre) => {
  const v = m.vivir(pieza, abre)
  vivas.push(v)
  return v
}
const dice = (v) => texto(v.arbol()).replace(/\s+/g, ' ')
const campo = (v, nombre) => piezas(v.arbol()).find((e) => ['input', 'textarea'].includes(e.type) && e.props.name === nombre)
const escribe = (v, nombre, value) => campo(v, nombre).props.onChange({ target: { value } })
const boton = (v, que) => piezas(v.arbol()).find((e) => e.type !== 'dialog' && typeof e.props.onClick === 'function' && que.test(texto(e.props.children)))
const toca = (v, que) => {
  const b = boton(v, que)
  assert.ok(b, `hay un botón ${que}: ${dice(v)}`)
  return b.props.onClick({ currentTarget: null, preventDefault() {} })
}
const enLista = (v) => piezas(piezas(v.arbol()).find((e) => e.type === 'ul')).filter((e) => e.type === 'button').map((e) => /[A-ZÁÉÍÓÚ][a-záéíóú]+ Prueba/.exec(texto(e))?.[0])
const llega = (v, que) => cuando(() => que.test(dice(v)), `${que} en: ${dice(v)}`)
const EN_NEGOCIO = ['Hoja', 'Detalle', 'Dato', 'SuHistoria', 'MismoTelefono', 'PieDelCliente', 'DatosDelCliente', 'YaEsCliente', 'Estado']
const EN_LA_CUENTA = ['HojaCliente', 'Hoja', 'Ficha', 'YaEsCliente', 'Estado']
const mandado = (ruta) => a.mandadas(ruta).map(({ cuerpo }) => cuerpo)
const guardado = () => JSON.stringify([...a.local, ...a.deLaPestana])
const nadaGuardado = (...que) => [...que, 'Lola', 'Beto', '5550001122', '5550003344', '55 5000'].forEach((x) => assert.ok(!guardado().includes(x), `«${x}» quedó en el aparato`))
/** Se pone como hoja para que el pie también se dibuje. */
const negocio = async () => {
  const v = pon(m.Clientes, EN_NEGOCIO)
  await llega(v, /Lola Prueba/)
  return v
}
const pie = (v) => ({ arbol: () => piezas(v.arbol()).find((e) => e.type === 'footer') })

test('cuándo vino, como se dice; y el teléfono, hasta donde se puede ver', () => {
  const ahora = new Date(2026, 11, 30, 0, 30).getTime() // Miércoles, recién empezado: lo que cuenta es el día, no las horas.
  const hace = (dias) => m.vinoHace(ahora - dias * 86_400_000, ahora)
  assert.equal(m.vinoHace(ahora - 60 * 60_000, ahora), 'ayer')
  assert.deepEqual([0, 1, 2, 6, 7, 13, 14, 30, 31, 70, 364, 365, 800].map(hace), ['hoy', 'ayer', 'el lunes', 'el jueves', 'hace una semana', 'hace una semana', 'hace 2 semanas', 'hace 4 semanas', 'hace un mes', 'hace 2 meses', 'hace 11 meses', 'hace un año', 'hace 2 años'])
  assert.deepEqual([{ telefono: '55 5000 1122' }, { telefono: '', termina: '1122' }, { telefono: '' }].map(m.telefonoDe), ['55 5000 1122', 'termina en 1122', 'Sin teléfono'])
  assert.equal(m.comoTelefono('5550001122'), '55 5000 1122')
})

test('la lista dice lo que contestó el servidor, y se pide una vez', async () => {
  await entra(DUENA)
  const v = await negocio()
  assert.match(dice(v), /2 clientes · 4 visitas entre todos/)
  assert.match(dice(v), /3 visitas · vino hace una semana/)
  assert.match(dice(v), /\$1,031/)
  assert.doesNotMatch(dice(v), /WhatsApp/, 'no promete lo que no se manda')
  assert.deepEqual(mandado('clientes'), [{}])
  nadaGuardado()
})

test('busca cuando se deja de teclear, una vez, y sin poner lo que se buscó en la dirección', async () => {
  await entra(DUENA)
  const v = await negocio()
  for (const t of ['b', 'be', 'bet']) escribe(v, 'cliente', t), v.arbol()
  await cuando(() => (v.arbol(), mandado('clientes').length > 1))
  await cuando(() => !/Lola Prueba .*visita/.test(texto(piezas(v.arbol()).find((e) => e.type === 'ul'))))
  assert.deepEqual(mandado('clientes'), [{}, { busca: 'bet' }])
  assert.match(dice(v), /2 clientes/, 'lo de todos se sigue viendo')
  escribe(v, 'cliente', 'nadie así')
  await llega(v, /Nadie con «nadie así»/)
})

test('al volver a la pestaña se pide otra vez; al irse de la pantalla ya nadie escucha', async () => {
  await entra(DUENA)
  const escuchan = () => oyen.filter(([q]) => q === 'visibilitychange').length
  const antes = escuchan()
  const v = await negocio()
  gente[1].nombre = 'Alberto Prueba'
  assert.equal(escuchan(), antes + 1)
  oyen.findLast(([q]) => q === 'visibilitychange')[1]()
  await llega(v, /Alberto Prueba/)
  assert.equal(mandado('clientes').length, 2)
  v.salir()
  vivas = []
  assert.equal(escuchan(), antes)
})

test('«Ver más» suma los que siguen, sin repetir', async () => {
  for (let i = 0; i < 33; i++) puestas({ nombre: `Persona ${i}` })
  await entra(DUENA)
  const v = await negocio()
  assert.doesNotMatch(dice(v), /Persona 32/)
  await toca(v, /Ver más/)
  await llega(v, /Persona 32/)
  assert.equal(piezas(v.arbol()).filter((e) => e.type === 'li' && /^cli-/.test(e.key ?? '')).length >= 35, true)
  assert.equal(boton(v, /Ver más/), undefined)
})

test('sin conexión dice por qué; no dice que no hay', async () => {
  await entra(DUENA)
  a.red.clientes = 'noLlega'
  const v = pon(m.Clientes, EN_NEGOCIO)
  await llega(v, /No se pudieron ver los clientes/)
  assert.doesNotMatch(dice(v), /Todavía no hay clientes/)
  v.salir()
  a.red = {}
  const otra = await negocio()
  assert.doesNotMatch(dice(otra), /No se pud/)
  a.red.clientes = 'noLlega'
  escribe(otra, 'cliente', 'beto')
  await llega(otra, /Esto es lo último que se vio.*Lola Prueba/)
})

test('la ficha dice lo que más pide y cada visita', async () => {
  await entra(DUENA)
  const v = await negocio()
  toca(v, /Lola Prueba/)
  await llega(v, /Lo que más pide/)
  assert.match(dice(v), /Sopa de fideo \(4\)/)
  assert.match(dice(v), /A-0012/)
  assert.match(dice(v), /55 5000 1122/)
  assert.deepEqual(mandado('cliente'), [{ cliente: 'cli-1' }])
})

test('alta: si el teléfono ya es de otro dice de quién, y no guarda nada hasta que se decide', async () => {
  await entra(DUENA)
  const v = await negocio()
  toca(v, /Nuevo cliente/)
  v.arbol()
  escribe(v, 'nombre', 'Otra Prueba')
  escribe(v, 'telefono', '55 5000 1122')
  toca(v, /Dar de alta$/)
  await llega(v, /Ese teléfono ya es de Lola Prueba/)
  assert.equal(gente.length, 2)
  toca(v, /Son dos personas/)
  await cuando(() => gente.length === 3)
  assert.deepEqual(mandado('anadir-cliente').map((c) => c.aunqueYaEste), [undefined, true])
  await llega(v, /3 clientes/)
  nadaGuardado('Otra Prueba')
})

test('alta con la respuesta perdida: no se guarda dos veces, y su nombre no queda en el aparato', async () => {
  await entra(DUENA)
  a.red = { 'anadir-cliente': 'pierde', intento: 'noLlega' }
  const datos = { nombre: 'Nueva Prueba', telefono: '55 5000 9988' }
  const r = await m.conElMotor.altaCliente(datos)
  assert.equal(r.ok, false)
  assert.match(guardado(), /cliente\.anadir/, 'sí queda que hay algo por saber')
  nadaGuardado('Nueva Prueba', '5550009988', '5000 9988')
  a.red = {}
  await m.revisar()
  const otra = await m.conElMotor.altaCliente(datos)
  assert.equal(otra.yaEs?.nombre, 'Nueva Prueba', 'ya estaba, y se dice')
  assert.equal(gente.length, 3)
})

test('corregir manda sólo lo que cambió, y el teléfono se puede quitar', async () => {
  await entra(GERENTE)
  const v = await negocio()
  toca(v, /Lola Prueba/)
  await llega(v, /Lo que más pide/)
  toca(pie(v), /Corregir/)
  v.arbol()
  assert.equal(campo(v, 'telefono').props.value, '55 5000 1122')
  escribe(v, 'telefono', '')
  toca(v, /Guardar$/)
  await cuando(() => gente[0].telefono === null)
  assert.deepEqual(mandado('corregir-cliente'), [{ cliente: 'cli-1', telefono: null }])
  await llega(v, /Sin teléfono/)
})

test('corregir a un teléfono que ya es de otro: se unen sólo si se pide', async () => {
  await entra(GERENTE)
  const v = await negocio()
  toca(v, /Beto Prueba/)
  await llega(v, /Ha venido/)
  toca(pie(v), /Corregir/)
  v.arbol()
  escribe(v, 'telefono', '5550001122')
  toca(v, /Guardar$/)
  await llega(v, /Ese teléfono ya es de Lola Prueba/)
  assert.equal(gente.length, 2)
  toca(v, /Unir las dos fichas/)
  await cuando(() => gente.length === 1)
  assert.deepEqual(mandado('unir-clientes'), [{ queda: 'cli-1', seVa: 'cli-2' }])
  assert.equal(gente[0].visitas, 4)
})

test('dos fichas con el mismo teléfono: la ficha lo dice y las une', async () => {
  gente[1].telefono = '5550001122'
  await entra(GERENTE)
  const v = await negocio()
  toca(v, /Lola Prueba/)
  await llega(v, /Beto Prueba tiene el mismo teléfono/)
  toca(v, /Unirlas en ésta/)
  await cuando(() => gente.length === 1)
  await llega(v, /4 visitas/)
})

test('borrar pregunta antes, dice qué se va, y sólo lo ofrece a la dirección', async () => {
  await entra(GERENTE)
  let v = await negocio()
  toca(v, /Lola Prueba/)
  await llega(v, /Lo que más pide/)
  assert.equal(boton(pie(v), /^Borrar$/), undefined)
  v.salir()
  vivas = []
  m.salir()
  m.cerrar()
  await entra(DUENA)
  v = await negocio()
  toca(v, /Lola Prueba/)
  await llega(v, /Lo que más pide/)
  toca(pie(v), /^Borrar$/)
  assert.match(texto(pie(v).arbol()), /Se borran su nombre, su teléfono y su nota.*Sus ventas se quedan completas.*No se puede deshacer/)
  assert.equal(gente.length, 2)
  toca(pie(v), /Borrarlo/)
  await cuando(() => gente.length === 1)
  await llega(v, /1 cliente · 1 visita entre todos/)
  assert.deepEqual(enLista(v), ['Beto Prueba'])
})

test('con algo escrito en el buscador, al borrar también cambian los totales y los que más dejan', async () => {
  await entra(DUENA)
  const v = await negocio()
  escribe(v, 'cliente', 'lola')
  await cuando(() => !/Beto Prueba/.test(texto(piezas(v.arbol()).find((e) => e.type === 'ul'))))
  assert.deepEqual(mandado('clientes'), [{}, { busca: 'lola' }], 'por buscar no se vuelven a pedir los totales')
  const mejores = () => piezas(v.arbol()).find((e) => /^Los clientes que más han dejado/.test(e.props.etiqueta ?? '')).props.etiqueta
  assert.match(mejores(), /Lola Prueba/)
  toca(v, /Lola Prueba/)
  await llega(v, /Lo que más pide/)
  toca(pie(v), /^Borrar$/)
  toca(pie(v), /Borrarlo/)
  await llega(v, /1 cliente · 1 visita entre todos/)
  assert.doesNotMatch(mejores(), /Lola/)
  await llega(v, /Nadie con «lola»/)
})

test('en la cuenta: se busca, se pone, se cambia y se quita; la cuenta se ve sin volver a pedirla', async () => {
  await entra(DUENA)
  const quien = pon(m.quienEn(1))
  assert.equal(dice(quien).trim(), 'nadie')
  const leidas = a.mandadas('cuenta').length
  const v = pon(m.deLaMesa(1), EN_LA_CUENTA)
  await llega(v, /Lola Prueba/)
  toca(v, /Lola Prueba/)
  await llega(quien, /Lola Prueba/)
  toca(v, /Beto Prueba/)
  await llega(quien, /Beto Prueba/)
  toca(v, /Quitar a Beto de la cuenta/)
  await llega(quien, /nadie/)
  assert.deepEqual(mandado('cliente-de-la-cuenta').map((c) => c.clienteId), ['cli-1', 'cli-2', null])
  assert.equal(a.mandadas('cuenta').length, leidas)
  nadaGuardado()
})

test('al mesero sólo le llegan los últimos cuatro, y con parte del teléfono se le dice cómo buscar', async () => {
  await entra(MESERO)
  const v = pon(m.deLaMesa(1), EN_LA_CUENTA)
  await llega(v, /termina en 1122/)
  assert.doesNotMatch(dice(v), /5550001122|55 5000/)
  escribe(v, 'cliente', '1122')
  v.arbol()
  await cuando(() => (v.arbol(), mandado('clientes').length === 2))
  escribe(v, 'cliente', '112')
  await llega(v, /Escribe los diez números de su teléfono, o los últimos cuatro/)
})

test('lo que ha dejado lo ve gerencia; al mesero no le llega, y no queda un hueco', async () => {
  await entra(MESERO)
  const delMesero = pon(m.deLaMesa(1), EN_LA_CUENTA)
  await llega(delMesero, /Lola Prueba/)
  assert.match(dice(delMesero), /3 visitas.*termina en 1122 · vino hace una semana\s*Pidió: 2 Sopa.*Alergia a la nuez/s)
  assert.doesNotMatch(dice(delMesero), /en total|\$/)
  m.puerta.cerrarSesion()
  await entra(GERENTE)
  const deGerencia = pon(m.deLaMesa(1), EN_LA_CUENTA)
  await llega(deGerencia, /vino hace una semana\s* · \$911 en total/)
})

test('cliente nuevo desde la cuenta: si ya está, se usa al de antes; si no, queda puesto', async () => {
  await entra(MESERO)
  const quien = pon(m.quienEn(1))
  let cerro = 0
  const v = pon(m.deLaMesa(1, () => cerro++), EN_LA_CUENTA)
  await llega(v, /Lola Prueba/)
  toca(v, /Dar de alta un cliente/)
  v.arbol()
  escribe(v, 'nombre', 'Lolita')
  escribe(v, 'telefono', '5550001122')
  toca(v, /Guardar y poner en la cuenta/)
  await llega(v, /Ese teléfono ya es de Lola Prueba/)
  assert.deepEqual([gente.length, srv.cuentas.get(cuenta).clienteId ?? null], [2, null])
  toca(v, /Poner a Lola/)
  await llega(quien, /Lola Prueba/)
  assert.equal(cerro, 1)
  assert.deepEqual(await m.conElMotor.nuevoEnLaCuenta(1, { nombre: 'Nueva Prueba', telefono: '55 5000 7766' }), { ok: true, id: '' })
  await llega(quien, /Nueva Prueba/)
  nadaGuardado('Nueva Prueba', '5550007766', 'Lolita')
})

test('se perdió la respuesta al ponerlo: se pregunta, y la cuenta se vuelve a leer', async () => {
  await entra(DUENA)
  const quien = pon(m.quienEn(1))
  a.red = { 'cliente-de-la-cuenta': 'pierde', intento: 'noLlega' }
  await assert.rejects(m.ponerCliente(1, 'cli-1'), (e) => (assert.doesNotMatch(`${e.titulo} ${e.detalle}`, /Lola/), true))
  a.red = {}
  await m.revisar()
  await llega(quien, /Lola Prueba/)
  assert.equal(mandado('cliente-de-la-cuenta').length, 1)
  assert.deepEqual(mandado('clientes'), [{ cliente: 'cli-1' }], 'de la cuenta sólo se pide a él')
})

test('al terminar de cobrar la mesa ya quedó libre, y el recibo sigue sabiendo de quién era', async () => {
  await entra(DUENA)
  await m.ponerCliente(1, 'cli-1')
  const ahora = pon(m.quienEn(1))
  await llega(ahora, /Lola Prueba/)
  const alTocarCobrar = m.sesion()
  srv.cuentas.get(cuenta).estado = 'pagada'
  Object.assign(srv.mesas[0], { estado: 'limpiar', cuentaId: null })
  await m.traerMesas()
  await m.traerOrdenes()
  await llega(ahora, /nadie/)
  await llega(pon(m.quienEn(1, alTocarCobrar)), /Lola Prueba/)
})

test('una cuenta ya cobrada no cambia de cliente, y se dice', async () => {
  await entra(DUENA)
  srv.cuentas.get(cuenta).estado = 'pagada'
  await assert.rejects(m.ponerCliente(1, 'cli-1'), (e) => e.regla === 'ORDEN_NO_EDITABLE')
})

test('al relevar a la persona no queda nada de lo que veía la de antes', async () => {
  await entra(DUENA)
  srv.cuentas.get(cuenta).clienteId = 'cli-1'
  await m.traerOrdenes()
  await m.ponerCliente(1, 'cli-1')
  const quien = pon(m.quienEn(1))
  await llega(quien, /Lola Prueba/)
  quien.salir()
  vivas = []
  m.puerta.cerrarSesion()
  m.salir()
  m.cerrar()
  await entra(MESERO)
  const antes = mandado('clientes').length
  const otro = pon(m.quienEn(1))
  await llega(otro, /Lola Prueba/)
  assert.equal(mandado('clientes').length, antes + 1, 'se lo pidió de nuevo, con lo que a él le toca')
})

test('si alguien más entró en otra pestaña, lo que se veía se quita solo y se pide con lo suyo', async () => {
  await entra(DUENA)
  srv.cuentas.get(cuenta).clienteId = 'cli-1'
  await m.traerOrdenes()
  const quien = pon(m.quienEn(1))
  await llega(quien, /Lola Prueba/)
  const v = await negocio()
  toca(v, /Lola Prueba/)
  await llega(v, /55 5000 1122/)
  a.sesion = PINES[GERENTE]
  a.red.clientes = a.red.cliente = 'noLlega'
  m.relevar({ ...m.personaActual(), id: 'g', nombre: 'Gil Prueba', rol: 'gerente' })
  assert.doesNotMatch(dice(v), /Lola|Beto|5000/)
  assert.equal(dice(quien).trim(), 'nadie')
  await llega(v, /No se pudieron ver los clientes/)
  assert.doesNotMatch(dice(v), /Lola|Beto|5000/)
  a.red = {}
  oyen.filter(([que]) => que === 'visibilitychange').forEach(([, f]) => f())
  await llega(v, /2 clientes · 4 visitas/)
  await llega(quien, /Lola Prueba/)
  assert.equal(mandado('clientes').filter((x) => !Object.keys(x).length).length, 2, 'la lista: una vez cada quien')
})
