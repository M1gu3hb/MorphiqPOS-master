import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { verDia } from '../caja/dia.ts';
import { verCaja } from '../caja/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { liberarMesa } from '../mesas/soltar.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { cobradorDePrueba } from '../pruebas/cobrador.ts';
import { conReservas } from '../pruebas/reservas.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { sentar } from '../reservas/atender.ts';
import { cobrar } from '../venta/cobrar.ts';
import { ponerCortesia } from '../venta/cortesia.ts';
import { descontar } from '../venta/descuento.ts';
import { devolverVenta } from './devolver.ts';
import { verReporte } from './reporte.ts';
import { verVenta } from './ver-venta.ts';
import { verVentas } from './ver-ventas.ts';

/** Ventas, el reporte, «El día» y la suma de los cortes dicen la misma venta y la misma propina, al centavo. */

const AGUA = 5_899;
const TACOS = 17_201;
const CENA = 2 * AGUA + TACOS;
const FONDO = 100_000;
const [JUEVES, VIERNES, SABADO] = ['2027-03-04', '2027-03-05', '2027-03-06'];
const ANTICIPO = 20_000;

let s: Servicio;
let ahora: Date;
const son = (dia: string, hora: string) => (ahora = new Date(`${dia}T${hora}-06:00`));
const como = (quien: Quien = 'Dueña') => s.como(quien, { aparato: 'caja', ahora });
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const abre = async () => (await como().hace(abrirCaja, { fondoCentavos: FONDO })).cajaId;
async function firma(cajaId: string): Promise<void> {
  const { caja } = await como().hace(verCaja, { cajaId });
  await como().hace(cerrarCaja, { cajaId, contadoCentavos: caja?.corte?.esperadoCentavos ?? 0, fondoDeMananaCentavos: 0 });
}
async function cena(mesa: number): Promise<string> {
  const mesera = como('Mesera');
  const { cuentaId } = await mesera.hace(abrirMesa, { mesaId: s.mesa(mesa), personas: 2 });
  const agregar = [['Agua', 2], ['Tacos', 1]] as const;
  await mesera.hace(guardarRenglones, { cuentaId, agregar: agregar.map(([uno, cantidad]) => ({ productoId: s.platillo(uno), cantidad })) });
  await mesera.hace(enviarACocina, { cuentaId });
  return cuentaId;
}
const pagar = (cuentaId: string, metodo: 'efectivo' | 'tarjeta', propinaCentavos: number, total = CENA) =>
  como().intenta(cobrar, { cuentaId, totalCentavos: total, pagos: [{ metodo, montoCentavos: total, propinaCentavos }] });
async function vende(mesa: number, metodo: 'efectivo' | 'tarjeta', propina: number): Promise<string> {
  const cuentaId = await cena(mesa);
  expect(await pagar(cuentaId, metodo, propina)).toMatchObject({ ok: true });
  return cuentaId;
}
async function devuelve(cuentaId: string, cajaId: string | null, aguas?: number): Promise<void> {
  const { version, porDevolver } = await como().hace(verVenta, { cuentaId });
  const agua = porDevolver.find(({ cantidad }) => cantidad === 2)?.renglonId ?? '';
  const renglones = aguas === undefined ? [] : [{ renglonId: agua, cantidad: aguas, seGuarda: false }];
  await como().hace(devolverVenta, {
    cuentaId, version, todo: aguas === undefined, renglones, propinaCentavos: 0, por: [], cajaId, motivo: 'Salió mal',
  });
}

