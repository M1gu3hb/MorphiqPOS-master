import { useState, type CSSProperties } from 'react'

import { cx } from './base'

// La marca de MorphiqPOS: un ticket blanco inclinado con una «m» de cristal delante (azul, morado y rosa) y el nombre
// en sus propias letras redondeadas. Son los vectores de `site/brand/logo/` (servidos en /brand/logo/), usados tal
// cual: no se redibujan, no se recolorean, no se simplifican, y el nombre no se escribe con una letra parecida.
// - Cuatro composiciones. `full` es el logo: el símbolo es la «m» con que empieza el nombre (cabecera, barra lateral y
//   entrada). `stack`, el símbolo arriba y el nombre abajo. `icon`, el símbolo solo. `word`, el nombre solo.
// - Tres pinturas. La normal (tinta y violeta) va sobre superficies claras; `-oscuro` (blanco y lila), sobre oscuras; y
//   `-sobre-color` (el nombre todo blanco), sobre un degradado saturado, donde el violeta de «POS» se perdería. Sin
//   una fija, la pintura sigue al tema: se montan las dos y el CSS enseña la del tema (`[data-theme]` lo pone head.js
//   antes de pintar): no hay un cuadro con la equivocada y el giro de tema no espera a que cargue la otra.
// - Van en <img>: cada archivo es su propio documento, así sus ids internos no chocan aunque haya varios en la página.
// - El archivo trae aire alrededor para su sombra. Aquí se descuenta (DIBUJO): `alto` es el del dibujo y la caja mide
//   lo que se ve, así el logo se alinea con lo demás a ojo, sin sumar un hueco que nadie dibujó.
// - Mientras un archivo no exista, en su lugar va el nombre en texto, y ni siquiera se pide: el build anota en
//   `__LOGOS__` qué vectores trae la carpeta (scripts/build.mjs). Sin ellos, cero 404.

export type Composicion = 'full' | 'stack' | 'icon' | 'word'
/** `sobre-color` existe para `full`, `stack` e `icon`. */
export type Pintura = 'clara' | 'oscura' | 'sobre-color'

const SUFIJO: Record<Pintura, string> = { clara: '', oscura: '-oscuro', 'sobre-color': '-sobre-color' }

/** El único lugar con los nombres de archivo: si la carpeta los trae con otro nombre, se cambia aquí y nada más. */
export const ARCHIVOS_LOGO = {
  carpeta: '/brand/logo/',
  ui: (c: Composicion, p: Pintura) => `morphiq-${c}${SUFIJO[p]}-sin-fondo.svg`,
  /** El de una tinta para papel térmico: limpio a 58 y 80 mm. */
  ticket: (c: 'full' | 'stack' | 'icon') => `morphiq-ticket-una-tinta-${c}.svg`,
} as const

declare const __LOGOS__: readonly string[] | undefined
/** Los vectores que sí vinieron en la carpeta. Lo que no está aquí no se pide. */
const HAY: ReadonlySet<string> = new Set(typeof __LOGOS__ === 'undefined' ? [] : __LOGOS__)
export const hayLogo = (archivo: string) => HAY.has(archivo)

/** Trae de antemano un logo en sus dos pinturas, para que al montarse ya esté. */
export const traerLogo = (c: Composicion) =>
  Promise.all(
    (['clara', 'oscura'] as const)
      .map((p) => ARCHIVOS_LOGO.ui(c, p))
      .filter(hayLogo)
      .map((archivo) => {
        const img = new Image()
        img.src = ARCHIVOS_LOGO.carpeta + archivo
        return img.decode()
      }),
  )

/** Lo que ya se sabe de cada archivo: así un logo que se vuelve a montar no parpadea ni pide lo que falta. */
const sabido = new Map<string, 'ok' | 'falta'>()

/**
 * Cada archivo por dentro, medido en los SVG: `ancho` y `alto` de su lienzo, y el aire que deja alrededor del dibujo
 * (`x` a cada lado, `y0` arriba y `y1` abajo), en las mismas unidades.
 */
const DIBUJO: Record<Composicion, { ancho: number; alto: number; x: number; y0: number; y1: number }> = {
  full: { ancho: 1220, alto: 395.2, x: 26, y0: 25.4, y1: 26.4 },
  stack: { ancho: 1180.4, alto: 787.4, x: 26.5, y0: 24.6, y1: 26.5 },
  icon: { ancho: 252.2, alto: 357.2, x: 25, y0: 25, y1: 25.9 },
  word: { ancho: 1134.4, alto: 205.5, x: 3.4, y0: 3.8, y1: 3.8 },
}

/** Qué parte del alto y del ancho del dibujo `full` ocupa el símbolo, que es su «m» inicial (para que viaje solo). */
export const SIMBOLO_EN_FULL = { alto: 0.89, ancho: 0.182 } as const

/**
 * El símbolo está dibujado igual en el ícono de la app (lienzo de 1024) y dentro de `full`: ahí va a esta escala y
 * corrido esto. Con esas medidas el ícono de la carga y el logo de la entrada se pueden encimar trazo sobre trazo.
 */
const ICONO_EN_FULL = { lienzo: 1024, escala: 0.41982, x: -86.338, y: -36.901 } as const

