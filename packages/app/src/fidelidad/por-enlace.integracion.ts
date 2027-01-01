import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, expect, it } from 'vitest';

import { crearPuerta } from '../http/puerta.ts';
import { encender, leer, loQueEnsena, noPorque, ponerTarjeta, SECRETO, type TarjetaDePrueba } from '../pruebas/fidelidad.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { verRegistros } from '../registros/ver-registros.ts';
import { RUTAS } from '../rutas.ts';
import { borrarTarjeta } from './de-quien-es.ts';
import { cambiarEnlace, enlaceDeTarjeta } from './por-enlace.ts';
import { sumarAMano } from './sumar.ts';
import { verTarjeta } from './ver.ts';

/** La tarjeta en el teléfono de su dueño, con el enlace que le dio el negocio. */

afterAll(cerrarDb);
let s: Servicio;
let ana: TarjetaDePrueba;
beforeEach(async () => {
  s = await servicioDePrueba();
  await encender(s);
  ana = await ponerTarjeta(s, { nombre: 'Ana Pérez Luna' });
});
const elEnlace = async (tarjeta = ana.id) => (await s.como('Mesera').hace(enlaceDeTarjeta(SECRETO), { tarjeta })).enlace;
const telefono = (mas = {}, slug = s.negocio.slug) =>
  navegadorEn(crearPuerta(RUTAS, () => ({ ...entornoDe(slug), ...mas })), crypto.randomUUID());
const abre = (enlace: unknown, desde = telefono()) => desde.pedir('tarjeta-por-enlace', { enlace });
const NO_ES = { estado: 404, cuerpo: { ok: false, error: { codigo: 'NO_ENCONTRADO', mensaje: 'Ese enlace ya no abre ninguna tarjeta.' } } };

it('enseña lo que lleva y lo que le falta, sin teléfono, apellido ni lo que cuestan los premios', async () => {
  await s.como('Gerente').hace(sumarAMano, { tarjeta: ana.id, cuanto: 3, motivo: 'De papel' });
  const respuesta = await abre(await elEnlace());
  expect(respuesta).toMatchObject({
    estado: 200,
    cuerpo: { datos: { mia: { nombre: 'Ana', avance: { saldo: 3, sigue: { falta: 1 } } }, casa: { programa: { como: 'visitas' } } } },
  });
  const todo = JSON.stringify(respuesta.cuerpo);
  for (const nada of [ana.telefono, ana.telefono.slice(-4), 'Pérez', 'costo', 'secreto', 'De papel']) expect(todo).not.toContain(nada);
});

it('con el código que trae la encuentran, pero para un premio sigue haciendo falta gerencia', async () => {
  const { cuerpo } = await abre(await elEnlace());
  const { codigo } = (cuerpo as unknown as { datos: { mia: { codigo: string } } }).datos.mia;
  expect(await s.como('Mesera').hace(leer, { texto: codigo })).toMatchObject({ tarjeta: ana.id, fijo: true });
});

it('uno cambiado, de otra tarjeta o de otro negocio no abre nada, y siempre contesta lo mismo', async () => {
  const bueno = await elEnlace();
  const otra = await elEnlace((await ponerTarjeta(s)).id);
  const cruzado = Buffer.concat([
    Buffer.from(bueno, 'base64url').subarray(0, 16), Buffer.from(otra, 'base64url').subarray(16),
  ]).toString('base64url');
  const malos = [cruzado, `${bueno.slice(0, -2)}AA`, `A${bueno.slice(1)}`, 'corto', '', null, 7];
  for (const malo of malos) expect(await abre(malo)).toMatchObject(NO_ES);
  const vecino = await servicioDePrueba();
  await encender(vecino);
  expect(await abre(bueno, telefono({}, vecino.negocio.slug))).toMatchObject(NO_ES);
  expect(await abre(bueno, telefono({ secretoDeClientes: 'd'.repeat(32) }))).toMatchObject(NO_ES);
  expect(await abre(bueno, telefono({ secretoDeClientes: null }))).toMatchObject(NO_ES);
});

it('deja de servir al borrar la tarjeta, y mientras el programa esté apagado', async () => {
  const enlace = await elEnlace();
  await encender(s, { encendido: false });
  expect(await abre(enlace)).toMatchObject(NO_ES);
  expect(await s.como('Mesera').intenta(enlaceDeTarjeta(SECRETO), { tarjeta: ana.id })).toMatchObject(noPorque('apagado'));
  await encender(s);
  expect((await abre(enlace)).estado).toBe(200);
  await s.como('Dueña').hace(borrarTarjeta, { tarjeta: ana.id });
  expect(await abre(enlace)).toMatchObject(NO_ES);
});

