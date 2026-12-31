import { useSyncExternalStore } from 'react'

import { negocio } from '~/data/negocio'
import { CLAVE_RESERVAS, configDe, enlaceDe, leerConfig, negocioDe, type Config } from '~/reservar/datos/config'
import type { Ajustes, Publicacion } from '~/reservar/datos/tipos'

import { MOTOR } from './datos/encendido'
import { alCambiarSesion } from './datos/estado'
import { mapaDelServidor } from './datos/mapa-vivo'
import { comoVaLoGuardado, direccionDelMotor, guardaReservasEnElMotor, llegaronLasReservas, oyeReservas, porqueNoHayReservas, publicaEnElMotor, reservasDelMotor, seCobraEnLinea } from './datos/reservas-del-motor'
import { enEsteAparato } from './en-este-aparato'

// LO QUE EL NEGOCIO ELIGIÓ PARA SUS RESERVACIONES EN LÍNEA. Vive donde lo lee la página (`CLAVE_RESERVAS`): al guardar aquí, la que
// esté abierta cambia. De fábrica está apagada: nadie puede reservar hasta que se publique. Con el motor, en el servidor
// (datos/reservas-del-motor.ts), y lo ven todas las computadoras del negocio.

const guardado = enEsteAparato<Config>(CLAVE_RESERVAS, (crudo) => leerConfig(crudo, negocioDe(localStorage)))
const useDelMotor = () => useSyncExternalStore(oyeReservas, reservasDelMotor, reservasDelMotor)
export const useReservasEnLinea: () => Config = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? useDelMotor : guardado.usa
export const reservasEnLinea = (): Config => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? reservasDelMotor() : configDe(localStorage))

/** Sólo lo que se tocó: si en otra ventana cambiaron otra cosa, no se pierde. */
export const guardaAjustes = (antes: Ajustes, nuevo: Ajustes): boolean =>
  typeof __MOTOR__ !== 'undefined' && __MOTOR__
    ? guardaReservasEnElMotor(antes, nuevo)
    : guardado.guarda((hay) => {
        const tocado = (Object.keys(nuevo) as (keyof Ajustes)[]).filter((k) => JSON.stringify(antes[k]) !== JSON.stringify(nuevo[k]))
        return { ...hay, ajustes: { ...hay.ajustes, ...Object.fromEntries(tocado.map((k) => [k, nuevo[k]])) } }
      })
/** Publicar, pausar o apagar. El enlace se queda con el nombre que tenía el día que se publicó. Con el motor, cuando contesta. */
export const ponPublicacion = (estado: Publicacion['estado']): boolean | Promise<void> =>
  typeof __MOTOR__ !== 'undefined' && __MOTOR__
    ? publicaEnElMotor(estado, negocio().nombre)
    : guardado.guarda((hay) => ({ ...hay, publicacion: { estado, enlace: hay.publicacion.estado === 'apagada' ? enlaceDe(negocioDe(localStorage).nombre) : hay.publicacion.enlace } }))

/** Dónde se abre en la demostración. Con el motor, la dirección que da el servidor. */
export const direccionDe = (p: Publicacion) => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? (direccionDelMotor() ?? '') : `${location.origin}/morphiqpos/reservas?r=${p.enlace}`)

/** Si ya se puede cobrar en línea. Mientras no, la configuración no lo ofrece y dice por qué. En la demostración, siempre. */
export const seCobra = () => !MOTOR || seCobraEnLinea()
export const SIN_COBRO = 'Todavía no hay con quién cobrar en línea.'
const SIN_PAGINA = 'Falta la dirección de internet donde se abre la página. La pone quien instala el sistema.'

const queLleva = () => (!llegaronLasReservas() || !mapaDelServidor() ? 'falta' : comoVaLoGuardado())
const oyeTodo = (f: () => void) => {
  const [una, otra] = [oyeReservas(f), alCambiarSesion(f)]
  return () => (una(), otra())
}
/** Con el motor, en qué va: si falta que llegue, por qué no llega, y si lo que se tocó ya quedó guardado. */
const useCargaDelMotor = () => {
  const va = useSyncExternalStore(oyeTodo, queLleva, queLleva)
  const { publicacion } = useDelMotor()
  return { cargando: va === 'falta' ? (porqueNoHayReservas() ?? 'Trayendo cómo se reserva…') : null, guarda: va === 'falta' ? 'guardado' : va, sinPagina: publicacion.estado === 'publicada' && !direccionDelMotor() ? SIN_PAGINA : null } as const
}
const LISTO = { cargando: null, guarda: 'guardado', sinPagina: null } as const
export const useCarga: () => Readonly<{ cargando: string | null; guarda: 'guardado' | 'guardando' | 'no'; sinPagina: string | null }> = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? useCargaDelMotor : () => LISTO

/** Corte enseña lo que se quedó de quien no llegó, aunque en esta visita nadie haya pasado por Mesas. Sin página publicada no carga nada. */
export const cuidaElLibroDesdeCorte = () => void (!MOTOR && reservasEnLinea().publicacion.estado !== 'apagada' && import('./libro-en-linea').then((m) => m.cuidaElLibro()))
