import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb, type Transaccion } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { ZodType } from 'zod';

import { abrirCaja } from '../caja/abrir.ts';
import { verPropinas } from '../caja/propinas.ts';
import type { DefinicionComando } from '../definicion.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { pasarMesa } from '../mesas/mover.ts';
import { liberarMesa } from '../mesas/soltar.ts';
import { unirMesas } from '../mesas/unir.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { comando } from '../produccion.ts';
import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import type { Quien } from '../pruebas/servicio.ts';
import { verRegistros } from '../registros/ver-registros.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { cobrar } from '../venta/cobrar.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { atenderMesa } from './atender.ts';
import { mandarLoQuePidieron } from './mandar.ts';

/** La mesa que se abrió sola no es de nadie: se queda con el primer mesero que va con ella. La que ya tiene quien la atienda, no cambia. */

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
  await s.ajustar({ confirma: 'mesa' });
});
afterAll(cerrarDb);

const LLAMAR = { que: 'llamar', si: true };
const mesaVista = async (numero: number, quien: Quien = 'Mesera') => {
  const mesa = (await s.como(quien).hace(verSalon, {})).mesas.find((una) => una.numero === numero);
  if (mesa === undefined) throw new Error(`No hay mesa ${String(numero)}.`);
  return mesa;
};
/** Pide desde su teléfono en una mesa libre: se abre sola y sin nadie a cargo. */
const sola = async (numero: number) => {
  const uno = await s.sentado(numero);
  await uno.hace({ que: 'sumar', platillo: s.platillo('Sopa'), cantidad: 1 });
  await uno.hace({ que: 'pedir' });
  const { cuentaId, atiende } = await mesaVista(numero);
  if (cuentaId === null || atiende !== null) throw new Error('No se abrió sola y sin nadie.');
  return { uno, cuentaId };
};
const llama = async (numero: number) => {
  const { uno, cuentaId } = await sola(numero);
  await uno.hace(LLAMAR);
  const hasta = (await mesaVista(numero)).llamada?.hasta ?? '';
  return { uno, cuentaId, toca: { mesaId: s.mesa(numero), hasta } };
};
const deQuienEs = (cuentaId: string) =>
  obtenerDb().selectFrom('ordenes').select('empleado_atiende_id as quien').where('id', '=', cuentaId).executeTakeFirstOrThrow();
const tramos = (cuentaId: string) =>
  obtenerDb()
    .selectFrom('relevos_atencion')
    .select('empleado_id as quien')
    .where('orden_id', '=', cuentaId)
    .where('hasta', 'is', null)
    .execute();
const anotado = async () =>
  (
    await obtenerDb()
      .selectFrom('auditoria')
      .select(['entidad_id as mesa', 'payload'])
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'mesa.atender')
      .orderBy('id')
      .execute()
  ).map(({ mesa, payload }) => ({ mesa, ...(payload as { cuentaId: string; seQuedo: boolean; empleoId: string }) }));

