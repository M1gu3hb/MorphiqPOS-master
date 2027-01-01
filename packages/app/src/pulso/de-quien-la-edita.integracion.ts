import { randomUUID } from 'node:crypto';

import type { CartaParaEditar, FichaDePlatillo, LecturaDelPulso } from '@morphiqpos/contracts';
import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { agotar } from '../carta/agotar.ts';
import { fijarFotosDeLaCarta } from '../carta/fotos.ts';
import { guardarGrupo } from '../carta/grupos.ts';
import { ordenarCarta } from '../carta/ordenar.ts';
import { archivarPlatillo, crearPlatillo, guardarPlatillo, volverPlatillo } from '../carta/platillos.ts';
import { quitarGrupo, volverGrupo } from '../carta/quitar-grupo.ts';
import { quitarSeccion, volverSeccion } from '../carta/quitar-seccion.ts';
import { guardarSeccion, ordenarSecciones } from '../carta/secciones.ts';
import { verCartaParaEditar, verFichaDePlatillo, versionParaEditar } from '../carta/ver.ts';
import { fijarCocina, verAjustesDeCocina } from '../cocina/configurar.ts';
import { registrarEntrada } from '../inventario/mermar.ts';
import { insumo, receta } from '../pruebas/almacen.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { ponerCosto } from '../recetas/costo.ts';
import { contestar } from './pulso.ts';

/** La carta que se edita, en el pulso: lo que otra persona cambia llega completo en la vuelta que sigue, también lo que se sacó. */

let s: Servicio;
let tiene: string | undefined;
beforeEach(async () => {
  s = await servicioDePrueba();
  tiene = undefined;
});
afterAll(cerrarDb);

const ambitoDe = (quien: Quien) => {
  const suyo = s.negocio.equipo.find((uno) => uno.nombre === quien);
  return {
    organizacionId: s.negocio.organizacionId,
    sucursalId: s.negocio.sucursalId,
    terminalId: s.aparatos.piso,
    identidadId: suyo?.identidadId ?? '',
    empleoId: s.empleo(quien),
    rol: suyo?.rol ?? 'mesero',
  };
};
async function pregunta(quien: Quien, accion: 'carta-para-editar' | 'ficha-de-platillo', cuerpo: Record<string, unknown>, version?: string): Promise<LecturaDelPulso> {
  const pide = [{ accion, cuerpo, ...(version !== undefined && { version }) }];
  const [una] = await contestar(pide, { ambito: ambitoDe(quien), correlationId: 'c', pimienta: 'p'.repeat(32) } as Parameters<typeof contestar>[1]);
  if (una === undefined) throw new Error('No contestó.');
  return una;
}
/** Una vuelta de la dueña: lo que llegó, o nada si sigue igual. */
async function vuelta(): Promise<CartaParaEditar | null> {
  const una = await pregunta('Dueña', 'carta-para-editar', {}, tiene);
  if ('igual' in una) return null;
  if (!('datos' in una)) throw new Error(JSON.stringify(una));
  tiene = una.version;
  return una.datos as CartaParaEditar;
}
const gerente = () => s.como('Gerente');
const verla = () => gerente().hace(verCartaParaEditar, {});
const ficha = (nombre: string) => gerente().hace(verFichaDePlatillo, { id: s.platillo(nombre) });
const cambia = async (nombre: string, cambio: object) =>
  gerente().hace(guardarPlatillo, { id: s.platillo(nombre), version: (await ficha(nombre)).version, cambio });
const seccion = async (nombre: string) => {
  const suya = (await verla()).secciones.find((una) => una.nombre === nombre);
  if (suya === undefined) throw new Error(nombre);
  return suya;
};
const grupo = async (nombre: string) => {
  const suyo = (await verla()).grupos.find((uno) => uno.nombre === nombre);
  if (suyo === undefined) throw new Error(nombre);
  return { id: suyo.id, version: suyo.version, loUsan: suyo.loUsan.map((uno) => uno.id) };
};

