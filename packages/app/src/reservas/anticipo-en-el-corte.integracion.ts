import { randomUUID } from 'node:crypto';

import type { AnticipoQueSeQueda } from '@morphiqpos/contracts';
import { cerrarDb, conTransaccion, obtenerDb, repoReservasEnLinea } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja, reabrirCaja } from '../caja/cerrar.ts';
import { verCorteCompleto } from '../caja/corte-completo.ts';
import { verCaja } from '../caja/ver.ts';
import { cobradorDePrueba } from '../pruebas/cobrador.ts';
import { alas, conReservas, miaDe, type ConReservas } from '../pruebas/reservas.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { cancelarDesdeElLibro, cobrarGarantia, noLlego, siLlego } from './atender.ts';
import { ponerAlCorriente } from './dinero.ts';
import { verLibro } from './libro.ts';

/** Lo que dejó quien no llegó, o canceló tarde: sale una sola vez, en el primer corte que se cierra después, y nunca como efectivo. */

const ANA = '5541234567';
const BETO = '5587654321';
const ANTICIPO = 20_000;
const FONDO = 50_000;
const monto = { por: 'reserva', centavos: ANTICIPO } as const;
const CON_ANTICIPO = { siempre: { revisa: false, cobro: 'anticipo', monto } } as const;

let s: Servicio;
let r: ConReservas;
let p: ReturnType<typeof cobradorDePrueba>;
beforeEach(async () => {
  s = await servicioDePrueba();
  p = cobradorDePrueba();
  r = await conReservas(s, CON_ANTICIPO, p.cobrador);
  await obtenerDb().updateTable('sucursales').set({ cajas_simultaneas: 2 }).where('id', '=', s.negocio.sucursalId).execute();
});
afterAll(cerrarDb);

const cajero = (aparato: 'caja' | 'barra' = 'caja') => r.como('Cajero', { aparato });
const abre = async (aparato: 'caja' | 'barra' = 'caja') => (await cajero(aparato).hace(abrirCaja, { fondoCentavos: FONDO })).cajaId;
const cierra = (cajaId: string, aparato: 'caja' | 'barra' = 'caja') =>
  cajero(aparato).hace(cerrarCaja, { cajaId, contadoCentavos: FONDO, fondoDeMananaCentavos: FONDO });
const seQuedan = async (cajaId: string): Promise<readonly AnticipoQueSeQueda[]> =>
  (await cajero().hace(verCorteCompleto, { cajaId })).seQuedan;

/** Apartó y ya puso su dinero, o su tarjeta. */
async function pagada(telefono: string, mas: object = {}) {
  const { celular, mia } = await r.apartada(telefono, mas);
  await celular.pedir('rl-pagar', { llave: mia.llave, con: 'tarjeta' });
  const cobro = p.abiertos.at(-1);
  if (cobro === undefined) throw new Error('No se abrió el cobro.');
  const que = mia.pide.cobro === 'garantia' ? 'guardada' : 'pagado';
  expect(await p.avisosDe(s, r.enlace, r.ahora)(p.pagado(cobro, { que }))).toBe(200);
  return { celular, mia, id: (await r.guardada(mia.folio)).id };
}
/** Era a las dos, y ya son las dos y media. */
async function noVino(telefono = ANA) {
  const suya = await pagada(telefono, { min: alas(14) });
  r.pasan(150);
  await r.como('Mesera').hace(noLlego, { id: suya.id });
  return suya;
}
const suyo = (folio: string, porque: AnticipoQueSeQueda['porque'] = 'no-llego') =>
  [expect.objectContaining({ folio, porque, nombre: 'Ana Pérez', centavos: ANTICIPO })] as const;
const enCorte = async (folio: string) =>
  (await r.como('Mesera').hace(verLibro, {})).reservas.find((una) => una.folio === folio)?.enCorte;

