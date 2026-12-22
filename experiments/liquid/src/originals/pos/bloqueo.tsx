// POS líquido · la caja bloqueada: la hora, quién atiende y el PIN. Un PIN equivocado es un «no»
// (fx.deny: los puntos tiemblan y la página da un tirón); el correcto abre la caja con un giro de
// marca. El bloqueo es parte de la página (no un velo encima): así el giro la cambia limpia.

import { SquareLock02Icon } from '@hugeicons/core-free-icons'
import { useCallback, useEffect, useRef, useState } from 'react'

import { cx } from '@/site/ui'
import { deny, warmTurn } from '../fx'
import { MARCA } from './catalog'
import { Avatar, Ico, IcoBorrar, MarcaVolcan, Spinner, useHora } from './ui'

const dia = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
/**
 * «Jueves, 10 de diciembre». La mayúscula va en el texto y no con `first-letter:`: la foto de la
 * página que usa el vidrio no conoce ese pseudo-elemento y pintaba la primera palabra encima de la fecha.
 */
const fechaLarga = (d: Date) => {
  const s = dia.format(d)
  return s.charAt(0).toLocaleUpperCase('es-MX') + s.slice(1)
}
const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'borrar'] as const

export function Bloqueo({ onAbrir }: { onAbrir: (puntos: Element) => Promise<unknown> }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [intentos, setIntentos] = useState(0)
  const [abriendo, setAbriendo] = useState(false)
  const puntos = useRef<HTMLDivElement>(null)
  const raiz = useRef<HTMLDivElement>(null)
  const ahora = useHora()

  // El foco entra al teclado: se puede escribir el PIN de inmediato.
  useEffect(() => raiz.current?.querySelector<HTMLButtonElement>('button[data-tecla="1"]')?.focus({ preventScroll: true }), [])

  const teclear = useCallback(
    (t: string) => {
      if (abriendo) return
      if (t === 'borrar') return setPin((p) => p.slice(0, -1))
      if (!/^\d$/.test(t) || pin.length >= 4) return
      const siguiente = pin + t
      setPin(siguiente)
      setError(null)
      // El giro que abre la caja se prepara desde el primer dígito.
      if (siguiente.length === 1 && puntos.current) warmTurn(puntos.current)
      if (siguiente.length < 4) return
      const blanco = puntos.current
      if (!blanco) return
      if (siguiente === MARCA.pin) {
        setAbriendo(true)
        onAbrir(blanco).catch(() => setAbriendo(false))
      } else {
        // El «no»: los puntos se ponen rojos y tiemblan; el PIN se borra con él.
        window.setTimeout(() => {
          deny(blanco, {
            change: () => {
              setPin('')
              setIntentos((n) => n + 1)
              setError(intentos >= 1 ? 'PIN incorrecto. Recuerda: en la demo es 1234.' : 'PIN incorrecto. Intenta de nuevo.')
            },
          })
        }, 140)
      }
    },
    [abriendo, intentos, onAbrir, pin],
  )

  // También con el teclado físico.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (/^\d$/.test(e.key)) teclear(e.key)
      else if (e.key === 'Backspace') teclear('borrar')
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [teclear])

  return (
    <div ref={raiz} className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto bg-background px-5 py-6 sm:py-8">
      <div className="my-auto flex w-full max-w-[340px] flex-col items-center text-center">
        <div className="flex items-center gap-2.5">
          <MarcaVolcan size={28} />
          <p className="text-ui font-semibold text-foreground">
            {MARCA.nombre} · <span className="font-normal text-muted-foreground">{MARCA.sucursal}</span>
          </p>
        </div>
        {/* Sin tabular-nums: la foto de la página (un lienzo) dibuja cifras proporcionales y, a este
            tamaño, la hora se vería doble en el borde de la inclinación. */}
        <p className="mt-6 text-[64px] leading-none font-semibold tracking-tight text-foreground sm:text-[76px] [@media(max-height:760px)]:mt-3 [@media(max-height:760px)]:text-[54px]">{ahora}</p>
        <p className="mt-2 text-body-sm text-muted-foreground [@media(max-height:760px)]:mt-1">{fechaLarga(new Date())}</p>

        <div className="mt-7 flex items-center gap-2 rounded-full bg-muted py-1.5 pr-3.5 pl-1.5 [@media(max-height:760px)]:mt-4">
          <Avatar nombre={MARCA.cajero} className="size-7 text-[11px]" />
          <span className="text-ui font-medium text-foreground">{MARCA.cajero}</span>
          <span className="flex items-center gap-1 text-caption text-muted-foreground">
            · <Ico icon={SquareLock02Icon} size={13} /> {MARCA.caja}
          </span>
        </div>

        <h2 className="mt-6 text-body font-semibold text-foreground [@media(max-height:760px)]:mt-4">{abriendo ? 'Abriendo la caja…' : 'Ingresa tu PIN para continuar'}</h2>

        <div
          ref={puntos}
          role="img"
          aria-label={`PIN: ${pin.length} de 4 dígitos`}
          className="group/pin mt-4 flex items-center justify-center gap-4 rounded-full px-4 py-2.5 [@media(max-height:760px)]:mt-2 [@media(max-height:760px)]:py-2"
        >
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={cx(
                'size-3.5 rounded-full border-2 transition-colors duration-150',
                i < pin.length ? 'border-foreground bg-foreground' : 'border-border-strong bg-transparent',
                'group-data-[fx-deny]/pin:border-danger group-data-[fx-deny]/pin:bg-danger',
              )}
            />
          ))}
        </div>
        <p aria-live="assertive" className={cx('mt-1 h-5 text-ui font-medium', error ? 'text-danger' : 'text-muted-foreground')}>
          {abriendo ? (
            <span className="inline-flex items-center gap-2">
              <Spinner className="text-brand" /> Verificando…
            </span>
          ) : (
            error ?? ''
          )}
        </p>

        <div role="group" aria-label="Teclado del PIN" className="mt-4 grid grid-cols-3 gap-x-5 gap-y-3.5 [@media(max-height:760px)]:mt-2 [@media(max-height:760px)]:gap-y-2.5">
          {TECLAS.map((t, i) =>
            t === '' ? (
              <span key={i} />
            ) : (
              <button
                key={t}
                type="button"
                data-tecla={t}
                disabled={abriendo}
                aria-label={t === 'borrar' ? 'Borrar un dígito' : t}
                onClick={() => teclear(t)}
                className={cx(
                  'press grid size-[68px] cursor-pointer place-items-center rounded-full text-[26px] [@media(max-height:760px)]:size-[58px] [@media(max-height:760px)]:text-[24px] font-medium text-foreground tabular-nums outline-hidden select-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50',
                  t === 'borrar' ? 'text-muted-foreground hover:text-foreground' : 'bg-foreground/[0.06] hover:bg-foreground/[0.1] active:bg-foreground/[0.14]',
                )}
              >
                {t === 'borrar' ? <IcoBorrar size={26} /> : t}
              </button>
            ),
          )}
        </div>
        <p className="mt-6 text-caption text-muted-foreground [@media(max-height:760px)]:mt-3">
          PIN de la demo: <span className="font-mono font-semibold text-foreground">1234</span>
        </p>
      </div>
    </div>
  )
}
