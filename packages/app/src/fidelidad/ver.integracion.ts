import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { anadirCliente } from '../clientes/cambiar.ts';
import { TELEFONOS_SIN_NADIE } from '../clientes/telefonos-de-nadie.ts';
import { verClientes } from '../clientes/ver.ts';
import { comando } from '../produccion.ts';
import { cobrada, encender, noPorque, ponerTarjeta, type TarjetaDePrueba } from '../pruebas/fidelidad.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { canjear } from './canjear.ts';
import { borrarTarjeta, ponerDelEquipo } from './de-quien-es.ts';
import { deshacerDeTarjeta } from './deshacer.ts';
import { sumar, sumarAMano } from './sumar.ts';
import { buscarTarjeta, verComoVa, verRegistro, verTarjeta } from './ver.ts';

const DIA = 86_400_000;
const SOPA = 9_633;
const SIN_PERMISO = { ok: false, error: { codigo: 'SIN_PERMISO' } };
let s: Servicio;
let ana: TarjetaDePrueba;
beforeEach(async () => {
  s = await servicioDePrueba();
  ana = await ponerTarjeta(s, { nombre: 'Ana Pérez', telefono: '5512345678' });
  await encender(s, { topes: { porDia: 5 } });
});
afterAll(cerrarDb);

const mano = (cuanto: number) => s.como('Gerente').hace(sumarAMano, { tarjeta: ana.id, cuanto, motivo: 'Tarjeta de papel' });
const canjeaElPrimero = async () => {
  const { avance } = await s.como('Mesera').hace(verTarjeta, { tarjeta: ana.id });
  const premio = avance.ganados[0]?.id ?? '';
  return s.como('Gerente').hace(canjear, { tarjeta: ana.id, premio, vio: { saldo: 0, en: 0 } });
};

describe('buscar una tarjeta', () => {
  const busca = (texto: string) => s.como('Mesera').hace(buscarTarjeta, { texto });

  it('por el teléfono completo, sus últimos cuatro o el nombre; el teléfono entero no sale', async () => {
    await mano(3);
    await mano(1);
    const suya = { id: ana.id, nombre: 'Ana Pérez', termina: '5678', saldo: 4, premios: 1 };
    for (const texto of ['55 1234 5678', '5678', 'perez', ' ANA  pér ']) expect([texto, await busca(texto)]).toEqual([texto, [suya]]);
  });

  it('con menos o con cifras de más, nada; y el comodín no es un comodín', async () => {
    for (const texto of ['', 'an', '567', '45678', '512345678', '15512345678', '%%%', '___', 'an%', '1234']) {
      expect([texto, await busca(texto)]).toEqual([texto, []]);
    }
  });

  it('cinco cuando mucho, y ninguna de otro negocio ni borrada', async () => {
    for (let cual = 0; cual < 6; cual += 1) await ponerTarjeta(s, { nombre: `Carlos ${String(cual)}` });
    expect(await busca('carlos')).toHaveLength(5);
    const otro = await servicioDePrueba();
    await encender(otro);
    expect(await otro.como('Mesera').hace(buscarTarjeta, { texto: '5512345678' })).toEqual([]);
    await s.como('Dueña').hace(borrarTarjeta, { tarjeta: ana.id });
    expect(await busca('5678')).toEqual([]);
  });
});

