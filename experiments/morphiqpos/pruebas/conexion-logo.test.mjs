// El logo del negocio, en todos los aparatos (MOTOR=1): se ve al momento en el que lo pone, se sube por su lado y los demás lo bajan una
// vez y se lo quedan, para el ticket y la entrada sin red. Si el servidor no guarda imágenes, todo sigue como antes. Corre con `npm test`.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { foto, queDibuja, servidorConImagenes, trae } from './conexion-imagenes-motor.mjs'
import { aparato, cuando, enElCamino, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'

const PINES = { '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' }, '0905': { id: 'g', quien: 'Gabi Prueba', rol: 'gerente' } }
const [DUENA, GERENTE] = Object.keys(PINES)
let pantalla, srv, s, a, m, pedidas

before(async () => {
  pantalla = await pantallaConMotor(`
    export * as vivo from '~/site/negocio-vivo'
    export { traerNegocio } from '~/site/datos/negocio-del-motor'
    export { ajustesPapel } from '~/site/papel-negocio'
    export { cambiarUno } from '~/site/logo-negocio'
    export { ponerContesta } from '~/site/idavuelta'
    import { LogoDelNegocio } from '~/routes/piezas/logo-del-negocio'
    import { negocio } from '~/site/negocio-vivo'
    import { createElement } from 'react'
    import { renderToStaticMarkup } from 'react-dom/server'
    import { Avisos } from '~/ui/aviso'
    export const pintaAvisos = () => renderToStaticMarkup(createElement(Avisos))
    const nada = () => {}
    export const pintaLogo = (soloVe = false, va = false) =>
      renderToStaticMarkup(createElement(LogoDelNegocio, { n: negocio(), letrero: '#111111', soloVe, va, guardado: null, fallo: null, alFallar: nada, alPoner: nada, alQuitar: nada, alDecirNombre: nada, alDejarNombre: nada }))`)
})
after(() => pantalla.cerrar())

async function prepara(opciones, dibuja) {
  srv = servidorDeMentira({ ...PINES })
  s = servidorConImagenes(srv, opciones)
  a = aparato('Mostrador', srv)
  m = await entra(a)
  ;({ pedidas } = queDibuja(s.almacen, dibuja))
}
beforeEach(() => prepara())

async function entra(en, pin = DUENA) {
  const con = await pantalla.abrir(en)
  con.entrar((await con.puerta.probarPin(pin)).persona)
  con.asentar()
  await con.traerNegocio()
  await pantalla.quieta()
  return con
}
/** En otro aparato. `mira`: se vuelve a preguntar ahí por lo del negocio. */
async function enOtro() {
  const b = aparato('Tableta', srv)
  const mb = await entra(b, GERENTE)
  pantalla.usar(a)
  const mira = async () => {
    pantalla.usar(b)
    await mb.traerNegocio()
    await pantalla.quieta()
    pantalla.usar(a)
  }
  return { mb, b, mira }
}

/** Uno ya preparado, como lo deja site/logo-negocio.ts. */
const logoDe = (que, lado = 640) => {
  const url = (cual) => `data:image/png;base64,${btoa(JSON.stringify({ que: `${que} ${cual}`, ancho: lado, alto: lado / 2 }))}`
  return { claro: url('claro'), oscuro: url('oscuro'), tinta: url('tinta'), forma: 2, formaTinta: 1.9, seLee: true }
}
/** Lo pone como «El negocio», y junta lo que le van contestando. */
function pon(cambio, con = m) {
  const dijo = []
  con.vivo.cambiarNegocio(cambio, (bien) => dijo.push(bien))
  return dijo
}
const seVe = async (con = m, cual = 'claro') => {
  const { logo } = con.vivo.negocio()
  return logo && (await trae(logo[cual])).que
}
const subidas = (de = a) => de.mandadas('subir-imagen')
const guardados = (de = a) => de.mandadas('guardar-negocio').map((x) => x.cuerpo)
const texto = (html) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
function vuelveLaRed() {
  m.ponerContesta(false)
  m.ponerContesta(true)
}

