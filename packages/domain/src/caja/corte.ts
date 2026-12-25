import type { FormaCobrada } from '@morphiqpos/contracts';
import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { CERO, centavos, negar, restar, sumar, type Centavos } from '../dinero/index.ts';
import { TIPOS_DE_MOVIMIENTO, type MovimientoDeCaja, type TipoDeMovimiento } from './movimientos.ts';

/**
 * El corte: lo que se vendió, con qué se pagó y cuánto efectivo debería haber en el cajón. Todo sale de
 * los PAGOS y de los movimientos del cajón; no hay una segunda cuenta que pueda decir otra cosa.
 */

/** Un renglón de pago de una cuenta. En lo devuelto es igual, y también en positivo. */
export interface PagoEnCaja {
  readonly ordenId: string;
  readonly metodo: FormaCobrada;
  /** Lo que pagó de la cuenta, sin la propina. */
  readonly montoCentavos: bigint;
  readonly propinaCentavos: bigint;
}

export interface PagoDevuelto extends PagoEnCaja {
  /** `false`: sólo se devolvió este pago; su cuenta se siguió cobrando. */
  readonly cancelada?: boolean;
}

export interface DatosDelCorte {
  /** Todo lo que había al abrir. */
  readonly fondoCentavos: bigint;
  /** De eso, la propina del equipo que se quedó del corte anterior. */
  readonly delEquipoCentavos?: bigint;
  /** Lo que se cobró en esta caja, también lo que después se canceló. */
  readonly cobros: readonly PagoEnCaja[];
  /** Lo que se devolvió DESDE esta caja, aunque la venta fuera de otra caja o de otro día. */
  readonly devoluciones: readonly PagoDevuelto[];
  readonly movimientos: readonly MovimientoDeCaja[];
}

export interface FormaDePagoEnElCorte {
  readonly metodo: FormaCobrada;
  /** Cuántos cobros llevaron esta forma de pago. */
  readonly cobros: number;
  /** De la cuenta, ya sin lo devuelto. */
  readonly ventaCentavos: Centavos;
  readonly propinaCentavos: Centavos;
  /** Venta más propina: lo que el banco o el cajón tienen que tener por esta forma de pago. */
  readonly totalCentavos: Centavos;
  /** Lo que se devolvió, con su propina. Ya está restado arriba. */
  readonly devueltoCentavos: Centavos;
}

export type ConceptoDelCajon = 'fondo' | 'propina_guardada' | 'ventas' | 'propinas' | 'devoluciones' | TipoDeMovimiento;

export interface RenglonDelCajon {
  readonly concepto: ConceptoDelCajon;
  /** Con signo: sumados todos, dan lo que debería haber. */
  readonly montoCentavos: Centavos;
}

export interface Corte {
  readonly formasDePago: readonly FormaDePagoEnElCorte[];
  readonly ventaCentavos: Centavos;
  readonly propinaCentavos: Centavos;
  /** También las que después se cancelaron. */
  readonly cuentasCobradas: number;
  readonly cuentasCanceladas: number;
  /** De dónde sale lo que debería haber, renglón por renglón. Sólo los que tienen algo, y el fondo. */
  readonly cajon: readonly RenglonDelCajon[];
  readonly esperadoCentavos: Centavos;
}

/** Las de siempre salen aunque estén en ceros; el anticipo, sólo si hubo. */
const DE_SIEMPRE: readonly FormaCobrada[] = ['efectivo', 'tarjeta', 'transferencia'];
const METODOS: readonly FormaCobrada[] = [...DE_SIEMPRE, 'anticipo'];

export function calcularCorte(datos: DatosDelCorte): Corte {
  const cobros = datos.cobros.map(revisarPago);
  const devoluciones = datos.devoluciones.map(revisarPago);
  const hubo = new Set([...DE_SIEMPRE, ...cobros.map((p) => p.metodo), ...devoluciones.map((p) => p.metodo)]);
  const formasDePago = METODOS.filter((metodo) => hubo.has(metodo)).map((metodo) => formaDePago(metodo, cobros, devoluciones));
  const cajon = renglonesDelCajon(datos, cobros, devoluciones);
  return {
    formasDePago,
    ventaCentavos: sumar(...formasDePago.map((f) => f.ventaCentavos)),
    propinaCentavos: sumar(...formasDePago.map((f) => f.propinaCentavos)),
    cuentasCobradas: cuantasCuentas(cobros),
    cuentasCanceladas: cuantasCuentas(datos.devoluciones.filter((d) => d.cancelada !== false)),
    cajon,
    esperadoCentavos: sumar(...cajon.map((r) => r.montoCentavos)),
  };
}

