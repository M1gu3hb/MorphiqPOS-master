import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { deshacerOperacion } from '../inventario/deshacer.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { mientrasGuarda } from '../pruebas/cruce.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { guardarGrupo } from './grupos.ts';
import { archivarPlatillo, guardarPlatillo } from './platillos.ts';
import { cambiarPrecios } from './precios.ts';
import { verFichaDePlatillo } from './ver.ts';

/** Varios precios de una vez, y su deshacer. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const gerente = () => s.como('Gerente');
const invalido = regla('CATALOGO_INVALIDO');
const ficha = (nombre: string) => gerente().hace(verFichaDePlatillo, { id: s.platillo(nombre) });
const precioDe = async (nombre: string) => (await ficha(nombre)).precioCentavos;
const guardar = async (nombre: string, cambio: object) =>
  gerente().hace(guardarPlatillo, { id: s.platillo(nombre), version: (await ficha(nombre)).version, cambio });
const MAS_DIEZ = { por: { puntosBase: 1_000 }, redondeo: 100 } as const;
const ver = (nombres: readonly string[], demas: object = {}) =>
  gerente().hace(cambiarPrecios, {
    ...MAS_DIEZ, ...demas, soloVer: true, platilloIds: nombres.map((nombre) => s.platillo(nombre)),
  });
/** Con lo que contestó la vista previa: los precios que se vieron. */
const pedido = async (nombres: readonly string[], demas: object = {}) => ({
  ...MAS_DIEZ,
  ...demas,
  soloVer: false as const,
  platillos: (await ver(nombres)).precios.map(({ id, version, antesCentavos }) => ({ id, version, antesCentavos })),
});
const subir = async (nombres: readonly string[], demas: object = {}) => {
  const hecho = await gerente().hace(cambiarPrecios, await pedido(nombres, demas));
  return { ...hecho, operacionId: hecho.hecho?.operacionId ?? '' };
};
const yaCambio = (...nombres: string[]) => ({
  ok: false,
  error: {
    codigo: 'CONFLICTO_ESTADO',
    datos: { cambiaron: nombres.map((nombre) => s.platillo(nombre)).join(',') },
  },
});
const deshacer = (operacionId: string) => gerente().intenta(deshacerOperacion, { operacionId });
const medidas = (chica: number, grande: number) => [
  { id: randomUUID(), nombre: 'Chica', precioCentavos: chica, recetaPb: 10_000 },
  { id: randomUUID(), nombre: 'Grande', precioCentavos: grande, recetaPb: 15_000 },
];

