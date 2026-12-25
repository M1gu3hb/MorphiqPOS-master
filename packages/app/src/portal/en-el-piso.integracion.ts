import type { MesaDelSalon } from '@morphiqpos/contracts';
import { cerrarDb, conTransaccion, obtenerDb, repoRenglones } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { verCocina } from '../cocina/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { unirMesas } from '../mesas/unir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { regla } from '../pruebas/atender.ts';
import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { atenderMesa } from './atender.ts';
import { mandarLoQuePidieron } from './mandar.ts';

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
});
afterAll(cerrarDb);

const mesera = () => s.como('Mesera');
const abrir = async (mesa: number) =>
  (await mesera().hace(abrirMesa, { mesaId: s.mesa(mesa), personas: 2 })).cuentaId;
const laMesa = async (numero: number): Promise<MesaDelSalon> => {
  const mesa = (await mesera().hace(verSalon, {})).mesas.find((una) => una.numero === numero);
  if (mesa === undefined) throw new Error(`No hay mesa ${String(numero)}.`);
  return mesa;
};
const llamada = async (numero: number) => (await laMesa(numero)).llamada ?? null;
const suma = (platillo: string, mas = {}) => ({
  que: 'sumar',
  platillo: s.platillo(platillo),
  cantidad: 1,
  ...mas,
});
const PEDIR = { que: 'pedir' };
const enLaBase = (cuentaId: string) =>
  conTransaccion((tx) => repoRenglones.leerRenglones(tx, s.negocio.organizacionId, cuentaId));
const enviados = async (cuentaId: string) =>
  (await enLaBase(cuentaId)).filter(({ enviado }) => enviado).map(({ nombre }) => nombre);
/** Lo que el mesero vio en el aviso de esa mesa. */
const loQueVe = async (numero: number) =>
  ((await llamada(numero))?.renglones ?? []).map(({ renglonId, cantidad }) => ({ renglonId, cantidad }));
const agotar = (platillo: string) =>
  obtenerDb()
    .updateTable('productos')
    .set({ agotado_hasta: new Date(Date.now() + 3_600_000) })
    .where('id', '=', s.platillo(platillo))
    .execute();

describe('la mesa que pide se nota en el mapa', () => {
  it('sin nada que atender no dice nada, y con el portal apagado tampoco', async () => {
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    expect(await llamada(1)).toBeNull();
    await uno.hace(PEDIR);
    expect(await llamada(1)).not.toBeNull();
    expect(await llamada(2)).toBeNull();
    await s.ajustar({ encendido: false });
    expect(await llamada(1)).toBeNull();
  });

  it('trae quién pidió, qué, su alergia y si la mesa está sin abrir', async () => {
    const [uno, otro] = [await s.sentado(1), await s.sentado(1)];
    await uno.hace({ que: 'nombre', nombre: 'Rocío' });
    await uno.hace({ que: 'alergia', texto: 'nuez' });
    await uno.hace(suma('Sopa', { cantidad: 2, nota: 'tibia' }));
    const { gente, rondas } = await otro.hace(PEDIR);
    await otro.hace(suma('Agua'));
    await agotar('Sopa');
    const vista = await llamada(1);
    expect(vista).toMatchObject({
      motivo: 'pedido',
      sinAbrir: true,
      meseroId: null,
      comensales: [
        { id: gente[0]?.id, numero: 1, nombre: 'Rocío', silla: 0, alergia: 'nuez' },
        { id: gente[1]?.id, numero: 2, nombre: 'Teléfono 2', silla: 2, alergia: null },
      ],
      renglones: [
        { nombre: 'Sopa', cantidad: 2, nota: 'tibia', de: gente[0]?.id, ronda: rondas[0]?.id, agotado: true },
      ],
    });
    expect(new Date(vista?.desde ?? '').getTime()).toBe(rondas[0]?.pidio);

    // Ya abierta, lo mismo, con quien la atiende.
    await abrir(1);
    expect(await llamada(1)).toMatchObject({
      sinAbrir: false,
      meseroId: s.empleo('Mesera'),
      renglones: [{ renglonId: vista?.renglones[0]?.renglonId, nota: 'Alergia: nuez. tibia' }],
    });
  });

  it('llamar también se nota, y dejar de llamar la calma', async () => {
    const uno = await s.sentado(1);
    await uno.hace({ que: 'llamar', si: true });
    expect(await llamada(1)).toMatchObject({ motivo: 'mesero', renglones: [] });
    await uno.hace({ que: 'llamar', si: false });
    expect(await llamada(1)).toBeNull();
  });

  it('lo que se venció en una mesa sin abrir ya no llama', async () => {
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    await uno.hace(PEDIR);
    await uno.hace({ que: 'llamar', si: true });
    await s.pasan(16);
    expect(await llamada(1)).toBeNull();
  });

  it('en la principal de un grupo, y sólo ahí', async () => {
    await abrir(1);
    const uno = await s.sentado(2);
    await uno.hace(suma('Sopa'));
    await uno.hace(PEDIR);
    await mesera().hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    expect(await llamada(1)).not.toBeNull();
    expect(await llamada(2)).toBeNull();
  });
});

