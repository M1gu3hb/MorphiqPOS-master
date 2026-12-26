import type { CuentaEnPantalla } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { verCaja } from '../caja/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { cambiarDeMesa } from '../mesas/mover.ts';
import { liberarMesa } from '../mesas/soltar.ts';
import { separarMesas, unirMesas } from '../mesas/unir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { regla } from '../pruebas/atender.ts';
import { cobradorDePrueba } from '../pruebas/cobrador.ts';
import { conReservas, type ConReservas } from '../pruebas/reservas.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { dividirCuenta } from '../venta/dividir.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { resolverAnticipo, verAnticiposPorResolver } from './anticipos.ts';
import { levantar, sentar } from './atender.ts';
import { verLibro } from './libro.ts';

/** Lo que dejó al reservar baja lo que se cobra en su mesa, una vez, y nunca entra en el cajón. */

const ANA = '5541234567';
const BETO = '5587654321';
const ANTICIPO = 20_000;
const SOPA = 9_633;
const ARRACHERA = 38_500;
const FONDO = 100_000;

let s: Servicio;
let r: ConReservas;
let p: ReturnType<typeof cobradorDePrueba>;
beforeEach(async () => {
  s = await servicioDePrueba();
  p = cobradorDePrueba();
  const siempre = { revisa: false, cobro: 'anticipo', monto: { por: 'reserva', centavos: ANTICIPO } } as const;
  r = await conReservas(s, { siempre, elige: 'mapa' }, p.cobrador);
});
afterAll(cerrarDb);

const mesera = () => r.como('Mesera');
const porque = (cual: string) => ({ ok: false, error: { datos: { regla: 'RESERVA_EN_LINEA', porque: cual } } });
const cajero = () => r.como('Cajero', { aparato: 'caja' });
const efectivo = (montoCentavos: number, mas: object = {}) => ({ metodo: 'efectivo' as const, montoCentavos, ...mas });
const ver = (cuentaId: string): Promise<CuentaEnPantalla> => mesera().hace(verCuenta, { cuentaId });
const pagosDe = (cuentaId: string) =>
  obtenerDb().selectFrom('pagos').select(['metodo', 'monto_centavos as monto']).where('orden_id', '=', cuentaId).orderBy('metodo').execute();

/** Aparta la mesa, paga su anticipo y devuelve el id de la reserva. */
const conAnticipo = async (telefono: string, numero: number): Promise<string> => {
  const { celular, mia } = await r.apartada(telefono, { lugar: { mesa: s.mesa(numero) } });
  await celular.pedir('rl-pagar', { llave: mia.llave, con: 'tarjeta' });
  const cobro = p.abiertos.at(-1);
  if (cobro === undefined) throw new Error('No se abrió el cobro.');
  expect(await p.avisosDe(s, r.enlace, r.ahora)(p.pagado(cobro))).toBe(200);
  return (await r.guardada(mia.folio)).id;
};
const pedir = async (cuentaId: string, platillo: string): Promise<CuentaEnPantalla> => {
  const opciones = platillo === 'Arrachera' ? [s.opcion('Término · Medio')] : [];
  await mesera().hace(guardarRenglones, { cuentaId, agregar: [{ productoId: s.platillo(platillo), cantidad: 1, opciones }] });
  return (await mesera().hace(enviarACocina, { cuentaId })).cuenta;
};
const sentada = async (telefono: string, numero: number) => {
  const reservaId = await conAnticipo(telefono, numero);
  const { cuentaId } = await mesera().hace(sentar, { id: reservaId });
  return { reservaId, cuentaId };
};
const corte = async () => {
  const { caja } = await cajero().hace(verCaja, {});
  if (caja?.corte === undefined || caja.corte === null) throw new Error('No hay corte.');
  return caja.corte;
};
const porResolver = async () => (await r.como('Gerente').hace(verAnticiposPorResolver, {})).anticipos;

