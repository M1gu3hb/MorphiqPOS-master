import { Logout01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { cx } from '@/site/ui'

import { deny, turn, warmPulse, warmTurn } from '../fx'
import { mxn } from '../mx'
import { Kbd, PhoneFrame } from '../parts'
import { Avatar, Ico, RecipeSection, useFocusRescue, useRelojEscena, wait } from './kit'
import { PATTERNS } from './meta'

// 07 · Inicio de sesión con PIN: `deny` hacia los puntos al fallar (el PIN se vacía en `change`) y
// `turn` al entrar, con la página inclinada mientras se verifica.

const PIN = '2580'
const LARGO = 4
const INTENTOS = 3

const CODE = `import { deny, turn } from '@/originals/fx'

function teclear(digito: string) {
  if (verificando || bloqueada) return
  const nuevo = pin + digito
  if (nuevo.length < 4) return setPin(nuevo)
  setPin(nuevo)
  setVerificando(true)
  verificarPin(cajero.id, nuevo).then(
    () =>
      // Entra: la página ya esperó inclinada; gira hacia el inicio del turno.
      turn(puntos.current!, { tone: 'marca', work: Promise.resolve(), tune: { gather: 700 }, change: abrirTurno }),
    () => {
      const quedan = intentos - 1
      setVerificando(false)
      // El «no»: el PIN se vacía y el mensaje aparece ANTES de que la página se recoja.
      deny(puntos.current!, {
        change: () => {
          setPin('')
          setIntentos(quedan)
          setMensaje(
            quedan > 1
              ? \`PIN incorrecto. Te quedan \${quedan} intentos.\`
              : quedan === 1
                ? 'PIN incorrecto. Te queda 1 intento.'
                : 'Caja bloqueada. Pide a tu gerente que la desbloquee.',
          )
        },
      })
    },
  )
}

// El teclado físico también cuenta: dígitos y Retroceso.
function alTeclear(e: KeyboardEvent) {
  if (/^\\d$/.test(e.key)) teclear(e.key)
  else if (e.key === 'Backspace') setPin((p) => p.slice(0, -1))
}`

type Pantalla = 'pin' | 'inicio'

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'borrar'] as const

/** Retroceso: una flecha con su ×, dibujada aquí (Hugeicons no la trae). */
function Retroceso() {
  return (
    <svg viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9.2 5h9.3A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5H9.2a2 2 0 0 1-1.5-.68L2.6 12.66a1 1 0 0 1 0-1.32L7.7 5.68A2 2 0 0 1 9.2 5Z" />
      <path d="m11.5 9.5 5 5M16.5 9.5l-5 5" />
    </svg>
  )
}

