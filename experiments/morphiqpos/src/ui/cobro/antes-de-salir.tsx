import { useEffect, useState } from 'react'

import { mxn } from '~/data/restaurante'
import { preguntarAntes } from '~/site/antes-de-salir'
import { laMesa, LaMesa } from '~/site/nombres'

import { Boton } from '../controles'
import { Hoja } from '../hoja'

/** Antes de irse de Cobrar con una tarjeta en la terminal: qué va a pasar con ese cobro. `null`: no hay nada que preguntar. `dice`: con el motor, site/dice-tarjeta.ts. */
export function AntesDeSalir({ cobro }: { cobro: { mesa: number; monto: number; enCamino: boolean; dice?: { titulo: string; texto: string } } | null }) {
  const [seguir, setSeguir] = useState<(() => void) | null>(null)
  const hay = cobro !== null
  useEffect(() => {
    if (!hay) return setSeguir(null)
    return preguntarAntes((s) => setSeguir(() => s))
  }, [hay])
  // Lo último que se dijo se queda escrito mientras la hoja se va.
  const [visto, setVisto] = useState(cobro)
  if (cobro && (cobro.mesa !== visto?.mesa || cobro.monto !== visto.monto || cobro.enCamino !== visto.enCamino || cobro.dice?.texto !== visto.dice?.texto)) setVisto(cobro)
  const quedarse = () => setSeguir(null)
  if (!visto) return null
  const { mesa, monto, enCamino, dice } = visto
  return (
    <Hoja
      abierta={hay && seguir !== null}
      alCerrar={quedarse}
      titulo={dice?.titulo ?? (enCamino ? 'El banco todavía no contesta' : 'No se sabe si pasó el cobro')}
      nota={`${mxn(monto)} con tarjeta en ${laMesa(mesa)}`}
      pie={
        <>
          <Boton
            tono="secundario"
            onClick={() => {
              quedarse()
              seguir?.()
            }}
          >
            Salir
          </Boton>
          <Boton onClick={quedarse}>Quedarme</Boton>
        </>
      }
    >
      <p className="text-[0.9375rem] text-pretty">
        {dice ? dice.texto : enCamino
          ? 'Si sales, el cobro sigue. Cuando el banco conteste se anota solo y aquí te avisamos.'
          : `Si sales, queda guardado. ${LaMesa(mesa)} sigue por cobrar, y al volver se reintenta ese mismo cobro: no se cobra dos veces.`}
      </p>
    </Hoja>
  )
}
