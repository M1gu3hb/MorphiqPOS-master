import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'

import { RESORTES } from '~/tokens'

import { alResorte, Rastro, useCuadros, useRodar } from './inercia'
import { masCerca, mod } from './ruleta-casillas'

// LA RULETA: doce casillas que giran con peso dentro de un aro de aluminio, con un clavo entre cada dos y una lengüeta arriba
// que los va brincando. Se empuja con el dedo o el mouse y sigue sola hasta frenarse; tocar una casilla la trae arriba. Lo que
// no se puede elegir va apagado: pasa por debajo, pero la rueda nunca se queda ahí.
//
// Los valores son pasos enteros que se repiten cada `vuelta` (24 horas, 12 cincos de minuto). Con más de doce, las casillas
// cambian de número al pasar por abajo: por eso la rueda no se acaba. Es sólo el gesto y el dibujo: quien la usa pone en el
// centro los `slider` para el teclado y el lector de pantalla (ui/reloj-ruleta.tsx).
//
// Va suelta de las preferencias y del sonido del punto de venta para que la use también la página de reservaciones, que no los
// carga. El punto de venta usa `Ruleta` (ui/ruleta.tsx), que se los pone.

export const CASILLAS = 12
const GRADOS = 360 / CASILLAS
/** Cuánto sigue sola (s): a más, más vueltas con el mismo empujón. */
const VUELO = 0.62
/** Más despacio que esto (casillas por segundo) ya no vuela: se acomoda en la que está. */
const LENTA = 1.6
/** Lo que falta para llegar cuando el último diente lo acomoda el resorte. */
const ULTIMO = 0.42
/** Menos que esto (px) es un toque. */
const TOQUE = 6
/** Lo que se levanta la lengüeta con cada clavo (grados). */
const BRINCO = 26

type Marcha = { modo: 'quieta' | 'mano' | 'vuela' | 'llega'; x: number; v: number; meta: number; tau: number; aguja: number; va: number }

const punto = (g: number, r: number) => `${(Math.sin((g * Math.PI) / 180) * r).toFixed(2)} ${(-Math.cos((g * Math.PI) / 180) * r).toFixed(2)}`
/** Una casilla: el gajo entre el centro y los clavos. */
const GAJO = `M${punto(-GRADOS / 2, 87)}A87 87 0 0 1 ${punto(GRADOS / 2, 87)}L${punto(GRADOS / 2, 40)}A40 40 0 0 0 ${punto(-GRADOS / 2, 40)}Z`

export type DeRuleta = {
  /** El paso elegido, de 0 a `vuelta` − 1. */
  valor: number
  vuelta: number
  texto: (paso: number) => string
  puede: (paso: number) => boolean
  /** El que va pasando bajo la lengüeta, diente por diente, mientras alguien la gira. `null`: se quedó donde estaba. */
  alPasar?: (paso: number | null) => void
  /** El que quedó cuando la rueda se detuvo por un gesto. */
  alElegir: (paso: number) => void
  /** Alguien la volvió a agarrar. */
  alTomar?: () => void
  /** Cuando cambia, las casillas son otras: la rueda da un tirón y llega con los números nuevos. */
  tanda: string
  deshabilitado?: boolean
  className?: string
  /** Lo que va en el centro. No gira. */
  children?: ReactNode
}

