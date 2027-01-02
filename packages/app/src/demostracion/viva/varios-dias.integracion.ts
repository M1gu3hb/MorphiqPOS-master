import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';

import { abrirCaja } from '../../caja/abrir.ts';
import { cerrarCaja } from '../../caja/cerrar.ts';
import { verDia } from '../../caja/dia.ts';
import { moverCaja } from '../../caja/mover.ts';
import { liberarMesa } from '../../mesas/soltar.ts';
import {
  alCorriente, ayerAlMediodia, cuentaAMano, demostracionDePrueba, loQueNoCuadra, pasear, type DemostracionDePrueba,
} from '../../pruebas/demostracion.ts';
import { comoDueno } from '../../pruebas/dueno.ts';
import { cobrar } from '../../venta/cobrar.ts';
import { verReporte } from '../../ventas/reporte.ts';
import { verVentas } from '../../ventas/ver-ventas.ts';
import { cambiarRitmo } from './ritmo.ts';

/**
 * Días completos en el ritmo de un restaurante, de las 5 a las 5, con dos personas que abren su caja, atienden, cobran y hacen
 * su corte junto al modo automático. Cada día tiene que decir lo mismo en todos lados, al centavo.
 */
const DIAS = 2;
const HORA = 3_600_000;
const DIA = 24 * HORA;
const FONDO = 100_000;
const RETIRO = 20_000;
/** Un día, la pantalla se cierra a esta hora y se vuelve a abrir a la otra. */
const SE_CIERRA = { dia: 1, desde: 13.2, hasta: 15.7 } as const;

type Quien = 'cajero' | 'gerente';
interface Cajon {
  readonly quien: Quien;
  readonly aparatoId: string;
  /** Horas después de que empieza el día. */
  readonly abre: number;
  readonly cierra: number;
}
/** Lo que su dueño contaría: aquí se suma aparte, sin preguntarle al programa. */
interface Abierto extends Cajon {
  readonly cajaId: string;
  readonly efectivo: number;
}

afterAll(cerrarDb);

