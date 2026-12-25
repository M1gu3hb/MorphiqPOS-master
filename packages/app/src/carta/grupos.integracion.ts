import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { deshacerOperacion } from '../inventario/deshacer.ts';
import { archivarInsumo } from '../inventario/insumos.ts';
import { unirInsumos } from '../inventario/unir.ts';
import { insumo } from '../pruebas/almacen.ts';
import { regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { agotar } from './agotar.ts';
import { guardarGrupo } from './grupos.ts';
import { crearPlatillo, guardarPlatillo } from './platillos.ts';
import { verCartaParaEditar, verFichaDePlatillo } from './ver.ts';

/** Los grupos de opciones: se escriben una vez y los usan varios platillos. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const gerente = () => s.como('Gerente');
const invalido = regla('CATALOGO_INVALIDO');
const malEscrito = { ok: false, error: { codigo: 'ENTRADA_INVALIDA' } };
const grupo = async (nombre: string) => {
  const { grupos } = await gerente().hace(verCartaParaEditar, {});
  const suyo = grupos.find((uno) => uno.nombre === nombre);
  if (suyo === undefined) throw new Error(`No hay grupo ${nombre}.`);
  return suyo;
};
const ficha = (nombre: string) => gerente().hace(verFichaDePlatillo, { id: s.platillo(nombre) });
const opcion = (nombre: string, precioCentavos = 0, gasta: object[] = []) => ({
  id: randomUUID(),
  nombre,
  precioCentavos,
  gasta,
});
const guardar = (demas: object) =>
  gerente().intenta(guardarGrupo, {
    id: null,
    version: null,
    nombre: 'Salsas',
    minimo: 0,
    maximo: null,
    opciones: [opcion('Verde'), opcion('Roja')],
    soloEn: null,
    ...demas,
  });
/** Lo que tiene ahora, listo para mandarse otra vez. */
const comoEsta = async (nombre: string) => {
  const { loUsan: _, opciones, ...suyo } = await grupo(nombre);
  return { ...suyo, opciones: opciones.map(({ agotada: __, ...una }) => una) };
};
const conCambio = async (nombre: string, demas: object = {}) => guardar({ ...(await comoEsta(nombre)), ...demas });

describe('un grupo de opciones', () => {
  it('nuevo, con lo que gasta cada opción; y se pone en un platillo', async () => {
    const aguacate = await insumo(s, 'Aguacate', { hay: '1000' });
    const opciones = [
      opcion('Con aguacate', 2_500, [{ insumoId: aguacate, cantidad: '80' }]),
      opcion('Sin aguacate', -500, [{ insumoId: aguacate, cantidad: '-40.5' }]),
    ];
    const hecho = await guardar({ nombre: 'Aguacate', minimo: 1, maximo: 1, opciones });
    expect(hecho).toMatchObject({
      ok: true,
      datos: { nombre: 'Aguacate', minimo: 1, maximo: 1, opciones, loUsan: [], version: 1 },
    });
    const { id } = await grupo('Aguacate');
    const { grupoIds, version } = await ficha('Tacos');
    const puesto = [id, ...grupoIds];
    await gerente().hace(guardarPlatillo, { id: s.platillo('Tacos'), version, cambio: { grupoIds: puesto } });
    expect(await ficha('Tacos')).toMatchObject({ grupoIds: puesto });
    expect(await grupo('Aguacate')).toMatchObject({ loUsan: [{ nombre: 'Tacos' }] });
  });

  it('lo que gasta una opción se une y se separa con su insumo, y no se archiva mientras lo gaste', async () => {
    const [aguacate, hass] = [await insumo(s, 'Aguacate'), await insumo(s, 'Aguacate Hass')];
    const con = opcion('Con aguacate', 2_500, [{ insumoId: hass, cantidad: '80' }]);
    await guardar({ nombre: 'Aguacate', opciones: [con] });
    const gasta = async () => (await grupo('Aguacate')).opciones.map((una) => una.gasta);
    expect(await gerente().intenta(archivarInsumo, { id: hass })).toMatchObject({
      error: { mensaje: 'Aguacate Hass está en la receta de Aguacate · Con aguacate. Quítalo de ahí primero.' },
    });
    const { operacionId } = await gerente().hace(unirInsumos, { seQueda: aguacate, seVa: hass });
    expect(await gasta()).toEqual([[{ insumoId: aguacate, cantidad: '80' }]]);
    await gerente().hace(deshacerOperacion, { operacionId });
    expect(await gasta()).toEqual([[{ insumoId: hass, cantidad: '80' }]]);

    const losDos = [con.gasta[0], { insumoId: aguacate, cantidad: '20' }];
    await conCambio('Aguacate', { opciones: [{ ...con, gasta: losDos }] });
    expect(await gerente().intenta(unirInsumos, { seQueda: aguacate, seVa: hass })).toMatchObject({
      error: { mensaje: 'Aguacate · Con aguacate: su receta lleva los dos. Quítale uno y vuelve a unirlos.' },
    });
    // La que ya no se ofrece no estorba.
    await conCambio('Aguacate', { opciones: [opcion('Sin nada')] });
    expect(await gerente().intenta(unirInsumos, { seQueda: aguacate, seVa: hass })).toMatchObject({ ok: true });
  });

  it('cambiarlo lo cambia en todos los que lo usan; la opción que se quita ya no se ofrece', async () => {
    const { opciones, version } = await grupo('Extras');
    const [queso] = opciones;
    const quedan = [{ ...queso, precioCentavos: 4_000, agotada: undefined }, opcion('Chorizo', 2_000)];
    expect(await conCambio('Extras', { opciones: quedan })).toMatchObject({
      ok: true,
      datos: {
        version: version + 1,
        opciones: [{ nombre: 'Queso', precioCentavos: 4_000 }, { nombre: 'Chorizo' }],
        loUsan: [{ nombre: 'Arrachera' }, { nombre: 'Tacos' }],
      },
    });
    // Con la versión de antes, ya no.
    expect(await conCambio('Extras', { version })).toMatchObject({ error: { codigo: 'CONFLICTO_ESTADO' } });
  });

  it('sólo en un platillo: se hace una copia y los demás no cambian', async () => {
    const antes = await grupo('Extras');
    const [arrachera, tacos] = [await ficha('Arrachera'), await ficha('Tacos')];
    const hecho = await conCambio('Extras', {
      opciones: antes.opciones.map(({ agotada: _, ...una }) => ({ ...una, precioCentavos: 1_000 })),
      soloEn: tacos.id,
    });
    expect(hecho).toMatchObject({ ok: true, datos: { loUsan: [{ nombre: 'Tacos' }], version: 1 } });
    const copia = hecho.ok ? hecho.datos : antes;
    expect(copia.id).not.toBe(antes.id);
    expect(copia.opciones.map((una) => una.id)).not.toEqual(antes.opciones.map((una) => una.id));
    expect(await ficha('Tacos')).toMatchObject({ grupoIds: [copia.id], version: tacos.version + 1 });
    expect(await ficha('Arrachera')).toEqual(arrachera);
    const { grupos } = await gerente().hace(verCartaParaEditar, {});
    expect(grupos.find((uno) => uno.id === antes.id)).toEqual({
      ...antes,
      loUsan: [{ id: arrachera.id, nombre: 'Arrachera' }],
    });
    // Si ya sólo lo usa él, no hace falta otra copia.
    const { loUsan: _, ...suya } = copia;
    const otra = await guardar({ ...suya, opciones: [opcion('Queso')], soloEn: tacos.id });
    expect(otra).toMatchObject({ ok: true, datos: { id: copia.id, version: 2 } });
  });

  it('la copia conserva lo que se agotó, y hasta la misma hora', async () => {
    await s.como('Cocinero').hace(agotar, { tipo: 'opcion', id: s.opcion('Extras · Aguacate'), agotado: true });
    const { id: soloEn } = await ficha('Tacos');
    const suyo = await comoEsta('Extras');
    // Una que no estaba entra disponible.
    const hecho = await guardar({ ...suyo, opciones: [opcion('Tocino'), ...suyo.opciones.toReversed()], soloEn });
    expect(hecho).toMatchObject({
      ok: true,
      datos: { opciones: [{ nombre: 'Tocino', agotada: false }, { nombre: 'Aguacate', agotada: true }, { nombre: 'Queso', agotada: false }] },
    });
    const { rows } = await sql<{ horas: number }>`
      select count(distinct agotada_hasta)::int as horas from modificador_opciones
       where nombre = 'Aguacate' and agotada_hasta is not null and modificador_id in (
         select id from modificadores where organizacion_id = ${s.negocio.organizacionId})`.execute(obtenerDb());
    expect(rows).toEqual([{ horas: 1 }]);
  });

  it('uno nuevo sólo para un platillo se pregunta al final', async () => {
    const { grupoIds } = await ficha('Tacos');
    const hecho = await guardar({ soloEn: s.platillo('Tacos') });
    expect((await ficha('Tacos')).grupoIds).toEqual([...grupoIds, hecho.ok && hecho.datos.id]);
    // Uno que ese platillo no lleva no se puede cambiar «sólo en él».
    expect(await conCambio('Término', { soloEn: s.platillo('Tacos') })).toMatchObject(invalido);
  });

  it('no acepta reglas que nadie podría cumplir, ni nombres repetidos', async () => {
    expect(await guardar({ minimo: 3 })).toMatchObject(malEscrito);
    expect(await guardar({ minimo: 2, maximo: 1 })).toMatchObject(malEscrito);
    expect(await guardar({ opciones: [] })).toMatchObject(malEscrito);
    expect(await guardar({ opciones: [opcion('Limón'), opcion(' limon ')] })).toMatchObject(malEscrito);
    const cero = [{ insumoId: randomUUID(), cantidad: '0' }];
    expect(await guardar({ opciones: [opcion('Verde', 0, cero)] })).toMatchObject(malEscrito);
    const ajeno = [{ insumoId: randomUUID(), cantidad: '1' }];
    expect(await guardar({ opciones: [opcion('Verde', 0, ajeno)] })).toMatchObject(invalido);
  });

  it('no toma opciones de otro grupo, ni toca los de otro negocio', async () => {
    const { opciones } = await grupo('Término');
    expect(await guardar({ opciones: opciones.map(({ agotada: _, ...una }) => una) })).toMatchObject(invalido);
    const otro = await servicioDePrueba();
    const { grupos } = await otro.como('Gerente').hace(verCartaParaEditar, {});
    expect(await guardar({ id: grupos[0]?.id, version: 1 })).toMatchObject(invalido);
    expect(await guardar({ soloEn: otro.platillo('Tacos') })).toMatchObject(invalido);
  });

  it('una opción no deja a ningún platillo en cero, ni un platillo se baja hasta ahí', async () => {
    const { opciones } = await grupo('Extras');
    const con = (precioCentavos: number) =>
      conCambio('Extras', {
        opciones: [...opciones.map(({ agotada: _, ...una }) => una), opcion('Sin carne', precioCentavos)],
      });
    // Los tacos cuestan $172.01 y la arrachera $385: manda el más barato.
    expect(await con(-17_201)).toMatchObject(invalido);
    expect(await con(-17_200)).toMatchObject({ ok: true });
    const { id, version } = await ficha('Tacos');
    const bajar = (precioCentavos: number) =>
      gerente().intenta(guardarPlatillo, { id, version, cambio: { precioCentavos } });
    expect(await bajar(17_200)).toMatchObject(invalido);
    // Y con medidas, la más barata.
    const medidas = [
      { id: randomUUID(), nombre: 'Orden', precioCentavos: 30_000, recetaPb: 10_000 },
      { id: randomUUID(), nombre: 'Media', precioCentavos: 17_000, recetaPb: 5_000 },
    ];
    expect(await gerente().intenta(guardarPlatillo, { id, version, cambio: { medidas } })).toMatchObject(invalido);
    expect(await bajar(17_300)).toMatchObject({ ok: true });
  });

  it('dos grupos del mismo platillo, su ficha y uno nuevo en su sección se guardan a la vez', async () => {
    for (const vuelta of [1, 2, 3, 4]) {
      const { seccionId, id, version } = await ficha('Arrachera');
      const [extras, termino] = [await comoEsta('Extras'), await comoEsta('Término')];
      const hechos = await Promise.all([
        guardar(extras),
        guardar(termino),
        gerente().intenta(crearPlatillo, { nombre: `Costilla ${String(vuelta)}`, precioCentavos: 9_000, seccionId }),
        gerente().intenta(guardarPlatillo, { id, version, cambio: { precioCentavos: 40_000 + vuelta } }),
      ]);
      expect(hechos.map((uno) => uno.ok)).toEqual([true, true, true, true]);
    }
  });

  it('bajar el platillo y bajar su opción a la vez no lo dejan en cero', async () => {
    const { opciones } = await grupo('Extras');
    const { id, version } = await ficha('Tacos');
    const [una, otra] = await Promise.all([
      conCambio('Extras', { opciones: [...opciones.map(({ agotada: _, ...x }) => x), opcion('Media', -9_000)] }),
      gerente().intenta(guardarPlatillo, { id, version, cambio: { precioCentavos: 8_000 } }),
    ]);
    expect([una.ok, otra.ok].filter(Boolean)).toHaveLength(1);
  });
});
