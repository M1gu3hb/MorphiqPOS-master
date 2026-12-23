// El negocio: lo que se escribe se guarda, se deshace y sale en el ticket; el letrero nunca corta el nombre y el logo se
// ve sobre claro, sobre oscuro y en una tinta. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { setTimeout as espera } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const CLAVE = 'morphiqpos-negocio'
/** Lo que tarda en guardarse solo, con aire. */
const GUARDA = 520
const disco = new Map()
let lleno = false
/** Lo más que cabe en un dato: para que un logo no quepa y lo demás sí. */
let cabe = Infinity
const LOGO = { claro: 'data:image/webp;base64,AAAA', oscuro: 'data:image/webp;base64,AAAA', tinta: 'data:image/png;base64,AAAA', forma: 4, formaTinta: 4, seLee: true }
let dir, m
before(async () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => disco.get(k) ?? null, removeItem: (k) => void disco.delete(k), setItem: (k, v) => { if (lleno || v.length > cabe) throw new Error('QuotaExceededError'); disco.set(k, String(v)) } } })
  dir = await mkdtemp(path.join(os.tmpdir(), 'negocio-'))
  const contents = `export * from '~/data/papel'; export * from '~/data/negocio'; export { NEGOCIO } from '~/data/restaurante'; export * from '~/ui/papeles'; export { cambiarNegocio, comoEsta, cuidaNombre, dejarSoloElNombre, deshacerNegocio } from '~/site/negocio-vivo'; export * from '~/site/logo-negocio'; export { anchoDeLogo, logoDePapel } from '~/ui/imagenes-papel'; export { codificar } from '~/ui/escpos'; export { calleYNumero, enDos, enLaPuerta, pintaLetrero } from '~/maqueta/pintado'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, define: { 'process.env.NODE_ENV': '"test"' }, logLevel: 'error', plugins: [{ name: 'crudo', setup(b) { b.onResolve({ filter: /^raw:|\?raw$/ }, (a) => ({ path: a.path, namespace: 'crudo' })); b.onLoad({ filter: /.*/, namespace: 'crudo' }, () => ({ contents: 'export default ""' })) } }] })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
})
after(() => rm(dir, { recursive: true, force: true }))
beforeEach(() => {
  lleno = false
  cabe = Infinity
  m.ponerNegocio(m.NEGOCIO_DE_FABRICA)
  m.ponerAjustesPapel(m.DE_FABRICA)
})

const textos = (partes) => partes.filter((p) => 'texto' in p).map((p) => p.texto)
const deTicket = () => m.partesDeTicket(m.ticketDeMuestra())

// ── Los datos ──
test('el RFC queda en mayúsculas y sin guiones, y el teléfono sin letras', () => {
  assert.equal(m.escrito('rfc', 'abc-010101 ab1zz'), 'ABC010101AB1Z')
  assert.equal(m.escrito('rfc', 'ñ&a010101ab1'), 'Ñ&A010101AB1')
  assert.equal(m.escrito('telefono', '(222) 555-0118 hola'), '(222) 555-0118 ')
  assert.equal(m.escrito('nombre', 'La\nLumbre'), 'La Lumbre')
  assert.equal(m.escrito('correo', ' hola @fonda.mx '), 'hola@fonda.mx')
})
test('hasta la primera coma es la calle; lo demás, la zona', () => {
  assert.deepEqual(m.partesDeDomicilio('Reforma 24 , Centro,, Puebla'), { calle: 'Reforma 24', zona: 'Centro, Puebla' })
  assert.equal(m.domicilioLimpio('Reforma 24, , '), 'Reforma 24')
  assert.deepEqual(m.partesDeDomicilio(''), { calle: '', zona: '' })
})
test('lo guardado que no sirve vuelve a lo de fábrica', () => {
  const n = m.leerNegocio({ nombre: '   ', domicilio: 7, metaDia: 1.5, cambioDia: 99, propio: 'sí' }, { claro: 'https://otro.sitio/logo.png' })
  assert.deepEqual(n, { ...m.NEGOCIO_DE_FABRICA, cambioDia: 9 })
  assert.equal(m.leerNegocio({ metaDia: 90_000_000_000 }).metaDia, m.META.max)
})
test('sólo se aceptan logos que viajan dentro', () => {
  const bueno = { claro: 'data:image/webp;base64,AAAA', oscuro: 'data:image/png;base64,AAAA', tinta: 'data:image/png;base64,AAAA', forma: 2, formaTinta: 1, seLee: false }
  const { seLee: _, ...deAntes } = bueno
  assert.equal(m.leerLogo(deAntes).seLee, true, 'uno guardado antes de revisarlo')
  assert.deepEqual(m.leerLogo(bueno), bueno)
  assert.equal(m.leerLogo({ ...bueno, tinta: 'data:image/svg+xml;base64,AAAA' }), null)
  assert.equal(m.leerLogo({ ...bueno, forma: 0 }), null)
})
test('un negocio guardado antes de que hubiera correo no estrena el de la muestra', () => {
  const suyo = m.leerNegocio({ nombre: 'Fonda Maíz', propio: true })
  assert.deepEqual([suyo.correo, suyo.horario], ['', ''])
  assert.equal(m.leerNegocio({ metaDia: 7_000_000 }).correo, m.NEGOCIO_DE_FABRICA.correo)
})
test('los papeles guardados antes del correo no lo estrenan si no llevaban los otros datos', () => {
  const con = (ticket, mas = {}) => m.leerAjustesPapel({ fuera: { ticket, precuenta: ticket, comanda: [], corte: [] }, ...mas }).fuera
  assert.deepEqual(con(['direccion', 'telefono', 'rfc']).ticket, ['direccion', 'telefono', 'rfc', 'correo'])
  assert.deepEqual(con(['rfc']).ticket, ['rfc'])
  assert.deepEqual(con(['direccion', 'telefono', 'rfc'], { sabeDelCorreo: true }).ticket, ['direccion', 'telefono', 'rfc'], 'lo dejó a propósito')
  assert.deepEqual(con(['direccion', 'telefono', 'rfc']).corte, [])
})
test('la app dice dónde está con lo que se escribió', () => {
  m.ponerNegocio({ ...m.NEGOCIO_DE_FABRICA, domicilio: 'Reforma 24, Puebla' })
  assert.equal(m.NEGOCIO.sucursal, 'Puebla')
  m.ponerNegocio({ ...m.NEGOCIO_DE_FABRICA, nombre: 'Fonda Maíz', domicilio: 'Reforma 24' })
  assert.equal(m.NEGOCIO.sucursal, 'Fonda Maíz', 'sin zona, dice el nombre')
})

// ── Guardar y deshacer ──
test('se guarda solo y avisa hasta que quedó guardado', async () => {
  const avisos = []
  m.cambiarNegocio({ nombre: 'La Lumbre' }, (bien) => avisos.push(bien))
  assert.deepEqual(avisos, [], 'todavía no')
  await espera(GUARDA)
  assert.deepEqual(avisos, [true])
  assert.equal(JSON.parse(disco.get(CLAVE)).nombre, 'La Lumbre')
})
test('si no cabe, lo dice', async () => {
  lleno = true
  const avisos = []
  m.cambiarNegocio({ nombre: 'No Cabe' }, (bien) => avisos.push(bien))
  await espera(GUARDA)
  assert.deepEqual(avisos, [false])
  assert.notEqual(JSON.parse(disco.get(CLAVE) ?? '{}').nombre, 'No Cabe')
})
test('un nombre borrado letra por letra vuelve entero, y mientras tanto no se guarda vacío', async () => {
  m.cambiarNegocio({ nombre: 'La Lumbre' })
  assert.equal(m.cuidaNombre(), false)
  m.cambiarNegocio({ nombre: 'L' })
  await espera(GUARDA)
  m.cambiarNegocio({ nombre: '' })
  await espera(GUARDA)
  assert.equal(JSON.parse(disco.get(CLAVE)).nombre, 'La Lumbre')
  assert.equal(m.cuidaNombre(), true)
  assert.equal(m.negocio().nombre, 'La Lumbre')
  await espera(GUARDA)
})
test('el ticket estrena su cabeza con el primer dato propio, y deshacer la regresa', async () => {
  const antes = m.comoEsta()
  const deSiempre = deTicket()
  m.cambiarNegocio({ metaDia: 7_000_000 })
  assert.deepEqual(deTicket(), deSiempre, 'la meta no toca el ticket')
  m.cambiarNegocio({ telefono: '222 555 0118' })
  assert.ok(textos(deTicket()).includes('Tel. 222 555 0118'))
  assert.ok(textos(deTicket()).includes('Orizaba 118, Roma Norte'))
  m.deshacerNegocio(antes, ['telefono'])
  assert.deepEqual(deTicket(), deSiempre)
  assert.equal(m.negocio().metaDia, 7_000_000, 'lo demás se queda')
  await espera(GUARDA)
})
test('lo que se quite después en «Ticket y folios» se queda quitado', async () => {
  m.cambiarNegocio({ nombre: 'Fonda Maíz' })
  const a = m.ajustesPapel()
  m.ponerAjustesPapel({ ...a, fuera: { ...a.fuera, ticket: ['rfc'] } })
  m.cambiarNegocio({ telefono: '222 555 0118' })
  assert.ok(!textos(deTicket()).some((t) => t.startsWith('RFC')))
  assert.deepEqual(m.cabezaDeMuestra().quitados, ['rfc'])
  assert.ok(textos(m.cabezaDeMuestra().partes).some((t) => t.startsWith('RFC')), 'en «El negocio» se ve, tenue')
  await espera(GUARDA)
})

test('borrar el nombre y salir, sin haber puesto nada, deja el ticket de siempre', async () => {
  const deSiempre = deTicket()
  m.cuidaNombre()
  m.cambiarNegocio({ nombre: '' })
  assert.equal(m.cuidaNombre(), true)
  assert.deepEqual(deTicket(), deSiempre)
  assert.equal(m.negocio().propio, false)
  await espera(GUARDA)
  assert.equal(JSON.parse(disco.get(CLAVE)).propio, false)
})
test('un logo que no cabe no se pone, y lo demás se sigue guardando', async () => {
  const deSiempre = deTicket()
  cabe = 60
  const avisos = []
  m.cambiarNegocio({ logo: LOGO }, (bien) => avisos.push(bien))
  assert.deepEqual(avisos, [false])
  assert.equal(m.negocio().logo, null)
  assert.deepEqual(deTicket(), deSiempre)
  cabe = 400
  m.cambiarNegocio({ telefono: '222 555 0118' }, (bien) => avisos.push(bien))
  await espera(GUARDA)
  assert.deepEqual(avisos, [false, true])
  assert.equal(JSON.parse(disco.get(CLAVE)).telefono, '222 555 0118')
})
test('deshacer un dato no le quita la cabeza al ticket si mientras tanto se puso otro', async () => {
  const antes = m.comoEsta()
  m.cambiarNegocio({ telefono: '222 555 0118' })
  m.cambiarNegocio({ nombre: 'Fonda Maíz' })
  m.deshacerNegocio(antes, ['telefono'])
  assert.equal(m.negocio().telefono, '55 5550 0142')
  assert.deepEqual(deTicket()[0], { tipo: 'nombre', texto: 'Fonda Maíz' })
  await espera(GUARDA)
})

// ── El papel ──
test('el logo del ticket mide según su propia forma, aunque los otros dos sean distintos', () => {
  m.ponerNegocio({ ...m.NEGOCIO_DE_FABRICA, propio: true, logo: { ...LOGO, formaTinta: 1 } })
  assert.equal(m.logoDePapel().ancho, m.anchoDeLogo(1))
  assert.notEqual(m.anchoDeLogo(1), m.anchoDeLogo(4))
})
test('la térmica no imprime «?» en un nombre con acentos de otro idioma', () => {
  const letras = (t, pagina) => Buffer.from(m.codificar(t, pagina)).toString('latin1')
  for (const pagina of ['cp850', 'cp437', 'windows1252']) for (const t of ['La Crêperie', 'Bistrô Zoë', 'CAFÉ À LA CRÈME', 'São João', 'Dvořák']) assert.ok(!letras(t, pagina).includes('?'), `${t} en ${pagina}`)
  assert.equal(letras('Dvořák', 'windows1252'), 'Dvorák')
  assert.deepEqual(m.codificar('ê', 'cp850'), [0x88])
})
test('sin logo el papel dice el nombre; el logo de la marca no sale en otro negocio', () => {
  m.ponerNegocio({ ...m.NEGOCIO_DE_FABRICA, nombre: 'Fonda Maíz', propio: true })
  assert.deepEqual(deTicket()[0], { tipo: 'nombre', texto: 'Fonda Maíz' })
  assert.ok(!deTicket().some((p) => p.tipo === 'logo'))
})
test('en la muestra se ve la cabeza completa aunque no se haya puesto nada', () => {
  const { partes, quitados } = m.cabezaDeMuestra()
  assert.deepEqual(quitados, [])
  assert.deepEqual(textos(partes).slice(0, 4), ['Orizaba 118, Roma Norte', 'Tel. 55 5550 0142', 'hola@example.com', 'RFC XAXX010101000'])
  assert.equal(partes.at(-1).tipo, 'total')
})

test('si el logo ya trae el nombre, el papel no lo repite; si el logo no se imprime, sí lo dice', () => {
  m.ponerNegocio({ ...m.NEGOCIO_DE_FABRICA, nombre: 'Marea Alta', propio: true, logo: LOGO, logoConNombre: true })
  assert.equal(deTicket()[0].tipo, 'logo')
  assert.ok(!deTicket().some((p) => p.tipo === 'nombre'))
  m.dejarSoloElNombre()
  assert.deepEqual(deTicket()[0], { tipo: 'nombre', texto: 'Marea Alta' })
  assert.ok(!m.cabezaDeMuestra().partes.some((p) => p.tipo === 'logo'))
})
test('dejar sólo el nombre quita el logo de los papeles que lo llevan, y uno que sí se lee lo regresa', async () => {
  m.cambiarNegocio({ nombre: 'Marea Alta', logo: { ...LOGO, seLee: false } })
  const antes = m.comoEsta()
  m.dejarSoloElNombre()
  const sin = () => ['ticket', 'precuenta', 'comanda', 'corte'].filter((p) => m.ajustesPapel().fuera[p].includes('logo'))
  assert.deepEqual(sin(), ['ticket', 'precuenta', 'corte'])
  m.deshacerNegocio(antes, ['logo', 'logoConNombre'])
  assert.deepEqual(sin(), [])
  m.dejarSoloElNombre()
  m.cambiarNegocio({ logo: LOGO })
  assert.deepEqual(sin(), [])
  await espera(GUARDA)
})
test('un logo que se quitó a propósito en «Ticket y folios» no regresa al cambiarlo por otro', async () => {
  m.cambiarNegocio({ nombre: 'Marea Alta', logo: LOGO })
  m.dejarSoloElNombre()
  m.cambiarNegocio({ logo: { ...LOGO, forma: 2 } })
  assert.ok(m.ajustesPapel().fuera.ticket.includes('logo'))
  await espera(GUARDA)
})

// ── El letrero y la placa ──
test('el horario se parte a la mitad en la puerta', () => {
  assert.deepEqual(m.enLaPuerta('13:00 a 23:00'), ['13:00', 'a 23:00'])
  assert.deepEqual(m.enLaPuerta('13:00-23:00'), ['13:00', 'a 23:00'])
  assert.deepEqual(m.enLaPuerta('24 horas'), ['24 horas'])
  assert.deepEqual(m.enLaPuerta('Martes a domingo'), ['Martes', 'a domingo'])
})
test('la placa toma el número de la calle, no el del nombre ni el del local', () => {
  const casos = { 'Orizaba 118': ['Orizaba', '118'], 'Av. 5 de Mayo 24': ['Av. 5 de Mayo', '24'], 'Morelos 310 Int. 4': ['Morelos', '310'], 'Calle 60 455-B': ['Calle 60', '455-B'] }
  for (const [calle, [nombre, numero]] of Object.entries(casos)) {
    const r = m.calleYNumero(calle)
    assert.deepEqual([r.calle, r.numero], [nombre, numero], calle)
  }
})
test('ningún nombre se sale del letrero', () => {
  const escritos = []
  let talla = 0
  const c = { set font(f) { talla = Number(/([\d.]+)px/.exec(f)[1]) }, measureText: (t) => ({ width: t.length * talla * 0.56 }), fillText: (t, x) => escritos.push([x, x + t.length * talla * 0.56]), drawImage: (_, x, __, w) => escritos.push([x, x + w]) }
  for (const nombre of ['La Lumbre', 'Antojitos y Mariscos La Perla del Pacífico de Doña Chayo', 'Supercalifragilisticoespialidoso'.repeat(2).slice(0, 60)])
    for (const logo of [null, { width: 400, height: 400 }, { width: 1200, height: 200 }]) m.pintaLetrero(c, 1400, 300, { nombre, logo, noche: false, direccion: '', tinta: null, soloLogo: false })
  assert.ok(escritos.length > 9)
  for (const [a, b] of escritos) assert.ok(a >= 0 && b <= 1400.5, `${a} a ${b}`)
})

// ── El logo ──
/** Una imagen de letras: cada una es un color; el punto es transparente. */
const COLOR = { r: [194, 64, 31, 255], w: [255, 255, 255, 255], n: [0, 0, 0, 255], a: [240, 178, 62, 255], '.': [0, 0, 0, 0] }
const puntos = (...filas) => ({ ancho: filas[0].length, alto: filas.length, px: new Uint8ClampedArray(filas.flatMap((f) => [...f].flatMap((k) => COLOR[k]))) })
const en = (p, x, y) => [...p.px.slice((y * p.ancho + x) * 4, (y * p.ancho + x) * 4 + 4)]

test('al JPG se le quita el blanco de alrededor, no el de adentro', () => {
  const p = m.sinFondo(puntos('wwwwwww', 'wrrrrrw', 'wrwwwrw', 'wrwwwrw', 'wrrrrrw', 'wwwwwww'))
  assert.equal(en(p, 0, 0)[3], 0)
  assert.deepEqual(en(p, 3, 2), COLOR.w)
  assert.deepEqual([m.recorta(p).ancho, m.recorta(p).alto], [5, 4])
})
test('una imagen en blanco no es un logo', () => assert.equal(m.recorta(m.sinFondo(puntos('www', 'www', 'www'))), null))
test('sobre claro, el centro blanco de un aro se queda blanco', () => {
  const p = m.paraFondo(puntos('.......', '.rrrrr.', '.rwwwr.', '.rrrrr.', '.......'), 'claro', 1)
  assert.deepEqual(en(p, 3, 2), COLOR.w)
})
test('sobre oscuro, las letras negras sueltas se aclaran y las de adentro de un color no', () => {
  const p = m.paraFondo(puntos('..........', '.nn.aaaaa.', '.nn.annna.', '.nn.aaaaa.', '..........'), 'oscuro', m.luzDe('#17131f'))
  assert.deepEqual(en(p, 1, 2), COLOR.w)
  assert.deepEqual(en(p, 6, 2), COLOR.n)
  assert.deepEqual(en(p, 4, 1), COLOR.a)
})
test('en una tinta sale en negro puro, y avisa si no va a quedar nada', () => {
  const p = puntos('.....', '.rrr.', '.rwr.', '.rrr.', '.....')
  const t = m.enUnaTinta(p)
  assert.deepEqual(en(t, 1, 1), [0, 0, 0, 255])
  assert.equal(en(t, 2, 2)[3], 0, 'lo blanco es papel')
  assert.equal(m.noSeLee(p, t), false)
  const blanco = puntos('.....', '.www.', '.....')
  assert.equal(m.noSeLee(blanco, m.enUnaTinta(blanco)), true)
})
test('en una tinta, lo claro metido en lo oscuro queda en papel; las letras oscuras sobre un color claro, con su contorno', () => {
  const punto = m.enUnaTinta(puntos('.....', '.rrr.', '.rar.', '.rrr.', '.....'))
  assert.equal(en(punto, 2, 2)[3], 0)
  const sello = m.enUnaTinta(puntos('aaaaaaaaa', 'aaaaaaaaa', 'aaannnaaa', 'aaannnaaa', 'aaaaaaaaa', 'aaaaaaaaa'))
  assert.equal(en(sello, 4, 2)[3], 255)
  assert.equal(en(sello, 1, 1)[3], 0)
  assert.equal(en(sello, 0, 0)[3], 255)
})
test('un sello oscuro que pierde su dibujo no se lee; una silueta sola y unas letras, sí', () => {
  const disco = (adentro) => {
    const [n, c] = [80, 40]
    const px = new Uint8ClampedArray(n * n * 4)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Math.hypot(x - c, y - c) < 38) px.set(adentro && Math.abs(x - c) < 14 && Math.abs(y - c) < 24 ? [90, 40, 10, 255] : [150, 90, 10, 255], (y * n + x) * 4)
    return { ancho: n, alto: n, px }
  }
  assert.equal(m.noSeLee(disco(true), m.enUnaTinta(disco(true))), true)
  assert.equal(m.noSeLee(disco(false), m.enUnaTinta(disco(false))), false)
})
