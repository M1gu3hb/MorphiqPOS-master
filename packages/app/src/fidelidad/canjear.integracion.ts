import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { encender, leer, loQueEnsena, noPorque, ponerTarjeta, type TarjetaDePrueba } from '../pruebas/fidelidad.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { canjear } from './canjear.ts';
import { ponerDelEquipo } from './de-quien-es.ts';
import { DE_FABRICA } from './programa.ts';
import { sumarAMano } from './sumar.ts';
import { verTarjeta } from './ver.ts';

let s: Servicio;
let ana: TarjetaDePrueba;
beforeEach(async () => {
  s = await servicioDePrueba();
  ana = await ponerTarjeta(s);
});
afterAll(cerrarDb);

const PIN = { ok: false, error: { datos: { regla: 'PIN_DE_GERENCIA_REQUERIDO' } } };
const mano = (cuanto: number, tarjeta = ana.id) =>
  s.como('Gerente').hace(sumarAMano, { tarjeta, cuanto, motivo: 'Tarjeta de papel' });
const avance = async () => (await s.como('Mesera').hace(verTarjeta, { tarjeta: ana.id })).avance;
/** Cada lectura, con un código distinto: `lado` dice cuántos después. */
const lee = async (quien: Quien = 'Mesera', lado = 0) =>
  (await s.como(quien).hace(leer, { texto: loQueEnsena(s, ana, new Date(), lado) })).lectura;
const canjea = (
  premio: string,
  { quien = 'Mesera', lectura, vio = { saldo: 0, en: 0 }, tarjeta = ana.id, ...senas }: OtrasSenas & {
    readonly quien?: Quien;
    readonly lectura?: string;
    readonly vio?: { readonly saldo: number; readonly en: number };
    readonly tarjeta?: string;
  } = {},
) => s.como(quien, senas).intenta(canjear, { tarjeta, premio, vio, ...(lectura !== undefined && { lectura }) });
const canjes = () =>
  obtenerDb().selectFrom('fidelidad_movimientos').selectAll().where('tarjeta_id', '=', ana.id).where('que', '=', 'canje')
    .orderBy('orden').execute();

