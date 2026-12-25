// Lo que se decide en «Cajas» (P05), puesto donde se usa: con cuánto propone abrir cada una, cómo empieza su corte, qué pide PIN
// y qué pasa si se quita la de este aparato. Con lo de fábrica, las pantallas dicen lo de siempre. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const REACT = createRequire(import.meta.url).resolve('react')
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'visibilityState' ? 'hidden' : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
// Dibujar en texto, sin navegador: lo que se suscribe a la sesión la lee como está en ese momento.
const enTexto = {
  name: 'en-texto',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: `import R from ${JSON.stringify(REACT)}; export * from ${JSON.stringify(REACT)}; export default R; export const useSyncExternalStore = (s, f) => R.useSyncExternalStore(s, f, f)`, resolveDir: SRC }))
  },
}
let dir, m, serie = 0
const cajon = new Map()
/** Volver a cargar la página: el código entero otra vez, con lo que haya guardado. */
const recarga = async () => (m = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`))
before(async () => {
  globalThis.document = globalThis.window = nada
  globalThis.localStorage = { getItem: (k) => cajon.get(k) ?? null, setItem: (k, v) => void cajon.set(k, String(v)), removeItem: (k) => void cajon.delete(k) }
  dir = await mkdtemp(path.join(os.tmpdir(), 'cajas-pantalla-'))
  const contents = `export * from '~/site/sesion'; export * from '~/site/reglas-caja'; export { cajasDeEjemplo } from '~/site/datos/ejemplo'
    export { cajasDelNegocio, guardarCajas } from '~/site/cajas'; export { CAJAS_DE_FABRICA } from '~/data/cajas'; export { CONCEPTOS_SALIDA } from '~/data/caja'
    export { entrar } from '~/site/persona'; export { equipo } from '~/data/personal'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'
    import Corte from '~/routes/corte'; import { AbrirCaja } from '~/routes/piezas/abrir-caja'; import { HojaLinea } from '~/ui/comanda/hoja-linea'
    export const corte = () => renderToStaticMarkup(createElement(Corte))
    export const abrir = () => renderToStaticMarkup(createElement(AbrirCaja, { donde: 'cobrar', alSeguir() {} }))
    export const linea = (l) => renderToStaticMarkup(createElement(HojaLinea, { linea: l, mesa: 5, alCerrar() {} }))`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(async () => {
  cajon.clear()
  await recarga()
})

const texto = (html) => html.replace(/<style.*?<\/style>/gs, ' ').replace(/<[^>]*role="img"[^>]*aria-label="([^"]*)"[^>]*>/g, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ')
/** Las opciones de un segmentado y cuál está puesta. */
function opciones(html, etiqueta) {
  const grupo = html.slice(html.indexOf(`aria-label="${etiqueta}"`))
  const botones = [...grupo.slice(0, grupo.indexOf('</div>')).matchAll(/<button([^>]*)>(.*?)<\/button>/g)]
  return { son: botones.map((b) => texto(b[2]).trim()), puesta: botones.filter((b) => /(aria-checked|aria-pressed|aria-selected)="true"/.test(b[1])).map((b) => texto(b[2]).trim()) }
}
const encendido = (html, titulo) => /aria-checked="true"/.test(html.slice(html.indexOf(`>${titulo}<`)).match(/<button[^>]*>|<input[^>]*>/)[0])
const bien = (r) => (assert.equal(r.ok, true, r.porque), r)
const elRol = (rol) => m.equipo().find((p) => p.rol === rol)

test('de fábrica, Abrir caja y Corte dicen lo de siempre', () => {
  const corte = m.corte()
  assert.deepEqual(opciones(corte, 'Fondo de caja para mañana'), { son: ['$1,000', '$2,000', '$3,000'], puesta: ['$2,000'] })
  assert.match(texto(corte), /Cocina · 30 %/)
  assert.equal(encendido(corte, 'Imprimir el corte'), true)
  m.ponerCajaDeEjemplo('cerrada')
  const abrir = m.abrir()
  assert.match(texto(abrir), /Barra abre con \$2,000/)
  assert.deepEqual(opciones(abrir, 'Fondo de caja'), { son: ['$1,000', '$2,000', '$3,000', 'Otro'], puesta: ['$2,000'] })
  assert.doesNotMatch(texto(abrir), /dejó/)
})

test('Abrir caja propone el monto fijo de esa caja, no el de todas ni lo que dejó el corte', () => {
  m.ponerCajaDeEjemplo('cerrada')
  bien(m.ponerMonto(150_000))
  bien(m.ponerMontoDeCaja('barra', 50_000))
  assert.match(texto(m.abrir()), /Barra abre con \$500 /)
  assert.deepEqual(opciones(m.abrir(), 'Fondo de caja'), { son: ['$500', '$1,000', '$2,000', 'Otro'], puesta: ['$500'] })
  m.usarCaja('llevar')
  assert.match(texto(m.abrir()), /Para llevar abre con \$1,500 /)
  assert.doesNotMatch(texto(m.abrir()), /dejó/, 'nunca se ha usado: no dejó nada')
})

test('un fondo con centavos se lee completo: ni redondeado ni con un solo decimal', () => {
  bien(m.ponerMontoDeCaja('barra', 150_050))
  assert.deepEqual(opciones(m.corte(), 'Fondo de caja para mañana'), { son: ['$1,000', '$1,500.50', '$2,000'], puesta: ['$1,500.50'] })
  m.ponerCajaDeEjemplo('cerrada')
  const abrir = m.abrir()
  assert.match(texto(abrir), /Barra abre con \$1,500\.50 /)
  assert.deepEqual(opciones(abrir, 'Fondo de caja'), { son: ['$1,000', '$1,500.50', '$2,000', 'Otro'], puesta: ['$1,500.50'] })
  assert.doesNotMatch(texto(abrir), /1,501|1,500\.5(?!0)/)
})

test('si el corte dejó otra cantidad, lo dice en una línea, y el turno todavía se puede reabrir', () => {
  m.ponerCajaDeEjemplo('cerrada')
  m.abrirTurno(2000, 'Ana Prueba')
  m.cerrarTurno(1350.5)
  assert.match(texto(m.abrir()), /Barra abre con \$2,000 .*El último corte dejó \$1,350\.50\. El turno de Ana ya se cerró\. Reabrirlo/)
  m.reabrirTurno()
  m.cerrarTurno(2000)
  assert.match(texto(m.abrir()), /Abrir Barra El turno de Ana ya se cerró\. Reabrirlo/)
  // Centavos que nadie puede contar no son otra cantidad.
  for (const [dejo, loDice] of [[2000.49, false], [2000.5, true]]) {
    m.reabrirTurno()
    m.cerrarTurno(dejo)
    assert.equal(/El último corte dejó/.test(texto(m.abrir())), loDice, String(dejo))
  }
})

test('Corte empieza con el fondo de su caja y la parte de cocina del negocio', () => {
  bien(m.ponerMontoDeCaja('barra', 80_000))
  bien(m.ponerRegla('cocina', 45))
  const corte = m.corte()
  assert.deepEqual(opciones(corte, 'Fondo de caja para mañana'), { son: ['$800', '$1,000', '$2,000'], puesta: ['$800'] })
  assert.match(texto(corte), /Cocina · 45 %/)
  // La de otra caja no se mete: ésta sigue con el suyo.
  m.cerrarTurno(800)
  m.usarCaja('llevar')
  m.abrirTurno(2000, 'Ana Prueba')
  assert.deepEqual(opciones(m.corte(), 'Fondo de caja para mañana').puesta, ['$2,000'])
})

test('la comisión se dice bajo «Tarjeta», al centavo; en 0 %, o sin nada cobrado con tarjeta, no sale', () => {
  const [, tarjeta] = texto(m.corte()).match(/Tarjeta \$([\d,.]+) \d+ %/)
  // De lo cobrado con su propina, que es lo que pasó por la terminal.
  const todo = Number(tarjeta.replaceAll(',', '')) + m.cifrasDelTurno(m.sesion()).propinas.tarjeta
  const dinero = (n) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`
  assert.match(texto(m.corte()), /Tarjeta \$[\d,.]+ \d+ % Comisión /)
  assert.ok(texto(m.corte()).includes(` % Comisión ${dinero(Math.round(todo * 3.5) / 100)}, sobre ${dinero(todo)} con propina Efectivo `))
  bien(m.ponerRegla('comision', 0))
  assert.doesNotMatch(texto(m.corte()), /Comisión/)
  bien(m.ponerRegla('comision', 350))
  m.ponerCajaDeEjemplo('cerrada')
  m.abrirTurno(2000, 'Ana Prueba')
  assert.doesNotMatch(texto(m.corte()), /Comisión/)
})