describe('mandar lo que pidieron', () => {
  it('manda ésos y sólo ésos; los demás siguen esperando y la mesa sigue llamando', async () => {
    const cuentaId = await abrir(1);
    await mesera().hace(guardarRenglones, {
      cuentaId,
      agregar: [{ productoId: s.platillo('Dulces'), cantidad: 1 }],
    });
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    await uno.hace(suma('Tacos'));
    await uno.hace(PEDIR);
    const [sopa, tacos] = await loQueVe(1);
    const quedo = await mesera().hace(mandarLoQuePidieron, {
      mesaId: s.mesa(1),
      renglones: sopa === undefined ? [] : [sopa],
    });
    expect(quedo).toMatchObject({ ronda: 1, piezas: 1, cuenta: { id: cuentaId } });
    expect(await enviados(cuentaId)).toEqual(['Sopa']);
    expect((await llamada(1))?.renglones).toMatchObject([{ nombre: 'Tacos' }]);
    expect((await uno.mira()).rondas).toMatchObject([{ fase: 'recibido' }]);

    await mesera().hace(mandarLoQuePidieron, {
      mesaId: s.mesa(1),
      renglones: tacos === undefined ? [] : [tacos],
    });
    expect(await llamada(1)).toBeNull();
    // Lo que el mesero tenía a medias sigue siendo suyo.
    expect(await enviados(cuentaId)).toEqual(['Sopa', 'Tacos']);
    const { comandas } = await s.como('Cocinero').hace(verCocina, {});
    expect(comandas).toHaveLength(2);
  });

  it('sin abrir: abrirla y mandar es una sola operación', async () => {
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    await uno.hace(PEDIR);
    const renglones = await loQueVe(1);
    const mandar = { mesaId: s.mesa(1), renglones };
    expect(await mesera().intenta(mandarLoQuePidieron, mandar)).toMatchObject(regla('CARRITO_SIN_CUENTA'));
    const mal = renglones.map((uno_) => ({ ...uno_, cantidad: 3 }));
    expect(
      await mesera().intenta(mandarLoQuePidieron, { mesaId: s.mesa(1), renglones: mal, abrirPara: 2 }),
    ).toMatchObject({ ok: false, error: { codigo: 'CONFLICTO_ESTADO' } });
    expect((await laMesa(1)).cuentaId).toBeNull();

    const { cuenta } = await mesera().hace(mandarLoQuePidieron, { ...mandar, abrirPara: 3 });
    expect(cuenta).toMatchObject({ personas: 3, atiende: 'Mesera', renglones: [{ enviado: true }] });
    expect((await laMesa(1)).cuentaId).toBe(cuenta.id);
    expect((await uno.mira()).rondas).toMatchObject([{ fase: 'recibido' }]);
  });

  it('si ya la abrió otra persona, se manda igual', async () => {
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    await uno.hace(PEDIR);
    const renglones = await loQueVe(1);
    const cuentaId = await abrir(1);
    const { cuenta } = await s
      .como('Gerente')
      .hace(mandarLoQuePidieron, { mesaId: s.mesa(1), renglones, abrirPara: 5 });
    expect(cuenta).toMatchObject({ id: cuentaId, personas: 2 });
    expect(await enviados(cuentaId)).toEqual(['Sopa']);
  });

  it('dos personas a la vez: sale una, y a la otra se le dice quién y cuándo', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    await uno.hace(PEDIR);
    const mandar = { mesaId: s.mesa(1), renglones: await loQueVe(1) };
    const respuestas = await Promise.all(
      (['Mesera', 'Gerente'] as const).map((quien) => s.como(quien).intenta(mandarLoQuePidieron, mandar)),
    );
    expect(respuestas.filter(({ ok }) => ok)).toHaveLength(1);
    const perdio = respuestas.find(({ ok }) => !ok);
    expect(perdio).toMatchObject(regla('PEDIDO_YA_SALIO'));
    const { error } = perdio as unknown as { error: { mensaje: string; datos: { cuando: string } } };
    expect(error.mensaje).toMatch(/^Ya lo mandó (Mesera|Gerente)\.$/);
    expect(Date.now() - new Date(error.datos.cuando).getTime()).toBeLessThan(60_000);
    expect((await s.como('Cocinero').hace(verCocina, {})).comandas).toHaveLength(1);
    expect(await enviados(cuentaId)).toEqual(['Sopa']);
  });

  it('si el mesero lo cambió o lo quitó en medio, no se manda lo que ya no es', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa', { cantidad: 2 }));
    await uno.hace(suma('Agua'));
    await uno.hace(PEDIR);
    const renglones = await loQueVe(1);
    const [sopa] = await enLaBase(cuentaId);
    const conflicto = { ok: false, error: { codigo: 'CONFLICTO_ESTADO' } };
    const mandar = () => mesera().intenta(mandarLoQuePidieron, { mesaId: s.mesa(1), renglones });
    await mesera().hace(guardarRenglones, {
      cuentaId,
      cambiar: [{ lineaId: sopa?.id ?? '', cantidad: 1 }],
    });
    expect(await mandar()).toMatchObject(conflicto);
    await mesera().hace(guardarRenglones, { cuentaId, quitar: [sopa?.id ?? ''] });
    expect(await mandar()).toMatchObject(conflicto);
    expect(await enviados(cuentaId)).toEqual([]);
  });

  it('lo que se agotó no se manda, y se dice qué', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    await uno.hace(suma('Agua'));
    await uno.hace(PEDIR);
    await agotar('Sopa');
    const vista = (await llamada(1))?.renglones ?? [];
    expect(vista.map(({ nombre, agotado }) => [nombre, agotado])).toEqual([
      ['Sopa', true],
      ['Agua', false],
    ]);
    const renglones = await loQueVe(1);
    expect(
      await mesera().intenta(mandarLoQuePidieron, { mesaId: s.mesa(1), renglones }),
    ).toMatchObject({
      ...regla('PRODUCTO_AGOTADO'),
      error: { mensaje: 'Se agotó: Sopa. Quítalo o cámbialo antes de mandar.' },
    });
    expect(await enviados(cuentaId)).toEqual([]);
    await mesera().hace(mandarLoQuePidieron, { mesaId: s.mesa(1), renglones: renglones.slice(1) });
    expect(await enviados(cuentaId)).toEqual(['Agua']);
  });

  it('un renglón de otra mesa no se manda desde ésta', async () => {
    await abrir(1);
    const cuentaDos = await abrir(2);
    const uno = await s.sentado(2);
    await uno.hace(suma('Sopa'));
    await uno.hace(PEDIR);
    const renglones = await loQueVe(2);
    expect(
      await mesera().intenta(mandarLoQuePidieron, { mesaId: s.mesa(1), renglones }),
    ).toMatchObject({ ok: false, error: { codigo: 'CONFLICTO_ESTADO' } });
    expect(await enviados(cuentaDos)).toEqual([]);
  });
});