describe('canjear un premio ganado', () => {
  let cafe: string;
  beforeEach(async () => {
    await encender(s);
    await mano(3);
    await mano(1);
    cafe = (await avance()).ganados[0]?.id ?? '';
  });

  it('con el código del cliente lo hace quien atiende; el saldo no baja', async () => {
    expect(await canjea(cafe, { lectura: await lee() })).toMatchObject({ datos: { cuanto: 0, saldo: 4, gano: [] } });
    expect(await avance()).toMatchObject({ saldo: 4, ganados: [] });
    expect(await canjes()).toMatchObject([
      { sobre_id: cafe, premio: { id: 'cafe', costo: 1_400 }, como: 'codigo', empleado_id: s.empleo('Mesera'), autoriza_id: null },
    ]);
  });

  it('en la tarjeta de alguien del equipo lo autoriza gerencia, aunque enseñe su código, y nunca su dueño', async () => {
    const de = (empleadoId: string) => s.como('Dueña').hace(ponerDelEquipo, { tarjeta: ana.id, empleadoId });
    await de(s.empleo('Otro mesero'));
    expect((await s.como('Mesera').hace(verTarjeta, { tarjeta: ana.id })).delEquipo).toBe(true);
    const suya = await lee('Otro mesero');
    expect(await canjea(cafe, { quien: 'Otro mesero', lectura: suya })).toMatchObject(noPorque('es-tuya'));
    expect(await canjea(cafe, { quien: 'Otro mesero', lectura: suya, autoriza: 'Gerente' })).toMatchObject(noPorque('es-tuya'));
    const lectura = await lee('Mesera', 1);
    expect(await canjea(cafe, { lectura })).toMatchObject(PIN);
    await de(s.empleo('Gerente'));
    expect(await canjea(cafe, { quien: 'Gerente' })).toMatchObject(noPorque('es-tuya'));
    expect(await canjea(cafe, { lectura, autoriza: 'Gerente' })).toMatchObject(noPorque('es-tuya'));
    expect(await canjea(cafe, { lectura, autoriza: 'Dueña' })).toMatchObject({ ok: true });
    expect(await canjes()).toMatchObject([{ empleado_id: s.empleo('Mesera'), autoriza_id: s.empleo('Dueña') }]);
  });

  describe('la dueña, en la suya', () => {
    const suya = () => s.como('Dueña').hace(ponerDelEquipo, { tarjeta: ana.id, empleadoId: s.empleo('Dueña') });
    const yaNoTrabaja = (quien: Quien) =>
      obtenerDb().updateTable('empleos').set({ activo: false }).where('id', '=', s.empleo(quien)).execute();

    it('habiendo otra persona de gerencia, autoriza la otra', async () => {
      await suya();
      expect(await canjea(cafe, { quien: 'Dueña', autoriza: 'Dueña' })).toMatchObject(noPorque('es-tuya'));
      expect(await canjea(cafe, { lectura: await lee(), autoriza: 'Dueña' })).toMatchObject(noPorque('es-tuya'));
      expect(await canjea(cafe, { autoriza: 'Gerente' })).toMatchObject({ ok: true });
    });

    it('si es la única, canjea con su PIN, también desde su sesión, y queda anotado', async () => {
      await suya();
      await yaNoTrabaja('Gerente');
      expect(await canjea(cafe, { quien: 'Dueña' })).toMatchObject(PIN);
      expect(await canjea(cafe, { lectura: await lee() })).toMatchObject(PIN);
      expect(await canjea(cafe, { quien: 'Dueña', autoriza: 'Dueña' })).toMatchObject({ ok: true });
      expect(await canjes()).toMatchObject([{ empleado_id: s.empleo('Dueña'), autoriza_id: s.empleo('Dueña') }]);
      const { payload } = await obtenerDb()
        .selectFrom('auditoria')
        .select('payload')
        .where('organizacion_id', '=', s.negocio.organizacionId)
        .where('accion', '=', 'fidelidad.canjear')
        .where('entidad_id', '=', ana.id)
        .executeTakeFirstOrThrow();
      expect(payload).toMatchObject({ enLaSuya: true });
    });

    it('a mano no se suma, y es sólo para ella: nadie más canjea la suya con su PIN', async () => {
      await suya();
      await yaNoTrabaja('Gerente');
      const sumar = { tarjeta: ana.id, cuanto: 1, motivo: 'Tarjeta de papel' };
      expect(await s.como('Dueña', { autoriza: 'Dueña' }).intenta(sumarAMano, sumar)).toMatchObject(noPorque('es-tuya'));
      await s.como('Dueña').hace(ponerDelEquipo, { tarjeta: ana.id, empleadoId: s.empleo('Mesera') });
      const lectura = await lee();
      expect(await canjea(cafe, { lectura, autoriza: 'Dueña' })).toMatchObject(noPorque('es-tuya'));
      // Tampoco si además es el teléfono de la dueña.
      await sql`update personas p set telefono = t.telefono from empleos e, fidelidad_tarjetas t
                 where e.persona_id = p.id and e.id = ${s.empleo('Dueña')} and t.id = ${ana.id}`.execute(obtenerDb());
      expect(await canjea(cafe, { lectura, autoriza: 'Dueña' })).toMatchObject(noPorque('es-tuya'));
    });

    it('un gerente en la suya no, aunque sea el único; y la de un cliente la canjea ella como siempre', async () => {
      await s.como('Dueña').hace(ponerDelEquipo, { tarjeta: ana.id, empleadoId: s.empleo('Gerente') });
      await yaNoTrabaja('Dueña');
      expect(await canjea(cafe, { quien: 'Gerente', autoriza: 'Gerente' })).toMatchObject(noPorque('es-tuya'));
      await obtenerDb().updateTable('empleos').set({ activo: true }).where('id', '=', s.empleo('Dueña')).execute();
      await yaNoTrabaja('Gerente');
      expect(await canjea(cafe, { quien: 'Dueña' })).toMatchObject({ ok: true });
    });
  });

  it('una sola vez, también con dos aparatos en el mismo instante', async () => {
    const [una, otra] = [await lee(), await lee('Otro mesero', 1)];
    const juntos = await Promise.all([canjea(cafe, { lectura: una }), canjea(cafe, { quien: 'Otro mesero', lectura: otra })]);
    expect(juntos.map((uno) => uno.ok).toSorted()).toEqual([false, true]);
    expect(juntos.find((uno) => !uno.ok)).toMatchObject(noPorque('ya-canjeado', expect.stringMatching(/^\d{4}-/)));
    expect(await canjes()).toHaveLength(1);
  });

  it('sin código, con el fijo, con uno vencido o con el que leyó otra persona, pide el PIN', async () => {
    const { lectura: fija } = await s.como('Mesera').hace(leer, { texto: `MF1.${ana.llave}.A` });
    const deOtro = await lee('Otro mesero');
    const suya = await lee('Mesera', 1);
    const enCuatroMinutos = new Date(Date.now() + 4 * 60_000);
    for (const senas of [{}, { lectura: fija }, { lectura: deOtro }, { lectura: suya, ahora: enCuatroMinutos }]) {
      expect(await canjea(cafe, senas)).toMatchObject(PIN);
    }
    expect(await canjea(cafe, { autoriza: 'Gerente' })).toMatchObject({ ok: true });
    expect(await canjes()).toMatchObject([{ como: 'telefono', autoriza_id: s.empleo('Gerente') }]);
  });

  it('una lectura sirve para un canje', async () => {
    await mano(3);
    await mano(1);
    const postre = (await avance()).ganados[1]?.id ?? '';
    const lectura = await lee();
    expect(await canjea(cafe, { lectura })).toMatchObject({ ok: true });
    expect(await canjea(postre, { lectura })).toMatchObject(PIN);
    expect(await canjea(postre, { lectura: await lee('Mesera', 1) })).toMatchObject({ ok: true });
  });

  it('la lectura de una tarjeta no vale para otra', async () => {
    const beto = await ponerTarjeta(s, { nombre: 'Beto' });
    await mano(3, beto.id);
    await mano(1, beto.id);
    const suyo = (await s.como('Mesera').hace(verTarjeta, { tarjeta: beto.id })).avance.ganados[0]?.id ?? '';
    const lectura = await lee();
    expect(await canjea(suyo, { tarjeta: beto.id, lectura })).toMatchObject(PIN);
    // Ni el premio de otra tarjeta.
    expect(await canjea(suyo, { lectura })).toMatchObject(noPorque('sin-premio'));
  });

  it('el negocio dice quién canjea', async () => {
    await encender(s, { canjea: 'caja' });
    expect(await canjea(cafe, { lectura: await lee() })).toMatchObject(PIN);
    expect(await canjea(cafe, { quien: 'Cajero', lectura: await lee('Cajero', 1) })).toMatchObject({ ok: true });
  });
});

