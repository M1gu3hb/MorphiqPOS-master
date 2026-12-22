import { ArrowDown02Icon, CheckmarkCircle02Icon, RefreshIcon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { flushSync } from 'react-dom'

import { clamp } from '@/components/liquid-glass/engine'
import { GATHER, leanPage, warmLean, type PageLean } from '@/components/liquid-glass/glass-gather'
import { cx } from '@/site/ui'

import { canFx, canMove, type Point } from '../fx'
import { mxn } from '../mx'
import { PhoneFrame, StatusPill } from '../parts'
import { Ico, RecipeSection, drive, pageBusy, useRelojEscena, wait } from './kit'
import { PATTERNS } from './meta'

// 08 · Actualizar arrastrando: la página se deja jalar. Con el primer movimiento se abre `leanPage`
// (del kit) en el indicador, que queda vivo (`keep`); la inclinación sube con el jalón y, al soltar
// pasado el umbral, se sostiene mientras llegan los datos. Con los datos en pantalla se abre una
// inclinación nueva (con su foto nueva) y se suelta con una onda: lo nuevo llega con ella.

/** Px de jalón (ya con resistencia) para actualizar, lo más que baja y cuánto se queda inclinada mientras carga. */
const UMBRAL = 64
const TOPE = 112
const ESPERA = 0.55
/** Hasta dónde llega la inclinación (px CSS): la lista, no la página entera. */
const SPAN = 230
/** El indicador mide 36 px y baja desde 8 px arriba de la lista. */
const ALTO = 44
const CIRCULO = 2 * Math.PI * 8

type Pedido = { id: string; folio: number; canal: string; detalle: string; total: number; estado: 'Preparando' | 'Listo' | 'Entregado'; cuando: string; nuevo?: boolean }

const PEDIDOS: Pedido[] = [
  { id: 't318', folio: 318, canal: 'Mesa 4', detalle: '3 al pastor, 1 gringa, 2 aguas', total: 214, estado: 'Preparando', cuando: 'hace 2 min' },
  { id: 't317', folio: 317, canal: 'Para llevar', detalle: 'Orden de 5 de suadero', total: 135, estado: 'Listo', cuando: 'hace 6 min' },
  { id: 't316', folio: 316, canal: 'Didi Food', detalle: '2 volcanes, 1 horchata', total: 168, estado: 'Entregado', cuando: 'hace 11 min' },
  { id: 't315', folio: 315, canal: 'Mesa 2', detalle: 'Quesadilla de flor, 2 de bistec', total: 142, estado: 'Entregado', cuando: 'hace 18 min' },
]
const LLEGAN: Pedido[][] = [
  [
    { id: 't320', folio: 320, canal: 'Mesa 7', detalle: 'Alambre de res, 3 de harina', total: 189, estado: 'Preparando', cuando: 'ahora' },
    { id: 't319', folio: 319, canal: 'Rappi', detalle: '4 al pastor con todo, 1 Jamaica', total: 176, estado: 'Preparando', cuando: 'hace 1 min' },
  ],
  [
    { id: 't322', folio: 322, canal: 'Uber Eats', detalle: '2 gringas, 1 coca de vidrio', total: 158, estado: 'Preparando', cuando: 'ahora' },
    { id: 't321', folio: 321, canal: 'Para llevar', detalle: '10 de pastor, salsa verde aparte', total: 250, estado: 'Preparando', cuando: 'hace 1 min' },
  ],
]

const TONO = { Preparando: 'warn', Listo: 'ok', Entregado: 'neutral' } as const

const ease = (t: number) => t * t * (3 - 2 * t)
const easeOut = (t: number) => 1 - (1 - t) ** 3

/** El jalón con resistencia: 0.6 del dedo hasta el umbral y, de ahí, cada vez menos. */
const resiste = (dy: number) => {
  const p = Math.max(0, dy) * 0.6
  return p <= UMBRAL ? p : Math.min(TOPE, UMBRAL + (p - UMBRAL) * 0.35)
}

const CODE = `import { GATHER, leanPage, type PageLean } from '@/components/liquid-glass/glass-gather'

// 1 · Con el primer movimiento del dedo: la foto de la página se toma UNA vez.
const abrir = () =>
  leanPage(punto, { span: 230, keep: indicador, skip: (el) => el === indicador, above: lista.top })

// 2 · Mientras jala: la página cede con el jalón (con resistencia).
function alMover(dy: number) {
  const jalon = resiste(dy)
  const p = Math.min(1, jalon / UMBRAL)
  inclinacion?.lean(0.95 * p ** 1.3, 0.5 * p)
  setListo(p >= 1)                                 // «Suelta para actualizar»
}

// 3 · Al soltar pasado el umbral: se sostiene mientras llegan los datos.
async function alSoltar() {
  if (jalon < UMBRAL) return regresar()            // un resorte y inclinacion.end()
  animar(220, (k) => inclinacion?.lean(0.95 - 0.4 * k))
  const nuevos = await api.pedidos({ desde: ultimo })

  // 4 · Los datos van primero; luego una inclinación NUEVA (su foto ya los trae) que se suelta con una onda.
  flushSync(() => setPedidos((lista) => [...nuevos, ...lista]))
  const suelta = leanPage(punto, { span: 230, keep: indicador, skip: (el) => el === indicador, above: lista.top })
  suelta?.lean(0.55)                               // toma el relevo de la anterior, sin parpadeo
  animar(1000, (k, t) => {
    suelta?.lean(0.55 * Math.max(0, 1 - t / 260) ** 2)
    suelta?.ripple(GATHER.peek + (1 - GATHER.peek) * (1 - (1 - k) ** 2.4), (1 - k) ** 1.2 * 0.9)
  }).then(() => suelta?.end())
}

// 5 · En táctil la lista deja pasar el desplazamiento de la página (touch-action: pan-y) y el primer
//     movimiento decide: hacia abajo es jalón (se cancela el desplazamiento); hacia arriba, la página.
lista.addEventListener('touchmove', (e) => modo === 'jalon' && e.preventDefault(), { passive: false })`

type Fase = 'quieto' | 'jalando' | 'cargando' | 'listo'

export function Actualizar() {
  const [pedidos, setPedidos] = useState(PEDIDOS)
  const [ronda, setRonda] = useState(0)
  const [fase, setFase] = useState<Fase>('quieto')
  const [basta, setBasta] = useState(false)
  const [nota, setNota] = useState('')
  const [hecho, setHecho] = useState<string | null>(null)
  const [reloj, sello] = useRelojEscena('14:06')

  const lista = useRef<HTMLDivElement>(null)
  const indicador = useRef<HTMLDivElement>(null)
  const arco = useRef<SVGCircleElement>(null)
  const inclinacion = useRef<PageLean | null>(null)
  const punto = useRef<Point>({ x: 0, y: 0 })
  const arriba = useRef(0)
  const jalon = useRef(0)
  const gesto = useRef<{ id: number; y: number; activo: boolean } | null>(null)
  const parar = useRef<() => void>(() => {})
  const fases = useRef<Fase>('quieto')
  const vivo = useRef(true)

  const cambiaFase = (f: Fase) => {
    fases.current = f
    setFase(f)
  }

  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
      parar.current()
      inclinacion.current?.end()
    }
  }, [])

  // En pantallas táctiles la lista deja pasar el desplazamiento vertical de la página (touch-action: pan-y):
  // con el primer movimiento se decide. Hacia abajo es un jalón (se cancela el desplazamiento y siguen los
  // eventos de puntero); hacia arriba, la página se desplaza como siempre. Así la demo no atrapa el dedo.
  useEffect(() => {
    const el = lista.current
    if (!el) return
    let y0 = 0
    let modo: 'jalon' | 'pagina' | null = null
    const empieza = (e: TouchEvent) => {
      y0 = e.touches[0]?.clientY ?? 0
      modo = e.touches.length > 1 || fases.current !== 'quieto' ? 'pagina' : null
    }
    const mueve = (e: TouchEvent) => {
      if (modo === null) {
        const dy = (e.touches[0]?.clientY ?? y0) - y0
        if (Math.abs(dy) < 3) return
        modo = dy > 0 ? 'jalon' : 'pagina'
      }
      if (modo === 'jalon' && e.cancelable) e.preventDefault()
    }
    el.addEventListener('touchstart', empieza, { passive: true })
    el.addEventListener('touchmove', mueve, { passive: false })
    return () => {
      el.removeEventListener('touchstart', empieza)
      el.removeEventListener('touchmove', mueve)
    }
  }, [])

  /** Dónde se recoge la página: el centro del indicador cuando llega al umbral. */
  const mide = () => {
    const box = lista.current?.getBoundingClientRect()
    if (!box) return
    arriba.current = box.top
    punto.current = { x: box.left + box.width / 2, y: box.top + UMBRAL - ALTO + 18 }
  }

  const opciones = () => {
    const keep = indicador.current ?? undefined
    return { span: SPAN, keep, skip: (el: Element) => el === keep, above: Math.max(0, arriba.current) }
  }

  /** Abre una inclinación (si se puede y nada más inclina la página). */
  const abre = () => {
    if (!canFx() || pageBusy(inclinacion.current?.canvas)) return null
    const nueva = leanPage(punto.current, opciones())
    inclinacion.current = nueva
    return nueva
  }

  /** Pinta un cuadro: el indicador en `px`, su arco y cuánto entra la página (por defecto, según el jalón). */
  const pinta = (px: number, gather?: number) => {
    jalon.current = px
    const el = indicador.current
    if (el) {
      el.style.translate = `-50% ${(px - ALTO).toFixed(1)}px`
      el.style.opacity = clamp(px / 26).toFixed(3)
    }
    const p = clamp(px / UMBRAL)
    arco.current?.style.setProperty('stroke-dashoffset', ((1 - p) * CIRCULO).toFixed(2))
    const l = inclinacion.current
    if (!l) return
    if (!l.canvas.isConnected) {
      // Un scroll o un cambio de tamaño la terminó: la lista sigue sin ella.
      inclinacion.current = null
      return
    }
    const g = gather ?? 0.95 * p ** 1.3 + 0.25 * clamp((px - UMBRAL) / (TOPE - UMBRAL))
    l.lean(g, Math.min(0.6, g * 0.55))
  }

  /** Una animación de `ms` al reloj de cuadros del motor; sin movimiento, salta al final. */
  const anima = (ms: number, frame: (k: number, t: number) => void) =>
    new Promise<void>((done) => {
      parar.current()
      const total = canMove() ? ms : 0
      let t = -1
      let fin = false
      const corta = drive((dt) => {
        if (fin) return false
        t = t < 0 ? 0 : t + Math.min(dt, 1 / 30) * 1000
        const k = total <= 0 ? 1 : Math.min(1, t / total)
        frame(k, t)
        if (k < 1) return true
        fin = true
        done()
        return false
      })
      parar.current = () => {
        if (fin) return
        fin = true
        corta()
        done()
      }
    })

  const regresa = async () => {
    const desde = jalon.current
    const g0 = desde > 0 ? 0.95 * clamp(desde / UMBRAL) ** 1.3 : 0
    await anima(240, (k) => pinta(desde * (1 - easeOut(k)), g0 * (1 - easeOut(k))))
    inclinacion.current?.end()
    inclinacion.current = null
    if (vivo.current) cambiaFase('quieto')
  }

  /** Llegan los datos: van primero, luego una inclinación nueva que se suelta con una onda. */
  const llegan = async () => {
    const tanda = LLEGAN[ronda]
    flushSync(() => {
      if (tanda) {
        setPedidos((lista) => [...tanda.map((p) => ({ ...p, nuevo: true })), ...lista.map((p) => ({ ...p, nuevo: false }))])
        setRonda((r) => r + 1)
      }
      setHecho(sello())
      setNota(tanda ? `${tanda.length} pedidos nuevos` : 'Todo al día')
      cambiaFase('listo')
    })
    const antes = inclinacion.current
    // La inclinación nueva toma el relevo de la anterior en el mismo instante (su primer cuadro se
    // dibuja antes de pintar): no hay parpadeo, y su foto ya trae los pedidos nuevos.
    const nueva = antes?.canvas.isConnected && canFx() && !pageBusy(antes.canvas) ? leanPage(punto.current, opciones()) : null
    if (!nueva) antes?.end()
    inclinacion.current = nueva
    nueva?.lean(ESPERA, ESPERA * 0.55)
    await anima(1000, (k, t) => {
      if (!nueva?.canvas.isConnected) return
      const g = ESPERA * Math.max(0, 1 - t / 260) ** 2
      nueva.lean(g, Math.min(1, g))
      nueva.ripple(GATHER.peek + (1 - GATHER.peek) * (1 - (1 - k) ** 2.4), (1 - k) ** 1.2 * ease(clamp(t / 140)) * 0.9)
    })
    nueva?.end()
    if (inclinacion.current === nueva) inclinacion.current = null
    await wait(700)
    if (!vivo.current) return
    // El indicador se va hacia arriba.
    await anima(260, (k) => pinta(UMBRAL * (1 - easeOut(k)), 0))
    if (vivo.current) cambiaFase('quieto')
  }

  const carga = async () => {
    cambiaFase('cargando')
    const desde = jalon.current
    const g0 = inclinacion.current ? 0.95 * clamp(desde / UMBRAL) ** 1.3 + 0.25 * clamp((desde - UMBRAL) / (TOPE - UMBRAL)) : 0
    // El indicador se acomoda en el umbral y la página se queda inclinada mientras responde el servidor.
    await anima(220, (k) => pinta(desde + (UMBRAL - desde) * easeOut(k), g0 + (ESPERA - g0) * easeOut(k)))
    await wait(1300)
    if (vivo.current) await llegan()
  }

  // ─── El gesto ───
  const baja = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0 || fases.current !== 'quieto') return
    gesto.current = { id: e.pointerId, y: e.clientY, activo: false }
  }
  const mueve = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesto.current
    if (!g || e.pointerId !== g.id) return
    const dy = e.clientY - g.y
    if (!g.activo) {
      if (dy < 6) return
      g.activo = true
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {}
      mide()
      cambiaFase('jalando')
      // La foto de la página se toma aquí, con el primer movimiento (no al tocar).
      abre()
    }
    const px = resiste(dy - 6)
    pinta(px)
    const ya = px >= UMBRAL
    if (ya !== basta) setBasta(ya)
  }
  const suelta = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesto.current
    if (!g || e.pointerId !== g.id) return
    gesto.current = null
    if (!g.activo) return
    setBasta(false)
    if (jalon.current >= UMBRAL) void carga()
    else void regresa()
  }

  /** El mismo flujo sin gesto: para el botón (teclado, ratón). */
  const refresca = async () => {
    if (fases.current !== 'quieto') return
    mide()
    cambiaFase('cargando')
    abre()
    await carga()
  }

  const reiniciar = () => {
    if (fases.current !== 'quieto') return
    setPedidos(PEDIDOS)
    setRonda(0)
    setHecho(null)
    setNota('')
  }

  const texto =
    fase === 'cargando' ? 'Actualizando…' : fase === 'listo' ? nota : basta ? 'Suelta para actualizar' : 'Desliza para actualizar'

  return (
    <RecipeSection
      meta={PATTERNS.actualizar}
      code={CODE}
      file="jalar-para-actualizar.tsx"
      onReset={reiniciar}
      resetDisabled={fase !== 'quieto'}
      hint="Arrastra la lista hacia abajo y suelta cuando diga «Suelta para actualizar». Sin arrastrar: el botón de actualizar, arriba a la derecha."
    >
      <PhoneFrame label="Pedidos de Taquería Los Cuates" time={reloj}>
        <div className="flex items-start justify-between gap-2 px-4 pt-1 pb-2">
          <div className="flex min-w-0 flex-col">
            <p className="truncate text-micro text-faint">Taquería Los Cuates</p>
            <h3 className="text-[15px] leading-tight font-semibold text-foreground">Pedidos de hoy</h3>
            <p aria-live="polite" className="truncate text-micro text-muted-foreground">
              {hecho ? `Actualizado ${hecho}` : 'Actualizado hace 2 min'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Actualizar pedidos"
            disabled={fase !== 'quieto'}
            onPointerEnter={() => {
              mide()
              if (canFx() && !pageBusy()) warmLean(punto.current, opciones())
            }}
            onClick={() => void refresca()}
            className="press grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
          >
            <Ico icon={RefreshIcon} size={15} />
          </button>
        </div>

        <div
          ref={lista}
          onPointerDown={baja}
          onPointerMove={mueve}
          onPointerUp={suelta}
          onPointerCancel={suelta}
          className="relative flex-1 touch-pan-y overflow-hidden select-none"
        >
          {/* El indicador: vivo mientras la página se inclina (keep), y fuera de la foto. */}
          <div
            ref={indicador}
            aria-hidden
            className="absolute top-0 left-1/2 z-10 flex h-9 items-center gap-2 rounded-full border border-border-strong bg-surface pr-3.5 pl-2 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.45)]"
            style={{ translate: `-50% ${-ALTO}px`, opacity: 0 }}
          >
            <span className="relative grid size-5 place-items-center">
              {fase === 'listo' ? (
                <Ico icon={CheckmarkCircle02Icon} size={18} className="text-ok" />
              ) : (
                <>
                  <svg viewBox="0 0 20 20" className={cx('absolute inset-0 size-5 -rotate-90', fase === 'cargando' && 'pat-spin')}>
                    <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="2" className="text-border-strong" />
                    <circle
                      ref={arco}
                      cx="10"
                      cy="10"
                      r="8"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray={`${CIRCULO} ${CIRCULO}`}
                      strokeDashoffset={fase === 'cargando' ? CIRCULO * 0.7 : CIRCULO}
                      className="text-brand"
                    />
                  </svg>
                  {fase !== 'cargando' && <Ico icon={ArrowDown02Icon} size={11} stroke={2.4} className={cx('text-brand transition-transform duration-200', basta && 'rotate-180')} />}
                </>
              )}
            </span>
            <span className="text-micro font-semibold whitespace-nowrap text-foreground">{texto}</span>
          </div>
          <span role="status" className="sr-only">
            {fase === 'cargando' ? 'Actualizando pedidos' : fase === 'listo' ? nota : ''}
          </span>

          <ul className="flex flex-col gap-2 px-3 pt-1 pb-3">
            {pedidos.map((p) => (
              <li key={p.id} className={cx('flex flex-col gap-1 rounded-2xl border px-3 py-2.5', p.nuevo ? 'border-brand/35 bg-brand/[0.06]' : 'border-border bg-background')}>
                <p className="flex items-baseline justify-between gap-2 text-[13px] leading-tight font-semibold text-foreground">
                  <span className="flex min-w-0 items-baseline gap-1.5">
                    <span className="font-mono text-micro text-faint">#{p.folio}</span>
                    <span className="truncate">{p.canal}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">{mxn(p.total)}</span>
                </p>
                <p className="truncate text-micro text-muted-foreground">{p.detalle}</p>
                <div className="flex items-center justify-between">
                  <StatusPill tone={TONO[p.estado]} className="h-5 px-2 text-micro">
                    {p.estado}
                  </StatusPill>
                  <span className={cx('text-micro', p.nuevo ? 'font-semibold text-brand' : 'text-faint')}>{p.nuevo ? `Nuevo · ${p.cuando}` : p.cuando}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </PhoneFrame>
    </RecipeSection>
  )
}
