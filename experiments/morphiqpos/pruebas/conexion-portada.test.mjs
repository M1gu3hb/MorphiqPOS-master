// La portada, el logo y las fotos donde los ve el comensal (MOTOR=1): la portada se sube antes de guardarse, y en las muestras de «Portal QR»
// y «Reservas en línea» sólo sale lo que de verdad va a salir. Corre con `npm test`.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { queDibuja, SE_VEN, servidorConImagenes } from './conexion-imagenes-motor.mjs'
import { aparato, cuando, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'

const PINES = { '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' }, '0905': { id: 'g', quien: 'Gabi Prueba', rol: 'gerente' } }
const [DUENA, GERENTE] = Object.keys(PINES)
let pantalla, srv, s, a, m

before(async () => {
  pantalla = await pantallaConMotor(`
    export * as vivo from '~/site/negocio-vivo'
    export { traerNegocio } from '~/site/datos/negocio-del-motor'
    export { subirPortada } from '~/site/datos/portada-del-motor'
    export { logoQueSale, entornoDeLaVista } from '~/site/vista-de-reservas'
    export { versionesDe } from '~/data/foto-guardada'
    export { menuDe } from '~/portal/datos/traducir'
    export { ponerContesta } from '~/site/idavuelta'`)
})
after(() => pantalla.cerrar())

async function prepara(opciones, dibuja) {
  srv = servidorDeMentira({ ...PINES })
  s = servidorConImagenes(srv, opciones)
  a = aparato('Mostrador', srv)
  m = await entra()
  queDibuja(s.almacen, dibuja)
}
beforeEach(() => prepara())
async function entra(pin = DUENA) {
  const con = await pantalla.abrir(a)
  con.entrar((await con.puerta.probarPin(pin)).persona)
  con.asentar()
  await con.traerNegocio()
  await pantalla.quieta()
  return con
}
const lienzo = (que = 'fachada') => Object.assign(globalThis.document.createElement('canvas'), { que, width: 1170, height: 660 })
const LOGO = { claro: 'data:image/png;base64,AAAA', oscuro: 'data:image/png;base64,AAAA', tinta: 'data:image/png;base64,AAAA', forma: 2, formaTinta: 2, seLee: true }

test('la portada se sube y contesta su dirección, que es lo que se guarda', async () => {
  const direccion = await m.subirPortada(lienzo(), () => {})
  assert.match(direccion, /\/[0-9a-f]{32}\/grande\.webp$/)
  assert.ok(direccion.length < 500)
  assert.deepEqual([s.almacen.get(direccion).que, s.almacen.get(direccion).ancho], ['fachada', 1170])
})

test('sin internet se dice, y sale cuando vuelve', async () => {
  a.hayRed = false
  let esperas = 0
  const va = m.subirPortada(lienzo(), () => void esperas++)
  await cuando(() => esperas)
  a.hayRed = true
  m.ponerContesta(false)
  m.ponerContesta(true)
  assert.match(await va, /grande\.webp$/)
  assert.equal(esperas, 1)
})

test('si el servidor no la quiere, se dice con sus palabras', async () => {
  s.almacen.set = () => {
    throw Object.assign(new Error('Ya no caben más imágenes.'), { codigo: 'REGLA_DE_NEGOCIO' })
  }
  await assert.rejects(m.subirPortada(lienzo(), () => {}), /Ya no caben más/)
})

test('si sale quien la puso mientras sube, no se pone', async () => {
  a.hayRed = false
  let esperas = 0
  const va = m.subirPortada(lienzo(), () => void esperas++)
  await cuando(() => esperas)
  m.cerrar()
  m.entrar((await m.puerta.probarPin(GERENTE).catch(() => ({ persona: { id: 'g', quien: 'Gabi Prueba', rol: 'gerente' } }))).persona)
  assert.equal(await va, null)
})

test('en las muestras sale el logo que ya está en el servidor, no el que sólo está en este aparato', async () => {
  const enLaVista = () => JSON.parse(m.entornoDeLaVista().disco.getItem('morphiqpos-negocio-logo') ?? 'null')
  m.vivo.ponerDelNegocio({ logo: LOGO })
  assert.deepEqual([m.logoQueSale(), enLaVista()], [null, null])
  const suyo = { ...LOGO, de: `${SE_VEN}/${'a'.repeat(32)}/claro.webp` }
  m.vivo.ponerDelNegocio({ logo: suyo })
  assert.deepEqual([m.logoQueSale(), enLaVista()], [suyo, suyo])
  await prepara({ imagenes: false })
  m.vivo.ponerDelNegocio({ logo: suyo })
  assert.equal(m.logoQueSale(), null)
})

test('la foto del platillo que ve el comensal trae sus cuatro tamaños; una suelta, la misma en todos', async () => {
  const [carpeta, suelta] = [`${SE_VEN}/${'c'.repeat(32)}`, 'https://x.public.blob.vercel-storage.com/taco.webp']
  const platillo = (id, foto) => ({ id, nombre: id, descripcion: null, precio: 50, foto, agotado: false, grupos: [] })
  const { carta } = m.menuDe({ negocio: { nombre: 'Fonda', lugar: '' }, guardado: { diseno: 'color', cambios: {} }, colores: {}, puede: {}, secciones: [{ id: 's1', nombre: 'Tacos', platillos: [platillo('p1', `${carpeta}/grande.jpg`), platillo('p2', suelta), platillo('p3', null), platillo('p4', 'https://otro.sitio/x.webp')] }] })
  assert.deepEqual(carta[0].foto, { chica: `${carpeta}/chica.jpg`, grande: `${carpeta}/grande.jpg`, dia: `${carpeta}/dia.jpg`, noche: `${carpeta}/noche.jpg` })
  assert.deepEqual([carta[1].foto.chica, carta[1].foto.grande], [suelta, suelta])
  assert.match(carta[1].foto.dia, /^data:image\/gif/)
  assert.deepEqual([carta[2].foto, carta[3].foto], [undefined, undefined])
  for (const no of ['//otro.sitio/x.webp', 'javascript:alert(1)', 'http://prueba.supabase.co/storage/v1/object/public/x.webp', 'https://prueba.supabase.co/otra/x.webp']) assert.equal(m.versionesDe(no), undefined)
})
