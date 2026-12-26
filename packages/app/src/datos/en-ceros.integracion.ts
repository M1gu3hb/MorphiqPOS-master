import { cerrarDb, conTransaccion, obtenerDb, type Transaccion } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cambiarBilletes } from '../caja/cambiar-billetes.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { moverCaja } from '../caja/mover.ts';
import { registrarCompra } from '../compras/registrar.ts';
import { sumar } from '../fidelidad/sumar.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { verInventario } from '../inventario/ver.ts';
import { anotarEnEspera } from '../mesas/espera.ts';
import { unirMesas } from '../mesas/unir.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { insumo, llamado } from '../pruebas/almacen.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { cajaConCorte } from '../pruebas/caja.ts';
import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import { comoDueno } from '../pruebas/dueno.ts';
import { encender, ponerTarjeta } from '../pruebas/fidelidad.ts';
import type { OtrasSenas, Quien } from '../pruebas/servicio.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { fijarAjustesDeVenta } from '../venta/ajustes-de-venta.ts';
import { cobrar } from '../venta/cobrar.ts';
import { devolverVenta } from '../ventas/devolver.ts';
import { verVentas } from '../ventas/ver-ventas.ts';
import { dejarEnCeros } from './en-ceros.ts';
import { verDatos } from './ver.ts';

/** Dejar en ceros: qué se va, qué se queda, cuándo ya no se puede, y que el respaldo de verdad lo regresa. */

const SOPA = 9_633;
const AGUA = 5_899;
const NOMBRE = 'Restaurante de prueba';
const NO = regla('MANTENIMIENTO_NO_CONFIRMADO');

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
});
afterAll(cerrarDb);

const org = () => s.negocio.organizacionId;
const cajero = () => s.como('Cajero', { aparato: 'caja' });
const datos = () => s.como('Dueña').hace(verDatos, {});
const intenta = (nombre = NOMBRE, quien: Quien = 'Dueña', senas: OtrasSenas = { autoriza: 'Dueña' }) =>
  s.como(quien, senas).intenta(dejarEnCeros, { nombre });
const enCeros = () => s.como('Dueña', { autoriza: 'Dueña' }).hace(dejarEnCeros, { nombre: NOMBRE });
const abrir = async () => (await cajero().hace(abrirCaja, { fondoCentavos: 100_000 })).cajaId;
const cortar = async (): Promise<void> => {
  const { id, corte } = await cajaConCorte(s);
  await s.como('Gerente').hace(cerrarCaja, { cajaId: id, contadoCentavos: corte.esperadoCentavos, fondoDeMananaCentavos: 0 });
};
const vender = async (mesa: number, mas: object = {}): Promise<string> => {
  const { id } = await atender(s, mesa, [['Sopa'], ['Agua', 2]]);
  const total = SOPA + 2 * AGUA;
  await cajero().hace(cobrar, { cuentaId: id, totalCentavos: total, pagos: [{ metodo: 'efectivo', montoCentavos: total, ...mas }] });
  return id;
};
const folios = async () => {
  const { rows } = await sql<{ serie: string; siguiente: string }>`
    select serie, siguiente::text from folios where organizacion_id = ${org()} order by serie`.execute(obtenerDb());
  return Object.fromEntries(rows.map(({ serie, siguiente }) => [serie, Number(siguiente)]));
};

