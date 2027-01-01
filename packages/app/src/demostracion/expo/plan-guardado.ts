import type { Taller } from './taller.ts';
import type { CuentaServida, Vendido } from './ventas.ts';

/**
 * El plan de un día, guardado en lo que el guion apunta de sí mismo: no sale en Registros ni en ninguna pantalla, y se va al
 * vaciar. Cada cuenta va como se sirvió, con su precio de entonces.
 */

const delPlan = (dia: string) => `plan:${dia}`;
export const haySuPlan = (taller: Taller, dia: string): boolean => taller.hecho(delPlan(dia));

export async function guardarElPlan(taller: Taller, dia: string, cuentas: readonly CuentaServida[]): Promise<readonly CuentaServida[]> {
  return deJson(await taller.apunta(delPlan(dia), aJson(cuentas))) as readonly CuentaServida[];
}

export const suPlan = (taller: Taller, dia: string): readonly CuentaServida[] => deJson(taller.dio(delPlan(dia))) as readonly CuentaServida[];

/** Lo que de verdad se sirvió de ese plan. Nulo: no se guardó. */
export function loQueSeSirvio(taller: Taller, dia: string): readonly CuentaServida[] | null {
  if (!haySuPlan(taller, dia)) return null;
  const saltadas = saltadasDe(taller, dia);
  return suPlan(taller, dia).filter(({ id }) => !saltadas.has(id));
}

/** Las cuentas de ese día que ya no se van a escribir. */
export const saltadasDe = (taller: Taller, dia: string): ReadonlySet<string> =>
  new Set(taller.dieron<Vendido>(`ventas:${dia}:`).flatMap(({ saltadas = [] }) => saltadas));

/** JSON no sabe de centavos ni de horas: van marcados, para volver como salieron. */
const CENTAVOS = '$centavos';
const HORA = '$hora';

export function aJson(valor: unknown): unknown {
  if (typeof valor === 'bigint') return { [CENTAVOS]: valor.toString() };
  if (valor instanceof Date) return { [HORA]: valor.toISOString() };
  return porDentro(valor, aJson);
}

export function deJson(valor: unknown): unknown {
  if (typeof valor === 'object' && valor !== null) {
    if (CENTAVOS in valor) return BigInt(valor[CENTAVOS] as string);
    if (HORA in valor) return new Date(valor[HORA] as string);
  }
  return porDentro(valor, deJson);
}

function porDentro(valor: unknown, cambia: (uno: unknown) => unknown): unknown {
  if (Array.isArray(valor)) return valor.map(cambia);
  if (typeof valor !== 'object' || valor === null) return valor;
  return Object.fromEntries(Object.entries(valor).map(([clave, suyo]) => [clave, cambia(suyo)]));
}
