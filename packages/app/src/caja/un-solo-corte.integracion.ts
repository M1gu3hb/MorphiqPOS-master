import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { cancelarRenglon } from '../orden/cancelar.ts';
import { atender } from '../pruebas/atender.ts';
import { cajaConCorte } from '../pruebas/caja.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { dividirCuenta } from '../venta/dividir.ts';
import { abrirCaja } from './abrir.ts';
import { cerrarCaja } from './cerrar.ts';

/** Lo que se cancela, cobrado o no, sale en un solo corte: sumados los cortes, da lo que pasó. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
  await obtenerDb()
    .updateTable('sucursales')
    .set({ cajas_simultaneas: 3 })
    .where('id', '=', s.negocio.sucursalId)
    .execute();
});
afterAll(cerrarDb);

const FONDO = 100_000;
/** El cajero cobra en la caja del mostrador y la gerencia en la del piso. */
const enCaja = (quien: 'Cajero' | 'Gerente') =>
  s.como(quien, { aparato: quien === 'Cajero' ? 'caja' : 'piso', autoriza: 'Gerente' });
const abrir = async (quien: 'Cajero' | 'Gerente') =>
  (await enCaja(quien).hace(abrirCaja, { fondoCentavos: FONDO })).cajaId;
const cobrarla = (quien: 'Cajero' | 'Gerente', cuentaId: string, total: number, propina = 0) =>
  enCaja(quien).hace(cobrar, {
    cuentaId,
    totalCentavos: total,
    pagos: [{ metodo: 'efectivo', montoCentavos: total, propinaCentavos: propina }],
  });
const cancelarla = (quien: 'Cajero' | 'Gerente', cuentaId: string) =>
  enCaja(quien).hace(cancelarCobro, { cuentaId, motivo: 'Se cobró a otra mesa' });
const verLa = (cajaId: string) => cajaConCorte(s, cajaId);
/** Cuenta lo que debe haber y cierra. */
const cerrar = async (cajaId: string) => {
  const { corte } = await verLa(cajaId);
  const { caja } = await s.como('Gerente').hace(cerrarCaja, {
    cajaId,
    contadoCentavos: corte.esperadoCentavos,
    fondoDeMananaCentavos: 0,
  });
  return caja;
};
const quitar = async (quien: Quien, cuenta: Awaited<ReturnType<typeof atender>>, cual = 0) => {
  await s.como(quien, { autoriza: 'Gerente' }).hace(cancelarRenglon, {
    cuentaId: cuenta.id,
    lineaId: cuenta.renglones[cual]?.id ?? '',
    motivo: 'Salió frío',
  });
};
const SOPA = 9_633;
const TACOS = 17_201;

