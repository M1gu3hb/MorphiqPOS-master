import type { RenglonEnPantalla } from '@morphiqpos/contracts'
import { useState } from 'react'

import type { SeVenden } from '~/site/datos/ventas-del-motor'

import { cx } from './base'
import { AUnToque } from './motivos'

// ¿SE PUEDE VOLVER A VENDER? De cada platillo que salió del almacén y deja de venderse: al devolverlo en Ventas y al cancelar lo ya pagado.
// Con «Sí» vuelve; con «No» se perdió. Ninguna sale puesta: contesta quien lo tiene en la mano.

const SI_O_NO = ['Sí', 'No'] as const
/** `si` nulo: falta contestar. */
export type Pregunta = Readonly<{ id: string; piezas: number; nombre: string; si: boolean | null }>

export function OtraVez({ preguntas, alContestar, className }: { preguntas: readonly Pregunta[]; alContestar: (id: string, si: boolean) => void; className?: string }) {
  if (!preguntas.length) return null
  return (
    <fieldset className={cx('ve-otra-vez', className)}>
      <legend>¿Se puede volver a vender?</legend>
      {preguntas.map(({ id, piezas, nombre, si }) => (
        <div key={id}>
          <span>
            {piezas} {nombre}
          </span>
          <AUnToque etiqueta={`${nombre}: ¿se puede volver a vender?`} opciones={SI_O_NO} valor={si === null ? null : si ? 'Sí' : 'No'} alElegir={(x) => alContestar(id, x === 'Sí')} />
        </div>
      ))}
    </fieldset>
  )
}

/** Las de una cuenta pagada que se cancela entera. `falta`: alguna sin contestar. */
export function useOtraVez(renglones: readonly RenglonEnPantalla[]) {
  const [dichas, setDichas] = useState<Readonly<Record<string, boolean>>>({})
  const preguntas = renglones.filter((r) => r.delAlmacen > 0).map((r): Pregunta => ({ id: r.id, piezas: r.delAlmacen, nombre: r.nombre, si: dichas[r.id] ?? null }))
  return {
    preguntas,
    alContestar: (id: string, si: boolean) => setDichas((antes) => ({ ...antes, [id]: si })),
    falta: preguntas.some((p) => p.si === null),
    seVenden: preguntas.map((p) => ({ renglonId: p.id, si: p.si === true })) satisfies SeVenden,
  }
}
