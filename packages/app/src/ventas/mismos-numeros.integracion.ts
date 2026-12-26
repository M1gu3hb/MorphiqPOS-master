import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { verDia } from '../caja/dia.ts';
import { verCaja } from '../caja/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { cobradorDePrueba } from '../pruebas/cobrador.ts';
import { conReservas } from '../pruebas/reservas.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { sentar } from '../reservas/atender.ts';
import { cobrar } from '../venta/cobrar.ts';
import { devolverVenta } from './devolver.ts';
import { verReporte } from './reporte.ts';
import { verVenta } from './ver-venta.ts';
import { verVentas } from './ver-ventas.ts';

/** Ventas, el reporte y la suma de los cortes del día dicen la misma venta y la misma propina, al centavo. */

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
  const { dias, formas, meseros } = await como().hace(verReporte, { desde: dia, hasta: dia });
  const cortes = await como().hace(verDia, { fecha: dia });
  const suma = (unos: readonly number[]) => unos.reduce((todos, uno) => todos + uno, 0);
  return {
    ventas: [
      (suman.cobradoCentavos ?? 0) - (suman.regresadoEseDia?.consumoCentavos ?? 0),
      (suman.propinaCentavos ?? 0) - (suman.regresadoEseDia?.propinaCentavos ?? 0),
    ],
    reporte: [suma(dias.map((uno) => uno.ventaCentavos)), suma(meseros.map((uno) => uno.propinaCentavos))],
    porForma: suma(formas.map((una) => una.montoCentavos)),
    cortes: [cortes.ventaCentavos, cortes.propinaCentavos],
  };
}
const todas = (venta: number, propina: number) => ({
  ventas: [venta, propina], reporte: [venta, propina], porForma: venta, cortes: [venta, propina],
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
