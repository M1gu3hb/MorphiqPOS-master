import type { AcomodoDeMesa, MesaDelSalon, Salon, TamanoDeMesa } from '@morphiqpos/contracts';
import type { repoSalon } from '@morphiqpos/data';
import { medidasDeMesa } from '@morphiqpos/domain/sala';
import { z } from 'zod';

/**
 * El acomodo de una mesa y su traducción al plano del motor viejo, que mide en píxeles desde la esquina, no
 * gira las mesas y sólo tiene tres tamaños.
 */

/** Una redonda de cuatro mide 11 puntos en el plano nuevo y 80 píxeles en el viejo. */
const PIXELES_POR_PUNTO = 80 / 11;
/** Hasta cuánta gente lleva cada tamaño del motor viejo. */
const CHICA_HASTA = 2;
const MEDIANA_HASTA = 6;

const medida = (minimo: number, maximo: number) =>
  z
    .number()
    .min(minimo)
    .max(maximo)
    .transform((valor) => Math.round(valor * 100) / 100);
const deUnLado = z.number().int().min(0).max(99);

export const acomodoEntrada = z.strictObject({
  x: medida(0, 100),
  // El plano crece hacia abajo.
  y: medida(0, 1_000),
  ancho: medida(1, 100),
  alto: medida(1, 100),
  giro: z.number().int().min(0).max(359),
  sillas: z.tuple([deUnLado, deUnLado, deUnLado, deUnLado]).readonly(),
  banco: z.boolean(),
});

export const cuantasSillas = ({ sillas }: AcomodoDeMesa): number =>
  sillas.reduce((suma, deEseLado) => suma + deEseLado, 0);

/** Dónde la pinta y de qué tamaño la ve el motor viejo. */
export function paraElViejo({
  acomodo,
  forma,
  capacidad,
}: {
  readonly acomodo: AcomodoDeMesa;
  readonly forma: MesaDelSalon['forma'];
  readonly capacidad: number;
}): Pick<MesaDelSalon, 'x' | 'y' | 'tamano'> {
  const tamano: TamanoDeMesa =
    capacidad <= CHICA_HASTA ? 'chica' : capacidad <= MEDIANA_HASTA ? 'mediana' : 'grande';
  const { ancho, alto } = medidasDeMesa(forma, tamano);
  const esquina = (centro: number, lado: number) =>
    Math.max(0, Math.round(centro * PIXELES_POR_PUNTO - lado / 2));
  return { x: esquina(acomodo.x, ancho), y: esquina(acomodo.y, alto), tamano };
}

/** El acomodo guardado, si todavía dice lo mismo que la mesa. Si no, la cambió el motor viejo: manda él. */
export function acomodoVigente(
  mesa: Pick<MesaDelSalon, 'forma' | 'capacidad' | 'x' | 'y' | 'tamano'>,
  guardado: unknown,
): AcomodoDeMesa | null {
  const leido = acomodoEntrada.safeParse(guardado);
  if (!leido.success) return null;
  const acomodo = leido.data;
  const viejo = paraElViejo({ ...mesa, acomodo });
  const igual =
    cuantasSillas(acomodo) === mesa.capacidad &&
    viejo.x === mesa.x &&
    viejo.y === mesa.y &&
    viejo.tamano === mesa.tamano;
  return igual ? acomodo : null;
}

export function comoSalon({ pisos, zonas, mesas }: repoSalon.SalonGuardado) {
  return {
    pisos,
    zonas,
    mesas: mesas.map((mesa) => ({ ...mesa, acomodo: acomodoVigente(mesa, mesa.acomodo) })),
  } satisfies Salon;
}

/** El salón ya con su acomodo revisado. */
export type SalonLeido = ReturnType<typeof comoSalon>;