describe('cambiar varios precios', () => {
  it('primero se ve y no cambia nada; después queda lo mismo que se vio', async () => {
    const vista = await ver(['Tacos', 'Sopa']);
    expect(vista).toEqual({
      precios: [
        { id: s.platillo('Tacos'), version: 1, antesCentavos: 17_201, ahoraCentavos: 18_900 },
        { id: s.platillo('Sopa'), version: 1, antesCentavos: 9_633, ahoraCentavos: 10_600 },
      ],
      hecho: null,
    });
    expect(await ficha('Tacos')).toMatchObject({ precioCentavos: 17_201, precioAnterior: null, version: 1 });
    expect((await subir(['Tacos', 'Sopa'])).precios).toEqual(vista.precios.map((uno) => ({ ...uno, version: 2 })));
    expect(await ficha('Tacos')).toMatchObject({ precioCentavos: 18_900, precioAnterior: { centavos: 17_201 } });
    expect(await precioDe('Agua')).toBe(5_899);
  });

  it('las medidas suben con su platillo, y lo de peso también', async () => {
    await guardar('Agua', { medidas: medidas(8_000, 12_000) });
    const vende = { tipo: 'peso', unidad: 'g', minimo: '250', sugeridas: ['500'] };
    await guardar('Tacos', { vende, precioCentavos: 64_000 });
    await subir(['Agua', 'Tacos']);
    expect(await ficha('Agua')).toMatchObject({
      precioCentavos: 8_800,
      medidas: [{ precioCentavos: 8_800 }, { precioCentavos: 13_200 }],
    });
    expect(await ficha('Tacos')).toMatchObject({ precioCentavos: 70_400, vende });
  });

  describe('lo que el motor viejo guardó por gramo', () => {
    const vende = { tipo: 'peso', unidad: 'g', minimo: '100', sugeridas: ['100', '250'] };
    beforeEach(async () => {
      await obtenerDb()
        .updateTable('productos')
        .set({
          tipo_venta: 'variable_medida',
          unidad_variable: 'g',
          precio_por_unidad_variable_centavos: 18n,
          cantidad_minima_variable: '100',
          cantidad_maxima_variable: '2000',
          presets_variable: JSON.stringify([100, 250]),
        })
        .where('id', '=', s.platillo('Tacos'))
        .execute();
    });

    it('cambia de precio sin perder centavos, y queda por kilo', async () => {
      expect(await ficha('Tacos')).toMatchObject({ precioCentavos: 18_000, vende });
      await subir(['Tacos'], { por: { centavos: 150 } });
      expect(await ficha('Tacos')).toMatchObject({ precioCentavos: 18_200, vende });
    });

    it('cambia su mínimo y conserva su precio', async () => {
      const otro = { ...vende, minimo: '3000', sugeridas: [] };
      await guardar('Tacos', { vende: otro });
      expect(await ficha('Tacos')).toMatchObject({ precioCentavos: 18_000, vende: otro });
    });
  });

  it('las cuentas abiertas conservan su precio', async () => {
    const { id: cuentaId, totalCentavos } = await atender(s, 1, [['Tacos']]);
    await subir(['Tacos']);
    expect(await s.como('Mesera').hace(verCuenta, { cuentaId })).toMatchObject({ totalCentavos });
  });

  it('no baja tanto que una opción lo deje en cero, ni toca lo archivado, ni guarda un cambio que no cambia nada', async () => {
    const { grupoIds } = await ficha('Tacos');
    const sinCarne = { id: randomUUID(), nombre: 'Sin carne', precioCentavos: -10_000, gasta: [] };
    await gerente().hace(guardarGrupo, {
      id: null,
      version: null,
      nombre: 'Quitar',
      minimo: 0,
      maximo: null,
      opciones: [sinCarne],
      soloEn: s.platillo('Tacos'),
    });
    expect(grupoIds).toHaveLength(1);
    const baja = async (centavos: number) =>
      gerente().intenta(cambiarPrecios, await pedido(['Sopa', 'Tacos'], { por: { centavos } }));
    expect(await baja(-7_300)).toMatchObject(invalido);
    // Ninguno: o todos o nada.
    expect(await precioDe('Sopa')).toBe(9_633);
    expect(await baja(-7_100)).toMatchObject({ ok: true });
    const conAgua = await pedido(['Agua']);
    await gerente().hace(archivarPlatillo, { id: s.platillo('Agua') });
    expect(await gerente().intenta(cambiarPrecios, conAgua)).toMatchObject(invalido);
    const nada = { por: { puntosBase: 10 }, redondeo: 1_000 };
    await guardar('Sopa', { precioCentavos: 10_000 });
    expect(await gerente().intenta(cambiarPrecios, await pedido(['Sopa'], nada))).toMatchObject(invalido);
    const [sopa] = (await pedido(['Sopa'])).platillos;
    for (const demas of [
      { redondeo: 50 }, { por: { puntosBase: 0 } }, { por: { puntosBase: 1, centavos: 1 } }, { platillos: [sopa, sopa] },
      { platillos: [{ id: sopa?.id }] }, { platillos: [] },
    ]) {
      expect(await gerente().intenta(cambiarPrecios, { ...(await pedido(['Sopa'])), ...demas } as never)).toMatchObject({
        error: { codigo: 'ENTRADA_INVALIDA' },
      });
    }
  });

  it('dos suben lo mismo: sube una vez, y a la otra se le dice cuáles ya no cuestan lo que vio', async () => {
    const [mia, laDeAlguienMas] = [await pedido(['Tacos', 'Sopa', 'Agua']), await pedido(['Sopa', 'Tacos'])];
    expect(await s.como('Dueña').intenta(cambiarPrecios, laDeAlguienMas)).toMatchObject({ ok: true });
    const tarde = await gerente().intenta(cambiarPrecios, mia);
    expect(tarde).toMatchObject(yaCambio('Tacos', 'Sopa'));
    expect(tarde).toMatchObject({ error: { mensaje: expect.stringContaining('Tacos y Sopa') } });
    // O todos o ninguno: Agua sí seguía igual.
    expect([await precioDe('Tacos'), await precioDe('Sopa'), await precioDe('Agua')]).toEqual([18_900, 10_600, 5_899]);
    expect(await gerente().intenta(cambiarPrecios, await pedido(['Agua']))).toMatchObject({ ok: true });
  });

  it('las dos en el mismo instante: la segunda espera a la primera, y tampoco sube otra vez', async () => {
    const [una, otra] = [await pedido(['Tacos', 'Sopa', 'Agua']), await pedido(['Agua', 'Sopa', 'Tacos'])];
    const [primera, segunda] = await mientrasGuarda(
      (antesDeGuardar) => s.como('Gerente', { antesDeGuardar }).intenta(cambiarPrecios, una),
      () => s.como('Dueña').intenta(cambiarPrecios, otra),
    );
    expect(primera).toMatchObject({ ok: true });
    expect(segunda).toMatchObject(yaCambio('Agua', 'Sopa', 'Tacos'));
    expect([await precioDe('Tacos'), await precioDe('Sopa'), await precioDe('Agua')]).toEqual([18_900, 10_600, 6_500]);
  });

  it('también se entera si sólo cambió una medida, o si el precio lo cambió el motor viejo', async () => {
    const [chica, grande] = medidas(8_000, 12_000);
    await guardar('Agua', { medidas: [chica, grande] });
    const conMedidas = await pedido(['Agua']);
    await guardar('Agua', { medidas: [chica, { ...grande, precioCentavos: 15_000 }] });
    expect(await gerente().intenta(cambiarPrecios, conMedidas)).toMatchObject(yaCambio('Agua'));

    const conSopa = await pedido(['Sopa']);
    await obtenerDb()
      .updateTable('productos')
      .set({ precio_venta_centavos: 11_000n })
      .where('id', '=', s.platillo('Sopa'))
      .execute();
    expect(await gerente().intenta(cambiarPrecios, conSopa)).toMatchObject(yaCambio('Sopa'));
    expect(await precioDe('Sopa')).toBe(11_000);
  });
});

