// POS líquido · los controles de la demo (simular un rechazo, simular un pedido en línea) y una
// guía discreta de qué probar. Viven al pie del catálogo, fuera del camino de la caja.

import { ArrowDown01Icon, ArrowUp01Icon, BookOpen01Icon, Motorbike01Icon } from '@hugeicons/core-free-icons'
import { useId, useState } from 'react'

import Switch from '@/components/liquid-glass/controls/Switch'
import { getGlassEngine } from '@/components/liquid-glass/engine'
import { cx } from '@/site/ui'
import { Ico, Raya } from './ui'

const PASOS: readonly [string, string][] = [
  ['Toca un producto.', 'Vuela al ticket y el contador fluye.'],
  ['Escanear', 'agrega algo de la tienda: el lector cruza la pantalla.'],
  ['Descuento', 'sube desde su botón; elige el porcentaje.'],
  ['Efectivo:', 'captura lo recibido y la caja calcula el cambio.'],
  ['Desliza para cobrar.', 'La página espera al banco y gira en verde hacia el recibo.'],
  ['Simular rechazo', 'y cobra con tarjeta: la caja te dice que no.'],
  ['Mantén «Cancelar venta»', 'para vaciar el ticket.'],
  ['Bloquear caja:', 'el PIN es 1234. Uno equivocado tiembla.'],
  ['Simular pedido en línea:', 'el aviso llega a la esquina y la página se inclina hacia él.'],
]

export function Demo({ rechazo, onRechazo, onPedido, className }: { rechazo: boolean; onRechazo: (v: boolean) => void; onPedido: () => void; className?: string }) {
  const [guia, setGuia] = useState(false)
  const id = useId()
  // El interruptor de vidrio se dibuja con WebGL2; sin él no se vería nada, y va uno plano.
  const [conVidrio] = useState(() => getGlassEngine() !== null)
  return (
    <div className={cx('relative bg-surface', className)}>
      <Raya lado="arriba" />
      {guia && (
        <ol id={id} className="pos-fade-in grid gap-x-8 gap-y-2 px-4 pt-4 pb-1 text-caption text-muted-foreground @xl:grid-cols-2 @lg:px-5">
          {PASOS.map(([lead, resto], i) => (
            <li key={i} className="flex gap-2.5">
              <span className="w-4 shrink-0 text-right font-mono text-faint tabular-nums">{i + 1}</span>
              <span>
                <strong className="font-semibold text-foreground">{lead}</strong> {resto}
              </span>
            </li>
          ))}
        </ol>
      )}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 @lg:gap-4 @lg:px-5">
        <button
          type="button"
          aria-expanded={guia}
          aria-controls={id}
          aria-label="Guía de la demo"
          onClick={() => setGuia((g) => !g)}
          className="press -ml-2 inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full px-2.5 text-ui font-semibold text-muted-foreground outline-hidden hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring"
        >
          <Ico icon={BookOpen01Icon} size={16} />
          <span className="hidden @sm:inline">
            Guía<span className="hidden @xl:inline"> de la demo</span>
          </span>
          <Ico icon={guia ? ArrowUp01Icon : ArrowDown01Icon} size={14} />
        </button>
        <div className="flex min-w-0 items-center gap-3 @lg:gap-4 [&_label]:whitespace-nowrap">
          {conVidrio ? (
            <Switch size="sm" checked={rechazo} onChange={onRechazo} label="Simular rechazo" color="#e0364b" />
          ) : (
            <Interruptor checked={rechazo} onChange={onRechazo} label="Simular rechazo" />
          )}
          <button
            type="button"
            aria-label="Simular pedido en línea"
            onClick={onPedido}
            className="press inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-border-strong bg-surface px-3 text-ui font-semibold @lg:px-3.5 whitespace-nowrap text-foreground outline-hidden hover:bg-muted focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Ico icon={Motorbike01Icon} size={16} />
            <span className="hidden @xl:inline">Simular pedido en línea</span>
            <span className="@xl:hidden">Pedido</span>
          </button>
        </div>
      </div>
    </div>
  )
}

/** Un interruptor plano para cuando no hay WebGL2 (el de vidrio no tendría con qué dibujarse). */
function Interruptor({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group inline-flex cursor-pointer items-center gap-3 rounded-full text-[13px] font-medium whitespace-nowrap text-foreground outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span aria-hidden className={cx('relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-[#e0364b]' : 'bg-foreground/15')}>
        <span className={cx('absolute top-[2px] left-[2px] size-[18px] rounded-full bg-white motion-safe:transition-transform motion-safe:duration-200', checked && 'translate-x-4')} />
      </span>
      {label}
    </button>
  )
}