describe('atender una mesa que llama', () => {
  it('sin mesero: se queda con quien fue, con su cuenta y lo que tiene en cocina, y su teléfono lo sabe', async () => {
    const { uno, cuentaId, toca } = await llama(1);
    await s.como('Otro mesero').hace(atenderMesa, toca);

    expect(await mesaVista(1)).toMatchObject({ atiende: 'Otro mesero', llamada: null, cuentaId });
    expect(await deQuienEs(cuentaId)).toEqual({ quien: s.empleo('Otro mesero') });
    expect(await tramos(cuentaId)).toEqual([{ quien: s.empleo('Otro mesero') }]);
    const comandas = await obtenerDb().selectFrom('comandas').select('empleado_responsable_id as quien').where('orden_id', '=', cuentaId).execute();
    expect(comandas).toEqual([{ quien: s.empleo('Otro mesero') }]);
    // El teléfono sólo dice su primer nombre.
    expect(await uno.mira()).toMatchObject({ llama: null, mesa: { mesero: 'Otro' } });
  });

  it('con mesero: sólo deja de llamar; nadie se la quita', async () => {
    const { cuentaId } = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    const uno = await s.sentado(1);
    for (const quien of ['Otro mesero', 'Gerente', 'Cajero', 'Mesera'] as const) {
      await uno.hace(LLAMAR);
      const hasta = (await mesaVista(1)).llamada?.hasta ?? '';
      await s.como(quien).hace(atenderMesa, { mesaId: s.mesa(1), hasta });
      expect(await mesaVista(1)).toMatchObject({ atiende: 'Mesera', llamada: null });
    }
    expect(await deQuienEs(cuentaId)).toEqual({ quien: s.empleo('Mesera') });
    expect(await tramos(cuentaId)).toEqual([]);
    expect((await anotado()).map(({ seQuedo }) => seQuedo)).toEqual([false, false, false, false]);
  });

  it('dos a la vez: se queda con uno, y el otro lo ve', async () => {
    for (const mesa of [1, 2, 3]) {
      const { cuentaId, toca } = await llama(mesa);
      const los = ['Mesera', 'Otro mesero'] as const;
      const respuestas = await Promise.all(los.map((quien) => s.como(quien).intenta(atenderMesa, toca)));
      expect(respuestas.map(({ ok }) => ok)).toEqual([true, true]);

      const gano = (await mesaVista(mesa, 'Mesera')).atiende;
      expect(los).toContain(gano);
      expect(await mesaVista(mesa, 'Otro mesero')).toMatchObject({ atiende: gano, llamada: null });
      expect(await deQuienEs(cuentaId)).toEqual({ quien: s.empleo(gano as Quien) });
      expect(await tramos(cuentaId)).toEqual([{ quien: s.empleo(gano as Quien) }]);
      const suyos = (await anotado()).filter((uno) => uno.cuentaId === cuentaId);
      expect(suyos.map(({ seQuedo }) => seQuedo).sort()).toEqual([false, true]);
      expect(suyos.find(({ seQuedo }) => seQuedo)?.empleoId).toBe(s.empleo(gano as Quien));
    }
  });

  it('en un grupo, todas sus mesas', async () => {
    const { toca } = await llama(1);
    await s.como('Mesera').hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    const deQuien = async () => [(await mesaVista(1)).atiende, (await mesaVista(2)).atiende];
    expect(await deQuien()).toEqual([null, null]);
    await s.como('Mesera').hace(atenderMesa, toca);
    expect(await deQuien()).toEqual(['Mesera', 'Mesera']);
  });

  it('el mismo toque que llega otra vez no se la regresa a quien ya la pasó', async () => {
    const { cuentaId, toca } = await llama(1);
    const otraVez = () => s.como('Mesera', { clave: 'el-mismo-toque' }).hace(atenderMesa, toca);
    await otraVez();
    await s.como('Mesera').hace(pasarMesa, { cuentaId, meseroId: s.empleo('Otro mesero') });
    await otraVez();
    expect((await mesaVista(1)).atiende).toBe('Otro mesero');
    expect(await anotado()).toHaveLength(1);
  });

  it('un toque de la gente de antes no le da la mesa de los que llegaron después', async () => {
    const cajero = s.como('Cajero', { aparato: 'caja' });
    await cajero.hace(abrirCaja, { fondoCentavos: 0 });
    const { cuentaId, toca } = await llama(1);
    const { totalCentavos } = await cajero.hace(verCuenta, { cuentaId });
    await cajero.hace(cobrar, { cuentaId, totalCentavos, pagos: [{ metodo: 'tarjeta', montoCentavos: totalCentavos }] });
    await s.como('Mesera').hace(liberarMesa, { mesaId: s.mesa(1) });

    const nueva = await llama(1);
    await s.como('Mesera').hace(atenderMesa, toca);
    expect(await mesaVista(1)).toMatchObject({ atiende: null, cuentaId: nueva.cuentaId });
    expect((await mesaVista(1)).llamada).not.toBeNull();
  });

  it('sin abrir no es de nadie todavía: sólo deja de llamar, y la abre quien los siente', async () => {
    const uno = await s.sentado(1);
    await uno.hace(LLAMAR);
    const hasta = (await mesaVista(1)).llamada?.hasta ?? '';
    await s.como('Mesera').hace(atenderMesa, { mesaId: s.mesa(1), hasta });
    expect(await mesaVista(1)).toMatchObject({ estado: 'libre', atiende: null, llamada: null });
  });

  it('sólo quien atiende el piso, y de esa sucursal', async () => {
    const { cuentaId, toca } = await llama(1);
    for (const quien of ['Cocinero', 'Almacenista'] as const) {
      expect(await s.como(quien).intenta(atenderMesa, toca)).toMatchObject({ ok: false });
    }
    expect(await s.como('Mesera', { aparato: 'alla' }).intenta(atenderMesa, toca)).toMatchObject({ ok: false });
    expect(await deQuienEs(cuentaId)).toEqual({ quien: null });
    expect((await mesaVista(1)).llamada).not.toBeNull();
  });
});

