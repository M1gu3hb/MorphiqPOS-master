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
// con él no se canjea nada. Se pide al tocar, y no se queda en este aparato. Si lo perdió o lo tiene alguien más, aquí mismo se le cambia.

type Props = { tarjeta: string; nombre: string; como: Junta; pide: NonNullable<Atiende['enlace']>; cambia?: Atiende['cambiaEnlace'] }
export function DarSuEnlace({ tarjeta, nombre, como, pide, cambia }: Props) {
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
  const otro = async () => {
    const r = await cambia!(tarjeta, nombre)
    if (!r) return
    if (!r.ok) {
      // Quizá el que se ve ya no abre: tampoco se deja.
      if (r.nose) setEnlace(null)
      return avisar({ titulo: r.nose ? 'No sabemos si su enlace cambió' : 'Su enlace no cambió', detalle: dice(r, como), tono: r.nose ? 'alerta' : 'mal' })
    }
    const nuevo = await pide(tarjeta)
    // El de antes ya no abre: no se deja a la vista.
    setEnlace(nuevo.ok ? nuevo.enlace : null)
    if (!nuevo.ok) return avisar({ titulo: 'Su enlace ya cambió', detalle: 'El nuevo no llegó. Toca otra vez «Darle su tarjeta».', tono: 'alerta' })
    momento('deshacer')
    avisar({ titulo: 'Este es su enlace nuevo', detalle: 'El de antes ya no abre. Que lo escanee otra vez.' })
  }
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-busy={va || undefined} onClick={() => void abre()}>
        Darle su tarjeta
      </button>
      <Hoja abierta={enlace !== null} alCerrar={() => setEnlace(null)} titulo={`La tarjeta de ${nombre}`}>
        {enlace && <SuCodigo key={enlace} enlace={enlace} cambia={cambia && otro} />}
      </Hoja>
    </>
  )
}

function SuCodigo({ enlace, cambia }: { enlace: string; cambia?: () => Promise<unknown> }) {
  const { d, lado } = useMemo(() => trazoQr(enlace), [enlace])
  const [pregunta, setPregunta] = useState(false)
  const [va, setVa] = useState(false)
  const pide = (si: boolean) => () => {
    momento(si ? 'opcion' : 'cerrar')
    setPregunta(si)
  }
  const cambiarlo = async () => {
    if (va || !cambia) return
    setVa(true)
    await cambia().finally(() => setVa(false))
  }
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
        <figcaption aria-live="polite">{pregunta ? 'El de antes deja de abrir en ese momento. Lo que ya juntó no cambia.' : 'La escanea con su cámara y ahí ve lo que lleva y lo que le falta.'}</figcaption>
      </figure>
      {pregunta ? (
        <div>
          <Boton cargando={va} onClick={cambiarlo}>
            Sí, cambiarlo
          </Boton>
          <Boton tono="fantasma" autoFocus disabled={va} onClick={pide(false)}>
            Todavía no
          </Boton>
        </div>
      ) : (
        <div>
          <Boton tono="secundario" antes={Copy01Icon} onClick={() => void copia()}>
            Copiar enlace
          </Boton>
          {cambia && (
            <Boton tono="fantasma" onClick={pide(true)}>
              Cambiar su enlace
            </Boton>
          )}
        </div>
      )}
    </div>
  )
}
