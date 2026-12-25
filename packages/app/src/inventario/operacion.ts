import { CODIGOS_ERROR, ErrorDominio, type ComoSeDeshace, type OperacionHecha } from '@morphiqpos/contracts';
import { repoOperaciones } from '@morphiqpos/data';

import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';

/** Una operación: lo que se hizo, cuándo pasó y hasta cuándo se deshace. */

/** Quien la hizo la deshace sola en este rato. Después, o si fue otro, pone su PIN gerencia. */
const MINUTOS_SIN_PIN = 30;
/** Lo que ya autorizó gerencia se arrepiente en seguida o vuelve a pedirle permiso. */
const MINUTOS_DE: Partial<Record<repoOperaciones.TipoDeOperacion, number>> = { devolucion: 2 };
const sinPinHasta = (tipo: repoOperaciones.TipoDeOperacion, llegoEn: Date) =>
  masTiempo(llegoEn, MINUTOS_DE[tipo] ?? MINUTOS_SIN_PIN);
/** Lo que se anotó sin señal hace más que esto ya no se puede comparar con lo que había. */
const DIAS_DE_ATRASO = 7;

const masTiempo = (desde: Date, minutos: number) => new Date(desde.getTime() + minutos * 60_000);

export const seDeshace = (tipo: repoOperaciones.TipoDeOperacion, llegoEn: Date): ComoSeDeshace => ({
  sinPinHasta: sinPinHasta(tipo, llegoEn).toISOString(),
});
export const deshaceSolo = (tipo: repoOperaciones.TipoDeOperacion, llegoEn: Date, ahora: Date) =>
  ahora <= sinPinHasta(tipo, llegoEn);

/** El instante en que pasó. El reloj de un teléfono puede ir adelantado: nada pasa después de ahora. */
export function cuandoPaso({ ahora }: Pick<Contexto, 'ahora'>, hechoEn: string | null | undefined): Date {
  if (hechoEn === null || hechoEn === undefined) return ahora;
  const instante = new Date(hechoEn);
  if (instante >= ahora) return ahora;
  if (instante < masTiempo(ahora, -DIAS_DE_ATRASO * 24 * 60)) {
    throw new ErrorDominio(
      CODIGOS_ERROR.INVENTARIO_INVALIDO,
      `Eso se anotó hace más de ${String(DIAS_DE_ATRASO)} días. Vuelve a anotarlo con lo de hoy.`,
    );
  }
  return instante;
}

type LoDemas = Pick<
  repoOperaciones.OperacionNueva,
  'motivo' | 'nota' | 'detalle' | 'deshaceId' | 'cuentaId'
> & { readonly hechaEn?: Date };

/** La anota y devuelve su id y hasta cuándo se deshace. */
export async function anotar(
  { tx, ambito, autoriza, ahora }: Contexto,
  tipo: repoOperaciones.TipoDeOperacion,
  { hechaEn = ahora, ...demas }: LoDemas = {},
): Promise<OperacionHecha> {
  const operacionId = await repoOperaciones.anotarOperacion(tx, {
    organizacionId: ambito.organizacionId,
    sucursalId: sucursalDe(ambito),
    tipo,
    empleadoId: ambito.empleoId,
    autorizaId: autoriza?.empleoId ?? null,
    hechaEn,
    ahora,
    ...demas,
  });
  return { operacionId, deshacer: seDeshace(tipo, ahora) };
}