describe('cambiar puntos', () => {
  const premios = [
    { id: 'cafe', nombre: 'Café', en: 40, costo: 1_400 },
    { id: 'postre', nombre: 'Postre', en: 90, costo: 3_600 },
  ];
  beforeEach(async () => {
    await encender(s, { como: 'puntos', puntos: { ...DE_FABRICA.puntos, premios } });
    await mano(200);
  });

  it('se descuentan, y sólo si alcanza', async () => {
    expect(await canjea('postre', { lectura: await lee(), vio: { saldo: 200, en: 90 } })).toMatchObject({
      datos: { cuanto: -90, saldo: 110 },
    });
    expect(await canjea('postre', { quien: 'Gerente', vio: { saldo: 110, en: 90 } })).toMatchObject({ datos: { saldo: 20 } });
    expect(await canjea('cafe', { quien: 'Gerente', vio: { saldo: 20, en: 40 } })).toMatchObject(noPorque('no-alcanza', 20));
    expect((await avance()).saldo).toBe(20);
  });

  it('si el saldo o el precio ya no son los que se vieron, se detiene', async () => {
    expect(await canjea('cafe', { quien: 'Gerente', vio: { saldo: 199, en: 40 } })).toMatchObject(noPorque('cambio', 200));
    expect(await canjea('cafe', { quien: 'Gerente', vio: { saldo: 200, en: 30 } })).toMatchObject(noPorque('otro-precio', 40));
    expect(await canjea('nada', { quien: 'Gerente', vio: { saldo: 200, en: 30 } })).toMatchObject(noPorque('sin-premio'));
    const vio = { saldo: 200, en: 90 };
    const juntos = await Promise.all([canjea('postre', { quien: 'Gerente', vio }), canjea('postre', { quien: 'Dueña', vio })]);
    expect(juntos.map((uno) => uno.ok).toSorted()).toEqual([false, true]);
    expect(await canjes()).toHaveLength(1);
  });

  it('al cuarto del día ya pide el PIN', async () => {
    for (const saldo of [200, 160, 120]) {
      expect(await canjea('cafe', { quien: 'Gerente', vio: { saldo, en: 40 } })).toMatchObject({ ok: true });
    }
    const lectura = await lee();
    const vio = { saldo: 80, en: 40 };
    expect(await canjea('cafe', { lectura, vio })).toMatchObject(PIN);
    expect(await canjea('cafe', { lectura, vio, autoriza: 'Gerente' })).toMatchObject({ datos: { saldo: 40 } });
  });
});
