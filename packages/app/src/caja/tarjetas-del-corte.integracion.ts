import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { atender, regla } from '../pruebas/atender.ts';
import { debeHaber } from '../pruebas/caja.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { fijarAjustesDeVenta } from '../venta/ajustes-de-venta.ts';
import { cobrar } from '../venta/cobrar.ts';
import { tarjetaEnTerminal } from '../venta/tarjeta-en-terminal.ts';
import { tarjetaNoPaso } from '../venta/tarjeta-no-paso.ts';
import { corregirPago } from '../ventas/corregir.ts';
import { verVenta } from '../ventas/ver-venta.ts';
import { abrirCaja } from './abrir.ts';
import { cerrarCaja } from './cerrar.ts';
import { verCorteCompleto } from './corte-completo.ts';
import { verResumenes } from './resumen.ts';

afterAll(cerrarDb);

/** Lo de la terminal que hay que aclarar en un corte: lo que se firmó que no pasó y lo que nadie ha dicho. */

const SOPA = 9_633;
const CON_PROPINA = SOPA + 500;
let s: Servicio;
let cajaId: string;
let cuentaId: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  ({ cajaId } = await cajero().hace(abrirCaja, { fondoCentavos: 50_000 }));
  ({ id: cuentaId } = await atender(s, 1, [['Sopa']]));
});

const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const tarjeta = (referencia: string, mas: object = {}) => ({ cuentaId, referencia, montoCentavos: CON_PROPINA, ...mas });
const cobro = (referencia: string) => ({
  cuentaId,
  totalCentavos: SOPA,
  pagos: [{ metodo: 'tarjeta' as const, montoCentavos: SOPA, propinaCentavos: 500, referencia }],
});
const ver = async (id = cajaId) => {
  const { noPasaron, enLaTerminal } = await cajero().hace(verCorteCompleto, { cajaId: id });
  return { noPasaron, enLaTerminal };
};
const pendientes = async () => (await ver()).enLaTerminal.map(({ referencia }) => referencia);
const cerrar = async (id = cajaId) =>
  cajero().hace(cerrarCaja, { cajaId: id, contadoCentavos: await debeHaber(s, id), fondoDeMananaCentavos: 50_000 });
const suya = (referencia: string, quien: string) => ({
  cuentaId,
  folio: null,
  mesa: 1,
  hora: expect.any(String),
  quien,
  centavos: CON_PROPINA,
  referencia,
});

describe('las que siguen en la terminal', () => {
  it('se ven con quién, cuenta y cuánto hasta que entra su cobro; avisar dos veces es una', async () => {
    await s.como('Mesera').hace(tarjetaEnTerminal, tarjeta('AA'));
    await cajero().hace(tarjetaEnTerminal, tarjeta('AA'));
    await cajero().hace(tarjetaEnTerminal, tarjeta('BB'));
    const { enLaTerminal, noPasaron } = await ver();
    expect(enLaTerminal.toSorted((a, b) => a.referencia.localeCompare(b.referencia))).toEqual([suya('AA', 'Mesera'), suya('BB', 'Cajero')]);
    expect(noPasaron).toEqual([]);
    await cajero().hace(cobrar, cobro('AA'));
    expect(await pendientes()).toEqual(['BB']);
    // Aunque después se corrija con qué pagó: ese cobro sí entró.
    const venta = await cajero().hace(verVenta, { cuentaId });
    await cajero({ autoriza: 'Gerente' }).hace(corregirPago, {
      cuentaId,
      pagoId: venta.cuenta.pagos[0]?.id ?? '',
      version: venta.version,
      metodo: 'transferencia',
      propinaCentavos: 500,
    });
    expect(await pendientes()).toEqual(['BB']);
    // El aviso puede llegar después que el cobro.
    await cajero().hace(tarjetaEnTerminal, tarjeta('AA'));
    expect(await pendientes()).toEqual(['BB']);
  });

  it('dejan de estar pendientes si se firma que no, o si la terminal cobró y la cuenta no lo tomó', async () => {
    await cajero().hace(tarjetaEnTerminal, tarjeta('AA'));
    await cajero().hace(tarjetaEnTerminal, tarjeta('BB'));
    await cajero().hace(tarjetaNoPaso, tarjeta('AA'));
    expect(await pendientes()).toEqual(['BB']);
    expect(await cajero().intenta(cobrar, { ...cobro('BB'), totalCentavos: SOPA + 1 })).toMatchObject({ ok: false });
    expect(await pendientes()).toEqual([]);
    const { pendientes: porAclarar } = await cajero().hace(verCorteCompleto, { cajaId });
    expect(porAclarar.filter(({ que }) => que === 'terminal')).toMatchObject([{ pagos: [{ referencia: 'BB' }] }]);
  });

  it('no detienen el cierre, quedan en su resumen y la siguiente caja las sigue viendo', async () => {
    await cajero().hace(tarjetaEnTerminal, tarjeta('AA'));
    await cajero().hace(cobrar, { ...cobro('BB'), pagos: [{ metodo: 'efectivo', montoCentavos: SOPA }] });
    await cerrar();
    expect(await ver()).toEqual({ noPasaron: [], enLaTerminal: [] });
    const { cortes } = await s.como('Dueña').hace(verResumenes, {});
    expect(cortes[0]?.pendiente.tarjetas).toEqual({ cuantas: 1, centavos: CON_PROPINA });
    const { cajaId: nueva } = await cajero().hace(abrirCaja, { fondoCentavos: 50_000 });
    expect((await ver(nueva)).enLaTerminal).toMatchObject([{ referencia: 'AA', folio: expect.stringMatching(/1$/) }]);
  });

  it('la cocina no avisa, y si sólo cobra la caja el mesero tampoco; las de otra sucursal no se ven', async () => {
    expect(await s.como('Cocinero').intenta(tarjetaEnTerminal, tarjeta('AA'))).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    await cajero().hace(tarjetaEnTerminal, tarjeta('AA'));
    await soloCobraLaCaja();
    expect(await s.como('Mesera').intenta(tarjetaEnTerminal, tarjeta('BB'))).toMatchObject({ error: { mensaje: 'Aquí sólo cobra la caja.' } });
    expect(await pendientes()).toEqual(['AA']);
    await aOtraSucursal();
    expect(await ver()).toEqual({ noPasaron: [], enLaTerminal: [] });
    expect(await cajero().intenta(tarjetaEnTerminal, tarjeta('CC'))).toMatchObject(regla('ORDEN_NO_ENCONTRADA'));
  });
});

