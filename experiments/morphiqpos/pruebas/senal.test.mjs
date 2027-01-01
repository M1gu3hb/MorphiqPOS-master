// La señal de que se guardó (ui/senal.tsx), sin navegador: qué dice, cuándo, qué deshace y dónde se pone. Lo que contesta cada almacén se
// prueba en conexion-senal.test.mjs; cómo se ve y cómo suena, en el navegador. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, mock, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

import { conGanchos } from './pantalla-viva.mjs'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
let dir, m, avisos, senal, sale
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'senal-'))
  const contents = `
    export * from '~/ui/senal-dice'; export * from '~/ui/senal-lugar'; export * from '~/site/se-guarda'
    export { dicePortal } from '~/routes/piezas/portal-dice'; export { diceReservas } from '~/routes/piezas/rl-dice'; export { diceCodigos, loDistinto, FORMAS } from '~/routes/piezas/codigos-dice'
    export { diceTarjeta } from '~/routes/piezas/frecuentes-dice'; export * from '~/routes/piezas/ticket-dice'
    export { DE_FABRICA } from '~/portal/datos/tipos'; export { ajustesDeFabrica } from '~/reservar/datos/ajustes'; export { DISENO_CODIGO } from '~/data/codigos'
    export { DE_FABRICA as TARJETA } from '~/fidelidad/datos/programa'`
  const plugins = [conGanchos({ '~/ui/aviso': 'export const avisar = (x) => void globalThis.avisos.push(x)' })]
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, define: { 'process.env.NODE_ENV': '"test"' }, jsx: 'automatic', logLevel: 'error', plugins, banner: { js: "import { createRequire as requiere } from 'node:module'; const require = requiere(import.meta.url);" } })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
  globalThis.window = { setTimeout: (...x) => setTimeout(...x), clearTimeout: (x) => clearTimeout(x) }
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(() => {
  mock.timers.reset()
  mock.timers.enable({ apis: ['setTimeout'] })
  avisos = globalThis.avisos = []
  senal = m.creaSenal((c) => avisos.push(c))
  sale = senal.abre()
})

const pasan = async (ms = 0) => {
  for (let i = 0; i < 4; i++) await Promise.resolve()
  mock.timers.tick(ms)
  for (let i = 0; i < 8; i++) await Promise.resolve()
}
const dice = () => {
  const d = senal.dicha()
  return d && `${d.como}: ${m.fraseDe(d)}`
}
/** Lo que queda puesto, y de dónde a dónde se fue cada vez. */
function unAjuste(contesta) {
  const a = { valor: 0, puestos: [] }
  const pon = (v) => {
    a.valor = v
    a.puestos.push(v)
    return contesta()
  }
  a.toca = (v) => {
    const antes = senal.antesDe('color') ?? a.valor
    senal.anota({ que: `Color ${v}`, clave: 'color', antes, deshacer: () => pon(antes), otra: () => pon(v) }, pon(v))
  }
  return a
}

test('sale cuando ya contestaron, no al tocar, y dice qué cambió', async () => {
  const a = unAjuste(() => 'va')
  a.toca(1)
  await pasan(600)
  assert.equal(dice(), null)
  assert.ok(senal.contesta({ como: 'si' }))
  assert.equal(dice(), 'si: Color 1, guardado')
  assert.equal(senal.contesta({ como: 'si' }), false, 'lo que no se cambió aquí no es de esta pantalla')
})

test('muchos toques seguidos son una sola señal, la del último; «Deshacer» regresa a antes del primero', async () => {
  const a = unAjuste(() => 'va')
  let veces = 0
  senal.oye(() => veces++)
  for (let v = 1; v <= 12; v++) {
    a.toca(v)
    await pasan(80)
  }
  senal.contesta({ como: 'si' })
  assert.equal(dice(), 'si: Color 12, guardado')
  assert.equal(veces, 1)
  senal.deshace()
  assert.equal(a.valor, 0)
  assert.equal(dice(), 'va: Guardando')
  senal.contesta({ como: 'si' })
  assert.equal(dice(), 'si: Quedó como estaba')
  assert.equal(senal.dicha().deshacer, undefined, 'deshacer no se deshace')
})

test('en la demostración contesta el aparato, y escribir no la saca en cada letra', async () => {
  for (const como of [() => true, async () => true]) {
    const a = unAjuste(como)
    let veces = 0
    const calla = senal.oye(() => veces++)
    senal.quita()
    veces = 0
    for (let v = 1; v <= 20; v++) {
      a.toca(v)
      await pasan(120)
    }
    assert.equal(dice(), null)
    await pasan(460)
    assert.equal(dice(), 'si: Color 20, guardado')
    assert.equal(veces, 1)
    calla()
  }
})

test('si tardan en contestar, dice que va en camino', async () => {
  const a = unAjuste(() => 'va')
  a.toca(1)
  await pasan(1900)
  assert.equal(dice(), 'va: Color 1, guardando')
  senal.contesta({ como: 'si' })
  assert.equal(dice(), 'si: Color 1, guardado')
})

