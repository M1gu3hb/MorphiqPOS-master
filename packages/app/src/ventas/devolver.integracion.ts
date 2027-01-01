import { randomUUID } from 'node:crypto';

import type { VentaEntera } from '@morphiqpos/contracts';
import { cerrarDb, conTransaccion, obtenerDb, repoDevoluciones } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { verDia } from '../caja/dia.ts';
import { entregarPropinas } from '../caja/propinas.ts';
import { fijarReglas } from '../caja/reglas.ts';
import { deshacerDeTarjeta } from '../fidelidad/deshacer.ts';
import { DE_FABRICA } from '../fidelidad/programa.ts';
import { sumar } from '../fidelidad/sumar.ts';
import { verRegistro } from '../fidelidad/ver.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { cajaConCorte, debeHaber } from '../pruebas/caja.ts';
import { encender, noPorque, ponerTarjeta } from '../pruebas/fidelidad.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { devolverPago } from '../venta/devolver-pago.ts';
import { devolverVenta } from './devolver.ts';
import { terminalRegresada } from './terminal.ts';
import { verVenta } from './ver-venta.ts';

afterAll(cerrarDb);

const AGUA = 5_899;
const TACOS = 17_201;
const CONSUMO = TACOS + 2 * AGUA;
const PROPINA = 5_000;
const FONDO = 500_000;
const GERENCIA = { autoriza: 'Gerente' } as const;

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
  await cajero().hace(abrirCaja, { fondoCentavos: FONDO });
});

type Pago = { metodo: 'efectivo' | 'tarjeta' | 'transferencia'; montoCentavos: number; propinaCentavos?: number };
type Pide = Partial<(typeof devolverVenta.entrada)['_input']>;
const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const ver = (cuentaId: string, quien: Quien = 'Gerente') => s.como(quien).hace(verVenta, { cuentaId });
const NADA = { todo: false, renglones: [], propinaCentavos: 0, por: [], cajaId: null, motivo: 'Salió mal' };

/** Mesa 1: dos aguas y unos tacos, cobrada en efectivo con propina si no se dice otra cosa. */
async function vendida(
  pagos: Pago[] = [{ metodo: 'efectivo', montoCentavos: CONSUMO, propinaCentavos: PROPINA }],
): Promise<VentaEntera> {
  const { id } = await atender(s, 1, [['Agua', 2], ['Tacos']]);
  await cajero().hace(cobrar, { cuentaId: id, totalCentavos: CONSUMO, pagos });
  return ver(id);
}
const llamado = ({ cuenta }: VentaEntera, nombre: string): string => {
  const renglon = cuenta.renglones.find((uno) => uno.nombre === nombre);
  if (renglon === undefined) throw new Error(`No hay ${nombre}.`);
  return renglon.id;
};
const unas = (venta: VentaEntera, nombre: string, cantidad = 1, seGuarda = false) => ({
  renglonId: llamado(venta, nombre),
  cantidad,
  seGuarda,
});
const pedir = (venta: VentaEntera, pide: Pide) => ({
  ...NADA,
  cuentaId: venta.cuenta.id,
  version: venta.version,
  ...pide,
});
const devolver = (venta: VentaEntera, pide: Pide, senas: OtrasSenas = GERENCIA) =>
  cajero(senas).hace(devolverVenta, pedir(venta, pide));
const intenta = (venta: VentaEntera, pide: Pide, senas: OtrasSenas = GERENCIA) =>
  cajero(senas).intenta(devolverVenta, pedir(venta, pide));
const deshacer = (operacionId: string, senas: OtrasSenas = {}) =>
  cajero(senas).hace(deshacerOperacion, { operacionId });
const cortar = async () => {
  const { id, corte } = await cajaConCorte(s);
  await s.como('Gerente').hace(cerrarCaja, {
    cajaId: id,
    contadoCentavos: corte.esperadoCentavos,
    fondoDeMananaCentavos: 0,
  });
};
const suma = (montos: readonly number[]) => montos.reduce((todo, uno) => todo + uno, 0);

