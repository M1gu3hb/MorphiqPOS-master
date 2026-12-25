import type { MesaDelComensal } from '@morphiqpos/contracts';
import { cerrarDb, conTransaccion, obtenerDb, repoRenglones } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirMesa } from '../mesas/abrir.ts';
import { cambiarDeMesa } from '../mesas/mover.ts';
import { liberarMesa, mesaPorLimpiar } from '../mesas/soltar.ts';
import { separarMesas, unirMesas } from '../mesas/unir.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
});
afterAll(cerrarDb);

const mesera = () => s.como('Mesera');
const abrir = async (mesa: number) =>
  (await mesera().hace(abrirMesa, { mesaId: s.mesa(mesa), personas: 2 })).cuentaId;
const mover = (cuentaId: string, a: number) =>
  mesera().hace(cambiarDeMesa, { cuentaId, mesaId: s.mesa(a) });
const unir = (...mesas: number[]) =>
  mesera().hace(unirMesas, { mesas: mesas.map((numero) => s.mesa(numero)), juntarCuentas: true });
const suma = (platillo: string, mas = {}) => ({
  que: 'sumar',
  platillo: s.platillo(platillo),
  cantidad: 1,
  ...mas,
});
const PEDIR = { que: 'pedir' };
const enLaComanda = async (cuentaId: string) =>
  (
    await conTransaccion((tx) => repoRenglones.leerRenglones(tx, s.negocio.organizacionId, cuentaId))
  ).map(({ nombre, cantidad, nota, enviado }) => [nombre, Number(cantidad), nota, enviado]);
const total = async (cuentaId: string) =>
  (await mesera().hace(verCuenta, { cuentaId })).totalCentavos;
const deLosTelefonos = ({ lineas }: MesaDelComensal) =>
  lineas.reduce((junto, { precio, cantidad }) => junto + precio * cantidad, 0);
const cambiarPrecio = (platillo: string, precio: bigint) =>
  obtenerDb()
    .updateTable('productos')
    .set({ precio_venta_centavos: precio })
    .where('id', '=', s.platillo(platillo))
    .execute();

describe('abrir la mesa', () => {
  it('lo que pidieron antes entra sin mandarse, a su precio de entonces y con su alergia', async () => {
    // Aunque el negocio deje que la mesa confirme sola: a esa mesa nadie la ha visto.
    await s.ajustar({ confirma: 'mesa' });
    const [uno, otro] = [await s.sentado(1), await s.sentado(1)];
    await uno.hace({ que: 'alergia', texto: 'nuez' });
    await uno.hace(suma('Sopa', { cantidad: 2 }));
    await otro.hace(suma('Sopa'));
    const antes = await otro.hace(PEDIR);
    expect(antes).toMatchObject({ mesa: { abierta: false }, rondas: [{ fase: 'enviando' }] });
    expect(antes.lineas.map(({ ronda }) => ronda)).toEqual([antes.rondas[0]?.id, antes.rondas[0]?.id]);
    await uno.hace(suma('Agua'));
    await cambiarPrecio('Sopa', 9900n);

    const cuentaId = await abrir(1);
    expect(await enLaComanda(cuentaId)).toEqual([
      ['Sopa', 2, 'Alergia: nuez.', false],
      ['Sopa', 1, null, false],
    ]);
    expect(await total(cuentaId)).toBe(3 * 9633);
    const despues = await uno.mira();
    expect(despues).toMatchObject({
      mesa: { abierta: true, mesero: 'Mesera' },
      rondas: [{ id: antes.rondas[0]?.id, fase: 'enviando' }],
      dice: null,
      miAlergia: 'nuez',
    });
    expect(despues.lineas.map(({ nombre, ronda }) => [nombre, ronda !== null])).toEqual([
      ['Sopa', true],
      ['Sopa', true],
      ['Agua', false],
    ]);
  });

  it('lo que nadie confirmó en 15 minutos no entra, y la mesa lo sabe', async () => {
    const [seFue, sigue] = [await s.sentado(1), await s.sentado(1)];
    await seFue.hace(suma('Tacos'));
    await sigue.hace(suma('Sopa'));
    await sigue.hace(PEDIR);
    await s.pasan(10);
    await sigue.hace({ que: 'aqui' });
    await s.pasan(6);
    expect(await sigue.mira()).toMatchObject({
      rondas: [],
      lineas: [],
      gente: [{ numero: 2 }],
      dice: { que: 'sin-confirmar' },
    });
    const cuentaId = await abrir(1);
    expect(await enLaComanda(cuentaId)).toEqual([]);
    expect(await sigue.mira()).toMatchObject({ dice: { que: 'sin-confirmar' }, gente: [{ numero: 2 }] });
    expect((await seFue.mira()).parada).toBe('cerrada');
  });

  it('quien no tocó nada desde que otro pidió por todos sigue en la mesa', async () => {
    const [callado, pide] = [await s.sentado(1), await s.sentado(1)];
    await callado.hace(suma('Tacos'));
    await s.pasan(10);
    await pide.hace(PEDIR);
    await s.pasan(10);
    expect((await callado.mira()).rondas).toHaveLength(1);
    expect(await enLaComanda(await abrir(1))).toEqual([['Tacos', 1, null, false]]);
  });

  it('lo que ya no está en la carta se quita, y se dice cuál', async () => {
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    await uno.hace(suma('Agua'));
    await uno.hace(PEDIR);
    await obtenerDb()
      .updateTable('productos')
      .set({ activo: false })
      .where('id', '=', s.platillo('Agua'))
      .execute();
    expect(await enLaComanda(await abrir(1))).toEqual([['Sopa', 1, null, false]]);
    const mesa = await uno.mira();
    expect(mesa.dice).toMatchObject({ que: 'acabo', platillos: [s.platillo('Agua')] });
    expect(mesa.lineas.map(({ nombre }) => nombre)).toEqual(['Sopa']);
  });

  it('pedir y abrir en el mismo instante: el pedido ni se pierde ni se repite', async () => {
    for (const mesa of [1, 2, 3, 4, 5]) {
      const uno = await s.sentado(mesa);
      await uno.hace(suma('Sopa'));
      const [cuentaId] = await Promise.all([abrir(mesa), uno.hace(PEDIR)]);
      expect(await enLaComanda(cuentaId)).toEqual([['Sopa', 1, null, false]]);
      expect((await uno.mira()).rondas).toHaveLength(1);
    }
  });

  it('leer el código y abrir en el mismo instante: queda en la cuenta', async () => {
    for (const mesa of [1, 2, 3, 4, 5]) {
      const uno = s.telefono();
      const [cuentaId] = await Promise.all([abrir(mesa), uno.lee(mesa)]);
      await uno.hace(suma('Sopa'));
      await uno.hace(PEDIR);
      expect(await enLaComanda(cuentaId)).toHaveLength(1);
    }
  });
});

