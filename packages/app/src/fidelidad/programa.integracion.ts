import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { encender, leer, loQueEnsena, noPorque, ponerTarjeta, SECRETO } from '../pruebas/fidelidad.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { canjear } from './canjear.ts';
import { guardarCara } from './cara.ts';
import { DE_FABRICA, guardarPrograma, verEnServicio, verPrograma } from './programa.ts';
import { sumarAMano, verCuentasPorSumar } from './sumar.ts';
import { buscarTarjeta, verTarjeta } from './ver.ts';

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const enLaBase = () =>
  obtenerDb()
    .selectFrom('fidelidad_programas')
    .selectAll()
    .where('organizacion_id', '=', s.negocio.organizacionId)
    .executeTakeFirst();

describe('las reglas de la tarjeta', () => {
  it('de fábrica está apagada, y apagada no hace nada', async () => {
    expect(await s.como('Gerente').hace(verPrograma, {})).toEqual({ programa: DE_FABRICA, version: 0 });
    expect(await s.como('Mesera').hace(verEnServicio(SECRETO), {})).toEqual({
      encendido: false, enCobrar: false, como: 'visitas', canjea: 'piso', cuantas: 8, cara: null, enlaces: false,
    });
    const tarjeta = await ponerTarjeta(s);
    const [dueña, una] = [s.como('Dueña'), { tarjeta: tarjeta.id }];
    const todas = [
      await dueña.intenta(leer, { texto: loQueEnsena(s, tarjeta) }),
      await dueña.intenta(buscarTarjeta, { texto: 'Ana' }),
      await dueña.intenta(verTarjeta, una),
      await dueña.intenta(verCuentasPorSumar, {}),
      await dueña.intenta(sumarAMano, { ...una, cuanto: 1, motivo: 'Se nos pasó' }),
      await dueña.intenta(canjear, { ...una, premio: 'cafe', vio: { saldo: 0, en: 0 } }),
    ];
    for (const una of todas) expect(una).toMatchObject(noPorque('apagado'));
  });

  it('las cambia la dirección; gerencia las ve y el piso sólo sabe si está encendida', async () => {
    const entrada = { programa: { ...DE_FABRICA, encendido: true }, version: 0 };
    for (const quien of ['Gerente', 'Cajero', 'Mesera'] as const) {
      expect(await s.como(quien).intenta(guardarPrograma, entrada)).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    }
    expect(await s.como('Cajero').intenta(verPrograma, {})).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    expect(await s.como('Dueña').hace(guardarPrograma, entrada)).toEqual({ programa: entrada.programa, version: 1 });
    expect(await s.como('Gerente').hace(verPrograma, {})).toEqual({ programa: entrada.programa, version: 1 });
    expect(await s.como('Mesera').hace(verEnServicio(SECRETO), {})).toMatchObject({ encendido: true, enlaces: true });
    // Y cómo se ve la tarjeta, que el piso enseña pero no cambia.
    const cara = { diseno: 'talavera', cambios: { color: '#0a4d8c' } } as const;
    await s.como('Dueña').hace(guardarCara, { cara, version: 0 });
    expect(await s.como('Mesera').hace(verEnServicio(SECRETO), {})).toMatchObject({ cara, cuantas: 8 });
    // Sin la llave de los clientes en el servidor no hay enlaces que dar.
    expect(await s.como('Mesera').hace(verEnServicio(null), {})).toMatchObject({ encendido: true, enlaces: false });
  });

  it('con una versión vieja no se encima, tampoco la primera vez ni si dos guardan juntos', async () => {
    const guarda = (version: number, minimo = 0) =>
      s.como('Dueña').intenta(guardarPrograma, {
        programa: { ...DE_FABRICA, visitas: { ...DE_FABRICA.visitas, minimo } },
        version,
      });
    const juntos = await Promise.all([guarda(0, 100), guarda(0, 200)]);
    expect(juntos.map((uno) => uno.ok).toSorted()).toEqual([false, true]);
    expect(await guarda(0, 300)).toMatchObject({ error: { codigo: 'CONFLICTO_ESTADO' } });
    expect(await guarda(5, 300)).toMatchObject({ error: { codigo: 'CONFLICTO_ESTADO' } });
    expect(await guarda(1, 400)).toMatchObject({ datos: { version: 2 } });
    expect((await enLaBase())?.programa).toMatchObject({ visitas: { minimo: 400 } });
  });

  it('no guarda reglas que no cuadran', async () => {
    const { visitas, puntos } = DE_FABRICA;
    const [cafe, postre] = visitas.premios;
    const malas = [
      { visitas: { ...visitas, cuantas: 10 } },
      { visitas: { ...visitas, premios: [postre, cafe] } },
      { visitas: { ...visitas, premios: [{ ...cafe, id: 'postre' }, postre] } },
      { visitas: { ...visitas, premios: [{ ...cafe, en: 8 }, postre] } },
      { visitas: { ...visitas, premios: [] } },
      { visitas: { ...visitas, minimo: -1 } },
      { puntos: { ...puntos, porCada: 10.5 } },
      { puntos: { ...puntos, porCada: 0 } },
      { puntos: { ...puntos, premios: [{ ...cafe, nombre: 'Café <b>' }] } },
      { caduca: 5 },
      { topes: { porDia: 0 } },
      { canjea: 'cualquiera' },
      { fuera: ['bebidas'] },
      { otra: true },
    ];
    for (const mala of malas) {
      const entrada = { programa: { ...DE_FABRICA, ...mala }, version: 0 };
      expect([mala, await s.como('Dueña').intenta(guardarPrograma, entrada)]).toMatchObject([
        mala, { ok: false, error: { codigo: 'ENTRADA_INVALIDA' } },
      ]);
    }
  });

  it('si una regla nueva cambia lo que la gente ya juntó, primero lo dice; enterada la dueña, se guarda', async () => {
    const conVisitas = (cuantas: number) => ({
      ...DE_FABRICA, encendido: true, visitas: { cuantas, minimo: 0, premios: [{ id: 'postre', nombre: 'Postre', en: cuantas, costo: 0 }] },
    });
    const { version } = await encender(s, conVisitas(8));
    const [ana, beto] = [await ponerTarjeta(s), await ponerTarjeta(s, { nombre: 'Beto' })];
    await ponerTarjeta(s, { nombre: 'Sin nada' });
    const mano = (tarjeta: string, cuanto: number) =>
      s.como('Gerente').hace(sumarAMano, { tarjeta, cuanto, motivo: 'Tarjeta de papel' });
    for (const cuanto of [3, 2]) await mano(ana.id, cuanto);
    await mano(beto.id, 1);
    const guarda = (cuantas: number, mas: object = {}) =>
      s.como('Dueña').intenta(guardarPrograma, { programa: conVisitas(cuantas), version, ...mas });
    const aviso = (ganan: number, seAlejan: number) => ({
      ok: false, error: { datos: { regla: 'FIDELIDAD', porque: 'cambia-lo-juntado', ganan, seAlejan } },
    });
    expect(await guarda(4)).toMatchObject(aviso(1, 0));
    expect(await guarda(4)).toMatchObject({ error: { mensaje: 'Con este cambio, 1 cliente gana un premio en la próxima visita.' } });
    expect(await guarda(20)).toMatchObject(aviso(0, 2));
    expect(await guarda(20)).toMatchObject({ error: { mensaje: 'Con este cambio, a 2 clientes les queda más lejos su premio.' } });
    expect(await guarda(20, { enterado: false })).toMatchObject(aviso(0, 2));
    expect((await enLaBase())?.version).toBe(version);
    // Lo que no toca lo juntado se guarda sin preguntar.
    expect(await guarda(8)).toMatchObject({ ok: true });
    expect(await guarda(4, { enterado: true, version: version + 1 })).toMatchObject({ ok: true });
    const saldo = async (tarjeta: string) => (await s.como('Mesera').hace(verTarjeta, { tarjeta })).avance.saldo;
    expect([await saldo(ana.id), await saldo(beto.id)]).toEqual([5, 1]);
  });

  it('unas guardadas que no se entienden valen como apagadas', async () => {
    await encender(s);
    await obtenerDb()
      .updateTable('fidelidad_programas')
      .set({ programa: JSON.stringify({ encendido: true }) })
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .execute();
    expect(await s.como('Gerente').hace(verPrograma, {})).toEqual({ programa: DE_FABRICA, version: 1 });
  });

  it('sólo cambiar la caducidad mueve desde cuándo se avisa', async () => {
    await encender(s, { caduca: 12 });
    expect((await enLaBase())?.caduca_desde).toBeNull();
    await encender(s, { caduca: 3 });
    const desde = (await enLaBase())?.caduca_desde;
    expect(Date.now() - (desde?.getTime() ?? 0)).toBeLessThan(60_000);
    await encender(s, { caduca: 3, enCobrar: true });
    expect((await enLaBase())?.caduca_desde).toEqual(desde);
  });
});
