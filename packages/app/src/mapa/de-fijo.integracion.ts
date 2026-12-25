import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirMesa } from '../mesas/abrir.ts';
import { anotarEnEspera, sentarDeEspera } from '../mesas/espera.ts';
import { regla } from '../pruebas/atender.ts';
import { comoLaManda, editorDe, mesaDelMapa, mesaNueva } from '../pruebas/mapa.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';

/** Quién atiende cada mesa de fijo: lo pone quien edita el mapa, y vale al abrirla. */

let s: Servicio;
let mapa: ReturnType<typeof editorDe>;
beforeEach(async () => {
  s = await servicioDePrueba();
  mapa = editorDe(s);
});
afterAll(cerrarDb);

const ponerDeFijo = async (numero: number, quien: Quien | null) =>
  mapa.guardar({ mesas: [comoLaManda(await mapa.ver(), numero, { deFijoId: quien === null ? null : s.empleo(quien) })] });
const enElSalon = async (numero: number) => mesaDelMapa(await s.como('Mesera').hace(verSalon, {}), numero);
const abre = (quien: Quien, numero: number) => s.como(quien).hace(abrirMesa, { mesaId: s.mesa(numero), personas: 2 });
const yaNoTrabaja = (quien: Quien) =>
  obtenerDb().updateTable('empleos').set({ activo: false }).where('id', '=', s.empleo(quien)).execute();
/** De quién es la mesa, y su cuenta. */
const deQuien = async (numero: number) => {
  const { atiende, cuentaId } = await enElSalon(numero);
  return [atiende, (await s.como('Cajero').hace(verCuenta, { cuentaId: cuentaId ?? '' })).atiende];
};

