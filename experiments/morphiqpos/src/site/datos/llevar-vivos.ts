import type { ParaLlevarEnPantalla, PedidoParaLlevar } from '@morphiqpos/contracts'

import { lineaDePieza } from '~/data/cocina'
import { cuentaDe, ponerMinuto, type LineaLlevar, type Pedido } from '~/data/llevar'

import { ponerPedidos } from '../llevar'
import { alCambiarRuta, rutaActual } from '../router'
import { alCambiarSesion, estado } from './estado'
import { alCambiarCuenta, cartaAlDia, leerla, ponerBolsas, verCuenta } from './ordenes-vivas'
import { pedir } from './motor'
import { minutoDelNegocio, traducirPedido } from './traducir-orden'

// LAS BOLSAS QUE MANDA EL MOTOR, puestas en la repisa (site/llevar.ts). Lo suyo (a nombre de quién, para qué hora) llega en una
// lista; lo que lleva cada una es su cuenta, como la de cualquier mesa (datos/ordenes-vivas.ts). Cada cuenta se vuelve a leer
// cuando cambió su resumen, y de vez en cuando por si acaso. Nombres y teléfonos no se guardan en el aparato.

/** Por si algo cambió sin que se notara en el resumen (ms). */
const CADA_CUENTA = 30_000

let lista: ParaLlevarEnPantalla | null = null
/** Qué vuelta le tocó a cada una: su número de cuenta en la pantalla no cambia mientras exista. */
let vueltas = new Map<string, number>()
let leidas = new Map<string, Readonly<{ resumen: string; cuando: number }>>()
/** Se está yendo con su gesto: se queda como estaba hasta que termine. */
let yendose = new Map<string, Pedido>()
/** Las que se van a cobrar al tomarlas. Lo sabe este aparato: el servidor sólo sabe si ya se pagó. */
let pagaAhora = new Set<string>()
let puestos: readonly Pedido[] = []
let puesto = ''
let quien = 0

export function empezarLlevar() {
  quien++
  lista = null
  vueltas = new Map()
  leidas = new Map()
  yendose = new Map()
  pagaAhora = new Set()
  puestos = []
  puesto = ''
  ponerPedidos([], false)
  if (oye) return
  oye = true
  alCambiarCuenta((id) => vueltas.has(id) && acomodar())
  // Lo que cocina va terminando se ve en la bolsa.
  let cocina = estado.cocina
  alCambiarSesion(() => {
    if (cocina === estado.cocina) return
    cocina = estado.cocina
    acomodar()
  })
  let antes = rutaActual()
  alCambiarRuta(() => {
    const llego = antes !== rutaActual() && rutaActual() === RUTA
    antes = rutaActual()
    // Al abrir la repisa se piden ya, sin esperar la vuelta. Si no se pudo, lo repite el vigía, que es quien lo dice.
    if (llego) void traerPedidos().catch(() => undefined)
  })
}
let oye = false
const RUTA = 'para-llevar'
/** Cuál se pidió al último, y cuál es la última que se puso: una que contesta tarde ya es de antes. */
let pedida = 0
let ultima = 0

function repartirVueltas(pedidos: readonly PedidoParaLlevar[]) {
  const siguen = new Map(pedidos.flatMap((p) => (vueltas.has(p.cuentaId) ? [[p.cuentaId, vueltas.get(p.cuentaId)!] as const] : [])))
  // La de hoy se queda con su número tal cual; la de otro día que traiga el mismo, con el que siga.
  for (const p of [...pedidos].sort((a, b) => Number(a.deOtroDia) - Number(b.deOtroDia))) {
    if (siguen.has(p.cuentaId)) continue
    const tomadas = new Set(pedidos.filter((x) => x.numero === p.numero).map((x) => siguen.get(x.cuentaId)))
    let v = 0
    while (tomadas.has(v)) v++
    siguen.set(p.cuentaId, v)
  }
  vueltas = siguen
}

const resumenDe = ({ abiertoEn: _, ...p }: PedidoParaLlevar) => JSON.stringify(p)

/** Las bolsas de la repisa, y la cuenta de las que cambiaron. */
export async function traerPedidos({ cuando, sola = false }: { cuando?: () => Promise<void>; sola?: boolean } = {}) {
  const de = quien
  const esta = ++pedida
  const [{ datos }] = await Promise.all([pedir<ParaLlevarEnPantalla>('para-llevar', {}, { sola }), cartaAlDia(sola)])
  if (de !== quien || esta < ultima) return
  ultima = esta
  repartirVueltas(datos.pedidos)
  ponerBolsas(new Map(datos.pedidos.map((p) => [p.cuentaId, cuentaDe({ numero: p.numero, vuelta: vueltas.get(p.cuentaId) })])))
  const ahora = performance.now()
  const tocan = datos.pedidos.filter((p) => {
    const l = leidas.get(p.cuentaId)
    return !l || l.resumen !== resumenDe(p) || ahora - l.cuando > CADA_CUENTA
  })
  await Promise.all(tocan.map((p) => leerla({ id: p.cuentaId }, sola)))
  await cuando?.()
  if (de !== quien || esta < ultima) return
  leidas = new Map(
    datos.pedidos.flatMap((p) => {
      const antes = leidas.get(p.cuentaId)
      if (!tocan.includes(p)) return antes ? [[p.cuentaId, antes] as const] : []
      return verCuenta(p.cuentaId)?.de ? [[p.cuentaId, { resumen: resumenDe(p), cuando: ahora }] as const] : []
    }),
  )
  lista = datos
  acomodar()
}

function acomodar() {
  if (!lista) return
  const minuto = minutoDelNegocio(lista)
  const { ahora } = lista
  const nuevos = lista.pedidos.flatMap((p): Pedido[] => {
    const c = verCuenta(p.cuentaId)
    if (!c?.de) return []
    const suyo = traducirPedido(p, c.de, { ahora, minuto, vuelta: vueltas.get(p.cuentaId) ?? 0 })
    const enCurso = new Set(c.comandas.filter((x) => !x.servida && (!x.salio || x.porVer)).flatMap((x) => x.piezas.filter((z) => !z.hecha).map((z) => lineaDePieza(x, z))))
    const lineas = c.lineas.map((l): LineaLlevar => ({ id: l.id, sinMandar: (!l.enviada && !suyo.pagado) || undefined, platillo: l.platillo, cantidad: l.cantidad, opciones: l.opciones, nota: l.nota, unitario: l.unitario, detalle: l.dice || undefined, lista: !!l.enviada && !enCurso.has(l.id) }))
    return [{ ...suyo, pagaAhora: pagaAhora.has(p.cuentaId) || undefined, lineas }]
  })
  const estan = new Set(nuevos.map((p) => p.id))
  const todos = [...nuevos.map((p) => yendose.get(p.id) ?? p), ...[...yendose.values()].filter((p) => !estan.has(p.id))]
  const texto = JSON.stringify([minuto, todos])
  if (texto === puesto) return
  puesto = texto
  puestos = todos
  ponerMinuto(minuto)
  ponerPedidos(todos)
}

/** La bolsa se va con su gesto y después sale de la repisa: hasta que se llame lo que devuelve, se queda como estaba. */
export function despedir(p: Pedido): () => void {
  yendose.set(p.id, p)
  return () => {
    yendose.delete(p.id)
    acomodar()
  }
}

/** Las que hay, para reconocer a la que se acaba de abrir. */
export const lasQueHay = () => puestos
export const seCobraAhora = (id: string) => {
  pagaAhora.add(id)
  acomodar()
}
