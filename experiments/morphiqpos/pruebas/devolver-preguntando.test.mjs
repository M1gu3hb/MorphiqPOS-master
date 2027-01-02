// Al devolver, de cada platillo que salió del almacén se pregunta «¿Se puede volver a vender?». Ninguna respuesta sale puesta, y sin
// contestarlas todas no se devuelve. Y «Devolver» siempre a la vista: si su botón no se ve, lo trae la píldora. El papel, de verdad y sin navegador; el servidor, de mentira (conexion-tickets-motor.mjs).
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'

import { conCorte } from './conexion-corte-motor.mjs'
import { aparato, pantallaConMotor, servidorDeMentira } from './conexion-motor.mjs'
import { conVentas } from './conexion-tickets-motor.mjs'
import { conGanchos, piezas, texto } from './pantalla-viva.mjs'

const DUENA = '0901'
let pantalla, srv, lo, a, m
before(
  async () =>
    void (pantalla = await pantallaConMotor(
      `
      export * as vivo from '~/site/datos/tickets-vivos'
      import { vivir } from 'react'
      import { traducirVenta } from '~/site/datos/traducir-ventas'
      import { ticketsVivos } from '~/site/datos/tickets-vivos'
      import { PapelDeDevolucion } from '~/routes/piezas/tickets-devolver'
      import { useDevolver } from '~/routes/piezas/tickets-estado'
      import { DevolverAMano } from '~/routes/piezas/tickets-a-mano'
      export const abrirPildora = (props) => vivir(() => createElement(DevolverAMano, props), ['DevolverAMano'])
      export function abrirPapel(id) {
        let d
        function Papel() {
          const v = traducirVenta(ticketsVivos().enteras.get(id), { dia: 'hoy' })
          d = useDevolver(v, () => {})
          return createElement(PapelDeDevolucion, { v, d, alSalir() {}, alVerBoton() {} })
        }
        const p = vivir(Papel, ['PapelDeDevolucion', 'OtraVez', 'AUnToque', 'Motivos'])
        return { arbol: () => p.arbol(), d: () => (p.arbol(), d) }
      }
    `,
      { react: conGanchos() },
    )),
)
after(() => pantalla.cerrar())
globalThis.location ??= new URL('http://localhost/morphiqpos/ventas')
/** La ventana de mentira: `hayBarra`, la barra de abajo del teléfono y de la tableta parada. */
const ventana = (hayBarra) =>
  void (globalThis.matchMedia = (q) => ({ matches: hayBarra && q === '(max-width: 1023px), (orientation: portrait)', addEventListener() {}, removeEventListener() {} }))
ventana(false)
beforeEach(async () => {
  srv = servidorDeMentira({ [DUENA]: { id: 'd', quien: 'Dora Prueba', rol: 'dueno' } })
  conCorte(srv)
  lo = conVentas(srv)
  a = aparato('Mostrador', srv)
  m = await pantalla.abrir(a)
  const { persona } = await m.puerta.probarPin(DUENA)
  m.entrar(persona)
  m.asentar()
})

async function papel(v) {
  await m.vivo.traerVentas()
  m.vivo.mirar(v.id)
  await m.vivo.traerVenta(v.id)
  const p = m.abrirPapel(v.id)
  const todas = () => piezas(p.arbol())
  const grupos = () => todas().filter((e) => e.props.role === 'radiogroup' && /volver a vender/.test(e.props['aria-label'] ?? ''))
  const opciones = (nombre) => piezas(grupos().find((g) => g.props['aria-label'].startsWith(nombre))).filter((e) => e.props.role === 'radio')
  return {
    d: p.d,
    lee: () => texto(p.arbol()).replace(/\s+/g, ' '),
    preguntan: () => grupos().map((g) => g.props['aria-label'].split(':')[0]),
    puestas: () => grupos().map((g) => piezas(g).filter((e) => e.props['aria-checked'] === true).map(texto).join()),
    contesta: (nombre, que) => opciones(nombre).find((o) => texto(o) === que).props.onClick(),
    seDevuelve: () => !todas().find((e) => e.type?.name === 'Boton' && /^Devolver( \$|$)/.test(texto(e))).props.disabled,
    confirma: async () => (await p.d().confirmar(), a.mandadas('devolver-venta').at(-1)?.cuerpo),
  }
}
/** Dos aguas y unos tacos que salieron del almacén, y un cover que no. */
const cena = () => lo.cobra([['Agua', 2, 117_98, true], ['Tacos', 1, 172_01, true], ['Cover', 1, 50_00]], [['efectivo', 339_99]])
const r = (v, i) => `${v.id}-r${i}`

