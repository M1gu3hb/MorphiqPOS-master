import { Add01Icon } from '@hugeicons/core-free-icons'
import { memo } from 'react'

import { platillo } from '~/data/menu'
import { deMuestra } from '~/data/menus'
import { mxn0 } from '~/data/restaurante'
import { mesaDeMuestra } from '~/data/salon'
import { ajustarColores, mallaCss } from '~/fondo/malla'
import { useEfectivo, type DelNegocio } from '~/site/prefs'
import { RUTAS } from '~/site/routes'
import { PALETAS, type PaletaId, type Tema } from '~/tokens'
import { Ico, vars } from '~/ui/base'
import { Cifra } from '~/ui/cifra'
import { Boton } from '~/ui/controles'
import { Estado } from '~/ui/estado'
import { MesaObjeto } from '~/ui/mesa'

// LO QUE SE VE EN LOS APARATOS DE «APARIENCIA» (P14). Está hecho con las piezas de verdad del punto de venta (la mesa, la ficha de
// la carta, la cifra, el botón), así que cambia igual que las pantallas: no es un dibujo aparte.

export type Vista = 'mesas' | 'orden' | 'cobrar'
/** El color de cada pantalla, cuando cada una lleva el suyo. */
export const colorDe = (v: Vista) => RUTAS[v].paleta

const PIDIERON = (
  [
    ['guacamole', 1],
    ['taco-ribeye', 2],
    ['jamaica', 2],
  ] as const
).map(([id, n]) => [deMuestra(id), n] as const)
const EN_CARTA = ['aguachile', 'taco-ribeye', 'tuetano', 'esquites', 'flan', 'jamaica'].map(deMuestra)
const TOTAL = PIDIERON.reduce((a, [id, n]) => a + platillo(id).precio * n, 0)
const SALON = (['comiendo', 'libre', 'cuenta', 'esperando', 'sentada', 'comiendo'] as const).map((e, i) => ({ ...mesaDeMuestra(e, i + 1), forma: i % 3 === 1 ? ('cuadrada' as const) : ('redonda' as const) }))

const fondoDe = (paleta: PaletaId, tema: Tema, p: Pick<Required<DelNegocio>, 'fondoIntensidad' | 'fondoEstilo'>, saturacion = 1) => mallaCss(ajustarColores(PALETAS[paleta][tema], { intensidad: p.fondoIntensidad, saturacion }), p.fondoEstilo)

function Cuenta({ total = TOTAL }: { total?: number }) {
  return (
    <section className="a-cristal ap-cuenta" data-destacada>
      <span className="a-etiqueta">Mesa 1</span>
      <Cifra valor={total} decimales={2} prefijo="$" className="ap-total" />
      <ul>
        {PIDIERON.map(([id, n]) => (
          <li key={id}>
            <span>{n}</span>
            <span>{platillo(id).nombre}</span>
            <span>{mxn0(platillo(id).precio * n)}</span>
          </li>
        ))}
      </ul>
      <Boton className="w-full">Cobrar</Boton>
    </section>
  )
}

function Ficha({ id, tiene }: { id: string; tiene?: boolean }) {
  const p = platillo(id)
  return (
    <article className="a-cristal a-platillo flex flex-col p-4" data-talla="ficha" data-categoria={p.categoria} data-tiene={tiene ? '' : undefined}>
      <h3 className="text-[0.9375rem] leading-snug font-medium text-pretty">{p.nombre}</h3>
      <div className="mt-auto flex items-end justify-between gap-2 pt-3">
        <p data-precio className="text-[1.25rem] leading-none font-light tracking-[-0.02em] tabular-nums">
          {mxn0(p.precio)}
        </p>
        <span data-mas className="a-redondo" data-tono="tinta">
          <Ico icon={Add01Icon} size={18} />
        </span>
      </div>
    </article>
  )
}

/** Una pantalla del punto de venta. `vez`: al cambiar, vuelve a entrar, para que se vea cómo se mueve. */
export const PantallaDeMuestra = memo(function PantallaDeMuestra({ vista, chica, vez = 0 }: { vista: Vista; chica?: boolean; vez?: number }) {
  const p = useEfectivo()
  const paleta = p.paleta ?? colorDe(vista)
  return (
    <div className="ap-muestra" inert aria-hidden data-theme={p.tema} data-paleta={paleta} data-chica={chica ? '' : undefined} style={{ background: fondoDe(paleta, p.tema, p, p.fondoSaturacion) }}>
      <div key={vez} className="ap-adentro" data-vista={vista}>
        {!chica && (
          <section className="a-cristal ap-salon">
            <span className="a-etiqueta">Salón</span>
            <div style={vars({ '--a-mesa-u': '9.4px' })}>
              {SALON.map((m) => (
                <MesaObjeto key={m.n} mesa={m} />
              ))}
            </div>
            <Estado tono="alerta">Mesa 3 pidió la cuenta</Estado>
          </section>
        )}
        {!chica && (
          <section className="ap-carta">
            {EN_CARTA.map((id) => (
              <Ficha key={id} id={id} tiene={PIDIERON.some(([x]) => x === id)} />
            ))}
          </section>
        )}
        {chica && (
          <section className="ap-carta">
            {EN_CARTA.slice(0, 2).map((id) => (
              <Ficha key={id} id={id} tiene={id === 'taco-ribeye'} />
            ))}
          </section>
        )}
        <Cuenta />
      </div>
    </div>
  )
})

/** Un estilo ya hecho, en chiquito: su fondo, su tarjeta y su número, con sus propios colores. */
export function MiniEstilo({ p }: { p: Required<DelNegocio> }) {
  const paleta = p.paleta ?? 'electrico'
  return (
    <span className="ap-mini" aria-hidden data-theme={p.tema} data-paleta={paleta} style={{ background: fondoDe(paleta, p.tema, p), ...vars({ '--a-transparencia': p.transparencia }) }}>
      <span className="a-cristal" data-talla="ficha">
        <Cifra valor={684} prefijo="$" estilo={p.cifras} ya />
        <i />
      </span>
    </span>
  )
}

export const fondoDeMuestra = fondoDe