describe('buscar teléfonos que no son de nadie', () => {
  const deNadie = (n: number) => `55${String(10_000_000 + n)}`;
  const DEMASIADOS = { ok: false, error: { codigo: 'DEMASIADOS_INTENTOS', datos: { esperaSegundos: expect.any(Number) } } };

  it('se cuentan juntos los de Clientes y los de las tarjetas, por persona y por día', async () => {
    const enTarjetas = (texto: string, quien: 'Mesera' | 'Cajero' | 'Gerente' = 'Mesera') => s.como(quien).intenta(buscarTarjeta, { texto });
    const enClientes = (busca: string) => s.como('Mesera').intenta(verClientes, { busca });
    const DE_AQUI = 25;
    for (let n = 0; n < TELEFONOS_SIN_NADIE.intentos; n += 1) {
      expect(await (n < DE_AQUI ? enTarjetas : enClientes)(deNadie(n))).toMatchObject({ ok: true });
    }
    expect(await enTarjetas(deNadie(99))).toMatchObject(DEMASIADOS);
    expect(await enTarjetas('5512345678')).toMatchObject(DEMASIADOS);
    expect(await enClientes(deNadie(99))).toMatchObject(DEMASIADOS);
    // Por nombre o por los últimos cuatro, igual que siempre; y es de cada quien.
    for (const texto of ['5678', 'ana']) expect(await enTarjetas(texto)).toMatchObject({ ok: true, datos: [{ id: ana.id }] });
    expect(await enTarjetas('5512345678', 'Cajero')).toMatchObject({ ok: true, datos: [{ id: ana.id }] });
  });

  it('el que sí es de alguien no cuenta, tenga tarjeta o sólo ficha', async () => {
    const { cliente } = await s.como('Gerente').hace(anadirCliente, { nombre: 'Luis', telefono: '5510479925' });
    const busca = (texto: string) => s.como('Mesera').intenta(buscarTarjeta, { texto });
    for (let n = 1; n < TELEFONOS_SIN_NADIE.intentos; n += 1) await s.como('Mesera').hace(verClientes, { busca: deNadie(n) });
    for (let vez = 0; vez < 4; vez += 1) {
      expect(await busca('5512345678')).toMatchObject({ ok: true, datos: [{ id: ana.id }] });
      expect(await busca('5510479925')).toMatchObject({ ok: true, datos: [{ id: cliente, sinTarjeta: true }] });
    }
    expect(await busca(deNadie(0))).toMatchObject({ ok: true, datos: [] });
    expect(await busca(deNadie(0))).toMatchObject(DEMASIADOS);
  });
});

describe('ver una tarjeta', () => {
  it('cómo va, cuándo vence y su historia, sin lo que cuestan los premios', async () => {
    await mano(3);
    await mano(1);
    const vista = await s.como('Mesera').hace(verTarjeta, { tarjeta: ana.id });
    expect(vista).toMatchObject({
      nombre: 'Ana Pérez',
      avance: { como: 'visitas', saldo: 4, cuantas: 8, sigue: { premio: { id: 'postre' }, falta: 4 } },
      historia: [{ que: 'gano', premio: 'Café de olla' }, { que: 'sumo', cuanto: 1 }, { que: 'sumo', cuanto: 3 }],
    });
    expect(new Date(vista.vence ?? 0).getTime()).toBeGreaterThan(Date.now() + 360 * DIA);
    expect(JSON.stringify(vista)).not.toMatch(/costo|5512345678/);
  });

  it('sin nada juntado no vence, y la de otro negocio no está', async () => {
    expect((await s.como('Mesera').hace(verTarjeta, { tarjeta: ana.id })).vence).toBeNull();
    const otro = await servicioDePrueba();
    await encender(otro);
    expect(await otro.como('Dueña').intenta(verTarjeta, { tarjeta: ana.id })).toMatchObject(noPorque('sin-tarjeta'));
  });
});

describe('borrar una tarjeta y decir de quién es', () => {
  it('quita quién era, su código y su equipo; lo que pasó se queda', async () => {
    await mano(2);
    await s.como('Dueña').hace(ponerDelEquipo, { tarjeta: ana.id, empleadoId: s.empleo('Mesera') });
    expect(await s.como('Gerente').intenta(borrarTarjeta, { tarjeta: ana.id })).toMatchObject(SIN_PERMISO);
    expect(await s.como('Dueña').hace(borrarTarjeta, { tarjeta: ana.id })).toEqual({ tarjeta: ana.id });
    expect(await s.como('Dueña').intenta(borrarTarjeta, { tarjeta: ana.id })).toMatchObject(noPorque('sin-tarjeta'));
    const fila = await obtenerDb().selectFrom('fidelidad_tarjetas').selectAll().where('id', '=', ana.id).executeTakeFirst();
    expect(fila).toMatchObject({ nombre: null, telefono: null, llave: null, empleado_id: null, paso: null });
    const { renglones } = await s.como('Gerente').hace(verRegistro, { desde: null });
    expect(renglones).toMatchObject([{ que: 'mano', cuanto: 2, nombre: '' }]);
    // Su teléfono queda libre para otra.
    await ponerTarjeta(s, { telefono: '5512345678' });
  });

  it('del equipo la pone la dirección, y sólo con alguien de este negocio', async () => {
    const entrada = { tarjeta: ana.id, empleadoId: s.empleo('Mesera') };
    expect(await s.como('Gerente').intenta(ponerDelEquipo, entrada)).toMatchObject(SIN_PERMISO);
    const otro = await servicioDePrueba();
    const ajena = { tarjeta: ana.id, empleadoId: otro.empleo('Mesera') };
    expect(await s.como('Dueña').intenta(ponerDelEquipo, ajena)).toMatchObject({ ok: false });
    expect(await s.como('Dueña').hace(ponerDelEquipo, { ...entrada, empleadoId: null })).toEqual({ tarjeta: ana.id });
  });
});

