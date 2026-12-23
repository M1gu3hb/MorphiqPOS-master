import { describe, expect, it } from 'vitest';

import { CERO, centavos } from '../dinero/index.ts';
import { calcularTotales, repartirDescuento, repartirPagos, type PagoEntrante } from '../venta/index.ts';
import { cancelarCobro } from './cancelar-cobro.ts';
import { cerrarCaja } from './cierre.ts';
import { calcularCorte, type Corte, type DatosDelCorte, type PagoEnCaja } from './corte.ts';
import { exigirCajaDeHoy } from './estado.ts';
import { prepararEntregaDePropina, prepararMovimiento, type MovimientoDeCaja } from './movimientos.ts';

/** La venta y el corte juntos: lo que se cobra en las mesas tiene que salir en el corte, al centavo. */

const falla = (codigo: string) => expect.objectContaining({ name: 'ErrorDominio', codigo }) as Error;
const FONDO = 200_000n;

/** Cobra una cuenta de verdad: platillos, descuento, IVA incluido y sus formas de pago. */
function cobrar(ordenId: string, precios: readonly bigint[], descuento: bigint, pagos: readonly PagoEntrante[]) {
  const rebajas = repartirDescuento(descuento, precios);
  const { totalCentavos } = calcularTotales(
    precios.map((p, i) => ({ subtotalCentavos: centavos(p), descuentoCentavos: rebajas[i] ?? CERO })),
    { tasaPuntosBase: 1_600, incluidoEnPrecio: true },
  );
  const validados = repartirPagos(pagos, totalCentavos);
  const cobros: readonly PagoEnCaja[] = validados.map((p) => ({ ordenId, ...p }));
  /** Lo que de verdad quedó en el cajón: el billete que entró menos el cambio que salió. */
  const billetes = validados.reduce((t, p) => t + (p.recibidoCentavos ?? 0n) - p.cambioCentavos, 0n);
  return { totalCentavos, cobros, billetes };
}

const corte = (datos: Partial<DatosDelCorte>): Corte =>
  calcularCorte({ fondoCentavos: FONDO, cobros: [], devoluciones: [], movimientos: [], ...datos });
const enBilletes = (pagos: readonly PagoEnCaja[]) =>
  pagos.filter((p) => p.metodo === 'efectivo').reduce((t, p) => t + p.montoCentavos + p.propinaCentavos, 0n);

/** $333.35 con $33.34 de descuento, mitad en efectivo y mitad con tarjeta, con propina en las dos. */
const mixta = () =>
  cobrar('MIXTA', [12_345n, 9_990n, 11_000n], 3_334n, [
    { metodo: 'efectivo', montoCentavos: 10_001n, propinaCentavos: 1_500n, recibidoCentavos: 20_000n },
    { metodo: 'tarjeta', montoCentavos: 20_000n, propinaCentavos: 3_000n },
  ]);

