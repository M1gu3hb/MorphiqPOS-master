import type { GastoFijo } from '@morphiqpos/contracts';
import type { repoGastosFijos } from '@morphiqpos/data';

import { aNumero } from '../entradas.ts';
import { diaDeLaSemana, masDias } from '../inventario/ritmo.ts';

/** Cuándo toca un gasto que se repite. */

type Fijo = Pick<repoGastosFijos.FijoGuardado, 'cada' | 'dia' | 'desde' | 'pagadoEl'>;

/** Lo que se paga unos días antes ya es de ese periodo: la renta del día 1 se paga el 30. */
const SE_ADELANTA = { semana: 3, mes: 10 } as const;

const dosCifras = (n: number) => String(n).padStart(2, '0');
/** El último día de ese mes. */
const ultimoDe = (anio: number, mes: number) => new Date(Date.UTC(anio, mes, 0)).getUTCDate();

function delMes(anio: number, mes: number, dia: number): string {
  const [a, m] = mes === 0 ? [anio - 1, 12] : [anio, mes];
  return `${String(a)}-${dosCifras(m)}-${dosCifras(Math.min(dia, ultimoDe(a, m)))}`;
}

/** La última vez que tocó, hoy incluido. */
export function laUltimaQueToco({ cada, dia }: Pick<Fijo, 'cada' | 'dia'>, hoy: string): string {
  if (cada === 'semana') return masDias(hoy, -((diaDeLaSemana(hoy) - dia + 7) % 7));
  const [anio = 0, mes = 0] = hoy.split('-').map(Number);
  const deEste = delMes(anio, mes, dia);
  return deEste <= hoy ? deEste : delMes(anio, mes - 1, dia);
}

/** ¿Ya tocó y sigue sin anotarse? Antes de darlo de alta no tocaba. */
export function toca(fijo: Fijo, hoy: string): boolean {
  const toco = laUltimaQueToco(fijo, hoy);
  if (toco < fijo.desde) return false;
  return fijo.pagadoEl === null || fijo.pagadoEl < masDias(toco, -SE_ADELANTA[fijo.cada]);
}

/** De qué periodo es lo que se paga ese día: la fecha en que tocó. Pagar unos días antes ya es del que viene. */
export const periodoDe = (fijo: Pick<Fijo, 'cada' | 'dia'>, fecha: string): string =>
  laUltimaQueToco(fijo, masDias(fecha, SE_ADELANTA[fijo.cada]));

export const fijoEnPantalla = (uno: repoGastosFijos.FijoGuardado): GastoFijo => ({
  id: uno.id,
  concepto: uno.concepto,
  categoriaId: uno.categoriaId,
  ultimoCentavos: uno.ultimo === null ? null : aNumero(uno.ultimo),
  cada: { tipo: uno.cada, dia: uno.dia },
});
