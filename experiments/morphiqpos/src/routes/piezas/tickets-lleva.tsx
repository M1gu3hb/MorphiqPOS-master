import type { RenglonDeVenta } from '~/data/tickets'
import { extrasEnPapel } from '~/ui/papeles'

/** Debajo del platillo: lo que le cambió el precio, como va en el papel, y lo que sólo leyó cocina, que en el papel no sale. */
export function LoQueLleva({ r }: { r: Pick<RenglonDeVenta, 'cant' | 'total' | 'extras' | 'cocina'> }) {
  return (
    <>
      {extrasEnPapel(r).map((uno, i) => (
        <small key={i} data-lleva="">
          {uno}
        </small>
      ))}
      {r.cocina && <small data-lleva="cocina">Cocina: {r.cocina}</small>}
    </>
  )
}
