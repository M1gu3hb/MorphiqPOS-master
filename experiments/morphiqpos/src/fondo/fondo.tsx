import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'

import { usePuerta } from '~/site/persona'
import { ahorro, setAhorro, prefs, useAhorro, useEfectivo, usePrefs, type Ahorro } from '~/site/prefs'
import { usePaletaPantalla, usePaletaRuta, useRumbo, useRuta } from '~/site/router'
import { FONDO, MOVIMIENTOS, PALETAS, TIEMPOS, type Paleta } from '~/tokens'

import { ajustarColores, crearMalla, mallaCss, mezclarColor, type Colores, type EstiloFondo, type Malla, type Pulso, type Velo } from './malla'
import { ESCALA, LENTO, origenReciente, TINTE, useEstadoLento, useTinte, type EstadoLento } from './reaccion'

// El fondo del POS: la malla de gradiente de la pantalla, viva detrás de todo.
// - WebGL (por defecto): un <canvas> de baja resolución que el vidrio del kit puede refractar.
// - CSS (versión ligera): los mismos colores como degradados radiales, quietos.
// La paleta sale de la pantalla (o de la fija que se elija) y del tema; al cambiar, se funde.
// Intensidad (0 papel liso … 1 la malla completa) y saturación (escala del croma) se aplican a los COLORES
// (ajustarColores, sólo al cambiar un deslizador o la paleta): ni el shader ni el CSS pagan nada por cuadro.
//
// Rendimiento (con el fondo en «auto»): un medidor propio (requestAnimationFrame, no depende del WebGL ni
// del fondo que se pinte) cuenta los cuadros por segundo reales de la página. Si en tres ventanas seguidas
// de 2 s van por debajo de FONDO.lentoBajo, sube UN nivel de ahorro (prefs.ts → setAhorro) y espera un
// enfriamiento para medir el efecto de ese paso antes de dar otro. Nunca baja solo: así no oscila.
//   0 · todo   1 · sin fichas líquidas   2 · + sin desenfoque real   3 · + barra de cristal CSS   4 · + fondo CSS quieto
// No mide: pestaña oculta, los primeros segundos tras cargar, ni tras cambiar de pantalla o de tema.

/** La paleta de la entrada con PIN: la de la marca. */
const PALETA_PUERTA = 'lima' as const

/** La primera pintura de la sesión se revela desde el papel; las siguientes ya no. */
let primera = true

// ─── El fondo responde a lo que pasa ────────────────────────────────────────
// Quién responde, cuándo y cuánto lo decide fondo/reaccion.ts (lo llama `momento()`). Aquí sólo se pinta: una luz
// se abre desde un punto y empuja un poco el líquido (WebGL), o un resplandor crece y se apaga (CSS). Nunca en «calma».

let mallaViva: Malla | null = null

// ─── El velo: la puerta del POS ─────────────────────────────────────────────
// Cuánto del gradiente está descubierto (0: todo papel; 1: todo). En la entrada con PIN está entreabierto y cada
// dígito lo abre un poco; al entrar se abre del todo desde el teclado, y al salir se recoge (site/entrada.tsx).
// Con WebGL lo pinta el shader (malla.ts → velo); en la versión ligera, una hoja de papel con un hueco (.a-fondo-velo).

type VeloPuesto = Required<Velo> & { hasta: number; ms: number; n: number }
let veloPuesto: VeloPuesto = { hasta: 1, ms: 0, modo: 'iris', x: 0.5, y: 0.5, n: 0 }
const oyentesVelo = new Set<() => void>()

/** Abre o recoge el gradiente hasta `hasta` (0–1) en `ms`; `x`, `y` (0–1 de la ventana): desde dónde. */
export function veloFondo(hasta: number, ms: number, o: Velo = {}) {
  veloPuesto = { hasta, ms, modo: o.modo ?? veloPuesto.modo, x: o.x ?? veloPuesto.x, y: o.y ?? veloPuesto.y, n: veloPuesto.n + 1 }
  mallaViva?.velo(hasta, ms, veloPuesto)
  oyentesVelo.forEach((f) => f())
}

