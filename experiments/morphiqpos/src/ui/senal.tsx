import { Cancel01Icon } from '@hugeicons/core-free-icons'
import { bindPersistentLayer } from '@ui-sdk/core'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'

import { momento } from '~/momentos'
import { usePrefs } from '~/site/prefs'
import { alContestar, type Cosa } from '~/site/se-guarda'

import { avisar, decirEnLaHoja } from './aviso'
import { Ico } from './base'
import { TRAZO_PALOMITA } from './cobro/palomita'
import { creaSenal, fraseDe, type DeLaSenal } from './senal-dice'
import { sitioDe } from './senal-sitio'

// LA SEÑAL DE QUE SE GUARDÓ. Una sola para todo lo que se guarda solo (Portal QR, Reservas en línea, Cliente frecuente, Apariencia, Códigos
// y Ticket): sale cuando el servidor ya contestó, dice qué cambió, trae «Deshacer» y la muestra responde. Nace como una gota de vidrio con
// su palomita y se abre para decirlo. Si no se guardó, se queda ahí y lo dice. En la demostración contesta este aparato.

/** Lo que se queda a la vista ya guardado, con tiempo de leerla y de alcanzar «Deshacer» (ms). Si no se guardó, no se va sola. */
const DURA = 7000
/** Lo que tarda en irse (CSS: `.a-senal[data-sale]`). */
const SALIDA = 220

/** La de esta pantalla. `cosa`: lo que se guarda en ella, para saber qué contestó el servidor. */
export function useSenal<T = unknown>(cosa?: Cosa): DeLaSenal<T> {
  const [senal] = useState(() => creaSenal<T>((c) => c.como === 'no' && avisar({ titulo: c.titulo, detalle: c.detalle, tono: 'alerta' })))
  useEffect(() => {
    const [cierra, calla] = [senal.abre(), cosa && alContestar(cosa, senal.contesta)]
    return () => {
      cierra()
      calla?.()
    }
  }, [senal, cosa])
  return senal
}

/** El aro gira mientras contestan; al quedar se llena y la palomita se traza. Si no, lo que se traza es una admiración. */
function Marca() {
  return (
    <svg className="a-senal-marca" viewBox="0 0 64 64" fill="none" aria-hidden>
      <circle className="a-senal-lleno" cx="32" cy="32" r="32" />
      <circle className="a-senal-aro" cx="32" cy="32" r="29" pathLength={1} />
      <path className="a-senal-si" d={TRAZO_PALOMITA} pathLength={1} />
      <path className="a-senal-no" d="M32 18v18M32 45.5v.1" pathLength={1} />
    </svg>
  )
}

