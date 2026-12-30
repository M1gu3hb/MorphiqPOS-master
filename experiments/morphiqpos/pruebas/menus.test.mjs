// Las cartas de muestra: la de fábrica no cambió, las otras tres están completas y bien formadas, sus colores se leen, y lo que ya
// viene pedido, vendido o en cocina sale con cualquiera sin que se mueva un centavo. Corre con `npm run test:pantalla`.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.join(AQUI, '..', 'src')
const cajon = new Map()
globalThis.localStorage = {
  getItem: (k) => cajon.get(k) ?? null,
  setItem: (k, v) => void cajon.set(k, String(v)),
  removeItem: (k) => void cajon.delete(k),
  key: (i) => [...cajon.keys()][i] ?? null,
  get length() {
    return cajon.size
  },
}

const CLAVE = 'morphiqpos-menu'
const LOS_TRES = ['taqueria', 'trattoria', 'nikkei']
const DE_FABRICA = 'esquites guacamole queso sopa betabel tuetano ribeye arrachera costilla pollo aguachile pulpo tostada pescado taco-ribeye taco-lechon taco-hongos taco-camaron flan churros nieve jamaica mezcal cerveza margarita cafe'.split(' ')
let dir, crearCarta
/** Todo lo de ejemplo, armado con cada carta: se lee una vez, al abrir, así que cada una se importa aparte. */
const con = {}

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'menus-'))
  const contents = `
    export * from '~/data/menu'; export * from '~/data/menus'; export * from '~/data/menus/cambiar'; export { paraCapturar } from '~/data/menus/capturar'
    export { ALERGENOS } from '~/data/menus/tipos'; export { COLORES_DE_MENUS } from '~/data/menus/colores'; export { CATEGORIA_IDS, CATEGORIA_COLORES, tokensCss } from '~/tokens'
    export { DE_FABRICA as COCINA, vaA, loDe } from '~/data/estaciones'; export { CLAVE_DE_ESTACIONES } from '~/site/estaciones'
    export { comandasIniciales, LLEGADAS, comandaDe } from '~/data/cocina'; export { espera } from '~/data/estacion'; export { PEDIDOS, empaqueDe } from '~/data/llevar'
    export { PLATILLOS } from '~/data/restaurante'; export { CLIENTES_EJEMPLO } from '~/data/clientes'; export { REPORTES } from '~/data/reportes'
    export { leerEjemplo } from '~/data/tickets'; export { HOY, AYER } from '~/data/tickets-ejemplo'; export { SALON_INICIAL } from '~/data/salon'; export { SUELTOS } from '~/data/registros-ejemplo'; export { almacenDeMuestra } from '~/data/almacen-muestra'
    export { PEDIDO, frase } from '~/pase/muestra'; export { dibujosDe, paraElPase } from '~/pase/del-negocio'
    export { mesaDeLaLamina } from '~/portal/datos/ejemplo'; export { cartaDelMenu, resumenDe as resumenDelPortal, opcionesDe as opcionesDelPortal, cabeEnFila } from '~/portal/datos/carta'; export { CASOS, puertaDeCaso } from '~/portal/datos/casos'`
  const armar = (entrada, outfile) => build({ ...entrada, bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: path.join(dir, outfile), alias: { '~': SRC, '@': path.join(SRC, '..', '..', 'liquid', 'src') }, loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.css': 'empty' }, logLevel: 'silent' })
  await armar({ stdin: { contents, resolveDir: SRC, loader: 'ts' } }, 'm.mjs')
  await armar({ entryPoints: [path.join(SRC, '..', '..', '..', 'packages', 'app', 'src', 'demostracion', 'carta.ts')] }, 'crear.mjs')
  for (const id of ['fabrica', ...LOS_TRES]) {
    cajon.clear()
    if (id !== 'fabrica') cajon.set(CLAVE, id)
    con[id] = await import(`${pathToFileURL(path.join(dir, 'm.mjs'))}?${id}`)
  }
  cajon.clear()
  ;({ crearCarta } = await import(pathToFileURL(path.join(dir, 'crear.mjs'))))
})
after(() => rm(dir, { recursive: true, force: true }))