const useVelo = () =>
  useSyncExternalStore(
    (cb) => {
      oyentesVelo.add(cb)
      return () => oyentesVelo.delete(cb)
    },
    () => veloPuesto,
    () => veloPuesto,
  )
let pulsoCss: ((p: Pulso & { x: number; y: number; fuerza: number }) => void) | null = null

/**
 * Enciende una luz en el fondo. `x`, `y`: 0–1 de la ventana (por defecto, el centro un poco abajo); `fuerza`: 0–1.5;
 * `color`, `alcance` y `dura`: ver `Pulso`. Con un elemento, la luz sale de su centro.
 */
export function avivarFondo(p: Pulso & { desde?: Element | null } = {}) {
  const { movimiento, fondoReacciona } = prefs()
  if (!fondoReacciona || movimiento === 'calma' || typeof window === 'undefined') return
  let { x, y } = p
  if (p.desde) {
    const r = p.desde.getBoundingClientRect()
    x = (r.left + r.width / 2) / window.innerWidth
    y = (r.top + r.height / 2) / window.innerHeight
  }
  const pulso = { ...p, desde: undefined, x: x ?? 0.5, y: y ?? 0.55, fuerza: p.fuerza ?? 1 }
  if (mallaViva) mallaViva.pulso(pulso)
  else pulsoCss?.(pulso)
}

/**
 * La paleta con el estado lento encima: la mancha de abajo a la derecha toma el color del estado (y la del centro,
 * un poco). Un rincón que se entibia, no todo el fondo teñido: la paleta de la pantalla se sigue leyendo.
 */
function conEstado(c: Paleta, e: EstadoLento | null, k: number, tema: 'light' | 'dark'): Colores {
  if (!e || k <= 0) return c
  const color = PALETAS[e.paleta][tema].malla[e.mancha]
  const malla = [...c.malla]
  malla[2] = mezclarColor(c.malla[2], color, k)
  malla[4] = mezclarColor(c.malla[4], color, k * 0.3)
  return { malla, papel: c.papel }
}

/** Cómo se llega a los colores nuevos: en cuánto tiempo y, si crecen desde un punto, desde cuál. */
type Transicion = { clave: string; ms: number; desde?: { x: number; y: number } }

/** Cuánto fluye el fondo: el deslizador (0–1) da la velocidad (0: quieto, y entonces la malla deja de pintar) y la
 * amplitud de los pliegues; el movimiento global (calma, normal, viva) los escala. Con 0.5 va como antes, pero fluye. */
const flujo = (respira: number, fm: number) => ({ ritmo: respira * 2 * fm, amplitud: 0.4 + 1.2 * fm })

// Lo que se midió: cuadros por segundo de la página, con qué se pinta el fondo y el nivel de ahorro.
let medida: { fps: number | null; modo: 'webgl' | 'css'; nivel: Ahorro } = { fps: null, modo: 'webgl', nivel: 0 }
const oyentes = new Set<() => void>()
const anotar = (m: Partial<typeof medida>) => {
  if ((Object.keys(m) as (keyof typeof medida)[]).every((k) => medida[k] === m[k])) return
  medida = { ...medida, ...m }
  oyentes.forEach((o) => o())
}

/** Los cuadros por segundo reales de la página (cada ~2 s), el modo del fondo y el nivel de ahorro (0–4). */
export function useFondoMedida() {
  return useSyncExternalStore(
    (cb) => {
      oyentes.add(cb)
      return () => oyentes.delete(cb)
    },
    () => medida,
    () => medida,
  )
}

// ─── El medidor y la escalera de ahorro ─────────────────────────────────────

/** Ventana de medición (ms) · ventanas lentas seguidas para subir · enfriamiento tras subir · espera tras cargar. */
const VENTANA = 2000
const SEGUIDAS = 3
const ENFRIAR = 4000
const ARRANQUE = 4000

