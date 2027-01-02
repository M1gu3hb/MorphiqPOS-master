import { randomUUID } from 'node:crypto';

import type { FichaDePlatillo } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb, repoImagenes } from '@morphiqpos/data';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import { crearPuerta } from '../http/puerta.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { almacenDeMentira, fotoDePrueba, type AlmacenDeMentira } from '../pruebas/almacen-de-imagenes.ts';
import { CARTA_DE_PRUEBA } from '../pruebas/carta.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { negocioDePrueba, type NegocioDePrueba } from '../pruebas/negocio.ts';
import type { Aparato } from '../pruebas/pareja.ts';
import { RUTAS } from '../rutas.ts';

/** El código puede llegar antes que la 567. Aunque el almacén ya esté puesto, sin ella las imágenes están apagadas y lo demás trabaja igual. */

const PIN = '6293';
let negocio: NegocioDePrueba;
let almacen: AlmacenDeMentira;
let duena: Aparato;
const pide = async (accion: string, entrada: unknown = {}) => {
  const { estado, cuerpo } = await duena.pedir(accion, entrada, randomUUID());
  return { estado, ...(cuerpo as { readonly datos?: unknown; readonly error?: unknown }) };
};

beforeAll(async () => {
  vi.stubEnv('DATABASE_URL', process.env['MOTOR_PRUEBAS_SIN'] ?? '');
  [negocio, almacen] = [await negocioDePrueba({ carta: CARTA_DE_PRUEBA }), await almacenDeMentira()];
  const entorno = { ...entornoDe(negocio.slug), almacenDeImagenes: almacen.senas };
  await asignarPin({ organizacionId: negocio.organizacionId, identidadId: negocio.ambito('dueno').identidadId, pin: PIN }, entorno.pimienta);
  duena = navegadorEn(crearPuerta(RUTAS, () => entorno), randomUUID());
  expect((await duena.entrar(PIN)).estado).toBe(200);
});
afterAll(async () => {
  await almacen.cerrar();
  await cerrarDb();
  vi.unstubAllEnvs();
});

it('de verdad no está: no se sube ninguna y los aparatos lo saben', async () => {
  expect(await repoImagenes.hayImagenes(obtenerDb())).toBe(false);
  expect(await pide('negocio')).toMatchObject({ estado: 200, datos: { imagenes: false, logo: null } });
  expect(await pide('subir-imagen', fotoDePrueba())).toMatchObject({ estado: 403, error: { codigo: 'PAQUETE_NO_INCLUYE' } });
  expect(almacen.cuantas.PUT).toBe(0);
});

it('el negocio y la carta se guardan igual; una foto se rechaza sin tumbar nada', async () => {
  expect(await pide('guardar-negocio', { nombre: 'La Casa' })).toMatchObject({ estado: 200, datos: { nombre: 'La Casa', imagenes: false } });
  const id = negocio.carta.platillos.get('Sopa');
  const cambiar = async (cambio: object) => {
    const { version } = (await pide('ficha-de-platillo', { id })).datos as FichaDePlatillo;
    return pide('guardar-platillo', { id, version, cambio });
  };
  expect(await cambiar({ descripcion: 'Del día' })).toMatchObject({ estado: 200, datos: { foto: null } });
  expect(await cambiar({ foto: `${almacen.senas.seVen}/0a/grande.webp` })).toMatchObject({ estado: 409, error: { codigo: 'CONFLICTO_ESTADO' } });
});
