import { HugeiconsIcon } from '@hugeicons/react'
import { CheckmarkCircle02Icon } from '@hugeicons/core-free-icons'
import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { deny, turn, warmTurn } from '@/originals/fx'
import { PRODUCTOS, desglose, hora, mxn } from '@/originals/mx'
import { OptionChip, StatusPill } from '@/originals/parts'
import { cx } from '@/site/ui'

import { CaseButton, EffectSection, Line, Panel, Rule, ToolbarLabel, useMoment, wait } from './kit'
import { effect } from './meta'

// 01 · Cobrar: el giro de éxito. La página espera inclinada al banco; si aprueba, golpe y anillo verde
// con el recibo detrás. Si rechaza, `work` falla: no hay giro, la página se suelta y el «no» (deny) lo
// dice en el mismo ticket.

const CODE = `import { deny, turn, warmTurn } from '@/originals/fx'

function cobrar(boton: HTMLButtonElement) {
  const pago = terminal.cobrar(total) // la página espera inclinada
  turn(boton, {
    tone: 'exito',
    work: pago,
    change: () => setPaso('pagado'), // el recibo ya está detrás de la ola
  })
  // Rechazada: no hay giro; la página se suelta y el «no» va en el ticket.
  pago.catch(() =>
    requestAnimationFrame(() => deny(filaTarjeta, { change: rechazar })),
  )
}

<button
  onPointerEnter={(e) => warmTurn(e.currentTarget)}
  onClick={(e) => cobrar(e.currentTarget)}
>
  Cobrar {mxn(total)}
</button>`

const LINEAS = [
  { cant: 1, producto: PRODUCTOS[0] },
  { cant: 2, producto: PRODUCTOS[3] },
  { cant: 1, producto: PRODUCTOS[4] },
]
const TOTAL = LINEAS.reduce((s, l) => s + l.cant * l.producto.precio, 0)
const { subtotal: SUBTOTAL, iva: IVA_TOTAL } = desglose(TOTAL)

type Paso = 'cobro' | 'pagado' | 'rechazado'
type Respuesta = 'aprobada' | 'rechazada'

/** La terminal: responde después de lo que tarda un banco de verdad. Rechazada, la promesa falla. */
const terminal = (aprobar: boolean) => wait(1300).then(() => (aprobar ? undefined : Promise.reject(new Error('51'))))

const nextFrame = () => new Promise<void>((done) => requestAnimationFrame(() => done()))

