import { randomUUID } from 'node:crypto';

import type { CartaParaEditar } from '@morphiqpos/contracts';
import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { guardarRenglones } from '../orden/guardar.ts';
import { verCarta } from '../orden/ver-carta.ts';
import { atender, laCocina, regla } from '../pruebas/atender.ts';
import { mientrasGuarda } from '../pruebas/cruce.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { archivarPlatillo, crearPlatillo, guardarPlatillo, volverPlatillo } from './platillos.ts';
import { quitarSeccion, volverSeccion } from './quitar-seccion.ts';
import { guardarSeccion, ordenarSecciones } from './secciones.ts';
import { verCartaParaEditar, verFichaDePlatillo } from './ver.ts';

/** Las secciones de la carta: se crean, se les cambia el nombre, se ordenan, y se quitan sin perder un platillo. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const gerente = () => s.como('Gerente');
const invalido = regla('CATALOGO_INVALIDO');
const conflicto = { ok: false, error: { codigo: 'CONFLICTO_ESTADO' } };

const verla = (): Promise<CartaParaEditar> => gerente().hace(verCartaParaEditar, {});
const nombres = async () => (await verla()).secciones.map((una) => una.nombre);
const seccion = async (nombre: string) => {
  const suya = (await verla()).secciones.find((una) => una.nombre === nombre);
  if (suya === undefined) throw new Error(`No está ${nombre} en la carta.`);
  return suya;
};
const susPlatillos = async (nombre: string) => (await seccion(nombre)).platillos.map((uno) => uno.nombre);
const ficha = (nombre: string) => gerente().hace(verFichaDePlatillo, { id: s.platillo(nombre) });
const cambia = async (nombre: string, cambio: object) =>
  gerente().hace(guardarPlatillo, { id: s.platillo(nombre), version: (await ficha(nombre)).version, cambio });
const nueva = (nombre: string) => gerente().intenta(guardarSeccion, { id: null, nombre });
const nombra = async (cual: string, nombre: string, mas = {}) =>
  gerente().intenta(guardarSeccion, { id: (await seccion(cual)).id, nombre, ...mas });
const quita = async (cual: string, a?: string) =>
  gerente().intenta(quitarSeccion, { id: (await seccion(cual)).id, ...(a !== undefined && { pasarA: (await seccion(a)).id }) });
const enOrden = async () =>
  (await s.como('Mesera').hace(verCarta, {})).categorias.map((una) => [una.nombre, una.platillos.map((uno) => uno.nombre)]);

describe('crear, renombrar y ordenar', () => {
  it('una nueva queda al final, vacía y con la estación general', async () => {
    const hecha = await nueva('  Postres ');
    const { estaciones } = await verla();
    expect(hecha).toMatchObject({ ok: true, datos: { nombre: 'Postres', estacionId: estaciones[0]?.id } });
    expect(await nombres()).toEqual(['Entradas', 'Fuertes', 'Bebidas', 'Caja', 'Postres']);
    expect(await susPlatillos('Postres')).toEqual([]);
    const { id: seccionId } = await seccion('Postres');
    await gerente().hace(crearPlatillo, { nombre: 'Flan', precioCentavos: 7_000, seccionId });
    expect((await enOrden()).at(-1)).toEqual(['Postres', ['Flan']]);
  });

  it('dos no se llaman igual, ni con otra letra ni sin su acento', async () => {
    expect(await nueva('  BEBIDAS')).toMatchObject(invalido);
    expect(await nombra('Caja', 'bebidas')).toMatchObject(invalido);
    expect(await nueva('   ')).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    // La misma sí puede corregir cómo está escrita.
    expect(await nombra('Bebidas', 'BEBIDAS')).toMatchObject({ ok: true, datos: { nombre: 'BEBIDAS' } });
    expect(await nombres()).toEqual(['Entradas', 'Fuertes', 'BEBIDAS', 'Caja']);
  });

  it('dos que la crean a la vez: queda una', async () => {
    const pide = { id: null, nombre: 'Postres' };
    const [una, otra] = await mientrasGuarda(
      (antesDeGuardar) => s.como('Gerente', { antesDeGuardar }).intenta(guardarSeccion, pide),
      () => gerente().intenta(guardarSeccion, pide),
    );
    expect([una.ok, otra.ok]).toEqual([true, false]);
    expect(otra).toMatchObject(invalido);
  });

  it('el nombre nuevo se ve en la orden; si otro ya lo cambió, no se le encima', async () => {
    expect(await nombra('Entradas', 'Para empezar', { antes: 'Entradas' })).toMatchObject({ ok: true });
    expect((await enOrden())[0]).toEqual(['Para empezar', ['Sopa']]);
    expect(await nombra('Para empezar', 'Botanas', { antes: 'Entradas' })).toMatchObject(conflicto);
    expect((await nombres())[0]).toBe('Para empezar');
  });

  it('se ordenan completas; si cambiaron mientras tanto, se vuelve a pedir', async () => {
    const son = (await verla()).secciones.map((una) => una.id);
    const alReves = son.toReversed();
    const ordena = (seccionIds: readonly string[], antes?: readonly string[]) =>
      gerente().intenta(ordenarSecciones, { seccionIds, antes });
    expect(await ordena(alReves, son)).toMatchObject({ ok: true, datos: { seccionIds: alReves } });
    expect(await nombres()).toEqual(['Caja', 'Bebidas', 'Fuertes', 'Entradas']);
    expect((await enOrden()).map(([nombre]) => nombre)).toEqual(['Caja', 'Bebidas', 'Fuertes', 'Entradas']);
    // Quien las veía en el orden de antes, o sin la que se acaba de agregar.
    expect(await ordena(son, son)).toMatchObject(conflicto);
    await nueva('Postres');
    expect(await ordena(alReves)).toMatchObject(conflicto);
    expect(await ordena([...alReves.slice(1), randomUUID()])).toMatchObject(conflicto);
  });
});

describe('quitarla', () => {
  it('vacía, se quita y ya; y con lo suyo regresa a su lugar', async () => {
    await nueva('Postres');
    const { id } = await seccion('Postres');
    expect(await quita('Postres')).toMatchObject({ ok: true, datos: { id, pasaronA: null, platillos: 0 } });
    expect(await nombres()).toEqual(['Entradas', 'Fuertes', 'Bebidas', 'Caja']);
    expect((await verla()).seccionesQuitadas).toEqual([{ id, nombre: 'Postres' }]);
    expect(await gerente().hace(volverSeccion, { id })).toMatchObject({ nombre: 'Postres', platillos: 0, seQuedaron: [] });
    expect((await verla()).seccionesQuitadas).toEqual([]);
    expect(await gerente().intenta(volverSeccion, { id })).toMatchObject(invalido);
  });

  it('con platillos, pide a cuál pasan y no toca nada', async () => {
    const antes = await verla();
    // Sin decir a cuál, o a ella misma.
    for (const no of [await quita('Fuertes'), await quita('Fuertes', 'Fuertes')]) {
      expect(no).toMatchObject(invalido);
      expect(no).toMatchObject({
        error: { mensaje: 'Fuertes tiene 2 platillos. Di a qué otra sección pasan.', datos: { platillos: 2, enLaCarta: 2 } },
      });
    }
    // Ni a una que no está, ni a la de otro negocio.
    const { id } = await seccion('Fuertes');
    const otro = await servicioDePrueba();
    const ajena = (await otro.como('Gerente').hace(verCartaParaEditar, {})).secciones[0]?.id;
    for (const pasarA of [randomUUID(), ajena]) {
      expect(await gerente().intenta(quitarSeccion, { id, pasarA })).toMatchObject(invalido);
    }
    expect(await gerente().intenta(quitarSeccion, { id: ajena, pasarA: id })).toMatchObject(invalido);
    expect(await verla()).toEqual(antes);
  });

  it('pasan todos, al final y en su orden; los sigue preparando la misma estación', async () => {
    const { id } = await seccion('Fuertes');
    const versiones = [(await ficha('Tacos')).version, (await ficha('Agua')).version];
    const [brasa, barra] = [(await seccion('Fuertes')).estacionId, (await seccion('Bebidas')).estacionId];
    await cambia('Arrachera', { estacionId: barra });
    expect(await quita('Fuertes', 'Bebidas')).toMatchObject({ ok: true, datos: { platillos: 2 } });
    expect(await nombres()).toEqual(['Entradas', 'Bebidas', 'Caja']);
    expect(await susPlatillos('Bebidas')).toEqual(['Agua', 'Arrachera', 'Tacos']);
    expect(await enOrden()).toContainEqual(['Bebidas', ['Agua', 'Arrachera', 'Tacos']]);
    // Tacos iba con la de Fuertes; la arrachera ya era de la barra, como todo lo de Bebidas.
    expect(await ficha('Tacos')).toMatchObject({ estacionId: brasa, version: (versiones[0] ?? 0) + 1 });
    expect(await ficha('Arrachera')).toMatchObject({ estacionId: null });
    expect(await ficha('Agua')).toMatchObject({ estacionId: null, version: versiones[1] });
    await atender(s, 1, [['Tacos'], ['Agua']]);
    const { comandas } = await laCocina(s.como('Cocinero'));
    expect(comandas.map((una) => una.estacion.nombre).sort()).toEqual(['Barra', 'Brasa']);

    // Y de regreso, cada uno como estaba.
    const vuelta = await gerente().hace(volverSeccion, { id });
    expect(vuelta).toMatchObject({ id, nombre: 'Fuertes', platillos: 2, seQuedaron: [] });
    expect(await nombres()).toEqual(['Entradas', 'Fuertes', 'Bebidas', 'Caja']);
    expect(await susPlatillos('Fuertes')).toEqual(['Arrachera', 'Tacos']);
    expect(await susPlatillos('Bebidas')).toEqual(['Agua']);
    expect(await ficha('Tacos')).toMatchObject({ estacionId: null });
    expect(await ficha('Arrachera')).toMatchObject({ estacionId: barra });
  });

  it('lo que no pasa por cocina sigue sin pasar', async () => {
    await quita('Caja', 'Fuertes');
    expect(await ficha('Dulces')).toMatchObject({ estacionId: null });
    await atender(s, 1, [['Dulces']]);
    expect((await laCocina(s.como('Cocinero'))).comandas).toEqual([]);
  });

  it('no altera la cuenta ni la comanda que ya lo tenían', async () => {
    const cuenta = await atender(s, 1, [['Tacos', 2], ['Sopa']]);
    const comandas = async () => (await laCocina(s.como('Cocinero'))).comandas;
    const antes = [await s.como('Mesera').hace(verCuenta, { cuentaId: cuenta.id }), await comandas()];
    await quita('Fuertes', 'Bebidas');
    expect([await s.como('Mesera').hace(verCuenta, { cuentaId: cuenta.id }), await comandas()]).toEqual(antes);
    const { cuenta: sigue } = await s.como('Mesera').hace(guardarRenglones, {
      cuentaId: cuenta.id,
      agregar: [{ productoId: s.platillo('Tacos'), cantidad: 1 }],
    });
    expect(sigue.totalCentavos).toBe(3 * 17_201 + 9_633);
  });

  it('los que ya estaban fuera de la carta también pasan, y de ahí regresan', async () => {
    const id = s.platillo('Sopa');
    await gerente().hace(archivarPlatillo, { id });
    expect(await quita('Entradas')).toMatchObject({
      error: { mensaje: 'Entradas tiene 1 platillo, ya fuera de la carta. Di a qué otra sección pasan.' },
    });
    await gerente().hace(archivarPlatillo, { id: s.platillo('Tacos') });
    expect(await quita('Fuertes')).toMatchObject({
      error: { mensaje: 'Fuertes tiene 2 platillos, 1 ya fuera de la carta. Di a qué otra sección pasan.' },
    });
    expect(await quita('Entradas', 'Bebidas')).toMatchObject({ ok: true });
    expect((await verla()).archivados).toContainEqual({ id, nombre: 'Sopa', seccion: 'Bebidas', precioCentavos: 9_633 });
    await gerente().hace(volverPlatillo, { id });
    expect(await susPlatillos('Bebidas')).toEqual(['Agua', 'Sopa']);
  });

  it('si en la otra ya hay uno que se llama igual, lo dice y no pasa ninguno', async () => {
    const { id: seccionId } = await seccion('Bebidas');
    await gerente().hace(crearPlatillo, { nombre: 'TACOS', precioCentavos: 5_000, seccionId });
    const antes = await verla();
    expect(await quita('Fuertes', 'Bebidas')).toMatchObject({
      error: { mensaje: 'En Bebidas ya hay otro Tacos. Cámbiale el nombre a uno de los dos y vuelve a intentarlo.' },
    });
    expect(await verla()).toEqual(antes);
  });

  it('su nombre queda libre; y no regresa si otra ya lo tiene', async () => {
    const { id } = await seccion('Fuertes');
    await quita('Fuertes', 'Bebidas');
    const hecha = await nueva('Fuertes');
    expect(hecha).toMatchObject({ ok: true, datos: { nombre: 'Fuertes' } });
    expect(await susPlatillos('Fuertes')).toEqual([]);
    expect((await verla()).seccionesQuitadas).toEqual([{ id, nombre: 'Fuertes' }]);
    expect(await gerente().intenta(volverSeccion, { id })).toMatchObject(invalido);
    // Otra que se llamó igual tampoco estorba.
    await quita('Fuertes');
    expect(await nombra('Caja', 'Fuertes')).toMatchObject({ ok: true });
    expect(await nombra('Fuertes', 'Caja')).toMatchObject({ ok: true });
    expect(await gerente().hace(volverSeccion, { id })).toMatchObject({ nombre: 'Fuertes', platillos: 2 });
  });

  it('al regresarla, el que alguien ya puso en otra parte ahí se queda, y se dice', async () => {
    const { id } = await seccion('Fuertes');
    await quita('Fuertes', 'Bebidas');
    await cambia('Tacos', { seccionId: (await seccion('Entradas')).id });
    await cambia('Arrachera', { nombre: 'Arrachera a la leña' });
    expect(await gerente().hace(volverSeccion, { id })).toMatchObject({
      platillos: 1,
      seQuedaron: [{ id: s.platillo('Tacos'), nombre: 'Tacos' }],
    });
    expect(await susPlatillos('Fuertes')).toEqual(['Arrachera a la leña']);
    expect(await susPlatillos('Entradas')).toEqual(['Sopa', 'Tacos']);
  });

  it('si quitaron también a la que pasaron, al regresar la primera se dice que siguen en otra', async () => {
    const [fuertes, bebidas] = [await seccion('Fuertes'), await seccion('Bebidas')];
    await quita('Fuertes', 'Bebidas');
    await quita('Bebidas', 'Entradas');
    expect(await susPlatillos('Entradas')).toEqual(['Sopa', 'Agua', 'Arrachera', 'Tacos']);
    expect(await gerente().hace(volverSeccion, { id: fuertes.id })).toMatchObject({
      platillos: 0,
      seQuedaron: [{ nombre: 'Arrachera' }, { nombre: 'Tacos' }],
    });
    expect(await gerente().hace(volverSeccion, { id: bebidas.id })).toMatchObject({ platillos: 3 });
    expect(await susPlatillos('Entradas')).toEqual(['Sopa']);
  });

  it('mientras se quita, nadie le agrega uno que se pierda', async () => {
    const [{ id }, { id: pasarA }] = [await seccion('Fuertes'), await seccion('Bebidas')];
    const [quitada, agregado] = await mientrasGuarda(
      (antesDeGuardar) => s.como('Gerente', { antesDeGuardar }).intenta(quitarSeccion, { id, pasarA }),
      () => gerente().intenta(crearPlatillo, { nombre: 'Costilla', precioCentavos: 9_000, seccionId: id }),
    );
    expect(quitada).toMatchObject({ ok: true });
    expect(agregado).toMatchObject(invalido);
  });

  it('sólo gerencia', async () => {
    const { id } = await seccion('Caja');
    for (const quien of ['Cajero', 'Mesera', 'Cocinero', 'Almacenista'] as const) {
      const suya = s.como(quien);
      for (const intento of [
        suya.intenta(guardarSeccion, { id: null, nombre: 'Postres' }),
        suya.intenta(ordenarSecciones, { seccionIds: [id] }),
        suya.intenta(quitarSeccion, { id }),
        suya.intenta(volverSeccion, { id }),
      ]) {
        expect(await intento).toMatchObject({ ok: false, error: { codigo: 'SIN_PERMISO' } });
      }
    }
  });
});
