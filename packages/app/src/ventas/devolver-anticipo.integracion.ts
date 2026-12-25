import type { VentaEntera } from '@morphiqpos/contracts';
import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { verCaja } from '../caja/ver.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { cobradorDePrueba } from '../pruebas/cobrador.ts';
import { conReservas, type ConReservas } from '../pruebas/reservas.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { resolverAnticipo, verAnticiposPorResolver } from '../reservas/anticipos.ts';
import { sentar } from '../reservas/atender.ts';
import { cobrar } from '../venta/cobrar.ts';
import { corregirPago } from './corregir.ts';
import { devolverVenta } from './devolver.ts';
import { terminalRegresada } from './terminal.ts';
import { verVenta } from './ver-venta.ts';
import { verVentas } from './ver-ventas.ts';

/** Devolver una venta que pagó en parte su anticipo: primero sale lo que entró aquí; lo demás lo resuelve gerencia. */

const ANTICIPO = 20_000;
const SOPA = 9_633;
const ARRACHERA = 38_500;
const EN_CAJA = ARRACHERA + SOPA - ANTICIPO;
const FONDO = 100_000;

let s: Servicio;
let r: ConReservas;
let p: ReturnType<typeof cobradorDePrueba>;
beforeEach(async () => {
  s = await servicioDePrueba();
  p = cobradorDePrueba();
  const siempre = { revisa: false, cobro: 'anticipo', monto: { por: 'reserva', centavos: ANTICIPO } } as const;
  r = await conReservas(s, { siempre, elige: 'mapa' }, p.cobrador);
  await cajero().hace(abrirCaja, { fondoCentavos: FONDO });
});
afterAll(cerrarDb);

const cajero = () => r.como('Cajero', { aparato: 'caja' });
const conGerencia = () => r.como('Cajero', { aparato: 'caja', autoriza: 'Gerente' });
const porResolver = async () => (await r.como('Gerente').hace(verAnticiposPorResolver, {})).anticipos;
const enElCajon = async () => (await cajero().hace(verCaja, {})).caja?.corte?.esperadoCentavos;
const ver = (cuentaId: string): Promise<VentaEntera> => r.como('Gerente').hace(verVenta, { cuentaId });

/** Una arrachera y una sopa en la mesa de quien dejó su anticipo, todavía sin cobrar. */
async function porCobrar() {
  const { celular, mia } = await r.apartada('5541234567', { lugar: { mesa: s.mesa(1) } });
  await celular.pedir('rl-pagar', { llave: mia.llave, con: 'tarjeta' });
  const cobro = p.abiertos.at(-1);
  if (cobro === undefined) throw new Error('No se abrió el cobro.');
  expect(await p.avisosDe(s, r.enlace, r.ahora)(p.pagado(cobro))).toBe(200);
  const { id: reservaId } = await r.guardada(mia.folio);
  const mesera = r.como('Mesera');
  const { cuentaId } = await mesera.hace(sentar, { id: reservaId });
  await mesera.hace(guardarRenglones, {
    cuentaId,
    agregar: [
      { productoId: s.platillo('Arrachera'), cantidad: 1, opciones: [s.opcion('Término · Medio')] },
      { productoId: s.platillo('Sopa'), cantidad: 1, opciones: [] },
    ],
  });
  await mesera.hace(enviarACocina, { cuentaId });
  return { reservaId, cuentaId };
}
/** Ya cobrada: su anticipo pagó una parte y lo demás entró en la caja. */
async function vendida() {
  const { reservaId, cuentaId } = await porCobrar();
  await cajero().hace(cobrar, { cuentaId, totalCentavos: EN_CAJA, pagos: [{ metodo: 'efectivo', montoCentavos: EN_CAJA }] });
  return { reservaId, cuentaId, venta: await ver(cuentaId) };
}

type Pide = Partial<(typeof devolverVenta.entrada)['_input']>;
const pedir = ({ cuenta, version }: VentaEntera, pide: Pide) => ({
  cuentaId: cuenta.id, version, todo: false, renglones: [], propinaCentavos: 0, por: [], cajaId: null, motivo: 'Salió mal', ...pide,
});
const devolver = (venta: VentaEntera, pide: Pide) => conGerencia().hace(devolverVenta, pedir(venta, pide));
const una = ({ cuenta }: VentaEntera, nombre: string) => {
  const renglon = cuenta.renglones.find((uno) => uno.nombre === nombre);
  if (renglon === undefined) throw new Error(`No hay ${nombre}.`);
  return { renglonId: renglon.id, cantidad: 1, seGuarda: false };
};
const deshacer = (operacionId: string) => conGerencia().intenta(deshacerOperacion, { operacionId });

