import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirMesa } from '../mesas/abrir.ts';
import { reservarMesa } from '../mesas/reservas.ts';
import { unirMesas } from '../mesas/unir.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { regla } from '../pruebas/atender.ts';
import { mientrasGuarda } from '../pruebas/cruce.ts';
import { comoLaManda, editorDe, mesaDelMapa, mesaNueva } from '../pruebas/mapa.ts';
import { conReservas } from '../pruebas/reservas.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { cerrarSeccion } from './cerrar-seccion.ts';
import { marcarDeSiempre, volverAlDeSiempre } from './de-siempre.ts';
import { guardarMapa } from './guardar.ts';
import { verMapa } from './ver.ts';

/** El mapa de siempre: el que el negocio marcó. Se vuelve a él sin perder ninguna cuenta. */

let s: Servicio;
let mapa: ReturnType<typeof editorDe>;
beforeEach(async () => {
  s = await servicioDePrueba();
  mapa = editorDe(s);
});
afterAll(cerrarDb);

const duena = () => s.como('Dueña');
const marcar = async () => duena().hace(marcarDeSiempre, { version: (await mapa.ver()).version });
const volver = async () => duena().intenta(volverAlDeSiempre, { version: (await mapa.ver()).version });
const abre = (numero: number) => s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(numero), personas: 2 });
const piso = (nombre: string, orden: number) => ({ id: crypto.randomUUID(), nombre, orden });

