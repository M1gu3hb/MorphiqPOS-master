import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';

import { crearPuerta } from '../../http/puerta.ts';
import { alCorriente, ayerAlMediodia, cuentaAMano, mesaLibre, pasear, retrato } from '../../pruebas/demostracion.ts';
import { comoDueno } from '../../pruebas/dueno.ts';
import { entornoDe, navegadorEn } from '../../pruebas/navegador.ts';
import { cambiar, cuantas, datosDe, dondeEsta, escena, PIN } from '../../pruebas/pareja.ts';
import { RUTAS } from '../../rutas.ts';

/** Prender y apagar el modo automático, por la puerta de verdad: del PIN a la sesión en la pareja, y de regreso. */

afterAll(cerrarDb);

const COOKIE = 'morphiqpos_sesion';

describe('cambiar de negocio', () => {
  it('sigue la misma persona, sin su PIN y con el mismo aparato; y la sesión de antes ya no abre', async () => {
    const { d, aparato, hermano } = await escena();
    const antes = await dondeEsta(aparato);
    expect(antes.demostracion).toBe('viva');
    const vieja = aparato.frasco.get(COOKIE) ?? '';
    expect(vieja).not.toBe('');

    const respuesta = await cambiar(aparato, 'mano');
    expect(respuesta).toMatchObject({ estado: 200, cuerpo: { ok: true, datos: { demostracion: 'mano', nombre: antes.nombre, rol: 'dueno' } } });
    const ahora = await dondeEsta(aparato);
    expect(ahora).toEqual({ ...antes, id: hermano(antes.id), demostracion: 'mano' });

    const deAntes = navegadorEn(crearPuerta(RUTAS, () => entornoDe(d.viva.slug)), randomUUID());
    deAntes.frasco.set(COOKIE, vieja);
    expect((await deAntes.pedir('sesion')).estado).toBe(401);

    const { rows } = await sql`
      select count(distinct device_token_hash)::int as huellas, count(*)::int as aparatos, count(distinct nombre)::int as nombres from terminales
       where organizacion_id in (${d.viva.organizacionId}, ${d.manoId}) and device_token_hash is not null`.execute(obtenerDb());
    expect(rows).toEqual([{ huellas: 1, aparatos: 2, nombres: 1 }]);

    expect((await cambiar(aparato, 'viva')).estado).toBe(200);
    expect(await dondeEsta(aparato)).toEqual(antes);
  });

  it('si la respuesta se pierde, pedirlo otra vez abre la misma sesión y no iguala dos veces', async () => {
    const { d, aparato } = await escena('mesero');
    const vieja = aparato.frasco.get(COOKIE) ?? '';
    await cambiar(aparato, 'mano');
    const nueva = aparato.frasco.get(COOKIE);
    aparato.frasco.set(COOKIE, vieja);
    expect((await cambiar(aparato, 'mano')).estado).toBe(200);
    expect(aparato.frasco.get(COOKIE)).toBe(nueva);
    const { rows } = await sql`select 1 from sesiones where organizacion_id = ${d.manoId}`.execute(obtenerDb());
    expect(rows).toHaveLength(1);
  });

  it('pedir el lado donde ya se está no cambia nada', async () => {
    const { aparato } = await escena();
    const antes = await dondeEsta(aparato);
    expect((await cambiar(aparato, 'viva')).estado).toBe(200);
    expect(await dondeEsta(aparato)).toEqual(antes);
  });

  it('sin sesión no se cambia', async () => {
    const { otro } = await escena();
    expect((await cambiar(otro(), 'mano')).estado).toBe(401);
  });

  it('al quitar la marca, quien estaba en el quieto sale y con su PIN entra al de siempre; los demás siguen dentro', async () => {
    const { d, aparato, otro } = await escena();
    const mesero = otro();
    expect((await mesero.entrar(PIN.mesero)).estado).toBe(200);
    const antes = await dondeEsta(aparato);
    await cambiar(aparato, 'mano');

    await comoDueno((tx) => sql`select separar_demostracion(${d.viva.slug})`.execute(tx));
    expect((await aparato.pedir('sesion')).estado).toBe(401);
    expect(await dondeEsta(mesero)).toMatchObject({ rol: 'mesero', demostracion: null });
    expect((await aparato.entrar(PIN.dueno)).estado).toBe(200);
    expect(await dondeEsta(aparato)).toEqual({ ...antes, demostracion: null });
    expect((await cambiar(aparato, 'mano')).estado).toBe(403);
  });
});

