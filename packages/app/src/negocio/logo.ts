import type { LogoDelNegocio, LogoEnPagina } from '@morphiqpos/contracts';
import { otroTamano } from '@morphiqpos/domain/imagenes';
import { z } from 'zod';

/** El logo del negocio, en sus ajustes: la dirección de la imagen y cómo se acomoda. La imagen está en el almacén. */

export const CLAVE_LOGO = 'logo_del_negocio';
const forma = z.number().min(0.05).max(40);
export const logoEntrada = z.strictObject({ direccion: z.url({ protocol: /^https?$/ }).max(500), forma, formaTinta: forma, seLee: z.boolean(), conNombre: z.boolean() });
const guardado = z.object({ [CLAVE_LOGO]: logoEntrada });

export function logoEn(valores: unknown): LogoDelNegocio | null {
  const leido = guardado.safeParse(valores);
  return leido.success ? leido.data[CLAVE_LOGO] : null;
}

/** Para la página de un cliente. Sin logo no va nada: ahí se lee el nombre. */
export const conSuLogo = (logo: LogoDelNegocio | null): { readonly logo?: LogoEnPagina } =>
  logo === null ? {} : { logo: { claro: logo.direccion, oscuro: otroTamano(logo.direccion, 'oscuro') } };
