// La foto de un platillo, en todos los aparatos (MOTOR=1): se ve al momento en el que la pone, se sube por su lado y los demás la
// piden directo al almacén. Si el servidor no guarda imágenes, todo sigue como antes. Corre con `npm test`.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { foto, queDibuja, SE_VEN, servidorConImagenes, trae } from './conexion-imagenes-motor.mjs'
import { aparato, cuando, enElCamino, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'

const PINES = { '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' }, '0905': { id: 'g', quien: 'Gabi Prueba', rol: 'gerente' } }
const [DUENA, GERENTE] = Object.keys(PINES)
let pantalla, srv, s, a, m

before(async () => {
  pantalla = await pantallaConMotor(`
    export * as laCarta from '~/site/carta'
    export { cartaViva } from '~/data/menu'
    export * as fotos from '~/site/fotos-carta'
    export { hayImagenes } from '~/site/datos/hay-imagenes'
    export { traerCarta } from '~/site/datos/carta-viva'
    export { traerNegocio } from '~/site/datos/negocio-del-motor'
    export * as vivo from '~/site/negocio-vivo'
    export { alContestar } from '~/site/se-guarda'
    export { ponerContesta } from '~/site/idavuelta'
    import { createElement } from 'react'
    import { renderToStaticMarkup } from 'react-dom/server'
    import { Avisos } from '~/ui/aviso'
    export const pintaAvisos = () => renderToStaticMarkup(createElement(Avisos))
    export * as espejo from '~/site/datos/espejo'`)
})
after(() => pantalla.cerrar())

async function prepara(opciones, dibuja) {
  srv = servidorDeMentira({ ...PINES })
  s = servidorConImagenes(srv, opciones)
  a = aparato('Mostrador', srv)
  m = await entra(a)
  return queDibuja(s.almacen, dibuja)
}
beforeEach(() => prepara())

const dijo = []
async function entra(en, pin = DUENA) {
  const con = await pantalla.abrir(en)
  con.entrar((await con.puerta.probarPin(pin)).persona)
  con.asentar()
  await con.traerNegocio()
  con.laCarta.mirarCarta(null)
  await pantalla.quieta()
  dijo.length = 0
  con.alContestar('foto p-pastor', (c) => (dijo.push(c.como), true))
  return con
}
/** El servidor dejó de contestar y ya contesta: lo que esperaba sale sin aguardar su turno. */
function vuelveLaRed() {
  m.ponerContesta(false)
  m.ponerContesta(true)
}
const LAS_CUATRO = ['chica', 'dia', 'grande', 'noche']
const guardados = (de = a) => de.mandadas('guardar-platillo').map((x) => x.cuerpo.cambio)
const subidas = (de = a) => de.mandadas('subir-imagen')
const seVe = async (con = m, id = 'p-pastor') => {
  const f = con.fotos.fotoDe(id)
  return f && (await trae(f.chica)).que
}
const direccionDe = (id = 'p-pastor') => s.c.de(id).foto

test('sin dónde guardarlas se queda en el aparato, y las que ya traía la carta no se enseñan', async () => {
  await prepara({ imagenes: false })
  s.c.de('p-hongos').foto = `${SE_VEN}/${'a'.repeat(32)}/grande.webp`
  await m.traerCarta()
  assert.equal(m.hayImagenes(), false)
  assert.equal(m.fotos.fotoDe('p-hongos'), undefined)
  const quita = await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  assert.equal(await seVe(), 'tacos')
  await pantalla.quieta()
  assert.deepEqual([subidas().length, guardados()], [0, []])
  quita()
  assert.equal(m.fotos.fotoDe('p-pastor'), undefined)
})

