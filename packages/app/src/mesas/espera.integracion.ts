import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { regla } from '../pruebas/atender.ts';
import { mientrasGuarda } from '../pruebas/cruce.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { cobrar } from '../venta/cobrar.ts';
import { abrirMesa } from './abrir.ts';
import { anotarEnEspera, quitarDeEspera, regresarALaEspera, sentarDeEspera, verEspera } from './espera.ts';
import { cambiarDeMesa } from './mover.ts';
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

  describe('deshacer haberlos sentado, de una vez', () => {
    const regresar = (id: string, senas: OtrasSenas = {}) => s.como('Mesera', senas).intenta(regresarALaEspera, { id });
    const mesaDe = async (numero: number) => (await mesera().hace(verSalon, {})).mesas.find((mesa) => mesa.numero === numero);
    const cuentaDe = (id: string) =>
      obtenerDb().selectFrom('ordenes').select(['estado', 'mesa_id']).where('id', '=', id).executeTakeFirstOrThrow();
    const pideSopa = async (cuentaId: string) => {
      await mesera().hace(guardarRenglones, { cuentaId, agregar: [{ productoId: s.platillo('Sopa'), cantidad: 1 }] });
      await mesera().hace(enviarACocina, { cuentaId });
    };
    const sentada = async (id: string, mesa: number) => mesera().hace(sentarDeEspera, { id, mesaId: s.mesa(mesa) });

    it('la mesa queda libre y vuelven a su lugar; repetirlo da lo mismo', async () => {
      const lola = await anotar('Lola', 2, new Date(Date.now() - 60_000));
      await anotar('Paz');
      const { cuentaId } = await sentada(lola, 1);
      expect(await regresar(lola)).toMatchObject({ ok: true, datos: { id: lola } });
      expect(await esperan()).toEqual(['Lola', 'Paz']);
      expect(await mesaDe(1)).toMatchObject({ estado: 'libre', cuentaId: null, personas: 0 });
      expect(await cuentaDe(cuentaId)).toMatchObject({ estado: 'cancelada' });
      expect(await guardada(lola)).toMatchObject({ estado: 'esperando', mesa_id: null, orden_id: null, sentada_en: null });
      // Mientras, sentaron ahí a otros: repetirlo no los levanta.
      await mesera().hace(abrirMesa, { mesaId: s.mesa(1), personas: 3 });
      expect(await regresar(lola)).toMatchObject({ ok: true });
      expect(await mesaDe(1)).toMatchObject({ personas: 3 });
      expect(await sentar(lola, 2)).toMatchObject({ ok: true });
    });

    it('todo o nada: si no se pudo guardar, siguen sentados en su mesa', async () => {
      const lola = await anotar('Lola');
      const { cuentaId } = await sentada(lola, 1);
      const seCae = () => Promise.reject(new Error('Se fue la luz'));
      expect(await regresar(lola, { antesDeGuardar: seCae })).toMatchObject({ ok: false });
      expect(await esperan()).toEqual([]);
      expect(await mesaDe(1)).toMatchObject({ cuentaId, personas: 2 });
    });

    it('si su mesa ya se había soltado, o la cambiaron de mesa, también vuelven', async () => {
      const lola = await anotar('Lola');
      await sentada(lola, 1);
      await mesera().hace(liberarMesa, { mesaId: s.mesa(1) });
      await mesera().hace(abrirMesa, { mesaId: s.mesa(1), personas: 3 });
      expect(await regresar(lola)).toMatchObject({ ok: true });
      expect(await mesaDe(1)).toMatchObject({ personas: 3 });
      const { cuentaId } = await sentada(lola, 2);
      await mesera().hace(cambiarDeMesa, { cuentaId, mesaId: s.mesa(3) });
      expect(await regresar(lola)).toMatchObject({ ok: true });
      expect(await mesaDe(3)).toMatchObject({ estado: 'libre', cuentaId: null });
      expect(await esperan()).toEqual(['Lola']);
    });

    it('con algo pedido no: sigue su mesa como estaba', async () => {
      const lola = await anotar('Lola');
      const { cuentaId } = await sentada(lola, 1);
      await pideSopa(cuentaId);
      expect(await regresar(lola)).toMatchObject(regla('MESA_NO_LIBERABLE'));
      expect(await esperan()).toEqual([]);
      expect(await mesaDe(1)).toMatchObject({ cuentaId });
    });

    it('a quien ya pagó, ya se fue o se juntó con otra mesa no se le regresa', async () => {
      const [lola, paz, ana] = [await anotar('Lola'), await anotar('Paz'), await anotar('Ana')];
      const { cuentaId } = await sentada(lola, 1);
      await pideSopa(cuentaId);
      await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
      const pagos = [{ metodo: 'efectivo' as const, montoCentavos: 9_633 }];
      await s.como('Cajero', { aparato: 'caja' }).hace(cobrar, { cuentaId, totalCentavos: 9_633, pagos });
      expect(await regresar(lola)).toMatchObject(YA_NO);
      await mesera().hace(quitarDeEspera, { id: paz });
      expect(await regresar(paz)).toMatchObject(YA_NO);
      await mesera().hace(abrirMesa, { mesaId: s.mesa(2), personas: 2 });
      await sentada(ana, 3);
      await mesera().hace(unirMesas, { mesas: [s.mesa(2), s.mesa(3)] });
      expect(await regresar(ana)).toMatchObject({ ok: false });
      expect(await mesaDe(2)).toMatchObject({ estado: expect.not.stringMatching(/libre/) });
      expect(await regresar(randomUUID())).toMatchObject(YA_NO);
      expect(await s.como('Cocinero').intenta(regresarALaEspera, { id: ana })).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
      expect(await s.como('Dueña', { aparato: 'alla' }).intenta(regresarALaEspera, { id: ana })).toMatchObject(YA_NO);
    });

    it('dos aparatos deshaciéndolo, o uno sentándolos y otro no: nunca quedan a medias', async () => {
      const lola = await anotar('Lola');
      await sentada(lola, 1);
      const dos = await Promise.all([regresar(lola), regresar(lola)]);
      expect(dos).toMatchObject([{ ok: true }, { ok: true }]);
      expect(await esperan()).toEqual(['Lola']);
      await sentada(lola, 1);
      await Promise.all([regresar(lola), sentar(lola, 2)]);
      const { estado, orden_id: suya } = await guardada(lola);
      const ocupadas = (await mesera().hace(verSalon, {})).mesas.filter((mesa) => mesa.cuentaId !== null);
      expect(ocupadas.map(({ cuentaId }) => cuentaId)).toEqual(estado === 'sentado' ? [suya] : []);
    });

    it('si los estaban sentando en ese momento, también se deshace', async () => {
      const lola = await anotar('Lola');
      const [sentados, vuelven] = await mientrasGuarda(
        (antesDeGuardar) => s.como('Mesera', { antesDeGuardar }).intenta(sentarDeEspera, { id: lola, mesaId: s.mesa(1) }),
        () => regresar(lola),
      );
      expect([sentados, vuelven]).toMatchObject([{ ok: true }, { ok: true }]);
      expect(await esperan()).toEqual(['Lola']);
      expect(await mesaDe(1)).toMatchObject({ estado: 'libre', cuentaId: null });
    });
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
