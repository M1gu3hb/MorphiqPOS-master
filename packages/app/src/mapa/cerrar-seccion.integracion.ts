import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirMesa } from '../mesas/abrir.ts';
import { anotarEnEspera, sentarDeEspera } from '../mesas/espera.ts';
import { cambiarDeMesa } from '../mesas/mover.ts';
import { moverReserva, reservarMesa } from '../mesas/reservas.ts';
import { liberarMesa, mesaPorLimpiar } from '../mesas/soltar.ts';
import { unirMesas } from '../mesas/unir.ts';
import { regla } from '../pruebas/atender.ts';
import { mientrasGuarda } from '../pruebas/cruce.ts';
import { editorDe, mesaNueva } from '../pruebas/mapa.ts';
import { alas, conReservas } from '../pruebas/reservas.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { levantar, sentar } from '../reservas/atender.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { cerrarSeccion } from './cerrar-seccion.ts';
import { volverAlDeSiempre } from './de-siempre.ts';

/** Cerrar una sección: a lo nuevo, no a lo que ya está. «Salón» tiene de la 1 a la 5; la 6 está en «Terraza». */

let s: Servicio;
let zonas: { readonly salon: string; readonly terraza: string };
let seis: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  const mapa = editorDe(s);
  const terraza = { id: crypto.randomUUID(), nombre: 'Terraza', orden: 1, pisoId: null };
  const mesa = mesaNueva(6, { zonaId: terraza.id });
  const queda = await mapa.guardar({ zonas: [terraza], mesas: [mesa] });
  zonas = { salon: queda.zonas.find(({ nombre }) => nombre === 'Salón')?.id ?? '', terraza: terraza.id };
  seis = mesa.id;
});
afterAll(cerrarDb);

const duena = (senas: OtrasSenas = {}) => s.como('Dueña', senas);
const mesera = () => s.como('Mesera');
const cerrar = (zonaId = zonas.salon) => duena().hace(cerrarSeccion, { zonaId, cerrada: true });
const abrir = (zonaId = zonas.salon) => duena().hace(cerrarSeccion, { zonaId, cerrada: false });
const PARA = { hora: '21:00', nombre: 'Familia de prueba', personas: 2 };
const sienta = (mesaId: string) => mesera().intenta(abrirMesa, { mesaId, personas: 2 });
const estaCerrada = {
  ok: false,
  error: { mensaje: '«Salón» está cerrada.', datos: { regla: 'MESA_NO_DISPONIBLE', estado: 'cerrada' } },
};
const enElSalon = async () => (await mesera().hace(verSalon, {})).zonas.map(({ nombre, cerrada }) => [nombre, cerrada]);

