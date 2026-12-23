import type { CorteEnPantalla } from '@morphiqpos/contracts';

import { aNumero } from '../entradas.ts';

interface PagoDeAlguien {
  readonly ordenId: string;
  readonly montoCentavos: bigint;
  readonly propinaCentavos: bigint;
  /** Quién lo cobró. En lo devuelto también, no quien lo devolvió. */
  readonly cobraId: string | null;
  readonly cobra: string | null;
}

/** Lo que cobró cada quien en una caja, ya sin lo devuelto. Sumado, da la venta y la propina del corte. */
export function cobradoPorPersona(
  cobros: readonly PagoDeAlguien[],
  devoluciones: readonly PagoDeAlguien[],
): CorteEnPantalla['personas'] {
  const todos = [...cobros, ...devoluciones];
  return [...new Set(todos.map(({ cobraId }) => cobraId))]
    .map((empleoId) => {
      const suyo = (pagos: readonly PagoDeAlguien[]) => pagos.filter((pago) => pago.cobraId === empleoId);
      const queda = (cual: 'montoCentavos' | 'propinaCentavos') =>
        aNumero(sumar(suyo(cobros), cual) - sumar(suyo(devoluciones), cual));
      return {
        empleoId,
        nombre: todos.find((pago) => pago.cobraId === empleoId)?.cobra ?? null,
        cuentas: new Set(suyo(cobros).map(({ ordenId }) => ordenId)).size,
        ventaCentavos: queda('montoCentavos'),
        propinaCobradaCentavos: queda('propinaCentavos'),
      };
    })
    .sort((a, b) => b.ventaCentavos - a.ventaCentavos);
}

const sumar = (pagos: readonly PagoDeAlguien[], cual: 'montoCentavos' | 'propinaCentavos') =>
  pagos.reduce((suma, pago) => suma + pago[cual], 0n);