describe('el registro', () => {
  const leeDesde = (desde: string | null) => s.como('Dueña').hace(verRegistro, { desde });

  it('dice qué, quién y con permiso de quién; lo que se revirtió junto sale una vez', async () => {
    await mano(3);
    const { movimiento } = await s.como('Mesera', { autoriza: 'Gerente' })
      .hace(sumarAMano, { tarjeta: ana.id, cuanto: 1, motivo: 'No traía su teléfono' });
    await s.como('Gerente').hace(deshacerDeTarjeta, { movimiento });
    const { renglones, sigue } = await s.como('Gerente').hace(verRegistro, { desde: null });
    expect(sigue).toBeNull();
    expect(renglones).toMatchObject([
      { que: 'deshace', cuanto: -1, quien: 'Gerente', nombre: 'Ana Pérez' },
      { que: 'gana', premio: 'Café de olla' },
      { que: 'mano', cuanto: 1, quien: 'Mesera', autorizo: 'Gerente', motivo: 'No traía su teléfono' },
      { que: 'mano', cuanto: 3, quien: 'Gerente', autorizo: null },
    ]);
  });

  it('por partes, sin repetir ni saltarse ninguno', async () => {
    const { organizacionId, sucursalId } = s.negocio;
    const filas = Array.from({ length: 125 }, () => {
      const id = crypto.randomUUID();
      return {
        id, grupo_id: id, organizacion_id: organizacionId, sucursal_id: sucursalId, tarjeta_id: ana.id, que: 'mano',
        de: 'visitas', cuanto: 1, motivo: 'De prueba', dia: '2026-12-24',
      };
    });
    await obtenerDb().insertInto('fidelidad_movimientos').values(filas).execute();
    const una = await leeDesde(null);
    const dos = await leeDesde(una.sigue);
    const tres = await leeDesde(dos.sigue);
    expect([una, dos, tres].map(({ renglones }) => renglones.length)).toEqual([60, 60, 5]);
    expect(tres.sigue).toBeNull();
    expect(new Set([una, dos, tres].flatMap(({ renglones }) => renglones.map(({ id }) => id))).size).toBe(125);
  });

  it('es de gerencia, y cada gerente ve lo de su sucursal', async () => {
    await mano(1);
    for (const quien of ['Mesera', 'Cajero'] as const) {
      expect(await s.como(quien).intenta(verRegistro, { desde: null })).toMatchObject(SIN_PERMISO);
      expect(await s.como(quien).intenta(verComoVa, {})).toMatchObject(SIN_PERMISO);
    }
    expect((await s.como('Gerente', { aparato: 'alla' }).hace(verRegistro, { desde: null })).renglones).toEqual([]);
    expect((await s.como('Dueña', { aparato: null }).hace(verRegistro, { desde: null })).renglones).toHaveLength(1);
    // Un gerente cuya sesión no tiene sucursal no ve todas: no ve ninguna.
    const suyo = s.negocio.equipo.find(({ nombre }) => nombre === 'Gerente');
    const ambito = {
      organizacionId: s.negocio.organizacionId, sucursalId: null, terminalId: null, rol: 'gerente' as const,
      identidadId: suyo?.identidadId ?? '', empleoId: suyo?.empleoId ?? '',
    };
    const suelto = { ambito, autoriza: null, idempotencyKey: crypto.randomUUID(), pimienta: 'p'.repeat(32) };
    expect(await comando(verRegistro, { ...suelto, entrada: { desde: null } })).toMatchObject({ ok: false });
    expect(await comando(verComoVa, { ...suelto, entrada: {} })).toMatchObject({ ok: false });
  });
});