describe('ver una venta', () => {
  it('trae lo que se le puede devolver y por dónde entró', async () => {
    const venta = await vendida();
    expect(venta.seDevuelve).toBe(true);
    expect(venta.seCorrige).toBe(true);
    expect(venta.porDevolver.map((uno) => [uno.cantidad, uno.importeCentavos])).toEqual([
      [2, 2 * AGUA],
      [1, TACOS],
    ]);
    expect(venta.regresaPor).toMatchObject([
      { metodo: 'efectivo', quedaCentavos: CONSUMO, propinaQuedaCentavos: PROPINA, propinaYaEntregadaCentavos: 0 },
    ]);
    // En qué caja entró: la pantalla devuelve desde ella.
    expect(venta.cajas).toMatchObject([{ id: venta.regresaPor[0]?.cajaId, alcanza: true, esTuya: false }]);
    expect(venta.historia).toMatchObject([
      { que: 'cobro', dice: 'Efectivo', centavos: CONSUMO + PROPINA, quien: 'Cajero', deshacer: null },
    ]);
    expect(venta.cobradaEn).toMatchObject({ esEste: false });
  });

  it('la que todavía se cobra no se devuelve, y lo dice', async () => {
    const { id } = await atender(s, 2, [['Sopa']]);
    const abierta = await ver(id);
    expect(abierta).toMatchObject({ porDevolver: [], regresaPor: [], cajas: [], historia: [], cobradaEn: null });
    expect(abierta.seDevuelve).toHaveProperty('no');
    expect(abierta.seCorrige).toHaveProperty('no');
  });

  it('la caja sólo ve las de hoy; gerencia, todas', async () => {
    const { cuenta } = await vendida();
    const antier = new Date(Date.now() - 48 * 3_600_000);
    await obtenerDb()
      .updateTable('ordenes')
      .set({ created_at: antier, cerrada_en: antier })
      .where('id', '=', cuenta.id)
      .execute();
    expect((await s.como('Cajero').intenta(verVenta, { cuentaId: cuenta.id })).ok).toBe(false);
    expect((await ver(cuenta.id)).cuenta.id).toBe(cuenta.id);
  });

  it('lo que se guarda, lo cancelado que ya no cuenta y el pago que se quitó antes de cobrarla', async () => {
    const { id } = await atender(s, 1, [['Dulces', 2], ['Sopa'], ['Agua']]);
    const { renglones } = (await ver(id)).cuenta;
    const agua = renglones.find((uno) => uno.nombre === 'Agua')?.id ?? '';
    await s.como('Gerente').hace(cancelarRenglon, { cuentaId: id, lineaId: agua, motivo: 'Ya no quiso' });
    const total = 2 * 1_500 + 9_633;
    const pagar = (metodo: Pago['metodo'], montoCentavos: number, mas = {}) =>
      cajero().hace(cobrar, { cuentaId: id, totalCentavos: total, pagos: [{ metodo, montoCentavos }], ...mas });
    const { cuenta } = await pagar('efectivo', 1_000, { abono: true });
    await cajero(GERENCIA).hace(devolverPago, { cuentaId: id, pagoId: cuenta.pagos[0]?.id ?? '', motivo: 'Era tarjeta' });
    await pagar('tarjeta', total);
    const venta = await ver(id);
    expect(venta.porDevolver.map((uno) => [uno.importeCentavos, uno.seGuarda])).toEqual([
      [3_000, true],
      [9_633, false],
    ]);
    expect(venta.historia).toMatchObject([{ que: 'cobro', dice: 'Tarjeta', centavos: total }]);
  });

  it('el mesero sólo ve las suyas, y la de otra sucursal o de otro negocio no existe', async () => {
    const { cuenta } = await vendida();
    const pide = { cuentaId: cuenta.id };
    expect(await s.como('Mesera').intenta(verVenta, pide)).toMatchObject({ ok: true });
    const NO_EXISTE = regla('ORDEN_NO_ENCONTRADA');
    expect(await s.como('Otro mesero').intenta(verVenta, pide)).toMatchObject(NO_EXISTE);
    expect(await s.como('Gerente', { aparato: 'alla' }).intenta(verVenta, pide)).toMatchObject(NO_EXISTE);
    const ajeno = await servicioDePrueba();
    expect(await ajeno.como('Dueña').intenta(verVenta, pide)).toMatchObject(NO_EXISTE);
    expect(await s.como('Cocinero').intenta(verVenta, pide)).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
  });
});

describe('devolver unos platillos', () => {
  it('sale del cajón lo que valen, la cuenta sigue cobrada y queda en su historia', async () => {
    const antes = await vendida();
    const { venta, salio, comprobante } = await devolver(antes, { renglones: [unas(antes, 'Agua')] });
    expect(salio).toMatchObject([{ metodo: 'efectivo', centavos: AGUA }]);
    expect(comprobante).toMatch(/D-1$/);
    expect(venta.cuenta.estado).toBe('pagada');
    expect(venta.version).toBeGreaterThan(antes.version);
    expect(venta.porDevolver.map((uno) => [uno.cantidad, uno.importeCentavos])).toEqual([
      [1, AGUA],
      [1, TACOS],
    ]);
    expect(venta.regresaPor).toMatchObject([{ quedaCentavos: CONSUMO - AGUA, propinaQuedaCentavos: PROPINA }]);
    expect(venta.historia).toMatchObject([
      { que: 'cobro' },
      { que: 'devolucion', centavos: AGUA, quien: 'Cajero', autorizo: 'Gerente', enLaTerminal: null },
    ]);
    expect(venta.historia[1]?.dice).toContain('Salió mal');
    expect(await debeHaber(s)).toBe(FONDO + CONSUMO + PROPINA - AGUA);
    const { corte } = await cajaConCorte(s);
    expect(corte).toMatchObject({ cuentasCobradas: 1, cuentasCanceladas: 0, propinaCentavos: PROPINA });
    expect(corte.ventaCentavos).toBe(CONSUMO - AGUA);
  });

  it('en partes o de una, regresa lo mismo; con lo último queda devuelta', async () => {
    let venta = await vendida();
    const salieron: number[] = [];
    for (const pide of [
      { renglones: [unas(venta, 'Agua')] },
      { renglones: [unas(venta, 'Tacos')] },
      { renglones: [unas(venta, 'Agua')], propinaCentavos: PROPINA },
    ]) {
      const hecha = await devolver(venta, pide);
      salieron.push(...hecha.salio.map((uno) => uno.centavos));
      venta = hecha.venta;
    }
    expect(suma(salieron)).toBe(CONSUMO + PROPINA);
    expect(venta.cuenta.estado).toBe('reembolsada');
    expect(venta.porDevolver).toEqual([]);
    expect(venta.seDevuelve).toHaveProperty('no');
    expect(await debeHaber(s)).toBe(FONDO);
    expect((await cajaConCorte(s)).corte).toMatchObject({ cuentasCanceladas: 1, ventaCentavos: 0 });
    expect(await intenta(venta, { todo: true })).toMatchObject(regla('TRANSICION_INVALIDA'));
  });

  it('no se devuelven más piezas que las que quedan, ni las de otra cuenta', async () => {
    const venta = await vendida();
    expect(await intenta(venta, { renglones: [unas(venta, 'Agua', 3)] })).toMatchObject({ ok: false });
    const { venta: despues } = await devolver(venta, { renglones: [unas(venta, 'Agua')] });
    expect(await intenta(despues, { renglones: [unas(venta, 'Agua', 2)] })).toMatchObject({ ok: false });
    const ajeno = { renglonId: randomUUID(), cantidad: 1, seGuarda: false };
    expect(await intenta(despues, { renglones: [ajeno] })).toMatchObject({ ok: false });
    expect(await intenta(despues, {})).toMatchObject({ ok: false });
    expect(await debeHaber(s)).toBe(FONDO + CONSUMO + PROPINA - AGUA);
  });

  it('la propina se puede regresar sola, y nunca más de la que queda', async () => {
    const antes = await vendida();
    expect(await intenta(antes, { propinaCentavos: PROPINA + 1 })).toMatchObject({ ok: false });
    const { venta } = await devolver(antes, { propinaCentavos: 2_000 });
    expect(venta.cuenta.estado).toBe('pagada');
    expect(venta.regresaPor).toMatchObject([{ quedaCentavos: CONSUMO, propinaQuedaCentavos: 3_000 }]);
    expect((await cajaConCorte(s)).corte).toMatchObject({ cuentasCanceladas: 0, propinaCentavos: 3_000 });
  });

  it('completa: consumo y propina, y se cuenta como cancelada', async () => {
    const antes = await vendida();
    const { venta, salio } = await devolver(antes, { todo: true });
    expect(salio).toMatchObject([{ metodo: 'efectivo', centavos: CONSUMO + PROPINA }]);
    expect(venta.cuenta.estado).toBe('reembolsada');
    expect(venta.historia.at(-1)).toMatchObject({ dice: 'Completa. Salió mal' });
    expect(await debeHaber(s)).toBe(FONDO);
  });

  it('sin la propina, la venta queda devuelta y la propina se sigue debiendo', async () => {
    const antes = await vendida();
    const renglones = [unas(antes, 'Agua', 2), unas(antes, 'Tacos')];
    const { venta } = await devolver(antes, { renglones });
    expect(venta.cuenta.estado).toBe('reembolsada');
    expect(venta.regresaPor).toMatchObject([{ quedaCentavos: 0, propinaQuedaCentavos: PROPINA }]);
    const caja = await cajaConCorte(s);
    expect(caja.corte).toMatchObject({ cuentasCanceladas: 1, ventaCentavos: 0, propinaCentavos: PROPINA });
    expect(caja.propinaPorEntregarCentavos).toBe(PROPINA);
    const { venta: vacia } = await devolver(venta, { propinaCentavos: PROPINA });
    expect(vacia.cuenta.estado).toBe('reembolsada');
    expect((await cajaConCorte(s)).propinaPorEntregarCentavos).toBe(0);
  });
});