describe('el mapa de siempre', () => {
  it('se vuelve a él entero: mesas, secciones, pisos y quién atiende; las cuentas siguen donde estaban', async () => {
    const deFabrica = await mapa.ver();
    await mapa.guardar({ mesas: [comoLaManda(deFabrica, 2, { deFijoId: s.empleo('Mesera'), nombre: 'Ventana' }), comoLaManda(deFabrica, 4)] });
    const siempre = await mapa.ver();
    expect(siempre.deSiempre).toBeNull();
    const { deSiempre } = await marcar();
    expect(await mapa.ver()).toEqual({ ...siempre, deSiempre });

    // Una noche especial: otro piso, otra sección, mesas nuevas, una menos y dos con el número cambiado.
    const { cuentaId } = await abre(1);
    await s.como('Mesera').hace(guardarRenglones, { cuentaId, agregar: [{ productoId: s.platillo('Sopa'), cantidad: 2 }] });
    const [abajo, arriba] = [piso('Abajo', 0), piso('Arriba', 1)];
    const patio = { id: crypto.randomUUID(), nombre: 'Patio', orden: 1, pisoId: arriba.id };
    const [salon] = siempre.zonas;
    const especial = await mapa.guardar({
      pisos: [abajo, arriba],
      zonas: [patio, { id: salon?.id ?? '', nombre: 'Salón grande', orden: 0, pisoId: abajo.id }],
      mesas: [
        comoLaManda(siempre, 1, { zonaId: patio.id, capacidad: 4 }),
        comoLaManda(siempre, 2, { numero: 3, nombre: null, deFijoId: null }),
        comoLaManda(siempre, 3, { numero: 2 }),
        mesaNueva(7, { zonaId: patio.id }),
      ],
      quitar: { mesas: [s.mesa(5)] },
    });
    expect(especial.mesas.map(({ numero }) => numero)).toEqual([1, 2, 3, 4, 7]);

    const vuelto = await volver();
    const queda = await mapa.ver();
    expect(vuelto).toMatchObject({ ok: true, datos: { version: siempre.version } });
    const { estado, cuentaId: suCuenta, personas } = mesaDelMapa(queda, 1);
    expect({ estado, suCuenta, personas }).toEqual({ estado: 'esperando_orden', suCuenta: cuentaId, personas: 2 });
    const soloMapa = ({ mesas, ...lo }: typeof siempre) => ({
      ...lo,
      mesas: mesas.map(({ id, numero, nombre, zonaId, capacidad, x, y, tamano, acomodo, deFijo }) => (
        { id, numero, nombre, zonaId, capacidad, x, y, tamano, acomodo, deFijo }
      )),
    });
    expect(soloMapa(queda)).toEqual(soloMapa({ ...siempre, deSiempre }));
    expect((await s.como('Cajero').hace(verCuenta, { cuentaId })).totalCentavos).toBe(2 * 9633);

    // Lo anotado: qué cambió de verdad, y no todo el mapa.
    const { payload } = await obtenerDb().selectFrom('auditoria').select('payload').where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'mapa.volver_al_de_siempre').executeTakeFirstOrThrow();
    expect(payload).toMatchObject({
      mesas: { nuevas: [5], cambiadas: [1, 2, 3], quitadas: [7] },
      secciones: { nuevas: [], cambiadas: ['Salón'], quitadas: ['Patio'] },
      pisos: { quitadas: ['Abajo', 'Arriba'] },
    });
    // Ya está como siempre: volver otra vez no cambia nada.
    expect(await volver()).toMatchObject({ ok: true, datos: { version: siempre.version } });
  });

  it('con una mesa en uso que allá no existe, lo dice y no hace nada', async () => {
    await marcar();
    const [siete, ocho, nueve] = [mesaNueva(7), mesaNueva(8), mesaNueva(9)];
    await mapa.guardar({ mesas: [siete, ocho, nueve, comoLaManda(await mapa.ver(), 1, { nombre: 'Ventana' })] });
    const como = async (mensaje: string, numero: number) => {
      const { version } = await mapa.ver();
      expect(await volver()).toMatchObject({ ok: false, error: { mensaje: expect.stringContaining(mensaje) as string, datos: { numero } } });
      expect((await mapa.ver()).version).toBe(version);
    };
    await s.como('Mesera').hace(abrirMesa, { mesaId: siete.id, personas: 2 });
    await como('La mesa 7 tiene la cuenta abierta. En el mapa de siempre no está.', 7);
    await obtenerDb().updateTable('mesas').set({ activa: false }).where('id', '=', siete.id).execute();
    await abre(2);
    await s.como('Mesera').hace(unirMesas, { mesas: [ocho.id, s.mesa(2)] });
    await como('La mesa 8 está unida a otra. En el mapa de siempre no está.', 8);
    await obtenerDb().updateTable('mesas').set({ activa: false }).where('id', '=', ocho.id).execute();
    await obtenerDb().updateTable('mesas').set({ unida_a_mesa_id: null }).where('id', '=', s.mesa(2)).execute();
    await s.como('Mesera').hace(reservarMesa, { mesaId: nueve.id, hora: '21:00', nombre: 'Familia de prueba', personas: 2 });
    await como('La mesa 9 está apartada para hoy a las 21:00. En el mapa de siempre no está.', 9);
  });

  it('quien ya no trabaja ahí no vuelve con el mapa, y la sección cerrada sigue cerrada', async () => {
    const antes = await mapa.guardar({ mesas: [comoLaManda(await mapa.ver(), 1, { deFijoId: s.empleo('Mesera') })] });
    await marcar();
    await mapa.guardar({ mesas: [comoLaManda(antes, 1, { deFijoId: null })] });
    await obtenerDb().updateTable('empleos').set({ activo: false }).where('id', '=', s.empleo('Mesera')).execute();
    await duena().hace(cerrarSeccion, { zonaId: antes.zonas[0]?.id ?? '', cerrada: true });
    expect(await volver()).toMatchObject({ ok: true });
    const queda = await mapa.ver();
    expect(mesaDelMapa(queda, 1).deFijo).toBeNull();
    const guardada = await obtenerDb().selectFrom('mesas').select('empleado_asignado_id').where('id', '=', s.mesa(1)).executeTakeFirst();
    expect(guardada).toEqual({ empleado_asignado_id: null });
    expect(queda.zonas).toMatchObject([{ nombre: 'Salón', cerrada: true }]);
  });

  it('marcarlo otra vez es el que cuenta', async () => {
    await marcar();
    const otro = await mapa.guardar({ mesas: [comoLaManda(await mapa.ver(), 1, { nombre: 'Ventana' })] });
    await marcar();
    await mapa.guardar({ mesas: [comoLaManda(otro, 1, { nombre: 'Puerta' })] });
    await volver();
    expect(mesaDelMapa(await mapa.ver(), 1).nombre).toBe('Ventana');
  });

  it('si el número ya lo tiene una mesa de otra sucursal, no se hace', async () => {
    await marcar();
    await mapa.guardar({ quitar: { mesas: [s.mesa(5)] } });
    await obtenerDb().updateTable('mesas').set({ numero: 5 }).where('id', '=', s.ajena.mesaId).execute();
    const no = await volver();
    expect(no).toMatchObject(regla('MESA_NUMERO_REPETIDO'));
    expect(no).toMatchObject({ error: { mensaje: expect.stringContaining('La 5 ya está en') as string } });
  });

  it('sin marcar ninguno, con el mapa ya cambiado o sin ser la dirección: no', async () => {
    const { version } = await mapa.ver();
    expect(await volver()).toMatchObject(regla('CONFIGURACION_INVALIDA'));
    await marcar();
    await mapa.guardar({ mesas: [comoLaManda(await mapa.ver(), 1, { nombre: 'Ventana' })] });
    const marca = (quien: Quien) => s.como(quien).intenta(marcarDeSiempre, { version });
    const vuelve = (quien: Quien) => s.como(quien).intenta(volverAlDeSiempre, { version });
    for (const intento of [marca, vuelve]) {
      expect(await intento('Dueña')).toMatchObject(regla('CONFIGURACION_CONFLICTO'));
      for (const quien of ['Gerente', 'Cajero', 'Mesera'] as const) {
        expect(await intento(quien)).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
      }
    }
    // El de una sucursal no es el de la otra.
    const alla = s.como('Dueña', { aparato: 'alla' });
    expect(await alla.hace(verMapa, {})).toMatchObject({ deSiempre: null });
  });
});