/** Lo que otra persona puede cambiar mientras la dueña la mira. */
const CAMBIOS: Readonly<Record<string, () => Promise<unknown>>> = {
  'el precio': () => cambia('Arrachera', { precioCentavos: 31_500 }),
  'el nombre de uno que no se vende en ningún lado': async () => {
    await cambia('Sopa', { seVe: { puntoDeVenta: false, portal: false, paraLlevar: false } });
    await vuelta();
    await cambia('Sopa', { nombre: 'Sopa de milpa' });
  },
  'lo que dice de él, que sólo se ve en su ficha': () => cambia('Arrachera', { descripcion: 'Con guacamole' }),
  'se acabó': () => s.como('Cocinero').hace(agotar, { tipo: 'platillo', id: s.platillo('Sopa'), agotado: true }),
  'uno nuevo': async () =>
    gerente().hace(crearPlatillo, { nombre: 'Costilla', precioCentavos: 21_000, seccionId: (await seccion('Fuertes')).id }),
  'salió de la carta': () => gerente().hace(archivarPlatillo, { id: s.platillo('Sopa') }),
  'volvió a la carta': async () => {
    await gerente().hace(archivarPlatillo, { id: s.platillo('Sopa') });
    await vuelta();
    await gerente().hace(volverPlatillo, { id: s.platillo('Sopa') });
  },
  'el orden de los platillos': async () => {
    const { id: seccionId, platillos } = await seccion('Fuertes');
    const antes = platillos.map((uno) => uno.id);
    await gerente().hace(ordenarCarta, { seccionId, antes, platilloIds: [...antes].reverse() });
  },
  'el nombre de una sección': async () => gerente().hace(guardarSeccion, { id: (await seccion('Bebidas')).id, nombre: 'Para tomar' }),
  'una sección nueva y vacía': () => gerente().hace(guardarSeccion, { id: null, nombre: 'Postres' }),
  'el orden de las secciones': async () => {
    const antes = (await verla()).secciones.map((una) => una.id);
    await gerente().hace(ordenarSecciones, { antes, seccionIds: [...antes].reverse() });
  },
  'una sección se quitó': async () =>
    gerente().hace(quitarSeccion, { id: (await seccion('Entradas')).id, pasarA: (await seccion('Fuertes')).id }),
  'una sección regresó': async () => {
    const { id } = await seccion('Entradas');
    await gerente().hace(quitarSeccion, { id, pasarA: (await seccion('Fuertes')).id });
    await vuelta();
    await gerente().hace(volverSeccion, { id });
  },
  'una sección vacía regresó y se volvió a quitar: entre las quitadas ya es la primera': async () => {
    const quita = async (nombre: string) => gerente().hace(quitarSeccion, { id: (await seccion(nombre)).id, pasarA: null });
    for (const nombre of ['Postres', 'Helados']) await gerente().hace(guardarSeccion, { id: null, nombre });
    const { id } = await seccion('Postres');
    await quita('Postres');
    await quita('Helados');
    await vuelta();
    await gerente().hace(volverSeccion, { id });
    await quita('Postres');
  },
  'una pregunta nueva que nadie usa': () =>
    gerente().hace(guardarGrupo, {
      id: null, version: null, soloEn: null, nombre: 'Salsa', minimo: 0, maximo: null,
      opciones: [{ id: randomUUID(), nombre: 'Verde', precioCentavos: 0, gasta: [] }],
    }),
  'una pregunta se quitó': async () => gerente().hace(quitarGrupo, await grupo('Extras')),
  'una pregunta regresó': async () => {
    const suyo = await grupo('Extras');
    await gerente().hace(quitarGrupo, suyo);
    await vuelta();
    await gerente().hace(volverGrupo, { id: suyo.id });
  },
  'una pregunta regresó y se volvió a quitar: entre las quitadas ya es la primera': async () => {
    const nueva = (nombre: string) =>
      gerente().hace(guardarGrupo, {
        id: null, version: null, soloEn: null, nombre, minimo: 0, maximo: null,
        opciones: [{ id: randomUUID(), nombre: 'Verde', precioCentavos: 0, gasta: [] }],
      });
    await nueva('Salsa');
    await nueva('Cubiertos');
    const salsa = await grupo('Salsa');
    await gerente().hace(quitarGrupo, salsa);
    await gerente().hace(quitarGrupo, await grupo('Cubiertos'));
    await vuelta();
    await gerente().hace(volverGrupo, { id: salsa.id });
    await gerente().hace(quitarGrupo, await grupo('Salsa'));
  },
  'una estación nueva en Cocina': async () => {
    const { version } = await gerente().hace(verAjustesDeCocina, {});
    await gerente().hace(fijarCocina, { version, cambios: [{ que: 'agregar', id: randomUUID(), nombre: 'Postres', color: '#aa3366', prepara: [] }] });
  },
  'cómo se enseñan las fotos': () => gerente().hace(fijarFotosDeLaCarta, { fotos: 'foto' }),
};

