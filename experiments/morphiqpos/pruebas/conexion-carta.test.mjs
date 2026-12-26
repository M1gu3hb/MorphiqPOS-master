// Negocio → Carta contra el servidor (MOTOR=1): lo que se toca se ve al instante, se guarda una vez y en orden, y si otra persona
// cambió lo mismo no se le pasa por encima. Corre con `npm test`. El servidor es de mentira, con las reglas del de verdad que
// aquí importan (packages/app/src/carta); contra el de verdad lo recorre el guion del navegador.
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { aparato, pantallaConMotor, servidorDeMentira, texto } from './conexion-motor.mjs'

const PINES = { '0901': { id: 'd', quien: 'Dora Prueba', rol: 'dueno' }, '0905': { id: 'g', quien: 'Gabi Prueba', rol: 'gerente' }, '0903': { id: 'm', quien: 'Memo Prueba', rol: 'mesero' }, '0904': { id: 'k', quien: 'Kiko Prueba', rol: 'cocina' } }
const [DUENA, GERENTE, MESERO, COCINA] = Object.keys(PINES)

function cartaDeMentira(srv) {
  const c = {
    secciones: [{ id: 's-tacos', nombre: 'Tacos', estacionId: 'e-brasa' }, { id: 's-desayunos', nombre: 'Desayunos', estacionId: 'e-brasa' }, { id: 's-beb', nombre: 'Bebidas', estacionId: 'e-barra' }],
    estaciones: [{ id: 'e-brasa', nombre: 'Parrilla' }, { id: 'e-barra', nombre: 'Barra' }],
    grupos: [{ id: 'g-salsa', nombre: 'Salsa', minimo: 1, maximo: 1, version: 1, opciones: [{ id: 'o-1', nombre: 'Verde', precioCentavos: 0, agotada: false, gasta: [{ insumoId: 'i1', cantidad: '20' }] }, { id: 'o-2', nombre: 'Roja', precioCentavos: 0, agotada: false, gasta: [] }] }],
    platillos: [],
    ops: new Map(),
    serie: 0,
  }
  const pon = (id, nombre, seccionId, precioCentavos, mas = {}) => c.platillos.push({ id, nombre, seccionId, precioCentavos, descripcion: null, estacionId: null, medidas: [], grupoIds: [], seVe: { puntoDeVenta: true, portal: true }, agotado: false, activo: true, version: 1, vende: { tipo: 'pieza' }, ...mas })
  pon('p-ribeye', 'Taco de ribeye', 's-tacos', 9_500, { descripcion: 'Con guacamole', grupoIds: ['g-salsa'] })
  pon('p-pastor', 'Taco al pastor', 's-tacos', 3_800)
  pon('p-hongos', 'Taco de hongos', 's-tacos', 4_200, { seVe: { puntoDeVenta: false, portal: true } })
  pon('p-huevos', 'Huevos al gusto', 's-desayunos', 9_000)
  pon('p-mezcal', 'Mezcal', 's-beb', 12_000, { medidas: [{ id: 'm-1', nombre: 'Copa', precioCentavos: 12_000, recetaPb: 10_000 }, { id: 'm-2', nombre: 'Doble', precioCentavos: 22_000, recetaPb: 20_000 }] })
  pon('p-viejo', 'Taco de temporada', 's-tacos', 5_000, { activo: false })
  const no = (mensaje, regla = 'CATALOGO_INVALIDO') => {
    throw Object.assign(new Error(mensaje), { regla })
  }
  const de = (id) => c.platillos.find((p) => p.id === id && p.activo) ?? no('Ese platillo ya no está en la carta.')
  const enCarta = (p) => ({ id: p.id, nombre: p.nombre, precioCentavos: p.precioCentavos, agotado: p.agotado, seVe: p.seVe, costoCentavos: p.id === 'p-pastor' ? 1_140 : null, falta: p.id === 'p-pastor' ? null : 'receta', alcanzaPara: p.id === 'p-pastor' ? 14 : null })
  const ficha = (p) => structuredClone({ ...enCarta(p), descripcion: p.descripcion, seccionId: p.seccionId, estacionId: p.estacionId, vende: p.vende, medidas: p.medidas, grupoIds: p.grupoIds, marcas: [], vendidosEnTreintaDias: 0, precioAnterior: null, version: p.version })
  const grupo = (g) => ({ ...g, loUsan: c.platillos.filter((p) => p.activo && p.grupoIds.includes(g.id)).map(({ id, nombre }) => ({ id, nombre })) })
  const GERENCIA = ['dueno', 'administrador', 'gerente']
  const PISO = [...GERENCIA, 'cajero', 'mesero']
  srv.temas = {
    carta: { roles: PISO, hace: () => ({ categorias: c.secciones.map((s) => ({ id: s.id, nombre: s.nombre, platillos: c.platillos.filter((p) => p.activo && p.seccionId === s.id && p.seVe.puntoDeVenta).map((p) => ({ id: p.id, nombre: p.nombre, descripcion: p.descripcion, precioCentavos: p.precioCentavos, agotado: p.agotado, vende: p.vende, medidas: p.medidas, grupos: p.grupoIds.map((id) => c.grupos.find((g) => g.id === id)).map((g) => ({ ...g, tipo: g.maximo === 1 ? 'unica' : 'multiple', obligatorio: g.minimo > 0 })) })) })) }) },
    'carta-para-editar': { roles: GERENCIA, hace: () => structuredClone({ fotos: 'sin', secciones: c.secciones.map((s) => ({ ...s, platillos: c.platillos.filter((p) => p.activo && p.seccionId === s.id).map(enCarta) })), grupos: c.grupos.map(grupo), estaciones: c.estaciones, archivados: c.platillos.filter((p) => !p.activo).map((p) => ({ id: p.id, nombre: p.nombre, seccion: c.secciones.find((s) => s.id === p.seccionId).nombre, precioCentavos: p.precioCentavos })) }) },
    'ficha-de-platillo': { roles: GERENCIA, hace: ({ id }) => ficha(de(id)) },
    'guardar-platillo': { nombre: 'carta.guardar_platillo', roles: GERENCIA, hace({ id, version, cambio }) {
      const p = de(id)
      if (p.version !== version) no(`Alguien más cambió ${p.nombre} mientras lo editabas.`, 'CONFLICTO_ESTADO')
      if (cambio.medidas?.length === 1) no('Una sola medida no es una medida.')
      if (p.medidas.length && cambio.precioCentavos !== undefined && !cambio.medidas) no('Tiene medidas: cambia el precio en cada una.')
      Object.assign(p, cambio, { version: version + 1, ...(cambio.medidas?.length && { precioCentavos: cambio.medidas[0].precioCentavos }) })
      return ficha(p)
    } },
    'crear-platillo': { nombre: 'carta.crear_platillo', roles: GERENCIA, hace({ nombre, precioCentavos, seccionId }) {
      if (c.platillos.some((p) => p.activo && p.seccionId === seccionId && p.nombre === nombre)) no(`Ya hay otro ${nombre} en esa parte de la carta.`)
      const id = `p-nuevo-${++c.serie}`
      pon(id, nombre, seccionId, precioCentavos)
      return ficha(de(id))
    } },
    'archivar-platillo': { nombre: 'carta.archivar_platillo', roles: GERENCIA, hace: ({ id }) => ((de(id).activo = false), { id }) },
    'volver-platillo': { nombre: 'carta.volver_platillo', roles: GERENCIA, hace: ({ id }) => ((c.platillos.find((p) => p.id === id).activo = true), ficha(de(id))) },
    'ordenar-carta': { nombre: 'carta.ordenar', roles: GERENCIA, hace({ seccionId, platilloIds, antes }) {
      const suyos = c.platillos.filter((p) => p.activo && p.seccionId === seccionId).map((p) => p.id)
      if (antes.join() !== suyos.join()) no('Esa parte de la carta cambió mientras la acomodabas.', 'CONFLICTO_ESTADO')
      const otros = c.platillos.filter((p) => !platilloIds.includes(p.id))
      c.platillos = [...platilloIds.map((id) => de(id)), ...otros]
      return {}
    } },
    'cambiar-precios': { nombre: 'carta.cambiar_precios', roles: GERENCIA, hace(e) {
      const ids = e.soloVer ? e.platilloIds : e.platillos.map((p) => p.id)
      const nuevo = (n) => Math.max(e.redondeo, Math.round((e.por.centavos !== undefined ? n + e.por.centavos : Math.round((n * (10_000 + e.por.puntosBase)) / 10_000)) / e.redondeo) * e.redondeo)
      const precios = ids.map((id) => ({ id, version: de(id).version, antesCentavos: de(id).precioCentavos, ahoraCentavos: nuevo(de(id).precioCentavos) }))
      if (e.soloVer) return { precios, hecho: null }
      if (precios.some((p, i) => p.version !== e.platillos[i].version)) no('Alguien más cambió uno.', 'CONFLICTO_ESTADO')
      const operacionId = `op-${++c.serie}`
      c.ops.set(operacionId, precios)
      for (const p of precios) Object.assign(de(p.id), { precioCentavos: p.ahoraCentavos, version: p.version + 1 })
      return { precios, hecho: { operacionId, deshacer: { como: 'solo' } } }
    } },
    'deshacer-operacion': { nombre: 'inventario.deshacer', roles: GERENCIA, hace({ operacionId }) {
      const seQuedaron = []
      for (const p of c.ops.get(operacionId)) {
        const suyo = de(p.id)
        if (suyo.precioCentavos === p.ahoraCentavos) Object.assign(suyo, { precioCentavos: p.antesCentavos, version: suyo.version + 1 })
        else seQuedaron.push({ id: p.id, nombre: suyo.nombre, porque: 'cambio' })
      }
      return { operacionId: 'x', deshacer: { no: '' }, dineroEn: null, seQuedaron }
    } },
    'guardar-grupo': { nombre: 'carta.guardar_grupo', roles: GERENCIA, hace({ id, version, soloEn, ...g }) {
      if (new Set(g.opciones.map((o) => o.nombre)).size !== g.opciones.length) no('Dos opciones se llaman igual.')
      const conAgotada = { ...g, opciones: g.opciones.map((o) => ({ ...o, agotada: false })) }
      if (id === null) {
        const nuevo = { id: `g-${++c.serie}`, version: 1, ...conAgotada }
        c.grupos.push(nuevo)
        de(soloEn).grupoIds.push(nuevo.id)
        return grupo(nuevo)
      }
      const suyo = c.grupos.find((x) => x.id === id)
      if (suyo.version !== version) no(`Alguien más cambió ${suyo.nombre} mientras lo editabas.`, 'CONFLICTO_ESTADO')
      Object.assign(suyo, conAgotada, { version: version + 1 })
      return grupo(suyo)
    } },
    agotar: { nombre: 'carta.agotar', roles: [...PISO, 'cocina'], hace: ({ id, agotado }) => ((de(id).agotado = agotado), { id, agotado, tambien: [] }) },
  }
  c.de = (id) => c.platillos.find((p) => p.id === id)
  return c
}

