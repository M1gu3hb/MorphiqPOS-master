import type { HechoDelDia } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { agregarCaja, cambiarCaja, fijarFondo, ordenarCajas, quitarCaja } from '../caja/cajas-del-negocio.ts';
import { cerrarCaja, reabrirCaja } from '../caja/cerrar.ts';
import { darPropina, entregarPropinas } from '../caja/propinas.ts';
import { devolverCaja, traerCaja } from '../caja/traer.ts';
import { agotar } from '../carta/agotar.ts';
import { ordenarCarta } from '../carta/ordenar.ts';
import { archivarPlatillo, crearPlatillo, guardarPlatillo, volverPlatillo } from '../carta/platillos.ts';
import { cambiarPrecios } from '../carta/precios.ts';
import { verFichaDePlatillo } from '../carta/ver.ts';
import { moverPlatillos } from '../cocina/mover.ts';
import { registrarGasto } from '../compras/gastos.ts';
import { moverVencimiento, pagar } from '../compras/por-pagar.ts';
import { guardarProveedor } from '../compras/proveedores.ts';
import { registrarCompra } from '../compras/registrar.ts';
import { crearPuerta } from '../http/puerta.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { anotarConteo, explicarDiferencia } from '../inventario/contar.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { registrarConsumo, registrarMerma } from '../inventario/mermar.ts';
import { unirInsumos } from '../inventario/unir.ts';
import { anotarEnEspera, quitarDeEspera, sentarDeEspera } from '../mesas/espera.ts';
import { cambiarDeMesa, pasarMesa } from '../mesas/mover.ts';
import { cancelarReserva, moverReserva, regresarAServicio, reservarMesa, sacarDeServicio } from '../mesas/reservas.ts';
import { liberarMesa } from '../mesas/soltar.ts';
import { separarMesas, unirMesas } from '../mesas/unir.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { abrirParaLlevar, cambiarParaLlevar } from '../para-llevar/tomar.ts';
import { cambiarCodigo, verCodigos } from '../portal/codigos.ts';
import { insumo, receta } from '../pruebas/almacen.ts';
import { atender, laCocina } from '../pruebas/atender.ts';
import { cajaConCorte } from '../pruebas/caja.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { ponerCosto } from '../recetas/costo.ts';
import { RUTAS } from '../rutas.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { ponerCortesia } from '../venta/cortesia.ts';
import { corregirPago } from '../ventas/corregir.ts';
import { devolverVenta } from '../ventas/devolver.ts';
import { verVenta } from '../ventas/ver-venta.ts';
import { exportarRegistros } from './exportar.ts';
import { verRegistros } from './ver-registros.ts';

/** Cada frase contra lo que de verdad anota su comando: si uno cambia la forma de su rastro, aquí se nota. */

afterAll(cerrarDb);

const TACOS = 17_201;
let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});

