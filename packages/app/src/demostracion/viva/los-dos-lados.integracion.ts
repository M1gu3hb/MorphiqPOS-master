import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';

import { cambiar, datosDe, dondeEsta, escena, PIN, type Aparato, type Escena } from '../../pruebas/pareja.ts';

/** Lo que la dueña decide en un negocio de la demostración sobre una persona, su PIN o un aparato vale en los dos, en ese momento. */

afterAll(cerrarDb);

const sigueDentro = async (quien: Aparato) => (await quien.pedir('sesion')).estado === 200;
const empleo = async (id: string) =>
  (await sql<{ activo: boolean; rol: string }>`select activo, rol from empleos where id = ${id}`.execute(obtenerDb())).rows[0];

/** La dueña en el que se mueve solo, y la mesera en el quieto. */
async function enCadaLado(): Promise<Escena & { readonly mesera: Aparato; readonly persona: string }> {
  const una = await escena('dueno', { recetas: false });
  const mesera = una.otro();
  expect((await mesera.entrar(PIN.mesero)).estado).toBe(200);
  expect((await cambiar(mesera, 'mano')).estado).toBe(200);
  return { ...una, mesera, persona: una.d.viva.ambito('mesero').empleoId };
}

describe('una persona', () => {
  it('dada de baja sale también del otro, y ahí tampoco entra', async () => {
    const { aparato, mesera, persona, hermano } = await enCadaLado();
    expect((await aparato.pedir('baja-de-persona', { persona }, randomUUID())).estado).toBe(200);
    expect(await sigueDentro(mesera)).toBe(false);
    expect((await mesera.entrar(PIN.mesero)).estado).toBe(401);
    expect([await empleo(persona), await empleo(hermano(persona))]).toEqual([
      { activo: false, rol: 'mesero' },
      { activo: false, rol: 'mesero' },
    ]);
  });

  it('si regresa al equipo, regresa a los dos, con su PIN nuevo', async () => {
    const { aparato, mesera, persona, hermano } = await enCadaLado();
    await aparato.pedir('baja-de-persona', { persona }, randomUUID());
    const regreso = await aparato.pedir('regresar-persona', { persona }, randomUUID());
    expect(regreso.estado).toBe(200);
    const { pin } = (regreso.cuerpo as { readonly datos: { readonly pin: string } }).datos;
    expect(await empleo(hermano(persona))).toEqual({ activo: true, rol: 'mesero' });
    expect((await mesera.entrar(pin)).estado).toBe(200);
  });

  it('con otro puesto, lo tiene en los dos: al cambiar de lado no recupera el de antes', async () => {
    const { aparato, otro, d, hermano } = await escena('dueno', { recetas: false });
    const persona = d.viva.ambito('mesero').empleoId;
    await sql`update empleos set rol = 'gerente' where id = ${persona}`.execute(obtenerDb());
    const suyo = otro();
    await suyo.entrar(PIN.mesero);
    await cambiar(suyo, 'mano');
    const cambio = await aparato.pedir('poner-puesto', { persona, puesto: 'mesero', pinDeGerencia: PIN.dueno }, randomUUID());
    expect(cambio.estado).toBe(200);
    expect(await sigueDentro(suyo)).toBe(false);
    expect((await suyo.entrar(PIN.mesero)).estado).toBe(200);
    expect(await dondeEsta(suyo)).toMatchObject({ demostracion: 'mano', rol: 'mesero' });
    await cambiar(suyo, 'viva');
    expect([(await empleo(persona))?.rol, (await empleo(hermano(persona)))?.rol]).toEqual(['mesero', 'mesero']);
  });
});

