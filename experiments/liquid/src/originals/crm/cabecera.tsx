// CRM con pulso · la cabecera de la app: la marca, la búsqueda (⌘K), «Simular prospecto», los
// indicadores que ruedan (pipeline, ganado del mes, tasa de cierre) y las pestañas.

import { Activity01Icon, Briefcase01Icon, ChartLineData01Icon, ContactBookIcon, DashboardSquare01Icon, Coins01Icon, PercentCircleIcon, UserAdd01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'

import { GlassButton, GlassTabs } from '@/components/liquid-glass'
import { GlassSearch, type GlassSearchLayer } from '@/components/liquid-glass/glass-search'
import { cx } from '@/site/ui'
import { ETAPA, VENDEDORES, type Cifras, type Trato, type VendedorId } from './data'
import { Avatar, Chip, Ico, Marca, Monto, Porcentaje, useMedia } from './ui'

const pesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 })
const compacto = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', notation: 'compact', maximumFractionDigits: 1 })
const porciento = new Intl.NumberFormat('es-MX', { style: 'percent', maximumFractionDigits: 0 })

export type Pestana = 'pipeline' | 'contactos' | 'actividad'

// ── Barra superior ──

export function Barra({
  tratos,
  onAbrir,
  onSimular,
  onPrepararSimular,
  simulando,
}: {
  tratos: readonly Trato[]
  onAbrir: (id: string) => void
  onSimular: () => void
  onPrepararSimular: () => void
  simulando: boolean
}) {
  // Un solo buscador (es vidrio): junto a la marca en pantallas anchas, en su propio renglón en el celular.
  const ancha = useMedia('(min-width: 768px)')
  return (
    // Encima de los indicadores y del tablero: la lista de resultados crece hacia abajo sobre ellos.
    <div className="relative z-30 bg-surface">
      <div className="flex items-center gap-3 px-4 py-3 sm:px-5">
        <Marca size={34} />
        <div className="min-w-0 leading-tight">
          <p className="text-body font-semibold text-foreground">Cenit Solar</p>
          <p className="truncate text-caption text-muted-foreground">Ventas · Monterrey</p>
        </div>
        <div className="ml-auto flex items-center gap-2.5 sm:gap-3">
          {ancha && <Buscador tratos={tratos} onAbrir={onAbrir} className="flex" />}
          <span onPointerEnter={onPrepararSimular} onFocus={onPrepararSimular} className="inline-flex">
            <GlassButton
              size="md"
              icon={<Ico icon={UserAdd01Icon} size={16} />}
              iconPosition="start"
              onClick={onSimular}
              // Mientras llega uno no se pide otro, pero el botón no se desactiva: el foco del teclado se quedaría sin lugar.
              aria-disabled={simulando || undefined}
              aria-busy={simulando || undefined}
              // El nombre exacto también en el teléfono, donde el texto se oculta y queda el ícono.
              aria-label="Simular prospecto"
              className="max-sm:w-10 max-sm:gap-0 max-sm:px-0"
            >
              <span className="max-sm:sr-only">Simular prospecto</span>
            </GlassButton>
          </span>
          <span title={`${VENDEDORES.av.nombre} · ${VENDEDORES.av.puesto}`} className="hidden sm:inline-flex">
            <Avatar vendedor="av" size={34} />
          </span>
        </div>
      </div>
      {!ancha && (
        <div className="px-4 pb-3 sm:px-5">
          <Buscador tratos={tratos} onAbrir={onAbrir} className="flex" />
        </div>
      )}
    </div>
  )
}

/**
 * La búsqueda de tratos y contactos (GlassSearch). ⌘K (Ctrl K en Windows) la enfoca; Intro abre
 * el trato resaltado. Un contacto abre el trato de su empresa.
 */
