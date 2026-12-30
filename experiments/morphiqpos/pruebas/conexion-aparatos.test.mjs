// APARATOS CONTRA EL SERVIDOR (P13): la lista de la sucursal, el nombre y la caja con su «Deshacer», cerrar una sesión, quitar uno con el PIN
// de quien lo quita, probar el de otro, y que cada uno se cuente solo. El servidor es de mentira; la impresora, también.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'

const PINES = { '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' }, '0904': { id: 'g', quien: 'Gil Prueba', rol: 'gerente' }, '0905': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' } }
const [DUENA, GERENTE, MESERO] = Object.keys(PINES)
const roles = ['dueno', 'administrador', 'gerente']
const IMPRESORA = { nombre: 'Epson de la barra', anchoMm: 80, por: 'red' }
let pantalla, srv, a, b, m, son, imprimio, falla
before(
  async () =>
    void (pantalla = await pantallaConMotor(`
      export * as aparatos from '~/site/datos/aparatos'
      export { traerAparatos } from '~/site/datos/aparatos-vivos'
      export { atenderLoMio } from '~/site/datos/lo-mio'
      export { menuDe } from '~/site/configuracion'
      export { ponerRuta } from '~/site/router'
      import { useAparatos } from '~/site/datos/aparatos'
      export function lista() { let v; renderToStaticMarkup(createElement(() => ((v = useAparatos(null)), null))); return v }
      import Aparatos from '~/routes/aparatos'
      export const pintaAparatos = () => renderToStaticMarkup(createElement(Aparatos))
      import { AltaDeAparato } from '~/routes/piezas/aparatos-alta'
      export const pintaAlta = () => renderToStaticMarkup(createElement(AltaDeAparato, { pide: { que: null, viendo: '' }, lista: lista(), caso: null, alCerrar() {}, alListo() {} }))
      import { Autorizar } from '~/ui/autorizar'
      export { Autorizar }
    `)),
)
after(() => pantalla.cerrar())
const negar = (codigo, mensaje) => Object.assign(new Error(mensaje), { codigo })
const conPin = (pin, regla = 'PIN_DE_GERENCIA_INVALIDO') => {
  if (pin === undefined) throw Object.assign(new Error('Lo autoriza gerencia con su PIN.'), { regla: 'PIN_DE_GERENCIA_REQUERIDO' })
  if (!roles.includes(srv.pines[pin]?.rol)) throw Object.assign(new Error('Ese PIN no es de gerencia.'), { regla })
}
const el = (id, version) => {
  const x = son.find((y) => y.id === id)
  if (!x) throw negar('TERMINAL_NO_ENCONTRADA', 'Ese aparato ya no está dado de alta.')
  if (version !== undefined && x.version !== version) throw negar('CONFLICTO_ESTADO', `${x.nombre} cambió mientras lo veías.`)
  return x
}
const hace = (min) => new Date(Date.now() - min * 60_000).toISOString()
const uno = (id, mas = {}) => ({ id, nombre: id, tipo: 'tableta', sistema: 'Android, con la app', conectado: { impresora: null, cajon: false, prueba: null }, persona: null, visto: hace(0), caja: null, sinMandar: 0, pruebaPedida: null, version: 1, ...mas })
const CAJAS = [{ lugar: 1, nombre: 'Barra' }, { lugar: 2, nombre: 'Salón' }]
const enCaja = (lugar) => ({ lugar, nombre: CAJAS[lugar - 1].nombre, abierta: false })
beforeEach(async () => {
  imprimio = []
  falla = null
  son = [uno('Oficina'), uno('Barra', { conectado: { impresora: IMPRESORA, cajon: true, prueba: null }, persona: { id: 'm', nombre: 'Memo Prueba' }, caja: enCaja(1) }), uno('Terraza', { visto: hace(75), tipo: null, sistema: null, conectado: null })]
  srv = servidorDeMentira(structuredClone(PINES))
  const ver = (desde) => ({ aparatos: son.map((x) => ({ ...x, esEste: x.id === desde })), cajas: CAJAS.map((c) => ({ ...c, deCual: son.find((x) => x.caja?.lugar === c.lugar)?.nombre ?? null })) })
  srv.temas = {
    aparatos: { roles, hace: (_c, _q, desde) => ver(desde) },
    'fijar-aparato': {
      nombre: 'aparato.fijar',
      roles,
      hace({ aparatoId, version, nombre, lugar }, _q, desde) {
        const x = el(aparatoId, version)
        if (nombre && son.some((y) => y !== x && y.nombre === nombre)) throw negar('TERMINAL_NOMBRE_REPETIDO', `Ya hay un aparato que se llama «${nombre}».`)
        if (nombre) x.nombre = nombre
        if (lugar) for (const y of son) if (y !== x && y.caja?.lugar === lugar) Object.assign(y, { caja: null, version: y.version + 1 })
        if (lugar !== undefined) x.caja = lugar && enCaja(lugar)
        x.version++
        return ver(desde)
      },
    },
    'cerrar-sesion-de-aparato': { nombre: 'aparato.cerrar_sesion', roles, hace: ({ aparatoId, version }) => ((el(aparatoId, version).persona = null), { cajaAbierta: null }) },
    'olvidar-aparato': {
      nombre: 'aparato.olvidar',
      roles,
      hace({ aparatoId, version, pinDeGerencia }, quien, desde) {
        if (srv.pines[pinDeGerencia]?.id !== quien.id) throw Object.assign(new Error('Ese PIN no es el tuyo.'), { regla: 'PIN_DE_GERENCIA_INVALIDO' })
        el(aparatoId, version)
        son = son.filter((x) => x.id !== aparatoId)
        return ver(desde)
      },
    },
    'pide-prueba': {
      nombre: 'aparato.probar',
      roles,
      hace({ aparatoId, que, pinDeGerencia }) {
        if (que === 'cajon') conPin(pinDeGerencia)
        el(aparatoId).pruebaPedida = { que, cuando: new Date().toISOString(), caduco: false }
        return { cuando: el(aparatoId).pruebaPedida.cuando }
      },
    },
    'mi-aparato': { hace: (_c, _q, desde) => ({ nombre: desde, prueba: el(desde).pruebaPedida && { que: el(desde).pruebaPedida.que, cuando: el(desde).pruebaPedida.cuando } }) },
    'cuento-lo-mio': {
      nombre: 'aparato.contar',
      hace({ tipo, sistema, conectado, sinMandar }, _q, desde) {
        const x = el(desde)
        if (conectado.prueba && conectado.prueba.que === x.pruebaPedida?.que && conectado.prueba.cuando !== x.conectado?.prueba?.cuando) x.pruebaPedida = null
        Object.assign(x, { tipo, sistema, conectado, sinMandar })
        return { nombre: x.nombre, prueba: null }
      },
    },
  }
  a = aparato('Oficina', srv)
  b = aparato('Barra', srv)
  m = await pantalla.abrir(a)
  await entra(m, DUENA)
  await Promise.all([m.traerAparatos(), m.traerCajas()])
})
async function entra(con, pin) {
  const { persona } = await con.puerta.probarPin(pin)
  con.entrar(persona)
  con.asentar()
}
const cual = (id, con = m) => con.lista().find((x) => x.id === id)
const mandado = (ruta, x = a) => x.mandadas(ruta).map(({ cuerpo }) => cuerpo)
const escrito = (x = a) => JSON.stringify([...x.local, ...x.deLaPestana])
/** La app de ese aparato, con su impresora. */
const conApp = () => {
  globalThis.window.MorphiqApp = {
    contrato: 1,
    version: async () => '1',
    plataforma: async () => 'android',
    ajustes: async () => ({ version: 1, perfil: { nombre: IMPRESORA.nombre, destino: { conexion: 'red' }, cajon: { base64: '' } } }),
    imprimir: async (t) => (imprimio.push('papel'), falla ? { ok: false, id: t.id, estado: 'error', codigo: falla } : { ok: true, id: t.id, estado: 'impreso' }),
    abrirCajon: async () => (imprimio.push('cajon'), { ok: true, id: 'c', estado: 'enviado' }),
  }
}
beforeEach(() => void (globalThis.window.MorphiqApp = undefined))

