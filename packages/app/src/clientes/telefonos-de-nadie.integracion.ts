import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { hacerTarjeta } from '../fidelidad/de-su-ficha.ts';
import { buscarTarjeta } from '../fidelidad/ver.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { encender } from '../pruebas/fidelidad.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { anadirCliente } from './cambiar.ts';
import { ponerCliente, ponerClienteNuevo } from './en-la-cuenta.ts';
import { TELEFONOS_SIN_NADIE } from './telefonos-de-nadie.ts';
import { verClientes } from './ver.ts';

/** Que un teléfono ya sea de un cliente gasta del mismo tope del día que buscarlo. */

afterAll(cerrarDb);

const DE_ROSA = '5527184406';
const YA_ESTA = regla('CLIENTE_YA_ESTA');
const DEMASIADOS = { ok: false, error: { codigo: 'DEMASIADOS_INTENTOS', datos: { esperaSegundos: expect.any(Number) as number } } };
const deNadie = (n: number) => `55${String(10_000_000 + n)}`;

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
  await encender(s);
  await s.como('Gerente').hace(anadirCliente, { nombre: 'Rosa', telefono: DE_ROSA });
});

const hace = (telefono: string, quien: Quien = 'Mesera') => s.como(quien).intenta(hacerTarjeta, { nombre: 'Quien sea', telefono });
const busca = (texto: string, quien: Quien = 'Mesera') => s.como(quien).intenta(verClientes, { busca: texto });
const gasta = async (cuantos: number) => {
  for (let n = 0; n < cuantos; n += 1) expect(await busca(deNadie(n))).toMatchObject({ ok: true });
};

describe('hacer una tarjeta con un teléfono que ya es de alguien', () => {
  it('cuenta igual que buscar uno de nadie, y al llegar al tope contesta lo mismo de todos', async () => {
    const VECES = 3;
    await gasta(TELEFONOS_SIN_NADIE.intentos - VECES);
    for (let n = 0; n < VECES; n += 1) expect(await hace(DE_ROSA)).toMatchObject(YA_ESTA);
    for (const telefono of [DE_ROSA, deNadie(500)]) expect(await hace(telefono)).toMatchObject(DEMASIADOS);
    // Es el mismo tope de las dos búsquedas.
    expect(await busca(DE_ROSA)).toMatchObject(DEMASIADOS);
    expect(await s.como('Mesera').intenta(buscarTarjeta, { texto: DE_ROSA })).toMatchObject(DEMASIADOS);
    // Es de cada quien, y a gerencia no se le cuenta.
    expect(await hace(DE_ROSA, 'Cajero')).toMatchObject(YA_ESTA);
    expect(await hace(deNadie(501), 'Gerente')).toMatchObject({ ok: true });
  });

  it('la que sí se hizo no gasta, ni la que no se pudo por otra cosa', async () => {
    await gasta(TELEFONOS_SIN_NADIE.intentos - 1);
    for (let n = 0; n < 4; n += 1) expect(await hace(deNadie(600 + n))).toMatchObject({ ok: true });
    await encender(s, { encendido: false });
    for (let n = 0; n < 2; n += 1) expect(await hace(DE_ROSA)).toMatchObject({ ok: false, error: { datos: { porque: 'apagado' } } });
    await encender(s);
    expect(await hace(DE_ROSA)).toMatchObject(YA_ESTA);
    expect(await hace(DE_ROSA)).toMatchObject(DEMASIADOS);
  });

  it('a gerencia nunca se le cuenta', async () => {
    for (let n = 0; n <= TELEFONOS_SIN_NADIE.intentos; n += 1) expect(await hace(DE_ROSA, 'Gerente')).toMatchObject(YA_ESTA);
  });
});

describe('dar de alta al cliente desde su cuenta', () => {
  it('cuenta en el mismo tope; sin teléfono, o sabiendo que ya está, no', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const nuevo = (telefono: string | null, mas: { aunqueYaEste?: true } = {}) =>
      s.como('Mesera').intenta(ponerClienteNuevo, { cuentaId, nombre: 'Quien sea', telefono, ...mas });
    await gasta(TELEFONOS_SIN_NADIE.intentos - 1);
    expect(await nuevo(DE_ROSA)).toMatchObject(YA_ESTA);
    for (const telefono of [DE_ROSA, deNadie(700)]) expect(await nuevo(telefono)).toMatchObject(DEMASIADOS);
    expect(await nuevo(null)).toMatchObject({ ok: true });
    expect(await nuevo(DE_ROSA, { aunqueYaEste: true })).toMatchObject({ ok: true });
    // Ponerle uno de la lista tampoco.
    const { clientes } = await s.como('Mesera').hace(verClientes, { busca: 'rosa' });
    expect(await s.como('Mesera').intenta(ponerCliente, { cuentaId, clienteId: clientes[0]?.id ?? null })).toMatchObject({ ok: true });
  });
});
