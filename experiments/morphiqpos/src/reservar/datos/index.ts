import { entornoReal } from '~/portal/datos/almacen'

import { asienta, creaPuerta } from './aparato'
import { ZONA_DE_MUESTRA } from './config'
import { relojDeMuestra } from './reloj'
import { siembra } from './siembra'

// LA PUERTA DE DATOS DE LA PÁGINA. La página sólo entra por aquí. Hoy contesta este aparato (la demostración); cuando esté el
// servidor, se escoge aquí y la página no cambia.

/** El reloj y el disco de este navegador, con la hora de la muestra. */
export function entornoDeMuestra() {
  const t = entornoReal()
  return { ...t, ahora: relojDeMuestra(t.disco, Date.now, ZONA_DE_MUESTRA, (antes) => asienta(t, antes)) }
}
/** El enlace que se abrió: `/r/<enlace>` o `?r=<enlace>`. */
export const enlaceDeRuta = (ruta: string, busca: string) => /\/r\/([^/]+)\/?$/.exec(ruta)?.[1] ?? new URLSearchParams(busca).get('r')

export const abrePuerta = () => creaPuerta({ entorno: entornoDeMuestra(), siembra, pagina: location.pathname })
