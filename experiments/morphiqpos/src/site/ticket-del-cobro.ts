import type { CuentaEnPantalla } from '@morphiqpos/contracts'

import { METODOS, type Metodo } from '~/data/caja'
import { nombreDe } from '~/data/menu'
import { nombreDescuento } from '~/ui/cuenta/descuento'
import type { DatosTicket } from '~/ui/papeles'

import type { Descuento } from './datos/estado'
import { enPesos } from './datos/traducir'
import { descuentoDe, extrasCobrados, lineaDe, sigueEnLaCuenta } from './datos/traducir-orden'

/**
 * EL TICKET, COMO LO COBRÓ EL SERVIDOR. Con el motor, lo que se imprime no se calcula en la pantalla: cada renglón, el descuento, el IVA, la
 * propina y el cambio son los que quedaron escritos en la cuenta. `comun`: lo que no es dinero (la mesa, quién atendió, la hora).
 */
export function ticketDelCobro(c: CuentaEnPantalla, comun: Pick<DatosTicket, 'mesa' | 'lugar' | 'mesero' | 'fecha' | 'cliente'>, enPartes?: string): DatosTicket {
  const enBolsa = c.paraLlevar !== null
  const pagos = c.pagos.filter((p) => !p.devuelto && p.metodo !== 'anticipo')
  const ultimo = pagos.at(-1)
  const propina = pagos.reduce((t, p) => t + p.propinaCentavos, 0)
  const d: Descuento | undefined = descuentoDe(c)
  const cambio = ultimo?.cambioCentavos ?? 0
  return {
    ...comun,
    folio: c.folio,
    lineas: c.renglones.filter((r) => sigueEnLaCuenta(r)).map((r) => {
      const nombre = nombreDe(lineaDe(r, { enBolsa }))
      return { cant: r.cantidad, nombre: r.cortesia ? `${nombre} (cortesía)` : nombre, total: r.cortesia ? 0 : enPesos(r.valorCentavos), extras: extrasCobrados(r.opciones) }
    }),
    descuento: d && c.descuento!.montoCentavos > 0 ? { nombre: `${nombreDescuento(d)} · ${d.motivo}`, monto: enPesos(c.descuento!.montoCentavos) } : undefined,
    ...(c.iva.puntosBase && { subtotal: enPesos(c.totalCentavos - c.impuestosCentavos), iva: enPesos(c.impuestosCentavos), ivaPuntos: c.iva.puntosBase }),
    propina: enPesos(propina),
    propinaPct: c.totalCentavos > 0 ? Math.round((propina / c.totalCentavos) * 1000) / 1000 : 0,
    total: enPesos(c.totalCentavos + propina),
    anticipo: c.anticipo?.usadoCentavos ? enPesos(c.anticipo.usadoCentavos) : undefined,
    pago: { metodo: ultimo ? METODOS[ultimo.metodo as Metodo].nombre : c.anticipo?.usadoCentavos ? 'Anticipo' : METODOS.efectivo.nombre, partes: enPartes },
    cambio: cambio > 0 ? enPesos(cambio) : undefined,
  }
}
