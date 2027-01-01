// CLIENTE FRECUENTE CONTRA EL SERVIDOR: encender la tarjeta y sus reglas, buscar a alguien, hacerle la suya, sumarle su cuenta, usar su
// premio antes de cobrar y darle su enlace. Se pide al abrir, al volver y después de cada cambio, nunca por reloj; y ni un nombre, ni un
// teléfono, ni un código quedan en el aparato. El servidor es de mentira; contra el de verdad lo recorren las pruebas del motor.
import assert from 'node:assert/strict'
import { after, afterEach, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor } from './conexion-motor.mjs'
import { cuando, DE_LA_ORDEN, servidorConCuentas } from './conexion-orden-motor.mjs'
import { conGanchos, piezas, senalDe, texto } from './pantalla-viva.mjs'

const PINES = {
  '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' },
  '0904': { id: 'g', quien: 'Gil Prueba', rol: 'gerente' },
  '0903': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' },
}
const [DUENA, GERENTE, MESERO] = Object.keys(PINES)
const DIRECCION = ['dueno', 'administrador']
const GERENCIA = [...DIRECCION, 'gerente']
const PISO = [...GERENCIA, 'cajero', 'mesero']
const HACE = (minutos) => new Date(Date.now() - minutos * 60_000).toISOString()
const no = (porque, mensaje, mas = {}) => Object.assign(new Error(mensaje), { regla: 'FIDELIDAD', datos: { porque, ...mas } })
const regla = (codigo, mensaje) => Object.assign(new Error(mensaje), { regla: codigo })

let pantalla, srv, casa, a, m, oyen, avisos, momentos
before(async () => {
  pantalla = await pantallaConMotor(
    `${DE_LA_ORDEN}
    export { hayFrecuentes, frecuentesDelMotor, ponerFrecuentesDelMotor } from '~/site/frecuentes'
    export { traerFrecuentes } from '~/site/datos/frecuentes-vivos'
    export { cabeEn, porQueSale } from '~/site/ajena'
    export { puede } from '~/site/routes'
    export { conectada } from '~/site/datos/encendido'
    export { avisarDeSuTarjeta, porCancelar } from '~/site/cobrado'
    export { default as Frecuentes } from '~/routes/frecuentes'
    export { default as Tarjetas } from '~/routes/tarjetas'
    export { useArmar } from '~/fidelidad/armar'
    export { vivir } from 'react'
    export { fraseDe } from '~/ui/senal-dice'
    import EnLaCuenta from '~/fidelidad/personal/en-la-cuenta'
    import AlCobrar from '~/fidelidad/personal/al-cobrar'
    export const enLaCuenta = (p) => function Prueba() { return createElement(EnLaCuenta, p) }
    export const alCobrar = (p) => function Prueba() { return createElement(AlCobrar, p) }`,
    { react: conGanchos({ '~/ui/aviso': 'export const avisar = (x) => void globalThis.avisos.push(x)', '~/momentos': 'export const momento = (x) => void globalThis.momentos.push(x)', '~/ui/autorizar': 'export const pedirAutorizacion = (x) => globalThis.firma(x)' }) },
  )
})
after(() => pantalla.cerrar())

