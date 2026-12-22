import { ArrowLeft01Icon, ArrowRight01Icon, BankIcon, Cash01Icon, CheckmarkCircle02Icon, CreditCardIcon, PackageIcon } from '@hugeicons/core-free-icons'
import { useRef, useState, type ReactNode } from 'react'

import { cx } from '@/site/ui'

import { turn, warmTurn, type Tune } from '../fx'
import { mxn } from '../mx'
import { PhoneFrame } from '../parts'
import { Ico, RecipeSection, useFocusRescue, useLock, wait } from './kit'
import { PATTERNS } from './meta'

// 06 · Onboarding en tres pasos: cada «Siguiente» cambia de vista dentro de un giro corto (desde la
// derecha; «Atrás», desde la izquierda) y el último gira en verde desde el botón.

/** Un giro corto: la página apenas se inclina y la ola cruza en 1.6 s. */
const PASO: Tune = {
  gather: 380,
  hold: 1,
  strike: 1.3,
  snap: 380,
  letGo: 200,
  ripple: 0.55,
  wave: { travel: 1.6, rimFade: 1.7, hairlineFade: 1.5, particleLife: 1.3, particleCount: 28 },
}

const CODE = `import { turn, warmTurn, type Tune } from '@/originals/fx'

/** Un giro corto: la página apenas se inclina y la ola cruza en 1.6 s. */
const PASO: Tune = {
  gather: 380, hold: 1, strike: 1.3, snap: 380, letGo: 200, ripple: 0.55,
  wave: { travel: 1.6, rimFade: 1.7, hairlineFade: 1.5, particleLife: 1.3, particleCount: 28 },
}

function siguiente(boton: HTMLButtonElement) {
  if (paso < 2) {
    // La vista nueva aparece detrás de la ola, que entra por donde se avanza.
    turn(boton, { tone: 'marca', from: 'right', tune: PASO, change: () => setPaso(paso + 1) })
  } else {
    // El último paso es el resultado: verde y desde el botón.
    turn(boton, { tone: 'exito', from: 'center', change: () => setListo(true) })
  }
}

const atras = (boton: HTMLButtonElement) =>
  turn(boton, { tone: 'marca', from: 'left', tune: PASO, change: () => setPaso(paso - 1) })

<button onPointerEnter={(e) => warmTurn(e.currentTarget, 'right')} onClick={(e) => siguiente(e.currentTarget)}>
  Siguiente
</button>`

type Paso = { titulo: string; texto: string; arte: ReactNode }

function Tile({ icon, label, className }: { icon: typeof CreditCardIcon; label: string; className: string }) {
  return (
    <div className={cx('flex flex-col items-center gap-1.5 rounded-2xl px-3 py-3', className)}>
      <Ico icon={icon} size={22} />
      <span className="text-micro font-semibold">{label}</span>
    </div>
  )
}