const gerente = () => s.como('Gerente');
const cajero = (senas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const ahora = () => new Date().toISOString();

async function hechos(pide = {}): Promise<readonly HechoDelDia[]> {
  const vistos = await gerente().hace(verRegistros, pide);
  if ('igual' in vistos) throw new Error('Contestó que sigue igual.');
  return vistos.hechos;
}
/** Lo más viejo primero: «frase | detalle | motivo | centavos». */
const enOrden = async (pide = {}) =>
  (await hechos(pide))
    .toReversed()
    .map(({ dice, detalle, motivo, centavos }) => [dice, detalle, motivo, centavos].filter((uno) => uno !== null).join(' | '));

describe('lo del almacén', () => {
  it('comprar, pagar, gastar y deshacer', async () => {
    const tomate = await insumo(s, 'Jitomate');
    const { id: proveedorId } = await gerente().hace(guardarProveedor, {
      id: null,
      version: null,
      nombre: 'La huerta',
      telefono: null,
      contacto: null,
      vieneLos: [],
      diasDeCredito: 0,
    });
    const { compraId } = await gerente().hace(registrarCompra, {
      proveedor: { id: proveedorId },
      fecha: '2026-12-20',
      folio: 'A-31',
      renglones: [{ de: { insumoId: tomate }, presentacion: null, cuantas: '1000', totalCentavos: 30_000 }],
      descuentoCentavos: 0,
      pagos: [{ forma: 'transferencia', centavos: 10_000, referencia: null }],
      venceEn: '2026-12-30',
      foto: null,
    });
    await gerente().hace(moverVencimiento, { documentoId: compraId, vence: '2027-01-05' });
    const { operacionId } = await gerente().hace(pagar, {
      proveedorId,
      documentos: [{ id: compraId, centavos: 20_000 }],
      pago: { forma: 'transferencia', centavos: 20_000, referencia: null },
    });
    await gerente().hace(deshacerOperacion, { operacionId });
    await gerente().hace(registrarGasto, {
      concepto: 'Luz de diciembre',
      categoriaId: null,
      totalCentavos: 5_000,
      fecha: '2026-12-20',
      pagos: [{ forma: 'transferencia', centavos: 5_000, referencia: null }],
      venceEn: null,
      foto: null,
      fijoId: null,
    });
    expect(await enOrden({ familias: ['compra'] })).toEqual([
      'registró la compra de La huerta | 1 renglón · Nota A-31 · Se quedan a deber $200.00 | -10000',
      'cambió cuándo vence una nota | Del 2026-12-30 al 2027-01-05',
      'le pagó a La huerta | -20000',
      'deshizo un pago',
      'registró el gasto «Luz de diciembre» | -5000',
    ]);
    const pago = (await hechos()).find(({ que }) => que === 'pago');
    expect((await hechos()).find(({ que }) => que === 'operacion_deshecha')?.deshaceA).toBe(pago?.id);
    // La compra, con lo que se le movió después.
    expect((await enOrden({ hilo: { tipo: 'compra', id: compraId } })).map((dicho) => dicho.split(' | ')[0])).toEqual([
      'registró la compra de La huerta',
      'cambió cuándo vence una nota',
    ]);
    expect(await enOrden({ familias: ['ajuste'] })).toEqual(['agregó el insumo Jitomate', 'guardó los datos de La huerta']);
  });

  it('contar, tirar, usar y cambiar lo que cuesta o lleva', async () => {
    const carne = await insumo(s, 'Carne', { hay: '1000', costoCentavos: 20_000 });
    const res = await insumo(s, 'Res');
    await receta(s, 'Arrachera', [[carne, '200']]);
    const contar = (cuantas: string) =>
      gerente().hace(anotarConteo, { insumoId: carne, partes: [{ presentacionId: null, cuantas }], hechoEn: ahora() });
    await contar('950');
    const conteo = await contar('900');
    await gerente().hace(explicarDiferencia, { operacionId: conteo.operacionId, motivoId: 'caducado' });
    const que = { tipo: 'insumo', id: carne } as const;
    await gerente().hace(registrarMerma, { que, cantidad: '10', motivoId: 'caducado', nota: null, hechoEn: ahora() });
    await gerente().hace(registrarConsumo, { que, cantidad: '10', para: 'personal', nota: null, hechoEn: ahora() });
    await gerente().hace(ponerCosto, { insumoId: carne, centavos: 2_000, por: '100' });
    await gerente().hace(unirInsumos, { seQueda: carne, seVa: res });
    expect(await enOrden({ familias: ['compra'] })).toEqual([
      'metió Carne al inventario',
      'contó Carne | Es su primer conteo',
      'contó Carne | Había menos de lo que debía',
      'dijo por qué faltaba Carne | Caducado',
      'anotó que se tiró Carne | Caducado',
      'anotó que el equipo usó Carne | Consumo de personal',
    ]);
    const ajustes = await enOrden({ familias: ['ajuste'] });
    expect(ajustes).toContain('cambió el costo de Carne');
    expect(ajustes).toContain('juntó Res con Carne');
    expect(ajustes.some((uno) => uno.includes('receta') && uno.includes('Arrachera'))).toBe(true);
    expect((await enOrden({ hilo: { tipo: 'producto', id: carne } })).length).toBeGreaterThanOrEqual(6);
  });
});

describe('la carta', () => {
  it('agotar, agregar, cambiar, quitar y acomodar', async () => {
    const id = s.platillo('Sopa');
    const { seccionId } = await gerente().hace(verFichaDePlatillo, { id });
    await gerente().hace(agotar, { tipo: 'platillo', id, agotado: true });
    await gerente().hace(agotar, { tipo: 'opcion', id: s.opcion('Extras · Queso'), agotado: true });
    await gerente().hace(agotar, { tipo: 'platillo', id, agotado: false });
    const { id: nuevoId } = await gerente().hace(crearPlatillo, { nombre: 'Crema', precioCentavos: 8_050, seccionId });
    const { version } = await gerente().hace(verFichaDePlatillo, { id });
    await gerente().hace(guardarPlatillo, { id, version, cambio: { precioCentavos: 10_000 } });
    await gerente().hace(archivarPlatillo, { id: nuevoId });
    await gerente().hace(volverPlatillo, { id: nuevoId });
    const dichos = await enOrden();
    expect(dichos).toEqual([
      'marcó agotado: Sopa',
      'marcó agotado: Queso',
      'marcó que ya hay: Sopa',
      'agregó Crema a la carta | $80.50',
      'cambió el precio de Sopa | De $96.33 a $100.00',
      'quitó Crema de la carta',
      'regresó Crema a la carta',
    ]);
  });

  it('subir precios dice a cuántos y cuánto; sólo mirar no se cuenta, y deshacerlo dice qué deshizo', async () => {
    const cambio = { por: { puntosBase: 500 }, redondeo: 100 as const };
    const platilloIds = [s.platillo('Sopa'), s.platillo('Tacos')];
    const visto = await gerente().hace(cambiarPrecios, { ...cambio, platilloIds, soloVer: true });
    expect(await hechos()).toEqual([]);
    const platillos = visto.precios.map(({ id, version, antesCentavos }) => ({ id, version, antesCentavos }));
    const { hecho } = await gerente().hace(cambiarPrecios, { ...cambio, platillos, soloVer: false });
    await gerente().hace(deshacerOperacion, { operacionId: hecho?.operacionId ?? '' });
    const [deshizo, subio] = await hechos();
    expect(subio).toMatchObject({ dice: 'cambió los precios de 2 platillos', detalle: '5 % más', deshechoPor: deshizo?.id });
    expect(deshizo).toMatchObject({ dice: 'deshizo un cambio de precios de la carta', familia: 'ajuste', deshaceA: subio?.id });
  });

  it('acomodar una parte dice cuál', async () => {
    const { seccionId } = await gerente().hace(verFichaDePlatillo, { id: s.platillo('Sopa') });
    const suyos = ['Sopa', 'Arrachera', 'Tacos', 'Agua', 'Dulces'].map((nombre) => s.platillo(nombre));
    const fichas = await Promise.all(suyos.map((id) => gerente().hace(verFichaDePlatillo, { id })));
    const platilloIds = fichas.filter((una) => una.seccionId === seccionId).map((una) => una.id);
    await gerente().hace(ordenarCarta, { seccionId, platilloIds });
    const [acomodo] = await enOrden();
    expect(acomodo).toMatch(/^acomodó .+ en la carta$/);
    expect(acomodo).not.toContain('una parte');
  });
});

describe('la caja y las propinas', () => {
  it('cobrar, corregir, cancelar, entregar y pasar propina', async () => {
    await cajero().hace(abrirCaja, { fondoCentavos: 100_000 });
    const [una, otra] = [await atender(s, 1, [['Tacos']]), await atender(s, 2, [['Tacos']])];
    for (const { id } of [una, otra]) {
      const pagos = [{ metodo: 'efectivo' as const, montoCentavos: TACOS, propinaCentavos: 2_000 }];
      await cajero().hace(cobrar, { cuentaId: id, totalCentavos: TACOS, pagos });
    }
    const { regresaPor, version } = await cajero().hace(verVenta, { cuentaId: una.id });
    await cajero().hace(corregirPago, {
      cuentaId: una.id,
      pagoId: regresaPor[0]?.pagoId ?? '',
      version,
      metodo: 'tarjeta',
      propinaCentavos: 2_500,
    });
    await gerente().hace(darPropina, { cuentas: [otra.id], de: s.empleo('Mesera'), a: s.empleo('Otro mesero') });
    const { id: cajaId } = await cajaConCorte(s);
    await cajero({ autoriza: 'Gerente' }).hace(entregarPropinas, { cajaId, entregas: [{ a: s.empleo('Mesera'), centavos: 1_000 }] });
    await cajero({ autoriza: 'Gerente' }).hace(cancelarCobro, { cuentaId: otra.id, motivo: 'Se cobró a otra mesa' });
    const dichos = await enOrden();
    expect(dichos).toContain('corrigió cómo pagó la mesa 1 | De efectivo a tarjeta · Propina de $20.00 a $25.00');
    expect(dichos).toContain('le pasó a Otro mesero la propina de una cuenta | Era de Mesera');
    expect(dichos).toContain('le entregó su propina a Mesera | -1000');
    const cancelado = (await hechos()).find(({ que }) => que === 'cobro_cancelado');
    expect(cancelado).toMatchObject({
      dice: 'canceló el cobro de la mesa 2',
      motivo: 'Se cobró a otra mesa',
      centavos: -(TACOS + 2_000),
      ojo: 'Se canceló después de cobrada',
      autorizo: { nombre: 'Gerente' },
    });
    // Lo de su caja se lee junto, aunque el hecho sea de una cuenta.
    const suyos = (await hechos({ hilo: { tipo: 'caja', id: cajaId } })).map(({ que }) => que);
    expect(suyos).toEqual(expect.arrayContaining(['caja_abierta', 'cobro', 'pago_corregido', 'propina_entregada', 'cobro_cancelado']));
  });

  it('un abono y una devolución de una parte dicen que son sólo eso', async () => {
    await cajero().hace(abrirCaja, { fondoCentavos: 100_000 });
    const { id: cuentaId } = await atender(s, 1, [['Tacos', 2]]);
    const paga = (totalCentavos: number, montoCentavos: number, abono: boolean) =>
      cajero().hace(cobrar, { cuentaId, totalCentavos, ...(abono ? { abono } : {}), pagos: [{ metodo: 'efectivo', montoCentavos }] });
    await paga(2 * TACOS, 10_000, true);
    await paga(2 * TACOS - 10_000, 2 * TACOS - 10_000, false);
    const venta = await cajero().hace(verVenta, { cuentaId });
    const cosa = { cuentaId, todo: false, propinaCentavos: 0, por: [], cajaId: null, motivo: 'Venía frío' };
    const renglones = [{ renglonId: venta.porDevolver[0]?.renglonId ?? '', cantidad: 1, seGuarda: false }];
    await cajero({ autoriza: 'Gerente' }).hace(devolverVenta, { ...cosa, version: venta.version, renglones });
    expect((await enOrden()).slice(-3).map((dicho) => dicho.split(' | ')[0])).toEqual([
      'cobró un abono de la mesa 1 en efectivo',
      'cobró la mesa 1 en efectivo',
      'devolvió Tacos de la mesa 1',
    ]);
  });

  it('lo que se cancela ya preparado se marca', async () => {
    const cuenta = await atender(s, 1, [['Tacos'], ['Agua']]);
    const lineaId = cuenta.renglones.find(({ nombre }) => nombre === 'Tacos')?.id ?? '';
    const cocinero = s.como('Cocinero');
    const enComanda = (await laCocina(cocinero)).comandas.flatMap(({ platillos }) => platillos);
    const tacos = enComanda.find(({ nombre }) => nombre === 'Tacos')?.id ?? '';
    await cocinero.hace(moverPlatillos, { platillos: [{ cuentaId: cuenta.id, ids: [tacos] }], hacia: 'listo' });
    await s.como('Mesera', { autoriza: 'Gerente' }).hace(cancelarRenglon, { cuentaId: cuenta.id, lineaId, motivo: 'No era eso' });
    expect((await hechos())[0]).toMatchObject({ dice: 'canceló Tacos de la mesa 1', ojo: 'Se canceló ya preparado' });
  });

  it('una cortesía dice qué y cuánto valía', async () => {
    const cuenta = await atender(s, 1, [['Tacos'], ['Agua']]);
    const lineaId = cuenta.renglones.find(({ nombre }) => nombre === 'Agua')?.id ?? '';
    const con = (cortesia: { motivo: string } | null) => s.como('Mesera', { autoriza: 'Gerente' }).hace(ponerCortesia, { cuentaId: cuenta.id, lineaId, cortesia });
    await con({ motivo: 'Tardó mucho' });
    await con(null);
    expect((await enOrden()).slice(-2)).toEqual(['le invitó Agua a la mesa 1 | Tardó mucho | -5899', 'volvió a cobrarle Agua a la mesa 1']);
  });

  it('traerla a otro aparato, cerrarla y volver a abrirla', async () => {
    const { cajaId } = await cajero().hace(abrirCaja, { fondoCentavos: 0 });
    await gerente().hace(traerCaja, { cajaId, aparatoId: s.aparatos.caja });
    await gerente().hace(devolverCaja, { cajaId });
    await gerente().hace(cerrarCaja, { cajaId, contadoCentavos: 0, fondoDeMananaCentavos: 0 });
    await s.como('Gerente', { autoriza: 'Dueña' }).hace(reabrirCaja, { cajaId, motivo: 'Faltó un cobro' });
    expect(await enOrden()).toEqual([
      'abrió Caja 1 | Con $0.00 de fondo',
      'se trajo Caja 1 a este aparato | Estaba en Mostrador',
      'regresó Caja 1 a Mostrador',
      'cerró Caja 1 | Cuadró',
      'volvió a abrir Caja 1 | Faltó un cobro',
    ]);
    const [reabierta, corte] = await hechos();
    expect(reabierta?.deshaceA).toBe(corte?.id);
    expect(reabierta?.ojo).toBe('Ya se había hecho su corte');
  });

  it('cuáles cajas hay', async () => {
    const duena = s.como('Dueña');
    await duena.hace(cambiarCaja, { lugar: 1, nombre: 'Barra' });
    await duena.hace(agregarCaja, { nombre: 'Salón' });
    await duena.hace(ordenarCajas, { lugares: [2, 1] });
    await duena.hace(quitarCaja, { lugar: 2 });
    await duena.hace(fijarFondo, { fondoFijoCentavos: 150_000 });
    expect(await enOrden()).toEqual([
      'cambió Barra | Se llamaba Caja 1',
      'puso Salón',
      'cambió el orden de las cajas',
      'quitó Salón',
      'cambió el fondo de las cajas | De ninguno a $1,500.00',
    ]);
  });
});

describe('las mesas', () => {
  it('sentar, cambiar, pasar, juntar, separar y liberar', async () => {
    const mesera = s.como('Mesera');
    const { cuentaId } = await mesera.hace(abrirMesa, { mesaId: s.mesa(1), personas: 1 });
    await mesera.hace(cambiarDeMesa, { cuentaId, mesaId: s.mesa(2) });
    await gerente().hace(pasarMesa, { cuentaId, meseroId: s.empleo('Otro mesero') });
    await gerente().hace(unirMesas, { mesas: [s.mesa(2), s.mesa(3)] });
    await gerente().hace(separarMesas, { mesaId: s.mesa(2) });
    await gerente().hace(liberarMesa, { mesaId: s.mesa(2) });
    expect(await enOrden()).toEqual([
      'abrió la mesa 1 | 1 persona',
      'pasó la mesa 1 a la 2',
      'le pasó la mesa 2 a Otro mesero',
      'juntó las mesas 2 y 3',
      'separó la mesa 3 de la 2',
      'liberó la mesa 2',
    ]);
    // Todo lo de esa gente, con la mesa donde quedó.
    const suyos = await hechos({ hilo: { tipo: 'cuenta', id: cuentaId } });
    expect(suyos.map(({ que }) => que)).toEqual(['mesa_liberada', 'mesas_unidas', 'mesa_pasada', 'mesa_cambiada', 'mesa_abierta']);
    expect(suyos[0]?.hilos[0]?.nombre).toBe('Mesa 2');
  });

  it('la lista de espera dice cuántos son, sin su nombre: ni en pantalla, ni en el archivo, ni en lo que se guarda', async () => {
    const mesera = s.como('Mesera');
    const { id } = await mesera.hace(anotarEnEspera, { nombre: 'Rosaura', personas: 4 });
    await mesera.hace(quitarDeEspera, { id });
    await mesera.hace(quitarDeEspera, { id, regresar: true });
    await mesera.hace(sentarDeEspera, { id, mesaId: s.mesa(1) });
    expect(await enOrden()).toEqual([
      'anotó a un grupo en la lista de espera | 4 personas',
      'quitó a un grupo de la lista de espera | 4 personas',
      'regresó a un grupo a la lista de espera | 4 personas',
      expect.stringMatching(/^sentó a un grupo en la mesa 1 \| 4 personas/),
    ]);
    const vistos = await gerente().hace(verRegistros, {});
    if ('igual' in vistos) throw new Error('Contestó que sigue igual.');
    const archivo = await s.como('Dueña').hace(exportarRegistros, { dia: vistos.dia ?? '' });
    expect(archivo.hechos.length).toBeGreaterThan(3);
    const guardado = await obtenerDb().selectFrom('auditoria').select('payload').where('entidad_id', '=', id).execute();
    expect(guardado).toHaveLength(4);
    expect(JSON.stringify([await hechos(), archivo, guardado])).not.toContain('Rosaura');
  });

  it('una mesa reservada y un pedido para llevar tampoco guardan de quién son', async () => {
    await gerente().hace(reservarMesa, { mesaId: s.mesa(1), nombre: 'Rosaura', personas: 4, hora: '23:30' });
    const caja = s.como('Cajero', { aparato: 'caja' });
    const { id: cuentaId } = await caja.hace(abrirParaLlevar, { nombre: 'Rosaura', telefono: '5512345678' });
    await caja.hace(cambiarParaLlevar, { cuentaId, nombre: 'Rosaura M.' });
    const guardado = await obtenerDb().selectFrom('auditoria').select('payload').where('organizacion_id', '=', s.negocio.organizacionId).execute();
    expect(guardado.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify([await hechos(), guardado])).not.toMatch(/Rosaura|5512345678/);
  });

  it('reservar, sacar de servicio y cambiar un código', async () => {
    const { reservaId } = await gerente().hace(reservarMesa, { mesaId: s.mesa(1), nombre: 'Ana', personas: 4, hora: '23:30' });
    await gerente().hace(moverReserva, { mesaId: s.mesa(1), reservaId, haciaId: s.mesa(2) });
    await gerente().hace(cancelarReserva, { mesaId: s.mesa(2), reservaId });
    await gerente().hace(sacarDeServicio, { mesaId: s.mesa(3), motivo: 'Una pata floja' });
    await gerente().hace(regresarAServicio, { mesaId: s.mesa(3) });
    const { mesas } = await s.como('Dueña').hace(verCodigos, {});
    const llave = mesas.find(({ mesaId }) => mesaId === s.mesa(4))?.llave ?? '';
    await s.como('Dueña').hace(cambiarCodigo, { mesaId: s.mesa(4), llave });
    const dichos = await enOrden();
    expect(dichos).toEqual([
      expect.stringMatching(/^reservó la mesa 1 \| 23:30.* · 4 personas$/),
      'pasó la reserva de la mesa 1 a la 2',
      expect.stringMatching(/^canceló la reserva de la mesa 2 \| 23:30/),
      'sacó de servicio la mesa 3 | Una pata floja',
      'regresó a servicio la mesa 3',
      'cambió el código de la mesa 4',
    ]);
    // El nombre de quien reservó no hace falta aquí.
    expect(dichos.join(' ')).not.toContain('Ana');
    // La llave del código abre la mesa: tampoco sale.
    expect(JSON.stringify(await hechos())).not.toContain(llave);
  });
});

describe('las personas', () => {
  it('entrar, salir y el freno del PIN, por la puerta de verdad', async () => {
    const { organizacionId, slug } = s.negocio;
    const entorno = entornoDe(slug);
    const mesera = s.negocio.equipo.find(({ nombre }) => nombre === 'Mesera');
    await asignarPin({ organizacionId, identidadId: String(mesera?.identidadId), pin: '6293' }, entorno.pimienta);
    const tableta = navegadorEn(crearPuerta(RUTAS, () => entorno), crypto.randomUUID());
    expect((await tableta.entrar('6293')).estado).toBe(200);
    await tableta.pedir('salir');
    // Salir sin sesión no anota nada.
    await tableta.pedir('salir');
    for (let i = 0; i < 12; i += 1) await tableta.entrar('9999');
    const suyos = (await hechos({ familias: ['persona'] })).toReversed();
    expect(suyos.map(({ que }) => que)).toEqual(['entrada', 'salida', 'pin_fallido']);
    expect(suyos[0]).toMatchObject({ quien: { id: mesera?.empleoId, nombre: 'Mesera' }, detalle: 'Es la primera vez en este aparato' });
    expect(suyos[0]?.dice).toMatch(/^entró en /);
    expect(suyos[1]).toMatchObject({ quien: { nombre: 'Mesera' }, familia: 'persona' });
    expect(suyos[2]).toMatchObject({ quien: null, dice: 'Varios PIN equivocados seguidos', ojo: 'Varios PIN equivocados seguidos' });
    // Sin los ids: cuatro cifras seguidas salen solas en alguno.
    expect(JSON.stringify(suyos).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '')).not.toMatch(/9999|6293/);
  });
});
