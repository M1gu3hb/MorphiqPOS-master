import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { atender, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { cobrar } from '../venta/cobrar.ts';
import { abrirCaja } from './abrir.ts';
import { cerrarCaja, reabrirCaja } from './cerrar.ts';
import { moverCaja } from './mover.ts';
import { devolverCaja, traerCaja } from './traer.ts';
import { verCaja } from './ver.ts';

/** La caja que se quedó abierta de ayer, y la que se abre mientras tanto en el mismo aparato. */

let s: Servicio;
const AYER = new Date(Date.now() - 36 * 3_600_000);
const NOMBRES = ['Barra', 'Salón', 'Terraza'];

beforeEach(async () => {
  s = await servicioDePrueba();
  const { organizacionId, sucursalId } = s.negocio;
  await obtenerDb()
    .updateTable('sucursales')
    .set({ cajas_simultaneas: NOMBRES.length })
    .where('id', '=', sucursalId)
    .execute();
  await obtenerDb()
    .insertInto('configuracion')
    .values({
      organizacion_id: organizacionId,
      valores: JSON.stringify({ nombres_de_cajas: NOMBRES, fondo_de_caja_centavos: 200_000 }),
    })
    .execute();
});
afterAll(cerrarDb);

const cajero = (senas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const gerente = (senas = {}) => s.como('Gerente', { aparato: 'piso', ...senas });
const ver = () => cajero().hace(verCaja, {});
const deAyer = async (fondoCentavos = 50_000) =>
  (await cajero({ ahora: AYER }).hace(abrirCaja, { fondoCentavos, lugar: 1 })).cajaId;
const usarSalon = () => cajero().hace(abrirCaja, { fondoCentavos: 200_000, lugar: 2 });
const cobro = (cuentaId: string, mas = {}) => ({
  cuentaId,
  totalCentavos: 9_633,
  pagos: [{ metodo: 'efectivo' as const, montoCentavos: 9_633 }],
  ...mas,
});
const sinDia = (cajaId: string) =>
  obtenerDb()
    .updateTable('sesiones_caja')
    .set({ dia_de_trabajo: null })
    .where('id', '=', cajaId)
    .execute();
const SIN_NADA = { contadoCentavos: 0, fondoDeMananaCentavos: 0, motivo: 'No se sabe' };

describe('la de ayer espera su corte', () => {
  it('no cobra; se usa otra en el mismo aparato, y su corte se hace con la otra abierta', async () => {
    const ayer = await deAyer();
    const { id } = await atender(s, 1, [['Sopa']]);
    expect(await cajero().intenta(cobrar, cobro(id))).toMatchObject(regla('CAJA_PENDIENTE_DE_CORTE'));
    expect(await ver()).toMatchObject({
      caja: { id: ayer, esDeOtroDia: true },
      abiertas: [{ lugar: 1, nombre: 'Barra', abrio: 'Cajero', esDeOtroDia: true, esTuya: true }],
      libres: [
        { lugar: 2, nombre: 'Salón' },
        { lugar: 3, nombre: 'Terraza' },
      ],
      fondoFijoCentavos: 200_000,
    });

    const { cajaId: hoy } = await usarSalon();
    const conDos = await ver();
    expect(conDos.caja).toMatchObject({ id: hoy, nombre: 'Salón', esDeOtroDia: false });
    expect(conDos.abiertas.map((una) => [una.nombre, una.esDeOtroDia, una.esTuya]).sort()).toEqual([
      ['Barra', true, true],
      ['Salón', false, true],
    ]);
    // Pedida a propósito, la de ayer tampoco cobra. Sin pedir ninguna, cobra la de hoy.
    expect(await cajero().intenta(cobrar, cobro(id, { cajaId: ayer }))).toMatchObject(
      regla('CAJA_PENDIENTE_DE_CORTE'),
    );
    await cajero().hace(cobrar, cobro(id));

    const conteo = { contadoCentavos: 50_000, fondoDeMananaCentavos: 50_000 };
    // Con dos en el aparato no se adivina de cuál es el conteo.
    expect(await cajero().intenta(cerrarCaja, conteo)).toMatchObject(regla('CAJA_SIN_ELEGIR'));
    const { caja: cortada } = await cajero().hace(cerrarCaja, { ...conteo, cajaId: ayer });
    expect(cortada).toMatchObject({
      nombre: 'Barra',
      corte: { ventaCentavos: 0 },
      cierre: { esperadoCentavos: 50_000, diferenciaCentavos: 0 },
    });
    expect(await ver()).toMatchObject({
      caja: { id: hoy, corte: { ventaCentavos: 9_633, esperadoCentavos: 209_633 } },
      abiertas: [{ nombre: 'Salón' }],
      libres: [{ nombre: 'Barra', dejadoCentavos: 50_000 }, { nombre: 'Terraza' }],
    });
  });

  it('sigue habiendo una sola del día por aparato, y lo cuida la base', async () => {
    await deAyer();
    const pedir = (lugar: number) => cajero().intenta(abrirCaja, { fondoCentavos: 0, lugar });
    const dos = await Promise.all([pedir(2), pedir(3)]);
    expect(dos.filter((una) => una.ok)).toHaveLength(1);
    expect(dos.find((una) => !una.ok)).toMatchObject(regla('CAJA_YA_ABIERTA'));

    const hoy = await obtenerDb()
      .selectFrom('sesiones_caja')
      .selectAll()
      .where('terminal_id', '=', s.aparatos.caja)
      .where('abierta_en', '>', AYER)
      .executeTakeFirstOrThrow();
    const { id: _id, lugar: _lugar, ...otra } = hoy;
    await expect(
      obtenerDb().insertInto('sesiones_caja').values(otra).execute(),
    ).rejects.toMatchObject({ constraint: 'sesiones_caja_una_abierta_por_terminal' });
  });

  it('abrir otra y cortar la de ayer a la vez: salen las dos', async () => {
    const ayer = await deAyer(0);
    const dos = await Promise.all([
      cajero().intenta(abrirCaja, { fondoCentavos: 0, lugar: 2 }),
      gerente().intenta(cerrarCaja, { ...SIN_NADA, cajaId: ayer }),
    ]);
    expect(dos.map((una) => una.ok)).toEqual([true, true]);
    expect((await ver()).abiertas).toMatchObject([{ nombre: 'Salón' }]);
  });

  it('con una sola caja en la sucursal no hay otra que usar: primero su corte', async () => {
    await obtenerDb()
      .updateTable('sucursales')
      .set({ cajas_simultaneas: 1 })
      .where('id', '=', s.negocio.sucursalId)
      .execute();
    const cajaId = await deAyer();
    expect((await ver()).libres).toEqual([]);
    expect(await cajero().intenta(abrirCaja, { fondoCentavos: 0 })).toMatchObject(
      regla('CAJA_YA_ABIERTA'),
    );
    await cajero().hace(cerrarCaja, { ...SIN_NADA, cajaId });
    await cajero().hace(abrirCaja, { fondoCentavos: 0 });
  });

  it('no estorba: quien no tiene caja cobra en la de hoy, y ella no cobra las mesas que falten', async () => {
    await deAyer();
    const { cajaId: hoy } = await gerente().hace(abrirCaja, { fondoCentavos: 0, lugar: 2 });
    const { id } = await atender(s, 1, [['Sopa']]);
    const enBarra = () => cajero({ aparato: 'barra' });
    await atender(s, 2, [['Sopa']]);
    await enBarra().hace(cobrar, cobro(id));
    expect((await enBarra().hace(verCaja, {})).caja).toMatchObject({ id: hoy });
    // Queda la mesa 2: la de hoy es la última que puede cobrarla, aunque la de ayer siga abierta.
    expect(
      await gerente().intenta(cerrarCaja, { ...SIN_NADA, cajaId: hoy }),
    ).toMatchObject({ error: { datos: { regla: 'TRANSICION_INVALIDA', mesas: '2' } } });
  });

  it('el efectivo que se mueve sin decir de cuál es de la de hoy', async () => {
    const ayer = await deAyer(1_000);
    await usarSalon();
    const retiro = { tipo: 'retiro', montoCentavos: 1_000, motivo: 'A la caja fuerte' } as const;
    expect(await cajero().hace(moverCaja, retiro)).toMatchObject({ nombre: 'Salón' });
    expect(await cajero().hace(moverCaja, { ...retiro, cajaId: ayer })).toMatchObject({
      nombre: 'Barra',
      corte: { esperadoCentavos: 0 },
    });
  });
});

describe('traer y devolver', () => {
  const traer = (cajaId: string) =>
    gerente().hace(traerCaja, { cajaId, aparatoId: s.aparatos.caja });
  const devolver = (cajaId: string, senas = {}) =>
    gerente(senas).intenta(devolverCaja, { cajaId });

  it('regresa al aparato de donde salió, una sola vez y con el mismo permiso', async () => {
    const { cajaId } = await usarSalon();
    expect(await devolver(cajaId, { aparato: 'caja' })).toMatchObject(regla('TRANSICION_INVALIDA'));
    expect((await traer(cajaId)).abiertas).toMatchObject([{ aparato: 'Piso', vieneDe: 'Mostrador' }]);
    expect(await s.como('Cajero').intenta(devolverCaja, { cajaId })).toMatchObject(
      regla('PIN_DE_GERENCIA_REQUERIDO'),
    );
    const dos = await Promise.all([devolver(cajaId), devolver(cajaId)]);
    expect(dos.filter((una) => una.ok)).toHaveLength(1);
    expect(dos.find((una) => !una.ok)).toMatchObject({
      error: { mensaje: 'Esa caja acaba de cambiar de aparato: ahora está en Mostrador.' },
    });
    expect((await ver()).abiertas).toMatchObject([
      { aparato: 'Mostrador', vieneDe: null, abrio: 'Cajero', esTuya: true },
    ]);
  });

  it('si alguien más la movió, o allá ya abrieron otra, se queda donde está', async () => {
    const { cajaId } = await usarSalon();
    await traer(cajaId);
    await gerente({ aparato: 'barra' }).hace(traerCaja, { cajaId, aparatoId: s.aparatos.piso });
    expect(await devolver(cajaId)).toMatchObject(regla('TRANSICION_INVALIDA'));
    // Desde donde está ahora vuelve al último aparato, no al primero.
    expect(await devolver(cajaId, { aparato: 'barra' })).toMatchObject({
      datos: { abiertas: [{ aparato: 'Piso', vieneDe: null }] },
    });

    await gerente({ aparato: 'caja' }).hace(traerCaja, { cajaId, aparatoId: s.aparatos.piso });
    await gerente().hace(abrirCaja, { fondoCentavos: 0, lugar: 3 });
    expect(await devolver(cajaId, { aparato: 'caja' })).toMatchObject(regla('CAJA_YA_ABIERTA'));
    expect((await ver()).caja).toMatchObject({ id: cajaId });
  });

  it('con la de ayer aquí se trae la de hoy; y la de ayer se lleva a donde ya hay una', async () => {
    const ayer = await deAyer();
    const { cajaId: hoy } = await gerente().hace(abrirCaja, { fondoCentavos: 0, lugar: 2 });
    const aqui = { aparato: 'caja' };
    await gerente(aqui).hace(traerCaja, { cajaId: hoy, aparatoId: s.aparatos.piso });
    expect((await ver()).caja).toMatchObject({ id: hoy });
    await devolver(hoy, aqui);
    // La abrió el motor viejo, que no anota el día: se le pone el suyo al moverla.
    await sinDia(ayer);
    expect((await traer(ayer)).caja).toMatchObject({ id: hoy });
    const { dia_de_trabajo: dia } = await obtenerDb()
      .selectFrom('sesiones_caja')
      .select('dia_de_trabajo')
      .where('id', '=', ayer)
      .executeTakeFirstOrThrow();
    expect(dia).not.toBeNull();
    await gerente().hace(cerrarCaja, { ...SIN_NADA, cajaId: ayer });
  });

  it('no se deja en un aparato donde el motor viejo tiene otra: tomaría cualquiera de las dos', async () => {
    const { cajaId } = await usarSalon();
    await traer(cajaId);
    const otra = await cajero().hace(abrirCaja, { fondoCentavos: 0, lugar: 3 });
    // Como la deja el viejo: sin día, así que el índice no la ve chocar con la que regresa.
    await sinDia(otra.cajaId);
    expect(await devolver(cajaId)).toMatchObject({
      ...regla('CAJA_YA_ABIERTA'),
      error: { mensaje: 'Ese aparato ya tiene una caja abierta.' },
    });
    expect(
      await cajero({ autoriza: 'Gerente' }).intenta(traerCaja, { cajaId, aparatoId: s.aparatos.piso }),
    ).toMatchObject(regla('CAJA_YA_ABIERTA'));
    await gerente({ aparato: 'caja' }).hace(cerrarCaja, { ...SIN_NADA, cajaId: otra.cajaId });
    expect(await devolver(cajaId)).toMatchObject({ ok: true });

    // Ni se reabre ahí, si él abrió otra mientras estaba cerrada.
    await cajero().hace(cerrarCaja, SIN_NADA);
    const nueva = await cajero().hace(abrirCaja, { fondoCentavos: 0, lugar: 3 });
    await sinDia(nueva.cajaId);
    expect(
      await s.como('Dueña', { autoriza: 'Dueña' }).intenta(reabrirCaja, { cajaId, motivo: 'Se contó mal' }),
    ).toMatchObject(regla('CAJA_YA_ABIERTA'));
  });

  it('una de otra sucursal no se devuelve', async () => {
    const { cajaId } = await usarSalon();
    await traer(cajaId);
    await obtenerDb()
      .updateTable('sesiones_caja')
      .set({ sucursal_id: s.ajena.sucursalId })
      .where('id', '=', cajaId)
      .execute();
    expect(await devolver(cajaId)).toMatchObject(regla('CAJA_CERRADA'));
  });
});
