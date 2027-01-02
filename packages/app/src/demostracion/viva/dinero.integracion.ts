import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';

import { abrirCaja } from '../../caja/abrir.ts';
import { cerrarCaja } from '../../caja/cerrar.ts';
import { verCaja } from '../../caja/ver.ts';
import { anotarConteo } from '../../inventario/contar.ts';
import { registrarMerma } from '../../inventario/mermar.ts';
import { alCorriente, ayerAlMediodia, cuentaAMano, demostracionDePrueba, marcha, mesaLibre, pasear, type DemostracionDePrueba } from '../../pruebas/demostracion.ts';
import { comoDueno } from '../../pruebas/dueno.ts';
import { cobrar } from '../../venta/cobrar.ts';
import { reiniciarVentas } from './reiniciar.ts';
import { vueltaDeDemostracion } from './vuelta.ts';

/** La caja, la propina y el almacén del modo automático, con gente trabajando al lado y de un día para otro. */

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;
const FONDO = 100_000;
afterAll(cerrarDb);

const conCajas = (d: DemostracionDePrueba, cuantas: number) =>
  comoDueno(async (tx) => void (await sql`update sucursales set cajas_simultaneas = ${cuantas} where organizacion_id = ${d.viva.organizacionId}`.execute(tx)));
const despues = (cuando: Date, ms: number) => new Date(cuando.getTime() + ms);

interface CajaAhi {
  readonly id: string;
  readonly suya: boolean;
  readonly estado: string;
  readonly fondo: number;
  readonly delEquipo: number;
  /** Cobros que entraron antes de abrirla o después de cerrarla. */
  readonly fuera: number;
}
async function cajas({ viva: { organizacionId } }: DemostracionDePrueba): Promise<readonly CajaAhi[]> {
  const { rows } = await sql<CajaAhi>`
    select s.id, s.terminal_id = m.terminal_id as suya, s.estado, s.fondo_inicial_centavos::float8 as fondo, coalesce(s.del_equipo_centavos, 0)::float8 as "delEquipo",
           (select count(*)::int from pagos p where p.sesion_caja_id = s.id and (p.created_at < s.abierta_en or p.created_at > s.cerrada_en)) as fuera
      from sesiones_caja s join demostracion_marcha m on m.organizacion_id = s.organizacion_id
     where s.organizacion_id = ${organizacionId} order by s.abierta_en`.execute(obtenerDb());
  return rows;
}
async function seAcabaron({ viva: { organizacionId } }: DemostracionDePrueba): Promise<readonly string[]> {
  const { rows } = await sql<{ nombre: string }>`
    select i.nombre from existencias e join insumos i on i.id = e.insumo_id where e.organizacion_id = ${organizacionId} and e.cantidad < 0 order by 1`.execute(obtenerDb());
  return rows.map(({ nombre }) => nombre);
}
/** Insumos donde la suma de lo que se movió no da lo que hay. */
async function malSumados({ viva: { organizacionId } }: DemostracionDePrueba): Promise<number> {
  const { rows } = await sql`
    select e.insumo_id from existencias e left join movimientos_stock m on m.insumo_id = e.insumo_id and m.almacen_id = e.almacen_id
     where e.organizacion_id = ${organizacionId} group by e.insumo_id, e.cantidad having e.cantidad <> coalesce(sum(m.cantidad), 0)`.execute(obtenerDb());
  return rows.length;
}
const fijar = (organizacionId: string, valores: object) =>
  sql`insert into configuracion (organizacion_id, valores) values (${organizacionId}, ${JSON.stringify(valores)}::jsonb)
      on conflict (organizacion_id) do update set valores = configuracion.valores || excluded.valores`.execute(obtenerDb());
/** La propina cobrada antes de esa hora que todavía se debe. */
async function debida(organizacionId: string, antes: Date): Promise<number> {
  const { rows } = await sql<{ centavos: number }>`
    select coalesce(sum(p.propina_centavos - coalesce((select sum(e.monto_centavos) from propinas_entregadas e where e.pago_id = p.id), 0)), 0)::float8 as centavos
      from pagos p where p.organizacion_id = ${organizacionId} and p.created_at < ${antes}`.execute(obtenerDb());
  return rows[0]?.centavos ?? 0;
}
const debeHaber = async (d: DemostracionDePrueba, cajaId: string, ahora: Date) =>
  (await d.hace('dueno', verCaja, { cajaId }, { ahora })).caja?.corte?.esperadoCentavos;