export function RuletaSuelta({
  valor,
  vuelta,
  texto,
  puede,
  alPasar,
  alElegir,
  alTomar,
  tanda,
  deshabilitado,
  className,
  children,
  calma,
  alBrincar,
}: DeRuleta & { calma: boolean; /** La lengüeta brincó un clavo; `tono`: más grave si esa casilla no se puede. */ alBrincar: (tono: number) => void }) {
  const disco = useRef<HTMLDivElement>(null)
  const lengua = useRef<HTMLSpanElement>(null)
  const m = useRef<Marcha>({ modo: 'quieta', x: valor, v: 0, meta: valor, tau: VUELO, aguja: 0, va: 0 })
  const [arriba, setArriba] = useState(valor)
  const [enMano, setEnMano] = useState(false)
  const { corre, para } = useCuadros()
  const rastro = useRef(new Rastro())
  const agarre = useRef<{ g: number; x: number; lejos: number; px: number; py: number } | null>(null)
  // Lo último que pasaron por props: el reloj de cuadros vive más que un render.
  const ya = useRef({ valor, vuelta, puede, alPasar, alElegir })
  ya.current = { valor, vuelta, puede, alPasar, alElegir }
  const porGesto = useRef(false)

  const pinta = () => {
    const { x, aguja, modo } = m.current
    if (disco.current) {
      // Quieta se dibuja nítida; en su propia capa sólo mientras gira.
      disco.current.style.willChange = modo === 'quieta' ? '' : 'transform'
      disco.current.style.transform = `rotate(${-x * GRADOS}deg)`
    }
    if (lengua.current) lengua.current.style.transform = `rotate(${aguja}deg)`
  }
  /** Mueve la rueda; por cada clavo que pasa, la lengüeta brinca y suena. */
  const lleva = (x: number) => {
    const e = m.current
    const antes = Math.round(e.x)
    const ahora = Math.round(x)
    const dir = Math.sign(x - e.x)
    e.x = x
    if (antes === ahora) return
    setArriba(ahora)
    e.aguja = BRINCO * dir
    e.va = 0
    alBrincar(ya.current.puede(mod(ahora, ya.current.vuelta)) ? 0 : -5)
    if (e.modo === 'mano' || porGesto.current) ya.current.alPasar?.(mod(ahora, ya.current.vuelta))
  }
  const queda = () => {
    const e = m.current
    e.modo = 'quieta'
    e.x = e.meta
    e.v = 0
    if (!porGesto.current) return
    porGesto.current = false
    ya.current.alElegir(mod(e.meta, ya.current.vuelta))
  }
  const cuadro = (dt: number) => {
    const e = m.current
    if (e.modo === 'vuela') {
      const resta = (e.meta - e.x) * Math.exp(-dt / e.tau)
      e.v = resta / e.tau
      lleva(e.meta - resta)
      if (Math.abs(resta) < ULTIMO) e.modo = 'llega'
    } else if (e.modo === 'llega') {
      const [x, v] = alResorte(e.x, e.v, e.meta, RESORTES.vivo, dt)
      e.v = v
      lleva(x)
      if (Math.abs(e.meta - x) < 0.004 && Math.abs(v) < 0.05) queda()
    }
    const [a, va] = alResorte(e.aguja, e.va, 0, RESORTES.vivo, dt)
    const lacia = Math.abs(a) < 0.1 && Math.abs(va) < 2
    e.aguja = lacia ? 0 : a
    e.va = lacia ? 0 : va
    pinta()
    return e.modo !== 'quieta' || !lacia
  }
  /** Va a una casilla: volando si trae vuelo, con el resorte si no, de golpe en calma. */
  const ve = (meta: number, v = 0) => {
    const e = m.current
    e.meta = meta
    e.v = v
    if (calma) {
      para()
      lleva(meta)
      e.aguja = 0
      queda()
      return pinta()
    }
    const lejos = meta - e.x
    const vuela = Math.abs(v) > LENTA && Math.sign(v) === Math.sign(lejos) && Math.abs(lejos) > ULTIMO
    e.modo = vuela ? 'vuela' : 'llega'
    // El freno se ajusta para que llegue justo: sale a la velocidad del dedo y no da ningún jalón.
    if (vuela) e.tau = Math.min(1.1, Math.max(0.16, lejos / v))
    corre(cuadro)
  }
  /** Se queda en el que estaba elegido, por el lado más corto. */
  const vuelve = (v = 0) => {
    porGesto.current = false
    alPasar?.(null)
    const { x } = m.current
    ve(Math.round(x + mod(valor - x + vuelta / 2, vuelta) - vuelta / 2), v)
  }
  const suelta = (v: number) => {
    // Con calma el empujón no cuenta: se queda en la casilla donde la dejó el dedo.
    const meta = masCerca(m.current.x + (!calma && Math.abs(v) > LENTA ? v * VUELO : 0), vuelta, puede)
    if (meta === null) vuelve()
    else ve(meta, v)
  }

  // Lo cambiaron desde fuera (las flechas, o la hoja al abrirse).
  useLayoutEffect(() => {
    const e = m.current
    if (e.modo !== 'mano' && !porGesto.current && mod(e.meta, vuelta) !== valor) vuelve()
  }, [valor, vuelta])

  // Otra tanda de números: la rueda llega girando desde tres casillas antes.
  const primera = useRef(true)
  useLayoutEffect(() => {
    const e = m.current
    if (primera.current) {
      primera.current = false
      return pinta()
    }
    para()
    porGesto.current = false
    Object.assign(e, { modo: 'llega', x: calma ? valor : valor - 3, v: 0, meta: valor, aguja: 0, va: 0 })
    setArriba(Math.round(e.x))
    pinta()
    if (calma) return void (e.modo = 'quieta')
    corre((dt) => {
      const [x, v] = alResorte(e.x, e.v, e.meta, RESORTES.suave, dt)
      e.v = v
      lleva(x)
      const [a, va] = alResorte(e.aguja, e.va, 0, RESORTES.vivo, dt)
      e.aguja = a
      e.va = va
      const listo = Math.abs(e.meta - x) < 0.004 && Math.abs(v) < 0.05
      if (listo) Object.assign(e, { modo: 'quieta', x: e.meta, v: 0, aguja: 0, va: 0 })
      pinta()
      return !listo
    })
  }, [tanda])

  // La rueda del mouse: una muesca, un diente. Con un trackpad se juntan los pedacitos.
  const junta = useRef(0)
  const { ref, encima } = useRodar<HTMLDivElement>((muescas) => {
    if (deshabilitado || agarre.current) return
    junta.current += muescas
    const n = Math.trunc(junta.current)
    if (!n) return
    junta.current -= n
    const e = m.current
    const desde = Math.round(porGesto.current ? e.meta : e.x)
    // De una en una entre las que se pueden: la siguiente de ese lado, si no está a más de media vuelta.
    let meta = desde
    for (let i = 0; i < Math.abs(n); i++) {
      const sig = Array.from({ length: CASILLAS }, (_, k) => meta + (k + 1) * Math.sign(n)).find((p) => puede(mod(p, vuelta)))
      if (sig === undefined) break
      meta = sig
    }
    if (meta === desde) return
    porGesto.current = true
    alTomar?.()
    ve(meta)
  })

  const angulo = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return (Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180) / Math.PI
  }
  const suelto = (e: PointerEvent) => {
    const a = agarre.current
    if (!a) return
    agarre.current = null
    setEnMano(false)
    porGesto.current = true
    if (e.type !== 'pointerup') return suelta(0)
    if (a.lejos >= TOQUE) return suelta(rastro.current.velocidad(e.timeStamp))
    // Un toque: la casilla tocada va arriba. Una apagada tiembla y se queda como estaba.
    const p = Math.round(m.current.x + a.g / GRADOS)
    if (puede(mod(p, vuelta))) return ve(p)
    alBrincar(-9)
    vuelve(calma ? 0 : 6 * Math.sign(a.g || 1))
  }

  return (
    <div ref={ref} className={className ? `a-ruleta ${className}` : 'a-ruleta'} data-en-mano={enMano ? '' : undefined} data-deshabilitado={deshabilitado ? '' : undefined} {...encima}>
      <div
        aria-hidden
        className="a-ruleta-plato"
        onPointerDown={(e) => {
          if (e.button !== 0 || deshabilitado) return
          e.preventDefault()
          e.currentTarget.setPointerCapture(e.pointerId)
          para()
          alTomar?.()
          const g = angulo(e)
          m.current.modo = 'mano'
          m.current.v = 0
          agarre.current = { g, x: m.current.x, lejos: 0, px: e.clientX, py: e.clientY }
          rastro.current.empieza(e.timeStamp, m.current.x)
          setEnMano(true)
        }}
        onPointerMove={(e) => {
          const a = agarre.current
          if (!a) return
          a.lejos = Math.max(a.lejos, Math.hypot(e.clientX - a.px, e.clientY - a.py))
          if (a.lejos < TOQUE) return
          const g = angulo(e)
          // Lo que giró desde la última vez, sin el brinco de 180 a −180.
          const d = mod(g - a.g + 180, 360) - 180
          a.g = g
          a.x -= d / GRADOS
          rastro.current.pon(e.timeStamp, a.x)
          lleva(a.x)
          pinta()
          if (m.current.aguja && !calma) corre(cuadro)
        }}
        onPointerUp={suelto}
        onPointerCancel={suelto}
        onLostPointerCapture={suelto}
      >
        <div className="a-ruleta-aro" />
        <div ref={disco} className="a-ruleta-disco">
          <svg viewBox="-100 -100 200 200">
            {Array.from({ length: CASILLAS }, (_, k) => {
              const d = mod(k - arriba, CASILLAS)
              const paso = mod(arriba + (d > CASILLAS / 2 ? d - CASILLAS : d), vuelta)
              return (
                <g key={k} transform={`rotate(${k * GRADOS})`} data-par={k % 2 ? undefined : ''} data-no={puede(paso) ? undefined : ''} data-aqui={d === 0 ? '' : undefined}>
                  <path d={GAJO} />
                  <text key={`${tanda}${paso}`} y={-62} textAnchor="middle">
                    {texto(paso)}
                  </text>
                </g>
              )
            })}
            {Array.from({ length: CASILLAS }, (_, k) => (
              <g key={k} transform={`rotate(${(k + 0.5) * GRADOS})`}>
                <line y1={-86} y2={-48} />
                <circle cy={-86.5} r={2.5} />
              </g>
            ))}
          </svg>
        </div>
        <div className="a-ruleta-luz" />
        <span className="a-ruleta-sujeta">
          <span ref={lengua} className="a-ruleta-lengua" />
        </span>
      </div>
      <div className="a-ruleta-centro">{children}</div>
    </div>
  )
}