describe('cómo va el programa', () => {
  it('cuenta tarjetas, visitas, premios y lo que costaron; lo deshecho no', async () => {
    await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
    await ponerTarjeta(s, { nombre: 'De hace mucho', alta: new Date(Date.now() - 60 * DIA) });
    const suma = async (cuentaId: string) => s.como('Mesera').hace(sumar, { tarjeta: ana.id, cuentaId });
    await suma(await cobrada(s, 1, [['Sopa']]));
    await suma(await cobrada(s, 2, [['Sopa']]));
    const { movimiento } = await suma(await cobrada(s, 3, [['Sopa']]));
    await s.como('Gerente').hace(deshacerDeTarjeta, { movimiento });
    await mano(2);
    await canjeaElPrimero();
    expect(await s.como('Gerente').hace(verComoVa, {})).toEqual({
      tarjetas: 2, nuevas: 1, volvieron: 1, semanas: [0, 0, 0, 0, 0, 0, 0, 2], canjes: 1, regaladoCentavos: 1_400,
      consumidoCentavos: SOPA * 2, porVencer: 0, revisar: [],
      codigos: { hoy: 0, alcanza: 600, sonMuchos: false },
    });
    // Borrada, ya no es una de las que volvieron; lo que consumió y lo que se le regaló sí pasó.
    await s.como('Dueña').hace(borrarTarjeta, { tarjeta: ana.id });
    expect(await s.como('Gerente').hace(verComoVa, {})).toMatchObject({
      tarjetas: 1, volvieron: 0, canjes: 1, regaladoCentavos: 1_400, consumidoCentavos: SOPA * 2,
    });
  });

  it('avisa de lo que vence en un mes', async () => {
    await mano(2);
    const en = (dias: number) => ({ ahora: new Date(Date.now() + dias * DIA) });
    const porVencer = async (dias: number) => (await s.como('Gerente', en(dias)).hace(verComoVa, {})).porVencer;
    expect([await porVencer(300), await porVencer(350), await porVencer(400)]).toEqual([0, 1, 0]);
  });

  it('señala a quien suma mucho a mano', async () => {
    for (let cual = 0; cual < 5; cual += 1) await mano(1);
    expect((await s.como('Dueña').hace(verComoVa, {})).revisar).toEqual([
      { que: 'a-mano', quien: 'Gerente', tarjeta: null, veces: 5 },
    ]);
  });

  it('que un cliente venga seguido y sume solo no es de llamar la atención, salvo que sea demasiado', async () => {
    await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
    const cuenta = await cobrada(s, 1, [['Sopa']]);
    const { organizacionId, sucursalId } = s.negocio;
    const suma = async (veces: number, como: 'telefono' | null) => {
      const filas = Array.from({ length: veces }, () => {
        const id = crypto.randomUUID();
        return {
          id, grupo_id: id, organizacion_id: organizacionId, sucursal_id: sucursalId, tarjeta_id: ana.id, que: 'visita',
          de: 'visitas', cuanto: 1, cuenta_id: cuenta, regla: '{}', consumo_centavos: 0n, como,
          empleado_id: s.empleo('Cajero'), dia: '2026-12-24',
        };
      });
      await obtenerDb().insertInto('fidelidad_movimientos').values(filas).execute();
      return (await s.como('Dueña').hace(verComoVa, {})).revisar;
    };
    const deSuCuenta = (veces: number) => ({ que: 'misma-tarjeta', quien: 'Cajero', tarjeta: 'Ana Pérez', veces });
    expect(await suma(14, null)).toEqual([]);
    expect(await suma(1, null)).toEqual([deSuCuenta(15)]);
    // Las que alguien suma por su teléfono llaman la atención mucho antes.
    expect(await suma(5, 'telefono')).toEqual([deSuCuenta(15), deSuCuenta(5)]);
  });
});