export function Cobrar() {
  const meta = effect('cobrar')
  const { busy, run } = useMoment({ min: 1200 })
  const [paso, setPaso] = useState<Paso>('cobro')
  const [respuesta, setRespuesta] = useState<Respuesta>('aprobada')
  const [esperando, setEsperando] = useState(false)
  const [pagado, setPagado] = useState('')
  const [folio, setFolio] = useState(731)
  const boton = useRef<HTMLButtonElement>(null)
  const tarjeta = useRef<HTMLDivElement>(null)

  const reiniciar = () => {
    setPaso('cobro')
    setEsperando(false)
  }

  const cobrar = async () => {
    const el = boton.current
    if (!el) return
    // Antes de la foto de la página: el ticket ya dice «Procesando».
    flushSync(() => setEsperando(true))
    const pago = terminal(respuesta === 'aprobada')
    turn(el, {
      tone: 'exito',
      work: pago,
      change: () => {
        setEsperando(false)
        setPagado(hora())
        setFolio((f) => f + 1)
        setPaso('pagado')
      },
    })
    try {
      await pago
    } catch {
      // La página se suelta sin girar (el kit la suelta al fallar `work`); un cuadro después, el «no».
      await nextFrame()
      const rechazar = () => {
        setEsperando(false)
        setPaso('rechazado')
      }
      if (tarjeta.current) deny(tarjeta.current, { change: rechazar })
      else flushSync(rechazar)
    }
  }

  const warm = () => boton.current && warmTurn(boton.current)
  const rechazado = paso === 'rechazado'

  return (
    <EffectSection
      meta={meta}
      code={CODE}
      file="caja/cobrar.tsx"
      busy={busy}
      onWarm={warm}
      status={esperando ? 'Esperando la respuesta del banco…' : paso === 'pagado' ? `Pago aprobado a las ${pagado}: ${mxn(TOTAL)} con Visa terminación 4821.` : ''}
      onReplay={() =>
        run(async () => {
          flushSync(reiniciar)
          await cobrar()
        })
      }
      toolbar={
        <>
          <ToolbarLabel>Respuesta del banco</ToolbarLabel>
          <OptionChip selected={respuesta === 'aprobada'} onClick={() => setRespuesta('aprobada')}>
            Aprobada
          </OptionChip>
          <OptionChip selected={respuesta === 'rechazada'} onClick={() => setRespuesta('rechazada')}>
            Rechazada
          </OptionChip>
        </>
      }
      hint={<>Toca «Cobrar» en el ticket. Con «Rechazada», el banco dice que no: la página se suelta sin girar y el ticket tiembla.</>}
    >
      <Panel className="max-w-[360px]">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-body-sm font-semibold">Café Tlacuache</span>
            <span className="truncate text-caption text-muted-foreground">Caja 1 · Mesa 4 · Diego H.</span>
          </div>
          <StatusPill tone={paso === 'pagado' ? 'ok' : rechazado ? 'danger' : esperando ? 'brand' : 'neutral'}>
            {paso === 'pagado' ? 'Pagado' : rechazado ? 'Rechazado' : esperando ? 'Procesando' : 'Por cobrar'}
          </StatusPill>
        </div>

        {paso === 'pagado' ? (
          <div className="flex flex-col items-center gap-5 px-5 pt-7 pb-5 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-ok/15 text-ok">
              <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-6" />
            </span>
            <div className="flex flex-col gap-1.5">
              <span className="text-caption font-medium text-muted-foreground">Pago aprobado · {pagado}</span>
              <span className="text-[34px] leading-none font-semibold tracking-tight tabular-nums">{mxn(TOTAL)}</span>
            </div>
            <dl className="grid w-full grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-xl bg-muted px-4 py-3 text-left text-caption">
              <dt className="text-muted-foreground">Tarjeta</dt>
              <dd className="text-right font-medium">Visa •••• 4821</dd>
              <dt className="text-muted-foreground">Autorización</dt>
              <dd className="text-right font-mono">482913</dd>
              <dt className="text-muted-foreground">Folio</dt>
              <dd className="text-right font-mono">{String(folio).padStart(6, '0')}</dd>
            </dl>
            <CaseButton tone="plain" size="md" busy={busy} onClick={reiniciar}>
              Nueva venta
            </CaseButton>
          </div>
        ) : (
          <div className="flex flex-col gap-4 px-5 pt-4 pb-5">
            <div className="flex flex-col gap-2">
              {LINEAS.map(({ cant, producto }) => (
                <Line
                  key={producto.id}
                  label={
                    <>
                      <span className="text-foreground tabular-nums">{cant} ×</span> {producto.nombre}
                    </>
                  }
                  value={mxn(cant * producto.precio)}
                />
              ))}
            </div>
            <Rule dashed />
            <div className="flex flex-col gap-1.5">
              <Line label="Subtotal" value={mxn(SUBTOTAL)} />
              <Line label="IVA 16 %" value={mxn(IVA_TOTAL)} />
              <Line label="Total" value={mxn(TOTAL)} strong className="pt-1" />
            </div>
            <div
              ref={tarjeta}
              className={cx('flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors', rechazado ? 'border-danger/55 bg-danger/10' : 'border-border bg-muted')}
            >
              <span aria-hidden className="grid h-6 w-9 shrink-0 place-items-center rounded-[5px] bg-[#1a1f71] text-[9px] font-bold tracking-[0.08em] text-white">
                VISA
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-ui font-medium">Visa •••• 4821</span>
                <span aria-live="polite" className={cx('text-caption text-pretty', rechazado ? 'font-medium text-danger' : 'text-muted-foreground')}>
                  {rechazado ? 'Rechazada · fondos insuficientes (51)' : 'Débito · terminal 2'}
                </span>
              </span>
            </div>
            <CaseButton ref={boton} busy={busy} onPointerEnter={warm} onFocus={warm} onClick={() => run(cobrar)}>
              {esperando ? 'Esperando al banco…' : rechazado ? `Reintentar ${mxn(TOTAL)}` : `Cobrar ${mxn(TOTAL)}`}
            </CaseButton>
          </div>
        )}
      </Panel>
    </EffectSection>
  )
}
