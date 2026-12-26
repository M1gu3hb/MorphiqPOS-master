import { useMemo } from 'react'
import { encode } from 'uqr'

import { vars } from '~/portal/base'

import { CADA } from '../datos/codigo'
import type { Estilo } from './estilos'
import { tallaDe } from './palabras'

// EL REVERSO: el código que se enseña al pagar. Una etiqueta blanca lo cubre todo: negro sobre blanco, lo más grande que se puede, para
// que cualquier lector lo tome y para que alumbre.

/** El código en un solo trazo: los cuadros seguidos de un renglón van juntos. */
export function trazoQr(texto: string) {
  const { data } = encode(texto, { ecc: 'M', border: 0 })
  let d = ''
  data.forEach((fila, y) => {
    for (let x = 0; x < fila.length; x++) {
      if (!fila[x]) continue
      let fin = x
      while (fila[fin + 1]) fin++
      d += `M${x} ${y}h${fin - x + 1}v1h-${fin - x + 1}z`
      x = fin
    }
  })
  return { d, lado: data.length }
}

export type DeCodigo = Readonly<{ texto: string; /** Milisegundos que le quedan a este código cuando empezó a verse. */ quedan?: number }>
/** De pie, junto al reloj: lo que hay para el nombre. La placa tiene su muesca y le queda menos. */
const DE_PIE = { ancho: 35, conMuesca: 23, alto: 22, talla: 7.4 }
export function Dorso({ codigo, cliente, negocio, e }: { codigo: DeCodigo; cliente: string; negocio: string; e: Pick<Estilo, 'letra' | 'acomodo'> }) {
  const { renglones, talla } = tallaDe(negocio, e.letra, e.acomodo === 'placa' ? DE_PIE.conMuesca : DE_PIE.ancho, DE_PIE.alto, DE_PIE.talla)
  const { d, lado } = useMemo(() => trazoQr(codigo.texto), [codigo.texto])
  return (
    <div className="fi-reverso">
      <i className="fi-hoja-blanca" />
      <span className="fi-etiqueta">
        <svg key={codigo.texto} viewBox={`0 0 ${lado} ${lado}`} shapeRendering="crispEdges" role="img" aria-label="Tu código">
          <path d={d} />
        </svg>
      </span>
      <span className="fi-reverso-lado" aria-hidden>
        <span className="fi-reverso-de" style={vars({ '--talla': talla })}>
          {renglones.map((x) => (
            <span key={x}>{x} </span>
          ))}
        </span>
        <span className="fi-reverso-cliente">{cliente}</span>
        {codigo.quedan !== undefined && (
          <svg key={codigo.texto} className="fi-reloj" viewBox="0 0 36 36" style={vars({ '--dura': `${codigo.quedan}ms`, '--va': (1 - codigo.quedan / CADA).toFixed(3) })}>
            <circle cx="18" cy="18" r="15.5" />
            <circle cx="18" cy="18" r="15.5" pathLength="1" />
          </svg>
        )}
      </span>
    </div>
  )
}