let pantalla, srv, c, a, m
before(async () => {
  pantalla = await pantallaConMotor(`
    export * as laCarta from '~/site/carta'
    export { cartaViva, GRUPOS, platillo } from '~/data/menu'
    export { CATEGORIAS } from '~/data/menu'
    export { precioDelMotor as precioNuevo } from '~/data/carta-editar'
    export { precioNuevo as elDelMotor } from '${'@morphiqpos/domain/carta'}'
    export { traerCarta } from '~/site/datos/carta-viva'
    export { conectada } from '~/site/datos/encendido'
    import { Avisos } from '~/ui/aviso'
    export const pintaAvisos = () => renderToStaticMarkup(createElement(Avisos))
    import Negocio from '~/routes/negocio'
    import Cocina from '~/routes/cocina'
    export const pintaCocina = () => renderToStaticMarkup(createElement(Cocina))
    export { ponerRuta } from '~/site/router'
    export const pintaNegocio = () => renderToStaticMarkup(createElement(Negocio))
    import { FichaViva } from '~/ui/negocio/ficha-viva'
    import { platillo as uno } from '~/data/menu'
    export const pintaFicha = (id) => renderToStaticMarkup(createElement(FichaViva, { p: uno(id), d: { anota() {}, hay: false, deshace() {} }, alVoltear() {}, alCerrar() {} }))`)
})
after(() => pantalla.cerrar())

