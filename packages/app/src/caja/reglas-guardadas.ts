import type { ReglasDeCaja } from '@morphiqpos/contracts';
import { z } from 'zod';

/**
 * «Retiros y corte»: lo que se decide una vez sobre el dinero de las cajas.
 *
 * Vive en el documento del negocio. Donde el motor viejo ya tenía su clave se usa la suya, y así los dos
 * dicen lo mismo: él guarda quién paga a proveedores en dos interruptores, y lo del PDF en otro.
 */

/** Lo que vale mientras nadie lo toca. Nulo: no se ha puesto. */
export const REGLAS_DE_FABRICA: ReglasDeCaja = {
  retiroCentavos: null,
  pagan: 'gerencia',
  cancela: 'pin',
  cocina: 30,
  comision: null,
  sale: 'ambos',
  costos: false,
};

/** Lo más de la propina que se le puede dar a cocina, en porcentaje. */
const TOPE_COCINA = 50;
/** 10 %. El motor viejo toma una mayor como si no hubiera. */
const TOPE_COMISION = 1_000;

export const cocinaEntrada = z.number().int().min(0).max(TOPE_COCINA);
export const comisionEntrada = z.number().int().min(0).max(TOPE_COMISION);
const interruptor = z.boolean().nullish().catch(null);

const guardado = z.object({
  // Dañada, pide PIN siempre: ante la duda, no se abre el cajón.
  retiro_pin_arriba_de_centavos: z.number().int().min(0).nullish().catch(0),
  cajero_paga_del_cajon: interruptor,
  almacen_paga_del_cajon: interruptor,
  solo_gerencia_cancela_lo_enviado: interruptor,
  porcentaje_de_propina_para_cocina: cocinaEntrada.nullish().catch(null),
  comision_terminal_bp: comisionEntrada.nullish().catch(null),
  descargar_pdf_corte_auto: interruptor,
  imprimir_corte: interruptor,
  mostrar_costos_a_caja: interruptor,
});

/** Las reglas que dice el documento del negocio. Una dañada vale lo de fábrica y no se lleva a las demás. */
export function reglasEn(valores: unknown): ReglasDeCaja {
  const leido = guardado.safeParse(valores);
  if (!leido.success) return REGLAS_DE_FABRICA;
  const de = leido.data;
  const retiro = de.retiro_pin_arriba_de_centavos ?? null;
  const [caja, almacen] = [de.cajero_paga_del_cajon === true, de.almacen_paga_del_cajon === true];
  const pdf = de.descargar_pdf_corte_auto !== false;
  const papel = de.imprimir_corte !== false;
  return {
    retiroCentavos: retiro === 1 ? 0 : retiro,
    pagan: caja && almacen ? 'ambos' : caja ? 'caja' : almacen ? 'almacen' : 'gerencia',
    cancela: de.solo_gerencia_cancela_lo_enviado === true ? 'gerencia' : 'pin',
    cocina: de.porcentaje_de_propina_para_cocina ?? REGLAS_DE_FABRICA.cocina,
    comision: de.comision_terminal_bp ?? null,
    sale: pdf && papel ? 'ambos' : pdf ? 'pdf' : 'papel',
    costos: de.mostrar_costos_a_caja === true,
  };
}

type Cambio = { readonly [K in keyof ReglasDeCaja]?: ReglasDeCaja[K] | undefined };

/** Cómo quedan escritas en el documento, sólo las que cambian. */
export function comoSeGuardan(cambio: Cambio): Record<string, number | boolean | null> {
  const { retiroCentavos, pagan, cancela, sale } = cambio;
  return {
    // El motor viejo toma el cero como «nunca»: «siempre» se le dice con un centavo.
    ...(retiroCentavos !== undefined && {
      retiro_pin_arriba_de_centavos: retiroCentavos === 0 ? 1 : retiroCentavos,
    }),
    ...(pagan !== undefined && {
      cajero_paga_del_cajon: pagan === 'caja' || pagan === 'ambos',
      almacen_paga_del_cajon: pagan === 'almacen' || pagan === 'ambos',
    }),
    // Allá no hay «sólo gerencia»: lo más estricto que entiende es pedir el PIN.
    ...(cancela !== undefined && {
      cajero_cancela_con_pin_de_gerente: true,
      solo_gerencia_cancela_lo_enviado: cancela === 'gerencia',
    }),
    ...(cambio.cocina !== undefined && { porcentaje_de_propina_para_cocina: cambio.cocina }),
    ...(cambio.comision !== undefined && { comision_terminal_bp: cambio.comision }),
    ...(sale !== undefined && {
      descargar_pdf_corte_auto: sale !== 'papel',
      imprimir_corte: sale !== 'pdf',
    }),
    ...(cambio.costos !== undefined && { mostrar_costos_a_caja: cambio.costos }),
  };
}