test('sin red lo dice; si se cierra no insiste, y al guardarse lo dice', async () => {
  const a = unAjuste(() => 'va')
  const espera = { como: 'espera', titulo: 'Todavía no se guarda', detalle: 'No hay conexión.' }
  a.toca(1)
  senal.contesta(espera)
  assert.equal(dice(), 'espera: Todavía no se guarda')
  senal.quita()
  senal.contesta(espera)
  assert.equal(dice(), null)
  senal.contesta({ como: 'si' })
  assert.equal(dice(), 'si: Color 1, guardado')
  assert.equal(senal.dicha().detalle, undefined)
})

test('si dicen que no, lo dice con su porqué; «Reintentar» empieza de cero', async () => {
  const a = unAjuste(() => 'va')
  a.toca(1)
  senal.contesta({ como: 'no', titulo: 'El portal no se guardó', detalle: 'Te falta permiso.' })
  assert.equal(dice(), 'no: El portal no se guardó')
  assert.equal(senal.antesDe('color'), undefined, 'lo que no quedó no es de donde se regresa')
  senal.reintenta()
  assert.equal(dice(), 'va: Color 1, guardando')
  assert.equal(senal.dicha().detalle, undefined)
  senal.contesta({ como: 'si' })
  assert.equal(dice(), 'si: Color 1, guardado')
  assert.deepEqual(a.puestos, [1, 1])
})

test('si este aparato no lo dejó guardar, no dice que sí', async () => {
  unAjuste(() => false).toca(1)
  assert.equal(dice(), 'no: No se guardó')
  await pasan(5000)
  assert.equal(dice(), 'no: No se guardó')
})

test('si al final se dejó como estaba, no dice nada; si ya se fue de la pantalla, el «no» lo dice un aviso', async () => {
  unAjuste(async () => 'nada').toca(1)
  await pasan(500)
  await pasan()
  assert.equal(dice(), null)
  let contesta
  unAjuste(() => new Promise((si) => (contesta = si))).toca(2)
  sale()
  contesta({ como: 'no', titulo: 'No se guardó', detalle: 'Alguien más lo cambió.' })
  await pasan(500)
  await pasan()
  assert.equal(dice(), null)
  assert.deepEqual(avisos.map((x) => x.detalle), ['Alguien más lo cambió.'])
})

test('lo que contesta un almacén lo toma la pantalla que lo cambió; si no hay ninguna, un aviso, y una sola vez', () => {
  const voz = m.vozDe('portal')
  const toma = []
  const calla = m.alContestar('portal', (c) => (toma.push(c.como), true))
  m.alContestar('reservas', () => assert.fail('no es suyo'))
  voz.espera()
  voz.si()
  voz.no({ titulo: 'No', detalle: 'Porque no' })
  assert.deepEqual([toma, avisos], [['espera', 'si', 'no'], []])
  calla()
  voz.espera()
  voz.espera()
  voz.si()
  voz.no({ titulo: 'No', detalle: 'Porque no' })
  assert.deepEqual(avisos.map((x) => x.titulo), ['Todavía no se guarda', 'No'])
})

// ─── Dónde se pone ──────────────────────────────────────────────────────────

const PASTILLA = { ancho: 300, alto: 56 }
const cabe = (ancho, alto, controles, textos = [], deLaMuestra = []) => {
  const region = { x: 12, y: 12, ancho: ancho - 24, alto: alto - 24 }
  const van = { ...PASTILLA, region, controles, deLaMuestra, textos }
  const donde = m.dondeCabe({ ...van, hacia: { x: ancho / 2, y: alto - 40 } })
  const suya = { ...donde, ...PASTILLA }
  assert.ok(suya.x >= 12 && suya.y >= 12 && suya.x + suya.ancho <= ancho - 12 && suya.y + suya.alto <= alto - 12, 'entera a la vista')
  return { ...donde, tapa: m.tapa(suya, controles) }
}

test('se pone abajo al centro; si ahí hay botones se sube a donde no tape ninguno, en los cuatro tamaños', () => {
  for (const [ancho, alto] of [[390, 844], [768, 1024], [1024, 768], [1440, 900]]) {
    const libre = cabe(ancho, alto, [])
    assert.ok(Math.abs(libre.x + 150 - ancho / 2) <= 6 && libre.y > alto - 80, `${ancho}: abajo al centro`)
    const barra = { x: 0, y: alto - 90, ancho, alto: 90 }
    const filas = Array.from({ length: 5 }, (_, i) => ({ x: 20, y: alto - 420 + i * 62, ancho: ancho - 40, alto: 48 }))
    const con = cabe(ancho, alto, [barra, ...filas])
    assert.equal(con.tapa, 0, `${ancho}: no tapa nada`)
  }
})

