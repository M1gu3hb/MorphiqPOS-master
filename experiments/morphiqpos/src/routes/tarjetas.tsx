import { useMemo, useRef } from 'react'

import { TarjetaCliente } from '~/fidelidad/cara/tarjeta'
import type { Avance } from '~/fidelidad/datos/vista'
import { useAtiende } from '~/fidelidad/personal/atiende'
import { Busca, EnLaMano, Soltar } from '~/fidelidad/personal/mostrador'
import { useEnServicio } from '~/fidelidad/usa'
import { momento } from '~/momentos'
import { useNegocio } from '~/site/negocio-vivo'
import { usePersona } from '~/site/persona'
import { usePrefs } from '~/site/prefs'
import { navegar } from '~/site/router'
import { useMedia } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

// TARJETAS: la pantalla del personal. Se lee el código o se busca, y la tarjeta del cliente llega a la mesa: se suma su cuenta o se le
// entrega su premio. Dos toques. Sin cliente, en su lugar espera la tarjeta de la casa, sin nombre.

export default function Tarjetas() {
  const { programa, cara, puerta, enlaces, espera } = useEnServicio()
  const a = useAtiende({ puerta, programa })
  const n = useNegocio()
  const { version } = usePrefs()
  const dirige = usePersona()?.rol === 'duena'
  const conRaton = useMedia('(hover: hover) and (pointer: fine)')
  const vacia = useMemo<Avance>(() => ({ como: programa.como, saldo: 0, cuantas: programa.visitas.cuantas, premios: [], ganados: [], sigue: null }), [programa])
  const { mia } = a
  // La que se suelta sigue ahí mientras se va.
  const ultima = useRef(mia)
  if (mia) ultima.current = mia
  const ve = mia ?? ultima.current
  return (
    <div className="pq tj" data-version={version} data-con={mia ? '' : undefined}>
      <Suelta i={0} className="pq-cabeza">
        {/* Con alguien enfrente, el título es su nombre. */}
        <h1 key={mia?.id ?? 'nadie'} className="tj-titulo" aria-live="polite">
          {mia ? mia.nombre : 'Tarjetas'}
        </h1>
        {mia && <Soltar a={a} />}
      </Suelta>
      <figure className="tj-mesa">
        <div className="tj-lugar tj-casa" aria-hidden inert>
          <TarjetaCliente cara={cara} negocio={n.nombre} avance={vacia} />
        </div>
        {ve && (
          <div className="tj-lugar" key={ve.id} aria-hidden={!mia} data-fuera={mia ? undefined : ''}>
            <TarjetaCliente
              cara={cara}
              negocio={n.nombre}
              cliente={ve.nombre}
              avance={ve.avance}
              alCaer={(cual) => momento('agregar', undefined, { tono: cual < 0 ? 0 : Math.min(12, cual) })}
              alGanar={() => momento('descuento')}
            />
          </div>
        )}
      </figure>
      <div className="pq-lado">
        <Tarjeta i={1} className="pq-panel tj-panel">
          {programa.encendido ? (
            mia ? (
              <EnLaMano a={a} como={programa.como} sinNombre enlaces={enlaces} />
            ) : (
              <Busca a={a} enfoca={conRaton} conAlta />
            )
          ) : espera ? (
            <p className="tj-nota" aria-busy>
              Buscando la tarjeta de tu negocio…
            </p>
          ) : (
            <div className="tj-apagada">
              <p>La tarjeta de cliente frecuente está apagada.</p>
              {dirige ? <Boton onClick={() => navegar('frecuentes')}>Armar la tarjeta</Boton> : <p className="tj-nota">La enciende gerencia.</p>}
            </div>
          )}
        </Tarjeta>
      </div>
    </div>
  )
}
