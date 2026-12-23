import type { PropinasEnPantalla } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { guardarRenglones } from '../orden/guardar.ts';
import { pasarMesa } from '../mesas/mover.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { cajaConCorte } from '../pruebas/caja.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { abrirCaja } from './abrir.ts';
import { cerrarCaja } from './cerrar.ts';
import { deshacerMovimiento, moverCaja } from './mover.ts';
import { darPropina, entregarPropinas, verPropinas } from './propinas.ts';
import { fijarReglas } from './reglas.ts';

/** La propina es de quien atendía la mesa al cobrarse, no de quien cobró. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
  await cajero().hace(abrirCaja, { fondoCentavos: 100_000 });
});
afterAll(cerrarDb);

const SOPA = 9_633;
const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const pasar = (cuentaId: string, a: Quien) =>
  s.como('Gerente').hace(pasarMesa, { cuentaId, meseroId: s.empleo(a) });
const abonar = (cuentaId: string, montoCentavos: number, propinaCentavos: number, totalCentavos: number) =>
  cajero().hace(cobrar, {
    cuentaId,
    abono: true,
    totalCentavos,
    pagos: [{ metodo: 'efectivo', montoCentavos, propinaCentavos }],
  });
const deQuien = async (cuentaId: string) =>
  (
    await obtenerDb()
      .selectFrom('pagos')
      .select(['empleado_atiende_id as atendia', 'propina_centavos as propina', 'propina_cocina_pct as cocina'])
      .where('orden_id', '=', cuentaId)
      .orderBy('created_at')
      .execute()
  ).map(({ atendia, propina, cocina }) => [atendia, Number(propina), cocina]);

describe('cada pago dice de quién es su propina', () => {
  it('si la mesa cambió de mano a medio pagar, cada parte es de quien la tenía en ese momento', async () => {
    const { id } = await atender(s, 1, [['Sopa']]);
    await abonar(id, 5_000, 500, SOPA);
    await pasar(id, 'Otro mesero');
    await cajero().hace(cobrar, {
      cuentaId: id,
      totalCentavos: 4_633,
      pagos: [{ metodo: 'efectivo', montoCentavos: 4_633, propinaCentavos: 700 }],
    });
    expect(await deQuien(id)).toEqual([
      [s.empleo('Mesera'), 500, 0],
      [s.empleo('Otro mesero'), 700, 0],
    ]);
  });

  it('la parte de cocina es la que había al cobrar; cambiarla no mueve lo ya cobrado', async () => {
    const deCocina = (cocina: number) => s.como('Dueña').hace(fijarReglas, { cocina });
    const { id } = await atender(s, 1, [['Sopa']]);
    await deCocina(30);
    await abonar(id, 5_000, 500, SOPA);
    await deCocina(10);
    await abonar(id, 1_000, 100, 4_633);
    expect(await deQuien(id)).toEqual([
      [s.empleo('Mesera'), 500, 30],
      [s.empleo('Mesera'), 100, 10],
    ]);
  });

  it('en uno para llevar no hay quien atienda: queda sin asignar, aunque alguien lo haya tomado', async () => {
    await s.como('Dueña').hace(fijarReglas, { cocina: 30 });
    const { id } = await s.como('Mesera').hace(abrirParaLlevar, {});
    await s.como('Mesera').hace(guardarRenglones, {
      cuentaId: id,
      agregar: [{ productoId: s.platillo('Sopa'), cantidad: 1 }],
    });
    await abonar(id, 5_000, 500, SOPA);
    expect(await deQuien(id)).toEqual([[null, 500, 30]]);
  });
});

describe('la propina de cada quien', () => {
  const ver = () => cajaConCorte(s);
  const propinas = async () => cajero().hace(verPropinas, { cajaId: (await ver()).id });
  /** Nombre (o para quién), lo que toca, lo entregado y lo que falta. */
  const resumen = ({ propinas: todas }: PropinasEnPantalla) =>
    todas.map((p) => [p.persona?.nombre ?? p.para, p.tocaCentavos, p.entregadoCentavos, p.faltaCentavos]);
  const lista = async () => resumen(await propinas());
  const cobrada = async (mesa: number, propinaCentavos: number, metodo: 'efectivo' | 'tarjeta' = 'efectivo') => {
    const { id } = await atender(s, mesa, [['Sopa']]);
    await cajero().hace(cobrar, {
      cuentaId: id,
      totalCentavos: SOPA,
      pagos: [{ metodo, montoCentavos: SOPA, propinaCentavos }],
    });
    return id;
  };
  const deOtro = async (mesa: number, propinaCentavos: number) => {
    const { id } = await atender(s, mesa, [['Sopa']]);
    await pasar(id, 'Otro mesero');
    await abonar(id, SOPA - 1, propinaCentavos, SOPA);
    return id;
  };
  const llevar = async (propinaCentavos: number) => {
    const { id } = await s.como('Mesera').hace(abrirParaLlevar, {});
    await s.como('Mesera').hace(guardarRenglones, {
      cuentaId: id,
      agregar: [{ productoId: s.platillo('Sopa'), cantidad: 1 }],
    });
    await cajero().hace(cobrar, {
      cuentaId: id,
      totalCentavos: SOPA,
      pagos: [{ metodo: 'efectivo', montoCentavos: SOPA, propinaCentavos }],
    });
    return id;
  };
  const gerencia = { autoriza: 'Gerente' } as const;
  const entregar = async (
    entregas: readonly { readonly a: Quien | 'cocina'; readonly centavos: number }[],
    senas: OtrasSenas = gerencia,
  ) =>
    s.como('Cajero', { aparato: 'caja', ...senas }).intenta(entregarPropinas, {
      cajaId: (await ver()).id,
      entregas: entregas.map(({ a, centavos }) => ({ a: a === 'cocina' ? a : s.empleo(a), centavos })),
    });

  it('cada quien lo suyo, cocina lo que decidió la dueña y lo demás sin asignar; suma lo que se debe', async () => {
    await s.como('Dueña').hace(fijarReglas, { cocina: 30 });
    await cobrada(1, 1_001, 'tarjeta');
    await deOtro(2, 505);
    const paraLlevar = await llevar(99);
    // Cocina se redondea hacia abajo: 300 de 1,001, 151 de 505 y 29 de 99.
    const { propinas: todas, sinAsignar } = await propinas();
    expect(resumen({ propinas: todas, sinAsignar })).toEqual([
      ['Mesera', 701, 0, 701],
      ['Otro mesero', 354, 0, 354],
      ['cocina', 480, 0, 480],
      ['sin_asignar', 70, 0, 70],
    ]);
    expect(todas.map((p) => [p.cuentas, p.de])).toEqual([
      [1, [{ metodo: 'tarjeta', centavos: 701 }]],
      [1, [{ metodo: 'efectivo', centavos: 354 }]],
      [
        3,
        [
          { metodo: 'efectivo', centavos: 180 },
          { metodo: 'tarjeta', centavos: 300 },
        ],
      ],
      [1, [{ metodo: 'efectivo', centavos: 70 }]],
    ]);
    expect(sinAsignar).toMatchObject([{ cuentaId: paraLlevar, mesa: null, centavos: 70 }]);
    expect((await ver()).propinaPorEntregarCentavos).toBe(1_001 + 505 + 99);
  });

  it('el corte dice de quién es la de este turno, ya sin la devuelta', async () => {
    await s.como('Dueña').hace(fijarReglas, { cocina: 30 });
    const cancelada = await cobrada(1, 1_001);
    await cobrada(2, 1_000);
    await llevar(99);
    await cajero(gerencia).hace(cancelarCobro, { cuentaId: cancelada, motivo: 'Se cobró mal' });
    const { corte } = await ver();
    expect(corte.propinas).toEqual([
      { para: 'persona', empleoId: s.empleo('Mesera'), nombre: 'Mesera', centavos: 700 },
      { para: 'cocina', empleoId: null, nombre: null, centavos: 329 },
      { para: 'sin_asignar', empleoId: null, nombre: null, centavos: 70 },
    ]);
    expect(corte.propinas.reduce((suma, p) => suma + p.centavos, 0)).toBe(corte.propinaCentavos);
  });

  it('se entrega a varios de un toque, sale del cajón y dice para quién fue', async () => {
    await s.como('Dueña').hace(fijarReglas, { cocina: 30 });
    await cobrada(1, 1_000);
    await deOtro(2, 500);
    const antes = (await ver()).corte.esperadoCentavos;
    const varias = [
      { a: 'Mesera', centavos: 700 },
      { a: 'cocina', centavos: 400 },
    ] as const;
    expect(await entregar(varias, {})).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    const hecho = await entregar(varias);
    expect(hecho).toMatchObject({ ok: true });
    expect(await lista()).toEqual([
      ['Mesera', 700, 700, 0],
      ['Otro mesero', 350, 0, 350],
      ['cocina', 450, 400, 50],
    ]);
    const { corte, movimientos, propinaPorEntregarCentavos } = await ver();
    expect(corte.esperadoCentavos).toBe(antes - 1_100);
    expect(propinaPorEntregarCentavos).toBe(400);
    expect(movimientos.map((m) => [m.tipo, m.motivo, m.montoCentavos, m.autorizo]).sort()).toEqual([
      ['propina_entregada', 'Propina de Mesera', -700, 'Gerente'],
      ['propina_entregada', 'Propina de cocina', -400, 'Gerente'],
    ]);
  });

  it('nunca más de lo suyo ni de lo que hay; si una no se puede, ninguna sale', async () => {
    await cobrada(1, 1_000, 'tarjeta');
    await deOtro(2, 500);
    const mal = regla('LIQUIDACION_INVALIDA');
    expect(await entregar([{ a: 'Mesera', centavos: 1_001 }])).toMatchObject(mal);
    expect(await entregar([{ a: 'cocina', centavos: 1 }])).toMatchObject(mal);
    expect(
      await entregar([
        { a: 'Mesera', centavos: 1_000 },
        { a: 'Otro mesero', centavos: 501 },
      ]),
    ).toMatchObject(mal);
    const dosVeces = { a: 'Mesera', centavos: 500 } as const;
    expect(await entregar([dosVeces, dosVeces])).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    const { esperadoCentavos } = (await ver()).corte;
    await cajero(gerencia).hace(moverCaja, {
      tipo: 'retiro',
      montoCentavos: esperadoCentavos - 1_499,
      motivo: 'A la caja fuerte',
    });
    expect(
      await entregar([
        { a: 'Mesera', centavos: 1_000 },
        { a: 'Otro mesero', centavos: 500 },
      ]),
    ).toMatchObject(regla('EFECTIVO_INSUFICIENTE'));
    expect(await lista()).toEqual([
      ['Mesera', 1_000, 0, 1_000],
      ['Otro mesero', 500, 0, 500],
    ]);
  });

  it('darle a uno no baja lo de otro, aunque lo del otro sea más viejo', async () => {
    await cobrada(1, 1_000);
    await deOtro(2, 500);
    expect(await entregar([{ a: 'Otro mesero', centavos: 300 }])).toMatchObject({ ok: true });
    expect(await lista()).toEqual([
      ['Mesera', 1_000, 0, 1_000],
      ['Otro mesero', 500, 300, 200],
    ]);
  });

  it('en dos veces, y deshacer la última sólo le quita ésa', async () => {
    await cobrada(1, 300);
    await cobrada(2, 700);
    await entregar([{ a: 'Mesera', centavos: 400 }]);
    await entregar([{ a: 'Mesera', centavos: 600 }]);
    const { propinas: todas } = await propinas();
    expect(todas).toMatchObject([{ entregadoCentavos: 1_000, faltaCentavos: 0 }]);
    const movimientoId = todas[0]?.ultimaEntregaId ?? '';
    await cajero().hace(deshacerMovimiento, { cajaId: (await ver()).id, movimientoId });
    expect(await lista()).toEqual([['Mesera', 1_000, 400, 600]]);
    expect((await propinas()).propinas[0]?.ultimaEntregaId).not.toBe(movimientoId);
  });

  it('la que ya se entregó completa no sale en el turno siguiente', async () => {
    await cobrada(1, 300);
    await entregar([{ a: 'Mesera', centavos: 300 }]);
    const { corte } = await ver();
    await cajero().hace(cerrarCaja, {
      contadoCentavos: corte.esperadoCentavos,
      fondoDeMananaCentavos: 50_000,
    });
    await cajero().hace(abrirCaja, { fondoCentavos: 50_000 });
    expect(await lista()).toEqual([]);
    // La que se debe de otro día, sí.
    await cobrada(2, 200);
    expect(await lista()).toEqual([['Mesera', 200, 0, 200]]);
  });

  it('la que sale sin decir a quién baja primero lo de quien atendía', async () => {
    await s.como('Dueña').hace(fijarReglas, { cocina: 30 });
    await cobrada(1, 1_000);
    const sinDecir = (montoCentavos: number) =>
      cajero(gerencia).hace(moverCaja, { tipo: 'propina_entregada', montoCentavos });
    await sinDecir(600);
    expect(await lista()).toEqual([
      ['Mesera', 700, 600, 100],
      ['cocina', 300, 0, 300],
    ]);
    // Nadie la reclama como suya: no se deshace desde su renglón.
    expect((await propinas()).propinas.map((p) => p.ultimaEntregaId)).toEqual([null, null]);
    await sinDecir(200);
    expect(await lista()).toEqual([
      ['Mesera', 700, 700, 0],
      ['cocina', 300, 100, 200],
    ]);
    expect(await entregar([{ a: 'cocina', centavos: 201 }])).toMatchObject(regla('LIQUIDACION_INVALIDA'));
    expect(await entregar([{ a: 'cocina', centavos: 200 }])).toMatchObject({ ok: true });
    expect((await ver()).propinaPorEntregarCentavos).toBe(0);
  });

  it('la que el motor viejo entregó sin decir de qué mesa baja la más vieja, y no se vuelve a dar', async () => {
    await cobrada(1, 1_000);
    await deOtro(2, 500);
    await obtenerDb()
      .insertInto('pasivos_terceros')
      .values({
        organizacion_id: s.negocio.organizacionId,
        sucursal_id: s.negocio.sucursalId,
        titular_tipo: 'empleo',
        titular_id: s.empleo('Mesera'),
        naturaleza: 'propina_por_entregar',
        monto_centavos: -1_200n,
        referencia_tipo: 'entrega_propina',
      })
      .execute();
    expect(await lista()).toEqual([
      ['Mesera', 1_000, 1_000, 0],
      ['Otro mesero', 500, 200, 300],
    ]);
    expect(await entregar([{ a: 'Mesera', centavos: 1 }])).toMatchObject(regla('LIQUIDACION_INVALIDA'));
    expect(await entregar([{ a: 'Otro mesero', centavos: 300 }])).toMatchObject({ ok: true });
    expect((await ver()).propinaPorEntregarCentavos).toBe(0);
  });

  it('la misma no sale dos veces, aunque la pidan a la vez', async () => {
    await cobrada(1, 1_000);
    const dos = await Promise.all([1, 2].map(() => entregar([{ a: 'Mesera', centavos: 700 }])));
    expect(dos.filter((uno) => uno.ok)).toHaveLength(1);
    expect(dos.find((uno) => !uno.ok)).toMatchObject(regla('LIQUIDACION_INVALIDA'));
  });

  it('ni desde dos cajas a la vez', async () => {
    await cobrada(1, 1_000);
    const { id: una } = await ver();
    await obtenerDb()
      .updateTable('sucursales')
      .set({ cajas_simultaneas: 2 })
      .where('id', '=', s.negocio.sucursalId)
      .execute();
    const enBarra = s.como('Dueña', { aparato: 'barra' });
    const { cajaId: otra } = await enBarra.hace(abrirCaja, { fondoCentavos: 100_000 });
    const entregas = [{ a: s.empleo('Mesera'), centavos: 700 }];
    const dos = await Promise.all([
      cajero(gerencia).intenta(entregarPropinas, { cajaId: una, entregas }),
      enBarra.intenta(entregarPropinas, { cajaId: otra, entregas }),
    ]);
    expect(dos.filter((cada) => cada.ok)).toHaveLength(1);
    expect(dos.find((cada) => !cada.ok)).toMatchObject(regla('LIQUIDACION_INVALIDA'));
  });

  it('quien sólo atiende no ve las de los demás', async () => {
    expect(await s.como('Mesera').intenta(verPropinas, {})).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
  });

  describe('lo que está sin asignar', () => {
    const dar = (cuentas: readonly string[], a: Quien, de: Quien | null = null, senas: OtrasSenas = gerencia) =>
      s.como('Cajero', { aparato: 'caja', ...senas }).intenta(darPropina, {
        cuentas: [...cuentas],
        de: de && s.empleo(de),
        a: s.empleo(a),
      });

    it('se le da a alguien con el PIN de gerencia, y si fue a quien no era, se corrige', async () => {
      await s.como('Dueña').hace(fijarReglas, { cocina: 30 });
      const uno = await llevar(100);
      const dos = await llevar(200);
      await cobrada(1, 1_000);
      expect(await dar([uno], 'Mesera', null, {})).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
      const hecho = await dar([uno], 'Otro mesero');
      if (!hecho.ok) throw new Error(hecho.error.mensaje);
      expect(resumen(hecho.datos)).toEqual([
        ['Mesera', 700, 0, 700],
        ['Otro mesero', 70, 0, 70],
        ['cocina', 390, 0, 390],
        ['sin_asignar', 140, 0, 140],
      ]);
      expect(hecho.datos.sinAsignar).toMatchObject([{ cuentaId: dos, centavos: 140 }]);
      expect(await dar([uno], 'Cajero', 'Otro mesero')).toMatchObject({ ok: true });
      expect((await lista()).map(([quien, toca]) => [quien, toca])).toEqual([
        ['Mesera', 700],
        ['Cajero', 70],
        ['cocina', 390],
        ['sin_asignar', 140],
      ]);
      const { payload } = await obtenerDb()
        .selectFrom('auditoria')
        .select('payload')
        .where('organizacion_id', '=', s.negocio.organizacionId)
        .where('accion', '=', 'propinas.dar')
        .orderBy('id', 'desc')
        .limit(1)
        .executeTakeFirstOrThrow();
      expect(payload).toMatchObject({ cuentas: [uno], de: s.empleo('Otro mesero'), a: s.empleo('Cajero') });
    });

    it('no se mueve la que tiene dueño, la que ya se entregó ni la de otro negocio', async () => {
      const suya = await cobrada(1, 1_000);
      const no = regla('PROPINA_YA_LIQUIDADA');
      expect(await dar([suya], 'Otro mesero')).toMatchObject(no);
      expect(await lista()).toEqual([['Mesera', 1_000, 0, 1_000]]);
      await entregar([{ a: 'Mesera', centavos: 1 }]);
      expect(await dar([suya], 'Otro mesero', 'Mesera')).toMatchObject(no);

      const paraLlevar = await llevar(100);
      const ajeno = await servicioDePrueba();
      expect(
        await ajeno.como('Dueña').intenta(darPropina, { cuentas: [paraLlevar], de: null, a: ajeno.empleo('Mesera') }),
      ).toMatchObject({ ok: false });
      expect(
        await cajero(gerencia).intenta(darPropina, { cuentas: [paraLlevar], de: null, a: ajeno.empleo('Mesera') }),
      ).toMatchObject(regla('ACCESO_NO_ENCONTRADO'));
      expect((await propinas()).sinAsignar).toMatchObject([{ cuentaId: paraLlevar, centavos: 100 }]);
    });
  });
});
