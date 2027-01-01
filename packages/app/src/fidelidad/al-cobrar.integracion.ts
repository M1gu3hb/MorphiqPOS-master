import { randomUUID } from 'node:crypto';

import type { TarjetaAlCobrar } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { ponerCliente } from '../clientes/en-la-cuenta.ts';
import { anadirCliente } from '../clientes/cambiar.ts';
import { verClientes } from '../clientes/ver.ts';
import { comando } from '../produccion.ts';
import { atender } from '../pruebas/atender.ts';
import { encender, noPorque, ponerTarjeta } from '../pruebas/fidelidad.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { hacerTarjeta } from './de-su-ficha.ts';
import { ponerDelEquipo } from './de-quien-es.ts';
import { sumar } from './sumar.ts';
import { buscarTarjeta, verRegistro, verTarjeta } from './ver.ts';

let s: Servicio;
/** Cada quien en una mesa que no se ha usado. */
let mesa: number;
beforeEach(async () => {
  s = await servicioDePrueba();
  mesa = 0;
  await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
});
afterAll(cerrarDb);

const cajero = (senas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const alta = async (nombre: string, telefono: string | null) =>
  (await s.como('Gerente').hace(anadirCliente, { nombre, telefono })).cliente;

/** Una mesa con ese cliente, lista para cobrarse. */
async function conCliente(cliente: string | null) {
  mesa += 1;
  const { id: cuentaId, totalCentavos } = await atender(s, mesa, [['Sopa', 2]]);
  if (cliente !== null) await cajero().hace(ponerCliente, { cuentaId, clienteId: cliente });
  return { cuentaId, totalCentavos, pagos: [{ metodo: 'efectivo' as const, montoCentavos: totalCentavos }] };
}
const viene = async (cliente: string | null) => {
  const cuenta = await conCliente(cliente);
  return { cuentaId: cuenta.cuentaId, hecho: await cajero().hace(cobrar, cuenta) };
};
const susTarjetas = (telefono: string) =>
  obtenerDb()
    .selectFrom('fidelidad_tarjetas')
    .select(['id', 'nombre'])
    .where('organizacion_id', '=', s.negocio.organizacionId)
    .where('telefono', '=', telefono)
    .execute();
const sumo = (tarjeta: TarjetaAlCobrar | undefined) => {
  if (tarjeta === undefined || 'no' in tarjeta) throw new Error(`no sumó: ${JSON.stringify(tarjeta)}`);
  return tarjeta;
};

describe('al cobrar la cuenta de un cliente', () => {
  it('apagada no dice nada ni hace ninguna tarjeta', async () => {
    const lola = await alta('Lola', '5527184401');
    const { hecho } = await viene(lola);
    expect(hecho).toMatchObject({ terminada: true });
    expect(hecho).not.toHaveProperty('tarjeta');
    expect(await susTarjetas('5527184401')).toEqual([]);
  });

  it('la hace con su ficha y suma sola; la siguiente suma en la misma', async () => {
    await encender(s, { topes: { porDia: 5 } });
    const lola = await alta('Lola Beltrán', '55 2718 4402');
    const una = sumo((await viene(lola)).hecho.tarjeta);
    expect(una).toMatchObject({ cuanto: 1, saldo: 1, gano: [], avance: { como: 'visitas', saldo: 1, sigue: { falta: 3 } } });
    expect(await susTarjetas('5527184402')).toEqual([{ id: una.tarjeta, nombre: 'Lola Beltrán' }]);
    const otra = sumo((await viene(lola)).hecho.tarjeta);
    expect(otra).toMatchObject({ tarjeta: una.tarjeta, saldo: 2 });
    // En el registro, quién cobró, y que nadie la buscó.
    const { renglones } = await s.como('Dueña').hace(verRegistro, { desde: null });
    expect(renglones[0]).toMatchObject({ que: 'visita', nombre: 'Lola Beltrán', quien: 'Cajero', como: null, autorizo: null });
  });

  it('usa la que ya tenía con ese teléfono', async () => {
    await encender(s);
    const suya = await ponerTarjeta(s, { nombre: 'Rosa', telefono: '5527184403' });
    const rosa = await alta('Rosa M', '+52 1 55 2718 4403');
    expect(sumo((await viene(rosa)).hecho.tarjeta).tarjeta).toBe(suya.id);
  });

  it('sin cliente no dice nada; sin teléfono, que no lleva', async () => {
    await encender(s);
    expect((await viene(null)).hecho).not.toHaveProperty('tarjeta');
    expect((await viene(await alta('Beto', null))).hecho.tarjeta).toEqual({ tarjeta: null, no: 'sin-telefono' });
  });

  it('una vez por cuenta: repetir el cobro o sumarla después no la suma otra vez', async () => {
    await encender(s);
    const memo = await alta('Memo', '5527184404');
    const cuenta = await conCliente(memo);
    const clave = randomUUID();
    const primera = await cajero({ clave }).intenta(cobrar, cuenta);
    const repetida = await cajero({ clave }).intenta(cobrar, cuenta);
    expect(repetida).toMatchObject({ ok: true, reintento: true, datos: { tarjeta: { saldo: 1 } } });
    const { tarjeta } = sumo(primera.ok ? primera.datos.tarjeta : undefined);
    expect(await cajero().intenta(sumar, { tarjeta, cuentaId: cuenta.cuentaId })).toMatchObject(noPorque('cuenta-usada'));
    expect(await s.como('Mesera').hace(verTarjeta, { tarjeta })).toMatchObject({ avance: { saldo: 1 } });
  });

  it('pagada en partes, suma hasta que se termina', async () => {
    await encender(s);
    const nora = await alta('Nora', '5527184405');
    const { cuentaId, totalCentavos } = await conCliente(nora);
    const pagos = [{ metodo: 'efectivo' as const, montoCentavos: 5_000 }];
    const abono = await cajero().hace(cobrar, { cuentaId, totalCentavos, abono: true, pagos });
    expect(abono).not.toHaveProperty('tarjeta');
    const falta = totalCentavos - 5_000;
    const fin = await cajero().hace(cobrar, { cuentaId, totalCentavos: falta, pagos: [{ metodo: 'efectivo', montoCentavos: falta }] });
    expect(sumo(fin.tarjeta).saldo).toBe(1);
  });

  it('si no le toca, cobra igual y dice por qué; y no deja una tarjeta vacía', async () => {
    await encender(s, { visitas: { cuantas: 8, minimo: 50_000, premios: [{ id: 'postre', nombre: 'Postre', en: 8, costo: 0 }] } });
    const ines = await alta('Inés', '5527184406');
    const { hecho } = await viene(ines);
    expect(hecho).toMatchObject({ terminada: true, tarjeta: { tarjeta: null, no: 'no-llega' } });
    expect(await susTarjetas('5527184406')).toEqual([]);
    await encender(s, { topes: { porDia: 1 } });
    expect(sumo((await viene(ines)).hecho.tarjeta).saldo).toBe(1);
    expect((await viene(ines)).hecho.tarjeta).toMatchObject({ no: 'tope-dia', dato: 1 });
  });

  it('la de alguien del equipo no suma sola', async () => {
    await encender(s);
    const suya = await ponerTarjeta(s, { nombre: 'Mesera', telefono: '5527184407' });
    await s.como('Dueña').hace(ponerDelEquipo, { tarjeta: suya.id, empleadoId: s.empleo('Mesera') });
    const ficha = await alta('Mesera', suya.telefono);
    expect((await viene(ficha)).hecho).toMatchObject({ terminada: true, tarjeta: { tarjeta: suya.id, no: 'del-equipo' } });
  });

  it('si algo truena al sumar, el cobro queda hecho y de la tarjeta no queda nada', async () => {
    await encender(s);
    const paco = await alta('Paco', '5527184408');
    const cuenta = await conCliente(paco);
    const hecho = await comando(cobrar, {
      entrada: cuenta,
      ambito: {
        organizacionId: s.negocio.organizacionId, sucursalId: s.negocio.sucursalId, terminalId: s.aparatos.caja,
        identidadId: s.negocio.equipo.find(({ nombre }) => nombre === 'Cajero')?.identidadId ?? '',
        empleoId: s.empleo('Cajero'), rol: 'cajero',
      },
      idempotencyKey: randomUUID(),
      pimienta: 'p'.repeat(32),
      interrumpirEn: 'sumar_en_su_tarjeta',
    });
    expect(hecho).toMatchObject({ ok: true, datos: { terminada: true, tarjeta: { tarjeta: null, no: 'no-se-pudo' } } });
    expect(await susTarjetas('5527184408')).toEqual([]);
  });

  it('cancelar el cobro le quita lo que sumó', async () => {
    await encender(s);
    const tere = await alta('Tere', '5527184409');
    const { cuentaId, hecho } = await viene(tere);
    const { tarjeta } = sumo(hecho.tarjeta);
    await s.como('Gerente', { aparato: 'caja' }).hace(cancelarCobro, { cuentaId, motivo: 'Se cobró de más' });
    expect(await s.como('Mesera').hace(verTarjeta, { tarjeta })).toMatchObject({ avance: { saldo: 0 } });
  });
});

describe('quien está en Clientes y no tiene tarjeta', () => {
  it('se encuentra al buscar, y con eso se le hace; dos veces es la misma', async () => {
    await encender(s);
    const vera = await alta('Verónica Luna', '5527184410');
    const mesera = s.como('Mesera');
    const [hallada] = await mesera.hace(buscarTarjeta, { texto: 'verón' });
    expect(hallada).toEqual({ id: vera, nombre: 'Verónica Luna', termina: '4410', saldo: 0, premios: 0, sinTarjeta: true });
    const { tarjeta } = await mesera.hace(hacerTarjeta, { cliente: vera });
    expect(await mesera.hace(hacerTarjeta, { cliente: vera })).toEqual({ tarjeta });
    expect(await mesera.hace(buscarTarjeta, { texto: '4410' })).toEqual([
      { id: tarjeta, nombre: 'Verónica Luna', termina: '4410', saldo: 0, premios: 0 },
    ]);
  });

  it('sin teléfono no se puede, y el que ya no está tampoco', async () => {
    await encender(s);
    const sin = await alta('Sin teléfono', null);
    expect(await s.como('Mesera').intenta(hacerTarjeta, { cliente: sin })).toMatchObject(noPorque('sin-telefono'));
    expect(await s.como('Mesera').intenta(hacerTarjeta, { cliente: randomUUID() })).toMatchObject({
      ok: false, error: { datos: { regla: 'CLIENTE_NO_ENCONTRADO' } },
    });
    expect(await s.como('Cocinero').intenta(hacerTarjeta, { cliente: sin })).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
  });

  it('quien viene por primera vez deja su nombre y su teléfono, y queda en las dos partes', async () => {
    await encender(s);
    const mesera = s.como('Mesera');
    const { tarjeta } = await mesera.hace(hacerTarjeta, { nombre: '  Nora   Paz ', telefono: '55 2718 4411' });
    expect(await susTarjetas('5527184411')).toEqual([{ id: tarjeta, nombre: 'Nora Paz' }]);
    const { clientes } = await s.como('Gerente').hace(verClientes, { busca: '4411' });
    expect(clientes).toMatchObject([{ nombre: 'Nora Paz', telefono: '5527184411' }]);
    // Ya está: no se hacen dos fichas, y se busca.
    expect(await mesera.intenta(hacerTarjeta, { nombre: 'Otra', telefono: '5527184411' })).toMatchObject({
      ok: false, error: { datos: { regla: 'CLIENTE_YA_ESTA' } },
    });
    // En el rastro queda que se hizo y quién la hizo, no de quién es: así, borrarlo es borrarlo.
    const rastro = await obtenerDb().selectFrom('auditoria').select('payload')
      .where('organizacion_id', '=', s.negocio.organizacionId).execute();
    expect(rastro.some(({ payload }) => JSON.stringify(payload).includes('clienteNuevo'))).toBe(true);
    expect(JSON.stringify(rastro)).not.toMatch(/Nora|Paz|Otra|5527184411/);
  });

  it('sin teléfono, con uno que no sirve o con la tarjeta apagada no se hace nada', async () => {
    const mesera = s.como('Mesera');
    const nueva = { nombre: 'Nora Paz', telefono: '5527184412' };
    expect(await mesera.intenta(hacerTarjeta, nueva)).toMatchObject(noPorque('apagado'));
    await encender(s);
    expect(await mesera.intenta(hacerTarjeta, { ...nueva, telefono: null })).toMatchObject(noPorque('sin-telefono'));
    expect(await mesera.intenta(hacerTarjeta, { ...nueva, telefono: '123' })).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    expect(await mesera.intenta(hacerTarjeta, { ...nueva, nombre: ' ' })).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    expect((await s.como('Gerente').hace(verClientes, { busca: '4412' })).clientes).toEqual([]);
  });
});
