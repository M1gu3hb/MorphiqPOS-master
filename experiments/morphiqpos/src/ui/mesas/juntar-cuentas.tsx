import { Link01Icon } from '@hugeicons/core-free-icons'
import { useRef } from 'react'

import { conIva } from '~/data/iva'
import { mxn } from '~/data/restaurante'
import { laMesa, LaMesa } from '~/site/nombres'
import { brutoDe, centavos, cuentaDe, ivaDe, useSesion } from '~/site/sesion'

import { Boton } from '../controles'
import { Hoja } from '../hoja'

/** Al unir dos mesas que ya consumieron: qué cuenta se suma a cuál y en cuánto queda. No se deshace, por eso se pregunta. */
export function JuntarCuentas({ par, alCerrar, alJuntar }: { par: { queda: number; suma: number } | null; alCerrar: () => void; alJuntar: () => void }) {
  const s = useSesion()
  // Mientras se cierra, sigue diciendo lo que decía.
  const ultimo = useRef(par)
  if (par) ultimo.current = par
  const p = ultimo.current
  if (!p) return null
  const [queda, suma] = [cuentaDe(s, p.queda), cuentaDe(s, p.suma)]
  // Lo mismo que hace `unirMesas`: un descuento era para una cuenta, y no vale para las dos juntas.
  const seMezclan = brutoDe(s, p.queda) > 0 && brutoDe(s, p.suma) > 0
  const juntas = seMezclan ? conIva(centavos(brutoDe(s, p.queda) + brutoDe(s, p.suma)), ivaDe(s, p.queda)) : queda + suma
  const conDescuento = seMezclan ? [p.queda, p.suma].filter((n) => s.descuentos[n]) : []
  const anticipo = s.anticipos?.[p.queda] ?? s.anticipos?.[p.suma]
  return (
    <Hoja
      abierta={par !== null}
      alCerrar={alCerrar}
      titulo="¿Juntar las dos cuentas?"
      nota={`Se cobra una sola, en ${laMesa(p.queda)}. Después ya no se separan.`}
      pie={
        <>
          <Boton tono="fantasma" onClick={alCerrar}>
            Dejarlas aparte
          </Boton>
          <Boton icono={Link01Icon} onClick={alJuntar} data-sonido="ninguno">
            Juntar
          </Boton>
        </>
      }
    >
      <dl className="grid gap-2.5 text-[0.9375rem] tabular-nums">
        {[
          [LaMesa(p.queda), queda],
          [LaMesa(p.suma), suma],
        ].map(([quien, cuanto]) => (
          <div key={quien} className="flex items-baseline justify-between gap-4">
            <dt className="text-suave">{quien}</dt>
            <dd>{mxn(cuanto as number)}</dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-4 border-t border-raya pt-3 font-medium">
          <dt>Quedan juntas</dt>
          <dd className="text-[1.25rem] font-light tracking-[-0.02em]">{mxn(juntas)}</dd>
        </div>
      </dl>
      {anticipo && <p className="mt-4 text-[0.875rem] text-suave tabular-nums">Traen un anticipo de {mxn(anticipo.monto / 100)}: se descuenta al cobrar.</p>}
      {conDescuento.length > 0 && (
        <p className="mt-4 text-[0.875rem] text-suave">
          {conDescuento.length > 1 ? 'Los descuentos de las dos se quitan' : `El descuento de ${laMesa(conDescuento[0])} se quita`}: era para una sola cuenta. Si sigue valiendo, vuelve a ponerlo.
        </p>
      )}
    </Hoja>
  )
}
