import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import {
  aDiezmilesimas,
  centavos,
  deDiezmilesimas,
  repartirPorPesos,
} from '../dinero/index.ts';

/**
 * Cancelar un platillo, o parte de él: «de las tres hamburguesas, una salió mal». Cancelar no es
 * borrar: lo cancelado se queda, con su motivo y quién lo autorizó; sólo deja de cobrarse.
 */

export interface PorcionDeLinea {
  /** Texto con cuatro decimales, como `numeric(14,4)`: así no pierde precisión. */
  readonly cantidad: string;
  readonly subtotalCentavos: bigint;
  readonly descuentoCentavos: bigint;
  /** Subtotal menos descuento. */
  readonly totalCentavos: bigint;
}

export interface LineaPartida {
  readonly anulada: PorcionDeLinea;
  /** `null` si se canceló entera: de ese renglón ya no hay nada que cobrar. */
  readonly restante: PorcionDeLinea | null;
}

/** Algo distinto de cero después del cuarto decimal: la base no lo guarda. */
const CON_MAS_DE_CUATRO_DECIMALES = /\.\d{4}\d*[1-9]/;

/**
 * Parte un renglón en lo que se cancela y lo que se sigue cobrando. Sin `cantidadAnulada`, entero.
 * Las dos porciones suman el renglón —cantidad, importe y descuento— y en cada una el total es su
 * importe menos su descuento.
 */
export function partirLineaParaAnular(linea: PorcionDeLinea, cantidadAnulada?: string): LineaPartida {
  if (linea.totalCentavos !== linea.subtotalCentavos - linea.descuentoCentavos) {
    throw new ErrorDominio(
      CODIGOS_ERROR.IMPORTE_INVALIDO,
      'El total de ese renglón no es su importe menos su descuento.',
      {
        subtotalCentavos: String(linea.subtotalCentavos),
        descuentoCentavos: String(linea.descuentoCentavos),
        totalCentavos: String(linea.totalCentavos),
      },
    );
  }
  const total = aDiezmilesimas(linea.cantidad);
  if (total <= 0n) throw cantidadInvalida('Ese renglón no tiene nada que cancelar.', linea.cantidad);

  const pedida = cantidadAnulada ?? linea.cantidad;
  const anulada = aDiezmilesimas(pedida);
  if (CON_MAS_DE_CUATRO_DECIMALES.test(pedida)) {
    throw cantidadInvalida('Una cantidad lleva cuatro decimales como máximo.', pedida);
  }
  if (anulada <= 0n) throw cantidadInvalida('Hay que cancelar algo: cero no es cancelar.', pedida);
  if (anulada > total) throw cantidadInvalida('No se puede cancelar más de lo que hay.', pedida);
  if (anulada === total) {
    return { anulada: { ...linea, cantidad: deDiezmilesimas(total) }, restante: null };
  }

  // Pesan las diezmilésimas y no las piezas: 0.120 de 0.350 kg se parte tan exacto como 1 de 3.
  const cantidades = [anulada, total - anulada];
  const pesos = cantidades.map(Number);
  const subtotales = repartirPorPesos(centavos(linea.subtotalCentavos), pesos);
  const descuentos = repartirPorPesos(centavos(linea.descuentoCentavos), pesos);
  const porcion = (i: 0 | 1): PorcionDeLinea => {
    const subtotalCentavos = subtotales[i] ?? 0n;
    const descuentoCentavos = descuentos[i] ?? 0n;
    return {
      cantidad: deDiezmilesimas(cantidades[i] ?? 0n),
      subtotalCentavos,
      descuentoCentavos,
      totalCentavos: subtotalCentavos - descuentoCentavos,
    };
  };
  return { anulada: porcion(0), restante: porcion(1) };
}

function cantidadInvalida(mensaje: string, cantidad: string): ErrorDominio {
  return new ErrorDominio(CODIGOS_ERROR.CANTIDAD_INVALIDA, mensaje, { cantidad });
}

/**
 * Los motivos, cerrados a propósito: cada uno es una cuenta distinta (merma de cocina, captura
 * equivocada, decisión de la casa…) y con texto libre a fin de mes no se sabe cuánto costó cada una.
 */
const ETIQUETAS = {
  error_cocina: 'Salió mal de cocina',
  error_mesero: 'Error al capturar',
  cortesia: 'Cortesía de la casa',
  cliente_cambio: 'Cambió de opinión',
  tardanza: 'Tardó demasiado',
} as const;

export type MotivoAnulacion = keyof typeof ETIQUETAS;

export const MOTIVOS_ANULACION = Object.keys(ETIQUETAS) as readonly MotivoAnulacion[];

function esMotivoDeAnulacion(texto: string): texto is MotivoAnulacion {
  return Object.hasOwn(ETIQUETAS, texto);
}

/** El motivo como se lee en el corte y en los registros. Un texto escrito a mano pasa tal cual. */
export function etiquetaDelMotivoDeAnulacion(motivo: string | null): string | null {
  const limpio = motivo?.trim() ?? '';
  if (limpio === '') return null;
  return esMotivoDeAnulacion(limpio) ? ETIQUETAS[limpio] : limpio;
}

/**
 * ¿Lo cancelado ya gastó insumos? Decide si vuelven al almacén. Depende de si la cocina ya lo tomó,
 * no del motivo: lo que ya se preparó no regresa a la olla aunque nadie lo pague.
 */
export function elConsumoSePerdio(estadoPreparacion: string): boolean {
  return estadoPreparacion !== 'pendiente';
}
