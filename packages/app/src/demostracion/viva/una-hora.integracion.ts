import type { HechoDelDia } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { verCaja } from '../../caja/ver.ts';
import { verInventario } from '../../inventario/ver.ts';
import {
  alCorriente, ayerAlMediodia, cuentaAMano, demostracionDePrueba, pasear, retrato, type DemostracionDePrueba, type Paseo,
} from '../../pruebas/demostracion.ts';
import { verRegistros } from '../../registros/ver-registros.ts';
import { verVentas } from '../../ventas/ver-ventas.ts';

/** Una hora con la pantalla abierta: lo que entra se ve en todos lados, y todos dicen lo mismo. */

const MINUTO = 60_000;
let d: DemostracionDePrueba;
let paseo: Paseo;
let aMano: readonly string[];
let antes: string;
let organizacionId: string;

beforeAll(async () => {
  d = await demostracionDePrueba();
  ({ organizacionId } = d.viva);
  const desde = ayerAlMediodia();
  await alCorriente(organizacionId, desde);
  // Con la caja ya abierta por el automático, alguien atiende a mano: una abierta, una cobrada y una para llevar sin cobrar.
  const pantalla = crypto.randomUUID();
  const primeros = await pasear(d, { desde, hasta: new Date(desde.getTime() + 5 * MINUTO), pantalla });
  const ahora = primeros.acaba;
  const { rows } = await sql<{ numero: number }>`
    select numero from mesas where organizacion_id = ${organizacionId} and estado = 'libre' order by numero limit 2`.execute(obtenerDb());
  aMano = [
    await cuentaAMano(d, { mesa: rows[0]?.numero ?? 0, ahora }),
    await cuentaAMano(d, { mesa: rows[1]?.numero ?? 0, cobrar: true, ahora }),
    await cuentaAMano(d, { ahora }),
  ];
  antes = await retrato(aMano);
  const luego = await pasear(d, { desde: ahora, hasta: new Date(desde.getTime() + 60 * MINUTO), pantalla });
  paseo = { ...luego, vueltas: primeros.vueltas + luego.vueltas, pasos: primeros.pasos + luego.pasos };
}, 180_000);
afterAll(cerrarDb);

const ver = <T>(datos: T | { readonly igual: true }): T => {
  if (typeof datos === 'object' && datos !== null && 'igual' in datos) throw new Error('No se mandó huella.');
  return datos as T;
};
const uno = async <T>(consulta: ReturnType<typeof sql<T>>): Promise<T> => {
  const [fila] = (await consulta.execute(obtenerDb())).rows;
  if (fila === undefined) throw new Error('No hay fila.');
  return fila;
};

const lasVentas = async () => {
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(paseo.acaba);
  return ver(await d.hace('dueno', verVentas, { dia }, { ahora: paseo.acaba }));
};
const loPagado = (menos: readonly string[] = []) =>
  uno(sql<{ cuentas: number; venta: number; propina: number; efectivo: number }>`
    select count(distinct orden_id)::int as cuentas, sum(monto_centavos)::float8 as venta, sum(propina_centavos)::float8 as propina,
           coalesce(sum(monto_centavos + propina_centavos) filter (where metodo = 'efectivo'), 0)::float8 as efectivo
      from pagos where organizacion_id = ${organizacionId} and orden_id <> all(${menos}::uuid[])`);
const laCaja = async () => {
  const { caja } = await d.hace('dueno', verCaja, {}, { ahora: paseo.acaba });
  if (caja?.corte == null) throw new Error('No hay caja.');
  return { ...caja, corte: caja.corte };
};

async function losRegistros(): Promise<readonly HechoDelDia[]> {
  const hechos: HechoDelDia[] = [];
  let despuesDe: string | undefined;
  do {
    const pagina = ver(await d.hace('dueno', verRegistros, { despuesDe }, { ahora: paseo.acaba }));
    hechos.push(...pagina.hechos);
    despuesDe = pagina.siguiente ?? undefined;
  } while (despuesDe !== undefined);
  return hechos;
}

