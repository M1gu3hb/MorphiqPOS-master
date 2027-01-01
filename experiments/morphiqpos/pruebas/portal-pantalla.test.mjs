// El portal en pantalla. Los cuatro diseños hacen exactamente lo mismo: la misma lista de pruebas corre sobre cada uno, dibujado
// en texto y sin navegador. Corre con `npm test`.
import assert from 'node:assert/strict'
import { access, mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const [SRC, SITIO] = [path.join(AQUI, '..', 'src'), path.join(AQUI, '..', '..', '..', 'site')]
const DISENOS = ['color', 'impresa', 'grande', 'barra']
let dir, m
const pedidas = []
before(async () => {
  // Lo justo de navegador para traer la hoja de un diseño.
  globalThis.document = { createElement: () => ({ remove() {} }), head: { append: (l) => (pedidas.push(l.href), queueMicrotask(() => l.onload())) } }
  dir = await mkdtemp(path.join(os.tmpdir(), 'portal-pantalla-'))
  const contents = `import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server'
    import { Portal } from '~/portal/portal'; import { Cuenta } from '~/portal/cuenta'; import { LaMesa } from '~/portal/la-mesa'; import { HojaPlatillo } from '~/portal/platillo'; import { Buscar } from '~/portal/buscar'
    import { CASOS, puertaDeCaso } from '~/portal/datos/casos'; import { comoPide } from '~/portal/datos/muestra'; import { estiloDe } from '~/portal/estilos'
    export * from '~/portal/trae'; export * from '~/portal/estilos'; export { CASOS } from '~/portal/datos/casos'; export { guardadoDe } from '~/portal/datos/muestra'
    const nada = () => {}
    const listas = new Map()
    // Cada caso se abre una vez y ya sentado: aquí nadie lo cambia.
    export const abre = () => Promise.all(CASOS.map(async (c) => { const p = puertaDeCaso(c); await p.lista; listas.set(c, p) }))
    export const puerta = (caso, q = '') => comoPide(listas.get(caso), new URLSearchParams(q))
    export const pinta = (caso, q, tema = 'light') => renderToStaticMarkup(createElement(Portal, { puerta: puerta(caso, q), tema }))
    export const llamado = (nombre, q) => { const p = puerta('normal', q); const foto = { ...p.foto(), negocio: { ...p.foto().negocio, nombre, logo: null } }; return renderToStaticMarkup(createElement(Portal, { puerta: { ...p, foto: () => foto }, tema: 'light' })) }
    const con = (C, caso, q, mas) => { const foto = puerta(caso, q).foto(); return renderToStaticMarkup(createElement(C, { foto, estilo: estiloDe(foto.guardado), dicho: null, alCerrar: nada, alPedir: nada, alQuitar: nada, alNombrar: nada, alVerMesa: nada, alSumar: nada, alAbrir: nada, ...mas(foto) })) }
    export const mesa = (caso, q, fallo = false) => con(LaMesa, caso, q, () => ({ fallo }))
    export const cuenta = (caso, q, puede) => con(Cuenta, caso, q, (f) => ({ foto: { ...f, puede: { ...f.puede, ...puede } } }))
    export const hoja = (caso, id, q) => con(HojaPlatillo, caso, q, (f) => ({ p: f.carta.find((p) => p.id === id) }))
    export const buscar = (caso, q) => con(Buscar, caso, q, (f) => ({ secciones: [{ id: 'entradas', nombre: 'Entradas', platillos: f.carta.filter((p) => p.categoria === 'entradas') }] }))`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, jsx: 'automatic', logLevel: 'error', define: { __LOGOS__: '[]', __MOTOR__: 'false', 'process.env.NODE_ENV': '"production"' }, banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
  await m.abre()
})
after(async () => {
  delete globalThis.document
  await rm(dir, { recursive: true, force: true })
})

const cuantos = (html, que) => html.split(que).length - 1
const texto = (html) => html.replace(/<style>.*?<\/style>/gs, '').replace(/<[^>]+>/g, '\n').replace(/\n+/g, '\n')

test('mientras un diseño no llega se ve «A color», con lo que es del negocio', () => {
  const h = m.pinta('normal', 'diseno=barra&saludo=Pasen&sin=precios')
  assert.match(h, /data-diseno="color"/)
  assert.match(h, /Pasen/)
  assert.doesNotMatch(texto(h), /\$/)
})

for (const d of DISENOS) {
  const q = `diseno=${d}`
  test(`«${d}»: el nombre del negocio sale completo, y el largo lo dice para que su hoja lo acomode`, () => {
    const suyo = (nombre) => m.llamado(nombre, q).match(/<h1 class="p-casa"[^>]*>[^<]*/)[0]
    assert.match(suyo('Tepalcate'), /^(?!.*data-largo).*>Tepalcate$/)
    // El punto va pegado a la palabra de antes: ningún renglón empieza con él.
    assert.match(suyo('Tepalcate · Cocina mexicana'), /data-largo="dos".*>Tepalcate\u00a0· Cocina mexicana$/)
    assert.match(suyo('La Parroquia de San Miguel y sus Antojos'), /data-largo="mas".*>La Parroquia de San Miguel y sus Antojos$/)
  })
  test(`«${d}» trae sólo lo suyo`, async () => {
    pedidas.length = 0
    assert.equal(await m.traeDiseno(d), true)
    assert.deepEqual(pedidas, d === 'color' ? [] : [`/morphiqpos/css/portal-${d}.css`])
    assert.match(m.pinta('normal', q), new RegExp(`data-diseno="${d}"`))
  })
  test(`«${d}»: cada platillo se abre y se suma, con su precio, y se ve de quién es`, () => {
    const h = m.pinta('normal', q)
    const carta = m.puerta('normal').foto().carta
    assert.equal(cuantos(h, 'class="p-abre"'), carta.length)
    for (const p of carta) assert.ok(h.includes(p.nombre), p.nombre)
    assert.equal(cuantos(h, 'class="p-mas"'), carta.filter((p) => !p.agotado).length)
    assert.match(h, /aria-label="Ya lo pidió: /)
    assert.match(h, /llevas 1, sumar otro/)
    assert.match(texto(h), /\$142/)
  })
  test(`«${d}»: llamar, su mesa y la cuenta, siempre a la mano`, () => {
    const h = m.pinta('normal', q)
    for (const x of ['Llamar a tu mesero', '8 platillos', 'Cuenta', 'Mesa 5']) assert.ok(h.includes(x), x)
    assert.equal(cuantos(h, 'role="status"'), 1)
  })
  test(`«${d}»: sólo ver la carta no ofrece pedir`, () => {
    const h = m.pinta('solo-ver', q)
    assert.equal(cuantos(h, 'class="p-mas"'), 0)
    assert.doesNotMatch(h, /p-pedido/)
    assert.ok(cuantos(h, 'class="p-abre"') > 20)
  })
  test(`«${d}»: los casos difíciles dicen qué pasa y qué hacer`, () => {
    const dice = { esperando: /mesa/i, cerrada: /mesa/i, 'codigo-viejo': /código/i, apagado: /mesero/i, 'sin-red': /internet/i, vaciado: /./, pagada: /¿Cómo estuvo\?/ }
    for (const [caso, que] of Object.entries(dice)) assert.match(texto(m.pinta(caso, q)), que, caso)
    assert.match(m.pinta('cargando', q), /Trayendo la carta/)
    assert.doesNotMatch(m.pinta('cargando', q), /p-abre/)
  })
  test(`«${d}»: ningún caso se rompe, de día ni de noche`, () => {
    for (const caso of m.CASOS) for (const tema of ['light', 'dark']) assert.doesNotMatch(texto(m.pinta(caso, q, tema)), /undefined|NaN|\[object/, `${caso} ${tema}`)
  })
  test(`«${d}»: el nombre larguísimo y el precio de siete cifras van completos`, () => {
    const h = texto(m.pinta('largo', q))
    assert.match(h, /mole de olla de la abuela/)
    assert.match(h, /\$1,284,500/)
  })
  test(`«${d}»: el negocio manda en lo que se ve`, () => {
    const h = m.pinta('normal', `${q}&con=fotos,buscar,masPedido&sin=precios,quienPidio&saludo=Pasen&portada=/x.webp&orden=bebidas&fuera=tacos`)
    assert.doesNotMatch(texto(h), /\$/)
    assert.doesNotMatch(h, /Ya lo pidió/)
    assert.doesNotMatch(h, /<section[^>]* data-categoria="tacos"/)
    assert.match(h, /Pasen/)
    assert.match(h, /src="\/x\.webp"/)
    assert.match(h, /guacamole-480\.webp/)
    assert.match(h, /Buscar/)
    assert.ok(h.indexOf('Agua de jamaica') < h.indexOf('Guacamole'))
    const sin = m.pinta('normal', `${q}&sin=fotos,buscar,descripciones,masPedido,marcas`)
    assert.doesNotMatch(sin, /\.webp|Buscar|Lo más pedido|Con chicharrón/)
  })
  test(`«${d}»: con «De noche» va oscuro aunque el teléfono esté en claro`, () => {
    assert.match(m.pinta('normal', `${q}&fondo=noche`), /class="p-tema" data-theme="dark"/)
  })
  test(`«${d}»: la mesa, la cuenta, el platillo y buscar salen con su estilo`, () => {
    assert.match(m.mesa('normal', q), /Pedir 8 platillos/)
    assert.match(m.cuenta('listo', q), /Pedir la cuenta/)
    assert.match(m.hoja('normal', 'ribeye', q), /Término/)
    assert.match(m.buscar('normal', q), /type="search"/)
  })
}

test('en la mesa, quitar es un botón y el precio de cada platillo sigue a la vista', () => {
  // Los renglones de cada quien, sin el dibujo de la mesa (que también dice cuál silla es la mía).
  const deQuien = m.mesa('normal').split('<section').filter((s) => s.includes('<li>')).map((s) => ({ yo: s.includes('data-yo'), renglones: s.split('<li>').slice(1).map((r) => r.split('</li>')[0]) }))
  assert.deepEqual(deQuien.map((x) => [x.yo, x.renglones.length]), [[true, 2], [false, 2], [false, 2], [false, 1]])
  for (const { yo, renglones } of deQuien)
    for (const r of renglones) {
      assert.match(texto(r), /\$\d/)
      assert.equal(/class="p-quita" aria-label="Quitar/.test(r), yo)
    }
  assert.doesNotMatch(m.mesa('encurso'), /p-quita/)
})
test('lo que no salió se puede reintentar', () => {
  assert.match(m.mesa('normal', '', true), /Volver a intentar/)
})
test('la propina empieza sin elegir', () => {
  const h = m.cuenta('listo')
  assert.equal(cuantos(h, 'aria-checked="true"'), 0)
  assert.match(h, /Otra/)
  assert.match(m.cuenta('cuenta'), /Cuenta pedida/)
})
test('la propina que ya eligieron sigue en su cuenta aunque el negocio la apague; sin elegir, no se ofrece', () => {
  const total = (h) => texto(h).match(/Propina 15 %|\$[\d,.]+/g)
  assert.ok(total(m.cuenta('cuenta')).includes('Propina 15 %'))
  assert.deepEqual(total(m.cuenta('cuenta', '', { propina: false })), total(m.cuenta('cuenta')))
  assert.doesNotMatch(m.cuenta('listo', '', { propina: false }), /Propina/)
  assert.match(texto(m.cuenta('listo', '', { porcentajes: [12, 18, 25] })), /12 %[^]*18 %[^]*25 %/)
})
test('una foto siempre va con su crédito', () => {
  const h = m.hoja('normal', 'guacamole', 'con=fotos')
  assert.match(h, /Foto: Bernard DUPONT, CC BY-SA 2\.0/)
  assert.doesNotMatch(m.hoja('normal', 'guacamole'), /Foto:|\.webp/)
  assert.equal(m.puerta('normal').foto().carta.filter((p) => p.foto).length, 14)
  for (const p of m.puerta('normal').foto().carta) if (p.foto) assert.ok(p.foto.credito.autor && p.foto.credito.licencia && /^https:\/\/commons\.wikimedia\.org\//.test(p.foto.credito.fuente), p.id)
})
test('las fotos y las letras que se nombran existen, y cada letra con su licencia', async () => {
  for (const p of m.puerta('normal').foto().carta) if (p.foto) for (const k of ['chica', 'grande', 'dia', 'noche']) await access(path.join(AQUI, '..', p.foto[k].replace('/morphiqpos/', '')))
  for (const l of Object.values(m.LETRAS)) for (const a of l.archivos) {
    await access(path.join(SITIO, a.src))
    assert.match(await readFile(path.join(SITIO, a.src.replace(/(-\d+)?\.woff2$/, '$1-OFL.txt')), 'utf8'), /SIL Open Font License/i)
  }
})
test('la dirección de prueba pasa por el mismo lector: lo raro se ignora', () => {
  assert.deepEqual(m.guardadoDe(new URLSearchParams('diseno=otro&letra=comic&color=zzz&portada=javascript:alert(1)')), { diseno: 'color', cambios: {} })
  assert.deepEqual(m.guardadoDe(new URLSearchParams('diseno=grande&color=FFD400&sin=precios')), { diseno: 'grande', cambios: { color: { de: 'suyo', hex: '#ffd400' }, ve: { precios: false } } })
})

test('el teléfono dice que lo tienen sólo cuando el punto de venta lo recibió', () => {
  const dice = (caso) => texto(m.mesa(caso) + m.pinta(caso))
  assert.match(dice('enviando'), /Avisando a tu mesero/)
  assert.doesNotMatch(dice('enviando'), /ya tiene su pedido/)
  assert.match(dice('tarda'), /Todavía no le llega a tu mesero\. Hazle una seña/)
  assert.match(dice('pedido'), /ya tiene su pedido/)
  assert.match(texto(m.cuenta('enviando')), /entra a la cuenta cuando lo confirmen/)
  assert.doesNotMatch(m.cuenta('enviando'), /Pedir la cuenta/)
})

test('lo que cambió en el restaurante se dice, y no se quita callado', () => {
  for (const donde of ['pinta', 'mesa', 'cuenta']) assert.match(texto(m[donde]('mudada')), /Ahora están en la mesa 12/, donde)
  assert.match(texto(m.pinta('sin-confirmar')), /Nadie alcanzó a confirmar su pedido/)
  assert.match(texto(m.pinta('acabo')), /Ya no hay Flan/)
  const mesa = texto(m.mesa('acabo'))
  assert.match(mesa, /Rib eye[^]*Ya no hay\. No se pide\./, 'lo que se acabó sigue a la vista')
  assert.match(mesa, /costaba \$118/)
  assert.match(mesa, /Pedir 7 platillos/, 'y no cuenta en lo que se pide')
  assert.match(texto(m.pinta('se-fueron')), /Esta cuenta ya se cerró\nLee otra vez el código de tu mesa\./)
  assert.match(texto(m.pinta('codigo-viejo')), /Este código ya se cambió\nPide el de tu mesa\./)
})

test('con una parte pagada, la cuenta dice lo que falta', () => {
  assert.match(texto(m.cuenta('a-medias')), /Cuenta\n\$1,601\nPagado\n\$715\nPropina\n\$132\.90\nFalta\n\$1,018\.90/)
  assert.doesNotMatch(texto(m.cuenta('a-medias')), /Mejor la dejo|tú dices/, 'la propina ya se decidió al cobrar la primera')
  assert.doesNotMatch(texto(m.cuenta('listo')), /Pagado|Falta/)
})

test('al calificar no se promete quién lo lee', () => {
  assert.doesNotMatch(texto(m.pinta('pagada')), /encargado/i)
})
