import { ArrowDown01Icon, CheckmarkCircle02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useRef, useState } from 'react'

import { getGlassEngine } from '@/components/liquid-glass/engine'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { cx } from '@/site/ui'

import { centavos } from '../mx'
import { PhoneFrame } from '../parts'
import { Ico, Pesos, RecipeSection, useRelojEscena } from './kit'
import { PATTERNS } from './meta'

// 11 · Ajustes que se guardan solos: Switch, RangeSlider y GlassSelect del kit. Cada cambio se guarda al
// momento y se ve en vivo en el ticket de ejemplo; la confirmación es un «Guardado · 13:24» discreto.
// Ningún efecto de pantalla: cambiar un ajuste es frecuente.
//
// Sin WebGL2 el vidrio del Switch y del RangeSlider es todo el control y no se dibuja (sólo quedan sus
// textos), y la lista del GlassSelect sale con poco contraste. Entonces la demo usa controles planos
// con el mismo tamaño y la misma API: un interruptor, un rango y un select nativos.

const CONSUMO = 420
const AZUL = '#3d7bff'
const FOCO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3291FF]'

const CORTES = [
  { value: '21:00', label: 'Diario a las 21:00' },
  { value: '22:00', label: 'Diario a las 22:00' },
  { value: '23:00', label: 'Diario a las 23:00' },
  { value: 'manual', label: 'Manual' },
]

const CODE = `import { Switch } from '@/components/liquid-glass/controls/Switch'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { getGlassEngine } from '@/components/liquid-glass/engine'

// Cada control guarda al momento; el slider, tras una pausa corta.
const guarda = (cambio: Partial<Ajustes>) => {
  setAjustes((a) => ({ ...a, ...cambio }))
  setEstado('Guardando…')
  api.guardarAjustes(cambio).then(() => setEstado(\`Guardado · \${hora()}\`))
}

<Switch label="Imprimir ticket al cobrar" description="Térmica de 80 mm"
  checked={ajustes.imprimir} onChange={(imprimir) => guarda({ imprimir })} labelSide="left" />

<RangeSlider label="Propina sugerida (%)" min={0} max={20} step={5} size="sm"
  value={ajustes.propina} onChange={(propina) => {
    setAjustes((a) => ({ ...a, propina }))    // el ticket cambia en vivo
    clearTimeout(pausa.current)
    pausa.current = window.setTimeout(() => guarda({ propina }), 500)
  }} />

<GlassSelect label="Corte de caja" className="w-full" options={CORTES}
  value={ajustes.corte} onValueChange={(corte) => corte && guarda({ corte })} />

{/* La confirmación es un texto, no un aviso ni un giro. */}
<p aria-live="polite">{estado}</p>

// Sin WebGL2 el vidrio del Switch y del RangeSlider es todo el control y no se dibuja:
// ten listos controles planos con la misma API (un button role="switch", un input range, un select).
const [vidrio] = useState(() => getGlassEngine() !== null)
{vidrio ? <Switch {...imprimir} /> : <SwitchPlano {...imprimir} />}`

