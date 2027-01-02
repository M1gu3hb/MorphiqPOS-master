import type {
  AjustesDelPortal,
  AspectoDelPortal,
  LogoDelNegocio,
  MinutosDeCocina,
  ReglasDeCaja,
  VozDelNegocio,
} from '@morphiqpos/contracts';
import { repoCuentas, type Transaccion } from '@morphiqpos/data';
import {
  CLAVE_HORA_CAMBIO_DE_DIA,
  diaDeTrabajo,
  horaCambioDeDia,
  zonaUsable,
} from '@morphiqpos/domain/tiempo';
import { prefijoDeFolio, type ReglaImpuesto } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { avisosGuardados } from './avisos/ajustes-guardados.ts';
import { reglasEn } from './caja/reglas-guardadas.ts';
import { minutosDeCocina, seVePorEstacion } from './cocina/ajustes-guardados.ts';
import { TOPE_CENTAVOS } from './entradas.ts';
import { logoEn } from './negocio/logo.ts';
import { loQueSePuede, portalGuardado } from './portal/ajustes-guardados.ts';
import { ventaEn, type VentaGuardada } from './venta/ajustes-guardados.ts';

/** Lo que el negocio configuró, ya entendido. Algo dañado no detiene la venta: vale lo de fábrica. */
export interface Ajustes {
  /** Cómo se llama el negocio. */
  readonly nombre: string;
  readonly logo: LogoDelNegocio | null;
  readonly zona: string;
  readonly horaCambio: string;
  /** El de las cuentas que se abran. Una abierta usa el suyo. */
  readonly impuesto: ReglaImpuesto;
  /** El de una cuenta que no trae el suyo: la hizo el motor viejo, con esto. */
  readonly impuestoSinAnotar: ReglaImpuesto;
  /** Con qué se paga, quién cobra, la propina y los descuentos. */
  readonly venta: VentaGuardada;
  /** Qué se puede desde el teléfono de un comensal. */
  readonly portal: AjustesDelPortal;
  /** Cómo se ve ahí. */
  readonly aspecto: AspectoDelPortal;
  /** Con qué suenan sus aparatos, y si suena el teléfono de un comensal. */
  readonly voz: VozDelNegocio;
  /** Desde cuándo hay que apurarse en la cocina, y desde cuándo va tarde. */
  readonly minutosDeCocina: MinutosDeCocina;
  /** Si al elegir una estación se ve en papeles. */
  readonly cocinaPorEstacion: boolean;
  /** Las letras de adelante de un folio, o nulo. */
  readonly prefijo: string | null;
  /** Lo que decidió sobre el dinero de sus cajas. */
  readonly reglas: ReglasDeCaja;
  /** Con cuánto abren siempre sus cajas. Nulo si no lo ha fijado. */
  readonly fondoFijo: bigint | null;
  /** El día de trabajo de este momento, `AAAA-MM-DD`. */
  readonly hoy: string;
}

/** El IVA empieza apagado: lo enciende quien lo cobra. */
const SIN_IVA: ReglaImpuesto = { tasaPuntosBase: 0, incluidoEnPrecio: true };
/** Lo que supone el motor viejo de quien nunca lo tocó, y con lo que completa lo guardado a medias. */
const DEL_VIEJO: ReglaImpuesto = { tasaPuntosBase: 1600, incluidoEnPrecio: true };
const TASA_MAXIMA = 3500;
/** Vive junto a `nombres_de_cajas`. El motor viejo no la conoce y al guardar la conserva. */
export const CLAVE_FONDO_FIJO = 'fondo_de_caja_centavos';

const documento = z.object({
  impuesto: z
    .object({
      puntosBase: z.number().int().min(0).max(TASA_MAXIMA).default(DEL_VIEJO.tasaPuntosBase),
      incluidoEnPrecio: z.boolean().default(DEL_VIEJO.incluidoEnPrecio),
    })
    .optional()
    .catch(undefined),
  folios: z.object({ prefijo: z.string().nullable() }).optional().catch(undefined),
  [CLAVE_FONDO_FIJO]: z.number().int().min(0).max(TOPE_CENTAVOS).nullish().catch(null),
  // Sin `optional`, a quien nunca la tocó se le ignoraría todo lo demás.
  [CLAVE_HORA_CAMBIO_DE_DIA]: z.unknown().optional(),
});

export async function leerAjustes(
  tx: Transaccion,
  organizacionId: string,
  ahora: Date,
): Promise<Ajustes> {
  const { nombre, zona: guardada, valores } = await repoCuentas.leerAjustes(tx, organizacionId);
  const leido = documento.safeParse(valores);
  const datos = leido.success ? leido.data : undefined;
  const zona = zonaUsable(guardada);
  const horaCambio = horaCambioDeDia(datos?.[CLAVE_HORA_CAMBIO_DE_DIA]);
  const hoy = diaDeTrabajo(ahora, { zona, horaCambio });
  if (hoy === null) throw new Error('No se pudo saber qué día de trabajo es.');
  const fondoFijo = datos?.[CLAVE_FONDO_FIJO] ?? null;
  const guardado = datos?.impuesto && {
    tasaPuntosBase: datos.impuesto.puntosBase,
    incluidoEnPrecio: datos.impuesto.incluidoEnPrecio,
  };
  const venta = ventaEn(valores);
  const { puede, aspecto } = portalGuardado(valores);
  return {
    nombre,
    logo: logoEn(valores),
    zona,
    horaCambio,
    hoy,
    prefijo: prefijoDeFolio(datos?.folios?.prefijo ?? ''),
    reglas: reglasEn(valores),
    venta,
    portal: loQueSePuede(puede, venta.propina),
    aspecto,
    voz: avisosGuardados(valores).voz,
    minutosDeCocina: minutosDeCocina(valores),
    cocinaPorEstacion: seVePorEstacion(valores),
    fondoFijo: fondoFijo === null ? null : BigInt(fondoFijo),
    impuesto: guardado ?? SIN_IVA,
    impuestoSinAnotar: guardado ?? DEL_VIEJO,
  };
}
