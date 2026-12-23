import type { CuentaEnPantalla } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { centavos } from '@morphiqpos/domain/dinero';
import { afterAll, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { atender } from '../pruebas/atender.ts';
import { cajaConCorte } from '../pruebas/caja.ts';
import { servicioDePrueba } from '../pruebas/servicio.ts';
import { cancelarCobro } from './cancelar-cobro.ts';
import { cobrar } from './cobrar.ts';
import { devolverPago } from './devolver-pago.ts';
import { dividirCuenta } from './dividir.ts';
import { ivaDentroDe } from './iva.ts';
import { verCuenta } from './ver-cuenta.ts';

/**
 * Historias al azar, siempre las mismas: se abona, se divide, se paga una parte y se devuelve, en cualquier orden y
 * desde dos cajas. Pase lo que pase, las partes suman lo que falta, el IVA de las dos cajas es el de lo pagado, y al
 * cerrar se cobró la cuenta completa.
 */

afterAll(cerrarDb);

const PASOS = 16;
const motivo = 'Prueba al azar';

/** El mismo azar cada vez, para poder repetir la que falle. */
function dado(semilla: number): (caras: number) => number {
  let va = semilla;
  return (caras) => {
    va = (va * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((va / 2_147_483_648) * caras);
  };
}

const vigentes = ({ pagos }: CuentaEnPantalla) => pagos.filter((uno) => !uno.devuelto);
const suma = (numeros: readonly number[]) => numeros.reduce((a, b) => a + b, 0);

function revisar(cuenta: CuentaEnPantalla, historia: readonly string[]): void {
  const pagado = suma(vigentes(cuenta).map((uno) => uno.montoCentavos));
  const como = historia.join(' · ');
  expect(cuenta.faltaCentavos, como).toBe(cuenta.totalCentavos - pagado);
  if (cuenta.partes.length === 0) return;
  expect(suma(cuenta.partes.map((parte) => parte.faltaCentavos)), como).toBe(cuenta.faltaCentavos);
}

describe('devolver pagos después de dividir', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('historia %i', async (semilla) => {
    const de = dado(semilla * 7_919);
    const s = await servicioDePrueba();
    await obtenerDb()
      .updateTable('sucursales')
      .set({ cajas_simultaneas: 2 })
      .where('id', '=', s.negocio.sucursalId)
      .execute();
    const valores = JSON.stringify({ impuesto: { puntosBase: 1600, incluidoEnPrecio: false } });
    await obtenerDb()
      .insertInto('configuracion')
      .values({ organizacion_id: s.negocio.organizacionId, valores })
      .onConflict((ya) => ya.column('organizacion_id').doUpdateSet({ valores }))
      .execute();
    const cajas = [
      s.como('Cajero', { aparato: 'caja', autoriza: 'Gerente' }),
      s.como('Gerente', { aparato: 'barra', autoriza: 'Gerente' }),
    ] as const;
    const suyas = [
      await cajas[0].hace(abrirCaja, { fondoCentavos: 0 }),
      await cajas[1].hace(abrirCaja, { fondoCentavos: 0 }),
    ];
    const { id: cuentaId } = await atender(s, 1, [['Sopa', 3], ['Tacos']]);
    const ver = () => s.como('Mesera').hace(verCuenta, { cuentaId });
    const historia: string[] = [];
    const cortes = () =>
      Promise.all(suyas.map(async ({ cajaId }) => (await cajaConCorte(s, cajaId)).corte));
    const ivaDeLasDos = async () =>
      suma((await cortes()).flatMap(({ iva }) => iva.map((tasa) => tasa.impuestosCentavos)));

    const pagar = async (cuenta: CuentaEnPantalla, completa: boolean) => {
      const deben = cuenta.partes.filter((parte) => !parte.pagada);
      const parte = deben[de(deben.length)];
      const totalCentavos = parte?.faltaCentavos ?? cuenta.faltaCentavos;
      const montoCentavos = completa ? totalCentavos : 1 + de(Math.max(1, totalCentavos - 1));
      historia.push(`paga ${String(montoCentavos)} de ${parte === undefined ? 'todo' : String(parte.indice)}`);
      // A veces con dos formas a la vez, y siempre con propina.
      const conTarjeta = de(2) === 0 ? 0 : de(montoCentavos);
      const pagos = [
        { metodo: 'efectivo' as const, montoCentavos: montoCentavos - conTarjeta, propinaCentavos: 101 },
        { metodo: 'tarjeta' as const, montoCentavos: conTarjeta, propinaCentavos: 53 },
      ];
      return cajas[de(2) === 0 ? 0 : 1].intenta(cobrar, {
        cuentaId,
        totalCentavos,
        pagos: pagos.filter((uno) => uno.montoCentavos > 0),
        ...(parte !== undefined && { parte: parte.indice }),
        ...(!completa && { abono: true }),
      });
    };

    for (let paso = 0; paso < PASOS; paso += 1) {
      const cuenta = await ver();
      const pagos = vigentes(cuenta);
      const que = de(10);
      if (que < 2) {
        const personas = 2 + de(3);
        historia.push(`divide ${String(personas)}`);
        await s.como('Mesera').intenta(dividirCuenta, { cuentaId, personas });
      } else if (que < 5) {
        await pagar(cuenta, false);
      } else if (que < 6 && cuenta.partes.filter((parte) => !parte.pagada).length > 1) {
        await pagar(cuenta, true);
      } else if (que < 7) {
        historia.push('pide agua');
        const agregar = [{ productoId: s.platillo('Agua'), cantidad: 1 }];
        await s.como('Mesera').hace(guardarRenglones, { cuentaId, agregar });
        await s.como('Mesera').hace(enviarACocina, { cuentaId });
      } else if (pagos.length > 0) {
        const pago = pagos[de(pagos.length)];
        const cancela = que === 9;
        historia.push(cancela ? 'cancela lo de una caja' : `devuelve ${String(pago?.montoCentavos)}`);
        // Cada pago sale de la caja donde entró: si no es ésta, es la otra.
        for (const caja of cajas) {
          const hecho = await (cancela
            ? caja.intenta(cancelarCobro, { cuentaId, motivo })
            : caja.intenta(devolverPago, { cuentaId, pagoId: pago?.id, motivo }));
          if (hecho.ok) break;
        }
        const pagado = suma(vigentes(await ver()).map((uno) => uno.montoCentavos));
        const como = historia.join(' · ');
        expect(await ivaDeLasDos(), como).toBe(Number(ivaDentroDe(centavos(pagado), 1600)));
      }
      revisar(await ver(), historia);
    }

    // Y al final pagan todos los que faltan.
    let cuenta = await ver();
    while (cuenta.estado !== 'pagada') {
      expect(await pagar(cuenta, true), historia.join(' · ')).toMatchObject({ ok: true });
      cuenta = await ver();
    }
    expect(suma(vigentes(cuenta).map((uno) => uno.montoCentavos)), historia.join(' · ')).toBe(cuenta.totalCentavos);
    expect(suma((await cortes()).map((corte) => corte.ventaCentavos))).toBe(cuenta.totalCentavos);
    expect(await ivaDeLasDos(), historia.join(' · ')).toBe(cuenta.impuestosCentavos);
  });
});
