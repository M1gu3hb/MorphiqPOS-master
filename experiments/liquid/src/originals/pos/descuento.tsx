// POS líquido · el descuento: un GlassDialog que sube desde su botón (crece desde donde está el
// botón, no desde el centro), con porcentajes frecuentes y un deslizador fino.

import { PercentIcon } from '@hugeicons/core-free-icons'
import NumberFlow from '@number-flow/react'
import { useRef, useState, type CSSProperties } from 'react'

import { followGlass } from '@/components/liquid-glass'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle, GlassDialogTrigger } from '@/components/liquid-glass/glass-dialog'
import { cx } from '@/site/ui'
import { cuentas, type Linea } from './state'
import { FOCO_VIDRIO, Ico, Pesos } from './ui'

const FRECUENTES = [5, 10, 15, 20, 25] as const
const MAXIMO = 50

export function Descuento({ lineas, porcentaje, onAplicar }: { lineas: readonly Linea[]; porcentaje: number; onAplicar: (p: number) => void }) {
  const [abierto, setAbierto] = useState(false)
  const [borrador, setBorrador] = useState(porcentaje)
  const [origen, setOrigen] = useState<string | undefined>(undefined)
  const caja = useRef<HTMLSpanElement>(null)
  const vacio = lineas.length === 0
  const nuevo = cuentas(lineas, borrador)

  const abrir = (siguiente: boolean) => {
    if (siguiente) {
      setBorrador(porcentaje)
      // El panel crece desde el botón: su punto de origen es donde está el botón, medido desde el
      // centro de la pantalla (el panel se centra en ella). El vidrio lo sigue mientras crece.
      const boton = caja.current?.querySelector('button')?.getBoundingClientRect()
      if (boton) setOrigen(`calc(50% + ${Math.round(boton.left + boton.width / 2 - innerWidth / 2)}px) calc(50% + ${Math.round(boton.top + boton.height / 2 - innerHeight / 2)}px)`)
      requestAnimationFrame(() => followGlass(document.body))
    } else requestAnimationFrame(() => followGlass(document.body))
    setAbierto(siguiente)
  }

  return (
    <GlassDialog open={abierto} onOpenChange={abrir}>
      <span ref={caja} className="flex grow">
        <GlassDialogTrigger
          size="md"
          icon={<Ico icon={PercentIcon} size={16} />}
          iconPosition="start"
          disabled={vacio}
          className={`w-full ${FOCO_VIDRIO}`}
        >
          {porcentaje ? `Descuento ${porcentaje} %` : 'Descuento'}
        </GlassDialogTrigger>
      </span>
      <GlassDialogContent
        className="motion-safe:data-[starting-style]:scale-[0.55]!"
        style={{ transformOrigin: origen } as CSSProperties}
      >
        <GlassDialogTitle>Aplicar descuento</GlassDialogTitle>
        <GlassDialogDescription>Se aplica a todo el ticket y el IVA se recalcula sobre el nuevo total.</GlassDialogDescription>
        <div className="flex items-end justify-between gap-4 px-2 pt-1">
          {/* La cifra en la letra de la interfaz: en la de títulos, el «%» se leía «o/o». */}
          <p className="flex items-baseline gap-1 text-[44px] leading-none font-semibold tracking-[-0.03em] tabular-nums">
            <NumberFlow value={borrador} locales="es-MX" />
            <span className="text-[24px] font-medium opacity-55">%</span>
          </p>
          <div className="text-right text-[13px] leading-snug">
            <p className="opacity-60">Nuevo total</p>
            <Pesos value={nuevo.total} className="text-[17px] font-semibold" />
            <p className={cx('opacity-60 transition-opacity', borrador === 0 && 'opacity-0')}>
              Ahorra <Pesos value={nuevo.ahorro} />
            </p>
          </div>
        </div>
        <div role="group" aria-label="Porcentajes frecuentes" className="grid grid-cols-5 gap-1.5 px-1">
          {FRECUENTES.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={borrador === p}
              onClick={() => setBorrador(p)}
              className={cx(
                'press h-10 cursor-pointer rounded-full text-[14px] font-semibold tabular-nums outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[#3291FF]',
                borrador === p ? 'bg-[#0088ff] text-white' : 'bg-current/10 hover:bg-current/15',
              )}
            >
              {p} %
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1 px-2">
          <span className="sr-only">Porcentaje de descuento</span>
          <input
            type="range"
            min={0}
            max={MAXIMO}
            step={1}
            value={borrador}
            onChange={(e) => setBorrador(Number(e.target.value))}
            aria-valuetext={`${borrador} por ciento`}
            className="pos-range"
            style={{ '--pos-at': `${(borrador / MAXIMO) * 100}%`, '--pos-fill': '#0088ff', '--pos-track': 'color-mix(in srgb, currentColor 14%, transparent)' } as CSSProperties}
          />
          <span aria-hidden className="flex justify-between text-[12px] opacity-55 tabular-nums">
            <span>0 %</span>
            <span>{MAXIMO} %</span>
          </span>
        </label>
        <GlassDialogFooter>
          {/* (`outline-solid`: el contorno de foco del kit no se pintaba; ver FOCO_VIDRIO.) */}
          <GlassDialogClose onClick={() => onAplicar(0)} disabled={porcentaje === 0} className="focus-visible:outline-solid">
            Quitar
          </GlassDialogClose>
          <GlassDialogClose variant="solid" onClick={() => onAplicar(borrador)} className="focus-visible:outline-solid">
            {borrador ? `Aplicar ${borrador} %` : 'Sin descuento'}
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
