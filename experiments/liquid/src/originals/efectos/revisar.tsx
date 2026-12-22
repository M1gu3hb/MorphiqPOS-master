import { useRef, useState } from 'react'

import { Loupe } from '@/originals/extras'
import { conIva, hora, mxn } from '@/originals/mx'
import { Kbd, OptionChip } from '@/originals/parts'

import { EffectSection, ToolbarLabel, useMoment, wait } from './kit'
import { effect } from './meta'

// 12 · Revisar: la lupa de vidrio (Loupe, de extras.tsx) sobre la representación impresa de un CFDI.
// Es local: no mueve la página. Lo que hay debajo es DOM plano y opaco (papel blanco, texto y
// bordes), que es lo que el vidrio sabe doblar y aumentar.

const CODE = `import { Loupe } from '@/originals/extras'

// El contenedor debe estar posicionado: la lupa se mueve dentro de él.
<div className="relative bg-white font-mono">
  <Factura cfdi={cfdi} />
  <Loupe size={120} zoom={1.6} at={{ x: 0.3, y: 0.8 }} />
</div>`

const CONCEPTOS = [
  { cant: 60, concepto: 'Café de olla, servicio para evento', unitario: 36.21 },
  { cant: 60, concepto: 'Concha de vainilla', unitario: 18.97 },
  { cant: 1, concepto: 'Barra de café con 2 baristas, 4 h', unitario: 2400 },
]
const IMPORTE = CONCEPTOS.reduce((s, c) => s + c.cant * c.unitario, 0)
const { subtotal: SUBTOTAL, iva: IVA_TOTAL, total: TOTAL } = conIva(IMPORTE)
const UUID = '6F3C1A2E-9B4D-4E7A-8C21-5D0F9A7B3E64'
const SELLO =
  'mX4qT8vL2bN9cR7wK1zP5hD3jF6gS0aY8uE2iO4tQ1rW7eV9nM3bC5xZ6lK8jH0gF2dS4aP7oI9uY1tR3eW5qL6kJ8hG0fD2sA4zX6cV8bN1mQ3wE5rT7yU9iO0pA2sD4fG6hJ8kL1zX3cV5bN7mQ9wE2rT4yU6iO8pA0sD3fG5hJ7kL9zX1cV4bN6mQ8wE0r=='
const ZOOMS = [1.4, 1.6, 2] as const

const fecha = () => `${new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date())} ${hora()}`

