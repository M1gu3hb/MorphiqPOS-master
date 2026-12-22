// CRM con pulso · el pipeline: cinco columnas de tarjetas planas. Cada tarjeta dice la empresa, el
// monto sin IVA, las etiquetas, la siguiente acción, quién la lleva y cuántos días lleva en su etapa.
// «Avanzar» la pasa a la siguiente etapa (la ruta decide el efecto: una gota que vuela, o el giro de
// oro al ganar); con el mouse también se arrastra a otra columna. En pantallas angostas las columnas
// se deslizan de lado y una tira de etapas arriba lleva la cuenta (y recibe las gotas).

import { ArrowRight02Icon, Calendar03Icon, Clock01Icon, Award01Icon, InboxIcon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type Ref } from 'react'

import { GlassBadge } from '@/components/liquid-glass'
import { cx } from '@/site/ui'
import { ACCIONES, diasEnEtapa, ESTANCADO, ETAPAS, fechaCorta, fechaDe, cuandoCorto, siguienteEtapa, type Etapa, type EtapaInfo, type Trato } from './data'
import { Avatar, Chip, Cuenta, Ico, Monto, Punto, Raya } from './ui'

const pesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 })

type TableroProps = {
  /** Los tratos que se ven (sin perdidos ni los que aún vienen en camino). */
  tratos: readonly Trato[]
  ahora: number
  /** Tratos que van en el aire (su gota vuela): se ven tenues y no se pueden volver a mover. */
  volando: ReadonlySet<string>
  onAbrir: (id: string) => void
  onAvanzar: (id: string, tarjeta: HTMLElement, boton: HTMLElement) => void
  onSoltar: (id: string, etapa: Etapa) => void
  /** El puntero llegó a «Avanzar»: prepara el efecto que viene (la gota, o el giro de oro). */
  onPreparar: (tarjeta: HTMLElement, boton: HTMLElement, destino: Etapa) => void
  scrollRef: Ref<HTMLDivElement>
}

