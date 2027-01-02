import { randomInt } from 'node:crypto';

import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoIdentidad, repoPareja, repoPersonas, type Transaccion } from '@morphiqpos/data';

import type { Entorno } from '../entorno.ts';
import { cifrarPin, descifrarPin } from '../identidad/pin-cifrado.ts';
import { hashearPin, huellaDelPin } from '../identidad/pin.ts';

/**
 * Dar un PIN. Lo que hace falta del servidor (la pimienta, la clave) y el PIN que alguien escribió se arman en la ruta y llegan
 * aquí aparte, no en la entrada de la acción: así ninguno queda en su huella, en la auditoría ni en la respuesta guardada.
 */
export interface Pines {
  /** El que escribió quien lo cambia. Nulo: se busca uno libre. */
  readonly elegido: string | null;
  readonly seVen: boolean;
  huella(pin: string, organizacionId: string): string;
  hash(pin: string): Promise<string>;
  cifrar(pin: string, identidadId: string): string | null;
  descifrar(copia: string, identidadId: string): string | null;
}

export function pinesCon(
  { pimienta, clavePines }: Pick<Entorno, 'pimienta' | 'clavePines'>,
  elegido: string | null = null,
): Pines {
  return {
    elegido,
    seVen: clavePines !== null,
    huella: (pin, organizacionId) => huellaDelPin(pin, organizacionId, pimienta),
    hash: (pin) => hashearPin(pin, pimienta),
    cifrar: (pin, identidadId) => (clavePines === null ? null : cifrarPin(pin, clavePines, identidadId)),
    descifrar: (copia, identidadId) => (clavePines === null ? null : descifrarPin(copia, clavePines, identidadId)),
  };
}

/** Los que se dan aquí. La entrada abre al cuarto número. */
const LARGO = 4;
const FORMA = /^[0-9]{4}$/;

/** 1111, 1234 y 4321: lo primero que prueba cualquiera. */
export const seAdivina = (pin: string): boolean =>
  new Set(pin).size === 1 || '0123456789'.includes(pin) || '9876543210'.includes(pin);

const alAzar = (): string => String(randomInt(10 ** LARGO)).padStart(LARGO, '0');
const DE_UNA_VEZ = 25;
const VUELTAS = 8;

type DeQuien = repoPareja.LaMisma;

/** Con el equipo apartado nadie más está dando uno: el que está libre sigue libre al guardarlo. */
async function unoLibre(tx: Transaccion, pines: Pines, lados: readonly DeQuien[]): Promise<string> {
  for (let vuelta = 0; vuelta < VUELTAS; vuelta += 1) {
    const varios = Array.from({ length: DE_UNA_VEZ }, alAzar).filter((pin) => !seAdivina(pin));
    const huellasDe = (pin: string) => lados.map(({ organizacionId }) => pines.huella(pin, organizacionId));
    const ocupadas = await repoPersonas.huellasOcupadas(tx, varios.flatMap(huellasDe));
    const libre = varios.find((pin) => huellasDe(pin).every((huella) => !ocupadas.has(huella)));
    if (libre !== undefined) return libre;
  }
  throw new Error('No se encontró un PIN libre.');
}

/** Sin decir de quién es el que no se puede: sería enseñar un PIN ajeno. */
const noSePuede = () => new ErrorDominio(CODIGOS_ERROR.PIN_REPETIDO, 'Ese PIN no se puede usar. Elige otro.');

async function elQueToca(tx: Transaccion, pines: Pines, lados: readonly DeQuien[]): Promise<string> {
  const { elegido } = pines;
  if (elegido === null) return unoLibre(tx, pines, lados);
  if (!FORMA.test(elegido)) throw new ErrorDominio(CODIGOS_ERROR.CONFIGURACION_INVALIDA, 'El PIN son cuatro números.');
  if (seAdivina(elegido)) throw new ErrorDominio(CODIGOS_ERROR.PIN_QUE_SE_ADIVINA, 'Ése se adivina. Elige otro.');
  const huellas = lados.map(({ organizacionId }) => pines.huella(elegido, organizacionId));
  if (await repoPersonas.esDeOtro(tx, huellas, lados.map(({ identidadId }) => identidadId))) throw noSePuede();
  return elegido;
}

/** Le pone un PIN y lo contesta, para decírselo. El de antes deja de abrir. */
export async function ponerPin(tx: Transaccion, pines: Pines, deQuien: DeQuien, ahora: Date): Promise<string> {
  // En la demostración el PIN vale en los dos negocios: tampoco puede ser de alguien del otro.
  const alla = await repoPareja.laMismaAlla(tx, deQuien.organizacionId, deQuien.identidadId);
  const pin = await elQueToca(tx, pines, alla === null ? [deQuien] : [deQuien, alla]);
  const { organizacionId, identidadId } = alla === null ? deQuien : await repoPareja.dondeVaSuPin(tx, deQuien, alla);
  const datos = {
    identidadId,
    ahora,
    pinHash: await pines.hash(pin),
    huella: pines.huella(pin, organizacionId),
    cifrado: pines.cifrar(pin, identidadId),
  };
  try {
    await repoIdentidad.guardarPin(tx, datos);
  } catch (error) {
    if (repoIdentidad.esPinRepetido(error)) throw noSePuede();
    throw error;
  }
  if (alla !== null) await repoPareja.quitarPin(tx, identidadId === alla.identidadId ? deQuien.identidadId : alla.identidadId);
  return pin;
}
