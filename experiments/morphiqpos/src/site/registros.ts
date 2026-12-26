import { useMemo } from 'react'

import { deUnaVenta, enOrden, enTabla, type Suceso } from '~/data/registros'
import { SUELTOS } from '~/data/registros-ejemplo'
import { PERSONAS } from '~/data/personal'
import { fechaDePapel } from '~/data/restaurante'
import { minutoDe } from '~/data/tickets'

import { nombreDeCaja } from './cajas'
import { laMesa } from './nombres'
import { nombreDeMesa, useSesion, type Sesion } from './sesion'
import { useVentas } from './tickets'

// Lo que pasó, de donde ya está anotado: las ventas, el cajón, lo cancelado y los cortes. Lo que se haga ahora entra solo por
// arriba. Con el motor llega escrito del servidor (datos/registros-vivos.ts); cuál de los dos es lo escoge datos/registros.ts.

type Dia = Suceso['dia']
export type RegistrosVivos = Readonly<{
  sucesos: readonly Suceso[]
  /** De qué días ya se sabe qué pasó. */
  llego: Readonly<Record<Dia, boolean>>
  /** Por qué no se pueden ver. */
  porque?: string
}>
/** La hoja de cálculo, y de qué día es: «23-12-2026». */
export type Hoja = Readonly<{ ok: true; tabla: string; fecha: string }> | Readonly<{ ok: false; porque: string }>

const GERENCIA = PERSONAS.find((p) => p.rol === 'duena')!.corto

/** Lo del cajón de este aparato, lo cancelado antes de cobrar y los cortes. */
function deLaSesion(s: Sesion): Suceso[] {
  const caja = nombreDeCaja(s.aqui)
  const enCaja = { dia: 'hoy', clase: 'caja', hilo: 'caja-1', de: caja } as const
  return [
    ...s.movimientos.map((m): Suceso => {
      const folio = /MP-\d+/.exec(m.concepto)?.[0]
      return { ...enCaja, ...(folio && { hilo: `venta-${folio}`, venta: folio }), id: `mov-${m.id}`, minuto: minutoDe(m.hora), quien: m.quien ?? s.turno?.quien.split(' ')[0], dice: m.monto < 0 ? 'sacó del cajón' : 'metió al cajón', detalle: m.para ? `${m.concepto} · ${m.para}` : m.concepto, pesos: m.monto, autorizo: m.autorizo }
    }),
    ...s.cancelaciones.flatMap((c): Suceso[] => (c.clase === 'platillo' ? [{ id: `can-${c.id}`, dia: 'hoy', minuto: minutoDe(c.hora), clase: 'cancelado', quien: c.quien, dice: `canceló ${c.detalle} de ${laMesa(c.mesa)}`, detalle: c.motivo, pesos: -c.monto, autorizo: c.autorizo, hilo: `mesa-${c.mesa}`, de: nombreDeMesa(c.mesa) }] : [])),
    ...(s.cortes ?? []).map((c): Suceso => ({ ...enCaja, id: `corte-${c.folio}`, minuto: minutoDe(c.hora), quien: c.quien.split(' ')[0], dice: `cerró ${c.caja}`, detalle: [c.folio, c.motivo].filter(Boolean).join(' · '), pesos: c.venta, ...(c.motivo && { ojo: 'No cuadró' }) })),
  ]
}

const YA = { hoy: true, ayer: true } as const
export function useRegistros(): RegistrosVivos {
  const s = useSesion()
  const ventas = useVentas()
  return useMemo(() => ({ sucesos: enOrden([...SUELTOS, ...ventas.flatMap((v) => deUnaVenta(v, GERENCIA)), ...deLaSesion(s)]), llego: YA }), [ventas, s.movimientos, s.cancelaciones, s.cortes, s.aqui])
}

/** «23/12/2026», del día que se está viendo. */
function fechaDe(dia: Dia) {
  const [d, m, a] = fechaDePapel().slice(0, 10).split('/').map(Number)
  const f = new Date(a!, m! - 1, d! - (dia === 'ayer' ? 1 : 0))
  return `${String(f.getDate()).padStart(2, '0')}/${String(f.getMonth() + 1).padStart(2, '0')}/${f.getFullYear()}`
}
/** Lo de ese día en una hoja. `elige`: lo que se está viendo. */
export async function hojaDe(dia: Dia, sucesos: readonly Suceso[], elige: (xs: readonly Suceso[]) => readonly Suceso[]): Promise<Hoja> {
  const fecha = fechaDe(dia)
  return { ok: true, tabla: enTabla(elige(sucesos.filter((x) => x.dia === dia)), fecha), fecha: fecha.replaceAll('/', '-') }
}
