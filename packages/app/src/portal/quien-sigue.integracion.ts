import { cerrarDb, conTransaccion, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { liberarMesa } from '../mesas/soltar.ts';
import { unirMesas } from '../mesas/unir.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { atender } from '../pruebas/atender.ts';
import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import { entornoDe } from '../pruebas/navegador.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { cobrar } from '../venta/cobrar.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { cambiarCodigo } from './codigos.ts';
import { olvidarAQuienSeFue } from './olvidar.ts';
import { sacarTelefonos } from './sacar.ts';

/** Quién sigue en la mesa, hasta cuándo, y qué se guarda de cada quien. */

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
});
afterAll(cerrarDb);

const mesera = () => s.como('Mesera');
const abrir = async (mesa: number) =>
  (await mesera().hace(abrirMesa, { mesaId: s.mesa(mesa), personas: 2 })).cuentaId;
const sacar = (mesa: number) => mesera().hace(sacarTelefonos, { mesaId: s.mesa(mesa) });
const suma = (platillo: string, mas = {}) => ({
  que: 'sumar',
  platillo: s.platillo(platillo),
  cantidad: 1,
  ...mas,
});
const PEDIR = { que: 'pedir' };
const FUERA = { parada: 'cerrada', yo: null, gente: [], lineas: [], delMesero: [], mesa: { nombre: '' } };
const llamada = async (numero: number) =>
  (await mesera().hace(verSalon, {})).mesas.find((mesa) => mesa.numero === numero)?.llamada ?? null;
const lugares = () =>
  obtenerDb()
    .selectFrom('portal_lugares')
    .select(['id', 'numero', 'nombre', 'alergia', 'comentario', 'calificacion'])
    .where('organizacion_id', '=', s.negocio.organizacionId)
    .orderBy('numero')
    .execute();
const cuantosIntentos = async () =>
  (
    await obtenerDb()
      .selectFrom('portal_intentos')
      .select('intento')
      .where('lugar_id', 'in', (await lugares()).map(({ id }) => id))
      .execute()
  ).length;
const cobrarla = async (cuentaId: string) => {
  const cajero = s.como('Cajero', { aparato: 'caja' });
  await cajero.hace(abrirCaja, { fondoCentavos: 0 });
  const { totalCentavos } = await cajero.hace(verCuenta, { cuentaId });
  const pagos = [{ metodo: 'tarjeta' as const, montoCentavos: totalCentavos }];
  await cajero.hace(cobrar, { cuentaId, totalCentavos, pagos });
};

