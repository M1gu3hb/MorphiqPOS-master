// Registros (P16): lo de una mesa se lee completo y en orden, se encuentra por cualquier palabra, el dibujo del día cuenta lo mismo
// que la lista y la hoja de cálculo no deja pasar fórmulas ni PIN. Corre con `npm test`.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
let dir, m, hoy, todo
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'registros-'))
  const contents = `export * from '~/data/tickets'; export * from '~/data/tickets-ejemplo'; export * from '~/data/registros'; export * from '~/data/registros-ejemplo'; export { PERSONAS } from '~/data/personal'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', define: { __MOTOR__: 'false' }, logLevel: 'error' })
  m = await import(pathToFileURL(path.join(dir, 'm.mjs')).href)
  hoy = m.leerEjemplo(m.HOY, 'hoy', 4180)
  todo = m.enOrden([...m.SUELTOS.filter((x) => x.dia === 'hoy'), ...hoy.flatMap((v) => m.deUnaVenta(v, 'Maydana'))])
})
after(() => rm(dir, { recursive: true, force: true }))

test('lo de una mesa va de abrirla a cobrarla, sin repetirse ni ir para atrás', () => {
  assert.equal(new Set(todo.map((x) => x.id)).size, todo.length)
  for (const v of hoy) {
    const suyos = m.deUnaVenta(v, 'Maydana')
    assert.ok(suyos.length >= 3 && suyos.every((x, i) => !i || x.minuto >= suyos[i - 1].minuto), v.id)
  }
  const una = m.deUnaVenta(hoy.find((v) => v.folio === 'MP-4180'), 'Maydana')
  assert.match(una.at(-1).dice, /^cobró la mesa 16 en efectivo$/)
  assert.equal(una.at(-1).pesos, 1386)
})
test('los centavos de la propina van de dos en dos, o no van', () => {
  const propinas = todo.flatMap((x) => (x.detalle?.endsWith(' de propina') ? [x.detalle.split(' ').at(-3)] : []))
  assert.ok(propinas.length > 50 && propinas.some((p) => p.includes('.')))
  assert.deepEqual(propinas.filter((p) => p.includes('.') && p.split('.')[1].length !== 2), [])
})
test('la lista va de lo más nuevo a lo más viejo', () => {
  assert.ok(todo.every((x, i) => !i || x.minuto <= todo[i - 1].minuto))
  assert.match(todo[0].dice, /^cobró/)
})
test('se encuentra por persona, mesa, platillo, folio y monto, juntos o sueltos', () => {
  const de = (t) => m.buscarSucesos(todo, t)
  assert.ok(de('itzel mesa 7').length > 0 && de('itzel mesa 7').every((x) => x.quien === 'Itzel' && x.de === 'Mesa 7'))
  assert.equal(de('4180').length, 1)
  assert.ok(de('1386').length === 1 && de('pin').length === 3 && de('PULPO').length > 1)
  assert.deepEqual(de('ribeye mesa 99'), [])
  assert.equal(de('  ').length, todo.length)
})
test('el dibujo del día cuenta lo mismo que la lista', () => {
  const cuartos = m.porCuarto(todo)
  assert.equal(cuartos.reduce((t, c) => t + c.cuantos, 0), todo.length)
  assert.equal(cuartos.length % 4, 0)
  assert.equal(cuartos.reduce((t, c) => t + c.ojos, 0), todo.filter((x) => x.ojo).length)
  assert.deepEqual(m.porCuarto([]), [])
})
test('lo de pasada la medianoche va al final del día, no al principio', () => {
  assert.ok(m.minutoDe('00:12') > m.minutoDe('23:50'))
  assert.equal(m.horaDe(m.minutoDe('00:12')), '00:12')
  assert.equal(m.enPunto(m.minutoDe('01:30')), 1)
})
test('la hoja de cálculo sale completa y no ejecuta nada', () => {
  const t = m.enTabla([{ ...todo[0], detalle: '=HYPERLINK("x")' }], '23/12/2026')
  assert.ok(t.startsWith('\ufeff"Día"') && t.includes(`"'=HYPERLINK(""x"")"`))
  assert.equal(m.enTabla(todo, 'x').split('\r\n').length, todo.length + 1)
})
test('ningún hecho enseña un PIN', () => {
  const pines = m.PERSONAS.map((p) => p.pin)
  for (const x of m.SUELTOS) assert.ok(!pines.some((p) => `${x.dice} ${x.detalle}`.split(/\D+/).includes(p)), x.dice)
})
test('lo que se mandó a cocina dice lo que llevaba cada platillo y su nota, y así se encuentra', () => {
  const v = hoy.find((x) => x.folio === 'MP-4180')
  const renglones = [
    { id: 'a', platillo: 'x', nombre: 'Agua', cant: 2, total: 116 },
    { id: 'b', platillo: 'x', nombre: 'Arrachera', cant: 1, total: 420, extras: [{ nombre: 'Con queso asado', precio: 35 }], cocina: 'sin cebolla · «Alergia al cacahuate»' },
  ]
  const suyos = m.deUnaVenta({ ...v, renglones }, 'Maydana')
  assert.equal(suyos.find((x) => x.dice === 'mandó a cocina').detalle, '2 Agua, Arrachera (con queso asado · sin cebolla · «Alergia al cacahuate»)')
  for (const palabra of ['cacahuate', 'alerg', 'con queso']) assert.equal(m.buscarSucesos(suyos, palabra).length, 1, palabra)
})
test('a cualquier hora que se cobre, primero se abrió y luego se cobró', () => {
  for (const hora of ['05:10', '06:30', '09:02', '14:00', '23:55', '00:12', '04:40']) {
    const suyos = m.deUnaVenta({ ...hoy.find((v) => v.folio === 'MP-4180'), hora }, 'Maydana')
    assert.ok(suyos.every((x, i) => !i || x.minuto >= suyos[i - 1].minuto), `${hora}: ${suyos.map((x) => m.horaDe(x.minuto)).join(' ')}`)
  }
})
test('lo de ayer que se devuelve hoy va en lo de hoy, a su hora, y dice que se cobró ayer', () => {
  const v = m.leerEjemplo(m.AYER, 'ayer', 4037).find((x) => x.estado === 'cobrada' && x.renglones.length)
  const d = { id: 'v1', folio: v.folio, hora: '13:05', dia: 'hoy', piezas: { [v.renglones[0].id]: 1 }, consumo: 90, propina: 0, por: [], motivo: 'No quedó contento', quien: 'Ana', autorizo: 'Maydana' }
  const suyos = m.deUnaVenta({ ...v, devoluciones: [d] }, 'Maydana')
  const devolvio = suyos.find((x) => /^devolvió/.test(x.dice))
  assert.deepEqual([devolvio.dia, m.horaDe(devolvio.minuto), devolvio.detalle], ['hoy', '13:05', 'No quedó contento · se cobró ayer'])
  assert.ok(suyos.filter((x) => x !== devolvio).every((x) => x.dia === 'ayer'))
})
test('para mirar queda lo cancelado ya mandado y el descuento arriba del tope, no el de abajo', () => {
  const v = hoy.find((x) => x.estado === 'cobrada' && !x.descuento)
  const bruto = v.renglones.reduce((t, r) => t + r.total, 0)
  const con = (pct) => m.deUnaVenta({ ...v, descuento: { nombre: 'x', monto: (bruto * pct) / 100 } }, 'Maydana').find((x) => /descontó/.test(x.dice))
  assert.deepEqual([con(60).ojo, con(60).autorizo], ['Descuento arriba del tope', 'Maydana'])
  assert.equal(con(1).ojo, undefined)
  const cancelo = m.deUnaVenta({ ...v, estado: 'cancelada', motivo: 'Se fue', pagos: [] }, 'Maydana').find((x) => /^canceló/.test(x.dice))
  assert.deepEqual([cancelo.ojo, cancelo.autorizo, cancelo.pesos], ['Ya se había mandado a cocina', 'Maydana', -bruto])
})
test('una cuenta cubierta por su anticipo no dice que entró dinero; si cubrió una parte, dice cuánto', () => {
  const v = hoy.find((x) => x.estado === 'cobrada' && x.pagos.length === 1)
  const cobro = (pagos, anticipo) => m.deUnaVenta({ ...v, pagos, anticipo }, 'Maydana').find((x) => /^(cobró|cerró)/.test(x.dice))
  const entera = cobro([{ metodo: 'efectivo', total: 0, propina: 0 }], 900)
  assert.ok(entera.dice.startsWith('cerró') && entera.dice.endsWith('con su anticipo'), entera.dice)
  assert.deepEqual([entera.pesos, entera.detalle], [undefined, `${v.folio} · $900 de su anticipo`])
  const parte = cobro([{ metodo: 'efectivo', total: 0, propina: 0 }, { metodo: 'tarjeta', total: 400, propina: 50 }], 500)
  assert.ok(parte.dice.endsWith('con tarjeta'), parte.dice)
  assert.deepEqual([parte.pesos, parte.detalle], [450, `${v.folio} · $500 de su anticipo · $50 de propina`])
})
test('nadie abre una mesa antes de que abra el negocio', () => {
  const abrio = (hora) => m.horaDe(m.deUnaVenta({ ...hoy.find((v) => v.folio === 'MP-4180'), hora }, 'Maydana').find((x) => /^abrió/.test(x.dice)).minuto)
  assert.deepEqual([abrio('09:02'), abrio('06:30')], ['09:00', '06:30'])
})
test('en el mismo minuto, lo que pasó después va arriba: primero se cobró y abajo el descuento', () => {
  const v = hoy.find((x) => x.estado === 'cobrada' && x.descuento)
  const suyos = m.enOrden(m.deUnaVenta(v, 'Maydana')).map((x) => x.dice.split(' ')[0])
  assert.ok(suyos.indexOf('cobró') < suyos.indexOf('le'), suyos.join(', '))
})