test('sin dónde guardarlo se queda en el aparato, y se dice', async () => {
  await prepara({ imagenes: false })
  const dijo = pon({ logo: logoDe('fonda') })
  await pantalla.quieta()
  assert.deepEqual([dijo, subidas().length, guardados()], [[true], 0, []])
  assert.match(texto(m.pintaLogo()), /El logo se queda en este aparato/)
  assert.equal(m.vivo.esDelNegocio('logo'), false)
  m = await pantalla.abrir(a)
  assert.equal(await seVe(), 'fonda claro')
})

test('se ve al momento, se suben sus tres y queda en el negocio', async () => {
  const va = (a.red['subir-imagen'] = enElCamino())
  const dijo = pon({ logo: logoDe('fonda'), logoConNombre: true })
  assert.equal(await seVe(), 'fonda claro')
  await va.salio
  assert.deepEqual([guardados(), dijo], [[], []])
  va.suelta()
  await pantalla.quieta()
  const { logo } = s.t.negocio
  assert.match(logo.direccion, /\/[0-9a-f]{32}\/claro\.webp$/)
  assert.deepEqual(guardados(), [{ logo }])
  assert.deepEqual([logo.forma, logo.formaTinta, logo.seLee, logo.conNombre], [2, 1.9, true, true])
  assert.deepEqual([...s.almacen.values()].map((x) => [x.que, x.ancho]), [['fonda claro', 512], ['fonda oscuro', 512], ['fonda tinta', 512]])
  assert.deepEqual(dijo, [true])
  assert.equal(m.vivo.esDelNegocio('logo'), true)
  assert.doesNotMatch(texto(m.pintaLogo()), /este aparato/)
  // El que se puso aquí no se vuelve a bajar.
  await m.traerNegocio()
  assert.deepEqual(pedidas, [])
})

test('otro aparato lo baja una vez y lo tiene aunque no haya red', async () => {
  pon({ logo: logoDe('fonda') })
  await pantalla.quieta()
  let { mb, b, mira } = await enOtro()
  assert.deepEqual([await seVe(mb), await seVe(mb, 'oscuro'), await seVe(mb, 'tinta')], ['fonda claro', 'fonda oscuro', 'fonda tinta'])
  assert.match(mb.vivo.negocio().logo.tinta, /^data:image\/png/)
  assert.equal(pedidas.length, 3)
  await mira()
  b.hayRed = false
  mb = await pantalla.abrir(b)
  assert.equal(await seVe(mb), 'fonda claro')
  assert.equal(pedidas.length, 3)
})

test('quitarlo lo quita de todos, y deshacer lo regresa sin volver a subirlo', async () => {
  pon({ logo: logoDe('fonda') })
  await pantalla.quieta()
  const suyo = s.t.negocio.logo
  const { mb, mira } = await enOtro()
  const antes = m.vivo.comoEsta()
  pon({ logo: null, logoConNombre: false })
  await pantalla.quieta()
  assert.equal(s.t.negocio.logo, null)
  await mira()
  assert.equal(mb.vivo.negocio().logo, null)
  m.vivo.deshacerNegocio(antes, ['logo', 'logoConNombre'])
  await pantalla.quieta()
  assert.deepEqual(s.t.negocio.logo, suyo)
  assert.equal(subidas().length, 1)
})

test('deshacer mientras sube: no se guarda nada', async () => {
  const va = (a.red['subir-imagen'] = enElCamino())
  const antes = m.vivo.comoEsta()
  const dijo = pon({ logo: logoDe('fonda') })
  await va.salio
  m.vivo.deshacerNegocio(antes, ['logo', 'logoConNombre'])
  await pantalla.quieta()
  va.suelta()
  await pantalla.quieta()
  assert.deepEqual([guardados(), m.vivo.negocio().logo, dijo], [[], null, []])
})

test('si pone otro mientras sube el primero, queda el segundo', async () => {
  const va = (a.red['subir-imagen'] = enElCamino())
  pon({ logo: logoDe('fonda') })
  await va.salio
  a.red = {}
  pon({ logo: logoDe('cantina') })
  await pantalla.quieta()
  va.suelta()
  await pantalla.quieta()
  assert.equal(guardados().length, 1)
  assert.equal(s.almacen.get(s.t.negocio.logo.direccion).que, 'cantina claro')
  assert.equal(await seVe(), 'cantina claro')
})

