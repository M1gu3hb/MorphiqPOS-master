import { Call02Icon } from '@hugeicons/core-free-icons'

import type { Casa } from '../datos/tipos'
import { Ico } from '../base'

/** En pausa, o un enlace que no es de nadie. */
export const Parado = ({ casa }: { casa: Casa }) => (
  <main className="r-parado">
    {casa.estado === 'cerrada' ? (
      <>
        <h1>{casa.negocio.nombre}</h1>
        <p>Ahora no se puede reservar en línea.</p>
        {casa.negocio.telefono && (
          <a className="a-boton" data-tono="primario" href={`tel:${casa.negocio.telefono.replace(/[^\d+]/g, '')}`}>
            <span className="a-boton-contenido">
              <Ico icon={Call02Icon} size={20} />
              Llamar
            </span>
          </a>
        )}
      </>
    ) : (
      <>
        <h1>Aquí no hay nada</h1>
        <p>Revisa el enlace: puede que le falte una letra.</p>
      </>
    )}
  </main>
)