describe('quién y desde cuál caja', () => {
  it('la caja y el piso, con el PIN de gerencia; sin él, nada se mueve', async () => {
    const venta = await vendida();
    const pide = pedir(venta, { todo: true });
    for (const quien of ['Cajero', 'Mesera'] as const) {
      expect((await s.como(quien, { aparato: 'caja' }).intenta(devolverVenta, pide)).ok).toBe(false);
    }
    expect(await s.como('Cocinero').intenta(devolverVenta, pide)).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    expect(await debeHaber(s)).toBe(FONDO + CONSUMO + PROPINA);
    expect((await s.como('Mesera', { aparato: 'caja', ...GERENCIA }).intenta(devolverVenta, pide)).ok).toBe(true);
  });

  it('la de otra sucursal o de otro negocio no existe', async () => {
    const pide = pedir(await vendida(), { todo: true });
    const ajeno = await servicioDePrueba();
    expect((await ajeno.como('Dueña').intenta(devolverVenta, pide)).ok).toBe(false);
    expect((await s.como('Gerente', { aparato: 'alla' }).intenta(devolverVenta, pide)).ok).toBe(false);
    expect(await debeHaber(s)).toBe(FONDO + CONSUMO + PROPINA);
  });

  it('dos aparatos a la vez: el segundo ve primero lo que hizo el otro', async () => {
    const venta = await vendida();
    const pide = pedir(venta, { renglones: [unas(venta, 'Agua')] });
    const dos = await Promise.all([
      cajero(GERENCIA).intenta(devolverVenta, pide),
      cajero(GERENCIA).intenta(devolverVenta, pide),
    ]);
    expect(dos.filter(({ ok }) => ok)).toHaveLength(1);
    expect(dos.find(({ ok }) => !ok)).toMatchObject({ error: { codigo: 'CONFLICTO_ESTADO' } });
    expect(await debeHaber(s)).toBe(FONDO + CONSUMO + PROPINA - AGUA);
  });

  it('el mismo intento dos veces devuelve una sola', async () => {
    const venta = await vendida();
    const senas = { ...GERENCIA, clave: randomUUID() };
    const una = await devolver(venta, { todo: true }, senas);
    const otra = await devolver(venta, { todo: true }, senas);
    expect(otra.operacionId).toBe(una.operacionId);
    expect(await debeHaber(s)).toBe(FONDO);
  });

  it('si su caja ya se cortó, sale de la de hoy y el corte firmado no cambia', async () => {
    const antes = await vendida();
    await cortar();
    await cajero().hace(abrirCaja, { fondoCentavos: FONDO });
    const venta = await ver(antes.cuenta.id);
    expect(venta.seCorrige).toHaveProperty('no');
    expect(venta.regresaPor).toMatchObject([{ cajaId: null }]);
    await devolver(venta, { renglones: [unas(venta, 'Tacos')] });
    // La propina que se debe pasó de un cajón al otro.
    expect(await debeHaber(s)).toBe(FONDO + PROPINA - TACOS);
    const suya = await cajaConCorte(s, antes.cobradaEn?.cajaId);
    expect(suya.corte.ventaCentavos).toBe(CONSUMO);
  });

  const abrirLaBarra = async (fondoCentavos = FONDO) => {
    await obtenerDb()
      .updateTable('sucursales')
      .set({ cajas_simultaneas: 2 })
      .where('id', '=', s.negocio.sucursalId)
      .execute();
    return s.como('Gerente', { aparato: 'barra' }).hace(abrirCaja, { fondoCentavos });
  };

  it('pagada en dos cajas abiertas: cada una devuelve lo suyo, y con lo último queda devuelta', async () => {
    const { cajaId } = await abrirLaBarra(1_000);
    const enLaBarra = s.como('Gerente', { aparato: 'barra' });
    const { id } = await atender(s, 1, [['Agua', 2], ['Tacos']]);
    const abono = { metodo: 'efectivo', montoCentavos: 10_000 } as const;
    await enLaBarra.hace(cobrar, { cuentaId: id, totalCentavos: CONSUMO, abono: true, pagos: [abono] });
    const resto = CONSUMO - 10_000;
    const pagos: Pago[] = [{ metodo: 'efectivo', montoCentavos: resto }];
    await cajero().hace(cobrar, { cuentaId: id, totalCentavos: resto, pagos });
    const antes = await ver(id);
    expect(new Map(antes.regresaPor.map((pago) => [pago.cajaId, pago.quedaCentavos]))).toEqual(
      new Map([
        [cajaId, 10_000],
        [(await cajaConCorte(s)).id, resto],
      ]),
    );
    // A la barra le basta con lo que entró en ella, aunque no le alcance para toda la cuenta.
    expect(antes.cajas).toMatchObject([{ alcanza: true }, { alcanza: true }]);
    const { venta, salio } = await devolver(antes, { todo: true });
    expect(salio).toMatchObject([{ centavos: resto }]);
    expect(venta.cuenta.estado).toBe('pagada');
    expect(venta.historia.at(-1)?.dice).toMatch(/^Lo que entró en esa caja/);
    const ultima = await enLaBarra.hace(devolverVenta, pedir(venta, { todo: true }));
    expect(ultima.salio).toMatchObject([{ centavos: 10_000 }]);
    expect(ultima.venta).toMatchObject({ cuenta: { estado: 'reembolsada' }, porDevolver: [] });
    expect(await debeHaber(s)).toBe(FONDO);
    expect(await debeHaber(s, cajaId)).toBe(1_000);
  });

  it('lo que entró en otra caja abierta se devuelve allá', async () => {
    const venta = await vendida();
    await abrirLaBarra();
    const pide = pedir(venta, { renglones: [unas(venta, 'Agua')] });
    const enLaBarra = s.como('Gerente', { aparato: 'barra' });
    expect(await enLaBarra.intenta(devolverVenta, pide)).toMatchObject(regla('CAJA_SIN_ELEGIR'));
    const { salio } = await enLaBarra.hace(devolverVenta, { ...pide, cajaId: venta.cobradaEn?.cajaId ?? null });
    expect(salio).toMatchObject([{ centavos: AGUA }]);
    expect(await debeHaber(s, venta.cobradaEn?.cajaId)).toBe(FONDO + CONSUMO + PROPINA - AGUA);
  });

  it('sin billetes que alcancen no sale nada', async () => {
    const antes = await vendida();
    await cortar();
    await cajero().hace(abrirCaja, { fondoCentavos: 1_000 });
    const venta = await ver(antes.cuenta.id);
    expect(venta.cajas).toMatchObject([{ alcanza: false }]);
    expect(await intenta(venta, { todo: true })).toMatchObject(regla('EFECTIVO_INSUFICIENTE'));
    expect(await debeHaber(s)).toBe(1_000 + PROPINA);
  });
});

