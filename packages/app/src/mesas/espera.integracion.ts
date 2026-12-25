import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { abrirMesa } from './abrir.ts';
import { anotarEnEspera, quitarDeEspera, sentarDeEspera, verEspera } from './espera.ts';
import { reservarMesa } from './reservas.ts';
import { liberarMesa, mesaPorLimpiar } from './soltar.ts';
import { unirMesas } from './unir.ts';

afterAll(cerrarDb);

const DIA_MS = 24 * 60 * 60_000;
const YA_NO = regla('GRUPO_YA_NO_ESPERA');

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});

const mesera = () => s.como('Mesera');
const anotar = async (nombre: string, personas = 2, ahora?: Date) =>
  (await s.como('Mesera', ahora && { ahora }).hace(anotarEnEspera, { nombre, personas })).id;
const esperan = async () => (await mesera().hace(verEspera, {})).grupos.map(({ nombre }) => nombre);
const sentar = (id: string, mesa: number) => mesera().intenta(sentarDeEspera, { id, mesaId: s.mesa(mesa) });
const guardada = (id: string) =>
  obtenerDb().selectFrom('lista_espera').selectAll().where('id', '=', id).executeTakeFirstOrThrow();

describe('la lista de espera', () => {
  it('por orden de llegada, con su hora y la del servidor', async () => {
    const hace = (minutos: number) => new Date(Date.now() - minutos * 60_000);
    await anotar('  Familia Ruiz ', 4, hace(3));
    await anotar('Lola', 2, hace(1));
    const { grupos, ahora } = await mesera().hace(verEspera, {});
    expect(grupos).toMatchObject([
      { nombre: 'Familia Ruiz', personas: 4 },
      { nombre: 'Lola', personas: 2 },
    ]);
    const lleva = Date.parse(ahora) - Date.parse(grupos[0]?.llego ?? '');
    expect(lleva).toBeGreaterThanOrEqual(3 * 60_000);
    expect(lleva).toBeLessThan(4 * 60_000);
  });

  it('al sentarlos se abre la mesa a su nombre y salen de la lista', async () => {
    const id = await anotar('Lola', 3);
    const { cuentaId, mesaId } = await mesera().hace(sentarDeEspera, { id, mesaId: s.mesa(1) });
    expect(await esperan()).toEqual([]);
    const { mesas } = await mesera().hace(verSalon, {});
    expect(mesas.find((mesa) => mesa.numero === 1)).toMatchObject({
      id: mesaId,
      cuentaId,
      personas: 3,
      estado: 'esperando_orden',
      atiende: 'Mesera',
    });
    expect(await guardada(id)).toMatchObject({ estado: 'sentado', mesa_id: mesaId, orden_id: cuentaId });
    const cuenta = await obtenerDb().selectFrom('ordenes').select('cliente_nombre').where('id', '=', cuentaId).executeTakeFirst();
    expect(cuenta?.cliente_nombre).toBe('Lola');
  });

  it('en una mesa que no está libre no se sienta nadie, y siguen esperando', async () => {
    const id = await anotar('Lola');
    await mesera().hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    await mesera().hace(mesaPorLimpiar, { mesaId: s.mesa(2) });
    await mesera().hace(reservarMesa, { mesaId: s.mesa(3), hora: '21:00', nombre: 'Paz', personas: 2 });
    expect(await sentar(id, 1)).toMatchObject(regla('MESA_YA_ABIERTA'));
    expect(await sentar(id, 2)).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    expect(await sentar(id, 3)).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    expect(await esperan()).toEqual(['Lola']);
    // La vacía que se sumó a otra tampoco está libre.
    await mesera().hace(unirMesas, { mesas: [s.mesa(1), s.mesa(4)] });
    expect(await sentar(id, 4)).toMatchObject(regla('MESA_YA_ABIERTA'));
  });

  it('dos aparatos sentando al mismo grupo: uno lo logra y la otra mesa sigue libre', async () => {
    const id = await anotar('Lola');
    const intentos = await Promise.all([sentar(id, 1), sentar(id, 2)]);
    expect(intentos.filter((uno) => uno.ok)).toHaveLength(1);
    expect(intentos.find((uno) => !uno.ok)).toMatchObject(YA_NO);
    const { mesas } = await mesera().hace(verSalon, {});
    expect(mesas.filter((mesa) => mesa.cuentaId !== null)).toHaveLength(1);
  });

  it('si se van se quitan, y si regresan conservan su lugar', async () => {
    const lola = await anotar('Lola', 2, new Date(Date.now() - 60_000));
    await anotar('Paz');
    const quitar = (regresar?: boolean) =>
      mesera().intenta(quitarDeEspera, { id: lola, ...(regresar !== undefined && { regresar }) });
    expect(await quitar()).toMatchObject({ ok: true });
    expect(await quitar()).toMatchObject({ ok: true });
    expect(await esperan()).toEqual(['Paz']);
    expect(await sentar(lola, 1)).toMatchObject(YA_NO);
    await quitar(true);
    expect(await esperan()).toEqual(['Lola', 'Paz']);
    await sentar(lola, 1);
    expect(await quitar()).toMatchObject(YA_NO);
    expect(await quitar(true)).toMatchObject(YA_NO);
  });

  it('se deshace haberlos sentado: al soltar su mesa vuelven a su lugar', async () => {
    const lola = await anotar('Lola', 2, new Date(Date.now() - 60_000));
    await anotar('Paz');
    await sentar(lola, 1);
    await mesera().hace(liberarMesa, { mesaId: s.mesa(1) });
    expect(await esperan()).toEqual(['Paz']);
    await mesera().hace(quitarDeEspera, { id: lola, regresar: true });
    expect(await esperan()).toEqual(['Lola', 'Paz']);
    expect(await guardada(lola)).toMatchObject({ estado: 'esperando', mesa_id: null, orden_id: null });
    expect(await sentar(lola, 2)).toMatchObject({ ok: true });
  });

  it('al que ya se le avisó y se fue, al regresar se le recuerda como avisado', async () => {
    const id = await anotar('Lola');
    await obtenerDb()
      .updateTable('lista_espera')
      .set({ estado: 'avisado', avisada_en: new Date() })
      .where('id', '=', id)
      .execute();
    expect(await esperan()).toEqual(['Lola']);
    await mesera().hace(quitarDeEspera, { id });
    await mesera().hace(quitarDeEspera, { id, regresar: true });
    expect(await guardada(id)).toMatchObject({ estado: 'avisado' });
  });

  it('los de otro día ya no esperan', async () => {
    const id = await anotar('De anoche', 2, new Date(Date.now() - DIA_MS));
    expect(await esperan()).toEqual([]);
    expect(await sentar(id, 1)).toMatchObject(YA_NO);
  });

  it('cada sucursal tiene la suya, y sólo es de quien atiende el piso', async () => {
    const id = await anotar('Lola');
    const alla = s.como('Dueña', { aparato: 'alla' });
    expect((await alla.hace(verEspera, {})).grupos).toEqual([]);
    expect(await alla.intenta(quitarDeEspera, { id })).toMatchObject(YA_NO);
    expect(await alla.intenta(sentarDeEspera, { id, mesaId: s.ajena.mesaId })).toMatchObject(YA_NO);
    expect(await mesera().intenta(quitarDeEspera, { id: randomUUID() })).toMatchObject(YA_NO);
    expect(await s.como('Cocinero').intenta(verEspera, {})).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    expect(await esperan()).toEqual(['Lola']);
  });

  it.each([
    { nombre: 'L', personas: 2 },
    { nombre: 'x'.repeat(41), personas: 2 },
    { nombre: '   ', personas: 2 },
    { nombre: 'Lola', personas: 0 },
    { nombre: 'Lola', personas: 41 },
  ])('no anota %j', async (grupo) => {
    expect(await mesera().intenta(anotarEnEspera, grupo)).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
  });
});
