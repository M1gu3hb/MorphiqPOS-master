import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb, type Transaccion } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';

import { mientrasGuarda } from '../../pruebas/cruce.ts';
import { alCorriente, ayerAlMediodia, cuentaAMano, demostracionDePrueba, pasear } from '../../pruebas/demostracion.ts';
import { comoDueno, mientrasElDueno } from '../../pruebas/dueno.ts';
import { negocioDePrueba } from '../../pruebas/negocio.ts';
import { cambiar, cuantas, datosDe, dondeEsta, escena, PIN } from '../../pruebas/pareja.ts';
import { RESTAURANTE_DE_DEMOSTRACION } from '../restaurante.ts';
import { reiniciarVentas } from './reiniciar.ts';
import { verDemostracion } from './ver.ts';
import { vueltaDeDemostracion } from './vuelta.ts';

/** Ponerle y quitarle la marca a un negocio, también con gente trabajando: sin ella es un negocio como cualquier otro. */

afterAll(cerrarDb);

const pantalla = randomUUID();
const CONFIRMA = { confirmo: true, lado: 'viva' } as const;
const SIN_PERMISO = { ok: false, error: { codigo: 'SIN_PERMISO' } };
const separar = (slug: string) => (tx: Transaccion) => sql`select separar_demostracion(${slug})`.execute(tx);
const anotarDesdeCuando = (organizacionId: string) =>
  sql`
    insert into configuracion (organizacion_id, valores) values (${organizacionId}, '{"operacion_desde": "2026-12-01T12:00:00Z"}')
    on conflict (organizacion_id) do update set valores = configuracion.valores || excluded.valores`.execute(obtenerDb());
const estaMarcado = async (organizacionId: string) =>
  (await sql`select 1 from demostracion where organizacion_id = ${organizacionId}`.execute(obtenerDb())).rows.length > 0;
const unasCuentas = (organizacionId: string) =>
  sql`insert into ordenes (organizacion_id, sucursal_id) select s.organizacion_id, s.id from sucursales s, generate_series(1, 3) where s.organizacion_id = ${organizacionId}`.execute(obtenerDb());

describe('marcar un negocio', () => {
  it('uno que ya vendió no se marca sin decir cuántas cuentas tiene', async () => {
    const { organizacionId, slug } = await negocioDePrueba(RESTAURANTE_DE_DEMOSTRACION);
    await unasCuentas(organizacionId);
    const marcar = (...datos: readonly (number | null)[]) =>
      comoDueno((tx) => sql`select unir_demostracion(${sql.join([slug, `${slug}-mano`, ...datos])})`.execute(tx));
    await expect(marcar()).rejects.toMatchObject({ code: 'MP566', message: expect.stringContaining('ya tiene 3 cuentas') });
    await expect(marcar(2)).rejects.toMatchObject({ code: 'MP566' });
    await expect(marcar(null)).rejects.toMatchObject({ code: 'MP566' });
    expect(await estaMarcado(organizacionId)).toBe(false);
    await marcar(3);
    expect(await cuantas(organizacionId)).toBe(3);
  });

  it('uno que anotó desde cuándo vende de verdad no se marca, aunque no tenga ninguna cuenta', async () => {
    const { organizacionId, slug } = await negocioDePrueba(RESTAURANTE_DE_DEMOSTRACION);
    await anotarDesdeCuando(organizacionId);
    const marcar = comoDueno((tx) => sql`select unir_demostracion(${slug}, ${`${slug}-mano`})`.execute(tx));
    await expect(marcar).rejects.toMatchObject({ code: 'MP566', message: expect.stringContaining('ya vende de verdad') });
    expect(await estaMarcado(organizacionId)).toBe(false);
  });
});

/** Lo que se guarda en el negocio, sin sus sesiones ni lo que se anota de un intento. */
const comoEsta = async (organizacionId: string) => {
  const { rows } = await sql<{ todo: string }>`
    select jsonb_build_array(
      (select jsonb_agg(to_jsonb(e) order by e.id) from empleos e where e.organizacion_id = ${organizacionId}),
      (select jsonb_agg(to_jsonb(m) order by m.id) from mesas m where m.organizacion_id = ${organizacionId}),
      (select to_jsonb(c) from configuracion c where c.organizacion_id = ${organizacionId}),
      (select count(*) from ordenes o where o.organizacion_id = ${organizacionId}),
      (select count(*) from sesiones_caja s where s.organizacion_id = ${organizacionId}))::text as todo`.execute(obtenerDb());
  return rows[0]?.todo;
};

