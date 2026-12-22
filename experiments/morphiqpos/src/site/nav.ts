import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

import { alCambiarPrefs, prefs, seMueve, setPersonal } from './prefs'

// LA FORMA DE LA NAVEGACIÓN. Es una sola navegación con dos formas del mismo vidrio: la cápsula que flota abajo y
// la barra lateral (la cápsula girada). De fábrica va de lado en el escritorio y en la tableta acostada, y abajo
// en el teléfono y en la tableta de pie; el panel deja fijarla. De lado puede ir con nombres o plegada a íconos:
// según el ancho, hasta que alguien la pliega o la abre con su botón, y entonces se recuerda.
//
// El cambio de una forma a la otra (por girar la tableta, por el ancho o por el panel) es una transición de vista:
// el vidrio, la marca y cada parada viajan de su sitio viejo al nuevo en vez de cortar (styles/partes/nav.css).

export type FormaNav = 'abajo' | 'lateral'

/** De lado: desde 1024 px de ancho y con la pantalla acostada. Más angosto o de pie, la cápsula. */
const DE_LADO = '(min-width: 1024px) and (orientation: landscape)'
/** Con nombres desde aquí; más angosta, plegada a íconos (la tableta acostada). */
const CON_NOMBRES = '(min-width: 1280px)'

const mq = (q: string) => (typeof matchMedia === 'undefined' ? null : matchMedia(q))
const deLado = mq(DE_LADO)
const conNombres = mq(CON_NOMBRES)

type Estado = { forma: FormaNav; plegada: boolean }

/** Quien entró sólo tiene una pantalla (cocina): lo dice la navegación al pintarse. */
let unaSola = false

function calcular(): Estado {
  const p = prefs()
  const forma: FormaNav = p.navegacion === 'auto' ? (deLado?.matches ? 'lateral' : 'abajo') : p.navegacion
  // En automático: con nombres donde hay ancho, salvo que no haya más que una parada que nombrar.
  const plegada = p.lateral === 'auto' ? unaSola || !conNombres?.matches : p.lateral === 'iconos'
  return { forma, plegada }
}

let estado = calcular()
const oyentes = new Set<() => void>()

function marcar() {
  const d = document.documentElement
  d.setAttribute('data-forma-nav', estado.forma)
  if (estado.forma === 'lateral') d.setAttribute('data-lateral', estado.plegada ? 'iconos' : 'nombres')
  else d.removeAttribute('data-lateral')
}

type Vista = { finished: Promise<void>; ready: Promise<void> }
type ConVista = Document & { startViewTransition?: (cambio: () => void) => Vista }

/** Aplica un cambio de forma. Con movimiento (y donde el navegador sabe), como transición de vista. */
function pasar(siguiente: Estado) {
  // Qué cambia: la forma entera (abajo ↔ de lado) o sólo el pliegue (nombres ↔ íconos). El CSS nombra piezas distintas.
  const que = siguiente.forma !== estado.forma ? 'forma' : 'pliega'
  const aplicar = () => {
    estado = siguiente
    marcar()
    // React pinta la forma nueva dentro del cambio: la transición fotografía el antes y el después completos.
    flushSync(() => oyentes.forEach((o) => o()))
  }
  const doc = document as ConVista
  if (!doc.startViewTransition || !seMueve()) return aplicar()
  const d = document.documentElement
  d.setAttribute('data-nav-cambia', que)
  const vista = doc.startViewTransition(aplicar)
  // Si el navegador la salta (otra empezó, o la ventana cambió de tamaño a medio camino), el cambio ya quedó aplicado.
  vista.ready.catch(() => {})
  vista.finished.catch(() => {}).finally(() => d.removeAttribute('data-nav-cambia'))
}

function revisar() {
  const s = calcular()
  if (s.forma !== estado.forma || s.plegada !== estado.plegada) pasar(s)
}

if (typeof document !== 'undefined') {
  marcar()
  deLado?.addEventListener('change', revisar)
  conNombres?.addEventListener('change', revisar)
  alCambiarPrefs(revisar)
}

const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
const leer = () => estado

/** La forma de la navegación ahora y, de lado, si va plegada a íconos. */
export const useNav = () => useSyncExternalStore(suscribir, leer, leer)
export const formaNav = () => estado.forma

/**
 * Con una sola pantalla la barra de lado no tiene nombres que enseñar: en automático va plegada y la pantalla
 * (la cocina) gana el ancho. Se aplica sin transición: pasa al entrar, antes de que la barra se vea.
 */
export function conUnaSolaParada(v: boolean) {
  if (v === unaSola) return
  unaSola = v
  const s = calcular()
  if (s.forma === estado.forma && s.plegada === estado.plegada) return
  estado = s
  marcar()
  oyentes.forEach((o) => o())
}

/** El botón de la barra lateral: la pliega a íconos o la abre con nombres, y se recuerda. */
export const plegarLateral = (plegada: boolean) => setPersonal('lateral', plegada ? 'iconos' : 'nombres')
