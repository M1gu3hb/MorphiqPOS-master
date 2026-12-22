import { HugeiconsIcon } from '@hugeicons/react'
import { Award01Icon, CheckmarkCircle02Icon } from '@hugeicons/core-free-icons'
import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { turn, warmTurn } from '@/originals/fx'
import { PERSONAS, hora, iniciales, mxn } from '@/originals/mx'
import { AppWindow } from '@/originals/parts'
import { cx } from '@/site/ui'

import { CaseButton, EffectSection, LiveTag, useMoment, wait } from './kit'
import { effect } from './meta'

// 09 · Celebrar: el giro de oro. Sólo cuando el trato cruza la meta del trimestre: la página espera a
// que el CRM guarde y una ola dorada, con el doble de partículas, cruza la pantalla con la meta ya
// superada detrás. Un trato que no cruza la meta se mueve con una gota (fly), sin giro.

const CODE = `import { fly, turn, warmTurn } from '@/originals/fx'

function ganar(boton: HTMLButtonElement, trato: Trato) {
  const guardar = crm.tratos.ganar(trato.id) // la página espera inclinada
  const listo = () => marcarGanado(trato)
  if (vendido < meta && vendido + trato.monto >= meta) {
    // Cruza la meta, pocas veces al trimestre: la pantalla entera lo celebra.
    turn(boton, { tone: 'oro', work: guardar, change: listo })
  } else {
    // El resto de los tratos ganados: una gota a la columna «Ganado».
    fly(tarjeta, columnaGanado, { onLand: listo })
  }
}

<button
  onPointerEnter={(e) => warmTurn(e.currentTarget)}
  onClick={(e) => ganar(e.currentTarget, trato)}
>
  Marcar como ganado
</button>`

const META = 2_000_000
const VENDIDO = 1_842_300
const CLIENTE = PERSONAS[4]
const TRATO = { monto: 184_500, nombre: 'Suministro anual de blancos y amenidades' }
/** Quien usa el CRM: el gerente regional de la distribuidora que vende. */
const VENDEDOR = PERSONAS[1]
const pct = (n: number) => Math.floor((n / META) * 100)

/** El oro de la ola en la interfaz (los mismos colores que TONE_COLORS.oro). */
const ORO = {
  texto: 'text-[#6e4700] dark:text-[#f5d27a]',
  fondo: 'bg-[#fff7dc] dark:bg-[#3a2a06]',
  barra: 'bg-[#c99a2e] dark:bg-[#f5d27a]',
  borde: 'border-[#c99a2e]/60 dark:border-[#f5d27a]/45',
}

