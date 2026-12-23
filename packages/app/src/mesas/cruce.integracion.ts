import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';

import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { abrirMesa } from './abrir.ts';
import { cambiarDeMesa } from './mover.ts';

/** Lo que se lee antes de apartar llega siempre viejo: como si otro la moviera justo antes, las tres veces. */
const viejo = vi.hoisted(() => ({
  suMesa: null as string | null,
  alVerlas: null as (() => boolean) | null,
}));
vi.mock('@morphiqpos/data', async (original) => {
  const data = await original<typeof import('@morphiqpos/data')>();
  const { mesasDeLaCuenta, leerMesas } = data.repoSala;
  const nuevas: Pick<typeof data.repoSala, 'mesasDeLaCuenta' | 'leerMesas'> = {
    mesasDeLaCuenta: async (...de) => (viejo.suMesa === null ? mesasDeLaCuenta(...de) : [viejo.suMesa]),
    leerMesas: async (...de) => {
      const mesas = await leerMesas(...de);
      return viejo.alVerlas?.() === true ? mesas.map((mesa) => ({ ...mesa, unidaA: mesa.id })) : mesas;
    },
  };
  return { ...data, repoSala: { ...data.repoSala, ...nuevas } };
});

afterAll(cerrarDb);

let s: Servicio;
let cuentaId: string;
beforeEach(async () => {
  Object.assign(viejo, { suMesa: null, alVerlas: null });
  s = await servicioDePrueba();
  ({ cuentaId } = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 }));
});

it.each([
  ['ya no está en la mesa donde se vio', () => void (viejo.suMesa = s.mesa(3))],
  [
    'las mesas cambiaron mientras se apartaban',
    () => {
      let lecturas = 0;
      // Las de antes de apartar: la primera de cada dos.
      viejo.alVerlas = () => lecturas++ % 2 === 0;
    },
  ],
])('%s y nunca se pudo: dice que alguien más la movió, y no la mueve', async (_, envejecer) => {
  envejecer();
  expect(await s.como('Mesera').intenta(cambiarDeMesa, { cuentaId, mesaId: s.mesa(2) })).toMatchObject({
    ok: false,
    error: { codigo: 'CONFLICTO_ESTADO', mensaje: 'Alguien más movió esa mesa. Vuelve a intentarlo.' },
  });
  Object.assign(viejo, { suMesa: null, alVerlas: null });
  const { mesas } = await s.como('Mesera').hace(verSalon, {});
  expect(mesas.filter((mesa) => mesa.cuentaId === cuentaId).map((mesa) => mesa.numero)).toEqual([1]);
});
