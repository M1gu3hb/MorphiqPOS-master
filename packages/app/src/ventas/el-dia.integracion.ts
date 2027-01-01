import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { moverPlatillos } from '../cocina/mover.ts';
import { masDias } from '../inventario/ritmo.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { laCocina } from '../pruebas/atender.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { cobrar } from '../venta/cobrar.ts';
import { verReporte } from './reporte.ts';

/** Lo que «El día» le pide de más al reporte: hora por hora, y cómo le suele ir. Es jueves 4 de marzo de 2027. */

const AGUA = 5_899;
const TACOS = 17_201;
const JUEVES = '2027-03-04';
const AYER = masDias(JUEVES, -1);

let s: Servicio;
let ahora: Date;
const son = (dia: string, hora: string) => (ahora = new Date(`${dia}T${hora}:00-06:00`));
const como = (quien: Quien = 'Gerente') => s.como(quien, { aparato: 'caja', ahora });
beforeEach(async () => {
  s = await servicioDePrueba();
  son(JUEVES, '08:00');
  await como('Dueña').hace(abrirCaja, { fondoCentavos: 0 });
  son(JUEVES, '19:40');
});
afterAll(cerrarDb);

const horas = async (hace = 0) => {
  const visto = await como().hace(verReporte, { desde: hace, hasta: hace, con: 'horas' });
  if (visto.horas === undefined) throw new Error('No trajo las horas.');
  return { ...visto, ...visto.horas };
};
const costumbre = async (desde = -6) => {
  const visto = await como().hace(verReporte, { desde, hasta: 0, con: 'costumbre' });
  if (visto.costumbre === undefined) throw new Error('No trajo la costumbre.');
  return { ...visto, ...visto.costumbre };
};

/** La hora de la pared, en la zona del negocio. La madrugada es de la noche en que empezó. */
const enLaPared = (dia: string, hora: string) => new Date(`${hora < '05:00' ? masDias(dia, 1) : dia}T${hora}:00-06:00`);
/** Vende unas aguas en una mesa y la deja como si se hubiera abierto y cobrado a esas horas. */
async function vende(dia: string, { mesa = 1, de = '13:00', a = '14:00', aguas = 1, personas = 2 } = {}): Promise<void> {
  await obtenerDb().updateTable('mesas').set({ estado: 'libre' }).where('id', '=', s.mesa(mesa)).execute();
  const { cuentaId } = await como('Mesera').hace(abrirMesa, { mesaId: s.mesa(mesa), personas });
  await como('Mesera').hace(guardarRenglones, { cuentaId, agregar: [{ productoId: s.platillo('Agua'), cantidad: aguas }] });
  await como('Mesera').hace(enviarACocina, { cuentaId });
  await como('Dueña').hace(cobrar, { cuentaId, totalCentavos: aguas * AGUA, pagos: [{ metodo: 'tarjeta', montoCentavos: aguas * AGUA }] });
  await obtenerDb()
    .updateTable('ordenes')
    .set({ created_at: enLaPared(dia, de), cerrada_en: enLaPared(dia, a) })
    .where('id', '=', cuentaId)
    .execute();
}