describe('por dónde regresa', () => {
  const MIXTO: Pago[] = [
    { metodo: 'efectivo', montoCentavos: 10_000 },
    { metodo: 'tarjeta', montoCentavos: CONSUMO - 10_000, propinaCentavos: PROPINA },
  ];

  it('primero el efectivo; lo de tarjeta queda por hacer en la terminal hasta que alguien lo diga', async () => {
    const antes = await vendida(MIXTO);
    const hecha = await devolver(antes, { renglones: [unas(antes, 'Tacos')] });
    expect(hecha.salio).toMatchObject([
      { metodo: 'efectivo', centavos: 10_000 },
      { metodo: 'tarjeta', centavos: TACOS - 10_000, deCaja: null },
    ]);
    expect(hecha.venta.historia.at(-1)).toMatchObject({ enLaTerminal: 'falta' });
    expect(await debeHaber(s)).toBe(FONDO);
    const { operacionId } = hecha;
    expect(await s.como('Mesera').intenta(terminalRegresada, { operacionId })).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    // Vale lo que dijo el primero.
    for (const quien of ['Cajero', 'Gerente'] as const) {
      const { historia } = await s.como(quien).hace(terminalRegresada, { operacionId });
      expect(historia.at(-1)).toMatchObject({ enLaTerminal: 'hecho', deshacer: { no: expect.any(String) as string } });
    }
    const deQuien = await obtenerDb()
      .selectFrom('devoluciones')
      .select(['metodo', 'terminal_por'])
      .where('operacion_id', '=', operacionId)
      .execute();
    expect(new Map(deQuien.map((una) => [una.metodo, una.terminal_por]))).toEqual(
      new Map([
        ['efectivo', null],
        ['tarjeta', s.empleo('Cajero')],
      ]),
    );
  });

  it('si se marcó por error se quita la marca, y entonces todavía se puede deshacer', async () => {
    const antes = await vendida(MIXTO);
    const { operacionId } = await devolver(antes, { todo: true });
    const marcar = (hecha?: boolean) =>
      cajero().hace(terminalRegresada, { operacionId, ...(hecha !== undefined && { hecha }) });
    await marcar();
    const { historia } = await marcar(false);
    expect(historia.at(-1)).toMatchObject({ enLaTerminal: 'falta', deshacer: { sinPinHasta: expect.any(String) as string } });
    await deshacer(operacionId);
    expect((await ver(antes.cuenta.id)).cuenta.estado).toBe('pagada');
  });

  it('sin caja abierta, lo de tarjeta se regresa igual; lo de efectivo no', async () => {
    const conTarjeta = await vendida([{ metodo: 'tarjeta', montoCentavos: CONSUMO, propinaCentavos: PROPINA }]);
    const { id: enEfectivo, totalCentavos } = await atender(s, 2, [['Agua']]);
    await cajero().hace(cobrar, {
      cuentaId: enEfectivo,
      totalCentavos,
      pagos: [{ metodo: 'efectivo', montoCentavos: totalCentavos }],
    });
    await cortar();
    const luego = await ver(conTarjeta.cuenta.id);
    expect(luego).toMatchObject({ seDevuelve: true, cajas: [] });
    const hecha = await devolver(luego, { todo: true });
    expect(hecha.salio).toEqual([{ metodo: 'tarjeta', centavos: CONSUMO + PROPINA, deCaja: null }]);
    expect(hecha.venta.cuenta.estado).toBe('reembolsada');
    expect(await intenta(await ver(enEfectivo), { todo: true })).toMatchObject(regla('CAJA_CERRADA'));
    await deshacer(hecha.operacionId);
    expect((await ver(conTarjeta.cuenta.id)).cuenta.estado).toBe('pagada');
  });

  it('por el pago que se diga', async () => {
    const antes = await vendida(MIXTO);
    const tarjeta = antes.regresaPor.find((pago) => pago.metodo === 'tarjeta');
    const { salio } = await devolver(antes, {
      renglones: [unas(antes, 'Agua')],
      por: [{ pagoId: tarjeta?.pagoId ?? '', centavos: AGUA }],
    });
    expect(salio).toMatchObject([{ metodo: 'tarjeta', centavos: AGUA }]);
    expect(await debeHaber(s)).toBe(FONDO + 10_000);
  });

  it('una en efectivo no lleva terminal, ni se marca la de otro negocio', async () => {
    const antes = await vendida();
    const { operacionId } = await devolver(antes, { renglones: [unas(antes, 'Agua')] });
    expect(await cajero().intenta(terminalRegresada, { operacionId })).toMatchObject(regla('TRANSICION_INVALIDA'));
    const ajeno = await servicioDePrueba();
    const deOtro = await ajeno.como('Dueña', { aparato: 'caja' }).intenta(terminalRegresada, { operacionId });
    expect(deOtro.ok).toBe(false);
  });
});

