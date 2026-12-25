import { useState } from 'react'

import type { Cobro, ProveedorDeEjemplo } from '../datos/cobrador'
import { pesos } from '../textos'

/** La página del proveedor de pagos, de ejemplo. En la de verdad la tarjeta se escribe aquí, en SU página; en ésta no se pide ninguna. */
export function Pago({ proveedor, suyo, alRegresar }: { proveedor: ProveedorDeEjemplo; suyo: string; alRegresar: (url: string) => void }) {
  const [c, pon] = useState<Cobro | null>(() => proveedor.cobro(suyo))
  const [ocupado, ocupa] = useState(false)
  if (!c) return <main className="r-pago">Este cobro no existe.</main>
  const decide = async (paga: boolean) => {
    ocupa(true)
    const queda = await proveedor.decide(suyo, paga)
    pon(queda)
    alRegresar(c.regresaA)
  }
  const abierto = c.estado === 'abierto'
  return (
    <main className="r-pago">
      <p>Proveedor de pagos de ejemplo</p>
      <h1>{pesos(c.monto)}</h1>
      <p>
        {c.concepto}
        <br />
        {c.tipo === 'garantia' ? 'Tarjeta en garantía: hoy no se cobra.' : c.con === 'transferencia' ? 'Por transferencia' : 'Con tarjeta'}
      </p>
      {abierto ? (
        <>
          <button type="button" disabled={ocupado} onClick={() => void decide(true)}>
            {c.tipo === 'garantia' ? 'Dejar la tarjeta de ejemplo' : `Pagar ${pesos(c.monto)} de ejemplo`}
          </button>
          <button type="button" disabled={ocupado} onClick={() => void decide(false)}>
            Que no pase
          </button>
        </>
      ) : (
        <button type="button" onClick={() => alRegresar(c.regresaA)}>
          Regresar a tu reserva
        </button>
      )}
    </main>
  )
}
