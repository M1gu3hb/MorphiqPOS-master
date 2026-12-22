import { HugeiconsIcon } from '@hugeicons/react'
import { RefreshIcon } from '@hugeicons/core-free-icons'
import { useState } from 'react'
import { flushSync } from 'react-dom'

import type { SweepFrom } from '@/components/liquid-glass/glass-sweep'
import { scan } from '@/originals/fx'
import { hora } from '@/originals/mx'
import { OptionChip } from '@/originals/parts'
import { cx } from '@/site/ui'

import { CaseButton, EffectSection, Panel, ToolbarLabel, useMoment, wait } from './kit'
import { effect } from './meta'

// 07 · Escanear: una banda de luz cruza la pantalla mientras llegan los datos, sin cambiar de página.
// La banda espera al trabajo (`work`) y las existencias cambian al pasar (`change`). Para lotes y
// sincronizaciones: una lectura suelta del lector es demasiado frecuente para mover la pantalla.

const CODE = `import { scan } from '@/originals/fx'

// Un lote completo o una sincronización, no cada lectura del lector.
scan('left', {
  work: inventario.sincronizar('centro'), // la banda espera a los datos
  change: () => setExistencias(nuevas), // cambian al pasar la banda
})

// Importar contactos al CRM: la banda baja desde arriba.
scan('top', { work: importarCsv(archivo), change: refrescar })`

type Articulo = { sku: string; nombre: string; antes: number; despues: number }

const ARTICULOS: Articulo[] = [
  { sku: 'TOR-112', nombre: 'Tornillo para madera 1½″ · caja 100', antes: 24, despues: 18 },
  { sku: 'TAQ-014', nombre: 'Taquete de plástico ¼″ · bolsa 50', antes: 40, despues: 46 },
  { sku: 'CIN-019', nombre: 'Cinta de aislar 19 mm', antes: 12, despues: 9 },
  { sku: 'BRO-002', nombre: 'Brocha de 2″ cerda natural', antes: 8, despues: 8 },
]

const LADOS: { lado: SweepFrom; label: string }[] = [
  { lado: 'left', label: 'Izquierda' },
  { lado: 'right', label: 'Derecha' },
  { lado: 'top', label: 'Arriba' },
  { lado: 'bottom', label: 'Abajo' },
]

const CAMBIOS = ARTICULOS.filter((a) => a.antes !== a.despues).length

export function Escanear() {
  const meta = effect('escanear')
  const { busy, run } = useMoment({ min: 1600 })
  const [lado, setLado] = useState<SweepFrom>('left')
  const [sincronizado, setSincronizado] = useState('')
  const [sincronizando, setSincronizando] = useState(false)

  const sincronizar = async () => {
    // Antes de la foto: el botón ya dice «Sincronizando».
    flushSync(() => setSincronizando(true))
    scan(lado, {
      work: wait(700),
      change: () => {
        setSincronizando(false)
        setSincronizado(hora())
      },
    })
    await wait(700)
  }

  return (
    <EffectSection
      meta={meta}
      code={CODE}
      file="inventario/sincronizar.tsx"
      busy={busy}
      onReplay={() =>
        run(async () => {
          flushSync(() => setSincronizado(''))
          await sincronizar()
        })
      }
      toolbar={
        <>
          <ToolbarLabel>Entra desde</ToolbarLabel>
          {LADOS.map(({ lado: l, label }) => (
            <OptionChip key={l} selected={lado === l} onClick={() => setLado(l)}>
              {label}
            </OptionChip>
          ))}
        </>
      }
      hint={<>Sincroniza el inventario: la banda cruza toda la pantalla desde la orilla elegida y las existencias se corrigen al pasar.</>}
    >
      <Panel className="max-w-[440px]">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-body-sm font-semibold">Inventario · Sucursal Centro</span>
            <span className="truncate text-caption text-muted-foreground">Ferretería El Tornillo · Querétaro</span>
          </span>
          <span className="shrink-0 font-mono text-micro text-faint max-sm:hidden">4 artículos</span>
        </div>
        <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 border-b border-border px-5 py-2 font-mono text-micro tracking-[0.08em] text-faint uppercase">
          <span>Artículo</span>
          <span>Existencia</span>
        </div>
        <ul>
          {ARTICULOS.map((a) => {
            const diff = a.despues - a.antes
            const actual = sincronizado ? a.despues : a.antes
            return (
              <li key={a.sku} className="grid grid-cols-[1fr_auto] items-center gap-x-4 border-b border-border px-5 py-3">
                <span className="flex min-w-0 flex-col">
                  <span className="text-ui text-pretty text-foreground">{a.nombre}</span>
                  <span className="font-mono text-micro text-faint">{a.sku}</span>
                </span>
                <span className="flex items-center gap-2">
                  {sincronizado && diff !== 0 && (
                    <span className={cx('rounded-full px-1.5 py-px font-mono text-micro font-semibold tabular-nums', diff > 0 ? 'bg-ok/15 text-ok' : 'bg-danger/12 text-danger')}>
                      {diff > 0 ? `+${diff}` : `−${-diff}`}
                    </span>
                  )}
                  <span className="w-8 text-right text-body-sm font-semibold tabular-nums">{actual}</span>
                </span>
              </li>
            )
          })}
        </ul>
        <div className="flex flex-col gap-3 px-5 pt-4 pb-5">
          <p aria-live="polite" className="text-caption text-muted-foreground">
            {sincronizado ? (
              <>
                <span className="font-medium text-ok">Sincronizado · {sincronizado}</span> · {CAMBIOS} cambios desde el almacén
              </>
            ) : (
              'Última sincronización: hoy, 09:40'
            )}
          </p>
          <CaseButton
            busy={busy}
            onClick={() =>
              run(async () => {
                flushSync(() => setSincronizado(''))
                await sincronizar()
              })
            }
          >
            <HugeiconsIcon icon={RefreshIcon} className="size-4" />
            {sincronizando ? 'Sincronizando…' : 'Sincronizar con almacén'}
          </CaseButton>
        </div>
      </Panel>
    </EffectSection>
  )
}
