import { randomUUID } from 'node:crypto';

import type { HechoDelDia, RegistrosEnPantalla } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { diaAnterior } from '@morphiqpos/domain/tiempo';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { deshacerMovimiento, moverCaja } from '../caja/mover.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { regresarRenglon } from '../orden/regresar.ts';
import { atender } from '../pruebas/atender.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { cobrar } from '../venta/cobrar.ts';
import { descontar } from '../venta/descuento.ts';
import { llevarCuenta } from '../venta/pedir-cuenta.ts';
import { devolverVenta } from '../ventas/devolver.ts';
import { verVenta } from '../ventas/ver-venta.ts';
import { abrirElCajon, anotarImpresion } from './del-aparato.ts';
import { exportarRegistros } from './exportar.ts';
import { verRegistros } from './ver-registros.ts';

afterAll(cerrarDb);

const AGUA = 5_899;
const TACOS = 17_201;

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});

type Pide = Parameters<typeof verRegistros.entrada.parse>[0] & object;
async function ver(pide: Pide = {}, quien: Quien = 'Gerente', senas: OtrasSenas = {}): Promise<RegistrosEnPantalla> {
  const vistos = await s.como(quien, senas).hace(verRegistros, pide);
  if ('igual' in vistos) throw new Error('Contestó que sigue igual.');
  return vistos;
}
const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const abrir = () => cajero().hace(abrirCaja, { fondoCentavos: 500_000 });
const dichos = (hechos: readonly HechoDelDia[]) => hechos.map(({ quien, dice }) => `${quien?.nombre ?? '·'} ${dice}`);
const el = (hechos: readonly HechoDelDia[], que: string): HechoDelDia => {
  const suyo = hechos.find((hecho) => hecho.que === que);
  if (suyo === undefined) throw new Error(`No salió ${que}: ${hechos.map((hecho) => hecho.que).join(', ')}`);
  return suyo;
};
const cobrarla = (cuentaId: string, montoCentavos: number, propinaCentavos = 0) =>
  cajero().hace(cobrar, {
    cuentaId,
    totalCentavos: montoCentavos,
    pagos: [{ metodo: 'efectivo', montoCentavos, propinaCentavos }],
  });