describe('lo que sigue de que ya es suya', () => {
  it('la propina de esa cuenta es de quien la atendió, no «sin asignar»', async () => {
    const cajero = s.como('Cajero', { aparato: 'caja' });
    await cajero.hace(abrirCaja, { fondoCentavos: 0 });
    const { cuentaId, toca } = await llama(1);
    const { totalCentavos } = await cajero.hace(verCuenta, { cuentaId });
    await s.como('Mesera').hace(atenderMesa, toca);
    // Que sea de alguien no le mueve nada a lo que deben.
    expect((await cajero.hace(verCuenta, { cuentaId })).totalCentavos).toBe(totalCentavos);
    await cajero.hace(cobrar, {
      cuentaId,
      totalCentavos,
      pagos: [{ metodo: 'tarjeta', montoCentavos: totalCentavos, propinaCentavos: 1_500 }],
    });
    const pagos = await obtenerDb().selectFrom('pagos').select('empleado_atiende_id as quien').where('orden_id', '=', cuentaId).execute();
    expect(pagos).toEqual([{ quien: s.empleo('Mesera') }]);
  });

  it('Registros cuenta que se quedó con ella; que sólo apagó el aviso, no', async () => {
    const { uno, toca } = await llama(1);
    await s.como('Mesera').hace(atenderMesa, toca);
    await uno.hace(LLAMAR);
    await s.como('Otro mesero').hace(atenderMesa, { mesaId: s.mesa(1), hasta: (await mesaVista(1)).llamada?.hasta ?? '' });
    const vistos = await s.como('Gerente').hace(verRegistros, {});
    if ('igual' in vistos) throw new Error('Contestó que sigue igual.');
    const suyos = vistos.hechos.filter(({ que }) => que === 'mesa_atendida');
    expect(suyos).toMatchObject([{ familia: 'venta', dice: 'se quedó con la mesa 1, que llamaba', quien: { nombre: 'Mesera' } }]);
    expect(suyos[0]?.hilos.map(({ tipo }) => tipo)).toEqual(['cuenta', 'persona']);
  });
});

/** Cada puesto del piso. El equipo de prueba no trae a nadie de administración: entra la gerente con ese puesto. */
const LOS_CINCO = { mesero: 'Mesera', cajero: 'Cajero', gerente: 'Gerente', administrador: 'Gerente', dueno: 'Dueña' } as const;
type Puesto = keyof typeof LOS_CINCO;
const PUESTOS = Object.keys(LOS_CINCO) as Puesto[];
const SOLO_EL_MESERO = { mesero: 'Mesera', cajero: null, gerente: null, administrador: null, dueno: null };

const conPuesto =
  (rol: Puesto) =>
  async <E extends ZodType, S>(accion: DefinicionComando<Transaccion, E, S>, entrada: E['_input']): Promise<S> => {
    const { organizacionId, sucursalId, equipo } = s.negocio;
    const persona = equipo.find(({ nombre }) => nombre === LOS_CINCO[rol]);
    if (persona === undefined) throw new Error(`No hay nadie con el puesto ${rol}.`);
    const { identidadId, empleoId } = persona;
    const hecho = await comando(accion, {
      entrada,
      ambito: { organizacionId, sucursalId, terminalId: s.aparatos.piso, identidadId, empleoId, rol },
      autoriza: null,
      pimienta: 'p'.repeat(32),
      idempotencyKey: randomUUID(),
    });
    if (hecho.ok) return hecho.datos;
    throw new Error(`${rol}, ${accion.nombre}: ${JSON.stringify(hecho.error)}`);
  };
