import type { ResumenDeCorte } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirMesa } from '../mesas/abrir.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { atender } from '../pruebas/atender.ts';
import { debeHaber } from '../pruebas/caja.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { cobrar } from '../venta/cobrar.ts';
import { abrirCaja } from './abrir.ts';
import { cerrarCaja, reabrirCaja } from './cerrar.ts';
import { fijarReglas } from './reglas.ts';
import { verResumenes } from './resumen.ts';
import { verCaja } from './ver.ts';

afterAll(cerrarDb);

/** Al cerrar queda guardado lo que hay que decirle al dueño. */

const SOPA = 9_633;
const TACOS = 17_201;
const AGUA = 5_899;
const FONDO = { fondoCentavos: 50_000 };

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
  await obtenerDb().updateTable('sucursales').set({ cajas_simultaneas: 2 }).where('id', '=', s.negocio.sucursalId).execute();
});

const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const duena = (senas: OtrasSenas = {}) => s.como('Dueña', { aparato: 'barra', ...senas });
const resumenes = (fecha?: string) => duena().hace(verResumenes, fecha === undefined ? {} : { fecha });
const cobra = async (quien: ReturnType<typeof cajero>, mesa: number, platillo: string, montoCentavos: number, mas: object = {}) => {
  const { id } = await atender(s, mesa, [[platillo]]);
  await quien.hace(cobrar, { cuentaId: id, totalCentavos: montoCentavos, pagos: [{ metodo: 'efectivo', montoCentavos, ...mas }] });
};
const cerrar = async (quien: ReturnType<typeof cajero>, cajaId: string, deMas = 0) =>
  quien.hace(cerrarCaja, {
    cajaId,
    contadoCentavos: (await debeHaber(s, cajaId)) + deMas,
    fondoDeMananaCentavos: 50_000,
    ...(deMas !== 0 && { motivo: 'No se sabe' }),
  });
const NADA = { cuantas: 0, centavos: 0 };