describe('la venta y el corte, juntos', () => {
  it('pago mixto, propina y descuento a la vez: el corte da lo mismo que el ticket y que el cajón', () => {
    const { totalCentavos, cobros, billetes } = mixta();
    const c = corte({ cobros });
    expect(totalCentavos).toBe(30_001n);
    expect(c.ventaCentavos).toBe(totalCentavos);
    expect(c.propinaCentavos).toBe(4_500n);
    expect(c.esperadoCentavos).toBe(FONDO + billetes);
    expect(c.esperadoCentavos).toBe(211_501n);
    expect(c.cuentasCobradas).toBe(1);
  });

  it('la cuenta con tarjeta y la propina en billete: el billete está en el cajón', () => {
    const { cobros, billetes } = cobrar('A', [50_000n], 0n, [
      { metodo: 'tarjeta', montoCentavos: 50_000n },
      { metodo: 'efectivo', montoCentavos: 0n, propinaCentavos: 5_000n, recibidoCentavos: 5_000n },
    ]);
    const c = corte({ cobros });
    expect(billetes).toBe(5_000n);
    expect(c.esperadoCentavos).toBe(FONDO + 5_000n);
    expect(c.formasDePago.map((f) => f.ventaCentavos)).toEqual([0n, 50_000n, 0n]);
  });

  it('la propina con tarjeta se entrega en billetes: el cajón baja y las ventas no', () => {
    const { cobros } = mixta();
    const antes = corte({ cobros });
    const entrega = prepararEntregaDePropina(
      4_500n,
      { cobradaCentavos: antes.propinaCentavos, entregadaCentavos: 0n },
      antes.esperadoCentavos,
    );
    const despues = corte({ cobros, movimientos: [entrega] });
    expect(despues.esperadoCentavos).toBe(antes.esperadoCentavos - 4_500n);
    expect(despues.formasDePago).toEqual(antes.formasDePago);
  });

  it('cancelar después de cobrar deja el corte como si no se hubiera cobrado, y se ve que se canceló', () => {
    const { cobros, totalCentavos } = mixta();
    const otra = cobrar('OTRA', [8_000n], 0n, [
      { metodo: 'efectivo', montoCentavos: 8_000n, recibidoCentavos: 10_000n },
    ]);
    const cobrado = [...cobros, ...otra.cobros];
    const devoluciones = cancelarCobro(
      { pagos: cobros, cobradoCentavos: totalCentavos, yaCancelada: false, motivo: 'Cobro duplicado' },
      corte({ cobros: cobrado }).esperadoCentavos,
    );
    const c = corte({ cobros: cobrado, devoluciones });
    expect(c.esperadoCentavos).toBe(corte({ cobros: otra.cobros }).esperadoCentavos);
    expect([c.ventaCentavos, c.propinaCentavos]).toEqual([8_000n, 0n]);
    expect([c.cuentasCobradas, c.cuentasCanceladas]).toEqual([2, 1]);
    expect(c.formasDePago.reduce((t, f) => t + f.devueltoCentavos, 0n)).toBe(totalCentavos + 4_500n);
  });

  it('cancelar dos veces no saca el dinero dos veces', () => {
    const { totalCentavos: cobradoCentavos } = mixta();
    const otraVez = { pagos: [], cobradoCentavos, yaCancelada: true, motivo: 'Cobro duplicado' };
    expect(cancelarCobro(otraVez, 0n)).toEqual([]);
  });

  it('cancelar pide motivo y los billetes en el cajón; en ceros no devuelve nada', () => {
    const { cobros, billetes } = mixta();
    const cancelar = (motivo: string, pagos: readonly PagoEnCaja[], enCajon: bigint) => () =>
      cancelarCobro(
        {
          pagos,
          cobradoCentavos: pagos.reduce((suma, pago) => suma + pago.montoCentavos, 0n),
          yaCancelada: false,
          motivo,
        },
        enCajon,
      );
    expect(cancelar('  ', cobros, FONDO)).toThrow(falla('MOTIVO_OBLIGATORIO'));
    expect(cancelar('Cobro duplicado', [], 0n)()).toEqual([]);
    expect(cancelar('Cobro duplicado', cobros, billetes - 1n)).toThrow(falla('EFECTIVO_INSUFICIENTE'));
    expect(cancelar('Cobro duplicado', cobros, billetes)()).toHaveLength(2);
    // La de tarjeta no necesita billetes: se devuelve en la terminal.
    expect(cancelar('Cobro duplicado', cobros.slice(1), 0n)()).toHaveLength(1);
  });

  it('una que dice cobrada y no tiene pagos no se cancela: nadie sabe qué devolver', () => {
    const cancelar = (cobradoCentavos: bigint) => () =>
      cancelarCobro({ pagos: [], cobradoCentavos, yaCancelada: false, motivo: 'Cobro duplicado' }, FONDO);
    expect(cancelar(1n)).toThrow(falla('TRANSICION_INVALIDA'));
    expect(cancelar(0n)()).toEqual([]);
  });

  it('una venta de ayer que se cancela hoy no cambia el corte de ayer: se resta en la caja de hoy', () => {
    const { cobros, billetes, totalCentavos: cobradoCentavos } = mixta();
    const ayer = corte({ cobros });
    const devoluciones = cancelarCobro(
      { pagos: cobros, cobradoCentavos, yaCancelada: false, motivo: 'Reclamo' },
      FONDO,
    );
    const hoy = corte({ devoluciones });
    expect(corte({ cobros })).toEqual(ayer);
    expect(hoy.esperadoCentavos).toBe(FONDO - billetes);
    expect(hoy.ventaCentavos).toBe(-ayer.ventaCentavos);
    // Los dos días juntos: no se vendió nada y no sobra ni falta.
    expect(ayer.esperadoCentavos + hoy.esperadoCentavos).toBe(2n * FONDO);
  });

  it('la caja de ayer ya no cobra, pero sí hace su corte con todo lo suyo', () => {
    const caja = { nombre: 'Caja 1', abiertaEn: new Date('2026-12-21T19:00:00Z'), cerradaEn: null };
    const hoy = new Date('2026-12-22T19:00:00Z');
    expect(() => exigirCajaDeHoy(caja, hoy)).toThrow(falla('CAJA_PENDIENTE_DE_CORTE'));
    const { esperadoCentavos } = corte({ cobros: mixta().cobros });
    const cierre = cerrarCaja(esperadoCentavos, { contadoCentavos: esperadoCentavos }, FONDO);
    expect(cierre.diferenciaCentavos).toBe(0n);
  });

  it('una cuenta toda de cortesía cierra sin pagos y no mueve el corte', () => {
    const { totalCentavos, cobros } = cobrar('GRATIS', [9_000n], 9_000n, []);
    expect(totalCentavos).toBe(0n);
    expect(corte({ cobros }).esperadoCentavos).toBe(FONDO);
  });
});

