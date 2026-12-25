import type { MinutosDeCocina } from '@morphiqpos/contracts';
import { META_DE_COCINA } from '@morphiqpos/domain/cocina';
import { z } from 'zod';

import { historialGuardado, SIN_CAMBIOS, type Historial } from '../por-partes.ts';

/** Los minutos de cocina en el documento del negocio, con las mismas claves que el motor viejo. */
export const CLAVE_APURAR = 'cocina_alerta_ambar_min';
export const CLAVE_ATRASADA = 'cocina_alerta_roja_min';
/** Si una estación se ve en papeles. El motor viejo no la conoce. */
export const CLAVE_POR_ESTACION = 'cocina_por_estacion';
/** Quién cambió qué. El motor viejo no la conoce y al guardar la conserva. */
export const CLAVE_CAMBIOS = 'cambios_de_cocina';

const MAS_LARGO = 240;
export const minutosEntrada = z.number().int().min(1).max(MAS_LARGO);

const DE_FABRICA: MinutosDeCocina = {
  apurar: META_DE_COCINA.alertaMinutos,
  atrasada: META_DE_COCINA.atrasadaMinutos,
};
/** El viejo los guarda a veces como texto. */
const guardados = z.object({
  [CLAVE_APURAR]: z.coerce.number().pipe(minutosEntrada).catch(DE_FABRICA.apurar),
  [CLAVE_ATRASADA]: z.coerce.number().pipe(minutosEntrada).catch(DE_FABRICA.atrasada),
});

/** Los que puso el negocio. Si no se entienden, o apurar no va antes que atrasada, los de fábrica. */
export function minutosDeCocina(valores: unknown): MinutosDeCocina {
  const leidos = guardados.safeParse(valores);
  if (!leidos.success) return DE_FABRICA;
  const { [CLAVE_APURAR]: apurar, [CLAVE_ATRASADA]: atrasada } = leidos.data;
  return atrasada > apurar ? { apurar, atrasada } : DE_FABRICA;
}

export function seVePorEstacion(valores: unknown): boolean {
  const leido = z.object({ [CLAVE_POR_ESTACION]: z.boolean() }).safeParse(valores);
  return leido.success && leido.data[CLAVE_POR_ESTACION];
}

export function cambiosDeCocina(valores: unknown): Historial {
  const leido = z.object({ [CLAVE_CAMBIOS]: historialGuardado }).safeParse(valores);
  return leido.success ? leido.data[CLAVE_CAMBIOS] : SIN_CAMBIOS;
}
