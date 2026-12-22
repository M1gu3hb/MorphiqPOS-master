// POS líquido · el resumen del turno: cuántas ventas, cuánto se vendió, el ticket promedio y el
// último cobro. Vive al pie del catálogo en escritorio. Cuando regresas de un cobro, las cifras
// ruedan a su nuevo valor (una vez, ya con la caja a la vista): la venta que cerraste se suma.

import { useEffect, useState, type ReactNode } from 'react'

import { cx } from '@/site/ui'
import { hora, mxn } from '../mx'
import { METODOS, type Metodo } from './state'
import { Cuenta, Pesos, Raya } from './ui'

export type Cifras = { ventas: number; vendido: number }
export type Turno = Cifras & {
  /** Las cifras antes del último cobro: el resumen rueda desde ellas la próxima vez que se ve. */
  previo: Cifras | null
  ultimo: { hora: string; total: number; metodo: Metodo }
}

/** El turno ya trae ventas cuando abres la página (datos de la demo). */
export function turnoInicial(): Turno {
  return {
    ventas: 37,
    vendido: 6418.5,
    previo: null,
    ultimo: { hora: hora(new Date(Date.now() - 7 * 60_000)), total: 214, metodo: 'tarjeta' },
  }
}

/** Suma un cobro al turno: a lo vendido, el total de la venta; el último cobro, con la propina. */
export function sumar(turno: Turno, total: number, metodo: Metodo, fecha: Date, cobrado = total): Turno {
  return {
    previo: { ventas: turno.ventas, vendido: turno.vendido },
    ventas: turno.ventas + 1,
    vendido: Math.round((turno.vendido + total) * 100) / 100,
    ultimo: { hora: hora(fecha), total: cobrado, metodo },
  }
}

function nombreTurno(d = new Date()) {
  const h = d.getHours()
  return h >= 6 && h < 14 ? 'Turno matutino' : h >= 14 && h < 22 ? 'Turno vespertino' : 'Turno nocturno'
}

/** Un respiro después de que la caja vuelve a la vista: entonces ruedan las cifras (y se ve que la venta se sumó). */
const RUEDA_TRAS_MS = 450

export function ResumenTurno({ turno, onVisto, className }: { turno: Turno; onVisto: () => void; className?: string }) {
  const [cifras, setCifras] = useState<Cifras>(() => turno.previo ?? turno)
  useEffect(() => {
    if (!turno.previo) return setCifras(turno)
    const id = window.setTimeout(() => {
      setCifras(turno)
      onVisto()
    }, RUEDA_TRAS_MS)
    return () => window.clearTimeout(id)
    // (onVisto cambia en cada render de la página: lo que manda es el turno.)
  }, [turno])
  const promedio = cifras.ventas ? Math.round((cifras.vendido / cifras.ventas) * 100) / 100 : 0
  const { ultimo } = turno

  return (
    <section aria-label="Resumen del turno" className={cx('relative bg-surface', className)}>
      <Raya lado="arriba" />
      <dl className="grid grid-cols-3 gap-4 px-4 py-3 @lg:px-5 @xl:grid-cols-4">
        <Dato etiqueta={nombreTurno()}>
          <Cuenta value={cifras.ventas} sufijo=" ventas" />
        </Dato>
        <Dato etiqueta="Vendido">
          <Pesos value={cifras.vendido} />
        </Dato>
        <Dato etiqueta="Ticket promedio">
          <Pesos value={promedio} />
        </Dato>
        <Dato etiqueta="Último cobro" className="hidden @xl:block">
          <span className="truncate tabular-nums" title={`${ultimo.hora} · ${mxn(ultimo.total)} · ${METODOS[ultimo.metodo]}`}>
            {ultimo.hora} · {mxn(ultimo.total)}
          </span>
        </Dato>
      </dl>
    </section>
  )
}

function Dato({ etiqueta, children, className }: { etiqueta: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx('min-w-0', className)}>
      <dt className="truncate text-caption text-muted-foreground">{etiqueta}</dt>
      <dd className="flex min-w-0 text-body-sm font-semibold text-foreground tabular-nums">{children}</dd>
    </div>
  )
}