const pasan = async (n = 40) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r))
}
async function entra(con, pin) {
  const r = await con.puerta.probarPin(pin)
  con.entrar(r.persona)
  con.asentar()
}
/** Entra y abre Negocio → Carta. */
async function ve(con, pin, ficha = null) {
  await entra(con, pin)
  const deja = con.laCarta.mirarCarta(ficha)
  await pasan()
  return deja
}
beforeEach(async () => {
  srv = servidorDeMentira({ ...PINES })
  c = cartaDeMentira(srv)
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
  await ve(m, DUENA)
})
const el = (id, con = m) => con.cartaViva().find((p) => p.id === id)
const enSeccion = (cual, con = m) => con.cartaViva().filter((p) => p.categoria === cual && !p.baja).map((p) => p.id)
const avisos = (con = m) => texto(con.pintaAvisos())
/** Otra persona, en otro aparato y con su propia página. */
async function otra(hace, pin = GERENTE) {
  const b = aparato('Otro', srv)
  const n = await pantalla.abrir(b)
  await ve(n, pin)
  await hace(n)
  await pasan()
  pantalla.usar(a)
  return n
}

test('se ve la carta del servidor, con lo que no se vende y lo que se quitó', () => {
  assert.equal(m.conectada('negocio'), true)
  assert.deepEqual(m.CATEGORIAS.map((x) => x.nombre), ['Tacos', 'Desayunos', 'Bebidas'])
  assert.deepEqual(enSeccion('tacos'), ['p-ribeye', 'p-pastor', 'p-hongos'])
  assert.deepEqual(el('p-hongos').oculto, ['orden'])
  assert.deepEqual(m.laCarta.fueraDeLaCarta(m.cartaViva()).map((p) => p.nombre), ['Taco de temporada'])
  assert.equal(el('p-ribeye').nota, 'Con guacamole')
  assert.deepEqual(el('p-ribeye').grupos, ['g-salsa'])
  // Con los reportes también conectados, Negocio abre en ellos.
  a.deLaPestana.set('morphiqpos-negocio', 'carta')
  const html = texto(m.pintaNegocio())
  assert.match(html, /5 platillos/)
  assert.match(html, /Deja 70 % · hay para 14/)
  assert.match(html, /Sin receta/)
  assert.doesNotMatch(html, /Equipo|Clientes/)
})

test('un precio se ve al instante, se guarda una vez y se deshace', async () => {
  const vuelve = m.laCarta.editar('p-pastor', { precio: 40 })
  assert.equal(el('p-pastor').precio, 40)
  assert.equal(await vuelve.listo, true)
  assert.equal(c.de('p-pastor').precioCentavos, 4_000)
  assert.deepEqual(a.mandadas('guardar-platillo').map((x) => x.cuerpo), [{ id: 'p-pastor', version: 1, cambio: { precioCentavos: 4_000 } }])
  vuelve()
  await pasan()
  assert.equal(c.de('p-pastor').precioCentavos, 3_800)
  assert.equal(el('p-pastor').precio, 38)
})