const leer = async <T>(consulta: ReturnType<typeof sql<T>>): Promise<readonly T[]> => (await consulta.execute(obtenerDb())).rows;
const fechaDe = (cuando: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(cuando);
const ver = <T>(datos: T | { readonly igual: true }): T => {
  if (typeof datos === 'object' && datos !== null && 'igual' in datos) throw new Error('No se mandó huella.');
  return datos as T;
};

async function otroAparato({ viva: { organizacionId, sucursalId } }: DemostracionDePrueba): Promise<string> {
  const { id } = await obtenerDb()
    .insertInto('terminales')
    .values({ organizacion_id: organizacionId, sucursal_id: sucursalId, nombre: 'Barra', enrolada_en: new Date() })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

interface Atendida {
  readonly cuentaId: string;
  /** Lo que entró al cajón, con su propina. */
  readonly efectivo: number;
  readonly propina: number;
}

/** Una cuenta a mano, cobrada en su caja: en efectivo con propina, con tarjeta, o una parte y una parte. */
async function atender(d: DemostracionDePrueba, { quien, aparatoId, cajaId }: Abierto, cual: number, ahora: Date): Promise<Atendida> {
  const [libre] = await leer(sql<{ id: string; numero: number }>`
    select id, numero from mesas where organizacion_id = ${d.viva.organizacionId} and estado = 'libre' and orden_activa_id is null order by numero desc limit 1`);
  const mesa = cual % 3 === 0 ? undefined : libre;
  const cuentaId = await cuentaAMano(d, { ...(mesa !== undefined && { mesa: mesa.numero }), ahora });
  const [cuenta] = await leer(sql<{ total: number }>`select total_centavos::float8 as total from ordenes where id = ${cuentaId}`);
  const total = cuenta?.total ?? 0;
  const enEfectivo = [total, 0, 5_000][cual % 3] ?? 0;
  const propina = enEfectivo > 0 ? Math.round(total * 0.1) : 0;
  const pagos = [
    ...(enEfectivo > 0 ? [{ metodo: 'efectivo' as const, montoCentavos: enEfectivo, propinaCentavos: propina, recibidoCentavos: enEfectivo + propina }] : []),
    ...(enEfectivo < total ? [{ metodo: 'tarjeta' as const, montoCentavos: total - enEfectivo }] : []),
  ];
  await d.hace(quien, cobrar, { cuentaId, totalCentavos: total, cajaId, pagos }, { ahora, aparatoId });
  if (mesa !== undefined) await d.hace('mesero', liberarMesa, { mesaId: mesa.id }, { ahora });
  return { cuentaId, efectivo: enEfectivo + propina, propina };
}

interface Jornada {
  readonly d: DemostracionDePrueba;
  readonly pantalla: string;
  readonly cajones: readonly Cajon[];
}

/** La propina que se quedó en cada cajón: nadie la ha entregado, y al otro día sigue ahí. */
type Guardada = Readonly<Record<Quien, number>>;
interface Hecho {
  readonly aMano: readonly string[];
  readonly guardada: Guardada;
}

/** De las 5 a las 5 del otro día. */
async function unDia(
  { d, pantalla, cajones }: Jornada,
  empieza: Date,
  cerrada: { readonly desde: number; readonly hasta: number } | null,
  deAntes: Guardada,
): Promise<Hecho> {
  const a = (horas: number) => new Date(empieza.getTime() + horas * HORA);
  const aMano: string[] = [];
  let guardada = deAntes;
  let reloj = empieza;
  const llegarA = async (horas: number) => {
    if (cerrada !== null && horas > cerrada.desde && horas < cerrada.hasta) return;
    const seAbrio = cerrada !== null && horas > cerrada.hasta ? a(cerrada.hasta) : empieza;
    ({ acaba: reloj } = await pasear(d, { desde: new Date(Math.max(reloj.getTime(), seAbrio.getTime())), hasta: a(horas), pantalla }));
  };
  let abiertos: readonly Abierto[] = [];
  for (const cajon of cajones) {
    await llegarA(cajon.abre);
    const { cajaId, delEquipoCentavos } = await d.hace(cajon.quien, abrirCaja, { fondoCentavos: FONDO }, { ahora: a(cajon.abre), aparatoId: cajon.aparatoId, autoriza: 'gerente' });
    expect(delEquipoCentavos).toBe(deAntes[cajon.quien]);
    abiertos = [...abiertos, { ...cajon, cajaId, efectivo: FONDO + deAntes[cajon.quien] }];
  }
  for (let hora = 6; hora < 16; hora += 0.8) {
    await llegarA(hora);
    const turno = aMano.length % abiertos.length;
    const suyo = abiertos[turno];
    if (suyo === undefined) throw new Error('Nadie tiene caja.');
    const { cuentaId, efectivo, propina } = await atender(d, suyo, aMano.length, a(hora));
    aMano.push(cuentaId);
    guardada = { ...guardada, [suyo.quien]: guardada[suyo.quien] + propina };
    abiertos = abiertos.map((uno, i) => (i === turno ? { ...uno, efectivo: uno.efectivo + efectivo } : uno));
  }
  for (const { quien, aparatoId, cierra, cajaId, efectivo } of abiertos) {
    await llegarA(cierra);
    const senas = { ahora: a(cierra), aparatoId, autoriza: 'gerente' } as const;
    await d.hace(quien, moverCaja, { cajaId, tipo: 'retiro', montoCentavos: RETIRO, motivo: 'Al banco' }, senas);
    const { caja } = await d.hace(quien, cerrarCaja, { cajaId, contadoCentavos: efectivo - RETIRO, fondoDeMananaCentavos: FONDO }, senas);
    expect(caja.cierre?.diferenciaCentavos).toBe(0);
  }
  await llegarA(24.1);
  return { aMano, guardada };
}

interface Suma {
  readonly venta: number;
  readonly propina: number;
}
/** Lo que dice una pantalla: nulo si no lo enseña. */
type Dicho = { readonly [K in keyof Suma]: number | null };

/** Lo que dicen de ese día los cobros guardados, y cada pantalla que lo suma. */
async function loQueDicen(d: DemostracionDePrueba, empieza: Date): Promise<{ readonly cobros: Suma & { readonly cuentas: number }; readonly pantallas: Readonly<Record<string, Dicho>> }> {
  const { organizacionId } = d.viva;
  const acaba = new Date(empieza.getTime() + DIA);
  const senas = { ahora: new Date(acaba.getTime() + 0.2 * HORA) };
  const fecha = fechaDe(empieza);
  const [cobros] = await leer(sql<Suma & { cuentas: number }>`
    select count(distinct orden_id)::int as cuentas, sum(monto_centavos)::float8 as venta, sum(propina_centavos)::float8 as propina
      from pagos where organizacion_id = ${organizacionId} and created_at >= ${empieza} and created_at < ${acaba}`);
  const [cuentas] = await leer(sql<Suma>`
    select sum(o.total_centavos)::float8 as venta, sum((select sum(p.propina_centavos) from pagos p where p.orden_id = o.id))::float8 as propina
      from ordenes o where o.organizacion_id = ${organizacionId} and o.estado = 'pagada'
       and (select min(p.created_at) from pagos p where p.orden_id = o.id) >= ${empieza} and (select min(p.created_at) from pagos p where p.orden_id = o.id) < ${acaba}`);
  const [cajas] = await leer(sql<Suma>`
    select sum(p.monto_centavos)::float8 as venta, sum(p.propina_centavos)::float8 as propina
      from pagos p join sesiones_caja s on s.id = p.sesion_caja_id
     where s.organizacion_id = ${organizacionId} and s.abierta_en >= ${empieza} and s.abierta_en < ${acaba}`);
  if (cobros === undefined || cuentas === undefined || cajas === undefined) throw new Error('No hubo ventas.');
  const dia = await d.hace('dueno', verDia, { fecha }, senas);
  expect(dia).toMatchObject({ cerrado: true, diferenciaCentavos: 0, cuentasCobradas: cobros.cuentas });
  const reporte = await d.hace('dueno', verReporte, { desde: fecha, hasta: fecha }, senas);
  const { suman } = ver(await d.hace('dueno', verVentas, { dia: fecha }, senas));
  const sumar = (de: readonly number[]) => de.reduce((suma, uno) => suma + uno, 0);
  return {
    cobros,
    pantallas: {
      cuentas,
      cajas,
      dia: { venta: dia.ventaCentavos, propina: dia.propinaCentavos },
      reporte: { venta: sumar(reporte.dias.map(({ ventaCentavos }) => ventaCentavos)), propina: sumar(reporte.meseros.map(({ propinaCentavos }) => propinaCentavos)) },
      ventas: { venta: suman.cobradoCentavos, propina: suman.propinaCentavos },
    },
  };
}

/** Cada cajón, sumado otra vez desde lo que entró y salió. Lo inventado sólo entra al suyo, y lo de una persona al de ella. */
const losCajones = ({ viva: { organizacionId } }: DemostracionDePrueba, aMano: readonly string[]) =>
  leer(sql<{ debia: number; contado: number; revueltas: number }>`
    select (s.fondo_inicial_centavos + coalesce((select sum(p.monto_centavos + p.propina_centavos) from pagos p where p.sesion_caja_id = s.id and p.metodo = 'efectivo'), 0)
             + coalesce((select sum(v.monto_centavos) from movimientos_caja v where v.sesion_caja_id = s.id), 0))::float8 as debia,
           s.efectivo_contado_centavos::float8 as contado,
           (select count(*)::int from pagos p where p.sesion_caja_id = s.id and (p.orden_id = any(${aMano}::uuid[])) = (s.terminal_id = m.terminal_id)) as revueltas
      from sesiones_caja s join demostracion_marcha m on m.organizacion_id = s.organizacion_id
     where s.organizacion_id = ${organizacionId} and s.estado = 'cerrada' order by s.abierta_en`);

describe('varios días seguidos en el ritmo de un restaurante', () => {
  it('cada día cuadra al centavo en todos lados, y cada caja es de quien la abrió', async () => {
    const d = await demostracionDePrueba();
    const { organizacionId } = d.viva;
    await comoDueno(async (tx) => void (await sql`update sucursales set cajas_simultaneas = 3 where organizacion_id = ${organizacionId}`.execute(tx)));
    await d.hace('dueno', cambiarRitmo, { ritmo: 'real' });
    const primero = new Date(ayerAlMediodia().getTime() - 7 * HORA - DIAS * DIA);
    await alCorriente(organizacionId, primero);
    const jornada: Jornada = {
      d,
      pantalla: crypto.randomUUID(),
      cajones: [
        { quien: 'cajero', aparatoId: d.aparatoId, abre: 4, cierra: 16.5 },
        { quien: 'gerente', aparatoId: await otroAparato(d), abre: 5, cierra: 17 },
      ],
    };
    const aMano: string[] = [];
    let guardada: Guardada = { cajero: 0, gerente: 0 };
    for (let i = 0; i < DIAS; i += 1) {
      const empieza = new Date(primero.getTime() + i * DIA);
      const hecho = await unDia(jornada, empieza, i === SE_CIERRA.dia ? SE_CIERRA : null, guardada);
      aMano.push(...hecho.aMano);
      ({ guardada } = hecho);
      const { cobros, pantallas } = await loQueDicen(d, empieza);
      const { venta, propina, cuentas } = cobros;
      expect(cuentas).toBeGreaterThan(40);
      expect(pantallas).toEqual(Object.fromEntries(Object.keys(pantallas).map((cual) => [cual, { venta, propina }])));
      const cajones = await losCajones(d, aMano);
      expect(cajones).toHaveLength(3 * (i + 1));
      expect(cajones).toEqual(cajones.map(({ debia }) => ({ debia, contado: debia, revueltas: 0 })));
      expect(await loQueNoCuadra(organizacionId)).toEqual([]);
      const [folios] = await leer(sql<{ hay: number; van: number }>`
        select count(*)::int as hay, (max(folio) - min(folio) + 1)::int as van from ordenes where organizacion_id = ${organizacionId} and folio is not null`);
      expect(folios?.hay).toBe(folios?.van);
    }
  }, 600_000);
});