describe('el día, hora por hora', () => {
  it('sin ventas no inventa nada', async () => {
    expect(await horas()).toMatchObject({
      desde: JUEVES, hasta: JUEVES, ahora: ahora.toISOString(), zona: 'America/Mexico_City', cambiaALas: 5,
      horas: [], antesAEstaHoraCentavos: 0, enMesa: { cuentas: 0, personas: 0 }, estanciaMinutos: null, comanda: null,
    });
    expect(await costumbre()).toMatchObject({ unDiaComoHoy: null, salon: null });
    expect((await costumbre()).cuentas).toEqual(Array.from({ length: 7 }, () => ({ cobradas: 0, antes: 0 })));
  });

  it('sin pedirlo, el reporte es el de siempre', async () => {
    expect(Object.keys(await como().hace(verReporte, { desde: JUEVES, hasta: JUEVES }))).toEqual([
      'desde', 'hasta', 'dias', 'platillos', 'meseros', 'formas', 'noSeCobro',
    ]);
  });

  it('cada venta va en su hora, con el reloj del negocio, y la madrugada al final de la noche', async () => {
    await vende(AYER, { mesa: 1, a: '23:59', aguas: 1 });
    await vende(AYER, { mesa: 2, a: '00:10', aguas: 2 });
    await vende(AYER, { mesa: 3, a: '14:05', aguas: 3 });
    await vende(AYER, { mesa: 4, a: '14:55', aguas: 4 });
    const ayer = await horas(-1);
    expect(ayer.dias).toMatchObject([{ dia: AYER, ventaCentavos: 10 * AGUA }]);
    expect(ayer.horas).toEqual([
      { hora: 14, ventaCentavos: 7 * AGUA },
      { hora: 23, ventaCentavos: AGUA },
      { hora: 0, ventaCentavos: 2 * AGUA },
    ]);
    // De un día que ya pasó no hay «a esta hora».
    expect(ayer.antesAEstaHoraCentavos).toBeNull();
  });

  it('ayer a esta hora: lo que ya se había cobrado, al minuto', async () => {
    await vende(AYER, { mesa: 1, a: '19:40', aguas: 1 });
    await vende(AYER, { mesa: 2, a: '19:41', aguas: 2 });
    expect((await horas()).antesAEstaHoraCentavos).toBe(AGUA);
    son(JUEVES, '19:41');
    expect((await horas()).antesAEstaHoraCentavos).toBe(3 * AGUA);
    // Pasada la medianoche sigue siendo jueves, y se compara con toda la noche de ayer.
    son(masDias(JUEVES, 1), '01:00');
    expect(await horas()).toMatchObject({ hasta: JUEVES, antesAEstaHoraCentavos: 3 * AGUA });
  });

  it('la gente y lo que dura una mesa salen de las que ya se cobraron', async () => {
    await vende(JUEVES, { mesa: 1, de: '13:00', a: '14:00', personas: 2 });
    await vende(JUEVES, { mesa: 2, de: '13:00', a: '13:30', personas: 5 });
    son(JUEVES, '15:00');
    await como('Mesera').hace(abrirMesa, { mesaId: s.mesa(3), personas: 8 });
    expect(await horas()).toMatchObject({ enMesa: { cuentas: 2, personas: 7 }, estanciaMinutos: 45 });
  });

  it('de la comanda a la mesa: sólo cuenta la que alguien marcó como servida', async () => {
    const manda = async (mesa: number, hora: string) => {
      son(JUEVES, hora);
      const { cuentaId } = await como('Mesera').hace(abrirMesa, { mesaId: s.mesa(mesa), personas: 2 });
      await como('Mesera').hace(guardarRenglones, { cuentaId, agregar: [{ productoId: s.platillo('Tacos'), cantidad: 1 }] });
      await como('Mesera').hace(enviarACocina, { cuentaId });
      return cuentaId;
    };
    const marca = async (cuentaId: string, hacia: 'listo' | 'entregado', hora: string) => {
      son(JUEVES, hora);
      const { comandas } = await laCocina(como('Cocinero'));
      const ids = comandas.filter((una) => una.cuentaId === cuentaId).flatMap(({ platillos }) => platillos.map(({ id }) => id));
      await como('Cocinero').hace(moverPlatillos, { platillos: [{ cuentaId, ids }], hacia });
    };
    const servida = await manda(1, '13:00');
    await marca(servida, 'listo', '13:10');
    expect((await horas()).comanda).toBeNull();
    await marca(servida, 'entregado', '13:12');
    expect(await horas()).toMatchObject({ comanda: { segundos: 12 * 60 }, tardeMinutos: expect.any(Number) as number });
    // Ésta se da por servida al cobrarla: no dice cuándo llegó.
    const sinMarcar = await manda(2, '14:00');
    await marca(sinMarcar, 'listo', '14:10');
    son(JUEVES, '16:00');
    await como('Dueña').hace(cobrar, { cuentaId: sinMarcar, totalCentavos: TACOS, pagos: [{ metodo: 'tarjeta', montoCentavos: TACOS }] });
    expect((await horas()).comanda).toEqual({ segundos: 12 * 60 });
  });
});

