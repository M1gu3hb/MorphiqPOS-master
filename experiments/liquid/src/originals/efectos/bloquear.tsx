import { HugeiconsIcon } from '@hugeicons/react'
import { SquareLock02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { GlassLock } from '@/originals/extras'
import { deny, warmPulse } from '@/originals/fx'
import { hora, mxn } from '@/originals/mx'
import { Kbd, StatusPill } from '@/originals/parts'
import { cx } from '@/site/ui'

import { CaseButton, EffectSection, LiveTag, Panel, Retroceso, useMoment, wait } from './kit'
import { effect } from './meta'

// 11 · Bloquear: el candado de vidrio (GlassLock, de extras.tsx). La página se hunde hacia el centro
// mientras un velo esmerilado la cubre y un panel de vidrio pide el PIN; el resto queda inerte. PIN
// incorrecto: el «no» en los puntos. Correcto: la página sube otra vez.

const CODE = `import { GlassLock } from '@/originals/extras'
import { deny } from '@/originals/fx'

<GlassLock open={bloqueada} label="Caja 2 bloqueada">
  <TecladoPin
    onCompleto={(pin) => {
      // Correcto: la página sube otra vez.
      if (pin === cajero.pin) return setBloqueada(false)
      // Incorrecto: el «no» en los puntos (el mensaje entra antes de la foto).
      deny(puntos.current, {
        change: () => setMensaje('PIN incorrecto. Intenta de nuevo.'),
      })
    }}
  />
</GlassLock>`

const PIN = '2580'
const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'borrar'] as const

type Evento = { hora: string; texto: string; tono: 'neutral' | 'danger' | 'ok' }