describe('lo vendido en cada lado', () => {
  it('apagar deja de escribir; volver a prender rellena una sola vez, y lo hecho a mano sigue intacto en los dos', async () => {
    const { d, aparato } = await escena();
    const { viva, manoId } = d;
    const desde = ayerAlMediodia();
    await alCorriente(viva.organizacionId, desde);
    // Con la primera vuelta ya hay caja.
    const { acaba: ahora } = await pasear(d, { desde, hasta: desde });
    const enLaViva = [await cuentaAMano(d, { mesa: await mesaLibre(d), ahora }), await cuentaAMano(d, { cobrar: true, ahora })];
    const { acaba } = await pasear(d, { desde: ahora, hasta: new Date(ahora.getTime() + 5 * 60_000) });
    const antes = { viva: await retrato(enLaViva), cuantas: await cuantas(viva.organizacionId) };

    expect((await cambiar(aparato, 'mano')).estado).toBe(200);
    // A mano, con las acciones de siempre y por la puerta.
    const { rows } = await sql<{ id: string }>`select id from mesas where organizacion_id = ${manoId} and numero = 4`.execute(obtenerDb());
    const abierta = await aparato.pedir('abrir-mesa', { mesaId: rows[0]?.id, personas: 2 }, randomUUID());
    expect(abierta.estado).toBe(200);
    const { cuentaId } = datosDe<{ readonly cuentaId: string }>(abierta);
    const aMano = await retrato([cuentaId]);
    // Aquí nadie se mueve solo, ni pidiéndolo.
    const pide = await aparato.pedir('demostracion-vuelta', { pantalla: randomUUID() }, randomUUID());
    expect(pide.estado).toBe(403);
    expect([await cuantas(viva.organizacionId), await cuantas(manoId)]).toEqual([antes.cuantas, 1]);

    expect((await cambiar(aparato, 'viva')).estado).toBe(200);
    const regreso = new Date(acaba.getTime() + 6 * 60 * 60_000);
    const primera = await pasear(d, { desde: regreso, hasta: new Date(regreso.getTime() + 60_000) });
    expect(primera.rellenadas).toBeGreaterThan(0);
    const segunda = await pasear(d, { desde: primera.acaba, hasta: new Date(primera.acaba.getTime() + 60_000) });
    expect(segunda.rellenadas).toBe(0);
    expect(await retrato(enLaViva)).toBe(antes.viva);
    expect(await retrato([cuentaId])).toBe(aMano);

    expect((await cambiar(aparato, 'mano')).estado).toBe(200);
    expect(await retrato([cuentaId])).toBe(aMano);
    expect(await cuantas(manoId)).toBe(1);
  }, 120_000);
});

describe('el PIN', () => {
  it('es el mismo en los dos: entra donde se quedó ese aparato, y autoriza', async () => {
    const { aparato, otro } = await escena('mesero');
    await cambiar(aparato, 'mano');
    await aparato.pedir('salir', {}, randomUUID());
    expect((await aparato.entrar(PIN.mesero)).estado).toBe(200);
    expect(await dondeEsta(aparato)).toMatchObject({ demostracion: 'mano', rol: 'mesero' });
    expect((await aparato.entrar('9999')).estado).toBe(401);

    // Uno nuevo empieza en el del servidor.
    const nuevo = otro();
    await nuevo.entrar(PIN.dueno);
    expect(await dondeEsta(nuevo)).toMatchObject({ demostracion: 'viva', rol: 'dueno' });
  });

  it('cambiado en un lado, el de antes ya no abre en ninguno', async () => {
    const { d, aparato, hermano } = await escena();
    await cambiar(aparato, 'mano');
    const suya = hermano(d.viva.ambito('mesero').empleoId);
    const equipo = async () => {
      const { personas } = datosDe<{ readonly personas: readonly { id: string; conPin: boolean }[] }>(await aparato.pedir('personas'));
      return personas.filter(({ conPin }) => conPin).map(({ id }) => id).toSorted();
    };
    const conPin = ['dueno', 'mesero'].map((rol) => hermano(d.viva.ambito(rol as 'dueno').empleoId)).toSorted();
    expect(await equipo()).toEqual(conPin);

    // El de alguien más tampoco se puede usar aquí, aunque esté guardado allá.
    const repetido = await aparato.pedir('dar-pin', { persona: suya, pin: PIN.dueno }, randomUUID());
    expect(repetido).toMatchObject({ cuerpo: { ok: false } });
    const dado = await aparato.pedir('dar-pin', { persona: suya, pin: PIN.nuevo }, randomUUID());
    expect(dado).toMatchObject({ estado: 200 });
    expect(await equipo()).toEqual(conPin);
    const visto = await aparato.pedir('ver-pin', { persona: suya, pinDeGerencia: PIN.dueno }, randomUUID());
    expect(visto).toMatchObject({ estado: 200, cuerpo: { datos: { pin: PIN.nuevo } } });

    const intenta = async (pin: string) => (await aparato.entrar(pin)).estado;
    expect([await intenta(PIN.mesero), await intenta(PIN.nuevo)]).toEqual([401, 200]);
    await cambiar(aparato, 'viva');
    expect(await dondeEsta(aparato)).toMatchObject({ demostracion: 'viva', rol: 'mesero' });
    expect([await intenta(PIN.mesero), await intenta(PIN.nuevo), await intenta(PIN.dueno)]).toEqual([401, 200, 200]);
    const { rows } = await sql`
      select 1 from credenciales_pin where identidad_id in (${d.viva.ambito('mesero').identidadId}, ${hermano(d.viva.ambito('mesero').identidadId)})`.execute(obtenerDb());
    expect(rows).toHaveLength(1);
  });

  it('quien ya no trabaja en un lado no entra con el del otro', async () => {
    const { d, aparato, hermano } = await escena();
    await cambiar(aparato, 'mano');
    await sql`update empleos set activo = false where id = ${hermano(d.viva.ambito('mesero').empleoId)}`.execute(obtenerDb());
    expect((await aparato.entrar(PIN.mesero)).estado).toBe(401);
  });
});

describe('con las dos personas a la vez', () => {
  it('dos aparatos que cambian al mismo tiempo, cada uno para su lado, terminan bien', async () => {
    const { aparato, otro } = await escena();
    const segundo = otro();
    await segundo.entrar(PIN.mesero);
    await cambiar(segundo, 'mano');
    const [uno, dos] = await Promise.all([cambiar(aparato, 'mano'), cambiar(segundo, 'viva')]);
    expect([uno.estado, dos.estado]).toEqual([200, 200]);
    expect([(await dondeEsta(aparato)).demostracion, (await dondeEsta(segundo)).demostracion]).toEqual(['mano', 'viva']);
  });
});
