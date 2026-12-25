import { useEffect, useRef, type RefObject } from 'react'

import { JALAR, RESORTES } from '~/tokens'

import { alResorte, Rastro } from './inercia'

// JALAR UNA HOJA PARA QUITARLA: en el teléfono, lo que sale de abajo se baja con el dedo, como una pestaña. Desde el asa o
// la cabecera (`data-asa`) siempre; desde lo de adentro, sólo si su lista está hasta arriba y el dedo va hacia abajo: si no,
// se desplaza la lista. Al soltar se cierra por distancia o por prisa, y si no alcanza regresa con su resorte.
//
// La hoja se mueve con `translate`, que no estorba a su `transform` de entrada, y deja en `--a-jala` (0 a 1) qué tanto bajó:
// de ahí se apaga el fondo. Se escribe en su `style`: el vidrio de los menús lo está viendo y sigue a la hoja cuadro a cuadro.

type Opciones = {
  /** Lo mismo que tocar afuera. */
  cierra: () => void
  /** Si la hoja está puesta como hoja de abajo (en pantallas anchas es un cuadro y no se jala). */
  puede?: () => boolean
  /** Si sigue abierta después de `cierra`: entonces no se debía cerrar, y regresa. */
  abierta: () => boolean
  /** No se debe cerrar ahora: cede un poco y regresa. */
  firme?: () => boolean
  /** La hoja se quita de golpe, sin salida propia: primero se lleva hasta abajo y luego se cierra. */
  sale?: boolean
  /** Quién lleva `--a-jala`, si el fondo que se apaga no está dentro de la hoja. */
  raiz?: () => HTMLElement | null | undefined
}

/** Con «calma» o movimiento reducido se suelta sin rebote. (Sin las preferencias del POS: también la usa el portal.) */
const quieto = () => document.documentElement.dataset.movimiento === 'calma' || document.visibilityState !== 'visible' || matchMedia('(prefers-reduced-motion: reduce)').matches

/** Lo que se mueve en vertical por su cuenta (una ruleta, un mapa que se edita): ahí el dedo es suyo. */
const ES_SUYO = 'input[type="range"], [data-dedo-propio]'

/** ¿Hay entre el dedo y la hoja una lista a medio desplazar, o una pieza que se arrastra en vertical? */
function ocupado(de: Element, hoja: HTMLElement) {
  if (de.closest(ES_SUYO)) return true
  for (let n: Element | null = de; n && n !== hoja; n = n.parentElement) {
    if (n.scrollTop > 0) return true
    const toque = getComputedStyle(n).touchAction
    if (toque === 'none' || toque === 'pan-x') return true
  }
  return hoja.scrollTop > 0
}

/** Lo que cede hacia donde no va: cada vez menos, sin pared. */
export const cede = (d: number) => Math.sign(d) * Math.min(Math.abs(d), 400) * JALAR.cede

/** Si al soltarla ahí, a esa velocidad, se quita. Quien ya la va subiendo se arrepintió. */
export const seQuita = (y: number, v: number, alto: number) => (v >= JALAR.prisa && y > 0) || (y >= alto * JALAR.parte && v > -JALAR.prisa / 2)

/** Deja la hoja en su sitio, como si nadie la hubiera tocado. */
export function sinJalar(hoja: HTMLElement, raiz = hoja) {
  hoja.style.removeProperty('translate')
  raiz.style.removeProperty('--a-jala')
  delete hoja.dataset.jala
  delete hoja.dataset.tirada
}