type Medidor = { parar(): void; /** Ignora las mediciones durante `ms` (cambió de pantalla o de tema). */ calmar(ms: number): void }

function crearMedidor(): Medidor {
  let raf = 0
  let ultimo = 0
  let n = 0
  let suma = 0
  let lentas = 0
  let ignorarHasta = performance.now() + ARRANQUE
  const vaciar = () => {
    n = 0
    suma = 0
  }
  const cierra = (fps: number) => {
    anotar({ fps: Math.round(fps) })
    if (prefs().fondo !== 'auto') {
      lentas = 0
      return
    }
    lentas = fps < FONDO.lentoBajo ? lentas + 1 : 0
    if (lentas >= SEGUIDAS && ahorro() < 4) {
      lentas = 0
      setAhorro((ahorro() + 1) as Ahorro)
      // Se deja asentar el paso (se repinta, el vidrio vuelve a fotografiar) antes de medir su efecto.
      ignorarHasta = performance.now() + ENFRIAR
      vaciar()
    }
  }
  const paso = (t: number) => {
    raf = requestAnimationFrame(paso)
    if (ultimo && t >= ignorarHasta) {
      n++
      suma += t - ultimo
      if (suma >= VENTANA) {
        const fps = (n * 1000) / suma
        vaciar()
        cierra(fps)
      }
    } else vaciar()
    ultimo = t
  }
  const visible = () => {
    cancelAnimationFrame(raf)
    raf = 0
    ultimo = 0
    vaciar()
    lentas = 0
    if (document.visibilityState === 'visible') {
      ignorarHasta = Math.max(ignorarHasta, performance.now() + 1500)
      raf = requestAnimationFrame(paso)
    }
  }
  document.addEventListener('visibilitychange', visible)
  if (document.visibilityState === 'visible') raf = requestAnimationFrame(paso)
  return {
    parar() {
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', visible)
    },
    calmar(ms) {
      ignorarHasta = Math.max(ignorarHasta, performance.now() + ms)
      lentas = 0
      vaciar()
    },
  }
}

