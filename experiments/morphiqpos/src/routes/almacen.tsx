import { useEffect, useState } from 'react'

import { NEGOCIO } from '~/data/restaurante'
import { mirarAlmacen, useAlmacen, yaLlego, type VistaDelAlmacen as Vista } from '~/site/almacen'
import { Compras } from '~/ui/almacen/compras'
import { Contar } from '~/ui/almacen/contar'
import { PorPagar } from '~/ui/almacen/por-pagar'
import { QueHay } from '~/ui/almacen/que-hay'
import { Segmentado } from '~/ui/controles'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

// Almacén: lo que hay, lo que se compra y lo que se debe. El dato se escribe una vez: la compra sube lo que hay y pone al día
// los costos, lo que sale de Tomar orden lo baja, y contar lo corrige.

const VISTAS = [
  { value: 'hay', label: 'Qué hay' },
  { value: 'contar', label: 'Contar' },
  { value: 'comprar', label: 'Comprar' },
  { value: 'pagar', label: 'Por pagar' },
] as const
const QUE: Record<Vista, string> = {
  hay: 'Lo que queda y lo que falta comprar',
  contar: 'Lo que hay de verdad, y lo que se tiró',
  comprar: 'Lo que trajo cada quien y los gastos de siempre',
  pagar: 'Lo que se debe, cuándo vence y quién surte',
}
const CLAVE = 'morphiqpos-almacen-vista'
function recordada(): Vista {
  try {
    const v = sessionStorage.getItem(CLAVE)
    return VISTAS.find((x) => x.value === v)?.value ?? 'hay'
  } catch {
    return 'hay'
  }
}

/** Con el motor, mientras llega. */
const Buscando = ({ porque }: { porque?: string }) => (
  <Tarjeta i={1} className="p-5 sm:p-7">
    <p role="status" className="text-[0.9375rem]">
      <span className="font-medium">{porque ? 'No se puede ver el almacén' : 'Buscando el almacén'}</span>
      <span className="text-suave"> · {porque ?? 'llega en un momento'}</span>
    </p>
  </Tarjeta>
)

export default function Almacen() {
  const [vista, setVista] = useState<Vista>(recordada)
  const [de, setDe] = useState<string | null | undefined>(undefined)
  const a = useAlmacen()
  useEffect(() => mirarAlmacen({ vista }), [vista])
  const cambiar = (v: Vista, con?: string | null) => {
    setDe(con)
    setVista(v)
    try {
      sessionStorage.setItem(CLAVE, v)
    } catch {
      // Sin almacenamiento, la vista vive mientras dure la pantalla.
    }
  }
  return (
    <>
      <Suelta i={0} className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-4 pb-6 sm:pt-8 sm:pb-8">
        <div>
          <p className="a-etiqueta">
            <span className="max-sm:hidden">{NEGOCIO.sucursal} · </span>
            <span key={vista} className="a-cambia">{QUE[vista]}</span>
          </p>
          <h1 className="mt-1.5 text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em]">Almacén</h1>
        </div>
        <Segmentado etiqueta="Qué se hace en el almacén" opciones={VISTAS} valor={vista} alCambiar={(v) => cambiar(v)} talla="md" className="g-vistas max-sm:w-full max-sm:[&_[role=radio]]:flex-1 max-sm:[&_[role=radio]]:px-1" />
      </Suelta>
      <div key={vista} className="g-contenido">
        {!yaLlego(a, vista) ? <Buscando porque={a.servidor?.porque} /> : vista === 'hay' ? <QueHay alComprar={(p) => cambiar('comprar', p)} /> : vista === 'contar' ? <Contar /> : vista === 'comprar' ? <Compras de={de} /> : <PorPagar />}
      </div>
    </>
  )
}