/** Un rastro como los que ya hay, de otro momento o de otro lado. */
async function rastro(accion: string, de: { cuando?: Date; payload?: object; organizacionId?: string; entidadId?: string; entidad?: string } = {}) {
  const { id } = await obtenerDb()
    .insertInto('auditoria')
    .values({
      organizacion_id: de.organizacionId ?? s.negocio.organizacionId,
      accion,
      entidad: de.entidad ?? 'orden',
      entidad_id: de.entidadId ?? null,
      payload: JSON.stringify({
        resultado: 'ok',
        empleoId: s.empleo('Gerente'),
        sucursalId: s.negocio.sucursalId,
        ...de.payload,
      }),
      ...(de.cuando === undefined ? {} : { created_at: de.cuando }),
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return String(id);
}

describe('el día, contado', () => {
  it('dice qué pasó, quién y con cuánto, lo más nuevo primero', async () => {
    await abrir();
    const cuenta = await atender(s, 1, [['Tacos'], ['Agua', 2]]);
    await cobrarla(cuenta.id, TACOS + 2 * AGUA, 3_000);

    const { hechos, alcance, dia, cuantos } = await ver();
    expect(alcance).toBe('todo');
    expect(dia).not.toBeNull();
    expect(dichos(hechos)).toEqual([
      'Cajero cobró la mesa 1 en efectivo',
      'Mesera mandó a cocina lo de la mesa 1',
      'Mesera abrió la mesa 1',
      'Cajero abrió Caja 1',
    ]);
    const cobro = el(hechos, 'cobro');
    expect(cobro).toMatchObject({ familia: 'venta', centavos: TACOS + 2 * AGUA + 3_000, aparato: 'Mostrador', ojo: null, llego: null });
    expect(cobro.detalle).toMatch(/^\S+-\d+ · \$30\.00 de propina$/);
    expect(cobro.hilos.map(({ tipo, nombre }) => [tipo, nombre])).toEqual([
      ['cuenta', 'Mesa 1'],
      ['caja', 'Caja 1'],
      ['persona', 'Cajero'],
    ]);
    expect(el(hechos, 'a_cocina').detalle).toMatch(/2 Agua/);
    expect(el(hechos, 'mesa_abierta').detalle).toBe('2 personas');
    expect(el(hechos, 'caja_abierta').detalle).toBe('Con $5,000.00 de fondo');
    expect(cuantos).toMatchObject({ venta: 3, caja: 1, cancelacion: 0 });
  });

  it('lo que se cancela dice cuánto y por qué, y se une con lo que lo regresó', async () => {
    const cuenta = await atender(s, 1, [['Tacos'], ['Agua', 2]]);
    const linea = cuenta.renglones.find(({ nombre }) => nombre === 'Agua');
    const mesera = s.como('Mesera', { autoriza: 'Gerente' });
    await mesera.hace(cancelarRenglon, { cuentaId: cuenta.id, lineaId: String(linea?.id), motivo: 'Se cayó' });
    const cancelado = el((await ver()).hechos, 'platillo_cancelado');
    expect(cancelado).toMatchObject({
      familia: 'cancelacion',
      dice: 'canceló 2 Agua de la mesa 1',
      motivo: 'Se cayó',
      centavos: -2 * AGUA,
      quien: { nombre: 'Mesera' },
      autorizo: { nombre: 'Gerente' },
      deshechoPor: null,
    });

    await mesera.hace(regresarRenglon, { cuentaId: cuenta.id, lineaId: String(linea?.id) });
    const { hechos } = await ver();
    const regresado = el(hechos, 'platillo_regresado');
    expect(regresado.deshaceA).toBe(cancelado.id);
    expect(el(hechos, 'platillo_cancelado').deshechoPor).toBe(regresado.id);
  });

  it('avisa si se canceló después de llevar la cuenta, y no si fue antes', async () => {
    const cuenta = await atender(s, 1, [['Tacos'], ['Agua', 2]]);
    const [una, otra] = cuenta.renglones;
    const mesera = s.como('Mesera', { autoriza: 'Gerente' });
    await mesera.hace(cancelarRenglon, { cuentaId: cuenta.id, lineaId: String(una?.id), motivo: 'Ya no lo quiso' });
    await s.como('Mesera').hace(llevarCuenta, { cuentaId: cuenta.id });
    await mesera.hace(cancelarRenglon, { cuentaId: cuenta.id, lineaId: String(otra?.id), motivo: 'Tampoco esto' });
    const ojos = (await ver()).hechos.filter(({ que }) => que === 'platillo_cancelado').map(({ ojo }) => ojo);
    expect(ojos).toEqual(['Se canceló después de imprimir la cuenta', null]);
    expect((await ver({ soloOjo: true })).hechos).toHaveLength(1);
  });

  it('un descuento con PIN se marca; uno dentro de su tope, no', async () => {
    const cuenta = await atender(s, 1, [['Tacos']]);
    const con = (valor: number) => ({ cuentaId: cuenta.id, descuento: { tipo: 'porcentaje' as const, valor, motivo: 'Cliente de siempre' } });
    await s.como('Gerente').hace(descontar, con(500));
    expect(el((await ver()).hechos, 'descuento')).toMatchObject({ dice: 'le descontó 5 % a la mesa 1', ojo: null, centavos: -860 });
    await s.como('Mesera', { autoriza: 'Gerente' }).hace(descontar, con(5_000));
    expect(el((await ver()).hechos, 'descuento')).toMatchObject({ ojo: 'Descuento arriba de su tope', autorizo: { nombre: 'Gerente' } });
  });

  it('devolver una venta y deshacerlo quedan unidos', async () => {
    await abrir();
    const cuenta = await atender(s, 1, [['Tacos']]);
    await cobrarla(cuenta.id, TACOS);
    const venta = await cajero().hace(verVenta, { cuentaId: cuenta.id });
    const { operacionId } = await cajero({ autoriza: 'Gerente' }).hace(devolverVenta, {
      cuentaId: cuenta.id,
      version: venta.version,
      todo: true,
      renglones: [],
      motivo: 'Salió frío',
      propinaCentavos: 0,
      por: [],
      cajaId: null,
    });
    await cajero().hace(deshacerOperacion, { operacionId });
    const { hechos } = await ver();
    const devuelto = el(hechos, 'devolucion');
    expect(devuelto).toMatchObject({ dice: 'devolvió todo de la mesa 1', motivo: 'Salió frío', centavos: -TACOS });
    expect(el(hechos, 'devolucion_deshecha')).toMatchObject({ dice: 'deshizo la devolución de la mesa 1', deshaceA: devuelto.id });
  });

  it('lo del cajón lleva su signo, y el corte dice si cuadró', async () => {
    const { cajaId: id } = await abrir();
    await cajero({ autoriza: 'Gerente' }).hace(moverCaja, { tipo: 'retiro', montoCentavos: 100_000, motivo: 'A la caja fuerte' });
    const { hechos: antes } = await ver();
    const retiro = el(antes, 'retiro');
    expect(retiro).toMatchObject({ familia: 'caja', dice: 'sacó dinero de Caja 1', motivo: 'A la caja fuerte', centavos: -100_000, autorizo: { nombre: 'Gerente' } });
    const { movimientos } = await cajero().hace(moverCaja, { tipo: 'deposito', montoCentavos: 5_000, motivo: 'Cambio de más' });
    const movimientoId = String(movimientos.find(({ tipo }) => tipo === 'deposito')?.id);
    await s.como('Gerente').hace(deshacerMovimiento, { cajaId: id, movimientoId });
    const { hechos } = await ver();
    expect(el(hechos, 'movimiento_deshecho')).toMatchObject({ centavos: -5_000, deshaceA: el(hechos, 'deposito').id });

    await s.como('Gerente').hace(cerrarCaja, {
      cajaId: id,
      contadoCentavos: 390_000,
      fondoDeMananaCentavos: 0,
      motivo: 'Faltó un billete',
    });
    expect(el((await ver()).hechos, 'corte')).toMatchObject({ detalle: 'Faltaron $100.00', ojo: 'El cajón no cuadró', motivo: 'Faltó un billete' });
  });

  it('abrir el cajón sin cobrar pide caja abierta y motivo, y se marca', async () => {
    expect(await cajero().intenta(abrirElCajon, { motivo: 'Dar cambio' })).toMatchObject({ ok: false });
    await abrir();
    expect(await cajero().intenta(abrirElCajon, { motivo: '' })).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    expect(await s.como('Mesera').intenta(abrirElCajon, { motivo: 'Dar cambio' })).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    await cajero().hace(abrirElCajon, { motivo: 'Dar cambio' });
    expect(el((await ver()).hechos, 'cajon_sin_venta')).toMatchObject({
      dice: 'abrió el cajón de Caja 1 sin cobrar',
      motivo: 'Dar cambio',
      centavos: null,
      ojo: 'El cajón se abrió sin una venta',
    });
  });

  it('un papel que no salió se marca, y lo de sin red dice cuándo pasó y cuándo llegó', async () => {
    const cuenta = await atender(s, 1, [['Tacos']]);
    const haceRato = new Date(Date.now() - 20 * 60_000);
    const mesera = s.como('Mesera');
    await mesera.hace(anotarImpresion, { papel: 'cuenta', salio: true, cuentaId: cuenta.id, hechoEn: haceRato.toISOString() });
    await mesera.hace(anotarImpresion, { papel: 'comanda', salio: false, motivo: 'Sin papel', hechoEn: new Date().toISOString() });
    const { hechos } = await ver();
    expect(el(hechos, 'impresion_fallida')).toMatchObject({ motivo: 'Sin papel', ojo: 'No salió el papel', llego: null });
    const salio = el(hechos, 'impresion');
    expect(salio).toMatchObject({ dice: 'imprimió la cuenta (Mesa 1)', cuando: haceRato.toISOString(), ojo: null });
    expect(Date.parse(String(salio.llego))).toBeGreaterThan(haceRato.getTime());
    // Va donde pasó, no donde llegó: antes de que se abriera la mesa.
    expect(hechos.at(-1)?.id).toBe(salio.id);
    // Nadie anota algo del futuro.
    await mesera.hace(anotarImpresion, { papel: 'ticket', salio: true, hechoEn: new Date(Date.now() + 3_600_000).toISOString() });
    const [ultimo] = (await ver()).hechos;
    expect(ultimo).toMatchObject({ dice: 'imprimió el ticket', llego: null });
    expect(Date.parse(String(ultimo?.cuando))).toBeLessThan(Date.now() + 60_000);
  });
});

describe('quién ve qué', () => {
  it('la caja sólo ve lo de su caja de hoy, sin lo que faltó; los demás puestos no entran', async () => {
    const { cajaId: id } = await abrir();
    const cuenta = await atender(s, 1, [['Tacos']]);
    await cobrarla(cuenta.id, TACOS);
    const suyo = await ver({}, 'Cajero', { aparato: 'caja' });
    expect(suyo.alcance).toBe('caja');
    expect(suyo.hechos.map(({ que }) => que)).toEqual(['cobro', 'caja_abierta']);
    expect(suyo.cuantos).toMatchObject({ venta: 1, caja: 1 });
    expect(suyo).toMatchObject({ anterior: null, posterior: null });

    await s.como('Gerente').hace(cerrarCaja, { cajaId: id, contadoCentavos: 0, fondoDeMananaCentavos: 0, motivo: 'Se la llevaron' });
    const corte = el((await ver({}, 'Cajero', { aparato: 'caja' })).hechos, 'corte');
    expect(corte).toMatchObject({ detalle: null, ojo: null });

    // La del otro cajón no es suya, aunque la pida por su hilo o pida otro día.
    const otra = await s.como('Gerente', { aparato: 'barra' }).intenta(abrirCaja, { fondoCentavos: 0 });
    expect(otra.ok).toBe(true);
    const otraId = otra.ok ? otra.datos.cajaId : '';
    expect((await ver({ hilo: { tipo: 'caja', id: otraId } }, 'Cajero', { aparato: 'caja' })).hechos).toEqual([]);
    expect((await ver({ hilo: { tipo: 'cuenta', id: cuenta.id } }, 'Cajero', { aparato: 'caja' })).hechos.map(({ que }) => que)).toEqual(['cobro']);
    for (const quien of ['Mesera', 'Cocinero', 'Almacenista'] as const) {
      expect(await s.como(quien).intenta(verRegistros, {})).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    }
  });

  it('lo de otra sucursal y lo de otro negocio no salen, ni pidiéndolo por su hilo', async () => {
    const cuenta = await atender(s, 1, [['Tacos']]);
    expect((await ver({}, 'Gerente', { aparato: 'alla' })).hechos).toEqual([]);
    expect((await ver({ hilo: { tipo: 'cuenta', id: cuenta.id } }, 'Gerente', { aparato: 'alla' })).hechos).toEqual([]);

    const aqui = s;
    s = await servicioDePrueba();
    const [suyo, porHilo] = [await ver(), await ver({ hilo: { tipo: 'cuenta', id: cuenta.id } })];
    expect(suyo.hechos).toEqual([]);
    expect(porHilo.hechos).toEqual([]);
    // Un rastro de aquí que nombrara algo de otro negocio no dice cómo se llama.
    await rastro('mesa.pasar', { payload: { a: aqui.empleo('Mesera') }, entidadId: cuenta.id });
    expect(dichos((await ver()).hechos)).toEqual(['Gerente le pasó una cuenta a otra persona']);
  });

  it('lo que se intentó y no se hizo no sale, menos lo que la terminal sí cobró', async () => {
    await rastro('cuenta.cobrar', { payload: { resultado: 'denegado' } });
    await rastro('orden.cancelar', { payload: { resultado: 'conflicto', cancelado: { producto: 'Agua' } } });
    await rastro('cuenta.cobrar', {
      payload: { resultado: 'rechazado', cobradoSinAplicar: [{ metodo: 'tarjeta', montoCentavos: 10_000, propinaCentavos: 0 }] },
    });
    expect((await ver()).hechos.map(({ que, ojo }) => [que, ojo])).toEqual([['terminal_sin_venta', 'La terminal cobró y aquí no quedó']]);
  });

  it('si al repetir ese mismo cobro la venta sí entró, ya no dice que falta', async () => {
    await abrir();
    const cuenta = await atender(s, 1, [['Tacos'], ['Agua']]);
    const senas = { clave: randomUUID() };
    const conTarjeta = (totalCentavos: number, mas: { abono?: true } = {}) => ({
      cuentaId: cuenta.id,
      totalCentavos,
      pagos: [{ metodo: 'tarjeta' as const, montoCentavos: TACOS, referencia: 'A1B2C3D4' }],
      ...mas,
    });
    const deLaCaja = async () => (await ver()).hechos.map(({ que }) => que).filter((que) => que === 'cobro' || que === 'terminal_sin_venta');
    // Pidieron el agua mientras pasaba la tarjeta: ya no falta sólo lo de los tacos.
    expect((await cajero(senas).intenta(cobrar, conTarjeta(TACOS))).ok).toBe(false);
    expect(await deLaCaja()).toEqual(['terminal_sin_venta']);
    await cajero(senas).hace(cobrar, conTarjeta(TACOS + AGUA, { abono: true }));
    expect(await deLaCaja()).toEqual(['cobro']);
  });
});

describe('encontrar', () => {
  it('por familia, por persona y por palabras; las cuentas del día no cambian con la familia', async () => {
    await abrir();
    const cuenta = await atender(s, 1, [['Tacos']]);
    await atender(s, 2, [['Agua']]);
    await cobrarla(cuenta.id, TACOS);
    const solas = await ver({ familias: ['caja'] });
    expect(solas.hechos.map(({ que }) => que)).toEqual(['caja_abierta']);
    expect(solas.cuantos).toMatchObject({ venta: 5, caja: 1 });
    expect(solas.personas.map(({ nombre, cuantos }) => [nombre, cuantos])).toEqual([
      ['Mesera', 4],
      ['Cajero', 2],
    ]);
    expect(solas.porCuarto.reduce((suma, { cuantos }) => suma + (cuantos.venta ?? 0) + (cuantos.caja ?? 0), 0)).toBe(6);

    const deLaMesera = await ver({ personaId: s.empleo('Mesera') });
    expect(deLaMesera.hechos).toHaveLength(4);
    expect(deLaMesera.cuantos).toMatchObject({ venta: 4, caja: 0 });

    const buscar = async (busca: string) => dichos((await ver({ busca })).hechos);
    expect(await buscar('mesa 2')).toHaveLength(2);
    expect(await buscar('MESERA cocina')).toHaveLength(2);
    expect(await buscar('tacos')).toEqual(['Mesera mandó a cocina lo de la mesa 1']);
    expect(await buscar('efectivo')).toEqual(['Cajero cobró la mesa 1 en efectivo']);
    expect(await buscar('172.01')).toEqual(['Cajero cobró la mesa 1 en efectivo']);
    expect(await buscar('nadie')).toEqual([]);
  });

  it('un hilo se lee completo aunque empiece otro día', async () => {
    const cuenta = await atender(s, 1, [['Tacos']]);
    const haceTres = new Date(Date.now() - 3 * 86_400_000);
    await obtenerDb().updateTable('ordenes').set({ created_at: haceTres }).where('id', '=', cuenta.id).execute();
    const vieja = await rastro('mesa.pasar', { cuando: new Date(haceTres.getTime() + 60_000), entidadId: cuenta.id, payload: { a: s.empleo('Otro mesero') } });
    await atender(s, 2, [['Agua']]);
    const { hechos, dia, porCuarto } = await ver({ hilo: { tipo: 'cuenta', id: cuenta.id } });
    expect(hechos.map(({ que }) => que)).toEqual(['a_cocina', 'mesa_abierta', 'mesa_pasada']);
    expect(hechos.at(-1)?.id).toBe(vieja);
    expect(dia).toBeNull();
    expect(porCuarto).toEqual([]);
    expect((await ver({ hilo: { tipo: 'cuenta', id: randomUUID() } })).hechos).toEqual([]);
    const deElla = await ver({ hilo: { tipo: 'persona', id: s.empleo('Mesera') } });
    expect(deElla.hechos).toHaveLength(4);
    expect(deElla.dia).not.toBeNull();
  });

  it('otro día trae sólo lo suyo, y dice cuáles son los más cercanos con algo', async () => {
    const { dia: hoy } = await ver();
    const ayer = diaAnterior(String(hoy));
    const antier = diaAnterior(ayer);
    await rastro('mesa.pasar', { cuando: new Date(`${antier}T20:00:00Z`) });
    await rastro('orden.guardar', { cuando: new Date(`${ayer}T20:00:00Z`) });
    await rastro('mesa.pasar');
    expect(await ver()).toMatchObject({ hechos: [{}], anterior: antier, posterior: null });
    expect(await ver({ dia: ayer })).toMatchObject({ dia: ayer, hechos: [], anterior: antier, posterior: hoy });
    expect(await ver({ dia: antier })).toMatchObject({ hechos: [{}], anterior: null, posterior: hoy });
  });

  it('de 60 en 60, sin repetir ni brincarse ninguno aunque llegue algo nuevo', async () => {
    for (let i = 0; i < 130; i += 1) await rastro('mesa.pasar');
    const primera = await ver();
    expect(primera.hechos).toHaveLength(60);
    expect(primera.cuantos.venta).toBe(130);
    await rastro('mesa.pasar');
    const segunda = await ver({ despuesDe: String(primera.siguiente) });
    const tercera = await ver({ despuesDe: String(segunda.siguiente) });
    expect(tercera.siguiente).toBeNull();
    const vistos = [primera, segunda, tercera].flatMap(({ hechos }) => hechos.map(({ id }) => id));
    expect(new Set(vistos).size).toBe(130);
  });

  it('si no cambió nada, sólo contesta que sigue igual', async () => {
    await rastro('mesa.pasar');
    const { huella } = await ver();
    expect(await s.como('Gerente').hace(verRegistros, { huella })).toEqual({ igual: true });
    await rastro('mesa.pasar');
    expect(await s.como('Gerente').hace(verRegistros, { huella })).not.toHaveProperty('igual');
  });
});

describe('sacarlo a una hoja', () => {
  it('va día por día, lo más viejo primero, y queda anotado una vez quién lo sacó', async () => {
    const { dia } = await ver();
    const hoy = String(dia);
    const ayer = diaAnterior(hoy);
    await rastro('mesa.pasar', { cuando: new Date(`${ayer}T20:00:00Z`) });
    await atender(s, 1, [['Tacos']]);
    const gerente = s.como('Gerente');
    const primero = await gerente.hace(exportarRegistros, { dia: ayer, hasta: hoy });
    expect(primero).toMatchObject({ dia: ayer, sigue: hoy, hechos: [{ que: 'mesa_pasada' }] });
    const segundo = await gerente.hace(exportarRegistros, { dia: ayer, hasta: hoy, vaEn: hoy });
    expect(segundo.sigue).toBeNull();
    expect(segundo.hechos.map(({ que }) => que)).toEqual(['mesa_abierta', 'a_cocina', 'exportado']);
    expect(segundo.hechos.at(-1)).toMatchObject({ quien: { nombre: 'Gerente' }, detalle: `Del ${ayer} al ${hoy}` });
    const filtrado = await gerente.hace(exportarRegistros, { dia: hoy, busca: 'cocina' });
    expect(filtrado.hechos.map(({ que }) => que)).toEqual(['a_cocina']);
  });

  it('sólo gerencia, hasta 31 días y en orden', async () => {
    expect(await cajero().intenta(exportarRegistros, { dia: '2026-12-01' })).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    const gerente = s.como('Gerente');
    const malas = [
      { dia: '2026-12-01', hasta: '2027-01-01' },
      { dia: '2026-12-02', hasta: '2026-12-01' },
      { dia: '2026-12-01', hasta: '2026-12-03', vaEn: '2026-12-04' },
    ];
    for (const mala of malas) {
      expect(await gerente.intenta(exportarRegistros, mala)).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    }
    expect(await gerente.intenta(exportarRegistros, { dia: '2026-12-01', hasta: '2026-12-31' })).toMatchObject({ ok: true });
  });
});