describe('la propina que ya tiene el equipo', () => {
  const entregar = async (centavos: number) =>
    cajero(GERENCIA).hace(entregarPropinas, {
      cajaId: (await cajaConCorte(s)).id,
      entregas: [{ a: s.empleo('Mesera'), centavos }],
    });
  const pendiente = async () => (await cajaConCorte(s)).propinaPorEntregarCentavos;

  it('si ya la tienen toda, la pone el negocio: no se vuelve a deber ni queda en negativo', async () => {
    const antes = await vendida();
    await entregar(PROPINA);
    const venta = await ver(antes.cuenta.id);
    expect(venta.regresaPor).toMatchObject([{ propinaYaEntregadaCentavos: PROPINA }]);
    const { venta: despues, operacionId } = await devolver(venta, { propinaCentavos: 2_000 });
    expect(await pendiente()).toBe(0);
    expect(despues.regresaPor).toMatchObject([
      { propinaQuedaCentavos: 3_000, propinaYaEntregadaCentavos: 3_000 },
    ]);
    await deshacer(operacionId);
    expect(await pendiente()).toBe(0);
    expect((await ver(antes.cuenta.id)).regresaPor).toMatchObject([{ propinaYaEntregadaCentavos: PROPINA }]);
  });

  it('si tienen una parte, primero sale la que todavía no se entrega', async () => {
    const antes = await vendida();
    await entregar(3_000);
    const venta = await ver(antes.cuenta.id);
    const { venta: despues, operacionId } = await devolver(venta, { propinaCentavos: 2_500 });
    expect(await pendiente()).toBe(0);
    expect(despues.regresaPor).toMatchObject([
      { propinaQuedaCentavos: 2_500, propinaYaEntregadaCentavos: 2_500 },
    ]);
    await deshacer(operacionId);
    expect(await pendiente()).toBe(2_000);
  });

  it('la parte de cocina baja en la misma proporción', async () => {
    await s.como('Dueña').hace(fijarReglas, { cocina: 30 });
    await devolver(await vendida(), { propinaCentavos: 2_000 });
    const { propinas } = (await cajaConCorte(s)).corte;
    expect(new Map(propinas.map((una) => [una.para, una.centavos]))).toEqual(
      new Map([
        ['cocina', 900],
        ['persona', 2_100],
      ]),
    );
  });

  it('entregada después de devolver una parte, sólo se debe lo que quedó', async () => {
    const antes = await vendida();
    const { venta } = await devolver(antes, { propinaCentavos: 2_000 });
    expect(await pendiente()).toBe(3_000);
    await entregar(3_000);
    expect(await pendiente()).toBe(0);
    await devolver(venta, { todo: true });
    expect(await pendiente()).toBe(0);
    expect(await debeHaber(s)).toBe(FONDO - 3_000);
  });
});

describe('lo que no se devuelve desde aquí', () => {
  it('a la que el sistema anterior le regresó algo sin decir de qué pago, y la que se pagó a crédito', async () => {
    const { cuenta } = await vendida();
    const { organizacionId, sucursalId } = s.negocio;
    await obtenerDb()
      .insertInto('devoluciones')
      .values({
        organizacion_id: organizacionId,
        sucursal_id: sucursalId,
        orden_id: cuenta.id,
        metodo: 'tarjeta',
        monto_centavos: 100n,
        motivo: 'De antes',
        empleado_id: s.empleo('Cajero'),
        autoriza_id: s.empleo('Gerente'),
      })
      .execute();
    const venta = await ver(cuenta.id);
    expect(venta).toMatchObject({ seDevuelve: { no: expect.stringMatching(/sistema anterior/) as string }, porDevolver: [] });
    expect(venta.historia).toMatchObject([{ que: 'cobro' }, { que: 'devolucion', dice: 'De antes', operacionId: null }]);
    expect(await intenta(venta, { todo: true })).toMatchObject(regla('TRANSICION_INVALIDA'));

    const dos = await atender(s, 2, [['Agua']]);
    await cajero().hace(cobrar, { cuentaId: dos.id, totalCentavos: AGUA, pagos: [{ metodo: 'tarjeta', montoCentavos: AGUA }] });
    await obtenerDb().updateTable('pagos').set({ metodo: 'credito' }).where('orden_id', '=', dos.id).execute();
    const aCredito = await ver(dos.id);
    expect(aCredito.seCorrige).toHaveProperty('no');
    expect(aCredito.seDevuelve).toHaveProperty('no');
    expect(await intenta(aCredito, { todo: true })).toMatchObject(regla('TRANSICION_INVALIDA'));
  });
});

