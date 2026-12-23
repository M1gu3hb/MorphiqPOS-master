import { Discount01Icon } from '@hugeicons/core-free-icons'

import { mxn } from '~/data/restaurante'
import { mesaEnFrase } from '~/site/nombres'
import { alCambiarSesion, cuentaDe, regresarCuenta, sesion, type Sesion } from '~/site/sesion'

import { avisar } from '../aviso'
import { nombreDescuento } from './descuento'

// Un descuento que se quita solo se dice: la cuenta bajó y ya no cabía. Quién lo quita es la sesión (`quitado`).

type QueAvisar = Parameters<typeof avisar>[0]
type SeQuito = Readonly<{ quitado: NonNullable<Sesion['quitado']>; antes: Sesion; despues: Sesion }>

let previa = sesion()
/** El que se acaba de quitar y todavía nadie dice. */
let porDecir: SeQuito | null = null

const deshacer = ({ quitado, antes, despues }: SeQuito): QueAvisar['accion'] => ({
  texto: 'Deshacer',
  alHacer: () => {
    if (!regresarCuenta(quitado.mesa, antes, despues)) avisar({ titulo: `No se deshizo · ${mesaEnFrase(quitado.mesa)}`, detalle: 'La cuenta ya cambió.', tono: 'alerta', icono: Discount01Icon })
  },
})

alCambiarSesion(() => {
  const antes = previa
  const despues = (previa = sesion())
  const { quitado } = despues
  if (!quitado || quitado === antes.quitado) return
  const suyo = (porDecir = { quitado, antes, despues })
  // Lo que bajó la cuenta suele tener su propio aviso, y ahí va también esto (`conElDescuento`). Si no lo tuvo, sale solo.
  queueMicrotask(() => {
    if (porDecir !== suyo) return
    porDecir = null
    avisar({
      titulo: `Se quitó el descuento de ${nombreDescuento(quitado.descuento)} · ${mesaEnFrase(quitado.mesa)}`,
      detalle: quitado.porque === 'todo' ? 'Con la cuenta de ahora la dejaba en cero.' : 'Con la cuenta de ahora pasa del tope. Ponlo otra vez y lo autoriza gerencia.',
      tono: 'alerta',
      icono: Discount01Icon,
      accion: deshacer(suyo),
    })
  })
})

/** El aviso de algo que bajó la cuenta. Si con eso se fue el descuento, lo dice ahí mismo y «Deshacer» regresa las dos cosas. */
export function conElDescuento(aviso: QueAvisar): QueAvisar {
  const suyo = porDecir
  if (!suyo) return aviso
  porDecir = null
  const { quitado, despues } = suyo
  return { ...aviso, detalle: `Se quitó el descuento de ${nombreDescuento(quitado.descuento)}. La cuenta queda en ${mxn(cuentaDe(despues, quitado.mesa))}.`, tono: 'alerta', accion: deshacer(suyo) }
}
