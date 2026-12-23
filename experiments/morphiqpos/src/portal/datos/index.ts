import { entornoReal } from './almacen'
import { creaAparato } from './aparato'
import { esCaso, puertaDeCaso } from './casos'
import { comoPide } from './muestra'
import type { Puerta } from './tipos'

// LA PUERTA DE DATOS DEL PORTAL. La página sólo entra por aquí. Hoy contesta este mismo aparato (la demostración); cuando
// esté el servidor, se escoge aquí y la página no cambia.

/** Cada cuánto avanza la cocina de mentira. */
const LATIDO = 1000

/** La mesa que dice la dirección del código: `?mesa=5`. */
export const mesaDe = (busca: URLSearchParams) => (/^\d{1,3}$/.test(busca.get('mesa') ?? '') ? Number(busca.get('mesa')) : null)

export function abrePuerta(direccion = location.search): Puerta {
  const q = new URLSearchParams(direccion)
  const caso = q.get('caso')
  if (esCaso(caso)) return comoPide(puertaDeCaso(caso), q)
  const p = creaAparato({ mesa: mesaDe(q), entorno: entornoReal() })
  setInterval(() => void p.late(), LATIDO)
  return comoPide(p, q)
}
