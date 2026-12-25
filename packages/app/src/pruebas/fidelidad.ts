import type { ProgramaDeTarjeta, ProgramaGuardado } from '@morphiqpos/contracts';
import { obtenerDb } from '@morphiqpos/data';

import { codigoDe, pasoDe, secretoDe } from '../fidelidad/codigo.ts';
import { leerTarjeta } from '../fidelidad/leer.ts';
import { DE_FABRICA, guardarPrograma, verPrograma } from '../fidelidad/programa.ts';
import { cobrar } from '../venta/cobrar.ts';
import { atender } from './atender.ts';
import type { Servicio } from './servicio.ts';

/** Clientes con tarjeta. Darse de alta todavía no existe: aquí se ponen directo en la base. */

export const SECRETO = 'c'.repeat(32);
const LETRAS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const alAzar = (cuantas: number, de: string) =>
  Array.from({ length: cuantas }, () => de[Math.floor(Math.random() * de.length)]).join('');

export interface TarjetaDePrueba {
  readonly id: string;
  readonly llave: string;
  readonly telefono: string;
}

export async function ponerTarjeta(
  s: Servicio,
  { nombre = 'Ana Pérez', telefono = `55${alAzar(8, '0123456789')}`, alta = new Date() } = {},
): Promise<TarjetaDePrueba> {
  const llave = alAzar(26, LETRAS);
  const { id } = await obtenerDb()
    .insertInto('fidelidad_tarjetas')
    .values({ organizacion_id: s.negocio.organizacionId, llave, nombre, telefono, created_at: alta })
    .returning('id')
    .executeTakeFirstOrThrow();
  return { id, llave, telefono };
}

/** Guarda las reglas de fábrica, encendidas y con esos cambios. */
export async function encender(s: Servicio, cambios: Partial<ProgramaDeTarjeta> = {}): Promise<ProgramaGuardado> {
  const { version } = await s.como('Dueña').hace(verPrograma, {});
  const programa = { ...DE_FABRICA, encendido: true, ...cambios };
  return s.como('Dueña').hace(guardarPrograma, { programa, version, enterado: true });
}

/** Lo que enseña su teléfono en ese momento. `lado`: cuántos códigos después. */
export const loQueEnsena = (s: Servicio, { id, llave }: TarjetaDePrueba, ahora = new Date(), lado = 0): string =>
  `MF1.${llave}.${codigoDe(secretoDe(SECRETO, s.negocio.organizacionId, id), pasoDe(ahora) + lado)}`;

export const leer = leerTarjeta(SECRETO);

/** Una mesa atendida y cobrada en efectivo. La caja tiene que estar abierta. */
export async function cobrada(s: Servicio, mesa: number, pedido: Parameters<typeof atender>[2]): Promise<string> {
  const { id: cuentaId, totalCentavos } = await atender(s, mesa, pedido);
  await s.como('Cajero', { aparato: 'caja' }).hace(cobrar, {
    cuentaId,
    totalCentavos,
    pagos: [{ metodo: 'efectivo', montoCentavos: totalCentavos }],
  });
  return cuentaId;
}

/** Contestó que no, por eso. */
export const noPorque = (porque: string, dato?: unknown) => ({
  ok: false,
  error: { codigo: 'REGLA_DE_NEGOCIO', datos: { regla: 'FIDELIDAD', porque, ...(dato !== undefined && { dato }) } },
});
