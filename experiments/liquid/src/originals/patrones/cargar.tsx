import { useState } from 'react'

import { cx } from '@/site/ui'

import { scan } from '../fx'
import { hora } from '../mx'
import { AppWindow, OptionChip } from '../parts'
import { Cifra, Pesos, RecipeSection, ToolbarLabel, useLock, wait } from './kit'
import { PATTERNS } from './meta'

// 09 · Cargar → mostrar: un esqueleto quieto con la forma real del panel. La página se inclina hacia
// arriba mientras responde el servidor (`scan` con `work`) y los datos aparecen detrás de la banda.
// Lo que cambia después (el periodo) es local: los números ruedan.

type Periodo = 'hoy' | 'ayer' | 'semana'
type Panel = { ventas: number; tickets: number; propinas: number; horas: number[]; top: { nombre: string; piezas: number; total: number }[] }

const HORAS = ['8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20']

const DATOS: Record<Periodo, Panel> = {
  hoy: {
    ventas: 18420.5,
    tickets: 214,
    propinas: 1240,
    horas: [42, 78, 96, 64, 52, 88, 100, 71, 46, 38, 55, 61, 30],
    top: [
      { nombre: 'Chilaquiles verdes', piezas: 41, total: 4838 },
      { nombre: 'Café de olla', piezas: 86, total: 3612 },
      { nombre: 'Concha de vainilla', piezas: 120, total: 2640 },
    ],
  },
  ayer: {
    ventas: 16985,
    tickets: 197,
    propinas: 1105.5,
    horas: [36, 70, 90, 72, 48, 80, 94, 66, 50, 44, 58, 52, 26],
    top: [
      { nombre: 'Café de olla', piezas: 96, total: 4032 },
      { nombre: 'Chilaquiles verdes', piezas: 33, total: 3894 },
      { nombre: 'Capuchino', piezas: 51, total: 2805 },
    ],
  },
  semana: {
    ventas: 121640.75,
    tickets: 1388,
    propinas: 8210,
    horas: [40, 74, 92, 70, 54, 84, 97, 69, 49, 41, 57, 58, 33],
    top: [
      { nombre: 'Chilaquiles verdes', piezas: 262, total: 30916 },
      { nombre: 'Café de olla', piezas: 571, total: 23982 },
      { nombre: 'Concha de vainilla', piezas: 804, total: 17688 },
    ],
  },
}

const PERIODOS: { id: Periodo; label: string }[] = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'ayer', label: 'Ayer' },
  { id: 'semana', label: '7 días' },
]

const CODE = `import { scan } from '@/originals/fx'

// El esqueleto tiene la forma real del panel, quieto: sin brillo ni pulso.
const [panel, setPanel] = useState<Panel | null>(null)

function cargar() {
  setPanel(null)
  let datos: Panel
  // La página se inclina hacia arriba mientras responde; los datos aparecen detrás de la banda.
  scan('top', {
    tone: 'marca',
    work: api.ventas({ sucursal, periodo }).then((d) => (datos = d)),
    change: () => setPanel(datos),   // síncrono: corre dentro de la transición
  })
}

// Después, lo frecuente es local: el periodo cambia y los números ruedan (NumberFlow).
<NumberFlow value={panel.ventas} locales="es-MX" format={{ style: 'currency', currency: 'MXN' }} />`

/** Un bloque del esqueleto: plano y quieto. */
function Hueso({ className }: { className?: string }) {
  return <span aria-hidden className={cx('block rounded-md bg-muted', className)} />
}

