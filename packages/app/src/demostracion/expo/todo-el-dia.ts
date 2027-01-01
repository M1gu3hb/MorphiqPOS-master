import { esFalloDeConexion } from '@morphiqpos/data';

import { claseDelFallo } from '../../observabilidad.ts';
import { NoSalio } from './taller.ts';

/**
 * Las ventas al día mientras dura la visita: una vuelta del guion tras otra, nunca dos a la vez. Aquí sólo se decide cuándo va la que sigue y
 * qué se dice; lo que hace cada una se recibe.
 */

/** De que empieza una a que empieza la otra. De esto depende cuánto se adelanta lo de hoy (`SE_ADELANTA`). */
export const CADA_MS = 60_000;
/** Poco después se hace el corte, y ése no es de estas vueltas. */
export const SE_DETIENE = '22:40';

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
    super('Ya hay otra corrida de este guion contra esta base. Espera a que termine; si se cortó, en menos de un minuto se suelta.');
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
  /** Lo técnico de una falla, donde no estorbe. */
  readonly apunta: (detalle: string) => void;
  /** Algo que hay que arreglar antes: no se vuelve a intentar. */
  readonly noTieneCaso: (error: unknown) => boolean;
  readonly cadaMs?: number;
}

/**
 * En la visita nadie mira esa ventana: una falla, las veces que sea, no lo detiene. Termina cuando ya sigue el corte, y sube el error
 * sólo si volver a intentarlo no sirve: hay que arreglar algo antes, o de verdad hay otra corrida.
 */
export async function todoElDia({ vuelta, contesta, ahora, espera, avisa, apunta, noTieneCaso, cadaMs = CADA_MS }: PorRepetir): Promise<void> {
  let dejadas = 0;
  let dichas: ReadonlySet<string> = new Set();
  for (;;) {
    const empieza = ahora();
    try {
      const quedo = await vuelta(empieza);
      if (quedo === null) return avisa(`Ya son las ${SE_DETIENE}: se detuvo sola. La caja de hoy sigue abierta.`);
      dejadas = 0;
      avisa(comoSeDice(quedo.va));
      // Lo mismo no se repite cada minuto.
      for (const una of quedo.falta) if (!dichas.has(una)) avisa(`  ${una}`);
      dichas = new Set(quedo.falta);
    } catch (error) {
      // El candado de una que se cortó se suelta antes de la vuelta que sigue: dos seguidas ya son de alguien más.
      dejadas = error instanceof HayOtra ? dejadas + 1 : 0;
      if (noTieneCaso(error) || dejadas > 1) throw error;
      const clase = await queFue(error, contesta);
      if (clase !== 'ocupado') apunta(elDetalle(error));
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
  regla: (error) => `OJO. Esta vuelta no acabó. ${error instanceof NoSalio ? error.enPalabras : mensaje(error)}`,
  otra: () => 'Algo falló y esta vuelta no acabó. Sigo intentando cada minuto.',
};

/** Qué fue y en dónde. Sin el texto del error: el de la base y el de la red traen datos y a dónde se conecta. */
export function elDetalle(error: unknown): string {
  if (error instanceof NoSalio) return error.message;
  const lugares = error instanceof Error ? (error.stack ?? '').split('\n').filter((renglon) => /^\s+at /.test(renglon)) : [];
  return [claseDelFallo(error), ...lugares].join('\n');
}

/** Ni siquiera se pudo llegar a la base. */
const SIN_LLEGAR = ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'ENETDOWN', 'ECONNABORTED'];
const NO_CONTESTO = ['timeout exceeded when trying to connect', 'Connection terminated due to connection timeout', 'timeout expired'];

async function queFue(error: unknown, contesta: () => Promise<boolean>): Promise<Falla> {
  if (error instanceof HayOtra) return 'ocupado';
  if (error instanceof NoSalio && error.esRegla) return 'regla';
  const codigo = typeof error === 'object' && error !== null && 'code' in error ? error.code : null;
  if (esFalloDeConexion(error) || SIN_LLEGAR.some((uno) => uno === codigo) || NO_CONTESTO.some((uno) => mensaje(error).includes(uno))) return 'internet';
  // A media acción, una conexión que se cae sale como falla del motor: se sabe porque la base tampoco contesta ahora.
  return (await contesta()) ? 'otra' : 'internet';
}