export function Bloquear() {
  const meta = effect('bloquear')
  const { busy, run } = useMoment({ min: 900 })
  const [abierta, setAbierta] = useState(false)
  const [pin, setPin] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [eventos, setEventos] = useState<Evento[]>([{ hora: '07:00', texto: 'Apertura de caja · fondo de $1,500', tono: 'neutral' }])
  const puntos = useRef<HTMLDivElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  // El PIN también en una referencia: el teclado físico y el recorrido de «Repetir» leen el actual.
  const actual = useRef('')
  // El recorrido de «Repetir»: cualquier tecla de la persona lo detiene.
  const recorrido = useRef(0)

  const anotar = (texto: string, tono: Evento['tono']) => setEventos((e) => [...e.slice(-3), { hora: hora(), texto, tono }])
  const escribir = (v: string) => {
    actual.current = v
    setPin(v)
  }

  const bloquear = () => {
    escribir('')
    setMensaje('')
    setAbierta(true)
    anotar('Caja bloqueada', 'neutral')
  }

  const salir = () => {
    recorrido.current++
    escribir('')
    setMensaje('')
    setAbierta(false)
  }

  const tecla = (t: string) => {
    if (t === 'borrar') return escribir(actual.current.slice(0, -1))
    if (actual.current.length >= 4) return
    const siguiente = actual.current + t
    if (siguiente.length < 4) return escribir(siguiente)
    if (siguiente === PIN) {
      flushSync(() => escribir(siguiente))
      window.setTimeout(() => {
        escribir('')
        setMensaje('')
        setAbierta(false)
        anotar('Desbloqueada con PIN · Diego H.', 'ok')
      }, 160)
      return
    }
    // El cuarto punto ya se ve lleno en la foto de la página; luego se vacía.
    const el = puntos.current
    const error = () => {
      escribir(siguiente)
      setMensaje('PIN incorrecto. Intenta de nuevo.')
    }
    if (el) deny(el, { change: error })
    else flushSync(error)
    anotar('PIN incorrecto', 'danger')
    window.setTimeout(() => escribir(''), 460)
  }

  // Mientras está bloqueada, el teclado físico también escribe el PIN (y Escape sale de la demostración).
  useEffect(() => {
    if (!abierta) return
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (/^\d$/.test(e.key)) {
        recorrido.current++
        e.preventDefault()
        tecla(e.key)
      } else if (e.key === 'Backspace') {
        recorrido.current++
        e.preventDefault()
        tecla('borrar')
      } else if (e.key === 'Escape') {
        e.preventDefault()
        salir()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierta])

  /** «Repetir»: bloquea, escribe un PIN equivocado (el «no») y luego el correcto (la página sube). */
  const repetir = async () => {
    const yo = ++recorrido.current
    const sigue = () => recorrido.current === yo
    flushSync(bloquear)
    await wait(1500)
    for (const d of '1973') {
      if (!sigue()) return
      tecla(d)
      await wait(170)
    }
    await wait(1100)
    for (const d of PIN) {
      if (!sigue()) return
      tecla(d)
      await wait(170)
    }
    await wait(700)
  }

  const warm = () => boton.current && warmPulse(boton.current)

  return (
    <EffectSection
      meta={meta}
      code={CODE}
      file="caja/bloqueo.tsx"
      busy={busy}
      onReplay={() => run(repetir)}
      toolbar={<LiveTag>PIN de prueba · {PIN}</LiveTag>}
      hint={
        <>
          Bloquea la caja y escribe el PIN con el teclado en pantalla o con tus números; <Kbd>Esc</Kbd> sale de la demostración. «Repetir» escribe uno equivocado y luego el correcto.
        </>
      }
    >
      <Panel className="max-w-[380px]">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-body-sm font-semibold">Caja 2 · Café Tlacuache</span>
            <span className="text-caption text-pretty text-muted-foreground">Diego Hernández · desde las 07:00</span>
          </div>
          <StatusPill tone={abierta ? 'warn' : 'ok'}>{abierta ? 'Bloqueada' : 'Activa'}</StatusPill>
        </div>
        <div className="flex flex-col gap-4 px-5 pt-4 pb-5">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border">
            <div className="flex flex-col gap-0.5 bg-surface px-3 py-2.5">
              <span className="text-micro text-muted-foreground">Ventas del turno</span>
              <span className="text-ui font-semibold tabular-nums">{mxn(6842)}</span>
            </div>
            <div className="flex flex-col gap-0.5 bg-surface px-3 py-2.5">
              <span className="text-micro text-muted-foreground">Tickets</span>
              <span className="text-ui font-semibold tabular-nums">31</span>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-micro font-medium tracking-[0.12em] text-faint uppercase">Bitácora</span>
            <ol aria-live="polite" className="flex flex-col gap-1.5">
              {eventos.map((e, i) => (
                <li key={`${e.hora}-${i}-${e.texto}`} className="flex items-baseline gap-3 text-caption">
                  <span className="w-10 shrink-0 font-mono text-faint tabular-nums">{e.hora}</span>
                  <span className={cx('min-w-0 text-pretty', e.tono === 'danger' ? 'font-medium text-danger' : e.tono === 'ok' ? 'font-medium text-ok' : 'text-muted-foreground')}>{e.texto}</span>
                </li>
              ))}
            </ol>
          </div>
          <CaseButton ref={boton} busy={busy} onPointerEnter={warm} onFocus={warm} onClick={() => run(bloquear)}>
            <HugeiconsIcon icon={SquareLock02Icon} className="size-[18px]" />
            Bloquear caja
          </CaseButton>
        </div>
      </Panel>

      <GlassLock open={abierta} label="Caja 2 bloqueada">
        <div className="flex flex-col items-center gap-5 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-black/10 dark:bg-white/15">
            <HugeiconsIcon icon={SquareLock02Icon} className="size-5" />
          </span>
          <div className="flex flex-col gap-1">
            <p className="text-body font-semibold">Caja 2 bloqueada</p>
            <p aria-live="assertive" className={cx('text-caption', mensaje ? 'font-medium text-danger' : 'opacity-70')}>
              {mensaje || 'Diego Hernández · escribe tu PIN'}
            </p>
          </div>
          <div ref={puntos} role="img" aria-label={`${pin.length} de 4 dígitos`} className="flex h-8 items-center gap-3.5 rounded-full px-3 data-[fx-deny]:text-danger">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={cx('size-3 rounded-full border-[1.5px] border-current', i < pin.length ? 'bg-current' : 'bg-transparent')} />
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {TECLAS.map((t, i) =>
              t === '' ? (
                <span key={i} />
              ) : (
                <button
                  key={t}
                  type="button"
                  aria-label={t === 'borrar' ? 'Borrar un dígito' : undefined}
                  onClick={() => {
                    recorrido.current++
                    tecla(t)
                  }}
                  className="press grid size-14 place-items-center rounded-full bg-black/[0.06] text-[19px] font-medium tabular-nums hover:bg-black/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:bg-white/10 dark:hover:bg-white/15"
                >
                  {t === 'borrar' ? <Retroceso /> : t}
                </button>
              ),
            )}
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <span className="text-caption opacity-70">PIN de prueba: {PIN}</span>
            <button type="button" onClick={salir} className="press rounded-full px-3 py-1 text-caption font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              Salir de la demostración
            </button>
          </div>
        </div>
      </GlassLock>
    </EffectSection>
  )
}
