import NumberFlow, { continuous, type Format } from '@number-flow/react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'

import { GlassCounter } from '@/components/liquid-glass/glass-counter'
import { usePrefs, type CambioCifras, type EstiloCifras } from '~/site/prefs'

import { aLaVista, vigila } from './a-la-vista'
import { cx, useAterrizo, useConteo } from './base'

// La cifra del POS: enorme y delgada, con el signo, los decimales y la unidad más chicos.
// Rueda dígito por dígito (NumberFlow) cuando su tarjeta aterriza y cada vez que cambia.
//
// Ocho estilos (panel → Tipografía), todos con el mismo lenguaje: delgada, cursiva, contorno fino, decimales
// apilados, tambor que gira (`GlassCounter` del kit), segmentos finos de visor, matriz de puntos y matriz fina.
// El peso, el tamaño de los centavos y el del signo o la unidad son variables de CSS (`--a-cifra-peso`,
// `--a-cifra-dec`, `--a-cifra-mon`); el cambio de valor puede ir a la manera de cada estilo (rueda), contando,
// fundiéndose o de golpe. En «calma», siempre de golpe.
//
// NumberFlow dibuja en un shadow root que la foto del kit de vidrio no recorre: el mismo número va
// también como texto de relleno transparente en la misma celda, para que el vidrio que pase por encima
// (la barra flotante) lo refracte. Es el truco de `Pesos` en el POS líquido del experimento 002.

const ENTERO: Format = { maximumFractionDigits: 0 }
const DOS: Format = { minimumIntegerDigits: 2, maximumFractionDigits: 0 }
const enteroTexto = new Intl.NumberFormat('es-MX', ENTERO)

