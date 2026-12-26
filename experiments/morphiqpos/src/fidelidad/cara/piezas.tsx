import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'

import { cx, vars } from '~/portal/base'
import type { Hex } from '~/portal/colores'

import type { Avance } from '../datos/vista'
import type { ColoresDeCara } from './colores'
import type { AlSellar, Estilo } from './estilos'
import { azar, CENTRO, FORMA, enSitio } from './formas'
import { ENTRE } from './secuencia'
import type { Raya, Sitio } from './sitios'

// Las piezas de la tarjeta: el sello, la raya de puntos y el texto que cambia sin brincar.

/** Las luces y las tintas que comparten los sellos de una tarjeta. `id`: para que dos tarjetas en pantalla no se las quiten. */
export function Luces({ id, c }: { id: string; c: ColoresDeCara }) {
  const claro = (h: Hex, p: number) => `color-mix(in oklab, ${h}, #fff ${p}%)`
  const oscuro = (h: Hex, p: number) => `color-mix(in oklab, ${h}, #000 ${p}%)`
  return (
    <svg className="fi-luces" width="0" height="0" aria-hidden>
      <defs>
        {/* Como una gota de verdad: oscura por donde entra la luz y encendida del otro lado. */}
        <radialGradient id={`gota${id}`} cx=".6" cy=".84" r=".88">
          <stop offset="0" style={{ stopColor: claro(c.sello, 52) }} />
          <stop offset=".3" style={{ stopColor: claro(c.sello, 12) }} />
          <stop offset=".68" style={{ stopColor: oscuro(c.sello, 10) }} />
          <stop offset="1" style={{ stopColor: oscuro(c.sello, 38) }} />
        </radialGradient>
        <linearGradient id={`hoja${id}`} x1="0" y1="0" x2="1" y2="1">
          {[[0, claro(c.sello, 14)], [0.3, oscuro(c.sello, 8)], [0.46, claro(c.sello, 34)], [0.58, c.sello], [0.84, oscuro(c.sello, 26)], [1, claro(c.sello, 10)]].map(([o, k]) => (
            <stop key={o} offset={o} style={{ stopColor: k as string }} />
          ))}
        </linearGradient>
        {/* Redondea cualquier forma: la luz le pega desde arriba a la izquierda, como a toda la tarjeta. */}
        <filter id={`bulto${id}`} x="-12%" y="-12%" width="124%" height="124%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceAlpha" stdDeviation="7" result="alto" />
          <feSpecularLighting in="alto" surfaceScale="11" specularConstant="1.25" specularExponent="46" lightingColor="#fff" result="luz">
            <feDistantLight azimuth="236" elevation="46" />
          </feSpecularLighting>
          <feComposite in="luz" in2="SourceAlpha" operator="in" result="luz" />
          <feComposite in="SourceGraphic" in2="luz" operator="arithmetic" k2="1" k3=".85" />
        </filter>
        <filter id={`prensa${id}`} x="-12%" y="-12%" width="124%" height="124%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceAlpha" stdDeviation="2.4" result="alto" />
          <feSpecularLighting in="alto" surfaceScale="5" specularConstant=".9" specularExponent="16" lightingColor="#fff" result="luz">
            <feDistantLight azimuth="52" elevation="50" />
          </feSpecularLighting>
          <feComposite in="luz" in2="SourceAlpha" operator="in" result="luz" />
          <feComposite in="SourceGraphic" in2="luz" operator="arithmetic" k2="1" k3=".7" />
        </filter>
        {/* La tinta no entra pareja: se come la orilla y deja motas. */}
        {[3, 11, 27].map((semilla, i) => (
          <filter key={semilla} id={`tinta${i}${id}`} x="-8%" y="-8%" width="116%" height="116%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="3" seed={semilla} result="papel" />
            <feDisplacementMap in="SourceGraphic" in2="papel" scale="5" xChannelSelector="R" yChannelSelector="G" result="orilla" />
            <feTurbulence type="fractalNoise" baseFrequency=".32" numOctaves="2" seed={semilla + 5} result="motas" />
            <feColorMatrix in="motas" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -9 6.9" result="huecos" />
            <feComposite in="orilla" in2="huecos" operator="in" />
          </filter>
        ))}
      </defs>
    </svg>
  )
}

/** La estrella del premio, a escala del sello. */
const PREMIO = enSitio(FORMA.estrella, { x: 50, y: 50, r: 19 })
const RELLENO: Record<AlSellar, (id: string, i: number) => CSSProperties> = {
  gota: (id) => ({ fill: `url(#gota${id})`, filter: `url(#bulto${id})` }),
  tinta: (id, i) => ({ fill: 'var(--fi-sello)', filter: `url(#tinta${i % 3}${id})` }),
  perfora: () => ({ fill: 'var(--fi-base)' }),
  estampa: (id) => ({ fill: `url(#hoja${id})`, filter: `url(#prensa${id})` }),
}

