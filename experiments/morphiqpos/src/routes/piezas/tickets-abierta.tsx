import { useState } from 'react'

import type { Venta } from '~/data/tickets'
import { useTicketsVivos } from '~/site/datos/tickets-vivos'
import { HojaPagos } from '~/ui/cobro/pagos'
import { Continuo } from '~/ui/continuo'
import { Boton } from '~/ui/controles'

import { lugarDeVenta } from './tickets-estado'

/** Lo que ya pagó una cuenta que se sigue cobrando: lo que se cobró por error se regresa sin salir de Ventas, y se vuelve a deber. Sólo con el motor. */
export function LoQueYaPago({ v }: { v: Venta }) {
  const cuenta = useTicketsVivos().enteras.get(v.id)?.cuenta
  const [abierta, setAbierta] = useState(false)
  // El anticipo lo resuelve gerencia. De la lista ya se sabe si pagó algo; cuánto y cómo, al llegar el ticket.
  const pago = cuenta ? cuenta.pagos.some((p) => !p.devuelto && p.metodo !== 'anticipo') : v.formas?.some((f) => f !== 'Anticipo')
  return (
    <>
      <Continuo>
        {pago && (
          <Boton key="pagos" tono="secundario" disabled={!cuenta} aria-haspopup="dialog" onClick={() => setAbierta(true)}>
            Lo que ya pagó
          </Boton>
        )}
      </Continuo>
      {cuenta && <HojaPagos abierta={abierta} alCerrar={() => setAbierta(false)} donde={lugarDeVenta(v)} viva={{ de: cuenta }} />}
    </>
  )
}