export function Tablero({ tratos, ahora, volando, onAbrir, onAvanzar, onSoltar, onPreparar, scrollRef }: TableroProps) {
  const { arrastrado, sobre, empezar } = useArrastre(onSoltar)
  const scroller = useRef<HTMLDivElement | null>(null)
  const [activa, setActiva] = useState(0)

  const porEtapa = (e: Etapa) =>
    tratos
      .filter((t) => t.etapa === e)
      .sort((a, b) => (e === 'ganado' ? (b.ganado ?? b.desde) - (a.ganado ?? a.desde) : b.desde - a.desde))

  // En pantallas angostas: qué columna está a la vista (para la tira de etapas).
  useEffect(() => {
    const s = scroller.current
    if (!s) return
    const leer = () => {
      const col = s.firstElementChild as HTMLElement | null
      if (!col) return
      setActiva(Math.min(ETAPAS.length - 1, Math.round(s.scrollLeft / Math.max(1, col.offsetWidth + 1))))
    }
    s.addEventListener('scroll', leer, { passive: true })
    return () => s.removeEventListener('scroll', leer)
  }, [])

  // La etapa a la vista también se ve en la tira: si el tablero se deslizó hasta Ganado (a mano, o
  // detrás de la ola de un trato ganado), su botón se asoma en vez de quedarse fuera, a la derecha.
  const tira = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const t = tira.current
    const boton = t?.children[activa]
    if (!t || !boton || !t.clientWidth) return
    const b = boton.getBoundingClientRect()
    const r = t.getBoundingClientRect()
    if (b.left >= r.left && b.right <= r.right) return
    t.scrollBy({ left: b.left < r.left ? b.left - r.left - 12 : b.right - r.right + 12, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }, [activa])

  const irA = (i: number) => {
    const s = scroller.current
    const col = s?.children[i] as HTMLElement | undefined
    if (!s || !col) return
    s.scrollTo({ left: col.offsetLeft - s.offsetLeft, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* La tira de etapas: sólo cuando las columnas no caben (y es donde aterrizan las gotas). */}
      <nav aria-label="Etapas del pipeline" className="relative bg-surface xl:hidden">
        <Raya lado="abajo" />
        <div ref={tira} data-tira="" className="crm-sin-barra flex gap-1.5 overflow-x-auto px-3 py-2 sm:px-4">
          {ETAPAS.map((e, i) => (
            <button
              key={e.id}
              type="button"
              aria-current={activa === i ? 'true' : undefined}
              onClick={() => irA(i)}
              className={cx(
                'press inline-flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-full px-3 text-caption font-semibold whitespace-nowrap outline-none focus-visible:outline-2 focus-visible:outline-ring',
                activa === i ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground',
              )}
            >
              <Punto color={e.color} />
              {e.nombre}
              <span data-cuenta={e.id} className="tabular-nums opacity-80">
                <Cuenta value={porEtapa(e.id).length} />
              </span>
            </button>
          ))}
        </div>
      </nav>

      {/* Las rayas entre columnas son el fondo asomando por un hueco de 1 px: color plano, como lo pinta la foto que se inclina. */}
      <div
        ref={(el) => {
          scroller.current = el
          if (typeof scrollRef === 'function') scrollRef(el)
          else if (scrollRef) scrollRef.current = el
        }}
        data-tablero=""
        className="crm-scroll flex min-h-0 flex-1 snap-x snap-mandatory gap-px overflow-x-auto bg-border xl:grid xl:snap-none xl:grid-cols-5 xl:grid-rows-[minmax(0,1fr)] xl:overflow-hidden"
      >
        {ETAPAS.map((e) => (
          <Columna
            key={e.id}
            etapa={e}
            tratos={porEtapa(e.id)}
            ahora={ahora}
            volando={volando}
            arrastrado={arrastrado}
            destacada={sobre === e.id}
            onAbrir={onAbrir}
            onAvanzar={onAvanzar}
            onPreparar={onPreparar}
            onArrastrar={empezar}
          />
        ))}
      </div>
    </div>
  )
}

function Columna({
  etapa,
  tratos,
  ahora,
  volando,
  arrastrado,
  destacada,
  onAbrir,
  onAvanzar,
  onPreparar,
  onArrastrar,
}: {
  etapa: EtapaInfo
  tratos: Trato[]
  ahora: number
  volando: ReadonlySet<string>
  arrastrado: string | null
  destacada: boolean
  onAbrir: (id: string) => void
  onAvanzar: (id: string, tarjeta: HTMLElement, boton: HTMLElement) => void
  onPreparar: (tarjeta: HTMLElement, boton: HTMLElement, destino: Etapa) => void
  onArrastrar: (e: ReactPointerEvent<HTMLElement>, id: string, etapa: Etapa) => void
}) {
  const total = tratos.reduce((s, t) => s + t.monto, 0)
  const id = `columna-${etapa.id}`
  return (
    <section
      data-columna={etapa.id}
      aria-labelledby={id}
      className={cx(
        'flex w-[min(86vw,300px)] shrink-0 snap-start flex-col transition-colors duration-150 lg:min-h-0 lg:w-[272px] xl:w-auto xl:min-w-0',
        destacada ? 'bg-brand/8' : 'bg-background',
      )}
    >
      <header className="flex items-center gap-2 px-3 pt-3.5 pb-2.5">
        <Punto color={etapa.color} />
        <h3 id={id} className="text-ui font-semibold text-foreground">
          {etapa.nombre}
        </h3>
        <span data-cuenta={etapa.id} className="grid h-5 min-w-5 place-items-center rounded-full bg-muted px-1.5 text-[11px] font-semibold text-muted-foreground">
          <Cuenta value={tratos.length} />
        </span>
        <span className="ml-auto text-caption text-muted-foreground">
          <Monto value={total} />
        </span>
      </header>
      {tratos.length ? (
        <ol className="crm-scroll flex min-h-0 flex-1 flex-col gap-2 px-3 pb-3 lg:overflow-y-auto lg:overscroll-contain">
          {tratos.map((t) => (
            <li key={t.id}>
              <Tarjeta
                trato={t}
                ahora={ahora}
                volando={volando.has(t.id)}
                arrastrado={arrastrado === t.id}
                onAbrir={onAbrir}
                onAvanzar={onAvanzar}
                onPreparar={onPreparar}
                onArrastrar={onArrastrar}
              />
            </li>
          ))}
        </ol>
      ) : (
        <div className="mx-3 mb-3 flex flex-col items-center gap-1.5 rounded-xl bg-muted/60 px-4 py-8 text-center text-caption text-muted-foreground">
          <Ico icon={InboxIcon} size={18} />
          {destacada ? 'Suelta aquí' : 'Sin tratos en esta etapa'}
        </div>
      )}
    </section>
  )
}

function Tarjeta({
  trato: t,
  ahora,
  volando,
  arrastrado,
  onAbrir,
  onAvanzar,
  onPreparar,
  onArrastrar,
}: {
  trato: Trato
  ahora: number
  volando: boolean
  arrastrado: boolean
  onAbrir: (id: string) => void
  onAvanzar: (id: string, tarjeta: HTMLElement, boton: HTMLElement) => void
  onPreparar: (tarjeta: HTMLElement, boton: HTMLElement, destino: Etapa) => void
  onArrastrar: (e: ReactPointerEvent<HTMLElement>, id: string, etapa: Etapa) => void
}) {
  const tarjeta = useRef<HTMLElement>(null)
  const destino = siguienteEtapa(t.etapa)
  const dias = diasEnEtapa(t, ahora)
  const ganado = t.etapa === 'ganado'
  const proxima = t.siguiente ? fechaDe(t.siguiente.cuando).getTime() : null
  const vencida = proxima !== null && proxima < ahora
  return (
    <article
      ref={tarjeta}
      data-trato={t.id}
      onPointerDown={(e) => onArrastrar(e, t.id, t.etapa)}
      className={cx(
        'group relative flex flex-col gap-2 rounded-xl border border-border bg-surface p-3 select-none transition-[opacity,border-color] duration-200 hover:border-border-strong',
        'cursor-pointer has-[button:focus-visible]:border-border-strong',
        volando && 'pointer-events-none opacity-40',
        arrastrado && 'opacity-30',
      )}
    >
      <div className="flex min-h-[22px] items-start justify-between gap-2">
        <h4 className="min-w-0 text-ui leading-snug font-semibold text-foreground">
          {/* El nombre abre el trato; su área cubre toda la tarjeta (los botones de adentro van encima). */}
          <button
            type="button"
            onClick={() => onAbrir(t.id)}
            className="cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring"
          >
            {t.empresa}
          </button>
        </h4>
        {t.nuevo && (
          <span className="relative -mr-0.5 shrink-0">
            <GlassBadge className="bg-brand">Nuevo</GlassBadge>
          </span>
        )}
      </div>

      <p className="-mt-1 flex items-baseline gap-1.5 text-caption text-muted-foreground">
        <span className="text-body-sm font-semibold text-foreground tabular-nums">{pesos.format(t.monto)}</span>
        <span aria-hidden>·</span>
        <span className="tabular-nums">{t.kwp} kWp</span>
      </p>

      {t.etiquetas.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {t.etiquetas.map((e) => (
            <Chip key={e} tono={e === 'Urgente' ? 'peligro' : 'neutro'}>
              {e}
            </Chip>
          ))}
        </div>
      )}

      {ganado ? (
        <p className="flex items-center gap-1.5 text-caption font-medium text-[#8a6300] dark:text-[#f5d27a]">
          <Ico icon={Award01Icon} size={14} />
          {t.ganado !== null ? `Ganado el ${fechaCorta(t.ganado)}` : 'Cerrando…'}
        </p>
      ) : (
        <p className={cx('flex min-w-0 items-center gap-1.5 text-caption', vencida ? 'font-medium text-[#c8243a] dark:text-[#ff7a86]' : 'text-muted-foreground')}>
          <Ico icon={Calendar03Icon} size={14} />
          <span className="truncate">
            {t.siguiente && proxima !== null ? `${vencida ? 'Vencida · ' : `${ACCIONES[t.siguiente.accion]} · `}${cuandoCorto(proxima, ahora)}` : 'Sin siguiente acción'}
          </span>
        </p>
      )}

      <Raya />

      <div className="flex items-center gap-2">
        <Avatar vendedor={t.vendedor} size={22} />
        <span title={`${dias === 1 ? '1 día' : `${dias} días`} en ${t.etapa === 'ganado' ? 'Ganado' : 'esta etapa'}`}>
          <Chip tono={!ganado && dias > ESTANCADO ? 'aviso' : 'neutro'} icon={Clock01Icon}>
            {dias === 0 ? 'Hoy' : `${dias} d`}
          </Chip>
        </span>
        {destino && (
          <button
            type="button"
            data-sin-arrastre=""
            aria-label={`Avanzar ${t.empresa} a ${destino === 'ganado' ? 'Ganado' : destinoNombre(destino)}`}
            title={`Pasar a ${destinoNombre(destino)}`}
            onPointerEnter={(e) => tarjeta.current && onPreparar(tarjeta.current, e.currentTarget, destino)}
            onFocus={(e) => tarjeta.current && onPreparar(tarjeta.current, e.currentTarget, destino)}
            onClick={(e) => tarjeta.current && onAvanzar(t.id, tarjeta.current, e.currentTarget)}
            className={cx(
              'press relative z-10 ml-auto inline-flex h-7 cursor-pointer items-center gap-1 rounded-full pr-2 pl-2.5 text-caption font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
              destino === 'ganado'
                ? 'bg-[#c99a2e]/14 text-[#7d5800] hover:bg-[#c99a2e]/24 dark:bg-[#f5d27a]/12 dark:text-[#f5d27a] dark:hover:bg-[#f5d27a]/20'
                : 'bg-muted text-foreground hover:bg-border-strong/60',
            )}
          >
            Avanzar
            <Ico icon={ArrowRight02Icon} size={14} stroke={2} />
          </button>
        )}
      </div>
    </article>
  )
}