export function Pin() {
  const [pantalla, setPantalla] = useState<Pantalla>('pin')
  const [pin, setPin] = useState('')
  const [intentos, setIntentos] = useState(INTENTOS)
  const [mensaje, setMensaje] = useState('')
  const [verificando, setVerificando] = useState(false)
  const [entrada, setEntrada] = useState('')
  const [reloj, sello] = useRelojEscena('07:58')
  const puntos = useRef<HTMLDivElement>(null)
  const tablero = useRef<HTMLDivElement>(null)
  const saludo = useRef<HTMLHeadingElement>(null)
  // El teclado desaparece al entrar (y vuelve al cerrar sesión): el foco no se queda en el aire.
  const rescata = useFocusRescue(pantalla, () => (pantalla === 'inicio' ? saludo.current : tablero.current))

  const bloqueada = intentos <= 0

  const verificar = async (nuevo: string) => {
    const el = puntos.current
    if (!el) return
    if (nuevo === PIN) {
      turn(el, {
        tone: 'marca',
        // Lo que tarda el servidor en abrir el turno: la página espera inclinada hacia los puntos.
        work: wait(650),
        tune: { gather: 700 },
        change: () => {
          rescata()
          setEntrada(sello())
          setPantalla('inicio')
          setVerificando(false)
        },
      })
      return
    }
    await wait(260)
    if (!puntos.current) return
    const quedan = intentos - 1
    deny(puntos.current, {
      change: () => {
        setPin('')
        setVerificando(false)
        setIntentos(quedan)
        setMensaje(quedan > 1 ? `PIN incorrecto. Te quedan ${quedan} intentos.` : quedan === 1 ? 'PIN incorrecto. Te queda 1 intento.' : 'Caja bloqueada. Pide a tu gerente que la desbloquee.')
      },
    })
  }

  const teclear = (digito: string) => {
    if (verificando || bloqueada || pantalla !== 'pin') return
    const nuevo = (pin + digito).slice(0, LARGO)
    if (nuevo.length < LARGO) {
      setPin(nuevo)
      if (mensaje && !bloqueada) setMensaje('')
      return
    }
    // El cuarto punto se llena antes de verificar (y antes de cualquier foto de la página).
    flushSync(() => {
      setPin(nuevo)
      setVerificando(true)
      setMensaje('')
    })
    void verificar(nuevo)
  }
  const borrar = () => {
    if (verificando || bloqueada) return
    setPin((p) => p.slice(0, -1))
  }
  const teclado = (e: KeyboardEvent) => {
    if (pantalla !== 'pin') return
    if (/^\d$/.test(e.key)) {
      e.preventDefault()
      teclear(e.key)
    } else if (e.key === 'Backspace') {
      e.preventDefault()
      borrar()
    }
  }
  const alTeclear = useRef(teclado)
  alTeclear.current = teclado
  // El teclado físico escribe el PIN si el foco está en el teclado de la demo, o en ningún lado (el cuerpo
  // de la página) con los puntos a la vista: así no le quita los dígitos a otro campo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = puntos.current
      if (!el || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const active = document.activeElement
      const pad = el.closest('[role="group"]')
      if (!(active && pad?.contains(active))) {
        if (active && active !== document.body) return
        const r = el.getBoundingClientRect()
        if (r.top < 64 || r.bottom > innerHeight) return
      }
      alTeclear.current(e)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])
  const reiniciar = () => {
    rescata()
    setPantalla('pin')
    setPin('')
    setIntentos(INTENTOS)
    setMensaje('')
    setVerificando(false)
  }

  return (
    <RecipeSection
      meta={PATTERNS.pin}
      code={CODE}
      file="pin-de-cajero.tsx"
      onReset={reiniciar}
      hint={
        <>
          PIN de prueba: <strong className="font-mono font-semibold text-foreground">2580</strong>. Prueba primero uno equivocado. También puedes escribirlo con el teclado (<Kbd className="mx-0.5">0</Kbd>–<Kbd className="mx-0.5">9</Kbd>, <Kbd className="mx-0.5">Retroceso</Kbd>).
        </>
      }
    >
      <PhoneFrame label="Caja Morphiq: inicio de turno" time={reloj}>
        <p aria-live="polite" className="sr-only">
          {pantalla === 'inicio' ? `Turno abierto a las ${entrada}.` : ''}
        </p>
        {pantalla === 'inicio' ? (
          <div className="flex flex-1 flex-col gap-4 px-5 pt-4 pb-4">
            <div className="flex items-center gap-3">
              <Avatar name="Diego Hernández" color="#0e7490" className="size-10 text-caption" />
              <div className="flex min-w-0 flex-col">
                <h3 ref={saludo} tabIndex={-1} className="text-[17px] leading-tight font-semibold text-foreground outline-none">
                  Hola, Diego
                </h3>
                <p className="text-micro text-muted-foreground">Turno abierto a las {entrada} · Caja 2</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                ['Ventas del turno', mxn(0)],
                ['Tickets', '0'],
                ['Fondo de caja', mxn(1500)],
                ['Propinas', mxn(0)],
              ].map(([k, v]) => (
                <div key={k} className="flex flex-col gap-0.5 rounded-xl border border-border bg-background px-3 py-2.5">
                  <span className="text-micro text-muted-foreground">{k}</span>
                  <span className="text-[15px] font-semibold text-foreground tabular-nums">{v}</span>
                </div>
              ))}
            </div>
            <div className="mt-auto flex flex-col gap-2">
              <span className="flex h-12 items-center justify-center rounded-xl bg-brand text-[14px] font-semibold text-white">Nueva venta</span>
              <button
                type="button"
                onClick={reiniciar}
                className="press flex h-10 items-center justify-center gap-2 rounded-xl text-caption font-semibold text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <Ico icon={Logout01Icon} size={15} />
                Cerrar sesión
              </button>
            </div>
          </div>
        ) : (
          <div ref={tablero} tabIndex={-1} role="group" aria-label="Teclado del PIN" className="flex flex-1 flex-col items-center px-6 pt-4 pb-3 outline-none">
            <span className="font-mono text-micro tracking-[0.12em] text-faint uppercase">Café Tlacuache · Caja 2</span>
            <Avatar name="Diego Hernández" color="#0e7490" className="mt-5 size-12 text-body-sm" />
            <p className="mt-2 text-[15px] font-semibold text-foreground">Diego Hernández</p>
            <p className="text-micro text-muted-foreground">Escribe tu PIN para abrir el turno</p>

            <div
              ref={puntos}
              role="img"
              aria-label={`${pin.length} de ${LARGO} dígitos`}
              onPointerEnter={(e) => warmPulse(e.currentTarget)}
              className="group/pin mt-5 flex gap-3.5 rounded-full px-4 py-2.5"
            >
              {Array.from({ length: LARGO }, (_, i) => (
                <span
                  key={i}
                  className={cx(
                    'size-3.5 rounded-full border-2 transition-colors duration-150 group-data-[fx-deny]/pin:border-danger group-data-[fx-deny]/pin:bg-danger',
                    i < pin.length ? 'border-foreground bg-foreground' : 'border-border-strong bg-transparent',
                  )}
                />
              ))}
            </div>
            <p aria-live="assertive" className={cx('mt-1 min-h-9 max-w-[220px] text-center text-micro text-pretty', bloqueada || mensaje ? 'text-danger' : 'text-muted-foreground')}>
              {verificando ? 'Verificando…' : mensaje}
            </p>

            <div className="mt-auto grid w-full grid-cols-3 gap-x-4 gap-y-2.5" onPointerEnter={() => puntos.current && warmTurn(puntos.current)}>
              {TECLAS.map((k, i) =>
                k === '' ? (
                  <span key={i} />
                ) : (
                  <button
                    key={i}
                    type="button"
                    disabled={bloqueada}
                    aria-label={k === 'borrar' ? 'Borrar un dígito' : k}
                    onClick={() => (k === 'borrar' ? borrar() : teclear(k))}
                    className={cx(
                      'press mx-auto grid size-[54px] place-items-center rounded-full text-[22px] font-medium text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-35',
                      k === 'borrar' ? 'text-muted-foreground hover:text-foreground' : 'bg-muted hover:bg-border',
                    )}
                  >
                    {k === 'borrar' ? <Retroceso /> : k}
                  </button>
                ),
              )}
            </div>
          </div>
        )}
      </PhoneFrame>
    </RecipeSection>
  )
}