const GIRO = { duration: 1150, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
const OPACO = { duration: 420, easing: 'ease-out' }

/**
 * Lo que la foto del kit pinta de la cifra. El texto de relleno va en un <canvas> 2D, que no conoce
 * `font-variant-numeric: tabular-nums` ni `font-feature-settings` (los dígitos salen proporcionales, más
 * angostos que los de NumberFlow, que sí los lleva): bajo el giro del tema el número de la foto quedaba
 * corrido contra el vivo («47,3» + «86» desfasado). Cada dígito va en una celda del ancho tabular real
 * (medido en el DOM, que sí aplica los rasgos), centrada, y el resto de los signos con su texto de siempre.
 */
function Relleno({ texto }: { texto: string }) {
  const medida = useRef<HTMLSpanElement>(null)
  const [medido, setMedido] = useState({ ancho: 0, corre: 0 })
  useLayoutEffect(() => {
    const el = medida.current
    if (!el) return
    const leer = () => setMedido({ ancho: (parseFloat(getComputedStyle(el).width) || 0) / 10, corre: -(parseFloat(getComputedStyle(el).letterSpacing) || 0) / 2 })
    // (El ancho de diseño, no el del rectángulo: la tarjeta aterriza escalada y el rectángulo sale más chico.)
    leer()
    // (Al cargar la tipografía el ancho cambia: se vuelve a medir cada vez que la muestra cambia de tamaño.)
    const ro = new ResizeObserver(leer)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <span aria-hidden className="col-start-1 row-start-1 inline-flex select-none whitespace-pre [-webkit-text-fill-color:transparent] [-webkit-text-stroke:0]">
      {/* La muestra se mide fuera de vista, dentro de una caja de 0 × 0 que la recorta: sin ella, cerca del borde derecho
          sus diez dígitos se salían de la pantalla y en el teléfono la página se podía desplazar de lado (25 px en el Día). */}
      <span className="pointer-events-none absolute size-0 overflow-hidden">
        <span ref={medida} className="invisible absolute whitespace-nowrap">
          0123456789
        </span>
      </span>
      {medido.ancho > 0
        ? [...texto].map((c, i) =>
            /\d/.test(c) ? (
              // (El ancho medido ya trae el tracking, que resta a cada dígito: la celda se corre la mitad de vuelta.)
              <span key={i} className="relative inline-block text-center tracking-[0]" style={{ width: medido.ancho, left: medido.corre }}>
                {c}
              </span>
            ) : (
              <span key={i}>{c}</span>
            ),
          )
        : texto}
    </span>
  )
}

function Rueda({ valor, formato, anima }: { valor: number; formato: Format; anima: boolean }) {
  const caja = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => vigila(caja.current), [])
  return (
    <span ref={caja} className="inline-grid">
      <Relleno texto={new Intl.NumberFormat('es-MX', formato).format(valor)} />
      <NumberFlow
        value={valor}
        locales="es-MX"
        format={formato}
        // La que está fuera de la ventana cambia sin rodar: nadie la ve, y rodarla cuesta medir la página (a-la-vista.ts).
        animated={anima && aLaVista(caja.current)}
        plugins={[continuous]}
        willChange
        spinTiming={GIRO}
        transformTiming={GIRO}
        opacityTiming={OPACO}
        className="col-start-1 row-start-1"
      />
    </span>
  )
}

export type CifraProps = {
  valor: number
  /** 0 o 2 decimales (centavos). */
  decimales?: 0 | 2
  prefijo?: string
  sufijo?: string
  /** Cómo se lee en voz alta («$47,386.50»). Por defecto, lo que se ve. */
  lectura?: string
  /** Escala de los chicos (signo, centavos, unidad) sobre lo que diga el panel: 0.42 es lo normal. */
  chico?: number
  className?: string
  /** Fuerza un estilo en vez del elegido en el panel (las muestras del panel). */
  estilo?: EstiloCifras
  /** Fuerza la manera de cambiar (las muestras del panel). */
  cambio?: CambioCifras
  /** Ya estaba a la vista: empieza en su valor, sin contar desde cero (el total de un menú que se abre muchas veces). */
  ya?: boolean
}

/** «Cuenta»: la cifra pasa por los valores de en medio, en 0.9 s, con un ease-out fuerte (llega rápido y se asienta). */
function useCuenta(destino: number, activa: boolean) {
  const [v, setV] = useState(destino)
  const actual = useRef(destino)
  useEffect(() => {
    if (!activa) {
      actual.current = destino
      return
    }
    const a = actual.current
    if (a === destino) return setV(destino)
    const t0 = performance.now()
    let cuadro = 0
    const paso = (t: number) => {
      const k = Math.min(1, (t - t0) / 900)
      const n = a + (destino - a) * (1 - Math.pow(1 - k, 4))
      actual.current = n
      setV(n)
      if (k < 1) cuadro = requestAnimationFrame(paso)
    }
    cuadro = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(cuadro)
  }, [destino, activa])
  return activa ? v : destino
}

/** El número sin animación propia (contando, fundiéndose o en calma): texto plano con cifras tabulares. */
const Plano = ({ texto }: { texto: string }) => <span className="tabular-nums">{texto}</span>

/** Una parte de la cifra (el entero o los centavos) en el estilo pedido. `anima`: con su manera propia de cambiar. */
function Parte({ estilo, valor, formato, texto, anima, peso, chica }: { estilo: EstiloCifras; valor: number; formato: Format; texto: string; anima: boolean; peso: number; chica?: boolean }) {
  if (estilo === 'matriz' || estilo === 'matrizFina') return <MatrizViva texto={texto} anima={anima} fina={estilo === 'matrizFina'} peso={peso} />
  // En los centavos el trazo va más grueso en proporción: fino en chico ya no se lee.
  if (estilo === 'segmentos') return <Segmentos texto={texto} anima={anima} peso={chica ? peso + 120 : peso} />
  if (estilo === 'tambor') return anima ? <GlassCounter value={valor} follow locales="es-MX" format={formato} className="a-tambor" /> : <Plano texto={texto} />
  return anima ? <Rueda valor={valor} formato={formato} anima /> : <Plano texto={texto} />
}

export function Cifra({ valor, decimales = 0, prefijo, sufijo, lectura, chico = 0.42, className, estilo, cambio, ya }: CifraProps) {
  const p = usePrefs()
  const cifras = estilo ?? p.cifras
  const modo: CambioCifras = p.movimiento === 'calma' ? 'sin' : (cambio ?? p.cifraCambio)
  const contada = useConteo(valor)
  const v = useCuenta(ya ? valor : contada, modo === 'cuenta')
  // En centavos enteros: 12.996 es 13.00 (no 12.99) y se lee «13.00» (no «12.100»).
  const enCentavos = Math.round(v * 100)
  const entero = decimales ? Math.floor(enCentavos / 100) : Math.round(v)
  const centavos = decimales ? enCentavos - entero * 100 : 0
  const valorCentavos = Math.round(valor * 100)
  const enteroDicho = decimales ? Math.floor(valorCentavos / 100) : Math.round(valor)
  const dicho = lectura ?? `${prefijo ?? ''}${enteroTexto.format(enteroDicho)}${decimales ? `.${String(valorCentavos - enteroDicho * 100).padStart(2, '0')}` : ''}${sufijo ?? ''}`
  const k = chico / 0.42
  const mon: CSSProperties = { fontSize: `calc(var(--a-cifra-mon, 0.42) * ${k}em)`, letterSpacing: '-0.01em' }
  const dec: CSSProperties = { fontSize: `calc(var(--a-cifra-dec, 0.42) * ${k}em)`, letterSpacing: '-0.01em' }
  const anima = modo === 'rueda'
  const puntos = cifras === 'matriz' || cifras === 'matrizFina' || cifras === 'segmentos'
  const apilada = cifras === 'apilada'
  const textoEntero = enteroTexto.format(entero)
  const textoCentavos = String(centavos).padStart(2, '0')
  const cuerpo = (
    <>
      <span className="a-cifra-entero inline-flex items-baseline">
        <Parte estilo={cifras} valor={entero} formato={ENTERO} texto={textoEntero} anima={anima} peso={p.cifraPeso} />
      </span>
      {decimales > 0 && (
        <span className={cx('a-centavos a-cifra-chico inline-flex items-baseline text-suave', puntos ? 'ml-[0.12em]' : 'ml-[0.06em]')} style={dec}>
          {puntos ? (
            <Parte estilo={cifras} valor={centavos} formato={DOS} texto={`.${textoCentavos}`} anima={anima} peso={p.cifraPeso} chica />
          ) : (
            <>
              {!apilada && '.'}
              <Parte estilo={cifras} valor={centavos} formato={DOS} texto={textoCentavos} anima={anima} peso={p.cifraPeso} />
            </>
          )}
        </span>
      )}
    </>
  )
  return (
    <span role="img" aria-label={dicho} className={cx('a-cifra inline-flex items-baseline whitespace-nowrap', className)} data-estilo={cifras}>
      <span aria-hidden className="contents">
        {prefijo && (
          <span className="a-cifra-chico a-cifra-signo mr-[0.08em] self-start pt-[0.3em] text-suave" style={mon}>
            {prefijo}
          </span>
        )}
        {/* Puntal: sin texto la línea sería sólo la altura de los puntos (0.72em) y la cifra se montaría sobre lo de arriba; con él ocupa lo mismo que la delgada. */}
        {puntos && <span className="invisible w-0 overflow-hidden">0</span>}
        {/* «Fundido»: cada valor nuevo entra desde un desenfoque corto (la llave lo vuelve a montar). */}
        {modo === 'fundido' ? (
          <span key={`${textoEntero}.${textoCentavos}`} className="a-cifra-funde inline-flex items-baseline">
            {cuerpo}
          </span>
        ) : (
          cuerpo
        )}
        {sufijo && (
          <span className="a-cifra-chico ml-[0.14em] text-suave" style={mon}>
            {sufijo}
          </span>
        )}
      </span>
    </span>
  )
}

// ─── Matriz de puntos ───────────────────────────────────────────────────────
// Dígitos de 5×7 puntos, como el visor de un aparato. Los puntos apagados se quedan a la vista, tenues.

const GLIFOS: Record<string, readonly string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ':': ['0', '0', '1', '0', '1', '0', '0'],
  // Para las cifras en matriz: el punto decimal y la coma de millares (más angostos que un dígito).
  '.': ['0', '0', '0', '0', '0', '0', '1'],
  ',': ['00', '00', '00', '00', '00', '01', '10'],
}

