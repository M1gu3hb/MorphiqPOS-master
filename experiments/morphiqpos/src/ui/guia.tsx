import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { GUIAS, type GuiaPantalla, type PasoGuia } from '~/data/guias'
import { guiaVista, useGuias } from '~/site/guias'
import { formaNav } from '~/site/nav'
import { panelAbierto } from '~/site/panel/estado'
import { usePuerta } from '~/site/persona'
import { seMueve, usePrefs } from '~/site/prefs'
import { useRuta } from '~/site/router'
import type { RutaId } from '~/site/routes'

import { Boton } from './controles'

// La guía de primera vez (ronda 5): la primera vez que alguien llega a una pantalla, una tarjeta de cristal dice en
// dos o tres pasos qué se hace ahí, con un halo sobre la pieza de la que habla.
// La tarjeta VA EN LA PÁGINA, arriba del contenido (no flota encima): nada queda tapado y se puede seguir trabajando
// con ella abierta. Al desplazar se queda pegada arriba, como un encabezado. El halo sí flota: viaja de una pieza a
// la otra entre pasos, y la página se acomoda para que la pieza quede a la vista bajo la tarjeta. Se salta, y se
// vuelve a ver desde el panel (Ayuda).

/** Aire entre la pieza y su halo, y entre el halo y la tarjeta. */
const HOLGURA = 10
/** Lo que, abierto, es de quien lo abrió: la guía no se le pone encima. */
const COMANDA = '.a-carrito-pildora[aria-expanded="true"]'
const ENCIMA = `dialog[open], .a-panel[data-visible], ${COMANDA}`
const HUECO = 12
const MARGEN = 12
/** Lo que ocupa la cápsula flotante de abajo (y la píldora que flota sobre ella). */
const SOBRE_LA_BARRA = 108
/** Lo que tarda el viaje (CSS: .a-guia). Mientras dura, un blanco que se mueve se sigue con la misma animación. */
const VIAJE = 520

/** La pieza que señala el paso: el primer selector que tenga algo a la vista. */
function blanco(paso: PasoGuia): HTMLElement | null {
  for (const sel of paso.ancla)
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) return el
    }
  return null
}

