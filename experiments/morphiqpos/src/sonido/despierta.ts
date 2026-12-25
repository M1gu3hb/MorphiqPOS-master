import { ganancia, sonidoDesbloqueado } from './gestor'

// EL AUDIO, DESPIERTO ANTES DEL PRIMER TOQUE. La primera vez que una pestaña suena, el navegador prende su servicio de audio y la
// pantalla lo espera: de 150 a 200 ms, justo en el primer toque. Preguntarle qué salidas de sonido hay también lo prende, pero por su
// cuenta y sin detener a nadie. No pide permisos, no crea nada y no suena. Quien entra con su PIN no lo necesita: sus
// teclas ya sonaron. Sirve cuando la pestaña se abre con alguien ya dentro.

/** Lo que se deja reposar la pantalla antes (ms). */
const REPOSA = 1000

export function despertarAudio(): () => void {
  const reloj = setTimeout(() => {
    if (!sonidoDesbloqueado() && ganancia() > 0) void navigator.mediaDevices?.enumerateDevices().catch(() => undefined)
  }, REPOSA)
  return () => clearTimeout(reloj)
}