/** Cada puesto en su mesa. Dice a nombre de quién quedó cada una. */
const cadaQuien = async (va: (rol: Puesto, numero: number) => Promise<unknown>) => {
  const quedo: Partial<Record<Puesto, string | null>> = {};
  for (const [i, rol] of PUESTOS.entries()) {
    await va(rol, i + 1);
    const { atiende, llamada } = await mesaVista(i + 1);
    expect(llamada).toBeNull();
    quedo[rol] = atiende;
  }
  return quedo;
};
const pide = async (numero: number, platillo: string) => {
  const uno = await s.sentado(numero);
  await uno.hace({ que: 'sumar', platillo: s.platillo(platillo), cantidad: 1 });
  await uno.hace({ que: 'pedir' });
};
/** Lo que esa mesa pidió y espera a que alguien lo confirme, como lo manda la pantalla. */
const loQueEspera = async (numero: number) => ({
  mesaId: s.mesa(numero),
  renglones: ((await mesaVista(numero)).llamada?.renglones ?? []).map(({ renglonId, cantidad }) => ({ renglonId, cantidad })),
});
/** Se abren solas y sin nadie; lo siguiente que piden ya espera a que lo confirmen. */
const abiertasQuePiden = async (...numeros: readonly number[]) => {
  const cuentas = new Map<number, string>();
  for (const numero of numeros) cuentas.set(numero, (await sola(numero)).cuentaId);
  await s.ajustar({ confirma: 'mesero' });
  for (const numero of numeros) await pide(numero, 'Tacos');
  return cuentas;
};

