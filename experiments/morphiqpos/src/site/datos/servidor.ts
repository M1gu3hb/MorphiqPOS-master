import type { Puerto } from '../sesion'

import { caja } from './comandos/caja'
import { cobro } from './comandos/cobro'
import { cocina } from './comandos/cocina'
import { estaConectada } from './comandos/comando'
import { mesas } from './comandos/mesas'
import { orden } from './comandos/orden'
import { Todavia } from './todavia'

// LA SALIDA DEL MOTOR: las mismas acciones que memoria.ts, cada una con su comando en el servidor. Van por tema en
// datos/comandos/, uno por archivo, para que cada quien conecte el suyo sin estorbarle a nadie. Este archivo no se toca.
// Todo se arma al pedirlo y no al cargar el archivo: así, al construir apagado, nada de esto queda en lo publicado.

let armados: Readonly<Record<string, unknown>> | undefined
const comandos = () => (armados ??= { ...mesas(), ...orden(), ...cocina(), ...cobro(), ...caja() })

/**
 * Para lo que empieza mucho antes de guardarse (llenar una reserva, elegir a dónde se muda): se dice al principio, no al
 * final. `editarCajas`: ponerles nombre, monto y reglas, que no es una acción de la sesión y todavía no se guarda.
 */
export function exigirComando(accion: keyof Puerto | 'editarCajas') {
  if (!estaConectada(comandos()[accion])) throw new Todavia(accion)
}

/** Cerrado por omisión: una acción que nadie declaró no pasa de largo ni se queda sólo en esta pantalla. */
export const servidor = () =>
  new Proxy(comandos(), {
    get: (hay, que: string) =>
      hay[que] ??
      (() => {
        throw new Todavia(que)
      }),
  }) as unknown as Puerto
