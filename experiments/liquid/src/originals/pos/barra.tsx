// POS líquido · la barra de la caja (marca, sucursal, quién atiende, la hora, Escanear y Bloquear)
// y, en el celular, la barra del ticket al pie (contador, total y «Ver ticket»).

import { ArrowUp01Icon, BarcodeScanIcon, Motorbike01Icon, SquareLock02Icon } from '@hugeicons/core-free-icons'
import type { Ref } from 'react'

import { cx } from '@/site/ui'
import { warmTurn } from '../fx'
import { MARCA } from './catalog'
import { Contador } from './ticket'
import { Avatar, Ico, MarcaVolcan, Pesos, Raya, useEntrada, useHora } from './ui'

export function Barra({
  leyendo,
  pedidos,
  onEscanear,
  onBloquear,
  escanear = true,
  bloquearRef,
  ocupada = false,
}: {
  leyendo: boolean
  pedidos: number
  onEscanear: () => void
  onBloquear: (boton: Element) => void
  escanear?: boolean
  /** «Bloquear caja»: al abrir la caja, el foco regresa aquí. */
  bloquearRef?: Ref<HTMLButtonElement>
  /** Mientras el banco responde no se escanea ni se bloquea la caja. */
  ocupada?: boolean
}) {
  const ahora = useHora()
  return (
    <header className="relative flex h-14 shrink-0 items-center justify-between gap-3 bg-surface px-4 sm:h-16 sm:px-5">
      <Raya lado="abajo" />
      <div className="flex min-w-0 items-center gap-3">
        <MarcaVolcan size={34} />
        <div className="min-w-0 leading-tight">
          <p className="truncate text-body-sm font-semibold text-foreground">{MARCA.nombre}</p>
          <p className="truncate text-caption text-muted-foreground">
            {MARCA.sucursal} · {MARCA.caja}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
        {pedidos > 0 && <PorPreparar pedidos={pedidos} />}
        <span className="hidden items-center gap-2 pr-1 text-ui text-muted-foreground xl:flex">
          <Avatar nombre={MARCA.cajero} className="size-7 text-[11px]" />
          <span className="font-medium text-foreground">{MARCA.cajero}</span>
        </span>
        <span className="hidden pr-1 text-ui font-medium text-muted-foreground tabular-nums sm:block" aria-label={`Son las ${ahora}`}>
          {ahora}
        </span>
        {escanear && (
          <button
            type="button"
            inert={ocupada}
            onClick={onEscanear}
            // El lector cruza la pantalla desde la izquierda: la foto y los programas se preparan al acercarse.
            onPointerEnter={(e) => warmTurn(e.currentTarget, 'left')}
            onFocus={(e) => warmTurn(e.currentTarget, 'left')}
            disabled={leyendo}
            aria-label="Escanear código de barras"
            className="press inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-foreground px-3.5 text-ui font-semibold text-background outline-hidden hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-progress disabled:opacity-70"
          >
            <Ico icon={BarcodeScanIcon} size={18} />
            <span className="hidden sm:inline">{leyendo ? 'Leyendo…' : 'Escanear'}</span>
          </button>
        )}
        <button
          ref={bloquearRef}
          type="button"
          inert={ocupada}
          onClick={(e) => onBloquear(e.currentTarget)}
          onPointerEnter={(e) => warmTurn(e.currentTarget)}
          onFocus={(e) => warmTurn(e.currentTarget)}
          aria-label="Bloquear caja"
          className="press inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-border-strong bg-surface px-3 text-ui font-semibold text-foreground outline-hidden hover:bg-muted focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Ico icon={SquareLock02Icon} size={18} />
          <span className="hidden lg:inline">Bloquear caja</span>
        </button>
      </div>
    </header>
  )
}

/** Los pedidos en línea aceptados que faltan por preparar. */
function PorPreparar({ pedidos }: { pedidos: number }) {
  const entra = useEntrada()
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-2.5 py-1.5 text-caption font-semibold text-brand tabular-nums md:px-3', entra && 'pos-fade-in')}>
      <Ico icon={Motorbike01Icon} size={14} />
      {/* En el celular cabe el número; el texto completo sigue ahí para el lector de pantalla. */}
      <span aria-hidden className="md:hidden">
        {pedidos}
      </span>
      <span className="sr-only md:not-sr-only">{pedidos === 1 ? '1 pedido en línea por preparar' : `${pedidos} pedidos en línea por preparar`}</span>
    </span>
  )
}

/** En el celular: el ticket cabe en una barra al pie hasta que lo abres. */
export function BarraTicket({
  articulos,
  total,
  badgeRef,
  barraRef,
  abierta,
  onAbrir,
  botonRef,
}: {
  articulos: number
  total: number
  badgeRef: Ref<HTMLSpanElement>
  barraRef: Ref<HTMLDivElement>
  abierta: boolean
  onAbrir: () => void
  botonRef: Ref<HTMLButtonElement>
}) {
  return (
    <div ref={barraRef} className="relative flex shrink-0 items-center gap-3 bg-surface px-4 py-3 lg:hidden">
      <Raya lado="arriba" />
      <span ref={badgeRef} className="relative inline-flex shrink-0" aria-live="polite">
        <Contador articulos={articulos} className="w-[96px]" />
      </span>
      <div className="min-w-0 flex-1 text-right leading-tight">
        <p className="text-caption text-muted-foreground">Total</p>
        <Pesos value={total} className="text-lead font-semibold text-foreground" />
      </div>
      <button
        ref={botonRef}
        type="button"
        onClick={onAbrir}
        aria-expanded={abierta}
        aria-controls="pos-hoja"
        className={cx(
          'press inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-foreground px-4 text-ui font-semibold text-background outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring',
        )}
      >
        Ver ticket
        <Ico icon={ArrowUp01Icon} size={16} />
      </button>
    </div>
  )
}