const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
const contraste = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const entero = (pesos) => Number.isInteger(Math.round(pesos * 1e6) / 1e4) && pesos > 0
const menuDe = (id) => con.fabrica.MENUS.find((m) => m.id === id)

test('la de fábrica sigue siendo la misma, y es la que sale sin elegir o si lo guardado no se entiende', async () => {
  const m = con.fabrica
  assert.equal(m.MENU, null)
  assert.deepEqual(m.CARTA_INICIAL.map((p) => p.id), DE_FABRICA)
  assert.deepEqual(m.CATEGORIAS.map((c) => c.id), ['entradas', 'brasa', 'mar', 'tacos', 'postres', 'bebidas'])
  // Nombres, precios, notas y opciones de cada platillo, y los grupos: tal cual estaban.
  const huella = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16)
  assert.deepEqual([huella(m.CARTA_INICIAL), huella(m.GRUPOS), huella(m.COCINA)], ['8feaec327d8f08c4', '232c08453b1d17d0', 'b17a46ec2fdefe11'])
  assert.equal(m.CLAVE_DE_ESTACIONES, 'morphiqpos-estaciones')
  cajon.set(CLAVE, 'otra-cosa')
  const raro = await import(`${pathToFileURL(path.join(dir, 'm.mjs'))}?raro`)
  cajon.clear()
  assert.equal(raro.MENU, null)
})

for (const id of LOS_TRES)
  test(`${id}: de 70 a 90 platillos, de 9 a 12 secciones, y todo bien formado`, () => {
    const m = con[id]
    const menu = menuDe(id)
    const carta = m.CARTA_INICIAL
    assert.ok(carta.length >= 70 && carta.length <= 90, `trae ${carta.length}`)
    assert.ok(m.CATEGORIAS.length >= 9 && m.CATEGORIAS.length <= 12)
    assert.deepEqual(Object.keys(menu.platillos).sort(), m.CATEGORIAS.map((c) => c.id).sort(), 'ningún platillo se queda sin sección')
    assert.equal(new Set(carta.map((p) => p.nombre)).size, carta.length, 'no hay dos con el mismo nombre')
    for (const p of carta) {
      assert.match(p.id, /^(tq|tr|nk)-[a-z-]+$/)
      assert.ok(entero(p.precio), `${p.nombre}: ${p.precio}`)
      assert.ok(p.nota.length >= 10 && p.nota.length <= 60 && !p.nota.endsWith('.'), `${p.nombre}: «${p.nota}»`)
      for (const x of p.marcas ?? []) assert.ok(x in m.MARCAS)
      for (const x of p.alergenos ?? []) assert.ok(x in m.ALERGENOS)
      assert.ok(!p.marcas?.includes('vegetariano') || !p.alergenos?.some((a) => ['pescado', 'crustaceos', 'moluscos'].includes(a)), `${p.nombre}: vegetariano con mariscos`)
      assert.ok(['brasa', 'linea', 'barra'].includes(m.vaA(m.COCINA, p)))
      for (const g of p.grupos ?? []) assert.ok(menu.grupos[g], `${p.nombre} pide «${g}» y la carta no lo trae`)
      if (p.medidas) {
        assert.ok(p.medidas.length >= 2 && p.medidas[0].precio === undefined, `${p.nombre}: la primera medida vale lo del platillo`)
        for (const x of p.medidas.slice(1)) assert.ok(entero(x.precio) && x.precio > p.precio, `${p.nombre}, ${x.nombre}`)
        assert.equal(new Set(p.medidas.map((x) => x.id)).size, p.medidas.length)
      }
      if (p.peso) assert.ok(p.peso.sugeridas.length >= 3 && p.peso.sugeridas.every((x) => Number.isInteger(x) && x >= p.peso.minimo) && !p.medidas)
    }
    for (const [g, grupo] of Object.entries(menu.grupos)) {
      assert.ok(carta.some((p) => p.grupos?.includes(g)), `nadie usa «${g}»`)
      assert.equal(new Set(grupo.opciones.map((o) => o.id)).size, grupo.opciones.length)
      assert.ok(grupo.opciones.length >= 2 && grupo.opciones.every((o) => o.precio === undefined || entero(o.precio)))
      if (grupo.defecto) assert.equal(grupo.opciones.find((o) => o.id === grupo.defecto)?.precio, undefined)
      if (grupo.defecto) assert.ok(grupo.opciones.some((o) => o.id === grupo.defecto))
      if (grupo.modo === 'una') assert.equal(grupo.opciones[0].precio, undefined, 'la primera no cuesta de más')
      assert.ok((grupo.minimo ?? 0) <= (grupo.maximo ?? Infinity) && (grupo.minimo ?? 0) <= grupo.opciones.filter((o) => !o.precio).length)
    }
    const eligen = carta.filter((p) => m.pideElegir(p) || p.medidas || (p.grupos ?? []).some((g) => m.GRUPOS[g].opciones.some((o) => o.precio)))
    assert.ok(eligen.length >= 15, `sólo ${eligen.length} con opciones obligatorias o con precio`)
    assert.ok(carta.filter((p) => m.pideElegir(p)).length >= 5, 'varios no se agregan sin elegir')
    assert.ok(carta.filter((p) => p.medidas).length >= 8)
    if (id === 'nikkei') assert.ok(carta.filter((p) => p.peso).length >= 4)
    // La soya de siempre lleva trigo, y lo que se pide con lo del mar que se elija puede traer cualquiera de los tres.
    if (id === 'nikkei')
      for (const p of carta) {
        if (p.alergenos?.includes('soya') && p.id !== 'nk-edamames') assert.ok(p.alergenos.includes('gluten'), `${p.nombre}: soya sin gluten`)
        if (p.grupos?.includes('proteina')) for (const a of ['pescado', 'crustaceos', 'moluscos']) assert.ok(p.alergenos?.includes(a), `${p.nombre}: ${a}`)
      }
    assert.ok(carta.filter((p) => p.alergenos).length >= 20)
    // Todo inventado, sin una sola marca. Y los precios no hablan de impuestos.
    assert.doesNotMatch(JSON.stringify(menu), /\biva\b|coca|pepsi|corona|modelo|tecate|heineken|aperol|campari|clamato|maggi|tajín|jose cuervo|don julio/i)
  })

