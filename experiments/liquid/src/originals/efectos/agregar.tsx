import { HugeiconsIcon } from '@hugeicons/react'
import { Add01Icon, Coffee01Icon, ShoppingCart01Icon } from '@hugeicons/core-free-icons'
import { useRef, useState, type CSSProperties } from 'react'

import { GlassButton } from '@/components/liquid-glass'
import { fly, warmFly } from '@/originals/fx'
import { PRODUCTOS, mxn } from '@/originals/mx'

import { EffectSection, LiveTag, Panel, useMoment } from './kit'
import { effect } from './meta'

// 05 · Agregar: la gota que viaja. Una gota de vidrio real sale del producto, viaja en arco y se funde
// con el botón de vidrio del carrito (cohesión), que se enciende y late. El total cambia al aterrizar.

const CODE = `import { fly, warmFly } from '@/originals/fx'

// warmFly en hover: la primera gota ya no se atora.
<button
  onPointerEnter={(e) => warmFly(e.currentTarget)}
  onClick={(e) =>
    fly(e.currentTarget, carrito, {
      onLand: () => agregar(producto), // el total sube al aterrizar
    })
  }
>
  {producto.nombre}
</button>

// CRM: la fila viaja a la columna de Ganado.
fly(fila, columnaGanado, {
  tone: 'exito',
  onLand: () => mover(trato, 'ganado'),
})`

const MENU = [PRODUCTOS[0], PRODUCTOS[2], PRODUCTOS[3], PRODUCTOS[5]]

/** El color plano de la «foto» de cada producto (claro y oscuro). */
const FOTO: Record<string, CSSProperties> = {
  olla: { background: 'light-dark(#f3e3d3, #3a2618)', color: 'light-dark(#7a4a22, #f0c9a0)' },
  capuchino: { background: 'light-dark(#efe6dc, #33291f)', color: 'light-dark(#6b4f33, #e8d2b8)' },
  concha: { background: 'light-dark(#fbe7c6, #3b2c12)', color: 'light-dark(#8a5a00, #f5d27a)' },
  horchata: { background: 'light-dark(#eef1f4, #1e2530)', color: 'light-dark(#55657a, #c9d4e2)' },
}

export function Agregar() {
  const meta = effect('agregar')
  const { busy, run } = useMoment({ min: 700 })
  const [carrito, setCarrito] = useState<string[]>([])
  const carro = useRef<HTMLSpanElement>(null)
  const tiles = useRef<(HTMLButtonElement | null)[]>([])

  const total = carrito.reduce((s, id) => s + (PRODUCTOS.find((p) => p.id === id)?.precio ?? 0), 0)

  /** El vidrio del botón del carrito: la gota se funde con él al tocarlo. */
  const destino = () => carro.current?.querySelector('[data-glass-host]') ?? carro.current

  const agregar = (i: number) =>
    run(() => {
      const desde = tiles.current[i]
      const hacia = destino()
      const id = MENU[i].id
      const sumar = () => setCarrito((c) => [...c, id])
      if (!desde || !hacia) return sumar()
      return fly(desde, hacia, { onLand: sumar })
    })

  return (
    <EffectSection
      meta={meta}
      code={CODE}
      file="caja/menu.tsx"
      busy={busy}
      onWarm={() => tiles.current[0] && warmFly(tiles.current[0])}
      onReplay={() => agregar(carrito.length % MENU.length)}
      toolbar={<LiveTag>Menú · Mesa 7</LiveTag>}
      hint={<>Toca un producto. La primera vez que pasas el puntero, la gota se prepara (warmFly) para que el primer vuelo no se atore.</>}
    >
      <Panel className="max-w-[420px]">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-body-sm font-semibold">Café Tlacuache</span>
            <span className="truncate text-caption text-muted-foreground">Bebidas y pan dulce</span>
          </span>
          {carrito.length > 0 && (
            <button type="button" onClick={() => setCarrito([])} className="shrink-0 rounded-md text-caption font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              Vaciar
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2.5 p-4">
          {MENU.map((p, i) => (
            <button
              key={p.id}
              ref={(el) => void (tiles.current[i] = el)}
              type="button"
              aria-label={`Agregar ${p.nombre}, ${mxn(p.precio)}`}
              aria-disabled={busy || undefined}
              onClick={() => !busy && agregar(i)}
              onPointerEnter={(e) => warmFly(e.currentTarget)}
              onFocus={(e) => warmFly(e.currentTarget)}
              className="press group flex flex-col gap-2.5 rounded-xl border border-border bg-surface p-2.5 text-left hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span aria-hidden className="relative grid h-16 place-items-center rounded-lg" style={FOTO[p.id]}>
                <HugeiconsIcon icon={Coffee01Icon} className="size-6" />
                <span className="absolute right-1.5 bottom-1.5 grid size-6 place-items-center rounded-full bg-surface text-foreground group-hover:bg-brand group-hover:text-white">
                  <HugeiconsIcon icon={Add01Icon} className="size-3.5" strokeWidth={2.2} />
                </span>
              </span>
              <span className="flex flex-1 flex-col px-0.5">
                <span className="text-ui leading-snug font-semibold text-pretty text-foreground">{p.nombre}</span>
                <span className="text-caption text-pretty text-muted-foreground">{p.nota}</span>
                <span className="mt-auto pt-1 text-caption font-medium text-foreground tabular-nums">{mxn(p.precio)}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3.5">
          <span className="flex flex-col" aria-live="polite">
            <span className="text-caption text-muted-foreground">{carrito.length === 1 ? '1 artículo' : `${carrito.length} artículos`}</span>
            <span className="text-body font-semibold tabular-nums">{mxn(total)}</span>
          </span>
          <span ref={carro}>
            <GlassButton size="md" icon={<HugeiconsIcon icon={ShoppingCart01Icon} />} iconPosition="start" aria-label={`Carrito: ${carrito.length} artículos`}>
              Carrito · {carrito.length}
            </GlassButton>
          </span>
        </div>
      </Panel>
    </EffectSection>
  )
}
