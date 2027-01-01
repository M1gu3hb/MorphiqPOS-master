/**
 * Azar con semilla: con la misma palabra salen siempre los mismos números. Así una prueba repite el mismo día y, si algo
 * no cuadra, se puede volver a ver.
 */
export interface Azar {
  /** De 0 a 1, sin llegar a 1. */
  decimal(): number;
  /** Entero, con los dos extremos. */
  entre(desde: number, hasta: number): number;
  si(probabilidad: number): boolean;
  elige<T>(lista: readonly [T, ...T[]] | readonly T[]): T;
  /** Uno de la lista: el que pesa más sale más seguido. */
  pesando<T>(lista: readonly T[], peso: (uno: T) => number): T;
}

/** Un número de 32 bits por palabra (FNV-1a). */
export function numeroDe(palabra: string): number {
  let suma = 0x811c9dc5;
  for (let i = 0; i < palabra.length; i += 1) {
    suma = Math.imul(suma ^ palabra.charCodeAt(i), 0x01000193);
  }
  return suma >>> 0;
}

const vacia = () => new Error('No hay de dónde elegir.');

/** Mulberry32: corto, parejo y de sobra para inventar cuentas. No sirve para nada secreto. */
export function azarDe(semilla: string): Azar {
  let estado = numeroDe(semilla);
  const decimal = (): number => {
    estado = (estado + 0x6d2b79f5) | 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
  const entre = (desde: number, hasta: number) => desde + Math.floor(decimal() * (hasta - desde + 1));
  return {
    decimal,
    entre,
    si: (probabilidad) => decimal() < probabilidad,
    elige: (lista) => {
      if (lista.length === 0) throw vacia();
      return lista[entre(0, lista.length - 1)] as (typeof lista)[number];
    },
    pesando: (lista, peso) => {
      const total = lista.reduce((suma, uno) => suma + peso(uno), 0);
      let queda = decimal() * total;
      for (const uno of lista) {
        queda -= peso(uno);
        if (queda < 0) return uno;
      }
      const ultimo = lista.at(-1);
      if (ultimo === undefined) throw vacia();
      return ultimo;
    },
  };
}
