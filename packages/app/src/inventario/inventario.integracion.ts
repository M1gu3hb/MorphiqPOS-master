import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { insumo, llamado, noCuadra, receta } from '../pruebas/almacen.ts';
import { regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { ponerCosto } from '../recetas/costo.ts';
import { guardarReceta } from '../recetas/guardar.ts';
import { verReceta } from '../recetas/ver.ts';
import { anotarConteo } from './contar.ts';
import { deshacerOperacion } from './deshacer.ts';
import { archivarInsumo, guardarInsumo } from './insumos.ts';
import { registrarConsumo, registrarEntrada, registrarMerma } from './mermar.ts';
import { verMovimientos } from './movimientos.ts';
import { unirInsumos, verUnidos } from './unir.ts';
import { verInventario } from './ver.ts';

/** El inventario: lo que hay, su historia y qué comprar. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const gerente = (senas = {}) => s.como('Gerente', senas);
const ver = (senas = {}) => gerente(senas).hace(verInventario, {});
const datos = (nombre: string, cambios = {}) => ({
  id: null,
  version: null,
  nombre,
  unidad: 'g' as const,
  categoria: null,
  lugarId: null,
  proveedorId: null,
  presentaciones: [],
  minimo: null,
  llevaCuenta: true,
  ...cambios,
});
const guardar = (nombre: string, cambios = {}) => gerente().intenta(guardarInsumo, datos(nombre, cambios));
const proveedor = async (nombre: string, dias: number[]) => {
  const { id } = await obtenerDb()
    .insertInto('proveedores')
    .values({ organizacion_id: s.negocio.organizacionId, nombre, dia_visita: dias })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
};

describe('el inventario', () => {
  it('dice lo que vale, y cuántos no entran porque no tienen costo', async () => {
    await insumo(s, 'Queso', { hay: '1000', costoCentavos: 18_550 });
    await insumo(s, 'Orégano', { hay: '50' });
    await insumo(s, 'Agua', { llevaCuenta: false });
    const inventario = await ver();
    expect(inventario).toMatchObject({ valorCentavos: 18_550, sinCosto: 1 });
    expect(llamado(inventario.insumos, 'Queso')).toMatchObject({
      existencia: '1000',
      costo: 185_500,
      valorCentavos: 18_550,
      lleno: '1000',
      minimo: null,
      gastoDiario: null,
      diasQueAlcanza: null,
      nivel: 'bien',
    });
    expect(llamado(inventario.insumos, 'Agua')).toMatchObject({ existencia: null, nivel: 'sin_cuenta' });
    expect(await s.como('Mesera').intenta(verInventario, {})).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
  });

  it('lo que se gasta dice el mínimo, cuánto dura y cuánto comprar', async () => {
    // Martes 10 de marzo. Pasa lunes y jueves.
    const ahora = new Date('2026-03-10T18:00:00Z');
    const dia = (n: number) => new Date(ahora.getTime() - n * 86_400_000);
    const huerta = await proveedor('La Huerta', [1, 4]);
    const queso = await insumo(s, 'Queso', { hay: '10000', costoCentavos: 100_000, desde: dia(15) });
    await gerente().hace(guardarInsumo, {
      ...datos('Queso', { presentaciones: [{ nombre: 'Barra', trae: '2500' }], proveedorId: huerta }),
      id: queso,
      version: 2,
    });
    // 700 al día durante doce días: es lo vendido.
    for (let n = 13; n >= 2; n -= 1) {
      await obtenerDb().transaction().execute(async (tx) => {
        const { repoExistencias } = await import('@morphiqpos/data');
        const { organizacionId, sucursalId } = s.negocio;
        await repoExistencias.moverExistencia(
          tx,
          {
            organizacionId,
            almacenId: await repoExistencias.almacenDe(tx, organizacionId, sucursalId),
            empleadoId: s.empleo('Mesera'),
            ahora: dia(n),
          },
          [{ insumoId: queso, tipo: 'salida_venta', cantidad: '-700' }],
        );
      });
    }
    const inventario = await ver({ ahora });
    expect(llamado(inventario.insumos, 'Queso')).toMatchObject({
      existencia: '1600',
      gastoDiario: '700',
      diasQueAlcanza: 2,
      // Faltan dos días para el jueves, y medio de más.
      minimo: { cantidad: '1750', puesto: 'solo' },
      nivel: 'poco',
      lleno: '10000',
    });
    // Del jueves hay que llegar al lunes: seis días y medio son 4,550; faltan 2,950 y son dos barras.
    expect(inventario.porComprar).toEqual([
      {
        proveedor: { id: huerta, nombre: 'La Huerta', vieneEl: '2026-03-12' },
        renglones: [
          {
            insumoId: queso,
            nombre: 'Queso',
            presentacion: { id: expect.any(String), nombre: 'Barra', trae: '2500' },
            cuantas: '2',
            costoCentavos: 50_000,
            porque: { tipo: 'se_acaba', el: '2026-03-12T18:00:00.000Z' },
          },
        ],
        totalCentavos: 50_000,
      },
    ]);
  });

  it('el mínimo puesto a mano manda', async () => {
    await insumo(s, 'Servilletas', { unidad: 'pieza', hay: '80', minimo: '100' });
    const inventario = await ver();
    expect(llamado(inventario.insumos, 'Servilletas')).toMatchObject({
      nivel: 'poco',
      minimo: { cantidad: '100', puesto: 'a_mano' },
    });
    expect(inventario.porComprar).toMatchObject([
      { proveedor: null, renglones: [{ cuantas: '20', porque: { tipo: 'bajo_minimo' } }], totalCentavos: null },
    ]);
  });
});

describe('guardar un insumo', () => {
  it('no se repite el nombre, y el archivado vuelve con su historia', async () => {
    const queso = await insumo(s, 'Queso', { hay: '500' });
    expect(await guardar('QUESO')).toMatchObject(regla('INVENTARIO_INVALIDO'));
    await gerente().hace(archivarInsumo, { id: queso });
    expect((await ver()).insumos).toEqual([]);
    expect(await guardar('Queso', { categoria: 'Lácteos' })).toMatchObject({
      ok: true,
      datos: { id: queso, existencia: '500', categoria: 'Lácteos' },
    });
  });

  it('con versión vieja no se pisa, y la medida no cambia si ya tiene historia', async () => {
    const queso = await insumo(s, 'Queso', { hay: '500' });
    expect(await guardar('Queso Oaxaca', { id: queso, version: 1 })).toMatchObject({ ok: true, datos: { version: 2 } });
    expect(await guardar('Queso', { id: queso, version: 1 })).toMatchObject({
      error: { codigo: 'CONFLICTO_ESTADO', datos: { version: 2 } },
    });
    expect(await guardar('Queso', { id: queso, version: 2, unidad: 'pieza' })).toMatchObject(
      regla('INVENTARIO_INVALIDO'),
    );
  });

  it('las presentaciones quedan como se mandan', async () => {
    const leche = await insumo(s, 'Leche', { unidad: 'ml', presentaciones: [{ nombre: 'Caja', trae: '12000' }] });
    const cambiar = (version: number, presentaciones: readonly object[]) =>
      gerente().hace(guardarInsumo, {
        ...datos('Leche', { unidad: 'ml', presentaciones }),
        id: leche,
        version,
      });
    const dos = await cambiar(1, [{ nombre: 'Caja', trae: '10000' }, { nombre: 'Galón', trae: '3785' }]);
    expect(dos.presentaciones.map(({ nombre, trae }) => [nombre, trae]).toSorted()).toEqual([
      ['Caja', '10000'],
      ['Galón', '3785'],
    ]);
    expect((await cambiar(2, [])).presentaciones).toEqual([]);
  });

  it('el que está en una receta no se archiva, y dice en cuál', async () => {
    const queso = await insumo(s, 'Queso', { hay: '500' });
    await receta(s, 'Tacos', [[queso, '30']]);
    expect(await gerente().intenta(archivarInsumo, { id: queso })).toMatchObject({
      error: { mensaje: 'Queso está en la receta de Tacos. Quítalo de ahí primero.' },
    });
  });

  it('nada de otro negocio', async () => {
    const otro = await servicioDePrueba();
    const ajeno = await insumo(otro, 'Queso', { hay: '500' });
    expect(await guardar('Queso', { id: ajeno, version: 1 })).toMatchObject(regla('INVENTARIO_INVALIDO'));
    for (const intento of [
      gerente().intenta(verMovimientos, { insumoId: ajeno }),
      gerente().intenta(archivarInsumo, { id: ajeno }),
      gerente().intenta(ponerCosto, { insumoId: ajeno, centavos: 100, por: '1' }),
      gerente().intenta(registrarMerma, {
        que: { tipo: 'insumo', id: ajeno },
        cantidad: '1',
        motivoId: 'roto',
        nota: null,
        hechoEn: new Date().toISOString(),
      }),
    ]) {
      expect(await intento).toMatchObject(regla('INVENTARIO_INVALIDO'));
    }
    expect(await gerente().intenta(verReceta, { tipo: 'platillo', id: otro.platillo('Sopa') })).toMatchObject(
      regla('CATALOGO_INVALIDO'),
    );
  });
});

it('un regalo no borra el costo que ya se sabía; y si el sistema anterior le pone costo a uno gratis, vale', async () => {
  const chile = await insumo(s, 'Chile');
  await gerente().hace(ponerCosto, { insumoId: chile, centavos: 2_000, por: '100' });
  const regalo = { insumoId: chile, cantidad: '100', costoCentavos: 0, nota: null, hechoEn: new Date().toISOString() };
  await gerente().hace(registrarEntrada, regalo);
  expect(llamado((await ver()).insumos, 'Chile')).toMatchObject({ costo: 200_000, gratis: false });
  const pan = await insumo(s, 'Pan', { hay: '10', costoCentavos: 0 });
  expect(llamado((await ver()).insumos, 'Pan')).toMatchObject({ costo: 0, gratis: true });
  await obtenerDb().updateTable('insumos').set({ costo_exacto_dmc: 30_000n }).where('id', '=', pan).execute();
  expect(llamado((await ver()).insumos, 'Pan')).toMatchObject({ costo: 30_000, gratis: false });
});

describe('unir dos que eran el mismo', () => {
  it('suma lo que hay, promedia el costo, junta la historia y cambia las recetas; y se deshace', async () => {
    const jitomate = await insumo(s, 'Jitomate', { hay: '3000', costoCentavos: 6_000 });
    const tomate = await insumo(s, 'Tomate', { hay: '1000', costoCentavos: 4_000 });
    await receta(s, 'Sopa', [[tomate, '100']]);
    const unidos = await gerente().hace(unirInsumos, { seQueda: jitomate, seVa: tomate });
    const { insumos } = await ver();
    expect(insumos.map((uno) => uno.nombre)).toEqual(['Jitomate']);
    expect(llamado(insumos, 'Jitomate')).toMatchObject({
      existencia: '4000',
      costo: 25_000,
      loUsan: [{ nombre: 'Sopa', alcanzaPara: 40 }],
    });
    const historia = await gerente().hace(verMovimientos, { insumoId: jitomate });
    expect(historia.movimientos.map((uno) => [uno.cantidad, uno.quedo])).toEqual([
      ['1000', '4000'],
      ['3000', '3000'],
    ]);
    await gerente().hace(deshacerOperacion, { operacionId: unidos.operacionId });
    const despues = (await ver()).insumos;
    expect(llamado(despues, 'Jitomate')).toMatchObject({ existencia: '3000', costo: 20_000, loUsan: [] });
    expect(llamado(despues, 'Tomate')).toMatchObject({ existencia: '1000', loUsan: [{ nombre: 'Sopa' }] });
    expect(await noCuadra(s)).toEqual([]);
  });

  it('lo que se hizo con el que se fue no se deshace hasta separarlos', async () => {
    const jitomate = await insumo(s, 'Jitomate', { hay: '1000', costoCentavos: 2_000 });
    const rojo = await insumo(s, 'Tomate rojo');
    const entrada = { insumoId: rojo, cantidad: '10000', costoCentavos: 20_000, nota: null, hechoEn: new Date().toISOString() };
    const { operacionId } = await gerente().hace(registrarEntrada, entrada);
    const costo = await gerente().hace(ponerCosto, { insumoId: rojo, centavos: 500, por: '100' });
    const unidos = await gerente().hace(unirInsumos, { seQueda: jitomate, seVa: rojo });
    for (const cual of [operacionId, costo.operacionId]) {
      expect(await gerente().intenta(deshacerOperacion, { operacionId: cual })).toMatchObject({
        error: { mensaje: 'Tomate rojo se unió a Jitomate. Sepáralos primero.' },
      });
    }
    expect(llamado((await ver()).insumos, 'Jitomate').existencia).toBe('11000');
    await gerente().hace(deshacerOperacion, { operacionId: unidos.operacionId });
    await gerente().hace(deshacerOperacion, { operacionId });
    const { insumos } = await ver();
    expect([llamado(insumos, 'Jitomate').existencia, llamado(insumos, 'Tomate rojo').existencia]).toEqual(['1000', '0']);
    expect(await noCuadra(s)).toEqual([]);
  });

  it('si ya se contaron juntos, no se separan hasta deshacer ese conteo', async () => {
    const jitomate = await insumo(s, 'Jitomate', { hay: '10000' });
    const rojo = await insumo(s, 'Tomate rojo', { hay: '5000' });
    const { operacionId } = await gerente().hace(unirInsumos, { seQueda: jitomate, seVa: rojo });
    const partes = [{ presentacionId: null, cuantas: '12000' }];
    const conteo = await gerente().hace(anotarConteo, { insumoId: jitomate, partes, hechoEn: new Date().toISOString() });
    expect(await gerente().intenta(deshacerOperacion, { operacionId })).toMatchObject({
      error: { mensaje: 'Jitomate ya se contó junto con Tomate rojo. Deshaz primero ese conteo.' },
    });
    await gerente().hace(deshacerOperacion, { operacionId: conteo.operacionId });
    await gerente().hace(deshacerOperacion, { operacionId });
    const { insumos } = await ver();
    expect([llamado(insumos, 'Jitomate').existencia, llamado(insumos, 'Tomate rojo').existencia]).toEqual(['10000', '5000']);
  });

  it('se ve lo que está unido y los conteos que no dejan separarlo, con lo que hay que deshacer', async () => {
    // Lo que se contó antes de unirlos no estorba.
    const jitomate = await insumo(s, 'Jitomate', { hay: '10000', contado: true });
    const rojo = await insumo(s, 'Tomate rojo', { hay: '5000' });
    const unidos = () => s.como('Dueña').hace(verUnidos, {});
    expect(await unidos()).toEqual({ uniones: [] });
    const { operacionId } = await gerente().hace(unirInsumos, { seQueda: jitomate, seVa: rojo });
    const [union, ...otras] = (await unidos()).uniones;
    expect(otras).toEqual([]);
    expect(union).toMatchObject({
      operacionId,
      quien: { nombre: 'Gerente' },
      sucursal: { id: s.negocio.sucursalId },
      seQueda: { id: jitomate, nombre: 'Jitomate' },
      seVa: { id: rojo, nombre: 'Tomate rojo' },
      conteos: [],
    });
    // Salió igual: no movió nada, y aun así no deja separarlos.
    const partes = [{ presentacionId: null, cuantas: '15000' }];
    const hechoEn = new Date().toISOString();
    const conteo = await s.como('Cocinero').hace(anotarConteo, { insumoId: jitomate, partes, hechoEn });
    // En la otra sucursal no hay: se cuentan cero, y es el primero de allá.
    const alla = s.como('Dueña', { aparato: 'alla' });
    const nada = { insumoId: jitomate, partes: [{ presentacionId: null, cuantas: '0' }], hechoEn: new Date().toISOString() };
    const otro = await alla.hace(anotarConteo, nada);
    expect([conteo.primero, otro.primero]).toEqual([false, true]);
    expect((await unidos()).uniones).toMatchObject([
      {
        operacionId,
        conteos: [
          { operacionId: otro.operacionId, conto: '0', sucursal: { id: s.ajena.sucursalId } },
          {
            operacionId: conteo.operacionId,
            cuando: hechoEn,
            conto: '15000',
            quien: { nombre: 'Cocinero' },
            sucursal: { id: s.negocio.sucursalId },
          },
        ],
      },
    ]);
    await alla.hace(deshacerOperacion, { operacionId: otro.operacionId });
    // También sale en la historia de esta sucursal, con el de antes de unirlos.
    const suConteo = async () =>
      (await gerente().hace(verMovimientos, { insumoId: jitomate })).movimientos.filter((uno) => uno.tipo === 'conteo');
    expect(await suConteo()).toMatchObject([
      { operacionId: conteo.operacionId, cantidad: '0', quedo: '15000', deshecho: false, de: { texto: 'Conteo' } },
      { cantidad: '0', quedo: '10000' },
    ]);
    await gerente().hace(deshacerOperacion, { operacionId: conteo.operacionId });
    expect(await suConteo()).toMatchObject([{ operacionId: conteo.operacionId, deshecho: true }, { deshecho: false }]);
    expect((await unidos()).uniones).toMatchObject([{ operacionId, conteos: [] }]);
    await gerente().hace(deshacerOperacion, { operacionId });
    expect(await unidos()).toEqual({ uniones: [] });
  });

  it('unidos, separados y vueltos a unir: sale una sola vez, con la unión que vale', async () => {
    const [seQueda, seVa] = [await insumo(s, 'Jitomate'), await insumo(s, 'Tomate')];
    const primera = await gerente().hace(unirInsumos, { seQueda, seVa });
    await gerente().hace(deshacerOperacion, { operacionId: primera.operacionId });
    const { operacionId } = await gerente().hace(unirInsumos, { seQueda, seVa });
    expect((await s.como('Dueña').hace(verUnidos, {})).uniones).toMatchObject([{ operacionId }]);
  });

  it('de otra sucursal sólo se dice en cuál y cuándo; quien ve todo el negocio lo ve completo', async () => {
    const [a, b, c] = [await insumo(s, 'Jitomate'), await insumo(s, 'Tomate'), await insumo(s, 'Tomate rojo')];
    const alla = s.como('Dueña', { aparato: 'alla' });
    const deAlla = await alla.hace(unirInsumos, { seQueda: b, seVa: c });
    const deAqui = await gerente().hace(unirInsumos, { seQueda: a, seVa: b });
    const partes = [{ presentacionId: null, cuantas: '777' }];
    const conteo = await alla.hace(anotarConteo, { insumoId: a, partes, hechoEn: new Date().toISOString() });
    const sucursal = { id: s.ajena.sucursalId, nombre: 'Otra' };
    const cuando = expect.any(String);
    const tapado = { operacionId: null, quien: null, cuando, sucursal };
    for (const quien of ['Gerente', 'Almacenista'] as const) {
      const visto = (await s.como(quien).hace(verUnidos, {})).uniones;
      expect(visto).toEqual([
        {
          operacionId: deAqui.operacionId,
          cuando,
          quien: { id: expect.any(String), nombre: 'Gerente' },
          sucursal: { id: s.negocio.sucursalId, nombre: expect.any(String) },
          seQueda: { id: a, nombre: 'Jitomate' },
          seVa: { id: b, nombre: 'Tomate' },
          conteos: [{ ...tapado, conto: null }],
        },
        { ...tapado, seQueda: { id: b, nombre: 'Tomate' }, seVa: { id: c, nombre: 'Tomate rojo' }, conteos: [] },
      ]);
      // El número como dato: la hora o un id también pueden traer un 777.
      expect(JSON.stringify(visto)).not.toMatch(/[":]777[",}]|Dueña/);
    }
    for (const aparato of ['piso', 'alla', null] as const) {
      expect((await s.como('Dueña', { aparato }).hace(verUnidos, {})).uniones).toMatchObject([
        { quien: { nombre: 'Gerente' }, conteos: [{ operacionId: conteo.operacionId, conto: '777', quien: { nombre: 'Dueña' } }] },
        { operacionId: deAlla.operacionId, quien: { nombre: 'Dueña' } },
      ]);
    }
    // Aun sin verlo, no deja separarlos, y se dice dónde se deshace.
    expect(await gerente().intenta(deshacerOperacion, { operacionId: deAqui.operacionId })).toMatchObject({
      error: { mensaje: 'Jitomate ya se contó junto con Tomate en Otra. Deshaz primero ese conteo desde esa sucursal.' },
    });
    await alla.hace(deshacerOperacion, { operacionId: conteo.operacionId });
    await gerente().hace(deshacerOperacion, { operacionId: deAqui.operacionId });
  });

  it('en cadena, se separa primero el último; y el nombre viejo no se vuelve a usar', async () => {
    const [a, b, c] = [await insumo(s, 'Jitomate'), await insumo(s, 'Tomate'), await insumo(s, 'Tomate rojo')];
    const uno = await gerente().hace(unirInsumos, { seQueda: b, seVa: c });
    const dos = await gerente().hace(unirInsumos, { seQueda: a, seVa: b });
    // La del último va primero: es la que se puede deshacer.
    expect((await gerente().hace(verUnidos, {})).uniones).toMatchObject([
      { operacionId: dos.operacionId, seVa: { id: b } },
      { operacionId: uno.operacionId, seVa: { id: c } },
    ]);
    expect(await gerente().intenta(deshacerOperacion, { operacionId: uno.operacionId })).toMatchObject({
      error: { mensaje: 'Tomate se unió a Jitomate. Sepáralos primero.' },
    });
    const guardar = (id: string | null, nombre: string) =>
      gerente().intenta(guardarInsumo, {
        id, version: null, nombre, unidad: 'g', categoria: null, lugarId: null, proveedorId: null,
        presentaciones: [], minimo: null, llevaCuenta: true,
      });
    const seUnio = { error: { mensaje: 'Tomate rojo se unió a Jitomate. Sepáralos primero, o ponle otro nombre.' } };
    expect(await guardar(null, 'Tomate rojo')).toMatchObject(seUnio);
    expect(await guardar(a, 'Tomate rojo')).toMatchObject(seUnio);
    expect(await guardar(c, 'Otro')).toMatchObject(regla('INVENTARIO_INVALIDO'));
    // En una receta, el nombre viejo es el que se quedó.
    const { renglones } = await gerente().hace(guardarReceta, {
      de: { tipo: 'platillo', id: s.platillo('Sopa') },
      version: 1,
      rinde: '1',
      renglones: [{ de: { tipo: 'nuevo', nombre: 'tomate rojo', unidad: 'g' }, cantidad: '80', mermaPb: 0, cuando: 'siempre' }],
    });
    expect(renglones).toMatchObject([{ de: { insumo: { id: a } } }]);
    await gerente().hace(deshacerOperacion, { operacionId: dos.operacionId });
    await gerente().hace(deshacerOperacion, { operacionId: uno.operacionId });
    expect((await ver()).insumos.map((otro) => otro.nombre)).toEqual(['Jitomate', 'Tomate', 'Tomate rojo']);
  });

  it('un platillo archivado que lleva los dos no estorba: su receta se queda como estaba', async () => {
    const [jitomate, rojo] = [await insumo(s, 'Jitomate'), await insumo(s, 'Tomate rojo')];
    await receta(s, 'Arrachera', [[jitomate, '100'], [rojo, '50']]);
    await receta(s, 'Sopa', [[rojo, '80']]);
    await obtenerDb().updateTable('productos').set({ activo: false }).where('id', '=', s.platillo('Arrachera')).execute();
    await gerente().hace(unirInsumos, { seQueda: jitomate, seVa: rojo });
    expect(llamado((await ver()).insumos, 'Jitomate').loUsan).toMatchObject([{ nombre: 'Sopa' }]);
  });

  it('no se puede si no se miden igual o si una receta lleva los dos', async () => {
    const [a, b] = [await insumo(s, 'Limón', { unidad: 'pieza' }), await insumo(s, 'Jugo', { unidad: 'ml' })];
    expect(await gerente().intenta(unirInsumos, { seQueda: a, seVa: b })).toMatchObject(regla('INVENTARIO_INVALIDO'));
    const [c, d] = [await insumo(s, 'Crema'), await insumo(s, 'Crema ácida')];
    await receta(s, 'Tacos', [[c, '10'], [d, '10']]);
    expect(await gerente().intenta(unirInsumos, { seQueda: c, seVa: d })).toMatchObject({
      error: { mensaje: 'Tacos: su receta lleva los dos. Quítale uno y vuelve a unirlos.' },
    });
  });
});

it('una entrada deshecha no cuenta: la que sigue es la inicial; y la de después ya no', async () => {
  const queso = await insumo(s, 'Queso');
  const entra = (cantidad: string) =>
    gerente().hace(registrarEntrada, {
      insumoId: queso, cantidad, costoCentavos: null, nota: null, hechoEn: new Date().toISOString(),
    });
  const { operacionId } = await entra('9000');
  await gerente().hace(deshacerOperacion, { operacionId });
  await entra('900');
  await entra('50');
  const tipos = await obtenerDb()
    .selectFrom('movimientos_stock')
    .select('tipo')
    .where('insumo_id', '=', queso)
    .where('cantidad', 'in', ['900', '50'])
    .orderBy('cantidad', 'desc')
    .execute();
  expect(tipos.map(({ tipo }) => tipo)).toEqual(['inventario_inicial', 'ajuste']);
});

it('una cuenta que no cabe se dice, no truena', async () => {
  const presentaciones = [{ nombre: 'Costal', trae: '99999999' }];
  const maiz = await insumo(s, 'Maíz', { presentaciones });
  const [costal] = (await ver()).insumos.find((uno) => uno.id === maiz)?.presentaciones ?? [];
  const contado = await gerente().intenta(anotarConteo, {
    insumoId: maiz,
    partes: [{ presentacionId: costal?.id, cuantas: '2' }],
    hechoEn: new Date().toISOString(),
  });
  expect(contado).toMatchObject(regla('INVENTARIO_INVALIDO'));
  expect(contado).toMatchObject({ error: { mensaje: 'Esa cantidad es demasiado grande. Revísala.' } });
});

it('la historia va de lo nuevo a lo viejo, con lo que quedó, y lo deshecho no desaparece', async () => {
  const queso = await insumo(s, 'Queso', { hay: '1000', costoCentavos: 10_000 });
  const ya = () => new Date().toISOString();
  const que = { tipo: 'insumo' as const, id: queso };
  const merma = await gerente().hace(registrarMerma, { que, cantidad: '100', motivoId: 'roto', nota: null, hechoEn: ya() });
  await gerente().hace(registrarConsumo, { que, cantidad: '50', para: 'personal', nota: null, hechoEn: ya() });
  await gerente().hace(anotarConteo, { insumoId: queso, partes: [{ presentacionId: null, cuantas: '800' }], hechoEn: ya() });
  const historia = async () =>
    (await gerente().hace(verMovimientos, { insumoId: queso })).movimientos.map((uno) => [
      uno.tipo,
      uno.cantidad,
      uno.quedo,
      uno.de.texto,
      uno.deshecho,
    ]);
  expect(await historia()).toEqual([
    ['conteo', '-50', '800', 'Conteo', false],
    ['consumo', '-50', '850', 'Consumo de personal', false],
    ['merma', '-100', '900', 'Roto al manipular', false],
    ['entrada', '1000', '1000', 'Llegó sin nota', false],
  ]);
  await gerente().hace(deshacerOperacion, { operacionId: merma.operacionId });
  const despues = await historia();
  // Lo contado no cambia: ahora son 150 los que faltaban.
  expect(despues[0]).toEqual(['conteo', '-150', '800', 'Conteo', false]);
  expect(despues.filter(([tipo]) => tipo === 'merma')).toEqual([['merma', '-100', expect.any(String), 'Roto al manipular', true]]);
  expect(despues.map(([tipo]) => tipo)).toContain('deshecho');
});