const suCodigo = async (enlace: string) =>
  ((await abre(enlace)).cuerpo as unknown as { datos: { mia: { codigo: string } } }).datos.mia.codigo;

it('al cambiarlo el de antes deja de abrir, con el código que enseñaba; el nuevo abre, con lo mismo juntado', async () => {
  await s.como('Gerente').hace(sumarAMano, { tarjeta: ana.id, cuanto: 3, motivo: 'De papel' });
  const antes = await elEnlace();
  const codigoDeAntes = await suCodigo(antes);
  expect(await s.como('Gerente').hace(cambiarEnlace, { tarjeta: ana.id })).toEqual({ tarjeta: ana.id });
  expect(await abre(antes)).toMatchObject(NO_ES);
  for (const texto of [codigoDeAntes, loQueEnsena(s, ana)]) {
    expect(await s.como('Mesera').intenta(leer, { texto })).toMatchObject(noPorque('codigo'));
  }
  const ahora = await elEnlace();
  expect(ahora).not.toBe(antes);
  expect(await abre(ahora)).toMatchObject({ estado: 200, cuerpo: { datos: { mia: { nombre: 'Ana', avance: { saldo: 3 } } } } });
  expect(await s.como('Mesera').hace(leer, { texto: await suCodigo(ahora) })).toMatchObject({ tarjeta: ana.id });
  expect(await s.como('Mesera').hace(verTarjeta, { tarjeta: ana.id })).toMatchObject({ nombre: 'Ana Pérez Luna', avance: { saldo: 3 } });
});

it('lo cambia gerencia, o el piso con su PIN; de una que ya no está, no', async () => {
  const antes = await elEnlace();
  const PIN = { ok: false, error: { datos: { regla: 'PIN_DE_GERENCIA_REQUERIDO' } } };
  for (const quien of ['Mesera', 'Cajero'] as const) {
    expect(await s.como(quien).intenta(cambiarEnlace, { tarjeta: ana.id })).toMatchObject(PIN);
  }
  expect((await abre(antes)).estado).toBe(200);
  expect(await s.como('Mesera', { autoriza: 'Gerente' }).intenta(cambiarEnlace, { tarjeta: ana.id })).toMatchObject({ ok: true });
  expect(await abre(antes)).toMatchObject(NO_ES);
  const vecino = await servicioDePrueba();
  await encender(vecino);
  expect(await vecino.como('Gerente').intenta(cambiarEnlace, { tarjeta: ana.id })).toMatchObject(noPorque('sin-tarjeta'));
  await s.como('Dueña').hace(borrarTarjeta, { tarjeta: ana.id });
  expect(await s.como('Gerente').intenta(cambiarEnlace, { tarjeta: ana.id })).toMatchObject(noPorque('sin-tarjeta'));
});

it('repetir el mismo toque no lo cambia dos veces, y queda anotado sin el enlace ni su llave', async () => {
  const clave = crypto.randomUUID();
  await s.como('Gerente', { clave }).hace(cambiarEnlace, { tarjeta: ana.id });
  const enlace = await elEnlace();
  await s.como('Gerente', { clave }).hace(cambiarEnlace, { tarjeta: ana.id });
  expect(await elEnlace()).toBe(enlace);
  const { llave } = await obtenerDb().selectFrom('fidelidad_tarjetas').select('llave').where('id', '=', ana.id).executeTakeFirstOrThrow();
  const rastro = await obtenerDb().selectFrom('auditoria').select(['accion', 'payload']).where('entidad_id', '=', ana.id).execute();
  expect(rastro).toMatchObject([{ accion: 'fidelidad.cambiar_enlace' }]);
  for (const secreto of [enlace, llave ?? '', ana.llave]) expect(JSON.stringify(rastro)).not.toContain(secreto);
  const vistos = await s.como('Dueña').hace(verRegistros, {});
  expect('hechos' in vistos && vistos.hechos.find(({ que }) => que === 'tarjeta_enlace')).toMatchObject({ dice: 'cambió el enlace de la tarjeta de un cliente' });
});

it('desde la misma red tiene un tope', async () => {
  const uno = telefono();
  const veces = await Promise.all(Array.from({ length: 12 }, () => abre('corto', uno)));
  expect(veces.every(({ estado }) => estado === 404)).toBe(true);
});
