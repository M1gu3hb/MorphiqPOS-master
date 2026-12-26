import { Copy01Icon, Download01Icon } from '@hugeicons/core-free-icons'
import { useMemo } from 'react'

import { momento } from '~/momentos'
import { avisar } from '~/ui/aviso'
import { Boton } from '~/ui/controles'

import { trazoQr } from '../cara/dorso'
import { enlaceDeTarjeta } from '../enlace'

// EL QR CON QUE UN CLIENTE SE HACE SU TARJETA. El de siempre, para la mesa o la puerta; o el de una cuenta, que además se la suma.

const LADO = 1200
const BORDE = 90
export function SuQr({ pase, dice }: { pase?: string; dice: string }) {
  const enlace = enlaceDeTarjeta(pase)
  const { d, lado } = useMemo(() => trazoQr(enlace), [enlace])
  return (
    <figure className="tj-qr">
      <svg viewBox={`0 0 ${lado} ${lado}`} shapeRendering="crispEdges" role="img" aria-label="Código para hacer su tarjeta">
        <path d={d} />
      </svg>
      <figcaption>{dice}</figcaption>
    </figure>
  )
}

/** El de siempre, para imprimirlo o mandarlo. */
export function ParaInvitar() {
  const enlace = enlaceDeTarjeta()
  const copia = async () => {
    try {
      await navigator.clipboard.writeText(enlace)
      avisar({ titulo: 'Enlace copiado', icono: Copy01Icon })
    } catch {
      avisar({ titulo: 'No se pudo copiar', detalle: enlace, tono: 'mal' })
    }
  }
  const baja = () => {
    const { d, lado } = trazoQr(enlace)
    const lienzo = document.createElement('canvas')
    lienzo.width = lienzo.height = LADO
    const g = lienzo.getContext('2d')
    if (!g) return
    g.fillStyle = '#fff'
    g.fillRect(0, 0, LADO, LADO)
    g.translate(BORDE, BORDE)
    g.scale((LADO - BORDE * 2) / lado, (LADO - BORDE * 2) / lado)
    g.fillStyle = '#000'
    g.fill(new Path2D(d))
    const a = document.createElement('a')
    a.href = lienzo.toDataURL('image/png')
    a.download = 'tarjeta-de-cliente-frecuente.png'
    a.click()
    momento('llego')
  }
  return (
    <div className="tj-invita">
      <SuQr dice="Lo escanean y en un minuto tienen su tarjeta." />
      <div>
        <Boton antes={Download01Icon} onClick={baja}>
          Bajar el código
        </Boton>
        <Boton tono="secundario" antes={Copy01Icon} onClick={() => void copia()}>
          Copiar enlace
        </Boton>
      </div>
    </div>
  )
}
