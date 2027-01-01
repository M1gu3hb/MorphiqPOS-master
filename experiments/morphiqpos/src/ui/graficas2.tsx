import { Tick02Icon } from '@hugeicons/core-free-icons'
import { useId, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'

import { cx, Ico, vars } from './base'
import { Esqueleto, estadoDe, Ruta, trazo, useEntrada, Vacia, type EstadoGrafica } from './graficas'

// Las gráficas nuevas de la ronda 2. Mismas reglas que las de graficas.tsx: entran cuando su tarjeta llegó y ellas se
// ven (useEntrada), pasan de un dato al otro con morph, traen su lectura para lector de pantalla y su estado de
// «cargando» y «vacía». La tinta es la del POS; el acento sólo acompaña (nunca es lo único que dice algo).

export { Esqueleto, Vacia }

/** El punto de `xs` más cercano a `x`. */
const masCercano = (xs: readonly number[], x: number) => xs.reduce((mejor, v, j) => (Math.abs(v - x) < Math.abs(xs[mejor] - x) ? j : mejor), 0)

/** Flechas, Inicio y Fin sobre una gráfica de `n` puntos. */
function teclaPuntos(n: number, i: number, ir: (j: number) => void) {
  return (ev: KeyboardEvent) => {
    const paso = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0
    if (paso) ir(Math.min(n - 1, Math.max(0, i + paso)))
    else if (ev.key === 'Home') ir(0)
    else if (ev.key === 'End') ir(n - 1)
    else return
    ev.preventDefault()
  }
}

// ─── Un grupo con entrada, para marcas sueltas (barras de una lista) ────────

/** Contenedor que da la entrada y el morph a las `BarraFila` que lleve dentro. */
export function GrupoGrafica({ className, children, as: Tag = 'div', etiqueta }: { className?: string; children: ReactNode; as?: 'div' | 'ol' | 'ul'; /** Nombre de la lista para lector de pantalla. */ etiqueta?: string }) {
  const e = useEntrada<HTMLElement>()
  return (
    <Tag ref={e.ref as never} {...e.attrs} aria-label={etiqueta} className={className}>
      {children}
    </Tag>
  )
}

/** Una barra horizontal que crece desde la izquierda. `valor` va de 0 a 1. */
export function BarraFila({ valor, j = 0, resalta, className }: { valor: number; j?: number; resalta?: boolean; className?: string }) {
  return (
    <span aria-hidden className={cx('block h-1.5 rounded-full bg-hundido', className)}>
      <span
        className="g-fila"
        style={vars({
          '--g-v': Math.max(0.02, Math.min(1, valor)),
          '--g-c': resalta ? 'var(--a-tinta)' : 'var(--g-tenue)',
          '--j': j,
        })}
      />
    </span>
  )
}

// ─── Barras horizontales: lo más pedido ─────────────────────────────────────

export type FilaH = {
  clave: string
  nombre: string
  detalle?: string
  valor: number
  /** Lo que se lee a la derecha. */ texto: ReactNode
}

export function BarrasH({
  filas,
  max = Math.max(...filas.map((f) => f.valor), 1),
  etiqueta,
  className,
  cargando,
  vacia,
}: {
  filas: readonly FilaH[]
  max?: number
  etiqueta: string
  className?: string
} & EstadoGrafica) {
  const estado = estadoDe({ cargando, vacia, forma: 'horizontales', alto: 180, className }, filas.length > 0)
  if (estado) return estado
  return (
    <GrupoGrafica as="ol" etiqueta={etiqueta} className={cx('space-y-3.5', className)}>
      {filas.map((f, j) => (
        <li key={f.clave} className="grid grid-cols-[1.25rem_1fr_auto] items-baseline gap-x-3">
          <span aria-hidden className="text-[0.75rem] text-tenue tabular-nums">
            {j + 1}
          </span>
          <span className="min-w-0">
            <span className="block text-[0.9375rem] leading-snug font-medium text-pretty">{f.nombre}</span>
            {f.detalle && <span className="a-etiqueta">{f.detalle}</span>}
          </span>
          <span className="text-right text-[1.125rem] font-light tracking-[-0.02em] tabular-nums">{f.texto}</span>
          <BarraFila className="col-span-2 col-start-2 mt-2" valor={f.valor / max} j={j * 2} resalta={j === 0} />
        </li>
      ))}
    </GrupoGrafica>
  )
}

// ─── Área con gradiente ─────────────────────────────────────────────────────

export function Area({
  datos,
  textos,
  marcas,
  ancho = 320,
  alto = 110,
  resalta = datos.length - 1,
  etiqueta,
  className,
  cargando,
  vacia,
}: {
  datos: readonly number[]
  /** La lectura de cada punto, para el cursor («Sábado · $62,140»). */
  textos: readonly string[]
  /** Letras bajo cada punto. */
  marcas?: readonly string[]
  ancho?: number
  alto?: number
  /** El punto que lleva el halo (por defecto, el último). */
  resalta?: number
  etiqueta: string
  className?: string
} & EstadoGrafica) {
  const id = useId()
  const e = useEntrada()
  const [activa, setActiva] = useState<number | null>(null)
  const [teclado, setTeclado] = useState(false)
  const estado = estadoDe({ cargando, vacia, forma: 'linea', alto, className }, datos.length > 1)
  if (estado) return estado
  const n = datos.length
  const max = Math.max(...datos, 1)
  const margen = 8
  const arriba = 14
  const puntos = datos.map((v, j) => [margen + (j / (n - 1)) * (ancho - margen * 2), arriba + (1 - v / max) * (alto - arriba - 2)] as const)
  const d = trazo(puntos)
  const i = activa ?? resalta
  const alPuntero = (ev: PointerEvent<HTMLDivElement>) => {
    const r = ev.currentTarget.getBoundingClientRect()
    setTeclado(false)
    setActiva(
      masCercano(
        puntos.map((p) => p[0]),
        ((ev.clientX - r.left) / r.width) * ancho,
      ),
    )
  }
  return (
    <div ref={e.ref} {...e.attrs} className={className}>
      <div
        role="group"
        tabIndex={0}
        aria-label={`${etiqueta}. Con las flechas se recorre punto por punto.`}
        onKeyDown={teclaPuntos(n, i, (j) => {
          setTeclado(true)
          setActiva(j)
        })}
        onBlur={() => {
          setActiva(null)
          setTeclado(false)
        }}
        onPointerMove={alPuntero}
        onPointerDown={alPuntero}
        onPointerLeave={(ev) => ev.pointerType === 'mouse' && setActiva(null)}
        className="relative touch-pan-y rounded-control outline-offset-6"
        style={{ containerType: 'inline-size' }}
      >
        <svg aria-hidden viewBox={`0 0 ${ancho} ${alto}`} className="block h-auto w-full overflow-visible">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--a-acento)" stopOpacity="0.62" />
              <stop offset="0.55" stopColor="var(--a-acento)" stopOpacity="0.16" />
              <stop offset="1" stopColor="var(--a-acento)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <line x1={0} x2={ancho} y1={alto - 1} y2={alto - 1} stroke="var(--a-raya)" strokeWidth={1} />
          <Ruta d={`${d} L${puntos[n - 1][0].toFixed(1)},${alto - 1} L${puntos[0][0].toFixed(1)},${alto - 1} Z`} fill={`url(#${id})`} className="g-area" />
          <Ruta d={d} pathLength={1} fill="none" stroke="var(--a-tinta)" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="g-trazo" />
          {puntos.map(([x, y], j) => (
            <g
              key={j}
              className="g-pos"
              style={{
                transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`,
              }}
            >
              <g className="g-punto" style={vars({ '--f': j / (n - 1) })}>
                <circle r={2.3} fill="var(--a-solido)" stroke="var(--a-tinta)" strokeWidth={1.4} />
              </g>
            </g>
          ))}
          {/* El punto que se mira: un halo del acento y la guía vertical hasta la base. */}
          <g
            className="g-pos"
            style={{
              transform: `translate(${puntos[i][0].toFixed(1)}px, ${puntos[i][1].toFixed(1)}px)`,
            }}
          >
            <g className="g-punto" style={vars({ '--f': 1 })}>
              <line y1={0} y2={alto - 1 - puntos[i][1]} stroke="var(--a-tinta)" strokeOpacity={0.28} strokeWidth={1} strokeDasharray="2 3" />
              <circle r={7.5} fill="var(--a-acento)" opacity={0.6} />
              <circle r={3.6} fill="var(--a-tinta)" stroke="var(--a-solido)" strokeWidth={1.2} />
            </g>
          </g>
        </svg>
        {/* Sólo con teclado se anuncia cada punto; con el puntero sería una ráfaga de avisos. */}
        <span className="sr-only" aria-live="polite">
          {teclado && activa !== null ? textos[activa] : ''}
        </span>
        {activa !== null && (
          // Se posa con translate: el centro sigue al punto y nunca pasa de los bordes de la gráfica, sea cual sea su ancho.
          <div
            aria-hidden
            className="a-pildora g-flota pointer-events-none absolute top-0 left-0 z-10 tabular-nums"
            data-tono="solido"
            style={{
              translate: `calc(clamp(50%, ${(puntos[i][0] / ancho) * 100}cqw, 100cqw - 50%) - 50%) calc(${(puntos[i][1] / ancho) * 100}cqw - 100% - 12px)`,
            }}
          >
            {textos[i]}
          </div>
        )}
      </div>
      {marcas && (
        <div aria-hidden className="relative mt-1.5 h-4 text-[0.6875rem] text-tenue">
          {marcas.map((m, j) => (
            <span key={j} className={cx('absolute -translate-x-1/2', j === i && 'font-semibold text-tinta')} style={{ left: `${(puntos[j][0] / ancho) * 100}%` }}>
              {m}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Hoy contra ayer: ayer como línea fantasma ──────────────────────────────

export type PuntoXY = { x: number; y: number }

export function LineaAyer({
  hoy,
  ayer,
  ayerAhora,
  ticksX,
  ticksY,
  textoX = (x) => `${Math.floor(x)}\u00a0h`,
  formato,
  formatoEje = formato,
  nombreHoy = 'Hoy',
  nombreAyer = 'Ayer',
  ancho = 520,
  alto = 200,
  etiqueta,
  className,
  cargando,
  vacia,
}: {
  hoy: readonly PuntoXY[]
  ayer: readonly PuntoXY[]
  /** Lo que llevaba ayer a la hora del último punto de hoy (marca hueca sobre la línea fantasma). */
  ayerAhora?: number
  ticksX: readonly number[]
  ticksY: readonly number[]
  textoX?: (x: number) => string
  formato: (v: number) => string
  formatoEje?: (v: number) => string
  nombreHoy?: string
  nombreAyer?: string
  ancho?: number
  alto?: number
  etiqueta: string
  className?: string
} & EstadoGrafica) {
  const id = useId()
  const e = useEntrada()
  const [activa, setActiva] = useState<number | null>(null)
  const [teclado, setTeclado] = useState(false)
  const estado = estadoDe({ cargando, vacia, forma: 'linea', alto, className }, hoy.length > 1 && ayer.length > 1)
  if (estado) return estado
  const x0 = ayer[0].x
  const x1 = ayer[ayer.length - 1].x
  // La escala llega al dato más alto aunque pase de la última marca (ayer cerró arriba de la raya de $60k).
  const top = Math.max(...ticksY, ...hoy.map((p) => p.y), ...ayer.map((p) => p.y))
  const izq = 4
  const der = 10
  const arriba = 24
  const abajo = 2
  const px = (x: number) => izq + ((x - x0) / (x1 - x0)) * (ancho - izq - der)
  const py = (y: number) => arriba + (1 - y / top) * (alto - arriba - abajo)
  const pHoy = hoy.map((p) => [px(p.x), py(p.y)] as const)
  const pAyer = ayer.map((p) => [px(p.x), py(p.y)] as const)
  // Lo acumulado nunca baja: la curva no se pasa de sus puntos, ni por debajo de cero ni de lado en los primeros minutos de la hora.
  const dHoy = trazo(pHoy, undefined, true)
  const fin = pHoy[pHoy.length - 1]
  const finAyer = pAyer[pAyer.length - 1]
  // Ya tarde y con ventas parecidas, los dos nombres caen en el mismo sitio: el de hoy sube un renglón.
  const seTocan = (finAyer[0] - fin[0]) / ancho < 0.3 && Math.abs(finAyer[1] - fin[1]) / alto < 0.2
  // El cursor recorre las horas de ayer (un punto por hora); lo de hoy sólo existe hasta donde llegó.
  const idx = activa
  const xs = ayer.map((p) => p.x)
  const xAct = idx !== null ? xs[idx] : null
  const hoyEn = xAct === null ? undefined : hoy.find((p) => Math.abs(p.x - xAct) < 0.01)
  const pct = (v: number, tot: number) => `${(v / tot) * 100}%`
  const lectura = idx === null ? '' : `${textoX(xs[idx])} · ${nombreHoy} ${hoyEn ? formato(hoyEn.y) : '—'} · ${nombreAyer} ${formato(ayer[idx].y)}`
  const alPuntero = (ev: PointerEvent<HTMLDivElement>) => {
    const r = ev.currentTarget.getBoundingClientRect()
    const x = x0 + (((ev.clientX - r.left) / r.width) * ancho - izq) * ((x1 - x0) / (ancho - izq - der))
    setTeclado(false)
    setActiva(masCercano(xs, x))
  }
  return (
    <div ref={e.ref} {...e.attrs} className={className}>
      <div
        role="group"
        tabIndex={0}
        aria-label={`${etiqueta}. Con las flechas se recorre hora por hora.`}
        onKeyDown={teclaPuntos(ayer.length, idx ?? ayer.length - 1, (j) => {
          setTeclado(true)
          setActiva(j)
        })}
        onBlur={() => {
          setActiva(null)
          setTeclado(false)
        }}
        onPointerMove={alPuntero}
        onPointerDown={alPuntero}
        onPointerLeave={(ev) => ev.pointerType === 'mouse' && setActiva(null)}
        className="relative touch-pan-y rounded-control outline-offset-6"
        style={{ containerType: 'inline-size' }}
      >
        <svg aria-hidden viewBox={`0 0 ${ancho} ${alto}`} className="block h-auto w-full overflow-visible">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--a-acento)" stopOpacity="0.55" />
              <stop offset="0.6" stopColor="var(--a-acento)" stopOpacity="0.12" />
              <stop offset="1" stopColor="var(--a-acento)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticksY.map((t) => (
            <line key={t} x1={izq} x2={ancho - der} y1={py(t)} y2={py(t)} stroke="var(--a-raya)" strokeWidth={1} strokeDasharray={t === 0 ? undefined : '1 4'} strokeLinecap="round" />
          ))}
          {/* Ayer: la línea fantasma, más fina y más tenue; se traza primero. */}
          <Ruta d={trazo(pAyer, undefined, true)} pathLength={1} fill="none" stroke="var(--g-tenue)" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className="g-fantasma" />
          <Ruta d={`${dHoy} L${fin[0].toFixed(1)},${py(0).toFixed(1)} L${pHoy[0][0].toFixed(1)},${py(0).toFixed(1)} Z`} fill={`url(#${id})`} className="g-area" />
          <Ruta d={dHoy} pathLength={1} fill="none" stroke="var(--a-tinta)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="g-trazo" />
          {ayerAhora !== undefined && (
            <g className="g-area">
              <line x1={fin[0]} x2={fin[0]} y1={py(ayerAhora)} y2={fin[1]} stroke="var(--a-tinta)" strokeOpacity={0.45} strokeWidth={1.2} strokeDasharray="2 3" />
              <circle cx={fin[0]} cy={py(ayerAhora)} r={3.4} fill="var(--a-solido)" stroke="var(--g-tenue)" strokeWidth={1.6} />
            </g>
          )}
          {/* Hoy termina en un punto con halo: es la hora en que estamos. */}
          <g
            className="g-pos"
            style={{
              transform: `translate(${fin[0].toFixed(1)}px, ${fin[1].toFixed(1)}px)`,
            }}
          >
            <g className="g-punto" style={vars({ '--f': 1 })}>
              <circle r={8} fill="var(--a-acento)" opacity={0.6} />
              <circle r={3.8} fill="var(--a-tinta)" stroke="var(--a-solido)" strokeWidth={1.2} />
            </g>
          </g>
          {idx !== null && (
            <g>
              <line x1={px(xs[idx])} x2={px(xs[idx])} y1={arriba - 6} y2={py(0)} stroke="var(--a-tinta)" strokeOpacity={0.3} strokeWidth={1} />
              <circle cx={px(xs[idx])} cy={py(ayer[idx].y)} r={3.4} fill="var(--a-solido)" stroke="var(--g-tenue)" strokeWidth={1.6} />
              {hoyEn && <circle cx={px(hoyEn.x)} cy={py(hoyEn.y)} r={3.6} fill="var(--a-tinta)" stroke="var(--a-solido)" strokeWidth={1.2} />}
            </g>
          )}
        </svg>
        {/* Los nombres van pegados a sus líneas, no en una leyenda aparte. */}
        <span
          aria-hidden
          className="g-aparece pointer-events-none absolute text-[0.75rem] font-medium whitespace-nowrap text-tinta tabular-nums"
          style={{
            left: pct(fin[0], ancho),
            top: pct(seTocan ? Math.min(fin[1], finAyer[1]) : fin[1], alto),
            translate: seTocan ? 'calc(-100% - 12px) calc(-200% - 8px)' : 'calc(-100% - 12px) calc(-100% - 6px)',
          }}
        >
          {nombreHoy} {formato(hoy[hoy.length - 1].y)}
        </span>
        <span
          aria-hidden
          data-oculta={idx !== null ? '' : undefined}
          className="g-aparece pointer-events-none absolute text-[0.75rem] whitespace-nowrap text-suave tabular-nums"
          style={{
            left: pct(finAyer[0], ancho),
            top: pct(finAyer[1], alto),
            translate: 'calc(-100% - 2px) calc(-100% - 8px)',
          }}
        >
          {nombreAyer} {formato(ayer[ayer.length - 1].y)}
        </span>
        {ticksY.map((t) => (
          <span key={t} aria-hidden className="pointer-events-none absolute left-0 text-[0.6875rem] text-tenue tabular-nums" style={{ top: pct(py(t), alto), translate: '0 -115%' }}>
            {t === 0 ? '' : formatoEje(t)}
          </span>
        ))}
        <span className="sr-only" aria-live="polite">
          {teclado ? lectura : ''}
        </span>
        {idx !== null && (
          <div
            aria-hidden
            className="a-pildora g-flota pointer-events-none absolute top-0 left-0 z-10 tabular-nums"
            data-tono="solido"
            style={{
              translate: `calc(clamp(50%, ${(px(xs[idx]) / ancho) * 100}cqw, 100cqw - 50%) - 50%) -115%`,
            }}
          >
            {lectura}
          </div>
        )}
      </div>
      <div aria-hidden className="relative mt-1.5 h-4 text-[0.6875rem] text-tenue tabular-nums">
        {ticksX.map((t) => (
          <span key={t} className="absolute -translate-x-1/2" style={{ left: pct(px(t), ancho) }}>
            {textoX(t)}
          </span>
        ))}
      </div>
    </div>
  )
}

// ─── Medidor de media luna ──────────────────────────────────────────────────

const ARCO = 'M16,100 A84,84 0 0 1 184,100'

/**
 * Una media luna que se llena hasta `valor` (0 a 1; más de 1 la deja llena). Lo que va al centro lo pone quien la usa.
 * Las marcas de adentro son la escala: cada 5 %, más largas cada 25 %.
 */
export function Medidor({
  valor,
  etiqueta,
  inicio = '0',
  fin = 'Meta',
  className,
  children,
  cargando,
  vacia,
}: {
  valor: number
  etiqueta: string
  inicio?: string
  fin?: string
  className?: string
  children?: ReactNode
} & EstadoGrafica) {
  const e = useEntrada()
  const estado = estadoDe({ cargando, vacia, forma: 'medidor', alto: 120, className }, Number.isFinite(valor))
  if (estado) return estado
  return (
    <div ref={e.ref} {...e.attrs} className={cx('mx-auto w-full max-w-[28rem]', className)}>
      <div className="relative">
        <svg role="img" aria-label={etiqueta} viewBox="0 0 200 108" className="block w-full overflow-visible">
          <path d={ARCO} fill="none" stroke="var(--g-pista)" strokeWidth={14} strokeLinecap="round" />
          <g className="g-area" aria-hidden>
            {Array.from({ length: 21 }, (_, j) => {
              const a = Math.PI * (1 - j / 20)
              const largo = j % 5 === 0 ? 9 : 5
              return (
                <line
                  key={j}
                  x1={100 + Math.cos(a) * 64}
                  y1={100 - Math.sin(a) * 64}
                  x2={100 + Math.cos(a) * (64 - largo)}
                  y2={100 - Math.sin(a) * (64 - largo)}
                  stroke="var(--g-tenue)"
                  strokeWidth={1.4}
                  strokeLinecap="round"
                />
              )
            })}
          </g>
          <path d={ARCO} pathLength={1} fill="none" stroke="var(--a-tinta)" strokeWidth={14} strokeLinecap="round" className="g-arco" style={vars({ '--g-v': Math.max(0, Math.min(1, valor)) })} />
        </svg>
        <div className="absolute inset-x-[22%] bottom-0 text-center">{children}</div>
      </div>
      {/* Los extremos van debajo del arco, centrados bajo cada punta y con aire respecto al trazo redondeado. */}
      <div aria-hidden className="relative mt-3 h-4 text-[0.6875rem] text-tenue">
        <span className="absolute left-[8%] -translate-x-1/2 whitespace-nowrap tabular-nums">{inicio}</span>
        <span className="absolute left-[92%] -translate-x-1/2 whitespace-nowrap tabular-nums">{fin}</span>
      </div>
    </div>
  )
}

// ─── Anillos de progreso ────────────────────────────────────────────────────

export type MetaAnillo = {
  clave: string
  nombre: string
  /** Avance hacia la meta: 0 a 1 (más de 1 es meta superada y el anillo se queda lleno). */
  valor: number
  /** Lo que va al centro (la cifra). */
  centro: ReactNode
  /** Bajo el nombre: lo que falta o lo que se logró. */
  pie: string
}

export function Anillos({
  metas,
  etiqueta,
  className,
  cargando,
  vacia,
}: {
  metas: readonly MetaAnillo[]
  etiqueta: string
  className?: string
} & EstadoGrafica) {
  const e = useEntrada()
  const estado = estadoDe({ cargando, vacia, forma: 'anillos', alto: 150, className }, metas.length > 0)
  if (estado) return estado
  return (
    <div ref={e.ref} {...e.attrs} role="group" aria-label={etiqueta} className={cx('grid gap-x-3', className)} style={{ gridTemplateColumns: `repeat(${metas.length}, minmax(0, 1fr))` }}>
      {metas.map((m, j) => {
        const lograda = m.valor >= 1
        return (
          <div key={m.clave} className="flex min-w-0 flex-col items-center text-center">
            <div className="relative aspect-square w-full max-w-[10.5rem]">
              <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90">
                <circle cx={50} cy={50} r={41} fill="none" stroke="var(--g-pista)" strokeWidth={9} />
                <circle
                  cx={50}
                  cy={50}
                  r={41}
                  pathLength={1}
                  fill="none"
                  stroke="var(--a-tinta)"
                  strokeWidth={9}
                  strokeLinecap="round"
                  className="g-arco"
                  style={vars({
                    '--g-v': Math.max(0, Math.min(1, m.valor)),
                    '--j': j,
                  })}
                />
              </svg>
              <div className="absolute inset-0 grid place-items-center">
                <div className="px-[16%]">{m.centro}</div>
              </div>
            </div>
            <p className="mt-2.5 text-[0.8125rem] leading-tight font-medium text-pretty">{m.nombre}</p>
            <p className={cx('mt-1 flex items-start justify-center gap-1 text-[0.75rem] leading-tight tabular-nums max-sm:min-h-[2lh]', lograda ? 'font-medium text-bien' : 'text-suave')}>
              {lograda && <Ico icon={Tick02Icon} size={13} stroke={2.2} />}
              {m.pie}
            </p>
          </div>
        )
      })}
    </div>
  )
}

// ─── Mapa de calor: día × hora ──────────────────────────────────────────────

// Cinco pasos de una sola tinta, de claro a oscuro. El nivel lo dice la tinta, y también la lectura de abajo y la tabla oculta.
// Del tercero en adelante el relleno solo ya pasa de 3:1 contra la tarjeta; los dos primeros llevan además un filo (graficas.css).
const PASOS = [0.1, 0.27, 0.48, 0.72, 0.95]
const nivel = (v: number) => (v < 20 ? 0 : v < 40 ? 1 : v < 60 ? 2 : v < 80 ? 3 : 4)

export function MapaCalor({
  filas,
  columnas,
  valores,
  ahora,
  unidad,
  etiqueta,
  className,
  cargando,
  vacia,
}: {
  filas: readonly { nombre: string; corto: string }[]
  /** Las horas (9 a 22). */
  columnas: readonly number[]
  /** % por fila y columna, de 0 a 100. */
  valores: readonly (readonly number[])[]
  /** La celda de este momento: el día y la hora en curso. */
  ahora?: { fila: number; col: number }
  /** Qué mide, para la lectura: «de las mesas ocupadas». */
  unidad: string
  etiqueta: string
  className?: string
} & EstadoGrafica) {
  const e = useEntrada()
  const [activa, setActiva] = useState<[number, number] | null>(null)
  const [teclado, setTeclado] = useState(false)
  const estado = estadoDe({ cargando, vacia, forma: 'calor', alto: 190, className }, valores.length > 0)
  if (estado) return estado
  let pico: [number, number] = [0, 0]
  valores.forEach((f, r) => f.forEach((v, c) => v > valores[pico[0]][pico[1]] && (pico = [r, c])))
  const nf = filas.length
  const nc = columnas.length
  const lee = ([r, c]: [number, number]) => `${filas[r].nombre[0].toUpperCase()}${filas[r].nombre.slice(1)} ${columnas[c]} h · ${valores[r][c]} % ${unidad}`
  const tecla = (ev: KeyboardEvent) => {
    const [fr, fc] = activa ?? (ahora ? [ahora.fila, ahora.col] : pico)
    const d = ev.key === 'ArrowRight' ? [0, 1] : ev.key === 'ArrowLeft' ? [0, -1] : ev.key === 'ArrowDown' ? [1, 0] : ev.key === 'ArrowUp' ? [-1, 0] : null
    const salto = ev.key === 'Home' ? 0 : ev.key === 'End' ? nc - 1 : null
    if (!d && salto === null) return
    ev.preventDefault()
    setTeclado(true)
    setActiva(d ? [Math.min(nf - 1, Math.max(0, fr + d[0])), Math.min(nc - 1, Math.max(0, fc + d[1]))] : [fr, salto as number])
  }
  return (
    <div ref={e.ref} {...e.attrs} className={className}>
      {/* El texto de la gráfica para lector de pantalla: la tabla completa. */}
      <div className="sr-only">
        <table>
          <caption>{etiqueta}</caption>
          <thead>
            <tr>
              <th scope="col">Día</th>
              {columnas.map((h) => (
                <th key={h} scope="col">
                  {h}&nbsp;h
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f, j) => (
              <tr key={f.nombre}>
                <th scope="row">{f.nombre}</th>
                {valores[j].map((v, k) => (
                  <td key={k}>{v}&nbsp;%</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div
        role="group"
        tabIndex={0}
        aria-label="Mapa de calor. Con las flechas se recorre día por día y hora por hora; la tabla completa está arriba."
        onKeyDown={tecla}
        onBlur={() => {
          setActiva(null)
          setTeclado(false)
        }}
        onPointerLeave={(ev) => ev.pointerType === 'mouse' && setActiva(null)}
        className="rounded-control outline-offset-6"
      >
        <div
          aria-hidden
          className="grid gap-[3px]"
          style={{
            gridTemplateColumns: `2.25rem repeat(${nc}, minmax(0, 1fr))`,
          }}
        >
          <span />
          {columnas.map((h, k) => (
            <span
              key={h}
              className={cx('pb-1 text-center text-[0.6875rem] text-tenue tabular-nums', ahora?.col === k && 'font-semibold text-tinta', k % 2 === 1 && ahora?.col !== k && 'max-sm:invisible')}
            >
              {h}
            </span>
          ))}
          {filas.map((f, j) => (
            <div key={f.nombre} className="contents">
              <span className={cx('flex items-center text-[0.6875rem] text-tenue', ahora?.fila === j && 'font-semibold text-tinta')}>{f.corto}</span>
              {valores[j].map((v, k) => {
                const dentro = activa?.[0] === j && activa?.[1] === k
                const esAhora = ahora?.fila === j && ahora?.col === k
                const entra = () => {
                  setTeclado(false)
                  setActiva([j, k])
                }
                return (
                  <span
                    key={k}
                    onPointerEnter={entra}
                    onPointerDown={entra}
                    data-n={nivel(v)}
                    data-dentro={dentro ? '' : undefined}
                    data-ahora={esAhora ? '' : undefined}
                    className="g-celda h-[1.375rem] rounded-[5px] max-sm:h-[1.125rem]"
                    style={vars({ '--r': j, '--c': k, '--g-p': PASOS[nivel(v)] * 100 })}
                  />
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p aria-live={teclado ? 'polite' : 'off'} className="g-lectura min-w-0 flex-1 text-[0.8125rem] text-suave tabular-nums">
          {/* Las dos lecturas comparten sitio: la tarjeta no cambia de alto al mirar una celda. */}
          <span aria-hidden={activa ? true : undefined} className={cx(activa && 'invisible')}>
            {ahora && (
              <>
                Ahora: <span className="font-medium text-tinta">{lee([ahora.fila, ahora.col])}</span> ·{' '}
              </>
            )}
            Pico: <span className="font-medium text-tinta">{lee(pico)}</span>
          </span>
          <span aria-hidden={activa ? undefined : true} className={cx('font-medium text-tinta', !activa && 'invisible')}>
            {lee(activa ?? pico)}
          </span>
        </p>
        <div aria-hidden className="flex items-center gap-1.5 text-[0.6875rem] text-tenue">
          Menos
          {PASOS.map((p, j) => (
            <span key={p} data-n={j} className="g-paso size-3 rounded-[4px]" style={vars({ '--g-p': p * 100 })} />
          ))}
          Más
        </div>
      </div>
    </div>
  )
}