/** Lo que dice cada una de ese día: [venta, propina]. */
async function dicen(dia: string) {
  const vistas = await como().hace(verVentas, { dia });
  if ('igual' in vistas) throw new Error('No se mandó ninguna huella y contestó que sigue igual.');
  const { suman } = vistas;
  const { dias, formas, meseros, horas } = await como().hace(verReporte, { desde: dia, hasta: dia, con: 'horas' });
  const cortes = await como().hace(verDia, { fecha: dia });
  const suma = (unos: readonly number[]) => unos.reduce((todos, uno) => todos + uno, 0);
  return {
    ventas: [
      (suman.cobradoCentavos ?? 0) - (suman.regresadoEseDia?.consumoCentavos ?? 0),
      (suman.propinaCentavos ?? 0) - (suman.regresadoEseDia?.propinaCentavos ?? 0),
    ],
    reporte: [suma(dias.map((uno) => uno.ventaCentavos)), suma(meseros.map((uno) => uno.propinaCentavos))],
    porForma: suma(formas.map((una) => una.montoCentavos)),
    porHora: suma((horas?.horas ?? []).map((una) => una.ventaCentavos)),
    cortes: [cortes.ventaCentavos, cortes.propinaCentavos],
  };
}
const todas = (venta: number, propina: number) => ({
  ventas: [venta, propina], reporte: [venta, propina], porForma: venta, porHora: venta, cortes: [venta, propina],
});

it('el día cambia a las cinco: lo de madrugada y lo que se devuelve antes son del día que empezó ayer', async () => {
  son(JUEVES, '18:00:00');
  const primera = await abre();
  const enParte = await vende(1, 'efectivo', 1_000);
  son(VIERNES, '02:30:00');
  const completa = await vende(2, 'tarjeta', 2_000);
  son(VIERNES, '04:59:59');
  await vende(3, 'efectivo', 0);
  await devuelve(enParte, primera, 1);
  // Desde las cinco esa caja sólo espera su corte: nada de hoy entra en el de ayer.
  son(VIERNES, '05:00:00');
  const deHoy = await cena(4);
  expect(await pagar(deHoy, 'efectivo', 500)).toMatchObject({ ok: false });
  await firma(primera);

  const segunda = await abre();
  expect(await pagar(deHoy, 'efectivo', 500)).toMatchObject({ ok: true });
  await devuelve(completa, segunda);
  await firma(segunda);

  son(SABADO, '12:00:00');
  expect(await dicen(JUEVES)).toEqual(todas(3 * CENA - AGUA, 3_000));
  expect(await dicen(VIERNES)).toEqual(todas(0, 500 - 2_000));
  const { dias } = await como().hace(verReporte, { desde: JUEVES, hasta: SABADO });
  expect(dias.map((uno) => uno.ventaCentavos)).toEqual([3 * CENA - AGUA, 0, 0]);
});

it('lo que pagó su anticipo cuenta el día que se cobró, y al devolverla otro día se resta ese día', async () => {
  const p = cobradorDePrueba();
  const siempre = { revisa: false, cobro: 'anticipo', monto: { por: 'reserva', centavos: ANTICIPO } } as const;
  const r = await conReservas(s, { siempre, elige: 'mapa' }, p.cobrador);
  ahora = r.ahora();
  const primera = await abre();
  const { celular, mia } = await r.apartada('5541234567', { lugar: { mesa: s.mesa(1) } });
  await celular.pedir('rl-pagar', { llave: mia.llave, con: 'tarjeta' });
  const cobro = p.abiertos.at(-1);
  if (cobro === undefined) throw new Error('No se abrió el cobro.');
  expect(await p.avisosDe(s, r.enlace, r.ahora)(p.pagado(cobro))).toBe(200);
  const { cuentaId } = await como('Mesera').hace(sentar, { id: (await r.guardada(mia.folio)).id });
  await como('Mesera').hace(guardarRenglones, { cuentaId, agregar: [{ productoId: s.platillo('Tacos'), cantidad: 2 }] });
  await como('Mesera').hace(enviarACocina, { cuentaId });
  expect(await pagar(cuentaId, 'efectivo', 0, 2 * TACOS - ANTICIPO)).toMatchObject({ ok: true });
  await firma(primera);
  expect(await dicen(JUEVES)).toEqual(todas(2 * TACOS, 0));

  son(VIERNES, '13:00:00');
  const segunda = await abre();
  await devuelve(cuentaId, segunda);
  await firma(segunda);
  expect(await dicen(JUEVES)).toEqual(todas(2 * TACOS, 0));
  expect(await dicen(VIERNES)).toEqual(todas(-2 * TACOS, 0));
});

