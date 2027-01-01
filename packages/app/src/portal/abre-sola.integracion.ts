import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { COOKIE_LUGAR } from '../http/cookies.ts';
import { cerrarSeccion } from '../mapa/cerrar-seccion.ts';
import { reservarMesa, sacarDeServicio } from '../mesas/reservas.ts';
import { laCocina } from '../pruebas/atender.ts';
import { portalDePrueba, type Comensal, type PortalDePrueba } from '../pruebas/comensal.ts';
import { comoLaManda, editorDe } from '../pruebas/mapa.ts';
import { alas, conReservas } from '../pruebas/reservas.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { cobrar } from '../venta/cobrar.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { hacerGesto } from './gestos.ts';
import { huellaDeLaLlave } from './llave.ts';

/** Con «confirma la mesa», pedir desde el teléfono abre la mesa y sale en Cocina: nadie del restaurante tiene que tocar nada. */

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
  await s.ajustar({ confirma: 'mesa' });
});
afterAll(cerrarDb);

const mesera = () => s.como('Mesera');
const cajero = () => s.como('Cajero', { aparato: 'caja' });
const mesa = async (numero: number) => {
  const suya = (await mesera().hace(verSalon, {})).mesas.find((una) => una.numero === numero);
  if (suya === undefined) throw new Error(`No hay mesa ${String(numero)}.`);
  return suya;
};
const junta = (uno: Comensal, platillo: string) =>
  uno.hace({ que: 'sumar', platillo: s.platillo(platillo), cantidad: 1 });
const pide = async (uno: Comensal, platillo: string) => {
  await junta(uno, platillo);
  return uno.hace({ que: 'pedir' });
};
const cuentas = () =>
  obtenerDb()
    .selectFrom('ordenes')
    .select(['id', 'personas', 'empleado_atiende_id', 'terminal_id'])
    .where('organizacion_id', '=', s.negocio.organizacionId)
    .execute();
const ESPERA = { mesa: { abierta: false }, rondas: [{ fase: 'enviando' }] };

describe('pedir en una mesa libre', () => {
  it('la abre y sale en Cocina, sin nadie a cargo; después se cobra como cualquiera', async () => {
    const uno = await s.sentado(1);
    expect(await pide(uno, 'Sopa')).toMatchObject({ mesa: { abierta: true, mesero: '' }, rondas: [{ fase: 'recibido' }] });

    const [cuenta, ...otras] = await cuentas();
    expect(otras).toEqual([]);
    expect(cuenta).toMatchObject({ personas: 1, empleado_atiende_id: null, terminal_id: null });
    expect(await mesa(1)).toMatchObject({ estado: 'pedido_enviado', cuentaId: cuenta?.id, atiende: null, llamada: null });
    const { comandas } = await laCocina(s.como('Cocinero'));
    expect(comandas.flatMap(({ platillos }) => platillos.map(({ nombre }) => nombre))).toEqual(['Sopa']);

    await cajero().hace(abrirCaja, { fondoCentavos: 0 });
    const { totalCentavos } = await cajero().hace(verCuenta, { cuentaId: cuenta?.id ?? '' });
    const pagos = [{ metodo: 'tarjeta' as const, montoCentavos: totalCentavos }];
    expect(await cajero().hace(cobrar, { cuentaId: cuenta?.id ?? '', totalCentavos, pagos })).toMatchObject({ terminada: true });
    expect(await uno.mira()).toMatchObject({ parada: 'pagada' });
  });

  it('cuenta a todos los que están, y queda a nombre de quien la tiene de fijo', async () => {
    const mapa = editorDe(s);
    await mapa.guardar({ mesas: [comoLaManda(await mapa.ver(), 1, { deFijoId: s.empleo('Mesera') })] });
    const [uno, otro] = [await s.sentado(1), await s.sentado(1)];
    await junta(otro, 'Agua');
    expect(await pide(uno, 'Sopa')).toMatchObject({ mesa: { mesero: 'Mesera' }, rondas: [{ fase: 'recibido' }] });
    expect(await cuentas()).toMatchObject([{ personas: 2, empleado_atiende_id: s.empleo('Mesera') }]);
    expect((await otro.mira()).lineas.map(({ nombre, ronda }) => [nombre, ronda !== null])).toEqual([
      ['Agua', true],
      ['Sopa', true],
    ]);
  });

  it('dos que piden al mismo tiempo abren una sola cuenta, y sale lo de los dos', async () => {
    const [uno, otro] = [await s.sentado(1), await s.sentado(1)];
    await junta(uno, 'Sopa');
    await junta(otro, 'Tacos');
    const salidas = await Promise.all([uno.intenta({ que: 'pedir' }), otro.intenta({ que: 'pedir' })]);
    // Lo de toda la mesa sale junto: quien llega segundo ya no encuentra nada que pedir.
    expect([...salidas].sort()).toEqual([null, 'vacio'].sort());
    const abiertas = await cuentas();
    expect(abiertas).toHaveLength(1);
    const { renglones } = await mesera().hace(verCuenta, { cuentaId: abiertas[0]?.id ?? '' });
    expect(renglones.map(({ nombre, enviado }) => [nombre, enviado]).sort()).toEqual([
      ['Sopa', true],
      ['Tacos', true],
    ]);
  });

  it('deja rastro de que la abrió la mesa, no un empleado', async () => {
    await pide(await s.sentado(1), 'Sopa');
    const rastro = await obtenerDb()
      .selectFrom('auditoria')
      .select(['accion', 'identidad_id', 'payload'])
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', 'in', ['portal.abrir', 'mesa.abrir'])
      .execute();
    expect(rastro).toMatchObject([
      { accion: 'portal.abrir', identidad_id: null, payload: { personas: 1, mesaId: s.mesa(1), rol: 'comensal' } },
    ]);
  });
});