/** Un renglón de la factura: lo de la izquierda y el monto a la derecha. */
function Renglon({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <p className={strong ? 'flex justify-between gap-3 text-[13px] font-semibold' : 'flex justify-between gap-3'}>
      <span className="min-w-0 truncate">{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </p>
  )
}

export function Revisar() {
  const meta = effect('revisar')
  const { busy, run } = useMoment({ min: 600 })
  const [zoom, setZoom] = useState<(typeof ZOOMS)[number]>(1.6)
  const [cuando] = useState(fecha)
  const papel = useRef<HTMLDivElement>(null)
  const folio = useRef<HTMLParagraphElement>(null)
  const total = useRef<HTMLDivElement>(null)
  // El recorrido de «Repetir»: si la persona toma la lupa, se detiene.
  const recorrido = useRef(0)

  /** Lleva la lupa hasta un elemento con las mismas flechas que usaría una persona (Mayús: 40 px; sin Mayús: 12 px). */
  const llevarA = async (destino: HTMLElement | null, sigue: () => boolean) => {
    const lupa = papel.current?.querySelector<HTMLElement>('[aria-roledescription="lupa"]')
    if (!lupa || !destino) return
    const l = lupa.getBoundingClientRect()
    const d = destino.getBoundingClientRect()
    let dx = d.left + Math.min(d.width, 220) / 2 - (l.left + l.width / 2)
    let dy = d.top + d.height / 2 - (l.top + l.height / 2)
    const flecha = (key: string, shiftKey: boolean) => lupa.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }))
    while ((Math.abs(dx) >= 8 || Math.abs(dy) >= 8) && sigue()) {
      const ejeX = Math.abs(dx) >= Math.abs(dy)
      const falta = ejeX ? dx : dy
      const rapido = Math.abs(falta) >= 40
      const paso = rapido ? 40 : 12
      flecha(ejeX ? (falta > 0 ? 'ArrowRight' : 'ArrowLeft') : falta > 0 ? 'ArrowDown' : 'ArrowUp', rapido)
      if (ejeX) dx -= Math.sign(dx) * paso
      else dy -= Math.sign(dy) * paso
      await wait(rapido ? 70 : 90)
    }
  }

  /** «Repetir»: la lupa va al folio fiscal y luego al total. */
  const repetir = async () => {
    const yo = ++recorrido.current
    const sigue = () => recorrido.current === yo
    await llevarA(folio.current, sigue)
    await wait(1100)
    await llevarA(total.current, sigue)
    await wait(500)
  }

  return (
    <EffectSection
      meta={meta}
      code={CODE}
      file="caja/factura.tsx"
      busy={busy}
      onReplay={() => run(repetir)}
      toolbar={
        <>
          <ToolbarLabel>Aumento</ToolbarLabel>
          {ZOOMS.map((z) => (
            <OptionChip key={z} selected={zoom === z} onClick={() => setZoom(z)}>
              {`${z.toLocaleString('es-MX')}×`}
            </OptionChip>
          ))}
        </>
      }
      hint={
        <>
          Arrastra la lupa, o enfócala con <Kbd>Tab</Kbd> y muévela con las flechas (<Kbd>Mayús</Kbd> avanza más rápido). «Repetir» la lleva al folio fiscal y luego al total.
        </>
      }
      stageClassName="py-8 sm:py-10"
    >
      <div
        ref={papel}
        onPointerDown={() => recorrido.current++}
        onKeyDown={(e) => e.isTrusted && recorrido.current++}
        className="relative w-full max-w-[400px] rounded-lg border border-black/10 bg-white px-5 py-5 font-mono text-[11px] leading-[1.6] text-neutral-900 select-none sm:px-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col">
            <span className="text-[13px] font-semibold tracking-[0.06em]">FACTURA</span>
            <span className="text-neutral-500">Serie A · Folio 1842</span>
          </div>
          <div className="flex flex-col items-end text-right">
            <span className="font-semibold">CFDI 4.0</span>
            <span className="text-neutral-500 tabular-nums">{cuando}</span>
          </div>
        </div>
        <div className="my-2.5 border-t border-dashed border-neutral-300" />
        <p className="text-[9px] tracking-[0.14em] text-neutral-500">EMISOR</p>
        <p className="font-semibold">Café Tlacuache, S.A. de C.V.</p>
        <p className="text-neutral-600">RFC CTL190312AB4 · Régimen 601</p>
        <p className="text-neutral-600">CP 06700 · Ciudad de México</p>
        <p className="mt-2 text-[9px] tracking-[0.14em] text-neutral-500">RECEPTOR</p>
        <p className="font-semibold">Grupo Alameda, S.A. de C.V.</p>
        <p className="text-neutral-600">RFC GAL080521QK3 · Uso G03</p>
        <div className="my-2.5 border-t border-dashed border-neutral-300" />
        {CONCEPTOS.map((c) => (
          <Renglon key={c.concepto} label={`${c.cant} × ${c.concepto}`} value={mxn(c.cant * c.unitario)} />
        ))}
        <div className="my-2.5 border-t border-dashed border-neutral-300" />
        <Renglon label="Subtotal" value={mxn(SUBTOTAL)} />
        <Renglon label="IVA 16 %" value={mxn(IVA_TOTAL)} />
        <div ref={total}>
          <Renglon label="Total" value={mxn(TOTAL)} strong />
        </div>
        <p className="text-neutral-500">Transferencia (03) · PUE · MXN</p>
        <div className="my-2.5 border-t border-dashed border-neutral-300" />
        <p className="text-[9px] tracking-[0.14em] text-neutral-500">FOLIO FISCAL (UUID)</p>
        <p ref={folio} className="text-[10px] font-semibold tracking-[0.02em] break-all">
          {UUID}
        </p>
        <p className="mt-2 text-[9px] tracking-[0.14em] text-neutral-500">SELLO DIGITAL DEL SAT</p>
        <p className="text-[7.5px] leading-[1.45] break-all text-neutral-600">{SELLO}</p>
        <p className="mt-2 text-[8px] text-neutral-500">Este documento es una representación impresa de un CFDI.</p>
        <Loupe size={120} zoom={zoom} at={{ x: 0.32, y: 0.47 }} label="Lupa sobre la factura: arrástrala o muévela con las flechas" />
      </div>
    </EffectSection>
  )
}
