import { useEffect, useId, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type SVGProps } from 'react'

import type { EstadoMesa } from '~/data/restaurante'
import { animacionActiva, useAnimacion } from '~/site/prefs'

import { cx, vars } from './base'

// Las gráficas del POS. Todas entran cuando su tarjeta ya llegó Y la gráfica se ve en pantalla (no con un
// retraso fijo), y cuando cambian los datos pasan del valor viejo al nuevo en vez de volver a entrar.
//
// Cómo: la gráfica lleva `data-g="pre|in|listo"`. En «pre» sus marcas están en cero (`--g-k: 0`); al pasar a «in»
// el CSS (styles/partes/graficas.css) las lleva a su valor con transiciones, escalonadas por `--j`; en «listo» el
// escalón se quita y cualquier cambio de datos es un morph directo. Los valores viven en variables (`--g-v`), así
// que cambiar un dato es cambiar una variable. Con el interruptor «Gráficas» apagado, en «calma» o con la
// pestaña oculta la gráfica nace en «listo» y sin `data-mov`: aparece en su estado final.

// ─── Entrada: cuándo empieza ────────────────────────────────────────────────

export type Fase = 'pre' | 'in' | 'listo'

/** Espera a que terminen las animaciones finitas del elemento y de sus ancestros, sea cual sea su nombre (la entrada de la tarjeta, la cortina de «pantalla por secciones», la de la pantalla). */
async function esperaAncestros(el: Element, vivo: () => boolean) {
  for (let ronda = 0; ronda < 3 && vivo(); ronda++) {
    const pendientes: Animation[] = []
    for (let a: Element | null = el; a && a !== document.body; a = a.parentElement) {
      for (const an of a.getAnimations()) {
        const t = an.effect?.getComputedTiming()
        if (!t || an.playState === 'finished' || t.iterations === Infinity || Number(t.endTime) > 4000) continue
        pendientes.push(an)
      }
    }
    if (!pendientes.length) return
    await Promise.allSettled(pendientes.map((an) => an.finished))
  }
}

/**
 * Cuándo arranca la entrada de una gráfica. Devuelve la `ref` del contenedor y los atributos que lleva
 * (`data-g`, `data-mov`). Arranca cuando se cumplen las dos: la tarjeta que la contiene terminó de entrar y
 * la gráfica está a la vista (si está abajo, espera a que se haga scroll hasta ella).
 */
export function useEntrada<T extends Element = HTMLDivElement>() {
  const mueve = useAnimacion('graficas')
  // La gráfica puede montarse después (al dejar de estar «cargando»): por eso el elemento es estado y no una ref fija.
  const [el, ref] = useState<T | null>(null)
  const [fase, setFase] = useState<Fase>(() => (animacionActiva('graficas') ? 'pre' : 'listo'))

  useEffect(() => {
    if (fase !== 'pre') return
    if (!mueve) return setFase('listo')
    if (!el) return
    let vivo = true
    let io: IntersectionObserver | undefined
    const visible = new Promise<void>((ok) => {
      io = new IntersectionObserver(
        (es) => {
          if (es.some((e) => e.isIntersecting)) {
            io?.disconnect()
            ok()
          }
        },
        { threshold: 0.2 },
      )
      io.observe(el)
    })
    const tarjeta = esperaAncestros(el, () => vivo)
    Promise.all([visible, tarjeta]).then(() => vivo && setFase('in'))
    return () => {
      vivo = false
      io?.disconnect()
    }
  }, [fase, mueve, el])

  // Se queda en «in» hasta que acaben las transiciones de sus marcas; luego «listo» (sin escalón) para los morphs.
  useEffect(() => {
    if (fase !== 'in' || !el) return
    let vivo = true
    const fin = async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      if (!vivo) return
      const t = el.getAnimations({ subtree: true }).filter((an) => an.effect?.getComputedTiming().iterations !== Infinity)
      await Promise.race([Promise.allSettled(t.map((an) => an.finished)), new Promise((r) => setTimeout(r, 3500))])
      if (vivo) setFase('listo')
    }
    void fin()
    return () => {
      vivo = false
    }
  }, [fase, el])

  return { ref, fase, attrs: { 'data-g': fase, 'data-mov': mueve ? '' : undefined } as const }
}