/** Un día de pruebas con de todo: vendido, devuelto, a medias, unido, esperando, del teléfono, y un gasto y una compra en efectivo. */
async function diaDePruebas() {
  const jitomate = await insumo(s, 'Jitomate', { hay: '5000', costoCentavos: 10_000 });
  const cajaId = await abrir();
  await s.como('Dueña').hace(fijarAjustesDeVenta, { anotarBilletes: true });
  // Con cuáles pagó también va en el respaldo.
  const dieron = { 20_000: 1, 2_000: 1, 1_000: 1, 200: 2, 50: 1 };
  const entran = Object.entries(dieron).map(([una, piezas]) => ({ denominacionCentavos: Number(una), piezas }));
  const deUnoPorDos = { entran: [{ denominacionCentavos: 10_000, piezas: 1 }], salen: [{ denominacionCentavos: 5_000, piezas: 2 }] };
  await cajero().hace(cambiarBilletes, { billetes: deUnoPorDos });
  const vendida = await vender(1, { propinaCentavos: 2_000, recibidoCentavos: 23_450, billetes: { entran, salen: [] } });
  await s.como('Gerente', { autoriza: 'Gerente', aparato: 'caja' }).hace(moverCaja, { tipo: 'gasto', montoCentavos: 5_000, motivo: 'Hielo' });
  const compra = await s.como('Gerente').hace(registrarCompra, {
    proveedor: { nuevo: 'La Huerta' },
    fecha: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' }),
    folio: null,
    renglones: [{ de: { insumoId: jitomate }, presentacion: null, cuantas: '1000', totalCentavos: 3_000 }],
    descuentoCentavos: 0,
    pagos: [{ forma: 'efectivo', cajaId, centavos: 3_000 }],
    venceEn: null,
    foto: null,
  });
  await devolver(vendida);
  await cortar();
  await abrir();
  // Lo que se quedó a medias.
  const { id: aMedias } = await atender(s, 2, [['Sopa']]);
  await cajero().hace(cobrar, { cuentaId: aMedias, totalCentavos: SOPA, pagos: [{ metodo: 'efectivo', montoCentavos: 1_000 }], abono: true });
  await s.como('Mesera').hace(unirMesas, { mesas: [s.mesa(2), s.mesa(3)] });
  await cajero().hace(abrirParaLlevar, {});
  await s.como('Mesera').hace(anotarEnEspera, { nombre: 'Lola', personas: 2 });
  const telefono = await s.sentado(4);
  await telefono.hace({ que: 'sumar', platillo: s.platillo('Agua'), cantidad: 1 });
  await gastarEnVenta(jitomate, vendida, '-250');
  return { jitomate, compra };
}

async function devolver(cuentaId: string): Promise<void> {
  const { version } = await obtenerDb().selectFrom('ordenes').select('version').where('id', '=', cuentaId).executeTakeFirstOrThrow();
  const renglon = await obtenerDb()
    .selectFrom('orden_lineas').select('id').where('orden_id', '=', cuentaId).where('producto_nombre', '=', 'Agua').executeTakeFirstOrThrow();
  await s.como('Cajero', { aparato: 'caja', autoriza: 'Gerente' }).hace(devolverVenta, {
    cuentaId, version, todo: false, renglones: [{ renglonId: renglon.id, cantidad: 1, seGuarda: false }], propinaCentavos: 0,
    por: [], cajaId: null, motivo: 'Salió tibia',
  });
}

/** Lo que descuenta una venta, como lo escribe el motor de antes. */
async function gastarEnVenta(insumoId: string, cuentaId: string, cantidad: string): Promise<void> {
  await conTransaccion(async (tx) => {
    await sql`
      insert into movimientos_stock (organizacion_id, almacen_id, insumo_id, tipo, cantidad, unidad, referencia_tipo, referencia_id, empleado_id)
      select e.organizacion_id, e.almacen_id, e.insumo_id, 'salida_venta', ${cantidad}::numeric, 'g', 'orden', ${cuentaId}, ${s.empleo('Cajero')}
        from existencias e where e.organizacion_id = ${org()} and e.insumo_id = ${insumoId}`.execute(tx);
    await sql`update existencias set cantidad = cantidad + ${cantidad}::numeric
               where organizacion_id = ${org()} and insumo_id = ${insumoId}`.execute(tx);
  });
}

