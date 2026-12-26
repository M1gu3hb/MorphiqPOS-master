import { useEffect, useMemo, useState } from 'react'

import { buscarVentas, ventaDelDia, type EstadoDeVenta, type Hallada, type Venta } from '~/data/tickets'
import type { useGesto } from '~/site/sesion'
import type { PasoLeido } from '~/site/datos/traducir-ventas'
import { useVentas } from '~/site/tickets'

import type { Hecho } from './tickets-estado'
import { ventasDelMotor } from './tickets-motor'

// Qué ventas salen en la tira. En la demostración están todas en el aparato; con el motor las busca y las cuenta el servidor
// (tickets-motor.ts). La pantalla no nota la diferencia.

export type Filtro = 'todas' | 'abiertas' | 'devueltas' | 'canceladas'
export const DE: Readonly<Record<Filtro, readonly EstadoDeVenta[]>> = { todas: ['cobrada', 'parte', 'devuelta', 'cancelada'], abiertas: ['abierta'], devueltas: ['parte', 'devuelta'], canceladas: ['cancelada'] }

/** Lo de un día completo, no sólo lo que ya se bajó: la venta y la propina que dice el corte, ya sin lo devuelto. */
export type DelDia = Readonly<{ ventas: number; venta: number; propina: number; /** De lo que se restó, lo que era de otro día. */ deOtroDia: number; /** Sólo con el motor: cuánto suman se dice hasta que se cuente la caja. */ sinMonto?: boolean }>
export type Lista = Readonly<{
  halladas: readonly Hallada[]
  /** Cuántas hay de cada una: los números de las pestañas. */
  cuantas: (f: Filtro) => number
  /** Lo que se buscó, si no salió aquí, cuántas veces sale en Todas. */
  enTodas: number
  dias: Readonly<Record<Venta['dia'], DelDia>>
  /** Esa venta, si ya se sabe de ella. */
  una: (id: string | null) => Venta | undefined
  /** Se llegó por su dirección y todavía no se sabe cuál es: mientras, no se enseña otra. */
  vieneEnCamino: (id: string | null) => boolean
  lugar: (v: Venta) => number
  esNueva: (id: string) => boolean
  /** Hay más al llegar abajo. `vuelta` cambia con cada página. */
  hayMas: boolean
  vuelta: number
  pedirMas: () => void
  /** Sólo con el motor: por qué todavía no hay nada que enseñar. */
  espera?: { dice: string; reintentar?: () => void }
}>

const DE_UNA = 40
const cuenta = (v: Venta) => v.estado === 'cobrada' || v.estado === 'parte'

function useListaAqui(texto: string, filtro: Filtro): Lista {
  const ventas = useVentas()
  const [caben, setCaben] = useState(DE_UNA)
  /** Las que ya estaban al entrar: lo que llega después entra por arriba. */
  const [vistas] = useState(() => new Set(ventas.map((v) => v.id)))
  useEffect(() => setCaben(DE_UNA), [texto, filtro])
  // Buscando se busca en todas, también en las abiertas: quien escribe «mesa 7» no sabe si ya se cobró.
  const halladas = useMemo(() => {
    const suyas = ventas.filter((v) => DE[filtro].includes(v.estado) || (texto && filtro === 'todas'))
    return texto ? buscarVentas(suyas, texto) : suyas.map((venta) => ({ venta, por: [] }))
  }, [ventas, texto, filtro])
  const del = (dia: Venta['dia']): DelDia => ({ ventas: ventas.filter((v) => v.dia === dia && cuenta(v)).length, ...ventaDelDia(ventas, dia) })
  return {
    halladas: halladas.slice(0, caben),
    cuantas: (f) => ventas.filter((v) => DE[f].includes(v.estado)).length,
    enTodas: texto && filtro !== 'todas' && !halladas.length ? buscarVentas(ventas, texto).length : 0,
    dias: { hoy: del('hoy'), ayer: del('ayer') },
    una: (id) => ventas.find((v) => v.id === id),
    vieneEnCamino: () => false,
    lugar: (v) => ventas.indexOf(v),
    esNueva: (id) => !vistas.has(id),
    hayMas: halladas.length > caben,
    vuelta: caben,
    pedirMas: () => setCaben((n) => n + DE_UNA),
  }
}

/** El ticket que se está viendo: si ya llegó entero, qué se le puede hacer y lo que le ha pasado. En la demostración ya está todo aquí. */
export type ElTicket = Readonly<{
  llego: boolean
  porque?: string
  reintentar: () => void
  /** Lo que dice su botón, si no es «Reintentar». */
  boton?: string
  /** Un texto dice por qué no. */
  seDevuelve: boolean | string
  pasos: readonly PasoLeido[]
  /** Lo último que se devolvió, mientras se pueda deshacer. */
  hecho: Hecho | null
  /** Lo que se mandó y no se sabe si pasó. */
  dudas: readonly { gesto: ReturnType<typeof useGesto>; que: string }[]
  regresada: (operacionId: string) => void
}>
const nada = () => {}
const useTicketAqui = ({ estado }: Venta): ElTicket => ({ llego: true, reintentar: nada, seDevuelve: estado !== 'devuelta', pasos: [], hecho: null, dudas: [], regresada: nada })

export const useLista: (texto: string, filtro: Filtro) => Lista = ventasDelMotor ? ventasDelMotor.useLista : useListaAqui
export const useTicket: (v: Venta) => ElTicket = ventasDelMotor ? ventasDelMotor.useTicket : useTicketAqui
/** Con el motor, el ticket entero se pide al verlo. */
export const useVer: (id: string | null) => void = ventasDelMotor ? ventasDelMotor.useVer : nada
