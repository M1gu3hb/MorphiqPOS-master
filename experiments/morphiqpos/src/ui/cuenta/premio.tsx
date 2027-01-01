import { LoyaltyCardIcon } from '@hugeicons/core-free-icons'
import { lazy, Suspense, useState } from 'react'

import { importeDe, nombreDe, type Linea } from '~/data/menu'
import { momento } from '~/momentos'
import type { Platillo } from '~/fidelidad/personal/en-la-cuenta'
import { conHoja } from '~/site/hoja-de-ruta'

import { Boton } from '../controles'
import { Hoja } from '../hoja'

// EN COBRAR, con un cliente en la cuenta: ver su tarjeta y usar su premio antes de cobrarle. Lo de adentro se baja al tocarlo. Sólo con el
// motor (routes/cobrar.tsx).
const EnLaCuenta = lazy(() => conHoja('frecuentes', import('~/fidelidad/personal/en-la-cuenta')))

/** Lo que ya se pidió y se está cobrando: lo que falta por mandar no puede ser un premio, porque todavía se puede quitar. */
const platillosDe = (lineas: readonly Linea[]): readonly Platillo[] =>
  lineas.filter((l) => l.enviada && !l.cortesia && l.cantidad > 0).map((l) => ({ id: l.id, nombre: nombreDe(l), piezas: l.cantidad, precio: importeDe(l) / l.cantidad }))

type Props = { mesa: number; cliente: string; lineas: readonly Linea[]; disabled?: boolean }
export function SuPremio({ mesa, cliente, lineas, disabled }: Props) {
  const [abierta, setAbierta] = useState(false)
  const [armada, setArmada] = useState(false)
  return (
    <>
      <Boton tono="secundario" talla="chico" antes={LoyaltyCardIcon} aria-haspopup="dialog" disabled={disabled} onClick={() => (momento('abrir'), setArmada(true), setAbierta(true))}>
        <span className="lg:max-[1179px]:sr-only">Su tarjeta</span>
      </Boton>
      <Hoja abierta={abierta} alCerrar={() => setAbierta(false)} titulo="Cliente frecuente" lado="derecha">
        <Suspense fallback={<div className="min-h-[24rem]" aria-busy="true" />}>{armada && <EnLaCuenta key={cliente} mesa={mesa} cliente={cliente} platillos={platillosDe(lineas)} alUsarlo={() => setAbierta(false)} />}</Suspense>
      </Hoja>
    </>
  )
}