test('dos personas: la misma cosa no se pisa, cosas distintas sí caben', async () => {
  await otra((n) => n.laCarta.editar('p-pastor', { precio: 45 }).listo)
  // Aquí todavía se ve 38.
  assert.equal(el('p-pastor').precio, 38)
  assert.equal(await m.laCarta.editar('p-pastor', { precio: 40 }).listo, false)
  assert.equal(c.de('p-pastor').precioCentavos, 4_500)
  assert.match(avisos(), /No se guardó: Taco al pastor.*Alguien más lo cambió/)
  await pasan()
  assert.equal(el('p-pastor').precio, 45)
  await otra((n) => n.laCarta.editar('p-pastor', { nombre: 'Pastor' }).listo)
  assert.equal(await m.laCarta.editar('p-pastor', { precio: 46 }).listo, true)
  assert.deepEqual([c.de('p-pastor').nombre, c.de('p-pastor').precioCentavos], ['Pastor', 4_600])
})

test('deshacer no le quita a otra persona lo que cambió después, y lo que no se guardó no se deshace', async () => {
  const vuelve = m.laCarta.editar('p-pastor', { precio: 40 })
  await vuelve.listo
  await otra((n) => n.laCarta.editar('p-pastor', { precio: 50 }).listo)
  // Aunque aquí ya se vea el de la otra persona, deshacer es volver de 40 a 38, no de 50 a 38.
  await m.laCarta.editar('p-pastor', { nota: 'Con piña' }).listo
  assert.equal(el('p-pastor').precio, 50)
  vuelve()
  await pasan()
  assert.equal(c.de('p-pastor').precioCentavos, 5_000)
  a.red['guardar-platillo'] = 'noLlega'
  const no = m.laCarta.editar('p-ribeye', { precio: 99 })
  assert.equal(await no.listo, false)
  a.red = {}
  const van = a.mandadas('guardar-platillo').length
  no()
  await pasan()
  assert.equal(a.mandadas('guardar-platillo').length, van)
  assert.match(avisos(), /No hay nada que deshacer/)
})

test('varios cambios seguidos van en orden, y uno que no se pudo no arrastra a los demás', async () => {
  const uno = m.laCarta.editar('p-pastor', { precio: 40 })
  const dos = m.laCarta.editar('p-pastor', { precio: 41 })
  const tres = m.laCarta.editar('p-huevos', { nombre: 'Huevos' })
  assert.equal(el('p-pastor').precio, 41)
  assert.deepEqual(await Promise.all([uno.listo, dos.listo, tres.listo]), [true, true, true])
  assert.deepEqual(a.mandadas('guardar-platillo').map((x) => x.cuerpo.version), [1, 2, 1])
  a.red['guardar-platillo'] = 'noLlega'
  const cuatro = m.laCarta.editar('p-pastor', { precio: 60 })
  const cinco = m.laCarta.editar('p-pastor', { precio: 61 })
  assert.equal(await cuatro.listo, false)
  a.red = {}
  // El segundo lo tocó viendo 60, que no se guardó: vale lo del servidor.
  assert.equal(await cinco.listo, true)
  assert.equal(c.de('p-pastor').precioCentavos, 6_100)
  assert.equal(el('p-pastor').precio, 61)
})

test('sin conexión no se queda pintado lo que no se guardó, y se dice', async () => {
  a.red.todo = 'noLlega'
  const v = m.laCarta.editar('p-pastor', { precio: 40 })
  assert.equal(el('p-pastor').precio, 40)
  assert.equal(await v.listo, false)
  assert.equal(el('p-pastor').precio, 38)
  assert.match(avisos(), /No se guardó: Taco al pastor No hay conexión/)
})

test('se perdió la respuesta: se pregunta, no se hace dos veces', async () => {
  a.red['guardar-platillo'] = 'pierde'
  assert.equal(await m.laCarta.editar('p-pastor', { precio: 40 }).listo, true)
  assert.equal(a.mandadas('guardar-platillo').length, 1)
  assert.equal(c.de('p-pastor').version, 2)
  // Y si además no llega cómo quedó, se sigue viendo lo guardado.
  a.red = { 'carta-para-editar': 'noLlega' }
  assert.equal(await m.laCarta.editar('p-pastor', { precio: 42 }).listo, true)
  assert.equal(el('p-pastor').precio, 42)
})

test('lo que venía en camino de antes de guardar no regresa el precio', async () => {
  let suelta
  a.red['carta-para-editar'] = { espera: new Promise((r) => (suelta = r)) }
  // La lista sale cuando el servidor la tenía con el precio de antes.
  const vieja = structuredClone(srv.temas['carta-para-editar'].hace())
  const real = srv.temas['carta-para-editar'].hace
  const pide = m.laCarta.mirarCarta('p-pastor')
  // Se guarda, y cómo quedó no alcanza a llegar: lo único que llega es lo de antes.
  a.red = { 'carta-para-editar': 'noLlega' }
  assert.equal(await m.laCarta.editar('p-pastor', { precio: 40 }).listo, true)
  srv.temas['carta-para-editar'].hace = () => vieja
  suelta()
  await pasan()
  srv.temas['carta-para-editar'].hace = real
  assert.equal(el('p-pastor').precio, 40)
  pide()
})