/** Lo que se desplaza para traer una pieza a la vista: su caja con barra propia o, si no hay, la página. */
function desplazador(el: HTMLElement): HTMLElement {
  for (let x = el.parentElement; x; x = x.parentElement) {
    const o = getComputedStyle(x).overflowY
    if ((o === 'auto' || o === 'scroll') && x.scrollHeight > x.clientHeight + 1) return x
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement
}

/** La pieza (o algo que la contiene) está fija en la ventana. */
function fija(el: HTMLElement): boolean {
  for (let x: HTMLElement | null = el; x; x = x.parentElement) if (getComputedStyle(x).position === 'fixed') return true
  return false
}

function Abierta({ guia, paso, alPaso, alCerrar, enfoca }: { guia: GuiaPantalla; paso: number; alPaso: (n: number) => void; alCerrar: () => void; enfoca?: boolean }) {
  const sitio = useRef<HTMLDivElement>(null)
  const caja = useRef<HTMLElement>(null)
  const halo = useRef<HTMLDivElement>(null)
  // El primer halo aparece en su sitio; después, cada paso viaja desde el anterior.
  const puesto = useRef(false)
  const p = guia.pasos[paso]
  const ultimo = paso === guia.pasos.length - 1

  // Pedida desde «Ayuda», se despliega (empuja la página, no la tapa) y el foco entra a la tarjeta: quien la pidió
  // con teclado sigue ahí. La de primera vez llega ya puesta, con la pantalla, y no roba el foco.
  useEffect(() => {
    const s = sitio.current
    if (!s || !enfoca) return
    const id = requestAnimationFrame(() => {
      s.setAttribute('data-lista', '')
      caja.current?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(id)
  }, [enfoca])

  useEffect(() => {
    const s = sitio.current
    const c = caja.current
    const h = halo.current
    if (!s || !c || !h) return
    let cuadro = 0
    let leida = ''
    let aplicada = ''
    let quietos = 0
    let viajando = true
    let animaHasta = 0
    let visto = false
    let faltas = 0
    /** Hasta dónde llega la vista por abajo (la cápsula flotante del teléfono le quita un tramo). */
    const fondo = () => window.innerHeight - (formaNav() === 'abajo' ? SOBRE_LA_BARRA : MARGEN) - HOLGURA

    // La pieza queda a la vista, debajo de la tarjeta: si no lo está, la página se acomoda (lo justo). El halo no
    // persigue la página: reaparece al llegar.
    const primero = blanco(p)
    if (primero) {
      const r = primero.getBoundingClientRect()
      const cr = c.getBoundingClientRect()
      // Donde empieza la pieza con la tarjeta pegada arriba.
      const pegada = (parseFloat(getComputedStyle(s).top) || MARGEN) + cr.height + HUECO + HOLGURA
      // Sólo si hace falta: una pieza que ya asoma bien (aunque no quepa entera) se queda donde está, y la pantalla
      // llega sin desplazarse. Se mueve la que quedó bajo la tarjeta o casi fuera por abajo.
      const tapada = r.top < cr.bottom + HUECO
      const asoma = fondo() - r.top
      const mueve = tapada ? r.top - pegada : asoma < Math.min(r.height, 140) ? Math.min(r.top - pegada, r.bottom - fondo()) : 0
      const quien = desplazador(primero)
      const queda = mueve > 0 ? quien.scrollHeight - quien.clientHeight - quien.scrollTop : quien.scrollTop
      // Una pieza fija en la ventana (la píldora de la comanda, la barra) no se mueve con la página: no se desplaza por ella.
      if (Math.abs(mueve) > 16 && queda > 1 && !fija(primero)) {
        quien.scrollBy({ top: Math.round(mueve), behavior: seMueve() ? 'smooth' : 'auto' })
        h.dataset.oculto = ''
      }
    }

    const coloca = (r: DOMRect | undefined, cr: DOMRect, anima: boolean) => {
      const vw = window.innerWidth
      const vh = window.innerHeight
      if (!r) return void (h.dataset.oculto = '')
      // El halo, recortado a la ventana (una pieza más alta que la pantalla no lo saca de ella) y a la tarjeta
      // (una pieza que pasa por debajo de ella no se le sube encima).
      const l = Math.max(r.left - HOLGURA, 4)
      const d = Math.min(r.right + HOLGURA, vw - 4)
      const b = Math.min(r.bottom + HOLGURA, vh - 4)
      let t = Math.max(r.top - HOLGURA, 4)
      if (t < cr.bottom + 6 && l < cr.right && d > cr.left) t = cr.bottom + 6
      // Un halo de unos cuantos píxeles asomando bajo la tarjeta no señala nada: mejor ninguno.
      if (b - t < Math.min(56, r.height) || d - l < 28) return void (h.dataset.oculto = '')
      h.toggleAttribute('data-quieta', !(anima && puesto.current && seMueve()))
      h.style.transform = `translate3d(${Math.round(l)}px, ${Math.round(t)}px, 0)`
      h.style.width = `${Math.round(d - l)}px`
      h.style.height = `${Math.round(b - t)}px`
      h.style.borderRadius = `${Math.min(40, (parseFloat(getComputedStyle(blanco(p) ?? h).borderTopLeftRadius) || 14) + HOLGURA)}px`
      puesto.current = true
      delete h.dataset.oculto
    }

    const tic = () => {
      cuadro = requestAnimationFrame(tic)
      const el = blanco(p)
      if (el) {
        visto = true
        faltas = 0
      } else faltas++
      // La pieza estaba y se fue (la pantalla cambió de fase: ya se cobró, la comanda salió): la tarjeta se pliega
      // hasta que vuelva, en vez de quedarse hablando de algo que no está.
      const ausente = visto && faltas > 24
      if (ausente !== s.hasAttribute('data-ausente')) {
        s.toggleAttribute('data-ausente', ausente)
        s.inert = ausente
      }
      // Con una hoja encima, el halo espera sin estorbar; con la comanda del teléfono desplegada (que crece sobre la
      // página, sin velo), también la tarjeta se apaga en su sitio: no se asoma por arriba de ella.
      s.toggleAttribute('data-tapada', !!document.querySelector(COMANDA))
      const r = document.querySelector(ENCIMA) ? undefined : el?.getBoundingClientRect()
      const cr = c.getBoundingClientRect()
      const clave = `${r ? [r.left, r.top, r.width, r.height].map(Math.round).join() : 'sin'}|${Math.round(cr.bottom)}|${window.innerWidth}x${window.innerHeight}`
      if (clave !== leida) {
        leida = clave
        quietos = 0
      } else quietos++
      if (viajando) {
        // Espera a que la pieza se quede quieta (la página puede venir desplazándose) y entonces viaja.
        if (quietos < 3) return
        viajando = false
        animaHasta = performance.now() + VIAJE + 60
        aplicada = clave
        return coloca(r, cr, true)
      }
      if (clave === aplicada) return
      aplicada = clave
      coloca(r, cr, performance.now() < animaHasta)
    }
    cuadro = requestAnimationFrame(tic)
    return () => cancelAnimationFrame(cuadro)
  }, [p])

  // Se pliega (no desaparece de golpe) y entonces se quita.
  const yendose = useRef(false)
  const cerrar = () => {
    if (yendose.current) return
    yendose.current = true
    // El foco no se queda en un botón que va a desaparecer: pasa al contenido de la pantalla.
    if (sitio.current?.contains(document.activeElement)) document.getElementById('contenido')?.focus({ preventScroll: true })
    if (!seMueve() || !sitio.current) return alCerrar()
    sitio.current.setAttribute('data-sale', '')
    halo.current?.setAttribute('data-oculto', '')
    window.setTimeout(alCerrar, 260)
  }
  // Esc la salta, salvo que haya una hoja abierta (el Esc es de ella).
  const alEsc = useRef(cerrar)
  alEsc.current = cerrar
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      // El Esc es de uno solo: primero la hoja, luego el panel, luego la guía; quien lo atiende lo marca.
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]') || panelAbierto()) return
      e.preventDefault()
      alEsc.current()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  return (
    <div ref={sitio} className="a-guia-sitio" data-lista={enfoca ? undefined : ''}>
      <section ref={caja} className="a-guia" tabIndex={-1} aria-label={`Guía de ${guia.nombre}`}>
        <div className="a-guia-caja a-flotante">
          <div className="min-w-0">
            <p className="a-etiqueta">
              Primera vez en {guia.nombre} · <span className="tabular-nums">{paso + 1} de {guia.pasos.length}</span>
            </p>
            <div aria-live="polite">
              <div key={paso} className="a-cambia mt-1.5">
                <h2 className="text-[1.0625rem] leading-snug font-medium tracking-[-0.01em] text-balance">{p.titulo}</h2>
                <p className="mt-1 max-w-[62ch] text-[0.875rem] leading-relaxed text-suave text-pretty">{p.texto}</p>
              </div>
            </div>
          </div>
          <div className="a-guia-manda">
            <span className="a-guia-pasos" aria-hidden>
              {guia.pasos.map((x, i) => (
                <i key={x.titulo} data-ya={i <= paso ? '' : undefined} />
              ))}
            </span>
            <span className="flex items-center gap-1.5">
              <Boton tono="fantasma" talla="chico" onClick={cerrar}>
                Saltar
              </Boton>
              {/* En el primer paso se apaga, no se quita: los botones no saltan de lugar ni se pierde el foco. */}
              <Boton tono="fantasma" talla="chico" aria-disabled={paso === 0 || undefined} onClick={() => paso > 0 && alPaso(paso - 1)}>
                Atrás
              </Boton>
              <Boton tono="primario" talla="chico" onClick={ultimo ? cerrar : () => alPaso(paso + 1)}>
                {ultimo ? 'Entendido' : 'Siguiente'}
              </Boton>
            </span>
          </div>
        </div>
      </section>
      {/* El halo flota sobre la página (no recibe toques); va en el cuerpo para que ningún ancestro lo recorte. */}
      {createPortal(
        <div className="a-guia-capa" aria-hidden>
          <div ref={halo} className="a-guia-halo" data-late={paso % 2} data-oculto="" />
        </div>,
        document.body,
      )}
    </div>
  )
}

/** Va una vez en el marco, al principio del contenido: decide si a esta pantalla le toca su guía, y la muestra. */
export function Guia() {
  const ruta = useRuta()
  const { fase } = usePuerta()
  const { guias } = usePrefs()
  const g = useGuias()
  const guia = GUIAS[ruta]
  const pedida = g.pedida === ruta
  // La de primera vez llega con la pantalla (desde que se revela): está en su sitio desde el primer cuadro y nada
  // brinca después. La pedida se despliega cuando se pide.
  const toca = !!guia && (fase === 'dentro' || fase === 'entrando') && (pedida || (guias && !g.vistas.has(ruta)))
  const [paso, setPaso] = useState(0)
  // La pantalla cuya guía está a la vista: si se deja la pantalla con ella abierta, ya cuenta como vista.
  useEffect(() => {
    if (!toca) return
    setPaso(0)
    return () => guiaVista(ruta)
  }, [toca, ruta])

  if (!guia || !toca) return null
  return <Abierta key={ruta} guia={guia} paso={Math.min(paso, guia.pasos.length - 1)} alPaso={setPaso} alCerrar={() => guiaVista(ruta)} enfoca={pedida} />
}