/** Un texto de dígitos (y «:») en matriz de puntos. `alto` en px; el ancho sale solo. */
export function Matriz({ texto, alto = 44, lectura, className }: { texto: string; alto?: number; lectura?: string; className?: string }) {
  const puntos: { x: number; y: number; on: boolean }[] = []
  let x = 0
  for (const c of texto) {
    const g = GLIFOS[c]
    if (!g) {
      x += 2
      continue
    }
    const ancho = g[0].length
    for (let f = 0; f < 7; f++) for (let k = 0; k < ancho; k++) puntos.push({ x: x + k, y: f, on: g[f][k] === '1' })
    x += ancho + 1
  }
  const w = Math.max(1, x - 1)
  return (
    <svg role="img" aria-label={lectura ?? texto} viewBox={`-0.5 -0.5 ${w} 7`} height={alto} width={(alto * w) / 7} style={{ maxWidth: '100%', height: 'auto' }} className={cx('a-matriz block min-w-0 shrink', className)}>
      {puntos.map((p, n) => (
        <circle key={n} cx={p.x} cy={p.y} r={0.37} fill="currentColor" opacity={p.on ? 1 : 0.13} />
      ))}
    </svg>
  )
}

/** Un entero en matriz de puntos que cuenta desde cero cuando su tarjeta aterriza y al cambiar. */
export function MatrizCuenta({ valor, digitos, alto, lectura, className }: { valor: number; digitos?: number; alto?: number; lectura?: string; className?: string }) {
  const anima = usePrefs().movimiento !== 'calma'
  const listo = useAterrizo()
  const [v, setV] = useState(anima ? 0 : valor)
  const desde = useRef(0)
  useEffect(() => {
    if (!listo) return
    if (!anima) return setV(valor)
    const a = desde.current
    const t0 = performance.now()
    let cuadro = 0
    const paso = (t: number) => {
      const k = Math.min(1, (t - t0) / 900)
      const e = 1 - Math.pow(1 - k, 4)
      const n = Math.round(a + (valor - a) * e)
      desde.current = n
      setV(n)
      if (k < 1) cuadro = requestAnimationFrame(paso)
    }
    cuadro = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(cuadro)
  }, [valor, listo, anima])
  return <Matriz texto={String(v).padStart(digitos ?? String(valor).length, '0')} alto={alto} lectura={lectura ?? String(valor)} className={className} />
}

