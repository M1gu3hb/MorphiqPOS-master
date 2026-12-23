import type { Puerto } from '../sesion'

import { Todavia } from './todavia'

// LA SALIDA DEL MOTOR: las mismas acciones que memoria.ts, cada una con su comando en el servidor. Hoy el motor sólo sabe
// entrar, salir, decir quién entró (datos/acceso.ts) y dar las mesas (datos/mesas-vivas.ts), así que aquí no hay ninguna
// todavía. Cada comando que llegue se agrega a `CON_COMANDO` y ya.

const CON_COMANDO: Partial<Puerto> = {}

/** Para lo que empieza mucho antes de guardarse (llenar una reserva, elegir a dónde se muda): se dice al principio, no al final. */
export function exigirComando(accion: keyof Puerto) {
  if (!CON_COMANDO[accion]) throw new Todavia(accion)
}

/** Cerrado por omisión: una acción que nadie conectó no pasa de largo ni se queda sólo en esta pantalla. */
export const servidor = new Proxy(CON_COMANDO, {
  get: (hay, que: string) =>
    hay[que as keyof Puerto] ??
    (() => {
      throw new Todavia(que)
    }),
}) as Puerto