const REGLAS = {
  encendido: false,
  como: 'visitas',
  visitas: { cuantas: 8, minimo: 0, premios: [{ id: 'cafe', nombre: 'Café de olla', en: 4, costo: 900 }, { id: 'postre', nombre: 'Postre de la casa', en: 8, costo: 3500 }] },
  puntos: { porCada: 1000, da: 1, premios: [{ id: 'cien', nombre: 'Bebida', en: 100, costo: 1200 }] },
  fuera: [], conDescuento: true, paraLlevar: true, caduca: 12, canjea: 'gerencia', enCobrar: true, topes: { porDia: 1 }, guardaDias: 365,
}
const conPin = (pin) => {
  if (pin === undefined) throw regla('PIN_DE_GERENCIA_REQUERIDO', 'Lo autoriza gerencia con su PIN.')
  if (!GERENCIA.includes(PINES[pin]?.rol)) throw regla('PIN_DE_GERENCIA_INVALIDO', 'Ese PIN no es de gerencia.')
}
/** Lo que el servidor contesta de la tarjeta, con las reglas que la pantalla tiene que saber llevar. */
function conTarjetas(s) {
  const c = { programa: structuredClone(REGLAS), version: 0, cara: null, versionCara: 0, tarjetas: [], porSumar: [], movimientos: [], cambia: null, codigos: {} }
  const avance = (t) => {
    const premios = c.programa.visitas.premios.map(({ costo: _, ...x }) => x)
    const sigue = premios.find((x) => x.en > t.saldo)
    return { como: 'visitas', saldo: t.saldo, cuantas: c.programa.visitas.cuantas, premios, ganados: t.ganados, entregados: [], sigue: sigue ? { premio: sigue, falta: sigue.en - t.saldo } : null }
  }
  const una = (id) => {
    const t = c.tarjetas.find((x) => x.id === id && !x.ficha)
    if (!t) throw no('sin-tarjeta', 'Esa tarjeta ya no está.')
    return t
  }
  const mueve = (t, cuanto) => {
    t.saldo += cuanto
    const id = `mov-${c.movimientos.length + 1}`
    c.movimientos.push({ id, tarjeta: t.id, cuanto })
    return { movimiento: id, cuanto, saldo: t.saldo, gano: [] }
  }
  const canje = (t, premio, vio) => {
    const g = t.ganados.find((x) => x.id === premio)
    if (!g) throw no('ya-canjeado', 'Ese premio ya se entregó.')
    if (vio.saldo !== t.saldo) throw no('cambio', 'Su tarjeta cambió mientras la veías.')
    t.ganados = t.ganados.filter((x) => x !== g)
    return mueve(t, 0)
  }
  const siEncendida = () => {
    if (!c.programa.encendido) throw no('apagado', 'La tarjeta de cliente frecuente está apagada.')
  }
  const conVersion = (version, es) => {
    if (version !== es) throw Object.assign(new Error('Alguien más lo cambió. Vuelve a abrirlo.'), { codigo: 'CONFLICTO_ESTADO' })
  }
  s.temas = {
    ...s.temas,
    intento: { hace: ({ clave }) => ({ paso: s.hechas.has(clave) }) },
    'tarjeta-en-servicio': { roles: PISO, hace: () => ({ encendido: c.programa.encendido, enCobrar: c.programa.enCobrar, como: c.programa.como, canjea: c.programa.canjea, cuantas: c.programa.visitas.cuantas, cara: c.cara, enlaces: c.programa.encendido }) },
    'programa-de-tarjeta': { roles: GERENCIA, hace: () => ({ programa: c.programa, version: c.version }) },
    'cara-de-tarjeta': { roles: GERENCIA, hace: () => ({ cara: c.cara, version: c.versionCara }) },
    'guardar-programa-de-tarjeta': {
      nombre: 'fidelidad.guardar',
      roles: DIRECCION,
      hace: ({ programa, version, enterado }) => {
        assert.ok(!('caducaDesde' in programa), 'eso lo pone el servidor')
        assert.doesNotMatch(JSON.stringify(programa), /[<>]/)
        conVersion(version, c.version)
        if (c.cambia && !enterado) throw no('cambia-lo-juntado', c.cambia, { ganan: 0, seAlejan: 3 })
        Object.assign(c, { programa: structuredClone(programa), version: version + 1, cambia: null })
        return { programa: c.programa, version: c.version }
      },
    },
    'guardar-cara-de-tarjeta': { nombre: 'fidelidad.guardar_cara', roles: DIRECCION, hace: ({ cara, version }) => (conVersion(version, c.versionCara), Object.assign(c, { cara, versionCara: version + 1 }), { cara, version: c.versionCara }) },
    'como-va-la-tarjeta': { roles: GERENCIA, hace: () => ({ tarjetas: 12, volvieron: 7, nuevas: 2, semanas: [1, 2, 3, 4, 3, 5, 6, 4], canjes: 3, regaladoCentavos: 4_400, consumidoCentavos: 812_000, porVencer: 1, codigos: { hoy: 0, alcanza: 50, sonMuchos: false }, revisar: [{ que: 'con-ticket', quien: 'Memo', tarjeta: 'Lola Prueba', veces: 6 }] }) },
    'registro-de-tarjetas': {
      roles: GERENCIA,
      hace: ({ desde }) => {
        const de = (id, mas) => ({ id, cuando: HACE(id * 7), que: 'visita', de: 'visitas', cuanto: 1, tarjeta: 't1', nombre: 'Lola Prueba', cuentaId: null, premio: null, motivo: null, como: null, quien: 'Memo', autorizo: null, ...mas })
        return desde ? { renglones: [de(9, { nombre: '', quien: 'Caro' })], sigue: null } : { renglones: [de(1, { que: 'canje', cuanto: 0, premio: 'Café de olla', autorizo: 'Gil' }), de(2, { como: 'ticket', quien: null }), de(3, { que: 'caduca', quien: null, cuanto: 2 }), de(4, { que: 'regresa', cuanto: 0, premio: 'Postre de la casa' }), de(5, { que: 'regresa', cuanto: -1 })], sigue: 'los-de-antes' }
      },
    },
    'buscar-tarjeta': {
      roles: PISO,
      hace: ({ texto: t }) => {
        siEncendida()
        const cifras = t.replace(/\D/g, '')
        return c.tarjetas.filter((x) => (cifras ? x.telefono.endsWith(cifras) : x.nombre.toLowerCase().includes(t.toLowerCase()))).map((x) => ({ id: x.id, nombre: x.nombre, termina: x.telefono.slice(-4), saldo: x.saldo, premios: x.ganados.length, ...(x.ficha && { sinTarjeta: true }) }))
      },
    },
    tarjeta: { roles: PISO, hace: ({ tarjeta }) => (({ id, nombre, ...t }) => ({ id, nombre, alta: HACE(90_000), delEquipo: false, avance: avance(t), vence: null, historia: [], ...(t.porRegresar && { porRegresar: t.porRegresar }) }))(una(tarjeta)) },
    'cuentas-por-sumar': { roles: PISO, hace: () => c.porSumar },
    'leer-tarjeta': {
      nombre: 'fidelidad.leer',
      roles: PISO,
      hace: ({ texto: t }) => {
        if (!c.codigos[t]) throw no('codigo-viejo', 'Ese código ya venció. Que abra otra vez su tarjeta.')
        return { lectura: 'lec-1', tarjeta: c.codigos[t], hasta: HACE(-3), fijo: false }
      },
    },
    'hacer-tarjeta': {
      nombre: 'fidelidad.hacer',
      roles: PISO,
      hace: ({ cliente, nombre, telefono }) => {
        siEncendida()
        if (cliente) {
          const x = c.tarjetas.find((y) => y.id === cliente || y.de === cliente)
          if (x.ficha) Object.assign(x, { id: `t-${cliente}`, de: cliente, ficha: false })
          return { tarjeta: x.id }
        }
        if (c.muchos) throw Object.assign(new Error('Van muchos teléfonos hoy. Búscalo por su nombre.'), { codigo: 'DEMASIADOS_INTENTOS', datos: { esperaSegundos: 86_400 } })
        if (c.tarjetas.some((x) => x.telefono === telefono)) throw regla('CLIENTE_YA_ESTA', 'Ese teléfono ya es de otro cliente.')
        const t = { id: `t${c.tarjetas.length + 1}`, nombre, telefono, saldo: 0, ganados: [] }
        c.tarjetas.push(t)
        return { tarjeta: t.id }
      },
    },
    'sumar-a-tarjeta': {
      nombre: 'fidelidad.sumar',
      roles: PISO,
      hace: ({ tarjeta, cuentaId }) => {
        if (!c.porSumar.some((x) => x.cuentaId === cuentaId)) throw no('cuenta-usada', 'Esa cuenta ya se sumó.')
        c.porSumar = c.porSumar.filter((x) => x.cuentaId !== cuentaId)
        return mueve(una(tarjeta), 1)
      },
    },
    'sumar-a-mano': { nombre: 'fidelidad.sumar_a_mano', roles: PISO, hace: ({ tarjeta, cuanto, pinDeGerencia }, { rol }) => (GERENCIA.includes(rol) || conPin(pinDeGerencia), mueve(una(tarjeta), cuanto)) },
    'canjear-premio': { nombre: 'fidelidad.canjear', roles: PISO, hace: ({ tarjeta, premio, vio, pinDeGerencia }, { rol }) => (GERENCIA.includes(rol) || conPin(pinDeGerencia), canje(una(tarjeta), premio, vio)) },
    'premio-en-la-cuenta': {
      nombre: 'fidelidad.premio_en_cuenta',
      roles: PISO,
      hace: ({ cuentaId, lineaId, tarjeta, premio, vio, pinDeGerencia }, { rol }) => {
        if (!GERENCIA.includes(rol)) conPin(pinDeGerencia)
        const hecho = canje(una(tarjeta), premio, vio)
        s.vivos(cuentaId).find((r) => r.id === lineaId).cortesia = { motivo: 'Premio de su tarjeta', autorizo: 'Dora' }
        return { ...s.ver(cuentaId), renglonId: lineaId, tarjeta: hecho }
      },
    },
    'deshacer-de-tarjeta': {
      nombre: 'fidelidad.deshacer',
      roles: PISO,
      hace: ({ movimiento, pinDeGerencia }, { rol }) => {
        const t = c.tarjetas.find((x) => x.porRegresar?.some((y) => y.movimiento === movimiento))
        if (t) {
          if (!GERENCIA.includes(rol)) conPin(pinDeGerencia)
          t.ganados.push({ id: 'g-vuelve', premio: { id: 'postre', nombre: 'Postre de la casa', en: 8 } })
          delete t.porRegresar
          return mueve(t, 0)
        }
        const { tarjeta, cuanto } = c.movimientos.find((x) => x.id === movimiento)
        return mueve(una(tarjeta), -cuanto)
      },
    },
    'enlace-de-tarjeta': { roles: PISO, hace: ({ tarjeta }) => ({ enlace: `llave-de-${una(tarjeta).id}${'x'.repeat(una(tarjeta).cambios ?? 0)}` }) },
    'cambiar-enlace-de-tarjeta': {
      nombre: 'fidelidad.cambiar_enlace',
      roles: PISO,
      hace: ({ tarjeta, pinDeGerencia }, { rol }) => {
        if (!GERENCIA.includes(rol)) conPin(pinDeGerencia)
        const t = una(tarjeta)
        t.cambios = (t.cambios ?? 0) + 1
        return { tarjeta }
      },
    },
  }
  return c
}