/** Números al azar pero siempre los mismos: si algo falla, falla igual la próxima vez. */
function azar(semilla: number) {
  let s = semilla;
  return (hasta: number) => {
    s = (s * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((s / 2_147_483_648) * hasta);
  };
}

describe('turnos al azar', () => {
  it('el corte sale de los pagos y coincide con el cajón, billete por billete', () => {
    const n = azar(20_261_222);
    for (let turno = 0; turno < 200; turno += 1) {
      let cajon = FONDO;
      const cobros: PagoEnCaja[] = [];
      const devoluciones: PagoEnCaja[] = [];
      const movimientos: MovimientoDeCaja[] = [];
      let vendido = 0n;
      let propinas = 0n;
      for (let i = 0; i < 12; i += 1) {
        const precios = Array.from({ length: 1 + n(5) }, () => BigInt(100 + n(40_000)));
        const suma = precios.reduce((t, p) => t + p, 0n);
        const descuento = n(3) === 0 ? (suma * BigInt(n(30))) / 100n : 0n;
        const total = suma - descuento;
        const enEfectivo = [0n, total, (total * BigInt(n(101))) / 100n][n(3)] ?? 0n;
        const propina = [BigInt(n(5_000)), BigInt(n(5_000))] as const;
        const pagos: PagoEntrante[] = [
          {
            metodo: 'efectivo' as const,
            montoCentavos: enEfectivo,
            propinaCentavos: propina[0],
            recibidoCentavos: enEfectivo + propina[0] + BigInt(n(20_000)),
          },
          {
            metodo: n(2) === 0 ? ('tarjeta' as const) : ('transferencia' as const),
            montoCentavos: total - enEfectivo,
            propinaCentavos: propina[1],
          },
        ].filter((p) => p.montoCentavos + p.propinaCentavos > 0n);
        const cuenta = cobrar(`${String(turno)}-${String(i)}`, precios, descuento, pagos);
        cobros.push(...cuenta.cobros);
        cajon += cuenta.billetes;
        if (n(5) === 0) {
          const devuelto = cancelarCobro(
            { pagos: cuenta.cobros, cobradoCentavos: total, yaCancelada: false, motivo: 'Al azar' },
            cajon,
          );
          devoluciones.push(...devuelto);
          cajon -= enBilletes(devuelto);
        } else {
          vendido += total;
          propinas += propina[0] + propina[1];
        }
        if (n(4) === 0) {
          const salida = prepararMovimiento(
            { tipo: 'gasto', montoCentavos: 1 + n(20_000), motivo: 'Al azar' },
            cajon,
          );
          movimientos.push(salida);
          cajon += salida.montoCentavos;
        }
      }
      const c = corte({ cobros, devoluciones, movimientos });
      expect(c.esperadoCentavos).toBe(cajon);
      expect(c.ventaCentavos).toBe(vendido);
      expect(c.propinaCentavos).toBe(propinas);
      expect(c.formasDePago.reduce((t, f) => t + f.totalCentavos, 0n)).toBe(vendido + propinas);
    }
  });
});
