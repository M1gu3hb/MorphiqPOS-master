import { HugeiconsIcon } from '@hugeicons/react'
import { Moon02Icon, Sun03Icon } from '@hugeicons/core-free-icons'
import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { TONE_COLORS, turn, warmTurn } from '@/originals/fx'
import { mxn } from '@/originals/mx'
import { setTheme, useTheme, type Theme } from '@/site/theme'
import { cx } from '@/site/ui'

import { CaseButton, EffectSection, LiveTag, Panel, Rule, useMoment, wait } from './kit'
import { effect } from './meta'

// 10 · Cambiar de turno: el tema del sitio cambia con el turno de la caja. Anochecer: una ola índigo
// baja desde arriba con la forma pausada de `noche` y deja el tema oscuro detrás. Amanecer: la misma
// forma sube desde abajo en oro, sin oscurecer la página mientras se inclina.

const CODE = `import { TONE_COLORS, turn } from '@/originals/fx'
import { setTheme } from '@/site/theme'

// Anochecer: la caja hace el corte de la tarde y la ola índigo
// baja desde arriba.
turn(boton, {
  tone: 'noche',
  from: 'top',
  work: corteDeTurno(),
  change: () => setTheme('dark'),
})

// Amanecer: la misma forma pausada sube desde abajo, en oro y sin
// oscurecer la página.
turn(boton, {
  tone: 'noche',
  from: 'bottom',
  colors: TONE_COLORS.oro,
  tune: { dusk: 0 },
  work: abrirTurno(),
  change: () => setTheme('light'),
})`

/** Lo que muestra la caja en cada turno (el tema del sitio decide cuál). */
const TURNOS: Record<Theme, { nombre: string; horario: string; fondo: number; ventas: number; tickets: number; boton: string; esperando: string; siguiente: Theme }> = {
  light: { nombre: 'Turno vespertino', horario: '14:00 – 22:00', fondo: 1500, ventas: 18_420, tickets: 46, boton: 'Iniciar turno de noche', esperando: 'Haciendo el corte de la tarde…', siguiente: 'dark' },
  dark: { nombre: 'Turno de noche', horario: '22:00 – 03:00', fondo: 2000, ventas: 6_985, tickets: 17, boton: 'Cerrar turno de noche', esperando: 'Haciendo el corte de la noche…', siguiente: 'light' },
}

export function Turno() {
  const meta = effect('turno')
  const { busy, run } = useMoment({ min: 1600 })
  const [theme] = useTheme()
  const [esperando, setEsperando] = useState(false)
  const boton = useRef<HTMLButtonElement>(null)
  const t = TURNOS[theme]
  const noche = theme === 'dark'

  const cambiar = async () => {
    const el = boton.current
    if (!el) return
    const siguiente = TURNOS[theme].siguiente
    flushSync(() => setEsperando(true))
    // El corte del turno: la página espera inclinada hacia el botón.
    const corte = wait(800)
    const change = () => {
      setEsperando(false)
      setTheme(siguiente)
    }
    if (siguiente === 'dark') turn(el, { tone: 'noche', from: 'top', work: corte, change })
    else turn(el, { tone: 'noche', from: 'bottom', colors: TONE_COLORS.oro, tune: { dusk: 0 }, work: corte, change })
    await corte
  }

  const warm = () => boton.current && warmTurn(boton.current, noche ? 'bottom' : 'top')

  return (
    <EffectSection
      meta={meta}
      code={CODE}
      file="caja/turno.tsx"
      busy={busy}
      onWarm={warm}
      onReplay={() => run(cambiar)}
      toolbar={<LiveTag>Tema del sitio · {noche ? 'oscuro' : 'claro'}</LiveTag>}
      hint={<>Cambia el tema de todo el sitio, como lo haría la caja al empezar la noche. Vuelve a tocarlo para amanecer: la ola sube desde abajo, en oro.</>}
    >
      <Panel className="max-w-[380px]">
        <div className="flex items-center gap-3 border-b border-border px-5 py-3.5">
          <span aria-hidden className={cx('grid size-9 shrink-0 place-items-center rounded-xl', noche ? 'bg-[#1c2150] text-[#c3c8ff]' : 'bg-[#fff1c9] text-[#6b3d00]')}>
            <HugeiconsIcon icon={noche ? Moon02Icon : Sun03Icon} className="size-[18px]" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-body-sm font-semibold">Mezcalería Tres Lunas</span>
            <span className="truncate text-caption text-muted-foreground">Mérida · Caja 1 · Andrea Cervera</span>
          </div>
        </div>
        <div className="flex flex-col gap-4 px-5 pt-4 pb-5">
          <div className="flex items-baseline justify-between gap-3">
            <span aria-live="polite" className="text-body font-semibold text-foreground">
              {t.nombre}
            </span>
            <span className="font-mono text-caption text-muted-foreground tabular-nums">{t.horario}</span>
          </div>
          <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-border bg-border">
            {[
              ['Fondo', mxn(t.fondo, true)],
              ['Ventas', mxn(t.ventas, true)],
              ['Tickets', String(t.tickets)],
            ].map(([k, v]) => (
              <div key={k} className="flex flex-col gap-0.5 bg-surface px-3 py-2.5">
                <dt className="text-micro text-muted-foreground">{k}</dt>
                <dd className="text-ui font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <Rule dashed />
          <p className="text-caption text-pretty text-muted-foreground">
            {noche ? 'De noche la caja usa el tema oscuro: la pantalla no deslumbra en la barra con poca luz.' : 'Al iniciar el turno de noche, la caja pasa al tema oscuro para la barra con poca luz.'}
          </p>
          <CaseButton ref={boton} busy={busy} onPointerEnter={warm} onFocus={warm} onClick={() => run(cambiar)}>
            <HugeiconsIcon icon={noche ? Sun03Icon : Moon02Icon} className="size-[18px]" />
            {esperando ? t.esperando : t.boton}
          </CaseButton>
        </div>
      </Panel>
    </EffectSection>
  )
}
