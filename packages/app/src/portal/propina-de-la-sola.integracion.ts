import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { verDia } from '../caja/dia.ts';
import { verPropinas } from '../caja/propinas.ts';
import { verCocina } from '../cocina/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { unirMesas } from '../mesas/unir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { cajaConCorte } from '../pruebas/caja.ts';
import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { cobrar } from '../venta/cobrar.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { verReporte } from '../ventas/reporte.ts';
import { atenderMesa } from './atender.ts';

/** La propina de una mesa que se abrió sola no cambia de dueño sin que alguien lo pida, y todas las pantallas dicen el mismo. */

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
  await s.ajustar({ confirma: 'mesa' });
  await cajero().hace(abrirCaja, { fondoCentavos: 0 });
});
afterAll(cerrarDb);

const cajero = () => s.como('Cajero', { aparato: 'caja' });
const mesaVista = async (numero: number) => (await s.como('Gerente').hace(verSalon, {})).mesas.find((una) => una.numero === numero);
/** Pide desde su teléfono en una mesa libre y llama: se abre sola y sin nadie a cargo. */
const llama = async (numero: number) => {
  const uno = await s.sentado(numero);
  await uno.hace({ que: 'sumar', platillo: s.platillo('Sopa'), cantidad: 1 });
  await uno.hace({ que: 'pedir' });
  await uno.hace({ que: 'llamar', si: true });
  const mesa = await mesaVista(numero);
  if (mesa?.cuentaId == null || mesa.llamada == null || mesa.atiende !== null) throw new Error('No se abrió sola y sin nadie.');
  return { cuentaId: mesa.cuentaId, toca: { mesaId: s.mesa(numero), hasta: mesa.llamada.hasta } };
};
const debe = async (cuentaId: string) => (await cajero().hace(verCuenta, { cuentaId })).totalCentavos;
const pagar = (cuentaId: string, totalCentavos: number, montoCentavos: number, propinaCentavos: number) =>
  cajero().hace(cobrar, {
    cuentaId,
    totalCentavos,
    pagos: [{ metodo: 'efectivo', montoCentavos, propinaCentavos }],
    ...(montoCentavos < totalCentavos && { abono: true as const }),
  });
/** De quién es cada propina, dicho por el corte, por el reparto y por Negocio. */
const segunCadaUno = async () => {
  const fecha = (await s.como('Dueña', { aparato: 'caja' }).hace(verDia, {})).fecha;
  const { corte } = await cajaConCorte(s);
  const { propinas } = await cajero().hace(verPropinas, {});
  const { meseros } = await s.como('Dueña').hace(verReporte, { desde: fecha, hasta: fecha });
  const ordena = (filas: readonly (readonly [string | null, number])[]) => [...filas].sort(([, a], [, b]) => a - b);
  return {
    corte: ordena(corte.propinas.map(({ nombre, centavos }) => [nombre, centavos])),
    reparto: ordena(propinas.map(({ persona, tocaCentavos }) => [persona?.nombre ?? null, tocaCentavos])),
    negocio: ordena(meseros.map(({ nombre, propinaCentavos }) => [nombre === 'Sin mesero' ? null : nombre, propinaCentavos])),
  };
};

describe('a medio cobrar', () => {
  it('lo que se pagó cuando no era de nadie sigue sin asignar aunque después alguien la atienda', async () => {
    const { cuentaId, toca } = await llama(1);
    const total = await debe(cuentaId);
    await pagar(cuentaId, total, 4_000, 1_000);
    await s.como('Mesera').hace(atenderMesa, toca);
    await pagar(cuentaId, total - 4_000, total - 4_000, 700);
    const suyo = [['Mesera', 700], [null, 1_000]];
    // En Negocio la fila sin nadie también lleva lo que se vendió sin nadie: aquí sólo su propina.
    expect(await segunCadaUno()).toEqual({ corte: suyo, reparto: suyo, negocio: suyo });
  });
});

describe('al unir la de una mesera con una que no es de nadie', () => {
  for (const [dice, conOrden, pedidas] of [
    ['las dos con orden, y se queda la cuenta que no es de nadie', true, [1, 2]],
    ['las dos con orden, y se queda la de la mesera', true, [2, 1]],
    ['la de la mesera todavía sin pedir', false, [2, 1]],
  ] as const) {
    it(`sigue siendo suya, con su propina y lo de cocina: ${dice}`, async () => {
      const mesera = s.como('Mesera');
      const { cuentaId: suya } = await mesera.hace(abrirMesa, { mesaId: s.mesa(2), personas: 2 });
      if (conOrden) {
        await mesera.hace(guardarRenglones, { cuentaId: suya, agregar: [{ productoId: s.platillo('Sopa'), cantidad: 1 }] });
        await mesera.hace(enviarACocina, { cuentaId: suya });
      }
      const { toca } = await llama(1);
      const { cuentaId } = await s.como('Cajero').hace(unirMesas, { mesas: pedidas.map((numero) => s.mesa(numero)), juntarCuentas: true });
      // Otro va porque su teléfono llama: sólo apaga el aviso.
      await s.como('Otro mesero').hace(atenderMesa, toca);

      expect([(await mesaVista(1))?.atiende, (await mesaVista(2))?.atiende]).toEqual(['Mesera', 'Mesera']);
      // Lo de cocina se le avisa a ella, también lo que pidieron desde el teléfono.
      const cocina = await mesera.hace(verCocina, {});
      if ('igual' in cocina) throw new Error('No se pidió con versión.');
      expect(cocina.comandas.map(({ esMia }) => esMia)).toEqual(conOrden ? [true, true] : [true]);

      const total = await debe(cuentaId);
      await pagar(cuentaId, total, total, 1_000);
      const pagos = await obtenerDb().selectFrom('pagos').select('empleado_atiende_id as quien').where('orden_id', '=', cuentaId).execute();
      expect(pagos).toEqual([{ quien: s.empleo('Mesera') }]);
    });
  }

  it('si las dos eran de alguien, sigue siendo de quien tenía la cuenta que se queda', async () => {
    const [mesera, otro] = [s.como('Mesera'), s.como('Otro mesero')];
    await otro.hace(abrirMesa, { mesaId: s.mesa(3), personas: 2 });
    await otro.hace(unirMesas, { mesas: [s.mesa(3), s.mesa(4)] });
    const { cuentaId: suya } = await mesera.hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    await mesera.hace(guardarRenglones, { cuentaId: suya, agregar: [{ productoId: s.platillo('Sopa'), cantidad: 1 }] });
    const { cuentaId } = await s.como('Cajero').hace(unirMesas, { mesas: [s.mesa(3), s.mesa(1)], juntarCuentas: true });
    expect(cuentaId).toBe(suya);
    const { quien } = await obtenerDb().selectFrom('ordenes').select('empleado_atiende_id as quien').where('id', '=', suya).executeTakeFirstOrThrow();
    expect(quien).toBe(s.empleo('Mesera'));
  });

  it('dos que no son de nadie siguen sin nadie, y se las queda quien va', async () => {
    const { toca } = await llama(1);
    await llama(2);
    await s.como('Cajero').hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)], juntarCuentas: true });
    expect((await mesaVista(1))?.atiende).toBeNull();
    await s.como('Otro mesero').hace(atenderMesa, toca);
    expect([(await mesaVista(1))?.atiende, (await mesaVista(2))?.atiende]).toEqual(['Otro mesero', 'Otro mesero']);
  });
});