test('la lista es la de la sucursal: éste primero, quién trae cada uno, desde cuándo no se ve y su caja', () => {
  assert.deepEqual(m.lista().map((x) => [x.id, x.esEste, x.persona?.nombre ?? null, x.haceMin, x.cajaId]), [['Oficina', true, null, 0, null], ['Barra', false, 'Memo', 0, 'caja-1'], ['Terraza', false, null, 75, null]])
  assert.equal(cual('Terraza').sistema, 'Todavía no dice qué es')
  assert.match(texto(m.pintaAparatos()), /Oficina.*Barra.*Terraza/)
  assert.ok(m.menuDe('mesas').usadas.some((s) => s.id === 'aparatos'))
})

test('si no llegan se dice por qué, y lo de la persona de antes no se enseña', async () => {
  a.red.aparatos = 'noLlega'
  m.salir()
  m.cerrar()
  await entra(m, GERENTE)
  assert.equal(m.lista().length, 0)
  await assert.rejects(m.traerAparatos())
  assert.match(texto(m.pintaAparatos()), /No hay conexión\./)
})

test('el nombre se guarda y se deshace; dos toques son uno; el repetido lo dice el servidor', async () => {
  const antes = m.aparatos.cambiosDeAparatos()
  assert.deepEqual(await Promise.all([m.aparatos.ponNombre('Terraza', ' Jardín '), m.aparatos.ponNombre('Terraza', 'Jardín')]), [true, true])
  assert.deepEqual(mandado('fijar-aparato'), [{ aparatoId: 'Terraza', version: 1, nombre: 'Jardín' }])
  assert.equal(cual('Terraza').nombre, 'Jardín')
  assert.ok(!escrito().includes('Jardín'))
  assert.equal(await m.aparatos.regresaCambios(antes, { que: 'nombre', id: 'Terraza' }), true)
  assert.equal(cual('Terraza').nombre, 'Terraza')
  await assert.rejects(m.aparatos.ponNombre('Terraza', 'Barra'), (e) => e instanceof m.NoSePudo && /Ya hay un aparato/.test(e.detalle))
})

