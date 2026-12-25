import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { guardarPlatillo } from '../carta/platillos.ts';
import { verFichaDePlatillo } from '../carta/ver.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { traerCarta } from './traer.ts';
import { verDatos } from './ver.ts';

/** Traer una carta de un archivo: todos o ninguno, comparando otra vez, y se deshace. */

const SOPA = 9_633;
const TACOS = 17_201;
const cambio = { ok: false, error: { codigo: 'CONFLICTO_ESTADO' } };

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const duena = () => s.como('Dueña');
const ficha = (id: string) => s.como('Gerente').hace(verFichaDePlatillo, { id });
const precio = async (nombre: string) => (await ficha(s.platillo(nombre))).precioCentavos;
const sube = (nombre: string, antesCentavos: number, precioCentavos: number) => ({ id: s.platillo(nombre), antesCentavos, precioCentavos });
const seccionDe = async (nombre: string) => (await ficha(s.platillo(nombre))).seccionId;
const enLaCarta = async (nombre: string) =>
  obtenerDb().selectFrom('productos').selectAll().where('organizacion_id', '=', s.negocio.organizacionId)
    .where('nombre', '=', nombre).where('activo', '=', true).execute();
const traer = (que: object, quien: Quien = 'Dueña') => s.como(quien).intenta(traerCarta, { nuevos: [], cambian: [], ...que });
const trae = (que: object) => duena().hace(traerCarta, { nuevos: [], cambian: [], ...que });

describe('traer una carta', () => {
  it('agrega los nuevos como sus vecinos y cambia los precios que venían distintos', async () => {
    const seccionId = await seccionDe('Tacos');
    const vecino = await ficha(s.platillo('Tacos'));
    const { nuevos, cambiaron, hecho } = await trae({
      nuevos: [{ nombre: 'Gringa', precioCentavos: 9_000, seccionId }, { nombre: 'Volcán', precioCentavos: 4_500, seccionId }],
      cambian: [sube('Sopa', SOPA, 10_000), sube('Agua', 5_899, 5_899)],
    });
    expect({ nuevos, cambiaron }).toEqual({ nuevos: 2, cambiaron: 1 });
    expect(await precio('Sopa')).toBe(10_000);
    const [gringa] = await enLaCarta('Gringa');
    const [volcan] = await enLaCarta('Volcán');
    expect(gringa).toMatchObject({ precio_venta_centavos: 9_000n, categoria_id: seccionId });
    const suya = await ficha(gringa?.id ?? '');
    expect(suya.estacionId).toBe(vecino.estacionId);
    expect(Number(volcan?.orden_en_categoria)).toBe(Number(gringa?.orden_en_categoria) + 1);
    expect((await duena().hace(verDatos, {})).traida).toMatchObject({ operacionId: hecho.operacionId });
  });

  it('si alguien cambió un precio o agregó ese nombre mientras se revisaba, no entra nada', async () => {
    const seccionId = await seccionDe('Tacos');
    const nuevos = [{ nombre: 'Gringa', precioCentavos: 9_000, seccionId }];
    expect(await traer({ nuevos, cambian: [sube('Tacos', TACOS, 18_000), sube('Sopa', SOPA + 1, 10_000)] })).toMatchObject(cambio);
    expect(await enLaCarta('Gringa')).toEqual([]);
    expect(await precio('Tacos')).toBe(TACOS);
    // Sin acentos ni mayúsculas es el mismo.
    expect(await traer({ nuevos: [...nuevos, { nombre: 'SÓPA', precioCentavos: 1, seccionId }] })).toMatchObject(cambio);
    expect(await enLaCarta('Gringa')).toEqual([]);
  });

  it('no se traen dos con el mismo nombre, ni a una parte que no es suya, ni nada', async () => {
    const seccionId = await seccionDe('Tacos');
    const uno = (nombre: string) => ({ nombre, precioCentavos: 9_000, seccionId });
    expect(await traer({ nuevos: [uno('Gringa'), uno('gringá')] })).toMatchObject({ ok: false, error: { codigo: 'ENTRADA_INVALIDA' } });
    expect(await traer({})).toMatchObject({ ok: false, error: { codigo: 'ENTRADA_INVALIDA' } });
    expect(await traer({ cambian: [sube('Sopa', SOPA, SOPA)] })).toMatchObject(regla('CATALOGO_INVALIDO'));
    const otro = await servicioDePrueba();
    const ajeno = await otro.como('Gerente').hace(verFichaDePlatillo, { id: otro.platillo('Sopa') });
    expect(await traer({ nuevos: [{ ...uno('Gringa'), seccionId: ajeno.seccionId }] })).toMatchObject(regla('CATALOGO_INVALIDO'));
    expect(await traer({ cambian: [{ ...sube('Sopa', SOPA, 1), id: otro.platillo('Sopa') }] })).toMatchObject(cambio);
    expect((await otro.como('Gerente').hace(verFichaDePlatillo, { id: otro.platillo('Sopa') })).precioCentavos).toBe(SOPA);
  });

  it('es de la dueña y de administración', async () => {
    for (const quien of ['Gerente', 'Cajero'] as const) {
      expect(await traer({ cambian: [sube('Sopa', SOPA, 1)] }, quien)).toMatchObject({ ok: false, error: { codigo: 'SIN_PERMISO' } });
    }
  });

  it('lo que ya está en una cuenta se queda con el precio con que se pidió', async () => {
    const { id } = await atender(s, 1, [['Sopa']]);
    await trae({ cambian: [sube('Sopa', SOPA, 20_000)] });
    expect((await s.como('Mesera').hace(verCuenta, { cuentaId: id })).totalCentavos).toBe(SOPA);
  });

  it('se deshace: salen los nuevos y vuelven los precios, menos el que alguien ya movió', async () => {
    const seccionId = await seccionDe('Tacos');
    const { hecho } = await trae({
      nuevos: [{ nombre: 'Gringa', precioCentavos: 9_000, seccionId }],
      cambian: [sube('Sopa', SOPA, 10_000), sube('Tacos', TACOS, 18_000)],
    });
    const { version } = await ficha(s.platillo('Tacos'));
    await s.como('Gerente').hace(guardarPlatillo, { id: s.platillo('Tacos'), version, cambio: { precioCentavos: 19_000 } });
    await duena().hace(deshacerOperacion, { operacionId: hecho.operacionId });
    expect(await enLaCarta('Gringa')).toEqual([]);
    expect([await precio('Sopa'), await precio('Tacos')]).toEqual([SOPA, 19_000]);
    expect((await duena().hace(verDatos, {})).traida).toBeNull();
    // Deshecha, el mismo archivo vuelve a entrar.
    expect(await traer({ nuevos: [{ nombre: 'Gringa', precioCentavos: 9_000, seccionId }] })).toMatchObject({ ok: true });
  });

  it('con puros nuevos también se deshace', async () => {
    const { hecho } = await trae({ nuevos: [{ nombre: 'Gringa', precioCentavos: 9_000, seccionId: await seccionDe('Tacos') }] });
    await duena().hace(deshacerOperacion, { operacionId: hecho.operacionId });
    expect(await enLaCarta('Gringa')).toEqual([]);
  });
});
