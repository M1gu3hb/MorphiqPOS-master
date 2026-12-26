import { useEffect, useRef } from 'react'

import { GAFETE_GRANDE, pintaGafeteGrande, type ConCampana, type GafeteGrande } from '~/maqueta/campana-pintada'

import { EnTresD } from './en-tres-d'
import { enLaMesa } from './quieta'

// La campana de recepción con el gafete de quien se entera. En la versión ligera, la misma de frente.

const carga = () => import('~/maqueta/campana-viva').then((m) => m.montarCampana)
const quieta = enLaMesa('campana')
export const Campana = ({ es }: { es: ConCampana }) => <EnTresD carga={carga} quieta={quieta} que={es} deFrente={<DeFrente es={es} />} />

function Gafete({ es, cual }: { es: GafeteGrande; cual: string }) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let sigue = true
    const va = () => {
      const c = lienzo.current?.getContext('2d')
      if (sigue && c) pintaGafeteGrande(c, es)
    }
    document.fonts.load('500 60px Geist').then(va, va)
    return () => {
      sigue = false
    }
  }, [es])
  return <canvas ref={lienzo} className="cp-gafete" data-cual={cual} width={GAFETE_GRANDE.ancho} height={GAFETE_GRANDE.alto} />
}
function DeFrente({ es }: { es: ConCampana }) {
  return (
    <div className="cp-frente" aria-hidden>
      <svg viewBox="-330 -300 700 480" role="presentation">
        <defs>
          <linearGradient id="cp-laton" x1="0" x2="1">
            <stop offset="0" stopColor="#c98a28" />
            <stop offset=".3" stopColor="#ffe3a3" />
            <stop offset=".55" stopColor="#e8b04b" />
            <stop offset="1" stopColor="#a96a17" />
          </linearGradient>
        </defs>
        <ellipse cx="20" cy="120" rx="346" ry="44" fill="#f6ecdd" />
        <ellipse cx="-96" cy="112" rx="230" ry="18" fill="rgb(70 38 24 / .3)" />
        <g transform="translate(-96 0)">
          <rect x="-26" y="-206" width="52" height="24" rx="12" fill="url(#cp-laton)" />
          <rect x="-9" y="-190" width="18" height="40" fill="#b67a22" />
          <path d="M-186 66Q-182 -20-122 -92Q-70 -150 0 -152Q70 -150 122 -92Q182 -20 186 66Z" fill="url(#cp-laton)" />
          <rect x="-212" y="70" width="424" height="40" rx="14" fill="#1d1926" />
        </g>
      </svg>
      {es.sube && <Gafete es={es.sube} cual="sube" />}
      {es.quien && <Gafete es={es.quien} cual="quien" />}
    </div>
  )
}