test('con medidas, el precio es el de la primera y las demás no cambian', async () => {
  assert.equal(await m.laCarta.editar('p-mezcal', { precio: 130 }).listo, true)
  assert.deepEqual(c.de('p-mezcal').medidas.map((x) => [x.precioCentavos, x.recetaPb]), [[13_000, 10_000], [22_000, 20_000]])
  assert.equal(await m.laCarta.editar('p-pastor', { medidas: [{ id: 'n-1', nombre: 'Chico' }, { id: 'n-2', nombre: 'Grande', precio: 60 }] }).listo, true)
  assert.deepEqual(c.de('p-pastor').medidas, [{ id: 'n-1', nombre: 'Chico', precioCentavos: 3_800, recetaPb: 10_000 }, { id: 'n-2', nombre: 'Grande', precioCentavos: 6_000, recetaPb: 10_000 }])
  assert.equal(await m.laCarta.editar('p-mezcal', { medidas: [{ id: 'm-1', nombre: 'Copa' }, { id: 'm-2', nombre: 'Doble grande', precio: 220 }] }).listo, true)
  assert.equal(el('p-mezcal').medidas[1].nombre, 'Doble grande')
  assert.deepEqual(c.de('p-mezcal').medidas.map((x) => [x.nombre, x.recetaPb]), [['Copa', 10_000], ['Doble grande', 20_000]])
  const quita = m.laCarta.editar('p-mezcal', { medidas: undefined, precio: 220 })
  assert.equal(await quita.listo, true)
  assert.deepEqual([c.de('p-mezcal').medidas, c.de('p-mezcal').precioCentavos], [[], 22_000])
  assert.match(texto(m.pintaFicha('p-pastor')), /Medidas/)
})

test('sección, estación, dónde se ve, lo que lleva y lo que se le pide llegan con las palabras del servidor', async () => {
  const cambios = [{ categoria: 'bebidas' }, { estacion: 'e-brasa' }, { oculto: ['mesa', 'orden'] }, { nota: '' }, { grupos: undefined }, { grupos: ['g-salsa'] }]
  for (const x of cambios) assert.equal(await m.laCarta.editar('p-ribeye', x).listo, true, JSON.stringify(x))
  assert.deepEqual(a.mandadas('guardar-platillo').map((x) => x.cuerpo.cambio), [
    { seccionId: 's-beb' }, { estacionId: 'e-brasa' }, { seVe: { puntoDeVenta: false, portal: false } }, { descripcion: null }, { grupoIds: [] }, { grupoIds: ['g-salsa'] },
  ])
})

test('agotado se ve en los demás aparatos, y Cocina lo marca sin abrir Negocio', async () => {
  assert.equal(await m.laCarta.agotar('p-pastor', true), true)
  assert.deepEqual(a.mandadas('agotar').map((x) => x.cuerpo), [{ tipo: 'platillo', id: 'p-pastor', agotado: true }])
  const n = await otra(async (x) => {
    await x.traerCarta()
    assert.equal(el('p-pastor', x).agotado, true)
  }, MESERO)
  pantalla.usar({ ...a })
  assert.ok(n)
  // Quien no edita la carta la marca igual, con la de Orden puesta.
  const b = aparato('Cocina', srv)
  const k = await pantalla.abrir(b)
  await entra(k, MESERO)
  await k.traerCarta()
  const listo = k.laCarta.agotar('p-ribeye', true)
  assert.equal(el('p-ribeye', k).agotado, true)
  assert.equal(await listo, true)
  assert.equal(el('p-ribeye', k).agotado, true)
  b.red.agotar = 'noLlega'
  assert.equal(await k.laCarta.agotar('p-huevos', true), false)
  assert.equal(el('p-huevos', k).agotado, undefined)
  assert.equal(b.mandadas('carta-para-editar').length, 0)
  pantalla.usar(a)
})

test('sale de la carta, vuelve, y entra uno nuevo con el id del servidor', async () => {
  assert.equal(await m.laCarta.darDeBaja('p-pastor', true), true)
  assert.equal(c.de('p-pastor').activo, false)
  assert.equal(el('p-pastor').baja, true)
  assert.equal(await m.laCarta.darDeBaja('p-pastor', false), true)
  assert.equal(el('p-pastor').baja, undefined)
  const id = await m.laCarta.darDeAlta({ nombre: 'Tlayuda', categoria: m.CATEGORIAS[1].id, precio: 120.5, nota: '' })
  assert.deepEqual([c.de(id).nombre, c.de(id).precioCentavos, c.de(id).seccionId], ['Tlayuda', 12_050, 's-desayunos'])
  assert.equal(el(id).nombre, 'Tlayuda')
  assert.equal(await m.laCarta.darDeAlta({ nombre: 'Tlayuda', categoria: m.CATEGORIAS[1].id, precio: 100, nota: '' }), false)
  assert.match(avisos(), /Ya hay otro Tlayuda/)
  // La respuesta se perdió: se reconoce por su nombre y no se crea otro.
  a.red['crear-platillo'] = 'pierde'
  const otroId = await m.laCarta.darDeAlta({ nombre: 'Sope', categoria: 'tacos', precio: 30, nota: '' })
  assert.equal(c.de(otroId).nombre, 'Sope')
  assert.equal(c.platillos.filter((p) => p.nombre === 'Sope').length, 1)
})

