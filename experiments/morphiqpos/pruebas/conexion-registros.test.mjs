// REGISTROS CONTRA EL SERVIDOR (P16): el día se trae completo aunque venga por páginas, después sólo lo nuevo; lo de una mesa se lee junto;
// bajar la hoja lo anota el servidor; y ni un nombre se queda en el aparato ni pasa a quien entra después. El servidor es de mentira.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'

const PINES = { '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' }, '0902': { id: 'g', quien: 'Gil Prueba', rol: 'gerente' } }
const [DUENA, GERENTE] = Object.keys(PINES)
const HOY = '2026-03-11', AYER = '2026-03-10'
const a_las = (dia, h, min = 0) => new Date(...dia.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0)), h, min).toISOString()
const ANA = { id: 'e-ana', nombre: 'Ana Prueba' }
let pantalla, srv, a, m, dias, serie
before(
  async () =>
    void (pantalla = await pantallaConMotor(`
      export { traerRegistros } from '~/site/datos/registros-vivos'
      export { traducirHechos, minutoDelDia } from '~/site/datos/traducir-registros'
      import { hojaDe, useRegistros } from '~/site/datos/registros'
      export { hojaDe }
      import Registros from '~/routes/registros'
      export const pintaRegistros = () => renderToStaticMarkup(createElement(Registros))
      export function vivos() { let v; renderToStaticMarkup(createElement(() => ((v = useRegistros()), null))); return v }
    `)),
)
after(() => pantalla.cerrar())
const hecho = (cuando, mas = {}) => ({ id: `h${++serie}`, cuando, llego: null, familia: 'venta', que: 'a_cocina', dice: 'mandó a cocina', detalle: null, motivo: null, quien: ANA, autorizo: null, aparato: 'Caja', centavos: null, hilos: [{ tipo: 'cuenta', id: 'c1', nombre: 'Mesa 7' }, { tipo: 'persona', ...ANA }], deshechoPor: null, deshaceA: null, ojo: null, ...mas })
/** Lo más nuevo primero, como el de verdad. */
const pasa = (dia, ...hechos) => (dias[dia] = [...hechos, ...(dias[dia] ?? [])].sort((x, y) => y.cuando.localeCompare(x.cuando)))
const FAMILIAS = ['venta', 'cancelacion', 'caja', 'propina', 'compra', 'persona', 'ajuste']
const roles = ['dueno', 'administrador', 'gerente']
beforeEach(async () => {
  serie = 0
  dias = { [HOY]: [], [AYER]: [] }
  srv = servidorDeMentira(structuredClone(PINES))
  srv.temas = {
    registros: {
      roles,
      hace({ dia = HOY, despuesDe, huella }) {
        const todos = dias[dia] ?? []
        const desde = despuesDe ? todos.findIndex((h) => h.id === despuesDe) + 1 : 0
        const hechos = todos.slice(desde, desde + 60)
        const suya = JSON.stringify([dia, desde, todos])
        if (huella === suya) return { igual: true }
        return { dia, alcance: 'todo', hechos, siguiente: todos.length > desde + 60 ? hechos.at(-1).id : null, porCuarto: todos.length ? [{ desde: todos.at(-1).cuando, cuantos: {}, ojo: 0 }] : [], cuantos: Object.fromEntries(FAMILIAS.map((f) => [f, todos.filter((h) => h.familia === f).length])), personas: [], anterior: null, posterior: null, huella: suya }
      },
    },
    'exportar-registros': { roles, hace: ({ dia }) => (srv.sacaron.push(dia), { dia, hechos: [...dias[dia]].reverse(), sigue: null }) },
  }
  srv.sacaron = []
  a = aparato('Oficina', srv)
  m = await pantalla.abrir(a)
  await entra(DUENA)
})
async function entra(pin) {
  const { persona } = await m.puerta.probarPin(pin)
  m.entrar(persona)
  m.asentar()
}
const pedidos = () => a.mandadas('registros').map(({ cuerpo }) => cuerpo)
const dichos = (cual = 'hoy') => m.vivos().sucesos.filter((x) => x.dia === cual)

