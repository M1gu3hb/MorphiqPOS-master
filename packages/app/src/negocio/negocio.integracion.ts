import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { moverReserva, reservarMesa } from '../mesas/reservas.ts';
import { alas, conReservas, HOY, MEDIODIA } from '../pruebas/reservas.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { SIN_PROVEEDORES } from '../publico/proveedores.ts';
import { verAjustesDeReservas } from '../reservas/configurar.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { guardarNegocio, verNegocio } from './datos.ts';
import { guardarHorario } from './horario.ts';

/** Lo que el negocio dice de sí mismo, y a qué horas abre. Es jueves 4 de marzo de 2027, a mediodía. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const como = (quien: Quien, senas: OtrasSenas = {}) => s.como(quien, { ahora: MEDIODIA, ...senas });
const ver = (senas: OtrasSenas = {}) => como('Mesera', senas).hace(verNegocio, {});
const guardar = (cambios: object, quien: Quien = 'Dueña') => como(quien).intenta(guardarNegocio, cambios);
const valores = async () => {
  const { rows } = await sql<{ valores: Record<string, unknown> }>`
    select valores from configuracion where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
  return rows[0]?.valores ?? {};
};
const enLaSucursal = () =>
  obtenerDb().selectFrom('sucursales').select(['direccion', 'telefono']).where('id', '=', s.negocio.sucursalId).executeTakeFirstOrThrow();
const anotado = async (accion: string) =>
  (await obtenerDb().selectFrom('auditoria').select('payload').where('organizacion_id', '=', s.negocio.organizacionId)
    .where('accion', '=', accion).orderBy('id', 'desc').execute()).map(({ payload }) => payload as { resultado: string })
    .filter(({ resultado }) => resultado === 'ok');

describe('los datos del negocio', () => {
  it('de fábrica: su nombre, sin dirección ni teléfono, y el papel de siempre', async () => {
    const { nombre } = await ver();
    expect(nombre.length).toBeGreaterThan(0);
    expect(await ver()).toMatchObject({
      direccion: null,
      telefono: null,
      papel: { mensaje: '¡Gracias por tu visita!', anchoMm: 80 },
      horario: null,
    });
  });

  it('se cambia lo que se manda y lo demás se queda; vacío lo quita', async () => {
    const antes = (await ver()).nombre;
    expect(await guardar({ direccion: '  Orizaba 118, Roma Norte ', telefono: '55 5550 0142' })).toMatchObject({ ok: true });
    expect(await guardar({ nombre: 'La Casa', papel: { anchoMm: 58 } })).toMatchObject({
      ok: true,
      datos: { nombre: 'La Casa', direccion: 'Orizaba 118, Roma Norte', papel: { mensaje: '¡Gracias por tu visita!', anchoMm: 58 } },
    });
    expect(await guardar({ papel: { mensaje: 'Vuelvan pronto' }, telefono: '' })).toMatchObject({ ok: true });
    expect(await ver()).toMatchObject({
      nombre: 'La Casa', direccion: 'Orizaba 118, Roma Norte', telefono: null, papel: { mensaje: 'Vuelvan pronto', anchoMm: 58 },
    });
    // Donde ya lo leen las páginas de los clientes, y con los nombres que ya usaba el ticket.
    expect(await enLaSucursal()).toEqual({ direccion: 'Orizaba 118, Roma Norte', telefono: null });
    expect(await valores()).toMatchObject({ mensaje_ticket: 'Vuelvan pronto', ancho_papel_ticket: 58 });
    expect(await valores()).not.toHaveProperty('direccion');
    // Sin mensaje, el de siempre.
    await guardar({ papel: { mensaje: ' ' } });
    expect((await ver()).papel.mensaje).toBe('¡Gracias por tu visita!');
    expect(antes).not.toBe('La Casa');
    expect(await anotado('negocio.guardar')).toMatchObject([
      { cambio: ['mensaje'] }, { cambio: ['telefono', 'mensaje'] }, { cambio: ['nombre', 'anchoMm'] }, { cambio: ['direccion', 'telefono'] },
    ]);
  });

  it('la dirección es de cada sucursal; la que ya había en general vale mientras no tenga la suya', async () => {
    await sql`insert into configuracion (organizacion_id, valores) values (${s.negocio.organizacionId}, '{"direccion": "La de antes", "telefono": "111"}')
      on conflict (organizacion_id) do update set valores = excluded.valores`.execute(obtenerDb());
    expect(await ver()).toMatchObject({ direccion: 'La de antes', telefono: '111' });
    await guardar({ direccion: 'La nueva' });
    expect(await ver()).toMatchObject({ direccion: 'La nueva', telefono: '111' });
    // La general la imprime el motor viejo: dice lo mismo.
    expect(await valores()).toEqual({ direccion: 'La nueva', telefono: '111' });
  });

  it('sólo la dirección lo cambia, y nada que no quepa o venga escondido', async () => {
    for (const quien of ['Gerente', 'Cajero', 'Mesera', 'Cocinero'] as const) {
      expect(await guardar({ nombre: 'Otro' }, quien)).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
      expect(await como(quien).intenta(verNegocio, {})).toMatchObject({ ok: true });
    }
    const malos = [
      {}, { nombre: '' }, { nombre: 'x'.repeat(61) }, { direccion: 'x'.repeat(91) }, { telefono: '5'.repeat(25) }, { nombre: 'Dos\nrenglones' },
      { nombre: 'Al rev\u202Eés' }, { papel: { anchoMm: 76 } }, { papel: { mensaje: 'x'.repeat(49) } }, { rfc: 'XAXX010101000' }, { logo: 'x' },
    ];
    for (const malo of malos) expect(await guardar(malo), JSON.stringify(malo)).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    expect(await anotado('negocio.guardar')).toEqual([]);
  });
});

const deUnaA = (hasta: number) => Array.from({ length: 7 }, () => [{ desde: alas(13), hasta }]);
const PARA = { nombre: 'Familia de prueba', personas: 2 };
const reservar = (hora: string, mas: object = {}, senas: OtrasSenas = {}) =>
  como('Mesera', senas).intenta(reservarMesa, { mesaId: s.mesa(1), hora, ...PARA, ...mas });
const horario = (entrada: { semana?: unknown; cerrados?: unknown; version?: number }, quien: Quien = 'Dueña') =>
  como(quien).intenta(guardarHorario, { semana: deUnaA(alas(23)), cerrados: [], version: 0, ...entrada });
const deReservas = verAjustesDeReservas(null, SIN_PROVEEDORES);
const cerrado = { ok: false, error: { datos: { regla: 'MESA_NO_DISPONIBLE', fueraDeHorario: true } } };

describe('el horario del negocio', () => {
  it('es uno solo: el que se pone aquí es el de las reservas en línea, y al revés', async () => {
    const semana = deUnaA(alas(26));
    expect(await horario({ semana, cerrados: ['2027-12-25'] })).toMatchObject({ ok: true, datos: { version: 1 } });
    expect((await ver()).horario).toEqual({ semana, cerrados: ['2027-12-25'], version: 1 });
    const suyos = await como('Gerente').hace(deReservas, {});
    // Ponerlo no abre las reservas en línea ni les cambia lo demás.
    expect(suyos).toMatchObject({ version: 1, estado: 'apagada', ajustes: { semana, cerrados: ['2027-12-25'], elige: 'asignan' } });

    const r = await conReservas(s, { elige: 'mapa', semana: deUnaA(alas(22)) });
    const { horario: ahora } = await ver();
    expect(ahora).toEqual({ semana: deUnaA(alas(22)), cerrados: [], version: 2 });
    expect(await horario({ version: 1 })).toMatchObject({ ok: false, error: { codigo: 'CONFLICTO_ESTADO' } });
    expect(await horario({ version: 2 })).toMatchObject({ ok: true });
    expect(await r.como('Gerente').hace(deReservas, {})).toMatchObject({ estado: 'publicada', ajustes: { elige: 'mapa' } });
    expect(await anotado('negocio.guardar_horario')).toMatchObject([{ version: 3 }, { version: 1 }]);
  });

  it('sólo la dirección, y sólo uno que se entienda', async () => {
    for (const quien of ['Gerente', 'Mesera'] as const) expect(await horario({}, quien)).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    const malos = [{ semana: [] }, { semana: deUnaA(alas(12)) }, { semana: deUnaA(alas(13) + 7) }, { cerrados: ['2027-02-30'] }];
    for (const malo of malos) expect(await horario(malo)).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
  });

  it('fuera de él no se reserva, salvo que quien lo hace lo confirme', async () => {
    // Nunca lo ha puesto: no hay de qué salirse.
    expect(await reservar('07:00')).toMatchObject({ ok: true });
    expect(await como('Mesera').hace(verSalon, {})).toMatchObject({ abre: null });

    await horario({});
    expect(await como('Mesera').hace(verSalon, {})).toMatchObject({ abre: [{ desde: alas(13), hasta: alas(23) }] });
    const enLaDos = { mesaId: s.mesa(2) };
    for (const hora of ['12:59', '23:00', '00:30']) expect(await reservar(hora, enLaDos)).toMatchObject(cerrado);
    expect(await reservar('23:00', enLaDos)).toMatchObject({
      error: { mensaje: 'A las 23:00 el negocio está cerrado. Hoy abre de 13:00 a 23:00.' },
    });
    expect(await reservar('13:00', enLaDos)).toMatchObject({ ok: true });
    expect(await reservar('22:45', { mesaId: s.mesa(3) })).toMatchObject({ ok: true });
    const confirmada = await reservar('23:30', { mesaId: s.mesa(4), fueraDeHorario: true });
    expect(confirmada).toMatchObject({ ok: true });
    const [ultima, penultima] = await anotado('mesa.reservar');
    expect(ultima).toMatchObject({ hora: '23:30', fueraDeHorario: true });
    expect(penultima).toMatchObject({ hora: '22:45', fueraDeHorario: null });
    // Cambiarla de mesa no le cambia la hora.
    const reservaId = confirmada.ok ? confirmada.datos.reservaId : '';
    expect(await como('Mesera').intenta(moverReserva, { mesaId: s.mesa(4), reservaId, haciaId: s.mesa(5) })).toMatchObject({ ok: true });
  });

  it('el día que cierra, a ninguna hora; y lo que se alarga de la noche sí es de hoy', async () => {
    await horario({ cerrados: [HOY], semana: deUnaA(alas(26)) });
    expect(await reservar('20:00')).toMatchObject({ ...cerrado, error: { mensaje: 'Hoy el negocio no abre.' } });
    expect(await como('Mesera').hace(verSalon, {})).toMatchObject({ abre: [] });
    await horario({ semana: deUnaA(alas(26)), version: 1 });
    expect(await reservar('01:30')).toMatchObject({ ok: true });
    expect(await reservar('02:00', { mesaId: s.mesa(2) })).toMatchObject(cerrado);
  });
});