test('la caja pasa de uno a otro, y al deshacer cada quien vuelve con la suya', async () => {
  const antes = m.aparatos.cambiosDeAparatos()
  await m.aparatos.ponCaja('Oficina', 'caja-1')
  assert.deepEqual([cual('Oficina').cajaId, cual('Barra').cajaId], ['caja-1', null])
  await m.aparatos.regresaCambios(antes, { que: 'caja', id: 'Oficina' })
  assert.deepEqual([cual('Oficina').cajaId, cual('Barra').cajaId], [null, 'caja-1'])
  await m.aparatos.ponCaja('Barra', null)
  assert.equal(cual('Barra').cajaId, null)
  await assert.rejects(m.aparatos.ponCaja('Barra', 'caja-9'), /ya se quitó/)
})

test('dos cambios seguidos al mismo no chocan entre sí; si lo cambió otra persona, se dice y se ve cómo quedó', async () => {
  await Promise.all([m.aparatos.ponNombre('Terraza', 'Jardín'), m.aparatos.ponCaja('Terraza', 'caja-2')])
  assert.deepEqual([cual('Terraza').nombre, cual('Terraza').cajaId], ['Jardín', 'caja-2'])
  Object.assign(son[2], { nombre: 'Patio', version: 9 })
  await assert.rejects(m.aparatos.ponNombre('Terraza', 'Jardín 2'), /cambió mientras lo veías/)
  assert.equal(cual('Terraza').nombre, 'Patio')
})

test('una respuesta perdida no lo cambia dos veces', async () => {
  a.red = { 'fijar-aparato': 'pierde' }
  assert.equal(await m.aparatos.ponNombre('Terraza', 'Jardín'), true)
  assert.equal(son[2].version, 2)
  assert.equal(cual('Terraza').nombre, 'Jardín')
  a.red = { 'fijar-aparato': 'noLlega' }
  await assert.rejects(m.aparatos.ponNombre('Terraza', 'Patio'))
  assert.equal(son[2].nombre, 'Jardín')
})

test('cerrar la sesión de otro: una vez, y no se ofrece deshacer lo que no se puede', async () => {
  await Promise.all([m.aparatos.cierraSesion('Barra'), m.aparatos.cierraSesion('Barra')])
  assert.equal(mandado('cerrar-sesion-de-aparato').length, 1)
  assert.equal(cual('Barra').persona, null)
  assert.deepEqual(['nombre', 'caja', 'cierra', 'quita'].map((q) => m.aparatos.seDeshace(q)), [true, true, false, false])
})

test('quitarlo lleva el PIN de quien lo quita, que no se queda; y dice la verdad de lo que pasa', async () => {
  const { de, intenta } = m.aparatos.conSuPin(cual('Terraza'))
  assert.equal(de, 'tuyo')
  assert.deepEqual(await intenta(GERENTE), { ok: false, porque: 'Ese PIN no es el tuyo.' })
  assert.equal(son.length, 3)
  assert.deepEqual(await intenta(DUENA), { ok: true, autorizo: 'Dora' })
  await m.aparatos.quita('Terraza')
  assert.equal(cual('Terraza'), undefined)
  for (const pin of [GERENTE, DUENA]) assert.ok(!escrito().includes(pin))
  assert.match(m.aparatos.diceAlQuitar(cual('Barra')), /hay que entrar ahí con un PIN/)
})

