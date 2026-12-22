import { HugeiconsIcon } from '@hugeicons/react'
import { CheckmarkCircle02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { deny, warmPulse } from '@/originals/fx'
import { hora, mxn } from '@/originals/mx'
import { OptionChip } from '@/originals/parts'
import { cx } from '@/site/ui'

import { EffectSection, Line, Panel, Retroceso, Rule, ToolbarLabel, useMoment, wait } from './kit'
import { effect } from './meta'

// 03 · Negar: el «no» sin salir de la pantalla. PIN de supervisor para autorizar un descuento: si es
// incorrecto, la página da un tirón hacia los puntos del PIN y tiembla, los puntos tiemblan más y un
// borde rojo se enciende. «Sólo el campo» es la versión local, para validar al vuelo: sin sacudida de
// la página ni borde.

const CODE = `import { deny, warmPulse } from '@/originals/fx'

function confirmar(pin: string) {
  if (pin === pinSupervisor) return autorizar(descuento)
  // El «no» de pantalla: tirón, sacudida y borde rojo. El mensaje
  // entra en \`change\`, antes de la foto de la página.
  deny(puntos, {
    change: () => setError('PIN incorrecto. Te quedan 2 intentos.'),
  })
}

<button
  onPointerEnter={() => warmPulse(puntos)}
  onClick={() => presionar(tecla)}
>
  {tecla}
</button>

// Validación frecuente (RFC, correo, cantidad): sólo el campo, sin borde.
deny(campoRfc, { page: 0, strength: 0.6, edge: false })`

const PIN = '2468'
const TOTAL = 204
const DESCUENTO = 0.15
const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'borrar'] as const

type Alcance = 'pantalla' | 'campo'

const restantes = (n: number) => (n === 1 ? 'Te queda 1 intento.' : `Te quedan ${n} intentos.`)