/** La muestra se mueve apenas: se siente que le llegó. Con «calma» no. */
function responde(muestra: Element | null, ligera: boolean) {
  const r = document.documentElement
  if (!muestra || r.dataset.movimiento === 'calma' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const alza = ligera ? 1.01 : 1.018
  muestra.animate([{ scale: '1' }, { scale: `${alza}`, offset: 0.28 }, { scale: '0.998', offset: 0.62 }, { scale: '1' }], { duration: ligera ? 420 : 640, easing: 'ease-out' })
}

type Props = {
  de: Pick<DeLaSenal, 'oye' | 'dicha' | 'quita' | 'deshace' | 'reintenta'>
  /** Lo que enseña el cambio: el teléfono, la tarjeta, el papel. */
  muestra: string
  /** Donde se toca. Si va al lado de la muestra, la señal se queda del lado de la muestra. */
  panel: string
}

export function Senal({ de, muestra, panel }: Props) {
  const { quita } = de
  const dicha = useSyncExternalStore(de.oye, de.dicha, de.dicha)
  const { version, movimiento } = usePrefs()
  const ref = useRef<HTMLDivElement>(null)
  const vidrio = useRef<HTMLSpanElement>(null)
  const antes = useRef(0)
  const volver = useRef<HTMLElement | null>(null)
  const [quieta, setQuieta] = useState(false)
  /** Al irse todavía se ve lo último que dijo. */
  const [ultima, setUltima] = useState(dicha)
  if (dicha && ultima !== dicha) setUltima(dicha)
  /** Con una hoja abierta, lo de afuera no se puede tocar: va dentro de ella. */
  const [hoja, setHoja] = useState<HTMLDialogElement | null>(null)
  const seVe = dicha !== null
  const d = dicha ?? ultima
  const frase = d && fraseDe(d)

  useLayoutEffect(() => {
    if (!seVe) return
    const abiertas = document.querySelectorAll<HTMLDialogElement>('dialog:modal')
    setHoja(abiertas[abiertas.length - 1] ?? null)
    const cierra = (e: Event) => e.target instanceof HTMLDialogElement && setHoja((h) => (h === e.target ? null : h))
    document.addEventListener('close', cierra, true)
    return () => document.removeEventListener('close', cierra, true)
  }, [seVe, dicha?.id])

  // Queda encima de todo, también de un menú que se abra después.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof el.showPopover !== 'function') return
    if (!el.matches(':popover-open')) el.showPopover()
    return bindPersistentLayer(el)
  }, [hoja, ultima !== null])

  // Se mide y se pone donde no tape nada. Si la pantalla se mueve debajo, se vuelve a acomodar al detenerse.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !seVe) return
    const ponla = () => {
      const { x, y } = sitioDe(el, muestra, panel)
      el.style.setProperty('--x', `${x}px`)
      el.style.setProperty('--y', `${y}px`)
      el.style.setProperty('--ancho', `${el.offsetWidth}px`)
    }
    ponla()
    // Ya a la vista, el vidrio se estira de lo que decía a lo que dice.
    if (antes.current && antes.current !== el.offsetWidth && movimiento !== 'calma') vidrio.current?.animate([{ width: `${antes.current}px` }, { width: `${el.offsetWidth}px` }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' })
    antes.current = el.offsetWidth
    let espera = 0
    const luego = () => {
      window.clearTimeout(espera)
      espera = window.setTimeout(ponla, 140)
    }
    addEventListener('scroll', luego, { capture: true, passive: true })
    addEventListener('resize', luego)
    document.addEventListener('toggle', luego, true)
    return () => {
      window.clearTimeout(espera)
      removeEventListener('scroll', luego, { capture: true })
      removeEventListener('resize', luego)
      document.removeEventListener('toggle', luego, true)
    }
  }, [seVe, hoja, frase, d?.detalle, muestra, panel, movimiento])

  // Suena, vibra, el fondo responde y la muestra también: una vez por cada contestación.
  useEffect(() => {
    if (!dicha || dicha.como === 'va') return
    const suya = document.querySelector(muestra)
    if (dicha.como === 'si') responde(suya, version === 'ligera')
    momento(dicha.como === 'si' ? 'guardado' : dicha.como === 'no' ? 'error' : 'atencion', { desde: suya })
    if (hoja) decirEnLaHoja(fraseDe(dicha), dicha.como === 'no')
  }, [dicha?.id, dicha?.como])

  // Guardado, se va solo; se detiene mientras el cursor o el foco están encima.
  useEffect(() => {
    if (dicha?.como !== 'si' || quieta) return
    const t = window.setTimeout(quita, DURA)
    return () => window.clearTimeout(t)
  }, [dicha, quieta, quita])
  useEffect(() => {
    if (seVe || !ultima) return
    if (ref.current?.contains(document.activeElement)) volver.current?.focus({ preventScroll: true })
    const t = window.setTimeout(() => {
      antes.current = 0
      setUltima(null)
      setQuieta(false)
    }, SALIDA)
    return () => window.clearTimeout(t)
  }, [seVe, ultima])

  // F6 lleva a su botón, como en los avisos.
  useEffect(() => {
    if (!seVe) return
    const tecla = (e: KeyboardEvent) => {
      const boton = ref.current?.querySelector<HTMLElement>('button')
      if (e.key !== 'F6' || e.defaultPrevented || !boton) return
      e.preventDefault()
      if (!ref.current?.contains(document.activeElement)) volver.current = document.activeElement as HTMLElement | null
      boton.focus()
    }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [seVe])

  const accion = !d ? null : d.como === 'no' ? d.otra && { texto: 'Reintentar', hace: de.reintenta } : d.deshacer && { texto: 'Deshacer', hace: de.deshace }
  const toca = (hace: () => void) => {
    momento(d?.como === 'no' ? 'toque' : 'deshacer')
    hace()
  }
  const dicho = dicha && dicha.como !== 'va' ? [fraseDe(dicha), dicha.detalle, accion && `${accion.texto}: tecla F6`].filter(Boolean).join('. ') : ''
  return (
    <>
      <span role="status" className="sr-only">
        {dicha?.como !== 'no' && dicho && <span key={dicha!.id}>{dicho}</span>}
      </span>
      <span role="alert" className="sr-only">
        {dicha?.como === 'no' && <span key={dicha.id}>{dicho}</span>}
      </span>
      {d &&
        createPortal(
          <div
            ref={ref}
            popover="manual"
            className="a-senal"
            data-como={d.como}
            data-version={version}
            data-sale={seVe ? undefined : ''}
            inert={!seVe}
            // Tocarla no se lleva el foco de lo que se estaba cambiando.
            onMouseDown={(e) => e.preventDefault()}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setQuieta(true)}
            onPointerLeave={() => setQuieta(false)}
            onFocus={() => setQuieta(true)}
            onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setQuieta(false)}
          >
            <span ref={vidrio} className="a-senal-vidrio" aria-hidden />
            <Marca />
            <p>
              <b>{frase}</b>
              {d.detalle && <small>{d.detalle}</small>}
            </p>
            {accion && (
              <button type="button" className="a-senal-accion" onClick={() => toca(accion.hace)}>
                {accion.texto}
              </button>
            )}
            {(d.como === 'no' || d.como === 'espera') && (
              <button type="button" className="a-senal-cierra" aria-label="Cerrar" onClick={quita}>
                <Ico icon={Cancel01Icon} size={16} />
              </button>
            )}
          </div>,
          hoja ?? document.body,
        )}
    </>
  )
}