test('pregunta sólo por lo que salió del almacén, sin nada puesto; sin contestar todo no se devuelve', async () => {
  const v = cena()
  const p = await papel(v)
  assert.deepEqual(p.preguntan(), [])
  p.d().mover(r(v, 2), 1)
  p.d().setMotivo('Llegó mal')
  assert.deepEqual([p.preguntan(), p.seDevuelve()], [[], true])
  p.d().mover(r(v, 0), 1)
  p.d().mover(r(v, 1), 1)
  assert.match(p.lee(), /¿Se puede volver a vender\?/)
  assert.deepEqual([p.preguntan(), p.puestas(), p.seDevuelve()], [['Agua', 'Tacos'], ['', ''], false])
  p.contesta('Agua', 'Sí')
  assert.deepEqual([p.puestas(), p.seDevuelve()], [['Sí', ''], false])
  assert.equal(await p.confirma(), undefined, 'falta una: no sale nada')
  p.contesta('Tacos', 'No')
  assert.deepEqual([p.puestas(), p.seDevuelve()], [['Sí', 'No'], true])
  assert.deepEqual((await p.confirma()).seVenden, [{ renglonId: r(v, 0), si: true }, { renglonId: r(v, 1), si: false }])
  assert.equal(v.devs.length, 1)
})

test('lo que se regresa al ticket olvida su respuesta; con una pieza menos, no', async () => {
  const v = cena()
  const p = await papel(v)
  p.d().mover(r(v, 0), 2)
  p.contesta('Agua', 'Sí')
  p.d().mover(r(v, 0), -1)
  assert.deepEqual(p.puestas(), ['Sí'])
  p.d().mover(r(v, 0), -1)
  assert.deepEqual(p.preguntan(), [])
  p.d().mover(r(v, 0), 1)
  assert.deepEqual(p.puestas(), [''])
  p.d().vaciar()
  p.d().mover(r(v, 0), 1)
  assert.deepEqual(p.puestas(), [''])
})

test('«Devolver todo» también pregunta por cada uno', async () => {
  const v = cena()
  const p = await papel(v)
  p.d().ponerTodo()
  p.d().setMotivo('Llegó mal')
  assert.deepEqual([p.preguntan(), p.seDevuelve()], [['Agua', 'Tacos'], false])
  p.contesta('Agua', 'No')
  p.contesta('Tacos', 'No')
  const cuerpo = await p.confirma()
  assert.deepEqual([cuerpo.todo, cuerpo.renglones, cuerpo.seVenden.map((x) => x.si)], [true, [], [false, false]])
  assert.equal(v.estado, 'devuelta')
})

/** La cena, y además dos refrescos que invitó la casa. */
const conInvitada = () => lo.cobra([['Agua', 2, 117_98, true], ['Refresco', 2, 0, true], ['Tacos', 1, 172_01, true]], [['efectivo', 289_99]])

