import { aDiezmilesimas, deDiezmilesimas } from '@morphiqpos/domain/dinero';
import { sumaDe, type Cantidad, type Ritmo } from '@morphiqpos/domain/inventario';

/** Cuánto se gasta al día y cuánto falta para que se vuelva a comprar. */

/** Sin proveedor, o sin día fijo: una vez por semana. */
const CADA_SEMANA = 7;
/** Con menos de una semana, un día raro parecería lo normal. */
const DIAS_PARA_SABER = 7;

/** El día de la semana de `AAAA-MM-DD`: 1 es lunes y 7 es domingo, como en `proveedores.dia_visita`. */
export const diaDeLaSemana = (dia: string): number => new Date(`${dia}T12:00:00Z`).getUTCDay() || 7;

/** El día que cae `dias` después. */
export function masDias(dia: string, dias: number): string {
  const fecha = new Date(`${dia}T12:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

/** En cuántos días pasa: 0 es hoy. `desde` 1: la vez que sigue. */
export function pasaEn(pasa: readonly number[] | undefined, hoy: string, desde = 0): number {
  if (!pasa?.length) return CADA_SEMANA;
  const dia = diaDeLaSemana(hoy);
  for (let n = desde; n < desde + 7; n += 1) if (pasa.includes(((dia + n - 1) % 7) + 1)) return n;
  return CADA_SEMANA;
}

/** Lo que se va en un día normal. Nulo: todavía no hay una semana de datos. */
export function gastoDiario(
  gastado: Cantidad | undefined,
  { dias, desdeHace }: { readonly dias: number; readonly desdeHace: number },
): Cantidad | null {
  if (desdeHace < DIAS_PARA_SABER || dias < 1) return null;
  return sumaDe(deDiezmilesimas(aDiezmilesimas(gastado ?? '0') / BigInt(dias)));
}

export const ritmoDe = (gasto: Cantidad | null, diasParaComprar: number): Ritmo => ({
  gastoDiario: gasto ?? '0',
  diasParaComprar,
});
