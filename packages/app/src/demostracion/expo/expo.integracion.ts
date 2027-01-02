import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { cerrarDb, conTransaccion, repoExpo, type Transaccion } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ZodType } from 'zod';

import { agotar } from '../../carta/agotar.ts';
import { archivarPlatillo, crearPlatillo, guardarPlatillo } from '../../carta/platillos.ts';
import { verFichaDePlatillo } from '../../carta/ver.ts';
import { borrarCliente, unirClientes } from '../../clientes/cambiar.ts';
import type { DefinicionComando } from '../../definicion.ts';
import type { Entorno } from '../../entorno.ts';
import { guardarInsumo } from '../../inventario/insumos.ts';
import { unirInsumos } from '../../inventario/unir.ts';
import { ponerNombre } from '../../personas/cambiar.ts';
import { bajaDePersona } from '../../personas/irse.ts';
import { comoDueno } from '../../pruebas/dueno.ts';
import { crearNegocio } from '../negocio.ts';
import { RESTAURANTE_DE_DEMOSTRACION } from '../restaurante.ts';
import { masTarde } from './calendario.ts';
import { darUnaVuelta, llenar, type PorLlenar } from './expo.ts';
import { suPlan } from './plan-guardado.ts';
import { abrirNegocio, abrirTaller, aparatosDe, NEGOCIO_DE_PRUEBA, type Taller } from './taller.ts';
import type { CuentaServida } from './ventas.ts';

/** El guion que llena el negocio de prueba, de punta a punta. Con pocos días de ventas, para que no tarde. */

const AHORA = new Date('2026-12-17T23:30:00-06:00');
/** La víspera es el último día que se llena: así también se prueban los dos días que van juntos. */
const PARA = '2026-12-18';
const EN_LA_EXPO = new Date('2026-12-18T15:00:00-06:00');
/** Vive días enteros: con la computadora ocupada, tarda. */
const UN_RATO_MS = 240_000;
const entorno: Entorno = {
  secretoSesion: randomBytes(32).toString('hex'),
  pimienta: randomBytes(32).toString('hex'),
  clavePines: null,
  organizacion: NEGOCIO_DE_PRUEBA,
  origenes: [],
  cookiesSeguras: true,
  secretoDeClientes: null,
  origenDeClientes: null,
  reservasAbiertas: false,
  almacenDeImagenes: null,
};
const correr = (cambios: Partial<PorLlenar> = {}) =>
  llenar({ entorno, ahora: AHORA, para: PARA, ensayo: false, dias: 4, avisa: () => undefined, ...cambios });

async function vaciar(): Promise<void> {
  const guion = await readFile(new URL('../../../../../scripts/expo-vaciar.sql', import.meta.url), 'utf8');
  await comoDueno((tx) => sql.raw(guion).execute(tx));
}