describe('uno marcado que ya anotó desde cuándo vende de verdad', () => {
  const YA_VENDE = { ok: false, error: { mensaje: expect.stringContaining('ya vende de verdad') } };

  for (const lado of ['viva', 'mano'] as const) {
    it(`no se le pone encima lo del otro, y sus ventas siguen sin poderse borrar (${lado})`, async () => {
      const { d, aparato, otro } = await escena('dueno', { recetas: false });
      const organizacionId = lado === 'viva' ? d.viva.organizacionId : d.manoId;
      const enElOtro = otro();
      await enElOtro.entrar(PIN.dueno);
      await cambiar(lado === 'viva' ? enElOtro : aparato, 'mano');
      await unasCuentas(organizacionId);
      await anotarDesdeCuando(organizacionId);
      const antes = await comoEsta(organizacionId);

      expect((await cambiar(enElOtro, lado)).cuerpo).toMatchObject(YA_VENDE);
      expect((await dondeEsta(enElOtro)).demostracion).not.toBe(lado);
      expect((await cambiar(aparato, lado === 'viva' ? 'mano' : 'viva')).cuerpo).toMatchObject(YA_VENDE);
      const reinicio = await aparato.pedir('demostracion-reiniciar', { confirmo: true, lado, pinDeGerencia: PIN.dueno }, randomUUID());
      expect(reinicio.cuerpo).toMatchObject(YA_VENDE);
      expect(await comoEsta(organizacionId)).toBe(antes);
    });
  }

  it('si lo anotan mientras alguien cambia de lado, se queda anotado', async () => {
    const { d, aparato } = await escena('dueno', { recetas: false });
    const { organizacionId } = d.viva;
    await sql`insert into configuracion (organizacion_id, valores) values (${organizacionId}, '{}') on conflict do nothing`.execute(obtenerDb());
    await cambiar(aparato, 'mano');
    const anotar = (tx: Transaccion) =>
      sql`update configuracion set valores = valores || '{"operacion_desde": "2026-12-01T12:00:00Z"}' where organizacion_id = ${organizacionId}`.execute(tx);
    const cambio = await mientrasElDueno(anotar, () => cambiar(aparato, 'viva'));
    expect(cambio.cuerpo).toMatchObject(YA_VENDE);
  });

  it('ya no entran ventas solas: ninguna pantalla las pide, y si una venía en camino se niega', async () => {
    const d = await demostracionDePrueba({ recetas: false });
    const { organizacionId } = d.viva;
    const ahora = ayerAlMediodia();
    await alCorriente(organizacionId, ahora);
    expect(await d.hace('dueno', verDemostracion, { pantalla }, { ahora })).toMatchObject({ lado: 'viva', toca: true });
    await anotarDesdeCuando(organizacionId);
    expect(await d.hace('dueno', verDemostracion, { pantalla }, { ahora })).toMatchObject({ lado: 'viva', toca: false });
    expect(await d.intenta('dueno', vueltaDeDemostracion, { pantalla }, { ahora })).toMatchObject(YA_VENDE);
    expect(await cuantas(organizacionId)).toBe(0);
  });
});

describe('quitarle la marca', () => {
  it('se detiene en seco: nada se mueve ni se borra, y lo que quedó abierto se atiende a mano', async () => {
    const d = await demostracionDePrueba();
    const { organizacionId, slug } = d.viva;
    const desde = ayerAlMediodia();
    await alCorriente(organizacionId, desde);
    const { acaba } = await pasear(d, { desde, hasta: new Date(desde.getTime() + 3 * 60_000), pantalla });
    const habia = await cuantas(organizacionId);
    expect(habia).toBeGreaterThan(0);

    await comoDueno(separar(slug));
    const { rows } = await sql`select organizacion_id from demostracion where organizacion_id in (${organizacionId}, ${d.manoId})
                     union all select organizacion_id from demostracion_marcha where organizacion_id = ${organizacionId}
                     union all select organizacion_id from demostracion_cuentas where organizacion_id = ${organizacionId}`.execute(obtenerDb());
    expect(rows).toEqual([]);
    const ahora = new Date(acaba.getTime() + 10 * 60_000);
    expect(await d.intenta('dueno', vueltaDeDemostracion, { pantalla }, { ahora })).toMatchObject(SIN_PERMISO);
    expect(await d.intenta('dueno', reiniciarVentas, CONFIRMA, { ahora, autoriza: 'dueno' })).toMatchObject(SIN_PERMISO);
    expect(await cuantas(organizacionId)).toBe(habia);
    await cuentaAMano(d, { cobrar: true, ahora });
    expect(await cuantas(organizacionId)).toBe(habia + 1);
  }, 60_000);

  it('cada quien sigue entrando con su PIN, también si se lo dieron desde el quieto', async () => {
    const { d, aparato, otro, hermano } = await escena('dueno', { recetas: false });
    await cambiar(aparato, 'mano');
    const persona = hermano(d.viva.ambito('mesero').empleoId);
    const dado = await aparato.pedir('dar-pin', { persona, pin: PIN.nuevo }, randomUUID());
    expect(datosDe<{ pin: string }>(dado).pin).toBe(PIN.nuevo);
    expect(datosDe<{ pin: string }>(await aparato.pedir('ver-pin', { persona, pinDeGerencia: PIN.dueno }, randomUUID())).pin).toBe(PIN.nuevo);
    await comoDueno(separar(d.viva.slug));
    expect((await otro().entrar(PIN.nuevo)).estado).toBe(200);
    expect((await aparato.entrar(PIN.dueno)).estado).toBe(200);
    expect(await dondeEsta(aparato)).toMatchObject({ rol: 'dueno', demostracion: null });
  });

  it('la pareja queda cerrada: guarda lo suyo, y ninguna sesión sirve ahí', async () => {
    const { d, aparato } = await escena('dueno', { recetas: false });
    await cambiar(aparato, 'mano');
    await unasCuentas(d.manoId);
    await comoDueno(separar(d.viva.slug));
    // Aunque una sesión suya siguiera abierta.
    await sql`update sesiones set revocada_en = null where organizacion_id = ${d.manoId}`.execute(obtenerDb());
    expect((await aparato.pedir('sesion')).estado).toBe(401);
    expect(await cuantas(d.manoId)).toBe(3);
  });
});