export function Ajustes() {
  const [imprimir, setImprimir] = useState(true)
  const [whatsapp, setWhatsapp] = useState(false)
  const [propina, setPropina] = useState(10)
  const [corte, setCorte] = useState('22:00')
  const [estado, setEstado] = useState<{ texto: string; listo: boolean }>({ texto: 'Todo guardado', listo: true })
  const [reloj, sello] = useRelojEscena('21:47')
  // Si el kit puede dibujar su vidrio aquí (WebGL2); si no, controles planos.
  const [vidrio] = useState(() => getGlassEngine() !== null)
  const pausa = useRef(0)
  const guardando = useRef(0)
  useEffect(
    () => () => {
      window.clearTimeout(pausa.current)
      window.clearTimeout(guardando.current)
    },
    [],
  )

  /** Guarda (aquí, finge la petición) y lo dice con un texto discreto. */
  const guarda = () => {
    setEstado({ texto: 'Guardando…', listo: false })
    window.clearTimeout(guardando.current)
    guardando.current = window.setTimeout(() => setEstado({ texto: `Guardado · ${sello()}`, listo: true }), 450)
  }

  const cambiaImprimir = (v: boolean) => {
    setImprimir(v)
    guarda()
  }
  const cambiaWhatsapp = (v: boolean) => {
    setWhatsapp(v)
    guarda()
  }
  const cambiaPropina = (v: number) => {
    setPropina(v)
    window.clearTimeout(pausa.current)
    pausa.current = window.setTimeout(guarda, 500)
  }
  const cambiaCorte = (v: string | null) => {
    if (!v) return
    setCorte(v)
    guarda()
  }

  const monto = centavos((CONSUMO * propina) / 100)
  const envio = imprimir && whatsapp ? 'Se imprime y se envía por WhatsApp' : imprimir ? 'Se imprime al cobrar' : whatsapp ? 'Sólo por WhatsApp' : 'Sin ticket'
  const interruptores = [
    { label: 'Imprimir ticket al cobrar', description: 'Térmica de 80 mm', checked: imprimir, onChange: cambiaImprimir },
    { label: 'Enviar por WhatsApp', description: 'Si el cliente deja su número', checked: whatsapp, onChange: cambiaWhatsapp },
  ]
  const rango = { label: 'Propina sugerida (%)', min: 0, max: 20, step: 5, value: propina, onChange: cambiaPropina }

  return (
    <RecipeSection
      meta={PATTERNS.ajustes}
      code={CODE}
      file="ajustes-de-caja.tsx"
      hint="Cambia cualquier ajuste: el ticket de ejemplo responde al momento y el título dice cuándo se guardó. Nada más se mueve."
      stageClassName="sm:py-8"
    >
      <PhoneFrame label="Ajustes de la caja" time={reloj}>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
          <div className="flex items-end justify-between gap-2 px-4 pt-1 pb-3">
            <h3 className="text-[19px] leading-tight font-semibold tracking-[-0.01em] text-foreground">Ajustes</h3>
            <p aria-live="polite" className={cx('flex items-center gap-1 pb-0.5 text-micro font-medium', estado.listo ? 'text-muted-foreground' : 'text-faint')}>
              {estado.listo && <Ico icon={CheckmarkCircle02Icon} size={13} className="text-ok" />}
              {estado.texto}
            </p>
          </div>

          <div className="mx-3 flex flex-col gap-3 rounded-2xl border border-border bg-background px-3 py-3 [&>div]:flex [&>div]:w-full [&>div]:justify-between">
            {interruptores.map((s) =>
              vidrio ? <Switch key={s.label} {...s} labelSide="left" size="sm" color={AZUL} /> : <SwitchPlano key={s.label} {...s} />,
            )}
          </div>

          <div className="mx-3 mt-3 rounded-2xl border border-border bg-background px-3 pt-3 pb-2">
            {vidrio ? <RangeSlider {...rango} size="sm" color={AZUL} startIcon="none" endIcon="none" /> : <RangoPlano {...rango} />}
          </div>

          <div className="mx-3 mt-3">
            {vidrio ? (
              <GlassSelect
                label={<span className="text-caption font-medium text-foreground">Corte de caja</span>}
                className="w-full"
                options={CORTES}
                value={corte}
                onValueChange={cambiaCorte}
              />
            ) : (
              <SelectPlano label="Corte de caja" options={CORTES} value={corte} onChange={cambiaCorte} />
            )}
          </div>

          <div className="mx-3 mt-3 mb-2 flex flex-col gap-1 rounded-2xl border border-dashed border-border-strong px-3 py-2.5 font-mono text-micro text-muted-foreground">
            <span className="mb-0.5 font-sans font-semibold text-foreground">Así sale el ticket</span>
            <span className="flex justify-between">
              <span>Consumo</span>
              <Pesos value={CONSUMO} className="text-foreground" />
            </span>
            <span className="flex justify-between">
              <span>Propina sugerida ({propina} %)</span>
              <Pesos value={monto} className="text-foreground" />
            </span>
            <span className="flex justify-between border-t border-border pt-1 font-semibold text-foreground">
              <span>Total con propina</span>
              <Pesos value={CONSUMO + monto} />
            </span>
            <span className="mt-0.5 font-sans">
              {envio} · Corte {corte === 'manual' ? 'manual' : `a las ${corte}`}
            </span>
          </div>
        </div>
      </PhoneFrame>
    </RecipeSection>
  )
}

