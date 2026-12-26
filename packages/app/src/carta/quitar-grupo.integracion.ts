import { randomUUID } from 'node:crypto';

import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { archivarInsumo } from '../inventario/insumos.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { verCarta } from '../orden/ver-carta.ts';
import { insumo } from '../pruebas/almacen.ts';
import { laCocina, regla } from '../pruebas/atender.ts';
import { mientrasGuarda } from '../pruebas/cruce.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { guardarGrupo } from './grupos.ts';
import { guardarPlatillo } from './platillos.ts';
import { quitarGrupo, volverGrupo } from './quitar-grupo.ts';
import { verCartaParaEditar, verFichaDePlatillo } from './ver.ts';

/** Quitar un grupo de la biblioteca de opciones: se dice quién lo usa, lo ya pedido no cambia, y se puede regresar. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const gerente = () => s.como('Gerente');
const invalido = regla('CATALOGO_INVALIDO');
const verla = () => gerente().hace(verCartaParaEditar, {});
const grupo = async (nombre: string) => {
  const suyo = (await verla()).grupos.find((uno) => uno.nombre === nombre);
  if (suyo === undefined) throw new Error(`No hay grupo ${nombre}.`);
  return suyo;
};
const ficha = (nombre: string) => gerente().hace(verFichaDePlatillo, { id: s.platillo(nombre) });
const cambia = async (nombre: string, cambio: object) =>
  gerente().hace(guardarPlatillo, { id: s.platillo(nombre), version: (await ficha(nombre)).version, cambio });
/** Como lo ve quien lo va a quitar. */
const visto = async (nombre: string) => {
  const { id, version, loUsan } = await grupo(nombre);
  return { id, version, loUsan: loUsan.map((uno) => uno.id) };
};
const quita = async (nombre: string) => gerente().intenta(quitarGrupo, await visto(nombre));
const opcion = (nombre: string, precioCentavos: number, gasta: object[] = []) => ({ id: randomUUID(), nombre, precioCentavos, gasta });
const crea = (nombre: string, demas: object) =>
  gerente().hace(guardarGrupo, { id: null, version: null, nombre, minimo: 0, maximo: null, soloEn: null, ...demas } as never);
const sePregunta = async (nombre: string) =>
  (await s.como('Mesera').hace(verCarta, {})).categorias
    .flatMap((una) => una.platillos)
    .find((uno) => uno.nombre === nombre)
    ?.grupos.map((uno) => uno.nombre);

describe('quitarlo de la biblioteca', () => {
  it('contesta qué platillos lo usaban; ellos ya no lo preguntan y conservan los demás', async () => {
    const loUsan = [{ id: s.platillo('Arrachera'), nombre: 'Arrachera' }, { id: s.platillo('Tacos'), nombre: 'Tacos' }];
    const { id } = await grupo('Extras');
    expect(await quita('Extras')).toMatchObject({ ok: true, datos: { id, nombre: 'Extras', loUsaban: loUsan } });
    const { grupos, gruposQuitados } = await verla();
    expect(grupos.map((uno) => uno.nombre)).toEqual(['Término']);
    expect(gruposQuitados).toEqual([{ id, nombre: 'Extras' }]);
    expect(await sePregunta('Arrachera')).toEqual(['Término']);
    expect(await sePregunta('Tacos')).toEqual([]);
    expect(await ficha('Tacos')).toMatchObject({ grupoIds: [] });
    expect(await gerente().intenta(quitarGrupo, { id, version: 2, loUsan: [] })).toMatchObject(invalido);
  });

  it('si ahora lo usan otros, primero se dicen; y si alguien lo cambió, tampoco', async () => {
    const antes = await visto('Extras');
    await cambia('Sopa', { grupoIds: [antes.id] });
    expect(await gerente().intenta(quitarGrupo, antes)).toMatchObject({
      error: {
        codigo: 'CONFLICTO_ESTADO',
        mensaje: 'Extras: ahora lo usan Arrachera, Sopa y Tacos. Revisa y vuelve a quitarlo.',
      },
    });
    for (const nombre of ['Arrachera', 'Sopa', 'Tacos']) await cambia(nombre, { grupoIds: [] });
    expect(await gerente().intenta(quitarGrupo, antes)).toMatchObject({
      error: { mensaje: 'Extras: ya no lo usa ningún platillo. Revisa y vuelve a quitarlo.' },
    });
    const { loUsan: _, opciones, ...suyo } = await grupo('Extras');
    await gerente().hace(guardarGrupo, {
      ...suyo,
      opciones: opciones.map(({ agotada: __, ...una }) => ({ ...una, gasta: [] })),
      nombre: 'Agregados',
      soloEn: null,
    });
    expect(await gerente().intenta(quitarGrupo, { ...antes, loUsan: [] })).toMatchObject({ error: { codigo: 'CONFLICTO_ESTADO' } });
    expect(await grupo('Agregados')).toMatchObject({ loUsan: [] });
  });

  it('uno que se lo pone a un platillo mientras se quita: o se avisa, o ya no existe', async () => {
    const cual = await visto('Término');
    const { version } = await ficha('Sopa');
    const [quitado, puesto] = await mientrasGuarda(
      (antesDeGuardar) => s.como('Gerente', { antesDeGuardar }).intenta(quitarGrupo, cual),
      () => gerente().intenta(guardarPlatillo, { id: s.platillo('Sopa'), version, cambio: { grupoIds: [cual.id] } }),
    );
    expect(quitado).toMatchObject({ ok: true });
    expect(puesto).toMatchObject(invalido);
  });

  it('lo ya pedido conserva sus opciones y su precio, mandado o sin mandar', async () => {
    const mesera = s.como('Mesera');
    const { cuentaId } = await mesera.hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    const pide = { productoId: s.platillo('Tacos'), cantidad: 1, opciones: [s.opcion('Extras · Queso')] };
    await mesera.hace(guardarRenglones, { cuentaId, agregar: [pide] });
    await mesera.hace(enviarACocina, { cuentaId });
    const { cuenta: antes } = await mesera.hace(guardarRenglones, { cuentaId, agregar: [pide] });
    const comanda = async () => (await laCocina(s.como('Cocinero'))).comandas.flatMap((una) => una.platillos);
    const enCocina = await comanda();
    expect(antes.totalCentavos).toBe(2 * (17_201 + 3_550));

    await quita('Extras');
    expect(await mesera.hace(verCuenta, { cuentaId })).toMatchObject({ renglones: antes.renglones, totalCentavos: antes.totalCentavos });
    expect(await comanda()).toEqual(enCocina);
    const { cuenta: mandada } = await mesera.hace(enviarACocina, { cuentaId });
    expect(mandada.totalCentavos).toBe(antes.totalCentavos);
    expect(mandada.renglones.map((uno) => uno.opciones)).toEqual(antes.renglones.map((uno) => uno.opciones));
    // Lo nuevo ya no lo lleva.
    expect(await mesera.intenta(guardarRenglones, { cuentaId, agregar: [pide] })).toMatchObject({ ok: false });
  });

  it('no se quita si era lo que le ponía precio a un platillo', async () => {
    const { id: tamano } = await crea('Tamaño', { minimo: 1, maximo: 1, opciones: [opcion('Media', 500), opcion('Entera', 900)] });
    const { id: sin } = await crea('Sin', { opciones: [opcion('Sin tortilla', -300)] });
    await cambia('Sopa', { precioCentavos: 200, grupoIds: [tamano, sin] });
    expect(await quita('Tamaño')).toMatchObject({
      error: { mensaje: 'Con sus opciones, Sopa se puede quedar sin precio.' },
    });
    expect(await ficha('Sopa')).toMatchObject({ grupoIds: [tamano, sin] });
    expect(await quita('Sin')).toMatchObject({ ok: true });
  });
});