export function Celebrar() {
  const meta = effect('celebrar')
  const { busy, run } = useMoment({ min: 1500 })
  const [guardando, setGuardando] = useState(false)
  const [ganado, setGanado] = useState('')
  const boton = useRef<HTMLButtonElement>(null)

  const vendido = VENDIDO + (ganado ? TRATO.monto : 0)
  const superada = vendido >= META
  const avance = Math.min(100, (vendido / META) * 100)

  const reabrir = () => {
    setGanado('')
    setGuardando(false)
  }

  const ganar = async () => {
    const el = boton.current
    if (!el || ganado) return
    flushSync(() => setGuardando(true))
    // El CRM guarda el trato: la página espera inclinada hacia el botón.
    const guardar = wait(900)
    turn(el, {
      tone: 'oro',
      work: guardar,
      change: () => {
        setGuardando(false)
        setGanado(hora())
      },
    })
    await guardar
  }

  const warm = () => boton.current && warmTurn(boton.current)

  return (
    <EffectSection
      meta={meta}
      code={CODE}
      file="crm/tratos.tsx"
      busy={busy}
      onWarm={warm}
      onReplay={() =>
        run(async () => {
          flushSync(reabrir)
          await ganar()
        })
      }
      toolbar={<LiveTag>CRM · meta del trimestre</LiveTag>}
      hint={<>Este trato cruza la meta: por eso gira en oro. Los demás tratos ganados se mueven con una gota, sin girar la pantalla.</>}
    >
      <AppWindow
        title="Morphiq CRM · Tratos"
        className="w-full max-w-[520px]"
        toolbar={
          <span title={`${VENDEDOR.nombre} · ${VENDEDOR.empresa}`} className="grid size-6 place-items-center rounded-full bg-brand text-[10px] font-semibold text-white">
            {iniciales(VENDEDOR.nombre)}
          </span>
        }
      >
        <div className="flex flex-col gap-5 p-4 sm:p-5">
          {/* La meta del trimestre. */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-caption font-medium text-muted-foreground">Meta del 4.º trimestre · Zona Sureste</span>
              <span className={cx('text-ui font-semibold tabular-nums', superada ? ORO.texto : 'text-foreground')}>{pct(vendido)} %</span>
            </div>
            <div
              role="progressbar"
              aria-label="Avance de la meta del trimestre"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(avance)}
              className="h-2.5 overflow-hidden rounded-full bg-muted"
            >
              <div className={cx('h-full rounded-full', superada ? ORO.barra : 'bg-brand')} style={{ width: `${avance}%` }} />
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-caption">
              <span className="text-muted-foreground tabular-nums">
                <span className="font-semibold text-foreground">{mxn(vendido, true)}</span> de {mxn(META, true)}
              </span>
              <span aria-live="polite" className={cx('font-medium tabular-nums', superada ? ORO.texto : 'text-muted-foreground')}>
                {superada ? `Meta superada · +${mxn(vendido - META, true)}` : `Faltan ${mxn(META - vendido, true)}`}
              </span>
            </div>
          </div>

          {/* El trato. */}
          <div className={cx('flex flex-col gap-4 rounded-xl border p-4', ganado ? cx(ORO.borde, ORO.fondo) : 'border-border bg-background')}>
            <div className="flex flex-wrap items-start gap-x-3 gap-y-2.5">
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-ui font-semibold text-foreground">
                {iniciales(CLIENTE.nombre)}
              </span>
              <div className="flex min-w-0 flex-1 basis-[9rem] flex-col">
                <span className="text-body-sm font-semibold text-pretty text-foreground">{CLIENTE.empresa}</span>
                <span className="text-caption text-pretty text-muted-foreground">
                  {CLIENTE.nombre} · {CLIENTE.puesto}
                </span>
              </div>
              <span
                className={cx(
                  'inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-caption font-medium',
                  ganado ? cx('bg-[#c99a2e]/20', ORO.texto) : 'bg-muted text-foreground',
                )}
              >
                <span aria-hidden className={cx('size-1.5 rounded-full', ganado ? ORO.barra : 'bg-brand')} />
                {ganado ? 'Ganado' : 'Negociación'}
              </span>
            </div>
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[26px] leading-none font-semibold tracking-tight text-foreground tabular-nums">{mxn(TRATO.monto, true)}</span>
                <span className="text-caption text-pretty text-muted-foreground">{TRATO.nombre}</span>
              </div>
              <span className="text-caption text-faint tabular-nums">{ganado ? `Cerrado hoy, ${ganado}` : 'Cierre esperado: 12 dic'}</span>
            </div>
            {/* En el teléfono «Reabrir» baja a su propia línea: los dos botones no caben lado a lado. */}
            <div className="flex flex-col gap-2 sm:flex-row">
              <CaseButton
                ref={boton}
                size="md"
                busy={busy}
                aria-disabled={busy || Boolean(ganado) || undefined}
                onPointerEnter={warm}
                onFocus={warm}
                onClick={() => !ganado && run(ganar)}
                className={cx(ganado && cx('cursor-default border', ORO.borde, ORO.texto, 'bg-surface hover:brightness-100'))}
                tone={ganado ? 'plain' : 'brand'}
              >
                <HugeiconsIcon icon={ganado ? CheckmarkCircle02Icon : Award01Icon} className="size-[18px]" />
                {ganado ? `Trato ganado · ${ganado}` : guardando ? 'Guardando…' : 'Marcar como ganado'}
              </CaseButton>
              {ganado && (
                <CaseButton size="md" tone="plain" busy={busy} onClick={reabrir} className="shrink-0 sm:w-auto!">
                  Reabrir
                </CaseButton>
              )}
            </div>
          </div>
        </div>
      </AppWindow>
    </EffectSection>
  )
}