/** Todo lo que se toca, tal como está: lo que se va y lo que sólo cambia. Sin las horas que se ponen solas. */
async function fotografia(tx: Transaccion): Promise<ReadonlyMap<string, string>> {
  const { rows: tablas } = await sql<{ tabla: string; cuales: string }>`
    select tabla, cuales from se_va_en_ceros()
    union all select x, 't.organizacion_id = $1' from unnest(array['mesas', 'folios', 'gastos', 'pagos_de_papeles', 'pagos_a_proveedor', 'existencias']) x
  `.execute(tx);
  const foto = new Map<string, string>();
  for (const { tabla, cuales } of tablas) {
    const { rows } = await sql<{ todo: string }>`
      select coalesce(string_agg((to_jsonb(t) - 'updated_at' - 'actualizado_en')::text, E'\n' order by (to_jsonb(t) - 'updated_at' - 'actualizado_en')::text), '') as todo
        from ${sql.table(tabla)} t where ${sql.raw(cuales.replaceAll('$1', `'${org()}'`))}`.execute(tx);
    foto.set(tabla, rows[0]?.todo ?? '');
  }
  return foto;
}

describe('dejar en ceros', () => {
  it('se va lo vendido, con lo abierto y las cajas; la carta, las mesas, el equipo y las compras se quedan', async () => {
    const { jitomate } = await diaDePruebas();
    const antes = await datos();
    expect(antes).toMatchObject({ enCeros: false, desde: null, hay: { ventas: 1, cortes: 1, mesas: 6 } });
    expect(antes.hay.abiertas).toBeGreaterThan(1);
    expect(antes.siguiente).toBeGreaterThan(1);

    expect(await enCeros()).toEqual({
      autorizo: 'Dueña',
      habia: { ventas: 1, abiertas: antes.hay.abiertas, cortes: 1 },
    });
    const { hay, ...despues } = await datos();
    expect(despues).toMatchObject({ enCeros: true, siguiente: 1, desde: null });
    expect(hay).toEqual({ ...antes.hay, ventas: 0, abiertas: 0, cortes: 0 });

    const { mesas } = await s.como('Mesera').hace(verSalon, {});
    expect(mesas.map((mesa) => [mesa.estado, mesa.cuentaId, mesa.unidaA])).toEqual(mesas.map(() => ['libre', null, null]));
    // Los 5 kilos, más el que se compró. Lo que gastó la venta regresó.
    const { insumos } = await s.como('Gerente').hace(verInventario, {});
    expect(llamado(insumos, 'Jitomate')).toMatchObject({ id: jitomate, existencia: '6000' });
  });

  it('no queda nada en ninguna de sus tablas, y se vuelve a vender desde el 1', async () => {
    await diaDePruebas();
    await enCeros();
    const foto = await comoDueno(fotografia);
    const conAlgo = [...foto].filter(([, todo]) => todo !== '').map(([tabla]) => tabla);
    expect(conAlgo.toSorted()).toEqual(['existencias', 'folios', 'mesas', 'pagos_de_papeles']);
    await abrir();
    await vender(1);
    const { ventas } = await s.como('Gerente').hace(verVentas, {}) as { ventas: readonly { folio: string }[] };
    expect(ventas.map(({ folio }) => folio)).toEqual(['1']);
  });

  it('los folios vuelven al número con que el negocio dijo que empieza', async () => {
    await s.ajustar({}, { folios: { prefijo: 'MP', primerFolioDeCuentas: 4177, primerFolioDeCortes: 30 } });
    await abrir();
    await vender(1);
    await cortar();
    await enCeros();
    expect(await folios()).toMatchObject({ A: 4177, CC: 30 });
    expect((await datos()).siguiente).toBe(4177);
  });

  it('el gasto que pagó una caja que ya no está se puede deshacer: no hay a dónde regresar el efectivo', async () => {
    const { compra } = await diaDePruebas();
    await enCeros();
    await abrir();
    const deshecha = await s.como('Dueña').hace(deshacerOperacion, { operacionId: compra.operacionId });
    expect(deshecha.dineroEn).toBeNull();
    expect((await cajaConCorte(s)).corte.esperadoCentavos).toBe(100_000);
  });

  it('al vecino no le pasa nada', async () => {
    const mio = s;
    const vecino = await portalDePrueba();
    s = vecino;
    await diaDePruebas();
    const antes = await comoDueno(fotografia);
    s = mio;
    await diaDePruebas();
    await enCeros();
    s = vecino;
    expect(await comoDueno(fotografia)).toEqual(antes);
  });
});