function Buscador({ tratos, onAbrir, className }: { tratos: readonly Trato[]; onAbrir: (id: string) => void; className?: string }) {
  const caja = useRef<HTMLDivElement>(null)
  const [mac, setMac] = useState(true)
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)), [])
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return
      const campo = caja.current?.querySelector('input')
      // No con un diálogo abierto (la página de atrás está inerte).
      if (!campo || !campo.getClientRects().length || document.querySelector('[role="dialog"]')) return
      e.preventDefault()
      campo.focus()
      campo.select()
    }
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
  }, [])

  const visibles = tratos.filter((t) => !t.llegando)
  const capas: GlassSearchLayer[] = [
    {
      value: 'tratos',
      label: 'Tratos',
      icon: <Ico icon={Briefcase01Icon} />,
      items: visibles.map((t) => ({
        value: `trato:${t.id}`,
        label: t.empresa,
        description: `${t.perdido ? 'Perdido' : ETAPA[t.etapa].nombre} · ${pesos.format(t.monto)}`,
        keywords: [t.giro, t.ciudad, ...t.etiquetas],
      })),
    },
    {
      value: 'contactos',
      label: 'Contactos',
      icon: <Ico icon={ContactBookIcon} />,
      items: visibles.map((t) => ({
        value: `contacto:${t.id}`,
        label: t.contacto.nombre,
        description: `${t.contacto.puesto} · ${t.empresa}`,
        keywords: [t.contacto.correo, t.contacto.telefono.replace(/\s/g, '')],
      })),
    },
  ]
  return (
    <div ref={caja} className={cx('relative items-center gap-2', className)}>
      <GlassSearch
        layers={capas}
        label="Buscar tratos y contactos"
        placeholder="Buscar trato o contacto"
        empty="Sin resultados"
        limit={8}
        onAction={(item) => onAbrir(item.value.split(':')[1])}
        className="w-full! md:w-[21rem]! lg:w-[23rem]!"
      />
      <kbd aria-hidden className="pointer-events-none hidden h-6 items-center rounded-md bg-muted px-1.5 font-mono text-[11px] font-medium text-muted-foreground lg:inline-flex">
        {mac ? '⌘K' : 'Ctrl K'}
      </kbd>
    </div>
  )
}

// ── Indicadores ──

export function Indicadores({ cifras: c, mes, ganadoRef }: { cifras: Cifras; mes: string; ganadoRef: Ref<HTMLDivElement> }) {
  const avance = c.ganadoMes / c.meta
  const cumplida = avance >= 1
  return (
    <section aria-label="Indicadores" className="grid grid-cols-3 gap-px bg-border">
      <Kpi icono={ChartLineData01Icon} titulo="Pipeline abierto" valor={<Monto value={c.pipeline} />}>
        <span className="tabular-nums">
          {c.abiertos} {c.abiertos === 1 ? 'trato' : 'tratos'}
          <span className="hidden lg:inline"> · ponderado {compacto.format(c.ponderado)}</span>
          <span className="hidden sm:inline"> · sin IVA</span>
        </span>
      </Kpi>
      <Kpi
        refKpi={ganadoRef}
        icono={Coins01Icon}
        titulo={
          <>
            Ganado<span className="hidden sm:inline">&nbsp;en {mes}</span>
            <span className="sm:hidden">&nbsp;del mes</span>
            {cumplida && (
              // (max-sm:hidden y no «hidden sm:inline-flex»: el chip ya trae inline-flex y ganaba en el teléfono, cortado.)
              <Chip tono="oro" className="ml-1.5 max-sm:hidden">
                Meta cumplida
              </Chip>
            )}
          </>
        }
        valor={<Monto value={c.ganadoMes} />}
      >
        <span className="flex items-center gap-2.5">
          <span aria-hidden className="relative h-1.5 w-full max-w-40 overflow-hidden rounded-full bg-muted">
            <span className="absolute inset-y-0 left-0 rounded-full bg-[#c99a2e] transition-[width] duration-700 ease-out motion-reduce:transition-none dark:bg-[#e0b54a]" style={{ width: `${Math.min(100, avance * 100)}%` }} />
          </span>
          <span className="shrink-0 tabular-nums">
            {porciento.format(avance)}
            <span className="hidden sm:inline"> de {compacto.format(c.meta)}</span>
          </span>
        </span>
      </Kpi>
      <Kpi icono={PercentCircleIcon} titulo="Tasa de cierre" valor={<Porcentaje value={c.tasa} />}>
        <span className="tabular-nums">
          <span className="sm:hidden">
            {c.ganadosTrim} de {c.ganadosTrim + c.perdidosTrim}
          </span>
          <span className="hidden sm:inline">
            {c.ganadosTrim} ganados · {c.perdidosTrim} perdidos<span className="hidden lg:inline"> en el trimestre</span>
          </span>
        </span>
      </Kpi>
    </section>
  )
}