describe('en el mismo instante', () => {
  it('quien está apartando en línea la mesa que se quita ya no la recibe, ni al volver ni al guardar el mapa', async () => {
    const r = await conReservas(s, { elige: 'mapa', enLinea: 100 });
    const deNoche = editorDe({ ...s, como: r.como });
    await r.como('Dueña').hace(marcarDeSiempre, { version: (await deNoche.ver()).version });
    const vuelve = (version: string, _mesaId: string, senas: OtrasSenas) => r.como('Dueña', senas).intenta(volverAlDeSiempre, { version });
    const guarda = (version: string, mesaId: string, senas: OtrasSenas) =>
      r.como('Dueña', senas).intenta(guardarMapa, { version, quitar: { mesas: [mesaId] } });
    for (const [quita, telefono] of [[vuelve, '5541234567'], [guarda, '5587654321']] as const) {
      const seis = mesaNueva(6);
      const { version } = await deNoche.guardar({ mesas: [seis] });
      const celular = await r.comprobado(telefono);
      const [quitada, apartada] = await mientrasGuarda(
        (antesDeGuardar) => quita(version, seis.id, { antesDeGuardar }),
        () => celular.pedir('rl-apartar', r.cita({ lugar: { mesa: seis.id } })),
      );
      expect(quitada).toMatchObject({ ok: true });
      expect(apartada.cuerpo).toMatchObject({ ok: false, porque: 'ganada' });
    }
    const quedaron = await obtenerDb().selectFrom('reservas_linea').select('id').where('organizacion_id', '=', s.negocio.organizacionId).execute();
    expect(quedaron).toEqual([]);
  });
});
