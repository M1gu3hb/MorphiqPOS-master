import type { repoExpo } from '@morphiqpos/data';

import { azarDe, type Azar } from './azar.ts';
import { esperaDe, loQueSigue, planearCuenta, type CartaDeHoy, type ClaseDeCuenta, type Paso, type PlanDeCuenta, type QueSePuede } from './plan.ts';

/** Un día completo de un restaurante, decidido antes de escribir nada. Con la misma semilla sale siempre el mismo. */

/** Se abre la caja a las 7:40; la gente llega de un cuarto para las 8 a las 9 de la noche y a las 10:40 ya no queda nadie. */
export const ABRE_LA_CAJA = '07:40';
const MINUTO = 60_000;
export const LLEGA_DESDE = 5 * MINUTO;
const LLEGA_HASTA = 800 * MINUTO;
export const SE_VAN_ANTES_DE = 900 * MINUTO;

/**
 * Las horas llenas, en minutos después de abrir: desayuno, comida, la tarde y cena; y cuánta gente llega en cada una. Se cobra
 * cerca de una hora después de llegar: lo más fuerte de la caja es de 2 a 4 de la tarde.
 */
const HORAS_LLENAS = [
  { minuto: 90, ancho: 95, peso: 18 },
  { minuto: 375, ancho: 120, peso: 46 },
  { minuto: 540, ancho: 170, peso: 10 },
  { minuto: 725, ancho: 85, peso: 26 },
] as const;
const CUENTAS = { entreSemana: [19, 26], finDeSemana: [30, 38] } as const;
export const PARA_LLEVAR = 0.18;

export interface HoraDePaso {
  readonly paso: Paso;
  readonly en: Date;
  /** De cuál ronda, desde cero. */
  readonly ronda: number;
}

export interface CuentaDelDia {
  readonly plan: PlanDeCuenta;
  readonly llegaEn: Date;
  readonly pasos: readonly HoraDePaso[];
  readonly terminaEn: Date;
  /** Nula en lo que es para llevar. */
  readonly mesa: repoExpo.MesaDelSalon | null;
}

/** Lo de llevar se paga al pedirlo. */
export const cobradaEn = ({ mesa, pasos, llegaEn }: CuentaDelDia): Date =>
  mesa === null ? llegaEn : (pasos.find(({ paso }) => paso === 'cobrar')?.en ?? llegaEn);

/** Paso por paso, con lo que dura en un restaurante. */
export function recorrer(azar: Azar, plan: PlanDeCuenta, llegaEn: Date): readonly HoraDePaso[] {
  const deMesa = plan.clase === 'mesa';
  const pasos: HoraDePaso[] = [];
  let paso: Paso | null = deMesa ? 'pedir' : 'preparar';
  let pedidas = deMesa ? 0 : 1;
  let en = llegaEn.getTime();
  while (paso !== null) {
    en += esperaDe(azar, paso === 'pedir' && pedidas > 0 ? 'otra' : paso);
    if (paso === 'pedir') pedidas += 1;
    pasos.push({ paso, en: new Date(en), ronda: pedidas - 1 });
    paso = loQueSigue(plan, paso, pedidas);
  }
  return pasos;
}

const esFinDeSemana = (dia: string): boolean => [0, 5, 6].includes(new Date(`${dia}T12:00:00Z`).getUTCDay());

function llegadas(azar: Azar, dia: string): readonly number[] {
  const [menos, mas] = CUENTAS[esFinDeSemana(dia) ? 'finDeSemana' : 'entreSemana'];
  return Array.from({ length: azar.entre(menos, mas) }, () => {
    const { minuto, ancho } = azar.pesando(HORAS_LLENAS, ({ peso }) => peso);
    // Tres tiros juntos se cargan hacia en medio, como la gente.
    const lejos = (azar.decimal() + azar.decimal() + azar.decimal()) / 1.5 - 1;
    const llega = Math.round((minuto + lejos * ancho) * MINUTO + azar.entre(0, 59) * 1000);
    return Math.min(LLEGA_HASTA, Math.max(LLEGA_DESDE, llega));
  }).toSorted((a, b) => a - b);
}

/** Lo que hay para vender, y cuánto se lleva cada cuenta. */
export interface LoQueHay {
  readonly hay: ReadonlyMap<string, number>;
  /** Nulo: la carta no la deja pedir. */
  readonly gasta: (plan: PlanDeCuenta) => ReadonlyMap<string, number> | null;
}

export interface DiaPorPlanear {
  readonly semilla: string;
  /** `AAAA-MM-DD`. */
  readonly dia: string;
  /** Cuando se abre la caja. */
  readonly abreEn: Date;
  readonly salon: readonly repoExpo.MesaDelSalon[];
  readonly carta: CartaDeHoy;
  readonly puede: QueSePuede;
  /** Cuándo llega cada quien, en milisegundos después de abrir y en orden. Sin decirlo, sale del azar. */
  readonly llegan?: readonly number[];
  /** Quién hace el descuento grande del día, si ya se sabe. */
  readonly descuentaId?: string | null;
  /** Para no planear lo que no se podría servir. Sin decirlo, alcanza para todo. */
  readonly almacen?: LoQueHay | null;
}

/** Las cuentas de un día, por hora de llegada. Dos grupos nunca comparten mesa. */
export function planearElDia({ semilla, dia, abreEn, salon, carta, puede, llegan }: DiaPorPlanear): readonly CuentaDelDia[] {
  const azar = azarDe(`${semilla} ${dia}`);
  const libreDesde = new Map<string, number>();
  const cierra = abreEn.getTime() + SE_VAN_ANTES_DE;
  return (llegan ?? llegadas(azar, dia)).flatMap((tras): readonly CuentaDelDia[] => {
    const llegaEn = new Date(abreEn.getTime() + tras);
    const clase: ClaseDeCuenta = salon.length === 0 || (carta.llevar.length > 0 && azar.si(PARA_LLEVAR)) ? 'llevar' : 'mesa';
    const libres = salon.filter(({ id }) => (libreDesde.get(id) ?? 0) <= llegaEn.getTime());
    if (clase === 'mesa' && (libres.length === 0 || carta.orden.length === 0)) return [];
    if (clase === 'llevar' && carta.llevar.length === 0) return [];
    const mesa = clase === 'mesa' ? azar.elige(libres) : null;
    const plan = planearCuenta(azar, clase === 'mesa' ? carta.orden : carta.llevar, { clase, capacidad: mesa?.capacidad ?? 1, puede });
    const pasos = recorrer(azar, plan, llegaEn);
    const terminaEn = pasos.at(-1)?.en ?? llegaEn;
    if (terminaEn.getTime() > cierra) return [];
    if (mesa !== null) libreDesde.set(mesa.id, terminaEn.getTime() + MINUTO);
    return [{ plan, llegaEn, pasos, terminaEn, mesa }];
  });
}
