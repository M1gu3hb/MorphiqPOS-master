import { useEffect, useRef } from 'react'

import { CARPETA, pintaCarpeta, type Carpeta, type ConArchivo } from '~/maqueta/archivo-pintado'
import { vars } from '~/ui/base'

import { EnTresD } from './en-tres-d'
import { enLaMesa } from './quieta'

// La caja de archivo con sus carpetas. En la versión ligera, la misma de frente.

const carga = () => import('~/maqueta/archivo-vivo').then((m) => m.montarArchivo)
const quieta = enLaMesa('archivo')
export const Archivo = ({ es }: { es: ConArchivo }) => <EnTresD carga={carga} quieta={quieta} que={es} deFrente={<DeFrente es={es} />} />

function DeFrenteUna({ es, i, de }: { es: Carpeta; i: number; de: number }) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let sigue = true
    const va = () => {
      const c = lienzo.current?.getContext('2d')
      if (sigue && c) pintaCarpeta(c, es, i)
    }
    document.fonts.load('500 60px Geist').then(va, va)
    return () => {
      sigue = false
    }
  }, [es, i])
  return <canvas ref={lienzo} data-donde={es.donde} style={vars({ '--i': i, '--de': de })} width={CARPETA.ancho} height={CARPETA.alto} />
}
const DeFrente = ({ es: { carpetas } }: { es: ConArchivo }) => (
  <div className="dt-frente" aria-hidden>
    {carpetas.map((c, i) => (
      <DeFrenteUna key={c.id} es={c} i={i} de={carpetas.length} />
    ))}
    <span />
  </div>
)