let vivas = []
let directo = 0
const enCuenta = (ruta, cuerpo) => {
  const r = srv.mas(ruta, cuerpo, { ...PINES[DUENA], clave: `directo-${++directo}` })
  assert.ok(r.ok, JSON.stringify(r.error))
}
beforeEach(async () => {
  avisos = globalThis.avisos = []
  momentos = globalThis.momentos = []
  globalThis.firma = async () => null
  srv = servidorConCuentas({ ...PINES })
  casa = conTarjetas(srv)
  casa.tarjetas.push({ id: 't1', nombre: 'Lola Prueba', telefono: '5550001122', saldo: 5, ganados: [{ id: 'g1', premio: { id: 'cafe', nombre: 'Sopa de fideo', en: 4 } }] }, { id: 'c2', nombre: 'Beto Prueba', telefono: '5550003344', saldo: 0, ganados: [], ficha: true })
  casa.porSumar.push({ cuentaId: 'cta-9', folio: 'A-0009', mesa: 4, cuando: HACE(6), consumoCentavos: 45_050, suma: 1 })
  oyen = []
  document.addEventListener = (que, f) => oyen.push([que, f])
  document.removeEventListener = (que, f) => (oyen = oyen.filter(([q, g]) => q !== que || g !== f))
  document.documentElement ??= { setAttribute() {}, removeAttribute() {}, style: { setProperty() {} }, dataset: {} }
  globalThis.FontFace ??= class {
    load = async () => this
  }
  document.fonts ??= { add() {}, ready: Promise.resolve(), check: () => true, load: async () => [] }
  globalThis.location ??= { origin: 'https://prueba.test', hash: '', pathname: '/' }
  globalThis.matchMedia = window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  a = aparato('Oficina', srv)
  m = await pantalla.abrir(a)
})
afterEach(() => {
  vivas.forEach((v) => v.salir())
  vivas = []
})
async function entra(pin, { encendida = true } = {}) {
  casa.programa.encendido = encendida
  const { persona } = await m.puerta.probarPin(pin)
  m.entrar(persona)
  m.asentar()
  m.ponerRuta('cobrar')
  await m.traerMesas()
  await m.traerOrdenes()
  await cuando(() => m.frecuentesDelMotor())
}
const pon = (pieza, abre) => {
  const v = m.vivir(pieza, abre)
  vivas.push(v)
  return v
}
const dice = (v) => texto(v.arbol()).replace(/\s+/g, ' ')
const busca = (v, cual) => piezas(v.arbol()).find(cual)
const boton = (v, que) => busca(v, (e) => e.type !== 'dialog' && typeof e.props.onClick === 'function' && que.test(texto(e.props.children)))
const toca = (v, que) => {
  const b = boton(v, que)
  assert.ok(b, `hay un botón ${que}: ${dice(v)}`)
  assert.ok(!b.props.disabled, `${que} se puede tocar`)
  return b.props.onClick({ currentTarget: null, preventDefault() {} })
}
const llega = (v, que) => cuando(() => que.test(dice(v)), `${que} en: ${dice(v)}`)
/** Lo que dice la señal de que se guardó. Nada mientras no contesten. */
const senala = (v) => {
  const d = senalDe(v).dicha()
  return d && d.como !== 'va' ? `${d.como}: ${m.fraseDe(d)}${d.detalle ? `. ${d.detalle}` : ''}` : ''
}
const diceLaSenal = (v, que) => cuando(() => que.test(senala(v)), `${que} en la señal: ${senala(v)}`)
const mandado = (ruta) => a.mandadas(ruta).map(({ cuerpo }) => cuerpo)
const guardado = () => JSON.stringify([...a.local, ...a.deLaPestana])
const nadaGuardado = (...que) => [...que, 'Lola', 'Beto', '5550001122', '5550003344', '55 5000', 'llave-de'].forEach((x) => assert.ok(!guardado().includes(x), `«${x}» quedó en el aparato`))
const oido = (que) => oyen.filter(([q]) => q === que).length

