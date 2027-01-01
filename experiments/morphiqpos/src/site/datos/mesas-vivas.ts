import type { MesaDelSalon, Salon } from '@morphiqpos/contracts'

import { estaAbierta, libre, puesta, zonasDe } from '~/data/mapa'
import { nombreLimpio, type Persona } from '~/data/personal'
import { MESEROS, ponerMeseros } from '~/data/restaurante'
import { ponerZonas, type Mesa } from '~/data/salon'

import { alCambiarSesion, estado, latir, NINGUNA_MESA, poner, VACIA } from './estado'
import { olvidarEspera } from './espera-viva'
import { llegoElMapa, mapaDeAhora, olvidarMapa, turnoNuevo, volvioAContestar } from './mapa-vivo'
import { mesaALaQueSeVuelve, olvidarLaMesa, recordarLaMesa, revisarLaMesa, volverALaMesa } from './mesa-que-se-atendia'
import { FalloMotor, pedir, SIN_RESPUESTA } from './motor'
import { conEquipo, traducirSalon } from './traducir'

// LAS MESAS QUE MANDA EL MOTOR, puestas donde la pantalla las lee (datos/estado.ts). Aquí se piden y se ponen; cuándo se
// piden lo decide datos/vigia.ts. La última respuesta se guarda en la pestaña para pintar de inmediato al recargar. Dónde va cada
// una lo dice el mapa (datos/mapa-vivo.ts); qué pasa en ella, el salón.

const CLAVE = 'morphiqpos-salon'
/** `desfase`: lo que el reloj del servidor le lleva al de este aparato (ms). */
type Llegado = Readonly<{ de: string; salon: Salon; desfase: number }>
/** Cada cuánto se vuelve a preguntar quién atiende el piso (ms). */
const CADA_EQUIPO = 5 * 60_000

let yo: Persona | null = null
let llegado: Llegado | null = null
/** Lo último que se puso: si llega lo mismo, la pantalla ni se entera. */
let puesto = ''
let puestas = 0
let ids: ReadonlyMap<number, string> = new Map()
/** Cómo se llama cada quien → con qué id se le pasa una mesa. */
let empleos: ReadonlyMap<string, string> = new Map()
let equipoPedido = -CADA_EQUIPO

const recuerda = () => void (yo && llegado && recordarLaMesa(yo, llegado.salon.mesas, estado.mesa, ids.get(estado.mesa)))
let deja: (() => void) | undefined

/** El id con que se le habla al motor de la mesa `n`. */
export const idDeMesa = (n: number) => ids.get(n)

/** Lo que el servidor dijo de la mesa `n`: su cuenta (en un grupo la lleva la principal), su reserva y quién la llama. */
export function mesaDelMotor(n: number): (MesaDelSalon & { cuenta: string | null }) | undefined {
  const mesas = llegado?.salon.mesas ?? []
  const m = mesas.find((x) => x.id === ids.get(n))
  return m && { ...m, cuenta: m.cuentaId ?? mesas.find((x) => x.id === m.unidaA)?.cuentaId ?? null }
}

/** Con qué id se le deja una mesa a quien va en ese lugar de la lista. Nada: nadie, o todavía no llega el equipo. */
export const empleoDe = (mesero: number) => (MESEROS[mesero]?.nadie ? undefined : empleos.get(MESEROS[mesero]?.nombre ?? ''))

/** A qué horas abre hoy el negocio (data/horas.ts → `Tramos`). */
export const abreHoy = () => llegado?.salon.abre
/** ¿Ya se sabe quién es cada quien? */
export const llegoElEquipo = () => empleos.size > 0
/** Todos los que trabajan aquí, con su id: a quién se le puede dejar una propina. */
export const elEquipo = (): readonly Readonly<{ id: string; nombre: string }>[] => [...empleos].map(([nombre, id]) => ({ id, nombre }))