// ─── Controles planos (sin WebGL2) ──────────────────────────────────────────
// Mismo tamaño que los del kit en `size="sm"` y la misma API mínima. Planos a propósito: bordes en vez
// de sombras; el único movimiento es la perilla al cambiar, y se quita con movimiento reducido.

/** Interruptor plano: un `button role="switch"` de 50 × 22 px, como el `Switch` del kit en `sm`. */
function SwitchPlano({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId()
  return (
    <div className="flex w-full items-center justify-between gap-3">
      <label htmlFor={id} className="flex min-w-0 cursor-pointer flex-col select-none">
        <span className="text-[13px] font-medium text-foreground">{label}</span>
        <span className="text-[12px] text-neutral-500">{description}</span>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative h-[22px] w-[50px] shrink-0 cursor-pointer rounded-full border transition-colors duration-200 motion-reduce:transition-none',
          FOCO,
          checked ? 'border-transparent' : 'border-border-strong bg-foreground/12',
        )}
        style={checked ? { backgroundColor: AZUL } : undefined}
      >
        <span
          aria-hidden
          className={cx(
            'absolute top-px left-px h-[18px] w-[28px] rounded-full border border-black/10 bg-white transition-transform duration-200 motion-reduce:transition-none',
            checked && 'translate-x-[18px]',
          )}
        />
      </button>
    </div>
  )
}

/**
 * Rango plano: el `input type="range"` nativo, invisible encima, se encarga del puntero, del teclado y
 * del lector de pantalla; debajo se pintan la pista de 8 px y la perilla blanca de 33 × 17 px del kit.
 */
function RangoPlano({ label, min, max, step, value, onChange }: { label: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  const id = useId()
  const t = (value - min) / (max - min)
  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex items-center justify-between px-1 text-[13px] font-medium">
        <label htmlFor={id} className="text-foreground">
          {label}
        </label>
        <span className="text-neutral-500 tabular-nums">{value}</span>
      </div>
      <div className="relative h-[25px]">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-pointer appearance-none opacity-0 [&::-moz-range-thumb]:h-[17px] [&::-moz-range-thumb]:w-[33px] [&::-webkit-slider-thumb]:h-[17px] [&::-webkit-slider-thumb]:w-[33px] [&::-webkit-slider-thumb]:appearance-none"
        />
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-foreground/12" />
        <span aria-hidden className="absolute top-1/2 left-0 h-2 -translate-y-1/2 rounded-full" style={{ width: `calc(${t} * (100% - 33px) + 16.5px)`, backgroundColor: AZUL }} />
        <span
          aria-hidden
          className="absolute top-1/2 h-[17px] w-[33px] -translate-y-1/2 rounded-full border border-black/10 bg-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#3291FF]"
          style={{ left: `calc(${t} * (100% - 33px))` }}
        />
      </div>
    </div>
  )
}

/** Select plano: el `select` nativo con la forma del disparador del `GlassSelect`; su lista es la del sistema. */
function SelectPlano({ label, options, value, onChange }: { label: string; options: { value: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  const id = useId()
  return (
    <div className="flex w-full flex-col gap-2">
      <label htmlFor={id} className="text-caption font-medium text-foreground">
        {label}
      </label>
      <div className="relative">
        {/* 16 px: en iPhone un campo con letra menor acerca la página al tocarlo. */}
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cx('h-12 w-full cursor-pointer appearance-none rounded-full border border-border-strong bg-surface pr-11 pl-5 text-[16px] font-medium text-foreground', FOCO)}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Ico icon={ArrowDown01Icon} size={16} className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-muted-foreground" />
      </div>
    </div>
  )
}
