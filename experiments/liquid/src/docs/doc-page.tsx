import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowLeft02Icon, ArrowRight02Icon, ArrowUp02Icon, ArrowUpRight01Icon, CheckIcon, MinusIcon, UnfoldMoreIcon } from '@hugeicons/core-free-icons'
import { Suspense, use, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { Switch } from '../components/liquid-glass/controls/Switch'
import { setGlassTempo } from '../components/liquid-glass/engine'
import { useGlassTempo } from '../components/liquid-glass/glass-layer'
import { CodeBlock, InstallCommand } from '../site/code'
import { Inline, Stage, column } from '../site/chrome'
import { cached } from '../site/load'
import { Link, hrefOf, keyOf, navigate, usePath } from '../site/router'
import { TextTabs, cx } from '../site/ui'
import { CATALOG, PAGES, RESOURCES, type PageMeta } from './catalog'
import { DEMOS, DemoBoundary } from './demos'
import type { Block, DocPage, PropRow } from './types'

// La página de un componente: el renderizador de bloques del sitio de Liquid Glass UI, en español y sin
// esconder nada (el sitio original oculta por ahora sus secciones de ejemplos; aquí se ven todas).

export const REPO_URL = 'https://github.com/bilalgursen/liquid-glass'

/** Id de un encabezado: el texto en minúsculas, sin acentos ni signos. */
export const anchor = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

// ── Barra lateral ──

const row = (on: boolean) =>
  `relative flex h-8 items-center gap-2 rounded-lg pr-2 pl-3 transition-colors duration-150 focus-visible:outline-offset-[-2px] ${
    on ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
  }`

export function DocsSidebar() {
  const key = keyOf(usePath())
  return (
    <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-[248px] shrink-0 flex-col py-8 pr-4 pl-4 lg:flex">
      <nav aria-label="Documentación" className="flex min-h-0 flex-1 flex-col gap-7 overflow-y-auto overscroll-contain text-ui [scrollbar-width:thin]">
        <div className="flex flex-col gap-0.5">
          <Link to={hrefOf('componentes')} className={row(key === 'componentes')}>
            Todos los componentes
          </Link>
          {RESOURCES.map((p) => (
            <Link key={p.slug} to={hrefOf(p.slug)} aria-current={key === p.slug ? 'page' : undefined} className={row(key === p.slug)}>
              {p.title}
            </Link>
          ))}
        </div>
        <div className="flex flex-col gap-0.5">
          <p className="pb-2 pl-3 text-caption font-medium text-muted-foreground">Componentes</p>
          {CATALOG.map((p) => (
            <Link key={p.slug} to={hrefOf(p.slug)} aria-current={key === p.slug ? 'page' : undefined} className={row(key === p.slug)}>
              <span className="truncate">{p.title}</span>
              {p.verb && <span className="ml-auto font-mono text-micro text-faint">{p.verb}</span>}
            </Link>
          ))}
        </div>
      </nav>
    </aside>
  )
}

/** En pantallas sin barra lateral: un selector fijo bajo la cabecera para saltar a cualquier página. */
function DocsMobileNav() {
  const key = keyOf(usePath())
  return (
    <div className="sticky top-16 z-30 -mx-4 border-b border-rail bg-background px-4 py-2.5 sm:-mx-6 sm:px-6 lg:hidden">
      <label className="relative flex items-center">
        <span className="sr-only">Ir a otra página de la documentación</span>
        <select
          value={key}
          onChange={(e) => void navigate(hrefOf(e.target.value))}
          className="h-10 w-full appearance-none rounded-xl border border-border bg-surface pr-10 pl-3.5 text-body-sm font-medium text-foreground outline-none focus-visible:border-ring"
        >
          <option value="componentes">Todos los componentes</option>
          {PAGES.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.verb ? `${p.title} · ${p.verb}` : p.title}
            </option>
          ))}
        </select>
        <HugeiconsIcon icon={UnfoldMoreIcon} aria-hidden className="pointer-events-none absolute right-3 size-4 text-muted-foreground" />
      </label>
    </div>
  )
}

/** Barra lateral + página: el marco de toda la documentación. */
export function DocsShell({ children }: { children: ReactNode }) {
  return (
    <div className={`${column} flex min-h-[calc(100dvh-4rem)] gap-10 px-4 sm:px-6 lg:pl-0 xl:gap-14`}>
      <DocsSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <DocsMobileNav />
        {children}
      </div>
    </div>
  )
}

// ── Demos ──

/** El Switch del propio kit para el `tempo` del kit (apagado: normal; encendido: rápido, en naranja). */
function TempoSwitch() {
  const tempo = useGlassTempo()
  useEffect(() => () => setGlassTempo('default'), [])
  return (
    <div title="Los tiempos de Emil Kowalski: más cortos y directos" className="flex items-center pr-1">
      <Switch size="sm" color="#ff9500" label="Rápido" checked={tempo === 'quick'} onChange={(on) => setGlassTempo(on ? 'quick' : 'default')} />
    </div>
  )
}