test('el orden se guarda, y si otra persona la acomodó no se le pasa por encima', async () => {
  const v = m.laCarta.mover('p-hongos', 'p-ribeye')
  assert.deepEqual(enSeccion('tacos'), ['p-hongos', 'p-ribeye', 'p-pastor'])
  assert.equal(await v.listo, true)
  assert.deepEqual(a.mandadas('ordenar-carta')[0].cuerpo, { seccionId: 's-tacos', antes: ['p-ribeye', 'p-pastor', 'p-hongos'], platilloIds: ['p-hongos', 'p-ribeye', 'p-pastor'] })
  v()
  await pasan()
  assert.deepEqual(enSeccion('tacos'), ['p-ribeye', 'p-pastor', 'p-hongos'])
  await otra((n) => n.laCarta.mover('p-pastor', 'p-ribeye').listo)
  assert.equal(await m.laCarta.mover('p-hongos', 'p-ribeye').listo, false)
  await pasan()
  assert.deepEqual(enSeccion('tacos'), ['p-pastor', 'p-ribeye', 'p-hongos'])
})

test('varios precios de una vez: todos o ninguno, y se deshacen juntos menos el que otra persona cambió', async () => {
  const como = { cuanto: 10, en: 'porcentaje', cierra: 5 }
  const nuevos = (ids) => new Map(ids.map((id) => [id, m.precioNuevo(el(id).precio, como)]))
  const v = m.laCarta.ponerPrecios(nuevos(['p-pastor', 'p-ribeye', 'p-huevos']), como)
  assert.equal(await v.listo, true)
  assert.deepEqual(['p-pastor', 'p-ribeye', 'p-huevos'].map((id) => c.de(id).precioCentavos), [4_000, 10_500, 10_000])
  await otra((n) => n.laCarta.editar('p-huevos', { precio: 111 }).listo)
  v()
  await pasan(80)
  assert.deepEqual(['p-pastor', 'p-ribeye', 'p-huevos'].map((id) => c.de(id).precioCentavos), [3_800, 9_500, 11_100])
  assert.match(avisos(), /Se quedó como está: Huevos al gusto/)
  await otra((n) => n.laCarta.editar('p-pastor', { precio: 39 }).listo)
  assert.equal(await m.laCarta.ponerPrecios(nuevos(['p-pastor', 'p-ribeye']), como).listo, false)
  assert.deepEqual(['p-pastor', 'p-ribeye'].map((id) => c.de(id).precioCentavos), [3_900, 9_500])
  assert.match(avisos(), /Alguien más cambió Taco al pastor\. No se movió ningún precio/)
})

test('lo que la pantalla enseña antes de cambiar varios precios es lo que hace el servidor', () => {
  for (let i = 0; i < 4_000; i++) {
    const centavos = 1 + Math.floor(Math.random() * 90_000)
    const como = { cuanto: (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 90)), en: Math.random() < 0.5 ? 'pesos' : 'porcentaje', cierra: [1, 5, 10][Math.floor(Math.random() * 3)] }
    const suyo = Number(m.elDelMotor(BigInt(centavos), como.en === 'pesos' ? { centavos: como.cuanto * 100 } : { puntosBase: como.cuanto * 100 }, BigInt(como.cierra * 100)))
    assert.equal(Math.round(m.precioNuevo(centavos / 100, como) * 100), suyo, JSON.stringify({ centavos, como }))
  }
})

test('las opciones cambian en todos, conservan lo que gastan y no se pisan', async () => {
  const g = m.GRUPOS['g-salsa']
  assert.equal(g.modo, 'una')
  const v = m.laCarta.ponerGrupo('g-salsa', { ...g, opciones: [...g.opciones, { id: 'o-3', nombre: 'Habanero', precio: 5 }] })
  assert.equal(m.GRUPOS['g-salsa'].opciones.length, 3)
  assert.equal(await v.listo, true)
  assert.deepEqual(c.grupos[0].opciones.map((o) => [o.nombre, o.precioCentavos, o.gasta.length]), [['Verde', 0, 1], ['Roja', 0, 0], ['Habanero', 500, 0]])
  await otra((n) => n.laCarta.ponerGrupo('g-salsa', { ...n.GRUPOS['g-salsa'], nombre: 'Salsas' }).listo)
  // Lo que no se guardó no se queda pintado.
  a.red.todo = 'noLlega'
  assert.equal(await m.laCarta.ponerGrupo('g-salsa', { ...m.GRUPOS['g-salsa'], opciones: m.GRUPOS['g-salsa'].opciones.slice(0, 1) }).listo, false)
  assert.equal(m.GRUPOS['g-salsa'].opciones.length, 3)
  a.red = {}
  const mia = m.GRUPOS['g-salsa']
  assert.equal(await m.laCarta.ponerGrupo('g-salsa', { ...mia, opciones: mia.opciones.slice(0, 2) }).listo, false)
  await pasan()
  assert.equal(c.grupos[0].opciones.length, 3)
  assert.deepEqual([m.GRUPOS['g-salsa'].nombre, m.GRUPOS['g-salsa'].opciones.length], ['Salsas', 3])
  v()
  await pasan()
  assert.equal(c.grupos[0].opciones.length, 3)
})

