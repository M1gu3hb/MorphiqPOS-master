import { leerArranque, pinLibre, VACIO, type Arranque, type Integrante, type PasoArranque } from '~/data/arranque'
import { equipo, nombreLimpio, type Rol } from '~/data/personal'

import { enEsteAparato } from './en-este-aparato'

// EL PRIMER ARRANQUE, guardado mientras se hace: se deja a medias y se sigue donde iba. En la demostración es un negocio aparte:
// no toca el restaurante de muestra. Con el motor, cada paso es su comando (firmas/P30.ts) y aquí sólo queda lo que se ve.

const guardado = enEsteAparato<Arranque>('morphiqpos-arranque', leerArranque)
export const useArranque = guardado.usa
export const comoVa = guardado.lee

/** Lo cambia; si estaba saltado, deja de estarlo. `false`: este aparato no lo dejó guardar. */
export const pon = (paso: PasoArranque, si: Partial<Arranque>) => guardado.guarda((a) => ({ ...a, ...si, saltados: a.saltados.filter((p) => p !== paso) }))
export const salta = (paso: PasoArranque) => guardado.guarda((a) => ({ ...a, saltados: a.saltados.includes(paso) ? a.saltados : [...a.saltados, paso] }))
export const regresa = (a: Arranque) => guardado.guarda(() => a)
export const empiezaDeCero = () => guardado.guarda(() => VACIO)

const azar = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32
export const sumaPersona = (nombre: string, rol: Rol) =>
  guardado.guarda((a) => {
    const nueva: Integrante = { id: crypto.randomUUID(), nombre: nombreLimpio(nombre), rol, pin: pinLibre([...equipo().map((p) => p.pin), ...a.gente.map((g) => g.pin)], azar) }
    return { ...a, gente: [...a.gente, nueva], saltados: a.saltados.filter((p) => p !== 'gente') }
  })
export const quitaPersona = (id: string) => guardado.guarda((a) => ({ ...a, gente: a.gente.filter((g) => g.id !== id) }))
