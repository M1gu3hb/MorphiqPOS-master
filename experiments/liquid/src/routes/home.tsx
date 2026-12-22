import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowRight02Icon } from '@hugeicons/core-free-icons'
import { Suspense, use, useEffect, useRef, type ReactNode } from 'react'

import { GlassSlideToConfirm } from '../components/liquid-glass'
import { SWEEP, pullPage, sweepFrom, sweepPage } from '../components/liquid-glass/glass-sweep'
import { CATALOG } from '../docs/catalog'
import { DEMOS, DemoBoundary } from '../docs/demos'
import { FrameSection, Stage, at, column } from '../site/chrome'
import { LANDING_TURN } from '../site/landing-turn'
import { cached } from '../site/load'
import { Link, commit, hrefOf, preload } from '../site/router'

const HIGHLIGHTS = [
  {
    demo: 'glass-action-button-basic',
    title: 'Enviar y que estalle',
    body: 'La página se inclina hacia el botón mientras la acción corre, recibe el golpe al terminar y un anillo de color sale desde el botón por toda la pantalla.',
    href: 'action-button',
  },
  {
    demo: 'glass-toast-basic',
    title: 'Avisos que llegan de verdad',
    body: 'La página se hunde hacia la esquina donde va a aparecer el aviso, el aviso sale de ahí y una onda recorre la pantalla cuando la página se suelta.',
    href: 'toast',
  },
] as const

const ORIGINALS = [
  { key: 'efectos', tag: 'Pantalla', title: 'Efectos de pantalla', body: 'Ondas, sacudidas, gotas que viajan, escáner y giros: la pantalla entera reacciona a lo que pasa.' },
  { key: 'pos', tag: 'Punto de venta', title: 'POS líquido', body: 'Agregar al carrito, cobrar deslizando, pago aprobado o rechazado: cada momento con su reacción.' },
  { key: 'crm', tag: 'CRM', title: 'CRM con pulso', body: 'Pipeline, prospectos nuevos que llegan, tratos ganados que celebran y búsqueda que responde.' },
  { key: 'patrones', tag: 'Apps', title: 'Patrones de app', body: 'Guardar, deshacer, borrar con confirmación, errores de formulario y estados sin conexión.' },
] as const

function LiveDemo({ id }: { id: string }) {
  const { Component } = use(cached(`demo:${id}`, DEMOS[id]))
  return <Component />
}

function Section({ eyebrow, title, lead, children, id }: { eyebrow: string; title: ReactNode; lead?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <FrameSection id={id} inner="px-5 py-20 sm:px-10 md:py-28">
      <div className="mb-12 flex max-w-[46rem] flex-col gap-4">
        <p className="font-mono text-caption tracking-[0.18em] text-cyan uppercase">{eyebrow}</p>
        <h2 className="font-display text-[26px] leading-[1.15] tracking-[-0.01em] text-balance text-foreground sm:text-[34px]">{title}</h2>
        {lead && <p className="text-lead text-pretty text-muted-foreground">{lead}</p>}
      </div>
      {children}
    </FrameSection>
  )
}