export function jalar(hoja: HTMLElement, { cierra, puede, abierta, firme, sale, raiz }: Opciones) {
  const lleva = raiz?.() ?? hoja
  let dedo: { id: number; x: number; y: number; asa: boolean } | null = null
  let va = false
  let y = 0
  let cuadro = 0
  let reloj = 0
  const rastro = new Rastro()

  const pon = (hasta: number) => {
    y = hasta
    hoja.style.translate = `0 ${y.toFixed(1)}px`
    lleva.style.setProperty('--a-jala', Math.max(0, Math.min(1, y / Math.max(1, hoja.offsetHeight))).toFixed(3))
  }
  const para = () => {
    cancelAnimationFrame(cuadro)
    clearTimeout(reloj)
  }
  const regresa = (v: number) => {
    para()
    if (quieto()) {
      y = 0
      return sinJalar(hoja, lleva)
    }
    let antes = performance.now()
    const paso = (t: number) => {
      const dt = Math.min(0.05, Math.max(0, (t - antes) / 1000))
      antes = t
      const [x, w] = alResorte(y, v, 0, RESORTES.vivo, dt)
      v = w
      if (Math.abs(x) < 0.5 && Math.abs(v) < 20) {
        y = 0
        return sinJalar(hoja, lleva)
      }
      pon(x)
      cuadro = requestAnimationFrame(paso)
    }
    cuadro = requestAnimationFrame(paso)
  }

  const termina = () => {
    cierra()
    reloj = window.setTimeout(() => abierta() && regresa(0), JALAR.espera)
  }
  /** Hasta abajo, al paso que llevaba el dedo (o más), y entonces se cierra. */
  const seVa = (v: number) => {
    const alto = hoja.offsetHeight
    if (quieto()) return termina()
    const paso = Math.max(v, (alto * 1000) / JALAR.salida)
    let antes = performance.now()
    const cada = (t: number) => {
      pon(y + (paso * Math.min(50, Math.max(0, t - antes))) / 1000)
      antes = t
      if (y < alto) cuadro = requestAnimationFrame(cada)
      else termina()
    }
    cuadro = requestAnimationFrame(cada)
  }

  const baja = (e: TouchEvent) => {
    if (e.touches.length > 1) {
      if (va) regresa(0)
      dedo = null
      va = false
      return
    }
    if (!(e.target instanceof Element) || (puede && !puede())) return
    // Lo que se abrió encima (otra hoja, un menú) lleva su propio gesto, aunque esté escrito aquí adentro.
    const suya = e.target.closest('dialog, [data-glass-popup]')
    if (suya && suya !== hoja && hoja.contains(suya)) return
    const t = e.touches[0]!
    // El fondo oscurecido de un <dialog> es él mismo: por encima de la hoja no se jala.
    if (t.clientY < hoja.getBoundingClientRect().top) return
    const asa = e.target === hoja || e.target.matches('.a-dialogo-caja') || !!e.target.closest('[data-asa]')
    if (!asa && ocupado(e.target, hoja)) return
    dedo = { id: t.identifier, x: t.clientX, y: t.clientY, asa }
    va = false
  }
  const mueve = (e: TouchEvent) => {
    const t = dedo && [...e.touches].find((x) => x.identifier === dedo!.id)
    if (!dedo || !t) return
    const dx = t.clientX - dedo.x
    const dy = t.clientY - dedo.y
    if (!va) {
      // De lado, o hacia arriba sobre la lista: no es para la hoja. (Si el navegador ya empezó a desplazar, tampoco.)
      if (Math.abs(dx) > Math.abs(dy) || (dy < 0 && !dedo.asa) || !e.cancelable) {
        if (Math.hypot(dx, dy) > 2) dedo = null
        return
      }
      // Desde el primer aviso: si se deja pasar, el navegador se queda con el gesto.
      e.preventDefault()
      if (Math.abs(dy) < JALAR.holgura) return
      va = true
      para()
      dedo.y = t.clientY - y
      rastro.empieza(e.timeStamp, t.clientY)
      hoja.dataset.jala = ''
      return
    }
    if (e.cancelable) e.preventDefault()
    rastro.pon(e.timeStamp, t.clientY)
    const d = t.clientY - dedo.y
    pon(d < 0 || firme?.() ? cede(d) : d)
  }
  const suelta = (e: TouchEvent) => {
    if (!dedo || [...e.touches].some((x) => x.identifier === dedo!.id)) return
    const iba = va
    dedo = null
    va = false
    if (!iba) return
    const v = rastro.velocidad(e.timeStamp)
    if (e.type === 'touchcancel' || firme?.() || !seQuita(y, v, hoja.offsetHeight)) return regresa(v)
    delete hoja.dataset.jala
    hoja.dataset.tirada = ''
    if (sale) seVa(v)
    else termina()
  }

  hoja.addEventListener('touchstart', baja, { passive: true })
  hoja.addEventListener('touchmove', mueve, { passive: false })
  hoja.addEventListener('touchend', suelta, { passive: true })
  hoja.addEventListener('touchcancel', suelta, { passive: true })
  return () => {
    para()
    hoja.removeEventListener('touchstart', baja)
    hoja.removeEventListener('touchmove', mueve)
    hoja.removeEventListener('touchend', suelta)
    hoja.removeEventListener('touchcancel', suelta)
  }
}

/** Lo mismo, para una hoja de React: se instala mientras `lista` (que su elemento exista). */
export function useJalar(ref: RefObject<HTMLElement | null>, lista: boolean, opciones: Opciones) {
  const hoy = useRef(opciones)
  hoy.current = opciones
  useEffect(() => {
    const hoja = ref.current
    if (!lista || !hoja) return
    return jalar(hoja, {
      cierra: () => hoy.current.cierra(),
      puede: () => hoy.current.puede?.() ?? true,
      abierta: () => hoy.current.abierta(),
      firme: () => hoy.current.firme?.() ?? false,
      sale: opciones.sale,
      raiz: opciones.raiz,
    })
  }, [lista])
}

/** El ancho en que las hojas salen de abajo (app.css, «Hoja»). */
export const enTelefono = () => matchMedia('(max-width: 639.98px)').matches