describe('cobrar con anticipo', () => {
  beforeEach(async () => {
    await cajero().hace(abrirCaja, { fondoCentavos: FONDO });
  });

  it('se cobra lo que falta; en el corte va en su renglón y no en el cajón', async () => {
    const { cuentaId } = await sentada(ANA, 1);
    const cuenta = await pedir(cuentaId, 'Arrachera');
    expect(cuenta).toMatchObject({
      totalCentavos: ARRACHERA,
      faltaCentavos: ARRACHERA - ANTICIPO,
      anticipo: { centavos: ANTICIPO, usadoCentavos: ANTICIPO, sobraCentavos: 0 },
    });
    const entera = { cuentaId, totalCentavos: ARRACHERA, pagos: [efectivo(ARRACHERA)] };
    expect(await cajero().intenta(cobrar, entera)).toMatchObject(regla('TOTAL_DESACTUALIZADO'));
    const falta = ARRACHERA - ANTICIPO;
    const cobro = await cajero().hace(cobrar, { cuentaId, totalCentavos: falta, pagos: [efectivo(falta, { propinaCentavos: 1_000 })] });
    expect(cobro).toMatchObject({ terminada: true, cuenta: { estado: 'pagada', faltaCentavos: 0, anticipo: { usadoCentavos: ANTICIPO, sobraCentavos: 0 } } });
    expect(await pagosDe(cuentaId)).toEqual([{ metodo: 'anticipo', monto: BigInt(ANTICIPO) }, { metodo: 'efectivo', monto: BigInt(falta) }]);
    const suyo = await corte();
    expect(suyo).toMatchObject({ ventaCentavos: ARRACHERA, propinaCentavos: 1_000, cuentasCobradas: 1, esperadoCentavos: FONDO + falta + 1_000 });
    expect(suyo.formasDePago.find(({ metodo }) => metodo === 'anticipo')).toMatchObject({ cobros: 1, ventaCentavos: ANTICIPO, propinaCentavos: 0 });
    expect(suyo.iva.reduce((suma, { ventaCentavos }) => suma + ventaCentavos, 0)).toBe(ARRACHERA);
    expect(await porResolver()).toEqual([]);
  });

  it('en el día, su caja dice cuánto de lo que vendió ya se había pagado al reservar', async () => {
    const { cuentaId } = await sentada(ANA, 1);
    await pedir(cuentaId, 'Arrachera');
    const falta = ARRACHERA - ANTICIPO;
    await cajero().hace(cobrar, { cuentaId, totalCentavos: falta, pagos: [efectivo(falta)] });
    const { caja } = await cajero().hace(verCaja, {});
    const cierre = { cajaId: caja?.id ?? '', contadoCentavos: FONDO + falta, fondoDeMananaCentavos: 0 };
    const { dia } = await cajero().hace(cerrarCaja, cierre);
    expect(dia).toMatchObject({
      ventaCentavos: ARRACHERA,
      cajas: [{ ventaCentavos: ARRACHERA, anticipoCentavos: ANTICIPO, diferenciaCentavos: 0 }],
    });
  });

  it('si cubre todo se cierra sin cobrar nada, y lo que sobra lo resuelve gerencia una vez', async () => {
    const { reservaId, cuentaId } = await sentada(ANA, 1);
    expect(await pedir(cuentaId, 'Sopa')).toMatchObject({ faltaCentavos: 0, anticipo: { usadoCentavos: SOPA, sobraCentavos: ANTICIPO - SOPA } });
    const cobro = await cajero().hace(cobrar, { cuentaId, totalCentavos: 0, pagos: [] });
    expect(cobro).toMatchObject({ terminada: true, cuenta: { estado: 'pagada', anticipo: { sobraCentavos: ANTICIPO - SOPA } } });
    expect(await corte()).toMatchObject({ ventaCentavos: SOPA, cuentasCobradas: 1, esperadoCentavos: FONDO });
    // Nada se regresó solo.
    expect(p.movidos).toEqual([]);
    expect(await porResolver()).toMatchObject([{ id: reservaId, sobraCentavos: ANTICIPO - SOPA, cuenta: cobro.cuenta.folio }]);
    const como = { id: reservaId, nota: 'Se le regresó por transferencia' };
    expect(await mesera().intenta(resolverAnticipo, como)).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await r.como('Gerente').hace(resolverAnticipo, como)).toEqual({ sobraCentavos: ANTICIPO - SOPA });
    expect(await r.como('Gerente').intenta(resolverAnticipo, como)).toMatchObject({ ok: false });
    expect(await porResolver()).toEqual([]);
  });

  it('dividida, se reparte lo que falta; con un abono, también', async () => {
    const { cuentaId } = await sentada(ANA, 1);
    await pedir(cuentaId, 'Arrachera');
    const falta = ARRACHERA - ANTICIPO;
    const dividida = await cajero().hace(dividirCuenta, { cuentaId, personas: 2 });
    expect(dividida.partes.map(({ totalCentavos }) => totalCentavos)).toEqual([falta / 2, falta / 2]);
    const una = { cuentaId, totalCentavos: falta / 2, pagos: [efectivo(falta / 2)] };
    expect(await cajero().hace(cobrar, { ...una, parte: 1 })).toMatchObject({ terminada: false, cuenta: { faltaCentavos: falta / 2 } });
    // Piden algo más: lo que sube es de quien no ha pagado.
    expect(await pedir(cuentaId, 'Sopa')).toMatchObject({ faltaCentavos: falta / 2 + SOPA, partes: [{ pagada: true }, { faltaCentavos: falta / 2 + SOPA }] });
    const abono = { cuentaId, parte: 2, totalCentavos: falta / 2 + SOPA, pagos: [efectivo(1_000)], abono: true as const };
    const queda = falta / 2 + SOPA - 1_000;
    expect(await cajero().hace(cobrar, abono)).toMatchObject({ terminada: false, cuenta: { faltaCentavos: queda } });
    expect(await cajero().hace(cobrar, { cuentaId, parte: 2, totalCentavos: queda, pagos: [efectivo(queda)] })).toMatchObject({ terminada: true });
    expect((await pagosDe(cuentaId)).reduce((suma, { monto }) => suma + monto, 0n)).toBe(BigInt(ARRACHERA + SOPA));
    expect(await corte()).toMatchObject({ ventaCentavos: ARRACHERA + SOPA, esperadoCentavos: FONDO + falta + SOPA });
  });

  it('cancelar el ticket regresa lo de la caja; el anticipo queda entero, por resolver', async () => {
    const { reservaId, cuentaId } = await sentada(ANA, 1);
    await pedir(cuentaId, 'Arrachera');
    const falta = ARRACHERA - ANTICIPO;
    await cajero().hace(cobrar, { cuentaId, totalCentavos: falta, pagos: [efectivo(falta)] });
    await r.como('Gerente', { aparato: 'caja' }).hace(cancelarCobro, { cuentaId, motivo: 'Se cobró de más' });
    expect(await corte()).toMatchObject({ ventaCentavos: 0, esperadoCentavos: FONDO });
    expect(p.movidos).toEqual([]);
    expect(await porResolver()).toMatchObject([{ id: reservaId, usadoCentavos: 0, sobraCentavos: ANTICIPO }]);
  });
});