describe('cómo le suele ir', () => {
  it('un día como hoy es el promedio de sus últimas veces; de una sola no sale', async () => {
    await vende(masDias(JUEVES, -7), { a: '14:00', aguas: 2 });
    await vende(masDias(JUEVES, -6), { a: '14:00', aguas: 9 });
    expect((await costumbre()).unDiaComoHoy).toBeNull();
    await vende(masDias(JUEVES, -14), { mesa: 1, a: '14:30', aguas: 4 });
    await vende(masDias(JUEVES, -14), { mesa: 2, a: '20:00', aguas: 1 });
    // De hace más de cuatro semanas ya no cuenta.
    await vende(masDias(JUEVES, -35), { a: '20:00', aguas: 9 });
    expect((await costumbre()).unDiaComoHoy).toEqual({
      veces: 2,
      horas: [
        { hora: 14, ventaCentavos: 3 * AGUA },
        { hora: 20, ventaCentavos: Math.round(AGUA / 2) },
      ],
    });
  });

  it('las cuentas de cada día, y las de una semana antes', async () => {
    await vende(JUEVES, { mesa: 1 });
    await vende(JUEVES, { mesa: 2 });
    await vende(masDias(JUEVES, -7));
    const { dias, cuentas } = await costumbre(-1);
    expect(dias.map(({ dia }) => dia)).toEqual([AYER, JUEVES]);
    expect(cuentas).toEqual([{ cobradas: 0, antes: 0 }, { cobradas: 2, antes: 1 }]);
  });

  it('el salón: cuántas de sus cinco mesas, en promedio de los días en que hubo servicio, sin contar hoy', async () => {
    const [miercoles, elPasado] = [AYER, masDias(AYER, -7)];
    await vende(miercoles, { mesa: 1, de: '13:00', a: '15:00' });
    await vende(miercoles, { mesa: 2, de: '13:30', a: '14:00' });
    await vende(elPasado, { mesa: 1, de: '13:00', a: '14:00' });
    await vende(JUEVES, { mesa: 1, de: '13:00', a: '15:00' });
    expect((await costumbre()).salon).toEqual({
      semanas: 2,
      horas: [
        // Dos horas y media de mesa en dos miércoles de cinco mesas; y una hora, en los mismos.
        { dia: 3, hora: 13, lleno: 25 },
        { dia: 3, hora: 14, lleno: 10 },
      ],
    });
    // Una mesa que se quedó abierta de noche es de la noche en que empezó, no del día siguiente.
    await vende(masDias(AYER, -1), { mesa: 3, de: '23:00', a: '01:00' });
    expect((await costumbre()).salon?.horas.filter(({ dia }) => dia !== 3)).toEqual([
      { dia: 2, hora: 0, lleno: 20 },
      { dia: 2, hora: 23, lleno: 20 },
    ]);
  });
});

describe('quién y qué', () => {
  it('es de gerencia, con horas o sin ellas', async () => {
    for (const con of ['horas', 'costumbre'] as const) {
      for (const quien of ['Cajero', 'Mesera', 'Cocinero', 'Almacenista'] as const) {
        expect(await como(quien).intenta(verReporte, { desde: 0, hasta: 0, con })).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
      }
      expect(await como('Gerente').intenta(verReporte, { desde: 0, hasta: 0, con })).toMatchObject({ ok: true });
    }
  });

  it('sólo de su sucursal', async () => {
    await vende(JUEVES);
    const alla = s.como('Gerente', { aparato: 'alla', ahora });
    expect(await alla.hace(verReporte, { desde: 0, hasta: 0, con: 'horas' })).toMatchObject({
      dias: [{ ventaCentavos: 0 }], horas: { horas: [], enMesa: { cuentas: 0 } },
    });
    expect((await alla.hace(verReporte, { desde: -6, hasta: 0, con: 'costumbre' })).costumbre).toMatchObject({ salon: null, unDiaComoHoy: null });
  });

  it('un día se pide por su fecha o por cuántos hace; ni mañana ni de más', async () => {
    expect(await como().hace(verReporte, { desde: -6, hasta: 0 })).toMatchObject({ desde: masDias(JUEVES, -6), hasta: JUEVES });
    for (const malo of [1, -92, 0.5, 'hoy']) {
      expect(await como().intenta(verReporte, { desde: malo, hasta: 0 })).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    }
  });

  it('el día cambia a la hora del negocio, no a la medianoche del servidor', async () => {
    await vende(JUEVES, { a: '20:00' });
    // A las 20:00 de aquí ya es viernes en el servidor.
    son(JUEVES, '20:30');
    expect((await horas()).dias).toMatchObject([{ dia: JUEVES, ventaCentavos: AGUA }]);
    son(masDias(JUEVES, 1), '05:00');
    expect((await horas()).dias).toMatchObject([{ dia: masDias(JUEVES, 1), ventaCentavos: 0 }]);
    await sql`update configuracion set valores = valores || '{"hora_cambio_de_dia": "07:00"}' where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
    await sql`insert into configuracion (organizacion_id, valores) values (${s.negocio.organizacionId}, '{"hora_cambio_de_dia": "07:00"}') on conflict do nothing`.execute(obtenerDb());
    expect((await horas()).dias).toMatchObject([{ dia: JUEVES, ventaCentavos: AGUA }]);
  });
});