test('en qué sale el corte: papel, PDF o los dos; donde no se puede guardar un PDF, papel', () => {
  assert.deepEqual([m.comoSaleElCorte(true), m.comoSaleElCorte(false)], [{ papel: true, pdf: true }, { papel: true, pdf: false }])
  bien(m.ponerRegla('sale', 'papel'))
  assert.deepEqual(m.comoSaleElCorte(true), { papel: true, pdf: false })
  bien(m.ponerRegla('sale', 'pdf'))
  assert.deepEqual([m.comoSaleElCorte(true), m.comoSaleElCorte(false)], [{ papel: false, pdf: true }, { papel: true, pdf: false }])
})

test('cancelar lo ya enviado: con PIN, como hoy; «Sólo gerencia» se lo apaga a quien no es', () => {
  const enviada = m.lineasDe(m.sesion(), 5).find((l) => l.enviada)
  assert.match(texto(m.linea(enviada)), /Elige el motivo/)
  assert.doesNotMatch(texto(m.linea(enviada)), /Sólo gerencia/)
  bien(m.ponerRegla('cancela', 'gerencia'))
  assert.match(texto(m.linea(enviada)), /Sólo gerencia cancela lo ya enviado\./)
  m.entrar(elRol('mesero'))
  assert.match(texto(m.linea(enviada)), /Sólo gerencia cancela/)
  m.entrar(elRol('duena'))
  assert.doesNotMatch(texto(m.linea(enviada)), /Sólo gerencia/)
})

