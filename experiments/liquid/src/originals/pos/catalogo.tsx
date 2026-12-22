// POS líquido · el catálogo: las categorías en GlassTabs y los productos en tarjetas planas de
// color. Tocar una tarjeta la manda al ticket (la página decide cómo vuela).

import { useRef, type ReactNode } from 'react'

import { GlassTabs } from '@/components/liquid-glass'
import { cx } from '@/site/ui'
import { warmFly } from '../fx'
import { mxn } from '../mx'
import { CATEGORIAS, PRODUCTOS, TINTAS, type Categoria, type Producto } from './catalog'
import { Ico, useEntrada } from './ui'

export function Catalogo({
  categoria,
  onCategoria,
  cantidades,
  onAgregar,
  onPreparar,
  bloqueado = false,
}: {
  categoria: Categoria
  onCategoria: (c: Categoria) => void
  /** Cuántas piezas de cada producto hay en el ticket (la tarjeta lo muestra). */
  cantidades: Record<string, number>
  /** `desde`: el cuadro del ícono, de donde sale la gota. */
  onAgregar: (producto: Producto, desde: Element) => void
  /** El puntero (o el foco) llega a una tarjeta: la página prepara lo que hace al aterrizar la gota. */
  onPreparar?: () => void
  /** Mientras el banco responde, el ticket no cambia: el catálogo no recibe toques. */
  bloqueado?: boolean
}) {
  const visibles = PRODUCTOS.filter((p) => p.categoria === categoria)
  return (
    <section aria-label="Catálogo" inert={bloqueado} className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3 @lg:px-5 lg:pt-5">
        {/* En una columna angosta (la caja a 1024 px, un celular de 360 px) las cinco categorías no caben con
            su relleno normal: se juntan un poco en lugar de salirse de la columna. */}
        <GlassTabs
          aria-label="Categorías"
          options={CATEGORIAS}
          value={categoria}
          onValueChange={onCategoria}
          className="@max-[23.25rem]:[&_[role=radio]]:px-2.5"
        />
        <p className="hidden text-caption whitespace-nowrap text-muted-foreground tabular-nums @xl:block">
          {visibles.length} productos · IVA incluido
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 @lg:px-5 lg:pb-5">
        <Rejilla key={categoria}>
          {visibles.map((p) => (
            <li key={p.id}>
              <Tarjeta producto={p} cantidad={cantidades[p.id] ?? 0} onAgregar={onAgregar} onPreparar={onPreparar} />
            </li>
          ))}
        </Rejilla>
      </div>
    </section>
  )
}

/** Los productos de una categoría: al cambiar de categoría entran con un fundido (no cuando llegan con un giro). */
function Rejilla({ children }: { children: ReactNode }) {
  const entra = useEntrada()
  return <ul className={cx('grid grid-cols-2 gap-2.5 @lg:grid-cols-3 @lg:gap-3 @4xl:grid-cols-4', entra && 'pos-fade-in')}>{children}</ul>
}

function Tarjeta({
  producto,
  cantidad,
  onAgregar,
  onPreparar,
}: {
  producto: Producto
  cantidad: number
  onAgregar: (p: Producto, desde: Element) => void
  onPreparar?: () => void
}) {
  const icono = useRef<HTMLSpanElement>(null)
  const t = TINTAS[producto.categoria]
  // La primera gota de la página (y su aterrizaje) se prepara mientras el puntero llega (o el foco).
  const preparar = () => {
    if (icono.current) warmFly(icono.current)
    onPreparar?.()
  }
  return (
    <button
      type="button"
      data-pos-producto={producto.id}
      onClick={(e) => onAgregar(producto, icono.current ?? e.currentTarget)}
      onPointerEnter={preparar}
      onFocus={preparar}
      aria-label={`Agregar ${producto.nombre}, ${mxn(producto.precio)}${cantidad ? `. Llevas ${cantidad}` : ''}`}
      className={cx(
        'press relative flex h-full min-h-[132px] w-full cursor-pointer flex-col items-start rounded-2xl border border-black/[0.04] p-3 text-left outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring @lg:min-h-[148px] @lg:p-3.5 dark:border-white/[0.05]',
        t.tarjeta,
      )}
    >
      <span ref={icono} className={cx('grid size-10 place-items-center rounded-xl @lg:size-11', t.cuadro, t.icono)}>
        <Ico icon={producto.icono} size={22} />
      </span>
      <span className="mt-3 flex min-w-0 flex-col gap-0.5 pr-1">
        <span className="text-body-sm leading-snug font-semibold text-balance text-foreground">{producto.nombre}</span>
        <span className="truncate text-caption text-muted-foreground">{producto.nota}</span>
      </span>
      <span className="mt-auto pt-2 text-body-sm font-semibold text-foreground tabular-nums">{mxn(producto.precio)}</span>
      {cantidad > 0 && (
        <span aria-hidden className="absolute top-2.5 right-2.5 grid h-6 min-w-6 place-items-center rounded-full bg-foreground px-1.5 text-caption font-semibold text-background tabular-nums">
          {cantidad}
        </span>
      )}
    </button>
  )
}
