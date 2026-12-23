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

interface PropinaDeUnPago {
  readonly propinaCentavos: bigint;
  readonly atiendeId: string | null;
  readonly atiende: string | null;
  readonly deCocinaCentavos: bigint;
}
type PropinaDelTurno = CorteEnPantalla['propinas'][number];

/** De quién es la propina de una caja, ya sin la devuelta: las personas, cocina y lo que no tiene dueño. */
export function propinaDeCadaQuien(
  cobros: readonly PropinaDeUnPago[],
  devoluciones: readonly PropinaDeUnPago[],
): CorteEnPantalla['propinas'] {
  const todos = [...cobros, ...devoluciones];
  const queda = (cuanto: (pago: PropinaDeUnPago) => bigint) =>
    aNumero(
      cobros.reduce((suma, p) => suma + cuanto(p), 0n) - devoluciones.reduce((suma, p) => suma + cuanto(p), 0n),
    );
  const deAlguien = (para: 'persona' | 'sin_asignar', empleoId: string | null): PropinaDelTurno => ({
    para,
    empleoId,
    nombre: todos.find((pago) => pago.atiendeId === empleoId)?.atiende ?? null,
    centavos: queda((p) => (p.atiendeId === empleoId ? p.propinaCentavos - p.deCocinaCentavos : 0n)),
  });
  const personas = [...new Set(todos.map(({ atiendeId }) => atiendeId))]
    .filter((empleoId) => empleoId !== null)
    .map((empleoId) => deAlguien('persona', empleoId))
    .sort((a, b) => b.centavos - a.centavos);
  const cocina: PropinaDelTurno = {
    para: 'cocina',
    empleoId: null,
    nombre: null,
    centavos: queda((p) => p.deCocinaCentavos),
  };
  return [...personas, cocina, deAlguien('sin_asignar', null)].filter(({ centavos }) => centavos !== 0);
}