export type DeSello = Readonly<{ id: string; e: Estilo; i: number; sitio: Sitio; lleno: boolean; /** Su turno al caer. */ turno: number | null; premio: boolean }>
/** Un lugar para un sello y, si ya se ganó, el sello. */
export function Sello({ id, e, i, sitio, lleno, turno, premio }: DeSello) {
  const d = FORMA[e.sello]
  const mano = e.alSellar === 'tinta' ? { gira: (azar(i) - 0.5) * 26, dx: (azar(i, 1) - 0.5) * 0.16, dy: (azar(i, 2) - 0.5) * 0.16 } : { gira: 0, dx: 0, dy: 0 }
  return (
    <span
      className="fi-sello"
      data-lleno={lleno || undefined}
      data-cae={turno !== null || undefined}
      data-premio={premio || undefined}
      style={vars({ '--x': sitio.x, '--y': sitio.y, '--r': sitio.r, '--gira': `${mano.gira.toFixed(1)}deg`, '--dx': mano.dx.toFixed(3), '--dy': mano.dy.toFixed(3), '--turno': `${(turno ?? 0) * ENTRE}ms`, '--i': i })}
    >
      <svg className="fi-hueco" viewBox="0 0 100 100">
        <path d={d} />
        {premio && <path className="fi-marca" d={PREMIO} />}
      </svg>
      {e.alSellar !== 'perfora' && (
        <svg className="fi-pieza" viewBox="0 0 100 100">
          {/* Lo de en medio y la estrella no llevan tinta: ahí se ve el material. */}
          <path fillRule="evenodd" d={d + (premio ? PREMIO : (CENTRO[e.sello] ?? ''))} style={RELLENO[e.alSellar](id, i)} />
        </svg>
      )}
      {e.alSellar === 'gota' && turno !== null && <i className="fi-onda" />}
    </span>
  )
}
/** El pedazo que cae cuando se perfora: va por fuera de la tarjeta, que ahí ya tiene el hoyo. */
export function Pedazo({ e, i, sitio, turno }: Pick<DeSello, 'e' | 'i' | 'sitio'> & { turno: number }) {
  return (
    <span className="fi-pedazo" style={vars({ '--x': sitio.x, '--y': sitio.y, '--r': sitio.r, '--turno': `${turno * ENTRE}ms`, '--hacia': (azar(i) - 0.5).toFixed(2) })}>
      <svg viewBox="0 0 100 100">
        <path d={FORMA[e.sello]} />
      </svg>
    </span>
  )
}

/** Los puntos: una raya que se llena y la marca de cada premio. Cada material la hace a su modo. */
export function RayaDePuntos({ e, raya: { x, y, ancho, alto }, avance, cae }: { e: Estilo; raya: Raya; avance: Avance; cae: boolean }) {
  const tope = avance.como === 'visitas' ? avance.cuantas : (avance.premios.at(-1)?.en ?? 1)
  const n = Math.min(1, Math.max(0, avance.saldo / tope))
  return (
    <span className="fi-raya" data-modo={e.alSellar} data-cae={cae || undefined} style={vars({ '--x': x, '--y': y, '--ancho': ancho, '--alto': alto, '--n': n.toFixed(4) })}>
      <i className="fi-raya-lleno" />
      {avance.premios.map((p) => (
        <i key={p.id} className="fi-raya-premio" data-ya={p.en <= avance.saldo || undefined} style={vars({ '--en': (p.en / tope).toFixed(4) })} />
      ))}
    </span>
  )
}

/** Un texto que cambia: el de antes se va mientras llega el de ahora, en el mismo lugar. */
export function Cambia({ children, className, sube = true }: { children: string; className?: string; sube?: boolean }) {
  const [viejo, setViejo] = useState<{ t: string; k: number } | null>(null)
  const ultimo = useRef(children)
  useLayoutEffect(() => {
    if (ultimo.current === children) return
    const t = ultimo.current
    ultimo.current = children
    setViejo((v) => ({ t, k: (v?.k ?? 0) + 1 }))
    const r = window.setTimeout(() => setViejo(null), 620)
    return () => clearTimeout(r)
  }, [children])
  return (
    <span className={cx('fi-cambia', className)} data-sube={sube || undefined}>
      <span key={children} className={cx('fi-cambia-ahora', viejo && 'fi-cambia-llega')}>
        {children}
      </span>
      {viejo && (
        <span key={`v${viejo.k}`} className="fi-cambia-antes" aria-hidden>
          {viejo.t}
        </span>
      )}
    </span>
  )
}