describe('lo que otra persona cambia', () => {
  it.each(Object.entries(CAMBIOS))('%s: llega en la vuelta que sigue, una sola vez', async (_, hace) => {
    await vuelta();
    expect(await vuelta()).toBeNull();
    await hace();
    expect(await vuelta()).toEqual(await verla());
    expect(await vuelta()).toBeNull();
  });

  it('la ficha abierta también, y si el platillo salió contesta que ya no está', async () => {
    const id = s.platillo('Arrachera');
    const primera = await pregunta('Dueña', 'ficha-de-platillo', { id });
    if (!('datos' in primera)) throw new Error(JSON.stringify(primera));
    expect(await pregunta('Dueña', 'ficha-de-platillo', { id }, primera.version)).toEqual({ igual: true });
    await cambia('Arrachera', { descripcion: 'Con guacamole' });
    const segunda = await pregunta('Dueña', 'ficha-de-platillo', { id }, primera.version);
    if (!('datos' in segunda)) throw new Error(JSON.stringify(segunda));
    expect((segunda.datos as FichaDePlatillo).descripcion).toBe('Con guacamole');
    await gerente().hace(archivarPlatillo, { id });
    expect(await pregunta('Dueña', 'ficha-de-platillo', { id }, segunda.version)).toMatchObject({ error: { codigo: 'REGLA_DE_NEGOCIO' } });
  });
});

describe('lo que cuesta y lo que alcanza', () => {
  const MINUTO = 60_000;
  let queso: string;
  const arrachera = async () => (await vuelta())?.secciones.flatMap((una) => una.platillos).find((uno) => uno.id === s.platillo('Arrachera'));
  beforeEach(async () => {
    // De hace rato: el almacén está en calma.
    queso = await insumo(s, 'Queso Oaxaca', { hay: '1000', costoCentavos: 18_000, desde: new Date(Date.now() - 60 * MINUTO) });
  });

  it('una receta y un costo llegan en la vuelta que sigue', async () => {
    await vuelta();
    await receta(s, 'Arrachera', [[queso, '100']]);
    expect(await arrachera()).toMatchObject({ costoCentavos: 1_800, falta: null, alcanzaPara: 10 });
    await gerente().hace(ponerCosto, { insumoId: queso, centavos: 30_000, por: '1000' });
    expect(await arrachera()).toMatchObject({ costoCentavos: 3_000 });
    expect(await vuelta()).toBeNull();
  });

  it('mientras algo se mueve cuenta cada minuto y no en cada vuelta; la última vez también se cuenta', async () => {
    const empieza = Math.ceil(Date.now() / MINUTO) * MINUTO + 10 * MINUTO;
    const a = (segundos: number) => new Date(empieza + segundos * 1000);
    const version = (segundos: number) => s.como('Dueña', { ahora: a(segundos) }).hace(versionParaEditar, {});
    const entra = (segundos: number) =>
      s.como('Gerente', { ahora: a(segundos) }).hace(registrarEntrada, {
        insumoId: queso, cantidad: '10', costoCentavos: null, nota: null, hechoEn: a(segundos).toISOString(),
      });
    const enCalma = await version(0);
    expect(await version(59)).toBe(enCalma);
    await entra(61);
    const primera = await version(62);
    expect(primera, 'lo primero que se mueve se ve enseguida').not.toBe(enCalma);
    await entra(70);
    expect(await version(115), 'entre venta y venta tampoco se lee de más').toBe(primera);
    await entra(119);
    expect(await version(119), 'lo demás de ese minuto espera').toBe(primera);
    const segunda = await version(121);
    expect(segunda, 'al minuto se cuenta otra vez').not.toBe(primera);
    const despues = await version(300);
    expect(despues, 'ya en calma vale por lo que hay').not.toBe(segunda);
    expect(await version(900)).toBe(despues);
  });
});

it('quien no edita la carta recibe el mismo «no», traiga la versión que traiga', async () => {
  await vuelta();
  const id = s.platillo('Arrachera');
  for (const quien of ['Mesera', 'Cajero', 'Cocinero', 'Almacenista'] as const)
    for (const version of [undefined, tiene]) {
      expect(await pregunta(quien, 'carta-para-editar', {}, version), quien).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
      expect(await pregunta(quien, 'ficha-de-platillo', { id }, version), quien).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    }
});

it('lo que cambia en otro negocio no cuenta', async () => {
  await vuelta();
  const otro = await servicioDePrueba();
  const { version } = await otro.como('Gerente').hace(verFichaDePlatillo, { id: otro.platillo('Sopa') });
  await otro.como('Gerente').hace(guardarPlatillo, { id: otro.platillo('Sopa'), version, cambio: { precioCentavos: 1_000 } });
  expect(await vuelta()).toBeNull();
});