describe('lo que nadie ha visto no se va con lo del mesero', () => {
  it('su «Enviar» manda lo suyo; lo del teléfono, hasta que lo atiende', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    await uno.hace(PEDIR);
    await mesera().hace(guardarRenglones, {
      cuentaId,
      agregar: [{ productoId: s.platillo('Tacos'), cantidad: 1 }],
    });
    await mesera().hace(enviarACocina, { cuentaId });
    expect(await enviados(cuentaId)).toEqual(['Tacos']);

    const vista = await llamada(1);
    await mesera().hace(atenderMesa, { mesaId: s.mesa(1), hasta: vista?.hasta ?? '' });
    expect(await llamada(1)).toBeNull();
    // Atender no manda nada: sigue en su orden, por enviar, y ahora sí se va con lo demás.
    expect(await enviados(cuentaId)).toEqual(['Tacos']);
    await mesera().hace(enviarACocina, { cuentaId });
    expect(await enviados(cuentaId)).toEqual(['Sopa', 'Tacos']);
  });

  it('con el portal apagado a medio servicio, se va con lo demás', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    await uno.hace(PEDIR);
    await s.ajustar({ encendido: false });
    await mesera().hace(enviarACocina, { cuentaId });
    expect(await enviados(cuentaId)).toEqual(['Sopa']);
  });
});

