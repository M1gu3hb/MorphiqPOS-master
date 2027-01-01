import { Table01Icon } from '@hugeicons/core-free-icons'

import { MESEROS } from '~/data/restaurante'
import type { Mesa } from '~/data/salon'
import { personaActual } from '~/site/persona'
import { nombreDeMesa, sesion } from '~/site/sesion'

import { avisar } from '../aviso'

/**
 * Con quién se quedó la mesa que no era de nadie, ya atendida: si dos la tocan a la vez, es del primero. `antes`: como estaba al
 * tocarla. Si ya era de alguien no cambió de manos, y si la tocó quien no es mesero sigue sin nadie: no hay nada que decir.
 */
export function conQuienQuedo(antes: Mesa): string | undefined {
  const suyo = sesion().mesas.find((m) => m.n === antes.n)?.mesero
  if (suyo === undefined || !MESEROS[antes.mesero]?.nadie || MESEROS[suyo]?.nadie) return undefined
  return suyo === personaActual()?.mesero ? 'Ahora la atiendes tú' : `Ya la atiende ${MESEROS[suyo].corto}`
}

export const avisarAtendida = (antes: Mesa) => avisar({ titulo: `${nombreDeMesa(antes.n)} atendida`, detalle: conQuienQuedo(antes), icono: Table01Icon })

/** Al confirmar un pedido ya se ve que salió: el mismo aviso, y sólo si además la mesa, que no era de nadie, ya es de alguien. */
export function avisarSiSeQuedo(antes: Mesa) {
  if (conQuienQuedo(antes)) avisarAtendida(antes)
}