test('ningún id se repite entre las cartas', () => {
  const ids = [...DE_FABRICA, ...LOS_TRES.flatMap((id) => con[id].CARTA_INICIAL.map((p) => p.id))]
  assert.equal(new Set(ids).size, ids.length)
})

test('cada sección tiene su color, y la tinta y el punto se leen en claro y en oscuro', () => {
  const m = con.fabrica
  const colores = { ...m.CATEGORIA_COLORES, ...m.COLORES_DE_MENUS }
  const css = m.tokensCss()
  for (const id of ['fabrica', ...LOS_TRES]) {
    const suyos = con[id].CATEGORIAS.map((c) => c.id)
    for (const c of suyos) {
      assert.ok(colores[c], `«${c}» no tiene color`)
      assert.ok(css.includes(`[data-categoria=${c}]{`) && css.includes(`--a-cat-${c}-punto:`))
      for (const [tema, fondo] of [['light', '#ffffff'], ['dark', '#2b221d']]) {
        const { de, a, punto, tinta } = colores[c][tema]
        for (const x of [de, a, punto, tinta]) assert.match(x, /^#[0-9a-f]{6}$/)
        assert.ok(contraste(tinta, a) >= 4.5 && contraste(tinta, de) >= 4.5, `${c} en ${tema}: la tinta`)
        assert.ok(contraste(punto, fondo) >= 3 || c in m.CATEGORIA_COLORES, `${c} en ${tema}: el punto`)
      }
    }
    assert.equal(new Set(suyos.map((c) => colores[c].light.a)).size, suyos.length, `${id}: dos secciones del mismo color`)
  }
  assert.equal(new Set(Object.values(m.COLORES_DE_MENUS).map((c) => c.light.punto)).size >= 20, true)
})

test('lo que toma el lugar de cada platillo de fábrica existe y cuesta lo mismo', () => {
  for (const id of LOS_TRES) {
    const m = con[id]
    const { equivale } = menuDe(id)
    assert.deepEqual(Object.keys(equivale), DE_FABRICA)
    assert.equal(new Set(Object.values(equivale)).size, DE_FABRICA.length)
    for (const [de, a] of Object.entries(equivale)) {
      const [viejo, nuevo] = [con.fabrica.platillo(de), m.CARTA_INICIAL.find((p) => p.id === a)]
      assert.equal(nuevo?.precio, viejo.precio, `${de} → ${a}`)
      assert.equal(!!nuevo.peso, !!viejo.peso, `${de} → ${a}: por peso`)
      assert.equal(!!nuevo.agotado, !!viejo.agotado, `${de} → ${a}: agotado`)
    }
  }
})

test('mesas, cocina, bolsas, ventas y reportes salen con cualquiera, sin un platillo huérfano ni un centavo movido', () => {
  const base = con.fabrica
  const ventas = (m) => [...m.leerEjemplo(m.HOY, 'hoy', 5000), ...m.leerEjemplo(m.AYER, 'ayer', 4000)]
  const dinero = (m) => ({
    vendidos: m.PLATILLOS.map((p) => p.precio * p.vendidos),
    tickets: ventas(m).map((v) => [v.folio, v.estado, v.pagos, v.descuento, v.devoluciones.map((d) => d.consumo), v.renglones.map((r) => r.total)]),
    reportes: Object.values(m.REPORTES).map((r) => [r.venta, ...r.platillos.map((p) => [p.unidades, p.venta])]),
  })
  for (const id of LOS_TRES) {
    const m = con[id]
    const esta = new Set(m.CARTA_INICIAL.map((p) => p.id))
    const completo = (l, donde) => {
      assert.ok(esta.has(l.platillo), `${id}, ${donde}: ${l.platillo}`)
      if (l.opciones) for (const [g, van] of Object.entries(l.opciones)) for (const o of van) assert.ok(m.platillo(l.platillo).grupos?.includes(g) && m.GRUPOS[g].opciones.some((x) => x.id === o), `${id}, ${donde}: ${g}/${o}`)
    }
    for (const l of m.COMANDA_EJEMPLO) {
      completo(l, 'la mesa')
      assert.deepEqual(m.faltaElegir(m.platillo(l.platillo), l.opciones, l), [], 'a lo pedido no le falta nada por elegir')
    }
    for (const c of m.comandasIniciales())
      for (const p of c.piezas) {
        completo(p, 'cocina')
        assert.ok(['brasa', 'linea', 'barra'].includes(p.estacion))
        assert.ok(m.espera(c, p, Date.now()) >= 0)
      }
    for (const l of m.LLEGADAS) for (const p of m.comandaDe(l.mesa, 0, l.recetas).piezas) completo(p, 'lo que llega')
    for (const p of m.PEDIDOS) for (const l of p.lineas) completo(l, 'para llevar'), assert.ok(m.empaqueDe(l.platillo))
    assert.equal(m.empaqueDe(m.deMuestra('jamaica')), 'vaso')
    for (const v of ventas(m)) for (const r of v.renglones) completo(r, 'ventas'), assert.equal(r.nombre, m.platillo(r.platillo).nombre)
    for (const r of Object.values(m.REPORTES)) {
      for (const p of [...r.platillos, ...r.lentos]) assert.ok(m.CARTA_INICIAL.some((x) => x.nombre === p.nombre) && m.CATEGORIAS.some((c) => c.nombre === p.categoria), `${id}, reportes: ${p.nombre}`)
      assert.equal(r.lentos.filter((p) => p.costo === null).length, 1, 'a uno le falta su receta')
    }
    assert.deepEqual(dinero(m), dinero(base))
    for (const p of m.PLATILLOS) assert.ok(m.CATEGORIAS.some((c) => c.nombre === p.categoria) && m.CARTA_INICIAL.some((x) => x.nombre === p.nombre))
    // Con el nombre de la carta puesta, no de la otra.
    const viejos = base.CARTA_INICIAL.map((p) => p.nombre).filter((n) => !m.CARTA_INICIAL.some((p) => p.nombre === n))
    for (const [que, x] of Object.entries({ clientes: m.CLIENTES_EJEMPLO, registros: m.SUELTOS, vendidos: m.PLATILLOS })) {
      const texto = m.CARTA_INICIAL.reduce((t, p) => t.replaceAll(p.nombre, ''), JSON.stringify(x))
      assert.ok(!viejos.some((n) => texto.includes(n)), `${id}: ${que} nombra la carta de fábrica`)
    }
    for (const s of m.SUELTOS) assert.doesNotMatch(s.dice, /undefined/)
  }
})

test('el pase dibuja sus seis platillos, cada uno con una sección de la carta', () => {
  assert.equal(con.fabrica.paraElPase(con.fabrica.COCINA), con.fabrica.COCINA)
  for (const id of LOS_TRES) {
    const m = con[id]
    const van = m.dibujosDe(m.COCINA)
    assert.deepEqual(Object.keys(van).sort(), [...m.DIBUJOS].sort())
    for (const s of Object.values(van)) assert.ok(m.CATEGORIAS.some((c) => c.id === s))
    const c = m.paraElPase(m.COCINA)
    assert.equal(m.COCINA.estaciones.reduce((n, e) => n + m.loDe(c, e.id).length, 0), 6)
    for (const e of m.COCINA.estaciones) assert.match(m.frase(c, e.id), /^Mesa siete/i)
    assert.deepEqual(Object.keys(m.PEDIDO), [...m.DIBUJOS])
  }
})

test('el almacén de cada carta cuadra: sus recetas existen, gastan insumos que hay y no sobra ninguno', () => {
  const hoy = new Date(2026, 11, 26, 12).getTime()
  for (const id of LOS_TRES) {
    const m = con[id]
    const a = m.almacenDeMuestra(hoy)
    const insumos = new Set(a.insumos.map((i) => i.id))
    assert.equal(insumos.size, a.insumos.length)
    const recetas = Object.entries(a.recetas)
    assert.ok(Object.keys(menuDe(id).recetas).length >= 18)
    for (const [cual, renglones] of recetas) {
      const [de, medida] = cual.split('/')
      if (de !== 'extras') {
        assert.ok(m.CARTA_INICIAL.some((p) => p.id === de && (!medida || p.medidas?.some((x) => x.id === medida))), `${id}: receta de ${cual}`)
      }
      for (const r of renglones) assert.ok(Number(r.cantidad) > 0 && (r.de === 'insumo' ? insumos.has(r.id) : a.preparaciones.some((p) => p.id === r.id)), `${id}, ${cual}: «${r.id}»`)
    }
    const gastan = new Set([...recetas.map(([, r]) => r), ...a.preparaciones.map((p) => p.renglones)].flat().filter((r) => r.de === 'insumo').map((r) => r.id))
    for (const i of a.insumos) assert.ok(gastan.has(i.id) || i.id === 'sal', `${id}: «${i.id}» no lo usa nadie`)
    assert.ok(a.operaciones.length > 20)
  }
})

test('en el Portal salen con sus precios en centavos, sus grupos y lo que contienen', async () => {
  for (const id of LOS_TRES) {
    const m = con[id]
    const carta = m.cartaDelMenu()
    assert.equal(carta.length, m.CARTA_INICIAL.length)
    for (const p of carta) {
      assert.ok(Number.isInteger(p.precio) && p.precio > 0)
      assert.equal(typeof m.resumenDelPortal(p, m.opcionesDelPortal(p)), 'string')
    }
    const e = m.mesaDeLaLamina({ ahora: 1, visita: 'v' })
    for (const l of e.lineas) assert.ok(carta.some((p) => p.id === l.platillo) && Number.isInteger(l.precio))
    assert.equal(e.lineas.length, con.fabrica.mesaDeLaLamina({ ahora: 1, visita: 'v' }).lineas.length, 'en la mesa de ejemplo no falta nadie')
    for (const l of e.lineas) if (l.opciones.sin?.includes('lacteos')) assert.ok(m.platillo(l.platillo).alergenos?.includes('lacteos'), `${id}: ${l.platillo} no lleva lácteos y se pide sin ellos`)
    for (const caso of m.CASOS) {
      const puerta = m.puertaDeCaso(caso)
      const foto = puerta.foto()
      if (caso === 'una') assert.equal(foto.carta.length, 1)
      if (caso === 'largo') assert.ok(foto.carta.length > 1)
      if (caso === 'normal') {
        // Quien se sienta encuentra la mesa como estaba. Lo guardado se revisa al leerlo, y ahí se perdían las personas.
        for (let i = 0; i < 50 && puerta.foto().trayendo; i++) await new Promise((r) => setTimeout(r, 5))
        const ya = puerta.foto()
        assert.equal(ya.parada, null, `${id}: la mesa sigue abierta`)
        assert.equal(ya.lineas.length, e.lineas.length)
        assert.ok(ya.gente.length >= e.personas.length)
        const pedido = (ls) => ls.map((l) => [l.platillo, l.cantidad, l.precio, l.opciones])
        assert.deepEqual(pedido(ya.lineas), pedido(e.lineas), `${id}: cada quien con lo suyo`)
      }
      puerta.cierra?.()
    }
  }
  // «Encima» suma y se lee como extra, aunque su id sea otro.
  const m = con.nikkei
  const p = m.cartaDelMenu().find((x) => x.id === 'nk-tiradito-jurel')
  assert.equal(m.resumenDelPortal(p, { cubierta: ['aguacate'] }), 'Con aguacate')
})

test('en el Portal, donde se elige una, van en fila las que caben en un teléfono; las demás, en fichas', () => {
  const van = (id) => {
    const grupos = new Map(con[id].cartaDelMenu().flatMap((p) => p.grupos ?? []).filter((g) => g.modo === 'una').map((g) => [g.id, con[id].cabeEnFila(g)]))
    return [...grupos].filter(([, fila]) => !fila).map(([g]) => g).sort()
  }
  assert.deepEqual(van('fabrica'), [], 'la de fábrica se queda como estaba')
  assert.deepEqual(van('taqueria'), ['carne', 'escarchado', 'huevos', 'relleno'])
  assert.deepEqual(van('trattoria'), ['aderezo', 'leche', 'masa', 'pasta', 'sabor'])
  assert.deepEqual(van('nikkei'), ['coccion', 'escarchado', 'proteina', 'sabor', 'soya'])
})

test('cambiar de carta la guarda, quita lo que nombraba platillos y vuelve a empezar; lo demás se queda', () => {
  const m = con.fabrica
  assert.deepEqual(m.CARTAS_DE_MUESTRA.map((c) => c.id), ['fabrica', ...LOS_TRES])
  cajon.clear()
  for (const k of ['morphiqpos-portal-cuenta-v1', 'morphiqpos-portal-cola-yo', 'morphiqpos-portal-mias', 'morphiqpos-portal-codigos', 'morphiqpos-portal', 'morphiqpos-negocio', 'morphiqpos-estaciones']) cajon.set(k, '{}')
  let veces = 0
  assert.equal(m.ponerCartaDeMuestra('trattoria', () => veces++), true)
  assert.deepEqual([...cajon.keys()].sort(), ['morphiqpos-estaciones', 'morphiqpos-menu', 'morphiqpos-negocio', 'morphiqpos-portal'])
  assert.equal(cajon.get(CLAVE), 'trattoria')
  m.ponerCartaDeMuestra('fabrica', () => veces++)
  assert.equal(cajon.has(CLAVE), false, 'la de fábrica no se guarda')
  assert.equal(veces, 2)
  const pon = localStorage.setItem
  localStorage.setItem = () => {
    throw new Error('lleno')
  }
  assert.equal(m.ponerCartaDeMuestra('nikkei', () => veces++), false)
  localStorage.setItem = pon
  assert.equal(veces, 2, 'si no se pudo guardar, no se reinicia')
  // Cada carta recuerda sus propias estaciones.
  assert.equal(new Set(['fabrica', ...LOS_TRES].map((id) => con[id].CLAVE_DE_ESTACIONES)).size, 4)
})

test('el teléfono abierto sigue a la carta nueva y suelta su lugar: su cuenta ya no está', () => {
  const m = con.fabrica
  const [oye, sesion] = [globalThis.addEventListener, globalThis.sessionStorage]
  const lugar = new Map([['morphiqpos-portal-yo-5', '{}'], ['morphiqpos-persona', 'maydana']])
  let oido
  globalThis.addEventListener = (que, f) => que === 'storage' && (oido = f)
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { get length() { return lugar.size }, key: (i) => [...lugar.keys()][i] ?? null, removeItem: (k) => lugar.delete(k) } })
  try {
    let veces = 0
    m.seguirLaCartaDeMuestra(() => veces++)
    oido({ key: 'morphiqpos-tema', newValue: 'dark' })
    oido({ key: CLAVE, newValue: null })
    assert.equal(veces, 0, 'otra llave, o la misma carta: no pasa nada')
    assert.equal(lugar.size, 2)
    oido({ key: CLAVE, newValue: 'nikkei' })
    assert.equal(veces, 1)
    assert.deepEqual([...lugar.keys()], ['morphiqpos-persona'], 'quien está al frente se queda')
  } finally {
    globalThis.addEventListener = oye
    Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: sesion })
  }
})

