import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import { verRegistros } from '../registros/ver-registros.ts';
import { fijarAvisos, verAvisos } from './configurar.ts';

afterAll(cerrarDb);

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
});

type Cambio = (typeof fijarAvisos.entrada)['_input'];
const ver = () => s.como('Mesera').hace(verAvisos, {});
const fijar = (cambio: Cambio) => s.como('Gerente').hace(fijarAvisos, cambio);
const rastros = async () =>
  (
    await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'avisos.fijar_ajustes')
      .orderBy('id')
      .execute()
  ).map(({ payload }) => payload);

describe('avisos y sonido', () => {
  it('cambia lo que se manda y deja lo demás', async () => {
    const antes = await ver();
    expect(antes).toMatchObject({ reglas: { llama: { a: 'mesero', sube: 2 } }, vozElegida: false });
    await fijar({ reglas: { llama: { a: 'caja', sube: 0 } } });
    await fijar({ voz: { familia: 'lanzamiento' } });
    const quedo = await fijar({ voz: { aMano: { pin: 'sndTap', toque: 'inventado' } } });
    expect(quedo).toEqual({
      reglas: { ...antes.reglas, llama: { a: 'caja', sube: 0 } },
      voz: { familia: 'lanzamiento', aMano: { pin: 'sndTap', toque: 'inventado' }, portal: false },
      vozElegida: true,
    });
    expect(await ver()).toEqual(quedo);
  });

  it('dos cambiando a la vez dos sonidos, o a quién se avisa y en cuánto sube: quedan los dos', async () => {
    await fijar({ voz: { aMano: { toque: 'gota' } } });
    await Promise.all([
      fijar({ voz: { pon: { cobro: 'coin' } } }),
      fijar({ voz: { pon: { error: 'cierre', toque: null } } }),
      fijar({ reglas: { cuenta: { a: 'meseros' } } }),
      fijar({ reglas: { cuenta: { sube: 10 } } }),
    ]);
    expect(await ver()).toMatchObject({ reglas: { cuenta: { a: 'meseros', sube: 10 } } });
    expect((await ver()).voz.aMano).toEqual({ cobro: 'coin', error: 'cierre' });
  });

  it('sueltos tampoco caben más de los que se pueden leer después: dice que no y no se pierde ninguno', async () => {
    const muchos = (de: string) => Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`${de}${String(i)}`, 'gota']));
    await fijar({ voz: { pon: muchos('uno') } });
    const pedido = { voz: { pon: muchos('dos') } };
    expect(await s.como('Gerente').intenta(fijarAvisos, pedido)).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    expect((await ver()).voz.aMano).toEqual(muchos('uno'));
  });

  it('prender el teléfono del cliente no elige con qué suena el negocio', async () => {
    expect(await fijar({ voz: { portal: true } })).toMatchObject({ voz: { portal: true }, vozElegida: false });
    expect(await fijar({ reglas: { corte: { a: 'nadie' } } })).toMatchObject({ voz: { portal: true }, vozElegida: false });
    const quedo = await fijar({ voz: { familia: 'cine' }, soloSiNadieEligio: true });
    expect(quedo).toMatchObject({ voz: { familia: 'cine', portal: true }, vozElegida: true });
    expect(await ver()).toEqual(quedo);
  });

  it('la lista a mano llega entera, y gana la última', async () => {
    await fijar({ voz: { aMano: { toque: 'gota', cobro: 'coin' } } });
    expect((await fijar({ voz: { aMano: { cobro: 'cierre' } } })).voz.aMano).toEqual({ cobro: 'cierre' });
    expect((await fijar({ voz: { aMano: {} } })).voz.aMano).toEqual({});
  });

  it('dos cambiando a la vez otra cosa: quedan las dos', async () => {
    await Promise.all([
      fijar({ reglas: { cuenta: { a: 'meseros', sube: 10 } } }),
      fijar({ reglas: { corte: { a: 'nadie', sube: 0 } } }),
      fijar({ voz: { familia: 'cine' } }),
    ]);
    expect(await ver()).toMatchObject({
      reglas: { cuenta: { a: 'meseros', sube: 10 }, corte: { a: 'nadie', sube: 0 } },
      voz: { familia: 'cine' },
    });
  });

  it('un aparato sube la voz que ya tenía sólo si nadie del negocio ha elegido', async () => {
    const subir = (familia: string) => fijar({ voz: { familia }, soloSiNadieEligio: true });
    await fijar({ reglas: { lista: { a: 'nadie', sube: 0 } } });
    expect((await subir('cine')).voz.familia).toBe('cine');
    expect((await subir('soundLab')).voz.familia).toBe('cine');
    expect((await fijar({ voz: { familia: 'soundLab' } })).voz.familia).toBe('soundLab');
  });

  it('sólo gerencia los cambia; en el rastro queda sólo lo distinto, también si es el sonido del PIN', async () => {
    const pedido = { voz: { aMano: { pin: 'gota' } } };
    expect(await s.como('Mesera').intenta(fijarAvisos, pedido)).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    await fijar({ voz: { aMano: { toque: 'gota' } } });
    await fijar({ voz: { aMano: { toque: 'gota', pin: 'sndTap' } }, reglas: { llama: { a: 'nadie', sube: 0 } } });
    expect((await rastros()).at(-1)).toMatchObject({
      reglas: [{ aviso: 'llama', antes: { a: 'mesero', sube: 2 }, despues: { a: 'nadie', sube: 0 } }],
      familia: null,
      portal: null,
      sonidos: [{ momento: 'pin', antes: null, despues: 'sndTap' }],
    });
    const vistos = await s.como('Gerente').hace(verRegistros, {});
    expect('hechos' in vistos && vistos.hechos.map(({ dice }) => dice)).toEqual(
      expect.arrayContaining(['cambió a quién se le avisa', 'cambió cómo suena el negocio']),
    );
  });

  it('repetir el mismo intento no lo vuelve a hacer', async () => {
    const gerente = s.como('Gerente', { clave: 'intento-del-aparato-1' });
    await gerente.hace(fijarAvisos, { voz: { familia: 'cine' } });
    await fijar({ voz: { familia: 'seda' } });
    await gerente.hace(fijarAvisos, { voz: { familia: 'cine' } });
    expect((await ver()).voz.familia).toBe('seda');
  });

  it('el teléfono del cliente suena sólo si se prende', async () => {
    const telefono = await s.sentado(1);
    await fijar({ voz: { familia: 'cine', aMano: { toque: 'gota' } } });
    const callada = await telefono.carta();
    expect(callada.suena).toBeNull();
    await fijar({ voz: { portal: true } });
    const suena = await telefono.carta();
    expect(suena.suena).toEqual({ familia: 'cine', aMano: { toque: 'gota' } });
    expect(suena.version).not.toBe(callada.version);
  });
});