test('lo invitado se pregunta con lo último que se devuelve, con todas sus piezas; antes no, y no cambia cuánto sale', async () => {
  const v = conInvitada()
  const p = await papel(v)
  p.d().mover(r(v, 0), 2)
  assert.deepEqual(p.preguntan(), ['Agua'])
  p.d().mover(r(v, 2), 1)
  p.d().setMotivo('Llegó mal')
  assert.deepEqual([p.preguntan(), p.puestas()], [['Agua', 'Tacos', 'Refresco (cortesía)'], ['', '', '']])
  assert.match(p.lee(), /2 Refresco \(cortesía\)/)
  p.contesta('Agua', 'Sí')
  p.contesta('Tacos', 'No')
  assert.equal(p.seDevuelve(), false, 'falta la que se invitó')
  assert.equal(await p.confirma(), undefined)
  p.contesta('Refresco', 'Sí')
  assert.deepEqual([p.seDevuelve(), p.d().monto, p.d().piezas], [true, 289.99, { [r(v, 0)]: 2, [r(v, 2)]: 1 }])
  assert.deepEqual((await p.confirma()).seVenden, [{ renglonId: r(v, 0), si: true }, { renglonId: r(v, 2), si: false }, { renglonId: r(v, 1), si: true }])
  assert.deepEqual([v.estado, v.devs.length, v.devs[0].consumo], ['devuelta', 1, 289_99])
})

test('si algo se regresa al ticket, lo invitado ya no se pregunta y olvida su respuesta', async () => {
  const v = conInvitada()
  const p = await papel(v)
  p.d().ponerTodo()
  p.contesta('Agua', 'Sí')
  p.contesta('Refresco', 'Sí')
  p.d().mover(r(v, 0), -1)
  assert.deepEqual([p.preguntan(), p.puestas()], [['Agua', 'Tacos'], ['Sí', '']])
  p.d().mover(r(v, 0), 1)
  assert.deepEqual([p.preguntan(), p.puestas()], [['Agua', 'Tacos', 'Refresco (cortesía)'], ['Sí', '', '']])
})

test('pagada en dos cajas abiertas: sale de las dos de una vez, y se pregunta una', async () => {
  lo.cajas.push({ id: 'caja-2', nombre: 'Barra', de: 'Otro', alcanza: true })
  const v = lo.cobra([['Agua', 2, 100_00, true]], [['efectivo', 60_00, 5_00, 'caja-1'], ['efectivo', 40_00, 7_01, 'caja-2']])
  const p = await papel(v)
  p.d().ponerTodo()
  p.d().setMotivo('Llegó mal')
  assert.deepEqual([p.preguntan(), p.seDevuelve()], [['Agua'], false])
  // De cada cajón se dice cuánto.
  assert.match(p.lee(), /De Caja 1/)
  assert.match(p.lee(), /De Barra/)
  p.contesta('Agua', 'Sí')
  const cuerpo = await p.confirma()
  assert.deepEqual([cuerpo.por, cuerpo.seVenden], [[{ pagoId: v.pagos[0].id, centavos: 65_00 }, { pagoId: v.pagos[1].id, centavos: 47_01 }], [{ renglonId: r(v, 0), si: true }]])
  assert.equal(v.estado, 'devuelta')
})

test('si la otra se quedó abierta de otro día, se devuelve en dos: se pregunta con la última, que es la que se lleva los platillos', async () => {
  const v = lo.cobra([['Agua', 2, 100_00, true], ['Refresco', 1, 0, true]], [['efectivo', 60_00, 0, 'caja-1'], ['efectivo', 40_00, 0, 'de-ayer']])
  lo.deAyer = ['de-ayer']
  const primera = await papel(v)
  primera.d().ponerTodo()
  primera.d().setMotivo('Llegó mal')
  assert.deepEqual([primera.preguntan(), primera.seDevuelve()], [[], true])
  assert.deepEqual((await primera.confirma()).seVenden, [])
  // Aquélla ya hizo su corte.
  lo.deAyer = []
  const ultima = await papel(v)
  ultima.d().ponerTodo()
  assert.deepEqual(ultima.preguntan(), ['Agua', 'Refresco (cortesía)'])
})

// ─── La píldora ─────────────────────────────────────────────────────────────

