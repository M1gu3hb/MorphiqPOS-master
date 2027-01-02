import type { CartaDelComensal } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import { conReservas } from '../pruebas/reservas.ts';

/** Lo que el negocio subió, en las páginas de sus clientes: la mesa con su teléfono y la de reservar. */

const CARPETA = 'https://prueba.supabase.co/storage/v1/object/public/imagenes/0a1b';
let p: PortalDePrueba;
beforeAll(async () => {
  p = await portalDePrueba();
});
afterAll(cerrarDb);

const conLogo = () =>
  sql`insert into configuracion (organizacion_id, valores)
      values (${p.negocio.organizacionId}, ${JSON.stringify({ logo_del_negocio: { direccion: `${CARPETA}/claro.webp`, forma: 2, formaTinta: 2, seLee: true, conNombre: false } })}::jsonb)
      on conflict (organizacion_id) do update set valores = configuracion.valores || excluded.valores`.execute(obtenerDb());
const LOGO = { claro: `${CARPETA}/claro.webp`, oscuro: `${CARPETA}/oscuro.webp` };

it('sin logo no va nada; con él, su logo para claro y para oscuro, y la foto de cada platillo', async () => {
  const comensal = await p.sentado(1);
  const antes = await comensal.carta();
  expect(antes).not.toHaveProperty('logo');
  await conLogo();
  await sql`update productos set imagen_url = ${`${CARPETA}/grande.webp`} where id = ${p.platillo('Sopa')}`.execute(obtenerDb());
  const ahora: CartaDelComensal = await comensal.carta();
  expect(JSON.stringify(ahora)).toContain(JSON.stringify(LOGO));
  expect(JSON.stringify(ahora)).toContain(`${CARPETA}/grande.webp`);
  expect(JSON.stringify(ahora)).not.toMatch(/seLee|formaTinta/);
});

it('en la página de reservar también', async () => {
  const r = await conReservas(p);
  const casa = async () => (await r.celular().pedir('rl-casa', {}, { metodo: 'GET' })).cuerpo;
  await conLogo();
  expect(await casa()).toMatchObject({ negocio: { logo: LOGO } });
  await sql`update configuracion set valores = valores - 'logo_del_negocio' where organizacion_id = ${p.negocio.organizacionId}`.execute(obtenerDb());
  expect((await casa() as unknown as { negocio: object }).negocio).not.toHaveProperty('logo');
});