describe('cuándo no', () => {
  it('sólo la dueña y administración, con su PIN y el nombre completo', async () => {
    await abrir();
    await vender(1);
    for (const quien of ['Gerente', 'Cajero', 'Mesera'] as const) {
      expect(await intenta(NOMBRE, quien)).toMatchObject({ ok: false, error: { codigo: 'SIN_PERMISO' } });
      expect(await s.como(quien).intenta(verDatos, {})).toMatchObject({ ok: false, error: { codigo: 'SIN_PERMISO' } });
    }
    // Sin PIN no, aunque sea la dueña; y el de gerencia no alcanza.
    expect(await intenta(NOMBRE, 'Dueña', {})).toMatchObject({ ok: false });
    expect(await intenta(NOMBRE, 'Dueña', { autoriza: 'Gerente' })).toMatchObject({ ok: false });
    const otro = await intenta('Restaurante');
    expect(otro).toMatchObject(NO);
    expect(JSON.stringify(otro)).not.toContain(NOMBRE);
    expect((await datos()).hay.ventas).toBe(1);
    expect(await intenta('  RESTAURANTE de Prueba ')).toMatchObject({ ok: true });
  });

  it('con el primer corte después de dejarlo en ceros ya vende de verdad, y no se puede otra vez', async () => {
    await abrir();
    await vender(1);
    await cortar();
    // Todavía son pruebas: puede haber cortes.
    expect((await datos()).desde).toBeNull();
    await enCeros();
    await abrir();
    await vender(1);
    expect((await datos()).desde).toBeNull();
    await enCeros();
    await abrir();
    await vender(2);
    await cortar();
    const { desde, hay } = await datos();
    expect(desde).not.toBeNull();
    const no = await intenta();
    expect(no).toMatchObject(NO);
    expect(JSON.stringify(no)).toContain('ya vende desde el');
    // La base tampoco, aunque se le pida directo.
    const quien = s.empleo('Dueña');
    await expect(
      sql`select dejar_en_ceros(${org()}, ${quien}, ${quien}, now(), 1, 1)`.execute(obtenerDb()),
    ).rejects.toMatchObject({ code: 'MP554' });
    expect((await datos()).hay).toEqual(hay);
  });

  it('el que el motor de antes marcó como de verdad, tampoco', async () => {
    await s.ajustar({}, { operacion_desde: '2026-10-01T12:00:00Z' });
    expect((await datos()).desde).toBe('2026-10-01T12:00:00.000Z');
    expect(JSON.stringify(await intenta())).toContain('1 de octubre de 2026');
  });

  it('el que nadie marcó y lleva más de un mes cortando ya vende; si sigue en pruebas, se anota', async () => {
    const haceDias = (dias: number) =>
      comoDueno((tx) => sql`
        update sesiones_caja set abierta_en = now() - make_interval(days => ${dias + 1}), cerrada_en = now() - make_interval(days => ${dias})
         where organizacion_id = ${org()} and cerrada_en is not null`.execute(tx));
    await abrir();
    await vender(1);
    await cortar();
    await haceDias(29);
    expect((await datos()).desde).toBeNull();
    await haceDias(31);
    expect((await datos()).desde).not.toBeNull();
    expect(await intenta()).toMatchObject(NO);
    expect((await datos()).hay).toMatchObject({ ventas: 1, cortes: 1 });
    await comoDueno((tx) => sql`
      update configuracion set valores = valores || '{"operacion_desde": null}' where organizacion_id = ${org()}`.execute(tx));
    expect(await intenta()).toMatchObject({ ok: true });
  });

  it('con algo de otro giro que apunte a una cuenta, no borra nada', async () => {
    await abrir();
    const id = await vender(1);
    await sql`insert into notas_mostrador (organizacion_id, orden_id, folio, nombre_libre) values (${org()}, ${id}, 'N1', 'Ana')`.execute(obtenerDb());
    expect(await intenta()).toMatchObject(NO);
    expect((await datos()).hay.ventas).toBe(1);
  });

  it('con tarjetas de cliente sumadas en las pruebas todavía no se puede: no borra nada', async () => {
    await abrir();
    const cuentaId = await vender(1);
    const { id: tarjeta } = await ponerTarjeta(s);
    await encender(s);
    await cajero().hace(sumar, { tarjeta, cuentaId });
    expect(await intenta()).toMatchObject(NO);
    expect((await datos()).hay.ventas).toBe(1);
  });
});

