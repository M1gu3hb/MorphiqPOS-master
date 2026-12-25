import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { agotar } from '../carta/agotar.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { laCocina, regla } from '../pruebas/atender.ts';
import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import { mientrasGuarda } from '../pruebas/cruce.ts';
import { cobrar } from '../venta/cobrar.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { cancelarRenglon } from './cancelar.ts';
import { enviarACocina } from './enviar.ts';
import { guardarRenglones } from './guardar.ts';

/** Una comanda con algo que ya se acabó no sale: se dice qué, y no se manda nada. */

let s: PortalDePrueba;
let cuentaId: string;
beforeEach(async () => {
  s = await portalDePrueba();
  ({ cuentaId } = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 }));
});
afterAll(cerrarDb);

const mesera = () => s.como('Mesera');
const pedir = (nombre: string, mas: object = {}) => ({ productoId: s.platillo(nombre), cantidad: 1, ...mas });
const agregar = async (...renglones: ReturnType<typeof pedir>[]) =>
  (await mesera().hace(guardarRenglones, { cuentaId, agregar: renglones })).cuenta;
const enviar = () => mesera().intenta(enviarACocina, { cuentaId });
const seAcabo = (nombre: string, agotado = true) => ({ tipo: 'platillo' as const, id: s.platillo(nombre), agotado });
const comandas = async () => (await laCocina(s.como('Cocinero'))).comandas.length;
const porSalir = async () => (await mesera().hace(verCuenta, { cuentaId })).renglones.filter(({ enviado, cancelado }) => !enviado && cancelado === null).length;

describe('lo que se acabó no sale a cocina', () => {
  it('dice todo lo que se acabó, no manda ni lo demás, y sin eso ya sale', async () => {
    const { renglones } = await agregar(pedir('Sopa'), pedir('Agua'), pedir('Tacos'));
    await s.como('Cocinero').hace(agotar, seAcabo('Sopa'));
    await s.como('Cocinero').hace(agotar, seAcabo('Agua'));
    const suyo = (nombre: string) => renglones.find((uno) => uno.nombre === nombre)?.id ?? '';
    const antes = await comandas();
    const no = await enviar();
    expect(no).toMatchObject({
      ...regla('PRODUCTO_AGOTADO'),
      error: { mensaje: expect.stringMatching(/^Se agotó: (Sopa, Agua|Agua, Sopa)\. Quítalo o cámbialo antes de mandar\.$/) as string },
    });
    const dice = no.ok ? '' : String((no.error.datos as { renglones?: string }).renglones);
    expect(dice.split(',').sort()).toEqual([suyo('Sopa'), suyo('Agua')].sort());
    expect([await comandas(), await porSalir()]).toEqual([antes, 3]);

    await mesera().hace(cancelarRenglon, { cuentaId, lineaId: suyo('Sopa'), motivo: 'Se acabó' });
    // Volvió a haber agua.
    await s.como('Cocinero').hace(agotar, seAcabo('Agua', false));
    expect(await enviar()).toMatchObject({ ok: true, datos: { ronda: 1, piezas: 2 } });
    expect(await porSalir()).toBe(0);
  });

  it('también si lo que se acabó es una opción que ya habían elegido, y no una de las otras', async () => {
    const [medio, bien, queso] = [s.opcion('Término · Medio'), s.opcion('Término · Bien cocido'), s.opcion('Extras · Queso')];
    await agregar(pedir('Arrachera', { opciones: [medio, queso] }));
    await s.como('Cocinero').hace(agotar, { tipo: 'opcion', id: bien, agotado: true });
    await s.como('Cocinero').hace(agotar, { tipo: 'opcion', id: queso, agotado: true });
    expect(await enviar()).toMatchObject({
      ...regla('PRODUCTO_AGOTADO'),
      error: { mensaje: 'Se agotó: Queso (Arrachera). Quítalo o cámbialo antes de mandar.' },
    });
    await s.como('Cocinero').hace(agotar, { tipo: 'opcion', id: queso, agotado: false });
    expect(await enviar()).toMatchObject({ ok: true });
  });

  it('lo que ya salió no vuelve a revisarse', async () => {
    await agregar(pedir('Sopa'));
    await enviar();
    await s.como('Cocinero').hace(agotar, seAcabo('Sopa'));
    await agregar(pedir('Agua'));
    expect(await enviar()).toMatchObject({ ok: true, datos: { ronda: 2, piezas: 1 } });
  });

  it('para llevar, al cobrarla: ni se cobra ni sale', async () => {
    const cajero = s.como('Cajero', { aparato: 'caja' });
    await cajero.hace(abrirCaja, { fondoCentavos: 0 });
    const { id } = await cajero.hace(abrirParaLlevar, {});
    const { cuenta } = await cajero.hace(guardarRenglones, { cuentaId: id, agregar: [pedir('Sopa')] });
    await cajero.hace(agotar, seAcabo('Sopa'));
    const pagos = [{ metodo: 'efectivo', montoCentavos: cuenta.totalCentavos }];
    const cobra = () => cajero.intenta(cobrar, { cuentaId: id, totalCentavos: cuenta.totalCentavos, pagos });
    expect(await cobra()).toMatchObject(regla('PRODUCTO_AGOTADO'));
    expect((await cajero.hace(verCuenta, { cuentaId: id })).pagos).toEqual([]);
    await cajero.hace(agotar, seAcabo('Sopa', false));
    expect(await cobra()).toMatchObject({ ok: true });
  });

  it('para llevar con dinero que ya entró: lo que cobró la terminal, o lo que falta de un abono, sí se guarda', async () => {
    const cajero = s.como('Cajero', { aparato: 'caja' });
    await cajero.hace(abrirCaja, { fondoCentavos: 0 });
    const tomada = async () => {
      const { id } = await cajero.hace(abrirParaLlevar, {});
      return (await cajero.hace(guardarRenglones, { cuentaId: id, agregar: [pedir('Sopa')] })).cuenta;
    };
    const [una, otra] = [await tomada(), await tomada()];
    const ABONO = 5000;
    await cajero.hace(cobrar, {
      cuentaId: otra.id, totalCentavos: otra.totalCentavos, abono: true, pagos: [{ metodo: 'efectivo', montoCentavos: ABONO }],
    });
    await cajero.hace(agotar, seAcabo('Sopa'));
    const cobra = (cuenta: string, metodo: 'efectivo' | 'tarjeta', montoCentavos: number) =>
      cajero.intenta(cobrar, { cuentaId: cuenta, totalCentavos: montoCentavos, pagos: [{ metodo, montoCentavos }] });
    const antes = await comandas();
    expect(await cobra(una.id, 'tarjeta', una.totalCentavos)).toMatchObject({ ok: true, datos: { terminada: true } });
    expect(await cobra(otra.id, 'efectivo', otra.totalCentavos - ABONO)).toMatchObject({ ok: true, datos: { terminada: true } });
    expect(await comandas()).toBe(antes + 2);
  });
});