it('lo que se regresa en la terminal ya sin caja: Ventas y el reporte lo restan ese día; los cortes, en el que sigue', async () => {
  son(JUEVES, '20:00:00');
  const primera = await abre();
  const vendida = await vende(1, 'tarjeta', 1_000);
  await firma(primera);
  son(JUEVES, '23:00:00');
  await devuelve(vendida, null);
  son(VIERNES, '13:00:00');
  await firma(await abre());

  // El corte firmado no cambia: entre los dos días suman lo mismo.
  expect(await dicen(JUEVES)).toEqual({ ...todas(0, 0), cortes: [CENA, 1_000] });
  expect(await dicen(VIERNES)).toEqual({ ...todas(0, 0), cortes: [-CENA, -1_000] });
});

it('con descuento, cortesía, propinas, algo cobrado y devuelto entre dos cajas, y una mesa que sigue abierta', async () => {
  son(JUEVES, '14:00:00');
  await obtenerDb().updateTable('sucursales').set({ cajas_simultaneas: 2 }).where('id', '=', s.negocio.sucursalId).execute();
  const una = await abre();
  const enBarra = () => s.como('Cajero', { aparato: 'barra', ahora, autoriza: 'Gerente' });
  const otra = (await enBarra().hace(abrirCaja, { fondoCentavos: FONDO })).cajaId;

  // Una con descuento y un agua de cortesía.
  const rebajada = await cena(1);
  const { cuenta } = await como().hace(descontar, { cuentaId: rebajada, descuento: { tipo: 'monto', valor: 1_000, motivo: 'Cliente de siempre' } });
  const lineaId = cuenta.renglones.find(({ nombre }) => nombre === 'Agua')?.id ?? '';
  const { cuenta: conCortesia } = await como().hace(ponerCortesia, { cuentaId: rebajada, lineaId, cortesia: { motivo: 'Tardó mucho' } });
  const total = conCortesia.totalCentavos;
  expect(total).toBe(CENA - 1_000 - 2 * AGUA);
  expect(await pagar(rebajada, 'tarjeta', 1_501, total)).toMatchObject({ ok: true });

  // Otra pagada entre las dos cajas, que se devuelve en las dos; y una más de la que sólo se devuelve un agua.
  const mitad = 10_000;
  const partida = await cena(2);
  await como().hace(cobrar, { cuentaId: partida, totalCentavos: CENA, pagos: [{ metodo: 'efectivo', montoCentavos: mitad, propinaCentavos: 300 }], abono: true });
  await enBarra().hace(cobrar, { cuentaId: partida, totalCentavos: CENA - mitad, pagos: [{ metodo: 'efectivo', montoCentavos: CENA - mitad, propinaCentavos: 200 }] });
  son(JUEVES, '16:20:00');
  await devuelve(partida, una);
  const { version } = await como().hace(verVenta, { cuentaId: partida });
  await enBarra().hace(devolverVenta, {
    cuentaId: partida, version, todo: true, renglones: [], propinaCentavos: 0, por: [], cajaId: otra, motivo: 'Salió mal',
  });
  await devuelve(await vende(3, 'efectivo', 700), una, 1);
  const abierta = await cena(4);

  const venta = total + CENA - AGUA;
  const { horas } = await como('Gerente').hace(verReporte, { desde: 0, hasta: 0, con: 'horas' });
  expect(horas?.horas).toEqual([
    { hora: 14, ventaCentavos: total + CENA },
    { hora: 16, ventaCentavos: venta - total - CENA },
  ]);
  // Con la última caja se va la que sigue abierta: se cancela, y tampoco es una venta.
  const suyos = await obtenerDb().selectFrom('orden_lineas').select('id').where('orden_id', '=', abierta).execute();
  for (const { id } of suyos) await como().hace(cancelarRenglon, { cuentaId: abierta, lineaId: id, motivo: 'Se fueron' });
  await como().hace(liberarMesa, { mesaId: s.mesa(4) });
  await firma(una);
  const { caja } = await enBarra().hace(verCaja, { cajaId: otra });
  await enBarra().hace(cerrarCaja, { cajaId: otra, contadoCentavos: caja?.corte?.esperadoCentavos ?? 0, fondoDeMananaCentavos: 0 });
  expect(await dicen(JUEVES)).toEqual(todas(venta, 1_501 + 700));
});