describe('su PIN', () => {
  it('el nuevo abre en los dos y el de antes en ninguno, lo cambien donde lo cambien', async () => {
    const { aparato, otro, d, hermano } = await escena('dueno', { recetas: false });
    const persona = d.viva.ambito('mesero').empleoId;
    const enElQuieto = otro();
    await enElQuieto.entrar(PIN.dueno);
    await cambiar(enElQuieto, 'mano');
    const dar = async (quien: Aparato, aQuien: string, pin: string) =>
      expect((await quien.pedir('dar-pin', { persona: aQuien, pin }, randomUUID())).estado).toBe(200);
    /** Dónde abre: en un aparato nuevo, y en el que se quedó en el quieto. */
    const abre = async (pin: string) => {
      await enElQuieto.pedir('salir', {}, randomUUID());
      const donde = [(await otro().entrar(pin)).estado, (await enElQuieto.entrar(pin)).estado];
      return donde.map((estado) => estado === 200);
    };

    await dar(enElQuieto, hermano(persona), PIN.nuevo);
    expect([await abre(PIN.mesero), await abre(PIN.nuevo)]).toEqual([[false, false], [true, true]]);
    await dar(aparato, persona, '4962');
    expect([await abre(PIN.nuevo), await abre('4962')]).toEqual([[false, false], [true, true]]);
  });

  it('a quien llegó en el quieto, el de antes tampoco le abre ahí cuando le dan otro en el que se mueve solo', async () => {
    const { aparato, otro, hermano } = await escena('dueno', { recetas: false });
    const enElQuieto = otro();
    await enElQuieto.entrar(PIN.dueno);
    await cambiar(enElQuieto, 'mano');
    const nueva = await enElQuieto.pedir('anadir-persona', { nombre: 'Jimena', puesto: 'mesero' }, randomUUID());
    expect(nueva.estado).toBe(200);
    const { id, pin } = datosDe<{ readonly id: string; readonly pin: string }>(nueva);
    await cambiar(enElQuieto, 'viva');
    await cambiar(enElQuieto, 'mano');
    expect((await otro().entrar(pin)).estado).toBe(200);
    await enElQuieto.pedir('salir', {}, randomUUID());
    expect((await aparato.pedir('dar-pin', { persona: hermano(id), pin: PIN.nuevo }, randomUUID())).estado).toBe(200);
    expect([(await otro().entrar(pin)).estado, (await enElQuieto.entrar(pin)).estado]).toEqual([401, 401]);
    expect([(await otro().entrar(PIN.nuevo)).estado, (await enElQuieto.entrar(PIN.nuevo)).estado]).toEqual([200, 200]);
  });

  it('los intentos se cuentan juntos: cambiar de lado no empieza la cuenta otra vez', async () => {
    const { aparato } = await escena('mesero', { recetas: false });
    const intentar = async (pin: string) => {
      const { cuerpo } = await aparato.pedir('descuento', { cuentaId: randomUUID(), descuento: { tipo: 'porcentaje', valor: 5_000, motivo: 'Cumpleaños' }, pinDeGerencia: pin }, randomUUID());
      return JSON.stringify(cuerpo).includes('DEMASIADOS_INTENTOS');
    };
    let van = 0;
    while (!(await intentar(String(5000 + van * 3))) && van < 20) van += 1;
    expect(van).toBeGreaterThan(0);
    expect(van).toBeLessThan(20);
    expect((await cambiar(aparato, 'mano')).estado).toBe(200);
    expect(await intentar('5999')).toBe(true);
  });
});

describe('un aparato', () => {
  const delAparato = async (empleoId: string) =>
    (
      await sql<{ aparatoId: string; version: number }>`
        select t.id as "aparatoId", t.version from terminales t join sesiones s on s.terminal_id = t.id where s.empleo_id = ${empleoId}`.execute(obtenerDb())
    ).rows[0];

  it('olvidado en uno se olvida en los dos', async () => {
    const { aparato, mesera, persona } = await enCadaLado();
    const olvido = await aparato.pedir('olvidar-aparato', { ...(await delAparato(persona)), pinDeGerencia: PIN.dueno }, randomUUID());
    expect(olvido.estado).toBe(200);
    expect(await sigueDentro(mesera)).toBe(false);
    expect((await cambiar(mesera, 'viva')).estado).toBe(401);
  });

  it('al cerrarle la sesión en uno, se le cierra en los dos', async () => {
    const { aparato, mesera, persona } = await enCadaLado();
    expect((await aparato.pedir('cerrar-sesion-de-aparato', await delAparato(persona), randomUUID())).estado).toBe(200);
    expect(await sigueDentro(mesera)).toBe(false);
    expect((await mesera.entrar(PIN.mesero)).estado).toBe(200);
  });

  it('cambiar de lado tiene tope: compara los dos negocios completos', async () => {
    const { aparato } = await escena('mesero', { recetas: false });
    const estados: number[] = [];
    for (let vez = 0; vez < 21; vez += 1) estados.push((await cambiar(aparato, 'viva')).estado);
    expect(estados.slice(0, 20)).toEqual(Array(20).fill(200));
    expect(estados[20]).toBe(429);
  });
});