describe('el respaldo', () => {
  const regresar = () =>
    comoDueno((tx) => sql`select regresar_respaldo(id) from respaldos where organizacion_id = ${org()}`.execute(tx));

  it('se regresa entero: queda todo como estaba', async () => {
    await diaDePruebas();
    const antes = await comoDueno(fotografia);
    await enCeros();
    await regresar();
    const despues = await comoDueno(fotografia);
    for (const [tabla, todo] of antes) expect(despues.get(tabla), tabla).toBe(todo);
    // Regresado, el negocio vuelve a estar en pruebas.
    expect((await datos()).desde).toBeNull();
  });

  it('encima de ventas nuevas no se regresa, ni dos veces', async () => {
    await diaDePruebas();
    await enCeros();
    await abrir();
    await expect(regresar()).rejects.toThrow(/cajas nuevas/);
    await enCeros();
    const { rows } = await comoDueno((tx) =>
      sql<{ id: string }>`select id from respaldos where organizacion_id = ${org()} order by hecho_en, id limit 1`.execute(tx));
    const primero = () => comoDueno((tx) => sql`select regresar_respaldo(${rows[0]?.id})`.execute(tx));
    await primero();
    await expect(primero()).rejects.toThrow(/ya se regresó/);
  });

  it('la app no lee lo que trae ni lo puede regresar', async () => {
    const { rows } = await sql<{ rol: string }>`select current_user as rol`.execute(obtenerDb());
    expect(rows[0]?.rol).toBe('morphiqpos_app');
    await expect(sql`select 1 from respaldos_tablas limit 1`.execute(obtenerDb())).rejects.toThrow(/permission denied/);
    await expect(sql`select regresar_respaldo(gen_random_uuid())`.execute(obtenerDb())).rejects.toThrow(/permission denied/);
    await expect(sql`delete from respaldos`.execute(obtenerDb())).rejects.toThrow(/permission denied/);
  });

  it('toda tabla que cuelga de una cuenta, un pago o una caja está en la lista, o se sabe que es de otro giro', async () => {
    const { rows } = await comoDueno((tx) => sql<{ hija: string }>`
      select distinct k.conrelid::regclass::text as hija
        from se_va_en_ceros() v join pg_constraint k on k.contype = 'f' and k.confrelid = v.tabla::regclass
       where k.conrelid::regclass::text not in (select tabla from se_va_en_ceros())`.execute(tx));
    // Las de fidelidad y reservas en línea se quedan con lo suyo: si una apunta a lo vendido, no se deja en ceros.
    // Si aquí sale una nueva: o se va con lo vendido (554 y su respaldo), o se suelta, o se agrega aquí porque un restaurante no la usa.
    expect(rows.map(({ hija }) => hija).toSorted()).toEqual([
      'anticipos_cita', 'cita_servicios', 'citas', 'cobros_renta', 'comisiones_causadas', 'compras', 'conteos_de_insumo', 'cortes_material',
      'cotizaciones', 'depositos_envase', 'fidelidad_movimientos', 'fidelidad_pases', 'garantias_proveedor', 'gastos', 'lealtad_movimientos', 'lineas_lista_trabajo', 'liquidaciones',
      'listas_trabajo', 'mesas', 'movimientos_propina', 'notas_mostrador', 'operaciones_comision', 'pagos_a_proveedor', 'pagos_credito', 'pagos_de_papeles',
      'paquetes_vendidos', 'pedidos_anticipados', 'piezas_abiertas', 'precios_cambiados', 'redondeos', 'remisiones', 'rentas_herramienta',
      'reservas_anticipos', 'reservas_linea', 'reservas_pagos', 'servicios_mostrador', 'toma_conteos',
    ]);
  });
});
