import { ArrowLeft01Icon, CheckmarkCircle02Icon, Moon02Icon, Sun03Icon } from '@hugeicons/core-free-icons'

import { turnTheme, useTheme, warmTheme, type Theme } from '@/site/theme'
import { cx } from '@/site/ui'

import { warmTurn } from '../fx'
import { PhoneFrame } from '../parts'
import { Ico, RecipeSection, useLock, wait } from './kit'
import { PATTERNS } from './meta'

// 10 · Modo noche: el tema de todo el sitio cambia con el giro de `turnTheme` (sweepPage del kit con su
// banda y sus dos paletas), que sale de la tarjeta que se tocó.

const CODE = `import { sweepFrom, sweepPage } from '@/components/liquid-glass/glass-sweep'

/** Aplica el tema: una sola función, que también guarda la preferencia. */
function aplicarTema(tema: 'light' | 'dark') {
  document.documentElement.dataset.theme = tema
  document.documentElement.style.colorScheme = tema
  localStorage.setItem('tema', tema)
}

/** Gira el tema desde el control que lo pidió. Sin giro posible, cambia al momento. */
export function cambiarTema(tema: 'light' | 'dark', control: Element) {
  const { at, keep, above } = sweepFrom(control, 'center')
  const giro = sweepPage({
    at, keep, above,
    from: 'top',                       // la banda baja desde arriba…
    colors: null,
    tune: { look: 'band', gather: 620, snap: 440, release: 220, run: 2700, soft: 1.2, dusk: 0.09 },
    work: Promise.resolve(),
    change: () => aplicarTema(tema),   // …con el tema nuevo detrás
  })
  if (!giro) aplicarTema(tema)
}

// Precalienta al acercarse: el primer giro ya no pierde cuadros.
<button onPointerEnter={(e) => warmTurn(e.currentTarget)} onClick={(e) => cambiarTema('dark', e.currentTarget)}>
  Noche
</button>`

/** Una miniatura plana de la caja en cada tema (colores fijos: se ven igual con cualquier tema). */
function Miniatura({ tema }: { tema: Theme }) {
  const noche = tema === 'dark'
  const fondo = noche ? '#03050b' : '#f6f7fb'
  const tarjeta = noche ? '#0b1120' : '#ffffff'
  const linea = noche ? '#1b2440' : '#e3e6ef'
  const texto = noche ? '#e9eefb' : '#0a0f1d'
  return (
    <span aria-hidden className="flex h-[92px] w-full flex-col gap-1.5 rounded-xl border p-2" style={{ background: fondo, borderColor: linea }}>
      <span className="h-1.5 w-1/2 rounded-full" style={{ background: texto, opacity: 0.85 }} />
      <span className="flex flex-1 flex-col gap-1 rounded-lg p-1.5" style={{ background: tarjeta }}>
        <span className="h-1 w-3/4 rounded-full" style={{ background: linea }} />
        <span className="h-1 w-1/2 rounded-full" style={{ background: linea }} />
        <span className="mt-auto h-3 w-full rounded-md" style={{ background: noche ? '#3d7bff' : '#1e5bff' }} />
      </span>
    </span>
  )
}

export function Noche() {
  const [tema] = useTheme()
  const { busy, run } = useLock()

  const elige = (t: Theme, control: HTMLElement) => {
    if (t === tema || busy) return
    void run(async () => {
      turnTheme(t, control)
      await wait(80)
    })
  }
  const calienta = (control: HTMLElement) => {
    warmTheme()
    warmTurn(control)
  }

  const opciones: { id: Theme; label: string; nota: string; icon: typeof Sun03Icon }[] = [
    { id: 'light', label: 'Claro', nota: 'Para el día y locales con mucha luz', icon: Sun03Icon },
    { id: 'dark', label: 'Noche', nota: 'Descansa la vista en el turno de la noche', icon: Moon02Icon },
  ]

  return (
    <RecipeSection
      meta={PATTERNS.noche}
      code={CODE}
      file="cambiar-tema.tsx"
      hint="Elige el tema que no está activo: cambia todo este sitio, con la banda saliendo de la tarjeta que tocaste."
    >
      <PhoneFrame label="Ajustes de apariencia de la caja" time="19:02">
        <div className="flex items-center gap-1 px-3 pb-1">
          <span aria-hidden className="grid size-8 place-items-center text-muted-foreground">
            <Ico icon={ArrowLeft01Icon} size={18} />
          </span>
          <span className="text-caption font-medium text-muted-foreground">Ajustes</span>
        </div>
        <div className="flex flex-1 flex-col gap-4 px-4 pt-2 pb-4">
          <div className="flex flex-col gap-1">
            <h3 className="text-[19px] leading-tight font-semibold tracking-[-0.01em] text-foreground">Apariencia</h3>
            <p className="text-caption text-pretty text-muted-foreground">El tema cambia para toda la caja y se recuerda en este equipo.</p>
          </div>
          <div role="group" aria-label="Tema" className="grid grid-cols-2 gap-2.5">
            {opciones.map((o) => {
              const activo = tema === o.id
              return (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={activo}
                  aria-disabled={busy || undefined}
                  onPointerEnter={(e) => calienta(e.currentTarget)}
                  onFocus={(e) => calienta(e.currentTarget)}
                  onClick={(e) => elige(o.id, e.currentTarget)}
                  className={cx(
                    'press flex flex-col gap-2.5 rounded-2xl border-2 bg-background p-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                    activo ? 'border-brand' : 'border-border hover:border-border-strong',
                  )}
                >
                  <Miniatura tema={o.id} />
                  <span className="flex items-center justify-between gap-1 px-1 pb-0.5">
                    <span className="flex items-center gap-1.5 text-caption font-semibold text-foreground">
                      <Ico icon={o.icon} size={15} />
                      {o.label}
                    </span>
                    {activo && <Ico icon={CheckmarkCircle02Icon} size={16} className="text-brand" />}
                  </span>
                </button>
              )
            })}
          </div>
          <p className="text-micro text-pretty text-muted-foreground">{opciones.find((o) => o.id === tema)?.nota}.</p>
          <div className="mt-auto flex flex-col gap-1 rounded-xl border border-border bg-background px-3 py-2.5">
            <span className="text-micro font-semibold text-foreground">Sin fogonazo</span>
            <span className="text-micro text-pretty text-muted-foreground">El cambio baja como una banda desde arriba: frente al mostrador, nadie ve un destello.</span>
          </div>
        </div>
      </PhoneFrame>
    </RecipeSection>
  )
}