/** Dónde cae el dibujo `full` para que su símbolo quede justo sobre el de un ícono que ocupa `icono`. */
export function fullSobreIcono(icono: DOMRect): DOMRect {
  const d = DIBUJO.full
  const u = icono.width / ICONO_EN_FULL.lienzo / ICONO_EN_FULL.escala
  return new DOMRect(icono.left + (d.x - ICONO_EN_FULL.x) * u, icono.top + (d.y0 - ICONO_EN_FULL.y) * u, (d.ancho - d.x * 2) * u, (d.alto - d.y0 - d.y1) * u)
}
/** Lo contrario: dónde cae el ícono para que su símbolo quede justo sobre el de un dibujo `full` que ocupa `full`. */
export function iconoSobreFull(full: DOMRect): DOMRect {
  const d = DIBUJO.full
  const u = full.height / (d.alto - d.y0 - d.y1)
  const lado = ICONO_EN_FULL.lienzo * ICONO_EN_FULL.escala * u
  return new DOMRect(full.left + (ICONO_EN_FULL.x - d.x) * u, full.top + (ICONO_EN_FULL.y - d.y0) * u, lado, lado)
}

/** El alto (px) desde el que cada composición lleva letras: con él, sus minúsculas miden 9 px. Abajo va sólo el símbolo. */
export const ALTO_MINIMO_LETRAS: Record<Composicion, number> = { full: 26, stack: 56, word: 15, icon: 0 }

/** El nombre, cuando falta el archivo: la misma caja, en la tipografía del POS (del símbolo solo queda su «m»). */
function Nombre({ alto, corto, pintura }: { alto: number; corto?: boolean; pintura?: Pintura }) {
  return (
    <span className={cx('a-logo-texto', pintura && 'a-logo-pintura')} data-pintura={pintura} style={{ '--a-logo-alto': `${alto}px` } as CSSProperties} translate="no">
      {corto ? 'm' : 'MorphiqPOS'}
    </span>
  )
}

/** Una imagen del logo que sabe si cargó (o el nombre en texto si el archivo falta). */
function Pieza({ composicion, pintura, alto, fija }: { composicion: Composicion; pintura: Pintura; alto: number; fija?: boolean }) {
  const archivo = ARCHIVOS_LOGO.ui(composicion, pintura)
  const src = ARCHIVOS_LOGO.carpeta + archivo
  const [estado, setEstado] = useState(() => sabido.get(src))
  // Con una pintura fija no hay par que turnar con el tema.
  const turno = fija ? undefined : pintura
  if (estado === 'falta' || !hayLogo(archivo)) return <Nombre alto={alto} corto={composicion === 'icon'} pintura={turno} />
  const d = DIBUJO[composicion]
  const u = alto / (d.alto - d.y0 - d.y1)
  return (
    <img
      src={src}
      alt="MorphiqPOS"
      translate="no"
      draggable={false}
      decoding="async"
      className={cx('a-logo', turno && 'a-logo-pintura')}
      data-composicion={composicion}
      data-pintura={turno}
      data-cargando={estado === 'ok' ? undefined : ''}
      // El ancho va puesto: el logo guarda su lugar desde antes de cargar. El margen descuenta el aire del archivo.
      style={{ width: d.ancho * u, height: d.alto * u, margin: `${-d.y0 * u}px ${-d.x * u}px ${-d.y1 * u}px` }}
      // Si ya estaba en la memoria del navegador, `complete` llega antes del primer cuadro: sin fundido.
      ref={(img) => {
        if (img?.complete && img.naturalWidth > 0 && estado !== 'ok') {
          sabido.set(src, 'ok')
          setEstado('ok')
        }
      }}
      onLoad={() => {
        sabido.set(src, 'ok')
        setEstado('ok')
      }}
      onError={() => {
        if (!sabido.has(src)) console.info(`MorphiqPOS: falta ${src}; mientras, va el nombre en texto.`)
        sabido.set(src, 'falta')
        setEstado('falta')
      }}
    />
  )
}

/**
 * El logo en la interfaz. `variante`: la composición (donde sus letras ya no se leerían, pasa sola a `icon`). `alto`: el
 * del dibujo, sin el aire del archivo (px). `pintura`: fija una (sobre una superficie que no cambia con el tema, o sobre
 * un degradado saturado); sin ella, sigue al tema.
 */
export function LogoMorphiq({ variante = 'full', alto = 40, pintura, className }: { variante?: Composicion; alto?: number; pintura?: Pintura; className?: string }) {
  const c: Composicion = alto < ALTO_MINIMO_LETRAS[variante] ? 'icon' : variante
  return (
    <span className={cx('a-logo-par', className)} style={{ height: alto }}>
      {pintura ? (
        <Pieza key={c + pintura} composicion={c} pintura={pintura} alto={alto} fija />
      ) : (
        <>
          <Pieza key={c + 'clara'} composicion={c} pintura="clara" alto={alto} />
          <Pieza key={c + 'oscura'} composicion={c} pintura="oscura" alto={alto} />
        </>
      )}
    </span>
  )
}

/**
 * El logo de una tinta de los papeles: siempre el `stack`, a lo ancho que diga el papel (`.s-recibo-logo`), igual en 58
 * que en 80 mm. Sin el archivo, el nombre en letras.
 */
export function LogoTicket() {
  const archivo = ARCHIVOS_LOGO.ticket('stack')
  const [falta, setFalta] = useState(() => !hayLogo(archivo))
  if (falta) {
    return (
      <p translate="no" className="s-recibo-nombre">
        MorphiqPOS
      </p>
    )
  }
  return <img src={ARCHIVOS_LOGO.carpeta + archivo} alt="MorphiqPOS" translate="no" draggable={false} width={1134} height={741} onError={() => setFalta(true)} className="s-recibo-logo" />
}