describe('sacar los teléfonos', () => {
  it('de una mesa sin abrir: nada de lo que esperaba entra a la cuenta de los que siguen', async () => {
    const [uno, otro] = [await s.sentado(1), await s.sentado(1)];
    await uno.hace(suma('Sopa'));
    await uno.hace(PEDIR);
    await otro.hace(suma('Agua'));
    await otro.hace({ que: 'llamar', si: true });
    expect(await sacar(1)).toEqual({ mesaId: s.mesa(1), salieron: 2 });
    expect(await llamada(1)).toBeNull();
    for (const quien of [uno, otro]) {
      expect(await quien.mira()).toMatchObject(FUERA);
      expect(await quien.intenta({ que: 'aqui' })).toBeNull();
      expect((await quien.pedir('carta-del-comensal')).estado).toBe(404);
    }
    const nuevo = await s.sentado(1);
    const cuentaId = await abrir(1);
    expect(await nuevo.mira()).toMatchObject({ gente: [{ numero: 1 }], lineas: [], mesa: { abierta: true } });
    expect((await mesera().hace(verCuenta, { cuentaId })).renglones).toEqual([]);
    expect(await uno.mira()).toMatchObject(FUERA);
    // Repetirlo no hace nada más.
    expect(await sacar(2)).toEqual({ mesaId: s.mesa(2), salieron: 0 });
  });

  it('con la cuenta abierta: lo pedido se queda y sigue llamando; lo que se juntaba, no', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.confirmado(1);
    await uno.hace(suma('Sopa'));
    await uno.hace(PEDIR);
    await uno.hace(suma('Tacos'));
    await uno.hace({ que: 'llamar', si: true });
    const antes = await mesera().hace(verCuenta, { cuentaId });
    const { yo } = await uno.mira();
    expect((await sacar(1)).salieron).toBe(1);

    expect(await uno.mira()).toMatchObject(FUERA);
    expect(await uno.intenta(suma('Agua'))).toBeNull();
    const despues = await mesera().hace(verCuenta, { cuentaId });
    expect([despues.totalCentavos, despues.renglones]).toEqual([antes.totalCentavos, antes.renglones]);
    // Se sigue sabiendo de quién es, para dividirla.
    expect(despues.comensales).toMatchObject([{ id: yo, numero: 1 }]);
    expect(await llamada(1)).toMatchObject({
      motivo: 'pedido',
      comensales: [{ id: yo }],
      renglones: [{ nombre: 'Sopa', de: yo }],
    });

    // Si de verdad está ahí, lee otra vez y es alguien nuevo, que ve la cuenta completa.
    const { mesa } = await uno.lee(1);
    expect(mesa).toMatchObject({ gente: [{ numero: 2, silla: 0 }], lineas: [], rondas: [] });
    expect(mesa.delMesero.map(({ nombre }) => nombre)).toEqual(['Agua', 'Sopa']);
    expect(mesa.delMesero.reduce((junto, { importe }) => junto + importe, 0)).toBe(despues.totalCentavos);
    const { comensales = [] } = await mesera().hace(verCuenta, { cuentaId });
    expect(comensales.map(({ numero }) => numero)).toEqual([1, 2]);
  });

  it('lo que esperaba aparte se va con ellos', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const uno = await s.sentado(1);
    await uno.hace({ que: 'cuenta', propina: { modo: 'pct', valor: 10 } });
    await uno.hace(suma('Agua'));
    await uno.hace(PEDIR);
    await sacar(1);
    expect(await llamada(1)).toBeNull();
    expect(await mesera().hace(verCuenta, { cuentaId })).toMatchObject({
      renglones: [{ nombre: 'Sopa' }],
      propinaElegida: null,
      comensales: [],
    });
  });

  it('desde cualquiera de las mesas unidas', async () => {
    await abrir(1);
    const uno = await s.sentado(1);
    await mesera().hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    expect(await sacar(2)).toEqual({ mesaId: s.mesa(1), salieron: 1 });
    expect(await uno.mira()).toMatchObject(FUERA);
  });

  it('lo hace quien atiende el piso, y sólo en su sucursal', async () => {
    const uno = await s.sentado(1);
    const una = { mesaId: s.mesa(1) };
    expect(await s.como('Cocinero').intenta(sacarTelefonos, una)).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    const otro = await portalDePrueba();
    expect(await otro.como('Mesera').intenta(sacarTelefonos, una)).toMatchObject({ ok: false });
    expect(await mesera().intenta(sacarTelefonos, { mesaId: s.ajena.mesaId })).toMatchObject({ ok: false });
    expect((await uno.mira()).parada).toBeNull();
    await s.como('Gerente').hace(sacarTelefonos, una);
    expect((await uno.mira()).parada).toBe('cerrada');
  });

  it('cambiar el código de una mesa hace lo mismo con todas las de su cuenta', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.confirmado(1);
    await mesera().hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    await s.como('Dueña').hace(cambiarCodigo, { mesaId: s.mesa(2), llave: s.codigo(2) });
    expect(await uno.mira()).toMatchObject(FUERA);
    expect((await mesera().hace(verCuenta, { cuentaId })).renglones).toMatchObject([{ nombre: 'Agua' }]);
    expect((await uno.lee(s.codigo(2))).mesa.parada).toBe('codigo-viejo');
  });
});

describe('hasta cuándo vale un lugar', () => {
  it('en una mesa sin abrir, 30 minutos desde que se sentó, aunque siga tocando', async () => {
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    for (const minutos of [14, 14]) {
      await s.pasan(minutos);
      await uno.hace({ que: 'aqui' });
      await uno.lee(1);
    }
    expect((await uno.mira()).yo).not.toBeNull();
    await s.pasan(3);
    expect(await uno.mira()).toMatchObject(FUERA);
    const cuentaId = await abrir(1);
    expect(await uno.mira()).toMatchObject(FUERA);
    expect((await mesera().hace(verCuenta, { cuentaId })).comensales).toEqual([]);
  });

  it('ya pagada, tres horas: ni ver ni calificar después', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const uno = await s.sentado(1);
    await cobrarla(cuentaId);
    const cobradaHace = (minutos: number) =>
      sql`update ordenes set created_at = now() - interval '1 day',
                             cerrada_en = now() - make_interval(mins => ${minutos})
           where id = ${cuentaId}`.execute(obtenerDb());
    await cobradaHace(179);
    expect(await uno.mira()).toMatchObject({ parada: 'pagada', toca: 'calificar' });
    await cobradaHace(181);
    expect(await uno.mira()).toMatchObject(FUERA);
    expect(await uno.intenta({ que: 'calificar', nota: 1, comentario: 'tarde' })).toBeNull();
    expect((await uno.pedir('carta-del-comensal')).estado).toBe(404);
    expect((await lugares())[0]).toMatchObject({ calificacion: null, comentario: null });
  });
});

