import type { ReporteDePeriodo } from '@morphiqpos/contracts'
import { useEffect, useState } from 'react'

import type { Periodo, Reporte } from '~/data/reportes'

import { FalloMotor, pedir } from './motor'
import { deDiaADia, haceDias, hoyDeTrabajo, traducirReporte } from './traducir-reporte'

// EL REPORTE CON EL MOTOR: se pide al escoger el periodo. Es una pregunta: nada se guarda en el aparato.

type Fechas = Readonly<{ desde: string; hasta: string }>
type Escogido = Fechas & Pick<Reporte, 'id' | 'nombre' | 'cuando' | 'contra'>

/** Los mismos periodos de siempre: siete días, treinta, o los que se escojan. Cada día se compara con el de una semana antes. */
function escoger(id: Periodo, libre: Fechas): Escogido {
  const hasta = hoyDeTrabajo()
  if (id === 'semana') return { id, desde: haceDias(hasta, 6), hasta, nombre: 'Esta semana', cuando: 'de esta semana', contra: 'la semana pasada' }
  if (id === 'mes') return { id, desde: haceDias(hasta, 29), hasta, nombre: 'Este mes', cuando: 'de este mes', contra: 'una semana antes' }
  const cuando = deDiaADia(libre.desde, libre.hasta)
  return { id, ...libre, nombre: `D${cuando.slice(1)}`, cuando, contra: 'una semana antes' }
}

export type ElReporte = Readonly<{ r: Reporte | null; /** Por qué no se ve. */ porque?: string; reintentar: () => void }>

/** Mientras llega el que se pidió, se sigue viendo el de antes. */
function useReporte(periodo: Periodo, libre: Fechas): ElReporte {
  const [r, setR] = useState<Reporte | null>(null)
  const [porque, setPorque] = useState<string>()
  const [vez, setVez] = useState(0)
  const { desde, hasta } = libre
  useEffect(() => {
    let sigue = true
    const { desde: de, hasta: al, ...suyo } = escoger(periodo, { desde, hasta })
    setPorque(undefined)
    pedir<ReporteDePeriodo>('reporte', { desde: de, hasta: al }).then(
      ({ datos }) => sigue && setR({ ...suyo, ...traducirReporte(datos) }),
      (e: unknown) => {
        if (!(e instanceof FalloMotor)) throw e
        if (sigue) setPorque(e.message)
      },
    )
    return () => void (sigue = false)
  }, [periodo, periodo === 'libre' ? desde : '', periodo === 'libre' ? hasta : '', vez])
  return { r, porque, reintentar: () => setVez((n) => n + 1) }
}

/** Sin el motor es `null`, y nada de esto queda en el armado (como `delMotor`, en caja-del-motor.ts). */
export const reporteDelMotor = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? { useReporte } : null
