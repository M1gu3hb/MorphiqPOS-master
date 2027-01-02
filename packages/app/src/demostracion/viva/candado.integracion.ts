import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';

import { crearPuerta } from '../../http/puerta.ts';
import { asignarPin } from '../../identidad/asignar-pin.ts';
import { demostracionDePrueba } from '../../pruebas/demostracion.ts';
import { entornoDe, navegadorEn } from '../../pruebas/navegador.ts';
import { servicioDePrueba } from '../../pruebas/servicio.ts';
import { RUTAS } from '../../rutas.ts';
import { RUTAS_DE_DEMOSTRACION } from './rutas.ts';
import { vueltaDeDemostracion } from './vuelta.ts';

/** Fuera de un negocio de demostración, todo el modo automático contesta que no. Por la puerta de verdad. */

const PIN = '6293';
const pantalla = crypto.randomUUID();
/** Lo que mandaría la pantalla, completo: el «no» no es porque falte algo. */
const CUERPOS: Readonly<Record<string, unknown>> = {
  demostracion: { pantalla },
  'demostracion-vuelta': { pantalla },
  'demostracion-ritmo': { ritmo: 'real' },
  'demostracion-por-reiniciar': {},
  'demostracion-reiniciar': { confirmo: true, lado: 'viva' },
  'demostracion-cambiar': { a: 'viva' },
};
afterAll(cerrarDb);

describe('en un negocio de verdad', () => {
  it('todas las rutas dicen que no, no cambian nada y queda anotado', async () => {
    expect(Object.keys(RUTAS_DE_DEMOSTRACION).toSorted()).toEqual(Object.keys(CUERPOS).toSorted());
    const s = await servicioDePrueba();
    const { slug, organizacionId, equipo } = s.negocio;
    const entorno = entornoDe(slug);
    const identidadId = equipo.find(({ nombre }) => nombre === 'Dueña')?.identidadId ?? '';
    await asignarPin({ organizacionId, identidadId, pin: PIN }, entorno.pimienta);
    const aparato = navegadorEn(crearPuerta(RUTAS, () => entorno), crypto.randomUUID());
    expect((await aparato.entrar(PIN)).estado).toBe(200);

    for (const [accion, cuerpo] of Object.entries(CUERPOS)) {
      const respuesta = await aparato.pedir(accion, cuerpo, crypto.randomUUID());
      expect([accion, respuesta.estado, respuesta.cuerpo]).toMatchObject([accion, 403, { ok: false, error: { codigo: 'SIN_PERMISO' } }]);
    }
    const { rows } = await sql<{ accion: string }>`
      select accion from auditoria where organizacion_id = ${organizacionId} and accion like 'demostracion.%' and payload->>'resultado' = 'denegado'`.execute(obtenerDb());
    expect(rows).toHaveLength(Object.keys(CUERPOS).length);
    const { rows: marcas } = await sql`select 1 from demostracion where organizacion_id = ${organizacionId}`.execute(obtenerDb());
    expect(marcas).toEqual([]);
  });

  it('la app no puede marcar un negocio como de demostración, ni escribiendo directo', async () => {
    const { negocio } = await servicioDePrueba();
    const uno = await servicioDePrueba();
    const intento = sql`insert into demostracion (organizacion_id, pareja_id, es_viva) values (${negocio.organizacionId}, ${uno.negocio.organizacionId}, true)`;
    await expect(intento.execute(obtenerDb())).rejects.toMatchObject({ code: '42501' });
    await expect(sql`select unir_demostracion(${negocio.slug}, 'otro')`.execute(obtenerDb())).rejects.toMatchObject({ code: '42501' });
    await expect(sql`select separar_demostracion(${negocio.slug})`.execute(obtenerDb())).rejects.toMatchObject({ code: '42501' });
    await expect(sql`select reiniciar_demostracion(${negocio.organizacionId}, now(), 1, 1)`.execute(obtenerDb())).rejects.toMatchObject({ code: 'MP566' });
    await expect(sql`select podar_demostracion(${negocio.organizacionId}, now(), 10)`.execute(obtenerDb())).rejects.toMatchObject({ code: 'MP566' });
  });
});

describe('en la pareja que se queda a mano', () => {
  it('el modo automático no puede escribir', async () => {
    const d = await demostracionDePrueba({ recetas: false });
    // Una sesión de la viva pidiendo lo de su pareja no existe: aquí se prueba el candado de adentro.
    const respuesta = await d.intenta('dueno', vueltaDeDemostracion, { pantalla }, { organizacionId: d.manoId });
    expect(respuesta).toMatchObject({ ok: false });
    const { rows } = await sql`select 1 from ordenes where organizacion_id = ${d.manoId}`.execute(obtenerDb());
    expect(rows).toEqual([]);
  });
});
