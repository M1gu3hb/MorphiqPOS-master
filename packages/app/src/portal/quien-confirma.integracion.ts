import type { MesaDelComensal } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirMesa } from '../mesas/abrir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import { descontar } from '../venta/descuento.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';

/** Con «confirma la mesa», qué sale directo a la cocina y qué ve antes el mesero. */

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
  await s.ajustar({ confirma: 'mesa' });
});
afterAll(cerrarDb);

const mesera = () => s.como('Mesera');
const abrir = async (mesa: number) =>
  (await mesera().hace(abrirMesa, { mesaId: s.mesa(mesa), personas: 2 })).cuentaId;
const suma = (platillo: string, mas = {}) => ({
  que: 'sumar',
  platillo: s.platillo(platillo),
  cantidad: 1,
  ...mas,
});
const PEDIR = { que: 'pedir' };
const fases = ({ rondas }: MesaDelComensal) => rondas.map(({ fase }) => fase);
const enviados = async (cuentaId: string) =>
  (await mesera().hace(verCuenta, { cuentaId })).renglones.map(({ nombre, enviado }) => [nombre, enviado]);
const cuestaAhora = (platillo: string, precio: bigint) =>
  obtenerDb()
    .updateTable('productos')
    .set({ precio_venta_centavos: precio })
    .where('id', '=', s.platillo(platillo))
    .execute();

describe('quién lo suelta a la cocina', () => {
  it('lo primero de cada teléfono lo ve el mesero; lo que sigue, no', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    expect(fases(await uno.hace(PEDIR))).toEqual(['enviando']);
    // Mientras no lo mande, todo lo suyo espera.
    await uno.hace(suma('Agua'));
    expect(fases(await uno.hace(PEDIR))).toEqual(['enviando', 'enviando']);
    await s.mandar(1);
    await uno.hace(suma('Agua'));
    expect(fases(await uno.hace(PEDIR))).toEqual(['recibido', 'recibido', 'recibido']);

    // Llega otro: lo de los dos va junto, así que espera, lo pida quien lo pida.
    const otro = await s.sentado(1);
    await otro.hace(suma('Tacos'));
    expect(fases(await uno.hace(PEDIR)).at(-1)).toBe('enviando');
    await uno.hace(suma('Sopa'));
    expect(fases(await otro.hace(PEDIR)).at(-1)).toBe('enviando');
    expect((await enviados(cuentaId)).filter(([, enviado]) => enviado === false)).toHaveLength(2);
  });

  it('si lo único que le mandaron se canceló, es como si no hubiera pedido', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.confirmado(1);
    const [agua] = (await mesera().hace(verCuenta, { cuentaId })).renglones;
    await s.como('Gerente').hace(cancelarRenglon, { cuentaId, lineaId: agua?.id ?? '', motivo: 'Nadie la pidió' });
    await uno.hace(suma('Sopa'));
    expect(fases(await uno.hace(PEDIR))).toEqual(['enviando']);
  });

  it('con un descuento puesto, el mesero', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.confirmado(1);
    const descuento = { tipo: 'porcentaje', valor: 10_000, motivo: 'Cortesía de la casa' } as const;
    await s.como('Gerente').hace(descontar, { cuentaId, descuento });
    await uno.hace(suma('Sopa'));
    expect(fases(await uno.hace(PEDIR))).toEqual(['recibido', 'enviando']);
  });

  it('arriba del tope, el mesero: por piezas o por dinero', async () => {
    await abrir(1);
    const uno = await s.confirmado(1);
    await uno.hace(suma('Agua', { cantidad: 20 }));
    expect(fases(await uno.hace(PEDIR)).at(-1)).toBe('recibido');
    await uno.hace(suma('Agua', { cantidad: 20 }));
    await uno.hace(suma('Agua', { nota: 'una más' }));
    expect(fases(await uno.hace(PEDIR)).at(-1)).toBe('enviando');
    await s.mandar(1);
    await uno.hace(suma('Arrachera', { cantidad: 5 }));
    expect(fases(await uno.hace(PEDIR)).at(-1)).toBe('recibido');
    await s.confirmado(1);
    await uno.hace(suma('Arrachera', { cantidad: 6 }));
    expect(fases(await uno.hace(PEDIR)).at(-1)).toBe('enviando');
  });

  it('partirlo en varios envíos no lo salta; cuando pasa el mesero, empieza otra vez', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.confirmado(1);
    const pide = async (cantidad: number) => {
      await uno.hace(suma('Agua', { cantidad }));
      return fases(await uno.hace(PEDIR)).at(-1);
    };
    expect([await pide(10), await pide(10), await pide(1)]).toEqual(['recibido', 'recibido', 'enviando']);
    await s.mandar(1);
    expect([await pide(20), await pide(1)]).toEqual(['recibido', 'enviando']);
    expect((await enviados(cuentaId)).filter(([, enviado]) => enviado === false)).toHaveLength(1);
  });
});

describe('si el precio subió desde que lo vieron', () => {
  it.each(['mesero', 'mesa'])('no sale nada hasta que vean el nuevo, confirme quien confirme: %s', async (confirma) => {
    const cuentaId = await abrir(1);
    const uno = await s.confirmado(1);
    await s.ajustar({ confirma });
    await uno.hace(suma('Sopa'));
    await uno.hace(suma('Tacos'));
    await cuestaAhora('Sopa', 19_900n);
    expect(await uno.intenta(PEDIR, 'pedir-1')).toBe('subio');
    expect(await enviados(cuentaId)).toEqual([['Agua', true]]);
    const { lineas } = await uno.mira();
    const [sopa] = lineas.filter(({ nombre }) => nombre === 'Sopa');
    expect(sopa).toMatchObject({ precio: 19_900, antes: 9633, ronda: null });

    // Ya lo vio: con la misma clave, porque la primera vez no se hizo nada. Subió otra vez en medio: tampoco.
    const visto = { [sopa?.id ?? '']: 19_900 };
    await cuestaAhora('Sopa', 19_901n);
    expect(await uno.intenta({ ...PEDIR, visto }, 'pedir-1')).toBe('subio');
    await cuestaAhora('Sopa', 19_900n);
    const mesa = await uno.hace({ ...PEDIR, visto }, 'pedir-1');
    expect(mesa.lineas.map(({ nombre, precio, ronda }) => [nombre, precio, ronda !== null])).toEqual([
      ['Agua', 5899, true],
      ['Sopa', 19_900, true],
      ['Tacos', 17_201, true],
    ]);
  });

  it('decir que vio otro precio no lo cambia: se cobra el de la carta', async () => {
    await abrir(1);
    const uno = await s.sentado(1);
    const { lineas } = await uno.hace(suma('Sopa'));
    const visto = { [lineas[0]?.id ?? '']: 999_999 };
    expect((await uno.hace({ ...PEDIR, visto })).lineas).toMatchObject([{ precio: 9633 }]);
  });

  it('si bajó, sale al de ahora', async () => {
    await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    await cuestaAhora('Sopa', 5000n);
    expect((await uno.hace(PEDIR)).lineas).toMatchObject([{ precio: 5000, antes: null }]);
  });
});