describe('quién atiende de fijo', () => {
  it('se guarda con la mesa y se ve en el salón; mover la mesa sin decirlo no lo cambia, y nulo lo quita', async () => {
    const antes = await mapa.guardar({ mesas: [comoLaManda(await mapa.ver(), 1)] });
    expect(mesaDelMapa(antes, 1).deFijo).toBeNull();
    const conElla = await ponerDeFijo(1, 'Mesera');
    expect(conElla.version).not.toBe(antes.version);
    const deFijo = { id: s.empleo('Mesera'), nombre: 'Mesera' };
    expect(mesaDelMapa(conElla, 1).deFijo).toEqual(deFijo);
    expect((await enElSalon(1)).deFijo).toEqual(deFijo);

    const movida = await mapa.guardar({ mesas: [comoLaManda(conElla, 1, { capacidad: 4, nombre: 'Ventana' })] });
    expect(mesaDelMapa(movida, 1)).toMatchObject({ nombre: 'Ventana', deFijo });
    expect(mesaDelMapa(await ponerDeFijo(1, null), 1).deFijo).toBeNull();

    // Una nueva llega ya con el suyo, y una quitada que vuelve no lo pierde.
    const seis = mesaNueva(6, { deFijoId: s.empleo('Otro mesero') });
    expect(mesaDelMapa(await mapa.guardar({ mesas: [seis] }), 6).deFijo?.nombre).toBe('Otro mesero');
    await mapa.guardar({ quitar: { mesas: [seis.id] } });
    const { deFijoId: _suyo, ...sinDecir } = seis;
    expect(mesaDelMapa(await mapa.guardar({ mesas: [sinDecir] }), 6).deFijo?.nombre).toBe('Otro mesero');
  });

  it('la abre la caja o la gerencia y es de quien la tiene fija; la abre alguien del piso y es suya', async () => {
    for (const numero of [1, 2, 3, 4]) await ponerDeFijo(numero, 'Mesera');
    await abre('Cajero', 1);
    await abre('Gerente', 2);
    await abre('Dueña', 3);
    await abre('Otro mesero', 4);
    await abre('Cajero', 5);
    for (const numero of [1, 2, 3]) expect(await deQuien(numero)).toEqual(['Mesera', 'Mesera']);
    expect(await deQuien(4)).toEqual(['Otro mesero', 'Otro mesero']);
    expect(await deQuien(5)).toEqual(['Cajero', 'Cajero']);

    // Queda anotado a nombre de quién la abrió otro.
    const rastro = await obtenerDb().selectFrom('auditoria').select(['entidad_id', 'payload'])
      .where('organizacion_id', '=', s.negocio.organizacionId).where('accion', '=', 'mesa.abrir').execute();
    const conOtro = rastro.filter(({ payload }) => (payload as { atiendeId?: string }).atiendeId === s.empleo('Mesera'));
    expect(conOtro.map(({ entidad_id }) => entidad_id).sort()).toEqual([1, 2, 3].map(s.mesa).sort());
    expect(rastro).toHaveLength(5);
  });

  it('sentar a quien esperaba en la puerta sigue la misma regla', async () => {
    await ponerDeFijo(1, 'Mesera');
    const { id } = await s.como('Cajero').hace(anotarEnEspera, { nombre: 'Familia de prueba', personas: 2 });
    await s.como('Cajero').hace(sentarDeEspera, { id, mesaId: s.mesa(1) });
    expect(await deQuien(1)).toEqual(['Mesera', 'Mesera']);
  });

  it('en un grupo manda la de la principal, y si no tiene, la de otra del grupo', async () => {
    await ponerDeFijo(2, 'Mesera');
    await ponerDeFijo(3, 'Otro mesero');
    await ponerDeFijo(4, 'Mesera');
    // Así las deja el motor viejo, que sí une dos libres.
    const unir = (cual: number, a: number) =>
      obtenerDb().updateTable('mesas').set({ unida_a_mesa_id: s.mesa(a) }).where('id', '=', s.mesa(cual)).execute();
    await unir(2, 1);
    await unir(4, 3);
    await abre('Cajero', 1);
    await abre('Cajero', 3);
    expect([(await enElSalon(1)).atiende, (await enElSalon(3)).atiende]).toEqual(['Mesera', 'Otro mesero']);
  });

  it('quien ya no trabaja ahí, o ya no atiende mesas, deja de contar', async () => {
    await ponerDeFijo(1, 'Mesera');
    await ponerDeFijo(2, 'Otro mesero');
    await yaNoTrabaja('Mesera');
    await obtenerDb().updateTable('empleos').set({ rol: 'cocina' }).where('id', '=', s.empleo('Otro mesero')).execute();
    const visto = await mapa.ver();
    expect([1, 2].map((numero) => mesaDelMapa(visto, numero).deFijo)).toEqual([null, null]);
    for (const numero of [1, 2]) {
      await abre('Cajero', numero);
      const { cuentaId } = mesaDelMapa(await s.como('Cajero').hace(verSalon, {}), numero);
      expect((await s.como('Cajero').hace(verCuenta, { cuentaId: cuentaId ?? '' })).atiende).toBe('Cajero');
    }
  });

  it('sólo alguien que atienda mesas en esta sucursal: si no, no se guarda nada', async () => {
    const deOtroNegocio = (await servicioDePrueba()).empleo('Mesera');
    await yaNoTrabaja('Otro mesero');
    const antes = await mapa.ver();
    for (const deFijoId of [s.empleo('Cocinero'), s.empleo('Otro mesero'), deOtroNegocio, crypto.randomUUID()]) {
      const mesas = [comoLaManda(antes, 1, { deFijoId, nombre: 'Ventana' })];
      expect(await mapa.intentar({ mesas })).toMatchObject(regla('ACCESO_NO_ENCONTRADO'));
    }
    await obtenerDb().updateTable('empleos').set({ sucursal_id: s.ajena.sucursalId }).where('id', '=', s.empleo('Mesera')).execute();
    const deAlla = [comoLaManda(antes, 1, { deFijoId: s.empleo('Mesera') })];
    expect(await mapa.intentar({ mesas: deAlla })).toMatchObject(regla('ACCESO_NO_ENCONTRADO'));
    expect((await mapa.ver()).version).toBe(antes.version);
  });
});
