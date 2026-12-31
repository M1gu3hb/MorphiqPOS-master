import type { ReactNode } from 'react'

import { visitasDe, type Cliente } from '~/data/clientes'

/** Ese teléfono ya es de alguien: se dice de quién, y quien lo escribió decide. Nada se une ni se repite solo. */
export function YaEsCliente({ c, children }: { c: Cliente; children: ReactNode }) {
  return (
    <div role="group" aria-label={`Ese teléfono ya es de ${c.nombre}`} className="a-asoma rounded-control bg-hundido px-4 py-3">
      <p role="alert" className="text-[0.9375rem] text-pretty">
        Ese teléfono ya es de <span className="font-medium">{c.nombre}</span>
        <span className="text-suave tabular-nums"> · {visitasDe(c)}</span>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-1">{children}</div>
    </div>
  )
}