test('un día de varias páginas llega entero, y después sólo se pregunta si hay algo nuevo', async () => {
  for (let i = 0; i < 150; i++) pasa(HOY, hecho(a_las(HOY, 9 + Math.floor(i / 15), (i % 15) * 4)))
  pasa(AYER, hecho(a_las(AYER, 20), { dice: 'cerró Caja 1' }))
  await m.traerRegistros()
  assert.equal(dichos().length, 150)
  assert.equal(new Set(dichos().map((x) => x.id)).size, 150)
  assert.deepEqual(dichos('ayer').map((x) => x.dice), ['cerró Caja 1'])
  assert.equal(pedidos().filter((p) => !p.dia).length, 3)
  const antes = pedidos().length
  await m.traerRegistros()
  assert.equal(pedidos().length, antes + 1, 'ayer no se vuelve a pedir enseguida')
  assert.ok(pedidos().at(-1).huella)
  pasa(HOY, hecho(a_las(HOY, 21), { dice: 'cobró la mesa 7 en efectivo', que: 'cobro', centavos: 12_050 }))
  await m.traerRegistros()
  assert.equal(pedidos().length, antes + 2, 'lo nuevo viaja solo')
  assert.equal(dichos().length, 151)
  assert.equal(dichos()[0].pesos, 120.5)
  assert.equal(dichos()[0].venta, 'c1')
})

test('lo que se anotó sin red y quedó en medio del día no se pierde', async () => {
  for (let i = 0; i < 100; i++) pasa(HOY, hecho(a_las(HOY, 10 + Math.floor(i / 10), (i % 10) * 6)))
  await m.traerRegistros()
  pasa(HOY, hecho(a_las(HOY, 10, 3), { dice: 'abrió la mesa 9', llego: a_las(HOY, 20, 1) }))
  await m.traerRegistros()
  assert.equal(dichos().length, 101)
  assert.match(dichos().find((x) => x.dice === 'abrió la mesa 9').detalle, /sin conexión y llegó a las 20:01/)
})

test('lo que alguien deshizo después queda dicho en lo de antes', async () => {
  const retiro = hecho(a_las(HOY, 12), { familia: 'caja', que: 'retiro', dice: 'sacó del cajón', centavos: -5_000 })
  pasa(HOY, retiro)
  await m.traerRegistros()
  assert.doesNotMatch(dichos()[0].detalle ?? '', /deshizo/)
  // El servidor manda los dos: el de antes también cambió.
  dias[HOY] = [hecho(a_las(HOY, 13), { familia: 'caja', dice: 'deshizo un retiro', deshaceA: retiro.id }), { ...retiro, deshechoPor: 'h2' }]
  await m.traerRegistros()
  assert.match(dichos().find((x) => x.id === retiro.id).detalle, /Después se deshizo/)
})

test('cada cosa va en su filtro, y lo de la mesa también es de quien lo hizo', async () => {
  const [mesa, equipo] = [{ tipo: 'cuenta', id: 'c1', nombre: 'Mesa 7' }, { tipo: 'persona', ...ANA }]
  const hechos = [
    hecho(a_las(HOY, 9), { familia: 'persona', que: 'entro', dice: 'entró', hilos: [equipo] }),
    hecho(a_las(HOY, 10), { familia: 'compra', dice: 'recibió una compra', centavos: -9_900 }),
    hecho(a_las(HOY, 11), { familia: 'compra', dice: 'contó el aguacate' }),
    hecho(a_las(HOY, 12), { familia: 'cancelacion', dice: 'canceló un taco', motivo: 'Se equivocó', autorizo: { id: 'e-ana2', nombre: 'Ana Segunda' } }),
    hecho(a_las(HOY, 13), { familia: 'propina', hilos: [mesa] }),
    hecho(a_las(HOY, 14), { quien: null, dice: 'Un PIN equivocado', familia: 'persona', hilos: [] }),
  ]
  const son = m.traducirHechos(hechos, { dia: HOY, cual: 'hoy', inicia: null }).reverse()
  assert.deepEqual(son.map((x) => x.clase), ['equipo', 'caja', 'equipo', 'cancelado', 'caja', 'equipo'])
  assert.equal(son[0].hilo, 'persona:e-ana')
  assert.ok(son[1].hilos.includes('persona:e-ana') && son[1].hilo === 'cuenta:c1' && son[1].de === 'Mesa 7')
  assert.equal(son[3].detalle, 'Se equivocó')
  assert.deepEqual([son[3].quien, son[3].autorizo], ['Ana Prueba', 'Ana Segunda'], 'dos con el mismo nombre se dicen completas')
  assert.equal(son[5].quien, undefined)
  assert.ok(son.every((x) => x.venta === undefined))
})