describe('su caja', () => {
  it('al marcar el negocio caben dos abiertas: la suya y la de la gente', async () => {
    const d = await demostracionDePrueba();
    const { cajas_simultaneas: caben } = await obtenerDb()
      .selectFrom('sucursales').select('cajas_simultaneas').where('organizacion_id', '=', d.viva.organizacionId).executeTakeFirstOrThrow();
    expect(caben).toBe(2);
  });

  it('a las 5:00, con mesas a medias y lugar para una sola, corta la de ayer y sigue', async () => {
    const d = await demostracionDePrueba();
    await conCajas(d, 1);
    const desde = despues(ayerAlMediodia(), -7.5 * HORA);
    await alCorriente(d.viva.organizacionId, desde);
    // `pasear` truena si se detiene.
    await pasear(d, { desde, hasta: despues(desde, 45 * MINUTO) });
    const suyas = await cajas(d);
    expect(suyas.map(({ estado }) => estado)).toEqual(['cerrada', 'abierta']);
    expect(suyas.map(({ fuera }) => fuera)).toEqual([0, 0]);
  }, 120_000);

  it('lo que se cobra en el último minuto del día cabe en el corte de ese día', async () => {
    const d = await demostracionDePrueba();
    const { organizacionId } = d.viva;
    const pantalla = crypto.randomUUID();
    const cambia = despues(ayerAlMediodia(), -7 * HORA);
    const casi = despues(cambia, -25_000);
    let ahora = despues(cambia, -50 * MINUTO);
    await alCorriente(organizacionId, ahora);
    const esperaSuCobro = () =>
      sql<{ cual: string }>`update demostracion_cuentas set toca_en = ${casi} where orden_id = (
        select orden_id from demostracion_cuentas where organizacion_id = ${organizacionId} and sigue = 'cobrar' limit 1) returning orden_id as cual`.execute(obtenerDb());
    let cobrada: string | undefined;
    while (cobrada === undefined && ahora < despues(cambia, -10 * MINUTO)) {
      ({ acaba: ahora } = await pasear(d, { desde: ahora, hasta: despues(ahora, MINUTO), pantalla }));
      [{ cual: cobrada } = { cual: undefined }] = (await esperaSuCobro()).rows;
    }
    // Ya no llega nadie, y los demás se van: con mesas ocupadas el corte espera al otro día.
    await sql`update demostracion_marcha set llega_en = ${despues(cambia, HORA)} where organizacion_id = ${organizacionId}`.execute(obtenerDb());
    await pasear(d, { desde: ahora, hasta: despues(cambia, -MINUTO), pantalla });
    await sql`update demostracion_marcha set siguiente_en = null where organizacion_id = ${organizacionId}`.execute(obtenerDb());
    await d.hace('gerente', vueltaDeDemostracion, { pantalla }, { ahora: casi });
    await pasear(d, { desde: despues(cambia, 5_000), hasta: despues(cambia, MINUTO), pantalla });

    const [deAyer] = await cajas(d);
    expect(deAyer).toMatchObject({ suya: true, estado: 'cerrada', fuera: 0 });
    const { rows } = await sql<{ cobro: Date; corte: Date; diferencia: number }>`
      select p.created_at as cobro, s.cerrada_en as corte, s.diferencia_centavos::float8 as diferencia
        from pagos p join sesiones_caja s on s.id = p.sesion_caja_id where p.orden_id = ${cobrada ?? null} and s.id = ${deAyer?.id ?? null}`.execute(obtenerDb());
    expect(rows).toEqual([{ cobro: casi, corte: despues(cambia, -1_000), diferencia: 0 }]);
  }, 120_000);

  it('en la de una persona no entra nada inventado: si no le queda lugar, se detiene y lo dice', async () => {
    const d = await demostracionDePrueba();
    await conCajas(d, 1);
    const abre = ayerAlMediodia();
    await alCorriente(d.viva.organizacionId, despues(abre, -4 * HORA));
    const { cajaId } = await d.hace('cajero', abrirCaja, { fondoCentavos: FONDO }, { ahora: abre });
    const ahora = despues(abre, 30 * MINUTO);
    const hecho = await d.hace('gerente', vueltaDeDemostracion, { pantalla: crypto.randomUUID() }, { ahora });
    expect(hecho).toMatchObject({ detenida: 'sin_caja', rellenadas: 0 });
    expect(await debeHaber(d, cajaId, ahora)).toBe(FONDO);
  }, 60_000);

  it('con las dos, cada quien cobra en la suya y la persona hace su corte aunque haya mesas', async () => {
    const d = await demostracionDePrueba();
    const abre = ayerAlMediodia();
    await alCorriente(d.viva.organizacionId, despues(abre, -4 * HORA));
    const { cajaId } = await d.hace('cajero', abrirCaja, { fondoCentavos: FONDO }, { ahora: abre });
    const { acaba } = await pasear(d, { desde: despues(abre, MINUTO), hasta: despues(abre, 10 * MINUTO) });
    expect(await debeHaber(d, cajaId, acaba)).toBe(FONDO);
    const { caja } = await d.hace('cajero', cerrarCaja, { cajaId, contadoCentavos: FONDO, fondoDeMananaCentavos: 0 }, { ahora: acaba, autoriza: 'gerente' });
    expect(caja.cierre?.diferenciaCentavos).toBe(0);
  }, 60_000);

  it('la propina del día se entrega ese día: no se va juntando en el cajón', async () => {
    const d = await demostracionDePrueba();
    const ahora = ayerAlMediodia();
    await alCorriente(d.viva.organizacionId, despues(ahora, -6 * DIA));
    await pasear(d, { desde: ahora, hasta: despues(ahora, 2 * MINUTO) });
    const cerradas = (await cajas(d)).filter(({ estado }) => estado === 'cerrada');
    expect(cerradas.length).toBeGreaterThan(4);
    expect(cerradas.map(({ delEquipo }) => delEquipo)).toEqual(cerradas.map(() => 0));
  }, 60_000);

  it('la que un día no alcanzó se entrega otro', async () => {
    const d = await demostracionDePrueba();
    const { organizacionId } = d.viva;
    const ahora = ayerAlMediodia();
    const vuelta = (en: Date) => d.hace('gerente', vueltaDeDemostracion, { pantalla: crypto.randomUUID() }, { ahora: en });
    // Tres días en que nadie pagó en efectivo: en el cajón sólo está el fondo.
    await fijar(organizacionId, { formas_de_pago: ['tarjeta'] });
    await alCorriente(organizacionId, despues(ahora, -6 * DIA));
    await vuelta(despues(ahora, -3 * DIA));
    expect(await debida(organizacionId, despues(ahora, -3.5 * DIA))).toBeGreaterThan(150_000);
    await fijar(organizacionId, { formas_de_pago: ['efectivo', 'tarjeta', 'transferencia'] });
    await alCorriente(organizacionId, despues(ahora, -3 * DIA));
    await vuelta(ahora);
    expect(await debida(organizacionId, despues(ahora, -0.5 * DIA))).toBe(0);
  }, 60_000);

  it('la que cobró una persona la entrega ella, y la del modo sale cada día aunque sea del mismo mesero', async () => {
    const d = await demostracionDePrueba();
    const { organizacionId } = d.viva;
    const ahora = ayerAlMediodia();
    const entonces = despues(ahora, -3 * DIA);
    await alCorriente(organizacionId, entonces);
    const pantalla = crypto.randomUUID();
    await d.hace('gerente', vueltaDeDemostracion, { pantalla }, { ahora: entonces });
    const cuentaId = await cuentaAMano(d, { mesa: await mesaLibre(d), ahora: entonces });
    const { total_centavos: total } = await obtenerDb().selectFrom('ordenes').select('total_centavos').where('id', '=', cuentaId).executeTakeFirstOrThrow();
    const totalCentavos = Number(total);
    const pagos = [{ metodo: 'tarjeta' as const, montoCentavos: totalCentavos, propinaCentavos: 5_000 }];
    await d.hace('cajero', cobrar, { cuentaId, totalCentavos, pagos }, { ahora: entonces });

    await alCorriente(organizacionId, entonces);
    await d.hace('gerente', vueltaDeDemostracion, { pantalla }, { ahora });
    const { rows } = await sql<{ cuenta: string; debe: number }>`
      select p.orden_id as cuenta, (p.propina_centavos - coalesce((select sum(e.monto_centavos) from propinas_entregadas e where e.pago_id = p.id), 0))::float8 as debe
        from pagos p where p.organizacion_id = ${organizacionId} and p.propina_centavos > 0 and p.propina_entregada_en is null
         and p.created_at < ${despues(ahora, -0.5 * DIA)}`.execute(obtenerDb());
    expect(rows).toEqual([{ cuenta: cuentaId, debe: 5_000 }]);
  }, 60_000);
});