/** Alguien empieza (entró, recargó o relevó a quien estaba): nada de lo de antes; si acaba de recargar, lo que recuerda la pestaña. */
export function empezarSalon(persona: Persona) {
  yo = persona
  llegado = null
  puesto = ''
  ids = new Map()
  empleos = new Map()
  equipoPedido = -CADA_EQUIPO
  olvidarMapa()
  olvidarEspera()
  ponerMeseros(traducirSalon({ zonas: [], mesas: [] }, { ahora: 0, yo: persona.nombre }).meseros)
  poner(VACIA)
  volverALaMesa(persona)
  deja ??= alCambiarSesion(recuerda)
  try {
    const v = JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as Llegado | null
    if (v?.de !== persona.id) return
    llegado = v
    llegoElMapa(0, v.salon)
    ponerLlegado()
  } catch {
    llegado = null // Lo guardado no se entiende: se espera a lo que conteste el servidor.
    olvidarMapa()
  }
}

/** Alguien sale: lo que esta pestaña recordaba del salón se va con él. */
export function olvidarSalon() {
  yo = null
  llegado = null
  olvidarMapa()
  olvidarEspera()
  olvidarLaMesa()
  try {
    sessionStorage.removeItem(CLAVE)
  } catch {}
}

/**
 * A nombre de quién está una reserva, y quién está en la mesa con su teléfono, no se queda en el aparato: al recargar se ve la hora
 * y que llaman; lo demás llega con la respuesta.
 */
const sinNombres = (k: string, v: unknown) => (k === 'reserva' && v ? { ...v, nombre: '' } : k === 'llamada' && v ? { ...v, motivo: 'mesero', comensales: [], renglones: [] } : k === 'enLinea' ? undefined : v)

/** Las de una sección que alguien usa o espera, por su número: lo último que dijo el servidor. */
export function lasEnUso(zona: string): readonly Readonly<{ n: number; porque: 'gente' | 'reserva'; hora?: string }>[] {
  const suyas = (llegado?.salon.mesas ?? []).filter((m) => m.zonaId === zona)
  return suyas.flatMap((m): { n: number; porque: 'gente' | 'reserva'; hora?: string }[] => {
    if (m.estado !== 'libre' && m.estado !== 'limpieza') return [{ n: m.numero, porque: 'gente' }]
    const reserva = m.reserva ?? m.enLinea?.[0]
    return reserva ? [{ n: m.numero, porque: 'reserva', hora: reserva.hora }] : []
  })
}

/** Pide las mesas y, en cuanto `cuando` lo permita, las pone. `sola`: nadie tocó nada (datos/motor.ts). */
export async function traerMesas(cuando?: () => Promise<void>, sola = false) {
  const de = yo
  const turno = turnoNuevo()
  // Cocina no atiende ni pasa mesas.
  if (de && de.rol !== 'cocina' && performance.now() - equipoPedido >= CADA_EQUIPO) void traerEquipo()
  const { datos, hora } = await pedir<Salon>('mesas', {}, { sola })
  await cuando?.()
  // Mientras contestaba, salió o entró alguien más, o ya se pusieron unas que se pidieron después: éstas son de antes.
  if (!de || yo !== de || turno < puestas) return
  puestas = turno
  llegado = { de: de.id, salon: datos, desfase: hora - Date.now() }
  llegoElMapa(turno, datos)
  ponerLlegado()
  revisarLaMesa(de, datos.mesas, ids.get(estado.mesa), (id) => estado.mesas.find((m) => m.id === id)?.n)
  recuerda()
  volvioAContestar()
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(llegado, sinNombres))
  } catch {
    // Sin almacenamiento: al recargar se espera la respuesta.
  }
}

