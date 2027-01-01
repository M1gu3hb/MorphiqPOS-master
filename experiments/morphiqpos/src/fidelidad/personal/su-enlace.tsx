import { Copy01Icon } from '@hugeicons/core-free-icons'
import { useMemo, useState } from 'react'

import { momento } from '~/momentos'
import { avisar } from '~/ui/aviso'
import { Boton } from '~/ui/controles'
import { Hoja } from '~/ui/hoja'

import { trazoQr } from '../cara/dorso'
import type { Junta } from '../datos/tipos'
import { dice } from '../textos'
import type { Atiende } from './atiende'

// DARLE SU TARJETA: la escanea con su cámara y la tiene en su teléfono, sin cuentas ni contraseñas. El enlace es sólo suyo y sólo enseña:
// con él no se canjea nada. Se pide al tocar, y no se queda en este aparato.

type Props = { tarjeta: string; nombre: string; como: Junta; pide: NonNullable<Atiende['enlace']> }
export function DarSuEnlace({ tarjeta, nombre, como, pide }: Props) {
  const [enlace, setEnlace] = useState<string | null>(null)
  const [va, setVa] = useState(false)
  const abre = async () => {
    if (va) return
    setVa(true)
    const r = await pide(tarjeta)
    setVa(false)
    if (!r.ok) return avisar({ titulo: 'No se pudo abrir su tarjeta', detalle: dice(r, como), tono: 'mal' })
    momento('abrir')
    setEnlace(r.enlace)
  }
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-busy={va || undefined} onClick={() => void abre()}>
        Darle su tarjeta
      </button>
      <Hoja abierta={enlace !== null} alCerrar={() => setEnlace(null)} titulo={`La tarjeta de ${nombre}`}>
        {enlace && <SuCodigo enlace={enlace} />}
      </Hoja>
    </>
  )
}

function SuCodigo({ enlace }: { enlace: string }) {
  const { d, lado } = useMemo(() => trazoQr(enlace), [enlace])
  const copia = async () => {
    try {
      await navigator.clipboard.writeText(enlace)
      avisar({ titulo: 'Enlace copiado', detalle: 'Mándaselo sólo a su dueño', icono: Copy01Icon })
    } catch {
      avisar({ titulo: 'No se pudo copiar', detalle: 'Que lo escanee con su cámara.', tono: 'mal' })
    }
  }
  return (
    <div className="tj-invita">
      <figure className="tj-qr">
        <svg viewBox={`0 0 ${lado} ${lado}`} shapeRendering="crispEdges" role="img" aria-label="Código para abrir su tarjeta">
          <path d={d} />
        </svg>
        <figcaption>La escanea con su cámara y ahí ve lo que lleva y lo que le falta.</figcaption>
      </figure>
      <div>
        <Boton tono="secundario" antes={Copy01Icon} onClick={() => void copia()}>
          Copiar enlace
        </Boton>
      </div>
    </div>
  )
}