describe('cancelar un ticket ya cobrado', () => {
  it('de otro turno: sale del turno que lo devuelve, y el corte de antes no cambia', async () => {
    const turnoA = await abrir('Cajero');
    const deA = await atender(s, 1, [['Sopa']]);
    await cobrarla('Cajero', deA.id, SOPA, 1_000);
    const corteA = await cerrar(turnoA);

    expect(corteA.cuentas).toMatchObject([{ cancelada: false, devoluciones: [] }]);

    const turnoB = await abrir('Cajero');
    const deB = await atender(s, 2, [['Tacos']]);
    await cobrarla('Cajero', deB.id, TACOS, 2_000);
    await cancelarla('Cajero', deA.id);
    // Con el turno B abierto todavía no hay folio que decir.
    expect((await verLa(turnoA)).cuentas[0]?.devoluciones[0]?.en).toEqual({
      cajaId: turnoB,
      nombre: 'Caja 1',
      folio: null,
      esEste: false,
    });
    await cancelarla('Cajero', deB.id);
    const corteB = await cerrar(turnoB);

    expect(corteA.corte).toMatchObject({
      ventaCentavos: SOPA,
      propinaCentavos: 1_000,
      cuentasCobradas: 1,
      cuentasCanceladas: 0,
      esperadoCentavos: FONDO + SOPA + 1_000,
    });
    expect(corteB.corte).toMatchObject({
      ventaCentavos: -SOPA,
      propinaCentavos: -1_000,
      cuentasCobradas: 1,
      cuentasCanceladas: 2,
      // Abrió con la propina de A guardada: es la misma que ahora se devuelve.
      esperadoCentavos: FONDO + 1_000 - SOPA - 1_000,
      formasDePago: [
        { metodo: 'efectivo', devueltoCentavos: SOPA + TACOS + 3_000 },
        { devueltoCentavos: 0 },
        { devueltoCentavos: 0 },
      ],
    });
    // El de antes, igual que cuando se imprimió.
    const despues = await verLa(turnoA);
    expect(despues.corte).toEqual(corteA.corte);
    expect(despues.cierre).toEqual(corteA.cierre);
    expect(despues.cancelaciones).toEqual(corteA.cancelaciones);
    expect([corteA, corteB].reduce((suma, uno) => suma + (uno.corte?.ventaCentavos ?? NaN), 0)).toBe(0);

    // En A se lee que se devolvió después, en otro turno, y en cuál.
    const enB = { cajaId: turnoB, nombre: 'Caja 1', folio: corteB.cierre?.folio };
    const enA = { cajaId: turnoA, nombre: 'Caja 1', folio: corteA.cierre?.folio };
    expect(enA.folio).not.toBe(enB.folio);
    expect(despues.cuentas).toMatchObject([
      {
        cuentaId: deA.id,
        cancelada: true,
        devoluciones: [
          { montoCentavos: SOPA, propinaCentavos: 1_000, en: { ...enB, esEste: false } },
        ],
      },
    ]);
    expect(despues.devueltos).toEqual([]);
    // Y en B, de qué tickets fue lo devuelto: también el que ni siquiera se cobró ahí.
    expect(corteB.cuentas).toMatchObject([
      { cuentaId: deB.id, cancelada: true, devoluciones: [{ en: { ...enB, esEste: true } }] },
    ]);
    expect(corteB.devueltos).toMatchObject([
      { cuentaId: deB.id, mesa: 2, montoCentavos: TACOS, cobradoEn: { ...enB, esEste: true } },
      {
        cuentaId: deA.id,
        folio: corteA.cuentas[0]?.folio,
        mesa: 1,
        montoCentavos: SOPA,
        propinaCentavos: 1_000,
        metodos: ['efectivo'],
        cobradoEn: { ...enA, esEste: false },
      },
    ]);
    const devuelto = corteB.devueltos.reduce((n, t) => n + t.montoCentavos + t.propinaCentavos, 0);
    expect(devuelto).toBe(corteB.corte?.formasDePago[0]?.devueltoCentavos);
  });

  it('cobrado, cancelado y vuelto a cobrar: cada devolución dice la suya', async () => {
    const mostrador = await abrir('Cajero');
    const piso = await abrir('Gerente');
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const { partes } = await enCaja('Cajero').hace(dividirCuenta, { cuentaId, personas: 2 });
    const parte = partes[0]?.totalCentavos ?? 0;
    await enCaja('Cajero').hace(cobrar, {
      cuentaId,
      parte: 1,
      totalCentavos: parte,
      pagos: [{ metodo: 'tarjeta', montoCentavos: parte }],
    });
    await cancelarla('Cajero', cuentaId);
    await cobrarla('Cajero', cuentaId, SOPA);
    await cerrar(mostrador);
    await cancelarla('Gerente', cuentaId);

    const [enMostrador, enPiso] = [await verLa(mostrador), await verLa(piso)];
    expect(enMostrador.cuentas[0]).toMatchObject({
      cancelada: true,
      devoluciones: [
        { montoCentavos: SOPA, en: { cajaId: piso, nombre: 'Caja 2', esEste: false } },
        { montoCentavos: parte, en: { cajaId: mostrador, esEste: true } },
      ],
    });
    expect(enMostrador.devueltos).toMatchObject([{ montoCentavos: parte, metodos: ['tarjeta'] }]);
    expect(enPiso.cuentas).toEqual([]);
    expect(enPiso.devueltos).toMatchObject([
      { cuentaId, montoCentavos: SOPA, cobradoEn: { cajaId: mostrador, esEste: false } },
    ]);
  });

  it('con dos cajas abiertas: sale de la que lo cobró, no de la otra', async () => {
    const mostrador = await abrir('Cajero');
    const piso = await abrir('Gerente');
    const uno = await atender(s, 1, [['Sopa']]);
    const dos = await atender(s, 2, [['Tacos']]);
    await cobrarla('Cajero', uno.id, SOPA);
    await cobrarla('Gerente', dos.id, TACOS);
    const cancelar = { cuentaId: uno.id, motivo: 'Se cobró a otra mesa' };
    expect(await enCaja('Gerente').intenta(cancelarCobro, cancelar)).toMatchObject({
      error: { datos: { regla: 'CAJA_SIN_ELEGIR', cajaId: mostrador } },
    });
    await enCaja('Gerente').hace(cancelarCobro, { ...cancelar, cajaId: mostrador });
    await cancelarla('Gerente', dos.id);

    const cortes = [await cerrar(mostrador), await cerrar(piso)];
    const enCeros = { ventaCentavos: 0, cuentasCanceladas: 1, esperadoCentavos: FONDO };
    expect(cortes).toMatchObject([{ corte: enCeros }, { corte: enCeros }]);
    // Un ticket cancelado ya cobrado no es un platillo que se dejó de cobrar.
    expect(cortes.map((una) => una.cancelaciones.cuantas)).toEqual([0, 0]);
  });
});