test('sacar dinero del cajón: quien cobra teclea el PIN de gerencia; gerencia no se lo pide a sí misma', () => {
  const [proveedor, retiro, compra] = m.CONCEPTOS_SALIDA
  bien(m.ponerRegla('pagan', 'gerencia'))
  const pide = () => [m.pideSalida(retiro, 50_000), m.pideSalida(compra, 90_000), m.pideSalida(proveedor, 100)]
  m.entrar(elRol('caja'))
  assert.deepEqual(pide(), ['pin', 'pin', 'pin'])
  m.entrar(elRol('duena'))
  assert.deepEqual(pide(), ['libre', 'libre', 'libre'])
})

test('quitar la caja de este aparato sin otra libre: se queda sin caja, y lo dice', () => {
  m.guardarCajas({ ...m.CAJAS_DE_FABRICA, cajas: m.CAJAS_DE_FABRICA.cajas.slice(0, 3) })
  m.ponerCajaDeEjemplo('cerrada')
  m.abrirTurno(2000, 'Ana Prueba')
  m.registrarMovimiento('Hielo', -80)
  m.cerrarTurno(1200)
  const suya = m.cajaDe(m.sesion(), 'barra')
  bien(m.quitarCaja('barra'))
  const { aqui, turno, turnoPrevio, fondoDejado, movimientos } = m.sesion()
  assert.deepEqual({ aqui, turno, turnoPrevio, fondoDejado, movimientos }, { aqui: null, turno: null, turnoPrevio: null, fondoDejado: null, movimientos: [] })
  assert.deepEqual(m.cajaDe(m.sesion(), 'barra'), suya, 'lo suyo se queda con ella')
  assert.match(texto(m.abrir()), /Cajas abiertas 2 de 2/)
  assert.match(texto(m.corte()), /Cajas abiertas 2 de 2/)
  assert.equal(m.cajaQueCobra(m.sesion()), null)
  // Deshacer la regresa a este aparato, con lo suyo.
  bien(m.deshacerCajas())
  assert.equal(m.sesion().aqui, 'barra')
  assert.deepEqual(m.cajaDe(m.sesion(), 'barra'), suya)
  assert.match(texto(m.abrir()), /Barra abre con \$2,000/)
})

test('dejar la caja no la cierra: sigue abierta donde estaba, y sin caja no hace nada', () => {
  m.abrirTurno(2000, 'Ana Prueba')
  const suya = m.cajaDe(m.sesion(), 'barra')
  m.dejarCaja()
  assert.deepEqual([m.sesion().aqui, m.sesion().turno, m.cajaQueCobra(m.sesion())], [null, null, 'barra'])
  assert.deepEqual(m.cajaDe(m.sesion(), 'barra'), suya)
  const antes = m.sesion()
  m.dejarCaja()
  assert.equal(m.sesion(), antes)
})