export default function Home() {
  // El deslizador es la única llamada a la acción: la página se inclina hacia él mientras se arrastra; el
  // catálogo se carga mientras la página se hunde más; luego la palomita, un anillo de color desde donde
  // terminó y el catálogo ya está detrás (glass-sweep.ts del kit, con los valores de esta portada).
  const slide = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const pill = slide.current?.querySelector('[role="slider"]')
    if (pill) return pullPage(pill, LANDING_TURN.from)
  }, [])
  const open = async () => {
    const to = hrefOf('componentes')
    const loaded = preload('componentes').catch(() => {})
    const pill = slide.current?.querySelector('[role="slider"]')
    if (pill) {
      const work = Promise.all([loaded, new Promise((leaned) => window.setTimeout(leaned, SWEEP.gather))])
      if (sweepPage({ ...sweepFrom(pill, LANDING_TURN.from), under: null, colors: LANDING_TURN.colors, tune: LANDING_TURN.tune, work, change: () => commit(to) })) return work
    }
    // Sin giro (movimiento reducido, sin WebGL, sin transiciones de vista): la palomita un compás y la página cambia.
    await loaded
    window.setTimeout(() => commit(to), 520)
  }

  return (
    <div className="-mt-16">
      {/* ── Portada: una promesa y el vidrio ── */}
      <section className="relative overflow-hidden">
        <div className={`${column} bg-background`}>
          <div className="relative flex min-h-[max(600px,100svh)] flex-col items-center justify-center px-4 pt-28 pb-20 text-center sm:px-5 sm:pt-32 sm:pb-24">
            <p className="enter font-mono text-caption tracking-[0.24em] text-cyan uppercase" style={at(0.2, '12px')}>
              Morphiq Lab · Experimento 002
            </p>
            <h1 className="mt-6 font-display text-[40px] leading-[1.02] tracking-[-0.015em] text-balance text-foreground sm:text-[clamp(44px,7vw,96px)]">
              <span className="enter -m-6 block p-6" style={at(0.4)}>
                Liquid Animations
              </span>
            </h1>
            <p className="enter mt-6 max-w-[44ch] text-lead leading-relaxed text-balance text-muted-foreground sm:text-[19px]" style={at(0.6, '12px')}>
              Vidrio líquido con refracción real. Interfaces que no sólo responden en el botón: reacciona la pantalla entera.
            </p>
            {/* El único vidrio de la portada, directo sobre la página: deslízalo y se abre el catálogo. */}
            <div ref={slide} className="enter mt-12 flex w-full justify-center" style={at(0.75, '12px')}>
              {/* Espacio para la sombra de la perilla: la página se inclina alrededor de esta caja, no sólo del riel. */}
              <div data-sweep-keep="" className="-mx-20 -mt-8 -mb-28 box-content w-full max-w-sm rounded-[80px] px-20 pt-8 pb-28">
                <GlassSlideToConfirm size="xl" fill={false} pendingLabel="Abriendo" successLabel="Abriendo" onConfirm={open}>
                  Desliza para entrar
                </GlassSlideToConfirm>
              </div>
            </div>
            <p className="enter-fade mt-6 font-mono text-micro tracking-[0.14em] text-faint uppercase" style={at(1.2)}>
              WebGL2 · {CATALOG.length} componentes · efectos de pantalla completa
            </p>
          </div>
        </div>
      </section>

      {/* ── Lo que más se siente: la pantalla entera reacciona ── */}
      <Section
        eyebrow="La pantalla reacciona"
        title="Animaciones que deforman toda la pantalla"
        lead="No es un hover en un botón: la página completa se inclina, recibe el golpe y deja pasar una ola. Pruébalas aquí mismo."
      >
        <div className="grid gap-3 lg:grid-cols-2">
          {HIGHLIGHTS.map((h) => (
            <article key={h.demo} className="flex min-w-0 flex-col overflow-hidden rounded-[28px] bg-stage">
              <Stage className="min-h-[380px] px-5 pt-10 pb-4">
                <DemoBoundary brief>
                  <Suspense fallback={null}>
                    <LiveDemo id={h.demo} />
                  </Suspense>
                </DemoBoundary>
              </Stage>
              <Link to={hrefOf(h.href)} className="group/link flex items-end justify-between gap-6 px-7 pt-2 pb-6">
                <span className="flex flex-col gap-1">
                  <span className="text-[19px] leading-tight font-semibold tracking-[-0.02em] text-foreground">{h.title}</span>
                  <span className="max-w-[48ch] text-body-sm leading-snug text-muted-foreground">{h.body}</span>
                </span>
                <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-foreground/[0.06] text-foreground transition-[background-color,translate] duration-150 group-hover/link:bg-foreground/[0.11] motion-safe:group-hover/link:translate-x-0.5">
                  <HugeiconsIcon icon={ArrowRight02Icon} className="size-4" />
                </span>
              </Link>
            </article>
          ))}
        </div>
      </Section>

      {/* ── Morphiq Originals ── */}
      <Section
        eyebrow="Morphiq Originals"
        title="Ideas propias sobre el mismo motor"
        lead="Lo que el kit original no trae: efectos de pantalla nuevos y pantallas completas para punto de venta, CRM y apps, hechos con las mismas piezas."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {ORIGINALS.map((o, i) => (
            <Link key={o.key} to={hrefOf(o.key)} className="group flex min-h-[200px] flex-col justify-between gap-6 rounded-[24px] border border-border bg-surface p-7 transition-colors hover:bg-muted">
              <span className="flex items-center justify-between font-mono text-micro tracking-[0.16em] text-muted-foreground uppercase">
                <span>{o.tag}</span>
                <span>0{i + 1}</span>
              </span>
              <span className="flex flex-col gap-2">
                <span className="font-display text-[20px] leading-tight text-foreground">{o.title}</span>
                <span className="max-w-[44ch] text-body-sm text-muted-foreground">{o.body}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-ui font-medium text-cyan">
                Abrir
                <HugeiconsIcon icon={ArrowRight02Icon} className="size-3.5 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </Section>

      {/* ── El juego completo como una línea de nombres ── */}
      <Section eyebrow="El kit completo" title="Todos los componentes del repositorio" lead="Cada uno hace una sola cosa que ningún otro hace. Cada página trae todas sus demos, su código y sus props.">
        <ul className="flex max-w-[56rem] flex-wrap gap-x-5 gap-y-3 text-body text-muted-foreground">
          {CATALOG.map((p) => (
            <li key={p.slug}>
              <Link to={hrefOf(p.slug)} className="transition-colors duration-150 hover:text-foreground">
                {p.title}
                <span className="ml-1.5 font-mono text-micro text-faint">{p.verb}</span>
              </Link>
            </li>
          ))}
          <li>
            <Link to={hrefOf('componentes')} className="group inline-flex items-center gap-1 text-foreground">
              Ver todos en vivo
              <HugeiconsIcon icon={ArrowRight02Icon} aria-hidden className="size-4 motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover:translate-x-0.5" />
            </Link>
          </li>
        </ul>
        <div className="mt-14 flex flex-wrap items-center gap-3">
          <Link to={hrefOf('labs')} className="press inline-flex h-10 items-center gap-2 rounded-xl border border-border-strong px-4 text-body-sm font-medium text-foreground hover:bg-muted">
            Laboratorios de afinación
            <HugeiconsIcon icon={ArrowRight02Icon} className="size-4" />
          </Link>
          <span className="text-body-sm text-muted-foreground">Los mismos bancos de prueba con perillas que usó el autor para afinar cada movimiento.</span>
        </div>
      </Section>
    </div>
  )
}
