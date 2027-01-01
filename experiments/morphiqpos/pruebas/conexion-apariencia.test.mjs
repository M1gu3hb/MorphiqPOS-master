// Apariencia contra el servidor (MOTOR=1): lo que elige el negocio llega a todos sus aparatos con lo que ya se pide, se manda sólo lo
// que cambió, y la señal dice que quedó cuando de verdad quedó. Corre con `npm test`. El servidor es de mentira.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'
import { conGanchos, piezas, senalDe, texto } from './pantalla-viva.mjs'

const PINES = { '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' }, '0905': { id: 'g', quien: 'Gabi Prueba', rol: 'gerente' }, '0906': { id: 'd2', quien: 'Dalia Prueba', rol: 'administrador' } }
const [DUENA, GERENTE, ADMIN] = Object.keys(PINES)
const GUARDA = 'morphiqpos-apariencia'

let pantalla, srv, a, m
before(async () => {
  pantalla = await pantallaConMotor(
    `
    export * as pre from '~/site/prefs'
    export { traerNegocio } from '~/site/datos/negocio-del-motor'
    export { conectada } from '~/site/datos/encendido'
    export { CIFRAS, ESTILOS_DE_FONDO } from '~/site/panel/secciones'
    export { PALETA_IDS } from '~/tokens'
    export { fraseDe } from '~/ui/senal-dice'
    import { vivir } from 'react'
    import Apariencia from '~/routes/apariencia'
    export const abrirApariencia = () => vivir(Apariencia, ['Estilo', 'Vidrio', 'Numeros', 'Animacion', 'Grupo'])`,
    { react: conGanchos({ '~/ui/aviso': 'export const avisar = (x) => void (globalThis.AVISOS ??= []).push(x)', '~/ui/aparatos-3d': 'export const AparatosEn3D = () => null' }) },
  )
})
after(() => pantalla.cerrar())

const pasan = async (n = 60) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r))
}
/** Espera a que pase, no un tiempo fijo: con la máquina cargada guardar tarda más. Si no pasa, la comprobación que sigue dice qué había. */
async function cuando(ya) {
  for (const tope = Date.now() + 20_000; !ya() && Date.now() < tope; ) await new Promise((r) => setTimeout(r, 10))
}
async function abre(en, pin) {
  const con = await pantalla.abrir(en)
  con.entrar((await con.puerta.probarPin(pin)).persona)
  con.asentar()
  await con.traerNegocio()
  await pasan()
  return con
}
beforeEach(async () => {
  globalThis.AVISOS = []
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  srv = servidorDeMentira({ ...PINES })
  srv.apariencia = {}
  const negocio = () => ({ nombre: 'Fonda de prueba', direccion: null, telefono: null, papel: { mensaje: 'Gracias', anchoMm: 80 }, horario: null, metaDiaCentavos: null, portalPuesto: null, apariencia: { ...srv.apariencia } })
  srv.temas = {
    negocio: { hace: negocio },
    'guardar-negocio': {
      nombre: 'negocio.guardar',
      roles: ['dueno', 'administrador'],
      hace: ({ apariencia }) => {
        srv.apariencia = Object.fromEntries(Object.entries({ ...srv.apariencia, ...apariencia }).filter(([, v]) => v !== null))
        return negocio()
      },
    },
  }
  a = aparato('Oficina', srv)
  m = await abre(a, DUENA)
})
const cuerpos = (de = a) => de.mandadas('guardar-negocio').map((x) => x.cuerpo)
const toca = (p, que) => piezas(p.arbol()).find((e) => e.props?.role === 'radio' && (e.props['aria-label'] === que || texto(e.props.children).trim() === que)).props.onClick()
const lee = (p) => texto(p.arbol())
/** Lo que dice la señal: nada mientras no contesten. */
const dice = (p) => {
  const d = senalDe(p).dicha()
  return d && [d.como, m.fraseDe(d)]
}
/** Espera a que la señal diga justo eso. */
async function diga(p, como, frase) {
  await cuando(() => String(dice(p)) === String([como, frase]))
  assert.deepEqual(dice(p), [como, frase])
}
const boton = (p, que) => piezas(p.arbol()).find((e) => e.type === 'button' && texto(e.props.children) === que)
const pestana = (p, cual) => piezas(p.arbol()).find((e) => e.props?.etiqueta === 'Qué cambiar').props.alCambiar(cual)

