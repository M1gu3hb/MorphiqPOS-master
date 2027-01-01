import type { repoExpo } from '@morphiqpos/data';

import { azarDe, type Azar } from './azar.ts';
import { esperaDe, loQueSigue, planearCuenta, type CartaDeHoy, type ClaseDeCuenta, type Paso, type PlanDeCuenta, type QueSePuede } from './plan.ts';

/** Un día completo de un restaurante, decidido antes de escribir nada. Con la misma semilla sale siempre el mismo. */

/** Se abre la caja a las 8:55; la gente llega de las 9 a las 9 de la noche y a las 10:40 ya no queda nadie. */
export const ABRE_LA_CAJA = '08:55';
const MINUTO = 60_000;
const LLEGA_DESDE = 5 * MINUTO;
const LLEGA_HASTA = 725 * MINUTO;
const SE_VAN_ANTES_DE = 825 * MINUTO;

/** Las horas llenas, en minutos después de abrir: desayuno, comida y cena; y cuánta gente llega en cada una. */
const HORAS_LLENAS = [
  { minuto: 90, ancho: 80, peso: 25 },
  { minuto: 325, ancho: 115, peso: 45 },
  { minuto: 645, ancho: 75, peso: 30 },
] as const;
const CUENTAS = { entreSemana: [19, 26], finDeSemana: [30, 38] } as const;
const PARA_LLEVAR = 0.18;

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

function llegadas(azar: Azar, seLlena: boolean): readonly number[] {
  const [menos, mas] = CUENTAS[seLlena ? 'finDeSemana' : 'entreSemana'];
  return Array.from({ length: azar.entre(menos, mas) }, () => {
    const { minuto, ancho } = azar.pesando(HORAS_LLENAS, ({ peso }) => peso);
    // Tres tiros juntos se cargan hacia en medio, como la gente.
    const lejos = (azar.decimal() + azar.decimal() + azar.decimal()) / 1.5 - 1;
    const llega = Math.round((minuto + lejos * ancho) * MINUTO + azar.entre(0, 59) * 1000);
    return Math.min(LLEGA_HASTA, Math.max(LLEGA_DESDE, llega));
  }).toSorted((a, b) => a - b);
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
  /** Viene tanta gente como en fin de semana, aunque no lo sea. */
  readonly seLlena?: boolean;
}

/** Las cuentas de un día, por hora de llegada. Dos grupos nunca comparten mesa. */
export function planearElDia({ semilla, dia, abreEn, salon, carta, puede, seLlena = false }: DiaPorPlanear): readonly CuentaDelDia[] {
  const azar = azarDe(`${semilla} ${dia}`);
  const libreDesde = new Map<string, number>();
  const cierra = abreEn.getTime() + SE_VAN_ANTES_DE;
  return llegadas(azar, seLlena || esFinDeSemana(dia)).flatMap((tras): readonly CuentaDelDia[] => {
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