const EN_TARJETAS = ['Busca', 'EnLaMano', 'Cuentas', 'DeCuenta', 'Soltar', 'ClienteNuevo', 'DarSuEnlace', 'Hoja', 'AMano']
const EN_FRECUENTES = ['PanelReglas', 'PanelCara', 'PanelVa', 'Renglon', 'QueCuenta', 'Grupo', 'Prende', 'Hoja', 'Mas', 'Resto', 'UnPremio']
const conBuscada = async (pin = MESERO, quien = '1122', ademas = []) => {
  await entra(pin)
  const v = pon(m.Tarjetas, [...EN_TARJETAS, ...ademas])
  await escribe(v, quien)
  return v
}
const escribe = async (v, value) => {
  busca(v, (e) => e.type === 'input' && e.props.placeholder === 'Teléfono o nombre').props.onChange({ target: { value } })
  v.arbol()
  await cuando(() => (v.arbol(), !/Buscando/.test(dice(v))))
}

test('sale apagada: nadie la ve en su menú, y al encenderla aparece ahí mismo', async () => {
  await entra(DUENA, { encendida: false })
  assert.equal(m.conectada('frecuentes') && m.conectada('tarjetas'), true)
  assert.deepEqual(m.hayFrecuentes(), { si: false, enCobrar: false })
  assert.equal(m.puede('duena', 'tarjetas'), false)
  assert.match(m.porQueSale('duena', 'tarjetas').titulo, /apagada/)
  const v = pon(m.Frecuentes, EN_FRECUENTES)
  const prende = () => busca(v, (e) => e.props.etiqueta === 'Tarjeta de cliente frecuente encendida').props
  assert.equal(prende().disabled, true, 'mientras no llega, no se toca')
  await cuando(() => !prende().disabled)
  assert.equal(prende().activo, false)
  prende().alCambiar(true)
  assert.equal(prende().activo, true, 'se ve al instante')
  await cuando(() => m.puede('duena', 'tarjetas'))
  assert.equal(casa.programa.encendido, true)
  assert.equal(mandado('guardar-programa-de-tarjeta').length, 1)
  assert.equal(mandado('guardar-cara-de-tarjeta').length, 0, 'el diseño no se tocó')
})

test('lo que se toca seguido va en un solo envío, con su versión, y «Deshacer» regresa a como estaba antes de empezar', async () => {
  await entra(DUENA)
  const v = pon(m.Frecuentes, EN_FRECUENTES)
  await cuando(() => !busca(v, (e) => e.props.className === 'pq-huesos'))
  busca(v, (e) => e.props.etiqueta === 'Qué se cambia').props.alCambiar('reglas')
  const visitas = () => busca(v, (e) => e.props.etiqueta === 'Visitas para llenarla').props
  for (const n of [9, 10, 11]) visitas().alCambiar(n)
  assert.equal(visitas().valor, 11)
  await diceLaSenal(v, /^si: Tarjeta de 11 visitas, guardada$/)
  assert.deepEqual(mandado('guardar-programa-de-tarjeta').map((x) => [x.programa.visitas.cuantas, x.version, x.enterado]), [[11, 0, undefined]])
  assert.equal(mandado('programa-de-tarjeta').length, 1, 'no se vuelve a leer lo que se acaba de guardar')
  senalDe(v).deshace()
  await cuando(() => casa.version === 2)
  assert.equal(casa.programa.visitas.cuantas, 8)
  assert.equal(visitas().valor, 8)
  await diceLaSenal(v, /^si: Quedó como estaba$/)
})

test('si a alguien se le mueve lo que ya juntó, se dice a cuántos; «Dejarlo como estaba» no guarda y «Guardar de todos modos» sí', async () => {
  await entra(DUENA)
  const v = pon(m.Frecuentes, EN_FRECUENTES)
  await cuando(() => !busca(v, (e) => e.props.className === 'pq-huesos'))
  busca(v, (e) => e.props.etiqueta === 'Qué se cambia').props.alCambiar('reglas')
  const visitas = () => busca(v, (e) => e.props.etiqueta === 'Visitas para llenarla').props
  casa.cambia = 'Con este cambio, a 3 clientes les queda más lejos su premio.'
  visitas().alCambiar(12)
  await llega(v, /a 3 clientes les queda más lejos/)
  toca(v, /Dejarlo como estaba/)
  await cuando(() => visitas().valor === 8)
  assert.equal(casa.version, 0)
  await cuando(() => senalDe(v).antesDe('cuantas') === undefined, 'la señal ya no espera')
  assert.equal(senala(v), '', 'no se guardó nada: no dice que sí')
  visitas().alCambiar(12)
  await cuando(() => mandado('guardar-programa-de-tarjeta').length === 2)
  await cuando(() => (toca(v, /Guardar de todos modos/), casa.version === 1), 'se guarda con su permiso')
  assert.equal(casa.programa.visitas.cuantas, 12)
  assert.deepEqual(mandado('guardar-programa-de-tarjeta').map((x) => x.enterado), [undefined, undefined, true])
  await diceLaSenal(v, /^si: Tarjeta de 12 visitas, guardada$/)
})

test('si alguien más la cambió, no se le pisa: se dice y se ve lo suyo', async () => {
  await entra(DUENA)
  const v = pon(m.Frecuentes, EN_FRECUENTES)
  await cuando(() => !busca(v, (e) => e.props.className === 'pq-huesos'))
  busca(v, (e) => e.props.etiqueta === 'Qué se cambia').props.alCambiar('reglas')
  const visitas = () => busca(v, (e) => e.props.etiqueta === 'Visitas para llenarla').props
  casa.programa.visitas.cuantas = 20
  casa.version = 7
  visitas().alCambiar(9)
  await cuando(() => visitas().valor === 20)
  assert.equal(casa.version, 7)
  await diceLaSenal(v, /^no: .*no se guardaron/)
  assert.deepEqual(avisos, [], 'lo dice la señal, una vez')
})

test('sin conexión se queda como se dejó, y «Reintentar» lo guarda una vez', async () => {
  await entra(DUENA)
  const v = pon(m.Frecuentes, EN_FRECUENTES)
  await cuando(() => !busca(v, (e) => e.props.className === 'pq-huesos'))
  busca(v, (e) => e.props.etiqueta === 'Qué se cambia').props.alCambiar('reglas')
  const visitas = () => busca(v, (e) => e.props.etiqueta === 'Visitas para llenarla').props
  a.hayRed = false
  visitas().alCambiar(9)
  await diceLaSenal(v, /^no: No se guardó/)
  assert.equal(visitas().valor, 9)
  a.hayRed = true
  senalDe(v).reintenta()
  await cuando(() => casa.version === 1)
  assert.equal(casa.programa.visitas.cuantas, 9)
  await diceLaSenal(v, /^si: Tarjeta de 9 visitas, guardada$/)
})