test('se ve al momento, se sube en cuatro tamaños y queda en el platillo', async () => {
  const va = (a.red['subir-imagen'] = enElCamino())
  await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  await va.salio
  assert.equal(await seVe(), 'tacos')
  assert.deepEqual(guardados(), [])
  va.suelta()
  await pantalla.quieta()
  assert.deepEqual(guardados(), [{ foto: direccionDe() }])
  assert.match(direccionDe(), /\/[0-9a-f]{32}\/grande\.webp$/)
  assert.deepEqual([...s.almacen.keys()].map((x) => /(\w+)\.webp$/.exec(x)[1]).sort(), LAS_CUATRO)
  assert.deepEqual(dijo, ['si'])
  // Sigue siendo la de aquí: no se vuelve a pedir lo que se acaba de subir.
  assert.match(m.fotos.fotoDe('p-pastor').chica, /^blob:/)
})

test('en el otro aparato llega con la carta, y cada tamaño se pide directo al almacén', async () => {
  await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  await pantalla.quieta()
  const b = aparato('Tableta', srv)
  const mb = await entra(b, GERENTE)
  const carpeta = direccionDe().replace('grande.webp', '')
  assert.deepEqual(mb.fotos.fotoDe('p-pastor'), { chica: `${carpeta}chica.webp`, grande: `${carpeta}grande.webp`, dia: `${carpeta}dia.webp`, noche: `${carpeta}noche.webp` })
  assert.equal(mb.fotos.fotoDe('p-hongos'), undefined)
})

test('mientras sube, lo demás de la carta no la espera', async () => {
  const va = (a.red['subir-imagen'] = enElCamino())
  await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  await va.salio
  m.laCarta.editar('p-pastor', { nombre: 'Taco de trompo' })
  await pantalla.quieta()
  assert.deepEqual(guardados(), [{ nombre: 'Taco de trompo' }])
  va.suelta()
  await pantalla.quieta()
  assert.deepEqual(guardados(), [{ nombre: 'Taco de trompo' }, { foto: direccionDe() }])
  assert.equal(s.c.de('p-pastor').nombre, 'Taco de trompo')
})

test('mientras sube, lo que trajo el pulso sigue valiendo: todavía no cambia nada de lo que se ve', async () => {
  const va = (a.red['subir-imagen'] = enElCamino())
  await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  await va.salio
  const { recordar, porPreguntar, llegoElPulso, delEspejo } = m.espejo
  porPreguntar('d')
  recordar('mesas', {})
  await new Promise((ya) => setTimeout(ya, 5))
  const pide = porPreguntar('d')
  llegoElPulso(pide, pide.map(() => ({ version: 'v', datos: {} })), { de: 'd', salio: performance.now(), hora: 0, ahora: '' })
  assert.ok(delEspejo('mesas', {}))
  va.suelta()
  await pantalla.quieta()
  assert.equal(delEspejo('mesas', {}), undefined)
})

test('deshacer la quita de todos, y con otra antes regresa esa, sin volver a subirla', async () => {
  const quita = await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  await pantalla.quieta()
  const primera = direccionDe()
  const regresa = await m.fotos.ponerFoto('p-pastor', foto('otros tacos'))
  await pantalla.quieta()
  assert.notEqual(direccionDe(), primera)
  assert.equal(regresa(), 'va')
  assert.equal(await seVe(), 'tacos')
  await pantalla.quieta()
  assert.equal(direccionDe(), primera)
  quita()
  assert.equal(m.fotos.fotoDe('p-pastor'), undefined)
  await pantalla.quieta()
  assert.equal(direccionDe(), null)
  assert.equal(subidas().length, 2)
  assert.deepEqual(dijo, ['si', 'si', 'si', 'si'])
})

test('deshacer mientras sube: no se guarda nada', async () => {
  const va = (a.red['subir-imagen'] = enElCamino())
  const quita = await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  await va.salio
  assert.equal(quita(), true)
  assert.equal(m.fotos.fotoDe('p-pastor'), undefined)
  va.suelta()
  await pantalla.quieta()
  assert.deepEqual([guardados(), dijo], [[], []])
})