test('una pregunta nueva nace en su platillo, y los grupos de ejemplo no se ofrecen', async () => {
  const id = await m.laCarta.agregarGrupo('p-pastor')
  assert.deepEqual(c.de('p-pastor').grupoIds, [id])
  assert.deepEqual(el('p-pastor').grupos, [id])
  assert.equal(await m.laCarta.ponerGrupo(id, { ...m.GRUPOS[id], nombre: 'Tortilla', modo: 'una', opciones: [{ id: 'x-1', nombre: 'Maíz' }, { id: 'x-2', nombre: 'Harina' }] }).listo, true)
  assert.deepEqual([c.grupos[1].nombre, c.grupos[1].minimo, c.grupos[1].maximo], ['Tortilla', 1, 1])
  const html = texto(m.pintaFicha('p-pastor'))
  assert.match(html, /Salsa/)
  assert.doesNotMatch(html, /Término|Guarnición|Para llevar/)
})

test('nada sale con la sesión de otra persona, ni le toca lo que no se pudo', async () => {
  let suelta
  a.red['ficha-de-platillo'] = { espera: new Promise((r) => (suelta = r)) }
  const uno = m.laCarta.editar('p-pastor', { precio: 40 })
  const dos = m.laCarta.editar('p-ribeye', { precio: 1 })
  const tres = m.laCarta.agotar('p-huevos', true)
  await pasan(5)
  m.salir()
  await entra(m, GERENTE)
  const deja = m.laCarta.mirarCarta(null)
  a.red = {}
  suelta()
  assert.deepEqual(await Promise.all([uno.listo, dos.listo, tres]), [false, false, false])
  assert.equal(c.de('p-huevos').agotado, false)
  await pasan()
  assert.deepEqual([c.de('p-pastor').precioCentavos, c.de('p-ribeye').precioCentavos], [3_800, 9_500])
  assert.doesNotMatch(avisos(), /No se guardó/)
  assert.equal(el('p-pastor').precio, 38)
  deja()
})

test('en el aparato no queda qué platillo ni cuánto costaba', async () => {
  a.red['guardar-platillo'] = 'noLlega'
  a.red.intento = 'noLlega'
  await m.laCarta.editar('p-pastor', { precio: 40 }).listo
  a.red['crear-platillo'] = 'pierde'
  await m.laCarta.darDeAlta({ nombre: 'Secreto de la casa', categoria: 'tacos', precio: 77, nota: '' })
  const guardado = [...a.local.values()].join()
  assert.match(guardado, /guardar-platillo/)
  assert.doesNotMatch(guardado, /Taco|Secreto|precioCentavos|"cambio"/)
})

test('al volver a Orden se ve la de Orden, y al regresar a Negocio otra vez completa', async () => {
  const deja = m.laCarta.mirarCarta('p-hongos')
  await m.laCarta.editar('p-pastor', { precio: 40 }).listo
  deja()
  await m.traerCarta()
  assert.equal(el('p-hongos').baja, true)
  assert.equal(el('p-pastor').precio, 40)
  m.laCarta.mirarCarta(null)
  assert.equal(el('p-hongos').baja, undefined)
  await pasan()
  assert.deepEqual(enSeccion('tacos'), ['p-ribeye', 'p-pastor', 'p-hongos'])
})

test('recargar o cerrar con algo sin guardar pregunta; ya guardado, no', async (t) => {
  const alCerrar = []
  const de = globalThis.window.addEventListener
  t.after(() => void (globalThis.window.addEventListener = de))
  globalThis.window.addEventListener = (que, hace) => void (que === 'beforeunload' && alCerrar.push(hace))
  m = await pantalla.abrir(a)
  await ve(m, DUENA)
  let suelta
  a.red['guardar-platillo'] = { espera: new Promise((r) => (suelta = r)) }
  const uno = m.laCarta.editar('p-pastor', { precio: 39 })
  const dos = m.laCarta.editar('p-huevos', { precio: 92 })
  await pasan()
  const seCierra = () => {
    let si = true
    for (const hace of alCerrar) hace({ preventDefault: () => (si = false) })
    return si
  }
  assert.equal(el('p-huevos').precio, 92, 'ya se ve, y todavía no sale')
  assert.equal(seCierra(), false)
  a.red = {}
  suelta()
  assert.deepEqual([await uno.listo, await dos.listo], [true, true])
  assert.equal(seCierra(), true)
})

test('un precio que otra persona puso y nunca se vio no se cambia encima, aunque haya llegado debajo de lo suyo', async () => {
  let suelta
  a.red['ficha-de-platillo'] = { espera: new Promise((r) => (suelta = r)) }
  const uno = m.laCarta.editar('p-pastor', { precio: 39 })
  await pasan()
  a.red = {}
  await otra((n) => n.laCarta.editar('p-pastor', { precio: 60 }).listo)
  m.laCarta.mirarCarta('p-huevos')
  await pasan()
  assert.equal(m.laCarta.cartaDelServidor().find((p) => p.id === 'p-pastor').precio, 60, 'llegó')
  assert.equal(el('p-pastor').precio, 39, 'pero se sigue viendo lo suyo')
  const dos = m.laCarta.editar('p-pastor', { precio: 41 })
  suelta()
  assert.deepEqual([await uno.listo, await dos.listo], [false, false])
  assert.equal(c.de('p-pastor').precioCentavos, 6_000)
  await pasan()
  assert.equal(el('p-pastor').precio, 60)
  // Ya visto, sí.
  assert.equal(await m.laCarta.editar('p-pastor', { precio: 41 }).listo, true)
})