describe('quitarle la marca mientras alguien la está usando', () => {
  it('quien iba a cambiar de lado no cambia, y su negocio queda como estaba', async () => {
    const { d, aparato } = await escena('dueno', { recetas: false });
    const { organizacionId, slug } = d.viva;
    await cambiar(aparato, 'mano');
    await sql`update mesas set capacidad = capacidad + 1 where organizacion_id = ${d.manoId}`.execute(obtenerDb());
    const antes = await comoEsta(organizacionId);
    const { estado } = await mientrasElDueno(separar(slug), () => cambiar(aparato, 'viva'));
    expect([401, 403]).toContain(estado);
    expect(await comoEsta(organizacionId)).toBe(antes);
  });

  for (const lado of ['viva', 'mano'] as const) {
    it(`quien iba a reiniciar las ventas ya no las borra (${lado})`, async () => {
      const { d, aparato } = await escena('dueno', { recetas: false });
      const organizacionId = lado === 'viva' ? d.viva.organizacionId : d.manoId;
      if (lado === 'mano') await cambiar(aparato, 'mano');
      await unasCuentas(organizacionId);
      const reiniciar = () => aparato.pedir('demostracion-reiniciar', { confirmo: true, lado, pinDeGerencia: PIN.dueno }, randomUUID());
      const { estado } = await mientrasElDueno(separar(d.viva.slug), reiniciar);
      expect([401, 403]).toContain(estado);
      expect(await cuantas(organizacionId)).toBe(3);
    });
  }

  it('la vuelta que venía en camino no escribe, y contesta que ya no es de demostración', async () => {
    const d = await demostracionDePrueba({ recetas: false });
    const { organizacionId, slug } = d.viva;
    const ahora = ayerAlMediodia();
    await alCorriente(organizacionId, ahora);
    const antes = await comoEsta(organizacionId);
    const vuelta = await mientrasElDueno(separar(slug), () => d.intenta('dueno', vueltaDeDemostracion, { pantalla }, { ahora }));
    expect(vuelta).toMatchObject(SIN_PERMISO);
    expect(await comoEsta(organizacionId)).toBe(antes);
  });

  it('dar de baja a alguien vale en su negocio y ya no toca el que fue su pareja', async () => {
    const { d, aparato } = await escena('dueno', { recetas: false });
    const otra = await cambiar(aparato, 'mano');
    expect(otra.estado).toBe(200);
    expect((await cambiar(aparato, 'viva')).estado).toBe(200);
    const antes = await comoEsta(d.manoId);
    const persona = d.viva.ambito('mesero').empleoId;
    const { estado } = await mientrasElDueno(separar(d.viva.slug), () => aparato.pedir('baja-de-persona', { persona }, randomUUID()));
    expect(estado).toBe(200);
    expect(await comoEsta(d.manoId)).toBe(antes);
  });

  it('si ya se estaban borrando, la marca espera a que acabe', async () => {
    const d = await demostracionDePrueba({ recetas: false });
    const { organizacionId, slug } = d.viva;
    await unasCuentas(organizacionId);
    const orden: string[] = [];
    await mientrasGuarda(
      (antesDeGuardar) =>
        d.hace('dueno', reiniciarVentas, CONFIRMA, { autoriza: 'dueno', antesDeGuardar }).then(() => orden.push('se reinició')),
      () => mientrasElDueno(separar(slug), () => Promise.resolve()).then(() => orden.push('se quitó la marca')),
    );
    expect(orden).toEqual(['se reinició', 'se quitó la marca']);
    expect([await cuantas(organizacionId), await estaMarcado(organizacionId)]).toEqual([0, false]);
  });
});
