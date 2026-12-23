import { repoCuentas, type Transaccion } from '@morphiqpos/data';
import { QUIENES_PAGAN, type QuienPaga } from '@morphiqpos/domain/caja';
import {
  CLAVE_HORA_CAMBIO_DE_DIA,
  diaDeTrabajo,
  horaCambioDeDia,
  zonaUsable,
} from '@morphiqpos/domain/tiempo';
import { prefijoDeFolio, type ReglaImpuesto } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { TOPE_CENTAVOS } from './entradas.ts';

/** Lo que el negocio configuró, ya entendido. Algo dañado no detiene la venta: vale lo de fábrica. */
export interface Ajustes {
  readonly zona: string;
  readonly horaCambio: string;
  readonly impuesto: ReglaImpuesto;
  /** Las letras de adelante de un folio, o nulo. */
  readonly prefijo: string | null;
  /** Desde esta cantidad, el retiro de la caja lleva PIN. Cero: siempre. Nulo: nunca. */
  readonly retiroConPinDesde: bigint | null;
  /** Quién le paga a proveedores con dinero de la caja. Mientras no lo diga, gerencia. */
  readonly pagaProveedores: QuienPaga;
  /** Con cuánto abren siempre sus cajas. Nulo si no lo ha fijado. */
  readonly fondoFijo: bigint | null;
  /** El día de trabajo de este momento, `AAAA-MM-DD`. */
  readonly hoy: string;
}

/** Con lo que cobra quien nunca lo tocó: 16 % dentro del precio. */
const DE_FABRICA: ReglaImpuesto = { tasaPuntosBase: 1600, incluidoEnPrecio: true };
const TASA_MAXIMA = 3500;
/** El nombre es del motor viejo, que pide PIN sólo arriba de la cantidad y toma el cero como «nunca». */
const CLAVE_RETIRO_CON_PIN = 'retiro_pin_arriba_de_centavos';
const CLAVE_PAGA_PROVEEDORES = 'paga_proveedores';
/** Vive junto a `nombres_de_cajas`. El motor viejo no la conoce y al guardar la conserva. */
export const CLAVE_FONDO_FIJO = 'fondo_de_caja_centavos';

const documento = z.object({
  impuesto: z
    .object({
      puntosBase: z.number().int().min(0).max(TASA_MAXIMA).default(DE_FABRICA.tasaPuntosBase),
      incluidoEnPrecio: z.boolean().default(DE_FABRICA.incluidoEnPrecio),
    })
    .optional()
    .catch(undefined),
  folios: z.object({ prefijo: z.string().nullable() }).optional().catch(undefined),
  // Dañada, pide PIN siempre: ante la duda, no se abre el cajón.
  [CLAVE_RETIRO_CON_PIN]: z.number().int().min(0).nullish().catch(0),
  [CLAVE_PAGA_PROVEEDORES]: z.enum(QUIENES_PAGAN).nullish().catch(null),
  [CLAVE_FONDO_FIJO]: z.number().int().min(0).max(TOPE_CENTAVOS).nullish().catch(null),
  // Sin `optional`, a quien nunca la tocó se le ignoraría todo lo demás.
  [CLAVE_HORA_CAMBIO_DE_DIA]: z.unknown().optional(),
});

export async function leerAjustes(
  tx: Transaccion,
  organizacionId: string,
  ahora: Date,
): Promise<Ajustes> {
  const { zona: guardada, valores } = await repoCuentas.leerAjustes(tx, organizacionId);
  const leido = documento.safeParse(valores);
  const datos = leido.success ? leido.data : undefined;
  const zona = zonaUsable(guardada);
  const horaCambio = horaCambioDeDia(datos?.[CLAVE_HORA_CAMBIO_DE_DIA]);
  const hoy = diaDeTrabajo(ahora, { zona, horaCambio });
  if (hoy === null) throw new Error('No se pudo saber qué día de trabajo es.');
  const pinDesde = datos?.[CLAVE_RETIRO_CON_PIN] ?? null;
  const fondoFijo = datos?.[CLAVE_FONDO_FIJO] ?? null;
  return {
    zona,
    horaCambio,
    hoy,
    prefijo: prefijoDeFolio(datos?.folios?.prefijo ?? ''),
    retiroConPinDesde: pinDesde === null ? null : BigInt(pinDesde),
    pagaProveedores: datos?.[CLAVE_PAGA_PROVEEDORES] ?? 'gerencia',
    fondoFijo: fondoFijo === null ? null : BigInt(fondoFijo),
    impuesto:
      datos?.impuesto === undefined
        ? DE_FABRICA
        : {
            tasaPuntosBase: datos.impuesto.puntosBase,
            incluidoEnPrecio: datos.impuesto.incluidoEnPrecio,
          },
  };
}
