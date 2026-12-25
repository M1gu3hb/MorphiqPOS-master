import { esDeGerencia, type Permiso } from '../permiso.ts';
import type { Junta, Programa } from './tipos.ts';

const MINUTO = 60_000;
const DIA = 24 * 60 * MINUTO;

export const TOPES = {
  /** Una cuenta pagada hace más de esto ya no suma. */
  cuentaVieja: 3 * DIA,
  /** Lo que se tiene una tarjeta en la mano después de leer su código. */
  lectura: 3 * MINUTO,
  deshacer: 5 * MINUTO,
  canjesPorDia: 3,
  /** A mano, sin cuenta: lo que puede la caja sola, y lo más que puede cualquiera. */
  mano: { visitas: { sola: 1, tope: 3 }, puntos: { sola: 50, tope: 500 }, porPersonaYDia: 5 },
} as const;

/** `enLaTarjeta` y `deEstaPersona`: cuántas veces se sumó a mano hoy. */
export function permisoParaSumarAMano(
  rol: string,
  { de, cuanto, enLaTarjeta, deEstaPersona }: {
    readonly de: Junta;
    readonly cuanto: number;
    readonly enLaTarjeta: number;
    readonly deEstaPersona: number;
  },
): Permiso {
  if (esDeGerencia(rol)) return 'libre';
  const poco = cuanto <= TOPES.mano[de].sola && enLaTarjeta === 0 && deEstaPersona < TOPES.mano.porPersonaYDia;
  return rol === 'cajero' && poco ? 'libre' : 'con_pin';
}

/** `conCodigo`: el cliente enseñó el que cambia y se lo leyó esta misma persona. `canjesDeHoy`: los de esa tarjeta. */
export function permisoParaCanjear(
  rol: string,
  { canjea, conCodigo, canjesDeHoy }: {
    readonly canjea: Programa['canjea'];
    readonly conCodigo: boolean;
    readonly canjesDeHoy: number;
  },
): Permiso {
  if (esDeGerencia(rol)) return 'libre';
  const leToca = canjea === 'piso' || (canjea === 'caja' && rol === 'cajero');
  return leToca && conCodigo && canjesDeHoy < TOPES.canjesPorDia ? 'libre' : 'con_pin';
}

/** Un canje, siempre con gerencia: lo que se dio ya se fue. */
export function permisoParaDeshacer(
  rol: string,
  { esCanje, esSuyo, hace }: { readonly esCanje: boolean; readonly esSuyo: boolean; readonly hace: number },
): Permiso {
  if (esDeGerencia(rol)) return 'libre';
  return esSuyo && !esCanje && hace < TOPES.deshacer ? 'libre' : 'con_pin';
}