test('lo que el negocio eligió llega con lo que ya se pide, y el aparato lo recuerda para pintarse', async () => {
  assert.ok(m.conectada('apariencia'))
  srv.apariencia = { tema: 'dark', paleta: 'lima', cifras: 'matriz', transparencia: 0.7 }
  const otro = aparato('Barra', srv)
  const con = await abre(otro, GERENTE)
  const { tema, paleta, cifras, transparencia } = con.pre.prefs()
  assert.deepEqual({ tema, paleta, cifras, transparencia }, { tema: 'dark', paleta: 'lima', cifras: 'matriz', transparencia: 0.7 })
  assert.deepEqual(JSON.parse(otro.local.get(GUARDA)), { tema: 'dark', paleta: 'lima', transparencia: 0.7, cifras: 'matriz' })
  assert.equal(otro.mandadas('negocio').length, 1)
  // Lo de fábrica también llega: lo que tenía guardado de antes ya no cuenta.
  srv.apariencia = {}
  await con.traerNegocio()
  assert.equal(con.pre.prefs().tema, 'light')
  assert.equal(otro.local.get(GUARDA), undefined)
})

test('lo que en un aparato se cambió a mano se queda aparte cuando llega lo del negocio', async () => {
  m.pre.setPaleta('brasa')
  m.pre.setVersion('ligera')
  srv.apariencia = { paleta: 'lima', tema: 'dark' }
  await m.traerNegocio()
  assert.equal(m.pre.prefs().paleta, 'brasa')
  assert.equal(m.pre.prefs().tema, 'dark')
  assert.equal(m.pre.prefs().version, 'ligera')
  assert.deepEqual(m.pre.aparteAqui(), ['paleta'])
})

test('se ve al tocar, va junto y sólo lo que cambió; la señal sale cuando quedó y dice qué', async () => {
  const p = m.abrirApariencia()
  toca(p, 'Vidrio')
  assert.equal(m.pre.prefs().paleta, 'cielo', 'se ve al instante')
  assert.equal(dice(p), null, 'todavía va en camino')
  assert.deepEqual(cuerpos(), [])
  pestana(p, 'numeros')
  toca(p, 'Apilada')
  await diga(p, 'si', 'Números «Apilada», guardados')
  assert.deepEqual(cuerpos(), [{ apariencia: { paleta: 'cielo', transparencia: 0.7, fondoEstilo: 'seda', cifras: 'apilada' } }])
  assert.deepEqual(srv.apariencia, { paleta: 'cielo', transparencia: 0.7, fondoEstilo: 'seda', cifras: 'apilada' })
  p.salir()
})

test('«Deshacer» regresa sólo lo suyo, también en el servidor, y no lo que mientras cambió otra persona', async () => {
  const p = m.abrirApariencia()
  toca(p, 'Noche')
  await cuando(() => dice(p)?.[0] === 'si')
  assert.equal(srv.apariencia.tema, 'dark')
  pestana(p, 'numeros')
  toca(p, 'Apilada')
  await diga(p, 'si', 'Números «Apilada», guardados')
  srv.apariencia = { ...srv.apariencia, colorCategoria: false }
  await m.traerNegocio()
  senalDe(p).deshace()
  await diga(p, 'si', 'Quedó como estaba')
  assert.deepEqual(srv.apariencia, { tema: 'dark', paleta: 'brasa', transparencia: 0.55, fondoEstilo: 'aurora', colorCategoria: false }, 'lo de antes de ese toque y lo de la otra persona se quedan')
  assert.deepEqual(Object.keys(cuerpos().at(-1).apariencia), ['cifras'])
  p.salir()
})

