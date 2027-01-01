import { esFalloDeConexion } from '@morphiqpos/data';

import { NoSalio } from './taller.ts';

/**
 * Las ventas al día mientras dura la visita: una vuelta del guion tras otra, nunca dos a la vez. Aquí sólo se decide cuándo va la que sigue y
 * qué se dice; lo que hace cada una se recibe.
 */

/** De que empieza una a que empieza la otra. De esto depende cuánto se adelanta lo de hoy (`SE_ADELANTA`). */
export const CADA_MS = 60_000;
/** Poco después se hace el corte, y ése no es de estas vueltas. */
export const SE_DETIENE = '22:40';
/** Una falla que no es de internet sale entera, y con tantas seguidas ya no se insiste. Antes de la primera vuelta buena, con una basta. */
const FALLAS_SEGUIDAS = 3;

/** Cómo quedó una vuelta. */
export interface ComoVa {
  /** Hoy contra ayer a esta hora, en por ciento. Nulo: todavía no hay con qué comparar. */
  readonly va: number | null;
  /** Lo que no se pudo o falta, ya dicho con palabras. */
  readonly falta: readonly string[];
}

/** Ya hay otra corrida trabajando: a ésta no le toca. */
export class HayOtra extends Error {
  constructor() {
    super('Ya hay otra corrida de este guion contra esta base. Espera a que termine; si se cortó, en unos minutos se suelta.');
    this.name = 'HayOtra';
  }
}

export interface PorRepetir {
  /** Nula: ya no toca, porque sigue el corte. */
  readonly vuelta: (empieza: Date) => Promise<ComoVa | null>;
  /** ¿Contesta la base en este momento? */
  readonly contesta: () => Promise<boolean>;
  readonly ahora: () => Date;
  readonly espera: (ms: number) => Promise<unknown>;
  readonly avisa: (texto: string) => void;
  /** Algo que hay que arreglar antes: no se vuelve a intentar. */
  readonly noTieneCaso: (error: unknown) => boolean;
  readonly cadaMs?: number;
}

/** Termina cuando ya sigue el corte. Si algo está mal de verdad, sube el error. */
export async function todoElDia({ vuelta, contesta, ahora, espera, avisa, noTieneCaso, cadaMs = CADA_MS }: PorRepetir): Promise<void> {
  let seguidas = 0;
  let yaSalioUna = false;
  let dichas: ReadonlySet<string> = new Set();
  for (;;) {
    const empieza = ahora();
    try {
      const quedo = await vuelta(empieza);
      if (quedo === null) return avisa(`Ya son las ${SE_DETIENE}: se detuvo sola. La caja de hoy sigue abierta.`);
      seguidas = 0;
      yaSalioUna = true;
      avisa(comoSeDice(quedo.va));
      // Lo mismo no se repite cada minuto.
      for (const una of quedo.falta) if (!dichas.has(una)) avisa(`  ${una}`);
      dichas = new Set(quedo.falta);
    } catch (error) {
      if (noTieneCaso(error)) throw error;
      const clase = await queFue(error, contesta);
      seguidas = clase === 'otra' ? seguidas + 1 : 0;
      if (seguidas >= (yaSalioUna ? FALLAS_SEGUIDAS : 1)) throw error;
      avisa(LO_QUE_DICE[clase](error));
    }
    await espera(Math.max(0, empieza.getTime() + cadaMs - ahora().getTime()));
  }
}

export const comoSeDice = (va: number | null): string => (va === null ? 'Todavía no hay ventas de ayer a esta hora.' : `Hoy va ${String(Math.abs(va))} % ${va < 0 ? 'abajo' : 'arriba'} de ayer.`);

type Falla = 'internet' | 'regla' | 'ocupado' | 'otra';
const mensaje = (error: unknown) => (error instanceof Error ? error.message : String(error));
const LO_QUE_DICE: Readonly<Record<Falla, (error: unknown) => string>> = {
  internet: () => 'Sin conexión con la base: esta vuelta no se hizo. Sigo intentando.',
  ocupado: () => 'Otra corrida está trabajando: esta vuelta se la deja.',
  regla: (error) => `OJO. Esta vuelta no acabó: ${mensaje(error)}`,
  otra: (error) => `FALLA. Esta vuelta no acabó: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
};

/** Ni siquiera se pudo llegar a la base. */
const SIN_LLEGAR = ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'ENETDOWN', 'ECONNABORTED'];
const NO_CONTESTO = ['timeout exceeded when trying to connect', 'Connection terminated due to connection timeout'];

async function queFue(error: unknown, contesta: () => Promise<boolean>): Promise<Falla> {
  if (error instanceof HayOtra) return 'ocupado';
  if (error instanceof NoSalio && error.esRegla) return 'regla';
  const codigo = typeof error === 'object' && error !== null && 'code' in error ? error.code : null;
  if (esFalloDeConexion(error) || SIN_LLEGAR.some((uno) => uno === codigo) || NO_CONTESTO.some((uno) => mensaje(error).includes(uno))) return 'internet';
  // A media acción, una conexión que se cae sale como falla del motor: se sabe porque la base tampoco contesta ahora.
  return (await contesta()) ? 'otra' : 'internet';
}
