import type { VentaEntera } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { moverCaja } from '../caja/mover.ts';
import { entregarPropinas } from '../caja/propinas.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { cajaConCorte, debeHaber } from '../pruebas/caja.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { fijarAjustesDeVenta } from '../venta/ajustes-de-venta.ts';
import { cobrar } from '../venta/cobrar.ts';
import { corregirPago } from './corregir.ts';
import { devolverVenta } from './devolver.ts';
import { verVenta } from './ver-venta.ts';

afterAll(cerrarDb);

const SOPA = 9_633;
const PROPINA = 1_000;
const FONDO = 100_000;
const GERENCIA = { autoriza: 'Gerente' } as const;
const enMinutos = (minutos: number) => ({ ahora: new Date(Date.now() + minutos * 60_000) });

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
  await cajero().hace(abrirCaja, { fondoCentavos: FONDO });
});

const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const ver = (cuentaId: string) => cajero().hace(verVenta, { cuentaId });

/** Una sopa con su propina, pagada con un billete de $200. */
async function vendida(
  pago: { metodo: 'efectivo' | 'tarjeta'; recibidoCentavos?: number } = {
    metodo: 'efectivo',
    recibidoCentavos: 20_000,
  },
): Promise<VentaEntera> {
  const { id } = await atender(s, 1, [['Sopa']]);
  const pagos = [{ ...pago, montoCentavos: SOPA, propinaCentavos: PROPINA }];
  await cajero().hace(cobrar, { cuentaId: id, totalCentavos: SOPA, pagos });
  return ver(id);
}
const a = (venta: VentaEntera, metodo: 'efectivo' | 'tarjeta' | 'transferencia', propinaCentavos = PROPINA) => ({
  cuentaId: venta.cuenta.id,
  pagoId: venta.regresaPor[0]?.pagoId ?? '',
  version: venta.version,
  metodo,
  propinaCentavos,
});
const guardado = (cuentaId: string) =>
  obtenerDb()
    .selectFrom('pagos')
    .select(['metodo', 'propina_centavos', 'recibido_centavos', 'cambio_centavos', 'monto_centavos'])
    .where('orden_id', '=', cuentaId)
    .executeTakeFirstOrThrow();

