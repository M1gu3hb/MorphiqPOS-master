// El mapa que manda el servidor, puesto como lo dibuja la pantalla (data/mapa-del-motor.ts), y lo que se le regresa al
// guardarlo (site/datos/guardar-mapa.ts). Corre con `npm test`.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { mesaEn, PISO, SALA, uuid } from './conexion-mesas.mjs'
import { aparato, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'

let pantalla, m
before(async () => {
  pantalla = await pantallaConMotor(`
    export { armar } from '~/site/datos/mapa-vivo'
    export { loQueCambio } from '~/site/datos/guardar-mapa'
    export * as R from '~/data/mapa'`)
  m = await pantalla.abrir(aparato('Mostrador', servidorDeMentira({})))
})
after(() => pantalla.cerrar())

const PISOS = [{ id: PISO, nombre: 'Piso 1', orden: 0 }]
const zona = (n, nombre, orden, pisoId = PISO) => ({ id: uuid(n), nombre, orden, pisoId })
const vieja = (n, zonaId, x, y, mas = {}) => mesaEn(n, zonaId, 0, 0, { acomodo: null, x, y, ...mas })
const dentro = (mapa) => {
  for (const x of mapa.mesas) {
    const r = m.R.deLaPestana(mapa, mapa.secciones.find((s) => s.id === x.zona).pestana).lugar[x.zona]
    assert.ok(x.x - x.w / 2 >= r.x0 - 0.05 && x.x + x.w / 2 <= r.x1 + 0.05 && x.y - x.h / 2 >= r.y0 - 0.05 && x.y + x.h / 2 <= r.y1 + 0.05, `la mesa ${x.n} queda fuera de su sección`)
  }
}
const ida = (salon) => {
  const crudo = { ...salon, version: 'v1', siguienteNumero: 99 }
  return { crudo, mapa: m.armar(salon) }
}
/** El servidor ya guardó eso. */
const guardado = (mapa) => {
  const { pisos, zonas, mesas } = m.R.paraElServidor(mapa)
  const dos = (v) => Math.round(v * 100) / 100
  return { pisos, zonas, mesas: mesas.map((x) => ({ ...mesaEn(x.numero, x.zonaId, 0, 0), ...x, acomodo: { ...x.acomodo, x: dos(x.acomodo.x), y: dos(x.acomodo.y), ancho: dos(x.acomodo.ancho), alto: dos(x.acomodo.alto) } })) }
}

test('las acomodadas quedan donde están, y con lo mismo sale el mismo mapa', () => {
  const salon = { pisos: PISOS, zonas: [zona(901, 'Sala', 0)], mesas: [mesaEn(1, SALA, 15, 15), mesaEn(2, SALA, 40, 30)] }
  const mapa = m.armar(salon)
  assert.deepEqual(mapa.mesas.map(({ id, n, x, y }) => [id, n, x, y]), [[uuid(1), 1, 15, 15], [uuid(2), 2, 40, 30]])
  assert.equal(m.armar({ ...salon, mesas: salon.mesas.map((x) => ({ ...x, estado: 'ocupada', personas: 3 })) }), mapa)
  assert.equal(m.R.loQueNoCuadra(mapa), null)
})

test('el plano crece hasta que caben, y la barra tiene su fondo', () => {
  const salon = { pisos: PISOS, zonas: [zona(901, 'Sala', 0), zona(902, 'Barra', 1)], mesas: [mesaEn(1, SALA, 15, 15), mesaEn(2, SALA, 15, 90)] }
  const mapa = m.armar(salon)
  assert.ok(mapa.pestanas[0].alto > 90)
  assert.equal(mapa.secciones.find((s) => s.nombre === 'Barra').barra, true)
  dentro(mapa)
})

test('las que nadie acomodó aquí (las del sistema de antes) no se enciman ni se salen', () => {
  const mesas = Array.from({ length: 24 }, (_, i) => vieja(i + 1, i % 5 === 4 ? null : i % 2 ? uuid(902) : SALA, (i % 6) * 130, Math.floor(i / 6) * 120))
  const mapa = m.armar({ zonas: [{ id: SALA, nombre: 'Sala' }, { id: uuid(902), nombre: 'Terraza' }], mesas })
  assert.equal(mapa.mesas.length, 24)
  assert.deepEqual(mapa.secciones.map((s) => s.nombre), ['Salón', 'Sala', 'Terraza'])
  assert.equal(m.R.loQueNoCuadra(mapa), null)
  dentro(mapa)
})

test('un negocio sin nada: un piso, una sección y ninguna mesa', () => {
  const mapa = m.armar({ zonas: [], mesas: [] })
  assert.deepEqual([mapa.pestanas.length, mapa.secciones.length, mapa.mesas.length], [1, 1, 0])
})

test('lo que se guarda vuelve igual, y ya no hay nada que mandar', () => {
  const mesas = Array.from({ length: 9 }, (_, i) => vieja(i + 1, i < 6 ? SALA : uuid(902), (i % 3) * 130, Math.floor(i / 3) * 120))
  const { crudo, mapa } = ida({ zonas: [{ id: SALA, nombre: 'Sala' }, { id: uuid(902), nombre: 'Barra' }], mesas })
  const primero = m.loQueCambio({ crudo, mapa }, mapa)
  // La primera vez se acomoda todo: el piso, las secciones en él y las mesas.
  assert.deepEqual([primero.pisos.length, primero.zonas.length, primero.mesas.length, primero.quitar], [1, 2, 9, undefined])
  const otra = ida(guardado(mapa))
  assert.equal(m.loQueCambio(otra, otra.mapa), null)
  for (const x of mapa.mesas) {
    const suya = otra.mapa.mesas.find((y) => y.id === x.id)
    assert.ok(Math.abs(suya.x - x.x) < 0.01 && Math.abs(suya.y - x.y) < 0.01, `la mesa ${x.n} se movió sola`)
  }
})

test('quitar una mesa y una sección: sólo van ellas', () => {
  const salon = { pisos: PISOS, zonas: [zona(901, 'Sala', 0), zona(902, 'Terraza', 1)], mesas: [mesaEn(1, SALA, 15, 15), mesaEn(2, SALA, 40, 15)] }
  const base = ida(salon)
  const va = { ...base.mapa, secciones: base.mapa.secciones.filter((s) => s.id === SALA), mesas: base.mapa.mesas.filter((x) => x.n === 1) }
  assert.deepEqual(m.loQueCambio(base, va), { version: 'v1', quitar: { zonas: [uuid(902)], mesas: [uuid(2)] } })
})

test('un piso vacío que aquí no se enseña no se borra por accidente', () => {
  const base = ida({ pisos: [...PISOS, { id: uuid(802), nombre: 'Azotea', orden: 1 }], zonas: [zona(901, 'Sala', 0)], mesas: [mesaEn(1, SALA, 15, 15)] })
  assert.equal(base.mapa.pestanas.length, 1)
  assert.equal(m.loQueCambio(base, base.mapa), null)
})

test('se edite lo que se edite, en otro aparato ninguna mesa cambia de lugar ni de sección', () => {
  const { R } = m
  let semilla = 7
  const cual = (de) => de[(semilla = (semilla * 1103515245 + 12345) % 2147483648) % de.length]
  const FORMAS = ['redonda', 'cuadrada', 'rectangular']
  for (let k = 0; k < 14; k++) {
    const mesas = Array.from({ length: 4 + k }, (_, i) => vieja(i + 1, i % 3 ? SALA : uuid(902), (i % 5) * 130, Math.floor(i / 5) * 120, { capacidad: 1 + ((i * 5 + k) % 8), forma: FORMAS[(i + k) % 3] }))
    let s = m.armar(guardado(m.armar({ zonas: [{ id: SALA, nombre: 'Sala' }, { id: uuid(902), nombre: k % 2 ? 'Barra' : 'Terraza' }], mesas })))
    for (let i = 0; i < 25; i++) {
      const { n } = cual(s.mesas.length ? s.mesas : [{ n: 0 }])
      const [z, z2] = [cual(s.secciones).id, cual(s.secciones).id]
      const piso = cual(s.pestanas).id
      const [que, hace] = cual([
        ['añadir', () => R.anadirMesa(s, z)],
        ['correr', () => R.correrMesa(s, n, cual([-6, -2, 0, 2, 6]), cual([-6, 0, 4]))],
        ['quitar', () => R.quitarMesa(s, n)],
        ['sillas', () => R.ponerSillas(s, n, cual([1, 2, 4, 6, 10]))],
        ['girar', () => R.girarMesa(s, n)],
        ['pasar', () => R.pasarASeccion(s, n, z2)],
        ['sección nueva', () => R.seccionNueva(s, piso)],
        ['quitar sección', () => R.quitarSeccion(s, z)],
        ['sacar sección', () => R.sacarSeccion(s, z)],
        ['juntar sección', () => R.juntarSeccion(s, z, piso)],
        ['piso nuevo', () => R.pisoNuevo(s)],
        ['acomodar', () => R.acomodarSecciones(s, s.secciones.map((x) => x.id))],
      ])
      const hecho = hace()
      if (!hecho.ok) continue
      const aqui = R.mapaDe(hecho.salon)
      const otra = ida(guardado(aqui))
      const alla = otra.mapa
      assert.deepEqual(alla.mesas.map((x) => [x.id, x.zona]).sort(), aqui.mesas.map((x) => [x.id, x.zona]).sort(), que)
      for (const x of aqui.mesas) {
        const y = alla.mesas.find((q) => q.id === x.id)
        assert.ok(Math.abs(y.x - x.x) < 0.02 && Math.abs(y.y - x.y) < 0.02, `${que}: la mesa ${x.n} se movió sola`)
      }
      assert.equal(m.loQueCambio(otra, alla), null, que)
      s = alla
    }
  }
})
