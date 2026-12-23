import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import {
  ESCALA_CANTIDAD,
  aDiezmilesimas,
  centavos,
  repartir,
  repartirPorPesos,
  sumar,
  type Centavos,
} from '../dinero/index.ts';

/**
 * Dividir una cuenta. Una sola regla: las partes suman la cuenta, exactamente. Cuando no cae justo,
 * el centavo suelto se lo lleva una parte y se ve; ni se pierde ni se inventa.
 */

/** Un renglón de la cuenta, con su importe ya calculado por el servidor. */
export interface LineaDivisible {
  readonly lineaId: string;
  /** Cuántas piezas se pueden repartir: `unidadesRepartibles`. */
  readonly cantidad: number;
  readonly importeCentavos: bigint;
}

/** Cuántas piezas de un renglón se lleva una parte. */
export interface TomaDeLinea {
  readonly lineaId: string;
  readonly cantidad: number;
}

export interface ParticionPedida {
  readonly tomas: readonly TomaDeLinea[];
}

export interface ParticionCalculada extends ParticionPedida {
  /** Desde 1, como la lee la gente. */
  readonly indice: number;
  readonly totalCentavos: bigint;
}

export interface DivisionCalculada {
  readonly particiones: readonly ParticionCalculada[];
  readonly totalCentavos: bigint;
}

/** En cuántas piezas se reparte un renglón: tres tacos son tres; 0.350 kg de carne, una sola. */
export function unidadesRepartibles(tipoVenta: string, cantidad: string): number {
  const valor = aDiezmilesimas(cantidad);
  if (valor <= 0n) {
    throw new ErrorDominio(CODIGOS_ERROR.CANTIDAD_INVALIDA, 'Ese renglón no tiene nada que repartir.', {
      cantidad,
    });
  }
  const esPorPeso = tipoVenta === 'variable_medida' || valor % ESCALA_CANTIDAD !== 0n;
  return esPorPeso ? 1 : Number(valor / ESCALA_CANTIDAD);
}

function noCuadra(mensaje: string, detalles: Readonly<Record<string, string>> = {}): ErrorDominio {
  return new ErrorDominio(CODIGOS_ERROR.DIVISION_NO_CUADRA, mensaje, detalles);
}

/**
 * Divide por platillo: cada parte dice qué piezas se lleva. Toda pieza queda en alguna parte y sólo
 * en una; si sobra, falta o es de otra cuenta, falla en vez de cobrar mal.
 */
export function calcularDivision(
  lineas: readonly LineaDivisible[],
  pedidas: readonly ParticionPedida[],
): DivisionCalculada {
  if (pedidas.length < 2) throw noCuadra('Una cuenta se divide en dos partes o más.');

  const porId = new Map(lineas.map((l) => [l.lineaId, l]));
  const tomadas = new Map(lineas.map((l) => [l.lineaId, pedidas.map(() => 0)]));
  for (const [i, { tomas }] of pedidas.entries()) {
    if (tomas.length === 0) throw noCuadra(`La parte ${String(i + 1)} quedó vacía.`);
    for (const { lineaId, cantidad } of tomas) {
      const porParte = tomadas.get(lineaId);
      if (porParte === undefined) throw noCuadra('Ese platillo no es de la cuenta que se divide.', { lineaId });
      if (!Number.isSafeInteger(cantidad) || cantidad <= 0) {
        throw noCuadra('Cada parte se lleva piezas completas, una o más.', { lineaId });
      }
      porParte[i] = (porParte[i] ?? 0) + cantidad;
    }
  }

  const totales = pedidas.map(() => 0n);
  for (const [lineaId, porParte] of tomadas) {
    const linea = porId.get(lineaId);
    if (linea === undefined) continue;
    const faltan = linea.cantidad - porParte.reduce((a, b) => a + b, 0);
    if (faltan > 0) throw noCuadra(`Quedaron ${String(faltan)} pieza(s) sin repartir.`, { lineaId });
    if (faltan < 0) throw noCuadra(`Se repartieron ${String(-faltan)} pieza(s) de más.`, { lineaId });
    for (const [i, trozo] of repartirPorPesos(centavos(linea.importeCentavos), porParte).entries()) {
      totales[i] = (totales[i] ?? 0n) + trozo;
    }
  }

  // Sí se alcanza: un renglón repetido, o uno sin piezas pero con importe, no los cobra ninguna parte.
  const totalCentavos = lineas.reduce((suma, l) => suma + l.importeCentavos, 0n);
  const repartido = totales.reduce((a, b) => a + b, 0n);
  if (repartido !== totalCentavos) {
    throw noCuadra('Las partes no suman la cuenta.', {
      cuentaCentavos: String(totalCentavos),
      partesCentavos: String(repartido),
    });
  }
  return {
    particiones: pedidas.map(({ tomas }, i) => ({ indice: i + 1, tomas, totalCentavos: totales[i] ?? 0n })),
    totalCentavos,
  };
}