describe('cambiar de mesa', () => {
  it('la gente se va con su cuenta, y quien llegue a la mesa que dejaron no ve nada suyo', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    const { yo } = await uno.hace(suma('Sopa'));
    await uno.hace({ que: 'nombre', nombre: 'Rocío' });
    await mover(cuentaId, 2);
    expect(await uno.mira()).toMatchObject({
      yo,
      mesa: { nombre: 'Mesa 2' },
      gente: [{ nombre: 'Rocío' }],
      lineas: [{ nombre: 'Sopa', ronda: null }],
      dice: { que: 'mudada' },
    });

    // En la mesa nueva leen su código: siguen siendo los mismos.
    expect((await uno.lee(2)).mesa).toMatchObject({ yo, gente: [{ nombre: 'Rocío' }] });
    await mesera().hace(liberarMesa, { mesaId: s.mesa(1) });
    const ajeno = await s.sentado(1);
    expect(await ajeno.mira()).toMatchObject({ mesa: { nombre: 'Mesa 1' }, lineas: [], dice: null });
    expect((await ajeno.mira()).gente).toHaveLength(1);
    await uno.hace(PEDIR);
    expect(await enLaComanda(cuentaId)).toHaveLength(1);
  });

  it('a una mesa donde alguien ya esperaba: quedan juntos, sin repetir número ni silla', async () => {
    const cuentaId = await abrir(1);
    const estaba = await s.sentado(1);
    const esperaba = await s.sentado(2);
    await esperaba.hace(suma('Tacos'));
    await esperaba.hace({ que: 'llamar', si: true });
    await esperaba.hace(PEDIR);
    await mover(cuentaId, 2);
    const mesa = await esperaba.mira();
    expect(mesa.gente.map(({ numero, silla }) => [numero, silla])).toEqual([
      [1, 0],
      [2, 2],
    ]);
    expect(mesa).toMatchObject({ yo: mesa.gente[1]?.id, lineas: [{ nombre: 'Tacos' }] });
    expect(mesa.llama).not.toBeNull();
    expect((await estaba.mira()).gente).toEqual(mesa.gente);
    expect(await enLaComanda(cuentaId)).toEqual([['Tacos', 1, null, false]]);
  });
});