describe('ya fui', () => {
  it('calma lo que se vio; si entró otra cosa después, sigue', async () => {
    await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace({ que: 'llamar', si: true });
    const vista = await llamada(1);
    await uno.hace(suma('Sopa'));
    await uno.hace(PEDIR);
    const atender = { mesaId: s.mesa(1), hasta: vista?.hasta ?? '' };
    await mesera().hace(atenderMesa, atender);
    expect(await llamada(1)).toMatchObject({ motivo: 'pedido', renglones: [{ nombre: 'Sopa' }] });
    expect((await uno.mira()).llama).toBeNull();
    // Repetirlo no hace nada.
    await mesera().hace(atenderMesa, atender);
    expect(await llamada(1)).toMatchObject({ motivo: 'pedido' });

    const otra = await llamada(1);
    await mesera().hace(atenderMesa, { mesaId: s.mesa(1), hasta: otra?.hasta ?? '' });
    expect(await llamada(1)).toBeNull();
    await uno.hace({ que: 'llamar', si: true });
    expect(await llamada(1)).toMatchObject({ motivo: 'mesero', renglones: [] });
  });

  it('no se puede atender lo que todavía no pasa', async () => {
    await abrir(1);
    const uno = await s.sentado(1);
    const manana = new Date(Date.now() + 86_400_000).toISOString();
    await mesera().hace(atenderMesa, { mesaId: s.mesa(1), hasta: manana });
    await uno.hace(suma('Sopa'));
    await uno.hace(PEDIR);
    expect(await llamada(1)).toMatchObject({ motivo: 'pedido' });
  });

  it('en una mesa sin gente en el portal no pasa nada', async () => {
    await abrir(1);
    const hasta = new Date().toISOString();
    expect(await mesera().hace(atenderMesa, { mesaId: s.mesa(1), hasta })).toEqual({
      mesaId: s.mesa(1),
    });
  });
});

describe('la cuenta del mesero', () => {
  it('dice de quién es cada renglón, quiénes son y qué propina eligieron', async () => {
    const cuentaId = await abrir(1);
    await mesera().hace(guardarRenglones, {
      cuentaId,
      agregar: [{ productoId: s.platillo('Tacos'), cantidad: 1 }],
    });
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    const { yo, rondas } = await uno.hace(PEDIR);
    const cuenta = await mesera().hace(verCuenta, { cuentaId });
    expect(cuenta.comensales).toMatchObject([{ id: yo, nombre: 'Teléfono 1' }]);
    expect(cuenta.propinaElegida).toBeNull();
    expect(cuenta.renglones.map(({ portal }) => portal)).toMatchObject([
      null,
      { de: yo, ronda: rondas[0]?.id, agotado: false },
    ]);

    await uno.hace({ que: 'cuenta', propina: { modo: 'monto', valor: 5000 } });
    expect((await mesera().hace(verCuenta, { cuentaId })).propinaElegida).toEqual({
      modo: 'monto',
      valor: 5000,
    });
    // Si vuelven a pedir, ya no la están pidiendo.
    await uno.hace(suma('Agua'));
    await uno.hace(PEDIR);
    expect((await mesera().hace(verCuenta, { cuentaId })).propinaElegida).toBeNull();
  });
});

describe('el teléfono se entera de lo que cambió el mesero', () => {
  it('lo que corrige o cancela se dice; lo suyo propio, no; y sin nada, que se quitó todo', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa', { cantidad: 2 }));
    await uno.hace(suma('Agua'));
    await uno.hace(PEDIR);
    await mesera().hace(guardarRenglones, {
      cuentaId,
      agregar: [{ productoId: s.platillo('Tacos'), cantidad: 1 }],
    });
    expect((await uno.mira()).dice).toBeNull();
    const [sopa, agua, tacos] = await enLaBase(cuentaId);
    // Sin cambiar nada, no hay nada que decir.
    await mesera().hace(guardarRenglones, {
      cuentaId,
      cambiar: [{ lineaId: sopa?.id ?? '', cantidad: 2, nota: null }],
      quitar: [tacos?.id ?? ''],
    });
    expect((await uno.mira()).dice).toBeNull();
    await mesera().hace(guardarRenglones, {
      cuentaId,
      cambiar: [{ lineaId: sopa?.id ?? '', cantidad: 1 }],
    });
    expect((await uno.mira()).dice).toMatchObject({ que: 'cambio' });
    await uno.hace(suma('Tacos'));
    expect((await uno.mira()).dice).toBeNull();
    await mesera().hace(guardarRenglones, { cuentaId, quitar: [agua?.id ?? ''] });
    expect((await uno.mira()).dice).toMatchObject({ que: 'cambio' });
    await mesera().hace(cancelarRenglon, { cuentaId, lineaId: sopa?.id ?? '', motivo: 'Ya no' });
    expect(await uno.mira()).toMatchObject({ dice: { que: 'vacio' }, rondas: [] });
  });
});