test('el nombre no espera al logo, y cada uno dice lo suyo', async () => {
  const va = (a.red['subir-imagen'] = enElCamino())
  const delLogo = pon({ logo: logoDe('fonda') })
  await va.salio
  const delNombre = pon({ nombre: 'Fonda Nueva' })
  await pantalla.quieta()
  assert.deepEqual([guardados(), delLogo, delNombre], [[{ nombre: 'Fonda Nueva' }], [], [true]])
  va.suelta()
  await pantalla.quieta()
  assert.deepEqual([guardados().length, delLogo], [2, [true]])
  assert.equal(s.t.negocio.nombre, 'Fonda Nueva')
})

test('si el servidor no quiere el nombre, el logo que iba sigue su camino', async () => {
  const va = (a.red['subir-imagen'] = enElCamino())
  pon({ logo: logoDe('fonda') })
  await va.salio
  const { hace } = srv.temas['guardar-negocio']
  srv.temas['guardar-negocio'].hace = () => {
    srv.temas['guardar-negocio'].hace = hace
    throw Object.assign(new Error('Ese nombre no.'), { codigo: 'REGLA_DE_NEGOCIO' })
  }
  pon({ nombre: 'Otro' })
  await pantalla.quieta()
  assert.equal(await seVe(), 'fonda claro')
  va.suelta()
  await pantalla.quieta()
  assert.equal(s.almacen.get(s.t.negocio.logo.direccion).que, 'fonda claro')
})

test('sólo cambiar si ya trae el nombre no vuelve a subir nada, y llega al otro sin bajarlo otra vez', async () => {
  pon({ logo: logoDe('fonda') })
  await pantalla.quieta()
  const { mb, mira } = await enOtro()
  const llevaba = pedidas.length
  pon({ logoConNombre: true })
  await pantalla.quieta()
  assert.deepEqual([subidas().length, s.t.negocio.logo.conNombre], [1, true])
  await mira()
  assert.deepEqual([mb.vivo.negocio().logoConNombre, pedidas.length], [true, llevaba])
})

test('sin internet se dice, reintentar vale, y sale solo cuando vuelve', async () => {
  a.hayRed = false
  const dijo = pon({ logo: logoDe('fonda') })
  await pantalla.quieta()
  assert.deepEqual([dijo, await seVe()], [[false], 'fonda claro'])
  // «Reintentar»: nada cambió, y se intenta ya.
  const otraVez = pon({})
  await cuando(() => otraVez.length)
  assert.deepEqual(otraVez, [false])
  a.hayRed = true
  vuelveLaRed()
  await cuando(() => guardados().length)
  await pantalla.quieta()
  assert.deepEqual([otraVez, dijo], [[false, true], [false]])
  assert.equal(new Set(subidas().map((x) => x.clave)).size, 1)
})

test('si el servidor no lo quiere se dice por qué, y se ve el que tiene el negocio', async () => {
  pon({ logo: logoDe('fonda') })
  await pantalla.quieta()
  const { set } = s.almacen
  s.almacen.set = () => {
    throw Object.assign(new Error('Ya no caben más imágenes.'), { codigo: 'REGLA_DE_NEGOCIO' })
  }
  const dijo = pon({ logo: logoDe('cantina') })
  await pantalla.quieta()
  s.almacen.set = set
  assert.deepEqual(dijo, [null])
  assert.match(texto(m.pintaAvisos()), /El logo no se guardó.*Ya no caben más/)
  assert.equal(await seVe(), 'fonda claro')
  assert.equal(guardados().length, 1)
})

test('el que sólo estaba en este aparato se queda, y se puede poner en todos', async () => {
  a.local.set('morphiqpos-negocio-logo', JSON.stringify(logoDe('fonda')))
  m = await entra(a)
  assert.equal(await seVe(), 'fonda claro')
  assert.equal(subidas().length, 0)
  assert.match(texto(m.pintaLogo()), /sólo está en este aparato.*Ponerlo en todos/)
  // Mientras sube no se vuelve a ofrecer, y a quien sólo lo ve tampoco.
  assert.doesNotMatch(texto(m.pintaLogo(false, true)), /Ponerlo en todos/)
  assert.doesNotMatch(texto(m.pintaLogo(true)), /Ponerlo en todos|Cambiar logo|Quitar|Ya trae el nombre/)
  const dijo = pon({ logo: { ...m.vivo.negocio().logo } })
  await pantalla.quieta()
  assert.deepEqual(dijo, [true])
  assert.equal(s.almacen.get(s.t.negocio.logo.direccion).que, 'fonda claro')
})