describe('deshacer una devolución', () => {
  it('vuelve a estar cobrada como antes, y se queda escrito que se deshizo', async () => {
    const antes = await vendida();
    const { operacionId, deshacer: hasta } = await devolver(antes, { todo: true });
    expect(hasta).toHaveProperty('sinPinHasta');
    await deshacer(operacionId);
    const venta = await ver(antes.cuenta.id);
    expect(venta.cuenta.estado).toBe('pagada');
    expect(venta.porDevolver).toEqual(antes.porDevolver);
    expect(venta.regresaPor).toEqual(antes.regresaPor);
    expect(venta.historia.map(({ que }) => que)).toEqual(['cobro', 'devolucion', 'deshecho']);
    const caja = await cajaConCorte(s);
    expect(caja.corte).toMatchObject({ esperadoCentavos: FONDO + CONSUMO + PROPINA, cuentasCanceladas: 0 });
    expect(caja.propinaPorEntregarCentavos).toBe(PROPINA);
    expect((await cajero().intenta(deshacerOperacion, { operacionId })).ok).toBe(false);
  });

  it('sola, dos minutos y quien la hizo; después o si fue otro, con PIN', async () => {
    const antes = await vendida();
    const { operacionId } = await devolver(antes, { renglones: [unas(antes, 'Agua')] });
    const tarde = { ahora: new Date(Date.now() + 3 * 60_000) };
    expect((await cajero(tarde).intenta(deshacerOperacion, { operacionId })).ok).toBe(false);
    expect((await s.como('Mesera').intenta(deshacerOperacion, { operacionId })).ok).toBe(false);
    expect(await s.como('Almacenista', GERENCIA).intenta(deshacerOperacion, { operacionId })).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    await deshacer(operacionId, { ...tarde, ...GERENCIA });
    expect(await debeHaber(s)).toBe(FONDO + CONSUMO + PROPINA);
  });

  it('sólo la última, y no si ya se cortó o ya se regresó en la terminal', async () => {
    const antes = await vendida([
      { metodo: 'efectivo', montoCentavos: 10_000 },
      { metodo: 'tarjeta', montoCentavos: CONSUMO - 10_000 },
    ]);
    const primera = await devolver(antes, { renglones: [unas(antes, 'Agua')] });
    const segunda = await devolver(primera.venta, { renglones: [unas(antes, 'Tacos')] });
    const { historia } = segunda.venta;
    expect(historia.map((paso) => paso.deshacer !== null)).toEqual([false, false, false, true]);
    expect((await cajero().intenta(deshacerOperacion, { operacionId: primera.operacionId })).ok).toBe(false);
    await cajero().hace(terminalRegresada, { operacionId: segunda.operacionId });
    expect((await cajero().intenta(deshacerOperacion, { operacionId: segunda.operacionId })).ok).toBe(false);
  });

  it('con su corte hecho ya no', async () => {
    const antes = await vendida();
    const { operacionId } = await devolver(antes, { renglones: [unas(antes, 'Agua')] });
    await cortar();
    expect((await cajero(GERENCIA).intenta(deshacerOperacion, { operacionId })).ok).toBe(false);
  });
});