test('cada aparato se cuenta solo al entrar, una vez mientras nada cambie, y sin la app no pregunta por pruebas', async () => {
  await m.atenderLoMio()
  await m.atenderLoMio()
  assert.deepEqual(mandado('cuento-lo-mio'), [{ tipo: 'computadora', sistema: 'Computadora, en el navegador', conectado: { impresora: null, cajon: false, prueba: null }, sinMandar: 0 }])
  assert.equal(mandado('mi-aparato').length, 0)
  assert.equal(a.mandadas('cuento-lo-mio')[0].cabeceras['x-morphiqpos-automatica'], '1', 'no alarga la sesión')
})

test('se prueba la impresora de otro: la imprime él, contesta y aquí se sabe cómo salió', async () => {
  for (const [codigo, paso, dice] of [[null, 'sale', null], ['SIN_PAPEL', 'sale', 'noSalio']]) {
    falla = codigo
    pantalla.usar(a)
    const salio = new Promise((listo) => m.aparatos.prueba(cual('Barra'), 'impresora', 1, listo))
    while (!son[1].pruebaPedida) await new Promise((listo) => setTimeout(listo, 5))
    pantalla.usar(b)
    conApp()
    const otro = await pantalla.abrir(b)
    await entra(otro, MESERO)
    await otro.atenderLoMio()
    await otro.atenderLoMio()
    pantalla.usar(a)
    assert.deepEqual(await salio, { que: 'impresora', paso, falla: dice })
  }
  assert.deepEqual(imprimio, ['papel', 'papel'], 'cada encargo, una vez')
})

test('si no pudo contestar, el cajón no se abre dos veces', async () => {
  // El vigía también lo atiende: si le tocó a él, esta llamada regresa sin hacer nada. Por eso se espera a que pase, no a la llamada.
  const hasta = async (ya) => {
    while (!ya()) {
      await otro.atenderLoMio().catch(() => {})
      await new Promise((listo) => setTimeout(listo, 5))
    }
  }
  son[1].pruebaPedida = { que: 'cajon', cuando: hace(0), caduco: false }
  conApp()
  const otro = await pantalla.abrir(b)
  await entra(otro, MESERO)
  await hasta(() => son[1].pruebaPedida === null)
  assert.deepEqual(imprimio, ['cajon'])
  son[1].pruebaPedida = { que: 'cajon', cuando: new Date(Date.now() + 5).toISOString(), caduco: false }
  const cuenta = srv.temas['cuento-lo-mio'].hace
  let sinContestar = false
  srv.temas['cuento-lo-mio'].hace = () => {
    sinContestar = true
    throw negar('ERROR_INTERNO', '')
  }
  await hasta(() => sinContestar)
  assert.deepEqual(imprimio, ['cajon', 'cajon'])
  srv.temas['cuento-lo-mio'].hace = cuenta
  await hasta(() => son[1].pruebaPedida === null)
  assert.deepEqual(imprimio, ['cajon', 'cajon'])
  assert.equal(son[1].pruebaPedida, null)
})

test('la de este aparato la prueba su app, y también se cuenta; sin la app dice qué falta', async () => {
  const prueba = (que) => new Promise((listo) => m.aparatos.prueba(cual('Oficina'), que, 1, listo))
  assert.deepEqual(await prueba('impresora'), { que: 'impresora', paso: 'app', falla: 'sinApp' })
  conApp()
  assert.deepEqual(await prueba('cajon'), { que: 'cajon', paso: 'sale', falla: null })
  await new Promise((listo) => setTimeout(listo, 30))
  assert.deepEqual([son[0].conectado.impresora.nombre, son[0].conectado.prueba.que, son[0].conectado.prueba.bien], [IMPRESORA.nombre, 'cajon', true])
})

test('agregar uno: sin código de alta, y aparece el que entra por primera vez', async () => {
  globalThis.location = { origin: 'http://prueba.local' }
  const alta = texto(m.pintaAlta())
  delete globalThis.location
  assert.match(alta, /Luego entra ahí con tu PIN/)
  assert.ok(!/\d{3} \d{3}/.test(alta))
  const llega = new Promise((listo) => m.aparatos.esperaAlNuevo(listo))
  son.push(uno('nuevo', { nombre: 'Tableta de Memo', tipo: null }))
  setTimeout(() => (son.at(-1).tipo = 'tableta'), 1700)
  assert.deepEqual(await llega, { id: 'nuevo', nombre: 'Tableta de Memo', tipo: 'tableta', sistema: 'Android, con la app' })
})

test('la caja que le toca a este aparato es la que el servidor pone primero', () => {
  assert.equal(m.aparatos.cajaDeEsteAparato(), 'caja-1')
})