describe('el resumen que se guarda al cerrar', () => {
  it('cada corte guarda el suyo y el último guarda también el del día, con quién firmó', async () => {
    const una = await cajero().hace(abrirCaja, FONDO);
    const otra = await duena().hace(abrirCaja, FONDO);
    await cobra(cajero(), 1, 'Sopa', SOPA, { propinaCentavos: 1_700 });
    await cobra(duena(), 2, 'Tacos', TACOS, { metodo: 'tarjeta', propinaCentavos: 900 });
    await cobra(duena(), 3, 'Agua', AGUA, { metodo: 'transferencia' });

    const { caja: primera } = await cerrar(cajero(), una.cajaId, -500);
    const alPrimero = await resumenes();
    expect(alPrimero).toMatchObject({ dia: null, cortes: [{ caja: { cajaId: una.cajaId } }] });
    const { caja: segunda, dia } = await cerrar(duena(), otra.cajaId);
    const { fecha, ...guardado } = await resumenes();
    expect(fecha).toBe(dia?.fecha);
    const comun = { id: expect.any(String), fecha, hora: expect.any(String), reabierto: false, corrige: false };
    expect(guardado.cortes).toEqual([
      {
        ...comun,
        caja: { cajaId: una.cajaId, nombre: 'Caja 1', folio: primera.cierre?.folio },
        cajas: 1,
        ventaCentavos: SOPA,
        efectivoCentavos: SOPA,
        tarjetaCentavos: 0,
        transferenciaCentavos: 0,
        anticipoCentavos: 0,
        propinaCentavos: 1_700,
        diferenciaCentavos: -500,
        motivo: 'No se sabe',
        pendiente: { cuentas: NADA, porEntregar: 0, terminal: NADA, tarjetas: NADA, propinaCentavos: 2_600, cajasAbiertas: 1 },
        firmo: 'Cajero',
      },
      {
        ...comun,
        caja: { cajaId: otra.cajaId, nombre: 'Caja 2', folio: segunda.cierre?.folio },
        cajas: 1,
        ventaCentavos: TACOS + AGUA,
        efectivoCentavos: 0,
        tarjetaCentavos: TACOS,
        transferenciaCentavos: AGUA,
        anticipoCentavos: 0,
        propinaCentavos: 900,
        diferenciaCentavos: 0,
        motivo: null,
        pendiente: { cuentas: NADA, porEntregar: 0, terminal: NADA, tarjetas: NADA, propinaCentavos: 2_600, cajasAbiertas: 0 },
        firmo: 'Dueña',
      },
    ]);
    expect(guardado.dia).toEqual({
      ...comun,
      caja: null,
      cajas: 2,
      ventaCentavos: SOPA + TACOS + AGUA,
      efectivoCentavos: SOPA,
      tarjetaCentavos: TACOS,
      transferenciaCentavos: AGUA,
      anticipoCentavos: 0,
      propinaCentavos: 2_600,
      diferenciaCentavos: -500,
      motivo: null,
      pendiente: guardado.cortes[1]?.pendiente,
      firmo: 'Dueña',
    });
  });

  it('dice lo que quedaba sin resolver: cuentas por cobrar, bolsas por entregar y lo que cobró la terminal', async () => {
    const una = await cajero().hace(abrirCaja, FONDO);
    await duena().hace(abrirCaja, FONDO);
    await atender(s, 1, [['Sopa']]);
    await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(4), personas: 2 });
    const bolsa = async (nombre: string) => {
      const { id } = await cajero().hace(abrirParaLlevar, { nombre });
      await cajero().hace(guardarRenglones, { cuentaId: id, agregar: [{ productoId: s.platillo('Agua'), cantidad: 1 }] });
      return id;
    };
    await bolsa('Lupita');
    const pagada = await bolsa('Ramón');
    await cajero().hace(cobrar, { cuentaId: pagada, totalCentavos: AGUA, pagos: [{ metodo: 'efectivo', montoCentavos: AGUA }] });
    // La terminal ya cobró, y esa cuenta ya no lo toma.
    const pagos = [{ metodo: 'tarjeta', montoCentavos: AGUA, propinaCentavos: 100, referencia: 'A1' }];
    expect(await cajero().intenta(cobrar, { cuentaId: pagada, totalCentavos: AGUA, pagos })).toMatchObject({ ok: false });
    await cerrar(cajero(), una.cajaId);
    const { cortes } = await resumenes();
    expect(cortes[0]?.pendiente).toEqual({
      cuentas: { cuantas: 2, centavos: SOPA + AGUA },
      porEntregar: 1,
      terminal: { cuantas: 1, centavos: AGUA + 100 },
      tarjetas: NADA,
      propinaCentavos: 0,
      cajasAbiertas: 1,
    });
    // De quién es se ve en el corte, no aquí.
    const guardado = await obtenerDb().selectFrom('resumenes_de_corte').selectAll().where('organizacion_id', '=', s.negocio.organizacionId).execute();
    expect(JSON.stringify(guardado, (_, valor: unknown) => (typeof valor === 'bigint' ? String(valor) : valor))).not.toMatch(/Lupita|Ramón/);
  });

  it('al reabrir se dice que ya no es el bueno, y al volver a cerrar vale el nuevo', async () => {
    const { cajaId } = await cajero().hace(abrirCaja, FONDO);
    await cerrar(cajero(), cajaId, 700);
    const antes = await resumenes();
    await cajero({ autoriza: 'Dueña' }).hace(reabrirCaja, { cajaId, motivo: 'Se contó mal' });
    const abierto = await resumenes();
    expect(abierto.dia).toEqual({ ...antes.dia, reabierto: true });
    expect(abierto.cortes).toEqual([{ ...antes.cortes[0], reabierto: true }]);
    await cerrar(cajero(), cajaId);
    const despues = await resumenes();
    expect(despues.cortes).toMatchObject([{ diferenciaCentavos: 0, motivo: null, reabierto: false, corrige: true }]);
    expect(despues.dia).toMatchObject({ diferenciaCentavos: 0, reabierto: false, corrige: true });
    expect(Number(despues.dia?.id)).toBeGreaterThan(Number(antes.dia?.id));
  });

  it('si ese día se abre otra caja, el del día se vuelve a guardar al cerrarla', async () => {
    const primera = await cajero().hace(abrirCaja, FONDO);
    await cerrar(cajero(), primera.cajaId, 700);
    const segunda = await duena().hace(abrirCaja, FONDO);
    expect(await resumenes()).toMatchObject({ dia: { cajas: 1, reabierto: true }, cortes: [{ reabierto: false }] });
    await cerrar(duena(), segunda.cajaId);
    expect(await resumenes()).toMatchObject({
      dia: { cajas: 2, diferenciaCentavos: 700, reabierto: false, corrige: true },
      cortes: [{ corrige: false }, { corrige: false }],
    });
  });

  it('repetir el mismo cierre no lo guarda dos veces, y si no se guarda tampoco se cierra', async () => {
    const { cajaId } = await cajero().hace(abrirCaja, FONDO);
    const cierre = { cajaId, contadoCentavos: 50_000, fondoDeMananaCentavos: 50_000 };
    const seCae = () => Promise.reject(new Error('Se fue la luz'));
    expect(await cajero({ antesDeGuardar: seCae }).intenta(cerrarCaja, cierre)).toMatchObject({ ok: false });
    expect(await resumenes()).toEqual({ fecha: null, dia: null, cortes: [] });
    expect((await cajero().hace(verCaja, { cajaId })).caja?.cierre).toBeNull();
    const clave = '5e0f7a52-6a0e-4d34-8f0a-0f6f0f0b7c11';
    await cajero({ clave }).hace(cerrarCaja, cierre);
    await cajero({ clave }).hace(cerrarCaja, cierre);
    expect(await resumenes()).toMatchObject({ dia: { corrige: false }, cortes: [{ corrige: false }] });
  });

  it.each(['2027-03-11T06:30:00Z', '2027-03-11T10:59:00Z'])('cerrada de madrugada (%s) es del día en que abrió', async (cierra) => {
    const { cajaId } = await cajero({ ahora: new Date('2027-03-11T04:00:00Z') }).hace(abrirCaja, FONDO);
    const cierre = { cajaId, contadoCentavos: 50_000, fondoDeMananaCentavos: 50_000 };
    await cajero({ ahora: new Date(cierra) }).hace(cerrarCaja, cierre);
    const visto = await resumenes();
    const suyo = { fecha: '2027-03-10', hora: new Date(cierra).toISOString() } satisfies Partial<ResumenDeCorte>;
    expect(visto).toMatchObject({ fecha: '2027-03-10', dia: suyo, cortes: [suyo] });
    expect(await resumenes('2027-03-10')).toEqual(visto);
    expect(await resumenes('2027-03-11')).toEqual({ fecha: '2027-03-11', dia: null, cortes: [] });
  });
});

