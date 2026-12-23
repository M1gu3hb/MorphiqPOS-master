import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { atender, regla } from '../pruebas/atender.ts';
import { debeHaber } from '../pruebas/caja.ts';
import { mientrasGuarda } from '../pruebas/cruce.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { abrirCaja } from './abrir.ts';
import { deshacerMovimiento, moverCaja } from './mover.ts';
import { verCaja } from './ver.ts';

/** La propina se entrega una sola vez: ni dos cajas, ni los dos motores, ni una cancelación la repiten. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
  await obtenerDb()
    .updateTable('sucursales')
    .set({ cajas_simultaneas: 2 })
    .where('id', '=', s.negocio.sucursalId)
    .execute();
  await enCaja().hace(abrirCaja, { fondoCentavos: 100_000 });
});
afterAll(cerrarDb);

const SOPA = 9_633;
const enCaja = (senas: OtrasSenas = {}) => s.como('Gerente', { aparato: 'caja', ...senas });
const enBarra = (senas: OtrasSenas = {}) => s.como('Dueña', { aparato: 'barra', ...senas });
const ver = async () => {
  const { caja } = await enCaja().hace(verCaja, {});
  if (caja === null) throw new Error('No hay caja.');
  return caja;
};
const seDebe = async () => (await ver()).propinaPorEntregarCentavos;
const enCajon = () => debeHaber(s);
const cobrada = async (mesa: number, propinaCentavos: number) => {
  const { id } = await atender(s, mesa, [['Sopa']]);
  await enCaja().hace(cobrar, {
    cuentaId: id,
    totalCentavos: SOPA,
    pagos: [{ metodo: 'efectivo', montoCentavos: SOPA, propinaCentavos }],
  });
  return id;
};
const entrega = (montoCentavos: number) =>
  ({ tipo: 'propina_entregada', montoCentavos }) as const;
const entregar = (montoCentavos: number) => enCaja().intenta(moverCaja, entrega(montoCentavos));
const cancelar = (cuentaId: string, senas: OtrasSenas = {}) =>
  enCaja(senas).hace(cancelarCobro, { cuentaId, motivo: 'Se cobró a otra mesa' });

/** Lo que deja escrito el motor viejo. */
const enElViejo = {
  /** `propinas.liquidar`: marca las cuentas. Con `deLaCaja`, además anota la salida del cajón. */
  async liquidar(ordenes: readonly string[], totalCentavos: number, deLaCaja = false) {
    const { organizacionId: organizacion_id, sucursalId: sucursal_id } = s.negocio;
    const cajaId = (await ver()).id;
    const { id } = await obtenerDb()
      .insertInto('liquidaciones_propina')
      .values({
        organizacion_id,
        sucursal_id,
        folio: 1n,
        rango_inicio: new Date(),
        rango_fin: new Date(),
        total_centavos: BigInt(totalCentavos),
        empleado_liquida_id: s.empleo('Gerente'),
        entregada_en_sesion_caja_id: deLaCaja ? cajaId : null,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await obtenerDb()
      .updateTable('ordenes')
      .set({ propina_liquidacion_id: id, propina_liquidada_en: new Date() })
      .where('id', 'in', [...ordenes])
      .execute();
    if (deLaCaja) await this.salida(cajaId, 'propina_entregada', totalCentavos, 'liquidacion', id);
  },
  /** `propinas.anotar_pasivo` y `propinas.entregar`: la deuda en positivo y la entrega en negativo. */
  async entregarPasivo(montoCentavos: number) {
    const { organizacionId: organizacion_id, sucursalId: sucursal_id } = s.negocio;
    const cajaId = (await ver()).id;
    const comun = {
      organizacion_id,
      sucursal_id,
      naturaleza: 'propina_por_entregar',
      titular_tipo: 'empleo',
      titular_id: s.empleo('Mesera'),
    };
    await obtenerDb()
      .insertInto('pasivos_terceros')
      .values({ ...comun, monto_centavos: BigInt(montoCentavos), referencia_tipo: 'propina' })
      .execute();
    const { id } = await obtenerDb()
      .insertInto('pasivos_terceros')
      .values({
        ...comun,
        monto_centavos: BigInt(-montoCentavos),
        referencia_tipo: 'entrega_propina',
        sesion_caja_id: cajaId,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await this.salida(cajaId, 'retiro', montoCentavos, 'pasivo', id);
  },
  async salida(cajaId: string, tipo: string, montoCentavos: number, que: string, cual: string) {
    await obtenerDb()
      .insertInto('movimientos_caja')
      .values({
        organizacion_id: s.negocio.organizacionId,
        sesion_caja_id: cajaId,
        tipo,
        monto_centavos: BigInt(-montoCentavos),
        referencia_tipo: que,
        referencia_id: cual,
        motivo: 'entrega de propina',
      })
      .execute();
  },
};

describe('la que ya entregó el motor viejo', () => {
  it('liquidada en la cuenta, sin renglón en pasivos: ya no se debe', async () => {
    const vieja = await cobrada(1, 1_500);
    await cobrada(2, 700);
    await enElViejo.liquidar([vieja], 1_500);
    const { rows } = await sql`select 1 from pasivos_terceros
      where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
    expect(rows).toHaveLength(0);
    expect(await seDebe()).toBe(700);
    expect(await entregar(701)).toMatchObject(regla('LIQUIDACION_INVALIDA'));
    expect(await entregar(700)).toMatchObject({ datos: { propinaPorEntregarCentavos: 0 } });
  });

  it('liquidada con dinero del cajón: sale en el corte y no se resta dos veces', async () => {
    const vieja = await cobrada(1, 1_500);
    await cobrada(2, 700);
    const antes = await enCajon();
    await enElViejo.liquidar([vieja], 1_500, true);
    expect(await seDebe()).toBe(700);
    expect(await enCajon()).toBe(antes - 1_500);
  });

  it('entregada como deuda con el empleado: se resta una vez', async () => {
    await cobrada(1, 1_500);
    await enElViejo.entregarPasivo(1_000);
    expect(await seDebe()).toBe(500);
    expect(await entregar(501)).toMatchObject(regla('LIQUIDACION_INVALIDA'));
    expect(await entregar(500)).toMatchObject({ datos: { propinaPorEntregarCentavos: 0 } });
    await cobrada(2, 700);
    expect(await seDebe()).toBe(700);
  });

  it('lo que el viejo sacó del cajón no se deshace aquí: allá seguiría entregado', async () => {
    const vieja = await cobrada(1, 1_500);
    await enElViejo.liquidar([vieja], 1_500, true);
    await cobrada(2, 1_000);
    await enElViejo.entregarPasivo(1_000);
    const { id: cajaId, movimientos } = await ver();
    expect(movimientos).toHaveLength(2);
    for (const { id: movimientoId } of movimientos) {
      expect(await enCaja().intenta(deshacerMovimiento, { cajaId, movimientoId })).toMatchObject(
        regla('MOVIMIENTO_NO_PERMITIDO'),
      );
    }
  });
});

describe('dos cajas a la vez', () => {
  beforeEach(async () => {
    await enBarra().hace(abrirCaja, { fondoCentavos: 100_000 });
  });

  it('la misma propina sale de una sola', async () => {
    await cobrada(1, 1_500);
    const [una, otra] = await mientrasGuarda(
      (antesDeGuardar) => enCaja({ antesDeGuardar }).intenta(moverCaja, entrega(1_500)),
      () => enBarra().intenta(moverCaja, entrega(1_500)),
    );
    expect(una).toMatchObject({ ok: true });
    expect(otra).toMatchObject(regla('LIQUIDACION_INVALIDA'));
    expect(await seDebe()).toBe(0);
  });

  it('una la entrega mientras la otra cancela ese cobro: quien cancela se entera', async () => {
    const cuentaId = await cobrada(1, 1_500);
    const [, cancelada] = await mientrasGuarda(
      (antesDeGuardar) => enBarra({ antesDeGuardar }).hace(moverCaja, entrega(1_500)),
      () => cancelar(cuentaId),
    );
    expect(cancelada).toMatchObject({ propinaYaEntregadaCentavos: 1_500 });
    expect(await seDebe()).toBe(0);
  });

  it('una la cancela mientras la otra la entrega: ya no hay qué entregar', async () => {
    const cuentaId = await cobrada(1, 1_500);
    const [cancelada, entregada] = await mientrasGuarda(
      (antesDeGuardar) => cancelar(cuentaId, { antesDeGuardar }),
      () => enBarra().intenta(moverCaja, entrega(1_500)),
    );
    expect(cancelada).toMatchObject({ propinaYaEntregadaCentavos: 0 });
    expect(entregada).toMatchObject(regla('LIQUIDACION_INVALIDA'));
  });
});

describe('cancelar un cobro cuya propina ya se entregó', () => {
  /** Lo que dice el corte: de cada ticket devuelto, cuánta de su propina ya tenía el equipo. */
  const enElCorte = async () =>
    Object.fromEntries(
      (await ver()).devueltos.map((uno) => [uno.cuentaId, uno.propinaYaEntregadaCentavos]),
    );
  const deshacerLaUltima = async () => {
    const { id: cajaId, movimientos } = await ver();
    await enCaja().hace(deshacerMovimiento, { cajaId, movimientoId: movimientos.at(-1)?.id ?? '' });
  };

  it('lo dice con su monto, sale en el corte, y la de la siguiente mesa se entrega completa', async () => {
    const cuentaId = await cobrada(1, 1_500);
    expect(await entregar(1_500)).toMatchObject({ ok: true });
    const hecho = await cancelar(cuentaId);
    expect(hecho).toMatchObject({
      devuelto: [{ metodo: 'efectivo', montoCentavos: SOPA, propinaCentavos: 1_500 }],
      propinaYaEntregadaCentavos: 1_500,
    });
    expect((await ver()).devueltos).toMatchObject([
      { cuentaId, propinaCentavos: 1_500, propinaYaEntregadaCentavos: 1_500 },
    ]);
    // Salieron dos veces: con el equipo y con el cliente. El corte lo dice, y nadie más lo paga.
    expect(await enCajon()).toBe(100_000 - 1_500);
    expect(await seDebe()).toBe(0);
    await cobrada(2, 1_500);
    expect(await seDebe()).toBe(1_500);
    expect(await entregar(1_500)).toMatchObject({ datos: { propinaPorEntregarCentavos: 0 } });
    // Un segundo toque no devuelve ni avisa otra vez.
    expect(await cancelar(cuentaId)).toMatchObject({ devuelto: [], propinaYaEntregadaCentavos: 0 });
  });

  it('no toca la de otra mesa que todavía se debe', async () => {
    const cuentaId = await cobrada(1, 1_500);
    await entregar(1_500);
    await cobrada(2, 1_500);
    expect(await cancelar(cuentaId)).toMatchObject({ propinaYaEntregadaCentavos: 1_500 });
    expect(await seDebe()).toBe(1_500);
  });

  it('entregada a medias: primero sale la más vieja, y de cada una se sabe cuánto', async () => {
    const primera = await cobrada(1, 1_500);
    const segunda = await cobrada(2, 1_000);
    const tercera = await cobrada(3, 400);
    await entregar(1_800);
    expect(await seDebe()).toBe(1_100);
    // La que ya salió completa no se vuelve a sumar cada vez que se ve la caja.
    const { rows } = await sql<{ completa: boolean }>`
      select propina_entregada_en is not null as completa from pagos
       where organizacion_id = ${s.negocio.organizacionId} order by created_at`.execute(obtenerDb());
    expect(rows.map(({ completa }) => completa)).toEqual([true, false, false]);
    expect(await cancelar(segunda)).toMatchObject({ propinaYaEntregadaCentavos: 300 });
    expect(await seDebe()).toBe(400);
    expect(await cancelar(tercera)).toMatchObject({ propinaYaEntregadaCentavos: 0 });
    expect(await seDebe()).toBe(0);
    expect(await cancelar(primera)).toMatchObject({ propinaYaEntregadaCentavos: 1_500 });
    expect(await seDebe()).toBe(0);
  });

  it('una pagada de dos formas suma lo de las dos', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    await enCaja().hace(cobrar, {
      cuentaId,
      totalCentavos: SOPA,
      pagos: [
        { metodo: 'tarjeta', montoCentavos: 5_000, propinaCentavos: 600 },
        { metodo: 'efectivo', montoCentavos: 4_633, propinaCentavos: 400 },
      ],
    });
    await entregar(900);
    expect(await cancelar(cuentaId)).toMatchObject({ propinaYaEntregadaCentavos: 900 });
    expect(await seDebe()).toBe(0);
  });

  it('si el equipo la regresa, se deshace la entrega y sólo se debe la de las demás', async () => {
    const cuentaId = await cobrada(1, 1_500);
    await cobrada(2, 700);
    await entregar(2_200);
    await cancelar(cuentaId);
    expect(await enElCorte()).toEqual({ [cuentaId]: 1_500 });
    await deshacerLaUltima();
    // Ya no salió dos veces: el corte deja de decirlo.
    expect(await enElCorte()).toEqual({ [cuentaId]: 0 });
    expect(await seDebe()).toBe(700);
    expect(await enCajon()).toBe(100_000 + SOPA + 700);
    expect(await entregar(700)).toMatchObject({ datos: { propinaPorEntregarCentavos: 0 } });
  });

  it('entregada en dos veces, deshacer una sólo quita la suya', async () => {
    const cuentaId = await cobrada(1, 1_500);
    await entregar(1_000);
    await cancelar(cuentaId);
    const otra = await cobrada(2, 900);
    await entregar(400);
    await entregar(500);
    await cancelar(otra);
    expect(await enElCorte()).toEqual({ [cuentaId]: 1_000, [otra]: 900 });
    await deshacerLaUltima();
    expect(await enElCorte()).toEqual({ [cuentaId]: 1_000, [otra]: 400 });
  });

  it('la que liquidó el motor viejo también cuenta como entregada', async () => {
    const vieja = await cobrada(1, 1_500);
    await enElViejo.liquidar([vieja], 1_500);
    await cobrada(2, 700);
    expect(await cancelar(vieja)).toMatchObject({ propinaYaEntregadaCentavos: 1_500 });
    expect(await enElCorte()).toEqual({ [vieja]: 1_500 });
    expect(await seDebe()).toBe(700);
  });

  it('la que el viejo entregó sin decir de qué mesa se toma de la más vieja', async () => {
    const vieja = await cobrada(1, 1_500);
    await enElViejo.entregarPasivo(1_500);
    await cobrada(2, 700);
    expect(await cancelar(vieja)).toMatchObject({ propinaYaEntregadaCentavos: 1_500 });
    expect(await seDebe()).toBe(700);
    expect(await entregar(700)).toMatchObject({ datos: { propinaPorEntregarCentavos: 0 } });
  });

  it('y lo que se entregue aquí después sale de las que siguen', async () => {
    await cobrada(1, 1_500);
    await enElViejo.entregarPasivo(1_500);
    const nueva = await cobrada(2, 700);
    expect(await entregar(700)).toMatchObject({ datos: { propinaPorEntregarCentavos: 0 } });
    expect(await cancelar(nueva)).toMatchObject({ propinaYaEntregadaCentavos: 700 });
  });
});
