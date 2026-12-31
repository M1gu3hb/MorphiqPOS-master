import {
  DISENOS_DEL_PORTAL,
  FONDOS_DEL_PORTAL,
  FORMAS_DEL_PORTAL,
  LETRAS_DEL_PORTAL,
  SE_VE_EN_EL_PORTAL,
  TOPES_DEL_ASPECTO,
  type AspectoDelPortal,
  type CambiosDelAspecto,
  type Hex,
} from '@morphiqpos/contracts';
import { z } from 'zod';

import { id } from '../entradas.ts';
import { sinHuecos } from '../por-partes.ts';

/** Cómo se ve el portal. Lo que el negocio escribe aquí sale a la calle: sólo pasa lo que está en la lista. */

export const hexEntrada = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i)
  .transform((hex) => hex as Hex);

/** La dirección de una foto: de este sitio o segura, y sin nada que se pueda colar en un estilo. */
const FOTO = /^(?:\/(?!\/)|https:\/\/)[^\s"'()<>\\]+$/;
const secciones = z.array(id).max(TOPES_DEL_ASPECTO.secciones).readonly();

const cambios = z
  .strictObject({
    color: z.discriminatedUnion('de', [
      z.strictObject({ de: z.enum(['secciones', 'negocio']) }),
      z.strictObject({ de: z.literal('suyo'), hex: hexEntrada }),
    ]),
    letra: z.enum(LETRAS_DEL_PORTAL),
    fondo: z.enum(FONDOS_DEL_PORTAL),
    forma: z.enum(FORMAS_DEL_PORTAL),
    logo: z.boolean(),
    portada: z.string().max(TOPES_DEL_ASPECTO.portada).regex(FOTO).nullable(),
    saludo: z.string().max(TOPES_DEL_ASPECTO.saludo),
    orden: secciones,
    fuera: secciones,
    ve: z.partialRecord(z.enum(SE_VE_EN_EL_PORTAL), z.boolean()),
  })
  .partial()
  .transform((leidos): CambiosDelAspecto => sinHuecos(leidos));

export const guardadoEntrada = z.strictObject({ diseno: z.enum(DISENOS_DEL_PORTAL), cambios });

const DE_FABRICA: AspectoDelPortal['guardado'] = { diseno: 'color', cambios: {} };

/** Lo dañado vale lo de fábrica: la carta siempre se puede dibujar. */
export const aspectoGuardado = z.object({
  guardado: guardadoEntrada.catch(DE_FABRICA),
  colores: z.record(id, hexEntrada).catch({}),
});