describe('devolver una venta con anticipo', () => {
  it('completa: del cajón sale sólo lo que entró, y su anticipo queda entero por resolver', async () => {
    const { reservaId, venta } = await vendida();
    expect(venta).toMatchObject({ seDevuelve: true, seCorrige: true, venta: { metodos: ['anticipo', 'efectivo'], estado: 'cobrada' } });
    const { salio, venta: queda, operacionId } = await devolver(venta, { todo: true });
    expect(salio).toEqual([
      { metodo: 'efectivo', centavos: EN_CAJA, deCaja: 'Caja 1' },
      { metodo: 'anticipo', centavos: ANTICIPO, deCaja: null },
    ]);
    expect(queda.venta.estado).toBe('devuelta');
    expect(await enElCajon()).toBe(FONDO);
    expect(await porResolver()).toMatchObject([{ id: reservaId, usadoCentavos: 0, sobraCentavos: ANTICIPO }]);
    // Nada se le regresó solo al proveedor.
    expect(p.movidos).toEqual([]);

    expect(await deshacer(operacionId)).toMatchObject({ ok: true });
    expect(await porResolver()).toEqual([]);
    expect(await enElCajon()).toBe(FONDO + EN_CAJA);
  });

  it('en parte: del anticipo sólo lo que falte, y lo que gerencia ya resolvió no vuelve a sobrar', async () => {
    const { reservaId, cuentaId, venta } = await vendida();
    const primera = await devolver(venta, { renglones: [una(venta, 'Arrachera')] });
    expect(primera.salio).toMatchObject([
      { metodo: 'efectivo', centavos: EN_CAJA },
      { metodo: 'anticipo', centavos: ARRACHERA - EN_CAJA },
    ]);
    expect(await porResolver()).toMatchObject([{ id: reservaId, usadoCentavos: SOPA, sobraCentavos: ARRACHERA - EN_CAJA }]);
    await r.como('Gerente').hace(resolverAnticipo, { id: reservaId, nota: 'Se le regresó por transferencia' });

    const luego = await ver(cuentaId);
    const segunda = await devolver(luego, { renglones: [una(luego, 'Sopa')] });
    expect(segunda.salio).toEqual([{ metodo: 'anticipo', centavos: SOPA, deCaja: null }]);
    expect(await porResolver()).toMatchObject([{ id: reservaId, usadoCentavos: 0, sobraCentavos: SOPA }]);
  });

  it('no se toma de su anticipo mientras quede algo de lo que entró aquí', async () => {
    const { venta } = await vendida();
    const anticipo = venta.regresaPor.find(({ metodo }) => metodo === 'anticipo');
    expect(anticipo).toMatchObject({ quedaCentavos: ANTICIPO, propinaQuedaCentavos: 0, seCorrige: 'no' });
    const pide = { renglones: [una(venta, 'Sopa')], por: [{ pagoId: anticipo?.pagoId ?? '', centavos: SOPA }] };
    expect(await conGerencia().intenta(devolverVenta, pedir(venta, pide))).toMatchObject({ ok: false, error: { codigo: 'REGLA_DE_NEGOCIO' } });
    expect(await porResolver()).toEqual([]);
  });

  it('si gerencia ya resolvió lo que sobró, la devolución ya no se deshace', async () => {
    const { reservaId, venta } = await vendida();
    const { operacionId } = await devolver(venta, { todo: true });
    await r.como('Gerente').hace(resolverAnticipo, { id: reservaId, nota: 'Se le regresó por transferencia' });
    expect(await deshacer(operacionId)).toMatchObject({
      ok: false,
      error: { mensaje: 'Gerencia ya resolvió lo de su anticipo. Cóbrala otra vez.' },
    });
    expect(await enElCajon()).toBe(FONDO);
  });

  it('lo de su anticipo no es de la terminal, ni se le corrige la forma', async () => {
    const { venta } = await vendida();
    const anticipo = venta.regresaPor.find(({ metodo }) => metodo === 'anticipo');
    const corrige = { cuentaId: venta.cuenta.id, version: venta.version, pagoId: anticipo?.pagoId ?? '', metodo: 'efectivo' as const, propinaCentavos: 0 };
    expect(await conGerencia().intenta(corregirPago, corrige)).toMatchObject({ ok: false, error: { mensaje: 'Es su anticipo: no entró por la caja.' } });
    const { operacionId, venta: queda } = await devolver(venta, { todo: true });
    expect(queda.historia.find(({ que }) => que === 'devolucion')).toMatchObject({ enLaTerminal: null });
    expect(await cajero().intenta(terminalRegresada, { operacionId })).toMatchObject({ ok: false });
  });

  it('en la lista, mientras está abierta falta lo suyo menos su anticipo; ya cobrada, dice sus dos formas', async () => {
    const enLaLista = async (cual: string) => {
      const lista = await r.como('Gerente').hace(verVentas, {});
      if (!('ventas' in lista)) throw new Error('No contestó la lista.');
      return lista.ventas.find(({ cuentaId }) => cuentaId === cual);
    };
    const { cuentaId } = await porCobrar();
    expect(await enLaLista(cuentaId)).toMatchObject({ estado: 'abierta', faltaCentavos: EN_CAJA });
    await cajero().hace(cobrar, { cuentaId, totalCentavos: EN_CAJA, pagos: [{ metodo: 'tarjeta', montoCentavos: EN_CAJA }] });
    expect(await enLaLista(cuentaId)).toMatchObject({ estado: 'cobrada', faltaCentavos: 0, metodos: ['anticipo', 'tarjeta'] });
  });
});