export function Cargar() {
  const [panel, setPanel] = useState<Panel | null>(null)
  const [periodo, setPeriodo] = useState<Periodo>('hoy')
  const [lenta, setLenta] = useState(false)
  const [cuando, setCuando] = useState<string | null>(null)
  const { busy, run } = useLock()

  const cargar = () =>
    run(() => {
      setPanel(null)
      setCuando(null)
      const llega = DATOS[periodo]
      scan('top', {
        tone: 'marca',
        // Lo que tarda el servidor: la página espera inclinada hacia arriba.
        work: wait(lenta ? 3000 : 1200),
        // Síncrono: corre dentro de la transición, y la página nueva tiene que estar ahí al volver.
        change: () => {
          setPanel(llega)
          setCuando(hora())
        },
      })
    })

  const elige = (p: Periodo) => {
    setPeriodo(p)
    if (panel) setPanel(DATOS[p])
  }

  const ticket = panel ? panel.ventas / panel.tickets : 0
  const tarjetas = [
    { label: 'Ventas', value: panel && <Pesos value={panel.ventas} /> },
    { label: 'Tickets', value: panel && <Cifra value={panel.tickets} /> },
    { label: 'Ticket promedio', value: panel && <Pesos value={ticket} /> },
    { label: 'Propinas', value: panel && <Pesos value={panel.propinas} /> },
  ]

  return (
    <RecipeSection
      meta={PATTERNS.cargar}
      code={CODE}
      file="panel-de-ventas.tsx"
      onReset={() => {
        setPanel(null)
        setCuando(null)
      }}
      resetDisabled={busy}
      toolbar={
        <>
          <button
            type="button"
            onClick={() => !busy && void cargar()}
            aria-disabled={busy || undefined}
            className={cx(
              'press inline-flex h-8 items-center rounded-full px-3.5 text-caption font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              busy ? 'cursor-progress bg-muted text-muted-foreground' : 'bg-foreground text-background',
            )}
          >
            {busy ? 'Cargando…' : panel ? 'Cargar de nuevo' : 'Cargar datos'}
          </button>
          <span className="w-2" />
          <ToolbarLabel>Servidor</ToolbarLabel>
          <OptionChip selected={!lenta} onClick={() => setLenta(false)}>
            1.2 s
          </OptionChip>
          <OptionChip selected={lenta} onClick={() => setLenta(true)}>
            3 s
          </OptionChip>
        </>
      }
      hint="Toca «Cargar datos»: la página espera inclinada hacia arriba y la banda trae los datos. Luego cambia el periodo: eso ya es local."
    >
      <AppWindow title="Panel · Café Tlacuache" className="w-full max-w-[600px] overflow-clip!" bodyClassName="@container">
        <div aria-busy={!panel} className="flex flex-col gap-4 p-4 @md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col">
              <h3 className="text-body font-semibold text-foreground">Ventas</h3>
              <p className="text-micro text-muted-foreground">{cuando ? `Actualizado a las ${cuando}` : panel ? ' ' : 'Esperando datos del servidor'}</p>
            </div>
            <div role="group" aria-label="Periodo" className="flex rounded-full bg-muted p-0.5">
              {PERIODOS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={periodo === p.id}
                  disabled={!panel}
                  onClick={() => elige(p.id)}
                  className={cx(
                    'h-7 rounded-full px-3 text-micro font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:opacity-50',
                    periodo === p.id ? 'bg-surface text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 @lg:grid-cols-4">
            {tarjetas.map((t) => (
              <div key={t.label} className="flex flex-col gap-1.5 rounded-xl border border-border bg-background px-3 py-2.5">
                <span className="text-micro text-muted-foreground">{t.label}</span>
                {t.value ? <span className="text-[15px] font-semibold text-foreground">{t.value}</span> : <Hueso className="h-[22px] w-4/5" />}
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-border bg-background px-3 pt-3 pb-2">
            <div className="flex items-center justify-between">
              <span className="text-micro font-medium text-muted-foreground">Ventas por hora</span>
              {panel ? <span className="text-micro text-faint">8:00 a 20:00</span> : <Hueso className="h-3 w-16" />}
            </div>
            <div className="mt-3 flex h-24 items-end gap-1.5" aria-hidden>
              {HORAS.map((h, i) => (
                <span key={h} className="flex flex-1 flex-col items-center gap-1">
                  <span
                    // Sólo los datos ruedan: el esqueleto aparece al momento (la foto inclinada lo trae completo).
                    className={cx('w-full rounded-[4px]', panel ? cx('transition-[height] duration-500 ease-(--ease-out) motion-reduce:transition-none', i === 6 ? 'bg-brand' : 'bg-brand/35') : 'bg-muted')}
                    style={{ height: `${panel ? panel.horas[i] * 0.84 : [40, 55, 70, 50, 45, 62, 74, 52, 40, 34, 44, 48, 30][i]}px` }}
                  />
                </span>
              ))}
            </div>
            <div className="mt-1 flex gap-1.5" aria-hidden>
              {HORAS.map((h, i) => (
                <span key={h} className="flex-1 text-center font-mono text-[9px] text-faint">
                  {i % 2 === 0 ? h : ''}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="px-0.5 text-micro font-medium text-muted-foreground">Lo más vendido</span>
            <ul className="flex flex-col">
              {(panel?.top ?? [null, null, null]).map((p, i) => (
                <li key={p?.nombre ?? i} className="flex items-center gap-3 border-b border-border px-0.5 py-2 last:border-b-0">
                  <span className="w-4 font-mono text-micro text-faint">{i + 1}</span>
                  {p ? (
                    <>
                      <span className="flex-1 truncate text-caption font-medium text-foreground">{p.nombre}</span>
                      <span className="text-micro text-muted-foreground tabular-nums">
                        <Cifra value={p.piezas} suffix=" pzas." />
                      </span>
                      <span className="w-24 text-right text-caption font-semibold text-foreground">
                        <Pesos value={p.total} />
                      </span>
                    </>
                  ) : (
                    <>
                      <Hueso className="h-3 flex-1" />
                      <Hueso className="h-3 w-24" />
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </AppWindow>
    </RecipeSection>
  )
}
