import { CLAVE_RESERVAS, configDe, enlaceDe, leerConfig, negocioDe, type Config } from '~/reservar/datos/config'
import type { Ajustes, Publicacion } from '~/reservar/datos/tipos'

import { enEsteAparato } from './en-este-aparato'
import { MOTOR } from './datos/encendido'

// LO QUE EL NEGOCIO ELIGIÓ PARA SUS RESERVACIONES EN LÍNEA. Vive donde lo lee la página (`CLAVE_RESERVAS`): al guardar aquí, la que
// esté abierta cambia. De fábrica está apagada: nadie puede reservar hasta que se publique.

const guardado = enEsteAparato<Config>(CLAVE_RESERVAS, (crudo) => leerConfig(crudo, negocioDe(localStorage)))
export const useReservasEnLinea = guardado.usa
export const reservasEnLinea = () => configDe(localStorage)

/** Sólo lo que se tocó: si en otra ventana cambiaron otra cosa, no se pierde. */
export const guardaAjustes = (antes: Ajustes, nuevo: Ajustes) =>
  guardado.guarda((hay) => {
    const tocado = (Object.keys(nuevo) as (keyof Ajustes)[]).filter((k) => JSON.stringify(antes[k]) !== JSON.stringify(nuevo[k]))
    return { ...hay, ajustes: { ...hay.ajustes, ...Object.fromEntries(tocado.map((k) => [k, nuevo[k]])) } }
  })
/** Publicar, pausar o apagar. El enlace se queda con el nombre que tenía el día que se publicó. */
export const ponPublicacion = (estado: Publicacion['estado']) =>
  guardado.guarda((hay) => ({ ...hay, publicacion: { estado, enlace: hay.publicacion.estado === 'apagada' ? enlaceDe(negocioDe(localStorage).nombre) : hay.publicacion.enlace } }))

/** Dónde se abre en la demostración. Con su dominio, cada negocio tendrá el suyo. */
export const direccionDe = (p: Publicacion) => `${location.origin}/morphiqpos/reservas?r=${p.enlace}`
/** Corte enseña lo que se quedó de quien no llegó, aunque en esta visita nadie haya pasado por Mesas. Sin página publicada no carga nada. */
export const cuidaElLibroDesdeCorte = () => void (!MOTOR && reservasEnLinea().publicacion.estado !== 'apagada' && import('./libro-en-linea').then((m) => m.cuidaElLibro()))
