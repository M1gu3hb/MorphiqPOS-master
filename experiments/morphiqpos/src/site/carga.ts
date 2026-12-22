import { CARGA, CURVAS } from '~/tokens'
import { fullSobreIcono, iconoSobreFull } from '~/ui/logo'

import { ponerBarra, prefs } from './prefs'

// LA PANTALLA DE CARGA (index.html → #arranque): el degradado de la marca desde el primer cuadro y, al centro, el ícono
// de la app que se arma. Cubre la espera del JS y se convierte en la entrada.
//
// · Animada sólo la primera vez que la pestaña abre, con la puerta cerrada. Se va cuando su «m» ya quedó formada y la
//   entrada está lista, sin pasar de 3 s (tokens.ts → CARGA). Al irse, el ícono se vuelve el logo de la entrada (su
//   recuadro se disuelve, el símbolo viaja y el nombre sale de él) y el degradado se recoge hacia el teclado, donde
//   queda la luz de siempre. La entrada llega debajo con sus propios tiempos, los de siempre.
// · Al recargar, con el turno abierto o en «calma»: el logo quieto y un fundido corto, en cuanto hay algo que ver.
// · Nunca estorba: un toque o una tecla la salta, y los dígitos tecleados cuentan para el PIN. Si el ícono tarda en
//   llegar, no se le espera.
// Qué toca se decide antes de pintar, en assets/head.js, que deja aquí sus anotaciones.

type Nota = {
  /** Va animada (deja de ir si el ícono no llega a tiempo). */
  viva: boolean
  /** Cuándo abrió y cuándo empezó a moverse el ícono (0: aún no llega), en el reloj de la página. */
  desde: number
  icono: number
  /** Alguien tocó o tecleó; `teclas`, los dígitos. */
  saltada: boolean
  teclas: string
  /** Para enterarse de cualquiera de las tres cosas. */
  avisa: (() => void) | null
  /** Deja de escuchar los toques y las teclas. */
  fin: () => void
}

const nota = typeof window === 'undefined' ? undefined : (window as { __carga?: Nota }).__carga
const capa = typeof document === 'undefined' ? null : document.getElementById('arranque')

/** ¿Va animada? Entonces la entrada espera a que le toque irse. */
export const cargaViva = () => Boolean(nota?.viva && capa?.isConnected)
/** ¿El ícono está ahí para convertirse en el logo? */
export const iconoListo = () => cargaViva() && Boolean(nota?.icono)

const espera = (ms: number) => new Promise<void>((ya) => window.setTimeout(ya, ms))

/** Espera a que toque irse: con la «m» formada y `listo` cumplido, al llegar al tope, o en cuanto alguien la salte. */
export function cuandoToque(listo: Promise<unknown>): Promise<void> {
  if (!nota) return Promise.resolve()
  const queda = (hasta: number) => Math.max(0, hasta - performance.now())
  return new Promise((irse) => {
    let puede = false
    let reloj = 0
    const mirar = () => {
      window.clearTimeout(reloj)
      if (!puede) return
      const falta = !nota.viva || nota.saltada ? 0 : queda(Math.min(nota.desde + CARGA.tope, nota.icono ? nota.icono + CARGA.formada : Infinity))
      if (falta > 0) reloj = window.setTimeout(mirar, falta)
      else irse()
    }
    void Promise.race([listo.catch(() => {}), espera(queda(nota.desde + CARGA.tope))]).then(() => {
      puede = true
      nota.avisa = mirar
      mirar()
    })
  })
}

let suelta = false
/**
 * La carga se va (una sola vez). Con el ícono en su sitio, sale volando hacia `logo` y el degradado se recoge hacia
 * `placa`; devuelve de dónde parte el logo, para que viaje con él. Si no, se funde y devuelve `null`.
 */
export function soltarCarga(logo: HTMLElement | null, placa: Element | null): DOMRect | null {
  if (suelta) return null
  suelta = true
  ponerBarra(prefs().tema)
  if (!capa) return null
  const quitar = (ms: number) =>
    window.setTimeout(() => {
      capa.remove()
      document.documentElement.removeAttribute('data-carga')
    }, ms + 60)
  if (!iconoListo() || !logo) {
    capa.setAttribute('data-sale', '')
    quitar(CARGA.fundido)
    return null
  }
  const icono = capa.querySelector<HTMLElement>('.a-arranque-icono')!
  const luz = capa.querySelector<HTMLElement>('.a-arranque-luz')!
  const de = icono.getBoundingClientRect()
  const a = iconoSobreFull(logo.getBoundingClientRect())
  const p = placa?.getBoundingClientRect()
  const [x, y] = p?.width ? [p.left + p.width / 2, p.top + p.height / 2] : [innerWidth / 2, innerHeight * 0.58]
  // Debajo de la entrada y encima del fondo: sus piezas llegan sobre el degradado que se recoge.
  capa.setAttribute('data-vuela', '')
  icono.style.transformOrigin = '0 0'
  icono.animate([{ transform: 'none' }, { transform: `translate(${a.left - de.left}px, ${a.top - de.top}px) scale(${a.width / de.width})` }], { duration: CARGA.vuelo, easing: CURVAS.vaiven, fill: 'both' })
  // Ya formado, el dibujo es el mismo y sólo se disuelve el recuadro. A medio armar (la saltaron) su ticket está en otra
  // parte: se quita en cuanto llega el del logo, para que no se vean dos.
  const formado = performance.now() - (nota?.icono ?? 0) >= CARGA.formada
  icono.animate([{ opacity: 1 }, { opacity: 0 }], formado ? { duration: CARGA.vuelo * 0.5, easing: 'ease-in', fill: 'both' } : { duration: 130, fill: 'both' })
  luz.style.setProperty('--a-arranque-x', `${x}px`)
  luz.style.setProperty('--a-arranque-y', `${y}px`)
  // De cubrir hasta la esquina más lejana a ser un resplandor detrás de las teclas, que se apaga donde está la luz.
  const lejos = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  luz.animate([{ '--a-arranque-r': `${lejos * 3}px` }, { '--a-arranque-r': `${p?.height ?? 360}px` }] as Keyframe[], { duration: CARGA.cierra, easing: CURVAS.vaiven, fill: 'both' })
  luz.animate([{ opacity: 1, easing: 'linear' }, { opacity: 1, offset: 0.4, easing: 'ease-in-out' }, { opacity: 0 }], { duration: CARGA.cierra, fill: 'both' })
  quitar(CARGA.cierra)
  return fullSobreIcono(de)
}

/** Con la entrada ya escuchando: se le entregan los dígitos que se teclearon durante la carga. */
export function entregarTeclas() {
  if (!nota) return
  nota.fin()
  nota.avisa = null
  const teclas = nota.teclas
  nota.teclas = ''
  for (const key of teclas) window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
}
