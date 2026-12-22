// POS líquido · el ticket: el contador (GlassBadge, su texto fluye), las líneas con cantidad,
// el subtotal, el IVA y el total que rueda (NumberFlow), el descuento y «Cancelar venta»
// (mantener presionado: fx.hold).

import { Add01Icon, Delete02Icon, MinusSignIcon, ShoppingBasket01Icon, BarCode01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'

import { GlassBadge } from '@/components/liquid-glass'
import { cx } from '@/site/ui'
import { useHold } from '../fx'
import { mxn } from '../mx'
import { TINTAS } from './catalog'
import { Descuento } from './descuento'
import { folioTexto, type Caja, type Linea } from './state'
import { Ico, Pesos, Raya, useEntrada } from './ui'

export const articulosTexto = (n: number) => (n === 0 ? 'Vacío' : n === 1 ? '1 artículo' : `${n} artículos`)

/**
 * El contador del ticket (y de la barra del celular). Con productos es el GlassBadge, con su texto que
 * fluye; vacío es una pastilla quieta y callada: un «Vacío ▪ Vacío» corriendo en el color de la marca
 * llamaba la atención justo sobre lo que no hay. Al aterrizar el primer producto, el contador se enciende.
 */
export function Contador({ articulos, className = '' }: { articulos: number; className?: string }) {
  if (articulos === 0)
    return (
      <span className={cx('inline-flex h-[22px] items-center justify-center rounded-full bg-muted text-xs leading-none font-semibold text-muted-foreground', className)}>
        {articulosTexto(0)}
      </span>
    )
  return <GlassBadge className={cx('bg-brand', className)}>{articulosTexto(articulos)}</GlassBadge>
}

export function Ticket({
  caja,
  panelRef,
  badgeRef,
  aviso,
  onCancelar,
  bloqueado = false,
  className,
}: {
  caja: Caja
  /** El panel entero: se queda vivo mientras la página late al llegar un producto. */
  panelRef: Ref<HTMLDivElement>
  /** Donde aterrizan los productos: el contador. */
  badgeRef: Ref<HTMLSpanElement>
  /** Un aviso para el ticket vacío («Ticket 0482 cancelado a las 14:32»). */
  aviso: string | null
  onCancelar: () => void
  /** Mientras el banco responde, el ticket no se edita (cantidades, descuento, cancelar). */
  bloqueado?: boolean
  className?: string
}) {
  const { lineas, cuentas: c, porcentaje } = caja
  // Al cancelar, «Cancelar venta» se apaga y el foco se quedaría en nada: pasa al aviso de la venta
  // cancelada (quien usa teclado o lector de pantalla oye qué pasó y sigue desde ahí).
  const vacioTitulo = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (!aviso) return
    const activo = document.activeElement
    if (!activo || activo === document.body || (activo instanceof HTMLButtonElement && activo.disabled)) vacioTitulo.current?.focus({ preventScroll: true })
  }, [aviso])
  return (
    <section ref={panelRef} aria-label="Ticket" inert={bloqueado} className={cx('flex min-h-0 flex-col bg-surface', className)}>
      <header className="relative flex items-center justify-between gap-3 px-5 py-4">
        <Raya lado="abajo" />
        <div className="min-w-0">
          <h2 className="text-body font-semibold text-foreground">Ticket {folioTexto(caja.folio)}</h2>
          <p className="text-caption text-muted-foreground">Para aquí · Mostrador</p>
        </div>
        <span ref={badgeRef} className="relative inline-flex shrink-0" aria-live="polite">
          <Contador articulos={c.articulos} className="w-[104px]" />
        </span>
      </header>

      <div className="min-h-[148px] flex-1 overflow-y-auto overscroll-contain px-5">
        {lineas.length === 0 ? (
          <Vacio aviso={aviso} tituloRef={vacioTitulo} />
        ) : (
          <ul aria-label="Productos del ticket">
            {lineas.map((l, i) => (
              <Renglon
                key={l.producto.id}
                linea={l}
                raya={i > 0}
                onMas={() => caja.cambiar(l.producto.id, 1)}
                onMenos={() => caja.cambiar(l.producto.id, -1)}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="relative px-5 pt-3.5 pb-4">
        <Raya lado="arriba" />
        <dl className="flex flex-col gap-1.5 text-body-sm">
          <Fila etiqueta="Subtotal">
            <Pesos value={c.subtotal} />
          </Fila>
          {porcentaje > 0 && (
            <Fila etiqueta={`Descuento ${porcentaje} %`} className="text-ok">
              <Pesos value={c.descuento} signo="−" />
            </Fila>
          )}
          <Fila etiqueta="IVA 16 %">
            <Pesos value={c.iva} />
          </Fila>
        </dl>
        <Raya className="mt-3 bg-border-strong" />
        <dl className="mt-2.5 flex items-baseline justify-between gap-3">
          <dt className="text-body font-semibold text-foreground">Total</dt>
          <dd className="text-[28px] leading-none font-semibold tracking-tight text-foreground">
            <Pesos value={c.total} />
          </dd>
        </dl>
        {/* Los dos botones comparten el renglón cuando caben; si no (columna angosta, «Descuento 22 %»), cada uno toma el suyo. */}
        <div className="mt-4 flex flex-wrap gap-2">
          <Descuento lineas={lineas} porcentaje={porcentaje} onAplicar={caja.setPorcentaje} />
          <Cancelar disabled={lineas.length === 0} onDone={onCancelar} />
        </div>
      </div>
    </section>
  )
}

function Fila({ etiqueta, children, className }: { etiqueta: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-baseline justify-between gap-3 text-muted-foreground', className)}>
      <dt>{etiqueta}</dt>
      <dd className="font-medium text-foreground [.text-ok_&]:text-ok">{children}</dd>
    </div>
  )
}

function Vacio({ aviso, tituloRef }: { aviso: string | null; tituloRef: Ref<HTMLParagraphElement> }) {
  // Su entrada también avisa a la página inclinada: al cancelar (mantener presionado), la foto que se
  // recoge alrededor del botón se vuelve a tomar mientras esto entra, y «Venta cancelada» se ve bajo la
  // onda del golpe y no hasta que la onda termina. (Llega a opacidad completa a la mitad: la última foto
  // que se toma mientras corre ya la trae entera.)
  const entra = useEntrada()
  return (
    <div className={cx('flex h-full min-h-[148px] flex-col items-center justify-center gap-2 py-6 text-center', entra && 'pos-vacio-in')}>
      <span className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
        <Ico icon={ShoppingBasket01Icon} size={20} />
      </span>
      <p ref={tituloRef} tabIndex={-1} aria-describedby="pos-vacio-detalle" className="mt-1 text-body-sm font-semibold text-foreground outline-none">
        {aviso ? 'Venta cancelada' : 'El ticket está vacío'}
      </p>
      <p id="pos-vacio-detalle" className="max-w-[26ch] text-caption text-balance text-muted-foreground">
        {aviso ?? 'Toca un producto o usa Escanear para empezar.'}
      </p>
    </div>
  )
}

function Renglon({ linea, raya, onMas, onMenos }: { linea: Linea; raya: boolean; onMas: () => void; onMenos: () => void }) {
  const { producto: p, cantidad } = linea
  const t = TINTAS[p.categoria]
  const entra = useEntrada()
  return (
    <li className={cx('relative flex items-start gap-3 py-3', entra && 'pos-row-in')}>
      {raya && <Raya lado="arriba" />}
      <span className={cx('mt-0.5 grid size-9 shrink-0 place-items-center rounded-[10px]', t.cuadro, t.icono)}>
        <Ico icon={p.icono} size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-body-sm font-semibold text-foreground">{p.nombre}</p>
          <Pesos value={p.precio * cantidad} className="text-body-sm font-semibold text-foreground" />
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1.5 text-caption text-muted-foreground">
            <span className="tabular-nums">{mxn(p.precio)} c/u</span>
            {linea.escaneado && p.ean && (
              <span className="flex min-w-0 items-center gap-1 font-mono text-[11px]" title="Leído con el escáner">
                <Ico icon={BarCode01Icon} size={12} />
                <span className="truncate">{p.ean}</span>
              </span>
            )}
          </p>
          <div className="flex shrink-0 items-center gap-1" role="group" aria-label={`Cantidad de ${p.nombre}`}>
            <Paso etiqueta={cantidad === 1 ? `Quitar ${p.nombre} del ticket` : `Quitar uno de ${p.nombre}`} onClick={onMenos} peligro={cantidad === 1}>
              <Ico icon={cantidad === 1 ? Delete02Icon : MinusSignIcon} size={14} />
            </Paso>
            <span className="w-6 text-center text-body-sm font-semibold text-foreground tabular-nums" aria-label={`${cantidad} piezas`}>
              {cantidad}
            </span>
            <Paso etiqueta={`Agregar uno de ${p.nombre}`} onClick={onMas}>
              <Ico icon={Add01Icon} size={14} />
            </Paso>
          </div>
        </div>
      </div>
    </li>
  )
}

function Paso({ etiqueta, onClick, children, peligro }: { etiqueta: string; onClick: () => void; children: ReactNode; peligro?: boolean }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      onClick={onClick}
      className={cx(
        'press grid size-7 cursor-pointer place-items-center rounded-full border border-border-strong bg-surface text-foreground outline-hidden hover:bg-muted focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-1 focus-visible:outline-ring',
        peligro && 'hover:border-danger/40 hover:text-danger',
      )}
    >
      {children}
    </button>
  )
}

/**
 * «Cancelar venta»: se mantiene presionado (fx.hold). Mientras se sostiene, la página se recoge
 * hacia el dedo y el anillo se llena; el anillo va dentro del botón, que es lo que se queda vivo.
 */
function Cancelar({ disabled, onDone }: { disabled: boolean; onDone: () => void }) {
  const [avance, setAvance] = useState(0)
  // Un toque corto no cancela: el botón explica que hay que sostenerlo.
  const [pista, setPista] = useState(false)
  const pistaHasta = useRef(0)
  const ref = useHold<HTMLButtonElement>({
    duration: 1200,
    onProgress: setAvance,
    onCancel: (p) => {
      setAvance(0)
      if (p < 0.35) {
        setPista(true)
        window.clearTimeout(pistaHasta.current)
        pistaHasta.current = window.setTimeout(() => setPista(false), 1800)
      }
    },
    onDone: () => {
      setAvance(0)
      setPista(false)
      onDone()
    },
  })
  const R = 9
  const C = 2 * Math.PI * R
  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled}
      aria-label="Cancelar venta: mantén presionado"
      title="Mantén presionado para cancelar la venta"
      className="press relative inline-flex h-10 grow cursor-pointer items-center justify-center gap-2 rounded-full border border-border-strong bg-surface pr-4 pl-1.5 text-ui font-semibold whitespace-nowrap text-foreground outline-hidden select-none hover:border-danger/40 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-45"
    >
      <span className="relative grid size-7 place-items-center text-danger">
        <svg viewBox="0 0 24 24" className="absolute inset-0 size-7" aria-hidden>
          <circle cx="12" cy="12" r={R} fill="none" stroke="var(--border-strong)" strokeWidth="2" />
          <circle cx="12" cy="12" r={R} fill="none" stroke="var(--danger)" strokeWidth="2.2" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - avance)} transform="rotate(-90 12 12)" />
        </svg>
        <Ico icon={Delete02Icon} size={12} stroke={2} />
      </span>
      {/* Las dos leyendas ocupan la misma celda: el botón mide lo de la más larga y no cambia de ancho con la pista. */}
      <span aria-hidden className="grid justify-items-center">
        <span className={cx('col-start-1 row-start-1', pista && 'invisible')}>Cancelar venta</span>
        <span className={cx('col-start-1 row-start-1', !pista && 'invisible')}>Mantén presionado</span>
      </span>
      <span className="sr-only" aria-live="polite">
        {pista ? 'Mantén presionado para cancelar la venta' : ''}
      </span>
    </button>
  )
}