test('si elige otra mientras sube la primera, queda la segunda', async () => {
  const va = (a.red['subir-imagen'] = enElCamino())
  await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  await va.salio
  a.red = {}
  await m.fotos.ponerFoto('p-pastor', foto('otros tacos'))
  va.suelta()
  await pantalla.quieta()
  assert.equal(guardados().length, 1)
  assert.equal(s.almacen.get(direccionDe()).que, 'otros tacos')
  assert.equal(await seVe(), 'otros tacos')
})

test('sin internet se ve aquí, se dice, y sale sola cuando vuelve', async () => {
  a.hayRed = false
  await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  await pantalla.quieta()
  assert.equal(await seVe(), 'tacos')
  assert.deepEqual([subidas().length, dijo], [0, ['espera']])
  a.hayRed = true
  vuelveLaRed()
  await cuando(() => guardados().length)
  await pantalla.quieta()
  assert.equal(s.almacen.get(direccionDe()).que, 'tacos')
  assert.deepEqual(dijo, ['espera', 'si'])
})

test('si se pierde la respuesta se repite con la misma clave: no quedan dos', async () => {
  a.red['subir-imagen'] = 'pierde'
  await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  await cuando(() => subidas().length)
  await pantalla.quieta()
  a.red = {}
  vuelveLaRed()
  await cuando(() => guardados().length)
  await pantalla.quieta()
  assert.equal(new Set(subidas().map((x) => x.clave)).size, 1)
  assert.equal(s.almacen.size, 4)
})

test('si el servidor falla varias veces, se deja de intentar, se dice y se ve la de antes', async () => {
  a.red['subir-imagen'] = 'cae'
  await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  for (let n = 1; n < 4; n++) {
    await cuando(() => subidas().length === n)
    await pantalla.quieta()
    vuelveLaRed()
  }
  await cuando(() => dijo.includes('no'))
  assert.equal(subidas().length, 4)
  assert.equal(m.fotos.fotoDe('p-pastor'), undefined)
  assert.deepEqual(guardados(), [])
})

test('si el servidor no la quiere, se ve la de antes y se dice una vez', async () => {
  s.almacen.set = () => {
    throw Object.assign(new Error('Ya no caben más.'), { codigo: 'REGLA_DE_NEGOCIO' })
  }
  await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  await pantalla.quieta()
  assert.equal(m.fotos.fotoDe('p-pastor'), undefined)
  assert.deepEqual([subidas().length, guardados(), dijo], [1, [], ['no']])
})

test('si alguien más le puso otra mientras tanto, no se pisa', async () => {
  const va = (a.red['subir-imagen'] = enElCamino())
  await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  await va.salio
  const suya = `${SE_VEN}/${'b'.repeat(32)}/grande.webp`
  Object.assign(s.c.de('p-pastor'), { foto: suya, version: 2 })
  va.suelta()
  await pantalla.quieta()
  assert.equal(direccionDe(), suya)
  assert.deepEqual([guardados(), dijo], [[], ['no']])
  assert.equal(m.fotos.fotoDe('p-pastor').grande, suya)
})

test('si cambia quien está en el aparato, no sale con la sesión de otro', async () => {
  a.hayRed = false
  await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  await pantalla.quieta()
  a.hayRed = true
  m.cerrar()
  m.entrar((await m.puerta.probarPin(GERENTE)).persona)
  m.asentar()
  // Quien entra ya no la ve, aunque la red no haya vuelto.
  await pantalla.quieta()
  assert.equal(m.fotos.fotoDe('p-pastor'), undefined)
  vuelveLaRed()
  await pantalla.quieta()
  assert.deepEqual([subidas().length, guardados()], [0, []])
  assert.equal(m.fotos.fotoDe('p-pastor'), undefined)
  // Cuando regrese quien la puso, se le dice.
  m.cerrar()
  m.entrar((await m.puerta.probarPin(DUENA)).persona)
  m.laCarta.mirarCarta(null)
  assert.match(m.pintaAvisos(), /Revisa: la foto de un platillo/)
})

