import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, expect, it } from 'vitest';

import { abrirMesa } from '../mesas/abrir.ts';
import { cambiarDeMesa } from '../mesas/mover.ts';
import { comoLaManda, editorDe, mesaDelMapa, mesaNueva } from '../pruebas/mapa.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { cerrarSeccion } from './cerrar-seccion.ts';

/** Lo de Mesas junto con las secciones cerradas y quien atiende de fijo. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

it('deshacer un cambio regresa a la gente a su mesa, aunque hayan cerrado su sección', async () => {
  const mapa = editorDe(s);
  const seis = mesaNueva(6);
  const { zonas } = await mapa.guardar({ mesas: [seis] });
  const { cuentaId } = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
  await s.como('Mesera').hace(cambiarDeMesa, { cuentaId, mesaId: seis.id });
  await s.como('Dueña').hace(cerrarSeccion, { zonaId: zonas[0]?.id ?? '', cerrada: true });
  const regresan = { cuentaId, mesaId: s.mesa(1), deshacer: true } as const;
  expect(await s.como('Mesera').intenta(cambiarDeMesa, regresan)).toMatchObject({ ok: true });
});

it('si se dice a nombre de quién, manda eso y no quien la tiene de fijo', async () => {
  const mapa = editorDe(s);
  await mapa.guardar({ mesas: [comoLaManda(await mapa.ver(), 1, { deFijoId: s.empleo('Mesera') })] });
  await s.como('Cajero').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2, meseroId: s.empleo('Otro mesero') });
  expect(mesaDelMapa(await s.como('Cajero').hace(verSalon, {}), 1).atiende).toBe('Otro mesero');
});
