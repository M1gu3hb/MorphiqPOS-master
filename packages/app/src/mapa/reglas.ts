import {
  CODIGOS_ERROR,
  ErrorDominio,
  type MesaPorGuardar,
  type PisoDelSalon,
  type ZonaPorGuardar,
} from '@morphiqpos/contracts';

import type { SalonLeido } from './acomodo.ts';
import type { EntradaDelMapa } from './entrada.ts';

/** Lo que se puede hacer al mapa de mesas. Sin base: recibe cómo está y cómo lo quieren, y dice cómo queda. */

type MesaComoQueda = Omit<MesaPorGuardar, 'acomodo' | 'deFijoId'>;

export interface MapaComoQueda {
  readonly pisos: readonly PisoDelSalon[];
  readonly zonas: readonly ZonaPorGuardar[];
  readonly mesas: readonly MesaComoQueda[];
}

export type Cambios = Omit<EntradaDelMapa, 'version'>;

const invalida = (mensaje: string, detalles = {}) =>
  new ErrorDominio(CODIGOS_ERROR.CONFIGURACION_INVALIDA, mensaje, detalles);
export const mesaDesconocida = () =>
  new ErrorDominio(CODIGOS_ERROR.MESA_NO_ENCONTRADA, 'Una de esas mesas no es de este mapa.');
export const zonaDesconocida = () =>
  new ErrorDominio(CODIGOS_ERROR.ZONA_NO_ENCONTRADA, 'Una de esas secciones no es de este mapa.');
export const pisoDesconocido = () => invalida('Uno de esos pisos no es de este mapa.');

const mismoNombre = (a: string, b: string) =>
  a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0;

interface ConId {
  readonly id: string;
}

/** Lo que había, sin lo quitado y con lo nuevo encima. */
function juntar<T extends ConId>(
  habia: readonly T[],
  llegan: readonly T[],
  seQuitan: readonly string[],
  desconocido: () => Error,
): readonly T[] {
  if (seQuitan.some((id) => !habia.some((una) => una.id === id))) throw desconocido();
  const cambian = new Set([...llegan.map((una) => una.id), ...seQuitan]);
  return [...habia.filter((una) => !cambian.has(una.id)), ...llegan];
}

/** Cómo queda el mapa con esos cambios. Truena si algo no cuadra: entonces no se guarda nada. */
export function comoQueda(actual: SalonLeido, cambios: Cambios): MapaComoQueda {
  const quitar = cambios.quitar ?? {};
  const pisos = [
    ...juntar(actual.pisos, cambios.pisos ?? [], quitar.pisos ?? [], pisoDesconocido),
  ].sort((a, b) => a.orden - b.orden);
  // Al poner el primer piso, las secciones que ya había se quedan en él.
  const primero = pisos[0]?.id ?? null;
  const habia = actual.zonas.map((zona) => ({ ...zona, pisoId: zona.pisoId ?? primero }));
  const zonas = juntar(habia, cambios.zonas ?? [], quitar.zonas ?? [], zonaDesconocida);
  const mesas = juntar<MesaComoQueda>(
    actual.mesas,
    cambios.mesas ?? [],
    quitar.mesas ?? [],
    mesaDesconocida,
  );
  revisarPisos(actual, pisos, zonas, cambios.pisos ?? []);
  revisarZonas(actual, zonas, mesas, cambios.zonas ?? []);
  revisarMesas(actual, zonas, mesas, cambios.mesas ?? []);
  return { pisos, zonas, mesas };
}

function revisarPisos(
  actual: SalonLeido,
  pisos: readonly PisoDelSalon[],
  zonas: readonly ZonaPorGuardar[],
  llegan: readonly PisoDelSalon[],
): void {
  for (const { id, nombre } of llegan) {
    if (pisos.some((otro) => otro.id !== id && mismoNombre(otro.nombre, nombre))) {
      throw invalida(`Ya hay un piso que se llama «${nombre}».`, { nombre });
    }
  }
  for (const zona of zonas) {
    if (pisos.length === 0 ? zona.pisoId === null : pisos.some((uno) => uno.id === zona.pisoId)) {
      continue;
    }
    const quitado = actual.pisos.find((uno) => uno.id === zona.pisoId);
    if (quitado === undefined) throw pisoDesconocido();
    throw invalida(
      `«${zona.nombre}» sigue en «${quitado.nombre}». Pásala a otro piso o quítala primero.`,
      { piso: quitado.nombre },
    );
  }
}

function revisarZonas(
  actual: SalonLeido,
  zonas: readonly ZonaPorGuardar[],
  mesas: readonly MesaComoQueda[],
  llegan: readonly ZonaPorGuardar[],
): void {
  // Dos pisos sí pueden tener cada uno su «Barra».
  for (const { id, nombre, pisoId } of llegan) {
    const igual = (otra: ZonaPorGuardar) =>
      otra.id !== id && otra.pisoId === pisoId && mismoNombre(otra.nombre, nombre);
    if (zonas.some(igual)) throw invalida(`Ya hay una sección que se llama «${nombre}».`, { nombre });
  }
  for (const { zonaId } of mesas) {
    if (zonaId === null || zonas.some((zona) => zona.id === zonaId)) continue;
    const quitada = actual.zonas.find((zona) => zona.id === zonaId);
    if (quitada === undefined) throw zonaDesconocida();
    throw new ErrorDominio(
      CODIGOS_ERROR.ZONA_CON_MESAS_OCUPADAS,
      `«${quitada.nombre}» todavía tiene mesas. Pásalas a otra sección o quítalas primero.`,
      { zona: quitada.nombre },
    );
  }
}

function revisarMesas(
  actual: SalonLeido,
  zonas: readonly ZonaPorGuardar[],
  mesas: readonly MesaComoQueda[],
  llegan: readonly MesaComoQueda[],
): void {
  for (const mesa of llegan) {
    const otras = mesas.filter((otra) => otra.id !== mesa.id);
    const conSuNumero = otras.find((otra) => otra.numero === mesa.numero);
    if (conSuNumero !== undefined) {
      const zona = zonas.find((una) => una.id === conSuNumero.zonaId);
      throw numeroRepetido(mesa.numero, zona?.nombre ?? null);
    }
    const { nombre } = mesa;
    // Uno que ya estaba así no estorba para mover la mesa.
    if (nombre === null || actual.mesas.some((una) => una.id === mesa.id && una.nombre === nombre)) {
      continue;
    }
    if (/^\d+$/.test(nombre)) {
      throw invalida('Un nombre no puede ser sólo un número: para eso está el número de la mesa.');
    }
    if (otras.some((otra) => otra.nombre !== null && mismoNombre(otra.nombre, nombre))) {
      throw invalida(`Ya hay una mesa que se llama «${nombre}».`, { nombre });
    }
  }
}

export const numeroRepetido = (numero: number, donde: string | null) =>
  new ErrorDominio(
    CODIGOS_ERROR.MESA_NUMERO_REPETIDO,
    donde === null
      ? `Ya hay una mesa ${String(numero)}.`
      : `La ${String(numero)} ya está en «${donde}».`,
    { numero },
  );