/**
 * La cifra del POS en matriz de puntos («matriz» en el panel → Tipografía). El dígito mide lo que la altura de las
 * mayúsculas de la tipografía (0.72em), así que ocupa el mismo lugar que el número delgado y se alinea con su línea
 * base; sus signos chicos (centavos) lo escalan con el `font-size` del contenedor.
 *
 * Cada punto es el mismo <circle> mientras la cifra vive (su llave es la posición contada desde la derecha, fila y columna):
 * al cambiar un dígito los puntos sólo se encienden o se apagan, con un barrido en diagonal de 14 ms por paso
 * (un fundido de 240 ms, no un salto). Los dígitos nuevos arrancan apagados y se encienden al cuadro siguiente.
 * En «calma» o con movimiento reducido no hay fundido ni escalonado: el cambio es directo.
 * El SVG lo pinta tal cual la foto del vidrio del kit (no necesita el texto de relleno de `Rueda`).
 */
function MatrizViva({ texto, anima, fina, peso = 250 }: { texto: string; anima: boolean; fina?: boolean; peso?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  // `act`: lo que está encendido. Va un cuadro detrás de `texto` para que lo nuevo parta de apagado y se vea el fundido.
  const [act, setAct] = useState(anima ? '' : texto)
  useEffect(() => {
    if (!anima) return setAct(texto)
    const id = requestAnimationFrame(() => setAct(texto))
    return () => cancelAnimationFrame(id)
  }, [texto, anima])
  const puntos: { k: string; x: number; y: number; on: boolean; d: number }[] = []
  let x = 0
  const n = texto.length
  for (let idx = 0; idx < n; idx++) {
    const c = texto[idx]
    const g = GLIFOS[c]
    if (!g) {
      x += 2
      continue
    }
    const desdeDerecha = n - 1 - idx
    const previo = act[act.length - 1 - desdeDerecha]
    const gp = (previo && GLIFOS[previo]) || null
    const ancho = g[0].length
    for (let f = 0; f < 7; f++)
      for (let k = 0; k < ancho; k++) puntos.push({ k: `${desdeDerecha}.${f}.${k}`, x: x + k, y: f, on: gp ? gp[f]?.[k] === '1' : false, d: (k + f) * 14 })
    x += ancho + 1
  }
  const w = Math.max(1, x - 1)
  return (
    <svg aria-hidden viewBox={`-0.5 -0.5 ${w} 7`} style={{ height: '0.72em', width: `${(w * 0.72) / 7}em` }} className="a-matriz a-matriz-viva block shrink-0 overflow-visible" data-fina={fina ? '' : undefined}>
      {fina && (
        // La matriz fina: cada punto del glifo es un cuadro de 2 × 2 puntitos (el patrón arranca en la orilla del primer cuadro).
        <defs>
          <pattern id={`${id}p`} x={-0.5} y={-0.5} width={0.5} height={0.5} patternUnits="userSpaceOnUse">
            <circle cx={0.25} cy={0.25} r={radioFino(peso)} fill="currentColor" />
          </pattern>
        </defs>
      )}
      {puntos.map((p) => {
        const estilo = { opacity: p.on ? 1 : fina ? 0.1 : 0.13, transition: anima ? 'opacity 240ms ease-out' : 'none', transitionDelay: anima ? `${p.d}ms` : undefined }
        return fina ? (
          <rect key={p.k} x={p.x - 0.5} y={p.y - 0.5} width={1} height={1} fill={`url(#${id}p)`} style={estilo} />
        ) : (
          <circle key={p.k} cx={p.x} cy={p.y} r={radioPunto(peso)} fill="currentColor" style={estilo} />
        )
      })}
    </svg>
  )
}

/** El radio del punto según el peso de la cifra: 250 da el punto de siempre (0.37), más peso lo engorda. */
const radioPunto = (peso: number) => Math.min(0.46, 0.37 * (1 + (peso - 250) / 500))
const radioFino = (peso: number) => Math.min(0.235, 0.19 * (1 + (peso - 250) / 500))

// ─── Segmentos finos ────────────────────────────────────────────────────────
// Dígitos de siete segmentos de trazo fino, como un visor de caja registradora. Los apagados se quedan a la vista,
// muy tenues. Cada segmento es el mismo <line> mientras la cifra vive (llave: posición desde la derecha y letra):
// al cambiar sólo se encienden o se apagan, con un barrido corto de 16 ms por segmento.

const SEGMENTOS: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' }
/** Cada segmento en una celda de 10 × 18, con un respiro en las esquinas. */
const TRAZO: Record<string, [number, number, number, number]> = {
  a: [1.4, 0, 8.6, 0],
  b: [10, 1.4, 10, 7.6],
  c: [10, 10.4, 10, 16.6],
  d: [1.4, 18, 8.6, 18],
  e: [0, 10.4, 0, 16.6],
  f: [0, 1.4, 0, 7.6],
  g: [1.4, 9, 8.6, 9],
}
const ORDEN_SEG = 'afbgecd'

function Segmentos({ texto, anima, peso = 250 }: { texto: string; anima: boolean; peso?: number }) {
  const [act, setAct] = useState(anima ? '' : texto)
  useEffect(() => {
    if (!anima) return setAct(texto)
    const id = requestAnimationFrame(() => setAct(texto))
    return () => cancelAnimationFrame(id)
  }, [texto, anima])
  const trazo = 1.15 * (1 + (peso - 250) / 300)
  const piezas: { k: string; x1: number; y1: number; x2: number; y2: number; on: boolean; d: number; punto?: boolean }[] = []
  let x = 0
  const n = texto.length
  for (let i = 0; i < n; i++) {
    const c = texto[i]
    const desdeDerecha = n - 1 - i
    const previo = act[act.length - 1 - desdeDerecha]
    if (c === '.' || c === ',') {
      // El punto decimal y la coma de millares: un trazo cortito al pie, angosto.
      const coma = c === ','
      piezas.push({ k: `${desdeDerecha}.p`, x1: x + 1.2, y1: coma ? 17.2 : 18, x2: coma ? x + 0.4 : x + 1.2, y2: coma ? 20 : 18, on: previo === c, d: 0, punto: true })
      x += 4.6
      continue
    }
    const seg = SEGMENTOS[c]
    if (!seg) {
      x += 6
      continue
    }
    const antes = (previo && SEGMENTOS[previo]) || ''
    for (const l of ORDEN_SEG) {
      const [x1, y1, x2, y2] = TRAZO[l]
      piezas.push({ k: `${desdeDerecha}.${l}`, x1: x + x1, y1, x2: x + x2, y2, on: antes.includes(l), d: ORDEN_SEG.indexOf(l) * 16 })
    }
    x += 15
  }
  // `on` es lo que estaba (`act` va un cuadro detrás): al cuadro siguiente ya es `texto` y los segmentos cambian con su fundido.
  const w = Math.max(1, x - 5 + 2)
  return (
    <svg aria-hidden viewBox={`-1 -1 ${w} 20`} style={{ height: '0.8em', width: `${(w * 0.8) / 20}em` }} className="a-segmentos block shrink-0 overflow-visible" strokeLinecap="round">
      {piezas.map((s) => (
        <line
          key={s.k}
          x1={s.x1}
          y1={s.y1}
          x2={s.x2}
          y2={s.y2}
          stroke="currentColor"
          strokeWidth={s.punto ? trazo * 1.25 : trazo}
          style={{ opacity: s.on ? 1 : s.punto ? 0 : 0.08, transition: anima ? 'opacity 220ms ease-out' : 'none', transitionDelay: anima ? `${s.d}ms` : undefined }}
        />
      ))}
    </svg>
  )
}