test('si no se puede bajar se queda el de antes, y luego llega solo', async () => {
  pon({ logo: logoDe('fonda') })
  await pantalla.quieta()
  const { mb, mira } = await enOtro()
  pon({ logo: logoDe('cantina') })
  await pantalla.quieta()
  const nuevo = s.t.negocio.logo.direccion
  const suyo = s.almacen.get(nuevo)
  s.almacen.delete(nuevo)
  await mira()
  assert.equal(await seVe(mb), 'fonda claro')
  s.almacen.set(nuevo, suyo)
  await mira()
  assert.equal(await seVe(mb), 'cantina claro')
})

test('si aquí ponen otro mientras baja el que puso otra persona, queda el de aquí', async () => {
  pon({ logo: logoDe('fonda') })
  await pantalla.quieta()
  const b = aparato('Tableta', srv)
  const mb = await entra(b)
  pantalla.usar(a)
  pon({ logo: logoDe('cantina') })
  await pantalla.quieta()
  // El de la cantina tarda en bajar.
  const { get } = s.almacen
  let llega
  const baja = new Promise((ya) => (llega = ya))
  s.almacen.get = async (cual) => (await baja, get.call(s.almacen, cual))
  pantalla.usar(b)
  await mb.traerNegocio()
  await pantalla.quieta()
  pon({ logo: logoDe('barra') }, mb)
  llega()
  await pantalla.quieta()
  s.almacen.get = get
  assert.equal(await seVe(mb), 'barra claro')
  assert.equal(s.almacen.get(s.t.negocio.logo.direccion).que, 'barra claro')
})

test('si en otra pestaña ponen otro mientras sube, el que iba no lo pisa', async () => {
  const oyen = []
  const { addEventListener } = window
  window.addEventListener = (que, f) => void (que === 'storage' && oyen.push(f))
  m = await entra(a)
  window.addEventListener = addEventListener
  const va = (a.red['subir-imagen'] = enElCamino())
  pon({ logo: logoDe('fonda') })
  await va.salio
  a.local.set('morphiqpos-negocio-logo', JSON.stringify({ ...logoDe('cantina'), de: 'https://prueba.supabase.co/otra' }))
  oyen.forEach((f) => f({ key: 'morphiqpos-negocio-logo' }))
  va.suelta()
  await pantalla.quieta()
  assert.equal(await seVe(), 'cantina claro')
  assert.deepEqual(guardados(), [])
})

test('el que no se entiende en una tinta no va en los papeles del otro aparato', async () => {
  pon({ logo: { ...logoDe('fonda'), seLee: false } })
  await pantalla.quieta()
  const { mb, mira } = await enOtro()
  assert.ok(mb.ajustesPapel().fuera.ticket.includes('logo'))
  pon({ logo: logoDe('cantina') })
  await pantalla.quieta()
  await mira()
  assert.ok(!mb.ajustesPapel().fuera.ticket.includes('logo'))
})

test('si cambia quien está en el aparato, no sale con la sesión de otro', async () => {
  a.hayRed = false
  pon({ logo: logoDe('fonda') })
  await pantalla.quieta()
  a.hayRed = true
  m.cerrar()
  m.entrar((await m.puerta.probarPin(GERENTE)).persona)
  m.asentar()
  vuelveLaRed()
  await pantalla.quieta()
  assert.deepEqual([subidas().length, guardados()], [0, []])
})

test('cambiar sólo uno de los tres ya es otro logo', async () => {
  const otro = await m.cambiarUno({ ...logoDe('fonda'), de: 'https://prueba.supabase.co/x' }, 'claro', Object.assign(foto('suyo', { ancho: 300, alto: 150, tipo: 'image/png' }), { name: 'x.png' }))
  assert.equal(otro.de, undefined)
  assert.equal((await trae(otro.oscuro)).que, 'fonda oscuro')
})