describe('una hora del modo automático', () => {
  it('vende: abre mesas, cobra y da el servicio completo', async () => {
    const { cuentas, propina } = await loPagado();
    expect(cuentas).toBeGreaterThan(10);
    expect(propina).toBeGreaterThan(0);
    const { limpias } = await uno(sql<{ limpias: number }>`
      select count(*)::int as limpias from auditoria where organizacion_id = ${organizacionId} and accion = 'mesa.liberar'`);
    expect(limpias).toBeGreaterThan(3);
  });

  it('en ritmo de demostración no pasa de cuatro vueltas por minuto', () => {
    expect(paseo.vueltas / 60).toBeLessThanOrEqual(4);
  });

  it('Ventas, la caja y los pagos dicen lo mismo, al centavo', async () => {
    const { suman } = await lasVentas();
    const { corte } = await laCaja();
    const { cuentas, venta, propina, efectivo } = await loPagado();
    expect(suman.cobradoCentavos).toBe(venta);
    expect(suman.propinaCentavos).toBe(propina);
    expect(corte.ventaCentavos).toBe(venta);
    expect(corte.propinaCentavos).toBe(propina);
    expect(corte.cuentasCobradas).toBe(cuentas);
    const fondo = corte.cajon.find(({ concepto }) => concepto === 'fondo')?.montoCentavos ?? 0;
    expect(corte.esperadoCentavos).toBe(fondo + efectivo);
    // De quién es la propina: toda es de alguien.
    expect(corte.propinas.reduce((suma, una) => suma + una.centavos, 0)).toBe(propina);
  });

  it('cada cobro deja su folio, sin saltos, y su renglón en Registros', async () => {
    const { rows } = await sql<{ folio: number }>`
      select folio::int as folio from ordenes where organizacion_id = ${organizacionId} and estado = 'pagada' order by folio`.execute(obtenerDb());
    const folios = rows.map(({ folio }) => folio);
    expect(folios).toEqual(folios.map((_, i) => (folios[0] ?? 0) + i));
    // El cobro a mano se anota con el reloj de la base, que va un día adelante de esta prueba.
    const cobros = (await losRegistros()).filter(({ que }) => que === 'cobro');
    const { venta, propina } = await loPagado(aMano);
    expect(cobros).toHaveLength(folios.length - 1);
    expect(cobros.reduce((suma, { centavos }) => suma + (centavos ?? 0), 0)).toBe(venta + propina);
    expect(cobros.every(({ quien }) => quien !== null)).toBe(true);
  });

  it('el almacén baja justo lo que llevaba lo mandado a cocina, y lo que se canceló a tiempo regresa', async () => {
    const { rows } = await sql`
      with gastado as (
        select r.insumo_id, sum(l.cantidad * r.cantidad) as cuanto
          from orden_lineas l join recetas r on r.producto_id = l.producto_id
         where l.organizacion_id = ${organizacionId} and l.anulada_en is null
           and exists (select 1 from comanda_items i where i.orden_linea_id = l.id) group by 1),
      bajo as (
        select m.insumo_id, -sum(m.cantidad) as cuanto from movimientos_stock m
         where m.organizacion_id = ${organizacionId} and m.referencia_tipo = 'orden' group by 1)
      select insumo_id, g.cuanto as lleva, b.cuanto as bajo from gastado g full join bajo b using (insumo_id) where g.cuanto is distinct from b.cuanto
      union all
      select e.insumo_id, e.cantidad, sum(m.cantidad) from existencias e
        left join movimientos_stock m on m.insumo_id = e.insumo_id and m.almacen_id = e.almacen_id
       where e.organizacion_id = ${organizacionId} group by 1, 2 having e.cantidad is distinct from sum(m.cantidad)
    `.execute(obtenerDb());
    expect(rows).toEqual([]);
    const { insumos } = ver(await d.hace('dueno', verInventario, {}, { ahora: paseo.acaba }));
    expect(insumos.length).toBeGreaterThan(0);
  });

  it('lo hecho a mano no cambió ni una letra', async () => {
    expect(await retrato(aMano)).toBe(antes);
  });

  it('nunca usa más de la mitad del salón', async () => {
    const { suyas, todas } = await uno(sql<{ suyas: number; todas: number }>`
      select count(*) filter (where orden_activa_id in (select orden_id from demostracion_cuentas))::int as suyas, count(*)::int as todas
        from mesas where organizacion_id = ${organizacionId}`);
    expect(suyas).toBeGreaterThan(0);
    expect(suyas).toBeLessThanOrEqual(todas / 2);
  });
});