export function Fondo() {
  const { tema, movimiento, paleta, fondo: pedido, fondoIntensidad, fondoSaturacion, fondoEstilo, fondoMovimiento, fondoReacciona, fondoRespuesta } = usePrefs()
  // Lo que de verdad se pinta: con el ahorro del modo Auto aplicado.
  const { fondo: real } = useEfectivo()
  const nivel = useAhorro()
  const pantalla = usePaletaPantalla()
  const deRuta = usePaletaRuta()
  const ruta = useRuta()
  const enCamino = useRumbo() !== ruta
  const tinte = useTinte()
  const lento = useEstadoLento()
  // El vidrio, el acento y los bordes van con la pantalla (o con la paleta fija); el fondo, además, con lo que se
  // asoma, con la paleta de un momento y con el estado lento. El vidrio refracta el fondo, pero no cambia de color.
  // En la entrada (y mientras alguien sale) la paleta es la de la marca: cada quien llega y el color de su pantalla
  // se abre desde el teclado.
  const { fase } = usePuerta()
  const enPuerta = fase === 'cerrada' || fase === 'saliendo'
  const material = paleta ?? (enPuerta ? PALETA_PUERTA : deRuta)
  const id = tinte?.paleta ?? paleta ?? (enPuerta ? PALETA_PUERTA : pantalla)
  const k = lento && !tinte ? ESCALA[fondoRespuesta].lento : 0
  const colores = useMemo(() => conEstado(PALETAS[id][tema], lento, k, tema), [id, tema, lento, k])
  const ajustados = useMemo(() => ajustarColores(colores, { intensidad: fondoIntensidad, saturacion: fondoSaturacion }), [colores, fondoIntensidad, fondoSaturacion])
  const lienzo = useRef<HTMLCanvasElement>(null)
  const malla = useRef<Malla | null>(null)
  const medidor = useRef<Medidor | null>(null)
  const [sinGl, setSinGl] = useState(false)

  // Cómo se llega a estos colores. Se decide al cambiar lo que los causa (no un deslizador, que va al momento):
  //   · la paleta de un momento llega desde su origen, rápido; al irse, vuelve despacio a lo de antes;
  //   · un estado lento entra en segundos y se va más despacio todavía;
  //   · otra pantalla: su paleta llega desde el botón que se tocó (si el fondo responde), o en todo el lienzo;
  //   · en «calma», nada crece desde un punto: lo de un momento y lo lento se funden despacio, lo demás al momento.
  const claveColor = `${id}|${tema}|${lento && k ? lento.id : ''}|${tinte?.n ?? ''}`
  const previo = useRef({ id, tema, lento: lento && k ? lento.id : '', tinte: tinte?.n ?? 0 })
  const trans = useRef<Transicion>({ clave: claveColor, ms: 0 })
  if (trans.current.clave !== claveColor) {
    const a = previo.current
    const calma = movimiento === 'calma'
    const lentoAhora = lento && k ? lento.id : ''
    let t: Transicion
    if (tinte && tinte.n !== a.tinte) t = { clave: claveColor, ms: calma ? TINTE.llegaCalma : TINTE.llega, desde: calma ? undefined : (tinte.desde ?? undefined) }
    else if (!tinte && a.tinte) t = { clave: claveColor, ms: TINTE.vuelve }
    else if (a.id === id && a.tema === tema && lentoAhora !== a.lento) t = { clave: claveColor, ms: lentoAhora ? LENTO.llega : LENTO.vuelve }
    else if (a.tema !== tema) t = { clave: claveColor, ms: calma ? 0 : TIEMPOS.fundir }
    else t = { clave: claveColor, ms: calma ? 0 : TIEMPOS.fundir, desde: (fondoReacciona && !calma && origenReciente()) || undefined }
    trans.current = t
    previo.current = { id, tema, lento: lentoAhora, tinte: tinte?.n ?? 0 }
  }
  const pintada = useRef(claveColor)
  const auto = pedido === 'auto'
  const modo = real === 'css' || sinGl ? 'css' : 'webgl'

  useEffect(() => {
    medidor.current = crearMedidor()
    return () => {
      medidor.current?.parar()
      medidor.current = null
    }
  }, [])
  // Cambiar de pantalla o de tema mueve mucho a la vez (fundido, repintado, vidrio): esos segundos no cuentan.
  useEffect(() => {
    medidor.current?.calmar(2500)
  }, [ruta, tema])

  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-paleta', material)
  }, [material])
  // La misma malla, en CSS, como fondo fijo de <body> (ver .a-fondo en app.css): nadie la ve, la tapa el fondo
  // de verdad, pero es lo que el vidrio del kit refracta en su foto de la página, debajo de las tarjetas. De camino a
  // otra pantalla espera a que esté puesta: el kit volvería a fotografiar la que se va, y su vidrio saltaría de color.
  useLayoutEffect(() => {
    if (enCamino && modo === 'webgl') return
    document.documentElement.style.setProperty('--a-malla', mallaCss(ajustados, fondoEstilo))
  }, [ajustados, fondoEstilo, enCamino, modo])
  useLayoutEffect(() => {
    // `auto`: llegó aquí por lenta, se queda quieta. `elegido`: lo pidió el visitante, deriva despacio.
    if (modo === 'css') document.documentElement.setAttribute('data-ligero', auto ? 'auto' : 'elegido')
    else document.documentElement.removeAttribute('data-ligero')
    anotar({ modo, nivel })
  }, [modo, nivel, auto])

  useEffect(() => {
    const c = lienzo.current
    if (modo !== 'webgl' || !c) return
    const m = crearMalla(c, fondoEstilo)
    if (!m) {
      // Sin WebGL: el fondo CSS toma su lugar (y en Auto cuenta como el último nivel de ahorro).
      setSinGl(true)
      if (prefs().fondo === 'auto') setAhorro(4)
      return
    }
    malla.current = m
    mallaViva = m
    m.medir()
    const f = flujo(MOVIMIENTOS[movimiento].respira, fondoMovimiento)
    m.ritmo(f.ritmo)
    m.amplitud(f.amplitud)
    m.oscuro(tema === 'dark')
    m.pintar(ajustados)
    // Con la puerta entreabierta (la entrada con PIN), la malla nace ya así; si no, la primera pintura sube desde el papel.
    if (veloPuesto.hasta < 1) m.velo(veloPuesto.hasta, 0, veloPuesto)
    else if (primera && movimiento !== 'calma') m.revelar(TIEMPOS.revelar)
    primera = false
    const ro = new ResizeObserver(() => m.medir())
    ro.observe(c)
    return () => {
      ro.disconnect()
      m.destruir()
      malla.current = null
      if (mallaViva === m) mallaViva = null
    }
    // Sólo al cambiar de modo: los colores y el ritmo llegan por los efectos de abajo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo])

  // Colores nuevos: como lo decidió `trans`. Un deslizador (intensidad, saturación): al momento, cuadro a cuadro, sin sacudir las manchas.
  useEffect(() => {
    const t = trans.current
    const cambio = t.clave !== pintada.current
    pintada.current = t.clave
    malla.current?.pintar(ajustados, cambio ? t.ms : 0, cambio ? t.desde : undefined)
  }, [ajustados])
  useEffect(() => {
    const f = flujo(MOVIMIENTOS[movimiento].respira, fondoMovimiento)
    malla.current?.ritmo(f.ritmo)
    malla.current?.amplitud(f.amplitud)
  }, [movimiento, fondoMovimiento])
  useEffect(() => {
    malla.current?.oscuro(tema === 'dark')
  }, [tema])
  // Otro estilo: se funde sobre el anterior (en «calma», al momento).
  useEffect(() => {
    malla.current?.estilo(fondoEstilo, movimiento === 'calma' ? 0 : TIEMPOS.fundir)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fondoEstilo])

  return (
    <div
      aria-hidden
      className="a-fondo"
      // Fuera de las fotos de la página del kit: lo fijo se pinta al final, encima de las tarjetas (ver app.css).
      data-glass-skip=""
      // Los colores de los bordes: lo que asoma por arriba y por abajo si el navegador rebota (los de las esquinas de la malla).
      style={
        {
          '--a-borde-arriba': `color-mix(in srgb, ${ajustados.malla[0]}, ${ajustados.malla[1]})`,
          '--a-borde-abajo': `color-mix(in srgb, ${ajustados.malla[3]}, ${ajustados.malla[2]})`,
        } as CSSProperties
      }
    >
      <div className="a-fondo-borde" data-lado="arriba" data-glass-skip="" />
      <div className="a-fondo-borde" data-lado="abajo" data-glass-skip="" />
      {modo === 'webgl' ? (
        <canvas ref={lienzo} className="a-fondo-lienzo" />
      ) : (
        <FondoCss clave={`${claveColor}-${fondoEstilo}`} fondo={mallaCss(ajustados, fondoEstilo)} brillo={ajustados.malla[1]} transicion={trans.current} />
      )}
      {modo === 'css' && <VeloCss />}
      <div className="a-fondo-grano" data-glass-skip="" />
    </div>
  )
}

/** El velo de la versión ligera: papel con un hueco redondo que crece desde su punto (en «calma», se funde). */
function VeloCss() {
  const v = useVelo()
  const [fuera, setFuera] = useState(v.hasta >= 1)
  useEffect(() => {
    if (v.hasta < 1) return setFuera(false)
    const id = window.setTimeout(() => setFuera(true), v.ms + 80)
    return () => window.clearTimeout(id)
  }, [v])
  if (fuera) return null
  return (
    <div
      className="a-fondo-velo"
      data-glass-skip=""
      data-modo={v.modo}
      style={{ '--a-velo': v.hasta, '--a-velo-x': `${v.x * 100}%`, '--a-velo-y': `${v.y * 100}%`, '--a-velo-ms': `${v.ms}ms` } as CSSProperties}
    />
  )
}

type Capa = { clave: string; fondo: string; ms: number; desde?: { x: number; y: number } }

/**
 * La versión ligera: la capa nueva se funde sobre la anterior (o crece desde su punto, recortada en un círculo) y
 * luego la anterior se quita. Los pulsos, como un resplandor que crece y se apaga; son dos que se turnan, para que
 * uno nuevo no corte al anterior.
 */
function FondoCss({ clave, fondo, brillo, transicion }: { clave: string; fondo: string; brillo: string; transicion: Transicion }) {
  const [capas, setCapas] = useState<Capa[]>([{ clave, fondo, ms: 0 }])
  const resplandores = useRef<(HTMLDivElement | null)[]>([])
  const turno = useRef(0)
  useEffect(() => {
    pulsoCss = ({ x, y, fuerza, color, alcance = 0.9, dura = FONDO.pulsoCss }) => {
      const r = resplandores.current[turno.current++ % 2]
      if (!r) return
      r.style.setProperty('--a-pulso-x', `${(x * 100).toFixed(1)}%`)
      r.style.setProperty('--a-pulso-y', `${(y * 100).toFixed(1)}%`)
      r.style.setProperty('--a-pulso-f', String(Math.min(1, fuerza)))
      r.style.setProperty('--a-pulso-r', `${Math.round(Math.min(90, Math.max(14, alcance * 48)))}%`)
      r.style.setProperty('--a-pulso-t', `${Math.round(dura)}ms`)
      if (color) r.style.setProperty('--a-pulso-c', color)
      else r.style.removeProperty('--a-pulso-c')
      // Se reinicia la animación aunque este mismo resplandor siguiera a la mitad.
      r.removeAttribute('data-vivo')
      void r.offsetWidth
      r.setAttribute('data-vivo', '')
    }
    return () => {
      pulsoCss = null
    }
  }, [])
  useEffect(() => {
    // Mismos colores de origen (un deslizador): se cambia el degradado en su sitio, sin fundido. Si no, capa nueva.
    setCapas((c) => {
      const ultima = c[c.length - 1]
      if (ultima.clave === clave) return ultima.fondo === fondo ? c : [...c.slice(0, -1), { ...ultima, fondo }]
      // Si sólo cambió el estilo, los colores son los mismos: se funde como siempre. Si no, como lo decidió `transicion`.
      const t: Omit<Transicion, 'clave'> = ultima.clave.startsWith(`${transicion.clave}-`) ? { ms: TIEMPOS.fundir } : transicion
      return [...c.slice(-1), { clave, fondo, ms: t.ms, desde: t.desde }]
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, fondo])
  // La capa es 12 % más grande por lado que la ventana (deriva): el punto se pasa a su caja.
  const enCapa = (v: number) => `${(((12 + v * 100) / 124) * 100).toFixed(1)}%`
  return (
    <>
      {capas.map((c, i) => (
        <div
          key={c.clave}
          className="a-fondo-css"
          data-frente={c.desde ? '' : undefined}
          style={
            {
              background: c.fondo,
              '--a-t-capa': `${c.ms}ms`,
              ...(c.desde && { '--a-frente-x': enCapa(c.desde.x), '--a-frente-y': enCapa(c.desde.y) }),
            } as CSSProperties
          }
          onAnimationEnd={i === capas.length - 1 && capas.length > 1 ? () => setCapas((todas) => todas.slice(-1)) : undefined}
        />
      ))}
      {[0, 1].map((n) => (
        <div
          key={n}
          ref={(el) => void (resplandores.current[n] = el)}
          className="a-fondo-pulso"
          style={{ '--a-pulso-luz': brillo } as CSSProperties}
          onAnimationEnd={(e) => e.currentTarget.removeAttribute('data-vivo')}
        />
      ))}
    </>
  )
}