test('se perdió la respuesta al guardar: no se afirma nada, se ve lo que quedó y no se guarda dos veces', async () => {
  await entra(DUENA)
  const v = pon(m.Frecuentes, EN_FRECUENTES)
  await cuando(() => !busca(v, (e) => e.props.className === 'pq-huesos'))
  busca(v, (e) => e.props.etiqueta === 'Qué se cambia').props.alCambiar('reglas')
  const visitas = () => busca(v, (e) => e.props.etiqueta === 'Visitas para llenarla').props
  a.red = { 'guardar-programa-de-tarjeta': 'pierde', intento: 'noLlega' }
  visitas().alCambiar(9)
  await diceLaSenal(v, /^no: No sabemos si/)
  assert.deepEqual(avisos, [])
  a.red = {}
  await cuando(() => visitas().valor === 9)
  assert.equal(casa.version, 1)
  assert.equal(mandado('guardar-programa-de-tarjeta').length, 1)
})

test('el diseño se guarda aparte de las reglas, y lo que no se puede guardar no se ofrece', async () => {
  await entra(DUENA)
  const v = pon(m.Frecuentes, EN_FRECUENTES)
  await cuando(() => !busca(v, (e) => e.props.className === 'pq-huesos'))
  const panel = () => busca(v, (e) => e.type === 'div' && e.props.className === 'fe-suyo')
  assert.equal(panel().props.inert, false)
  assert.doesNotMatch(dice(v), /Tu logo|Usar el del negocio|Ver su código|El código para invitarlos/, 'faltan dónde guardar imágenes y con qué mandar mensajes')
  const frase = busca(v, (e) => e.props.valor !== undefined && e.type?.name === 'Frase')
  frase.props.alPoner('Vuelve <pronto>')
  await cuando(() => casa.versionCara === 1)
  assert.equal(casa.cara.cambios.frase, 'Vuelve pronto')
  assert.equal(casa.version, 0, 'las reglas no se tocaron')
  await cuando(() => m.frecuentesDelMotor().cara?.cambios.frase === 'Vuelve pronto')
  assert.equal(mandado('tarjeta-en-servicio').length, 1, 'ya se sabe cómo quedó: no se pregunta')
})

test('el gerente lo ve y no lo cambia', async () => {
  await entra(GERENTE)
  const v = pon(m.Frecuentes, EN_FRECUENTES)
  await llega(v, /Las reglas y el diseño los cambia la dueña o la administración/)
  assert.equal(busca(v, (e) => e.props.className === 'fe-suyo').props.inert, true)
  assert.equal(busca(v, (e) => e.props.etiqueta === 'Tarjeta de cliente frecuente encendida').props.disabled, true)
})

test('«Cómo va» se pide sólo al abrirla, con los nombres que dice el servidor y los de antes aparte', async () => {
  await entra(GERENTE)
  const v = pon(m.Frecuentes, EN_FRECUENTES)
  await llega(v, /los cambia/)
  assert.equal(mandado('como-va-la-tarjeta').length + mandado('registro-de-tarjetas').length, 0)
  busca(v, (e) => e.props.etiqueta === 'Qué se cambia').props.alCambiar('va')
  await llega(v, /canjeó Café de olla/)
  assert.match(dice(v), /Memo ?Sacó 6 tickets que sumaron en la tarjeta de Lola Prueba/)
  assert.match(dice(v), /Memo, con permiso de Gil/)
  assert.match(dice(v), /Con su ticket/)
  assert.match(dice(v), /Lola Prueba ?perdió 2 visitas: se vencieron/)
  assert.match(dice(v), /Lola Prueba ?recuperó Postre de la casa: no lo usó/)
  assert.match(dice(v), /Lola Prueba ?perdió 1 visita: la cuenta se canceló o se devolvió/)
  toca(v, /Ver los de antes/)
  await llega(v, /Una tarjeta borrada/)
  assert.equal(boton(v, /Ver los de antes/), undefined)
  assert.deepEqual(mandado('registro-de-tarjetas'), [{ desde: null }, { desde: 'los-de-antes' }])
  nadaGuardado()
})

test('al volver a la pestaña se vuelve a leer; al salir de la pantalla ya nadie escucha', async () => {
  await entra(DUENA)
  const antes = oido('visibilitychange')
  const v = pon(m.Frecuentes, EN_FRECUENTES)
  await cuando(() => !busca(v, (e) => e.props.className === 'pq-huesos'))
  assert.equal(oido('visibilitychange'), antes + 1)
  oyen.at(-1)[1]()
  await cuando(() => mandado('programa-de-tarjeta').length === 2)
  v.salir()
  vivas = []
  assert.equal(oido('visibilitychange'), antes)
})

test('se busca cuando se deja de teclear, sin decir el teléfono, y se le suma su cuenta una vez', async () => {
  await entra(MESERO)
  const v = pon(m.Tarjetas, EN_TARJETAS)
  for (const t of ['1', '11', '112', '1122']) busca(v, (e) => e.type === 'input' && e.props.placeholder === 'Teléfono o nombre').props.onChange({ target: { value: t } }), v.arbol()
  await llega(v, /Lola Prueba/)
  assert.deepEqual(mandado('buscar-tarjeta'), [{ texto: '1122' }])
  assert.match(dice(v), /termina en 1122/)
  toca(v, /Lola Prueba/)
  await llega(v, /Sumar visita/)
  assert.match(dice(v), /Mesa 4/)
  assert.match(dice(v), /\$450\.50/)
  const sumar = boton(v, /Sumar visita/).props.onClick
  sumar()
  sumar()
  await cuando(() => avisos.length)
  assert.deepEqual(mandado('sumar-a-tarjeta'), [{ tarjeta: 't1', cuentaId: 'cta-9' }])
  assert.match(avisos[0].titulo, /Lola Prueba: 1 visita más/)
  assert.equal(casa.tarjetas[0].saldo, 6)
  await llega(v, /No hay cuentas pagadas sin sumar/)
  avisos[0].accion.alHacer()
  await cuando(() => casa.tarjetas[0].saldo === 5)
  nadaGuardado()
})