describe('cancelar un platillo antes de cobrarlo', () => {
  const cuantas = async (...cajas: string[]) => {
    const vistas = await Promise.all(cajas.map(verLa));
    return vistas.map((una) => una.cancelaciones);
  };
  const nada = { cuantas: 0, importeCentavos: 0, perdidaCentavos: 0 };
  const deSopas = (n: number) => ({ ...nada, cuantas: n, importeCentavos: n * SOPA });

  it('en dos turnos seguidos, cada quien el suyo', async () => {
    const turnoA = await abrir('Cajero');
    const uno = await atender(s, 1, [['Sopa'], ['Tacos']]);
    await quitar('Mesera', uno);
    await cobrarla('Cajero', uno.id, TACOS);
    await cerrar(turnoA);
    const turnoB = await abrir('Cajero');
    const dos = await atender(s, 2, [['Sopa'], ['Sopa'], ['Tacos']]);
    await quitar('Mesera', dos, 0);
    await quitar('Cajero', dos, 1);
    await cobrarla('Cajero', dos.id, TACOS);
    await cerrar(turnoB);
    expect(await cuantas(turnoA, turnoB)).toEqual([deSopas(1), deSopas(2)]);
  });

  it('con dos cajas abiertas, la que cierra al final no repite lo de la otra', async () => {
    const mostrador = await abrir('Cajero');
    const piso = await abrir('Gerente');
    const uno = await atender(s, 1, [['Sopa'], ['Tacos']]);
    const dos = await atender(s, 2, [['Sopa'], ['Tacos']]);
    const tres = await atender(s, 3, [['Sopa']]);
    await quitar('Mesera', uno);
    await quitar('Mesera', dos);
    // Se fue sin pagar nada: no la cobró nadie.
    await quitar('Mesera', tres);
    await cobrarla('Cajero', uno.id, TACOS);
    await cobrarla('Gerente', dos.id, TACOS);
    const primero = await cerrar(mostrador);
    const alFinal = await cerrar(piso);
    expect([primero.cancelaciones, alFinal.cancelaciones]).toEqual([deSopas(1), deSopas(2)]);
    expect(await cuantas(mostrador, piso)).toEqual([deSopas(1), deSopas(2)]);
  });

  it('la de ayer espera su corte y la misma persona abrió la de hoy: sólo en la de hoy', async () => {
    const ayer = await abrir('Cajero');
    await obtenerDb()
      .updateTable('sesiones_caja')
      .set({ abierta_en: new Date(Date.now() - 36 * 3_600_000), dia_de_trabajo: '2020-01-01' })
      .where('id', '=', ayer)
      .execute();
    const hoy = await abrir('Cajero');
    const cuenta = await atender(s, 1, [['Sopa'], ['Tacos']]);
    await quitar('Cajero', cuenta);
    expect(await cuantas(ayer, hoy)).toEqual([nada, deSopas(1)]);
    await cerrar(ayer);
    expect(await cuantas(ayer, hoy)).toEqual([nada, deSopas(1)]);
    await cobrarla('Cajero', cuenta.id, TACOS);
    await cerrar(hoy);
    expect(await cuantas(ayer, hoy)).toEqual([nada, deSopas(1)]);
  });

  it('cobrada después en otro turno: se queda en el corte donde ya había salido', async () => {
    const mostrador = await abrir('Cajero');
    const cuenta = await atender(s, 1, [['Sopa'], ['Tacos']]);
    await quitar('Cajero', cuenta);
    const piso = await abrir('Gerente');
    const alCerrar = await cerrar(mostrador);
    expect(alCerrar.cancelaciones).toEqual(deSopas(1));
    await cobrarla('Gerente', cuenta.id, TACOS);
    expect(await cuantas(mostrador, piso)).toEqual([deSopas(1), nada]);
    await cerrar(piso);
    expect(await cuantas(mostrador, piso)).toEqual([deSopas(1), nada]);
  });
});
