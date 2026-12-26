import { mxn } from '~/data/restaurante'
import { laMesa } from '~/site/nombres'

import { Boton } from '../controles'
import { Hoja } from '../hoja'

/**
 * Quieren cobrar de otra forma y todavía no se sabe si pasó la tarjeta. Sólo lo suelta una persona que ya lo vio en la terminal;
 * mientras, es el mismo cobro. `puede`: quien está aquí cobra. Si ya sólo cobra la caja, se lo deja a ella. `texto`: qué hacer, si no es
 * lo de siempre (con el motor, site/dice-tarjeta.ts).
 */
export function NoSeSabe({ abierta, mesa, monto, puede, texto, alCerrar, alNoPaso, alDejar }: { abierta: boolean; mesa: number; monto: number; puede: boolean; texto?: string; alCerrar: () => void; alNoPaso: () => void; alDejar: () => void }) {
  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo={puede ? 'No se sabe si pasó el cobro' : 'Sólo la caja cobra'}
      nota={`${mxn(monto)} con tarjeta en ${laMesa(mesa)}`}
      pie={
        puede ? (
          <>
            <Boton tono="secundario" onClick={alNoPaso}>
              No pasó
            </Boton>
            <Boton onClick={alCerrar}>Dejarlo pendiente</Boton>
          </>
        ) : (
          <Boton onClick={alDejar}>Dejárselo a la caja</Boton>
        )
      }
    >
      <p className="text-[0.9375rem] text-pretty">
        {puede
          ? texto ?? 'Búscalo en la terminal. Si pasó, reintenta el cobro: es el mismo, no se cobra dos veces, y así se anota. Si no pasó, se suelta y se cobra otra vez; queda escrito en el corte que lo dijiste tú.'
          : `El cobro queda pendiente en ${laMesa(mesa)}. La caja lo ve ahí y lo termina.`}
      </p>
    </Hoja>
  )
}
