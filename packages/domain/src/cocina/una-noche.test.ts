import { describe, expect, it } from 'vitest';

import {
  avanzarPlatillo,
  estadoAlCancelar,
  estadoAlCobrar,
  estadoAlTerminar,
  estadoDeLaComanda,
  mesaSegunLaCocina,
  regresarPlatillo,
  type EstadoDePlatillo,
} from './index.ts';

/** Números al azar pero siempre los mismos: si algo falla, falla igual la próxima vez. */
function azar(semilla: number) {
  let s = semilla;
  return (hasta: number) => {
    s = (s * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((s / 2_147_483_648) * hasta);
  };
}

/** Todo lo que alguien puede tocar con la cuenta abierta. Lo que no se puede, no cambia nada. */
function tocar(estado: EstadoDePlatillo, cual: number): EstadoDePlatillo {
  try {
    if (cual === 0) return avanzarPlatillo(estado, 'en_preparacion');
    if (cual === 1) return avanzarPlatillo(estado, 'listo');
    if (cual === 2) return avanzarPlatillo(estado, 'entregado');
    if (cual === 3) return regresarPlatillo(estado, true);
    return estadoAlCancelar(estado, cual === 4);
  } catch {
    return estado;
  }
}

describe('una noche de cocina, platillo por platillo', () => {
  it('300 mesas con toques en cualquier orden: ninguna comanda ni mesa se queda atorada', () => {
    const dado = azar(22);
    for (let n = 0; n < 300; n += 1) {
      let platillos = Array.from({ length: 1 + dado(5) }, (): EstadoDePlatillo => 'pendiente');
      let mesa = mesaSegunLaCocina('esperando_orden', platillos);
      for (let toque = 0; toque < 12; toque += 1) {
        const i = dado(platillos.length);
        const cual = dado(6);
        platillos = platillos.map((p, k) => (k === i ? tocar(p, cual) : p));
        mesa = mesaSegunLaCocina(mesa, platillos);
        const vivos = platillos.filter((p) => p !== 'cancelado');
        const comanda = estadoDeLaComanda(platillos);
        // La comanda termina cuando ya no le queda nada por hacer ni por llevar, y sólo entonces.
        const terminada = comanda === 'entregado' || comanda === 'cancelado';
        expect(terminada).toBe(vivos.every((p) => p === 'entregado'));
        if (terminada) expect(mesa).toBe('ocupada');
      }
      // Se cobra: lo listo se da por servido y lo que falta se termina de preparar.
      const despues = platillos
        .map(estadoAlCobrar)
        .map((p) => (p === 'pendiente' || p === 'en_preparacion' ? estadoAlTerminar({ cobrada: true, paraLlevar: false }) : p));
      expect(['entregado', 'cancelado']).toContain(estadoDeLaComanda(despues));
    }
  });
});