describe('cerrar una sección', () => {
  it('sus mesas no se dan para nada nuevo hasta que se abre; las de las otras siguen igual', async () => {
    const version = (await editorDe(s).ver()).version;
    expect(await cerrar()).toEqual({ cerrada: true, quedan: [] });
    expect(await enElSalon()).toEqual([['Salón', true], ['Terraza', false]]);
    // Cerrarla no le cambia el mapa a quien lo está editando.
    expect((await editorDe(s).ver()).version).toBe(version);

    const { cuentaId } = await mesera().hace(abrirMesa, { mesaId: seis, personas: 2 });
    const { id } = await mesera().hace(anotarEnEspera, { nombre: 'Familia de prueba', personas: 2 });
    const una = s.mesa(1);
    const nuevas = [
      () => sienta(una),
      () => mesera().intenta(reservarMesa, { mesaId: una, ...PARA }),
      () => mesera().intenta(cambiarDeMesa, { cuentaId, mesaId: una }),
      () => mesera().intenta(unirMesas, { mesas: [seis, una] }),
      () => mesera().intenta(sentarDeEspera, { id, mesaId: una }),
    ];
    for (const nueva of nuevas) expect(await nueva()).toMatchObject(estaCerrada);
    // Limpiarla no es darla.
    expect(await mesera().intenta(mesaPorLimpiar, { mesaId: una })).toMatchObject({ ok: true });
    expect(await mesera().intenta(liberarMesa, { mesaId: una })).toMatchObject({ ok: true });

    expect(await abrir()).toEqual({ cerrada: false, quedan: [] });
    expect(await enElSalon()).toEqual([['Salón', false], ['Terraza', false]]);
    expect(await mesera().intenta(sentarDeEspera, { id, mesaId: una })).toMatchObject({ ok: true });
    expect(await mesera().intenta(reservarMesa, { mesaId: s.mesa(2), ...PARA })).toMatchObject({ ok: true });
  });

  it('lo que ya está sigue, y se dice cuáles quedan', async () => {
    await mesera().hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    const { reservaId } = await mesera().hace(reservarMesa, { mesaId: s.mesa(2), ...PARA });
    await mesera().hace(unirMesas, { mesas: [s.mesa(1), s.mesa(3)] });
    await mesera().hace(mesaPorLimpiar, { mesaId: s.mesa(4) });
    expect(await cerrar()).toEqual({
      cerrada: true,
      quedan: [
        { mesaId: s.mesa(1), numero: 1, nombre: null, porque: 'gente', hora: null },
        { mesaId: s.mesa(2), numero: 2, nombre: null, porque: 'reserva', hora: '21:00' },
        { mesaId: s.mesa(3), numero: 3, nombre: null, porque: 'gente', hora: null },
      ],
    });
    // Su reserva no se pasa a otra cerrada, pero sí llega a la suya.
    const mover = { mesaId: s.mesa(2), reservaId, haciaId: s.mesa(5) };
    expect(await mesera().intenta(moverReserva, mover)).toMatchObject(estaCerrada);
    const { cuentaId } = await mesera().hace(abrirMesa, { mesaId: s.mesa(2), personas: 2 });
    // Se cambian a una abierta, y la que dejan ya no se da.
    await mesera().hace(cambiarDeMesa, { cuentaId, mesaId: seis });
    await mesera().hace(liberarMesa, { mesaId: s.mesa(2) });
    expect(await sienta(s.mesa(2))).toMatchObject(estaCerrada);
  });

  it('dos veces es lo mismo que una, y sólo la abierta se cierra', async () => {
    await cerrar();
    await cerrar();
    const { rows } = await sql<{ cuantas: number; abiertas: number }>`
      select count(*)::int as cuantas, (count(*) filter (where hasta is null))::int as abiertas from secciones_cerradas
       where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
    expect(rows).toEqual([{ cuantas: 1, abiertas: 1 }]);
    await abrir();
    await abrir();
    await cerrar();
    expect(await sienta(s.mesa(1))).toMatchObject(estaCerrada);
    const rastro = await obtenerDb().selectFrom('auditoria').select('payload').where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'mapa.cerrar_seccion').orderBy('id').execute();
    expect(rastro.map(({ payload }) => (payload as { yaEstaba: boolean }).yaEstaba)).toEqual([false, true, false, true, false]);
  });

  it('en la otra sucursal que comparte la sección, sigue abierta', async () => {
    await obtenerDb().updateTable('mesas').set({ zona_id: zonas.salon }).where('id', '=', s.ajena.mesaId).execute();
    await cerrar();
    const alla = s.como('Cajero', { aparato: 'alla' });
    expect(await alla.intenta(abrirMesa, { mesaId: s.ajena.mesaId, personas: 2 })).toMatchObject({ ok: true });
  });

  it('la cierra y la abre quien lleva el turno, aunque no cambie el mapa; queda anotado que fue él', async () => {
    const gerente = s.como('Gerente');
    expect(await gerente.hace(cerrarSeccion, { zonaId: zonas.salon, cerrada: true })).toEqual({ cerrada: true, quedan: [] });
    expect(await sienta(s.mesa(1))).toMatchObject(estaCerrada);
    expect(await gerente.hace(cerrarSeccion, { zonaId: zonas.salon, cerrada: false })).toEqual({ cerrada: false, quedan: [] });
    expect(await sienta(s.mesa(1))).toMatchObject({ ok: true });
    const deQuien = await obtenerDb().selectFrom('secciones_cerradas').select(['empleado_id', 'empleado_abre_id'])
      .where('organizacion_id', '=', s.negocio.organizacionId).execute();
    expect(deQuien).toEqual([{ empleado_id: s.empleo('Gerente'), empleado_abre_id: s.empleo('Gerente') }]);
    const { version } = await editorDe(s).ver();
    expect(await gerente.intenta(volverAlDeSiempre, { version })).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
  });

  it('la caja y el piso no, y sólo una de este mapa', async () => {
    const entrada = { zonaId: zonas.salon, cerrada: true };
    for (const quien of ['Cajero', 'Mesera', 'Cocinero'] as const) {
      expect(await s.como(quien).intenta(cerrarSeccion, entrada)).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    }
    const otro = editorDe(await servicioDePrueba());
    const ajena = (await otro.ver()).zonas[0]?.id ?? '';
    for (const zonaId of [ajena, crypto.randomUUID()]) {
      expect(await duena().intenta(cerrarSeccion, { ...entrada, zonaId })).toMatchObject(regla('ZONA_NO_ENCONTRADA'));
    }
    expect(await duena({ aparato: 'alla' }).intenta(cerrarSeccion, entrada)).toMatchObject(regla('ZONA_NO_ENCONTRADA'));
  });
});

describe('en el mismo instante', () => {
  it('la que se está abriendo cuenta como ocupada; la que llega después ya no se da', async () => {
    const [abierta, cerrada] = await mientrasGuarda(
      (antesDeGuardar) => s.como('Mesera', { antesDeGuardar }).intenta(abrirMesa, { mesaId: s.mesa(1), personas: 2 }),
      () => cerrar(),
    );
    expect(abierta).toMatchObject({ ok: true });
    expect(cerrada.quedan).toMatchObject([{ numero: 1, porque: 'gente' }]);

    await abrir();
    const [, tarde] = await mientrasGuarda(
      (antesDeGuardar) => duena({ antesDeGuardar }).hace(cerrarSeccion, { zonaId: zonas.salon, cerrada: true }),
      () => sienta(s.mesa(2)),
    );
    expect(tarde).toMatchObject(estaCerrada);
  });
});

describe('con reservas en línea', () => {
  it('hoy ya no se dan sus mesas, mañana sí; quien ya tenía la suya la conserva y se sienta', async () => {
    const r = await conReservas(s, { elige: 'mapa', enLinea: 100 });
    const lugar = { lugar: { mesa: s.mesa(1) } };
    const ana = await r.guardada((await r.apartada('5541234567', lugar)).mia.folio);
    const { quedan } = await r.como('Dueña').hace(cerrarSeccion, { zonaId: zonas.salon, cerrada: true });
    expect(quedan).toEqual([{ mesaId: s.mesa(1), numero: 1, nombre: null, porque: 'reserva', hora: '20:00' }]);

    const libres = async (dia: string) => {
      const { cuerpo } = await r.celular().pedir('rl-lugares', { personas: 2, dia, min: alas(20) });
      const { mesas } = (cuerpo as unknown as { lugares: { mesas: readonly { id: string; libre: boolean }[] } }).lugares;
      return mesas.filter(({ libre }) => libre).map(({ id }) => id);
    };
    expect(await libres('2027-03-04')).toEqual([seis]);
    expect(await libres('2027-03-05')).toHaveLength(6);

    r.pasan(8 * 60);
    expect(await r.como('Mesera').intenta(sentar, { id: ana.id, mesaId: s.mesa(2) })).toMatchObject({ ok: false });
    await r.como('Mesera').hace(sentar, { id: ana.id });
    // No eran ellos: vuelve a esperarse en su misma mesa.
    expect(await r.como('Mesera').hace(levantar, { id: ana.id })).toEqual({ mesaId: s.mesa(1) });
  });
});
