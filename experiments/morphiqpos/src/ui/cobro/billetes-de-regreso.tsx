import type { PagoEnPantalla } from '@morphiqpos/contracts'
import { useState } from 'react'

import { repartir, valeEn } from '~/data/billetes'
import { deRegreso, efectivoDe } from '~/site/datos/billetes-vivos'
import { useVentaGuardada } from '~/site/venta-guardada'

import { DosMontones, useBilletes, type Dicho } from './billetes'

// CON QUÉ BILLETES SE REGRESA UN PAGO, si se anotan al cobrar. Es la gaveta de Cobrar vista al revés: ahora la caja entrega y el cliente
// da el cambio. Si se cobró en esta página, ya vienen los mismos con que pagó; si no, se proponen los que juntan esa cantidad y sólo se
// anotan si alguien los toca.

const DICHO: Dicho = { entrega: 'Das', vuelve: 'Te regresan', conCuales: 'Con qué billetes lo regresas', cambio: 'Qué te regresan de cambio', mal: 'Te regresan' }
const enteros = (pesos: number) => Math.round(pesos * 100) / 100

/** `null`: no se anotan, o no salió nada en efectivo. */
export function useRegreso(pagos: readonly PagoEnPantalla[]) {
  const seAnotan = useVentaGuardada().anotarBilletes
  const monto = efectivoDe(pagos) / 100
  const [antes] = useState(() => deRegreso(pagos))
  const [das, setDas] = useState(antes ? valeEn(antes.sale) : monto)
  const cambio = Math.max(0, enteros(das - monto))
  const b = useBilletes({ recibido: das, cambio, alRecibir: setDas, propone: repartir, escoge: true, empieza: antes && { entra: antes.sale, sale: antes.entra } })
  const van = b.anota()
  return seAnotan && monto > 0 ? { b, das, cambio, falta: Math.max(0, enteros(monto - das)), /** Como lo ve el cajón. */ billetes: van && { entra: van.sale, sale: van.entra } } : null
}

export function ConQueRegresas({ r }: { r: NonNullable<ReturnType<typeof useRegreso>> }) {
  const [abierta, setAbierta] = useState(false)
  return <DosMontones b={r.b} recibido={r.das} cambio={r.cambio} falta={r.falta} dicho={DICHO} abierta={abierta} alAbrir={setAbierta} />
}