it('si ya se había resuelto lo que sobraba y luego se cancela el ticket, sólo queda por resolver lo que se había usado', async () => {
  await cajero().hace(abrirCaja, { fondoCentavos: FONDO });
  const ana = await sentada(ANA, 1);
  const beto = await sentada(BETO, 2);
  await mesera().hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)], juntarCuentas: true });
  const { cuentaId } = ana;
  await pedir(cuentaId, 'Sopa');
  await cajero().hace(cobrar, { cuentaId, totalCentavos: 0, pagos: [] });
  // El que llegó primero pagó la sopa; el otro sobró entero.
  for (const id of [ana.reservaId, beto.reservaId]) await r.como('Gerente').hace(resolverAnticipo, { id, nota: 'Se le regresó por transferencia' });
  expect(await porResolver()).toEqual([]);
  await r.como('Gerente', { aparato: 'caja' }).hace(cancelarCobro, { cuentaId, motivo: 'Se cobró de más' });
  const quedan = await porResolver();
  expect(quedan).toMatchObject([{ usadoCentavos: 0, sobraCentavos: SOPA }]);
  expect(await r.como('Gerente').hace(resolverAnticipo, { id: quedan[0]?.id ?? '', nota: 'Se le regresó lo demás' })).toEqual({ sobraCentavos: SOPA });
  expect(await porResolver()).toEqual([]);
});