describe('corregir cómo se anotó un pago', () => {
  it('de efectivo a tarjeta: el cajón y el corte cambian solos, y queda escrito', async () => {
    const antes = await vendida();
    expect(antes.regresaPor).toMatchObject([{ seCorrige: 'toque' }]);
    expect(await debeHaber(s)).toBe(FONDO + SOPA + PROPINA);
    const venta = await cajero().hace(corregirPago, a(antes, 'tarjeta'));
    expect(await debeHaber(s)).toBe(FONDO);
    expect(venta.version).toBeGreaterThan(antes.version);
    expect(venta.regresaPor).toMatchObject([{ metodo: 'tarjeta', quedaCentavos: SOPA }]);
    expect(venta.historia).toMatchObject([
      { que: 'cobro' },
      { que: 'correccion', dice: 'De efectivo a tarjeta', quien: 'Cajero', deshacer: null },
    ]);
    const { corte } = await cajaConCorte(s);
    expect(corte).toMatchObject({ ventaCentavos: SOPA, propinaCentavos: PROPINA, cuentasCobradas: 1 });
    expect(await guardado(antes.cuenta.id)).toMatchObject({
      recibido_centavos: null,
      cambio_centavos: 0n,
      monto_centavos: BigInt(SOPA),
    });
  });

  it('la propina sola: el cambio de su billete se vuelve a sacar, y si ya no alcanza no se inventa', async () => {
    const antes = await vendida();
    const venta = await cajero().hace(corregirPago, a(antes, 'efectivo', 2_000));
    expect(await guardado(antes.cuenta.id)).toMatchObject({
      propina_centavos: 2_000n,
      recibido_centavos: 20_000n,
      cambio_centavos: BigInt(20_000 - SOPA - 2_000),
    });
    expect(await debeHaber(s)).toBe(FONDO + SOPA + 2_000);
    expect(venta.historia.at(-1)?.dice).toMatch(/^Propina de .*10.* a .*20/);
    await cajero().hace(corregirPago, a(venta, 'efectivo', 15_000));
    expect(await guardado(antes.cuenta.id)).toMatchObject({ recibido_centavos: null, cambio_centavos: 0n });
  });

  it('quien cobró, diez minutos solo; después o si fue otro, con PIN', async () => {
    const venta = await vendida();
    const pide = a(venta, 'tarjeta');
    expect((await cajero(enMinutos(11)).intenta(corregirPago, pide)).ok).toBe(false);
    expect((await s.como('Mesera').intenta(corregirPago, pide)).ok).toBe(false);
    expect(await s.como('Cocinero').intenta(corregirPago, pide)).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    expect(await debeHaber(s)).toBe(FONDO + SOPA + PROPINA);
    expect((await cajero({ ...enMinutos(11), ...GERENCIA }).intenta(corregirPago, pide)).ok).toBe(true);
  });

  it('la caja ya cortada no se mueve', async () => {
    const venta = await vendida();
    const { id, corte } = await cajaConCorte(s);
    await s.como('Gerente').hace(cerrarCaja, {
      cajaId: id,
      contadoCentavos: corte.esperadoCentavos,
      fondoDeMananaCentavos: 0,
    });
    const cerrada = await ver(venta.cuenta.id);
    expect(cerrada).toMatchObject({ regresaPor: [{ seCorrige: 'no' }] });
    expect(cerrada.seCorrige).toHaveProperty('no');
    expect(await cajero(GERENCIA).intenta(corregirPago, a(cerrada, 'tarjeta'))).toMatchObject(
      regla('TRANSICION_INVALIDA'),
    );
  });

  it('no si ya se devolvió algo de ese pago, ni con lo mismo, ni con lo que otro ya cambió', async () => {
    const venta = await vendida();
    const intenta = (pide: ReturnType<typeof a>) => cajero(GERENCIA).intenta(corregirPago, pide);
    expect(await intenta(a(venta, 'efectivo'))).toMatchObject(regla('TRANSICION_INVALIDA'));
    expect(await intenta({ ...a(venta, 'tarjeta'), version: venta.version - 1 })).toMatchObject({
      error: { codigo: 'CONFLICTO_ESTADO' },
    });
    const { venta: devuelta } = await cajero(GERENCIA).hace(devolverVenta, {
      cuentaId: venta.cuenta.id,
      version: venta.version,
      todo: false,
      renglones: [],
      propinaCentavos: 500,
      por: [],
      cajaId: null,
      motivo: 'Era menos',
    });
    expect(await intenta(a(devuelta, 'tarjeta', 500))).toMatchObject(regla('TRANSICION_INVALIDA'));
  });

  it('la propina que ya se entregó no baja; la que crece se debe', async () => {
    const venta = await vendida();
    await cajero(GERENCIA).hace(entregarPropinas, {
      cajaId: (await cajaConCorte(s)).id,
      entregas: [{ a: s.empleo('Mesera'), centavos: PROPINA }],
    });
    expect(await cajero().intenta(corregirPago, a(venta, 'efectivo', 500))).toMatchObject(
      regla('PROPINA_YA_LIQUIDADA'),
    );
    await cajero().hace(corregirPago, a(venta, 'efectivo', 1_700));
    expect((await cajaConCorte(s)).propinaPorEntregarCentavos).toBe(700);
  });

  it('de tarjeta a efectivo, el cajón espera esos billetes', async () => {
    const venta = await vendida({ metodo: 'tarjeta' });
    const enEfectivo = await cajero().hace(corregirPago, a(venta, 'efectivo'));
    expect(await debeHaber(s)).toBe(FONDO + SOPA + PROPINA);
    expect(enEfectivo.regresaPor).toMatchObject([{ metodo: 'efectivo' }]);
  });

  it('si esos billetes ya salieron del cajón, no se corrige: primero hay que saber dónde están', async () => {
    const venta = await vendida();
    await cajero(GERENCIA).hace(moverCaja, {
      cajaId: (await cajaConCorte(s)).id,
      tipo: 'retiro',
      montoCentavos: FONDO + SOPA,
      motivo: 'Al banco',
    });
    expect(await cajero().intenta(corregirPago, a(venta, 'tarjeta'))).toMatchObject(regla('EFECTIVO_INSUFICIENTE'));
    expect(await debeHaber(s)).toBe(PROPINA);
  });

  it('sólo con lo que el negocio cobra, y al cambiar de forma el número de la terminal ya no es suyo', async () => {
    const venta = await vendida({ metodo: 'tarjeta' });
    const suyo = () => obtenerDb().selectFrom('pagos').select('referencia').where('orden_id', '=', venta.cuenta.id);
    await obtenerDb().updateTable('pagos').set({ referencia: '4321' }).where('orden_id', '=', venta.cuenta.id).execute();
    const conMas = await cajero().hace(corregirPago, a(venta, 'tarjeta', 1_200));
    expect(await suyo().executeTakeFirstOrThrow()).toEqual({ referencia: '4321' });
    const enEfectivo = await cajero().hace(corregirPago, a(conMas, 'efectivo'));
    expect(await suyo().executeTakeFirstOrThrow()).toEqual({ referencia: null });
    await s.como('Dueña', { autoriza: 'Dueña' }).hace(fijarAjustesDeVenta, { formasDePago: ['efectivo', 'tarjeta'] });
    expect((await cajero().intenta(corregirPago, a(enEfectivo, 'transferencia'))).ok).toBe(false);
  });

  it('una corrección no se deshace: se corrige otra vez', async () => {
    const venta = await cajero().hace(corregirPago, a(await vendida(), 'tarjeta'));
    const operacionId = venta.historia.at(-1)?.operacionId ?? '';
    expect((await cajero(GERENCIA).intenta(deshacerOperacion, { operacionId })).ok).toBe(false);
    const otraVez = await cajero().hace(corregirPago, a(venta, 'efectivo'));
    expect(await debeHaber(s)).toBe(FONDO + SOPA + PROPINA);
    expect(otraVez.historia.map(({ que }) => que)).toEqual(['cobro', 'correccion', 'correccion']);
  });

  it('el pago de otra venta o de otro negocio no se toca', async () => {
    const venta = await vendida();
    const ajeno = await servicioDePrueba();
    expect((await ajeno.como('Dueña').intenta(corregirPago, a(venta, 'tarjeta'))).ok).toBe(false);
    expect((await s.como('Gerente', { aparato: 'alla' }).intenta(corregirPago, a(venta, 'tarjeta'))).ok).toBe(false);
    const { id } = await atender(s, 2, [['Agua']]);
    await cajero().hace(cobrar, { cuentaId: id, totalCentavos: 5_899, pagos: [{ metodo: 'tarjeta', montoCentavos: 5_899 }] });
    const otra = await ver(id);
    const cruzado = { ...a(otra, 'efectivo'), pagoId: venta.regresaPor[0]?.pagoId ?? '' };
    expect(await cajero(GERENCIA).intenta(corregirPago, cruzado)).toMatchObject(regla('TRANSICION_INVALIDA'));
  });
});
