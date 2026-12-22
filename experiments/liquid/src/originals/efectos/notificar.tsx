import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon, CheckmarkCircle02Icon, InformationCircleIcon } from '@hugeicons/core-free-icons'
import { useEffect, useState, type KeyboardEvent } from 'react'

import { GlassToaster, createToaster } from '@/components/liquid-glass/glass-toast'
import { mxn } from '@/originals/mx'
import { cx } from '@/site/ui'

import { CaseButton, EffectSection, LiveTag, Panel, useMoment, wait } from './kit'
import { effect } from './meta'

// 08 · Notificar: el aviso de vidrio del kit (GlassToaster). La página se hunde hacia la esquina donde
// va a aparecer el aviso, el aviso sube de ahí y una onda recorre la pantalla al soltarse. La esquina
// es una decisión de producto: dice de dónde viene la noticia. Aquí se elige como en el ajuste de una caja.

const CODE = `import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast'

// Una vez, cerca de la raíz. La esquina decide hacia dónde
// se inclina la página.
<GlassToaster
  side="bottom"
  align="end"
  title="Avisos"
  labels={{ less: 'Mostrar menos', clear: 'Borrar' }}
/>

// Desde cualquier parte, cuando llega la noticia:
toast.success('Transferencia recibida', {
  description: 'SPEI · Grupo Alameda · $18,560.00',
  action: { label: 'Ver', onAction: abrirPago },
})`

type Side = 'top' | 'bottom'
type Align = 'start' | 'center' | 'end'
type Lugar = { side: Side; align: Align; label: string }

const LUGARES: Lugar[] = [
  { side: 'top', align: 'start', label: 'Arriba a la izquierda' },
  { side: 'top', align: 'center', label: 'Arriba al centro' },
  { side: 'top', align: 'end', label: 'Arriba a la derecha' },
  { side: 'bottom', align: 'start', label: 'Abajo a la izquierda' },
  { side: 'bottom', align: 'center', label: 'Abajo al centro' },
  { side: 'bottom', align: 'end', label: 'Abajo a la derecha' },
]

type Tipo = 'spei' | 'pedido' | 'stock'
const AVISOS: Record<Tipo, { kind: 'success' | 'info' | 'warning'; titulo: string; detalle: string; accion: string; nombre: string; resumen: string }> = {
  spei: { kind: 'success', titulo: 'Transferencia recibida', detalle: `SPEI · Grupo Alameda · ${mxn(18560)}`, accion: 'Ver', nombre: 'Pago recibido', resumen: `SPEI de Grupo Alameda por ${mxn(18560)}` },
  pedido: { kind: 'info', titulo: 'Pedido en línea #W-2041', detalle: 'Ximena Robles · 3 artículos · recoge a las 18:30', accion: 'Abrir', nombre: 'Pedido en línea', resumen: '#W-2041 · recoge a las 18:30' },
  stock: { kind: 'warning', titulo: 'Quedan 4 bolsas de café de olla', detalle: 'Sucursal Roma · se acaba hoy al ritmo actual', accion: 'Pedir', nombre: 'Existencia baja', resumen: 'Café de olla · quedan 4 bolsas' },
}
const ICONO = { spei: CheckmarkCircle02Icon, pedido: InformationCircleIcon, stock: Alert02Icon }
const COLOR = { spei: 'text-ok', pedido: 'text-brand', stock: 'text-[#b26a00] dark:text-[#ffbf3d]' }

/** Mueve la selección de un grupo de radios con las flechas (el patrón de radiogroup). */
function arrows<T>(event: KeyboardEvent, list: readonly T[], current: T, pick: (next: T) => void, columns = list.length) {
  const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[event.key]
  if (!step) return
  event.preventDefault()
  const i = list.indexOf(current)
  const next = list[(i + step + list.length) % list.length]
  pick(next)
  const group = event.currentTarget as HTMLElement
  requestAnimationFrame(() => group.querySelector<HTMLElement>('[aria-checked="true"]')?.focus())
}