let negocioId: string;
/** Lo que Registros señala ese día: lo que autorizó gerencia en una cuenta, y lo que se canceló ya hecho. */
async function paraMirar(dia: string): Promise<unknown> {
  return conTransaccion(async (tx) => {
    const { rows } = await sql`
      select count(*) filter (where accion = 'cuenta.descontar' and payload ? 'autoriza')::int as descuentos,
             count(*) filter (where payload -> 'cancelado' ->> 'estaba' = 'listo')::int as hechos
        from auditoria
       where organizacion_id = ${negocioId} and (created_at at time zone 'America/Mexico_City')::date = ${dia}::date
    `.execute(tx);
    return rows[0];
  });
}
async function nombres(): Promise<readonly string[]> {
  return conTransaccion(async (tx) => {
    const { rows } = await sql<{ nombre: string }>`
      select p.nombre from empleos e join personas p on p.id = e.persona_id where e.organizacion_id = ${negocioId}
    `.execute(tx);
    return rows.map(({ nombre }) => nombre);
  });
}
/** Todo lo que cuenta algo: si algo se repitiera o faltara, cambiaría. */
async function retrato(): Promise<Readonly<Record<string, unknown>>> {
  return conTransaccion(async (tx) => {
    const { rows } = await sql<Record<string, unknown>>`
      select (select count(*)::int from ordenes where organizacion_id = ${negocioId}) as cuentas,
             (select sum(total_centavos)::text from ordenes where organizacion_id = ${negocioId}) as vendido,
             (select sum(monto_centavos)::text from pagos where organizacion_id = ${negocioId}) as pagado,
             (select count(*)::int from sesiones_caja where organizacion_id = ${negocioId} and estado <> 'abierta') as cortes,
             (select count(*)::int from sesiones_caja where organizacion_id = ${negocioId} and estado = 'abierta') as abiertas,
             (select count(*)::int from mesas where organizacion_id = ${negocioId} and estado <> 'libre') as ocupadas,
             (select sum(round(cantidad, 3))::text from existencias where organizacion_id = ${negocioId}) as almacen,
             (select count(*)::int from existencias where organizacion_id = ${negocioId} and cantidad < 0) as en_negativo,
             (select count(*)::int from auditoria where organizacion_id = ${negocioId}) as registros
    `.execute(tx);
    return { ...rows[0], ...(await repoExpo.loQueHay(tx, negocioId)) };
  });
}


/** Arriba de ayer, y sin dispararse: cuánto, a cada segundo, lo cuida `los-dos-dias.test.ts`. */
const seVeBien = (va: number) => va >= 5 && va <= 50;
/** Lo que corre el guion dice cuánto va arriba de ayer. */
async function cuantoVa(ahora: Date): Promise<number> {
  const dicho: string[] = [];
  await correr({ ahora, para: null, avisa: (texto) => dicho.push(texto) });
  return Number(/Hoy va ([\d.]+) % arriba de ayer/.exec(dicho.join('\n'))?.[1]);
}
/** El mismo taller del guion, para hacer a mano lo que se haría enfrente del prospecto. */
async function conTaller<T>(ahora: Date, hacer: (taller: Taller) => Promise<T>): Promise<T> {
  const negocio = await abrirNegocio(NEGOCIO_DE_PRUEBA, ahora);
  return hacer(await abrirTaller({ ...negocio, aparatos: await aparatosDe(negocio) }, entorno.pimienta));
}
const aMano = <E extends ZodType, S>(ahora: Date, accion: DefinicionComando<Transaccion, E, S>, entrada: E['_input']): Promise<S> =>
  conTaller(ahora, (taller) => taller.ve(accion, entrada, { quien: taller.negocio.equipo.duena, autoriza: taller.negocio.equipo.duena, en: ahora }));

interface Escrita {
  readonly id: string;
  readonly total: number;
  readonly renglones: readonly { readonly que: string; readonly cuantos: number; readonly precio: number }[];
}
/** Las cuentas de la expo que ya están escritas, con lo que lleva cada una. */
async function escritas(): Promise<readonly Escrita[]> {
  return conTransaccion(async (tx) => {
    const { rows } = await sql<Escrita>`
      select o.id, o.total_centavos::float8 as total,
             (select jsonb_agg(jsonb_build_object('que', l.producto_nombre, 'cuantos', l.cantidad::float8, 'precio', l.precio_unitario_centavos) order by l.orden_visual)
                from orden_lineas l where l.orden_id = o.id) as renglones
        from ordenes o
       where o.organizacion_id = ${negocioId} and (o.created_at at time zone 'America/Mexico_City')::date = ${PARA}::date
       order by o.id
    `.execute(tx);
    return rows;
  });
}
const comoEscrita = ({ id, renglones, descuento }: CuentaServida): Escrita => ({
  id,
  total: renglones.reduce((suma, { vale, cantidad }) => suma + Number(vale.precioCentavos) * cantidad, 0) - Number(descuento?.centavos ?? 0n),
  renglones: renglones.map(({ nombre, cantidad, vale }) => ({ que: nombre, cuantos: cantidad, precio: Number(vale.precioCentavos) })),
});
/** Quién pidió el descuento grande. */
async function quienDescuenta(): Promise<readonly string[]> {
  return conTransaccion(async (tx) => {
    const { rows } = await sql<{ nombre: string }>`
      select p.nombre from ordenes o join empleos e on e.id = o.descuento_pide_id join personas p on p.id = e.persona_id
       where o.organizacion_id = ${negocioId} and o.descuento_valor = 1500 and o.descuento_autoriza_id <> o.descuento_pide_id
         and (o.created_at at time zone 'America/Mexico_City')::date = ${PARA}::date
    `.execute(tx);
    return rows.map(({ nombre }) => nombre);
  });
}

