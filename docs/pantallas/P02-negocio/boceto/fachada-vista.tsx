import { useEffect, useRef, useState } from 'react'

import { usePrefs } from '~/site/prefs'
import { TONOS_MAQUETA } from '~/tokens'

import { calleYNumero, enDos } from './fachada'
import type { Fachada } from './fachada-viva'
import type { DatosNegocio } from './logos'

// La fachada en la pantalla. Completa: el 3D vivo, que se vuelve a pintar con cada letra. Ligera: la misma fachada de
// frente, ya dibujada, y encima las letras en SVG; cambia igual de rápido y no usa la tarjeta de video.

type Props = { d: DatosNegocio; prendida: boolean }

const trae = async (src: string | undefined) => {
  if (!src) return null
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}
const direccionDe = (d: DatosNegocio) => [d.calle, d.colonia].filter(Boolean).join(', ')

/** Qué talla cabe en ese ancho; nunca se corta. */
function talla(texto: string, peso: number, deseada: number, cabe: number) {
  const c = document.createElement('canvas').getContext('2d')!
  c.font = `${peso} ${deseada}px Geist, sans-serif`
  return Math.min(deseada, (deseada * cabe) / Math.max(1, c.measureText(texto).width))
}
const anchoDe = (texto: string, peso: number, t: number) => {
  const c = document.createElement('canvas').getContext('2d')!
  c.font = `${peso} ${t}px Geist, sans-serif`
  return c.measureText(texto).width
}

export function FachadaViva({ d, prendida }: Props) {
  const { tema, paleta } = usePrefs()
  const lienzo = useRef<HTMLCanvasElement>(null)
  const viva = useRef<Fachada | null>(null)
  const [lista, setLista] = useState(false)
  useEffect(() => {
    let sigue = true
    const viste = async () => {
      const [{ montarFachada }, logo] = await Promise.all([import('./fachada-viva'), trae(d.logo?.oscuro), document.fonts.load('500 40px Geist'), document.fonts.load('600 40px Geist')])
      if (!sigue || !lienzo.current) return
      viva.current ??= montarFachada(lienzo.current)
      viva.current.vestir({ noche: tema === 'dark', prendida, tono: TONOS_MAQUETA[paleta ?? 'morphiq'], nombre: d.nombre, direccion: direccionDe(d), mesas: 22, logo, soloLogo: !!d.logo?.conNombre, tinta: null })
      setLista(true)
    }
    void viste()
    return () => {
      sigue = false
    }
  }, [d, prendida, tema, paleta])
  useEffect(() => () => viva.current?.desmontar(), [])
  return <canvas ref={lienzo} aria-hidden data-lista={lista ? '' : undefined} />
}

// Dónde cae cada letrero en la imagen de frente (1400 × 930), medido al dibujarla.
const LETRERO = { x: 187, y: 111, w: 1026, h: 218 }
const PLACA = { x: 789, y: 441, w: 146, h: 101 }

export function FachadaLigera({ d }: Props) {
  const { tema } = usePrefs()
  const noche = tema === 'dark'
  const { calle, numero } = calleYNumero(d.calle)
  const logo = d.logo
  // Las mismas reglas que el letrero en 3D: el larguísimo en dos renglones y el logo muy ancho, arriba.
  const encima = !!logo && logo.forma > 3 && !logo.conNombre
  const lado = logo && !logo.conNombre && !encima ? 146 * Math.max(1, logo.forma) : 0
  const aire = lado ? 26 : 0
  const cabe = LETRERO.w - 90 - lado - aire
  let renglones = [d.nombre]
  let t = talla(d.nombre, 500, encima ? 78 : 116, cabe)
  if (t < 62 && d.nombre.includes(' ')) {
    renglones = enDos(d.nombre)
    t = Math.min(...renglones.map((r) => talla(r, 500, 76, cabe)))
  }
  const w = Math.max(...renglones.map((r) => anchoDe(r, 500, t)))
  const x = LETRERO.x + (LETRERO.w - w - lado - aire) / 2
  const cy = LETRERO.y + LETRERO.h / 2 + (encima ? 46 : 0)
  return (
    <div className="ng-frente">
      <img src={`/morphiqpos/assets/fachada/frente-${noche ? 'noche' : 'dia'}.webp`} alt="" width={1400} height={930} draggable={false} />
      <svg viewBox="0 0 1400 930" aria-hidden>
        {logo?.conNombre ? (
          <image href={logo.oscuro} x={LETRERO.x + 40} y={LETRERO.y + 12} width={LETRERO.w - 80} height={LETRERO.h - 24} />
        ) : (
          <>
            {logo && <image href={logo.oscuro} x={encima ? LETRERO.x + 60 : x} y={encima ? LETRERO.y + 26 : cy - 73} width={encima ? LETRERO.w - 120 : lado} height={encima ? 80 : 146} />}
            {renglones.map((r, i) => (
              <text key={r} x={x + lado + aire} y={cy + t * 0.36 + (i - (renglones.length - 1) / 2) * t * 1.16} fontSize={t} fontWeight={500} fill={noche ? '#ffe2b0' : '#fff6e6'}>
                {r}
              </text>
            ))}
          </>
        )}
        <g fill="#fff" textAnchor="middle">
          <text x={PLACA.x + PLACA.w / 2} y={PLACA.y + 31} fontSize={talla(calle, 500, 22, 124)} fontWeight={500}>
            {calle}
          </text>
          <text x={PLACA.x + PLACA.w / 2} y={PLACA.y + 83} fontSize={talla(numero, 600, 52, 124)} fontWeight={600}>
            {numero}
          </text>
        </g>
        <text x={84} y={813} fontSize={talla(direccionDe(d), 500, 28, 1220)} fontWeight={500} fill={noche ? '#ffe8cf' : '#5a4a3c'}>
          {direccionDe(d)}
        </text>
      </svg>
    </div>
  )
}