describe('en el mismo instante', () => {
  it('si se agota mientras se manda, no se cuela; si ya se estaba mandando, sale', async () => {
    await agregar(pedir('Sopa'));
    const [, tarde] = await mientrasGuarda(
      (antesDeGuardar) => s.como('Cocinero', { antesDeGuardar }).hace(agotar, seAcabo('Sopa')),
      enviar,
    );
    expect(tarde).toMatchObject(regla('PRODUCTO_AGOTADO'));
    expect(await comandas()).toBe(0);

    await s.como('Cocinero').hace(agotar, seAcabo('Sopa', false));
    const [salio, agotado] = await mientrasGuarda(
      (antesDeGuardar) => s.como('Mesera', { antesDeGuardar }).intenta(enviarACocina, { cuentaId }),
      () => s.como('Cocinero').hace(agotar, seAcabo('Sopa')),
    );
    expect([salio, agotado]).toMatchObject([{ ok: true, datos: { ronda: 1 } }, { agotado: true }]);
  });

  it('una opción, igual', async () => {
    const queso = s.opcion('Extras · Queso');
    await agregar(pedir('Tacos', { opciones: [queso] }));
    const [, tarde] = await mientrasGuarda(
      (antesDeGuardar) => s.como('Cocinero', { antesDeGuardar }).hace(agotar, { tipo: 'opcion', id: queso, agotado: true }),
      enviar,
    );
    expect(tarde).toMatchObject(regla('PRODUCTO_AGOTADO'));
  });

  it('desde el teléfono de la mesa: se le dice que se acabó, y lo suyo se queda ahí', async () => {
    await s.ajustar({ confirma: 'mesa' });
    const uno = await s.confirmado(1);
    await uno.hace({ que: 'sumar', platillo: s.platillo('Sopa'), cantidad: 1 });
    const antes = await comandas();
    const [, no] = await mientrasGuarda(
      (antesDeGuardar) => s.como('Cocinero', { antesDeGuardar }).hace(agotar, seAcabo('Sopa')),
      () => uno.intenta({ que: 'pedir' }),
    );
    expect(no).toBe('agotado');
    expect(await comandas()).toBe(antes);
  });
});
