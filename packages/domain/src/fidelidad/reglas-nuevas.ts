import { AVISA, cuandoVence, masMeses } from './libro.ts';
import type { Programa } from './tipos.ts';

/** Lo que pasa con las tarjetas empezadas cuando el negocio cambia las reglas. */

const DIA = 86_400_000;

export interface Empezada {
  readonly saldo: number;
  /** Cuándo vino por última vez. */
  readonly ultima: number;
}

export interface CambioDeLoJuntado {
  /** Ya llevan las que pide la regla nueva: ganan el premio en su siguiente visita y empiezan otra. */
  readonly ganan: number;
  /** Conservan lo que llevan, pero un premio les queda más lejos o se lo saltan. */
  readonly seAlejan: number;
}

type Reglas = Pick<Programa, 'como' | 'visitas' | 'caduca' | 'caducaDesde'>;

/** De los premios que le faltaban en esta tarjeta, ¿alguno queda más lejos, ya no está o se lo salta? */
const pierdeAlguno = (antes: Programa['visitas'], { cuantas, premios }: Programa['visitas'], saldo: number): boolean =>
  cuantas > antes.cuantas ||
  antes.premios.slice(0, -1).some(({ id, en }) => {
    const queda = premios.find((uno) => uno.id === id)?.en ?? Infinity;
    return en > saldo && (queda > en || queda <= saldo);
  });

/** `empezadas`: con lo que juntaban con la regla de antes. */
export function loQueCambia(
  antes: Reglas,
  { como, visitas }: Pick<Programa, 'como' | 'visitas'>,
  empezadas: readonly Empezada[],
  ahora: number,
): CambioDeLoJuntado {
  const vigentes = empezadas.filter(({ ultima }) => (cuandoVence(antes, ultima) ?? Infinity) > ahora);
  // Visitas y puntos no se mezclan: lo de antes se aparta.
  if (como !== antes.como) return { ganan: 0, seAlejan: vigentes.length };
  if (como === 'puntos') return { ganan: 0, seAlejan: 0 };
  const siguen = vigentes.filter(({ saldo }) => saldo < visitas.cuantas);
  return {
    ganan: vigentes.length - siguen.length,
    seAlejan: siguen.filter(({ saldo }) => pierdeAlguno(antes.visitas, visitas, saldo)).length,
  };
}

/**
 * A quién se le olvidan sus datos: a quien no viene desde `sinVenir`; si tiene algo juntado, hasta que le venza: no viene
 * desde `vencido` (nulo: todavía no le vence a nadie). Nulo: hoy a nadie, porque hace menos de 30 días que se bajaron los
 * días que se guardan.
 */
export function aQuienSeOlvida(
  { guardaDias, guardaDesde, caduca, caducaDesde }: Pick<Programa, 'guardaDias' | 'guardaDesde' | 'caduca' | 'caducaDesde'>,
  ahora: number,
): { readonly sinVenir: number; readonly vencido: number | null } | null {
  const reciente = (cambio: number | null) => cambio !== null && ahora < cambio + AVISA;
  if (reciente(guardaDesde)) return null;
  return {
    sinVenir: ahora - guardaDias * DIA,
    vencido: caduca === null || reciente(caducaDesde) ? null : masMeses(ahora, -caduca),
  };
}
