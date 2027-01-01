import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, expect, it } from 'vitest';

import { crearPuerta } from '../http/puerta.ts';
import { encender, leer, noPorque, ponerTarjeta, SECRETO, type TarjetaDePrueba } from '../pruebas/fidelidad.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { RUTAS } from '../rutas.ts';
import { borrarTarjeta } from './de-quien-es.ts';
import { enlaceDeTarjeta } from './por-enlace.ts';
import { sumarAMano } from './sumar.ts';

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

it('desde la misma red tiene un tope', async () => {
  const uno = telefono();
  const veces = await Promise.all(Array.from({ length: 12 }, () => abre('corto', uno)));
  expect(veces.every(({ estado }) => estado === 404)).toBe(true);
});
