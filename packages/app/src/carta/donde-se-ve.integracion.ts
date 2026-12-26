import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { verAjustesDeCocina } from '../cocina/configurar.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { verCarta } from '../orden/ver-carta.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { crearPlatillo, guardarPlatillo } from './platillos.ts';
import { verCartaParaEditar, verFichaDePlatillo } from './ver.ts';

/** Los tres lugares donde se ve un platillo: Orden, la carta de la mesa y los pedidos para llevar. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const gerente = () => s.como('Gerente');
const ficha = (nombre: string) => gerente().hace(verFichaDePlatillo, { id: s.platillo(nombre) });
const seVe = async (nombre: string, donde: object) =>
  gerente().hace(guardarPlatillo, { id: s.platillo(nombre), version: (await ficha(nombre)).version, cambio: { seVe: donde } } as never);
const enLaCarta = async (como: { readonly donde?: 'orden' | 'llevar' } = {}) =>
  (await s.como('Mesera').hace(verCarta, como)).categorias.flatMap((una) => una.platillos.map((uno) => uno.nombre));
const enMesa = async (numero: number) =>
  (await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(numero), personas: 1 })).cuentaId;
const paraLlevar = async () => (await s.como('Cajero').hace(abrirParaLlevar, {})).id;
const pide = (cuentaId: string, nombre: string) =>
  s.como('Cajero').intenta(guardarRenglones, { cuentaId, agregar: [{ productoId: s.platillo(nombre), cantidad: 1 }] });
const noEsta = { ok: false, error: { datos: { regla: 'PRODUCTO_NO_ENCONTRADO' } } };
const TODOS = ['Sopa', 'Arrachera', 'Tacos', 'Agua', 'Dulces'];
const menos = (nombre: string) => TODOS.filter((uno) => uno !== nombre);

describe('para llevar', () => {
  it('de fábrica, lo mismo que en Orden; y lo sigue mientras nadie diga otra cosa', async () => {
    expect(await enLaCarta()).toEqual(TODOS);
    expect(await enLaCarta({ donde: 'llevar' })).toEqual(TODOS);
    expect(await ficha('Sopa')).toMatchObject({ seVe: { puntoDeVenta: true, portal: true, paraLlevar: true } });
    // Como lo manda quien todavía no conoce el tercer lugar.
    expect(await seVe('Sopa', { puntoDeVenta: false, portal: true })).toMatchObject({
      seVe: { puntoDeVenta: false, portal: true, paraLlevar: false },
    });
    expect(await enLaCarta()).toEqual(menos('Sopa'));
    expect(await enLaCarta({ donde: 'llevar' })).toEqual(menos('Sopa'));
  });

  it('se esconde sólo ahí: en una mesa se pide y en un pedido para llevar no', async () => {
    expect(await seVe('Sopa', { puntoDeVenta: true, portal: true, paraLlevar: false })).toMatchObject({
      seVe: { puntoDeVenta: true, portal: true, paraLlevar: false },
    });
    expect(await enLaCarta()).toEqual(TODOS);
    expect(await enLaCarta({ donde: 'llevar' })).toEqual(menos('Sopa'));
    expect(await pide(await enMesa(1), 'Sopa')).toMatchObject({ ok: true });
    const llevar = await paraLlevar();
    expect(await pide(llevar, 'Sopa')).toMatchObject(noEsta);
    expect(await pide(llevar, 'Tacos')).toMatchObject({ ok: true });
    // Un cambio de otra cosa no lo mueve.
    expect(await seVe('Sopa', { puntoDeVenta: true, portal: false })).toMatchObject({ seVe: { portal: false, paraLlevar: false } });
  });

  it('se ofrece sólo ahí: en un pedido para llevar se pide, se manda y en una mesa no', async () => {
    await seVe('Sopa', { puntoDeVenta: false, portal: true, paraLlevar: true });
    expect(await enLaCarta()).toEqual(menos('Sopa'));
    expect(await enLaCarta({ donde: 'llevar' })).toEqual(TODOS);
    expect(await pide(await enMesa(1), 'Sopa')).toMatchObject(noEsta);
    const cuentaId = await paraLlevar();
    expect(await pide(cuentaId, 'Sopa')).toMatchObject({ ok: true });
    expect(await s.como('Cajero').hace(enviarACocina, { cuentaId })).toMatchObject({ cuenta: { totalCentavos: 9_633 } });
    // Cocina lo sigue contando entre los que prepara.
    const { categorias } = await gerente().hace(verAjustesDeCocina, {});
    expect(categorias.find((una) => una.nombre === 'Entradas')).toMatchObject({ platillos: 1 });
  });

  it('esconderlo no toca lo que ya se pidió', async () => {
    const cuentaId = await paraLlevar();
    await pide(cuentaId, 'Sopa');
    await seVe('Sopa', { puntoDeVenta: true, portal: true, paraLlevar: false });
    expect(await s.como('Cajero').hace(enviarACocina, { cuentaId })).toMatchObject({ cuenta: { totalCentavos: 9_633 } });
  });

  it('uno nuevo toma el lugar que comparten los de su sección', async () => {
    const { secciones } = await gerente().hace(verCartaParaEditar, {});
    const crea = (nombre: string, en: string) =>
      gerente().hace(crearPlatillo, {
        nombre,
        precioCentavos: 5_000,
        seccionId: secciones.find((una) => una.nombre === en)?.id ?? '',
      });
    await seVe('Agua', { puntoDeVenta: true, portal: true, paraLlevar: false });
    expect(await crea('Café', 'Bebidas')).toMatchObject({ seVe: { puntoDeVenta: true, paraLlevar: false } });
    await seVe('Tacos', { puntoDeVenta: true, portal: true, paraLlevar: false });
    expect(await crea('Costilla', 'Fuertes')).toMatchObject({ seVe: { puntoDeVenta: true, paraLlevar: true } });
  });
});
