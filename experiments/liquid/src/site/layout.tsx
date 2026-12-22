import { HugeiconsIcon } from '@hugeicons/react'
import { Cancel01Icon, Menu01Icon, Moon02Icon, Sun03Icon } from '@hugeicons/core-free-icons'
import { useCallback, useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'

import { CATALOG, RESOURCES } from '../docs/catalog'
import { column } from './chrome'
import { Link, hrefOf, keyOf, usePath } from './router'
import { ROUTES, type Section } from './routes'
import { turnTheme, useTheme, warmTheme } from './theme'
import { cx } from './ui'

// La cabecera y el pie de /liquid. Planos a propósito: el vidrio vive en las demos y en los momentos que
// lo merecen (el interruptor de tema gira la página entera, como en el sitio original). Del original vienen
// sus movimientos: el dock con una píldora que se desliza entre secciones,
// la cabecera transparente sobre la portada que se vuelve esmerilada al bajar, y la hoja del teléfono que cae.

export const NAV: { key: string; label: string; section: Section }[] = [
  { key: 'componentes', label: 'Componentes', section: 'docs' },
  { key: 'efectos', label: 'Efectos', section: 'originals' },
  { key: 'pos', label: 'POS', section: 'originals' },
  { key: 'crm', label: 'CRM', section: 'originals' },
  { key: 'patrones', label: 'Patrones', section: 'originals' },
  { key: 'labs', label: 'Labs', section: 'labs' },
]

function sectionOf(key: string): string | null {
  const route = ROUTES[key]
  if (!route) return null
  if (route.section === 'docs') return 'componentes'
  if (route.section === 'labs') return 'labs'
  if (route.section === 'originals') return key
  return null
}

/** Mantiene algo en la página mientras anima su salida: true desde que se abre hasta `ms` después de cerrarse. */
function usePresence(open: boolean, ms: number) {
  const [present, setPresent] = useState(open)
  if (open && !present) setPresent(true)
  useEffect(() => {
    if (open) return
    const id = window.setTimeout(() => setPresent(false), ms)
    return () => window.clearTimeout(id)
  }, [open, ms])
  return open || present
}

function ThemeSwitch() {
  const [theme] = useTheme()
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      aria-label={next === 'dark' ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'}
      title={next === 'dark' ? 'Tema oscuro' : 'Tema claro'}
      onPointerEnter={warmTheme}
      onFocus={warmTheme}
      onClick={(e) => turnTheme(next, e.currentTarget)}
      className="press grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      <HugeiconsIcon icon={theme === 'dark' ? Sun03Icon : Moon02Icon} className="size-[18px]" />
    </button>
  )
}

// ── Dock ──

/** Dónde está la píldora; null hasta que el puntero o el foco llegan al dock. */
type Hl = { x: number; w: number; instant: boolean }

const dockItem = 'press relative z-10 flex h-8 cursor-pointer items-center gap-1 rounded-full px-3.5 text-ui whitespace-nowrap'
const tone = (on: boolean) => (on ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground')

/** El elemento con foco de teclado (:focus-visible) dentro de `root`, o null: el foco de un clic o un toque no cuenta. */
function keyboardFocusIn(root: Element | null) {
  const el = document.activeElement
  return el instanceof HTMLElement && !!root?.contains(el) && el.matches(':focus-visible') ? el : null
}

/**
 * Las secciones en una píldora, con un resaltado que se desliza a la que está bajo el puntero o con el foco de
 * teclado (salta sin animar si estaba oculto; al salir el puntero vuelve a la que tiene el foco).
 */
function Dock({ section, path }: { section: string | null; path: string }) {
  const [hl, setHl] = useState<Hl | null>(null)
  const [pointerIn, setPointerIn] = useState(false)
  const [focusIn, setFocusIn] = useState(false)
  const nav = useRef<HTMLElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const tracked = useRef<HTMLElement | null>(null)
  const shown = !!hl && (pointerIn || focusIn)
  const shownRef = useRef(shown)
  shownRef.current = shown

  // Los elementos se posicionan contra la lista, así que offsetLeft es a donde se desliza.
  const moveTo = useCallback((el: HTMLElement | null | undefined) => {
    if (!el) return
    tracked.current = el
    setHl({ x: el.offsetLeft, w: el.offsetWidth, instant: !shownRef.current })
  }, [])
  const follow = {
    onPointerEnter: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse') moveTo(e.currentTarget)
    },
    onFocus: (e: FocusEvent<HTMLElement>) => moveTo(e.currentTarget),
  }

  // Si un elemento cambia de ancho (la sección nueva pasa a negritas, llega la fuente), la píldora se vuelve a medir.
  useEffect(() => {
    const ul = list.current
    if (!ul || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      const el = tracked.current
      if (!el?.isConnected) return
      setHl((h) => (h && (h.x !== el.offsetLeft || h.w !== el.offsetWidth) ? { ...h, x: el.offsetLeft, w: el.offsetWidth } : h))
    })
    ul.querySelectorAll('[data-dock]').forEach((el) => ro.observe(el))
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    setFocusIn(!!keyboardFocusIn(nav.current))
  }, [path])
  // ← → Inicio Fin entre los elementos del dock.
  const onListKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-dock]')]
    const i = items.indexOf(e.target as HTMLElement)
    if (i < 0) return
    const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : null
    if (to === null) return
    e.preventDefault()
    items[Math.max(0, Math.min(items.length - 1, to))]?.focus()
  }

  return (
    <nav
      ref={nav}
      aria-label="Secciones"
      onFocus={(e) => setFocusIn((e.target as HTMLElement).matches(':focus-visible'))}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setFocusIn(false)
      }}
    >
      <ul
        ref={list}
        onPointerEnter={() => setPointerIn(true)}
        onPointerLeave={() => {
          setPointerIn(false)
          moveTo(keyboardFocusIn(nav.current))
        }}
        onKeyDown={onListKey}
        className="relative flex list-none items-center rounded-full border border-border bg-surface/70 p-1 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
      >
        <li
          aria-hidden
          role="presentation"
          className={cx(
            'pointer-events-none absolute inset-y-1 left-0 rounded-full bg-muted shadow-[inset_0_0_0_1px_var(--border)] motion-reduce:transition-opacity',
            hl?.instant ? 'transition-opacity duration-150' : 'transition-[translate,width,opacity] duration-[220ms,220ms,150ms] ease-(--ease-drawer)',
          )}
          style={{ translate: `${hl?.x ?? 0}px 0`, width: hl?.w ?? 0, opacity: shown ? 1 : 0 }}
        />
        {NAV.map((n) => (
          <li key={n.key}>
            <Link
              to={hrefOf(n.key)}
              data-dock=""
              aria-current={keyOf(path) === n.key ? 'page' : section === n.key ? 'true' : undefined}
              {...follow}
              className={cx(dockItem, tone(section === n.key))}
            >
              {n.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

// ── Teléfono ──

const row =
  'flex h-11 items-center justify-between gap-3 rounded-lg px-3 text-body text-foreground transition-colors duration-150 hover:bg-muted aria-[current]:bg-muted aria-[current]:font-medium'
const group = 'px-3 pb-2 text-caption font-medium text-muted-foreground'

/**
 * La hoja del teléfono: cubre la pantalla bajo la cabecera, cae 12 px con desenfoque y sube al cerrarse. Cada
 * enlace la cierra al usarse, también el de la página actual (como el SheetClose del original); mientras se va,
 * es inerte.
 */
function Sheet({ id, open, present, section, path, sheetRef, onPick }: { id: string; open: boolean; present: boolean; section: string | null; path: string; sheetRef: RefObject<HTMLDivElement | null>; onPick: () => void }) {
  if (!present) return null
  const here = keyOf(path)
  const mark = (key: string, inSection = false) => (here === key ? 'page' : inSection ? 'true' : undefined)
  return (
    <div
      ref={sheetRef}
      id={id}
      data-state={open ? 'open' : 'closed'}
      inert={!open}
      className="menu-sheet fixed inset-x-0 top-[calc(4rem+1px)] bottom-0 overflow-y-auto overscroll-contain bg-background lg:hidden"
    >
      <nav
        aria-label="Menú"
        // Un enlace que navega aquí mismo (Link evita la recarga) cierra la hoja; uno con Ctrl o ⌘ abre otra pestaña y la deja.
        onClick={(e) => {
          if (e.defaultPrevented && (e.target as Element).closest('a')) onPick()
        }}
        className={`${column} flex min-h-full flex-col gap-7 px-4 pt-6 pb-10`}
      >
        <div className="flex flex-col">
          <p className={group}>Secciones</p>
          {NAV.map((n) => (
            <Link key={n.key} to={hrefOf(n.key)} aria-current={mark(n.key, section === n.key)} className={row}>
              {n.label}
            </Link>
          ))}
        </div>
        <div className="flex flex-col">
          {RESOURCES.map((p) => (
            <Link key={p.slug} to={hrefOf(p.slug)} aria-current={mark(p.slug)} className={row}>
              {p.title}
            </Link>
          ))}
        </div>
        <div className="flex flex-col">
          <p className={group}>Componentes</p>
          {CATALOG.map((p) => (
            <Link key={p.slug} to={hrefOf(p.slug)} aria-current={mark(p.slug)} className={row}>
              {p.title}
              <span className="font-mono text-micro text-faint">{p.verb}</span>
            </Link>
          ))}
        </div>
      </nav>
    </div>
  )
}

// ── Cabecera ──

export function Header() {
  const path = usePath()
  const key = keyOf(path)
  const section = sectionOf(key)
  const home = key === ''
  const [open, setOpen] = useState(false)
  const present = usePresence(open, 180)
  const sheetId = useId()
  const menu = useRef<HTMLButtonElement>(null)
  const dock = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  // Si el último foco estuvo en la hoja o en «Abrir menú»: al ensanchar, ese botón se oculta y el foco se iría a <body>.
  const hadFocus = useRef(false)

  // Transparente sobre la portada; un material en cuanto la página pasa por debajo.
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8)
    on()
    addEventListener('scroll', on, { passive: true })
    return () => removeEventListener('scroll', on)
  }, [])

  /** Cierra la hoja. Si el foco estaba en ella, antes lo deja en «Abrir menú» (como el Sheet de Radix): nunca en <body>. */
  const close = useCallback(() => {
    if (sheet.current?.contains(document.activeElement)) menu.current?.focus()
    setOpen(false)
  }, [])

  // La hoja se cierra al usar un enlace, al cambiar de página (también Atrás), con Escape y al ensanchar la ventana hasta el dock.
  useEffect(() => close(), [key, close])
  useEffect(() => {
    if (!open) return
    const holds = (el: EventTarget | null) => el instanceof Node && (el === menu.current || !!sheet.current?.contains(el))
    hadFocus.current = holds(document.activeElement)
    const track = (e: globalThis.FocusEvent) => {
      hadFocus.current = holds(e.target)
    }
    const esc = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && close()
    const mq = matchMedia('(min-width: 64rem)')
    const wide = () => {
      if (!mq.matches) return
      if (hadFocus.current) dock.current?.querySelector<HTMLAnchorElement>('[data-dock]')?.focus()
      setOpen(false)
    }
    document.addEventListener('focusin', track)
    addEventListener('keydown', esc)
    mq.addEventListener('change', wide)
    // Lo que queda detrás de la hoja no se alcanza con Tab ni con un lector de pantalla.
    const behind = [...document.querySelectorAll<HTMLElement>('#app > main, #app > footer')]
    behind.forEach((el) => (el.inert = true))
    // Ni se desplaza: la rueda, el dedo o una tecla sobre la fila de la cabecera la movían por detrás.
    // Con barras de desplazamiento clásicas se reserva su canal, para que la página no salte de ancho.
    const root = document.documentElement
    const was = { overflow: root.style.overflow, gutter: root.style.scrollbarGutter }
    if (innerWidth > root.clientWidth) root.style.scrollbarGutter = 'stable'
    root.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('focusin', track)
      removeEventListener('keydown', esc)
      mq.removeEventListener('change', wide)
      behind.forEach((el) => (el.inert = false))
      root.style.overflow = was.overflow
      root.style.scrollbarGutter = was.gutter
    }
  }, [open, close])

  // Con la hoja abierta el material se vuelve opaco sin soltar el desenfoque: quitarlo de golpe dejaba ver la página
  // nítida tras la marca mientras el fondo terminaba de cubrir (200 ms).
  const material = open
    ? 'bg-background backdrop-blur-xl backdrop-saturate-150'
    : scrolled || !home
      ? 'bg-background/80 backdrop-blur-xl backdrop-saturate-150'
      : 'bg-transparent'

  return (
    // Con la hoja presente, la cabecera sube sobre lo que se pinta encima de la página
    // (styles/app.css, «La cabecera encima»).
    <header className="sticky top-0 z-40 border-b border-transparent">
      {/* El material es una capa aparte: un backdrop-filter en la cabecera la haría el bloque contenedor de la hoja fija. */}
      {/* También cubre la fila del borde y lleva la línea: el borde de la cabecera no tenía fondo debajo y dejaba
          ver la página nítida en una rendija de 1 px. La cabecera conserva un borde transparente (mide 65 px). */}
      <div aria-hidden className={cx('absolute inset-x-0 top-0 -bottom-px -z-10 border-b border-rail transition-[background-color] duration-200', material)} />
      <div className={`${column} flex h-16 items-center gap-2 border-x-transparent px-4 max-[380px]:gap-1.5 sm:gap-3 sm:px-5`}>
        <a href="/" className="press flex shrink-0 items-center gap-2.5 rounded-lg" aria-label="Morphiq Lab — ver la librería">
          <img src="/brand/morphiq-logo-sm.webp" alt="Morphiq" width="750" height="211" className="h-[22px] w-auto max-[380px]:h-5 dark:brightness-100" />
          <span className="brand-tag max-[419px]:hidden">LAB</span>
        </a>
        <span aria-hidden className="text-faint">/</span>
        <Link
          to={hrefOf('')}
          // Con la hoja abierta en la portada, volver a la portada no cambia de página: la cierra igual.
          onClick={() => open && close()}
          // En un teléfono angosto (360–379 px) el título baja un punto, y la marca y los huecos de la fila se ciñen: así
          // cabe entero. Más angosto aún, termina en «…» en lugar de cortarse a media letra. El espacio entre las dos
          // palabras se estrecha hasta medir 2 px a 15 px, el mismo hueco de siempre.
          className="block min-w-0 truncate rounded-md text-[15px] tracking-[-0.01em] [word-spacing:-0.107em] text-foreground max-[380px]:text-[14px]"
        >
          <span className="font-light">Liquid</span> <span className="font-semibold">Animations</span>
        </Link>
        <div ref={dock} className="ml-auto hidden lg:block">
          <Dock section={section} path={path} />
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1 lg:ml-2">
          <ThemeSwitch />
          <button
            ref={menu}
            type="button"
            aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={open}
            aria-controls={open ? sheetId : undefined}
            onClick={() => setOpen((o) => !o)}
            className="press grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
          >
            <HugeiconsIcon icon={open ? Cancel01Icon : Menu01Icon} className="size-[18px]" />
          </button>
        </div>
      </div>
      <Sheet id={sheetId} open={open} present={present} section={section} path={path} sheetRef={sheet} onPick={close} />
    </header>
  )
}

export function Footer() {
  return (
    <footer className="border-t border-rail">
      <div className={`${column} flex flex-col gap-6 px-5 py-10 sm:flex-row sm:items-start sm:justify-between`}>
        <p className="font-mono text-caption tracking-[0.14em] text-muted-foreground uppercase">© Astral Morphiq Systems · EXP·002</p>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-body-sm text-muted-foreground">
          <a href="/" className="hover:text-foreground">Librería</a>
          <Link to={hrefOf('componentes')} className="hover:text-foreground">Componentes</Link>
          <Link to={hrefOf('labs')} className="hover:text-foreground">Labs</Link>
          <a href="https://morphiq.com.mx" rel="noopener" className="hover:text-foreground">morphiq.com.mx</a>
        </div>
      </div>
    </footer>
  )
}

/** Página de ancho de columna con su relleno. */
export function Page({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`${column} px-4 py-10 sm:px-8 sm:py-14 ${className}`}>{children}</div>
}