describe('sólo se la queda quien tiene puesto de mesero', () => {
  it('al tocar «Atender»: los demás apagan el aviso y sigue sin nadie', async () => {
    const quedo = await cadaQuien(async (rol, numero) => {
      const { toca } = await llama(numero);
      await conPuesto(rol)(atenderMesa, toca);
    });
    expect(quedo).toEqual(SOLO_EL_MESERO);
    expect((await anotado()).map(({ seQuedo }) => seQuedo)).toEqual([true, false, false, false, false]);
  });

  it('al confirmar lo que pidieron desde su teléfono', async () => {
    const cuentas = await abiertasQuePiden(1, 2, 3, 4, 5);
    const quedo = await cadaQuien(async (rol, numero) =>
      expect(await conPuesto(rol)(mandarLoQuePidieron, await loQueEspera(numero))).toMatchObject({ piezas: 1 }),
    );
    expect(quedo).toEqual(SOLO_EL_MESERO);
    // Lo demás de la mesa queda igual que si la confirma la caja.
    const [deMesera, deCaja] = [await mesaVista(1), await mesaVista(2)];
    expect([deMesera.estado, deMesera.personas]).toEqual([deCaja.estado, deCaja.personas]);
    // Con todo lo suyo: también la comida que ya estaba en cocina.
    const suya = cuentas.get(1) ?? '';
    expect(await deQuienEs(suya)).toEqual({ quien: s.empleo('Mesera') });
    expect(await tramos(suya)).toEqual([{ quien: s.empleo('Mesera') }]);
    const comandas = await obtenerDb().selectFrom('comandas').select('empleado_responsable_id as quien').where('orden_id', '=', suya).execute();
    expect(comandas).toEqual([{ quien: s.empleo('Mesera') }, { quien: s.empleo('Mesera') }]);
    for (const numero of [2, 3, 4, 5]) expect(await tramos(cuentas.get(numero) ?? '')).toEqual([]);
  });

  it('al confirmarlo con la mesa sin abrir', async () => {
    await s.ajustar({ confirma: 'mesero' });
    const quedo = await cadaQuien(async (rol, numero) => {
      await pide(numero, 'Sopa');
      await conPuesto(rol)(mandarLoQuePidieron, { ...(await loQueEspera(numero)), abrirPara: 2 });
    });
    expect(quedo).toEqual(SOLO_EL_MESERO);
  });

  it('con «Ya les avisé»: se acabó todo lo que pidieron', async () => {
    const cuentas = await abiertasQuePiden(1, 2, 3, 4, 5);
    const quedo = await cadaQuien(async (rol, numero) => {
      const cuentaId = cuentas.get(numero) ?? '';
      const { renglones } = await conPuesto(rol)(verCuenta, { cuentaId });
      const hasta = (await mesaVista(numero)).llamada?.hasta ?? '';
      await conPuesto(rol)(guardarRenglones, { cuentaId, quitar: renglones.filter(({ enviado }) => !enviado).map(({ id }) => id) });
      await conPuesto(rol)(atenderMesa, { mesaId: s.mesa(numero), hasta });
    });
    expect(quedo).toEqual(SOLO_EL_MESERO);
  });

  it('la que confirma la caja sin abrir es de quien la tiene de fijo, si alguien la tiene', async () => {
    await s.ajustar({ confirma: 'mesero' });
    await obtenerDb().updateTable('mesas').set({ empleado_asignado_id: s.empleo('Otro mesero') }).where('id', '=', s.mesa(1)).execute();
    await pide(1, 'Sopa');
    await s.como('Cajero').hace(mandarLoQuePidieron, { ...(await loQueEspera(1)), abrirPara: 2 });
    expect((await mesaVista(1)).atiende).toBe('Otro mesero');
  });

  it('confirmar lo de una que ya es de alguien no se la quita', async () => {
    await s.ajustar({ confirma: 'mesero' });
    await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    await pide(1, 'Sopa');
    await s.como('Otro mesero').hace(mandarLoQuePidieron, await loQueEspera(1));
    expect((await mesaVista(1)).atiende).toBe('Mesera');
  });

  it('la caja y un mesero a la vez: es del mesero, llegue quien llegue primero', async () => {
    for (const mesa of [1, 2, 3]) {
      const { cuentaId, toca } = await llama(mesa);
      const respuestas = await Promise.all((['Cajero', 'Mesera'] as const).map((quien) => s.como(quien).intenta(atenderMesa, toca)));
      expect(respuestas.map(({ ok }) => ok)).toEqual([true, true]);
      expect(await deQuienEs(cuentaId)).toEqual({ quien: s.empleo('Mesera') });
    }
  });

  it('la que tocó la caja la puede tomar después un mesero, o pasársela la gerencia', async () => {
    const { uno, cuentaId, toca } = await llama(1);
    await s.como('Cajero').hace(atenderMesa, toca);
    await uno.hace(LLAMAR);
    await s.como('Mesera').hace(atenderMesa, { mesaId: s.mesa(1), hasta: (await mesaVista(1)).llamada?.hasta ?? '' });
    expect((await mesaVista(1)).atiende).toBe('Mesera');
    await s.como('Gerente').hace(pasarMesa, { cuentaId, meseroId: s.empleo('Gerente') });
    expect((await mesaVista(1)).atiende).toBe('Gerente');
  });

  it('al cobrar una que sólo tocó la caja, su propina sale sin asignar', async () => {
    const cajero = s.como('Cajero', { aparato: 'caja' });
    await cajero.hace(abrirCaja, { fondoCentavos: 0 });
    const atendida = await llama(1);
    await cajero.hace(atenderMesa, atendida.toca);
    await s.ajustar({ confirma: 'mesero' });
    await pide(2, 'Sopa');
    const { cuenta: confirmada } = await cajero.hace(mandarLoQuePidieron, { ...(await loQueEspera(2)), abrirPara: 2 });
    for (const [cuentaId, propinaCentavos] of [[atendida.cuentaId, 1_500], [confirmada.id, 900]] as const) {
      const { totalCentavos } = await cajero.hace(verCuenta, { cuentaId });
      await cajero.hace(cobrar, { cuentaId, totalCentavos, pagos: [{ metodo: 'tarjeta', montoCentavos: totalCentavos, propinaCentavos }] });
    }
    const { propinas, sinAsignar } = await cajero.hace(verPropinas, {});
    expect(new Map(sinAsignar.map(({ cuentaId, centavos }) => [cuentaId, centavos]))).toEqual(
      new Map([[atendida.cuentaId, 1_500], [confirmada.id, 900]]),
    );
    expect(propinas.flatMap(({ persona }) => persona?.nombre ?? [])).toEqual([]);
  });

  it('Registros lo dice también al confirmar, y sólo si se quedó con ella', async () => {
    await abiertasQuePiden(1, 2);
    await s.como('Mesera').hace(mandarLoQuePidieron, await loQueEspera(1));
    await s.como('Cajero').hace(mandarLoQuePidieron, await loQueEspera(2));
    const vistos = await s.como('Gerente').hace(verRegistros, {});
    if ('igual' in vistos) throw new Error('Contestó que sigue igual.');
    const dicen = vistos.hechos.filter(({ que, quien }) => que === 'a_cocina' && quien !== null).map(({ quien, dice }) => [quien?.nombre, dice]);
    expect(dicen.sort()).toEqual([
      ['Cajero', 'mandó lo que la mesa 2 pidió con su teléfono'],
      ['Mesera', 'mandó lo que la mesa 1 pidió con su teléfono y se quedó con ella'],
    ]);
  });
});