describe('la tarjeta de cliente frecuente que la sumó', () => {
  const PUNTOS = { como: 'puntos', puntos: { porCada: 1_200, da: 1, premios: DE_FABRICA.puntos.premios } } as const;
  let tarjeta: string;
  beforeEach(async () => {
    ({ id: tarjeta } = await ponerTarjeta(s));
  });
  const sumarla = (cuentaId: string, aCual = tarjeta) => cajero().intenta(sumar, { tarjeta: aCual, cuentaId });
  const todos = () =>
    obtenerDb().selectFrom('fidelidad_movimientos').selectAll().where('tarjeta_id', '=', tarjeta).orderBy('orden').execute();
  const saldo = async () => suma((await todos()).map(({ cuanto }) => cuanto));

  it('la visita sólo se quita si se devolvió todo; al deshacerlo regresa, una sola vez', async () => {
    await encender(s);
    const antes = await vendida();
    await sumarla(antes.cuenta.id);
    const { venta } = await devolver(antes, { renglones: [unas(antes, 'Agua')] });
    expect(await saldo()).toBe(1);
    const { operacionId } = await devolver(venta, { todo: true });
    expect(await saldo()).toBe(0);
    await deshacer(operacionId);
    expect(await cajero().intenta(deshacerOperacion, { operacionId })).toMatchObject({ ok: false });
    expect((await todos()).map(({ que, cuanto }) => [que, cuanto])).toEqual([['visita', 1], ['regresa', -1], ['visita', 1]]);
    // Sigue siendo de la misma tarjeta: en otra ya no suma.
    const otra = await ponerTarjeta(s);
    expect(await sumarla(antes.cuenta.id, otra.id)).toMatchObject(noPorque('cuenta-usada'));
  });

  it('vuelve con el día en que se sumó, aunque se deshaga otro día', async () => {
    await encender(s);
    const antes = await vendida();
    await sumarla(antes.cuenta.id);
    const { operacionId } = await devolver(antes, { todo: true });
    await cajero({ ...GERENCIA, ahora: new Date(Date.now() + 2 * 24 * 3_600_000) }).hace(deshacerOperacion, { operacionId });
    const [sumo, , vuelve] = await todos();
    expect(vuelve).toMatchObject({ que: 'visita', dia: sumo?.dia });
  });

  it('quedan los puntos que daría lo que queda cobrado; deshacer regresa los mismos', async () => {
    await encender(s, PUNTOS);
    const antes = await vendida();
    await sumarla(antes.cuenta.id);
    const puntosDe = (centavos: number) => Math.floor(centavos / 1_200);
    const TODOS = puntosDe(CONSUMO);
    expect(await saldo()).toBe(TODOS);
    const una = await devolver(antes, { renglones: [unas(antes, 'Agua')] });
    expect(await saldo()).toBe(puntosDe(CONSUMO - AGUA));
    const dos = await devolver(una.venta, { renglones: [unas(antes, 'Agua')] });
    expect(await saldo()).toBe(puntosDe(TACOS));
    const propina = await devolver(dos.venta, { propinaCentavos: 1_000 });
    expect(await saldo()).toBe(puntosDe(TACOS));
    const todo = await devolver(propina.venta, { todo: true });
    expect(await saldo()).toBe(0);

    await deshacer(todo.operacionId);
    expect(await saldo()).toBe(puntosDe(TACOS));
    await deshacer(propina.operacionId);
    await deshacer(dos.operacionId);
    expect(await saldo()).toBe(puntosDe(CONSUMO - AGUA));
    await deshacer(una.operacionId);
    expect(await saldo()).toBe(TODOS);
    // Y al cancelar el cobro ya con una parte devuelta, no queda debiendo ni le sobra.
    await devolver(await ver(antes.cuenta.id), { renglones: [unas(antes, 'Agua')] });
    await cajero(GERENCIA).hace(cancelarCobro, { cuentaId: antes.cuenta.id, motivo: 'Se cobró mal' });
    expect(await saldo()).toBe(0);
  });

  it.each([
    ['los puntos', { ...PUNTOS, puntos: { ...PUNTOS.puntos, porCada: 20_000, da: 10 } }, 10, 1],
    ['la visita', { visitas: { cuantas: 3, minimo: 20_000, premios: [{ id: 'uno', nombre: 'Café', en: 1, costo: 1_000 }, { id: 'tres', nombre: 'Postre', en: 3, costo: 2_000 }] } }, 1, 2],
  ])('si lo que queda ya no alcanza se quitan %s, con el premio que dio; al deshacerlo vuelve una sola vez', async (_, cambios, valia, contrarios) => {
    await encender(s, cambios);
    const antes = await vendida();
    await sumarla(antes.cuenta.id);
    expect(await saldo()).toBe(valia);
    const { operacionId } = await devolver(antes, { renglones: [unas(antes, 'Tacos')] });
    expect(await saldo()).toBe(0);
    expect((await todos()).filter(({ que }) => que === 'regresa')).toHaveLength(contrarios);
    await deshacer(operacionId);
    expect(await saldo()).toBe(valia);
    expect((await sumarla(antes.cuenta.id)).ok).toBe(false);
  });

  it('la que se suma ya con una parte devuelta suma lo que queda, y al deshacer esa devolución le toca lo de toda la cuenta', async () => {
    await encender(s, PUNTOS);
    const antes = await vendida();
    const { operacionId } = await devolver(antes, { renglones: [unas(antes, 'Agua')] });
    await sumarla(antes.cuenta.id);
    expect(await saldo()).toBe(Math.floor((CONSUMO - AGUA) / 1_200));
    await deshacer(operacionId);
    expect(await saldo()).toBe(Math.floor(CONSUMO / 1_200));
    // Y si se vuelve a devolver, baja otra vez a lo mismo.
    await devolver(await ver(antes.cuenta.id), { renglones: [unas(antes, 'Agua')] });
    expect(await saldo()).toBe(Math.floor((CONSUMO - AGUA) / 1_200));
  });

  it('lo que quitó el personal no regresa solo, y lo que se perdió por una parte no se quita dos veces', async () => {
    await encender(s, PUNTOS);
    const antes = await vendida();
    await sumarla(antes.cuenta.id);
    const { operacionId } = await devolver(antes, { renglones: [unas(antes, 'Tacos')] });
    const [primero] = await todos();
    await s.como('Gerente').hace(deshacerDeTarjeta, { movimiento: primero?.id ?? '' });
    expect(await saldo()).toBe(0);
    await deshacer(operacionId);
    expect(await saldo()).toBe(0);
  });

  it('con las tarjetas apagadas también se pone al día, y gerencia lo ve como algo que se regresó', async () => {
    await encender(s, PUNTOS);
    const antes = await vendida();
    await sumarla(antes.cuenta.id);
    await encender(s, { ...PUNTOS, encendido: false });
    const { operacionId, venta } = await devolver(antes, { renglones: [unas(antes, 'Agua')] });
    const { renglones } = await s.como('Gerente').hace(verRegistro, { desde: null });
    expect(renglones[0]).toMatchObject({ que: 'regresa', cuanto: Math.floor((CONSUMO - AGUA) / 1_200) - Math.floor(CONSUMO / 1_200), cuentaId: antes.cuenta.id });
    const todo = await devolver(venta, { todo: true });
    await deshacer(todo.operacionId);
    await deshacer(operacionId);
    expect(await saldo()).toBe(Math.floor(CONSUMO / 1_200));
  });
});

