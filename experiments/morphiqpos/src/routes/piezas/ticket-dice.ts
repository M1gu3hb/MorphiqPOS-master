import { RENGLONES, type PapelId, type RenglonPapel } from '~/data/papel'
import type { Nombre } from '~/ui/senal-dice'
import type { Papel } from '~/ui/impresora'

// CÓMO SE LLAMA CADA CAMBIO DE «TICKET Y FOLIOS» cuando se guarda: «2 copias del ticket, guardadas».

const DEL: Record<PapelId, string> = { ticket: 'del ticket', precuenta: 'de la precuenta', comanda: 'de la comanda', corte: 'del corte' }
const EN: Record<PapelId, string> = { ticket: 'en el ticket', precuenta: 'en la precuenta', comanda: 'en la comanda', corte: 'en el corte' }

export const diceRollo = (v: Papel): Nombre => ({ que: `Rollo de ${v} mm` })
export const diceCopias = (papel: PapelId, n: number): Nombre => ({ que: `${n} ${n === 1 ? 'copia' : 'copias'} ${DEL[papel]}`, dice: n === 1 ? 'guardada' : 'guardadas' })
export const diceFolio = (cual: 'folioDesde' | 'corteDesde', n: number): Nombre => ({ que: `${cual === 'folioDesde' ? 'Siguiente folio' : 'Siguiente corte'}: ${n}` })
export const diceRenglon = (papel: PapelId, r: RenglonPapel, va: boolean): Nombre => ({ que: `${va ? 'Con' : 'Sin'} «${RENGLONES[r]}» ${EN[papel]}` })
export const DICE_MENSAJE: Nombre = { que: 'Mensaje al final' }