/** El código de una demo como queda con «Rápido»: `tempo="quick"` en el primer componente de vidrio. */
const quickSource = (source: string) => {
  const body = source.indexOf('export default function')
  return source.slice(0, body) + source.slice(body).replace(/<Glass[A-Za-z]+/, '$& tempo="quick"')
}

function DemoBody({ id }: { id: string }) {
  const load = DEMOS[id]
  if (!load) throw new Error(`No existe la demo «${id}»`)
  const { Component } = use(cached(`demo:${id}`, load))
  return <Component />
}

function DemoSource({ id, quick }: { id: string; quick: boolean }) {
  const { source } = use(cached(`demo:${id}`, DEMOS[id]))
  return <CodeBlock code={quick ? quickSource(source) : source} bare />
}

/** Una demo en vivo con «Vista previa / Código». La vista previa sigue montada al ver el código. */
export function Preview({ id, title, tempo = false, className = '', stage = '' }: { id: string; title?: string; tempo?: boolean; className?: string; stage?: string }) {
  const [tab, setTab] = useState<'preview' | 'code'>('preview')
  const quick = useGlassTempo() === 'quick' && tempo
  return (
    <div className={cx('overflow-hidden rounded-2xl border border-border bg-background', className)}>
      <div className="flex h-11 items-center gap-1 border-b border-border px-2">
        <TextTabs
          label={title ?? 'Ejemplo'}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'preview', label: 'Vista previa' },
            { value: 'code', label: 'Código' },
          ]}
        />
        <span className={cx('ml-auto truncate pr-2 font-mono text-micro text-muted-foreground', tempo && 'max-sm:hidden')}>{id}.tsx</span>
        {tempo && (
          <div className="max-sm:ml-auto">
            <TempoSwitch />
          </div>
        )}
      </div>
      <DemoBoundary>
        <div className={tab === 'preview' ? '' : 'hidden'}>
          {/* Una demo marcada data-bleed va de un lado a otro del escenario: sin relleno a los lados. */}
          <Stage className={cx('min-h-[340px] p-6 sm:p-12 has-[>[data-bleed]]:px-0!', stage)}>
            <Suspense fallback={<span className="font-mono text-caption text-faint">Cargando…</span>}>
              <DemoBody id={id} />
            </Suspense>
          </Stage>
        </div>
        {tab === 'code' && (
          <Suspense fallback={<p className="p-4 font-mono text-caption text-faint">Cargando…</p>}>
            <DemoSource id={id} quick={quick} />
          </Suspense>
        )}
      </DemoBoundary>
    </div>
  )
}

// ── Bloques ──