it('sale en cualquier corte abierto, sin contar como venta ni como efectivo; si al final llegó, ya no', async () => {
  const [una, otra] = [await abre(), await abre('barra')];
  const { id, mia } = await noVino();
  expect(await seQuedan(una)).toEqual(suyo(mia.folio));
  expect(await seQuedan(otra)).toEqual(suyo(mia.folio));
  expect((await cajero().hace(verCaja, { cajaId: una })).caja?.corte).toMatchObject({ ventaCentavos: 0, esperadoCentavos: FONDO });
  expect(await enCorte(mia.folio)).toBe(false);
  await r.como('Mesera').hace(siLlego, { id });
  expect(await seQuedan(una)).toEqual([]);
});

it('lo lleva la primera caja que cierra, y ninguna otra después', async () => {
  const [una, otra] = [await abre(), await abre('barra')];
  const { id, mia } = await noVino();
  await cierra(otra, 'barra');
  expect(await seQuedan(otra)).toEqual(suyo(mia.folio));
  expect(await seQuedan(una)).toEqual([]);
  await cierra(una);
  expect(await seQuedan(una)).toEqual([]);
  expect(await enCorte(mia.folio)).toBe(true);
  const { rows } = await sql<{ caja: string; centavos: number }>`
    select entidad_id as caja, (payload->>'anticiposQueSeQuedanCentavos')::int as centavos from auditoria
     where organizacion_id = ${s.negocio.organizacionId} and accion = 'caja.cerrar' order by id`.execute(obtenerDb());
  expect(rows).toEqual([{ caja: otra, centavos: ANTICIPO }, { caja: una, centavos: 0 }]);
  // Si dijera que sí llegó, ese dinero contaría otra vez en su cuenta.
  expect(await r.como('Mesera').intenta(siLlego, { id })).toMatchObject({ ok: false });
  expect((await r.guardada(mia.folio)).estado).toBe('no-llego');
});

it('pasó su día y nadie dijo si llegó: sale por revisar hasta que alguien lo marca, y entonces entra al corte que sigue', async () => {
  const { celular, id, mia } = await pagada(ANA, { min: alas(14) });
  await r.configurar({ siempre: { revisa: false, cobro: 'nada' } });
  await r.apartada(BETO, { min: alas(14) });
  const libro = async (dia?: string) => r.como('Mesera').hace(verLibro, dia === undefined ? {} : { dia });
  r.pasan(150);
  // Mientras sea su día, todavía puede llegar.
  expect(await libro()).toMatchObject({ porRevisar: [], reservas: [{ dinero: 'bien' }, { dinero: 'bien' }] });
  r.pasan(24 * 60);
  const falta = { id, estado: 'confirmada', dinero: 'por-revisar', revisa: null, pagado: ANTICIPO };
  const { hoy, porRevisar } = await libro();
  expect(porRevisar).toMatchObject([falta]);
  expect(porRevisar[0]?.dia).not.toBe(hoy);
  expect((await libro(mia.dia)).reservas.map(({ dinero }) => dinero).sort()).toEqual(['bien', 'por-revisar']);
  expect((await r.como('Mesera', { aparato: 'alla' }).hace(verLibro, {})).porRevisar).toEqual([]);
  // A quien reservó no se le dice que hay algo por revisar.
  expect(miaDe(await celular.pedir('rl-mia', { llave: mia.llave })).dinero).toBe('bien');
  const antes = await abre();
  await cierra(antes);
  expect(await seQuedan(antes)).toEqual([]);
  expect((await libro()).porRevisar).toMatchObject([falta]);
  await r.como('Mesera').hace(noLlego, { id });
  expect((await libro()).porRevisar).toEqual([]);
  expect((await libro(mia.dia)).reservas).toMatchObject([{ dinero: 'bien' }, { dinero: 'bien' }]);
  const despues = await abre();
  await cierra(despues);
  expect(await seQuedan(despues)).toEqual(suyo(mia.folio));
});