// ─── La demostración, al recargar ───────────────────────────────────────────

const quienes = () => Object.fromEntries(['barra', 'salon', 'terraza', 'llevar'].map((id) => [id, m.cajaDe(m.sesion(), id).turno]).map(([id, t]) => [id, t && [t.quien, t.fondo, t.folio]]))
const DE_SIEMPRE = { barra: ['Miguel Solís', 2000, 'MP-C-0213'], salon: ['Itzel Ramírez', 2000, 'MP-C-0212'], terraza: ['Tomás Aguilar', 2000, 'MP-C-0211'], llevar: null }

test('de fábrica, las cajas del ejemplo son las de siempre', () => {
  assert.deepEqual([m.sesion().aqui, quienes()], ['barra', DE_SIEMPRE])
  m.ponerCajaDeEjemplo('ocupadas')
  assert.deepEqual([m.sesion().aqui, quienes()], [null, { barra: ['Ramiro Cárdenas', 2000, 'MP-C-0210'], salon: DE_SIEMPRE.salon, terraza: DE_SIEMPRE.terraza, llevar: ['Paola Méndez', 2000, 'MP-C-0209'] }])
  m.ponerCajaDeEjemplo('ayer')
  assert.deepEqual([m.sesion().aqui, quienes()], ['barra', { barra: ['Itzel Ramírez', 2000, 'MP-C-0212'], salon: null, terraza: null, llevar: null }])
})

test('ordenarlas o cambiar con cuánto abren, y recargar, no cambia quién tiene cuál ni con cuánto abrió', async () => {
  bien(m.moverCaja('llevar', 0))
  bien(m.moverCaja('terraza', 1))
  bien(m.ponerMonto(150_000))
  await recarga()
  assert.deepEqual(m.cajasDelNegocio().cajas.map((c) => c.id), ['llevar', 'terraza', 'barra', 'salon'])
  assert.deepEqual([m.sesion().aqui, quienes()], ['barra', DE_SIEMPRE])
  m.ponerCajaDeEjemplo('ocupadas')
  assert.deepEqual(quienes().salon, DE_SIEMPRE.salon)
  assert.equal(quienes().llevar[0], 'Paola Méndez')
})

test('con el monto ya puesto, al recargar Abrir caja no dice nada de más', async () => {
  bien(m.ponerMontoDeCaja('barra', 150_000))
  await recarga()
  m.ponerCajaDeEjemplo('cerrada')
  assert.match(texto(m.abrir()), /Barra abre con \$1,500 /)
  assert.doesNotMatch(texto(m.abrir()), /dejó/)
})

test('sin Barra, este aparato toma otra que no tenga nadie; las nuevas también se reparten', async () => {
  m.ponerCajaDeEjemplo('cerrada')
  bien(m.quitarCaja('barra'))
  const { id } = bien(m.anadirCaja())
  bien(m.moverCaja('salon', 3))
  await recarga()
  assert.deepEqual([m.cajasDelNegocio().cajas.map((c) => c.id), m.sesion().aqui, m.sesion().turno.quien], [['terraza', 'llevar', id, 'salon'], 'llevar', 'Miguel Solís'])
  assert.deepEqual([quienes().salon, quienes().terraza], [DE_SIEMPRE.salon, DE_SIEMPRE.terraza])
  m.ponerCajaDeEjemplo('ocupadas')
  const folios = m.cajasDelNegocio().cajas.map((c) => m.cajaDe(m.sesion(), c.id).turno.folio)
  assert.equal(new Set(folios).size, 4, 'cada quien con su folio')
  assert.equal(m.cajaDe(m.sesion(), id).turno.quien, 'Ramiro Cárdenas')
})

test('si sólo queda una que en el ejemplo tiene otro, es la de este aparato', () => {
  m.guardarCajas({ ...m.CAJAS_DE_FABRICA, cajas: [m.CAJAS_DE_FABRICA.cajas[1]] })
  m.ponerCajaDeEjemplo('abierta')
  assert.deepEqual([m.sesion().aqui, m.sesion().turno.quien, m.sesion().otras], ['salon', 'Miguel Solís', {}])
})