export function Negar() {
  const meta = effect('negar')
  const { busy, run } = useMoment({ min: 900 })
  const [alcance, setAlcance] = useState<Alcance>('pantalla')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [intentos, setIntentos] = useState(3)
  const [autorizado, setAutorizado] = useState('')
  const puntos = useRef<HTMLDivElement>(null)
  const limpiar = useRef(0)
  useEffect(() => () => window.clearTimeout(limpiar.current), [])

  const bloqueado = intentos === 0

  /** El PIN completo: autoriza, o el «no». */
  const confirmar = (completo: string) =>
    run(async () => {
      if (completo === PIN) {
        flushSync(() => {
          setError('')
          setAutorizado(hora())
        })
        return
      }
      const quedan = intentos - 1
      const mensaje = quedan > 0 ? `PIN incorrecto. ${restantes(quedan)}` : 'Sin intentos. Pide a otro supervisor que autorice.'
      const cambio = () => {
        setIntentos(quedan)
        setError(mensaje)
      }
      if (puntos.current) deny(puntos.current, { ...(alcance === 'campo' ? { page: 0, strength: 0.6, edge: false } : null), change: cambio })
      else flushSync(cambio)
      // Los puntos (vivos durante el «no») se vacían cuando termina la sacudida.
      window.clearTimeout(limpiar.current)
      limpiar.current = window.setTimeout(() => setPin(''), 620)
      await wait(620)
    })

  const presionar = (tecla: string) => {
    if (busy || autorizado || bloqueado) return
    if (tecla === 'borrar') return setPin((p) => p.slice(0, -1))
    if (pin.length >= 4) return
    const siguiente = pin + tecla
    flushSync(() => {
      setPin(siguiente)
      if (siguiente.length === 1) setError('')
    })
    if (siguiente.length === 4) void confirmar(siguiente)
  }

  const reiniciar = () => {
    window.clearTimeout(limpiar.current)
    setPin('')
    setError('')
    setIntentos(3)
    setAutorizado('')
  }

  /** Repetir: alguien teclea un PIN equivocado. */
  const repetir = () =>
    run(async () => {
      flushSync(reiniciar)
      for (const tecla of '1357') {
        await wait(150)
        flushSync(() => setPin((p) => p + tecla))
      }
      await wait(120)
      if (puntos.current)
        deny(puntos.current, {
          ...(alcance === 'campo' ? { page: 0, strength: 0.6, edge: false } : null),
          change: () => {
            setIntentos(2)
            setError(`PIN incorrecto. ${restantes(2)}`)
          },
        })
      window.clearTimeout(limpiar.current)
      limpiar.current = window.setTimeout(() => setPin(''), 620)
      await wait(620)
    })

  const warm = () => puntos.current && warmPulse(puntos.current)
  const conDescuento = TOTAL * (1 - DESCUENTO)

  return (
    <EffectSection
      meta={meta}
      code={CODE}
      file="caja/autorizar.tsx"
      busy={busy}
      onWarm={warm}
      onReplay={repetir}
      status={autorizado ? `Descuento autorizado por Fernanda Ochoa a las ${autorizado}. Nuevo total: ${mxn(conDescuento)}.` : ''}
      toolbar={
        <>
          <ToolbarLabel>Alcance</ToolbarLabel>
          <OptionChip selected={alcance === 'pantalla'} onClick={() => setAlcance('pantalla')}>
            Pantalla
          </OptionChip>
          <OptionChip selected={alcance === 'campo'} onClick={() => setAlcance('campo')}>
            Sólo el campo
          </OptionChip>
        </>
      }
      hint={
        <>
          Teclea cualquier PIN que no sea <span className="font-mono text-muted-foreground">{PIN}</span>. Con «Sólo el campo», la página no tiembla ni se enciende el borde: es la versión para validar al vuelo.
        </>
      }
    >
      <Panel className="max-w-[340px]">
        <div className="flex flex-col gap-0.5 border-b border-border px-5 py-3.5">
          <span className="text-body-sm font-semibold">Autorizar descuento</span>
          <span className="text-caption text-muted-foreground">Ticket 000731 · Mesa 4 · Café Tlacuache</span>
        </div>
        <div className="flex flex-col gap-1.5 px-5 pt-4">
          <Line label="Total" value={mxn(TOTAL)} />
          <Line label="Descuento cliente frecuente · 15 %" value={`−${mxn(TOTAL * DESCUENTO)}`} />
          <Rule className="my-1" />
          <Line label="Nuevo total" value={mxn(conDescuento)} strong />
        </div>

        {autorizado ? (
          <div className="flex flex-col items-center gap-3 px-5 pt-6 pb-6 text-center">
            <span className="grid size-11 place-items-center rounded-full bg-ok/15 text-ok">
              <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-6" />
            </span>
            <span className="text-body-sm font-semibold">Descuento autorizado</span>
            <span className="text-caption text-muted-foreground">Fernanda Ochoa · supervisora · {autorizado}</span>
            <button type="button" onClick={reiniciar} className="mt-1 rounded-md text-caption font-medium text-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              Pedir otra autorización
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 px-5 pt-5 pb-5">
            <span className="text-caption font-medium text-muted-foreground">PIN de supervisor</span>
            <div
              ref={puntos}
              role="img"
              aria-label={`${pin.length} de 4 dígitos`}
              className={cx('flex h-11 items-center gap-3.5 rounded-xl border px-5 transition-colors', error ? 'border-danger/60 bg-danger/8' : 'border-border-strong bg-surface')}
            >
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={cx('size-3 rounded-full border', i < pin.length ? (error ? 'border-danger bg-danger' : 'border-foreground bg-foreground') : error ? 'border-danger/60' : 'border-border-strong')} />
              ))}
            </div>
            <p aria-live="assertive" className={cx('min-h-[18px] text-center text-caption', error ? 'font-medium text-danger' : 'text-faint')}>
              {error || 'Fernanda Ochoa · supervisora en turno'}
            </p>
            <div className="grid w-full grid-cols-3 gap-2">
              {TECLAS.map((tecla, i) =>
                tecla === '' ? (
                  <span key={i} />
                ) : (
                  <button
                    key={i}
                    type="button"
                    aria-label={tecla === 'borrar' ? 'Borrar un dígito' : undefined}
                    aria-disabled={busy || bloqueado || undefined}
                    onClick={() => presionar(tecla)}
                    onPointerEnter={warm}
                    className={cx(
                      'press grid h-11 place-items-center rounded-xl text-body font-medium tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                      tecla === 'borrar' ? 'text-muted-foreground hover:bg-muted' : 'bg-muted text-foreground hover:bg-border',
                      bloqueado && 'opacity-45',
                    )}
                  >
                    {tecla === 'borrar' ? <Retroceso className="size-5" /> : tecla}
                  </button>
                ),
              )}
            </div>
            {bloqueado && (
              <button type="button" onClick={reiniciar} className="rounded-md text-caption font-medium text-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                Empezar de nuevo
              </button>
            )}
          </div>
        )}
      </Panel>
    </EffectSection>
  )
}