function When({ use: good, avoid }: { use: string[]; avoid: string[] }) {
  const col = (title: string, items: string[], ok: boolean) => (
    <div className="flex flex-col gap-3 bg-background p-5">
      <p className="text-ui font-medium text-foreground">{title}</p>
      <ul className="flex flex-col gap-2.5">
        {items.map((i, n) => (
          <li key={n} className="flex gap-2.5 text-body-sm leading-relaxed text-muted-foreground">
            {ok ? <HugeiconsIcon icon={CheckIcon} aria-hidden className="mt-1 size-3.5 shrink-0 text-ok" /> : <HugeiconsIcon icon={MinusIcon} aria-hidden className="mt-1 size-3.5 shrink-0 text-faint" />}
            <span>
              <Inline text={i} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
  return (
    <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2">
      {col('Úsalo para', good, true)}
      {col('No lo uses para', avoid, false)}
    </div>
  )
}

export function PropsTable({ rows }: { rows: PropRow[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[560px] text-left text-ui">
        <thead className="border-b border-border bg-muted/50 text-caption text-muted-foreground">
          <tr>
            <th className="w-[38%] px-4 py-2.5 font-medium">Prop</th>
            <th className="w-[32%] px-4 py-2.5 font-medium">Tipo</th>
            <th className="px-4 py-2.5 font-medium">Por defecto</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className="border-b border-border align-top last:border-0">
              <td className="px-4 py-3">
                <code className="font-mono text-ui font-medium text-foreground">{r.name}</code>
                <p className="mt-1 leading-relaxed text-muted-foreground">
                  <Inline text={r.description} />
                </p>
              </td>
              <td className="px-4 py-3 font-mono text-caption text-(--tok-tag) [overflow-wrap:anywhere]">{r.type}</td>
              <td className="px-4 py-3 font-mono text-caption text-muted-foreground [overflow-wrap:anywhere]">{r.default ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const h2 = 'scroll-mt-24 pt-10 text-title font-semibold tracking-[-0.02em] text-foreground'

function Install({ item }: { item: string }) {
  return (
    <div className="flex flex-col gap-3">
      <InstallCommand item={item} />
      <p className="text-ui text-muted-foreground">
        Usa React 19 y Tailwind CSS v4 con el alias <code className="font-mono">@/</code> apuntando a <code className="font-mono">src/</code>.
      </p>
      <details className="text-ui text-muted-foreground">
        <summary className="cursor-pointer hover:text-foreground">Copiar el kit completo y usar las demos</summary>
        <p className="my-3">
          Copia la{' '}
          <a href={`${REPO_URL}/tree/eb79ea7/src/components/liquid-glass`} className="underline underline-offset-4" target="_blank" rel="noreferrer">
            carpeta liquid-glass
          </a>{' '}
          de <code className="font-mono wrap-anywhere">experiments/liquid/src/components/</code> a <code className="font-mono">src/components/</code>.
          Instala las dependencias y pega el ejemplo de la pestaña Código en un archivo TSX de cliente.
        </p>
        <CodeBlock title="Kit y ejemplos" code="npm install @ui-sdk/core@0.1.0-beta.13 @ui-sdk/react@0.1.0-beta.13 @hugeicons/react @hugeicons/core-free-icons @number-flow/react" />
      </details>
    </div>
  )
}

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case 'p':
      return (
        <p className="text-body text-muted-foreground">
          <Inline text={block.text} />
        </p>
      )
    case 'h':
      return (
        <h2 id={anchor(block.text)} className={h2}>
          {block.text}
        </h2>
      )
    case 'list':
      return (
        <ul className="flex list-disc flex-col gap-2 pl-5 text-body text-muted-foreground marker:text-border-strong">
          {block.items.map((i, n) => (
            <li key={n}>
              <Inline text={i} />
            </li>
          ))}
        </ul>
      )
    case 'note':
      return (
        <p className="mt-4 border-l-2 border-border-strong pl-4 text-ui leading-relaxed text-muted-foreground">
          <Inline text={block.text} />
        </p>
      )
    case 'demo':
      return (
        <figure className="flex flex-col gap-3">
          {block.title && <figcaption className="text-body-sm font-medium text-foreground">{block.title}</figcaption>}
          <Preview id={block.id} title={block.title} />
        </figure>
      )
    case 'code':
      return <CodeBlock code={block.code} title={block.title} />
    case 'install':
      return (
        <>
          <h2 id="instalacion" className={h2}>
            Instalación
          </h2>
          <Install item={block.item} />
        </>
      )
    case 'when':
      return <When use={block.use} avoid={block.avoid} />
    case 'props':
      return <PropsTable rows={block.rows} />
  }
}

// ── Índice de la página ──

function tocOf(page: DocPage) {
  return page.blocks.flatMap((b) => (b.type === 'h' ? [{ id: anchor(b.text), label: b.text }] : b.type === 'install' ? [{ id: 'instalacion', label: 'Instalación' }] : []))
}

/** «En esta página»: una marca se desliza por el riel hasta la sección a la vista. */
export function Toc({ items }: { items: { id: string; label: string }[] }) {
  const [active, setActive] = useState<string | null>(null)
  const [mark, setMark] = useState<{ y: number; h: number } | null>(null)
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e)
    if (!els.length) return
    setActive((a) => a ?? els[0].id)
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (hit) setActive(hit.target.id)
      },
      { rootMargin: '-88px 0px -60% 0px' },
    )
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  }, [items])
  useLayoutEffect(() => {
    const a = list.current?.querySelector<HTMLElement>(`[data-toc="${active}"]`)
    setMark(a ? { y: a.offsetTop, h: a.offsetHeight } : null)
  }, [active, items])
  if (items.length < 2) return null
  return (
    <aside className="sticky top-16 -mx-1 hidden h-fit max-h-[calc(100dvh-4rem)] w-[208px] shrink-0 overflow-y-auto overscroll-contain px-1 py-10 md:py-14 xl:block">
      <p className="pb-3 text-caption font-medium text-faint">En esta página</p>
      <ul ref={list} className="relative flex flex-col border-l border-border text-ui">
        {mark && (
          <span
            aria-hidden
            className="absolute -left-px w-px bg-foreground transition-[translate,height] duration-200 ease-(--ease-out) motion-reduce:transition-none"
            style={{ translate: `0 ${mark.y}px`, height: mark.h, top: 0 }}
          />
        )}
        {items.map((i) => (
          <li key={i.id}>
            <a
              href={`#${i.id}`}
              data-toc={i.id}
              aria-current={active === i.id ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault()
                document.getElementById(i.id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
                history.replaceState(history.state, '', `#${i.id}`)
              }}
              className={`block py-1 pl-3 transition-colors duration-150 ${active === i.id ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {i.label}
            </a>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        className="mt-5 inline-flex items-center gap-1.5 text-caption text-faint transition-colors hover:text-foreground"
      >
        <HugeiconsIcon icon={ArrowUp02Icon} aria-hidden className="size-3" />
        Volver arriba
      </button>
    </aside>
  )
}

// ── Artículo ──

const meta = 'press inline-flex h-7 items-center gap-1.5 rounded-lg border border-border px-2.5 text-caption text-muted-foreground hover:text-foreground'
const sourceOf = (page: PageMeta) => (page.slug === 'sweep' ? 'glass-sweep.ts' : page.slug === 'slider' ? 'controls/RangeSlider.tsx' : page.slug === 'switch' ? 'controls/Switch.tsx' : page.slug === 'checkbox' ? 'controls/Checkbox.tsx' : page.slug === 'toast' ? 'glass-toast.tsx' : `glass-${page.slug}.tsx`)

export function DocArticle({ page }: { page: DocPage }) {
  const pages = page.name ? CATALOG : RESOURCES
  const i = pages.findIndex((p) => p.slug === page.slug)
  const prev = pages[i - 1]
  const next = pages[i + 1]
  const toc = useMemo(() => tocOf(page), [page])
  return (
    <div className="flex min-w-0 flex-1 gap-12">
      <article className="mx-auto flex w-full max-w-[760px] min-w-0 flex-col gap-5 py-10 md:py-14">
        <header className="flex flex-col gap-3 pb-3">
          <div className="flex items-center justify-between gap-4">
            <p className="flex items-center gap-2 font-mono text-caption text-faint">
              {page.name ? 'Componentes' : 'Liquid Animations'}
              {page.verb && (
                <>
                  <span aria-hidden>·</span>
                  <span className="text-cyan">{page.verb}</span>
                </>
              )}
            </p>
            <div className="flex items-center gap-1.5">
              {prev && (
                <Link to={hrefOf(prev.slug)} aria-label={`Anterior: ${prev.title}`} className={cx(meta, 'w-7 justify-center px-0')}>
                  <HugeiconsIcon icon={ArrowLeft02Icon} aria-hidden className="size-3.5" />
                </Link>
              )}
              {next && (
                <Link to={hrefOf(next.slug)} aria-label={`Siguiente: ${next.title}`} className={cx(meta, 'w-7 justify-center px-0')}>
                  <HugeiconsIcon icon={ArrowRight02Icon} aria-hidden className="size-3.5" />
                </Link>
              )}
            </div>
          </div>
          <h1 className="flex flex-wrap items-center gap-3 font-display text-[30px] leading-[1.1] tracking-[-0.01em] text-foreground sm:text-[36px]">{page.title}</h1>
          <p className="max-w-[60ch] text-lead text-muted-foreground">{page.description}</p>
          {page.name && (
            <div className="flex flex-wrap gap-2 pt-1">
              <span className={cx(meta, 'font-mono text-foreground')}>{page.name}</span>
              {page.sdk && <span className={meta}>Necesita @ui-sdk/core y @ui-sdk/react</span>}
              <a href={`${REPO_URL}/blob/main/src/components/liquid-glass/${sourceOf(page)}`} target="_blank" rel="noreferrer" className={meta}>
                Código original
                <HugeiconsIcon icon={ArrowUpRight01Icon} aria-hidden className="size-3" />
              </a>
            </div>
          )}
        </header>
        {page.hero && <Preview id={page.hero} tempo={page.tempo} />}
        {page.blocks.map((b, k) => (
          <BlockView key={k} block={b} />
        ))}
        <nav aria-label="Paginación" className="mt-7 grid grid-cols-2 gap-3 text-ui">
          {prev ? (
            <Link to={hrefOf(prev.slug)} className="flex flex-col gap-1 rounded-xl border border-border p-4 transition-colors hover:bg-muted">
              <span className="flex items-center gap-1 text-muted-foreground">
                <HugeiconsIcon icon={ArrowLeft02Icon} aria-hidden className="size-3.5" />
                Anterior
              </span>
              <span className="font-medium text-foreground">{prev.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link to={hrefOf(next.slug)} className="flex flex-col items-end gap-1 rounded-xl border border-border p-4 text-right transition-colors hover:bg-muted">
              <span className="flex items-center gap-1 text-muted-foreground">
                Siguiente
                <HugeiconsIcon icon={ArrowRight02Icon} aria-hidden className="size-3.5" />
              </span>
              <span className="font-medium text-foreground">{next.title}</span>
            </Link>
          )}
        </nav>
      </article>
      <Toc items={toc} />
    </div>
  )
}