test('volver a lo recomendado no deja nada guardado', async () => {
  srv.apariencia = { tema: 'dark', cifras: 'matriz' }
  await m.traerNegocio()
  const p = m.abrirApariencia()
  boton(p, 'Volver a lo recomendado').props.onClick()
  await cuando(() => dice(p)?.[0] === 'si')
  assert.deepEqual(cuerpos(), [{ apariencia: { tema: null, cifras: null } }])
  assert.deepEqual(srv.apariencia, {})
  p.salir()
})

test('lo que llega mientras se cambia no lo pisa, y lo que cambió otra persona sí se ve', async () => {
  const p = m.abrirApariencia()
  toca(p, 'Noche')
  srv.apariencia = { cifras: 'matriz', tema: 'light' }
  await m.traerNegocio()
  assert.equal(m.pre.prefs().tema, 'dark')
  assert.equal(m.pre.prefs().cifras, 'matriz')
  await cuando(() => dice(p)?.[0] === 'si')
  assert.equal(srv.apariencia.tema, 'dark')
  assert.equal(srv.apariencia.cifras, 'matriz', 'no se le regresa')
  assert.ok(!('cifras' in cuerpos()[0].apariencia))
  p.salir()
})

test('sin red se queda como se dejó, dice que no se guardó y se reintenta', async () => {
  const p = m.abrirApariencia()
  a.red['guardar-negocio'] = 'noLlega'
  toca(p, 'Papel')
  await diga(p, 'no', 'No se guardó')
  assert.match(senalDe(p).dicha().detalle, /conexión/)
  assert.equal(m.pre.prefs().paleta, 'humo')
  a.red = {}
  senalDe(p).reintenta()
  await diga(p, 'si', 'Estilo «Papel», guardado')
  assert.equal(srv.apariencia.paleta, 'humo')
  p.salir()
})

test('si el servidor dice que no, se ve lo que de verdad hay y por qué', async () => {
  const p = m.abrirApariencia()
  srv.temas['guardar-negocio'].roles = []
  toca(p, 'Noche')
  await diga(p, 'no', 'La apariencia no se guardó')
  assert.equal(m.pre.prefs().tema, 'light')
  assert.match(senalDe(p).dicha().detalle, /permiso/)
  assert.deepEqual(globalThis.AVISOS, [], 'lo dice la señal, una vez')
  p.salir()
})

test('lo que alguien dejó sin guardar no se queda pintado para quien entra después', async () => {
  const p = m.abrirApariencia()
  a.red['guardar-negocio'] = 'noLlega'
  toca(p, 'Noche')
  await diga(p, 'no', 'No se guardó')
  p.salir()
  m.salir()
  m.cerrar()
  await pasan()
  m.entrar((await m.puerta.probarPin(ADMIN)).persona)
  m.asentar()
  a.red = {}
  await m.traerNegocio()
  assert.equal(m.pre.prefs().tema, 'light')
  assert.deepEqual(srv.apariencia, {})
})

test('la gerencia la ve y no la cambia', async () => {
  const con = await abre(aparato('Barra', srv), GERENTE)
  const p = con.abrirApariencia()
  assert.match(lee(p), /Lo cambia la dueña o la administración/)
  assert.ok(piezas(p.arbol()).some((e) => e.type === 'fieldset' && e.props.disabled), 'lo que se escoge está apagado')
  assert.equal(boton(p, 'Volver a lo recomendado'), undefined)
  p.salir()
})

test('todo lo que se puede escoger cabe en lo que guarda el servidor', () => {
  // Las mismas reglas de packages/app/src/negocio/datos.ts.
  const todas = [...m.CIFRAS.map((c) => c.value), ...m.ESTILOS_DE_FONDO.map((e) => e.value), ...m.PALETA_IDS, 'light', 'dark', 'calma', 'normal', 'viva']
  for (const una of todas) assert.match(una, /^[a-z][a-zA-Z]{0,23}$/)
})
