import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent } from 'react'

import { momento } from '~/momentos'
import { RESORTES } from '~/tokens'

import { cx } from './base'
import { alResorte, Rastro, useCuadros, useRodar } from './inercia'
import { alejado, pxPaso, rayaFina, rayas } from './regla-escala'
import { useCalma } from './superficies-base'
import { Tecleada } from './tecleada'

// LA REGLA SIN FIN: una cantidad que se desliza bajo una marca fija y no se acaba. Despacio va de paso en paso; con prisa la
// regla se aleja y cada raya vale más, así que en dos empujones se llega a cualquier número. Sólo se detiene en cero. Arriba,
// la cifra: tocarla deja escribirla exacta. Es un `spinbutton` (un `slider` tendría que decir dónde termina).

/** Lo que tarda en frenarse un empujón (s). */
const FRENO = 0.48
/** A esta velocidad (px por segundo) ya se acomoda en su raya. */
const LENTA = 70
/** Con la vista así de lejos, al detenerse cae en un número redondo: diez pasos. */
const REDONDEA = 2.5
const TOQUE = 5
/** El dedo tiene que llevar este rato moviéndose (ms) para decir que va de prisa. */
const SEGURO = 40
const RAYAS = 120
const ROTULOS = 9
/** Más cifras de las que nadie vende en un día: el campo no es para un número de teléfono. */
const CIFRAS = 8

const conComas = new Intl.NumberFormat('es-MX')
const miles = (n: number) => conComas.format(n)

type Marcha = { modo: 'quieta' | 'mano' | 'vuela' | 'llega'; x: number; v: number; meta: number; lejos: number; pico: number; prisa: number }