test('entre dos lugares sin botones prefiere el que no tiene letras; si no hay dónde, tapa lo menos', () => {
  const barra = { x: 0, y: 754, ancho: 390, alto: 90 }
  const letras = { x: 20, y: 670, ancho: 350, alto: 70 }
  const con = cabe(390, 844, [barra], [letras])
  assert.equal(con.tapa, 0)
  assert.ok(con.y + 56 <= 672, 'arriba de las letras')
  const todo = Array.from({ length: 16 }, (_, i) => ({ x: 0, y: i * 54, ancho: i === 6 ? 40 : 390, alto: 50 }))
  const suya = cabe(390, 844, todo)
  assert.ok(Math.abs(suya.y - 324) < 20, 'donde casi no hay')
})

test('tampoco tapa los botones de la muestra si puede; si hay que escoger, antes ésos que los de la pantalla', () => {
  const cancelar = { x: 560, y: 800, ancho: 360, alto: 44 }
  const con = cabe(1440, 900, [], [], [cancelar])
  assert.equal(m.tapa({ ...con, ...PASTILLA }, [cancelar]), 0)
  const arriba = { x: 0, y: 0, ancho: 390, alto: 200 }
  const panel = { x: 0, y: 200, ancho: 390, alto: 644 }
  assert.equal(cabe(390, 844, [panel], [], [arriba]).tapa, 0)
})

// ─── Cómo se llama cada cambio ──────────────────────────────────────────────

const frase = (x) => m.fraseDe({ ...x, como: 'si' })
test('cada cambio del portal dice lo que quedó puesto', () => {
  const antes = { guardado: { diseno: 'color', cambios: {} }, colores: {}, puede: { ...m.DE_FABRICA, encendido: true } }
  const con = (cambios) => ({ ...antes, guardado: { ...antes.guardado, cambios } })
  const puede = (x) => ({ ...antes, puede: { ...antes.puede, ...x } })
  const casos = [
    ['fondo', con({ fondo: 'noche' }), 'Fondo de noche, guardado'],
    ['color', con({ color: { de: 'suyo', hex: '#1f5fd0' } }), 'Color azul, guardado'],
    ['diseno', { ...antes, guardado: { diseno: 'impresa', cambios: {} } }, /^Diseño «.+», guardado$/],
    ['encendido', puede({ encendido: false }), 'Portal apagado'],
    ['cuenta', puede({ cuenta: !antes.puede.cuenta }), /cuenta.*, guardado$/],
    ['vuelta', antes, 'Quedó como venía'],
  ]
  for (const [que, nuevo, dice] of casos) typeof dice === 'string' ? assert.equal(frase(m.dicePortal(que, antes, nuevo)), dice) : assert.match(frase(m.dicePortal(que, antes, nuevo)), dice)
})

test('los de reservas, la tarjeta, los códigos y el ticket también, y concuerdan', () => {
  const a = m.ajustesDeFabrica()
  const plano = { zonas: [{ id: 'z', nombre: 'Terraza' }], mesas: [{ id: 'm', nombre: '7' }] }
  const reservas = (que, si) => frase(m.diceReservas(que, a, { ...a, ...si }, plano, { diseno: 'color', cambios: {} }))
  assert.equal(reservas('maxPersonas', { maxPersonas: 6 }), 'Hasta 6 personas por reserva, guardado')
  assert.equal(reservas('mesas', { zonasFuera: ['z'] }), 'Terraza, sólo en la puerta, guardado')
  assert.equal(reservas('mesas', { mesasFuera: ['m'] }), 'Mesa 7, sólo en la puerta, guardado')
  const p = m.TARJETA
  const tarjeta = (que, programa) => frase(m.diceTarjeta(que, { programa: p, cara: null }, { programa: { ...p, ...programa }, cara: null }, []))
  assert.equal(tarjeta('cuantas', { visitas: { ...p.visitas, cuantas: 1 } }), 'Tarjeta de 1 visita, guardada')
  assert.equal(tarjeta('encendida', { encendido: true }), 'Tarjeta encendida')
  const d = m.DISENO_CODIGO
  const textos = { negocio: 'Tepalcate', escanea: 'Escanea y pide' }
  const codigo = (que, si) => frase(m.diceCodigos(que, d, { ...d, ...si }, textos))
  assert.equal(codigo('forma', { punto: 'redondo', logo: false }), 'Código redondo, guardado')
  assert.equal(codigo('dice', { negocio: false }), 'Sin «Tepalcate», guardado')
  assert.equal(codigo('mide', { mide: 8 }), 'Código de 8 cm, guardado')
  assert.deepEqual(m.loDistinto({ ...d, mide: 8 }, d), { mide: 8 })
  assert.equal(frase(m.diceCopias('ticket', 2)), '2 copias del ticket, guardadas')
  assert.equal(frase(m.diceCopias('comanda', 1)), '1 copia de la comanda, guardada')
  assert.equal(frase(m.diceRollo('58')), 'Rollo de 58 mm, guardado')
})