// ─── Estados: cargando y vacía ──────────────────────────────────────────────

export type EstadoGrafica = {
  /** Mientras llegan los datos: la silueta de la gráfica. */
  cargando?: boolean
  /** Sin datos: el mensaje que se muestra en su lugar. */
  vacia?: string
}

export type Forma = 'barras' | 'linea' | 'anillo' | 'medidor' | 'calor' | 'horizontales' | 'anillos'

/** La silueta de una gráfica mientras carga. Late despacio y no se anuncia más que con «Cargando». */
export function Esqueleto({ forma, alto = 120, className }: { forma: Forma; alto?: number; className?: string }) {
  return (
    <div role="status" className={cx('relative w-full', className)} style={{ height: alto }}>
      <span className="sr-only">Cargando la gráfica…</span>
      <div aria-hidden className="absolute inset-0">
        {forma === 'barras' && (
          <div className="flex h-full items-end justify-between gap-1.5">
            {[38, 56, 44, 72, 60, 86, 68, 52, 40, 64].map((h, j) => (
              <span key={j} className="a-hueso max-w-3 min-w-1.5 flex-1 rounded-full" style={{ height: `${h}%` }} />
            ))}
          </div>
        )}
        {forma === 'linea' && (
          <svg viewBox="0 0 240 80" preserveAspectRatio="none" className="size-full overflow-visible">
            <path d="M4,60 C40,56 52,26 90,34 S140,62 168,40 S214,14 236,22" fill="none" strokeWidth={6} strokeLinecap="round" className="a-hueso-trazo" />
          </svg>
        )}
        {forma === 'anillo' && <span className="a-hueso mx-auto block aspect-square h-full rounded-full [mask-image:radial-gradient(farthest-side,transparent_62%,#000_64%,#000_99%,transparent_100%)]" />}
        {forma === 'anillos' && (
          <div className="flex h-full items-center justify-around">
            {[0, 1, 2].map((j) => (
              <span key={j} className="a-hueso aspect-square w-[27%] rounded-full [mask-image:radial-gradient(farthest-side,transparent_62%,#000_64%,#000_99%,transparent_100%)]" />
            ))}
          </div>
        )}
        {forma === 'medidor' && <span className="a-hueso mx-auto block aspect-[2/1] w-full max-w-[15rem] rounded-t-full [mask-image:radial-gradient(farthest-side_at_50%_100%,transparent_62%,#000_64%,#000_99%,transparent_100%)]" />}
        {forma === 'calor' && (
          <div className="grid h-full gap-[3px]" style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr))', gridTemplateRows: 'repeat(7, minmax(0, 1fr))' }}>
            {Array.from({ length: 98 }, (_, j) => (
              <span key={j} className="a-hueso rounded-[4px]" style={{ opacity: 0.55 + ((j * 7) % 5) * 0.1 }} />
            ))}
          </div>
        )}
        {forma === 'horizontales' && (
          <div className="flex h-full flex-col justify-around">
            {[100, 82, 66, 54, 38].map((w, j) => (
              <span key={j} className="a-hueso h-1.5 rounded-full" style={{ width: `${w}%` }} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/** Una gráfica sin datos: dice por qué y qué pasa después, en el mismo espacio. */
export function Vacia({ texto, alto = 120, className }: { texto: string; alto?: number; className?: string }) {
  return (
    <div className={cx('grid w-full place-items-center rounded-control border border-dashed border-raya px-4 text-center', className)} style={{ minHeight: alto }}>
      <p className="max-w-[28ch] text-[0.8125rem] text-pretty text-suave">{texto}</p>
    </div>
  )
}

/** Si la gráfica está cargando o vacía devuelve su estado; si no, `null` y se dibuja la real. */
export function estadoDe(e: EstadoGrafica & { forma: Forma; alto?: number; className?: string }, hayDatos: boolean) {
  if (e.cargando) return <Esqueleto forma={e.forma} alto={e.alto} className={e.className} />
  if (!hayDatos) return <Vacia texto={e.vacia ?? 'Todavía no hay datos para mostrar.'} alto={e.alto} className={e.className} />
  return null
}

// ─── Barras delgadas ────────────────────────────────────────────────────────

export function Barras({
  datos,
  resalta = datos.length - 1,
  alto = 56,
  grosor = 6,
  base = 0,
  etiqueta,
  className,
  cargando,
  vacia,
}: {
  datos: readonly number[]
  /** La barra que lleva la tinta (por defecto, la última). */
  resalta?: number
  /** Desde dónde se dibujan las barras (por defecto, desde cero): para que se vea la diferencia entre valores parecidos. */
  base?: number
  alto?: number
  grosor?: number
  etiqueta: string
  className?: string
} & EstadoGrafica) {
  const e = useEntrada()
  const estado = estadoDe({ cargando, vacia, forma: 'barras', alto, className }, datos.length > 0)
  if (estado) return estado
  const max = Math.max(...datos, 1)
  return (
    <div ref={e.ref} {...e.attrs} role="img" aria-label={etiqueta} className={cx('flex items-end justify-between', className)} style={{ height: alto }}>
      {datos.map((v, j) => (
        <span key={j} className="g-col" style={{ width: grosor, ...vars({ '--g-v': Math.max(0.1, (v - base) / Math.max(max - base, 1)), '--g-c': j === resalta ? 'var(--a-tinta)' : 'var(--g-tenue)', '--j': j }) }} />
      ))}
    </div>
  )
}

// ─── Trazos ─────────────────────────────────────────────────────────────────

/**
 * Un trazo suave por los puntos (Catmull-Rom a Bézier). Con los mismos puntos de cuenta siempre tiene la misma estructura: se puede animar.
 * `dentro`: entre dos puntos no se sale de ellos, ni de alto ni de ancho.
 */
export function trazo(p: readonly (readonly [number, number])[], tension = 0.18, dentro = false) {
  const entre = (v: number, x: number, y: number) => (dentro ? Math.min(Math.max(v, Math.min(x, y)), Math.max(x, y)) : v)
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)]
    const b = p[i]
    const c = p[i + 1]
    const e = p[Math.min(p.length - 1, i + 2)]
    const sale = [0, 1].map((k) => entre(b[k] + (c[k] - a[k]) * tension, b[k], c[k]).toFixed(1))
    const llega = [0, 1].map((k) => entre(c[k] - (e[k] - b[k]) * tension, b[k], c[k]).toFixed(1))
    d += ` C${sale} ${llega} ${c[0].toFixed(1)},${c[1].toFixed(1)}`
  }
  return d
}

/**
 * Un <path> cuya forma se anima al cambiar `d` (la propiedad CSS `d`, en Chrome y Firefox). Donde no existe,
 * el atributo `d` hace que simplemente salte al nuevo trazo.
 */
export function Ruta({ d, className, style, ...resto }: { d: string } & Omit<SVGProps<SVGPathElement>, 'd'>) {
  return <path {...resto} d={d} className={cx('g-ruta', className)} style={{ ...style, d: `path("${d}")` } as CSSProperties} />
}

// ─── Línea con puntos ───────────────────────────────────────────────────────

export function Linea({
  datos,
  ancho = 240,
  alto = 72,
  etiqueta,
  marcas,
  className,
  cargando,
  vacia,
}: {
  datos: readonly number[]
  ancho?: number
  alto?: number
  etiqueta: string
  /** Letras bajo cada punto (los días de la semana). */
  marcas?: readonly string[]
  className?: string
} & EstadoGrafica) {
  const id = useId()
  const e = useEntrada()
  const estado = estadoDe({ cargando, vacia, forma: 'linea', alto, className }, datos.length > 1)
  if (estado) return estado
  const max = Math.max(...datos)
  const min = Math.min(...datos)
  const margen = 8
  const puntos = datos.map((v, i) => [margen + (i / (datos.length - 1)) * (ancho - margen * 2), margen + (1 - (v - min) / (max - min || 1)) * (alto - margen * 2)] as const)
  const d = trazo(puntos)
  const ultimo = puntos[puntos.length - 1]
  return (
    <div ref={e.ref} {...e.attrs} className={className}>
      <svg role="img" aria-label={etiqueta} viewBox={`0 0 ${ancho} ${alto}`} className="block h-auto w-full overflow-visible">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--a-tinta)" stopOpacity="0.16" />
            <stop offset="1" stopColor="var(--a-tinta)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <Ruta d={`${d} L${ultimo[0].toFixed(1)},${alto} L${puntos[0][0].toFixed(1)},${alto} Z`} fill={`url(#${id})`} className="g-area" />
        <Ruta d={d} pathLength={1} fill="none" stroke="var(--a-tinta)" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="g-trazo" />
        {puntos.map(([x, y], j) => {
          const fin = j === puntos.length - 1
          return (
            <g key={j} className="g-pos" style={{ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` }}>
              <g className="g-punto" style={vars({ '--f': j / (puntos.length - 1) })}>
                {fin && <circle r={7} fill="var(--a-acento)" opacity={0.55} />}
                <circle r={fin ? 3.4 : 2.4} fill={fin ? 'var(--a-tinta)' : 'var(--a-solido)'} stroke="var(--a-tinta)" strokeWidth={1.4} />
              </g>
            </g>
          )
        })}
      </svg>
      {marcas && (
        // Las letras van en HTML: no se encogen con la gráfica. Cada una cae bajo su punto.
        <div aria-hidden className="relative mt-1.5 h-4 text-[0.6875rem] text-tenue">
          {marcas.map((m, j) => (
            <span key={j} className={cx('absolute -translate-x-1/2', j === marcas.length - 1 && 'font-semibold text-tinta')} style={{ left: `${(puntos[j][0] / ancho) * 100}%` }}>
              {m}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Anillo de marcas: cada marca es una mesa ───────────────────────────────

const TONO_MESA: Record<EstadoMesa, string> = {
  sentada: 'var(--a-tinta)',
  esperando: 'var(--a-tinta)',
  comiendo: 'var(--a-tinta)',
  unida: 'var(--a-tinta)',
  llamando: 'var(--a-tinta)',
  cuenta: 'var(--a-alerta)',
  cobrar: 'var(--a-alerta)',
  reservada: 'color-mix(in srgb, var(--a-tinta) 52%, transparent)',
  libre: 'color-mix(in srgb, var(--a-tinta) 22%, transparent)',
  limpiar: 'color-mix(in srgb, var(--a-tinta) 22%, transparent)',
  fuera: 'color-mix(in srgb, var(--a-tinta) 22%, transparent)',
}

export function AnilloMesas({
  mesas,
  etiqueta,
  className,
  children,
  cargando,
  vacia,
}: { mesas: readonly { n: number; estado: EstadoMesa }[]; etiqueta: string; className?: string; children?: ReactNode } & EstadoGrafica) {
  const e = useEntrada()
  const estado = estadoDe({ cargando, vacia, forma: 'anillo', alto: 128, className }, mesas.length > 0)
  if (estado) return estado
  const n = mesas.length
  return (
    <div ref={e.ref} {...e.attrs} className={cx('relative grid aspect-square place-items-center', className)}>
      <svg role="img" aria-label={etiqueta} viewBox="-50 -50 100 100" className="absolute inset-0 size-full">
        {mesas.map((m, j) => {
          const a = (j / n) * Math.PI * 2 - Math.PI / 2
          const largo = m.estado === 'libre' || m.estado === 'limpiar' || m.estado === 'fuera' ? 7 : 10
          const r1 = 47 - largo
          return (
            <path
              key={m.n}
              d={`M${(Math.cos(a) * r1).toFixed(2)},${(Math.sin(a) * r1).toFixed(2)} L${(Math.cos(a) * 47).toFixed(2)},${(Math.sin(a) * 47).toFixed(2)}`}
              pathLength={1}
              fill="none"
              stroke={TONO_MESA[m.estado]}
              strokeWidth={3.2}
              strokeLinecap="round"
              className="g-marca"
              style={vars({ '--j': j })}
            />
          )
        })}
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  )
}

// ─── Reparto en una sola barra ──────────────────────────────────────────────

const TONOS_PARTE = ['var(--a-tinta)', 'color-mix(in srgb, var(--a-tinta) 70%, transparent)', 'color-mix(in srgb, var(--a-tinta) 48%, transparent)']

/** `leyenda={false}`: sólo la barra, para cuando las mismas partes ya van escritas debajo con su cifra. */
export function Reparto({ partes, etiqueta, className, cargando, vacia, leyenda = true }: { partes: readonly { nombre: string; parte: number }[]; etiqueta: string; className?: string; leyenda?: boolean } & EstadoGrafica) {
  const e = useEntrada()
  const estado = estadoDe({ cargando, vacia, forma: 'horizontales', alto: 56, className }, partes.length > 0)
  if (estado) return estado
  return (
    <div ref={e.ref} {...e.attrs} className={className}>
      <div role="img" aria-label={etiqueta} className="g-reparto flex h-2.5 gap-1">
        {partes.map((p, j) => (
          <span key={p.nombre} className="g-parte rounded-full" style={{ flexGrow: p.parte, flexBasis: 0, background: TONOS_PARTE[j % 3] }} />
        ))}
      </div>
      {leyenda && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
          {partes.map((p, j) => (
            <li key={p.nombre} className="g-aparece flex items-center gap-1.5 text-[0.75rem] text-suave" style={vars({ '--j': j })}>
              <span aria-hidden className="size-2 rounded-full" style={{ background: TONOS_PARTE[j % 3] }} />
              {p.nombre} <span className="font-medium text-tinta tabular-nums">{Math.round(p.parte * 100)}&nbsp;%</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ─── La gráfica por hora ────────────────────────────────────────────────────

export type BarraHora = { clave: string; valor: number; /** Lo de ayer a esa hora: una marca fina sobre la columna. */ antes?: number; pronostico?: boolean; ahora?: boolean; texto: string }

export function GraficaHoras({
  barras,
  etiqueta,
  alto = 168,
  paso = 'hora por hora',
  rotulo = 'Ahora',
  className,
  cargando,
  vacia,
}: {
  barras: readonly BarraHora[]
  etiqueta: string
  alto?: number
  /** Cómo se recorre con las flechas, para quien no ve: «hora por hora», «día por día». */
  paso?: string
  /** El nombre de la barra en curso bajo su marca: «Ahora», «Hoy». */
  rotulo?: string
  className?: string
} & EstadoGrafica) {
  const e = useEntrada()
  // En reposo señala la hora en curso; en un día ya cerrado, la mejor hora.
  const enCurso = barras.findIndex((b) => b.ahora)
  const enReposo = enCurso >= 0 ? enCurso : barras.reduce((mejor, b, j) => (b.valor > barras[mejor].valor ? j : mejor), 0)
  const [activa, setActiva] = useState<number | null>(null)
  const [conTeclado, setConTeclado] = useState(false)
  const estado = estadoDe({ cargando, vacia, forma: 'barras', alto, className }, barras.length > 0)
  if (estado) return estado
  const i = Math.min(activa ?? enReposo, barras.length - 1)
  const max = Math.max(...barras.map((b) => Math.max(b.valor, b.antes ?? 0)), 1)
  const n = barras.length
  const tecla = (ev: KeyboardEvent) => {
    const paso = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0
    if (paso) setActiva(Math.min(n - 1, Math.max(0, i + paso)))
    else if (ev.key === 'Home') setActiva(0)
    else if (ev.key === 'End') setActiva(n - 1)
    else return
    ev.preventDefault()
    setConTeclado(true)
  }
  // La etiqueta sigue a la barra sin salirse de la gráfica.
  const centro = ((i + 0.5) / n) * 100
  const alPuntero = (ev: PointerEvent<HTMLDivElement>) => {
    const r = ev.currentTarget.getBoundingClientRect()
    setConTeclado(false)
    setActiva(Math.min(n - 1, Math.max(0, Math.floor(((ev.clientX - r.left) / r.width) * n))))
  }
  // Y se posa sobre la más alta de sus vecinas, para no tapar ninguna.
  const techo = Math.max(...barras.slice(Math.max(0, i - 2), i + 3).map((b) => Math.max(b.valor, b.antes ?? 0)))
  return (
    <div ref={e.ref} {...e.attrs} className={className}>
      <div
        role="group"
        tabIndex={0}
        aria-label={`${etiqueta}. Con las flechas se recorre ${paso}.`}
        onKeyDown={tecla}
        onBlur={() => {
          setActiva(null)
          setConTeclado(false)
        }}
        onPointerMove={alPuntero}
        onPointerDown={alPuntero}
        onPointerLeave={(ev) => ev.pointerType === 'mouse' && setActiva(null)}
        className="relative touch-pan-y rounded-control outline-offset-8"
      >
        <div className="relative flex items-end border-b border-raya" style={{ height: alto, containerType: 'inline-size' }}>
          {barras.map((b, j) => {
            const activaEsta = j === i
            const fondo = b.pronostico ? 'color-mix(in srgb, var(--a-tinta) 13%, transparent)' : activaEsta ? 'var(--a-tinta)' : b.ahora ? 'color-mix(in srgb, var(--a-tinta) 72%, transparent)' : 'var(--g-tenue)'
            return (
              <div key={b.clave} className="relative flex h-full flex-1 items-end justify-center">
                <span
                  className="g-col w-[42%] max-w-[13px] min-w-[5px]"
                  style={vars({ '--g-v': Math.max(0.03, b.valor / max), '--g-c': fondo, '--g-r': b.pronostico ? 1 : 0, '--g-ray': activaEsta ? 'var(--a-tinta)' : 'color-mix(in srgb, var(--a-tinta) 62%, transparent)', '--j': j })}
                />
                {/* Lo de ayer a esa hora: una marca que sube y baja con los datos y se funde si no hay con qué comparar. */}
                <span
                  aria-hidden
                  className="g-antes absolute bottom-0 h-[2px] w-[64%] max-w-[22px] rounded-full bg-tinta/55"
                  style={{ ...vars({ '--j': j }), transform: `translateY(${-((b.antes ?? 0) / max) * alto + 1}px)`, opacity: b.antes === undefined ? 0 : undefined }}
                />
              </div>
            )
          })}
          <div
            className="a-pildora g-flota pointer-events-none absolute bottom-0 left-0 z-10"
            data-tono="solido"
            data-talla="grande"
            // Se posa con translate: el centro sigue a la barra y nunca pasa de los bordes, sea cual sea el ancho de la etiqueta.
            style={{
              translate: `calc(clamp(50%, ${centro}cqw, 100cqw - 50%) - 50%) ${-(Math.max(0.03, techo / max) * (alto - 1) + 10)}px`,
            }}
          >
            <span aria-live={conTeclado ? 'polite' : 'off'} className="tabular-nums">
              {barras[i].texto}
            </span>
          </div>
        </div>
        <div aria-hidden className="relative mt-2.5 flex text-[0.6875rem] text-tenue tabular-nums">
          {barras.map((b, j) => (
            <span key={b.clave} className={cx('flex-1 text-center', j === i && 'font-semibold text-tinta', b.ahora && 'font-semibold text-tinta', n > 16 ? j % 3 !== (n - 1) % 3 && 'invisible' : j % 2 === 1 && !b.ahora && 'max-sm:invisible')}>
              {b.clave}
              {b.ahora && (
                // La hora en curso lleva su nombre bajo la cifra: la tinta de la barra no es lo único que la distingue.
                <span className="absolute top-full mt-1 -translate-x-1/2 text-[0.625rem] font-semibold tracking-wide uppercase" style={{ left: `${((j + 0.5) / n) * 100}%` }}>
                  {rotulo}
                </span>
              )}
            </span>
          ))}
        </div>
        {/* El sitio de «Ahora» se reserva siempre: al pasar de hoy a ayer la gráfica no se corre. */}
        <div aria-hidden className="h-4" />
      </div>
    </div>
  )
}