describe('qué se guarda de cada quien', () => {
  it('la alergia y las claves, sólo mientras dura la visita: al cobrar se borran', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const uno = await s.sentado(1);
    await uno.hace({ que: 'nombre', nombre: 'Rocío' });
    await uno.hace({ que: 'alergia', texto: 'nuez' });
    expect(await lugares()).toMatchObject([{ alergia: 'nuez' }]);
    expect(await cuantosIntentos()).toBe(2);
    await cobrarla(cuentaId);
    expect(await lugares()).toMatchObject([{ nombre: 'Rocío', alergia: null }]);
    expect(await cuantosIntentos()).toBe(0);
    await uno.hace({ que: 'calificar', nota: 5, comentario: 'Rico' });
    expect(await lugares()).toMatchObject([{ calificacion: 5, comentario: 'Rico' }]);
  });

  it('también al liberar la mesa sin consumo, o al sacar los teléfonos', async () => {
    await abrir(1);
    const [libera, saca] = [await s.sentado(1), await s.sentado(2)];
    await libera.hace({ que: 'alergia', texto: 'nuez' });
    await saca.hace({ que: 'alergia', texto: 'leche' });
    await mesera().hace(liberarMesa, { mesaId: s.mesa(1) });
    await sacar(2);
    expect((await lugares()).map(({ alergia }) => alergia)).toEqual([null, null]);
  });

  it('pasados los días que dice el negocio se borra lo que escribió; las estrellas se quedan', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const uno = await s.sentado(1);
    await uno.hace({ que: 'nombre', nombre: 'Rocío' });
    await uno.hace(suma('Agua', { nota: 'para mi hija' }));
    await uno.hace(PEDIR);
    await s.mandar(1);
    await cobrarla(cuentaId);
    await uno.hace({ que: 'calificar', nota: 4, comentario: 'Rico' });
    const limpiar = (dias: number) =>
      conTransaccion((tx) =>
        olvidarAQuienSeFue(tx, s.negocio.organizacionId, new Date(Date.now() + dias * 86_400_000)),
      );
    const notas = async () =>
      (
        await obtenerDb()
          .selectFrom('portal_renglones')
          .select('nota')
          .where('organizacion_id', '=', s.negocio.organizacionId)
          .execute()
      ).map(({ nota }) => nota);
    await limpiar(89);
    expect(await lugares()).toMatchObject([{ nombre: 'Rocío', comentario: 'Rico' }]);
    expect(await notas()).toEqual(['para mi hija']);
    await limpiar(91);
    expect(await lugares()).toMatchObject([{ nombre: null, comentario: null, calificacion: 4 }]);
    expect(await notas()).toEqual([null]);
  });

  it('se limpia cuando entra alguien del equipo; a quien sigue en su mesa no se le toca nada', async () => {
    const { organizacionId, slug } = s.negocio;
    const [seFue, sigue] = [await s.sentado(1), await s.sentado(2)];
    await seFue.hace({ que: 'alergia', texto: 'nuez' });
    await s.pasan(16);
    await sigue.lee(2);
    await sigue.hace({ que: 'alergia', texto: 'leche' });
    const pin = '7314';
    const { identidadId } = s.negocio.ambito('mesero');
    await asignarPin({ organizacionId, identidadId, pin }, entornoDe(slug).pimienta);
    expect((await s.telefono().pedir('entrar', { pin })).estado).toBe(200);
    const quedan = await lugares();
    expect(quedan.map(({ alergia }) => alergia).filter((una) => una !== null)).toEqual(['leche']);
  });
});

it('lo que anotó el mesero no se pierde al sacarlos', async () => {
  const cuentaId = await abrir(1);
  await mesera().hace(guardarRenglones, {
    cuentaId,
    agregar: [{ productoId: s.platillo('Tacos'), cantidad: 1 }],
  });
  await s.sentado(1);
  await sacar(1);
  expect((await mesera().hace(verCuenta, { cuentaId })).renglones).toMatchObject([{ nombre: 'Tacos' }]);
});