describe('cuándo no se abre sola', () => {
  it('si lo confirma el mesero, o si sólo juntan cosas o llaman', async () => {
    const uno = await s.sentado(1);
    await junta(uno, 'Sopa');
    await uno.hace({ que: 'llamar', si: true });
    expect(await cuentas()).toEqual([]);
    await s.ajustar({ confirma: 'mesero' });
    expect(await uno.hace({ que: 'pedir' }, 'el-mismo')).toMatchObject(ESPERA);
    // El mismo toque, que llegó otra vez cuando el negocio ya había cambiado.
    await s.ajustar({ confirma: 'mesa' });
    expect(await uno.hace({ que: 'pedir' }, 'el-mismo')).toMatchObject(ESPERA);
    expect(await cuentas()).toEqual([]);
  });

  it('si está reservada, fuera de servicio o en una sección cerrada: espera, y el mesero la ve llamar', async () => {
    await mesera().hace(reservarMesa, { mesaId: s.mesa(1), hora: '23:59', nombre: 'Familia de prueba', personas: 2 });
    const reservada = await s.sentado(1);
    expect(await pide(reservada, 'Sopa')).toMatchObject(ESPERA);
    expect((await mesa(1)).llamada?.renglones).toHaveLength(1);

    const fuera = await s.sentado(2);
    await junta(fuera, 'Sopa');
    await mesera().hace(sacarDeServicio, { mesaId: s.mesa(2), motivo: 'Pata rota' });
    await fuera.intenta({ que: 'pedir' });

    const cerrada = await s.sentado(3);
    await junta(cerrada, 'Sopa');
    const zonaId = (await mesera().hace(verSalon, {})).zonas[0]?.id ?? '';
    await s.como('Dueña').hace(cerrarSeccion, { zonaId, cerrada: true });
    await cerrada.intenta({ que: 'pedir' });
    expect(await cuentas()).toEqual([]);
  });

  it('si la reservaron en línea para ese rato', async () => {
    const r = await conReservas(s, { elige: 'mapa', enLinea: 100 });
    await r.apartada('5541234567', { lugar: { mesa: s.mesa(1) }, min: alas(20) });
    r.pasan(7.5 * 60);
    const ahora = r.ahora();
    const pideAhora = async (numero: number) => {
      const uno = await s.sentado(numero);
      await junta(uno, 'Sopa');
      await s.pasan(-Math.round((ahora.getTime() - Date.now()) / 60_000));
      const huella = huellaDeLaLlave(uno.frasco.get(COOKIE_LUGAR) ?? '');
      const telefono = { organizacionId: s.negocio.organizacionId, huella, correlationId: randomUUID(), ahora };
      const { mesa: quedo } = await hacerGesto(telefono, { que: 'pedir', intento: 'uno', visto: {} });
      return quedo;
    };
    expect(await pideAhora(1)).toMatchObject(ESPERA);
    expect(await cuentas()).toEqual([]);
    // La de junto, que nadie apartó, sí.
    await obtenerDb().deleteFrom('portal_visitas').where('organizacion_id', '=', s.negocio.organizacionId).execute();
    expect(await pideAhora(2)).toMatchObject({ mesa: { abierta: true }, rondas: [{ fase: 'recibido' }] });
  });

  it('si no se pudo pedir, tampoco se abrió: la caja de hoy ya cerró, o el precio subió', async () => {
    const uno = await s.sentado(1);
    await junta(uno, 'Sopa');
    await obtenerDb()
      .updateTable('productos')
      .set({ precio_venta_centavos: 19_900n })
      .where('id', '=', s.platillo('Sopa'))
      .execute();
    expect(await uno.intenta({ que: 'pedir' })).toBe('subio');
    expect(await cuentas()).toEqual([]);

    await cajero().hace(abrirCaja, { fondoCentavos: 0 });
    await cajero().hace(cerrarCaja, { contadoCentavos: 0, fondoDeMananaCentavos: 0 });
    expect(await uno.intenta({ que: 'pedir' })).toBe('no-se-puede');
    expect(await cuentas()).toEqual([]);
    expect(await mesa(1)).toMatchObject({ estado: 'libre', cuentaId: null });
  });
});