/** Lo que consume cada persona: lo suyo, más su parte pareja de lo que es de todos. */
export function consumoPorPersona(
  suyoCentavos: readonly bigint[],
  deTodosCentavos: bigint,
): Centavos[] {
  const parejo = repartir(centavos(deTodosCentavos), suyoCentavos.length);
  return parejo.map((parte, i) => sumar(parte, centavos(suyoCentavos[i] ?? 0n)));
}

export interface ParteDelPago {
  readonly consumoCentavos: Centavos;
  readonly propinaCentavos: Centavos;
}

/**
 * Lo que paga cada quien. Consumo y propina se reparten aparte, según lo que pesa cada persona: así
 * las partes suman la cuenta Y la propina, no sólo las dos juntas. Con pesos iguales, o todos en
 * cero, va parejo. Con más personas que centavos, a algunas les toca cero.
 *
 * El consumo es el total ya con descuento e impuesto: si el IVA va aparte, cada parte toma el suyo
 * de aquí. Volverlo a calcular por parte puede no sumar el de la cuenta.
 */
export function repartirElPago(
  consumoCentavos: bigint,
  propinaCentavos: bigint,
  pesosCentavos: readonly bigint[],
): ParteDelPago[] {
  const alguno = pesosCentavos.some((p) => p !== 0n);
  const pesos = pesosCentavos.map((p) => (alguno ? Number(p) : 1));
  if (pesos.length === 0) throw noCuadra('Hace falta al menos una persona para repartir el pago.');
  const propinas = repartirPorPesos(centavos(propinaCentavos), pesos);
  return repartirPorPesos(centavos(consumoCentavos), pesos).map((consumo, i) => ({
    consumoCentavos: consumo,
    propinaCentavos: propinas[i] ?? centavos(0n),
  }));
}

export interface ParteSinTerminar {
  readonly totalCentavos: bigint;
  /** Lo que ya dio, aunque no la haya terminado de pagar. */
  readonly pagadoCentavos: bigint;
}

/**
 * La cuenta cambió cuando alguien ya había pagado algo. Lo pagado no se mueve; si los que faltan iban parejo, lo que
 * les toca pagar entre todos se reparte parejo otra vez. Nulo si no se puede saber: cada quien llevaba lo suyo, o
 * alguien ya dio más de lo que ahora le tocaría.
 */
export function repartirOtraVez(
  quedan: readonly ParteSinTerminar[],
  lesTocaCentavos: bigint,
): readonly bigint[] | null {
  const ibanParejo = quedan.every((uno) => quedan.every((otro) => uno.totalCentavos - otro.totalCentavos <= 1n));
  if (quedan.length === 0 || !ibanParejo || lesTocaCentavos < 0n) return null;
  const nuevos = repartir(centavos(lesTocaCentavos), quedan.length);
  return quedan.some((parte, i) => (nuevos[i] ?? 0n) < parte.pagadoCentavos) ? null : nuevos;
}

/**
 * Se devolvió un pago, y los que faltan deben más entre todos. Si ya suman lo que falta, cada quien sigue con lo suyo;
 * si no, se vuelve a repartir entre ellos: parejo si así iban, o según lo que llevaba cada uno. Nulo si no se puede:
 * lo que falta se cobra junto.
 */
export function repartirLoDevuelto(
  quedan: readonly ParteSinTerminar[],
  lesTocaCentavos: bigint,
): readonly bigint[] | null {
  if (quedan.length === 0 || lesTocaCentavos < 0n) return null;
  const llevaban = quedan.map((parte) => parte.totalCentavos);
  if (llevaban.reduce((suma, uno) => suma + uno, 0n) === lesTocaCentavos) return llevaban;
  const parejo = repartirOtraVez(quedan, lesTocaCentavos);
  if (parejo !== null) return parejo;
  const nuevos = repartirPorPesos(centavos(lesTocaCentavos), llevaban.map(Number));
  return quedan.some((parte, i) => (nuevos[i] ?? 0n) < parte.pagadoCentavos) ? null : nuevos;
}