describe('su almacén', () => {
  it('no se acaba en todo un servicio, ni empezando en ceros', async () => {
    const d = await demostracionDePrueba();
    const desde = ayerAlMediodia();
    await alCorriente(d.viva.organizacionId, despues(desde, -2 * DIA));
    const { acaba } = await pasear(d, { desde, hasta: despues(desde, 2 * HORA) });
    expect(await seAcabaron(d)).toEqual([]);
    await d.hace('dueno', reiniciarVentas, { confirmo: true, lado: 'viva' }, { ahora: acaba, autoriza: 'dueno' });
    await pasear(d, { desde: despues(acaba, MINUTO), hasta: despues(acaba, HORA) });
    expect(await seAcabaron(d)).toEqual([]);
    expect(await malSumados(d)).toBe(0);
  }, 240_000);

  it('reiniciar no lo deja debiendo, aunque alguien haya contado o tirado de lo resurtido', async () => {
    const d = await demostracionDePrueba();
    const { organizacionId } = d.viva;
    const desde = ayerAlMediodia();
    await alCorriente(organizacionId, despues(desde, -DIA));
    const { acaba } = await pasear(d, { desde, hasta: despues(desde, 2 * MINUTO) });
    const { rows } = await sql<{ id: string }>`
      select insumo_id as id from existencias where organizacion_id = ${organizacionId} and cantidad > 500 order by cantidad desc limit 2`.execute(obtenerDb());
    const [contado, tirado] = rows.map(({ id }) => id);
    const hechoEn = acaba.toISOString();
    await d.hace('gerente', anotarConteo, { insumoId: contado ?? '', partes: [{ presentacionId: null, cuantas: '100' }], hechoEn }, { ahora: acaba });
    await d.hace('gerente', registrarMerma, { que: { tipo: 'insumo', id: tirado ?? '' }, cantidad: '50', motivoId: 'caducado', nota: null, hechoEn }, { ahora: acaba });
    await d.hace('dueno', reiniciarVentas, { confirmo: true, lado: 'viva' }, { ahora: acaba, autoriza: 'dueno' });
    expect(await seAcabaron(d)).toEqual([]);
    expect(await malSumados(d)).toBe(0);
  }, 60_000);
});

