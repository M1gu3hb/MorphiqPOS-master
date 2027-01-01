import type { AvanceDeTarjeta, PremioALaVista, RenglonDeTarjeta } from '@morphiqpos/contracts';

import type { Foto } from './libro.ts';
import type { Movimiento, Premio, Programa, Que } from './tipos.ts';

/** Lo que se enseña de una tarjeta: sin lo que cuesta cada premio, sin quién atendió y sin motivos. */

export const aLaVista = ({ id, nombre, en }: Premio): PremioALaVista => ({ id, nombre, en });

export function avanceDe(
  p: Pick<Programa, 'como' | 'visitas' | 'puntos'>,
  { saldo, ganados, deEstaVuelta }: Pick<Foto, 'saldo' | 'ganados' | 'deEstaVuelta'>,
): AvanceDeTarjeta {
  const { premios } = p[p.como];
  // Ya lleva las que se piden, porque el negocio las bajó: gana en la siguiente.
  const llena = p.como === 'visitas' && saldo >= p.visitas.cuantas;
  const sigue = llena
    ? premios.at(-1)
    : premios.find(({ id, en }) => en > saldo && !(p.como === 'visitas' && deEstaVuelta.includes(id)));
  return {
    como: p.como,
    saldo,
    cuantas: p.visitas.cuantas,
    premios: premios.map(aLaVista),
    ganados: ganados.map(({ id, premio }) => ({ id, premio: aLaVista(premio) })),
    entregados: deEstaVuelta.filter((id) => !ganados.some(({ premio }) => premio.id === id)),
    sigue: sigue === undefined ? null : { premio: aLaVista(sigue), falta: llena ? 1 : sigue.en - saldo },
  };
}

const COMO_SE_DICE: Readonly<Partial<Record<Que, RenglonDeTarjeta['que']>>> = {
  visita: 'sumo', puntos: 'sumo', mano: 'sumo', gana: 'gano', canje: 'canjeo', regresa: 'regreso', parte: 'regreso', caduca: 'caduco',
};

/** Su historia, de lo último a lo primero. Lo que se deshizo, y un premio que no usó, no salen: para el cliente nunca pasó. */
export function historia(movimientos: readonly Movimiento[], cuantos: number): readonly RenglonDeTarjeta[] {
  const canjes = new Set<string | null>(movimientos.filter(({ que }) => que === 'canje').map(({ id }) => id));
  const deshechos = new Set<string | null>(
    movimientos.flatMap(({ que, id, sobre }) => (que === 'deshace' || (que === 'regresa' && canjes.has(sobre)) ? [id, sobre] : [])),
  );
  return movimientos
    .flatMap((uno): RenglonDeTarjeta[] => {
      const que = COMO_SE_DICE[uno.que];
      // Lo que perdió una suma que alguien deshizo tampoco pasó.
      if (uno.que === 'parte' && deshechos.has(uno.sobre)) return [];
      if (que === undefined || deshechos.has(uno.id) || (que === 'regreso' && uno.cuanto === 0)) return [];
      return [{
        id: uno.id,
        cuando: new Date(uno.cuando).toISOString(),
        que: que === 'regreso' && uno.cuanto > 0 ? 'sumo' : que,
        cuanto: uno.cuanto,
        de: uno.de,
        premio: uno.premio?.nombre ?? null,
      }];
    })
    // Lo que se volvió a sumar al deshacer una devolución va en su día, no al final.
    .sort((una, otra) => Date.parse(una.cuando) - Date.parse(otra.cuando))
    .slice(-cuantos)
    .reverse();
}