export function Notificar() {
  const meta = effect('notificar')
  const { busy, run } = useMoment({ min: 1300 })
  const [avisos] = useState(() => createToaster({ duration: 6000 }))
  const [lugar, setLugar] = useState<Lugar>(LUGARES[5])
  const [tipo, setTipo] = useState<Tipo>('spei')
  // Los avisos se van con la página.
  useEffect(() => () => void avisos.dismiss(), [avisos])

  const elegir = (l: Lugar) => {
    if (l === lugar) return
    // Los avisos de la esquina anterior se van como siempre (no saltan a la nueva).
    avisos.dismiss()
    setLugar(l)
  }

  const enviar = () =>
    run(async () => {
      const a = AVISOS[tipo]
      avisos[a.kind](a.titulo, { description: a.detalle, action: { label: a.accion } })
      // La página empieza a inclinarse un instante después de que el aviso aparece.
      await wait(320)
    })

  return (
    <EffectSection
      meta={meta}
      code={CODE}
      file="app/avisos.tsx"
      busy={busy}
      onReplay={enviar}
      toolbar={<LiveTag>{lugar.label}</LiveTag>}
      hint={<>Elige la esquina y el tipo de aviso, y envía uno de prueba: la página se inclina hacia esa esquina de tu pantalla, no hacia este recuadro.</>}
    >
      <Panel className="max-w-[420px]">
        <div className="flex flex-col gap-0.5 border-b border-border px-5 py-3.5">
          <span className="text-body-sm font-semibold">Avisos de la caja</span>
          <span className="text-caption text-muted-foreground">Ajustes · Caja 1 · Café Tlacuache</span>
        </div>
        <div className="flex flex-col gap-5 px-5 pt-4 pb-5">
          <div className="flex flex-col gap-2">
            <span id="avisos-lugar" className="text-caption font-medium text-muted-foreground">
              Dónde aparecen
            </span>
            {/* Un mapa de la pantalla: cada lugar es un radio. */}
            <div
              role="radiogroup"
              aria-labelledby="avisos-lugar"
              onKeyDown={(e) => arrows(e, LUGARES, lugar, elegir, 3)}
              className="grid h-[148px] grid-cols-3 grid-rows-[auto_1fr_auto] gap-x-1.5 rounded-xl border border-border-strong bg-muted p-2"
            >
              {LUGARES.map((l, i) => {
                const on = l === lugar
                return (
                  <button
                    key={l.label}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={l.label}
                    tabIndex={on ? 0 : -1}
                    onClick={() => elegir(l)}
                    className={cx(
                      'press flex h-8 items-center rounded-md px-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
                      i >= 3 && 'row-start-3',
                      l.align === 'start' ? 'justify-start' : l.align === 'center' ? 'justify-center' : 'justify-end',
                      on ? '' : 'hover:bg-border',
                    )}
                  >
                    <span aria-hidden className={cx('block h-4 w-[78%] rounded-[5px] border', on ? 'border-brand bg-brand' : 'border-dashed border-border-strong')} />
                  </button>
                )
              })}
              <span aria-hidden className="col-span-3 row-start-2 grid place-items-center font-mono text-micro tracking-[0.12em] text-faint uppercase">
                Tu pantalla
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span id="avisos-tipo" className="text-caption font-medium text-muted-foreground">
              Aviso de prueba
            </span>
            <div role="radiogroup" aria-labelledby="avisos-tipo" onKeyDown={(e) => arrows(e, Object.keys(AVISOS) as Tipo[], tipo, setTipo, 1)} className="flex flex-col gap-1.5">
              {(Object.keys(AVISOS) as Tipo[]).map((t) => {
                const on = t === tipo
                return (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    tabIndex={on ? 0 : -1}
                    onClick={() => setTipo(t)}
                    className={cx(
                      'press flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                      on ? 'border-foreground/70 bg-surface' : 'border-border bg-surface hover:bg-muted',
                    )}
                  >
                    <HugeiconsIcon icon={ICONO[t]} className={cx('size-[18px] shrink-0', COLOR[t])} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-ui font-semibold text-foreground">{AVISOS[t].nombre}</span>
                      <span className="text-caption text-pretty text-muted-foreground">{AVISOS[t].resumen}</span>
                    </span>
                    <span aria-hidden className={cx('grid size-4 shrink-0 place-items-center rounded-full border', on ? 'border-foreground' : 'border-border-strong')}>
                      {on && <span className="size-2 rounded-full bg-foreground" />}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <CaseButton busy={busy} onClick={enviar}>
            Enviar aviso de prueba
          </CaseButton>
        </div>
      </Panel>
      <GlassToaster toaster={avisos} side={lugar.side} align={lugar.align} title="Avisos" aria-label="Avisos de la caja" labels={{ less: 'Mostrar menos', clear: 'Borrar' }} />
    </EffectSection>
  )
}
