import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { atender } from '../pruebas/atender.ts';
import { debeHaber } from '../pruebas/caja.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { abrirCaja } from './abrir.ts';
import { cerrarCaja, reabrirCaja } from './cerrar.ts';
import { verDia } from './dia.ts';
import { verCaja } from './ver.ts';

afterAll(cerrarDb);

/** El día es la suma de sus cortes: se cierra solo, con la última caja. */

const SOPA = 9_633;
const TACOS = 17_201;
let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
  await obtenerDb()
    .updateTable('sucursales')
    .set({ cajas_simultaneas: 2 })
    .where('id', '=', s.negocio.sucursalId)
    .execute();
});

const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const duena = (senas: OtrasSenas = {}) => s.como('Dueña', { aparato: 'barra', ...senas });
const FONDO = { fondoCentavos: 50_000 };
const pagos = (montoCentavos: number, metodo: 'efectivo' | 'tarjeta' = 'efectivo', propinaCentavos = 0) => [
  { metodo, montoCentavos, propinaCentavos },
];
const cerrar = async (quien: ReturnType<typeof cajero>, cajaId: string, deMas = 0) =>
  quien.hace(cerrarCaja, {
    cajaId,
    contadoCentavos: (await debeHaber(s, cajaId)) + deMas,
    fondoDeMananaCentavos: 50_000,
    motivo: 'No se sabe',
  });