/** A quién se le puede pasar una mesa. Si no hay red, se queda la lista que hay y se vuelve a pedir en la siguiente vuelta. */
export async function traerEquipo() {
  const de = yo
  equipoPedido = performance.now()
  try {
    const { equipo } = (await pedir<{ equipo: readonly { id: string; nombre: string; eresTu: boolean }[] }>('equipo', {}, { sola: true })).datos
    if (!de || yo !== de) return
    const otros = equipo.filter((uno) => !uno.eresTu)
    // Dos que se llaman igual no se distinguen en la lista: se queda el primero. Quien entró es siempre quien entró.
    empleos = new Map([...[...otros].reverse().map((uno) => [nombreLimpio(uno.nombre), uno.id] as const), ...equipo.filter((uno) => uno.eresTu).map((uno) => [de.nombre, uno.id] as const)])
    const todos = conEquipo(MESEROS, otros.map((uno) => uno.nombre))
    if (todos === MESEROS) return
    ponerMeseros(todos)
    if (!repintarSalon()) latir()
  } catch (e) {
    if (yo === de && e instanceof FalloMotor && e.codigo === SIN_RESPUESTA) equipoPedido = -CADA_EQUIPO
  }
}

const SIN_NADIE: ReadonlySet<Mesa['estado']> = new Set<Mesa['estado']>(['libre', 'reservada', 'fuera'])

/** Vuelve a poner lo que hay: cambió el mapa, o quién está en la lista. */
export const repintarSalon = () => ponerLlegado()

function ponerLlegado(): boolean {
  if (!yo || !llegado) return false
  // El mapa va primero: trae a quien tiene mesas de fijo y todavía no estaba en la lista.
  const mapa = mapaDeAhora()
  if (!mapa) return false
  const t = traducirSalon(llegado.salon, { ahora: Date.now() + llegado.desfase, yo: yo.nombre, meseros: MESEROS })
  // Mientras se guarda un número nuevo, las unidas se señalan con el de aquí.
  const suyo = new Map(mapa.mesas.map((m) => [m.id, m.n]))
  const aqui = (n: number) => suyo.get(t.ids.get(n) ?? '') ?? n
  const vivas = new Map(t.mesas.map((m) => [t.ids.get(m.n), { ...m, ...(m.unidaCon !== undefined && { unidaCon: aqui(m.unidaCon) }), ...(m.grupo && { grupo: m.grupo.map(aqui) }) }]))
  // De una sección cerrada, sólo las que siguen en uso, llaman o esperan a quien las apartó: nadie las deja sin atender.
  const enUso = new Set(llegado.salon.mesas.filter((m) => m.estado !== 'libre' || m.reserva || m.enLinea?.length || m.unidaA || m.llamada).map((m) => m.id))
  const mesas = mapa.mesas
    .filter((m) => estaAbierta(mapa, m.zona) || enUso.has(m.id))
    .map((m): Mesa => {
      const viva = vivas.get(m.id)
      if (!viva) return { ...libre(m), parcial: true }
      // Sin gente, es de quien la tiene de fijo.
      return puesta(SIN_NADIE.has(viva.estado) ? { ...viva, mesero: m.mesero } : viva, m)
    })
    .sort((a, b) => a.n - b.n)
  const nuevo = JSON.stringify([mapa, mesas, t.meseros])
  if (nuevo === puesto) return false
  puesto = nuevo
  ids = new Map(mapa.mesas.map((m) => [m.n, m.id]))
  ponerZonas(zonasDe(mapa, mesas))
  ponerMeseros(t.meseros)
  // Lo que lleva cada cuenta llega sumado y sin su detalle: es justo lo que la pantalla llama `previo`.
  const previo = Object.fromEntries(mesas.map((m) => [m.n, m.consumo]))
  // La mesa con la que se está sigue; al recargar, la que se atendía; al empezar, o si la quitaron, la primera.
  const mesa = mesas.some((m) => m.n === estado.mesa) ? estado.mesa : ((mesas.find((m) => m.id === mesaALaQueSeVuelve()) ?? mesas[0])?.n ?? 0)
  poner({ ...estado, mapa, mesa, mesas, previo, sinMesas: mesas.length ? undefined : NINGUNA_MESA })
  return true
}

/** Pasó un minuto: los de cada mesa y la hora de arriba avanzan aunque no haya llegado nada. */
export function pasoUnMinuto() {
  if (!ponerLlegado()) latir()
}

/** No se pueden ver (su puesto, su plan, su sucursal): lo dice el servidor. Las que ya estaban se quedan. */
export const noHayMesas = (porque: string) => poner({ ...estado, sinMesas: porque })
