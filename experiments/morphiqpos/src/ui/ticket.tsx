import { Fragment, type CSSProperties } from 'react'

import { conMarca } from '~/data/negocio'

import { ANCHO_LOGO, logoDePapel, qrEnTrazo } from './imagenes-papel'
import { LogoTicket } from './logo'
import { partesDeTicket, type DatosTicket, type Parte } from './papeles'

// El papel en pantalla, tal como sale de la impresora: lo usan el recibo de la galería, la impresión de Cobrar y la del
// corte. Dibuja las mismas partes (ui/papeles.ts) que los bytes, el HTML y la imagen que se comparte. Todo va en Geist
// Mono y en una sola tinta sobre papel blanco; las medidas están en piezas-superficies.css (`.s-recibo`).

/** De quién es el papel: con eso empieza su cabeza. */
const esCabeza = (p: Parte) => p.tipo === 'logo' || p.tipo === 'nombre'

/** El logo que lleva este papel: el de la marca como siempre, o el del negocio con su ancho (ui/imagenes-papel.ts). */
function Logo({ suyo }: { suyo?: boolean }) {
  const logo = logoDePapel(suyo)
  if (!logo || (conMarca() && logo.ancho === ANCHO_LOGO)) return <LogoTicket />
  // `.s-recibo-logo` mide el 79 % de lo que queda entre los márgenes cuando el logo ocupa ANCHO_LOGO del papel.
  return <img src={logo.src} alt="" draggable={false} className="s-recibo-logo" style={{ width: `${(logo.ancho / ANCHO_LOGO) * 79}%` }} />
}

const Centro = ({ p }: { p: Extract<Parte, { tipo: 'centro' }> }) => (
  <p className="s-recibo-centro" data-fuerte={p.fuerte ? '' : undefined} data-clave={p.clave}>
    {p.texto}
  </p>
)

/** El código QR en trazo, con la tinta del papel. */
function CodigoQr({ dato }: { dato: string }) {
  const { lado, d } = qrEnTrazo(dato)
  return (
    <svg className="s-recibo-qr" viewBox={`0 0 ${lado} ${lado}`} shapeRendering="crispEdges" role="img" aria-label={`Código QR: ${dato.replace(/^https?:\/\//, '')}`}>
      <path d={d} />
    </svg>
  )
}

/** Junta las partes seguidas que van en una misma lista (los platillos por un lado, las sumas por otro, la cabeza). */
function porGrupos(partes: readonly Parte[]) {
  const grupo = (p: Parte) => (p.tipo === 'total' ? 'suma' : p.tipo)
  const g: Parte[][] = []
  for (const p of partes) {
    const ultimo = g.at(-1)
    if (ultimo && (grupo(ultimo[0]!) === grupo(p) || (esCabeza(ultimo[0]!) && (p.tipo === 'nombre' || p.tipo === 'centro'))) && p.tipo !== 'qr') ultimo.push(p)
    else g.push([p])
  }
  return g
}

/** Lo que lleva el papel (sin el papel): va dentro de un `.s-recibo`. `suyo`: con el logo como va en la cabeza del negocio. */
export function PapelImpreso({ partes, suyo }: { partes: readonly Parte[]; suyo?: boolean }) {
  // La columna de cantidades mide lo que la más larga (una letra mide 1ch).
  const cifras = Math.max(1, ...partes.map((p) => (p.tipo === 'platillo' ? String(p.cant).length : 0)))
  return porGrupos(partes).map((g, i) => {
    const primera = g[0]!
    // La cabeza de todo papel: el logo o el nombre y, centrado debajo, de dónde es, qué es y cuándo.
    if (esCabeza(primera))
      return (
        <header key={i} className="s-recibo-encabezado">
          {g.map((p, j) =>
            p.tipo === 'logo' ? (
              <Logo key={j} suyo={suyo} />
            ) : p.tipo === 'nombre' ? (
              <p key={j} className="s-recibo-negocio" data-clave="nombre" translate="no">
                {p.texto}
              </p>
            ) : p.tipo === 'centro' ? (
              <Centro key={j} p={p} />
            ) : null,
          )}
        </header>
      )
    if (primera.tipo === 'guiones') return <div key={i} aria-hidden className="s-recibo-guiones" />
    if (primera.tipo === 'qr') return <CodigoQr key={i} dato={primera.dato} />
    if (primera.tipo === 'platillo')
      return (
        <ul key={i} className="s-recibo-platillos" style={{ '--s-cantidad': `${cifras}ch` } as CSSProperties}>
          {g.map((p, j) =>
            p.tipo === 'platillo' ? (
              <li key={j}>
                <span>{p.cant}</span>
                <span>
                  {p.nombre}
                  {p.extras?.map((uno, k) => <small key={k}>{uno}</small>)}
                </span>
                <span>{p.importe}</span>
              </li>
            ) : null,
          )}
        </ul>
      )
    if (primera.tipo === 'pieza')
      return (
        <ul key={i} className="s-recibo-piezas">
          {g.map((p, j) =>
            p.tipo === 'pieza' ? (
              <li key={j}>
                <b>{p.cant}</b>
                <span>
                  {p.nombre}
                  {p.nota && <small>{p.nota}</small>}
                </span>
              </li>
            ) : null,
          )}
        </ul>
      )
    if (primera.tipo === 'suma' || primera.tipo === 'total')
      return (
        <dl key={i} className="s-recibo-sumas">
          {g.map((p, j) =>
            p.tipo === 'suma' || p.tipo === 'total' ? (
              <div key={j} data-total={p.tipo === 'total' ? '' : undefined}>
                <dt>{p.nombre}</dt>
                <dd>{p.valor}</dd>
              </div>
            ) : null,
          )}
        </dl>
      )
    return (
      <Fragment key={i}>
        {g.map((p, j) => (p.tipo === 'centro' ? <Centro key={j} p={p} /> : p.tipo === 'texto' ? <p key={j}>{p.texto}</p> : p.tipo === 'titulo' ? <p key={j} className="s-recibo-titulo">{p.texto}</p> : null))}
      </Fragment>
    )
  })
}

/** El ticket de un cobro. */
export const PapelTicket = ({ t }: { t: DatosTicket }) => <PapelImpreso partes={partesDeTicket(t)} />
