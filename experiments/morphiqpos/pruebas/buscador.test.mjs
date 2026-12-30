// El buscador de la configuración no promete nada que no exista: cada ajuste abre una sección construida y, si pide una parte de
// su pantalla, ahí está ese control. Las palabras con las que la gente pide lo de cajas y lo del mapa dan con él. `npm test`.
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
// Dibujar en texto, sin navegador: lo que se suscribe a algo lo lee como está en ese momento.
const enTexto = {
  name: 'en-texto',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: `import R from ${JSON.stringify(REACT)}; export * from ${JSON.stringify(REACT)}; export default R; export const useSyncExternalStore = (s, f) => R.useSyncExternalStore(s, f, f)`, resolveDir: SRC }))
  },
}
const cajon = new Map()
let dir, m, serie = 0, enTelefono = false
before(async () => {
  globalThis.document = globalThis.window = nada
  globalThis.history = { state: null, replaceState() {}, pushState() {} }
  globalThis.location = { origin: 'https://negocio.test', href: 'https://negocio.test/', pathname: '/', search: '', hash: '' }
  globalThis.matchMedia = (consulta) => ({ matches: enTelefono && consulta.includes('max-width'), addEventListener() {}, removeEventListener() {} })
  globalThis.localStorage = { getItem: (k) => cajon.get(k) ?? null, setItem: (k, v) => void cajon.set(k, String(v)), removeItem: (k) => void cajon.delete(k) }
  dir = await mkdtemp(path.join(os.tmpdir(), 'buscador-'))
  const contents = `export * from '~/site/buscar-ajustes'; export { SECCIONES } from '~/site/configuracion'; export { RUTAS } from '~/site/routes'; export { ponerRuta } from '~/site/router'
    export { pedirLugar } from '~/site/lugar'; export { PAPEL_TIENE } from '~/data/papel'; export { SECCIONES as DEL_PANEL } from '~/site/panel/secciones'; export { cajasVivas } from '~/site/reglas-caja'
    export { LUGARES as DE_CAJAS } from '~/routes/piezas/cajas-estado'; export { LUGARES as DEL_MAPA } from '~/routes/piezas/salon-estado'; export { LUGARES as DE_COCINA } from '~/routes/piezas/estaciones-inicio'; export { LUGARES as DE_VENTAS } from '~/routes/piezas/ventas-estado'; export { LUGARES as DE_PERSONAS } from '~/routes/piezas/personas-estado'; export { LUGARES as DE_DATOS } from '~/routes/piezas/datos-estado'; export { LUGARES as DE_AVISOS } from '~/routes/piezas/avisos-estado'; export { LUGARES as DE_CATALOGO } from '~/routes/piezas/catalogo-estado'; export { LUGARES as DE_APARIENCIA } from '~/routes/piezas/apariencia-lugares'; export { LUGARES as DE_FRECUENTES } from '~/routes/piezas/frecuentes-lugares'
    import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'; import Cajas from '~/routes/cajas'; import Mapa from '~/routes/salon'; import Estaciones from '~/routes/estaciones'; import Ventas from '~/routes/ventas-y-cobro'; import Personas from '~/routes/personas'; import Datos from '~/routes/datos'; import Avisos from '~/routes/avisos'; import Catalogo from '~/routes/catalogo'; import Apariencia from '~/routes/apariencia'; import Frecuentes from '~/routes/frecuentes'; import { equipo } from '~/data/personal'; import { entrar } from '~/site/persona'
    export const PANTALLAS = { cajas: () => renderToStaticMarkup(createElement(Cajas)), 'mapa-de-mesas': () => renderToStaticMarkup(createElement(Mapa)), estaciones: () => renderToStaticMarkup(createElement(Estaciones)), 'ventas-y-cobro': () => renderToStaticMarkup(createElement(Ventas)), personas: () => renderToStaticMarkup(createElement(Personas)), datos: () => renderToStaticMarkup(createElement(Datos)), avisos: () => renderToStaticMarkup(createElement(Avisos)), catalogo: () => renderToStaticMarkup(createElement(Catalogo)), apariencia: () => renderToStaticMarkup(createElement(Apariencia)), frecuentes: () => (entrar(equipo().find((p) => p.rol === 'duena')!), renderToStaticMarkup(createElement(Frecuentes))) }`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [enTexto], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
after(() => rm(dir, { recursive: true, force: true }))
/** Volver a cargar la página: el código entero otra vez, con lo que haya guardado. */
const recarga = async () => (m = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`))
beforeEach(async () => {
  cajon.clear()
  enTelefono = false
  await recarga()
})

// ── Buscar en lo dibujado: lo justo para los selectores de `LUGARES` ──
const SUELTAS = new Set(['input', 'img', 'br', 'hr'])
function arbol(html) {
  const raiz = { hijos: [], texto: '' }
  let aqui = raiz
  for (const [, cierra, tag, atributos, solo, texto] of html.replace(/<style.*?<\/style>/gs, '').matchAll(/<(\/?)([\w-]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g)) {
    if (texto !== undefined) for (let n = aqui; n; n = n.madre) n.texto += texto
    else if (cierra) aqui = aqui.madre
    else {
      const n = { tag, madre: aqui, hijos: [], texto: '', at: Object.fromEntries([...atributos.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)].map((a) => [a[1], a[2] ?? ''])) }
      aqui.hijos.push(n)
      if (!solo && !SUELTAS.has(tag)) aqui = n
    }
  }
  assert.equal(aqui, raiz, 'el dibujo cierra todo lo que abre')
  return raiz
}
const es = (n, simple) =>
  simple.match(/\.[\w-]+|\[[^\]]+\]|:first-child|^[\w-]+/g).every((x) => {
    if (x === ':first-child') return n.madre?.hijos[0] === n
    if (x[0] === '.') return (n.at?.class ?? '').split(' ').includes(x.slice(1))
    if (x[0] !== '[') return n.tag === x
    const [clave, valor] = x.slice(1, -1).split('=')
    return n.at !== undefined && clave in n.at && (valor === undefined || n.at[clave] === valor.replaceAll('"', ''))
  })
function cumple(n, partes) {
  const [ultima, ...antes] = partes
  if (!es(n, ultima)) return false
  if (!antes.length) return true
  if (antes[0] === '>') return n.madre !== undefined && cumple(n.madre, antes.slice(1))
  for (let a = n.madre; a; a = a.madre) if (cumple(a, antes)) return true
  return false
}
function halla(html, selector) {
  const opciones = selector.split(',').map((s) => s.trim().split(/\s+/).reverse())
  const busca = (n) => (opciones.some((o) => cumple(n, o)) ? n : n.hijos.reduce((ya, h) => ya ?? busca(h), undefined))
  return busca(arbol(html))
}
const raizDe = (n) => (n.madre ? raizDe(n.madre) : n)
const conId = (n, id) => (n.at?.id === id ? n : n.hijos.reduce((ya, h) => ya ?? conId(h, id), undefined))
/** Su nombre: el suyo, lo que dice o, si no dice nada, el texto que lo nombra. */
const seLlama = (n) => n && (n.at['aria-label'] ?? (n.texto || (n.at['aria-labelledby'] && conId(raizDe(n), n.at['aria-labelledby'])?.texto) || ''))

/** Buscar, tocar el resultado y ver la pantalla a la que se llega. */
function llega(lugar, pantalla, de = 'configuracion') {
  m.ponerRuta(de)
  m.pedirLugar(lugar)
  m.ponerRuta(pantalla)
  return m.PANTALLAS[pantalla]()
}
const pantallaDe = (a) => m.SECCIONES.find((s) => s.id === a.seccion).pantalla
const lugaresDe = (pantalla) => ({ cajas: m.DE_CAJAS, 'mapa-de-mesas': m.DEL_MAPA, estaciones: m.DE_COCINA, 'ventas-y-cobro': m.DE_VENTAS, personas: m.DE_PERSONAS, datos: m.DE_DATOS, avisos: m.DE_AVISOS, catalogo: m.DE_CATALOGO, apariencia: m.DE_APARIENCIA, frecuentes: m.DE_FRECUENTES })[pantalla]
const focoDe = (pantalla, lugar) => (pantalla === 'mapa-de-mesas' ? m.DEL_MAPA[lugar] : lugaresDe(pantalla)[lugar].foco)
const titulo = (html) => halla(html, 'h1').texto

/** Lo que hay en cada lugar, con las cuatro cajas de muestra: en la computadora y, si es otro, en el teléfono. */
const HAY = {
  monto: '$2,000', cajas: 'Caben hasta cuatro', colores: /^(Verde|Naranja|Amarillo|Azul|Rosa|Morado|Celeste|Olivo)$/, retiros: '$500', pagan: 'Quién le paga a proveedores con dinero de la caja', cancela: 'Quién cancela lo que ya se mandó a cocina',
  cocina: 'Parte de la propina para cocina', comision: 'Comisión de la terminal, por ciento', sale: 'En qué sale el corte', aCiegas: 'Contar sin ver cuánto debe haber', mesas: 'Añadir mesa', pisos: /^(Piso|Agregar un piso)$/, secciones: /^(Salón|Cambiar el nombre: Salón)/,
  estaciones: 'Añadir estación', tiempos: 'Se atrasa a los', voz: 'No suena', vista: 'Apagada',
  compra: 'Añadir lo que compras', merma: 'Añadir motivo', cancelar: 'Añadir motivo', rebaja: 'Añadir motivo', aviso: '2 días', agotado: 'Lo que se acaba sale de la carta',
  'mesa-llama': /^Una mesa llama/, 'platillo-listo': /^Platillo listo/, 'insumo-acaba': /^Se acaba/, 'corte-falta': /^Falta dinero/, 'como-suena': 'Seda', 'sonido-del-cliente': 'Que suene en el celular del cliente', 'cada-sonido': /^Tocar un botón/, 'mis-sonidos': 'Copiar mis sonidos',
  exportar: /^La carta/, respaldo: /^Todo/, importar: '', ceros: 'Escribe el nombre del negocio para dejar en ceros',
  'persona-nueva': '¿Cómo se llama?', puesto: /^Maydana Herrera/, pin: /^Maydana Herrera/,
  propina: '10 %', ofrecidas: 'Propina de 10 por ciento', elige: 'Quién elige la propina', descuento: 'Hasta cuánto descuenta el mesero sin PIN', cobran: 'Sí, en su nombre', formas: 'Efectivo', billetes: 'Anotar billetes al cobrar', dividir: 'Cómo empieza al dividir la cuenta', iva: 'Tus cuentas llevan IVA',
  paleta: 'Cada pantalla con el suyo', tarjetas: 'Vidrio', fondo: 'Malla', numeros: 'Delgada', movimiento: 'Normal',
  'frecuente-cara': /Cristal$/, 'frecuente-reglas': 'Por visitas', 'frecuente-cobrar': 'Ofrecerla al cobrar', 'frecuente-va': 'Lo que ha pasado',
}

test('todo lo del buscador existe: su sección, su papel, su renglón, su parte del panel y su lugar', () => {
  const ids = [...m.SECCIONES.map((s) => s.id), ...m.AJUSTES.map((a) => a.id)]
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], 'cada uno con su id')
  const panel = new Set(m.DEL_PANEL.map((s) => s.id))
  for (const a of m.AJUSTES) {
    const s = m.SECCIONES.find((x) => x.id === a.seccion)
    assert.ok(s?.abrir, `${a.id}: su sección está construida`)
    if (s.pantalla) assert.ok(m.RUTAS[s.pantalla], `${a.id}: su pantalla`)
    if (a.panel || !s.pantalla) assert.ok(a.prende || panel.has(a.panel), `${a.id}: su parte del panel`)
    if (a.papel) assert.ok(m.PAPEL_TIENE[a.papel], `${a.id}: su papel`)
    if (a.prende && a.prende !== 'noche') assert.ok(m.PAPEL_TIENE[a.prende.papel].includes(a.prende.renglon), `${a.id}: su renglón`)
    if (a.lugar) assert.ok(a.lugar in lugaresDe(s.pantalla), `${a.id}: su lugar es de esa pantalla`)
  }
  for (const pantalla of Object.keys(m.PANTALLAS)) {
    // El que se prende en el buscador o abre el panel no va a la pantalla. «Cobro con terminal» sólo existe con el motor.
    const suyos = m.AJUSTES.filter((a) => pantallaDe(a) === pantalla && !a.prende && !a.panel)
    assert.deepEqual(suyos.map((a) => a.lugar).sort(), Object.keys(lugaresDe(pantalla)).filter((l) => l !== 'terminal').sort(), `${pantalla}: cada ajuste a su lugar, y ninguno sin ajuste`)
  }
})

for (const donde of ['la computadora', 'el teléfono'])
  test(`en ${donde}, cada resultado llega a su control`, () => {
    enTelefono = donde === 'el teléfono'
    for (const a of m.AJUSTES.filter((x) => x.lugar)) {
      const pantalla = pantallaDe(a)
      const hay = seLlama(halla(llega(a.lugar, pantalla), focoDe(pantalla, a.lugar)))
      assert.ok(typeof HAY[a.lugar] === 'string' ? hay === HAY[a.lugar] : HAY[a.lugar].test(hay), `${a.id}: ${hay}`)
    }
  })

test('el lugar se usa una vez: después se entra por la entrada de siempre', () => {
  assert.equal(titulo(llega('comision', 'cajas')), 'Retiros y corte')
  assert.equal(titulo(m.PANTALLAS.cajas()), 'Cajas')
  // Otro ajuste, sin lugar.
  assert.equal(titulo(llega(null, 'cajas')), 'Cajas')
})

test('si a medio camino se fueron a otra pantalla, el lugar ya no cuenta', () => {
  m.ponerRuta('configuracion')
  m.pedirLugar('comision')
  assert.equal(titulo(llega('comision', 'cajas', 'mesas')), 'Cajas')
})

test('un lugar que no es de esa pantalla, o que ya no está, abre la pantalla completa', async () => {
  assert.equal(titulo(llega('pisos', 'cajas')), 'Cajas')
  assert.equal(titulo(llega('comision', 'mapa-de-mesas')), 'Mapa de mesas')
  const { cajas, montoCentavos, reglas } = m.cajasVivas()
  cajon.set('morphiqpos-cajas', JSON.stringify({ cajas: cajas.slice(0, 1), montoCentavos, reglas, quitadas: [] }))
  await recarga()
  assert.equal(m.cajasVivas().cajas.length, 1)
  for (const lugar of Object.keys(m.DE_CAJAS)) assert.ok(halla(llega(lugar, 'cajas'), m.DE_CAJAS[lugar].foco), `con una sola caja: ${lugar}`)
  assert.equal(seLlama(halla(llega('cajas', 'cajas'), m.DE_CAJAS.cajas.foco)), 'Añadir caja')
})

test('se encuentran con las palabras de la gente', () => {
  const da = (q) => m.buscarAjustes(q, m.SECCIONES.filter((s) => s.abrir)).map((a) => a.id)
  const PIDEN = {
    'caja-monto': ['monto para abrir', 'abrir caja', 'fondo de caja', 'morralla', 'feria', 'cambio', 'cuánto dinero en la caja'],
    'caja-nueva': ['agregar caja', 'quitar caja', 'otra caja', 'nueva caja', 'segunda caja', 'borrar caja'],
    'caja-color': ['color de la caja', 'colores de caja', 'nombre de la caja', 'renombrar caja'],
    retiros: ['retiro', 'retiros con PIN', 'sacar dinero de la caja', 'retirar efectivo'],
    proveedores: ['proveedor', 'pagar a proveedores'],
    cancelar: ['cancelar platillo', 'cancelar enviado'],
    'propina-cocina': ['propina', 'propina de cocina', 'repartir propina'],
    comision: ['comisión', 'comision terminal', 'comisión de la tarjeta', 'comisión del banco'],
    propina: ['propina', 'porcentaje de propina', 'propina automática'],
    propinas: ['propinas', 'opciones de propina', 'propina sugerida'],
    'propina-elige': ['quién elige la propina', 'el cliente elige propina'],
    descuento: ['descuento', 'descuentos', 'tope de descuento', 'descuento sin PIN', 'descuento del mesero'],
    cobran: ['quién cobra', 'mesero cobra', 'cobrar'],
    formas: ['forma de pago', 'transferencia', 'pago con tarjeta', 'efectivo', 'spei'],
    billetes: ['cambio', 'anotar billetes', 'monedas', 'billetes recibidos'],
    dividir: ['dividir cuenta', 'partir la cuenta', 'cuentas separadas', 'partes iguales'],
    iva: ['IVA', 'iva', 'quitar iva', 'impuesto', 'iva de frontera', '16'],
    'compra-trae': ['kilos', 'cuánto trae', 'costal', 'conversión'],
    'motivos-merma': ['merma', 'se echó a perder'],
    'motivos-cancelar': ['motivos cancelar', 'por qué cancelar'],
    'motivos-rebaja': ['motivo descuento', 'motivos cortesía'],
    'aviso-acaba': ['mínimo', 'se acaba', 'queda poco'],
    agotado: ['agotado'],
    sonido: ['volumen', 'campana', 'sonido', 'familia seda'],
    'cada-sonido': ['cambiar sonidos', 'elegir sonido', 'sonido del cobro', 'efectos', 'personalizar sonidos', 'sonidos del video'],
    'mis-sonidos': ['copiar sonidos', 'pegar sonidos', 'mandar mis sonidos'],
    'sonido-cliente': ['sonido del cliente', 'sonido en el celular'],
    'aviso-mesa': ['mesa llama', 'llamar mesero'],
    'aviso-listo': ['platillo listo'],
    'aviso-insumo': ['notificación insumo'],
    'aviso-corte': ['faltante'],
    'corte-sin-ver': ['contar sin ver', 'corte a ciegas', 'conteo del cajón'],
    exportar: ['exportar', 'sacar clientes'],
    importar: ['importar', 'subir menú'],
    respaldo: ['copia seguridad'],
    ceros: ['borrar ventas prueba', 'reiniciar'],
    'persona-nueva': ['añadir persona', 'nuevo mesero', 'contratar', 'empleado nuevo'],
    'persona-pin': ['pin', 'olvidó su pin', 'cambiar pin', 'contraseña'],
    'persona-puesto': ['permisos', 'puesto', 'gerente', 'dar de baja'],
    'corte-sale': ['papel del corte', 'corte en pdf', 'imprimir corte'],
    mesas: ['mesa nueva', 'agregar mesa', 'quitar mesas', 'mover mesa', 'número de mesa'],
    pisos: ['piso', 'pisos', 'segundo piso', 'planta alta', 'nuevo piso'],
    secciones: ['terraza', 'zona', 'zonas', 'patio', 'sección', 'cerrar terraza'],
    estaciones: ['estación', 'estaciones', 'nueva estación', 'parrilla', 'quién prepara'],
    'minutos-cocina': ['minutos', 'comanda atrasada', 'cuándo se atrasa', 'meta de cocina'],
    'voz-cocina': ['voz', 'leer comandas', 'voz alta', 'sonido de cocina'],
    paleta: ['colores del negocio', 'paleta', 'tema'],
    tarjetas: ['tarjetas', 'vidrio', 'transparencia'],
    fondo: ['fondo', 'color del fondo'],
    cifras: ['números', 'letra', 'estilo de las cifras'],
    movimiento: ['movimiento', 'animaciones', 'calma'],
    'vista-cocina': ['vista por estación', 'vista de cocina', 'comandas en papel'],
    frecuente: ['cliente frecuente', 'lealtad', 'tarjeta de sellos', 'wallet'],
    'frecuente-reglas': ['visitas', 'puntos', 'premios', 'canjear'],
    'frecuente-cobrar': ['sumar puntos', 'tarjeta al cobrar'],
    'frecuente-va': ['clientes vuelven', 'regresan'],
  }
  assert.deepEqual(Object.keys(PIDEN).sort(), m.AJUSTES.filter((a) => a.lugar).map((a) => a.id).sort())
  for (const [id, pedidos] of Object.entries(PIDEN)) for (const q of pedidos) assert.ok(da(q).includes(id), `«${q}» da ${da(q).join(', ') || 'nada'}`)
  for (const [q, id] of [['comisión', 'comision'], ['piso', 'pisos'], ['terraza', 'secciones'], ['zona', 'secciones'], ['papel del corte', 'corte-sale'], ['mesa nueva', 'mesas'], ['voz alta', 'voz-cocina'], ['dividir', 'dividir'], ['spei', 'formas'], ['quién cobra', 'cobran']]) assert.deepEqual(da(q), [id], `«${q}», y nada más`)
  assert.deepEqual(da('estación'), ['estaciones', 'vista-cocina'], 'primero cuáles hay; luego cómo se ven')
})