function Kpi({ icono, titulo, valor, children, refKpi }: { icono: Parameters<typeof Ico>[0]['icon']; titulo: ReactNode; valor: ReactNode; children: ReactNode; refKpi?: Ref<HTMLDivElement> }) {
  return (
    <div ref={refKpi} className="flex min-w-0 flex-col gap-1 bg-surface px-3 py-3 sm:gap-1.5 sm:px-5 sm:py-4">
      <p className="flex min-w-0 items-center gap-1.5 text-micro font-medium text-muted-foreground sm:text-caption">
        <Ico icon={icono} size={15} className="hidden sm:block" />
        <span className="flex min-w-0 items-center truncate">{titulo}</span>
      </p>
      <p className="text-[15px] leading-tight font-semibold tracking-tight text-foreground sm:text-[24px] lg:text-[28px]">{valor}</p>
      <div className="min-w-0 truncate text-micro text-muted-foreground sm:text-caption">{children}</div>
    </div>
  )
}

// ── Pestañas y filtro por responsable ──

export function Pestanas({
  pestana,
  onPestana,
  responsable,
  onResponsable,
  contactos,
}: {
  pestana: Pestana
  onPestana: (p: Pestana) => void
  responsable: VendedorId | null
  onResponsable: (v: VendedorId | null) => void
  contactos: number
}) {
  const ancha = useMedia('(min-width: 640px)')
  return (
    <div className="relative flex items-center gap-3 bg-surface px-4 py-2.5 sm:px-5">
      <GlassTabs<Pestana>
        aria-label="Secciones del CRM"
        size={ancha ? 'md' : 'sm'}
        value={pestana}
        onValueChange={onPestana}
        options={[
          { value: 'pipeline', label: 'Pipeline', icon: <Ico icon={DashboardSquare01Icon} /> },
          { value: 'contactos', label: 'Contactos', icon: <Ico icon={ContactBookIcon} />, 'aria-label': `Contactos (${contactos})` },
          { value: 'actividad', label: 'Actividad', icon: <Ico icon={Activity01Icon} /> },
        ]}
      />
      <div role="group" aria-label="Filtrar por responsable" className="ml-auto hidden items-center gap-1 md:flex">
        <span className="mr-1.5 text-caption text-muted-foreground">Responsable</span>
        <button
          type="button"
          aria-pressed={responsable === null}
          onClick={() => onResponsable(null)}
          className={cx(
            'press h-8 cursor-pointer rounded-full px-3 text-caption font-semibold outline-none focus-visible:outline-2 focus-visible:outline-ring',
            responsable === null ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          Todos
        </button>
        {(Object.keys(VENDEDORES) as VendedorId[]).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={responsable === v}
            aria-label={`Sólo los tratos de ${VENDEDORES[v].nombre}`}
            title={VENDEDORES[v].nombre}
            onClick={() => onResponsable(responsable === v ? null : v)}
            className={cx(
              'press grid size-8 cursor-pointer place-items-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-ring',
              responsable === v ? 'bg-foreground/12 ring-2 ring-foreground/70' : 'opacity-75 hover:opacity-100',
            )}
          >
            <Avatar vendedor={v} size={24} />
          </button>
        ))}
      </div>
    </div>
  )
}