test('varios precios con la respuesta perdida también se deshacen, sin hacerse dos veces', async () => {
  const como = { cuanto: 10, en: 'pesos', cierra: 1 }
  // Se pierde la que los cambia, no la vista previa.
  const de = a.fetch
  a.fetch = async (url, x) => {
    const r = await de.call(a, url, x)
    if (url.endsWith('cambiar-precios') && !JSON.parse(x.body).soloVer) throw new TypeError('se perdió')
    return r
  }
  const v = m.laCarta.ponerPrecios(new Map([['p-pastor', 48], ['p-huevos', 100]]), como)
  assert.equal(await v.listo, true)
  a.fetch = de
  assert.deepEqual([c.de('p-pastor').precioCentavos, c.de('p-huevos').precioCentavos], [4_800, 10_000])
  v()
  await pasan()
  assert.deepEqual([c.de('p-pastor').precioCentavos, c.de('p-huevos').precioCentavos], [3_800, 9_000])
  assert.equal(c.ops.size, 1)
})

test('lo que no se supo y al final sí se guardó se puede deshacer', async () => {
  a.red = { 'guardar-platillo': 'pierde', intento: 'noLlega' }
  const v = m.laCarta.editar('p-pastor', { precio: 39 })
  assert.equal(await v.listo, false)
  a.red = {}
  await m.revisar()
  await pasan()
  assert.equal(el('p-pastor').precio, 39)
  v()
  await pasan()
  assert.equal(c.de('p-pastor').precioCentavos, 3_800)
  assert.doesNotMatch(avisos(), /No hay nada que deshacer/)
})

test('al salir con algo en camino: a quien entra no se le dice nada ni ve sus opciones; a quien salió, al volver', async () => {
  let suelta
  a.red['carta-para-editar'] = { espera: new Promise((r) => (suelta = r)) }
  void m.laCarta.ponerGrupo('g-salsa', { ...m.GRUPOS['g-salsa'], opciones: [{ id: 'o-1', nombre: 'Verde', precio: 7 }, { id: 'o-2', nombre: 'Roja' }] })
  void m.laCarta.editar('p-pastor', { precio: 39 })
  await pasan()
  assert.equal(m.GRUPOS['g-salsa'].opciones[0].precio, 7)
  a.red = {}
  m.salir()
  await entra(m, GERENTE)
  assert.notEqual(m.GRUPOS['g-salsa'].opciones[0].precio, 7)
  const deja = m.laCarta.mirarCarta(null)
  suelta()
  await pasan()
  assert.doesNotMatch(avisos(), /Revisa/)
  assert.equal(c.de('p-pastor').precioCentavos, 3_800)
  deja()
  m.salir()
  await ve(m, DUENA)
  assert.match(avisos(), /Revisa: las opciones de Salsa, Taco al pastor/)
})

test('el platillo nuevo es el de quien lo agregó, aunque llegue tarde la respuesta de quien estaba antes', async () => {
  let suelta
  a.red['crear-platillo'] = { espera: new Promise((r) => (suelta = r)) }
  void m.laCarta.darDeAlta({ nombre: 'De Dora', categoria: 'tacos', precio: 10, nota: '' })
  await pasan()
  m.salir()
  a.red = {}
  await ve(m, GERENTE)
  let sigue
  a.red['carta-para-editar'] = { espera: new Promise((r) => (sigue = r)) }
  const suyo = m.laCarta.darDeAlta({ nombre: 'De Gabi', categoria: 'tacos', precio: 20, nota: '' })
  await pasan()
  suelta()
  await pasan()
  a.red = {}
  sigue()
  assert.equal(c.de(await suyo).nombre, 'De Gabi')
})

/** Entra en Cocina con ese PIN y deja andar al vigía hasta que se cumpla. */
async function enCocina(k, pin, hasta) {
  await entra(k, pin)
  k.ponerRuta('cocina')
  const para = k.arrancarMotor()
  for (let i = 0; i < 100 && !hasta(); i++) await new Promise((r) => setTimeout(r, 20))
  para()
}
const conCocina = () => (srv.temas.cocina = { roles: ['dueno', 'gerente', 'mesero', 'cocina'], hace: () => ({ ahora: new Date().toISOString(), huella: 'h1', comandas: [], estaciones: [], minutos: { apurar: 8, atrasada: 14 } }) })

test('en Cocina «Agotados» sale solo si a ese puesto le toca la carta, y no espera a que lleguen las comandas', async () => {
  conCocina()
  const b = aparato('Cocina', srv)
  let k = await pantalla.abrir(b)
  await enCocina(k, COCINA, () => b.mandadas('carta').length)
  await pasan()
  assert.doesNotMatch(texto(k.pintaCocina()), /Agotados/, 'el servidor no se la da')
  k.salir()
  srv.temas.carta.roles = [...srv.temas.carta.roles, 'cocina']
  k = await pantalla.abrir(b)
  let suelta
  b.red.cocina = { espera: new Promise((r) => (suelta = r)) }
  await enCocina(k, COCINA, () => /Agotados/.test(texto(k.pintaCocina())))
  assert.match(texto(k.pintaCocina()), /Agotados/, 'aunque las comandas tarden')
  suelta()
  await pasan()
  pantalla.usar(a)
})