describe('el día', () => {
  it('se cierra con la última caja y suma sus cortes; una cuenta pagada en dos cajas es una', async () => {
    const una = await cajero().hace(abrirCaja, FONDO);
    const otra = await duena().hace(abrirCaja, FONDO);
    const { id: sopa } = await atender(s, 1, [['Sopa']]);
    await cajero().hace(cobrar, { cuentaId: sopa, totalCentavos: SOPA, pagos: pagos(4_000), abono: true });
    await duena().hace(cobrar, { cuentaId: sopa, totalCentavos: SOPA - 4_000, pagos: pagos(SOPA - 4_000, 'tarjeta', 700) });
    const { id: tacos } = await atender(s, 2, [['Tacos']]);
    await duena().hace(cobrar, { cuentaId: tacos, totalCentavos: TACOS, pagos: pagos(TACOS) });
    await duena({ autoriza: 'Gerente' }).hace(cancelarCobro, { cuentaId: tacos, motivo: 'Se cobró mal' });

    const primera = await cerrar(cajero(), una.cajaId, 500);
    expect(primera.dia).toBeNull();
    expect(primera.caja.corte?.personas).toMatchObject([{ nombre: 'Cajero', cuentas: 1, ventaCentavos: 4_000, propinaCobradaCentavos: 0 }]);
    // Mientras falte una, su dinero no se dice, ni quién lo cobró.
    const abierta = await cajero().hace(verDia, {});
    expect(abierta).toMatchObject({ cerrado: false, ventaCentavos: 4_000, personas: [{ nombre: 'Cajero' }], propinas: [] });
    expect(abierta.cajas).toMatchObject([
      { cajaId: una.cajaId, ventaCentavos: 4_000 },
      { cajaId: otra.cajaId, folio: null, cerradaEn: null, ventaCentavos: null, diferenciaCentavos: null },
    ]);

    const segunda = await cerrar(duena(), otra.cajaId);
    expect(segunda.dia).toEqual({
      fecha: abierta.fecha,
      cerrado: true,
      cajas: [
        {
          cajaId: una.cajaId,
          nombre: 'Caja 1',
          folio: primera.caja.cierre?.folio,
          cerradaEn: primera.caja.cierre?.cerradaEn,
          ventaCentavos: 4_000,
          anticipoCentavos: 0,
          propinaCentavos: 0,
          diferenciaCentavos: 500,
          retiradoCentavos: 4_500,
        },
        {
          cajaId: otra.cajaId,
          nombre: 'Caja 2',
          folio: segunda.caja.cierre?.folio,
          cerradaEn: segunda.caja.cierre?.cerradaEn,
          ventaCentavos: SOPA - 4_000,
          anticipoCentavos: 0,
          propinaCentavos: 700,
          diferenciaCentavos: 0,
          retiradoCentavos: 0,
        },
      ],
      formasDePago: [
        { metodo: 'efectivo', cobros: 2, ventaCentavos: 4_000, propinaCentavos: 0, totalCentavos: 4_000, devueltoCentavos: TACOS },
        { metodo: 'tarjeta', cobros: 1, ventaCentavos: SOPA - 4_000, propinaCentavos: 700, totalCentavos: SOPA - 3_300, devueltoCentavos: 0 },
        { metodo: 'transferencia', cobros: 0, ventaCentavos: 0, propinaCentavos: 0, totalCentavos: 0, devueltoCentavos: 0 },
      ],
      ventaCentavos: SOPA,
      propinaCentavos: 700,
      // La sopa la cobraron entre los dos; los tacos se devolvieron.
      personas: [
        { empleoId: s.empleo('Dueña'), nombre: 'Dueña', cuentas: 2, ventaCentavos: SOPA - 4_000, propinaCobradaCentavos: 700 },
        { empleoId: s.empleo('Cajero'), nombre: 'Cajero', cuentas: 1, ventaCentavos: 4_000, propinaCobradaCentavos: 0 },
      ],
      propinas: [{ para: 'persona', empleoId: s.empleo('Mesera'), nombre: 'Mesera', centavos: 700 }],
      cuentasCobradas: 2,
      cuentasCanceladas: 1,
      diferenciaCentavos: 500,
      retiradoCentavos: 4_500,
    });
    expect(await cajero().hace(verDia, {})).toEqual(segunda.dia);
  });

  it('una caja es del día en que se abrió, aunque se corte al siguiente; pasada la medianoche sigue siendo el mismo', async () => {
    const noche = new Date('2027-03-11T04:00:00Z'); // 10 de marzo, 10 de la noche
    const { cajaId } = await cajero({ ahora: noche }).hace(abrirCaja, FONDO);
    const madrugada = await cajero({ ahora: new Date('2027-03-11T08:00:00Z') }).hace(verDia, {});
    expect(madrugada).toMatchObject({ fecha: '2027-03-10', cajas: [{ cajaId }] });
    const alOtroDia = { ahora: new Date('2027-03-11T18:00:00Z') };
    const deHoy = await duena(alOtroDia).hace(abrirCaja, FONDO);
    const { dia } = await cajero(alOtroDia).hace(cerrarCaja, {
      cajaId,
      contadoCentavos: 50_000,
      fondoDeMananaCentavos: 50_000,
    });
    // Cerró el día 10 aunque la de hoy siga abierta.
    expect(dia).toMatchObject({ fecha: '2027-03-10', cerrado: true, cajas: [{ cajaId }] });
    expect(await cajero(alOtroDia).hace(verDia, {})).toMatchObject({
      fecha: '2027-03-11',
      cerrado: false,
      cajas: [{ cajaId: deHoy.cajaId }],
    });
    expect(await cajero(alOtroDia).hace(verDia, { fecha: '2027-03-10' })).toEqual(dia);
  });

  it('al reabrir un corte el día se reabre con él', async () => {
    const { cajaId } = await cajero().hace(abrirCaja, FONDO);
    const { dia } = await cerrar(cajero(), cajaId);
    expect(dia?.cerrado).toBe(true);
    await cajero({ autoriza: 'Dueña' }).hace(reabrirCaja, { cajaId, motivo: 'Se contó mal' });
    expect(await cajero().hace(verDia, {})).toMatchObject({
      cerrado: false,
      cajas: [{ cajaId, cerradaEn: null, ventaCentavos: null }],
      ventaCentavos: 0,
    });
  });

  it('un día sin cajas no está cerrado; la mesera no lo ve, y la fecha tiene que serlo', async () => {
    expect(await cajero().hace(verDia, { fecha: '2020-01-01' })).toMatchObject({
      fecha: '2020-01-01',
      cerrado: false,
      cajas: [],
      ventaCentavos: 0,
    });
    expect((await cajero().hace(verCaja, {})).caja).toBeNull();
    expect(await s.como('Mesera').intenta(verDia, {})).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    for (const fecha of ['ayer', '2027-02-30']) {
      expect(await cajero().intenta(verDia, { fecha })).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    }
  });
});