it('reabrir ese corte no la suelta', async () => {
  const una = await abre();
  const { id, mia } = await noVino();
  await cierra(una);
  await r.como('Cajero', { aparato: 'caja', autoriza: 'Dueña' }).hace(reabrirCaja, { cajaId: una, motivo: 'Faltó contar monedas' });
  expect(await seQuedan(una)).toEqual(suyo(mia.folio));
  expect(await r.como('Mesera').intenta(siLlego, { id })).toMatchObject({ ok: false });
  const otra = await abre('barra');
  expect(await seQuedan(otra)).toEqual([]);
  await cierra(una);
  expect(await seQuedan(una)).toEqual(suyo(mia.folio));
});

it('si la caja ya había cerrado, no se le agrega a ese corte: sale en el que sigue', async () => {
  const una = await abre();
  const suya = await pagada(ANA, { min: alas(14) });
  await cierra(una);
  r.pasan(150);
  await r.como('Mesera').hace(noLlego, { id: suya.id });
  expect(await seQuedan(una)).toEqual([]);
  const otra = await abre();
  expect(await seQuedan(otra)).toEqual(suyo(suya.mia.folio));
  await cierra(otra);
  expect([await seQuedan(una), await seQuedan(otra)]).toEqual([[], suyo(suya.mia.folio)]);
});

it('quien canceló tarde y le costaba, sí; lo que se le devuelve, no', async () => {
  await r.configurar({ ...CON_ANTICIPO, cancela: { cobra: true, horas: 24 } });
  const una = await abre();
  const tarde = await pagada(ANA);
  await tarde.celular.pedir('rl-cancelar', { llave: tarde.mia.llave });
  const suelta = await pagada(BETO);
  await r.como('Gerente').hace(cancelarDesdeElLibro, { id: suelta.id });
  expect(await seQuedan(una)).toEqual(suyo(tarde.mia.folio, 'cancelada'));
});

it('la garantía, hasta que de verdad se cobró', async () => {
  await r.configurar({ siempre: { revisa: false, cobro: 'garantia', monto } });
  const una = await abre();
  const { id, mia } = await noVino();
  await r.como('Gerente').hace(cobrarGarantia, { id });
  expect(await seQuedan(una)).toEqual([]);
  await ponerAlCorriente(p.cobrador, { organizacionId: s.negocio.organizacionId, correlationId: randomUUID(), ahora: r.ahora() });
  expect(await seQuedan(una)).toEqual(suyo(mia.folio));
});

it('la caja de otra sucursal no la ve ni se la lleva', async () => {
  const alla = (await r.como('Dueña', { aparato: 'alla' }).hace(abrirCaja, { fondoCentavos: FONDO })).cajaId;
  const { mia } = await noVino();
  const suCaja = r.como('Dueña', { aparato: 'alla' });
  expect((await suCaja.hace(verCorteCompleto, { cajaId: alla })).seQuedan).toEqual([]);
  await suCaja.hace(cerrarCaja, { cajaId: alla, contadoCentavos: FONDO, fondoDeMananaCentavos: FONDO });
  expect(await enCorte(mia.folio)).toBe(false);
});

describe('a la vez', () => {
  it('si dos cajas cierran juntas, sólo una lo lleva', async () => {
    const [una, otra] = [await abre(), await abre('barra')];
    const { mia } = await noVino();
    await Promise.all([cierra(una), cierra(otra, 'barra')]);
    const salio = [...(await seQuedan(una)), ...(await seQuedan(otra))];
    expect(salio).toEqual(suyo(mia.folio));
  });

  it('cerrar espera a quien está cambiando esa reserva', async () => {
    const una = await abre();
    const { id, mia } = await noVino();
    let cierre: Promise<unknown> = Promise.resolve();
    await conTransaccion(async (tx) => {
      await repoReservasEnLinea.tomarReserva(tx, s.negocio.organizacionId, id);
      cierre = cierra(una);
      await new Promise((listo) => setTimeout(listo, 300));
      // Mientras, alguien dijo que sí llegó.
      await sql`update reservas_linea set estado = 'confirmada' where id = ${id}`.execute(tx);
    });
    await cierre;
    expect(await seQuedan(una)).toEqual([]);
    expect(await enCorte(mia.folio)).toBe(false);
  });
});