const PASOS: Paso[] = [
  {
    titulo: 'Cobra en segundos',
    texto: 'Tarjeta, efectivo y transferencia SPEI en la misma caja, sin cambiar de pantalla.',
    arte: (
      <div className="grid grid-cols-3 gap-2">
        <Tile icon={CreditCardIcon} label="Tarjeta" className="bg-[#dfe8ff] text-[#0a2a8a] dark:bg-[#0f1d45] dark:text-[#9bbcff]" />
        <Tile icon={Cash01Icon} label="Efectivo" className="bg-[#d9f7e8] text-[#00592f] dark:bg-[#06301f] dark:text-[#7be3b4]" />
        <Tile icon={BankIcon} label="SPEI" className="bg-[#fff1c9] text-[#6b3d00] dark:bg-[#352400] dark:text-[#ffd27a]" />
      </div>
    ),
  },
  {
    titulo: 'Tu inventario al día',
    texto: 'Cada venta descuenta del inventario y te avisa antes de que algo se acabe.',
    arte: (
      <div className="flex w-full flex-col gap-1.5">
        {[
          ['Café de olla', '48 porciones', false],
          ['Concha de vainilla', 'Quedan 3', true],
          ['Agua de horchata', '22 vasos', false],
        ].map(([n, q, low]) => (
          <div key={n as string} className="flex items-center gap-2.5 rounded-xl border border-border bg-background px-3 py-2">
            <Ico icon={PackageIcon} size={15} className="text-muted-foreground" />
            <span className="flex-1 truncate text-caption font-medium text-foreground">{n}</span>
            <span className={cx('text-micro font-semibold', low ? 'text-[#b26b00] dark:text-[#ffbf3d]' : 'text-muted-foreground')}>{q}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    titulo: 'Un corte de caja sin sorpresas',
    texto: 'Al cerrar el día, el corte cuadra solo: efectivo, tarjeta y propinas, con su IVA.',
    arte: (
      <div className="flex w-full flex-col gap-1 rounded-xl border border-border bg-background px-3.5 py-3 font-mono text-micro text-muted-foreground">
        {[
          ['Efectivo', 4820],
          ['Tarjeta', 9310.5],
          ['Propinas', 640],
        ].map(([k, v]) => (
          <span key={k} className="flex justify-between">
            <span>{k}</span>
            <span className="text-foreground tabular-nums">{mxn(v as number)}</span>
          </span>
        ))}
        <span className="mt-1 flex justify-between border-t border-dashed border-border-strong pt-1.5 font-semibold text-foreground">
          <span>Total</span>
          <span className="tabular-nums">{mxn(14770.5)}</span>
        </span>
      </div>
    ),
  },
]

export function Onboarding() {
  const [paso, setPaso] = useState(0)
  const [listo, setListo] = useState(false)
  const { busy, run } = useLock()
  const principal = useRef<HTMLButtonElement>(null)
  const otraVez = useRef<HTMLButtonElement>(null)
  // «Atrás» desaparece en el primer paso y «Abrir mi caja» al terminar: el foco no se pierde.
  const rescata = useFocusRescue(`${paso}-${listo}`, () => (listo ? otraVez.current : principal.current))

  const ir = (boton: HTMLButtonElement, a: number) =>
    run(async () => {
      turn(boton, {
        tone: 'marca',
        from: a > paso ? 'right' : 'left',
        tune: PASO,
        change: () => {
          rescata()
          setPaso(a)
        },
      })
      await wait(60)
    })
  const terminar = (boton: HTMLButtonElement) =>
    run(async () => {
      turn(boton, {
        tone: 'exito',
        from: 'center',
        change: () => {
          rescata()
          setListo(true)
        },
      })
      await wait(60)
    })
  const reiniciar = () => {
    rescata()
    setPaso(0)
    setListo(false)
  }

  const actual = PASOS[paso]
  const ultimo = paso === PASOS.length - 1

  return (
    <RecipeSection
      meta={PATTERNS.onboarding}
      code={CODE}
      file="onboarding.tsx"
      onReset={reiniciar}
      resetDisabled={busy}
      hint="Avanza con «Siguiente» y regresa con «Atrás»: la ola entra por el lado hacia donde vas. El último paso gira en verde."
    >
      <PhoneFrame label="Bienvenida de Caja Morphiq" time="09:00">
        {/* Siempre en la página: así el lector de pantalla dice cada paso nuevo y el final. */}
        <p aria-live="polite" className="sr-only">
          {listo ? 'Tu caja está lista.' : `Paso ${paso + 1} de ${PASOS.length}: ${actual.titulo}`}
        </p>
        {listo ? (
          <div className="flex flex-1 flex-col gap-5 px-5 pt-6 pb-4">
            <span aria-hidden className="grid size-12 place-items-center rounded-2xl bg-[#d9f7e8] text-[#00592f] dark:bg-[#06301f] dark:text-[#7be3b4]">
              <Ico icon={CheckmarkCircle02Icon} size={24} />
            </span>
            <div className="flex flex-col gap-1.5">
              <h3 className="text-[22px] leading-tight font-semibold tracking-[-0.02em] text-foreground">Tu caja está lista</h3>
              <p className="text-caption text-pretty text-muted-foreground">Café Tlacuache puede cobrar desde ahora. Esto quedó listo:</p>
            </div>
            <ul className="flex flex-col gap-2">
              {['Cobros con tarjeta, efectivo y SPEI', 'Inventario conectado a las ventas', 'Corte de caja diario a las 22:00'].map((t) => (
                <li key={t} className="flex items-center gap-2.5 rounded-xl border border-border bg-background px-3 py-2.5 text-caption font-medium text-foreground">
                  <Ico icon={CheckmarkCircle02Icon} size={16} className="text-ok" />
                  {t}
                </li>
              ))}
            </ul>
            <button
              ref={otraVez}
              type="button"
              onClick={reiniciar}
              className="press mt-auto h-11 w-full rounded-xl bg-foreground text-[13px] font-semibold text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Ver la bienvenida otra vez
            </button>
          </div>
        ) : (
          <div className="flex flex-1 flex-col px-5 pt-3 pb-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-micro tracking-[0.12em] text-faint uppercase">Caja Morphiq</span>
              <span className="text-micro font-medium text-muted-foreground tabular-nums">
                Paso {paso + 1} de {PASOS.length}
              </span>
            </div>
            <div className="mt-6 flex min-h-[150px] items-center justify-center rounded-3xl bg-muted px-4 py-5">{actual.arte}</div>
            <div className="mt-6 flex flex-col gap-2">
              <h3 className="text-[22px] leading-tight font-semibold tracking-[-0.02em] text-balance text-foreground">{actual.titulo}</h3>
              <p className="text-caption text-pretty text-muted-foreground">{actual.texto}</p>
            </div>
            <div className="mt-auto flex flex-col gap-4">
              <div className="flex justify-center gap-1.5" aria-hidden>
                {PASOS.map((_, i) => (
                  <span key={i} className={cx('h-1.5 rounded-full transition-[width,background-color] duration-300', i === paso ? 'w-5 bg-foreground' : 'w-1.5 bg-border-strong')} />
                ))}
              </div>
              <div className="flex gap-2">
                {paso > 0 && (
                  <button
                    type="button"
                    aria-disabled={busy || undefined}
                    onPointerEnter={(e) => warmTurn(e.currentTarget, 'left')}
                    onFocus={(e) => warmTurn(e.currentTarget, 'left')}
                    onClick={(e) => !busy && void ir(e.currentTarget, paso - 1)}
                    aria-label="Atrás"
                    className="press grid h-11 w-12 shrink-0 place-items-center rounded-xl border border-border-strong text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <Ico icon={ArrowLeft01Icon} size={18} />
                  </button>
                )}
                <button
                  ref={principal}
                  type="button"
                  aria-disabled={busy || undefined}
                  onPointerEnter={(e) => warmTurn(e.currentTarget, ultimo ? 'center' : 'right')}
                  onFocus={(e) => warmTurn(e.currentTarget, ultimo ? 'center' : 'right')}
                  onClick={(e) => !busy && void (ultimo ? terminar(e.currentTarget) : ir(e.currentTarget, paso + 1))}
                  className={cx(
                    'press flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-[13px] font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                    ultimo ? 'bg-[#0e9f6e]' : 'bg-brand',
                  )}
                >
                  {ultimo ? 'Abrir mi caja' : 'Siguiente'}
                  <Ico icon={ArrowRight01Icon} size={16} stroke={2} />
                </button>
              </div>
            </div>
          </div>
        )}
      </PhoneFrame>
    </RecipeSection>
  )
}
