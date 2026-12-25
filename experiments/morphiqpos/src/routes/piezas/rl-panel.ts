import type { ReactNode } from 'react'

import type { PasoDelCamino } from '~/reservar/config-dice'
import type { Ajustes, Dia, Plano } from '~/reservar/datos/tipos'

/** Lo que recibe cada pestaña de «Reservas en línea». */
export type DePanel = {
  a: Ajustes
  plano: Plano
  hoy: Dia
  /** «Guardado · Deshacer», junto a lo que se acaba de tocar. */
  guardado: (que: string) => ReactNode
  /** Pone los ajustes nuevos y, si se dice, lleva el teléfono al paso que cambió, con esas personas. */
  alPoner: (que: string, nuevo: Ajustes, paso?: PasoDelCamino, personas?: number) => void
}