/** Un botón de mentira en su papel: `falta` es lo primero que está sin contestar. */
function unBoton() {
  const visto = { mira: null, soltado: 0, fue: [], margen: null }
  globalThis.IntersectionObserver = class {
    constructor(dice, { rootMargin }) {
      visto.margen = rootMargin
      visto.mira = (ratio) => dice([{ intersectionRatio: ratio }])
    }
    observe() {}
    disconnect() {
      visto.soltado++
    }
  }
  const pieza = (cual) => ({ scrollIntoView: () => visto.fue.push(cual) })
  const hay = {}
  const boton = { ...pieza('botón'), closest: () => ({ querySelector: (que) => (hay[que.split(' ')[0]] ? pieza(hay[que.split(' ')[0]]) : null) }) }
  return { visto, boton, hay }
}
const pildora = (props) => {
  const p = m.abrirPildora(props)
  const una = (f) => piezas(p.arbol()).find(f)
  return {
    seVe: () => una((e) => /ve-a-mano /.test(`${e.props.className ?? ''} `) && 'data-oculto' in e.props).props['data-oculto'] === undefined,
    dice: () => texto(una((e) => e.type?.name === 'BotonLiquido')),
    toca: () => una((e) => e.type?.name === 'BotonLiquido').props.onClick(),
    apagada: () => Boolean(una((e) => e.type?.name === 'BotonLiquido').props.disabled),
  }
}

test('la píldora sale sólo mientras el botón no se ve, y abre el papel', () => {
  const { visto, boton } = unBoton()
  let abre = 0
  const p = pildora({ boton, alDevolver: () => abre++ })
  assert.equal(p.seVe(), false, 'mientras no se sabe, no sale')
  visto.mira(0)
  assert.deepEqual([p.seVe(), p.dice(), p.apagada()], [true, 'Devolver', false])
  p.toca()
  assert.equal(abre, 1)
  visto.mira(1)
  assert.equal(p.seVe(), false)
  assert.equal(pildora({ boton: null, alDevolver() {} }).seVe(), false, 'sin botón no hay nada que traer')
})

test('la barra de abajo sólo se descuenta donde hay barra: en computadora taparía un botón que sí cabe', () => {
  const { visto, boton } = unBoton()
  const con = (hayBarra) => (ventana(hayBarra), pildora({ boton, alDevolver() {} }), visto.margen)
  assert.deepEqual([con(true), con(false)], ['0px 0px -74px', '0px 0px -0px'])
})

test('la píldora no devuelve si falta algo: lleva a lo primero que falta; con todo dicho, sí', () => {
  const { visto, boton, hay } = unBoton()
  let pide = 0
  const d = { monto: 117.98, motivo: null, no: null, preguntas: [{ id: 'a', si: null }], pidiendo: false, confirmar: async () => void pide++ }
  const con = (mas) => {
    const p = pildora({ boton, d: { ...d, ...mas }, alDevolver: () => assert.fail('el papel ya está abierto') })
    visto.mira(0)
    return p
  }
  Object.assign(hay, { '.ve-otra-vez': 'pregunta', '.ve-por-que': 'motivo', '.ve-no': 'por qué no' })
  const p = con({})
  assert.deepEqual([p.seVe(), p.dice()], [true, 'Devolver $117.98'])
  p.toca()
  hay['.ve-otra-vez'] = null
  con({ preguntas: [{ id: 'a', si: true }] }).toca()
  con({ preguntas: [], motivo: 'Llegó mal', no: 'falta' }).toca()
  assert.deepEqual([visto.fue, pide], [['pregunta', 'motivo', 'por qué no'], 0])
  con({ preguntas: [{ id: 'a', si: false }], motivo: 'Llegó mal' }).toca()
  assert.equal(pide, 1)
  assert.equal(con({ monto: 0 }).apagada(), true, 'sin nada separado no hay qué devolver')
  assert.equal(con({ pidiendo: true }).seVe(), false)
})