test('se perdió la respuesta al sumar: se pregunta, y no se suma dos veces', async () => {
  const v = await conBuscada()
  toca(v, /Lola Prueba/)
  await llega(v, /Sumar visita/)
  a.red['sumar-a-tarjeta'] = 'pierde'
  toca(v, /Sumar visita/)
  await cuando(() => casa.tarjetas[0].saldo === 6)
  await cuando(() => /Sí se hizo|Ya|No hay cuentas/.test(dice(v)) || avisos.length)
  a.red = {}
  assert.equal(casa.tarjetas[0].saldo, 6)
  nadaGuardado()
})

test('quien está en Clientes sin tarjeta se queda con la suya al tocarlo; quien no está, con su nombre y su teléfono', async () => {
  const v = await conBuscada(MESERO, 'beto')
  assert.match(dice(v), /hazle su tarjeta/)
  toca(v, /Beto Prueba/)
  await llega(v, /Sumar visita/)
  assert.deepEqual(mandado('hacer-tarjeta'), [{ cliente: 'c2' }])
  busca(v, (e) => e.props['aria-label'] === 'Soltar esta tarjeta').props.onClick()
  toca(v, /Todavía no tiene/)
  const campo = (nombre) => busca(v, (e) => e.type === 'input' && e.props.name === nombre)
  campo('nombre').props.onChange({ target: { value: 'Nora Prueba' } })
  campo('telefono').props.onChange({ target: { value: '55 5000 1122' } })
  toca(v, /Hacer su tarjeta/)
  await llega(v, /Ese teléfono ya está en tu lista/)
  await llega(v, /Lola Prueba ?termina en 1122/)
  assert.ok(!momentos.includes('agregar'), 'no se hizo otra')
  toca(v, /Todavía no tiene/)
  campo('nombre').props.onChange({ target: { value: 'Nora Prueba' } })
  campo('telefono').props.onChange({ target: { value: '55 5000 7788' } })
  casa.muchos = true
  toca(v, /Hacer su tarjeta/)
  // El servidor dice qué hacer: «Espera 1440 min» no le sirve a nadie.
  await llega(v, /Van muchos teléfonos hoy\. Búscalo por su nombre\./)
  casa.muchos = false
  toca(v, /Hacer su tarjeta/)
  await cuando(() => /Sumar visita/.test(dice(v)) && casa.tarjetas.length === 3)
  assert.equal(casa.tarjetas[2].telefono, '5550007788')
  nadaGuardado('Nora', '5550007788')
})

test('su código se lee una vez y no queda en el aparato; el que ya venció se dice', async () => {
  await entra(MESERO)
  const v = pon(m.Tarjetas, EN_TARJETAS)
  casa.codigos['MF1-DE-LOLA'] = 't1'
  const lector = () => busca(v, (e) => typeof e.props.alLeer === 'function').props.alLeer
  lector()('MF1-VIEJO')
  await llega(v, /código/)
  assert.equal(boton(v, /Sumar visita/), undefined)
  lector()('MF1-DE-LOLA')
  await llega(v, /Sumar visita/)
  toca(v, /Sumar visita/)
  await cuando(() => avisos.length)
  assert.deepEqual(mandado('sumar-a-tarjeta'), [{ tarjeta: 't1', cuentaId: 'cta-9', lectura: 'lec-1' }])
  nadaGuardado('MF1')
})

test('un mesero entrega el premio con el PIN de gerencia: si se arrepiente no pasa nada, y el PIN lo compara el servidor', async () => {
  const v = await conBuscada()
  toca(v, /Lola Prueba/)
  await llega(v, /¿Le entregas/)
  const pide = async () => {
    toca(v, /^Sopa de fideo$/)
    const antes = mandado('canjear-premio').length
    toca(v, /Sí, entregado/)
    await cuando(() => mandado('canjear-premio').length > antes)
  }
  await pide()
  await cuando(() => !boton(v, /Sí, entregado/).props.cargando)
  assert.equal(casa.tarjetas[0].ganados.length, 1)
  assert.equal(avisos.length, 0)
  const dichos = []
  globalThis.firma = async ({ intenta }) => {
    for (const pin of [MESERO, GERENTE]) {
      const r = await intenta(pin)
      if (r.ok) return { corto: r.autorizo }
      dichos.push(r.porque)
    }
    return null
  }
  await pide()
  await cuando(() => avisos.length)
  assert.deepEqual(dichos, ['Ese PIN no es de gerencia.'])
  assert.equal(casa.tarjetas[0].ganados.length, 0)
  assert.equal(casa.movimientos.length, 1)
  assert.match(avisos[0].titulo, /Sopa de fideo para Lola Prueba/)
  nadaGuardado(...Object.keys(PINES).map((x) => `"${x}"`))
})