/** Una transacción de mentira: apunta lo que se inserta y contesta un id. */
function deMentira() {
  const tablas = {}
  let n = 0
  const insertInto = (tabla) => ({
    values(filas) {
      for (const f of [filas].flat()) (tablas[tabla] ??= []).push(f)
      return { execute: async () => [], returning: () => ({ executeTakeFirstOrThrow: async () => ({ id: `id-${++n}` }) }) }
    },
  })
  return { tablas, tx: { insertInto } }
}
test('cada carta se puede capturar en un negocio de verdad con `crearCarta`', async () => {
  for (const id of LOS_TRES) {
    const { carta, aMano } = con.fabrica.paraCapturar(menuDe(id))
    const { tablas, tx } = deMentira()
    const creada = await crearCarta(tx, 'org', carta)
    const suya = con[id].CARTA_INICIAL
    assert.equal(tablas.productos.length, suya.length)
    assert.equal(creada.platillos.size, suya.length, 'los nombres no se pisan')
    assert.equal(tablas.categorias.length, con[id].CATEGORIAS.length)
    assert.equal(tablas.estaciones_preparacion.filter((e) => e.es_general).length, 1)
    assert.equal(new Set(carta.grupos.map((g) => g.nombre)).size, carta.grupos.length, 'los grupos no se pisan')
    for (const g of carta.grupos) assert.equal(new Set(g.opciones.map((o) => o.nombre)).size, g.opciones.length)
    for (const p of tablas.productos) assert.ok(p.precio_venta_centavos > 0n && p.costo_unitario_centavos > 0n)
    for (const o of tablas.modificador_opciones) assert.ok(o.precio_extra_centavos >= 0n)
    // La medida grande cuesta lo mismo que en la muestra: el platillo más lo de su tamaño.
    const p = suya.find((x) => x.medidas)
    const tamano = carta.grupos.find((g) => g.nombre === `Tamaño de ${p.nombre}`)
    assert.equal(tamano.opciones.at(-1).precioCentavos + p.precio * 100, p.medidas.at(-1).precio * 100)
    // Lo que ahí no cabe se dice.
    for (const x of suya.filter((q) => q.peso)) assert.ok(aMano.some((t) => t.startsWith(`${x.nombre}: se cobra por peso`)))
  }
})

test('con el motor las cartas de muestra no van en el archivo, ni su control', async () => {
  const pesan = async (motor) => {
    const { outputFiles } = await build({
      stdin: { contents: `export { CARTA_INICIAL } from '~/data/menu'; export { MENUS } from '~/data/menus'; export { tokensCss } from '~/tokens'; export { almacenDeMuestra } from '~/data/almacen-muestra'`, resolveDir: SRC, loader: 'ts' },
      bundle: true, format: 'esm', minify: true, charset: 'utf8', write: false, alias: { '~': SRC }, define: motor ? { __MOTOR__: 'true' } : {}, logLevel: 'silent',
    })
    return outputFiles[0].text
  }
  const suyo = /Tiramisú|Aguachile negro de soya|Pozole rojo|#fea798/
  assert.ok(suyo.test(await pesan(false)))
  assert.ok(!suyo.test(await pesan(true)), 'quedó algo de las cartas de muestra')
  const panel = await readFile(path.join(SRC, 'site', 'panel', 'secciones.tsx'), 'utf8')
  assert.match(panel, /typeof __MOTOR__ !== 'undefined' && __MOTOR__ \? \[\] : \[\{ id: 'carta-de-muestra'/)
})
