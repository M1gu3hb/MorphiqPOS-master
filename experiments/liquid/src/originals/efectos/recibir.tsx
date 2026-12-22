import { HugeiconsIcon } from '@hugeicons/react'
import { ChefHatIcon } from '@hugeicons/core-free-icons'
import { useRef, useState } from 'react'

import { pulse, warmPulse } from '@/originals/fx'
import { hora, mxn } from '@/originals/mx'
import { cx } from '@/site/ui'

import { CaseButton, EffectSection, LiveTag, Panel, useMoment } from './kit'
import { effect } from './meta'

// 04 · Recibir: el latido. Entra un pedido a cocina: el contador sube ANTES de la foto de la página
// (`change`), la página se recoge un instante hacia él y una onda sale de ahí.

const CODE = `import { pulse, warmPulse } from '@/originals/fx'

function aceptar(pedido: Pedido) {
  // \`change\` corre antes de la foto: la página que late ya trae el pedido.
  pulse(contadorCocina, {
    strength: 0.9,
    change: () => setEnCocina((lista) => [pedido, ...lista]),
  })
}

<button
  onPointerEnter={() => warmPulse(contadorCocina)}
  onClick={() => aceptar(pedido)}
>
  Aceptar pedido
</button>`

type Canal = 'A domicilio' | 'Para llevar' | 'Mostrador'
type Pedido = { folio: string; canal: Canal; detalle: string; total: number; hora?: string }

const CANAL: Record<Canal, string> = {
  'A domicilio': 'bg-brand/12 text-brand',
  'Para llevar': 'bg-ok/15 text-ok',
  Mostrador: 'bg-muted text-muted-foreground',
}

const ENTRANTES: Pedido[] = [
  { folio: 'A-118', canal: 'A domicilio', detalle: '3 tacos al pastor · 1 gringa · 1 agua de horchata', total: 186 },
  { folio: 'A-119', canal: 'Para llevar', detalle: '5 tacos de suadero · 1 refresco de 600 ml', total: 142 },
  { folio: 'A-120', canal: 'Mostrador', detalle: '2 quesadillas de chicharrón · 1 agua de jamaica', total: 118 },
  { folio: 'A-121', canal: 'A domicilio', detalle: '1 orden de costra · 2 tacos de lengua', total: 204 },
]

const EN_COCINA: Pedido[] = [
  { folio: 'A-117', canal: 'Mostrador', detalle: '4 tacos de bistec', total: 112, hora: '13:12' },
  { folio: 'A-116', canal: 'Para llevar', detalle: '2 gringas · 1 agua de horchata', total: 131, hora: '13:08' },
  { folio: 'A-115', canal: 'A domicilio', detalle: '6 tacos al pastor · cebollitas', total: 168, hora: '13:01' },
]

function Canalito({ canal }: { canal: Canal }) {
  return <span className={cx('inline-flex h-5 shrink-0 items-center rounded-full px-2 text-micro font-semibold', CANAL[canal])}>{canal}</span>
}

export function Recibir() {
  const meta = effect('recibir')
  const { busy, run } = useMoment({ min: 1100 })
  const [siguiente, setSiguiente] = useState(0)
  const [cocina, setCocina] = useState<Pedido[]>(EN_COCINA)
  // El último pedido aceptado, para anunciarlo.
  const [aceptado, setAceptado] = useState('')
  const contador = useRef<HTMLSpanElement>(null)

  const entrante = ENTRANTES[siguiente % ENTRANTES.length]

  const aceptar = () =>
    run(() => {
      const cambio = () => {
        setCocina((lista) => [{ ...entrante, hora: hora() }, ...lista].slice(0, 3))
        setSiguiente((n) => n + 1)
        setAceptado(entrante.folio)
      }
      if (contador.current) pulse(contador.current, { strength: 0.9, change: cambio })
      else cambio()
    })

  const warm = () => contador.current && warmPulse(contador.current)
  const total = cocina.length + siguiente

  return (
    <EffectSection
      meta={meta}
      code={CODE}
      file="cocina/pedidos.tsx"
      busy={busy}
      onWarm={warm}
      onReplay={aceptar}
      toolbar={<LiveTag>Pantalla de cocina</LiveTag>}
      status={aceptado ? `Pedido #${aceptado} aceptado. ${total} en preparación.` : ''}
      hint={<>Acepta el pedido que entra: el contador de «En preparación» sube y la página late hacia él. Es regional: no cambia de pantalla.</>}
    >
      <Panel className="max-w-[400px]">
        {/* En una pantalla angosta el contador baja a su propia línea en vez de cortar el nombre de la sucursal. */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5 border-b border-border px-5 py-3.5">
          <div className="flex min-w-0 flex-1 basis-[13rem] items-center gap-2.5">
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-foreground">
              <HugeiconsIcon icon={ChefHatIcon} className="size-4" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-body-sm font-semibold">Cocina</span>
              <span className="text-caption text-muted-foreground">Taquería Los Cuates · Guadalajara</span>
            </span>
          </div>
          <span className="flex shrink-0 items-center gap-2 text-caption text-muted-foreground">
            En preparación
            <span ref={contador} className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-brand px-2.5 text-ui font-semibold text-white tabular-nums">
              {total}
            </span>
          </span>
        </div>

        <div className="flex flex-col gap-3 border-b border-border bg-muted/50 px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-caption font-semibold text-foreground">
              <span aria-hidden className="size-1.5 rounded-full bg-brand" />
              Pedido nuevo · #{entrante.folio}
            </span>
            <Canalito canal={entrante.canal} />
          </div>
          <p className="text-ui text-pretty text-foreground">{entrante.detalle}</p>
          <div className="flex items-center justify-between gap-3">
            <span className="flex flex-col text-caption tabular-nums">
              <span className="font-semibold whitespace-nowrap text-foreground">{mxn(entrante.total)}</span>
              <span className="whitespace-nowrap text-muted-foreground">Hace 1 min</span>
            </span>
            <CaseButton size="md" busy={busy} className="w-auto px-5" onPointerEnter={warm} onFocus={warm} onClick={aceptar}>
              Aceptar pedido
            </CaseButton>
          </div>
        </div>

        <ul className="flex flex-col">
          {cocina.map((p) => (
            <li key={p.folio} className="flex items-center gap-3 border-b border-border px-5 py-3 last:border-b-0">
              <span className="w-12 shrink-0 font-mono text-caption text-muted-foreground">#{p.folio}</span>
              <span className="min-w-0 flex-1 text-ui text-pretty text-foreground">{p.detalle}</span>
              <span className="shrink-0 font-mono text-caption text-faint">{p.hora}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </EffectSection>
  )
}