describe('deshacer un cambio de precios', () => {
  it('todos vuelven, también sus medidas, y ya no se dice a cómo estaban', async () => {
    await guardar('Agua', { medidas: medidas(8_000, 12_000) });
    const { operacionId } = await subir(['Agua', 'Tacos']);
    expect(await deshacer(operacionId)).toMatchObject({ ok: true, datos: { seQuedaron: [] } });
    expect(await ficha('Agua')).toMatchObject({
      precioCentavos: 8_000,
      medidas: [{ precioCentavos: 8_000 }, { precioCentavos: 12_000 }],
    });
    expect(await ficha('Tacos')).toMatchObject({ precioCentavos: 17_201, precioAnterior: null });
    expect(await deshacer(operacionId)).toMatchObject(regla('INVENTARIO_INVALIDO'));
  });

  it('el que alguien cambió después se queda como lo dejó, y lo dice', async () => {
    const { operacionId } = await subir(['Tacos', 'Sopa']);
    await guardar('Tacos', { precioCentavos: 25_000 });
    expect(await deshacer(operacionId)).toMatchObject({
      ok: true,
      datos: { seQuedaron: [{ id: s.platillo('Tacos'), nombre: 'Tacos', porque: 'cambio' }] },
    });
    expect([await precioDe('Tacos'), await precioDe('Sopa')]).toEqual([25_000, 9_633]);
  });

  it('dice el que cambió en una sola de sus medidas; no el que alguien ya había regresado a mano', async () => {
    const [chica, grande] = medidas(8_000, 12_000);
    await guardar('Agua', { medidas: [chica, grande] });
    const { operacionId } = await subir(['Agua', 'Sopa', 'Tacos']);
    await guardar('Agua', { medidas: [{ ...chica, precioCentavos: 8_800 }, { ...grande, precioCentavos: 20_000 }] });
    await guardar('Sopa', { precioCentavos: 9_633 });
    expect(await deshacer(operacionId)).toMatchObject({
      ok: true,
      datos: { seQuedaron: [{ id: s.platillo('Agua'), nombre: 'Agua', porque: 'cambio' }] },
    });
    expect(await ficha('Agua')).toMatchObject({ medidas: [{ precioCentavos: 8_000 }, { precioCentavos: 20_000 }] });
    expect([await precioDe('Sopa'), await precioDe('Tacos')]).toEqual([9_633, 17_201]);
  });

  it('dice el que entonces tenía un solo precio y ahora se vende por medidas', async () => {
    const { operacionId } = await subir(['Agua', 'Tacos']);
    await guardar('Agua', { medidas: medidas(8_000, 12_000) });
    expect(await deshacer(operacionId)).toMatchObject({
      ok: true,
      datos: { seQuedaron: [{ nombre: 'Agua', porque: 'cambio' }] },
    });
  });

  it('deshacer mientras alguien guarda otro precio: lo espera, y lo deja como quedó', async () => {
    const { operacionId } = await subir(['Tacos', 'Sopa']);
    const { id, version } = await ficha('Tacos');
    const [cambio, deshecho] = await mientrasGuarda(
      (antesDeGuardar) =>
        s.como('Dueña', { antesDeGuardar }).intenta(guardarPlatillo, { id, version, cambio: { precioCentavos: 25_000 } }),
      () => deshacer(operacionId),
    );
    expect(cambio).toMatchObject({ ok: true });
    expect(deshecho).toMatchObject({ ok: true, datos: { seQuedaron: [{ nombre: 'Tacos' }] } });
    expect([await precioDe('Tacos'), await precioDe('Sopa')]).toEqual([25_000, 9_633]);
  });

  it('si ya cambiaron todos, lo dice y no hace nada', async () => {
    const { operacionId } = await subir(['Tacos']);
    await guardar('Tacos', { precioCentavos: 25_000 });
    expect(await deshacer(operacionId)).toMatchObject(invalido);
    expect(await precioDe('Tacos')).toBe(25_000);
  });

  it('si después se cambió el orden de las medidas, el platillo sigue costando lo que la primera', async () => {
    const [chica, grande] = medidas(8_000, 12_000);
    await guardar('Agua', { medidas: [chica, grande] });
    const { operacionId } = await subir(['Agua']);
    const { medidas: subidas } = await ficha('Agua');
    await guardar('Agua', { medidas: [...subidas].reverse() });
    await deshacer(operacionId);
    expect(await ficha('Agua')).toMatchObject({
      precioCentavos: 12_000,
      medidas: [{ nombre: 'Grande', precioCentavos: 12_000 }, { nombre: 'Chica', precioCentavos: 8_000 }],
    });
  });

  it('no lo regresa a un precio que sus opciones dejarían en cero', async () => {
    await guardar('Sopa', { precioCentavos: 5_000 });
    const { operacionId } = await subir(['Sopa', 'Tacos'], { por: { centavos: 5_000 } });
    await gerente().hace(guardarGrupo, {
      id: null,
      version: null,
      nombre: 'Media',
      minimo: 0,
      maximo: null,
      opciones: [{ id: randomUUID(), nombre: 'Media orden', precioCentavos: -5_000, gasta: [] }],
      soloEn: s.platillo('Sopa'),
    });
    expect(await deshacer(operacionId)).toMatchObject({
      ok: true,
      datos: { seQuedaron: [{ id: s.platillo('Sopa'), nombre: 'Sopa', porque: 'sin-precio' }] },
    });
    expect([await precioDe('Sopa'), await precioDe('Tacos')]).toEqual([10_000, 17_201]);
  });

  it('si no regresa ninguno, dice por qué', async () => {
    await guardar('Sopa', { precioCentavos: 5_000 });
    const { operacionId } = await subir(['Sopa'], { por: { centavos: 5_000 } });
    const grupo = { id: null, version: null, nombre: 'Media', minimo: 0, maximo: null, soloEn: s.platillo('Sopa') };
    await gerente().hace(guardarGrupo, {
      ...grupo,
      opciones: [{ id: randomUUID(), nombre: 'Media orden', precioCentavos: -5_000, gasta: [] }],
    });
    const porque = async () => {
      const salio = await deshacer(operacionId);
      return salio.ok ? '' : salio.error.mensaje;
    };
    expect(await porque()).toContain('Sopa se quedaría sin precio');
    await guardar('Sopa', { precioCentavos: 12_000 });
    expect(await porque()).toContain('ya cambiaron después');
    expect(await precioDe('Sopa')).toBe(12_000);
  });

  it('la caja no lo deshace sin el PIN de gerencia', async () => {
    const { operacionId } = await subir(['Tacos']);
    expect(await s.como('Cajero').intenta(deshacerOperacion, { operacionId })).toMatchObject({ ok: false });
    expect(await precioDe('Tacos')).toBe(18_900);
  });
});
