import { llaveDeRuta, mesaDeLlave } from '~/data/llaves'

import { entornoReal } from './almacen'
import { creaAparato } from './aparato'
import { esCaso, puertaDeCaso } from './casos'
import { comoPide } from './muestra'
import { creaServidor } from './servidor'
import { telefonoReal } from './telefono'
import type { Puerta } from './tipos'

// LA PUERTA DE DATOS DEL PORTAL. La página sólo entra por aquí. Con el motor encendido contesta el servidor (servidor.ts); si no,
// este mismo aparato (la demostración). Se pregunta por `__MOTOR__` aquí mismo: así lo del servidor se queda fuera del archivo.

/** Cada cuánto avanza la cocina de mentira. */
const LATIDO = 1000

/** La mesa que dice la dirección del código: `?mesa=5`. */
export const mesaDe = (busca: URLSearchParams) => (/^\d{1,3}$/.test(busca.get('mesa') ?? '') ? Number(busca.get('mesa')) : null)

/** El código con llave (`/m/…`): sólo el negocio sabe de qué mesa es. */
const mesaDeCodigo = (ruta: string) => {
  const llave = llaveDeRuta(ruta)
  return llave ? mesaDeLlave(llave) : null
}

export function abrePuerta(direccion = location.search, ruta = location.pathname): Puerta {
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return creaServidor({ llave: llaveDeRuta(ruta), telefono: telefonoReal() })
  const q = new URLSearchParams(direccion)
  const caso = q.get('caso')
  if (esCaso(caso)) return comoPide(puertaDeCaso(caso), q)
  const p = creaAparato({ mesa: mesaDe(q) ?? mesaDeCodigo(ruta), entorno: entornoReal() })
  setInterval(() => void p.late(), LATIDO)
  return comoPide(p, q)
}
