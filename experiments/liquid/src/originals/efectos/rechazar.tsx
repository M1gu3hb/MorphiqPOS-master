import { HugeiconsIcon } from '@hugeicons/react'
import { AlertCircleIcon, ArrowLeft01Icon, CheckmarkCircle02Icon, FlowerIcon } from '@hugeicons/core-free-icons'
import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { turn, warmTurn } from '@/originals/fx'
import { hora, mxn } from '@/originals/mx'
import { PhoneFrame } from '@/originals/parts'

import { CaseButton, EffectSection, Line, LiveTag, Rule, useMoment, wait } from './kit'
import { effect } from './meta'

// 02 · Rechazar: el giro de error. El banco ya respondió que no y la app cambia a la pantalla de
// alternativas: inclinación más larga, golpe seco y una ola roja breve, casi sin partículas.

const CODE = `import { turn } from '@/originals/fx'

const respuesta = await pasarela.cobrar(pedido) // el botón dice «Procesando…»

if (!respuesta.aprobado) {
  // Corto y seco: la página se inclina, recibe el golpe y una ola roja
  // breve la cruza con la pantalla de alternativas detrás.
  turn(boton, {
    tone: 'error',
    work: cargarAlternativas(), // la página espera inclinada
    change: () => setPaso('rechazo'),
  })
}`

type Paso = 'pago' | 'rechazo' | 'confirmado'

const ARREGLO = 1180
const ENVIO = 90
const TOTAL = ARREGLO + ENVIO

