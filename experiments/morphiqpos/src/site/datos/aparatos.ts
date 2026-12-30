import type { Aparato, DeMuestra } from '~/data/aparatos'

import * as ejemplo from '../aparatos'
import * as motor from './aparatos-vivos'

// LOS APARATOS, CON DOS SALIDAS: en la demostración éste se cuenta solo y los demás son de muestra (site/aparatos.ts); con el motor,
// los de la sucursal (datos/aparatos-vivos.ts). Los dos tienen los mismos nombres, y la pantalla no sabe cuál es.

/** Con el motor contesta el servidor; si no se pudo, lo dice datos/vigia.ts con un aviso. */
type Quedo = boolean | Promise<boolean>
/** Cómo estaban, para «Deshacer». Lo que lleva adentro lo sabe quien lo dio. */
export type Cambios = unknown
type Puerto = Pick<typeof ejemplo, 'ESTE' | 'usePorQueFaltan' | 'cajaDeEsteAparato' | 'laEligeSuApp' | 'seDeshace' | 'diceAlQuitar' | 'LO_QUE_SE_AGREGA' | 'LLEVA_CODIGO' | 'esperaAlNuevo' | 'busca' | 'conecta' | 'agrega' | 'ponImpresora' | 'prueba'> & {
  useAparatos: (caso: string | null) => readonly DeMuestra[]
  ponNombre: (id: string, nombre: string) => Quedo
  ponCaja: (id: string, cajaId: string | null) => Quedo
  cierraSesion: (id: string) => Quedo
  quita: (id: string) => Quedo
  cambiosDeAparatos: () => Cambios
  regresaCambios(antes: Cambios, de: Readonly<{ que: string; id: string }>): Quedo
  /** Lo que hace falta para que quitarlo lo decida el servidor: con el PIN de quien lo quita. */
  conSuPin: (a: Aparato) => Readonly<{ de?: 'tuyo'; intenta?: (pin: string) => Promise<Readonly<{ ok: true; autorizo: string }> | Readonly<{ ok: false; porque: string }>> }>
}
const puerto: Puerto = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? motor : ejemplo

export const { ESTE, useAparatos, usePorQueFaltan, cajaDeEsteAparato, laEligeSuApp, seDeshace, diceAlQuitar, conSuPin, LO_QUE_SE_AGREGA, LLEVA_CODIGO, esperaAlNuevo, busca, conecta, agrega, ponImpresora, ponNombre, ponCaja, cierraSesion, quita, cambiosDeAparatos, regresaCambios, prueba } = puerto