describe('lo de hace más de cinco semanas', () => {
  it('una caja se quita completa o se queda completa: donde cobró una persona, el corte sigue diciendo lo que se contó', async () => {
    const d = await demostracionDePrueba();
    const { organizacionId } = d.viva;
    const entonces = despues(ayerAlMediodia(), -38 * DIA);
    await alCorriente(organizacionId, entonces);
    const { acaba } = await pasear(d, { desde: entonces, hasta: despues(entonces, 8 * MINUTO) });
    await cuentaAMano(d, { cobrar: true, ahora: acaba });
    // Dos días después ya están cortadas las dos.
    const luego = despues(entonces, 2 * DIA);
    await pasear(d, { desde: luego, hasta: despues(luego, 2 * MINUTO) });
    const [conPersona, suya] = await cajas(d);
    const antes = await debeHaber(d, conPersona?.id ?? '', luego);

    const hoy = ayerAlMediodia();
    await alCorriente(organizacionId, despues(hoy, -DIA));
    await d.hace('gerente', vueltaDeDemostracion, { pantalla: crypto.randomUUID() }, { ahora: hoy });
    const quedan = (await cajas(d)).map(({ id }) => id);
    expect(quedan).toContain(conPersona?.id);
    expect(quedan).not.toContain(suya?.id);
    expect(await debeHaber(d, conPersona?.id ?? '', hoy)).toBe(antes);
    expect((await marcha(organizacionId)).hecho_hasta).not.toBeNull();
    expect(await malSumados(d)).toBe(0);
  }, 120_000);
});