describe('las que se firmó que no pasaron', () => {
  it('salen con quién, cuándo, cuánto y de qué cuenta; dicho dos veces es una', async () => {
    await cajero().hace(tarjetaNoPaso, tarjeta('AA'));
    await s.como('Gerente').hace(tarjetaNoPaso, tarjeta('AA'));
    expect((await ver()).noPasaron).toEqual([suya('AA', 'Cajero')]);
  });

  it('si el banco contesta después que sí, sale también en lo que hay que arreglar, con la misma referencia', async () => {
    await cajero().hace(tarjetaNoPaso, tarjeta('AA'));
    expect(await cajero().intenta(cobrar, cobro('AA'))).toMatchObject({ ok: false });
    const { noPasaron, pendientes: porAclarar } = await cajero().hace(verCorteCompleto, { cajaId });
    expect(noPasaron).toMatchObject([{ referencia: 'AA' }]);
    expect(porAclarar.filter(({ que }) => que === 'terminal')).toMatchObject([{ pagos: [{ referencia: 'AA' }] }]);
  });

  it('cada una en un solo corte: se queda en el suyo y no pasa al siguiente', async () => {
    await cajero().hace(tarjetaNoPaso, tarjeta('AA'));
    await cajero().hace(cobrar, cobro('BB'));
    await cerrar();
    const { cajaId: nueva } = await cajero().hace(abrirCaja, { fondoCentavos: 50_000 });
    await cajero().hace(tarjetaNoPaso, tarjeta('CC'));
    expect((await ver()).noPasaron).toMatchObject([{ referencia: 'AA' }]);
    expect((await ver(nueva)).noPasaron).toMatchObject([{ referencia: 'CC' }]);
  });

  it.each(['2026-03-11T06:30:00Z', '2026-03-11T10:59:00Z'])('firmada de madrugada (%s) es del corte que estaba abierto', async (cuando) => {
    await cajero().hace(cobrar, cobro('BB'));
    await cerrar();
    const noche = new Date('2026-03-11T04:00:00Z');
    const { cajaId: deNoche } = await cajero({ ahora: noche }).hace(abrirCaja, { fondoCentavos: 50_000 });
    await cajero({ ahora: new Date(cuando) }).hace(tarjetaNoPaso, tarjeta('AA'));
    const corte = await cajero({ ahora: new Date(cuando) }).hace(verCorteCompleto, { cajaId: deNoche });
    expect(corte.noPasaron).toEqual([{ ...suya('AA', 'Cajero'), folio: expect.any(String), hora: new Date(cuando).toISOString() }]);
  });

  it('las de otra sucursal no salen', async () => {
    await cajero().hace(tarjetaNoPaso, tarjeta('AA'));
    await aOtraSucursal();
    expect((await ver()).noPasaron).toEqual([]);
  });

  it('si sólo cobra la caja lo firma la caja o la gerencia, y el mesero ya no', async () => {
    expect(await s.como('Mesera').intenta(tarjetaNoPaso, tarjeta('AA'))).toMatchObject({ ok: true });
    await soloCobraLaCaja();
    expect(await s.como('Mesera').intenta(tarjetaNoPaso, tarjeta('BB'))).toMatchObject({
      ok: false,
      error: { mensaje: 'Aquí sólo cobra la caja.' },
    });
    expect(await cajero().intenta(tarjetaNoPaso, tarjeta('CC'))).toMatchObject({ ok: true });
    expect(await s.como('Gerente').intenta(tarjetaNoPaso, tarjeta('DD'))).toMatchObject({ ok: true });
    expect((await ver()).noPasaron.map(({ referencia }) => referencia).toSorted()).toEqual(['AA', 'CC', 'DD']);
  });
});

const soloCobraLaCaja = () => s.como('Dueña', { autoriza: 'Dueña' }).hace(fijarAjustesDeVenta, { cobran: 'caja' });
async function aOtraSucursal() {
  await obtenerDb().updateTable('ordenes').set({ sucursal_id: s.ajena.sucursalId }).where('id', '=', cuentaId).execute();
}