describe('lo que se regresa sin ninguna caja abierta', () => {
  const CON_TARJETA: Pago[] = [{ metodo: 'tarjeta', montoCentavos: CONSUMO, propinaCentavos: PROPINA }];
  beforeEach(async () => {
    await obtenerDb().updateTable('sucursales').set({ cajas_simultaneas: 2 }).where('id', '=', s.negocio.sucursalId).execute();
  });
  const abre = async (aparato: 'caja' | 'barra' = 'caja') =>
    (await cajero({ aparato }).hace(abrirCaja, { fondoCentavos: FONDO })).cajaId;
  const cierra = (cajaId: string) =>
    s.como('Gerente').hace(cerrarCaja, { cajaId, contadoCentavos: FONDO, fondoDeMananaCentavos: FONDO });
  const loSuyo = async (cajaId: string) => {
    const { corte, devueltos } = await cajaConCorte(s, cajaId);
    return { venta: corte.ventaCentavos, propina: corte.propinaCentavos, cajon: corte.esperadoCentavos, devueltos };
  };
  const NADA_SALIO = { venta: 0, propina: 0, cajon: FONDO, devueltos: [] };
  const sinCaja = async (pide: (venta: VentaEntera) => Pide = () => ({ todo: true })) => {
    const antes = await vendida(CON_TARJETA);
    const { id: dondeSeCobro } = await cajaConCorte(s);
    await cortar();
    return { ...(await devolver(antes, pide(antes))), venta: antes, dondeSeCobro };
  };

  it('sale una vez, en el primer corte que se cierra después, marcado y sin tocar el efectivo', async () => {
    const { venta, operacionId, dondeSeCobro } = await sinCaja();
    const yaFirmado = { venta: CONSUMO, propina: PROPINA, cajon: FONDO, devueltos: [] };
    expect(await loSuyo(dondeSeCobro)).toEqual(yaFirmado);
    const [una, otra] = [await abre(), await abre('barra')];
    const salio = {
      venta: -CONSUMO,
      propina: -PROPINA,
      cajon: FONDO,
      devueltos: [{ cuentaId: venta.cuenta.id, sinCaja: true, montoCentavos: CONSUMO, propinaCentavos: PROPINA, metodos: ['tarjeta'] }],
    };
    // Mientras, se ve en las dos.
    expect(await loSuyo(una)).toMatchObject(salio);
    expect(await loSuyo(otra)).toMatchObject(salio);
    await cierra(otra);
    expect(await loSuyo(otra)).toMatchObject(salio);
    expect(await loSuyo(una)).toEqual(NADA_SALIO);
    await cierra(una);
    expect(await loSuyo(await abre())).toEqual(NADA_SALIO);
    expect([await loSuyo(una), await loSuyo(otra), await loSuyo(dondeSeCobro)]).toMatchObject([NADA_SALIO, salio, yaFirmado]);
    // Los cortes de ese día, juntos, dicen lo que quedó vendido.
    expect(await s.como('Gerente').hace(verDia, {})).toMatchObject({ ventaCentavos: 0, propinaCentavos: 0 });
    expect(await cajero().intenta(deshacerOperacion, { operacionId })).toMatchObject({ ok: false });
    expect((await ver(venta.cuenta.id)).historia.at(-1)?.deshacer).toHaveProperty('no');
  });

  it('deshecho antes de ese corte, aunque sea otro día, no sale en ninguno', async () => {
    const { venta, operacionId } = await sinCaja((antes) => ({ renglones: [unas(antes, 'Agua')] }));
    const caja = await abre();
    expect((await loSuyo(caja)).devueltos).toHaveLength(1);
    await cajero({ ...GERENCIA, ahora: new Date(Date.now() + 2 * 24 * 3_600_000) }).hace(deshacerOperacion, { operacionId });
    expect(await loSuyo(caja)).toEqual(NADA_SALIO);
    expect((await ver(venta.cuenta.id)).cuenta.estado).toBe('pagada');
  });

  it('el corte y quien lo deshace, a la vez: sale o se deshace, nunca las dos', async () => {
    const { venta, operacionId } = await sinCaja();
    const caja = await abre();
    const [, deshecho] = await Promise.all([cierra(caja), cajero().intenta(deshacerOperacion, { operacionId })]);
    const { estado } = (await ver(venta.cuenta.id)).cuenta;
    expect([estado, (await loSuyo(caja)).venta]).toEqual(deshecho.ok ? ['pagada', 0] : ['reembolsada', -CONSUMO]);
  });

  it('si el corte va primero, quien lo deshace espera a que se firme y ya no puede', async () => {
    const { venta, operacionId, dondeSeCobro } = await sinCaja();
    const { organizacionId, sucursalId } = s.negocio;
    const deshace = await conTransaccion(async (tx) => {
      await repoDevoluciones.anotarCorte(tx, { organizacionId, sucursalId }, dondeSeCobro);
      const pedido = cajero().intenta(deshacerOperacion, { operacionId });
      await new Promise((sigue) => setTimeout(sigue, 400));
      return { pedido };
    });
    expect(await deshace.pedido).toMatchObject({ ok: false });
    expect((await ver(venta.cuenta.id)).cuenta.estado).toBe('reembolsada');
  });
});

describe('con el IVA aparte', () => {
  it('se regresa con su IVA, y al acabar no queda ni un centavo en el corte', async () => {
    const valores = JSON.stringify({ impuesto: { puntosBase: 1600, incluidoEnPrecio: false } });
    await obtenerDb()
      .insertInto('configuracion')
      .values({ organizacion_id: s.negocio.organizacionId, valores })
      .onConflict((ya) => ya.column('organizacion_id').doUpdateSet({ valores }))
      .execute();
    const { id, totalCentavos, impuestosCentavos } = await atender(s, 1, [['Agua', 2], ['Tacos']]);
    expect(impuestosCentavos).toBeGreaterThan(0);
    const pagos: Pago[] = [{ metodo: 'efectivo', montoCentavos: totalCentavos }];
    await cajero().hace(cobrar, { cuentaId: id, totalCentavos, pagos });
    const antes = await ver(id);
    expect(suma(antes.porDevolver.map((uno) => uno.importeCentavos))).toBe(totalCentavos);
    const { venta, salio } = await devolver(antes, { renglones: [unas(antes, 'Tacos')] });
    const regreso = salio[0]?.centavos ?? 0;
    expect(regreso).toBeGreaterThan(TACOS);
    const [tasa] = (await cajaConCorte(s)).corte.iva;
    expect(tasa?.ventaCentavos).toBe(totalCentavos - regreso);
    expect(Math.abs((tasa?.impuestosCentavos ?? 0) - Math.round(2 * AGUA * 0.16))).toBeLessThanOrEqual(1);
    await devolver(venta, { renglones: [unas(antes, 'Agua', 2)] });
    const { corte } = await cajaConCorte(s);
    expect(suma(corte.iva.map((una) => una.impuestosCentavos))).toBe(0);
    expect(corte).toMatchObject({ ventaCentavos: 0, esperadoCentavos: FONDO });
  });
});

describe('con cancelar el ticket desde la cuenta', () => {
  it('lo que ya se devolvió en parte no sale otra vez', async () => {
    const antes = await vendida();
    await devolver(antes, { renglones: [unas(antes, 'Agua')], propinaCentavos: 1_000 });
    await cajero(GERENCIA).hace(cancelarCobro, { cuentaId: antes.cuenta.id, motivo: 'Ya no quiso' });
    expect(await debeHaber(s)).toBe(FONDO);
    const venta = await ver(antes.cuenta.id);
    expect(venta.cuenta.estado).toBe('reembolsada');
    expect(venta.historia.map(({ que }) => que)).toEqual(['cobro', 'devolucion', 'devolucion']);
    const { corte } = await cajaConCorte(s);
    expect(corte).toMatchObject({ ventaCentavos: 0, propinaCentavos: 0, cuentasCanceladas: 1 });
  });
});