interface Pago {
  readonly ordenId: string;
  readonly metodo: FormaCobrada;
  readonly monto: Centavos;
  readonly propina: Centavos;
}

function revisarPago(pago: PagoEnCaja): Pago {
  if (!METODOS.includes(pago.metodo) || pago.montoCentavos < 0n || pago.propinaCentavos < 0n) {
    throw new ErrorDominio(CODIGOS_ERROR.IMPORTE_INVALIDO, 'Hay un pago que el corte no entiende.', {
      metodo: pago.metodo,
      montoCentavos: String(pago.montoCentavos),
      propinaCentavos: String(pago.propinaCentavos),
    });
  }
  return {
    ordenId: pago.ordenId,
    metodo: pago.metodo,
    monto: centavos(pago.montoCentavos),
    propina: centavos(pago.propinaCentavos),
  };
}

function formaDePago(
  metodo: FormaCobrada,
  cobros: readonly Pago[],
  devoluciones: readonly Pago[],
): FormaDePagoEnElCorte {
  const cobrado = cobros.filter((p) => p.metodo === metodo);
  const devuelto = devoluciones.filter((p) => p.metodo === metodo);
  const ventaCentavos = sumar(sumarMontos(cobrado), negar(sumarMontos(devuelto)));
  const propinaCentavos = sumar(sumarPropinas(cobrado), negar(sumarPropinas(devuelto)));
  return {
    metodo,
    cobros: cobrado.length,
    ventaCentavos,
    propinaCentavos,
    totalCentavos: sumar(ventaCentavos, propinaCentavos),
    devueltoCentavos: sumar(sumarMontos(devuelto), sumarPropinas(devuelto)),
  };
}

/** Del cajón sólo salen y entran billetes: la tarjeta, la transferencia y el anticipo no lo mueven. */
function renglonesDelCajon(
  datos: DatosDelCorte,
  cobros: readonly Pago[],
  devoluciones: readonly Pago[],
): RenglonDelCajon[] {
  const fondo = centavos(datos.fondoCentavos);
  if (fondo < 0n) throw new ErrorDominio(CODIGOS_ERROR.IMPORTE_INVALIDO, 'El fondo no puede ser negativo.');
  const delEquipo = centavos(datos.delEquipoCentavos ?? 0n);
  const enEfectivo = cobros.filter((p) => p.metodo === 'efectivo');
  const devuelto = devoluciones.filter((p) => p.metodo === 'efectivo');
  const renglones: RenglonDelCajon[] = [
    { concepto: 'propina_guardada', montoCentavos: delEquipo },
    { concepto: 'ventas', montoCentavos: sumarMontos(enEfectivo) },
    { concepto: 'propinas', montoCentavos: sumarPropinas(enEfectivo) },
    {
      concepto: 'devoluciones',
      montoCentavos: negar(sumar(sumarMontos(devuelto), sumarPropinas(devuelto))),
    },
    ...porTipo(datos.movimientos),
  ];
  return [
    { concepto: 'fondo', montoCentavos: restar(fondo, delEquipo) },
    ...renglones.filter((r) => r.montoCentavos !== 0n),
  ];
}

/**
 * Los movimientos, sumados por tipo. Uno que no se conoce detiene el corte en vez de perderse: si fuera
 * un cobro anotado también como movimiento, se contaría dos veces.
 */
function porTipo(movimientos: readonly MovimientoDeCaja[]): RenglonDelCajon[] {
  const raro = movimientos.find((m) => !TIPOS_DE_MOVIMIENTO.includes(m.tipo));
  if (raro !== undefined) {
    throw new ErrorDominio(CODIGOS_ERROR.MOVIMIENTO_NO_PERMITIDO, 'Hay un movimiento que el corte no entiende.', {
      tipo: raro.tipo,
    });
  }
  return TIPOS_DE_MOVIMIENTO.map((tipo) => ({
    concepto: tipo,
    montoCentavos: sumar(...movimientos.filter((m) => m.tipo === tipo).map((m) => m.montoCentavos)),
  }));
}

const sumarMontos = (pagos: readonly Pago[]): Centavos => sumar(CERO, ...pagos.map((p) => p.monto));
const sumarPropinas = (pagos: readonly Pago[]): Centavos => sumar(CERO, ...pagos.map((p) => p.propina));
/** Por cuenta y no por pago: una cuenta pagada mitad y mitad es una. */
const cuantasCuentas = (pagos: readonly Pick<Pago, 'ordenId'>[]): number => new Set(pagos.map((p) => p.ordenId)).size;