test('si cambia la persona mientras se prepara la foto, no se pone', async () => {
  const { persona } = await m.puerta.probarPin(GERENTE)
  const pone = m.fotos.ponerFoto('p-pastor', foto('tacos'))
  m.cerrar()
  m.entrar(persona)
  m.asentar()
  await pone
  await pantalla.quieta()
  assert.deepEqual([subidas().length, guardados(), m.fotos.fotoDe('p-pastor')], [0, [], undefined])
})

test('quitarla también se guarda y se deshace', async () => {
  await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  await pantalla.quieta()
  const suya = direccionDe()
  const regresa = m.fotos.quitarFoto('p-pastor')
  assert.equal(m.fotos.fotoDe('p-pastor'), undefined)
  await pantalla.quieta()
  assert.equal(direccionDe(), null)
  regresa()
  await pantalla.quieta()
  assert.equal(direccionDe(), suya)
})

test('donde el navegador no hace WebP, las cuatro van en JPG', async () => {
  await prepara({}, { webp: false })
  await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  await pantalla.quieta()
  assert.match(direccionDe(), /grande\.jpg$/)
  assert.deepEqual([...new Set([...s.almacen.values()].map((x) => x.tipo))], ['image/jpeg'])
  const mb = await entra(aparato('Tableta', srv), GERENTE)
  assert.match(mb.fotos.fotoDe('p-pastor').noche, /noche\.jpg$/)
})

test('la que pesa de más se manda más ligera', async () => {
  // Con la calidad de siempre no cabe; con menos, sí.
  await prepara({}, { pesa: ({ calidad, ancho }) => (ancho > 100 ? calidad * 200 * 1024 : calidad * 13 * 1024) })
  await m.fotos.ponerFoto('p-pastor', foto('tacos'))
  await pantalla.quieta()
  assert.equal(subidas().length, 1)
  assert.deepEqual([...s.almacen.values()].map((x) => x.ancho).sort((x, y) => x - y), [96, 96, 480, 800])
  assert.deepEqual(dijo, ['si'])
})

test('una muy chica o que no es foto ni se intenta', async () => {
  await assert.rejects(m.fotos.ponerFoto('p-pastor', foto('tacos', { ancho: 300, alto: 200 })), /borrosa/)
  await assert.rejects(m.fotos.ponerFoto('p-pastor', new Blob(['hola'])), /no es una foto/)
  await pantalla.quieta()
  assert.equal(subidas().length, 0)
})

test('cómo se ven en Tomar orden es de todo el negocio', async () => {
  m.vivo.cambiarNegocio({ fotos: 'mancha' })
  await pantalla.quieta()
  assert.deepEqual(a.mandadas('fijar-fotos-de-la-carta').map((x) => x.cuerpo), [{ fotos: 'mancha' }])
  assert.equal(a.mandadas('guardar-negocio').length, 0)
  const b = aparato('Tableta', srv)
  let mb = await entra(b, GERENTE)
  assert.equal(mb.vivo.negocio().fotos, 'mancha')
  // Al recargar sin red se ve igual.
  b.red = { negocio: 'noLlega' }
  mb = await pantalla.abrir(b)
  assert.deepEqual([mb.vivo.negocio().fotos, mb.hayImagenes()], ['mancha', true])
})

test('sin dónde guardar imágenes, eso también se queda en el aparato', async () => {
  await prepara({ imagenes: false })
  m.vivo.cambiarNegocio({ fotos: 'mancha' })
  await pantalla.quieta()
  assert.equal(a.mandadas('fijar-fotos-de-la-carta').length, 0)
  m = await pantalla.abrir(a)
  assert.equal(m.vivo.negocio().fotos, 'mancha')
})