export function Rechazar() {
  const meta = effect('rechazar')
  const { busy, run } = useMoment({ min: 1200 })
  const [paso, setPaso] = useState<Paso>('pago')
  const [procesando, setProcesando] = useState(false)
  const [confirmado, setConfirmado] = useState('')
  const boton = useRef<HTMLButtonElement>(null)

  const pagar = async () => {
    const el = boton.current
    if (!el) return
    flushSync(() => setProcesando(true))
    // La pasarela responde: rechazada (fondos insuficientes).
    await wait(900)
    turn(el, {
      tone: 'error',
      work: wait(250),
      change: () => {
        setProcesando(false)
        setPaso('rechazo')
      },
    })
  }

  const warm = () => boton.current && warmTurn(boton.current)

  return (
    <EffectSection
      meta={meta}
      code={CODE}
      file="app/checkout.tsx"
      busy={busy}
      onWarm={warm}
      onReplay={() =>
        run(async () => {
          flushSync(() => {
            setPaso('pago')
            setProcesando(false)
          })
          await pagar()
        })
      }
      toolbar={<LiveTag>App · checkout</LiveTag>}
      status={
        procesando
          ? 'Procesando el pago…'
          : paso === 'rechazo'
            ? 'No se pudo cobrar: tu banco rechazó el pago por fondos insuficientes. No se hizo ningún cargo.'
            : paso === 'confirmado'
              ? `Pedido confirmado: pagas ${mxn(TOTAL)} al recibir.`
              : ''
      }
      hint={<>Toca «Pagar» en el teléfono: la pasarela tarda un momento, rechaza y la app cambia a la pantalla de alternativas detrás de una ola roja corta.</>}
      stageClassName="py-8"
    >
      <PhoneFrame time={hora()} label="Checkout de Florería Xóchitl en el teléfono" className="max-w-[272px]">
        {paso === 'pago' && (
          <div className="flex flex-1 flex-col gap-4 px-4 pt-2 pb-3">
            <div className="flex items-center gap-2">
              <span aria-hidden className="grid size-7 place-items-center rounded-full bg-muted text-muted-foreground">
                <HugeiconsIcon icon={ArrowLeft01Icon} className="size-3.5" />
              </span>
              <span className="text-body-sm font-semibold">Confirmar pedido</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-caption text-muted-foreground">Florería Xóchitl · Oaxaca</span>
              <span className="text-caption text-muted-foreground">Pedido #2318</span>
            </div>
            <div className="flex items-center gap-3">
              <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-xl bg-[#ffe9a8] text-[#8a5a00]">
                <HugeiconsIcon icon={FlowerIcon} className="size-6" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-ui font-semibold">Arreglo de girasoles</span>
                <span className="text-caption text-muted-foreground">12 tallos · tarjeta escrita</span>
                <span className="text-caption font-medium tabular-nums">{mxn(ARREGLO)}</span>
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <Line label="Envío hoy · 16:00–18:00" value={mxn(ENVIO)} />
              <Rule />
              <Line label="Total" value={mxn(TOTAL)} strong />
              <span className="text-micro text-faint">IVA incluido</span>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-border px-3 py-2">
              <span aria-hidden className="flex h-5 w-8 shrink-0 items-center justify-center gap-0 rounded-[4px] bg-[#111]">
                <i className="block size-3 rounded-full bg-[#eb001b]" />
                <i className="-ml-1 block size-3 rounded-full bg-[#f79e1b]" />
              </span>
              <span className="min-w-0 flex-1 text-caption font-medium">
                <span className="max-sm:sr-only">Mastercard </span>
                <span className="whitespace-nowrap">•••• 0457</span>
              </span>
              <span className="shrink-0 text-caption text-muted-foreground">Débito</span>
            </div>
            <div className="mt-auto">
              <CaseButton ref={boton} busy={busy} onPointerEnter={warm} onFocus={warm} onClick={() => run(pagar)}>
                {procesando ? 'Procesando…' : `Pagar ${mxn(TOTAL)}`}
              </CaseButton>
            </div>
          </div>
        )}

        {paso === 'rechazo' && (
          <div className="flex flex-1 flex-col items-center gap-4 px-5 pt-10 pb-3 text-center">
            <span className="grid size-14 place-items-center rounded-full bg-danger/12 text-danger">
              <HugeiconsIcon icon={AlertCircleIcon} className="size-7" />
            </span>
            <div className="flex flex-col gap-1.5">
              <span className="text-body font-semibold">No se pudo cobrar</span>
              <span className="text-caption text-pretty text-muted-foreground">Tu banco rechazó el pago por fondos insuficientes. No se hizo ningún cargo a tu tarjeta.</span>
            </div>
            <span className="rounded-full bg-muted px-3 py-1 font-mono text-micro whitespace-nowrap text-muted-foreground">
              <span className="max-sm:sr-only">Mastercard </span>•••• 0457 · código 51
            </span>
            <div className="mt-auto flex w-full flex-col gap-2">
              <CaseButton busy={busy} onClick={() => setPaso('pago')}>
                Usar otra tarjeta
              </CaseButton>
              <CaseButton
                tone="plain"
                busy={busy}
                onClick={() => {
                  setConfirmado(hora())
                  setPaso('confirmado')
                }}
              >
                Pagar al recibir
              </CaseButton>
              <span className="pt-1 text-micro text-faint">Apartamos tu pedido 15 minutos</span>
            </div>
          </div>
        )}

        {paso === 'confirmado' && (
          <div className="flex flex-1 flex-col items-center gap-4 px-5 pt-10 pb-3 text-center">
            <span className="grid size-14 place-items-center rounded-full bg-ok/15 text-ok">
              <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-7" />
            </span>
            <div className="flex flex-col gap-1.5">
              <span className="text-body font-semibold">Pedido confirmado</span>
              <span className="text-caption text-pretty text-muted-foreground">Pagas {mxn(TOTAL)} al recibir, en efectivo o con tarjeta. Confirmado a las {confirmado}.</span>
            </div>
            <div className="mt-auto w-full">
              <CaseButton tone="plain" busy={busy} onClick={() => setPaso('pago')}>
                Volver al pedido
              </CaseButton>
            </div>
          </div>
        )}
      </PhoneFrame>
    </EffectSection>
  )
}