const destinoNombre = (e: Etapa) => ETAPAS.find((x) => x.id === e)?.nombre ?? e

/**
 * Arrastrar una tarjeta con el mouse (o la pluma) a otra columna. Una copia sigue al puntero y la
 * columna de abajo se marca; al soltar, la ruta decide qué pasa (`onSoltar`). En pantallas táctiles
 * el dedo desplaza las columnas: ahí se mueve con «Avanzar» o «Mover a…». Escape cancela.
 */
function useArrastre(onSoltar: (id: string, etapa: Etapa) => void) {
  const [arrastrado, setArrastrado] = useState<string | null>(null)
  const [sobre, setSobre] = useState<Etapa | null>(null)
  const soltar = useRef(onSoltar)
  soltar.current = onSoltar
  const limpiar = useRef<() => void>(() => {})
  useEffect(() => () => limpiar.current(), [])

  const empezar = (e: ReactPointerEvent<HTMLElement>, id: string, etapa: Etapa) => {
    if (e.pointerType === 'touch' || e.button !== 0) return
    if ((e.target as Element).closest('[data-sin-arrastre]')) return
    const tarjeta = e.currentTarget
    const x0 = e.clientX
    const y0 = e.clientY
    const puntero = e.pointerId
    let copia: HTMLElement | null = null
    let destino: Etapa | null = null
    let dx = 0
    let dy = 0
    const antes = { cursor: document.documentElement.style.cursor, select: document.body.style.userSelect }

    const mover = (ev: PointerEvent) => {
      if (ev.pointerId !== puntero) return
      if (!copia) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return
        const r = tarjeta.getBoundingClientRect()
        dx = x0 - r.left
        dy = y0 - r.top
        copia = tarjeta.cloneNode(true) as HTMLElement
        // La copia no es vidrio ni un trato: sólo la imagen de la tarjeta que se lleva.
        copia.querySelectorAll('[data-glass-host], [data-glass-ready]').forEach((n) => n.remove())
        copia.removeAttribute('data-trato')
        copia.setAttribute('aria-hidden', 'true')
        copia.setAttribute('data-glass-skip', '')
        copia.inert = true
        Object.assign(copia.style, {
          position: 'fixed',
          left: '0px',
          top: '0px',
          width: `${r.width}px`,
          margin: '0',
          zIndex: '60',
          pointerEvents: 'none',
          opacity: '1',
          boxShadow: '0 22px 48px -14px rgb(0 0 0 / 0.38), 0 0 0 1px rgb(61 123 255 / 0.35)',
        })
        document.body.appendChild(copia)
        document.documentElement.style.cursor = 'grabbing'
        document.body.style.userSelect = 'none'
        setArrastrado(id)
      }
      copia.style.transform = `translate3d(${ev.clientX - dx}px, ${ev.clientY - dy}px, 0) scale(1.03)`
      const columna = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-columna]')
      const nueva = (columna?.dataset.columna as Etapa | undefined) ?? null
      if (nueva !== destino) {
        destino = nueva
        setSobre(nueva && nueva !== etapa ? nueva : null)
      }
      // Cerca de la orilla del tablero (cuando se desliza de lado), avanza solo.
      const tablero = tarjeta.closest<HTMLElement>('[data-tablero]')
      if (tablero && tablero.scrollWidth > tablero.clientWidth) {
        const b = tablero.getBoundingClientRect()
        if (ev.clientX > b.right - 56) tablero.scrollLeft += 14
        else if (ev.clientX < b.left + 56) tablero.scrollLeft -= 14
      }
    }

    const terminar = (soltado: boolean) => {
      removeEventListener('pointermove', mover)
      removeEventListener('pointerup', arriba)
      removeEventListener('pointercancel', cancelar)
      removeEventListener('keydown', tecla, true)
      limpiar.current = () => {}
      if (!copia) return
      copia.remove()
      copia = null
      document.documentElement.style.cursor = antes.cursor
      document.body.style.userSelect = antes.select
      setArrastrado(null)
      setSobre(null)
      // El clic que sigue a soltar no abre el trato.
      const callar = (c: Event) => {
        c.stopPropagation()
        c.preventDefault()
      }
      addEventListener('click', callar, { capture: true, once: true })
      setTimeout(() => removeEventListener('click', callar, { capture: true }), 0)
      if (soltado && destino && destino !== etapa) soltar.current(id, destino)
    }
    const arriba = (ev: PointerEvent) => ev.pointerId === puntero && terminar(true)
    const cancelar = (ev: PointerEvent) => ev.pointerId === puntero && terminar(false)
    const tecla = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || !copia) return
      ev.preventDefault()
      ev.stopPropagation()
      terminar(false)
    }
    addEventListener('pointermove', mover)
    addEventListener('pointerup', arriba)
    addEventListener('pointercancel', cancelar)
    addEventListener('keydown', tecla, true)
    limpiar.current = () => terminar(false)
  }

  return { arrastrado, sobre, empezar }
}
