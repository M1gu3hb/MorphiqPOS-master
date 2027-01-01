import { GiftIcon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { enDinero } from '~/data/restaurante'
import { momento } from '~/momentos'
import { useNegocio } from '~/site/negocio-vivo'
import { teclasRadio } from '~/ui/base'
import { Boton } from '~/ui/controles'

import { enFrase, loQueSigue } from '../cara/palabras'
import { TarjetaCliente } from '../cara/tarjeta'
import { tantos, unPremio } from '../textos'
import { useEnServicio } from '../usa'
import { useAtiende } from './atiende'

// ANTES DE COBRAR: la tarjeta de quien se puso en la cuenta, y su premio usado ahí mismo. Se dice cuál platillo se lleva y ése ya no se
// cobra; en Corte y en Ventas queda como lo que es, algo que se regaló. Sumar no hace falta: suma sola al cobrarse. Sólo con el motor.

/** Un renglón que ya se mandó y se está cobrando. */
export type Platillo = Readonly<{ id: string; nombre: string; piezas: number; /** De una pieza. */ precio: number }>
type Props = { mesa: number; cliente: string; platillos: readonly Platillo[]; alUsarlo: () => void }

export default function EnLaCuenta({ mesa, cliente, platillos, alUsarlo }: Props) {
  const { programa, cara, puerta } = useEnServicio()
  const { como } = programa
  const n = useNegocio()
  const [elegido, setElegido] = useState<string | null>(null)
  const cual = platillos.find((x) => x.id === elegido)
  const a = useAtiende({ puerta, programa, ...(cual && { enCuenta: { mesa, linea: cual.id, platillo: cual.nombre } }) })
  const { mia, porCanjear } = a
  const [espera, setEspera] = useState(true)
  // Es la misma persona de la cuenta: si todavía no tenía, aquí se le hace.
  useEffect(() => void a.abre({ id: cliente, sinTarjeta: true }).finally(() => setEspera(false)), [])
  if (!mia)
    return espera ? (
      <div className="min-h-[24rem]" aria-busy="true" />
    ) : (
      <p role="alert" className="tj-error">
        {a.error ?? 'No se pudo abrir su tarjeta.'}
      </p>
    )
  const pide = (x: (typeof a.canjeables)[number]) => {
    // Si en la cuenta hay uno que se llama igual, es ése. Si no, se escoge.
    setElegido(platillos.find((p) => enFrase(p.nombre) === enFrase(x.premio.nombre))?.id ?? null)
    a.pideCanje(x)
  }
  const usa = async () => {
    if (cual && (await a.canjear())) alUsarlo()
  }
  return (
    <div className="tj-cobro">
      <div className="tj-cobro-tarjeta">
        <TarjetaCliente cara={cara} negocio={n.nombre} cliente={mia.nombre} avance={mia.avance} />
      </div>
      <div className="tj-mano">
        <div className="tj-quien">
          <span>
            <b>{mia.nombre}</b>
            <small>{loQueSigue(mia.avance) || tantos(mia.avance.saldo, como)}</small>
          </span>
        </div>
        {a.error && (
          <p role="alert" className="tj-error">
            {a.error}
          </p>
        )}
        {porCanjear ? (
          <div className="tj-paso tj-escoge">
            <p>¿Cuál se lleva con {unPremio(porCanjear.premio)}?</p>
            {platillos.length ? (
              <div className="tj-cuentas" role="radiogroup" aria-label="El platillo que ya no se cobra">
                {platillos.map((x, i) => {
                  const si = x.id === elegido
                  return (
                    <button key={x.id} type="button" role="radio" aria-checked={si} tabIndex={si || (!cual && i === 0) ? 0 : -1} onKeyDown={teclasRadio} onClick={() => (momento('opcion'), setElegido(x.id))}>
                      <b>{x.nombre}</b>
                      <span>{x.piezas > 1 && `uno de ${x.piezas}`}</span>
                      <strong>{enDinero(x.precio)}</strong>
                    </button>
                  )
                })}
              </div>
            ) : (
              <p className="tj-nota">Primero mándalo a cocina: el premio se usa con algo que ya se pidió.</p>
            )}
            <Boton className="tj-grande" disabled={!cual} cargando={a.ocupado} onClick={() => void usa()}>
              Usar su premio
            </Boton>
            <Boton tono="fantasma" onClick={() => a.pideCanje(null)}>
              Todavía no
            </Boton>
          </div>
        ) : (
          <div className="tj-paso">
            {a.canjeables.length > 0 && (
              <ul className="tj-premios" aria-label="Lo que puede usar en esta cuenta">
                {a.canjeables.map((x) => (
                  <li key={x.id}>
                    <Boton tono="secundario" antes={GiftIcon} onClick={() => pide(x)}>
                      <span>{x.premio.nombre}</span>
                      {como === 'puntos' && <small>{x.premio.en}</small>}
                    </Boton>
                  </li>
                ))}
              </ul>
            )}
            <p className="tj-nota">Esta cuenta suma sola al cobrarse.</p>
          </div>
        )}
      </div>
    </div>
  )
}
