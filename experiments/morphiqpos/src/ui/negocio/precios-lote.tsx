import type { CambioDePrecios } from '~/data/carta-editar'

import { Boton, Segmentado } from '../controles'
import { Contador } from '../entradas'

const EN = [
  { value: 'sube', label: 'Subir' },
  { value: 'baja', label: 'Bajar' },
] as const
const DE = [
  { value: 'porcentaje', label: '%' },
  { value: 'pesos', label: '$' },
] as const
const CIERRA = [
  { value: '1', label: '$1' },
  { value: '5', label: '$5' },
  { value: '10', label: '$10' },
] as const

/** Subir o bajar varios precios. Lo que se elige se ve de inmediato en la lista; nada cambia hasta tocar el botón. */
export function PreciosEnLote({ c, alCambiar, cuantos, alPoner, alSalir }: { c: CambioDePrecios; alCambiar: (c: CambioDePrecios) => void; cuantos: number; alPoner: () => void; alSalir: () => void }) {
  const baja = c.cuanto < 0
  return (
    <div className="a-lote a-toca a-asoma">
      <Segmentado etiqueta="Subir o bajar" talla="sm" opciones={EN} valor={baja ? 'baja' : 'sube'} alCambiar={(v) => alCambiar({ ...c, cuanto: Math.abs(c.cuanto) * (v === 'baja' ? -1 : 1) })} />
      <Contador etiqueta="Cuánto" min={1} max={90} valor={Math.abs(c.cuanto)} alCambiar={(n) => alCambiar({ ...c, cuanto: baja ? -n : n })} />
      <Segmentado etiqueta="En porcentaje o en pesos" talla="sm" opciones={DE} valor={c.en} alCambiar={(en) => alCambiar({ ...c, en })} />
      <span className="flex items-center gap-2">
        <span className="a-etiqueta">Cerrar en</span>
        <Segmentado etiqueta="En qué termina el precio" talla="sm" opciones={CIERRA} valor={String(c.cierra) as '1' | '5' | '10'} alCambiar={(v) => alCambiar({ ...c, cierra: Number(v) as CambioDePrecios['cierra'] })} />
      </span>
      <span className="ml-auto flex flex-wrap items-center justify-end gap-1 max-sm:w-full max-[23rem]:flex-col-reverse max-[23rem]:items-stretch">
        <Boton tono="fantasma" onClick={alSalir}>
          Dejarlos así
        </Boton>
        <Boton disabled={cuantos === 0} onClick={alPoner} data-sonido="ninguno">
          {cuantos === 0 ? 'Ningún precio cambia' : cuantos === 1 ? 'Cambiar 1 precio' : `Cambiar ${cuantos} precios`}
        </Boton>
      </span>
    </div>
  )
}