export function ReglaSinFin({
  valor,
  alCambiar,
  paso,
  etiqueta,
  marca,
  nombre,
  deshabilitado,
  className,
}: {
  /** En pesos enteros. */
  valor: number
  /** Al detenerse, al escribirla y con cada flecha: nunca a medio camino. */
  alCambiar: (v: number) => void
  /** Lo que vale una raya de cerca. */
  paso: number
  etiqueta: string
  /** Un alfiler en la regla: lo de ayer. */
  marca?: number
  /** Para encontrar la cifra desde fuera (al deshacer, el foco vuelve aquí). */
  nombre?: string
  deshabilitado?: boolean
  className?: string
}) {
  const calma = useCalma()
  const m = useRef<Marcha>({ modo: 'quieta', x: valor, v: 0, meta: valor, lejos: 1, pico: 1, prisa: 0 })
  const [vivo, setVivo] = useState<number | null>(null)
  const [enMano, setEnMano] = useState(false)
  const [escrita, setEscrita] = useState<string | null>(null)
  const tocada = useRef(false)
  const { corre, para } = useCuadros()
  const rastro = useRef(new Rastro())
  const agarre = useRef<{ px: number; lejos: number } | null>(null)
  const cinta = useRef<HTMLDivElement>(null)
  const ancho = useRef(0)

  const pesosPorPx = () => (paso * m.current.lejos) / pxPaso(ancho.current)
  const pinta = () => {
    const caja = cinta.current
    if (!caja || !ancho.current) return
    const { x, lejos } = m.current
    const ve = rayas(x, ancho.current, lejos, paso)
    const [palos, letras, alfiler] = caja.children as unknown as [HTMLElement, HTMLElement, HTMLElement | undefined]
    for (let i = 0; i < RAYAS; i++) {
      const r = ve[i]
      const el = palos.children[i] as HTMLElement
      el.style.opacity = r ? String(r.ve) : '0'
      if (!r) continue
      el.style.transform = `translate3d(${r.px.toFixed(2)}px,0,0) scaleY(${(r.alto * (0.4 + 0.6 * r.ve)).toFixed(3)})`
      el.toggleAttribute('data-llena', r.valor <= x + 0.5)
    }
    const conRotulo = ve.filter((r) => r.rotulo > 0.01)
    for (let i = 0; i < ROTULOS; i++) {
      const r = conRotulo[i]
      const el = letras.children[i] as HTMLElement
      el.style.opacity = r ? String(r.rotulo) : '0'
      if (!r) continue
      el.style.transform = `translate3d(${r.px.toFixed(2)}px,0,0) translateX(-50%)`
      const dice = miles(r.valor)
      if (el.textContent !== dice) el.textContent = dice
    }
    if (alfiler && marca !== undefined) {
      const px = (marca - x) / pesosPorPx()
      alfiler.style.opacity = Math.abs(px) > ancho.current / 2 + 8 ? '0' : '1'
      alfiler.style.transform = `translate3d(${px.toFixed(2)}px,0,0)`
    }
  }
  /** Mueve la regla; cada raya que pasa bajo la marca suena. */
  const lleva = (x: number) => {
    const e = m.current
    const cada = rayaFina(e.lejos) * paso
    const antes = Math.round(e.x / cada)
    e.x = x
    const ahora = Math.round(x / cada)
    if (e.modo !== 'llega') setVivo(Math.max(paso, ahora * cada))
    if (antes !== ahora) momento('paso')
  }
  const cierra = (meta: number) => {
    setVivo(null)
    if (meta !== valorYa.current) alCambiarYa.current(meta)
  }
  const valorYa = useRef(valor)
  const alCambiarYa = useRef(alCambiar)
  valorYa.current = valor
  alCambiarYa.current = alCambiar

  /** La raya donde se detiene: redonda si venía con prisa. Nunca cero: sin meta no hay nada que medir. */
  const dondeCae = () => {
    const cada = m.current.pico > REDONDEA ? paso * 10 : paso
    return Math.max(paso, Math.round(m.current.x / cada) * cada)
  }
  const acomoda = () => {
    const e = m.current
    e.meta = dondeCae()
    e.modo = 'llega'
    cierra(e.meta)
  }
  const cuadro = (dt: number) => {
    const e = m.current
    const cerca = (meta: number, tarda: number) => {
      e.lejos += (meta - e.lejos) * (1 - Math.exp(-dt / tarda))
    }
    if (e.modo === 'mano') {
      e.prisa *= Math.exp(-dt / 0.12)
      cerca(alejado(e.prisa), 0.1)
      e.pico = e.lejos
    } else if (e.modo === 'vuela') {
      e.v *= Math.exp(-dt / FRENO)
      cerca(alejado(e.v), 0.12)
      lleva(e.x - e.v * pesosPorPx() * dt)
      if (Math.abs(e.v) < LENTA || e.x <= 0) {
        e.v = -e.v * pesosPorPx()
        acomoda()
      }
    } else if (e.modo === 'llega') {
      // De un número a otro muy lejano se aleja, cruza y se acerca: así siempre se entiende hacia dónde fue.
      const falta = Math.abs(e.meta - e.x) / ((paso / pxPaso(ancho.current)) * Math.max(80, ancho.current * 0.4))
      cerca(Math.max(1, falta), falta > e.lejos ? 0.05 : 0.09)
      const [x, v] = alResorte(e.x, e.v, e.meta, RESORTES.firme, dt)
      e.v = v
      lleva(x)
      if (Math.abs(e.meta - x) / pesosPorPx() < 0.05 && Math.abs(v) / pesosPorPx() < 2 && Math.abs(e.lejos - 1) < 0.01) Object.assign(e, { modo: 'quieta', x: e.meta, v: 0, lejos: 1 })
    }
    pinta()
    return e.modo !== 'quieta'
  }
  const quieta = (x: number) => {
    para()
    Object.assign(m.current, { modo: 'quieta', x, v: 0, meta: x, lejos: 1, pico: 1 })
    pinta()
  }
  const ve = (meta: number) => {
    const e = m.current
    if (calma) return quieta(meta)
    if (e.modo !== 'llega') e.v = 0
    Object.assign(e, { modo: 'llega', meta })
    corre(cuadro)
  }

  // Cambió por fuera (escrita, con las flechas o al deshacer).
  useLayoutEffect(() => {
    const e = m.current
    if (e.modo !== 'mano' && e.modo !== 'vuela' && e.meta !== valor) ve(valor)
  }, [valor])
  useLayoutEffect(() => {
    const el = cinta.current
    if (!el) return
    const mide = () => {
      ancho.current = el.clientWidth
      pinta()
    }
    mide()
    const ro = new ResizeObserver(mide)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useLayoutEffect(pinta, [marca])
  // Si se va de la pantalla a medio vuelo, queda en donde iba.
  useEffect(
    () => () => {
      if (m.current.modo === 'vuela') alCambiarYa.current(dondeCae())
    },
    [],
  )

  /** Al número redondo que sigue: de $63,250 sube a $63,500 y baja a $63,000. */
  const sigue = (n: number, de = valor) => Math.max(paso, (n > 0 ? Math.floor(de / paso) + n : Math.ceil(de / paso) + n) * paso)
  const junta = useRef(0)
  const { ref, encima } = useRodar<HTMLDivElement>((muescas) => {
    if (deshabilitado || agarre.current) return
    junta.current += muescas
    const n = Math.trunc(junta.current)
    if (!n) return
    junta.current -= n
    alCambiar(sigue(n))
  })
  const tecla = (e: KeyboardEvent) => {
    const n = ({ ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 } as Record<string, number>)[e.key]
    if (!n || deshabilitado) return
    e.preventDefault()
    alCambiar(sigue(n))
  }

  const suelta = (e: PointerEvent<HTMLDivElement>) => {
    const a = agarre.current
    if (!a) return
    agarre.current = null
    setEnMano(false)
    const g = m.current
    // Un toque sin arrastrar trae esa raya a la marca.
    if (e.type === 'pointerup' && a.lejos < TOQUE) {
      const r = e.currentTarget.getBoundingClientRect()
      setVivo(null)
      const meta = Math.max(paso, Math.round((g.x + (e.clientX - (r.left + r.width / 2)) * pesosPorPx()) / paso) * paso)
      if (meta === valor) return ve(valor)
      g.modo = 'quieta'
      return alCambiar(meta)
    }
    const v = e.type === 'pointerup' ? rastro.current.velocidad(e.timeStamp) : 0
    if (calma) {
      const meta = dondeCae()
      quieta(meta)
      return cierra(meta)
    }
    g.v = v
    if (Math.abs(v) > LENTA && g.x > 0) g.modo = 'vuela'
    else {
      g.v = 0
      acomoda()
    }
    corre(cuadro)
  }

  const campo = useRef<HTMLInputElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const escribe = (e: ChangeEvent<HTMLInputElement>) => {
    const c = e.currentTarget
    // Las comas se ponen solas: el cursor se queda después de las mismas cifras.
    const antes = c.value.slice(0, c.selectionStart ?? c.value.length).replace(/\D/g, '').length
    const n = c.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, CIFRAS)
    setEscrita(n)
    const dice = n && miles(Number(n))
    let lugar = 0
    for (let van = 0; lugar < dice.length && van < antes; lugar++) if (/\d/.test(dice[lugar])) van++
    requestAnimationFrame(() => c.setSelectionRange(lugar, lugar))
  }
  const termina = (vale: boolean) => {
    if (escrita === null) return
    const n = Number(escrita)
    setEscrita(null)
    if (vale && n > 0 && n !== valor) {
      momento('cantidad')
      alCambiar(n)
    }
  }
  const dice = vivo ?? valor
  const largo = (escrita ?? String(dice)).length
  return (
    <>
      <div className={cx('a-sinfin-cifra', className)} data-largo={largo > 6 ? largo : undefined} data-tocada={tocada.current ? '' : undefined}>
        {escrita === null ? (
          <button
            ref={boton}
            type="button"
            name={nombre}
            disabled={deshabilitado}
            aria-label={`${etiqueta}, $${miles(valor)}. Escribirla`}
            onClick={() => {
              tocada.current = true
              setEscrita(String(valor))
              requestAnimationFrame(() => campo.current?.select())
            }}
          >
            <Tecleada texto={miles(dice)} className="a-sinfin-numero" />
          </button>
        ) : (
          <label className="a-sinfin-numero a-cifra">
            <span aria-hidden>$</span>
            <input
              ref={campo}
              autoFocus
              type="text"
              inputMode="numeric"
              enterKeyHint="done"
              autoComplete="off"
              aria-label={etiqueta}
              value={escrita && miles(Number(escrita))}
              onChange={escribe}
              onBlur={() => termina(true)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== 'Escape') return
                e.preventDefault()
                e.stopPropagation()
                termina(e.key === 'Enter')
                requestAnimationFrame(() => boton.current?.focus())
              }}
            />
          </label>
        )}
      </div>
      <div
        ref={ref}
        role="spinbutton"
        tabIndex={deshabilitado ? -1 : 0}
        aria-label={etiqueta}
        aria-valuemin={paso}
        aria-valuenow={valor}
        aria-valuetext={`${miles(valor)} pesos`}
        aria-disabled={deshabilitado || undefined}
        className="a-sinfin"
        data-en-mano={enMano ? '' : undefined}
        {...encima}
        onKeyDown={tecla}
        onPointerDown={(e) => {
          if (e.button !== 0 || deshabilitado) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const g = m.current
          Object.assign(g, { modo: 'mano', v: 0, prisa: 0, pico: 1 })
          agarre.current = { px: e.clientX, lejos: 0 }
          rastro.current.empieza(e.timeStamp, e.clientX)
          setEnMano(true)
          if (!calma) corre(cuadro)
        }}
        onPointerMove={(e) => {
          const a = agarre.current
          if (!a) return
          const d = e.clientX - a.px
          a.lejos += Math.abs(d)
          if (a.lejos < TOQUE) return
          a.px = e.clientX
          rastro.current.pon(e.timeStamp, e.clientX)
          const g = m.current
          const prisa = Math.abs(rastro.current.velocidad(e.timeStamp, SEGURO))
          // Con calma no hay cuadros que la vayan bajando: es la del dedo en este momento, y al ir despacio vuelve a ser fina.
          g.prisa = calma ? prisa : Math.max(g.prisa, prisa)
          if (calma) g.pico = alejado(prisa)
          const factor = calma ? g.pico : g.lejos
          // Pasado el cero se estira y se siente que no hay más.
          lleva(g.x - (d * paso * factor * (g.x <= 0 && d > 0 ? 0.25 : 1)) / pxPaso(ancho.current))
          pinta()
        }}
        onPointerUp={suelta}
        onPointerCancel={suelta}
        onLostPointerCapture={suelta}
      >
        <div ref={cinta} aria-hidden className="a-sinfin-cinta">
          <div>
            {Array.from({ length: RAYAS }, (_, i) => (
              <i key={i} />
            ))}
          </div>
          <div>
            {Array.from({ length: ROTULOS }, (_, i) => (
              <span key={i} />
            ))}
          </div>
          {marca !== undefined && <b />}
        </div>
        <span aria-hidden className="a-sinfin-marca" />
      </div>
    </>
  )
}