describe('unir y separar', () => {
  it('dos mesas con cuenta: todos ven lo de todos y suma lo mismo que la caja', async () => {
    const [primera, segunda] = [await abrir(1), await abrir(2)];
    const [uno, otro] = [await s.sentado(1), await s.sentado(2)];
    await uno.hace(suma('Sopa'));
    await uno.hace(PEDIR);
    await otro.hace(suma('Tacos', { cantidad: 2 }));
    await otro.hace(PEDIR);
    await otro.hace(suma('Agua'));
    await otro.hace({ que: 'llamar', si: true });
    await mesera().hace(guardarRenglones, {
      cuentaId: segunda,
      agregar: [{ productoId: s.platillo('Dulces'), cantidad: 1 }],
    });

    const { cuentaId } = await unir(1, 2);
    expect(cuentaId).toBe(primera);
    const vistas = [await uno.mira(), await otro.mira()];
    for (const mesa of vistas) {
      expect(mesa.gente.map(({ numero }) => numero)).toEqual([1, 2]);
      expect(mesa).toMatchObject({
        mesa: { nombre: 'Mesa 1', sillas: 8 },
        dice: { que: 'juntas' },
        rondas: [{ fase: 'enviando' }, { fase: 'enviando' }],
        delMesero: [{ nombre: 'Dulces', importe: 1500 }],
      });
      expect(mesa.llama).not.toBeNull();
      const juntando = mesa.lineas.filter(({ ronda }) => ronda === null);
      expect(juntando.map(({ nombre }) => nombre)).toEqual(['Agua']);
      const pedido = { ...mesa, lineas: mesa.lineas.filter(({ ronda }) => ronda !== null) };
      expect(deLosTelefonos(pedido) + 1500).toBe(await total(primera));
    }
    expect(vistas[0]?.yo).not.toBe(vistas[1]?.yo);

    // Ya separadas, la cuenta y su gente se quedan en la principal.
    await mesera().hace(separarMesas, { mesaId: s.mesa(1) });
    expect((await otro.mira()).mesa.nombre).toBe('Mesa 1');
    expect(await (await s.sentado(2)).mira()).toMatchObject({ lineas: [], gente: [{ numero: 1 }] });
  });

  it('dos sin abrir con gente en las dos: primero se abre una, y entra lo de las dos', async () => {
    const [uno, otro] = [await s.sentado(1), await s.sentado(2)];
    await uno.hace(suma('Sopa'));
    await uno.hace(PEDIR);
    await otro.hace(suma('Tacos'));
    expect(await mesera().intenta(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] })).toMatchObject({
      ok: false,
      error: { datos: { regla: 'UNION_DE_MESAS_INVALIDA' } },
    });
    const cuentaId = await abrir(2);
    await unir(1, 2);
    const mesa = await otro.mira();
    expect(mesa).toMatchObject({ mesa: { abierta: true }, dice: { que: 'juntas' } });
    expect(mesa.gente).toHaveLength(2);
    // Los dos códigos llevan a la misma mesa.
    expect((await uno.lee(2)).mesa.yo).toBe((await uno.mira()).yo);
    expect((await otro.lee(1)).mesa.yo).toBe(mesa.yo);
    await otro.hace(PEDIR);
    expect(await enLaComanda(cuentaId)).toEqual([
      ['Sopa', 1, null, false],
      ['Tacos', 1, null, false],
    ]);
  });

  it('una con cuenta y otra donde sólo esperan: lo que esperaba entra', async () => {
    const cuentaId = await abrir(1);
    const esperaba = await s.sentado(2);
    await esperaba.hace(suma('Tacos'));
    await esperaba.hace(PEDIR);
    await unir(1, 2);
    expect(await enLaComanda(cuentaId)).toEqual([['Tacos', 1, null, false]]);
    expect(await esperaba.mira()).toMatchObject({ mesa: { abierta: true }, dice: { que: 'juntas' } });
  });

  it('pedir desde las dos mientras se unen: nada se pierde ni se repite', async () => {
    const [primera] = [await abrir(1), await abrir(2)];
    const telefonos = [await s.sentado(1), await s.sentado(2), await s.sentado(2)];
    await telefonos[0]?.hace(suma('Sopa'));
    await telefonos[1]?.hace(suma('Tacos'));
    await Promise.all([
      unir(1, 2),
      ...telefonos.map((uno) => uno.intenta(PEDIR)),
      telefonos[2]?.intenta(suma('Agua')),
    ]);
    await telefonos[2]?.intenta(PEDIR);
    const enCuenta = (await enLaComanda(primera)).map(([nombre]) => nombre);
    expect(enCuenta.sort()).toEqual(['Agua', 'Sopa', 'Tacos']);
  });

  it('quien no tiene el portal ni se entera: se une igual, sin gente en sus teléfonos', async () => {
    await abrir(1);
    await abrir(2);
    await unir(1, 2);
    const visitas = await obtenerDb()
      .selectFrom('portal_visitas')
      .select('id')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .execute();
    expect(visitas).toEqual([]);
  });
});

describe('soltar una mesa que nadie abrió', () => {
  it.each([liberarMesa, mesaPorLimpiar])('quien esperaba tiene que leer otra vez su código', async (soltar) => {
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    await uno.hace(PEDIR);
    // Un doble toque en una mesa libre no corre a nadie.
    await mesera().hace(liberarMesa, { mesaId: s.mesa(1) });
    expect((await uno.mira()).parada).toBeNull();
    await mesera().hace(mesaPorLimpiar, { mesaId: s.mesa(1) });
    await mesera().hace(soltar, { mesaId: s.mesa(1) });
    expect((await uno.mira()).parada).toBe('cerrada');
    await mesera().hace(liberarMesa, { mesaId: s.mesa(1) });
    expect(await enLaComanda(await abrir(1))).toEqual([]);
  });
});