describe('regresarlo', () => {
  it('vuelve igual, a su lugar en cada platillo', async () => {
    const [antes, arrachera] = [await grupo('Término'), (await ficha('Arrachera')).grupoIds];
    await quita('Término');
    expect((await ficha('Arrachera')).grupoIds).toHaveLength(1);
    expect(await gerente().hace(volverGrupo, { id: antes.id })).toEqual({ ...antes, version: antes.version + 2 });
    expect((await ficha('Arrachera')).grupoIds).toEqual(arrachera);
    expect((await verla()).gruposQuitados).toEqual([]);
    expect(await gerente().intenta(volverGrupo, { id: antes.id })).toMatchObject(invalido);
  });

  it('al platillo que mientras tanto se le escogieron otras opciones no se le vuelve a poner', async () => {
    const { id } = await grupo('Extras');
    await quita('Extras');
    await cambia('Tacos', { grupoIds: [(await grupo('Término')).id] });
    expect(await gerente().hace(volverGrupo, { id })).toMatchObject({ loUsan: [{ nombre: 'Arrachera' }] });
  });

  it('no vuelve si dejaría a un platillo sin precio, ni si gasta un insumo que ya no está', async () => {
    const { id: sin } = await crea('Sin', { opciones: [opcion('Sin caldo', -5_000)] });
    await cambia('Sopa', { grupoIds: [sin] });
    await quita('Sin');
    await cambia('Sopa', { precioCentavos: 4_000 });
    expect(await gerente().intenta(volverGrupo, { id: sin })).toMatchObject(invalido);
    await cambia('Sopa', { precioCentavos: 5_001 });
    expect(await gerente().intenta(volverGrupo, { id: sin })).toMatchObject({ ok: true });

    const crema = await insumo(s, 'Crema');
    const { id: con } = await crea('Con', { opciones: [opcion('Con crema', 500, [{ insumoId: crema, cantidad: '20' }])] });
    await quita('Con');
    await gerente().hace(archivarInsumo, { id: crema });
    expect(await gerente().intenta(volverGrupo, { id: con })).toMatchObject(invalido);
  });

  it('sólo gerencia, y sólo lo de su negocio', async () => {
    const cual = await visto('Término');
    for (const quien of ['Cajero', 'Mesera', 'Cocinero', 'Almacenista'] as const) {
      const sinPermiso = { ok: false, error: { codigo: 'SIN_PERMISO' } };
      expect(await s.como(quien).intenta(quitarGrupo, cual)).toMatchObject(sinPermiso);
      expect(await s.como(quien).intenta(volverGrupo, { id: cual.id })).toMatchObject(sinPermiso);
    }
    const otro = (await servicioDePrueba()).como('Gerente');
    expect(await otro.intenta(quitarGrupo, cual)).toMatchObject(invalido);
    await quita('Término');
    expect(await otro.intenta(volverGrupo, { id: cual.id })).toMatchObject(invalido);
  });
});