describe('quién lo lee', () => {
  it('la dueña; ni la gerencia ni la caja, cuenten o no a ciegas, y cerrar no lo contesta', async () => {
    await duena().hace(fijarReglas, { aCiegas: true });
    const { cajaId } = await cajero().hace(abrirCaja, FONDO);
    for (const quien of ['Gerente', 'Cajero', 'Mesera', 'Cocinero'] as const) {
      expect(await s.como(quien).intenta(verResumenes, {})).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    }
    const cerrada = await cajero().hace(cerrarCaja, { cajaId, contadoCentavos: 50_000, fondoDeMananaCentavos: 50_000 });
    expect(Object.keys(cerrada).toSorted()).toEqual(['aviso', 'caja', 'dia', 'faltaAlEquipoCentavos']);
    expect(await duena().intenta(verResumenes, { fecha: 'ayer' })).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
  });

  it('los de otra sucursal no son de aquí, y lo guardado no se cambia', async () => {
    const { cajaId } = await cajero().hace(abrirCaja, FONDO);
    await cerrar(cajero(), cajaId);
    expect(await s.como('Dueña', { aparato: 'alla' }).hace(verResumenes, {})).toEqual({ fecha: null, dia: null, cortes: [] });
    const cambiado = obtenerDb().updateTable('resumenes_de_corte').set({ venta_centavos: 1n }).where('sesion_caja_id', '=', cajaId).execute();
    await expect(cambiado).rejects.toThrow(/permission denied/);
  });
});
