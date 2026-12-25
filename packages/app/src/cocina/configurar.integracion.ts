import { randomUUID } from 'node:crypto';

import type { AjustesDeCocina } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { atender, laCocina, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { fijarCocina, verAjustesDeCocina } from './configurar.ts';
import { moverPlatillos } from './mover.ts';

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

type Cambios = (typeof fijarCocina.entrada)['_input']['cambios'];
const ver = () => s.como('Gerente').hace(verAjustesDeCocina, {});
const fijar = (version: number, ...cambios: Cambios) =>
  s.como('Gerente').hace(fijarCocina, { version, cambios });
const noFija = (version: number, ...cambios: Cambios) =>
  s.como('Gerente').intenta(fijarCocina, { version, cambios });
const estacion = ({ estaciones }: AjustesDeCocina, nombre: string) =>
  estaciones.find((una) => una.nombre === nombre)?.id ?? '';
const parte = ({ categorias }: AjustesDeCocina, nombre: string) =>
  categorias.find((una) => una.nombre === nombre)?.id ?? '';
/** Quién prepara cada parte de la carta, por nombre. */
const reparto = ({ estaciones, categorias }: AjustesDeCocina) =>
  Object.fromEntries(
    categorias.map((una) => [una.nombre, estaciones.find(({ id }) => id === una.estacionId)?.nombre]),
  );
/** A dónde llegan los platillos que se mandan ahora. */
const llegan = async () =>
  Object.fromEntries(
    (await laCocina(s.como('Cocinero'))).comandas.flatMap(({ estacion: { nombre }, platillos }) =>
      platillos.map((uno) => [uno.nombre, nombre]),
    ),
  );
const alPlatillo = (nombre: string, estacionId: string | null) =>
  obtenerDb()
    .updateTable('productos')
    .set({ estacion_preparacion_id: estacionId })
    .where('id', '=', s.platillo(nombre))
    .execute();

describe('la cocina del negocio', () => {
  it('dice sus estaciones, qué prepara cada una y los minutos de fábrica', async () => {
    const cocina = await ver();
    expect(cocina.estaciones.map(({ nombre, general, enCurso }) => [nombre, general, enCurso])).toEqual([
      ['Línea', true, 0],
      ['Brasa', false, 0],
      ['Barra', false, 0],
    ]);
    expect(reparto(cocina)).toEqual({ Entradas: 'Línea', Fuertes: 'Brasa', Bebidas: 'Barra', Caja: 'Línea' });
    expect(cocina.categorias.map(({ platillos }) => platillos)).toEqual([1, 2, 1, 1]);
    expect(cocina).toMatchObject({
      minutos: { apurar: 8, atrasada: 14 },
      salenEnMinutos: null,
      cambio: null,
      version: 0,
    });
  });

  it('un platillo puede ir a otra que su parte: manda la suya', async () => {
    const cocina = await ver();
    await alPlatillo('Tacos', estacion(cocina, 'Barra'));
    expect((await ver()).categorias.find(({ nombre }) => nombre === 'Fuertes')).toMatchObject({
      platillos: 2,
      estacionId: estacion(cocina, 'Brasa'),
      aparte: [{ estacionId: estacion(cocina, 'Barra'), platillos: 1 }],
    });
    await atender(s, 1, [['Tacos'], ['Sopa']]);
    expect(await llegan()).toEqual({ Tacos: 'Barra', Sopa: 'Línea' });
    expect((await ver()).estaciones.map(({ enCurso }) => enCurso)).toEqual([1, 0, 1]);
  });

  it('una nueva ya se lleva lo suyo; lo que ya estaba en cocina no cambia de lugar', async () => {
    const antes = await ver();
    await atender(s, 1, [['Sopa']]);
    const nueva = randomUUID();
    const quedo = await fijar(0, {
      que: 'agregar',
      id: nueva,
      nombre: ' Fría ',
      color: '#112233',
      prepara: [parte(antes, 'Entradas')],
    });
    expect(quedo.estaciones.at(-1)).toMatchObject({ id: nueva, nombre: 'Fría', general: false });
    expect(reparto(quedo)).toMatchObject({ Entradas: 'Fría', Fuertes: 'Brasa' });
    expect(quedo).toMatchObject({ version: 1, cambio: { quien: 'Gerente' } });
    expect(await llegan()).toEqual({ Sopa: 'Línea' });
    await atender(s, 2, [['Sopa']]);
    expect((await ver()).estaciones.find(({ id }) => id === nueva)?.enCurso).toBe(1);
  });

  it('quitarla le pasa lo suyo a la general, y se deshace con su mismo id', async () => {
    const antes = await ver();
    const brasa = estacion(antes, 'Brasa');
    await alPlatillo('Agua', brasa);
    await atender(s, 1, [['Tacos'], ['Agua']]);
    const sin = await fijar(0, { que: 'quitar', id: brasa });
    expect(sin.estaciones.map(({ nombre }) => nombre)).toEqual(['Línea', 'Barra']);
    expect(reparto(sin)).toMatchObject({ Fuertes: 'Línea', Bebidas: 'Barra' });
    // El que iba aparte vuelve a la de su parte de la carta.
    expect(sin.categorias.find(({ nombre }) => nombre === 'Bebidas')?.aparte).toEqual([]);
    // Lo que ya tenía en el fuego se queda en su pantalla.
    expect(await llegan()).toEqual({ Tacos: 'Brasa', Agua: 'Brasa' });
    const otraVez = await fijar(1, {
      que: 'agregar',
      id: brasa,
      nombre: 'Brasa',
      color: '#993333',
      prepara: [parte(antes, 'Fuertes')],
    });
    expect(otraVez.categorias).toEqual(antesCon(antes, 'Bebidas', brasa));
    expect(otraVez.estaciones.map(({ id }) => id).sort()).toEqual(antes.estaciones.map(({ id }) => id).sort());
  });

  it('nombre, color y lugar; el nombre de una quitada queda libre', async () => {
    const antes = await ver();
    const [linea, brasa, barra] = ['Línea', 'Brasa', 'Barra'].map((una) => estacion(antes, una)) as [
      string,
      string,
      string,
    ];
    const quedo = await fijar(
      0,
      { que: 'estacion', id: barra, orden: 0, color: '#ABCDEF' },
      { que: 'estacion', id: linea, orden: 1, nombre: 'Cocina' },
      { que: 'quitar', id: brasa },
      { que: 'agregar', id: randomUUID(), nombre: 'BRÁSA', color: '#112233', prepara: [] },
    );
    expect(quedo.estaciones.map(({ nombre, color }) => [nombre, color])).toEqual([
      ['Barra', '#ABCDEF'],
      ['Cocina', '#336699'],
      ['BRÁSA', '#112233'],
    ]);
  });

  it('todos los cambios o ninguno', async () => {
    const antes = await ver();
    const mal: readonly (readonly [Cambios[number], string])[] = [
      [{ que: 'quitar', id: estacion(antes, 'Línea') }, 'CAMBIO_DE_COCINA_INVALIDO'],
      [{ que: 'quitar', id: randomUUID() }, 'ESTACION_NO_ENCONTRADA'],
      [{ que: 'estacion', id: estacion(antes, 'Barra'), nombre: 'linea' }, 'ESTACION_YA_EXISTE'],
      [{ que: 'agregar', id: randomUUID(), nombre: 'brasa', color: '#112233', prepara: [] }, 'ESTACION_YA_EXISTE'],
      [{ que: 'minutos', apurar: 9, atrasada: 9 }, 'CAMBIO_DE_COCINA_INVALIDO'],
      [{ que: 'prepara', categoriaId: randomUUID(), estacionId: estacion(antes, 'Barra') }, 'CAMBIO_DE_COCINA_INVALIDO'],
    ];
    for (const [cambio, codigo] of mal) {
      expect(await noFija(0, { que: 'minutos', apurar: 3, atrasada: 6 }, cambio), cambio.que).toMatchObject(
        regla(codigo),
      );
    }
    expect(await ver()).toEqual(antes);
  });

  it('caben seis', async () => {
    const otra = (n: number): Cambios[number] => ({
      que: 'agregar',
      id: randomUUID(),
      nombre: `Otra ${String(n)}`,
      color: '#112233',
      prepara: [],
    });
    await fijar(0, otra(1), otra(2), otra(3));
    expect(await noFija(1, otra(4))).toMatchObject(regla('CAMBIO_DE_COCINA_INVALIDO'));
  });

  it('dos personas: cosas distintas valen las dos; en lo mismo, se dice quién fue', async () => {
    const antes = await ver();
    const barra = estacion(antes, 'Barra');
    await s.como('Dueña').hace(fijarCocina, {
      version: 0,
      cambios: [{ que: 'prepara', categoriaId: parte(antes, 'Entradas'), estacionId: barra }],
    });
    const quedo = await fijar(0, { que: 'minutos', apurar: 5, atrasada: 10 });
    expect(quedo.minutos).toEqual({ apurar: 5, atrasada: 10 });
    expect(reparto(quedo)['Entradas']).toBe('Barra');
    const choque = { ok: false, error: { codigo: 'CONFLICTO_ESTADO', datos: { quien: 'Dueña' } } };
    const deEntradas = { que: 'prepara', categoriaId: parte(antes, 'Entradas') } as const;
    expect(await noFija(0, { ...deEntradas, estacionId: estacion(antes, 'Brasa') })).toMatchObject(choque);
    // Quitar la barra le quitaría lo que la dueña le acaba de dar.
    expect(await noFija(0, { que: 'quitar', id: barra })).toMatchObject(choque);
    expect(await noFija(quedo.version, { que: 'quitar', id: barra })).toMatchObject({ ok: true });
  });

  it('si una estación se ve en papeles, apagado de fábrica, lo sabe también la pantalla de cocina', async () => {
    const loVe = async () => (await laCocina(s.como('Cocinero'))).porEstacion;
    expect(await loVe()).toBe(false);
    expect(await fijar(0, { que: 'vista', porEstacion: true })).toMatchObject({ porEstacion: true });
    expect(await loVe()).toBe(true);
  });

  it('cuánto tardan en salir: a la mitad, con las de los últimos siete días, y sólo si hay suficientes', async () => {
    const cuenta = await atender(s, 1, [['Sopa']]);
    const [comanda] = (await laCocina(s.como('Cocinero'))).comandas;
    await s.como('Cocinero').hace(moverPlatillos, {
      platillos: [{ cuentaId: cuenta.id, ids: comanda?.platillos.map(({ id }) => id) ?? [] }],
      hacia: 'listo',
    });
    const copiar = async (minutos: number, haceDias: number) => {
      const entro = new Date(Date.now() - haceDias * 24 * 60 * 60_000);
      await obtenerDb()
        .insertInto('comandas')
        .values({
          organizacion_id: s.negocio.organizacionId,
          sucursal_id: s.negocio.sucursalId,
          orden_id: cuenta.id,
          area: 'cocina',
          estado: 'entregado',
          created_at: entro,
          iniciada_en: entro,
          lista_en: new Date(entro.getTime() + minutos * 60_000),
          entregada_en: new Date(entro.getTime() + minutos * 60_000),
        })
        .execute();
    };
    for (let i = 0; i < 18; i += 1) await copiar(11, 1);
    for (let i = 0; i < 5; i += 1) await copiar(90, 8);
    expect((await ver()).salenEnMinutos).toBeNull();
    await copiar(60, 6);
    expect((await ver()).salenEnMinutos).toBe(11);
  });

  it('es de gerencia, y de su negocio', async () => {
    for (const quien of ['Mesera', 'Cajero', 'Cocinero'] as const) {
      expect(await s.como(quien).intenta(verAjustesDeCocina, {})).toMatchObject({
        error: { codigo: 'SIN_PERMISO' },
      });
    }
    const otro = await servicioDePrueba();
    const suyas = await otro.como('Gerente').hace(verAjustesDeCocina, {});
    const barra = estacion(suyas, 'Barra');
    const nombre = 'Mía';
    const ajenos: Cambios = [
      { que: 'quitar', id: barra },
      { que: 'estacion', id: barra, nombre },
      { que: 'agregar', id: barra, nombre, color: '#112233', prepara: [] },
      { que: 'prepara', categoriaId: parte(suyas, 'Bebidas'), estacionId: estacion(await ver(), 'Barra') },
    ];
    for (const cambio of ajenos) {
      expect(await noFija(0, cambio), cambio.que).toMatchObject({ ok: false });
    }
    expect(await otro.como('Gerente').hace(verAjustesDeCocina, {})).toEqual(suyas);
  });
});

/** Las de antes, con el platillo que se puso aparte. */
function antesCon({ categorias }: AjustesDeCocina, nombre: string, estacionId: string) {
  return categorias.map((una) =>
    una.nombre === nombre ? { ...una, aparte: [{ estacionId, platillos: 1 }] } : una,
  );
}