describe('sigue a la cuenta', () => {
  it('si los cambian de mesa, y si juntan dos con anticipo suman los dos', async () => {
    const ana = await sentada(ANA, 1);
    await pedir(ana.cuentaId, 'Arrachera');
    await mesera().hace(cambiarDeMesa, { cuentaId: ana.cuentaId, mesaId: s.mesa(3) });
    expect(await ver(ana.cuentaId)).toMatchObject({ faltaCentavos: ARRACHERA - ANTICIPO });
    const beto = await sentada(BETO, 2);
    // Beto no ha pedido, pero ya puso su dinero: se pregunta antes, y mientras no se mueve nada.
    const mesas = [s.mesa(3), s.mesa(2)];
    expect(await mesera().intenta(unirMesas, { mesas })).toMatchObject({
      error: { datos: { regla: 'UNION_DE_MESAS_INVALIDA', queda: s.mesa(3), suma: s.mesa(2) } },
    });
    expect((await ver(beto.cuentaId)).anticipo).toMatchObject({ centavos: ANTICIPO });
    const { cuentaId } = await mesera().hace(unirMesas, { mesas, juntarCuentas: true });
    expect(cuentaId).toBe(ana.cuentaId);
    expect(await ver(ana.cuentaId)).toMatchObject({ faltaCentavos: 0, anticipo: { centavos: 2 * ANTICIPO, usadoCentavos: ARRACHERA, sobraCentavos: 2 * ANTICIPO - ARRACHERA } });
    expect((await ver(beto.cuentaId)).anticipo).toBeNull();
  });

  it('si no eran ellos sale con su reserva, y al sentarla otra vez entra una sola vez', async () => {
    const reservaId = await conAnticipo(ANA, 1);
    const primera = await mesera().hace(sentar, { id: reservaId });
    await pedir(primera.cuentaId, 'Sopa');
    await mesera().hace(dividirCuenta, { cuentaId: primera.cuentaId, personas: 2 });
    await mesera().hace(levantar, { id: reservaId });
    expect(await ver(primera.cuentaId)).toMatchObject({ anticipo: null, faltaCentavos: SOPA, partes: [] });
    await mesera().hace(cambiarDeMesa, { cuentaId: primera.cuentaId, mesaId: s.mesa(4) });
    await obtenerDb().updateTable('reservas_linea').set({ mesa_id: s.mesa(2) }).where('id', '=', reservaId).execute();
    const segunda = await mesera().hace(sentar, { id: reservaId });
    expect(segunda.anticipoCentavos).toBe(ANTICIPO);
    expect((await ver(primera.cuentaId)).anticipo).toBeNull();
    expect((await ver(segunda.cuentaId)).anticipo).toMatchObject({ centavos: ANTICIPO });
  });

  it('juntas sus mesas no se levanta ninguna; ya separadas, cada una sale con su anticipo', async () => {
    const [ana, beto] = [await sentada(ANA, 1), await sentada(BETO, 2)];
    const { cuentaId } = ana;
    await pedir(cuentaId, 'Arrachera');
    await pedir(cuentaId, 'Arrachera');
    await mesera().hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)], juntarCuentas: true });
    for (const { reservaId } of [ana, beto]) expect(await mesera().intenta(levantar, { id: reservaId })).toMatchObject(porque('mesas-juntas'));
    expect(await ver(cuentaId)).toMatchObject({ anticipo: { centavos: 2 * ANTICIPO } });
    await mesera().hace(separarMesas, { mesaId: s.mesa(2) });
    await mesera().hace(dividirCuenta, { cuentaId, personas: 2 });
    expect(await mesera().hace(levantar, { id: beto.reservaId })).toEqual({ mesaId: s.mesa(2) });
    expect(await ver(cuentaId)).toMatchObject({ anticipo: { centavos: ANTICIPO }, faltaCentavos: 2 * ARRACHERA - ANTICIPO, partes: [] });
    const otra = await mesera().hace(sentar, { id: beto.reservaId });
    expect(otra).toMatchObject({ mesaId: s.mesa(2), anticipoCentavos: ANTICIPO });
    expect((await ver(otra.cuentaId)).anticipo).toMatchObject({ centavos: ANTICIPO });
    await mesera().hace(levantar, { id: ana.reservaId });
    expect(await ver(cuentaId)).toMatchObject({ anticipo: null, faltaCentavos: 2 * ARRACHERA });
  });

  it('si la cuenta con la que se juntó ya se cobró, no se levanta', async () => {
    await r.configurar({ siempre: { revisa: false, cobro: 'nada' }, elige: 'mapa' });
    const { mia } = await r.apartada(ANA, { lugar: { mesa: s.mesa(1) } });
    const { id } = await r.guardada(mia.folio);
    await mesera().hace(sentar, { id });
    const { cuentaId } = await mesera().hace(abrirMesa, { mesaId: s.mesa(3), personas: 2 });
    await pedir(cuentaId, 'Sopa');
    await mesera().hace(unirMesas, { mesas: [s.mesa(1), s.mesa(3)] });
    await cajero().hace(abrirCaja, { fondoCentavos: FONDO });
    await cajero().hace(cobrar, { cuentaId, totalCentavos: SOPA, pagos: [efectivo(SOPA)] });
    expect(await mesera().intenta(levantar, { id })).toMatchObject(porque('ya-no-se-puede'));
    expect(await r.guardada(mia.folio)).toMatchObject({ estado: 'sentada' });
  });

  it('si gerencia ya regresó una parte, no vuelve a entrar entero en otra cuenta', async () => {
    const { reservaId, cuentaId } = await sentada(ANA, 1);
    await pedir(cuentaId, 'Sopa');
    await cajero().hace(abrirCaja, { fondoCentavos: FONDO });
    await cajero().hace(cobrar, { cuentaId, totalCentavos: 0, pagos: [] });
    await r.como('Gerente').hace(resolverAnticipo, { id: reservaId, nota: 'Se le regresó por transferencia' });
    await r.como('Gerente', { aparato: 'caja' }).hace(cancelarCobro, { cuentaId, motivo: 'Se cobró de más' });
    expect(await mesera().intenta(levantar, { id: reservaId })).toMatchObject(porque('ya-no-se-puede'));
    expect(await porResolver()).toMatchObject([{ id: reservaId, sobraCentavos: SOPA }]);
  });

  it('si ya estaban sentados entra a esa cuenta, con lo que ya pidieron; si la habían dividido, se divide otra vez', async () => {
    const reservaId = await conAnticipo(ANA, 1);
    const { cuentaId } = await mesera().hace(abrirMesa, { mesaId: s.mesa(3), personas: 2 });
    await pedir(cuentaId, 'Arrachera');
    const { totalCentavos } = await ver(cuentaId);
    await mesera().hace(dividirCuenta, { cuentaId, personas: 2 });
    const suya = { id: reservaId, mesaId: s.mesa(3), ya: true } as const;
    expect(await mesera().hace(sentar, suya)).toEqual({ cuentaId, mesaId: s.mesa(3), anticipoCentavos: ANTICIPO });
    expect(await ver(cuentaId)).toMatchObject({ anticipo: { centavos: ANTICIPO }, faltaCentavos: totalCentavos - ANTICIPO, partes: [] });
    await mesera().hace(levantar, { id: reservaId });
    expect(await ver(cuentaId)).toMatchObject({ anticipo: null, faltaCentavos: totalCentavos });
  });

  it('a una cuenta que ya se está cobrando no entra', async () => {
    const reservaId = await conAnticipo(ANA, 1);
    await cajero().hace(abrirCaja, { fondoCentavos: FONDO });
    const { cuentaId } = await mesera().hace(abrirMesa, { mesaId: s.mesa(3), personas: 2 });
    await pedir(cuentaId, 'Arrachera');
    await cajero().hace(cobrar, { cuentaId, totalCentavos: ARRACHERA, pagos: [efectivo(1_000)], abono: true });
    expect(await mesera().intenta(sentar, { id: reservaId, mesaId: s.mesa(3), ya: true })).toMatchObject({ ok: false });
    expect((await ver(cuentaId)).anticipo).toBeNull();
  });

  it('se van sin pedir: queda por resolver, y si gerencia ya lo resolvió no vuelve a entrar', async () => {
    const { reservaId } = await sentada(ANA, 1);
    await mesera().hace(liberarMesa, { mesaId: s.mesa(1) });
    expect(await porResolver()).toMatchObject([{ id: reservaId, sobraCentavos: ANTICIPO, cuenta: null }]);
    // No eran ellos: vuelve a esperarse, con su anticipo.
    await mesera().hace(levantar, { id: reservaId });
    expect(await porResolver()).toEqual([]);
    const { cuentaId } = await mesera().hace(sentar, { id: reservaId });
    expect((await ver(cuentaId)).anticipo).toMatchObject({ centavos: ANTICIPO });
    await mesera().hace(liberarMesa, { mesaId: s.mesa(1) });
    await r.como('Gerente').hace(resolverAnticipo, { id: reservaId, nota: 'Se le regresó en persona' });
    expect(await mesera().intenta(levantar, { id: reservaId })).toMatchObject({ ok: false });
  });

  it('una mesa que nadie reservó no trae anticipo, y el libro sigue diciendo lo que pagó', async () => {
    const { cuentaId } = await mesera().hace(abrirMesa, { mesaId: s.mesa(4), personas: 2 });
    expect((await ver(cuentaId)).anticipo).toBeNull();
    const { reservaId } = await sentada(ANA, 1);
    const { reservas } = await mesera().hace(verLibro, {});
    expect(reservas.find(({ id }) => id === reservaId)).toMatchObject({ estado: 'sentada', pagado: ANTICIPO, dinero: 'bien' });
  });
});