test('pasada la medianoche sigue siendo la misma noche, y lo de otro día va al principio', () => {
  assert.equal(m.minutoDelDia(a_las('2026-03-12', 1, 20), HOY), 25 * 60 + 20)
  const [noche, viejo] = m.traducirHechos([hecho(a_las('2026-03-12', 1, 20)), hecho(a_las(AYER, 22), { llego: a_las(HOY, 8) })], { dia: HOY, cual: 'hoy', inicia: a_las(HOY, 8) })
  assert.deepEqual([noche.minuto, viejo.minuto], [1520, 480])
})

test('si no llegan, la pantalla dice por qué; si ya había, se queda lo que había', async () => {
  assert.match(texto(m.pintaRegistros()), /Trayendo lo del día/)
  a.red = { registros: 'noLlega' }
  await assert.rejects(m.traerRegistros())
  assert.match(texto(m.pintaRegistros()), /No hay conexión/)
  assert.doesNotMatch(texto(m.pintaRegistros()), /Nada raro/, 'sin saber qué pasó no se dice que todo va bien')
  a.red = {}
  await m.traerRegistros()
  assert.match(texto(m.pintaRegistros()), /Todavía no pasa nada.*Nada raro/)
  pasa(HOY, hecho(a_las(HOY, 9)))
  await m.traerRegistros()
  a.red = { registros: 'cae' }
  await assert.rejects(m.traerRegistros())
  assert.match(texto(m.pintaRegistros()), /mandó a cocina/)
})

test('bajar la hoja lo anota el servidor, y trae lo que se está viendo', async () => {
  pasa(HOY, hecho(a_las(HOY, 9)), hecho(a_las(HOY, 10), { familia: 'caja', dice: '=abrió Caja 1' }))
  await m.traerRegistros()
  const deCaja = (xs) => xs.filter((x) => x.clase === 'caja')
  const hoja = await m.hojaDe('hoy', [], deCaja)
  assert.deepEqual(srv.sacaron, [HOY])
  assert.equal(hoja.fecha, '11-03-2026')
  assert.match(hoja.tabla, /"'=abrió Caja 1"/)
  assert.doesNotMatch(hoja.tabla, /cocina/)
  a.red = { 'exportar-registros': 'noLlega' }
  assert.deepEqual(await m.hojaDe('hoy', [], deCaja), { ok: false, porque: 'No hay conexión.' })
})

test('ni un nombre se queda en el aparato, y a quien entra después no se le enseña lo de otra persona', async () => {
  pasa(HOY, hecho(a_las(HOY, 9), { quien: { id: 'e-z', nombre: 'Zutana Prueba' } }))
  await m.traerRegistros()
  assert.equal(dichos().length, 1)
  assert.doesNotMatch(JSON.stringify([...a.local, ...a.deLaPestana]), /Zutana|mandó a cocina/)
  let suelta
  a.red = { registros: { espera: new Promise((listo) => (suelta = listo)) } }
  const tarde = m.traerRegistros()
  m.salir()
  m.cerrar()
  await entra(GERENTE)
  assert.equal(dichos().length, 0)
  suelta()
  await tarde.catch(() => {})
  assert.equal(dichos().length, 0, 'lo que pidió la otra no se le enseña')
  a.red = {}
  await m.traerRegistros()
  assert.equal(dichos().length, 1)
})
