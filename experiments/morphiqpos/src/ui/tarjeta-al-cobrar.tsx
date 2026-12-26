import { LoyaltyCardIcon } from '@hugeicons/core-free-icons'
import { lazy, Suspense, useState } from 'react'

import { momento } from '~/momentos'
import { conHoja } from '~/site/hoja-de-ruta'

import { Boton } from './controles'
import { Hoja } from './hoja'

// Después de cobrar, si el negocio lo quiere: sumarle esa cuenta a la tarjeta del cliente. Lo de adentro se baja al tocarlo.
const AlCobrar = lazy(() => conHoja('frecuentes', import('~/fidelidad/personal/al-cobrar')))

export function TarjetaAlCobrar({ folio }: { folio: string }) {
  const [abierta, setAbierta] = useState(false)
  const [armada, setArmada] = useState(false)
  return (
    <>
      <Boton tono="secundario" antes={LoyaltyCardIcon} onClick={() => (momento('abrir'), setArmada(true), setAbierta(true))}>
        Su tarjeta
      </Boton>
      <Hoja abierta={abierta} alCerrar={() => setAbierta(false)} titulo="Cliente frecuente" lado="derecha">
        <Suspense fallback={<div className="min-h-[24rem]" aria-busy="true" />}>{armada && <AlCobrar folio={folio} />}</Suspense>
      </Hoja>
    </>
  )
}