test('su enlace se pide al tocar y sólo se enseña', async () => {
  const v = await conBuscada()
  toca(v, /Lola Prueba/)
  await llega(v, /Darle su tarjeta/)
  assert.equal(mandado('enlace-de-tarjeta').length, 0)
  toca(v, /Darle su tarjeta/)
  await cuando(() => busca(v, (e) => e.props.enlace))
  assert.match(busca(v, (e) => e.props.enlace).props.enlace, /\/t#llave-de-t1$/)
  nadaGuardado()
})

/** Gerencia teclea su PIN en la hoja. */
const firmaGerencia = (asuntos = []) => {
  globalThis.firma = async ({ intenta, ...asunto }) => {
    asuntos.push(asunto)
    const r = await intenta(GERENTE)
    return r.ok ? { corto: r.autorizo } : null
  }
  return asuntos
}

/** Con el enlace de Lola a la vista. `copia`: el que se está enseñando. */
const conSuEnlace = async (pin) => {
  let copiado
  const suyo = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  Object.defineProperty(globalThis, 'navigator', { configurable: true, get: () => Object.assign(suyo.get(), { clipboard: { writeText: async (x) => void (copiado = x) } }) })
  vivas.push({ salir: () => Object.defineProperty(globalThis, 'navigator', suyo) })
  const v = await conBuscada(pin, '1122', ['SuCodigo'])
  toca(v, /Lola Prueba/)
  await llega(v, /Darle su tarjeta/)
  toca(v, /Darle su tarjeta/)
  await llega(v, /Copiar enlace/)
  const copia = async () => {
    copiado = undefined
    toca(v, /Copiar enlace/)
    await cuando(() => copiado)
    return copiado
  }
  return { v, copia }
}

test('cambiar su enlace: antes se dice qué pasa, lo autoriza gerencia y sale el nuevo; lo que lleva no cambia', async () => {
  const { v, copia } = await conSuEnlace(MESERO)
  assert.match(await copia(), /\/t#llave-de-t1$/)
  toca(v, /^Cambiar su enlace$/)
  assert.match(dice(v), /El de antes deja de abrir en ese momento/)
  assert.equal(mandado('cambiar-enlace-de-tarjeta').length, 0, 'todavía no se cambió')
  toca(v, /Todavía no$/)
  await llega(v, /Copiar enlace/)
  // Se arrepiente en la hoja del PIN: sigue el mismo.
  toca(v, /^Cambiar su enlace$/)
  await toca(v, /Sí, cambiarlo/)
  assert.equal(casa.tarjetas[0].cambios, undefined)
  const asuntos = firmaGerencia()
  await toca(v, /Sí, cambiarlo/)
  await llega(v, /Copiar enlace/)
  assert.match(await copia(), /\/t#llave-de-t1x$/)
  assert.deepEqual([asuntos[0].que, asuntos[0].detalle], ['Cambiar su enlace', 'Lola Prueba'])
  assert.equal(casa.tarjetas[0].cambios, 1)
  assert.equal(casa.tarjetas[0].saldo, 5)
  assert.ok(avisos.some((x) => /enlace nuevo/.test(x.titulo)))
  nadaGuardado()
})

test('si cambió pero el nuevo no llegó, no se queda a la vista el que ya no abre', async () => {
  const { v } = await conSuEnlace(GERENTE)
  toca(v, /^Cambiar su enlace$/)
  a.red = { 'enlace-de-tarjeta': 'noLlega' }
  await toca(v, /Sí, cambiarlo/)
  await cuando(() => avisos.length)
  a.red = {}
  assert.equal(casa.tarjetas[0].cambios, 1, 'a gerencia no se le pide su PIN')
  assert.equal(boton(v, /Copiar enlace|Cambiar su enlace|Sí, cambiarlo/), undefined)
  assert.match(avisos.at(-1).titulo, /ya cambió/)
})

test('si se pierde la respuesta al cambiarlo, no se dice que no cambió ni se deja a la vista', async () => {
  const { v } = await conSuEnlace(GERENTE)
  toca(v, /^Cambiar su enlace$/)
  a.red = { 'cambiar-enlace-de-tarjeta': 'pierde', intento: 'noLlega' }
  await toca(v, /Sí, cambiarlo/)
  await cuando(() => avisos.length)
  a.red = {}
  assert.equal(casa.tarjetas[0].cambios, 1)
  assert.match(avisos.at(-1).titulo, /No sabemos si su enlace cambió/)
  assert.equal(boton(v, /Copiar enlace|Cambiar su enlace|Sí, cambiarlo/), undefined)
})

test('lo mismo si se pierde con el PIN ya puesto y cierran la hoja: no es que se hayan arrepentido', async () => {
  const { v } = await conSuEnlace(MESERO)
  toca(v, /^Cambiar su enlace$/)
  globalThis.firma = async ({ intenta }) => {
    a.red = { 'cambiar-enlace-de-tarjeta': 'pierde', intento: 'noLlega' }
    const r = await intenta(GERENTE)
    a.red = {}
    assert.equal(r.ok, false)
    return null
  }
  await toca(v, /Sí, cambiarlo/)
  await cuando(() => avisos.length)
  assert.equal(casa.tarjetas[0].cambios, 1)
  assert.match(avisos.at(-1).titulo, /No sabemos si su enlace cambió/)
  assert.equal(boton(v, /Copiar enlace|Cambiar su enlace|Sí, cambiarlo/), undefined)
})

test('devolvieron la cuenta de su premio: gerencia se lo regresa desde la tarjeta, y el botón se va', async () => {
  casa.tarjetas[0].porRegresar = [{ movimiento: 'canje-1', nombre: 'Postre de la casa' }]
  const v = await conBuscada()
  toca(v, /Lola Prueba/)
  await llega(v, /Regresarle el postre de la casa/)
  const asuntos = firmaGerencia()
  toca(v, /Regresarle el postre de la casa/)
  await cuando(() => avisos.length)
  assert.match(asuntos[0].que, /Regresarle el postre de la casa/)
  assert.deepEqual(mandado('deshacer-de-tarjeta').map((x) => x.movimiento), ['canje-1', 'canje-1'], 'primero sin PIN, y luego con él')
  await cuando(() => !boton(v, /Regresarle/))
  assert.ok(boton(v, /^Postre de la casa$/), 'ya lo puede usar otra vez')
  assert.match(avisos[0].titulo, /volvió a su tarjeta/)
  assert.equal(avisos[0].accion, undefined)
  nadaGuardado()
})

test('lo recién cobrado se puede cancelar aunque haya quedado en $0; con sólo su anticipo, lo resuelve gerencia', () => {
  const pago = (metodo, montoCentavos, mas) => ({ id: metodo, metodo, montoCentavos, propinaCentavos: 0, devuelto: false, ...mas })
  const de = (...pagos) => m.porCancelar({ id: 'cta', pagos, renglones: [] })
  assert.deepEqual(de(), { id: 'cta', centavos: 0, pagos: [], renglones: [] }, 'todo fue premio o cortesía')
  assert.equal(de(pago('efectivo', 8_500), pago('anticipo', 5_000)).centavos, 8_500)
  assert.equal(de(pago('efectivo', 8_500), pago('anticipo', 5_000)).pagos.length, 1)
  assert.equal(de(pago('anticipo', 5_000)), undefined)
  assert.equal(de(pago('efectivo', 8_500, { devuelto: true })).centavos, 0)
})

test('antes de cobrar: su premio se usa con lo que ya pidió, y ese platillo ya no se cobra', async () => {
  const cuenta = srv.mesas[0].cuentaId
  enCuenta('guardar-renglones', { cuentaId: cuenta, agregar: [{ productoId: 'p-sopa', cantidad: 1, opciones: [], nota: '', vaDespues: false, medidaId: null, peso: null, paraLlevar: false }] })
  enCuenta('enviar-cocina', { cuentaId: cuenta })
  await entra(DUENA)
  const [r] = srv.vivos(cuenta)
  let usado = 0
  casa.tarjetas[0].de = 'c1'
  const v = pon(m.enLaCuenta({ mesa: 1, cliente: 'c1', platillos: [{ id: r.id, nombre: 'Sopa de fideo', piezas: 1, precio: 85 }], alUsarlo: () => usado++ }), ['EnLaCuenta'])
  await llega(v, /Esta cuenta suma sola al cobrarse/)
  toca(v, /^Sopa de fideo$/)
  assert.match(dice(v), /¿Cuál se lleva/)
  assert.equal(busca(v, (e) => e.props.role === 'radio').props['aria-checked'], true, 'se llama igual: es ése')
  toca(v, /Usar su premio/)
  await cuando(() => usado === 1)
  const [mando] = mandado('premio-en-la-cuenta')
  assert.deepEqual([mando.cuentaId, mando.lineaId, mando.tarjeta, mando.premio], [cuenta, r.id, 't1', 'g1'])
  assert.ok(srv.vivos(cuenta)[0].cortesia)
  assert.match(avisos.at(-1).detalle, /ya no se cobra/)
  assert.equal(avisos.at(-1).accion, undefined, 'se quita en la cuenta, no desde aquí')
  await cuando(() => m.lineasDe(m.sesion(), 1)[0].cortesia)
  nadaGuardado()
})

test('antes de cobrar, si pide el PIN, la hoja dice cuál platillo ya no se va a cobrar', async () => {
  const cuenta = srv.mesas[0].cuentaId
  enCuenta('guardar-renglones', { cuentaId: cuenta, agregar: [{ productoId: 'p-sopa', cantidad: 1, opciones: [], nota: '', vaDespues: false, medidaId: null, peso: null, paraLlevar: false }] })
  enCuenta('enviar-cocina', { cuentaId: cuenta })
  await entra(MESERO)
  const [r] = srv.vivos(cuenta)
  Object.assign(casa.tarjetas[0], { de: 'c1', ganados: [{ id: 'g1', premio: { id: 'cafe', nombre: 'Café de olla', en: 4 } }] })
  let usado = 0
  const v = pon(m.enLaCuenta({ mesa: 1, cliente: 'c1', platillos: [{ id: r.id, nombre: 'Sopa de fideo', piezas: 1, precio: 85 }], alUsarlo: () => usado++ }), ['EnLaCuenta'])
  await llega(v, /Esta cuenta suma sola al cobrarse/)
  toca(v, /^Café de olla$/)
  assert.equal(busca(v, (e) => e.props.role === 'radio').props['aria-checked'], false, 'no se llama igual: se escoge')
  busca(v, (e) => e.props.role === 'radio').props.onClick()
  const asuntos = firmaGerencia()
  toca(v, /Usar su premio/)
  await cuando(() => usado === 1)
  assert.deepEqual([asuntos[0].que, asuntos[0].detalle], ['Usar Café de olla', 'Sopa de fideo · Lola Prueba'])
  nadaGuardado()
})

test('al terminar de cobrar: la tarjeta de su cliente ya viene puesta y sumada, y se avisa cuánto lleva', async () => {
  await entra(MESERO)
  const suma = { movimiento: 'x', tarjeta: 't1', cuanto: 1, saldo: 6, gano: [], avance: { como: 'visitas' } }
  casa.porSumar = []
  const v = pon(m.alCobrar({ folio: 'cta-9', suma }), ['DelMotor', 'Suya', ...EN_TARJETAS])
  await llega(v, /Esta cuenta ya sumó 1 visita/)
  assert.equal(boton(v, /^Sumar visita$/), undefined)
  assert.equal(mandado('buscar-tarjeta').length, 0, 'ya se sabe de quién es')
  m.avisarDeSuTarjeta({ tarjeta: suma }, 'Lola')
  m.avisarDeSuTarjeta({ tarjeta: { ...suma, gano: [{ id: 'cafe', nombre: 'Café de olla', en: 4 }] } }, 'Lola')
  m.avisarDeSuTarjeta({ tarjeta: { tarjeta: 't1', no: 'no-llega' } }, 'Lola')
  m.avisarDeSuTarjeta({ tarjeta: { tarjeta: 't1', no: 'no-se-pudo' } }, 'Lola')
  m.avisarDeSuTarjeta({}, 'Lola')
  assert.deepEqual(avisos.map((x) => x.titulo), ['Lola: 1 visita más en su tarjeta', 'Lola ganó Café de olla', 'La cuenta no se sumó en su tarjeta'])
})

test('sin cliente en la cuenta, se busca de quién es y se le suma ésa', async () => {
  await entra(MESERO)
  const v = pon(m.alCobrar({ folio: 'cta-9' }), ['DelMotor', 'Suya', ...EN_TARJETAS])
  await escribe(v, '1122')
  toca(v, /Lola Prueba/)
  await llega(v, /Sumar visita/)
  toca(v, /Sumar visita/)
  await llega(v, /Esta cuenta ya sumó/)
  assert.equal(casa.tarjetas[0].saldo, 6)
})

test('quien abre Tarjetas antes de que el servidor conteste, espera ahí; no se le manda a otra pantalla', async () => {
  await entra(MESERO)
  assert.equal(m.cabeEn('mesero', 'tarjetas'), true)
  assert.match(guardado(), /frecuentes-del-motor/, 'encendida se recuerda, para que al recargar no parpadee')
  m.ponerFrecuentesDelMotor(null)
  assert.equal(m.puede('mesero', 'tarjetas'), false, 'en el menú no sale hasta saberse')
  assert.equal(m.cabeEn('mesero', 'tarjetas'), true)
  assert.equal(m.cabeEn('cocina', 'tarjetas'), false)
  const v = pon(m.Tarjetas, EN_TARJETAS)
  assert.match(texto(v.arbol()), /Buscando la tarjeta de tu negocio/)
  assert.doesNotMatch(texto(v.arbol()), /apagada/)
  casa.programa.encendido = false
  await m.traerFrecuentes()
  assert.equal(m.cabeEn('mesero', 'tarjetas'), false)
  assert.match(m.porQueSale('mesero', 'tarjetas').titulo, /está apagada/)
  assert.doesNotMatch(guardado(), /frecuentes-del-motor/, 'apagada no: pudo encenderse en otro aparato')
})

test('al salir, lo de la persona de antes no se queda', async () => {
  const v = await conBuscada()
  toca(v, /Lola Prueba/)
  await llega(v, /Sumar visita/)
  await m.puerta.cerrarSesion()
  m.salir()
  await cuando(() => boton(v, /Sumar visita/) === undefined)
  assert.equal(m.hayFrecuentes().si, false)
  nadaGuardado()
})