beforeAll(async () => {
  const esta = await conTransaccion((tx) => repoExpo.leerPorSlug(tx, NEGOCIO_DE_PRUEBA));
  if (esta === null) await conTransaccion((tx) => crearNegocio(tx, { ...RESTAURANTE_DE_DEMOSTRACION, slug: NEGOCIO_DE_PRUEBA }));
  else await vaciar();
  negocioId = (esta ?? (await conTransaccion((tx) => repoExpo.leerPorSlug(tx, NEGOCIO_DE_PRUEBA))))?.id ?? '';
});
afterAll(cerrarDb);

describe('llenar el negocio de prueba', () => {
  let lleno: Awaited<ReturnType<typeof retrato>>;

  it('se niega con cualquier otro negocio, y al ensayar no escribe nada', async () => {
    const otro = `otro-${randomBytes(4).toString('hex')}`;
    await conTransaccion((tx) => crearNegocio(tx, { ...RESTAURANTE_DE_DEMOSTRACION, slug: otro }));
    await expect(correr({ entorno: { ...entorno, organizacion: otro } })).rejects.toThrow();
    const antes = await retrato();
    await correr({ ensayo: true });
    expect(await retrato()).toEqual(antes);
  });

  it('deja ventas cuadradas, cajas cortadas, mesas libres y el almacén sin negativos', async () => {
    await correr();
    lleno = await retrato();
    expect(lleno).toMatchObject({ abiertas: 0, ocupadas: 0, en_negativo: 0 });
    expect(Number(lleno['cuentas'])).toBeGreaterThan(40);
    expect(lleno['pagado']).toBe(lleno['vendido']);
  }, UN_RATO_MS);

  it('correrlo otra vez no repite nada, y con otra fecha se niega', async () => {
    await correr({ para: null });
    expect(await retrato()).toEqual(lleno);
    await expect(correr({ para: '2027-01-05' })).rejects.toThrow('hay que vaciarlo');
  });

  it('vaciado y cortado a la mitad, al seguir queda igual que de corrido', async () => {
    await vaciar();
    expect(Object.values(await conTransaccion((tx) => repoExpo.loQueHay(tx, negocioId))).every((cuantos) => cuantos === 0)).toBe(true);
    const seCorta = (texto: string) => {
      if (texto.includes('2026-12-15')) throw new Error('Se fue la luz.');
    };
    await expect(correr({ avisa: seCorta })).rejects.toThrow('Se fue la luz.');
    await correr();
    // La segunda caja y la dirección de su página se quedaron: ésas no se vuelven a poner, ni a registrar.
    expect({ ...(await retrato()), registros: lleno['registros'] }).toEqual(lleno);
  }, UN_RATO_MS);

  it('el día de la expo va arriba de ayer, con una sola cosa que mirar y el equipo con su nombre', async () => {
    const dicho: string[] = [];
    await correr({ ahora: EN_LA_EXPO, para: null, avisa: (texto) => dicho.push(texto) });
    const [, va] = /Hoy va ([\d.]+) % arriba de ayer/.exec(dicho.join('\n')) ?? [];
    expect([va, seVeBien(Number(va))]).toEqual([va, true]);
    expect(await paraMirar(PARA)).toEqual({ descuentos: 1, hechos: 0 });
    expect(await paraMirar('2026-12-17')).toEqual({ descuentos: 0, hechos: 1 });
    expect((await nombres()).filter((nombre) => /prueba|^Meser/.test(nombre))).toEqual([]);
    expect(await nombres()).toContain('Ofelia Cantoral');
    expect(await quienDescuenta()).toEqual(['Ximena Tovar']);
  }, UN_RATO_MS);

  it('todo el día, cada vuelta pone lo que ya terminó y no repite nada; a las 22:40 ya no toca, y otro día se niega', async () => {
    const vuelta = (ahora: Date) => darUnaVuelta({ entorno, ahora, para: null, avisa: () => undefined });
    const antes = await retrato();
    const quedo = await vuelta(EN_LA_EXPO);
    expect(quedo).toMatchObject({ falta: [] });
    expect(seVeBien(quedo?.va ?? NaN)).toBe(true);
    expect(await retrato()).toEqual(antes);
    expect(await vuelta(new Date(`${PARA}T22:40:00-06:00`))).toBeNull();
    await expect(vuelta(AHORA)).rejects.toThrow('es para el día de la expo');
    expect(await retrato()).toEqual(antes);
  }, UN_RATO_MS);

  it('si durante la visita cambian precios, carta, nombres y mesas, las demás corridas siguen el plan de la primera', async () => {
    const primeras = await escritas();
    const plan = await conTaller(EN_LA_EXPO, async (taller) => suPlan(taller, PARA));
    const platillos = [...new Set(plan.filter(({ dia }) => dia.terminaEn > EN_LA_EXPO).flatMap(({ renglones }) => renglones.map(({ productoId }) => productoId)))];
    const [sube = '', seAcaba = '', sale = ''] = platillos;
    const { version, precioCentavos, seccionId } = await aMano(EN_LA_EXPO, verFichaDePlatillo, { id: sube });
    await aMano(EN_LA_EXPO, guardarPlatillo, { id: sube, version, cambio: { precioCentavos: precioCentavos + 1_400 } });
    await aMano(EN_LA_EXPO, agotar, { tipo: 'platillo', id: seAcaba, agotado: true });
    await aMano(EN_LA_EXPO, archivarPlatillo, { id: sale });
    await aMano(EN_LA_EXPO, crearPlatillo, { nombre: 'Aguachile de la visita', precioCentavos: 21_000, seccionId });
    const deQuien = await conTransaccion((tx) => sql<{ id: string }>`select e.id from empleos e join personas p on p.id = e.persona_id where e.organizacion_id = ${negocioId} and p.nombre = 'Ximena Tovar'`.execute(tx));
    await aMano(EN_LA_EXPO, ponerNombre, { persona: deQuien.rows[0]?.id ?? '', nombre: 'Abril Zamudio' });
    await conTransaccion((tx) =>
      sql`insert into mesas (organizacion_id, sucursal_id, zona_id, numero, capacidad, orden)
          select organizacion_id, sucursal_id, zona_id, 97, 6, 97 from mesas where organizacion_id = ${negocioId} and zona_id is not null limit 1`.execute(tx),
    );

    const mal: unknown[] = [];
    for (const minutos of [5, 10, 30, 120, 300, 510]) {
      const ahora = masTarde(EN_LA_EXPO, minutos);
      const va = await cuantoVa(ahora);
      if (!seVeBien(va)) mal.push({ minutos, va });
      const tocan = plan.filter(({ dia }) => dia.terminaEn <= ahora);
      const ya = await escritas();
      expect(ya).toEqual(tocan.map(comoEscrita).toSorted((a, b) => (a.id < b.id ? -1 : 1)));
      expect(ya.filter(({ id }) => primeras.some((una) => una.id === id))).toEqual(primeras);
      expect(await paraMirar(PARA)).toEqual({ descuentos: 1, hechos: 0 });
    }
    expect(mal).toEqual([]);
    expect(await escritas()).toHaveLength(plan.length);
    expect(await quienDescuenta()).toEqual(['Abril Zamudio']);
    expect(await retrato()).toMatchObject({ en_negativo: 0, abiertas: 0 });
  }, UN_RATO_MS);

  it('vaciado, se vuelve a planear con la carta de ahora', async () => {
    await vaciar();
    const [suyo] = await conTransaccion((tx) => repoExpo.loQueSeVende(tx, negocioId));
    const { id = '', nombre = '' } = suyo ?? {};
    const { version } = await aMano(EN_LA_EXPO, verFichaDePlatillo, { id });
    await aMano(EN_LA_EXPO, guardarPlatillo, { id, version, cambio: { precioCentavos: 12_300 } });
    expect(await cuantoVa(EN_LA_EXPO)).toBeGreaterThanOrEqual(5);
    const plan = await conTaller(EN_LA_EXPO, async (taller) => suPlan(taller, PARA));
    const suyos = plan.flatMap(({ renglones }) => renglones.filter((uno) => uno.nombre === nombre).map(({ vale }) => Number(vale.precioCentavos)));
    expect(Math.min(...suyos)).toBeGreaterThanOrEqual(12_300);
    expect(new Set((await escritas()).map(({ id: una }) => una)).size).toBe(plan.filter(({ dia }) => dia.terminaEn <= EN_LA_EXPO).length);
  }, UN_RATO_MS);

  it('lo que ya no alcanza se salta entero y no aparece después, y nada queda en negativo', async () => {
    const despues = masTarde(EN_LA_EXPO, 90);
    const plan = await conTaller(EN_LA_EXPO, async (taller) => suPlan(taller, PARA));
    const tocan = plan.filter(({ dia }) => dia.terminaEn > EN_LA_EXPO && dia.terminaEn <= despues);
    const insumoId = tocan[0]?.renglones.find(({ gasta }) => gasta.length > 0)?.gasta[0]?.insumoId ?? '';
    const poner = (cantidad: number) => conTransaccion((tx) => sql`update existencias set cantidad = ${cantidad} where insumo_id = ${insumoId}`.execute(tx));
    await poner(0);
    await cuantoVa(despues);
    const ya = new Set((await escritas()).map(({ id }) => id));
    for (const { id, renglones } of tocan) expect([id, ya.has(id)]).toEqual([id, !renglones.some(({ gasta }) => gasta.some((uno) => uno.insumoId === insumoId))]);
    expect(ya.has(tocan[0]?.id ?? '')).toBe(false);
    await poner(1_000_000);
    await cuantoVa(masTarde(despues, 5));
    expect((await escritas()).some(({ id }) => id === tocan[0]?.id)).toBe(false);
    expect(await retrato()).toMatchObject({ en_negativo: 0 });
  }, UN_RATO_MS);

  it('sembrado antes de que se guardara el plan, sigue sin tronar ni repetir', async () => {
    const antes = await escritas();
    await comoDueno((tx) => sql`delete from comandos_ejecutados where organizacion_id = ${negocioId} and (idempotency_key like 'expo:plan:%' or idempotency_key like 'expo:compras:%')`.execute(tx));
    const [suyo] = await conTransaccion((tx) => repoExpo.loQueSeVende(tx, negocioId));
    const { version } = await aMano(EN_LA_EXPO, verFichaDePlatillo, { id: suyo?.id ?? '' });
    await aMano(EN_LA_EXPO, guardarPlatillo, { id: suyo?.id ?? '', version, cambio: { precioCentavos: 15_700 } });
    await correr({ ahora: masTarde(EN_LA_EXPO, 240), para: null });
    await correr({ ahora: masTarde(EN_LA_EXPO, 510), para: null });
    const ya = await escritas();
    expect(ya.length).toBeGreaterThan(antes.length);
    expect(ya.filter(({ id }) => antes.some((una) => una.id === id))).toEqual(antes);
    expect(await retrato()).toMatchObject({ en_negativo: 0, abiertas: 0 });
  }, UN_RATO_MS);

  it('si la carta cambia la noche antes, sólo se planea lo que alcanza: no se salta ninguna y sigue arriba', async () => {
    await vaciar();
    await correr();
    const vendidos = await conTransaccion((tx) =>
      sql<{ id: string }>`
        select p.id from orden_lineas l join productos p on p.id = l.producto_id and p.activo and p.destino = 'venta'
         where p.organizacion_id = ${negocioId} group by p.id order by count(*) desc, p.nombre limit 7`.execute(tx),
    );
    const [sale, ...suben] = vendidos.rows.map(({ id }) => id).toReversed();
    for (const id of suben) {
      const { version, precioCentavos } = await aMano(AHORA, verFichaDePlatillo, { id });
      await aMano(AHORA, guardarPlatillo, { id, version, cambio: { precioCentavos: precioCentavos + 1_400 } });
    }
    await aMano(AHORA, archivarPlatillo, { id: sale ?? '' });
    const mal: unknown[] = [];
    for (const hora of ['09:00', '11:00', '13:00', '15:00', '18:00', '21:00', '23:30']) {
      const va = await cuantoVa(new Date(`${PARA}T${hora}:00-06:00`));
      if (!seVeBien(va)) mal.push({ hora, va });
    }
    expect(mal).toEqual([]);
    const plan = await conTaller(EN_LA_EXPO, async (taller) => suPlan(taller, PARA));
    expect((await escritas()).map(({ id }) => id)).toEqual(plan.map(({ id }) => id).toSorted());
    expect(await retrato()).toMatchObject({ en_negativo: 0, abiertas: 0 });
  }, UN_RATO_MS);

  it('si días antes alguien borra o une a un cliente y quita una categoría de gastos, las demás corridas siguen', async () => {
    await vaciar();
    const antes = new Date('2026-12-16T09:30:00-06:00');
    await correr({ ahora: antes });
    const plan = await conTaller(antes, async (taller) => suPlan(taller, '2026-12-16'));
    const suya = (nombre: string) => plan.find(({ cliente }) => cliente === nombre);
    const [borrado, unido] = [suya('Mariana Solís'), suya('Tomás Iriarte')];
    expect(borrado?.dia.terminaEn.getTime()).toBeGreaterThan(antes.getTime());
    const queda = await conTransaccion((tx) => sql<{ id: string }>`select id from clientes where organizacion_id = ${negocioId} and nombre = 'Julieta Carmona'`.execute(tx));
    await aMano(antes, borrarCliente, { cliente: borrado?.clienteId ?? '' });
    await aMano(antes, unirClientes, { queda: queda.rows[0]?.id ?? '', seVa: unido?.clienteId ?? '' });
    await conTransaccion((tx) => sql`update categorias_de_gasto set activa = false where organizacion_id = ${negocioId} and nombre = 'Insumos menores'`.execute(tx));

    const dicho: string[] = [];
    await correr({ para: null, avisa: (texto) => dicho.push(texto) });
    expect(dicho.filter((texto) => texto.includes('NO SE HIZO')).map((texto) => /«([^»]+)»/.exec(texto)?.[1])).toEqual([
      'gasto:Flores para las mesas:2026-12-16',
      'visita:2026-12-16:Mariana Solís',
    ]);
    expect(dicho).toContainEqual(expect.stringContaining('no se hicieron: 2.'));
    const { rows } = await conTransaccion((tx) =>
      sql<{ id: string; clienteId: string | null }>`select id, cliente_id as "clienteId" from ordenes where id in (${borrado?.id ?? ''}, ${unido?.id ?? ''})`.execute(tx),
    );
    expect(rows.map(({ clienteId }) => clienteId)).toEqual([null, null]);
    const deNadie = await conTransaccion((tx) =>
      sql`select 1 from ordenes o join clientes c on c.id = o.cliente_id where o.organizacion_id = ${negocioId} and not c.activo`.execute(tx),
    );
    expect(deNadie.rows).toEqual([]);
    expect(await retrato()).toMatchObject({ en_negativo: 0, abiertas: 0 });
    expect(await cuantoVa(EN_LA_EXPO)).toBeGreaterThanOrEqual(5);
  }, UN_RATO_MS);

  it('si a media visita se da de baja a la gente, se quita su mesa o se une un insumo, todo lo planeado se sigue escribiendo', async () => {
    await vaciar();
    await correr({ ahora: EN_LA_EXPO });
    const plan = await conTaller(EN_LA_EXPO, async (taller) => suPlan(taller, PARA));
    const faltan = plan.filter(({ dia }) => dia.terminaEn > EN_LA_EXPO);
    const sigue = faltan.find(({ dia, atiende, renglones }) => dia.mesa !== null && atiende.rol === 'mesero' && renglones.some(({ gasta }) => gasta.length > 0));
    const { gerente, cajera, cocina, duena } = await conTaller(EN_LA_EXPO, async ({ negocio }) => negocio.equipo);
    await expect(aMano(EN_LA_EXPO, bajaDePersona, { persona: cajera.empleoId })).rejects.toThrow('corte de su caja');
    for (const { empleoId } of [gerente, cocina, ...(sigue === undefined ? [] : [sigue.atiende])]) await aMano(EN_LA_EXPO, bajaDePersona, { persona: empleoId });
    await conTransaccion((tx) => sql`update mesas set activa = false where id = ${sigue?.dia.mesa?.id ?? ''}`.execute(tx));

    const seVa = sigue?.renglones.find(({ gasta }) => gasta.length > 0)?.gasta[0]?.insumoId ?? '';
    const { unidad } = (await conTransaccion((tx) => sql<{ unidad: string }>`select unidad_base as unidad from insumos where id = ${seVa}`.execute(tx))).rows[0] ?? { unidad: '' };
    const nuevo = { id: null, version: null, nombre: 'El de la visita', unidad, categoria: null, lugarId: null, proveedorId: null, presentaciones: [], minimo: null, llevaCuenta: true };
    const { id: seQueda } = await aMano(EN_LA_EXPO, guardarInsumo, nuevo as typeof guardarInsumo.entrada['_input']);
    await aMano(EN_LA_EXPO, unirInsumos, { seQueda, seVa });

    for (const minutos of [5, 10, 30, 510]) {
      const ahora = masTarde(EN_LA_EXPO, minutos);
      await cuantoVa(ahora);
      expect((await escritas()).map(({ id }) => id)).toEqual(plan.filter(({ dia }) => dia.terminaEn <= ahora).map(({ id }) => id).toSorted());
    }
    const suya = await conTransaccion((tx) =>
      sql`select mesa_id as mesa, empleado_atiende_id as atiende from ordenes where id = ${sigue?.id ?? ''}`.execute(tx),
    );
    expect(suya.rows).toEqual([{ mesa: sigue?.dia.mesa?.id, atiende: sigue?.atiende.empleoId }]);
    const hay = await conTransaccion((tx) => sql<{ hay: number }>`select cantidad::float8 as hay from existencias where insumo_id = ${seVa}`.execute(tx));
    expect(hay.rows.map((una) => una.hay)).toEqual([0]);
    expect((await conTaller(masTarde(EN_LA_EXPO, 510), async ({ negocio }) => negocio.equipo)).cocina.empleoId).toBe(duena.empleoId);
    expect(await retrato()).toMatchObject({ en_negativo: 0, abiertas: 0 });
  }, UN_RATO_MS);
});
